import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { AuthenticatedRequest } from '../types/index.js';
import { SUBSCRIPTION_PLANS } from '../config/index.js';

export const getCurrentYearMonth = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
};

const ACTIVE_SEARCH_FILTER_KEYS = [
  'q',
  'name',
  'industry',
  'category',
  'companyType',
  'country',
  'service',
  'product',
  'certification',
  'verificationStatus',
];

const isBillableSearchRequest = (req: AuthenticatedRequest): boolean => {
  // POST /matching/query is always an active search
  if (req.method !== 'GET') return true;

  // Paginating past page 1 is passive navigation through already-executed search results
  const page = Number(req.query.page || 1);
  if (page > 1) return false;

  // Unfiltered directory/database loads (e.g., Overview limit=6, initial Discovery / Database load) are passive browsing
  return ACTIVE_SEARCH_FILTER_KEYS.some((key) => {
    const val = req.query[key];
    return typeof val === 'string' && val.trim().length > 0 && val.trim().toLowerCase() !== 'all';
  });
};

export const trackAndEnforceUsage = (actionType: 'SEARCH' | 'EXPORT' | 'SAVE_COMPANY') => {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user?.organizationId) {
      next();
      return;
    }

    if (actionType === 'SEARCH' && !isBillableSearchRequest(req)) {
      next();
      return;
    }

    const orgId = req.user.organizationId;
    const yearMonth = getCurrentYearMonth();

    try {
      const outcome = await prisma.$transaction(async (tx) => {
        const org = await tx.organization.findUnique({
          where: { id: orgId },
          select: { planCode: true },
        });

        const planCode = (org?.planCode as keyof typeof SUBSCRIPTION_PLANS) || 'BASIC';
        const planLimits = SUBSCRIPTION_PLANS[planCode] || SUBSCRIPTION_PLANS.BASIC;

        await tx.monthlyUsage.upsert({
          where: {
            organizationId_yearMonth: {
              organizationId: orgId,
              yearMonth,
            },
          },
          update: {},
          create: {
            organizationId: orgId,
            yearMonth,
            searchesUsed: 0,
            exportsUsed: 0,
            savedCompaniesCount: 0,
          },
        });

        if (actionType === 'SEARCH') {
          const updated = await tx.monthlyUsage.updateMany({
            where: {
              organizationId: orgId,
              yearMonth,
              searchesUsed: { lt: planLimits.maxMonthlySearches },
            },
            data: { searchesUsed: { increment: 1 } },
          });

          if (updated.count === 0) {
            return {
              allowed: false as const,
              planCode,
              message: `Monthly search limit reached (${planLimits.maxMonthlySearches} searches for ${planLimits.name}). Please upgrade your plan for higher quotas.`,
            };
          }
          return { allowed: true as const };
        }

        if (actionType === 'EXPORT') {
          const updated = await tx.monthlyUsage.updateMany({
            where: {
              organizationId: orgId,
              yearMonth,
              exportsUsed: { lt: planLimits.maxMonthlyExports },
            },
            data: { exportsUsed: { increment: 1 } },
          });

          if (updated.count === 0) {
            return {
              allowed: false as const,
              planCode,
              message: `Monthly data export limit reached (${planLimits.maxMonthlyExports} exports for ${planLimits.name}). Upgrade to Pro or Enterprise for additional exports.`,
            };
          }
          return { allowed: true as const };
        }

        if (actionType === 'SAVE_COMPANY') {
          const companyId = req.body?.companyId as string | undefined;
          if (companyId) {
            const alreadySaved = await tx.savedCompany.findUnique({
              where: { organizationId_companyId: { organizationId: orgId, companyId } },
              select: { id: true },
            });
            if (alreadySaved) {
              return { allowed: true as const };
            }
          }

          const savedCount = await tx.savedCompany.count({
            where: { organizationId: orgId },
          });

          if (savedCount >= planLimits.maxSavedCompanies) {
            return {
              allowed: false as const,
              planCode,
              message: `Saved companies limit reached (${planLimits.maxSavedCompanies} companies for ${planLimits.name}). Please upgrade to store more potential partners.`,
            };
          }
          return { allowed: true as const };
        }

        return { allowed: true as const };
      });

      if (!outcome.allowed) {
        res.status(429).json({
          success: false,
          message: outcome.message,
          quotaExceeded: true,
          plan: outcome.planCode,
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
};
