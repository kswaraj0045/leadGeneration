import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { ContactService } from '../services/contactService.js';
import { AiService } from '../services/aiService.js';
import { contactQuerySchema, draftOutreachSchema, reportOutdatedSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString } from '../lib/json.js';

export class ContactController {
  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const filters = contactQuerySchema.parse(req.query);
      const result = await ContactService.searchContacts(filters, req.user?.organizationId || null);
      res.json({
        success: true,
        data: result.contacts,
        meta: result.pagination,
      });
    } catch (err) {
      next(err);
    }
  }

  static async reveal(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required to reveal contacts.' });
        return;
      }

      const { id } = req.params;
      const result = await ContactService.revealContact(
        id,
        req.user.userId,
        req.user.organizationId,
        req.user.email
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      if (err?.statusCode === 429) {
        res.status(429).json({
          success: false,
          message: err.message,
          quotaExceeded: true,
        });
        return;
      }
      if (err?.message === 'Contact is unavailable or suppressed.') {
        res.status(404).json({ success: false, message: err.message });
        return;
      }
      next(err);
    }
  }

  static async draftOutreach(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { valueProposition } = draftOutreachSchema.parse(req.body || {});
      const org = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: { name: true },
      });

      const draft = await AiService.draftOutreachEmail({
        contactId: req.params.id,
        organizationId: req.user.organizationId,
        userId: req.user.userId,
        senderOrgName: org?.name,
        valueProposition,
      });

      res.json({ success: true, data: draft });
    } catch (err) {
      next(err);
    }
  }

  static async reportOutdated(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }

      const { id: contactId } = req.params;
      const { reason, notes } = reportOutdatedSchema.parse(req.body);
      const orgId = req.user.organizationId;

      const contact = await prisma.contact.findUnique({ where: { id: contactId } });
      if (!contact) {
        res.status(404).json({ success: false, message: 'Contact not found.' });
        return;
      }

      const outcome = await prisma.$transaction(async (tx) => {
        let refundIssued = false;
        let bonusBalanceAfter: number | null = null;

        if (reason === 'EMAIL_BOUNCED') {
          await tx.contact.update({
            where: { id: contactId },
            data: { emailStatus: 'BOUNCED' },
          });

          // Idempotent bounce credit refund: only if org revealed this contact and hasn't already received a refund
          const reveal = await tx.contactReveal.findUnique({
            where: { organizationId_contactId: { organizationId: orgId, contactId } },
          });

          if (reveal && !reveal.refunded) {
            const updatedReveal = await tx.contactReveal.updateMany({
              where: { id: reveal.id, refunded: false },
              data: { refunded: true, refundedAt: new Date() },
            });

            if (updatedReveal.count > 0) {
              const updatedOrg = await tx.organization.update({
                where: { id: orgId },
                data: { bonusRevealCredits: { increment: 1 } },
                select: { bonusRevealCredits: true },
              });
              bonusBalanceAfter = updatedOrg.bonusRevealCredits;
              refundIssued = true;

              await tx.creditLedger.create({
                data: {
                  organizationId: orgId,
                  userId: req.user!.userId,
                  creditType: 'REVEAL',
                  delta: 1,
                  balanceAfter: bonusBalanceAfter,
                  reason: 'BOUNCE_REFUND',
                  referenceType: 'Contact',
                  referenceId: contactId,
                  notes: `Automatic 1-credit refund for bounced email on ${contact.fullName}`,
                },
              });
            }
          }
        }

        const report = await tx.dataQualityReport.create({
          data: {
            contactId,
            organizationId: orgId,
            reportedByUserId: req.user!.userId,
            reason,
            notes: notes || null,
            status: 'OPEN',
            refundIssued,
          },
        });

        await tx.auditLog.create({
          data: {
            organizationId: orgId,
            userId: req.user!.userId,
            userEmail: req.user!.email,
            action: 'CONTACT_DATA_REPORTED',
            entityType: 'Contact',
            entityId: contactId,
            details: toJsonString({ reason, refundIssued, bonusBalanceAfter }, '{}'),
          },
        });

        return { report, refundIssued, bonusBalanceAfter };
      });

      res.status(201).json({
        success: true,
        message: outcome.refundIssued
          ? 'Report logged and 1 reveal credit automatically refunded to your organization.'
          : 'Data quality report submitted for administrator review.',
        data: outcome,
      });
    } catch (err) {
      next(err);
    }
  }
}
