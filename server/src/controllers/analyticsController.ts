import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { SUBSCRIPTION_PLANS } from '../config/index.js';
import { CreditService, activeBillingProvider } from '../services/billingService.js';
import { toJsonString } from '../lib/json.js';
import { upgradeRequestSchema } from '../validators/index.js';

export class AnalyticsController {
  static async getOverview(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const [
        totalCompanies,
        verifiedCompanies,
        claimedCompanies,
        unverifiedCompanies,
        industries,
        countriesRaw,
        companyTypesRaw,
        topCapabilitiesRaw,
      ] = await Promise.all([
        prisma.company.count(),
        prisma.company.count({ where: { verificationStatus: 'VERIFIED' } }),
        prisma.company.count({ where: { verificationStatus: 'CLAIMED' } }),
        prisma.company.count({ where: { verificationStatus: 'UNVERIFIED' } }),
        prisma.industry.findMany({
          select: {
            name: true,
            slug: true,
            categories: {
              select: {
                name: true,
                slug: true,
                _count: { select: { companies: true } },
              },
            },
          },
        }),
        prisma.company.groupBy({
          by: ['hqCountry'],
          _count: { id: true },
          orderBy: { _count: { id: 'desc' } },
          take: 8,
        }),
        prisma.company.groupBy({
          by: ['companyType'],
          _count: { id: true },
          orderBy: { _count: { id: 'desc' } },
        }),
        prisma.companyCapability.groupBy({
          by: ['capabilityType'],
          _count: { id: true },
          orderBy: { _count: { id: 'desc' } },
        }),
      ]);

      const categoryDistribution = industries.map((ind) => ({
        industry: ind.name,
        companyCount: ind.categories.reduce((acc, c) => acc + c._count.companies, 0),
        categories: ind.categories.map((c) => ({ name: c.name, count: c._count.companies })),
      }));

      const countryDistribution = countriesRaw.map((c) => ({
        country: c.hqCountry,
        count: c._count.id,
      }));

      const typeDistribution = companyTypesRaw.map((t) => ({
        type: t.companyType,
        count: t._count.id,
      }));

      res.json({
        success: true,
        data: {
          kpis: {
            totalCompanies,
            verifiedCompanies,
            claimedCompanies,
            unverifiedCompanies,
            verificationRate: totalCompanies > 0 ? Math.round((verifiedCompanies / totalCompanies) * 100) : 0,
            industriesCount: industries.length,
            countriesCount: countriesRaw.length,
          },
          categoryDistribution,
          countryDistribution,
          typeDistribution,
          topCapabilityTypes: topCapabilitiesRaw.map((cap) => ({ type: cap.capabilityType, count: cap._count.id })),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async getUsage(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const org = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: { planCode: true, name: true, bonusRevealCredits: true },
      });

      const planCode = (org?.planCode as keyof typeof SUBSCRIPTION_PLANS) || 'BASIC';
      const plan = SUBSCRIPTION_PLANS[planCode] || SUBSCRIPTION_PLANS.BASIC;

      const now = new Date();
      const yearMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      let usage = await prisma.monthlyUsage.findUnique({
        where: {
          organizationId_yearMonth: {
            organizationId: req.user.organizationId,
            yearMonth,
          },
        },
      });

      const [savedCount, teamSeatsUsed] = await Promise.all([
        prisma.savedCompany.count({ where: { organizationId: req.user.organizationId } }),
        prisma.user.count({ where: { organizationId: req.user.organizationId } }),
      ]);

      res.json({
        success: true,
        data: {
          planCode,
          planName: plan.name,
          bonusRevealCredits: org?.bonusRevealCredits || 0,
          limits: {
            maxMonthlySearches: plan.maxMonthlySearches,
            maxSavedCompanies: plan.maxSavedCompanies,
            maxMonthlyExports: plan.maxMonthlyExports,
            maxMonthlyReveals: plan.maxMonthlyReveals,
            maxTeamSeats: plan.maxTeamSeats,
            canExportExcel: plan.canExportExcel,
            canAccessAdvancedFilters: plan.canAccessAdvancedFilters,
          },
          currentMonth: {
            yearMonth,
            searchesUsed: usage?.searchesUsed || 0,
            exportsUsed: usage?.exportsUsed || 0,
            revealsUsed: usage?.revealsUsed || 0,
            savedCompaniesCount: savedCount,
            teamSeatsUsed,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async listUpgradeRequests(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const requests = await prisma.planUpgradeRequest.findMany({
        where: { organizationId: req.user.organizationId },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      res.json({
        success: true,
        data: requests,
      });
    } catch (err) {
      next(err);
    }
  }

  static async createUpgradeRequest(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const parsed = upgradeRequestSchema.parse(req.body);
      const org = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: { id: true, name: true, planCode: true },
      });

      if (!org) {
        res.status(404).json({ success: false, message: 'Organization not found' });
        return;
      }

      const existingPending = await prisma.planUpgradeRequest.findFirst({
        where: {
          organizationId: org.id,
          status: 'PENDING',
        },
      });

      if (existingPending) {
        res.status(400).json({
          success: false,
          message: `Your organization already has a pending upgrade request to ${existingPending.requestedPlanCode}.`,
        });
        return;
      }

      const created = await prisma.$transaction(async (tx) => {
        const reqRecord = await tx.planUpgradeRequest.create({
          data: {
            organizationId: org.id,
            requestedByUserId: req.user!.userId,
            currentPlanCode: org.planCode,
            requestedPlanCode: parsed.requestedPlanCode,
            notes: parsed.notes?.trim() || null,
            status: 'PENDING',
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId: org.id,
            userId: req.user!.userId,
            userEmail: req.user!.email,
            action: 'PLAN_UPGRADE_REQUESTED',
            entityType: 'PlanUpgradeRequest',
            entityId: reqRecord.id,
            details: toJsonString({
              orgName: org.name,
              currentPlan: org.planCode,
              requestedPlan: parsed.requestedPlanCode,
            }, '{}'),
          },
        });

        return reqRecord;
      });

      const billingSession = await activeBillingProvider.createCheckoutSession({
        organizationId: org.id,
        targetPlanCode: parsed.requestedPlanCode,
        returnUrl: '/app/subscription',
      });

      res.status(201).json({
        success: true,
        message: 'Upgrade request submitted. An administrator will review your request shortly.',
        data: { ...created, billingSession },
      });
    } catch (err) {
      next(err);
    }
  }

  static async getCredits(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }
      const data = await CreditService.getOrgEntitlements(req.user.organizationId);
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }

  static async getRoiFunnel(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required' });
        return;
      }

      const orgId = req.user.organizationId;

      const [savedCompanies, enrollments, events, members, reveals, activities, creditEntries, org] =
        await Promise.all([
          prisma.savedCompany.findMany({
            where: { organizationId: orgId },
            select: { status: true, userId: true, ownerUserId: true },
          }),
          prisma.sequenceEnrollment.findMany({
            where: { organizationId: orgId },
            select: { status: true },
          }),
          prisma.outreachEvent.findMany({
            where: { enrollment: { organizationId: orgId } },
            select: { eventType: true },
          }),
          prisma.user.findMany({
            where: { organizationId: orgId },
            select: { id: true, fullName: true, email: true, role: true },
          }),
          prisma.contactReveal.findMany({
            where: { organizationId: orgId },
            select: { userId: true, refunded: true, creditsCharged: true },
          }),
          prisma.leadActivity.findMany({
            where: { savedCompany: { organizationId: orgId } },
            select: { userId: true, activityType: true },
          }),
          prisma.creditLedger.findMany({
            where: { organizationId: orgId },
            select: { delta: true, reason: true },
          }),
          prisma.organization.findUnique({
            where: { id: orgId },
            select: { bonusRevealCredits: true, planCode: true },
          }),
        ]);

      const stageOrder = ['IDENTIFIED', 'EVALUATING', 'CONTACTED', 'APPROVED', 'PARTNER', 'SUPPLIER', 'DISQUALIFIED', 'ARCHIVED'];
      const pipelineFunnel = stageOrder.map((stage) => ({
        stage,
        count: savedCompanies.filter((s) => s.status === stage).length,
      }));

      const sentEvents = events.filter((e) => e.eventType === 'SENT').length;
      const openedEvents = events.filter((e) => e.eventType === 'OPENED').length;
      const clickedEvents = events.filter((e) => e.eventType === 'CLICKED').length;
      const repliedEvents = events.filter((e) => e.eventType === 'REPLIED').length;
      const enrolledTotal = enrollments.length;
      const repliedEnrollments = enrollments.filter((e) => e.status === 'REPLIED').length;

      const sequenceEngagement = {
        enrolled: enrolledTotal,
        active: enrollments.filter((e) => e.status === 'ACTIVE').length,
        replied: repliedEnrollments,
        completed: enrollments.filter((e) => e.status === 'COMPLETED').length,
        sent: sentEvents,
        opened: openedEvents,
        clicked: clickedEvents,
        repliedEvents,
        replyRatePct: enrolledTotal > 0 ? Math.round((repliedEnrollments / enrolledTotal) * 100) : 0,
        openRatePct: sentEvents > 0 ? Math.round((openedEvents / sentEvents) * 100) : 0,
      };

      const teamBreakdown = members.map((m) => ({
        userId: m.id,
        fullName: m.fullName,
        email: m.email,
        role: m.role,
        reveals: reveals.filter((r) => r.userId === m.id).length,
        saves: savedCompanies.filter((s) => s.userId === m.id || s.ownerUserId === m.id).length,
        notes: activities.filter((a) => a.userId === m.id && a.activityType === 'NOTE_ADDED').length,
        crmPushes: activities.filter((a) => a.userId === m.id && a.activityType === 'CRM_PUSHED').length,
      }));

      const creditsEfficiency = {
        totalReveals: reveals.length,
        refundedReveals: reveals.filter((r) => r.refunded).length,
        grantedBonusCredits: creditEntries.filter((c) => c.delta > 0).reduce((acc, c) => acc + c.delta, 0),
        spentCredits: Math.abs(creditEntries.filter((c) => c.delta < 0).reduce((acc, c) => acc + c.delta, 0)),
        currentBonusBalance: org?.bonusRevealCredits || 0,
      };

      res.json({
        success: true,
        data: {
          pipelineFunnel,
          sequenceEngagement,
          teamBreakdown,
          creditsEfficiency,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}
