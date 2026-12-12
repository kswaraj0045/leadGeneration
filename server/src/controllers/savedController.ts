import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { saveCompanySchema, updateSavedCompanySchema, assignLeadSchema, leadActivitySchema } from '../validators/index.js';
import { WebhookService } from '../services/webhookService.js';
import { AuthenticatedRequest } from '../types/index.js';
import { getCurrentYearMonth } from '../middleware/usage.js';
import { parseJsonObject } from '../lib/json.js';

function computeLeadScore(company: any, status: string): number {
  let score = 20;
  if (company.verificationStatus === 'VERIFIED') score += 25;
  else if (company.verificationStatus === 'CLAIMED') score += 15;

  const signalBoost = Math.min(
    30,
    Math.round(
      (company.intentSignals || []).reduce((acc: number, s: any) => acc + (s.strengthScore || 50) * 0.2, 0)
    )
  );
  score += signalBoost;

  const verifiedContacts = (company.contacts || []).filter((c: any) => c.emailStatus === 'VERIFIED' && !c.isSuppressed).length;
  score += Math.min(15, verifiedContacts * 7);

  if (status === 'APPROVED' || status === 'PARTNER' || status === 'SUPPLIER') score += 10;
  else if (status === 'CONTACTED' || status === 'EVALUATING') score += 5;

  return Math.min(100, Math.max(10, score));
}

export class SavedController {
  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const status = req.query.status as string;
      const where: any = { organizationId: req.user.organizationId };
      if (status && status !== 'ALL') {
        where.status = status;
      }

      const savedList = await prisma.savedCompany.findMany({
        where,
        orderBy: [{ leadScore: 'desc' }, { updatedAt: 'desc' }],
        include: {
          company: {
            include: {
              category: true,
              capabilities: true,
              certifications: true,
              intentSignals: {
                orderBy: { signalDate: 'desc' },
                take: 3,
              },
              _count: {
                select: { contacts: { where: { isSuppressed: false } } },
              },
            },
          },
          user: {
            select: { id: true, fullName: true, email: true },
          },
          owner: {
            select: { id: true, fullName: true, email: true },
          },
          activities: {
            orderBy: { createdAt: 'desc' },
            take: 10,
            include: {
              user: { select: { id: true, fullName: true } },
            },
          },
        },
      });

