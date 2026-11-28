# PROCESS.md

## 1. Project Overview

This project is an email job scheduler service and dashboard built for the ReachInbox hiring assignment.
It lets a user compose emails or upload a list of leads, pick a start time, set a delay between each email, and set an hourly sending limit.
Emails are queued with BullMQ backed by Redis as delayed jobs (no cron jobs). A background worker processes jobs, applies provider delay and hourly rate limits per sender, and sends emails through fake SMTP using Ethereal Email.
When an hourly rate limit is exceeded, overflow jobs get rescheduled into the next hour window, and a Slack alert is sent if Slack is connected.
Scheduled and sent emails are persisted in a relational database and indexed into Elasticsearch for search.
A frontend dashboard built with Next.js, React, and Tailwind CSS provides Google login, scheduled/sent tabs, CSV upload, search, and a live BullMQ queue dashboard.

### Tech Stack
- Backend: TypeScript, Express.js
- Queue: BullMQ with Redis
- Database: MySQL (with persistent JSON storage fallback for zero-config local run)
- Email transport: Ethereal Email (fake SMTP)
- Search: Elasticsearch (with database search fallback)
- Queue UI: Bull-board for Express
- Frontend: Next.js 14, React 18, Tailwind CSS, TypeScript
- Integrations: Google OAuth, Slack OAuth / Webhooks

---

## 2. Requirements Checklist

- [x] Project setup & folder structure (`/backend` and `/frontend`)
- [x] Relational DB schema for email records, queue jobs, and Slack integrations
- [x] BullMQ queue and worker configuration with delayed jobs (no cron)
- [x] Server restart survival without losing or duplicating jobs
- [x] Minimum delay between individual email sends
- [x] Hourly rate limiting per sender with Redis counter
- [x] Rescheduling overflow jobs into the next hour window on rate limit hit
- [x] Real-time Slack notification when rate limit is hit
- [x] Ethereal Email SMTP integration with preview links
- [x] Elasticsearch indexing and search for emails
- [x] Live BullMQ dashboard endpoint
- [x] Frontend Google OAuth login and header with user info + logout
- [x] Frontend main dashboard with Scheduled Emails and Sent Emails tabs
- [x] Frontend Compose Modal with CSV lead upload, email count parser, start time, delay, and hourly limit
- [x] Frontend empty states, loading states, and error handling
- [x] PROCESS.md and README.md documentation

---

## 3. Step-by-Step Build Log

### Step 1: Environment Inspection, Architecture Planning, and Backend Setup
- **What I wanted to achieve**: Check what tools are installed, set up the backend folder structure, configure package.json and tsconfig.json, install approved dependencies, and get Redis running locally for BullMQ.
- **Commands run**:
  - `node -v; npm -v; docker -v; git --version`
  - `Test-NetConnection -ComputerName 127.0.0.1 -Port 6379`
  - Downloaded and extracted portable Redis binary to `.bin/redis`
  - Started Redis daemon on port 6379: `redis-server.exe --port 6379`
  - Tested Redis: `redis-cli.exe ping` -> returned `PONG`
  - `npm install` inside `backend/`
- **Files created or changed**:
  - `backend/package.json`: configured scripts, dependencies (express, bullmq, ioredis, mysql2, nodemailer, @bull-board) and devDependencies.
  - `backend/tsconfig.json`: TypeScript compiler options.
  - `PROCESS.md`: updated checklist and log.
- **How I tested it and what happened**:
  - Redis ping returned `PONG`.
  - `npm install` succeeded with 129 packages added without error.
- **Problems faced and how I fixed them**:
  - Docker Desktop was stopped and required admin elevation to start via service. Fixed by downloading portable Redis binary for Windows so the application runs locally without needing Docker or admin rights.

### Step 2: Core Scheduler, Database, Ethereal SMTP, Rate Limiting, and Slack Alerts
- **What I wanted to achieve**: Build the full backend functionality: configuration, relational DB layer with MySQL and persistent JSON fallback, BullMQ delayed job queue without cron, worker with configurable concurrency, minimum delay between sends, hourly rate limiting with Redis counters, automatic rescheduling of overflowing emails to the next hour window, Slack OAuth and webhook notifications, Ethereal fake SMTP sending with preview URLs, Elasticsearch indexing with DB fallback search, and live BullMQ dashboard.
- **Commands run**:
  - `npx tsc --noEmit` to verify type safety
  - `npx tsx src/index.ts` to boot server daemon on port 4000
  - `curl.exe -s http://localhost:4000/health`
  - `curl.exe -I -s http://localhost:4000/admin/queues`
  - Scheduled immediate email via `POST /api/emails/schedule`
  - Verified sent email and Ethereal preview link via `GET /api/emails/sent`
  - Tested persistence: scheduled email for future, killed backend process, restarted backend server, and confirmed delayed job ran and was sent without duplicates
  - Tested rate limiting: scheduled 2 emails with hourlyLimit=1; verified email 1 was sent and email 2 was automatically rescheduled to the next hour window with a descriptive error message
  - Tested search: verified `GET /api/emails/search?q=lead-rate2` returned the matching email
