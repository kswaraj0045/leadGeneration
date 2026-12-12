import { createApp } from './app.js';
import { config } from './config/index.js';
import { ensureDatabaseReady } from './lib/bootstrapDb.js';
import { isRedisConfigured, closeQueues } from './jobs/queue.js';
import { startBackgroundWorkers, stopBackgroundWorkers } from './jobs/workers.js';

async function bootstrap() {
  await ensureDatabaseReady();

  const app = createApp();
  const server = app.listen(config.port, () => {
    console.log(`====================================================`);
    console.log(`🚀 VIASET Intelligence Platform Backend API Online`);
    console.log(`📡 Port: ${config.port} | Mode: ${config.nodeEnv}`);
    console.log(`🗄️  Database: Embedded SQLite (${config.databaseUrl})`);
    console.log(`⚙️  Queue Mode: ${isRedisConfigured() ? 'Redis + BullMQ' : 'In-Process (Redis disabled)'}`);
    console.log(`🌐 Base URL: http://localhost:${config.port}/api/v1`);
    console.log(`====================================================`);

    if (isRedisConfigured()) {
      startBackgroundWorkers().catch((err) => {
        console.warn('[Workers] Failed to start Redis/BullMQ workers (continuing without background queue):', err?.message || err);
      });
    }
  });

  const shutdown = async () => {
    await stopBackgroundWorkers();
    await closeQueues();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('FATAL: Failed to start VIASET backend server:', err);
  process.exit(1);
});
