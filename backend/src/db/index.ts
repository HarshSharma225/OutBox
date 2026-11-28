import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { config } from '../config';

export interface EmailRecord {
  id: string;
  sender_email: string;
  recipient_email: string;
  subject: string;
  body: string;
  scheduled_time: string; // ISO string
  sent_time: string | null;
  status: 'scheduled' | 'sent' | 'failed' | 'rescheduled';
  job_id: string | null;
  ethereal_preview_url: string | null;
  error_message: string | null;
  created_at: string;
}

export interface SlackIntegration {
  id: string;
  user_id: string;
  webhook_url: string;
  access_token: string | null;
  channel: string | null;
  connected_at: string;
}

// Global flag to know if MySQL is active or fallback storage is used
let isMysqlActive = false;
let mysqlPool: mysql.Pool | null = null;

// Fallback JSON file paths for local development
const dataDir = path.join(__dirname, '..', '..', 'data');
const emailsFile = path.join(dataDir, 'emails.json');
const slackFile = path.join(dataDir, 'slack.json');

// Ensure data directory and files exist for fallback mode
function ensureFallbackFiles() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(emailsFile)) {
    fs.writeFileSync(emailsFile, JSON.stringify([], null, 2));
  }
  if (!fs.existsSync(slackFile)) {
    fs.writeFileSync(slackFile, JSON.stringify([], null, 2));
  }
}

