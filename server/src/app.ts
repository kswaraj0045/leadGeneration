import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import pinoHttpModule from 'pino-http';
import IORedis from 'ioredis';
import { config } from './config/index.js';
import prisma from './lib/prisma.js';
import { logger, initSentry } from './lib/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import { isRedisConfigured } from './jobs/queue.js';

import authRoutes from './routes/authRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import matchingRoutes from './routes/matchingRoutes.js';
import savedRoutes from './routes/savedRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import exportRoutes from './routes/exportRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import contactRoutes from './routes/contactRoutes.js';
import opportunityRoutes from './routes/opportunityRoutes.js';
import orgRoutes from './routes/orgRoutes.js';
import integrationsRoutes from './routes/integrationsRoutes.js';
import complianceRoutes from './routes/complianceRoutes.js';
import enrichRoutes from './routes/enrichRoutes.js';
import sequenceRoutes from './routes/sequenceRoutes.js';
import shortlistRoutes from './routes/shortlistRoutes.js';

export const createApp = () => {
  initSentry();
  const app = express();

  app.set('trust proxy', 1);

  // Structured HTTP Logging (pino)
  const pinoHttp: any = (pinoHttpModule as any).pinoHttp || (pinoHttpModule as any).default || pinoHttpModule;
  if (config.nodeEnv !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  // Security headers
  app.use(helmet());

  // CORS
  app.use(
    cors({
      origin: [config.clientUrl, 'http://localhost:5173', 'http://127.0.0.1:5173'],
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  const isTest = config.nodeEnv === 'test';

  // Rate limiters
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 10000 : 600,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.' },
  });

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: isTest ? 10000 : 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication attempts. Please try again later.' },
  });

  const matchingLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: isTest ? 10000 : 30,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Rate limit exceeded for matching queries. Please wait a moment.' },
  });

  app.use('/api', generalLimiter);
  app.use('/api/v1/auth/login', authLimiter);
  app.use('/api/v1/auth/register', authLimiter);
  app.use('/api/v1/auth/forgot-password', authLimiter);
  app.use('/api/v1/matching/query', matchingLimiter);

  // Liveness health check
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'VIASET Intelligence Platform API',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
    });
  });

  // Readiness health check (SQLite + optional Redis)
  app.get('/health/ready', async (_req, res) => {
    let dbUp = false;
    let redisStatus: string = 'disabled (in-process)';

    try {
      await prisma.$queryRaw`SELECT 1`;
      dbUp = true;
    } catch {
      dbUp = false;
    }

    const redisEnabled = isRedisConfigured();
    let redisOk = true;
    if (redisEnabled) {
      const pingRedis = new IORedis(config.redisUrl, {
        connectTimeout: 1500,
        maxRetriesPerRequest: 1,
        lazyConnect: true,
      });
      try {
        await pingRedis.connect();
        const pong = await pingRedis.ping();
        redisStatus = pong === 'PONG' ? 'up' : 'down';
        redisOk = pong === 'PONG';
      } catch {
        redisStatus = 'down';
        redisOk = false;
      } finally {
        await pingRedis.quit().catch(() => {});
      }
    }

    const ready = dbUp && redisOk;
    res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'degraded',
      checks: {
        database: dbUp ? 'up (sqlite)' : 'down',
        redis: redisStatus,
      },
      timestamp: new Date().toISOString(),
    });
  });

  // REST API Routes under /api/v1
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/companies', companyRoutes);
  app.use('/api/v1/matching', matchingRoutes);
  app.use('/api/v1/saved', savedRoutes);
  app.use('/api/v1/searches', searchRoutes);
  app.use('/api/v1/export', exportRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/contacts', contactRoutes);
  app.use('/api/v1/opportunities', opportunityRoutes);
  app.use('/api/v1/org', orgRoutes);
  app.use('/api/v1/integrations', integrationsRoutes);
  app.use('/api/v1/compliance', complianceRoutes);
  app.use('/api/v1/enrich', enrichRoutes);
  app.use('/api/v1/sequences', sequenceRoutes);
  app.use('/api/v1/shortlists', shortlistRoutes);

  // Fallback 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      success: false,
      message: `Cannot ${req.method} ${req.originalUrl}`,
    });
  });

  // Centralized Error Handler
  app.use(errorHandler);

  return app;
};
