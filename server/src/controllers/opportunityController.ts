import { Request, Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import {
  createOpportunitySchema,
  createProposalSchema,
  updateOpportunityStatusSchema,
  updateProposalStatusSchema,
  opportunityMessageSchema,
} from '../validators/index.js';
import { matchingEngine } from '../services/matchingEngine.js';
import { EmailService } from '../services/emailService.js';
import { WebhookService } from '../services/webhookService.js';
import { AuthenticatedRequest } from '../types/index.js';
import { parseJsonArray, toJsonString } from '../lib/json.js';

function formatOpportunity<T extends Record<string, any>>(opp: T) {
  return {
    ...opp,
    requiredServices: parseJsonArray(opp.requiredServices),
    requiredProducts: parseJsonArray(opp.requiredProducts),
    certificationsRequired: parseJsonArray(opp.certificationsRequired),
    preferredCountries: parseJsonArray(opp.preferredCountries),
  };
}

export class OpportunityController {
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const vertical = (req.query.vertical as string) || undefined;
      const status = (req.query.status as string) || undefined;
      const q = (req.query.q as string) || undefined;

      const where: any = {};
      if (vertical && vertical !== 'all') {
        where.vertical = { contains: vertical };
      }
      if (status && status !== 'ALL') {
        where.status = status;
      }
      if (q && q.trim()) {
        const term = q.trim();
        where.OR = [
          { title: { contains: term } },
          { rfqNumber: { contains: term } },
          { summary: { contains: term } },
          { targetGeometry: { contains: term } },
        ];
      }

      const opportunities = await prisma.opportunity.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          organization: { select: { id: true, name: true, country: true } },
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { proposals: true } },
        },
      });

      res.json({ success: true, data: opportunities.map(formatOpportunity) });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const opportunity = await prisma.opportunity.findUnique({
        where: { id },
        include: {
          organization: { select: { id: true, name: true, country: true } },
          createdBy: { select: { id: true, fullName: true, email: true } },
          proposals: {
            orderBy: { createdAt: 'desc' },
            include: {
              organization: { select: { id: true, name: true, country: true } },
              submittedBy: { select: { id: true, fullName: true } },
              company: { select: { id: true, name: true, slug: true, verificationStatus: true } },
            },
          },
        },
      });

      if (!opportunity) {
        res.status(404).json({ success: false, message: 'RFQ opportunity not found.' });
        return;
      }

      // Enforce visibility of proposals: RFQ owner org & ADMIN see all; other orgs only see their own proposal
      const isOwnerOrAdmin =
        req.user?.role === 'ADMIN' ||
        (req.user?.organizationId && req.user.organizationId === opportunity.organizationId);

      const visibleProposals = isOwnerOrAdmin
        ? opportunity.proposals
        : req.user?.organizationId
        ? opportunity.proposals.filter((p) => p.organizationId === req.user?.organizationId)
        : [];

      // Auto-match recommended suppliers via TransparentMatchingEngine
      const reqServices = parseJsonArray(opportunity.requiredServices);
      const reqProducts = parseJsonArray(opportunity.requiredProducts);
      const reqCountries = parseJsonArray(opportunity.preferredCountries);
      const reqCerts = parseJsonArray(opportunity.certificationsRequired);

      const matchReq = {
        targetCapabilities: opportunity.targetGeometry ? [opportunity.targetGeometry] : [],
        targetServices: reqServices,
        targetProducts: reqProducts,
        preferredIndustries: opportunity.vertical ? [opportunity.vertical] : [],
        preferredCountries: reqCountries,
        requiredCertifications: reqCerts,
      };

      const candidateWhere = matchingEngine.buildCandidateWhere(matchReq);
      let candidates = await prisma.company.findMany({
        where: candidateWhere,
        take: 100,
        orderBy: [{ verificationStatus: 'desc' }, { updatedAt: 'desc' }],
        include: {
          category: { select: { name: true, slug: true } },
          capabilities: true,
          products: true,
          services: true,
          certifications: true,
          industriesServed: true,
        },
      });

      if (candidates.length === 0) {
        candidates = await prisma.company.findMany({
          take: 40,
          orderBy: [{ verificationStatus: 'desc' }, { updatedAt: 'desc' }],
          include: {
            category: { select: { name: true, slug: true } },
            capabilities: true,
            products: true,
            services: true,
            certifications: true,
            industriesServed: true,
          },
        });
      }

      const matchedSuppliers = matchingEngine.evaluate(candidates as any, matchReq).slice(0, 6);

      res.json({
        success: true,
        data: {
          ...formatOpportunity(opportunity),
          proposals: visibleProposals,
          totalProposals: opportunity.proposals.length,
          matchedSuppliers,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required to post an RFQ.' });
        return;
      }

      const data = createOpportunitySchema.parse(req.body);
      const rfqNumber = `RFQ-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

      const created = await prisma.opportunity.create({
        data: {
          rfqNumber,
          title: data.title,
          summary: data.summary,
          vertical: data.vertical,
          buyerType: data.buyerType,
          targetGeometry: data.targetGeometry,
          requiredServices: toJsonString(data.requiredServices, '[]'),
          requiredProducts: toJsonString(data.requiredProducts, '[]'),
          certificationsRequired: toJsonString(data.certificationsRequired, '[]'),
          preferredCountries: toJsonString(data.preferredCountries, '[]'),
          volumeRequirement: data.volumeRequirement,
          budgetRange: data.budgetRange || null,
          deadline: data.deadline ? new Date(data.deadline) : null,
          status: 'OPEN',
          organizationId: req.user.organizationId,
          createdByUserId: req.user.userId,
        },
        include: {
          organization: { select: { id: true, name: true, country: true } },
          createdBy: { select: { id: true, fullName: true } },
          _count: { select: { proposals: true } },
        },
      });

      await prisma.auditLog.create({
        data: {
          organizationId: req.user.organizationId,
          userId: req.user.userId,
          userEmail: req.user.email,
          action: 'RFQ_CREATED',
          entityType: 'Opportunity',
          entityId: created.id,
          details: toJsonString({ rfqNumber: created.rfqNumber, title: created.title }, '{}'),
        },
      });

      await WebhookService.dispatchEvent(req.user.organizationId, 'rfq.matched', {
        opportunityId: created.id,
        rfqNumber: created.rfqNumber,
        title: created.title,
        vertical: created.vertical,
      }).catch(() => {});

      res.status(201).json({
        success: true,
        message: 'RFQ published to the VIASET sourcing marketplace.',
        data: formatOpportunity(created),
      });
    } catch (err) {
      next(err);
    }
  }

  static async submitProposal(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required to submit a proposal.' });
        return;
      }

      const { id } = req.params;
      const body = createProposalSchema.parse(req.body);

      const opportunity = await prisma.opportunity.findUnique({
        where: { id },
        include: {
          createdBy: { select: { email: true, fullName: true } },
          organization: { select: { name: true } },
        },
      });

      if (!opportunity) {
        res.status(404).json({ success: false, message: 'RFQ opportunity not found.' });
        return;
      }

      if (opportunity.status === 'SOURCED' || opportunity.status === 'CLOSED') {
        res.status(400).json({ success: false, message: 'This RFQ is no longer accepting proposals.' });
        return;
      }

      const proposal = await prisma.opportunityProposal.upsert({
        where: {
          opportunityId_organizationId: {
            opportunityId: id,
            organizationId: req.user.organizationId,
          },
        },
        update: {
          message: body.message,
          estimatedLeadTime: body.estimatedLeadTime || null,
          quotedUnitPrice: body.quotedUnitPrice || null,
          companyId: body.companyId || null,
          submittedByUserId: req.user.userId,
          status: 'SUBMITTED',
        },
        create: {
          opportunityId: id,
          organizationId: req.user.organizationId,
          submittedByUserId: req.user.userId,
          companyId: body.companyId || null,
          message: body.message,
          estimatedLeadTime: body.estimatedLeadTime || null,
          quotedUnitPrice: body.quotedUnitPrice || null,
          status: 'SUBMITTED',
        },
        include: {
          organization: { select: { id: true, name: true, country: true } },
          submittedBy: { select: { id: true, fullName: true } },
        },
      });

      await EmailService.send({
        to: opportunity.createdBy.email,
        subject: `[VIASET RFQ] New capability proposal received for ${opportunity.rfqNumber}`,
        text: `Hello ${opportunity.createdBy.fullName},\n\nA supplier organization (${proposal.organization.name}) submitted a technical proposal for "${opportunity.title}" (${opportunity.rfqNumber}).\n\nSummary: ${body.message}`,
      }).catch(() => {});

      res.status(201).json({
        success: true,
        message: 'Technical proposal submitted.',
        data: proposal,
      });
    } catch (err) {
      next(err);
    }
  }

  static async updateStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id } = req.params;
      const { status } = updateOpportunityStatusSchema.parse(req.body);

      const opp = await prisma.opportunity.findUnique({ where: { id } });
      if (!opp) {
        res.status(404).json({ success: false, message: 'RFQ not found.' });
        return;
      }

      if (req.user?.role !== 'ADMIN' && opp.organizationId !== req.user?.organizationId) {
        res.status(403).json({ success: false, message: 'Only the RFQ owner organization or platform admin can change RFQ status.' });
        return;
      }

      const updated = await prisma.opportunity.update({
        where: { id },
        data: { status },
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async updateProposalStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id, proposalId } = req.params;
      const { status } = updateProposalStatusSchema.parse(req.body);

      const opp = await prisma.opportunity.findUnique({ where: { id } });
      if (!opp) {
        res.status(404).json({ success: false, message: 'RFQ not found.' });
        return;
      }

      if (req.user?.role !== 'ADMIN' && opp.organizationId !== req.user?.organizationId) {
        res.status(403).json({ success: false, message: 'Only the RFQ owner organization or platform admin can review proposals.' });
        return;
      }

      const updated = await prisma.opportunityProposal.update({
        where: { id: proposalId },
        data: { status },
      });

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async listProposalMessages(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { id, proposalId } = req.params;
      const proposal = await prisma.opportunityProposal.findUnique({
        where: { id: proposalId },
        include: { opportunity: { select: { id: true, organizationId: true } } },
      });

      if (!proposal || proposal.opportunityId !== id) {
        res.status(404).json({ success: false, message: 'Proposal not found.' });
        return;
      }

      const isAllowed =
        req.user?.role === 'ADMIN' ||
        req.user?.organizationId === proposal.organizationId ||
        req.user?.organizationId === proposal.opportunity.organizationId;

      if (!isAllowed) {
        res.status(403).json({ success: false, message: 'Access restricted to RFQ buyer or responding supplier.' });
        return;
      }

      const messages = await prisma.opportunityMessage.findMany({
        where: { opportunityProposalId: proposalId },
        orderBy: { createdAt: 'asc' },
        include: {
          sender: { select: { id: true, fullName: true, email: true } },
        },
      });

      res.json({ success: true, data: messages });
    } catch (err) {
      next(err);
    }
  }

  static async postProposalMessage(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization membership required.' });
        return;
      }
      const { id, proposalId } = req.params;
      const { body } = opportunityMessageSchema.parse(req.body);

      const proposal = await prisma.opportunityProposal.findUnique({
        where: { id: proposalId },
        include: { opportunity: { select: { id: true, organizationId: true, rfqNumber: true } } },
      });

      if (!proposal || proposal.opportunityId !== id) {
        res.status(404).json({ success: false, message: 'Proposal not found.' });
        return;
      }

      const isAllowed =
        req.user.role === 'ADMIN' ||
        req.user.organizationId === proposal.organizationId ||
        req.user.organizationId === proposal.opportunity.organizationId;

      if (!isAllowed) {
        res.status(403).json({ success: false, message: 'Access restricted to RFQ participants.' });
        return;
      }

      const msg = await prisma.opportunityMessage.create({
        data: {
          opportunityProposalId: proposalId,
          organizationId: req.user.organizationId,
          senderUserId: req.user.userId,
          body,
        },
        include: {
          sender: { select: { id: true, fullName: true, email: true } },
        },
      });

      res.status(201).json({ success: true, data: msg });
    } catch (err) {
      next(err);
    }
  }
}
