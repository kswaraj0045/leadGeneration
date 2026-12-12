import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { optOutSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString, parseJsonObject, parseJsonArray } from '../lib/json.js';

export class ComplianceController {
  // Public GDPR/CCPA/DPDP Contact Suppression Request
  static async submitOptOut(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { workEmail, reason } = optOutSchema.parse(req.body);

      const targetLower = workEmail.trim().toLowerCase();
      const candidates = await prisma.contact.findMany({
        where: { workEmail: { contains: targetLower } },
        select: { id: true, workEmail: true },
      });
      const exactIds = candidates
        .filter((c) => c.workEmail?.trim().toLowerCase() === targetLower)
        .map((c) => c.id);

      const matches =
        exactIds.length > 0
          ? await prisma.contact.updateMany({
              where: { id: { in: exactIds } },
              data: { isSuppressed: true },
            })
          : { count: 0 };

      await prisma.auditLog.create({
        data: {
          action: 'GDPR_OPT_OUT',
          entityType: 'Contact',
          details: toJsonString({
            suppressedCount: matches.count,
            reason: reason || 'User-initiated privacy opt-out',
            emailDomain: workEmail.split('@')[1] || null,
          }, '{}'),
        },
      });

      // Generic privacy-preserving response regardless of whether email existed
      res.json({
        success: true,
        message:
          'Your privacy opt-out request has been processed. Any matching business contact records are now suppressed from discovery and outreach.',
      });
    } catch (err) {
      next(err);
    }
  }

  // Authenticated self-service GDPR organization data export (JSON)
  static async exportOrganizationData(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }

      const orgId = req.user.organizationId;
      const [organization, members, savedCompanies, savedSearches, opportunities, creditLedgers, auditLogs] =
        await Promise.all([
          prisma.organization.findUnique({ where: { id: orgId } }),
          prisma.user.findMany({
            where: { organizationId: orgId },
            select: { id: true, email: true, fullName: true, role: true, emailVerified: true, createdAt: true },
          }),
          prisma.savedCompany.findMany({
            where: { organizationId: orgId },
            include: { company: { select: { name: true, slug: true } }, activities: true },
          }),
          prisma.savedSearch.findMany({ where: { organizationId: orgId } }),
          prisma.opportunity.findMany({ where: { organizationId: orgId } }),
          prisma.creditLedger.findMany({ where: { organizationId: orgId } }),
          prisma.auditLog.findMany({ where: { organizationId: orgId }, take: 200, orderBy: { createdAt: 'desc' } }),
        ]);

      res.setHeader('Content-Disposition', `attachment; filename="viaset-org-export-${orgId}.json"`);
      res.json({
        exportedAt: new Date().toISOString(),
        organization,
        members,
        savedCompanies: savedCompanies.map((sc) => ({
          ...sc,
          activities: sc.activities.map((a) => ({
            ...a,
            metadata: a.metadata ? parseJsonObject(a.metadata) : null,
          })),
        })),
        savedSearches: savedSearches.map((s) => ({
          ...s,
          queryParams: parseJsonObject(s.queryParams),
        })),
        opportunities: opportunities.map((o) => ({
          ...o,
          requiredServices: parseJsonArray(o.requiredServices),
          requiredProducts: parseJsonArray(o.requiredProducts),
          certificationsRequired: parseJsonArray(o.certificationsRequired),
          preferredCountries: parseJsonArray(o.preferredCountries),
        })),
        creditLedgers,
        auditLogs: auditLogs.map((l) => ({
          ...l,
          details: l.details ? parseJsonObject(l.details) : null,
        })),
      });
    } catch (err) {
      next(err);
    }
  }

  // Self-service Organization Data Deletion (COMPANY_ADMIN)
  static async deleteOrganizationData(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }

      if (req.user.role !== 'COMPANY_ADMIN' && req.user.role !== 'ADMIN') {
        res.status(403).json({ success: false, message: 'Only an organization administrator can erase workspace data.' });
        return;
      }

      const confirmation = (req.body?.confirmation as string) || '';
      if (confirmation !== 'DELETE') {
        res.status(400).json({ success: false, message: 'Please confirm erasure by sending confirmation: "DELETE".' });
        return;
      }

      const orgId = req.user.organizationId;

      await prisma.$transaction(async (tx) => {
        await tx.user.deleteMany({ where: { organizationId: orgId } });
        await tx.organization.delete({ where: { id: orgId } });
      });

      res.clearCookie('viaset_token');
      res.json({
        success: true,
        message: 'Organization workspace and associated member records have been permanently deleted.',
      });
    } catch (err) {
      next(err);
    }
  }
}