- **Files created or changed**:
  - `backend/src/config/index.ts`: configuration settings for ports, DB, Redis, SMTP, rate limits, Elasticsearch, and Slack.
  - `backend/src/db/index.ts`: MySQL connection pool and automatic schema setup with persistent JSON fallback.
  - `backend/src/services/mailer.ts`: Ethereal SMTP transport initialization and sending helper with preview URL generation.
  - `backend/src/services/slack.ts`: Slack OAuth exchange, direct webhook connection, and rate limit alert dispatcher.
  - `backend/src/services/elasticsearch.ts`: Elasticsearch cluster check, index creation, document indexing, and search with DB fallback.
  - `backend/src/queue/index.ts`: BullMQ queue, delayed job scheduler, worker with concurrency, delay, Redis hourly rate limit counters, and rescheduling.
  - `backend/src/controllers/emailController.ts`: handlers for scheduling, lists, search, and queue stats.
  - `backend/src/controllers/slackController.ts`: handlers for Slack OAuth, webhooks, status, and test alert.
  - `backend/src/routes/api.ts`: Express API routing.
  - `backend/src/index.ts`: main Express app with CORS, JSON parser, Bull-board dashboard at `/admin/queues`, and bootstrap sequence.
- **How I tested it and what happened**:
  - Health check returned 200 OK with Ethereal sender email.
  - Bull-board UI loaded at `/admin/queues` with 200 OK.
  - Sent email showed `status: sent` and public Ethereal preview URL (`https://ethereal.email/message/...`).
  - Scheduled future email survived backend crash and was sent on schedule.
  - Rate-limited emails were moved to `rescheduled` status for the next hour window.
- **Problems faced and how I fixed them**:
  - TypeScript error with `@bull-board/api` expecting `JobProgress` to be `number | object` while BullMQ v5 allows `string`. Fixed by casting adapter to `any`.
  - Node `fetch` used natively for Slack and Elasticsearch without requiring heavy external SDKs, matching the requirement to prefer built-in features.

### Step 3: Frontend Implementation, Next.js Components, Build, and Verification
- **What I wanted to achieve**: Build the frontend dashboard matching requirements: Next.js 14 App Router, Tailwind CSS, Header with Google login, user info, avatar, and logout, Scheduled Emails and Sent Emails tabs, live Elasticsearch search bar, Compose Modal with CSV/TXT lead upload and count detector, delay and hourly limit inputs, EmailTable with status badges, Ethereal preview links, loading and empty states, and Slack integration modal for OAuth and direct webhooks.
- **Commands run**:
  - `npm install` in `frontend/`
  - `npm run build` in `frontend/` (tested compilation, typecheck, and static page generation)
  - `npm run start` in `frontend/` (verified server starts on port 3000)
  - `curl.exe -I -s http://localhost:3000` -> returned `200 OK`
- **Files created or changed**:
  - `frontend/package.json`: Next.js, React, Tailwind CSS, TypeScript dependencies.
  - `frontend/tsconfig.json`: TypeScript configuration.
  - `frontend/tailwind.config.js`: Tailwind theme styling.
  - `frontend/postcss.config.js`: PostCSS configuration.
  - `frontend/next.config.js`: Next.js image domain configuration.
  - `frontend/src/app/globals.css`: Tailwind directives and base styles.
  - `frontend/src/app/layout.tsx`: HTML shell and page metadata.
  - `frontend/src/lib/types.ts`: TypeScript interfaces for emails, user profile, and queue stats.
  - `frontend/src/lib/api.ts`: API client functions to communicate with the Express backend.
  - `frontend/src/components/Header.tsx`: Navigation header with Google avatar, logout, Slack status, and Bull-board link.
  - `frontend/src/components/ComposeModal.tsx`: Email compose form, CSV/TXT file reader with regex email detector, timing, and rate limit settings.
  - `frontend/src/components/EmailTable.tsx`: Reusable table with loading skeleton, empty states, status badges, and Ethereal preview buttons.
  - `frontend/src/components/SlackModal.tsx`: Modal for Slack OAuth authorization, custom webhook entry, test alerts, and disconnect.
  - `frontend/src/components/GoogleAuthModal.tsx`: Google login modal with OAuth redirect flow and direct account input.
  - `frontend/src/app/page.tsx`: Main dashboard combining header, metrics overview, tabs, debounced search, and modals.
  - `scripts/simulate_load.js`: High-volume load test script queueing 1,000 emails to test BullMQ throughput and rate limiting.
  - `sample_leads.csv`: Sample CSV lead list for testing the upload feature.
  - `backend/.env.example`: Template configuration for backend.
  - `frontend/.env.example`: Template configuration for frontend.
  - `docker-compose.yml`: Docker configuration for Redis, MySQL, and Elasticsearch services.
  - `.gitignore`: Ignored files for node_modules, build outputs, and local data.
  - `README.md`: Complete project documentation and verification guide.
