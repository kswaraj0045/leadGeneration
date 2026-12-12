import { Queue, ConnectionOptions } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config/index.js';

export const QUEUE_NAMES = {
  SAVED_SEARCH_ALERTS: 'saved-search-alerts',
  DATA_JOBS: 'data-jobs',
  WEBHOOK_DELIVERY: 'webhook-delivery',
} as const;

let sharedRedis: IORedis | null = null;
let savedSearchQueue: Queue | null = null;
let dataJobsQueue: Queue | null = null;
let webhookQueue: Queue | null = null;

export function isRedisConfigured(): boolean {
  return Boolean(config.redisEnabled && config.redisUrl);
}

export function parseRedisConnection(): ConnectionOptions {
  try {
    const url = new URL(config.redisUrl);
    return {
      host: url.hostname || '127.0.0.1',
      port: Number(url.port || 6379),
      password: url.password || undefined,
      username: url.username || undefined,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    };
  } catch {
    return {
      host: '127.0.0.1',
      port: 6379,
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
    };
  }
}

export function getRedisClient(): IORedis | null {
  if (config.nodeEnv === 'test' || !isRedisConfigured()) return null;
  if (!sharedRedis) {
    sharedRedis = new IORedis(config.redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
    });
    sharedRedis.on('error', (err) => {
      console.warn('[Redis] Connection warning:', err.message);
    });
  }
  return sharedRedis;
}

export function getSavedSearchAlertsQueue(): Queue | null {
  if (config.nodeEnv === 'test' || !isRedisConfigured()) return null;
  if (!savedSearchQueue) {
    savedSearchQueue = new Queue(QUEUE_NAMES.SAVED_SEARCH_ALERTS, {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return savedSearchQueue;
}

export function getDataJobsQueue(): Queue | null {
  if (config.nodeEnv === 'test' || !isRedisConfigured()) return null;
  if (!dataJobsQueue) {
    dataJobsQueue = new Queue(QUEUE_NAMES.DATA_JOBS, {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 50,
        removeOnFail: 100,
      },
    });
  }
  return dataJobsQueue;
}

export function getWebhookQueue(): Queue | null {
  if (config.nodeEnv === 'test' || !isRedisConfigured()) return null;
  if (!webhookQueue) {
    webhookQueue = new Queue(QUEUE_NAMES.WEBHOOK_DELIVERY, {
      connection: parseRedisConnection(),
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
  }
  return webhookQueue;
}

export async function closeQueues(): Promise<void> {
  const closers: Promise<any>[] = [];
  if (savedSearchQueue) closers.push(savedSearchQueue.close());
  if (dataJobsQueue) closers.push(dataJobsQueue.close());
  if (webhookQueue) closers.push(webhookQueue.close());
  if (sharedRedis) closers.push(sharedRedis.quit().catch(() => {}));
  await Promise.allSettled(closers);
  savedSearchQueue = null;
  dataJobsQueue = null;
  webhookQueue = null;
  sharedRedis = null;
}
