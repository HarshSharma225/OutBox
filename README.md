# ReachInbox Email Job Scheduler

A full-stack email scheduler service and frontend dashboard built for the ReachInbox hiring assignment.

This project accepts email sending requests via API or dashboard, schedules them for execution at specific future timestamps using BullMQ delayed jobs (no cron jobs), enforces provider delay and hourly rate limits per sender, and delivers emails through Ethereal Email fake SMTP with live delivery preview URLs.

---

## Tech Stack

- **Backend**: Node.js, Express.js, TypeScript
- **Queue & Scheduling**: BullMQ backed by Redis
- **Database**: MySQL with schema migrations (and automatic persistent file storage fallback)
- **SMTP**: Ethereal Email (auto-generated test accounts with preview links)
- **Search**: Elasticsearch with automatic database search fallback
- **Queue Monitoring**: Bull-board live dashboard
- **Frontend**: Next.js 14 (App Router), React, Tailwind CSS, TypeScript
- **Integrations**: Google OAuth, Slack OAuth & Webhooks

---

## Architecture and How It Works

### 1. Job Scheduling Without Cron
The system strictly avoids OS cron jobs, `node-cron`, or agenda.
When a campaign or email is scheduled:
1. The email record is saved in the database with status `scheduled`.
2. A job is added to the BullMQ queue (`email-scheduler`) with a delay in milliseconds: `delay = Math.max(0, targetTime - Date.now())`.
3. The job ID is set deterministically to `job_${email.id}`, ensuring idempotency.
4. Redis persists the job and its timer. If the server crashes or restarts, BullMQ reads pending delayed jobs from Redis and executes them when their scheduled time arrives.
5. In the worker, before sending, the worker checks if the email status is already `sent` to ensure emails are never duplicated.

### 2. Throughput, Delays, and Hourly Rate Limiting
- **Worker Concurrency**: Configurable via `WORKER_CONCURRENCY` (default is 5). Multiple worker instances can run concurrently.
- **Delay Between Sends**: Configurable minimum delay (default 2 seconds) between individual sends to mimic email provider throttling. In the worker, a delay of `minDelaySeconds * 1000` ms is applied before calling the SMTP transport.
- **Hourly Rate Limiting**:
  - Configurable via `MAX_EMAILS_PER_HOUR_PER_SENDER` (default 200).
  - Uses an atomic Redis counter keyed by current hour window and sender: `ratelimit:${senderEmail}:${year}-${month}-${day}-${hour}`.
  - When a job is picked up, it increments the key using Redis `INCR` and sets a 2-hour TTL.
  - If `count <= limit`, the email sends normally.
  - If `count > limit`, the counter is decremented back. The job is **not dropped or failed**. Instead, the next hour window start time is calculated (`(currentHour + 1):00:00 UTC`), the email record is updated to `rescheduled`, and the job is re-added to BullMQ with a delay until that next hour window.
  - Order is preserved by staggering overflow jobs into that future window.

### 3. Slack Notifications on Rate Limit Hit
- Users can click "Connect Slack" in the dashboard.
- Supports both the standard Slack OAuth authorize flow and direct Incoming Webhook URLs for testing.
- When an hourly rate limit is exceeded for a sender, the system checks if a Slack integration is connected.
- If connected, it makes a live POST request to the Slack webhook with details about the sender, email count, and the next window time.
- If not connected, it skips without crashing. Disconnecting or reconnecting Slack works immediately without restarting or redeploying the backend.

### 4. Search via Elasticsearch
- When an email is scheduled or sent, it is indexed into the `reachinbox_emails` index in Elasticsearch.
- The `/api/emails/search?q=...` endpoint executes a multi-match query across recipient, subject, sender, and body.
- If Elasticsearch is offline or not installed, the service automatically falls back to database full-text search so the search input always works.

### 5. Live BullMQ Dashboard
- Mounted at `http://localhost:4000/admin/queues`.
- Exposes real-time job counts, active jobs, delayed jobs, completed jobs, and failed jobs.

---

## Getting Started

### Prerequisites
- Node.js (v18 or higher)
- npm
- Redis running on `127.0.0.1:6379` (or run via the included portable binary or Docker)

### 1. Start Redis
If you have Redis installed locally or via Docker:
```bash
docker compose up -d redis
```
Or if running standalone on Windows without Docker, use the included portable Redis:
```powershell
& ".\.bin\redis\redis-server.exe" --port 6379
```

### 2. Backend Setup
```bash
cd backend
npm install
npm run dev
```
The backend will boot on port 4000:
- API: `http://localhost:4000/api`
- Health check: `http://localhost:4000/health`
- BullMQ Live Dashboard: `http://localhost:4000/admin/queues`

On first run, it will automatically generate an Ethereal Email test account and print the login credentials and sender email in the console.

### 3. Frontend Setup
In a new terminal:
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Environment Configuration

Backend configuration options can be placed in `backend/.env`:

```env
PORT=4000
REDIS_HOST=127.0.0.1
REDIS_PORT=6379

# Relational Database (MySQL)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=reachinbox_scheduler

# Rate limiting and worker settings
MIN_DELAY_BETWEEN_EMAILS_SECONDS=2
MAX_EMAILS_PER_HOUR_PER_SENDER=200
WORKER_CONCURRENCY=5

# SMTP settings (optional - if omitted, Ethereal test account is auto-created)
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=

# Elasticsearch
ELASTICSEARCH_URL=http://localhost:9200

# Slack OAuth
SLACK_CLIENT_ID=
SLACK_CLIENT_SECRET=
SLACK_REDIRECT_URI=http://localhost:4000/api/slack/oauth/callback
```

---

## Verifying Features in the Dashboard

1. **Google Login**:
   - The top header shows user avatar, name, email, and a Logout button.
   - Clicking Sign In lets you connect with your Google account.

2. **Compose and Bulk Upload**:
   - Click "Compose New Email".
   - Upload `sample_leads.csv` (included in the root folder).
   - The modal detects and displays the number of extracted email leads.
   - Set start time, minimum delay between sends, and hourly rate limit.
   - Click "Schedule Campaign".

3. **Scheduled & Sent Tabs**:
   - Watch the emails appear in the "Scheduled Emails" tab.
   - As the worker processes them according to the delay, they move to the "Sent Emails" tab.
   - Click "View Email" on any sent email to open the live delivery preview on Ethereal.

4. **Testing Rate Limiting & Slack**:
   - Open Compose Modal, add 2 leads, and set "Hourly limit" to 1.
   - Email 1 will be sent immediately.
   - Email 2 will hit the rate limit and transition to `Rate Limit Deferred` (rescheduled to the next hour).
   - If you connected Slack via the "Connect Slack" button, you will receive an alert in your Slack channel.

5. **Testing Server Restart Persistence**:
   - Schedule an email 30 seconds into the future.
   - Stop the backend server (`Ctrl+C`).
   - Start the backend server again (`npm run dev`).
   - The delayed job remains in Redis and is executed at the exact scheduled time without being lost or duplicated.

6. **Testing 1,000 Emails Under Load**:
   - Run `node scripts/simulate_load.js` from the project root.
   - It schedules 1,000 delayed email jobs in BullMQ in ~5 seconds (~5.15ms per job).
   - Demonstrates that Redis stores all jobs safely, permits up to the configured hourly limit for the current hour window, and automatically reschedules remaining overflow jobs into subsequent hour windows without dropping any jobs or duplicating sends.