      res.json({
        success: true,
        data: savedList.map((sc) => ({
          ...sc,
          activities: sc.activities.map((a) => ({
            ...a,
            metadata: a.metadata ? parseJsonObject(a.metadata) : null,
          })),
        })),
      });
    } catch (err) {
      next(err);
    }
  }

  static async listTeamMembers(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const members = await prisma.user.findMany({
        where: { organizationId: req.user.organizationId },
        orderBy: { fullName: 'asc' },
        select: { id: true, fullName: true, email: true, role: true },
      });

      res.json({ success: true, data: members });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const data = saveCompanySchema.parse(req.body);
      const orgId = req.user.organizationId;
      const yearMonth = getCurrentYearMonth();

      const saved = await prisma.$transaction(async (tx) => {
        const companyForScore = await tx.company.findUnique({
          where: { id: data.companyId },
          include: {
            intentSignals: { take: 5 },
            contacts: { where: { isSuppressed: false }, select: { emailStatus: true, isSuppressed: true } },
          },
        });

        if (!companyForScore) {
          throw new Error('Company not found');
        }

        const leadScore = computeLeadScore(companyForScore, data.status);
        const existing = await tx.savedCompany.findUnique({
          where: { organizationId_companyId: { organizationId: orgId, companyId: data.companyId } },
          select: { id: true, status: true, ownerUserId: true },
        });

        const record = await tx.savedCompany.upsert({
          where: {
            organizationId_companyId: {
              organizationId: orgId,
              companyId: data.companyId,
            },
          },
          update: {
            status: data.status,
            notes: data.notes,
            tags: data.tags,
            leadScore,
            userId: req.user!.userId,
          },
          create: {
            organizationId: orgId,
            userId: req.user!.userId,
            ownerUserId: req.user!.userId,
            companyId: data.companyId,
            status: data.status,
            leadScore,
            notes: data.notes,
            tags: data.tags,
          },
          include: {
            company: true,
            owner: { select: { id: true, fullName: true, email: true } },
          },
        });

        await tx.leadActivity.create({
          data: {
            savedCompanyId: record.id,
            userId: req.user!.userId,
            activityType: existing ? 'STAGE_CHANGED' : 'SAVED',
            description: existing
              ? `Updated stage to ${data.status}.`
              : `Saved ${companyForScore.name} to workspace (${data.status}).`,
          },
        });

        const totalSaved = await tx.savedCompany.count({ where: { organizationId: orgId } });
        await tx.monthlyUsage.upsert({
          where: { organizationId_yearMonth: { organizationId: orgId, yearMonth } },
          update: { savedCompaniesCount: totalSaved },
          create: {
            organizationId: orgId,
            yearMonth,
            searchesUsed: 0,
            exportsUsed: 0,
            revealsUsed: 0,
            savedCompaniesCount: totalSaved,
          },
        });

        return record;
      });

      await WebhookService.dispatchEvent(orgId, 'lead.saved', {
        savedCompanyId: saved.id,
        companyId: saved.companyId,
        status: saved.status,
        leadScore: saved.leadScore,
      }).catch(() => {});

      res.status(201).json({
        success: true,
        message: 'Company saved to workspace pipeline',
        data: saved,
      });
    } catch (err) {
      next(err);
    }
  }

  static async update(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const data = updateSavedCompanySchema.parse(req.body);

      const existing = await prisma.savedCompany.findUnique({
        where: { id },
        include: {
          company: {
            include: {
              intentSignals: { take: 5 },
              contacts: { where: { isSuppressed: false }, select: { emailStatus: true, isSuppressed: true } },
            },
          },
        },
      });

      if (!existing || existing.organizationId !== req.user?.organizationId) {
        res.status(404).json({ success: false, message: 'Saved record not found or unauthorized' });
        return;
      }

      const nextStatus = data.status || existing.status;
      const leadScore = computeLeadScore(existing.company, nextStatus);

      const updated = await prisma.$transaction(async (tx) => {
        const rec = await tx.savedCompany.update({
          where: { id },
          data: {
            ...(data.status ? { status: data.status } : {}),
            ...(data.notes !== undefined ? { notes: data.notes } : {}),
            ...(data.tags !== undefined ? { tags: data.tags } : {}),
            leadScore,
          },
          include: {
            company: true,
            owner: { select: { id: true, fullName: true, email: true } },
          },
        });

        if (data.status && data.status !== existing.status) {
          await tx.leadActivity.create({
            data: {
              savedCompanyId: id,
              userId: req.user!.userId,
              activityType: 'STAGE_CHANGED',
              description: `Moved lead stage from ${existing.status} to ${data.status}.`,
            },
          });
        } else if (data.notes !== undefined && data.notes !== existing.notes) {
          await tx.leadActivity.create({
            data: {
              savedCompanyId: id,
              userId: req.user!.userId,
              activityType: 'NOTE_ADDED',
              description: 'Updated internal evaluation notes.',
            },
          });
        }

        return rec;
      });

      res.json({
        success: true,
        message: 'Saved record updated successfully',
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async assignLead(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { ownerUserId } = assignLeadSchema.parse(req.body);

      const existing = await prisma.savedCompany.findUnique({ where: { id } });
      if (!existing || existing.organizationId !== req.user?.organizationId) {
        res.status(404).json({ success: false, message: 'Saved lead not found or unauthorized' });
        return;
      }

      let assigneeName = 'Unassigned';
      if (ownerUserId) {
        const member = await prisma.user.findUnique({
          where: { id: ownerUserId },
          select: { id: true, fullName: true, organizationId: true },
        });
        if (!member || member.organizationId !== req.user.organizationId) {
          res.status(400).json({ success: false, message: 'Assignee must belong to your organization.' });
          return;
        }
        assigneeName = member.fullName;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const rec = await tx.savedCompany.update({
          where: { id },
          data: { ownerUserId },
          include: {
            owner: { select: { id: true, fullName: true, email: true } },
          },
        });

        await tx.leadActivity.create({
          data: {
            savedCompanyId: id,
            userId: req.user!.userId,
            activityType: 'ASSIGNED',
            description: ownerUserId ? `Assigned lead owner to ${assigneeName}.` : 'Cleared lead owner assignment.',
          },
        });

        return rec;
      });

      res.json({
        success: true,
        message: 'Lead assignment updated',
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async listActivities(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const existing = await prisma.savedCompany.findUnique({ where: { id }, select: { organizationId: true } });
      if (!existing || existing.organizationId !== req.user?.organizationId) {
        res.status(404).json({ success: false, message: 'Saved lead not found' });
        return;
      }

      const activities = await prisma.leadActivity.findMany({
        where: { savedCompanyId: id },
        orderBy: { createdAt: 'desc' },
        take: 30,
        include: {
          user: { select: { id: true, fullName: true } },
        },
      });

      res.json({
        success: true,
        data: activities.map((a) => ({
          ...a,
          metadata: a.metadata ? parseJsonObject(a.metadata) : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  }

  static async addActivity(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const data = leadActivitySchema.parse(req.body);
      const existing = await prisma.savedCompany.findUnique({ where: { id }, select: { organizationId: true } });
      if (!existing || existing.organizationId !== req.user?.organizationId) {
        res.status(404).json({ success: false, message: 'Saved lead not found' });
        return;
      }

      const activity = await prisma.leadActivity.create({
        data: {
          savedCompanyId: id,
          userId: req.user!.userId,
          activityType: data.activityType,
          description: data.description,
        },
        include: {
          user: { select: { id: true, fullName: true } },
        },
      });

      res.status(201).json({ success: true, data: activity });
    } catch (err) {
      next(err);
    }
  }

  static async remove(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;

      const existing = await prisma.savedCompany.findUnique({
        where: { id },
      });

      if (!existing || existing.organizationId !== req.user?.organizationId) {
        res.status(404).json({ success: false, message: 'Saved record not found' });
        return;
      }

      const orgId = req.user.organizationId;
      const yearMonth = getCurrentYearMonth();

      await prisma.$transaction(async (tx) => {
        await tx.savedCompany.delete({ where: { id } });
        const totalSaved = await tx.savedCompany.count({ where: { organizationId: orgId } });
        await tx.monthlyUsage.upsert({
          where: { organizationId_yearMonth: { organizationId: orgId, yearMonth } },
          update: { savedCompaniesCount: totalSaved },
          create: {
            organizationId: orgId,
            yearMonth,
            searchesUsed: 0,
            exportsUsed: 0,
            revealsUsed: 0,
            savedCompaniesCount: totalSaved,
          },
        });
      });

      res.json({
        success: true,
        message: 'Company removed from saved list',
      });
    } catch (err) {
      next(err);
    }
  }
}
