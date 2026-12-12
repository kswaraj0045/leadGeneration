import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { matchingQuerySchema, parsePromptSchema } from '../validators/index.js';
import { matchingEngine } from '../services/matchingEngine.js';
import { AiService } from '../services/aiService.js';
import { IcpService, computeIcpFit } from '../services/icpService.js';
import { AuthenticatedRequest } from '../types/index.js';
import { toJsonString } from '../lib/json.js';

export class MatchingController {
  static async match(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const criteria = matchingQuerySchema.parse(req.body);

      // Pre-filter candidate companies in PostgreSQL before loading relations and scoring
      const candidateWhere: any = matchingEngine.buildCandidateWhere(criteria);
      if (criteria.excludeExisting && req.user?.organizationId) {
        const exclusions = await IcpService.getOrgExclusions(req.user.organizationId);
        if (exclusions.companyIds.length > 0) {
          candidateWhere.id = { notIn: exclusions.companyIds };
        }
        if (exclusions.domains.length > 0) {
          candidateWhere.AND = [
            ...(candidateWhere.AND || []),
            ...exclusions.domains.map((dom) => ({
              OR: [{ website: null }, { NOT: { website: { contains: dom } } }],
            })),
          ];
        }
      }

      let companies = await prisma.company.findMany({
        where: candidateWhere,
        take: 150,
        orderBy: [{ verificationStatus: 'desc' }, { updatedAt: 'desc' }],
        include: {
          category: {
            select: { name: true, slug: true, industry: { select: { name: true, slug: true } } },
          },
          capabilities: true,
          products: true,
          services: true,
          certifications: true,
          industriesServed: true,
        },
      });

      // If strict pre-filter returned 0 candidates and location-only or broad fallback is helpful, evaluate top verified candidates
      if (companies.length === 0 && Object.keys(candidateWhere).length > 0) {
        const fallbackWhere: any = {};
        if (candidateWhere.id) fallbackWhere.id = candidateWhere.id;
        if (criteria.excludeExisting && candidateWhere.AND) {
          fallbackWhere.AND = candidateWhere.AND;
        }
        companies = await prisma.company.findMany({
          where: fallbackWhere,
          take: 50,
          orderBy: [{ verificationStatus: 'desc' }, { updatedAt: 'desc' }],
          include: {
            category: {
              select: { name: true, slug: true, industry: { select: { name: true, slug: true } } },
            },
            capabilities: true,
            products: true,
            services: true,
            certifications: true,
            industriesServed: true,
          },
        });
      }

      // Execute rule-based explainable matching engine
      const activeIcp = await IcpService.getActiveIcpForOrg(req.user?.organizationId || null);
      const rankedResults = matchingEngine.evaluate(companies as any, criteria).map((m) => ({
        ...m,
        company: {
          ...m.company,
          icpFit: activeIcp ? computeIcpFit(m.company, activeIcp) : null,
        },
      }));

      // Save to SearchHistory if user belongs to an organization
      if (req.user?.organizationId) {
        await prisma.searchHistory.create({
          data: {
            organizationId: req.user.organizationId,
            userId: req.user.userId,
            queryText: `Matching Query (${[
              ...criteria.targetCapabilities,
              ...criteria.targetProducts,
              ...criteria.targetServices,
            ].join(', ')})`,
            filters: toJsonString(criteria, '{}'),
            resultCount: rankedResults.length,
          },
        });
      }

      res.json({
        success: true,
        data: {
          matches: rankedResults,
          totalEvaluated: companies.length,
          appliedWeights: criteria.customWeights || {
            capabilities: 0.35,
            products: 0.25,
            industry: 0.20,
            location: 0.10,
            certifications: 0.10,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async parsePrompt(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      const { prompt } = parsePromptSchema.parse(req.body);
      const parsed = await AiService.parseSourcingPrompt(prompt);
      res.json({
        success: true,
        data: parsed,
      });
    } catch (err) {
      next(err);
    }
  }
}
