import dotenv from 'dotenv';
import crypto from 'crypto';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1).default('file:./dev.db'),
  REDIS_ENABLED: z
    .string()
    .optional()
    .default('false')
    .transform((v) => v.toLowerCase() === 'true'),
  REDIS_URL: z.string().optional().default(''),
  JWT_SECRET: z.string().optional(),
  ENCRYPTION_KEY: z.string().optional(),
  JWT_EXPIRES_IN: z.string().default('7d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  HUBSPOT_CLIENT_ID: z.string().optional(),
  HUBSPOT_CLIENT_SECRET: z.string().optional(),
  HUBSPOT_REDIRECT_URI: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  LOG_LEVEL: z.string().default('info'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().default('VIASET Platform <noreply@viaset.io>'),
});

const parsedEnv = envSchema.safeParse(process.env);
if (!parsedEnv.success) {
  console.error('Invalid server environment configuration:', parsedEnv.error.flatten().fieldErrors);
  throw new Error('Server startup aborted due to invalid environment variables.');
}

const env = parsedEnv.data;

if (env.NODE_ENV === 'production' && (!env.JWT_SECRET || env.JWT_SECRET.trim().length < 16)) {
  throw new Error('FATAL: JWT_SECRET environment variable must be set (min 16 chars) in production.');
}

const resolvedJwtSecret =
  env.JWT_SECRET && env.JWT_SECRET.trim().length > 0
    ? env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

if (!env.JWT_SECRET && env.NODE_ENV !== 'test') {
  console.warn('[WARN] JWT_SECRET is not set in .env; using an ephemeral random secret for this session.');
}

export const config = {
  port: env.PORT,
  nodeEnv: env.NODE_ENV,
  databaseUrl: env.DATABASE_URL,
  redisEnabled: env.REDIS_ENABLED,
  redisUrl: env.REDIS_URL.trim(),
  jwtSecret: resolvedJwtSecret,
  encryptionKey: env.ENCRYPTION_KEY?.trim() || '',
  jwtExpiresIn: env.JWT_EXPIRES_IN,
  clientUrl: env.CLIENT_URL,
  hubspot: {
    clientId: env.HUBSPOT_CLIENT_ID || '',
    clientSecret: env.HUBSPOT_CLIENT_SECRET || '',
    redirectUri: env.HUBSPOT_REDIRECT_URI || `${env.CLIENT_URL}/app/settings?tab=crm`,
  },
  ai: {
    geminiApiKey: env.GEMINI_API_KEY?.trim() || '',
    openaiApiKey: env.OPENAI_API_KEY?.trim() || '',
  },
  observability: {
    sentryDsn: env.SENTRY_DSN?.trim() || '',
    logLevel: env.LOG_LEVEL,
  },
  smtp: {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    from: env.SMTP_FROM,
  },
};

export const SUBSCRIPTION_PLANS = {
  BASIC: {
    code: 'BASIC',
    name: 'Basic Starter',
    maxMonthlySearches: 50,
    maxSavedCompanies: 25,
    maxMonthlyExports: 5,
    maxMonthlyReveals: 10,
    maxTeamSeats: 2,
    canExportExcel: false,
    canAccessAdvancedFilters: false,
    priceMonthly: 0,
  },
  PRO: {
    code: 'PRO',
    name: 'Professional Tier',
    maxMonthlySearches: 500,
    maxSavedCompanies: 200,
    maxMonthlyExports: 50,
    maxMonthlyReveals: 150,
    maxTeamSeats: 10,
    canExportExcel: true,
    canAccessAdvancedFilters: true,
    priceMonthly: 499,
  },
  ENTERPRISE: {
    code: 'ENTERPRISE',
    name: 'Enterprise Intelligence',
    maxMonthlySearches: 5000,
    maxSavedCompanies: 2000,
    maxMonthlyExports: 500,
    maxMonthlyReveals: 1000,
    maxTeamSeats: 50,
    canExportExcel: true,
    canAccessAdvancedFilters: true,
    priceMonthly: 1499,
  },
} as const;
