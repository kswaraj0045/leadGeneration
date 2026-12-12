import crypto from 'crypto';
import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { EmailService } from '../services/emailService.js';
import {
  claimCompanySchema,
  verifyClaimEmailSchema,
  reviewClaimSchema,
} from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString } from '../lib/json.js';

function extractHostnameDomain(urlOrWebsite: string | null | undefined): string | null {
  if (!urlOrWebsite) return null;
  try {
    const normalized = urlOrWebsite.startsWith('http') ? urlOrWebsite : `https://${urlOrWebsite}`;
    const hostname = new URL(normalized).hostname.toLowerCase().replace(/^www\./, '');
    return hostname || null;
  } catch {
    return null;
  }
}

export class ClaimController {
  static async submitClaim(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required to claim a company profile.' });
        return;
      }

      const { id: companyId } = req.params;
      const { workEmail, roleAtCompany, evidenceNotes } = claimCompanySchema.parse(req.body);

      const company = await prisma.company.findUnique({ where: { id: companyId } });
      if (!company) {
        res.status(404).json({ success: false, message: 'Company not found.' });
        return;
      }

      const emailDomain = workEmail.split('@')[1]?.toLowerCase() || '';
      const companyDomain = extractHostnameDomain(company.website);
      const domainMatched = Boolean(
        companyDomain &&
          emailDomain &&
          (emailDomain === companyDomain || emailDomain.endsWith(`.${companyDomain}`))
      );

      const verificationToken = crypto.randomBytes(20).toString('hex');

      const claim = await prisma.companyClaimRequest.create({
        data: {
          companyId,
          organizationId: req.user.organizationId,
          requestedByUserId: req.user.userId,
          workEmail,
          roleAtCompany,
          evidenceNotes: evidenceNotes || null,
          verificationToken,
          domainMatched,
          status: 'PENDING_EMAIL',
        },
        include: {
          company: { select: { id: true, name: true, website: true } },
        },
      });

      const verifyUrl = `${config.clientUrl}/app/database?verifyClaimToken=${verificationToken}`;
      await EmailService.send({
        to: workEmail,
        subject: `Verify your corporate ownership claim for ${company.name} on VIASET`,
        text: `Verification token: ${verificationToken}\n\nVerify link: ${verifyUrl}`,
      }).catch(() => {});

      await prisma.auditLog.create({
        data: {
          organizationId: req.user.organizationId,
          userId: req.user.userId,
          userEmail: req.user.email,
          action: 'COMPANY_CLAIM_SUBMITTED',
          entityType: 'CompanyClaimRequest',
          entityId: claim.id,
          details: toJsonString({ companyId, companyName: company.name, workEmail, domainMatched }, '{}'),
        },
      });

      res.status(201).json({
        success: true,
        message: 'Claim submitted. Verify your corporate email token to mark this profile CLAIMED for admin review.',
        data: {
          ...claim,
          // In non-production dev/demo environments, surface token for immediate workflow testing when SMTP isn't configured
          devVerificationToken: config.nodeEnv !== 'production' ? verificationToken : undefined,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async verifyClaimEmail(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { token } = verifyClaimEmailSchema.parse(req.body);

      const claim = await prisma.companyClaimRequest.findUnique({
        where: { verificationToken: token },
        include: { company: true },
      });

      if (!claim) {
        res.status(404).json({ success: false, message: 'Invalid claim verification token.' });
        return;
      }

      if (claim.status !== 'PENDING_EMAIL') {
        res.json({ success: true, message: 'Claim email already verified.', data: claim });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const updatedClaim = await tx.companyClaimRequest.update({
          where: { id: claim.id },
          data: {
            emailVerified: true,
            emailVerifiedAt: new Date(),
            status: 'PENDING_REVIEW',
          },
        });

        // Promote company from UNVERIFIED -> CLAIMED upon domain email verification
        if (claim.company.verificationStatus === 'UNVERIFIED') {
          await tx.company.update({
            where: { id: claim.companyId },
            data: {
              verificationStatus: 'CLAIMED',
              verificationNotes: `Profile claimed via verified email (${claim.workEmail}); pending administrator review.`,
            },
          });
        }

        return updatedClaim;
      });

      res.json({
        success: true,
        message: 'Email verified. Company status updated to CLAIMED and queued for Administrator approval.',
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async listAdminClaims(_req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const claims = await prisma.companyClaimRequest.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          company: { select: { id: true, name: true, website: true, verificationStatus: true } },
          organization: { select: { id: true, name: true } },
          requestedBy: { select: { id: true, fullName: true, email: true } },
        },
      });

      res.json({ success: true, data: claims });
    } catch (err) {
      next(err);
    }
  }

  static async reviewClaim(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status, reviewNotes } = reviewClaimSchema.parse(req.body);

      const claim = await prisma.companyClaimRequest.findUnique({
        where: { id },
        include: { company: true },
      });

      if (!claim) {
        res.status(404).json({ success: false, message: 'Claim request not found.' });
        return;
      }

      const result = await prisma.$transaction(async (tx) => {
        const updatedClaim = await tx.companyClaimRequest.update({
          where: { id },
          data: {
            status,
            reviewedByUserId: req.user?.userId,
            reviewNotes: reviewNotes || null,
            reviewedAt: new Date(),
          },
        });

        if (status === 'APPROVED') {
          await tx.company.update({
            where: { id: claim.companyId },
            data: {
              verificationStatus: 'VERIFIED',
              verificationNotes:
                reviewNotes || `Approved claim verified via ${claim.workEmail} (${claim.roleAtCompany}).`,
            },
          });
        }

        await tx.auditLog.create({
          data: {
            organizationId: claim.organizationId,
            userId: req.user?.userId,
            userEmail: req.user?.email,
            action: 'COMPANY_CLAIM_REVIEWED',
            entityType: 'CompanyClaimRequest',
            entityId: id,
            details: toJsonString({ companyId: claim.companyId, status, reviewNotes }, '{}'),
          },
        });

        return updatedClaim;
      });

      res.json({
        success: true,
        message: `Claim request ${status.toLowerCase()}.`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
}
