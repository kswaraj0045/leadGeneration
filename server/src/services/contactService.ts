import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import { SUBSCRIPTION_PLANS } from '../config/index.js';
import { getCurrentYearMonth } from '../middleware/usage.js';
import { WebhookService } from './webhookService.js';

export interface ContactSearchOptions {
  q?: string;
  companyId?: string;
  jobTitle?: string;
  seniority?: string;
  department?: string;
  verifiedEmailOnly?: boolean;
  country?: string;
  page?: number;
  limit?: number;
}

export class ContactService {
  static maskEmail(email: string | null | undefined): string | null {
    if (!email) return null;
    const [local, domain] = email.split('@');
    if (!domain) return '***';
    const visible = local.slice(0, 2);
    return `${visible}${'*'.repeat(Math.max(3, local.length - 2))}@${domain}`;
  }

  static maskPhone(phone: string | null | undefined): string | null {
    if (!phone) return null;
    const trimmed = phone.trim();
    if (trimmed.length <= 4) return '••••';
    return `${trimmed.slice(0, 3)} •••••• ${trimmed.slice(-2)}`;
  }

  static formatContactForViewer(contact: any, revealedIds: Set<string>) {
    const isRevealed = revealedIds.has(contact.id);
    return {
      id: contact.id,
      companyId: contact.companyId,
      company: contact.company,
      fullName: contact.fullName,
      jobTitle: contact.jobTitle,
      department: contact.department,
      seniority: contact.seniority,
      workEmail: isRevealed ? contact.workEmail : this.maskEmail(contact.workEmail),
      emailStatus: contact.emailStatus,
      directPhone: isRevealed ? contact.directPhone : this.maskPhone(contact.directPhone),
      linkedinUrl: isRevealed ? contact.linkedinUrl : null,
      lastVerifiedAt: contact.lastVerifiedAt,
      dataSource: contact.dataSource,
      isRevealed,
    };
  }

  static async getRevealedContactIds(organizationId: string | null | undefined, contactIds: string[]): Promise<Set<string>> {
    if (!organizationId || contactIds.length === 0) return new Set();
    const reveals = await prisma.contactReveal.findMany({
      where: {
        organizationId,
        contactId: { in: contactIds },
      },
      select: { contactId: true },
    });
    return new Set(reveals.map((r) => r.contactId));
  }

