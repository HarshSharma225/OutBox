import { config } from '../config';
import { getSlackIntegration, saveSlackIntegration, deleteSlackIntegration, SlackIntegration } from '../db';

// Builds the Slack OAuth 2.0 authorization URL
export function getSlackAuthUrl(state: string = 'default_user'): string {
  if (!config.slack.clientId) {
    // If client ID is not configured yet, return empty or instructions
    return '';
  }

  const params = new URLSearchParams({
    client_id: config.slack.clientId,
    scope: 'incoming-webhook,chat:write',
    redirect_uri: config.slack.redirectUri,
    state: state,
  });

  return `https://slack.com/oauth/v2/authorize?${params.toString()}`;
}

// Exchanges the authorization code received from Slack callback for tokens
export async function exchangeSlackCode(code: string, userId: string = 'default_user'): Promise<SlackIntegration> {
  const params = new URLSearchParams({
    code: code,
    client_id: config.slack.clientId,
    client_secret: config.slack.clientSecret,
    redirect_uri: config.slack.redirectUri,
  });

  const response = await fetch('https://slack.com/api/oauth.v2.access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  const data = await response.json() as any;

  if (!data.ok) {
    throw new Error(`Slack OAuth error: ${data.error || 'Failed to exchange token'}`);
  }

  const webhookUrl = data.incoming_webhook?.url || '';
  const accessToken = data.access_token || null;
  const channel = data.incoming_webhook?.channel || null;

  const integration: SlackIntegration = {
    id: 'slack_' + Date.now(),
    user_id: userId,
    webhook_url: webhookUrl,
    access_token: accessToken,
    channel: channel,
    connected_at: new Date().toISOString(),
  };

  await saveSlackIntegration(integration);
  console.log('[Slack] Connected Slack for user:', userId, 'Channel:', channel);
  return integration;
}

// Connect a webhook directly (useful for testing or direct webhook configurations)
export async function connectSlackWebhook(webhookUrl: string, userId: string = 'default_user'): Promise<SlackIntegration> {
  const integration: SlackIntegration = {
    id: 'slack_' + Date.now(),
    user_id: userId,
    webhook_url: webhookUrl,
    access_token: null,
    channel: 'incoming-webhook',
    connected_at: new Date().toISOString(),
  };

  await saveSlackIntegration(integration);
  console.log('[Slack] Saved custom webhook for user:', userId);
  return integration;
}

export async function disconnectSlack(userId: string = 'default_user'): Promise<void> {
  await deleteSlackIntegration(userId);
  console.log('[Slack] Disconnected Slack for user:', userId);
}

// Sends a real message to Slack when hourly rate limit is reached
export async function notifyRateLimitHit(params: {
  senderEmail: string;
  count: number;
  limit: number;
  nextWindow: string;
  userId?: string;
}): Promise<boolean> {
  const userId = params.userId || 'default_user';
  const integration = await getSlackIntegration(userId);

  if (!integration || !integration.webhook_url) {
    console.log('[Slack] No Slack integration connected for user:', userId, '- skipping notification.');
    return false;
  }

  try {
    const payload = {
      text: `ReachInbox Scheduler Alert: Hourly rate limit hit for sender ${params.senderEmail}`,
      blocks: [
        {
          type: 'header',
          text: {
            type: 'plain_text',
            text: 'Hourly Rate Limit Reached',
            emoji: true,
          },
        },
        {
          type: 'section',
          fields: [
            {
              type: 'mrkdwn',
              text: `*Sender:*\n${params.senderEmail}`,
            },
            {
              type: 'mrkdwn',
              text: `*Emails Sent This Hour:*\n${params.count} / ${params.limit}`,
            },
          ],
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `*Action Taken:* Remaining emails will be deferred and rescheduled starting at *${params.nextWindow}*.`,
          },
        },
      ],
    };

    const res = await fetch(integration.webhook_url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      console.log('[Slack] Sent rate limit alert to Slack successfully for', params.senderEmail);
      return true;
    } else {
      const errorText = await res.text();
      console.error('[Slack] Failed to send rate limit alert to Slack:', res.status, errorText);
      return false;
    }
  } catch (err: any) {
    console.error('[Slack] Error sending rate limit notification:', err.message);
    return false;
  }
}
