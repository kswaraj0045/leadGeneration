import { Worker, Job } from 'bullmq';
import prisma from '../lib/prisma.js';
import { CompanyService } from '../services/companyService.js';
import { ImportService } from '../services/importService.js';
import { EmailService } from '../services/emailService.js';
import { WebhookService } from '../services/webhookService.js';
import { SequenceService } from '../services/sequenceService.js';
import { config } from '../config/index.js';
import { parseJsonObject } from '../lib/json.js';
import {
  QUEUE_NAMES,
  isRedisConfigured,
  parseRedisConnection,
  getSavedSearchAlertsQueue,
} from './queue.js';

let alertsWorker: Worker | null = null;
let dataJobsWorker: Worker | null = null;
let webhookWorker: Worker | null = null;

export async function processSavedSearchAlertJob(savedSearchId: string): Promise<{
  savedSearchId: string;
  matchCount: number;
  emailSent: boolean;
}> {
  const savedSearch = await prisma.savedSearch.findUnique({
    where: { id: savedSearchId },
    include: {
      user: { select: { id: true, email: true, fullName: true } },
      organization: { select: { id: true, name: true } },
    },
  });

  if (!savedSearch) {
    return { savedSearchId, matchCount: 0, emailSent: false };
  }

  const params = parseJsonObject<Record<string, any>>(savedSearch.queryParams, {});

  const result = await CompanyService.findCompanies({
    q: params.q || undefined,
    category: params.category || undefined,
    industry: params.industry || undefined,
    country: params.country || undefined,
    companyType: params.companyType || undefined,
    certification: params.certification || undefined,
    verificationStatus: params.verificationStatus || undefined,
    limit: 10,
  });

  const topNames = result.companies.slice(0, 5).map((c) => `- ${c.name} (${c.hqCity}, ${c.hqCountry}) [${c.verificationStatus}]`).join('\n');

  await EmailService.send({
    to: savedSearch.user.email,
    subject: `[VIASET Alert] "${savedSearch.name}" — ${result.pagination.total} matching suppliers`,
    text: [
      `Hello ${savedSearch.user.fullName},`,
      '',
      `Your saved intelligence search "${savedSearch.name}" (${savedSearch.alertFrequency}) matched ${result.pagination.total} companies on VIASET.`,
      topNames ? `\nTop matching suppliers:\n${topNames}` : '',
      `\nOpen VIASET Saved Searches: ${config.clientUrl}/app/searches`,
    ].join('\n'),
  });

  await prisma.savedSearch.update({
    where: { id: savedSearch.id },
    data: { lastRunAt: new Date() },
  });

  return {
    savedSearchId: savedSearch.id,
    matchCount: result.pagination.total,
    emailSent: true,
  };
}

export async function processDueSavedSearchAlerts(): Promise<number> {
  const now = Date.now();
  const candidates = await prisma.savedSearch.findMany({
    where: {
      alertFrequency: { in: ['DAILY', 'WEEKLY'] },
    },
    select: { id: true, alertFrequency: true, lastRunAt: true },
  });

  let processed = 0;
  for (const item of candidates) {
    const intervalMs = item.alertFrequency === 'WEEKLY' ? 7 * 86400000 : 86400000;
    const due = !item.lastRunAt || now - item.lastRunAt.getTime() >= intervalMs;
    if (due) {
      await processSavedSearchAlertJob(item.id);
      processed++;
    }
  }
  return processed;
}

