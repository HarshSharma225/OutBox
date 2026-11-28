// Central configuration file for the scheduler backend.
// Reads environment variables or falls back to sensible defaults.

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),

  // Redis connection for BullMQ
  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
  },

  // Relational Database configuration
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'reachinbox_scheduler',
  },

  // Rate limiting and throughput settings (configurable via env)
  rateLimit: {
    // Minimum delay between individual email sends in seconds
    minDelaySeconds: parseInt(process.env.MIN_DELAY_BETWEEN_EMAILS_SECONDS || '2', 10),
    // Maximum emails allowed per hour per sender
    maxEmailsPerHourPerSender: parseInt(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER || '200', 10),
    // BullMQ worker concurrency
    workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY || '5', 10),
  },

  // Ethereal SMTP configuration (can be left blank to auto-create a test account)
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },

  // Elasticsearch configuration
  elasticsearch: {
    url: process.env.ELASTICSEARCH_URL || 'http://localhost:9200',
    index: 'reachinbox_emails',
  },

  // Slack OAuth settings
  slack: {
    clientId: process.env.SLACK_CLIENT_ID || '',
    clientSecret: process.env.SLACK_CLIENT_SECRET || '',
    redirectUri: process.env.SLACK_REDIRECT_URI || 'http://localhost:4000/api/slack/oauth/callback',
  },
};
