export interface EmailRecord {
  id: string;
  sender_email: string;
  recipient_email: string;
  subject: string;
  body: string;
  scheduled_time: string;
  sent_time: string | null;
  status: 'scheduled' | 'sent' | 'failed' | 'rescheduled';
  job_id: string | null;
  ethereal_preview_url: string | null;
  error_message: string | null;
  created_at: string;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar: string;
}

export interface QueueCounts {
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: number;
}

export interface QueueStatsResponse {
  queue: string;
  counts: QueueCounts;
  config: {
    workerConcurrency: number;
    minDelaySeconds: number;
    maxEmailsPerHour: number;
  };
}

export interface SlackStatusResponse {
  connected: boolean;
  integration: {
    id: string;
    channel: string | null;
    connected_at: string;
  } | null;
}
