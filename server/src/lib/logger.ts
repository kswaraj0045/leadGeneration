import pino from 'pino';
import * as Sentry from '@sentry/node';
import { config } from '../config/index.js';

export const logger = pino({
  level: config.nodeEnv === 'test' ? 'silent' : config.observability.logLevel,
  base: {
    service: 'viaset-api',
    env: config.nodeEnv,
  },
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-api-key"]'],
    censor: '[REDACTED]',
  },
});

let sentryInitialized = false;

export function initSentry(): void {
  if (sentryInitialized || !config.observability.sentryDsn || config.nodeEnv === 'test') {
    return;
  }
  Sentry.init({
    dsn: config.observability.sentryDsn,
    environment: config.nodeEnv,
    tracesSampleRate: 0.1,
  });
  sentryInitialized = true;
  logger.info('Sentry observability initialized');
}

export function captureError(err: unknown, context?: Record<string, any>): void {
  if (sentryInitialized) {
    Sentry.captureException(err, { extra: context });
  }
  if (config.nodeEnv !== 'test') {
    logger.error({ err, ...context }, 'Unhandled application error');
  }
}
