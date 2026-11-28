import { Request, Response } from 'express';
import { saveEmail, getScheduledEmails, getSentEmails, EmailRecord } from '../db';
import { scheduleEmailJob, emailQueue } from '../queue';
import { getDefaultSenderEmail } from '../services/mailer';
import { indexEmail, searchEmails } from '../services/elasticsearch';
import { config } from '../config';

// Schedules single or bulk emails
export async function scheduleEmails(req: Request, res: Response): Promise<void> {
  try {
    const {
      recipients,
      subject,
      body,
      startTime,
      delayBetweenEmails,
      hourlyLimit,
      senderEmail,
      userId,
    } = req.body;

    if (!Array.isArray(recipients) || recipients.length === 0) {
      res.status(400).json({ error: 'Recipients must be a non-empty array of email addresses' });
      return;
    }

    if (!subject || !body) {
      res.status(400).json({ error: 'Subject and body are required' });
      return;
    }

    const sender = senderEmail || getDefaultSenderEmail();
    const startTimestamp = startTime ? new Date(startTime).getTime() : Date.now();
    const staggerDelaySeconds = typeof delayBetweenEmails === 'number'
      ? delayBetweenEmails
      : config.rateLimit.minDelaySeconds;

    // If an hourly limit is provided in the request, we can update or use it
    if (typeof hourlyLimit === 'number' && hourlyLimit > 0) {
      config.rateLimit.maxEmailsPerHourPerSender = hourlyLimit;
    }

    const scheduledRecords: EmailRecord[] = [];

    // Calculate staggered scheduled time for each lead in the batch
    for (let i = 0; i < recipients.length; i++) {
      const recipient = String(recipients[i]).trim();
      if (!recipient) continue;

      const emailScheduledMs = startTimestamp + (i * staggerDelaySeconds * 1000);
      const emailScheduledIso = new Date(emailScheduledMs).toISOString();
      const emailId = 'email_' + Date.now() + '_' + Math.random().toString(36).substring(2, 8);

      const record: EmailRecord = {
        id: emailId,
        sender_email: sender,
        recipient_email: recipient,
        subject: subject,
        body: body,
        scheduled_time: emailScheduledIso,
        sent_time: null,
        status: 'scheduled',
        job_id: null,
        ethereal_preview_url: null,
        error_message: null,
        created_at: new Date().toISOString(),
      };

      // 1. Save to database
      await saveEmail(record);

      // 2. Schedule in BullMQ
      const jobId = await scheduleEmailJob(record, userId || 'default_user');
      record.job_id = jobId;

      // 3. Index in Elasticsearch as scheduled
      await indexEmail(record);

      scheduledRecords.push(record);
    }

    res.status(201).json({
      success: true,
      count: scheduledRecords.length,
      emails: scheduledRecords,
    });
  } catch (err: any) {
    console.error('[Controller] scheduleEmails error:', err);
    res.status(500).json({ error: err.message || 'Internal server error' });
  }
}

// Get list of scheduled emails
export async function getScheduled(req: Request, res: Response): Promise<void> {
  try {
    const list = await getScheduledEmails();
    res.json({ emails: list });
  } catch (err: any) {
    console.error('[Controller] getScheduled error:', err);
    res.status(500).json({ error: err.message });
  }
}

// Get list of sent/failed emails
export async function getSent(req: Request, res: Response): Promise<void> {
  try {
    const list = await getSentEmails();
    res.json({ emails: list });
  } catch (err: any) {
    console.error('[Controller] getSent error:', err);
    res.status(500).json({ error: err.message });
  }
}

// Search across all emails using Elasticsearch or DB fallback
export async function search(req: Request, res: Response): Promise<void> {
  try {
    const query = (req.query.q as string) || '';
    const results = await searchEmails(query);
    res.json({ query, results });
  } catch (err: any) {
    console.error('[Controller] search error:', err);
    res.status(500).json({ error: err.message });
  }
}

// Get live queue stats
export async function getQueueStats(req: Request, res: Response): Promise<void> {
  try {
    const counts = await emailQueue.getJobCounts(
      'waiting',
      'active',
      'completed',
      'failed',
      'delayed',
      'paused'
    );
    res.json({
      queue: 'email-scheduler',
      counts,
      config: {
        workerConcurrency: config.rateLimit.workerConcurrency,
        minDelaySeconds: config.rateLimit.minDelaySeconds,
        maxEmailsPerHour: config.rateLimit.maxEmailsPerHourPerSender,
      },
    });
  } catch (err: any) {
    console.error('[Controller] getQueueStats error:', err);
    res.status(500).json({ error: err.message });
  }
}