  static async searchContacts(filters: ContactSearchOptions, userOrgId?: string | null) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 12));
    const skip = (page - 1) * limit;

    const where: Prisma.ContactWhereInput = {
      isSuppressed: false,
    };
    const andConditions: Prisma.ContactWhereInput[] = [];

    if (filters.companyId) {
      where.companyId = filters.companyId;
    }

    if (filters.seniority) {
      where.seniority = filters.seniority;
    }

    if (filters.department && filters.department !== 'all') {
      where.department = { contains: filters.department.trim(), mode: 'insensitive' };
    }

    if (filters.jobTitle && filters.jobTitle.trim()) {
      where.jobTitle = { contains: filters.jobTitle.trim(), mode: 'insensitive' };
    }

    if (filters.verifiedEmailOnly) {
      where.emailStatus = 'VERIFIED';
    }

    if (filters.country && filters.country !== 'all') {
      andConditions.push({
        company: { hqCountry: { equals: filters.country, mode: 'insensitive' } },
      });
    }

    if (filters.q && filters.q.trim()) {
      const q = filters.q.trim();
      andConditions.push({
        OR: [
          { fullName: { contains: q, mode: 'insensitive' } },
          { jobTitle: { contains: q, mode: 'insensitive' } },
          { department: { contains: q, mode: 'insensitive' } },
          { company: { name: { contains: q, mode: 'insensitive' } } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const [total, contacts] = await Promise.all([
      prisma.contact.count({ where }),
      prisma.contact.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ emailStatus: 'asc' }, { seniority: 'asc' }, { fullName: 'asc' }],
        include: {
          company: {
            select: {
              id: true,
              name: true,
              slug: true,
              hqCity: true,
              hqCountry: true,
              verificationStatus: true,
              category: { select: { name: true, slug: true } },
            },
          },
        },
      }),
    ]);

    const revealedSet = await this.getRevealedContactIds(
      userOrgId,
      contacts.map((c) => c.id)
    );

    return {
      contacts: contacts.map((c) => this.formatContactForViewer(c, revealedSet)),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async revealContact(contactId: string, userId: string, organizationId: string, userEmail?: string) {
    const yearMonth = getCurrentYearMonth();

    return prisma.$transaction(async (tx) => {
      const contact = await tx.contact.findUnique({
        where: { id: contactId },
        include: {
          company: {
            select: {
              id: true,
              name: true,
              slug: true,
              hqCity: true,
              hqCountry: true,
              verificationStatus: true,
            },
          },
        },
      });

      if (!contact || contact.isSuppressed) {
        throw new Error('Contact is unavailable or suppressed.');
      }

      // Check if org already unlocked this contact
      const existingReveal = await tx.contactReveal.findUnique({
        where: {
          organizationId_contactId: {
            organizationId,
            contactId,
          },
        },
      });

      if (existingReveal) {
        return {
          contact: this.formatContactForViewer(contact, new Set([contact.id])),
          alreadyRevealed: true,
          creditsCharged: 0,
        };
      }

      const org = await tx.organization.findUnique({
        where: { id: organizationId },
        select: { planCode: true, bonusRevealCredits: true },
      });
      const planCode = (org?.planCode as keyof typeof SUBSCRIPTION_PLANS) || 'BASIC';
      const planLimits = SUBSCRIPTION_PLANS[planCode] || SUBSCRIPTION_PLANS.BASIC;

      await tx.monthlyUsage.upsert({
        where: { organizationId_yearMonth: { organizationId, yearMonth } },
        update: {},
        create: {
          organizationId,
          yearMonth,
          searchesUsed: 0,
          exportsUsed: 0,
          revealsUsed: 0,
          savedCompaniesCount: 0,
        },
      });

      const updatedUsage = await tx.monthlyUsage.updateMany({
        where: {
          organizationId,
          yearMonth,
          revealsUsed: { lt: planLimits.maxMonthlyReveals },
        },
        data: { revealsUsed: { increment: 1 } },
      });

      let usedBonusCredit = false;
      let bonusBalanceAfter = org?.bonusRevealCredits || 0;

      if (updatedUsage.count === 0) {
        const spentBonus = await tx.organization.updateMany({
          where: { id: organizationId, bonusRevealCredits: { gt: 0 } },
          data: { bonusRevealCredits: { decrement: 1 } },
        });
        if (spentBonus.count === 0) {
          const quotaErr: any = new Error(
            `Monthly contact reveal limit reached (${planLimits.maxMonthlyReveals} reveals for ${planLimits.name}). Upgrade your plan or request bonus credits.`
          );
          quotaErr.statusCode = 429;
          throw quotaErr;
        }
        usedBonusCredit = true;
        bonusBalanceAfter = Math.max(0, bonusBalanceAfter - 1);
      }

      await tx.creditLedger.create({
        data: {
          organizationId,
          userId,
          creditType: 'REVEAL',
          delta: -1,
          balanceAfter: bonusBalanceAfter,
          reason: usedBonusCredit ? 'BONUS_CREDIT_REVEAL' : 'CONTACT_REVEAL',
          referenceType: 'Contact',
          referenceId: contactId,
          notes: `Revealed ${contact.fullName} at ${contact.company.name}`,
        },
      });

      await tx.contactReveal.create({
        data: {
          organizationId,
          userId,
          contactId,
          creditsCharged: 1,
        },
      });

      await tx.auditLog.create({
        data: {
          organizationId,
          userId,
          userEmail,
          action: 'CONTACT_REVEALED',
          entityType: 'Contact',
          entityId: contactId,
          details: { companyId: contact.companyId, companyName: contact.company.name },
        },
      });

      const savedLead = await tx.savedCompany.findUnique({
        where: { organizationId_companyId: { organizationId, companyId: contact.companyId } },
        select: { id: true },
      });

      if (savedLead) {
        await tx.leadActivity.create({
          data: {
            savedCompanyId: savedLead.id,
            userId,
            activityType: 'CONTACT_REVEALED',
            description: `Revealed direct contact details for ${contact.fullName} (${contact.jobTitle}).`,
          },
        });
      }

      return {
        contact: this.formatContactForViewer(contact, new Set([contact.id])),
        alreadyRevealed: false,
        creditsCharged: 1,
      };
    }).then(async (result) => {
      if (!result.alreadyRevealed) {
        await WebhookService.dispatchEvent(organizationId, 'contact.revealed', {
          contactId: result.contact.id,
          companyId: result.contact.companyId,
          fullName: result.contact.fullName,
          creditsCharged: result.creditsCharged,
        }).catch(() => {});
      }
      return result;
    });
  }
}
