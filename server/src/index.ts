import { createApp } from './app.js';
import { config } from './config/index.js';
import { startBackgroundWorkers, stopBackgroundWorkers } from './jobs/workers.js';
import { closeQueues } from './jobs/queue.js';

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`====================================================`);
  console.log(`🚀 VIASET Intelligence Platform Backend API Online`);
  console.log(`📡 Port: ${config.port} | Mode: ${config.nodeEnv}`);
  console.log(`🌐 Base URL: http://localhost:${config.port}/api/v1`);
  console.log(`====================================================`);

  startBackgroundWorkers().catch((err) => {
    console.warn('[Workers] Failed to start Redis/BullMQ workers (continuing without background queue):', err?.message || err);
  });
});

const shutdown = async () => {
  await stopBackgroundWorkers();
  await closeQueues();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
