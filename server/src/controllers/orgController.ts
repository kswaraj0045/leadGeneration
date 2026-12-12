import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { config, SUBSCRIPTION_PLANS } from '../config/index.js';
import { EmailService } from '../services/emailService.js';
import { IcpService } from '../services/icpService.js';
import { acceptInviteSchema, createTeamInviteSchema, icpProfileSchema, exclusionImportSchema } from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString } from '../lib/json.js';

const COOKIE_NAME = 'viaset_token';
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000,
};

export class OrgController {
  static async listInvitesAndMembers(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }

      const [members, invites] = await Promise.all([
        prisma.user.findMany({
          where: { organizationId: req.user.organizationId },
          orderBy: { createdAt: 'asc' },
          select: { id: true, fullName: true, email: true, role: true, createdAt: true },
        }),
        prisma.teamInvite.findMany({
          where: { organizationId: req.user.organizationId },
          orderBy: { createdAt: 'desc' },
          include: { invitedBy: { select: { fullName: true, email: true } } },
        }),
      ]);

      res.json({ success: true, data: { members, invites } });
    } catch (err) {
      next(err);
    }
  }

  static async createInvite(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }

      const { email, role } = createTeamInviteSchema.parse(req.body);

      const orgForLimit = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: { planCode: true },
      });
      const planCode = (orgForLimit?.planCode as keyof typeof SUBSCRIPTION_PLANS) || 'BASIC';
      const maxSeats = (SUBSCRIPTION_PLANS[planCode] || SUBSCRIPTION_PLANS.BASIC).maxTeamSeats;
      const [memberCount, pendingCount] = await Promise.all([
        prisma.user.count({ where: { organizationId: req.user.organizationId } }),
        prisma.teamInvite.count({
          where: { organizationId: req.user.organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
        }),
      ]);

      if (memberCount + pendingCount >= maxSeats) {
        res.status(403).json({
          success: false,
          message: `Team seat limit reached (${maxSeats} seats for ${planCode}). Upgrade your organization plan to invite more teammates.`,
        });
        return;
      }

      const existingMember = await prisma.user.findFirst({
        where: { email, organizationId: req.user.organizationId },
      });
      if (existingMember) {
        res.status(400).json({ success: false, message: 'This user is already a member of your organization.' });
        return;
      }

      const existingPending = await prisma.teamInvite.findFirst({
        where: {
          organizationId: req.user.organizationId,
          email,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
        },
      });
      if (existingPending) {
        res.status(400).json({ success: false, message: 'An active invitation is already pending for this email.' });
        return;
      }

      const token = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const org = await prisma.organization.findUnique({
        where: { id: req.user.organizationId },
        select: { name: true },
      });

      const invite = await prisma.teamInvite.create({
        data: {
          organizationId: req.user.organizationId,
          invitedByUserId: req.user.userId,
          email,
          role,
          token,
          status: 'PENDING',
          expiresAt,
        },
        include: { invitedBy: { select: { fullName: true, email: true } } },
      });

      const inviteUrl = `${config.clientUrl}/accept-invite?token=${token}`;
      await EmailService.send({
        to: email,
        subject: `Invitation to join ${org?.name || 'VIASET Workspace'} on VIASET`,
        text: `You have been invited as ${role} to join ${org?.name || 'your team'} on VIASET.\n\nAccept your invitation here: ${inviteUrl}\n\nThis link expires in 7 days.`,
      }).catch(() => {});

      await prisma.auditLog.create({
        data: {
          organizationId: req.user.organizationId,
          userId: req.user.userId,
          userEmail: req.user.email,
          action: 'TEAM_INVITE_CREATED',
          entityType: 'TeamInvite',
          entityId: invite.id,
          details: toJsonString({ email, role }, '{}'),
        },
      });

      res.status(201).json({
        success: true,
        message: `Invitation dispatched to ${email}.`,
        data: { ...invite, inviteUrl },
      });
    } catch (err) {
      next(err);
    }
  }

  static async revokeInvite(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }

      const { id } = req.params;
      const invite = await prisma.teamInvite.findUnique({ where: { id } });
      if (!invite || invite.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Invitation not found.' });
        return;
      }

      const updated = await prisma.teamInvite.update({
        where: { id },
        data: { status: 'REVOKED' },
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async verifyInviteToken(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = req.params;
      const invite = await prisma.teamInvite.findUnique({
        where: { token },
        include: {
          organization: { select: { id: true, name: true, planCode: true } },
          invitedBy: { select: { fullName: true } },
        },
      });

      if (!invite || invite.status !== 'PENDING' || invite.expiresAt < new Date()) {
        res.status(404).json({ success: false, message: 'Invitation token is invalid or has expired.' });
        return;
      }

      const existingAccount = await prisma.user.findUnique({
        where: { email: invite.email },
        select: { id: true },
      });

      res.json({
        success: true,
        data: {
          email: invite.email,
          role: invite.role,
          organizationName: invite.organization.name,
          invitedByName: invite.invitedBy.fullName,
          accountExists: !!existingAccount,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async acceptInvite(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token, fullName, password } = acceptInviteSchema.parse(req.body);

      const invite = await prisma.teamInvite.findUnique({
        where: { token },
        include: { organization: true },
      });

      if (!invite || invite.status !== 'PENDING' || invite.expiresAt < new Date()) {
        res.status(400).json({ success: false, message: 'Invitation token is invalid or has expired.' });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        let user = await tx.user.findUnique({ where: { email: invite.email } });

        if (!user) {
          if (!fullName || !password) {
            throw Object.assign(new Error('Full name and password are required to activate your invited account.'), {
              statusCode: 400,
            });
          }
          const passwordHash = await bcrypt.hash(password, 12);
          user = await tx.user.create({
            data: {
              email: invite.email,
              passwordHash,
              fullName,
              role: invite.role,
              organizationId: invite.organizationId,
            },
          });
        } else {
          user = await tx.user.update({
            where: { id: user.id },
            data: {
              organizationId: invite.organizationId,
              role: invite.role,
            },
          });
        }

        await tx.teamInvite.update({
          where: { id: invite.id },
          data: { status: 'ACCEPTED', acceptedAt: new Date() },
        });

        await tx.auditLog.create({
          data: {
            organizationId: invite.organizationId,
            userId: user.id,
            userEmail: user.email,
            action: 'TEAM_INVITE_ACCEPTED',
            entityType: 'TeamInvite',
            entityId: invite.id,
            details: toJsonString({ role: invite.role }, '{}'),
          },
        });

        return user;
      });

      const jwtToken = jwt.sign(
        {
          userId: result.id,
          email: result.email,
          role: result.role,
          organizationId: result.organizationId,
        },
        config.jwtSecret,
        { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
      );

      res.cookie(COOKIE_NAME, jwtToken, COOKIE_OPTIONS);
      res.json({
        success: true,
        message: `Joined ${invite.organization.name} workspace successfully.`,
        data: {
          user: {
            id: result.id,
            email: result.email,
            fullName: result.fullName,
            role: result.role,
            organizationId: result.organizationId,
            organization: invite.organization,
          },
          token: jwtToken,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  // === ICP PROFILES ===
  static async listIcps(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const icps = await IcpService.listIcps(req.user.organizationId);
      res.json({ success: true, data: icps });
    } catch (err) {
      next(err);
    }
  }

  static async createIcp(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const parsed = icpProfileSchema.parse(req.body);
      const created = await IcpService.saveIcp(req.user.organizationId, parsed);
      res.status(201).json({
        success: true,
        message: `Ideal Customer Profile "${created.name}" saved and activated.`,
        data: created,
      });
    } catch (err) {
      next(err);
    }
  }

  static async activateIcp(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const target = await prisma.icpProfile.findUnique({ where: { id: req.params.id } });
      if (!target || target.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'ICP profile not found.' });
        return;
      }
      await prisma.$transaction([
        prisma.icpProfile.updateMany({ where: { organizationId: req.user.organizationId }, data: { isActive: false } }),
        prisma.icpProfile.update({ where: { id: target.id }, data: { isActive: true } }),
      ]);
      res.json({ success: true, message: 'ICP activated.' });
    } catch (err) {
      next(err);
    }
  }

  static async deleteIcp(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const target = await prisma.icpProfile.findUnique({ where: { id: req.params.id } });
      if (!target || target.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'ICP profile not found.' });
        return;
      }
      await prisma.icpProfile.delete({ where: { id: target.id } });
      res.json({ success: true, message: 'ICP deleted.' });
    } catch (err) {
      next(err);
    }
  }

  // === EXCLUSION / DO NOT PROSPECT LISTS ===
  static async listExclusions(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const items = await IcpService.listExclusions(req.user.organizationId);
      res.json({ success: true, data: items });
    } catch (err) {
      next(err);
    }
  }

  static async addExclusions(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const parsed = exclusionImportSchema.parse(req.body);
      const created = await IcpService.addExclusions(req.user.organizationId, req.user.userId, parsed);
      res.status(201).json({
        success: true,
        message: `Added ${created.length} exclusion entries.`,
        data: created,
      });
    } catch (err) {
      next(err);
    }
  }

  static async deleteExclusion(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const target = await prisma.excludedCompany.findUnique({ where: { id: req.params.id } });
      if (!target || target.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Exclusion record not found.' });
        return;
      }
      await prisma.excludedCompany.delete({ where: { id: target.id } });
      res.json({ success: true, message: 'Exclusion removed.' });
    } catch (err) {
      next(err);
    }
  }
}
