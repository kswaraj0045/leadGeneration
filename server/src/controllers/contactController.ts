import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { ContactService } from '../services/contactService.js';
import { AiService } from '../services/aiService.js';
import { contactQuerySchema, draftOutreachSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';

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
}