function readFallbackEmails(): EmailRecord[] {
  ensureFallbackFiles();
  try {
    const raw = fs.readFileSync(emailsFile, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function writeFallbackEmails(records: EmailRecord[]): void {
  ensureFallbackFiles();
  fs.writeFileSync(emailsFile, JSON.stringify(records, null, 2));
}

function readFallbackSlack(): SlackIntegration[] {
  ensureFallbackFiles();
  try {
    const raw = fs.readFileSync(slackFile, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function writeFallbackSlack(records: SlackIntegration[]): void {
  ensureFallbackFiles();
  fs.writeFileSync(slackFile, JSON.stringify(records, null, 2));
}

export async function initDb(): Promise<void> {
  try {
    // First try connecting to MySQL without database to ensure database exists
    const rootConn = await mysql.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
    });

    await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${config.db.database}\`;`);
    await rootConn.end();

    // Now create connection pool to the database
    mysqlPool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.database,
      waitForConnections: true,
      connectionLimit: 10,
    });

    // Create tables if not exists
    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS emails (
        id VARCHAR(64) PRIMARY KEY,
        sender_email VARCHAR(255) NOT NULL,
        recipient_email VARCHAR(255) NOT NULL,
        subject VARCHAR(500) NOT NULL,
        body TEXT NOT NULL,
        scheduled_time DATETIME NOT NULL,
        sent_time DATETIME NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'scheduled',
        job_id VARCHAR(128) NULL,
        ethereal_preview_url TEXT NULL,
        error_message TEXT NULL,
        created_at DATETIME NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await mysqlPool.query(`
      CREATE TABLE IF NOT EXISTS slack_integrations (
        id VARCHAR(64) PRIMARY KEY,
        user_id VARCHAR(255) NOT NULL,
        webhook_url TEXT NOT NULL,
        access_token TEXT NULL,
        channel VARCHAR(255) NULL,
        connected_at DATETIME NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    isMysqlActive = true;
    console.log('[DB] Connected to MySQL database:', config.db.database);
  } catch (err: any) {
    // If MySQL is not reachable or credentials failed, fall back to persistent JSON storage
    isMysqlActive = false;
    ensureFallbackFiles();
    console.log('[DB] MySQL connection not available (' + err.message + '). Using persistent local JSON store.');
  }
}

export async function saveEmail(email: EmailRecord): Promise<void> {
  if (isMysqlActive && mysqlPool) {
    await mysqlPool.query(
      `INSERT INTO emails (id, sender_email, recipient_email, subject, body, scheduled_time, sent_time, status, job_id, ethereal_preview_url, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
       status = VALUES(status),
       sent_time = VALUES(sent_time),
       ethereal_preview_url = VALUES(ethereal_preview_url),
       error_message = VALUES(error_message),
       scheduled_time = VALUES(scheduled_time);`,
      [
        email.id,
        email.sender_email,
        email.recipient_email,
        email.subject,
        email.body,
        new Date(email.scheduled_time),
        email.sent_time ? new Date(email.sent_time) : null,
        email.status,
        email.job_id,
        email.ethereal_preview_url,
        email.error_message,
        new Date(email.created_at),
      ]
    );
  } else {
    const list = readFallbackEmails();
    const index = list.findIndex((e) => e.id === email.id);
    if (index >= 0) {
      list[index] = email;
    } else {
      list.push(email);
    }
    writeFallbackEmails(list);
  }
}

export async function updateEmailStatus(
  id: string,
  status: 'scheduled' | 'sent' | 'failed' | 'rescheduled',
  details?: {
    sent_time?: string;
    scheduled_time?: string;
    ethereal_preview_url?: string | null;
    error_message?: string | null;
  }
): Promise<void> {
  if (isMysqlActive && mysqlPool) {
    const updates: string[] = ['status = ?'];
    const values: any[] = [status];

    if (details?.sent_time !== undefined) {
      updates.push('sent_time = ?');
      values.push(details.sent_time ? new Date(details.sent_time) : null);
    }
    if (details?.scheduled_time !== undefined) {
      updates.push('scheduled_time = ?');
      values.push(new Date(details.scheduled_time));
    }
    if (details?.ethereal_preview_url !== undefined) {
      updates.push('ethereal_preview_url = ?');
      values.push(details.ethereal_preview_url);
    }
    if (details?.error_message !== undefined) {
      updates.push('error_message = ?');
      values.push(details.error_message);
    }

    values.push(id);
    await mysqlPool.query(`UPDATE emails SET ${updates.join(', ')} WHERE id = ?`, values);
  } else {
    const list = readFallbackEmails();
    const item = list.find((e) => e.id === id);
    if (item) {
      item.status = status;
      if (details?.sent_time !== undefined) item.sent_time = details.sent_time;
      if (details?.scheduled_time !== undefined) item.scheduled_time = details.scheduled_time;
      if (details?.ethereal_preview_url !== undefined) item.ethereal_preview_url = details.ethereal_preview_url;
      if (details?.error_message !== undefined) item.error_message = details.error_message;
      writeFallbackEmails(list);
    }
  }
}

export async function getEmailById(id: string): Promise<EmailRecord | null> {
  if (isMysqlActive && mysqlPool) {
    const [rows] = await mysqlPool.query<any[]>('SELECT * FROM emails WHERE id = ?', [id]);
    if (rows && rows.length > 0) {
      return formatEmailRow(rows[0]);
    }
    return null;
  } else {
    const list = readFallbackEmails();
    return list.find((e) => e.id === id) || null;
  }
}

export async function getScheduledEmails(): Promise<EmailRecord[]> {
  if (isMysqlActive && mysqlPool) {
    const [rows] = await mysqlPool.query<any[]>(
      "SELECT * FROM emails WHERE status IN ('scheduled', 'rescheduled') ORDER BY scheduled_time ASC"
    );
    return (rows || []).map(formatEmailRow);
  } else {
    const list = readFallbackEmails();
    return list
      .filter((e) => e.status === 'scheduled' || e.status === 'rescheduled')
      .sort((a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime());
  }
}

export async function getSentEmails(): Promise<EmailRecord[]> {
  if (isMysqlActive && mysqlPool) {
    const [rows] = await mysqlPool.query<any[]>(
      "SELECT * FROM emails WHERE status IN ('sent', 'failed') ORDER BY sent_time DESC, created_at DESC"
    );
    return (rows || []).map(formatEmailRow);
  } else {
    const list = readFallbackEmails();
    return list
      .filter((e) => e.status === 'sent' || e.status === 'failed')
      .sort((a, b) => new Date(b.sent_time || b.created_at).getTime() - new Date(a.sent_time || a.created_at).getTime());
  }
}

export async function getAllEmails(): Promise<EmailRecord[]> {
  if (isMysqlActive && mysqlPool) {
    const [rows] = await mysqlPool.query<any[]>('SELECT * FROM emails ORDER BY created_at DESC');
    return (rows || []).map(formatEmailRow);
  } else {
    return readFallbackEmails();
  }
}

// Convert MySQL date objects back to ISO strings
function formatEmailRow(row: any): EmailRecord {
  return {
    id: row.id,
    sender_email: row.sender_email,
    recipient_email: row.recipient_email,
    subject: row.subject,
    body: row.body,
    scheduled_time: row.scheduled_time ? new Date(row.scheduled_time).toISOString() : '',
    sent_time: row.sent_time ? new Date(row.sent_time).toISOString() : null,
    status: row.status,
    job_id: row.job_id,
    ethereal_preview_url: row.ethereal_preview_url,
    error_message: row.error_message,
    created_at: row.created_at ? new Date(row.created_at).toISOString() : '',
  };
}

export async function saveSlackIntegration(integration: SlackIntegration): Promise<void> {
  if (isMysqlActive && mysqlPool) {
    await mysqlPool.query(
      `INSERT INTO slack_integrations (id, user_id, webhook_url, access_token, channel, connected_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
       webhook_url = VALUES(webhook_url),
       access_token = VALUES(access_token),
       channel = VALUES(channel),
       connected_at = VALUES(connected_at);`,
      [
        integration.id,
        integration.user_id,
        integration.webhook_url,
        integration.access_token,
        integration.channel,
        new Date(integration.connected_at),
      ]
    );
  } else {
    const list = readFallbackSlack();
    const index = list.findIndex((s) => s.user_id === integration.user_id);
    if (index >= 0) {
      list[index] = integration;
    } else {
      list.push(integration);
    }
    writeFallbackSlack(list);
  }
}

export async function getSlackIntegration(userId: string): Promise<SlackIntegration | null> {
  if (isMysqlActive && mysqlPool) {
    const [rows] = await mysqlPool.query<any[]>('SELECT * FROM slack_integrations WHERE user_id = ? LIMIT 1', [userId]);
    if (rows && rows.length > 0) {
      const r = rows[0];
      return {
        id: r.id,
        user_id: r.user_id,
        webhook_url: r.webhook_url,
        access_token: r.access_token,
        channel: r.channel,
        connected_at: new Date(r.connected_at).toISOString(),
      };
    }
    return null;
  } else {
    const list = readFallbackSlack();
    return list.find((s) => s.user_id === userId) || null;
  }
}

export async function deleteSlackIntegration(userId: string): Promise<void> {
  if (isMysqlActive && mysqlPool) {
    await mysqlPool.query('DELETE FROM slack_integrations WHERE user_id = ?', [userId]);
  } else {
    const list = readFallbackSlack().filter((s) => s.user_id !== userId);
    writeFallbackSlack(list);
  }
}
