import { EmailRecord, QueueStatsResponse, SlackStatusResponse } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export async function fetchScheduledEmails(): Promise<EmailRecord[]> {
  const res = await fetch(`${API_BASE}/emails/scheduled`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch scheduled emails');
  const data = await res.json();
  return data.emails || [];
}

export async function fetchSentEmails(): Promise<EmailRecord[]> {
  const res = await fetch(`${API_BASE}/emails/sent`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch sent emails');
  const data = await res.json();
  return data.emails || [];
}

export async function searchEmails(query: string): Promise<EmailRecord[]> {
  const res = await fetch(`${API_BASE}/emails/search?q=${encodeURIComponent(query)}`, {
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Failed to search emails');
  const data = await res.json();
  return data.results || [];
}

export interface SchedulePayload {
  recipients: string[];
  subject: string;
  body: string;
  startTime?: string;
  delayBetweenEmails?: number;
  hourlyLimit?: number;
  senderEmail?: string;
  userId?: string;
}

export async function scheduleEmailsApi(payload: SchedulePayload): Promise<any> {
  const res = await fetch(`${API_BASE}/emails/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to schedule emails');
  return data;
}

export async function fetchQueueStats(): Promise<QueueStatsResponse> {
  const res = await fetch(`${API_BASE}/queue/stats`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch queue stats');
  return res.json();
}

export async function fetchSlackStatus(): Promise<SlackStatusResponse> {
  const res = await fetch(`${API_BASE}/slack/status`, { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to fetch Slack status');
  return res.json();
}

export async function connectSlackWebhookApi(webhookUrl: string): Promise<any> {
  const res = await fetch(`${API_BASE}/slack/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ webhookUrl }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to connect Slack webhook');
  return data;
}

export async function disconnectSlackApi(): Promise<any> {
  const res = await fetch(`${API_BASE}/slack/disconnect`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  return res.json();
}

export async function testSlackAlertApi(): Promise<any> {
  const res = await fetch(`${API_BASE}/slack/test-alert`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Failed to send test alert');
  return data;
}

export async function fetchSlackAuthUrl(): Promise<string> {
  const res = await fetch(`${API_BASE}/slack/auth-url`);
  const data = await res.json();
  return data.url || '';
}
