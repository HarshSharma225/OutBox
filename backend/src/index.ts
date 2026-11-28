import express, { Request, Response, NextFunction } from 'express';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { config } from './config';
import { initDb } from './db';
import { initMailer, getDefaultSenderEmail } from './services/mailer';
import { initElasticsearch } from './services/elasticsearch';
import { emailQueue, initWorker } from './queue';
import { apiRouter } from './routes/api';

const app = express();

// Simple built-in CORS middleware (no extra npm package needed)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
    return;
  }
  next();
});

// JSON request body parser
app.use(express.json());

// Set up Live BullMQ Dashboard using @bull-board
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/admin/queues');

createBullBoard({
  queues: [new BullMQAdapter(emailQueue) as any],
  serverAdapter: serverAdapter,
});

app.use('/admin/queues', serverAdapter.getRouter());

// Mount API routes
app.use('/api', apiRouter);

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    senderEmail: getDefaultSenderEmail(),
  });
});

// Start the server and initialize dependencies
async function startServer() {
  console.log('--- Starting ReachInbox Email Scheduler Backend ---');

  // 1. Initialize Relational DB
  await initDb();

  // 2. Initialize Ethereal Mailer
  await initMailer();

  // 3. Initialize Elasticsearch
  await initElasticsearch();

  // 4. Start BullMQ background worker
  initWorker();
  console.log(`[Worker] Started BullMQ worker with concurrency: ${config.rateLimit.workerConcurrency}`);

  // 5. Start Express listening
  app.listen(config.port, () => {
    console.log(`[Server] Scheduler backend listening on port ${config.port}`);
    console.log(`[Server] Live BullMQ dashboard: http://localhost:${config.port}/admin/queues`);
    console.log(`[Server] API endpoints ready at http://localhost:${config.port}/api`);
  });
}

startServer().catch((err) => {
  console.error('[Server] Fatal startup error:', err);
  process.exit(1);
});
