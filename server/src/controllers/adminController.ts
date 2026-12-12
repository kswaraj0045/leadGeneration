import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { ImportService } from '../services/importService.js';
import { getDataJobsQueue } from '../jobs/queue.js';
import { processAsyncImportJob } from '../jobs/workers.js';
import { CreditService } from '../services/billingService.js';
import { reviewUpgradeRequestSchema, grantCreditsSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString, parseJsonObject } from '../lib/json.js';

export class AdminController {
  static async getStats(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const [
        totalCompanies,
        verifiedCompanies,
        totalUsers,
        adminUsers,
        totalOrganizations,
        importsCount,
        totalAuditLogs,
        auditLogs,
      ] = await Promise.all([
        prisma.company.count(),
        prisma.company.count({ where: { verificationStatus: 'VERIFIED' } }),
        prisma.user.count(),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.organization.count(),
        prisma.dataImport.count(),
        prisma.auditLog.count(),
        prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
      ]);

      res.json({
        success: true,
        data: {
          totalCompanies,
          verifiedCompanies,
          totalUsers,
          adminUsers,
          totalOrganizations,
          totalAuditLogs,
          companiesCount: totalCompanies,
          usersCount: totalUsers,
          orgsCount: totalOrganizations,
          importsCount,
          recentAuditLogs: auditLogs,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async listUsers(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const users = await prisma.user.findMany({
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          role: true,
          createdAt: true,
          organization: {
            select: { id: true, name: true, planCode: true },
          },
        },
      });

      res.json({
        success: true,
        data: users,
      });
    } catch (err) {
      next(err);
    }
  }

  static async listOrganizations(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const orgs = await prisma.organization.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { members: true, savedCompanies: true },
          },
        },
      });

      res.json({
        success: true,
        data: orgs,
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateOrgPlan(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { planCode } = req.body;

      if (!['BASIC', 'PRO', 'ENTERPRISE'].includes(planCode)) {
        res.status(400).json({ success: false, message: 'Invalid plan code' });
        return;
      }

      const updated = await prisma.organization.update({
        where: { id },
        data: { planCode },
      });

      await prisma.auditLog.create({
        data: {
          userId: req.user?.userId,
          userEmail: req.user?.email,
          action: 'ORG_PLAN_UPDATE',
          entityType: 'Organization',
          entityId: id,
          details: toJsonString({ orgName: updated.name, newPlan: planCode }, '{}'),
        },
      });

      res.json({
        success: true,
        message: `Plan updated to ${planCode}`,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async previewImport(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const csvText = req.body.csvContent;
      if (!csvText || typeof csvText !== 'string') {
        res.status(400).json({ success: false, message: 'CSV content string is required' });
        return;
      }

      const preview = await ImportService.previewCSV(csvText);

      res.json({
        success: true,
        data: preview,
      });
    } catch (err) {
      next(err);
    }
  }

  static async commitImport(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { validRows, fileName } = req.body;
      if (!Array.isArray(validRows) || validRows.length === 0) {
        res.status(400).json({ success: false, message: 'No valid rows to commit' });
        return;
      }

      const result = await ImportService.commitImport(
        validRows,
        req.user?.userId,
        req.user?.email,
        fileName
      );

      res.json({
        success: true,
        message: `Successfully imported ${result.importedCount} companies.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getAuditLogs(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const logs = await prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
      });

      res.json({
        success: true,
        data: logs.map((l) => ({
          ...l,
          details: l.details ? parseJsonObject(l.details) : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  }

  static async listUpgradeRequests(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const requests = await prisma.planUpgradeRequest.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          organization: {
            select: { id: true, name: true, planCode: true },
          },
        },
      });

      res.json({
        success: true,
        data: requests,
      });
    } catch (err) {
      next(err);
    }
  }

  static async reviewUpgradeRequest(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, notes } = reviewUpgradeRequestSchema.parse(req.body);

      const existing = await prisma.planUpgradeRequest.findUnique({
        where: { id },
        include: { organization: true },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: 'Upgrade request not found' });
        return;
      }

      if (existing.status !== 'PENDING') {
        res.status(400).json({ success: false, message: `Request is already ${existing.status}` });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const reviewed = await tx.planUpgradeRequest.update({
          where: { id },
          data: {
            status,
            notes: notes ?? existing.notes,
            reviewedByUserId: req.user?.userId,
            reviewedAt: new Date(),
          },
        });

        if (status === 'APPROVED') {
          await tx.organization.update({
            where: { id: existing.organizationId },
            data: { planCode: existing.requestedPlanCode },
          });
        }

        await tx.auditLog.create({
          data: {
            organizationId: existing.organizationId,
            userId: req.user?.userId,
            userEmail: req.user?.email,
            action: status === 'APPROVED' ? 'UPGRADE_REQUEST_APPROVED' : 'UPGRADE_REQUEST_REJECTED',
            entityType: 'PlanUpgradeRequest',
            entityId: id,
            details: toJsonString({
              orgName: existing.organization.name,
              fromPlan: existing.currentPlanCode,
              toPlan: existing.requestedPlanCode,
            }, '{}'),
          },
        });

        return reviewed;
      });

      res.json({
        success: true,
        message: `Upgrade request ${status.toLowerCase()}`,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async queueAsyncImport(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { csvContent, fileName = 'async_dataset_import.csv' } = req.body;
      if (!csvContent || typeof csvContent !== 'string') {
        res.status(400).json({ success: false, message: 'CSV content is required' });
        return;
      }

      const dataImport = await prisma.dataImport.create({
        data: {
          fileName,
          fileFormat: 'CSV',
          totalRows: 0,
          importedRows: 0,
          failedRows: 0,
          duplicateRows: 0,
          status: 'PENDING',
          createdByUserId: req.user?.userId,
        },
      });

      const payload = {
        dataImportId: dataImport.id,
        csvContent,
        fileName,
        userId: req.user?.userId || '',
        userEmail: req.user?.email || '',
      };

      const queue = getDataJobsQueue();
      if (queue) {
        await queue.add('async-csv-import', payload);
        res.status(202).json({
          success: true,
          message: 'CSV import queued for background processing.',
          data: { dataImport, queued: true },
        });
        return;
      }

      // Test/fallback mode without Redis queue active
      const summary = await processAsyncImportJob(payload);
      const updated = await prisma.dataImport.findUnique({ where: { id: dataImport.id } });
      res.status(201).json({
        success: true,
        message: `CSV import completed (${summary.importedRows} imported).`,
        data: { dataImport: updated, queued: false },
      });
    } catch (err) {
      next(err);
    }
  }

  static async listImports(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const imports = await prisma.dataImport.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
      });
      res.json({ success: true, data: imports });
    } catch (err) {
      next(err);
    }
  }

  static async grantCredits(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsed = grantCreditsSchema.parse(req.body);
      const result = await CreditService.grantCredits({
        organizationId: parsed.organizationId,
        adminUserId: req.user?.userId,
        adminEmail: req.user?.email,
        amount: parsed.amount,
        creditType: parsed.creditType,
        notes: parsed.notes,
      });
      res.status(201).json({
        success: true,
        message: `Granted ${parsed.amount} bonus credits to ${result.organization.name}.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async listQualityReports(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const reports = await prisma.dataQualityReport.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          contact: {
            select: {
              id: true,
              fullName: true,
              jobTitle: true,
              workEmail: true,
              emailStatus: true,
              company: { select: { id: true, name: true } },
            },
          },
          organization: { select: { name: true } },
          reportedBy: { select: { fullName: true, email: true } },
        },
      });
      res.json({ success: true, data: reports });
    } catch (err) {
      next(err);
    }
  }

  static async reviewQualityReport(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { status, suppressContact } = req.body as { status: 'RESOLVED' | 'DISMISSED'; suppressContact?: boolean };
      const existing = await prisma.dataQualityReport.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Quality report not found.' });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const rep = await tx.dataQualityReport.update({
          where: { id: existing.id },
          data: {
            status: status === 'DISMISSED' ? 'DISMISSED' : 'RESOLVED',
            reviewedByUserId: req.user?.userId,
            reviewedAt: new Date(),
          },
        });
        if (suppressContact) {
          await tx.contact.update({
            where: { id: existing.contactId },
            data: { isSuppressed: true },
          });
        }
        return rep;
      });

      res.json({ success: true, message: `Quality report ${updated.status.toLowerCase()}.`, data: updated });
    } catch (err) {
      next(err);
    }
  }
}
