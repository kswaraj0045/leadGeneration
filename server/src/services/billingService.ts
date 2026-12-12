import prisma from '../lib/prisma.js';
import { SUBSCRIPTION_PLANS } from '../config/index.js';
import { getCurrentYearMonth } from '../middleware/usage.js';
import { toJsonString } from '../lib/json.js';

export interface BillingCheckoutInput {
  organizationId: string;
  targetPlanCode: 'BASIC' | 'PRO' | 'ENTERPRISE';
  returnUrl: string;
}

export interface BillingCheckoutSession {
  provider: string;
  sessionId: string;
  mode: 'DATABASE_MANUAL' | 'GATEWAY_REDIRECT';
  checkoutUrl?: string;
  message: string;
}

/**
 * Clean BillingProvider contract so Stripe / Razorpay can be plugged in
 * later without changing controller or entitlement code.
 */
export interface BillingProvider {
  readonly providerName: string;
  createCheckoutSession(input: BillingCheckoutInput): Promise<BillingCheckoutSession>;
  getSubscriptionStatus(organizationId: string): Promise<{ planCode: string; status: string }>;
  cancelSubscription(organizationId: string): Promise<void>;
}

export class ManualDatabaseBillingProvider implements BillingProvider {
  readonly providerName = 'database-entitlements';

  async createCheckoutSession(input: BillingCheckoutInput): Promise<BillingCheckoutSession> {
    return {
      provider: this.providerName,
      sessionId: `manual-${input.organizationId}-${Date.now()}`,
      mode: 'DATABASE_MANUAL',
      message: 'Plan upgrade request logged for administrator provisioning (gateway integration deferred).',
    };
  }

  async getSubscriptionStatus(organizationId: string) {
    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: { planCode: true },
    });
    return {
      planCode: org?.planCode || 'BASIC',
      status: 'ACTIVE',
    };
  }

  async cancelSubscription(organizationId: string): Promise<void> {
    await prisma.organization.update({
      where: { id: organizationId },
      data: { planCode: 'BASIC' },
    });
  }
}

export const activeBillingProvider: BillingProvider = new ManualDatabaseBillingProvider();

export class CreditService {
  static async getOrgEntitlements(organizationId: string) {
    const yearMonth = getCurrentYearMonth();

    const [org, usage, savedCount, teamMembersCount, pendingInvitesCount, recentLedger] = await Promise.all([
      prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true, planCode: true, bonusRevealCredits: true },
      }),
      prisma.monthlyUsage.findUnique({
        where: { organizationId_yearMonth: { organizationId, yearMonth } },
      }),
      prisma.savedCompany.count({ where: { organizationId } }),
      prisma.user.count({ where: { organizationId } }),
      prisma.teamInvite.count({
        where: { organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
      }),
      prisma.creditLedger.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    const planCode = (org?.planCode as keyof typeof SUBSCRIPTION_PLANS) || 'BASIC';
    const plan = SUBSCRIPTION_PLANS[planCode] || SUBSCRIPTION_PLANS.BASIC;
    const bonusRevealCredits = org?.bonusRevealCredits || 0;
    const revealsUsed = usage?.revealsUsed || 0;
    const monthlyAllowanceRemaining = Math.max(0, plan.maxMonthlyReveals - revealsUsed);

    return {
      organizationId,
      planCode,
      planName: plan.name,
      yearMonth,
      entitlements: {
        searches: {
          used: usage?.searchesUsed || 0,
          limit: plan.maxMonthlySearches,
        },
        reveals: {
          used: revealsUsed,
          monthlyLimit: plan.maxMonthlyReveals,
          bonusCredits: bonusRevealCredits,
          totalAvailable: monthlyAllowanceRemaining + bonusRevealCredits,
        },
        exports: {
          used: usage?.exportsUsed || 0,
          limit: plan.maxMonthlyExports,
          canExportExcel: plan.canExportExcel,
        },
        savedCompanies: {
          used: savedCount,
          limit: plan.maxSavedCompanies,
        },
        teamSeats: {
          used: teamMembersCount + pendingInvitesCount,
          activeMembers: teamMembersCount,
          pendingInvites: pendingInvitesCount,
          limit: plan.maxTeamSeats,
        },
        canAccessAdvancedFilters: plan.canAccessAdvancedFilters,
      },
      ledger: recentLedger,
    };
  }

  static async grantCredits(params: {
    organizationId: string;
    adminUserId?: string;
    adminEmail?: string;
    amount: number;
    creditType?: 'REVEAL' | 'GENERAL';
    notes?: string;
  }) {
    const creditType = params.creditType || 'REVEAL';

    return prisma.$transaction(async (tx) => {
      const org = await tx.organization.update({
        where: { id: params.organizationId },
        data: { bonusRevealCredits: { increment: params.amount } },
        select: { id: true, name: true, bonusRevealCredits: true },
      });

      const entry = await tx.creditLedger.create({
        data: {
          organizationId: params.organizationId,
          userId: params.adminUserId || null,
          creditType,
          delta: params.amount,
          balanceAfter: org.bonusRevealCredits,
          reason: 'ADMIN_GRANT',
          notes: params.notes || `Administrator granted ${params.amount} bonus credits.`,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId: params.organizationId,
          userId: params.adminUserId,
          userEmail: params.adminEmail,
          action: 'CREDITS_GRANTED',
          entityType: 'Organization',
          entityId: params.organizationId,
          details: toJsonString({
            amount: params.amount,
            creditType,
            balanceAfter: org.bonusRevealCredits,
            notes: params.notes,
          }, '{}'),
        },
      });

      return { organization: org, ledgerEntry: entry };
    });
  }
}
