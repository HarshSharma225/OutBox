import { Request, Response } from 'express';
import {
  getSlackAuthUrl,
  exchangeSlackCode,
  connectSlackWebhook,
  disconnectSlack,
  notifyRateLimitHit,
} from '../services/slack';
import { getSlackIntegration } from '../db';

export async function getAuthUrl(req: Request, res: Response): Promise<void> {
  const userId = (req.query.userId as string) || 'default_user';
  const url = getSlackAuthUrl(userId);
  res.json({ url });
}

export async function oauthCallback(req: Request, res: Response): Promise<void> {
  try {
    const code = req.query.code as string;
    const state = (req.query.state as string) || 'default_user';

    if (!code) {
      res.status(400).send('Missing code parameter from Slack');
      return;
    }

    await exchangeSlackCode(code, state);
    // Redirect back to frontend
    res.redirect('http://localhost:3000?slack=connected');
  } catch (err: any) {
    console.error('[Slack] OAuth callback error:', err);
    res.redirect(`http://localhost:3000?slack=error&message=${encodeURIComponent(err.message)}`);
  }
}

export async function connectWebhook(req: Request, res: Response): Promise<void> {
  try {
    const { webhookUrl, userId } = req.body;
    if (!webhookUrl || !webhookUrl.startsWith('https://hooks.slack.com/')) {
      res.status(400).json({ error: 'Please provide a valid Slack webhook URL' });
      return;
    }

    const integration = await connectSlackWebhook(webhookUrl, userId || 'default_user');
    res.json({ success: true, integration });
  } catch (err: any) {
    console.error('[Slack] connectWebhook error:', err);
    res.status(500).json({ error: err.message });
  }
}

export async function getStatus(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req.query.userId as string) || 'default_user';
    const integration = await getSlackIntegration(userId);
    res.json({
      connected: !!integration,
      integration: integration
        ? {
            id: integration.id,
            channel: integration.channel,
            connected_at: integration.connected_at,
          }
        : null,
    });
  } catch (err: any) {
    console.error('[Slack] getStatus error:', err);
    res.status(500).json({ error: err.message });
  }
}

export async function disconnect(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req.body.userId as string) || 'default_user';
    await disconnectSlack(userId);
    res.json({ success: true, message: 'Slack disconnected' });
  } catch (err: any) {
    console.error('[Slack] disconnect error:', err);
    res.status(500).json({ error: err.message });
  }
}

// Manually trigger a test rate limit alert to verify Slack connectivity
export async function testAlert(req: Request, res: Response): Promise<void> {
  try {
    const userId = (req.body.userId as string) || 'default_user';
    const nextHour = new Date();
    nextHour.setUTCHours(nextHour.getUTCHours() + 1);

    const sent = await notifyRateLimitHit({
      senderEmail: 'test-sender@reachinbox.ai',
      count: 200,
      limit: 200,
      nextWindow: nextHour.toISOString(),
      userId,
    });

    if (sent) {
      res.json({ success: true, message: 'Test alert sent to Slack successfully!' });
    } else {
      res.status(400).json({
        success: false,
        message: 'Could not send alert. Make sure Slack is connected first.',
      });
    }
  } catch (err: any) {
    console.error('[Slack] testAlert error:', err);
    res.status(500).json({ error: err.message });
  }
}