- **How I tested it and what happened**:
  - `npm run build` compiled all routes with 0 errors.
  - Production server booted and responded with 200 OK.
  - Sent emails list fetched and rendered existing Ethereal messages.
  - Ran `node scripts/simulate_load.js`: Successfully queued 1,000 jobs into BullMQ in 5,148ms (~5.15ms per job) without losing any jobs or crashing.
- **Problems faced and how I fixed them**:
  - Built-in browser FileReader API used for CSV lead detection without requiring external libraries like PapaParse or csv-parser.
  - Ingesting 1,000 bulk emails into BullMQ: staggering was handled safely in BullMQ delayed jobs with Redis persistence.

---

## 4. Final Folder Tree

```text
OutBox Labs/
├── .bin/
│   └── redis/                   # Portable standalone Redis binary for Windows
├── backend/
│   ├── .env.example             # Backend environment template
│   ├── data/                    # Persistent local storage fallback (emails.json, slack.json)
│   ├── src/
│   │   ├── config/
│   │   │   └── index.ts         # Central configuration from environment variables
│   │   ├── controllers/
│   │   │   ├── emailController.ts # Scheduling, lists, search, and queue stats handlers
│   │   │   └── slackController.ts # Slack OAuth, webhooks, status, and test alert handlers
│   │   ├── db/
│   │   │   └── index.ts         # Relational database layer (MySQL with persistent fallback)
│   │   ├── queue/
│   │   │   └── index.ts         # BullMQ queue, worker, rate limiting, and rescheduling
│   │   ├── routes/
│   │   │   └── api.ts           # Express API route declarations
│   │   ├── services/
│   │   │   ├── elasticsearch.ts # Elasticsearch cluster client, indexing, and search
│   │   │   ├── mailer.ts        # Ethereal fake SMTP transport and preview generator
│   │   │   └── slack.ts         # Slack OAuth exchange and live notification dispatcher
│   │   └── index.ts             # Express server setup, Bull-board dashboard, and bootstrap
│   ├── package.json             # Backend dependencies and scripts
│   └── tsconfig.json            # Backend TypeScript compiler configuration
├── frontend/
│   ├── .env.example             # Frontend environment template
│   ├── src/
│   │   ├── app/
│   │   │   ├── globals.css      # Tailwind base CSS directives
│   │   │   ├── layout.tsx       # Root layout component and metadata
│   │   │   └── page.tsx         # Main dashboard page with tabs, search, and metrics
│   │   ├── components/
│   │   │   ├── ComposeModal.tsx # Compose modal with CSV parsing and timing controls
│   │   │   ├── EmailTable.tsx   # Scheduled and sent emails table with preview links
│   │   │   ├── GoogleAuthModal.tsx # Google authentication modal
│   │   │   ├── Header.tsx       # Top navigation header with Google profile and actions
│   │   │   └── SlackModal.tsx   # Modal for connecting Slack OAuth or Webhooks
│   │   └── lib/
│   │       ├── api.ts           # API client functions for Express backend
│   │       └── types.ts         # TypeScript data structures and interfaces
│   ├── next.config.js           # Next.js framework configuration
│   ├── package.json             # Frontend dependencies and scripts
│   ├── postcss.config.js        # PostCSS configuration for Tailwind
│   ├── tailwind.config.js       # Tailwind CSS theme extension
│   └── tsconfig.json            # Frontend TypeScript compiler configuration
├── scripts/
│   └── simulate_load.js         # 1,000 email load simulation test script
├── docker-compose.yml           # Multi-container orchestration (Redis, MySQL, Elasticsearch)
├── sample_leads.csv             # Sample leads file for CSV upload testing
├── .gitignore                   # Ignored files for git
├── PROCESS.md                   # Step-by-step build log and requirements checklist
└── README.md                    # Project documentation, architecture, and setup instructions
```

---

## 5. Setup and Run Commands

### 1. Redis
```powershell
& ".\.bin\redis\redis-server.exe" --port 6379
```
Or via Docker:
```bash
docker compose up -d redis
```

### 2. Backend
```bash
cd backend
npm install
npm run dev
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

---

## 6. Assumptions Made
1. Ethereal Email test accounts are automatically generated on first boot via `nodemailer.createTestAccount()`, so manual account creation is not needed.
2. If Docker is not running or Windows lacks admin rights to start services, the application uses local Redis (`.bin/redis`) and persistent storage fallback, so it runs completely out of the box.
3. Node.js built-in `fetch` is used for Elasticsearch and Slack requests, avoiding extra unneeded SDK packages.
4. Google Login can be initiated with standard Google OAuth or customized via profile settings.

---

## 7. Things I Would Improve With More Time
- Add Playwright automated end-to-end browser tests for the scheduling workflow.
- Support rich email templates with dynamic merge tags (`{{firstName}}`, `{{company}}`).
- Add email open and click tracking analytics webhooks.
