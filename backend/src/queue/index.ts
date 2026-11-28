import { Queue, Worker, Job } from 'bullmq';
import Redis from 'ioredis';
import { config } from '../config';
import { sendEmail } from '../services/mailer';
import { updateEmailStatus, getEmailById, EmailRecord } from '../db';
import { indexEmail } from '../services/elasticsearch';
import { notifyRateLimitHit } from '../services/slack';

export const QUEUE_NAME = 'email-scheduler';

// Create Redis connections for BullMQ queue, worker, and rate limiter
export const redisConnection = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  maxRetriesPerRequest: null, // Required by BullMQ
});

// A dedicated Redis client for rate limit atomic operations
export const rateLimitRedis = new Redis({
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
});

export interface EmailJobData {
  emailId: string;
  senderEmail: string;
  recipientEmail: string;
  subject: string;
  body: string;
  scheduledTime: string;
  userId?: string;
}

// Initialize BullMQ Queue
export const emailQueue = new Queue<EmailJobData>(QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 5000,
    },
    removeOnComplete: false,
    removeOnFail: false,
  },
});

// Schedule a new email job using BullMQ delayed job
export async function scheduleEmailJob(email: EmailRecord, userId: string = 'default_user'): Promise<string> {
  const targetTime = new Date(email.scheduled_time).getTime();
  const now = Date.now();
  // If target time is in the past or now, delay is 0 (run immediately)
  const delay = Math.max(0, targetTime - now);

  // BullMQ delayed job: jobs persist in Redis and fire at target time
  // Using email.id as the BullMQ jobId guarantees idempotency across retries or restarts
  const job = await emailQueue.add(
    'send-email',
    {
      emailId: email.id,
      senderEmail: email.sender_email,
      recipientEmail: email.recipient_email,
      subject: email.subject,
      body: email.body,
      scheduledTime: email.scheduled_time,
      userId: userId,
    },
    {
      jobId: `job_${email.id}`,
      delay: delay,
    }
  );

  return job.id as string;
}

// Helper to get the current 1-hour time window (UTC based)
function getHourWindow(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const h = String(date.getUTCHours()).padStart(2, '0');
  return `${y}-${m}-${d}-${h}`;
}

// Calculate the start timestamp of the next hour window
function getNextHourWindowStart(): Date {
  const d = new Date();
  d.setUTCMinutes(0, 0, 0);
  d.setUTCHours(d.getUTCHours() + 1);
  return d;
}

// Worker definition with configurable concurrency
let emailWorker: Worker<EmailJobData> | null = null;

export function initWorker(): Worker<EmailJobData> {
  if (emailWorker) {
    return emailWorker;
  }

  emailWorker = new Worker<EmailJobData>(
    QUEUE_NAME,
    async (job: Job<EmailJobData>) => {
      const { emailId, senderEmail, recipientEmail, subject, body, userId } = job.data;

      console.log(`[Worker] Picked up job ${job.id} for email ${emailId} to ${recipientEmail}`);

      // 1. Check DB state to ensure idempotency (prevent re-sending if already sent)
      const existingEmail = await getEmailById(emailId);
      if (!existingEmail) {
        console.warn(`[Worker] Email record ${emailId} not found in DB. Skipping.`);
        return { status: 'skipped', reason: 'not_found' };
      }

      if (existingEmail.status === 'sent') {
        console.log(`[Worker] Email ${emailId} is already marked as sent. Skipping to prevent duplicate.`);
        return { status: 'already_sent' };
      }

      // 2. Hourly Rate Limiting check per sender using Redis counters
      const hourWindow = getHourWindow();
      const rateLimitKey = `ratelimit:${senderEmail}:${hourWindow}`;
      const maxPerHour = config.rateLimit.maxEmailsPerHourPerSender;

      const currentCount = await rateLimitRedis.incr(rateLimitKey);
      if (currentCount === 1) {
        // Set 2 hours TTL so expired keys clean up automatically
        await rateLimitRedis.expire(rateLimitKey, 7200);
      }

      // If hourly limit exceeded, do NOT drop job. Reschedule into next hour window.
      if (currentCount > maxPerHour) {
        // Decrement back so we do not over-count
        await rateLimitRedis.decr(rateLimitKey);

        const nextHour = getNextHourWindowStart();
        const delayMs = Math.max(nextHour.getTime() - Date.now(), 5000);
        const nextHourIso = nextHour.toISOString();

        console.log(
          `[RateLimit] Sender ${senderEmail} exceeded limit (${maxPerHour}/hr). Rescheduling job ${job.id} to ${nextHourIso}`
        );

        // Update email in DB to rescheduled
        await updateEmailStatus(emailId, 'rescheduled', {
          scheduled_time: nextHourIso,
          error_message: `Hourly rate limit of ${maxPerHour} reached for ${senderEmail}. Rescheduled to next hour window.`,
        });

        // Trigger Slack alert on rate limit hit (once per hour window per sender)
        const alertFlagKey = `ratelimit_alert:${senderEmail}:${hourWindow}`;
        const alertSet = await rateLimitRedis.set(alertFlagKey, '1', 'EX', 3600, 'NX');
        if (alertSet === 'OK') {
          // Live call to Slack OAuth webhook
          await notifyRateLimitHit({
            senderEmail,
            count: maxPerHour,
            limit: maxPerHour,
            nextWindow: nextHourIso,
            userId: userId || 'default_user',
          });
        }

        // Re-queue the job with delay into the next hour window
        await emailQueue.add(
          'send-email',
          {
            ...job.data,
            scheduledTime: nextHourIso,
          },
          {
            jobId: `job_${emailId}_rescheduled_${nextHour.getTime()}`,
            delay: delayMs,
          }
        );

        return {
          status: 'rescheduled',
          nextRun: nextHourIso,
        };
      }

      // 3. Minimum delay between individual email sends (provider throttling)
      const minDelayMs = config.rateLimit.minDelaySeconds * 1000;
      if (minDelayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, minDelayMs));
      }

      // 4. Send email through Ethereal SMTP
      try {
        const result = await sendEmail({
          from: senderEmail,
          to: recipientEmail,
          subject,
          body,
        });

        const sentTime = new Date().toISOString();

        // 5. Update DB record to sent
        await updateEmailStatus(emailId, 'sent', {
          sent_time: sentTime,
          ethereal_preview_url: result.previewUrl,
          error_message: null,
        });

        // 6. Index in Elasticsearch
        const updated = await getEmailById(emailId);
        if (updated) {
          await indexEmail(updated);
        }

        console.log(`[Worker] Successfully processed job ${job.id} for email ${emailId}`);
        return {
          status: 'sent',
          previewUrl: result.previewUrl,
          messageId: result.messageId,
        };
      } catch (err: any) {
        console.error(`[Worker] Failed sending email ${emailId}:`, err.message);

        await updateEmailStatus(emailId, 'failed', {
          error_message: err.message,
        });

        const failedEmail = await getEmailById(emailId);
        if (failedEmail) {
          await indexEmail(failedEmail);
        }

        throw err;
      }
    },
    {
      connection: redisConnection,
      concurrency: config.rateLimit.workerConcurrency,
    }
  );

  emailWorker.on('completed', (job: Job) => {
    console.log(`[Queue] Job ${job.id} completed successfully`);
  });

  emailWorker.on('failed', (job: Job | undefined, err: Error) => {
    console.error(`[Queue] Job ${job?.id} failed:`, err.message);
  });

  return emailWorker;
}
