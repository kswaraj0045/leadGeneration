import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { createShortlistSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { parseJsonArray, toJsonString } from '../lib/json.js';

export class ShortlistController {
  static async list(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const lists = await prisma.sharedShortlist.findMany({
        where: { organizationId: req.user.organizationId },
        orderBy: { createdAt: 'desc' },
        include: { createdBy: { select: { fullName: true } } },
      });
      res.json({
        success: true,
        data: lists.map((l) => ({ ...l, companyIds: parseJsonArray(l.companyIds) })),
      });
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
      const parsed = createShortlistSchema.parse(req.body);
      const token = crypto.randomBytes(18).toString('hex');
      const expiresAt = parsed.expiresInDays
        ? new Date(Date.now() + parsed.expiresInDays * 86400000)
        : null;

      const created = await prisma.sharedShortlist.create({
        data: {
          organizationId: req.user.organizationId,
          createdByUserId: req.user.userId,
          token,
          title: parsed.title,
          notes: parsed.notes || null,
          companyIds: toJsonString(parsed.companyIds, '[]'),
          expiresAt,
        },
      });

      res.status(201).json({
        success: true,
        message: 'Read-only shareable shortlist link created.',
        data: { ...created, companyIds: parseJsonArray(created.companyIds) },
      });
    } catch (err) {
      next(err);
    }
  }

  static async remove(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const existing = await prisma.sharedShortlist.findUnique({ where: { id: req.params.id } });
      if (!existing || existing.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Shortlist not found.' });
        return;
      }
      await prisma.sharedShortlist.delete({ where: { id: existing.id } });
      res.json({ success: true, message: 'Shortlist link revoked.' });
    } catch (err) {
      next(err);
    }
  }

  static async viewPublic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const shortlist = await prisma.sharedShortlist.findUnique({
        where: { token },
        include: {
          organization: { select: { name: true, country: true } },
          createdBy: { select: { fullName: true } },
        },
      });

      if (!shortlist) {
        res.status(404).json({ success: false, message: 'Shared shortlist link not found or revoked.' });
        return;
      }

      if (shortlist.expiresAt && shortlist.expiresAt < new Date()) {
        res.status(410).json({ success: false, message: 'This shared shortlist link has expired.' });
        return;
      }

      const companyIds = parseJsonArray(shortlist.companyIds);
      const companies = await prisma.company.findMany({
        where: { id: { in: companyIds } },
        select: {
          id: true,
          name: true,
          slug: true,
          description: true,
          companyType: true,
          hqCity: true,
          hqState: true,
          hqCountry: true,
          website: true,
          employeeCountRange: true,
          yearEstablished: true,
          verificationStatus: true,
          category: { select: { name: true } },
          capabilities: { select: { id: true, name: true, capabilityType: true } },
          certifications: { select: { id: true, name: true } },
          products: { select: { id: true, name: true } },
          services: { select: { id: true, name: true } },
        },
      });

      await prisma.sharedShortlist.update({
        where: { id: shortlist.id },
        data: { viewCount: { increment: 1 } },
      }).catch(() => {});

      res.json({
        success: true,
        data: {
          title: shortlist.title,
          notes: shortlist.notes,
          organizationName: shortlist.organization.name,
          createdByName: shortlist.createdBy.fullName,
          expiresAt: shortlist.expiresAt,
          createdAt: shortlist.createdAt,
          companies,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}