export async function processAsyncImportJob(payload: {
  dataImportId: string;
  csvContent: string;
  fileName: string;
  userId: string;
  userEmail: string;
}): Promise<{ importedRows: number; duplicateRows: number; failedRows: number }> {
  try {
    const preview = await ImportService.previewCSV(payload.csvContent);

    let importedRows = 0;
    const errorSummary =
      preview.errorRows.length > 0
        ? `${preview.errorRows.length} rows skipped due to validation errors.`
        : null;

    if (preview.validRows.length > 0) {
      const committed = await ImportService.commitImport(
        preview.validRows,
        payload.userId,
        payload.userEmail,
        payload.fileName,
        payload.dataImportId,
        {
          totalRows: preview.totalRows,
          duplicateRows: preview.duplicateRows.length,
          failedRows: preview.errorRows.length,
          errorSummary,
        }
      );
      importedRows = committed.importedCount;
    } else {
      await prisma.dataImport.update({
        where: { id: payload.dataImportId },
        data: {
          totalRows: preview.totalRows,
          importedRows: 0,
          duplicateRows: preview.duplicateRows.length,
          failedRows: preview.errorRows.length,
          status: 'COMPLETED',
          completedAt: new Date(),
          errorSummary,
        },
      });
    }

    return {
      importedRows,
      duplicateRows: preview.duplicateRows.length,
      failedRows: preview.errorRows.length,
    };
  } catch (err: any) {
    await prisma.dataImport.update({
      where: { id: payload.dataImportId },
      data: {
        status: 'FAILED',
        completedAt: new Date(),
        errorSummary: err?.message || 'Async import failed.',
      },
    });
    throw err;
  }
}

export async function startBackgroundWorkers(): Promise<void> {
  if (config.nodeEnv === 'test' || !isRedisConfigured()) return;

  const connection = parseRedisConnection();

  if (!alertsWorker) {
    alertsWorker = new Worker(
      QUEUE_NAMES.SAVED_SEARCH_ALERTS,
      async (job: Job) => {
        if (job.name === 'run-single-alert' && job.data?.savedSearchId) {
          return processSavedSearchAlertJob(job.data.savedSearchId);
        }
        const alertsProcessed = await processDueSavedSearchAlerts();
        const sequenceStepsSent = await SequenceService.processDueSequenceSteps();
        return { alertsProcessed, sequenceStepsSent };
      },
      { connection }
    );
    alertsWorker.on('error', (err) => {
      console.warn('[BullMQ:alertsWorker]', err.message);
    });
  }

  if (!dataJobsWorker) {
    dataJobsWorker = new Worker(
      QUEUE_NAMES.DATA_JOBS,
      async (job: Job) => {
        if (job.name === 'async-csv-import') {
          return processAsyncImportJob(job.data);
        }
        return null;
      },
      { connection }
    );
    dataJobsWorker.on('error', (err) => {
      console.warn('[BullMQ:dataJobsWorker]', err.message);
    });
  }

  if (!webhookWorker) {
    webhookWorker = new Worker(
      QUEUE_NAMES.WEBHOOK_DELIVERY,
      async (job: Job) => {
        if (job.name === 'deliver-webhook' && job.data?.deliveryId) {
          return WebhookService.deliverWebhook(job.data.deliveryId);
        }
        return null;
      },
      { connection }
    );
    webhookWorker.on('error', (err) => {
      console.warn('[BullMQ:webhookWorker]', err.message);
    });
  }

  // Register recurring daily digest sweep (every 6 hours)
  const queue = getSavedSearchAlertsQueue();
  if (queue) {
    await queue
      .upsertJobScheduler(
        'sweep-due-alerts-repeatable',
        { every: 6 * 60 * 60 * 1000 },
        { name: 'sweep-due-alerts', data: {} }
      )
      .catch((err) => console.warn('[BullMQ] Failed to register repeatable alert sweep:', err.message));
  }
}

export async function stopBackgroundWorkers(): Promise<void> {
  const tasks: Promise<any>[] = [];
  if (alertsWorker) tasks.push(alertsWorker.close());
  if (dataJobsWorker) tasks.push(dataJobsWorker.close());
  if (webhookWorker) tasks.push(webhookWorker.close());
  await Promise.allSettled(tasks);
  alertsWorker = null;
  dataJobsWorker = null;
  webhookWorker = null;
}
