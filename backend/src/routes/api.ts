import { Router } from 'express';
import {
  scheduleEmails,
  getScheduled,
  getSent,
  search,
  getQueueStats,
} from '../controllers/emailController';
import {
  getAuthUrl,
  oauthCallback,
  connectWebhook,
  getStatus,
  disconnect,
  testAlert,
} from '../controllers/slackController';

export const apiRouter = Router();

// Email Scheduling & Lists
apiRouter.post('/emails/schedule', scheduleEmails);
apiRouter.get('/emails/scheduled', getScheduled);
apiRouter.get('/emails/sent', getSent);
apiRouter.get('/emails/search', search);

// Live Queue Stats
apiRouter.get('/queue/stats', getQueueStats);

// Slack Integration
apiRouter.get('/slack/auth-url', getAuthUrl);
apiRouter.get('/slack/oauth/callback', oauthCallback);
apiRouter.post('/slack/webhook', connectWebhook);
apiRouter.get('/slack/status', getStatus);
apiRouter.post('/slack/disconnect', disconnect);
apiRouter.post('/slack/test-alert', testAlert);
