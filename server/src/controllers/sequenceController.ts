import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { SequenceService, B2B_SEQUENCE_TEMPLATES } from '../services/sequenceService.js';
import { sequenceCreateSchema, enrollContactSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';

const TRANSPARENT_GIF = Buffer.from(
  'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7',
  'base64'
);

export class SequenceController {
  static async templates(_req: Request, res: Response): Promise<void> {
    res.json({ success: true, data: B2B_SEQUENCE_TEMPLATES });
  }

  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const sequences = await SequenceService.listSequences(req.user.organizationId);
      res.json({ success: true, data: sequences });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const parsed = sequenceCreateSchema.parse(req.body);
      const seq = await SequenceService.createSequence(req.user.organizationId, req.user.userId, parsed);
      res.status(201).json({ success: true, message: 'Outreach sequence created.', data: seq });
    } catch (err) {
      next(err);
    }
  }

  static async delete(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const existing = await prisma.outreachSequence.findUnique({ where: { id: req.params.id } });
      if (!existing || existing.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Sequence not found.' });
        return;
      }
      await prisma.outreachSequence.delete({ where: { id: existing.id } });
      res.json({ success: true, message: 'Sequence deleted.' });
    } catch (err) {
      next(err);
    }
  }

  static async enroll(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { contactId } = enrollContactSchema.parse(req.body);
      const enrollment = await SequenceService.enrollContact(
        req.params.id,
        contactId,
        req.user.organizationId,
        req.user.userId
      );
      res.status(201).json({
        success: true,
        message: 'Contact enrolled into outreach sequence.',
        data: enrollment,
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateEnrollmentStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { status } = req.body as { status: 'ACTIVE' | 'PAUSED' | 'REPLIED' };
      const enrollment = await prisma.sequenceEnrollment.findUnique({ where: { id: req.params.enrollmentId } });
      if (!enrollment || enrollment.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Enrollment not found.' });
        return;
      }

      if (status === 'REPLIED') {
        const updated = await SequenceService.recordEvent(enrollment.id, 'REPLIED', { source: 'manual-mark' });
        res.json({ success: true, message: 'Marked as replied and sequence stopped.', data: updated });
        return;
      }

      const updated = await prisma.sequenceEnrollment.update({
        where: { id: enrollment.id },
        data: { status: status === 'PAUSED' ? 'PAUSED' : 'ACTIVE' },
      });
      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async trackOpen(req: Request, res: Response): Promise<void> {
    try {
      await SequenceService.recordEvent(req.params.enrollmentId, 'OPENED', { source: 'pixel' });
    } catch {
      // Never break pixel image response
    }
    res.setHeader('Content-Type', 'image/gif');
    res.setHeader('Cache-Control', 'no-store');
    res.send(TRANSPARENT_GIF);
  }

  static async trackClick(req: Request, res: Response): Promise<void> {
    const targetUrl = (req.query.url as string) || '/';
    try {
      await SequenceService.recordEvent(req.params.enrollmentId, 'CLICKED', { url: targetUrl });
    } catch {
      // ignore
    }
    if (targetUrl.startsWith('https://') || targetUrl.startsWith('http://')) {
      res.redirect(targetUrl);
      return;
    }
    res.json({ success: true, tracked: true });
  }

  static async replyWebhook(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { enrollmentId, contactEmail } = req.body as { enrollmentId?: string; contactEmail?: string };
      if (enrollmentId) {
        const updated = await SequenceService.recordEvent(enrollmentId, 'REPLIED', { source: 'webhook' });
        res.json({ success: true, data: updated });
        return;
      }
      if (contactEmail) {
        const emailLower = contactEmail.trim().toLowerCase();
        const active = await prisma.sequenceEnrollment.findMany({
          where: {
            status: 'ACTIVE',
            contact: { workEmail: { contains: emailLower } },
          },
          select: { id: true, contact: { select: { workEmail: true } } },
        });
        const matched = active.filter((en) => en.contact?.workEmail?.trim().toLowerCase() === emailLower);
        for (const en of matched) {
          await SequenceService.recordEvent(en.id, 'REPLIED', { source: 'webhook' });
        }
        res.json({ success: true, stoppedCount: matched.length });
        return;
      }
      res.status(400).json({ success: false, message: 'enrollmentId or contactEmail required.' });
    } catch (err) {
      next(err);
    }
  }
}
