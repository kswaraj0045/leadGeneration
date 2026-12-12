import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import { ContactService } from './contactService.js';
import { IcpService, computeIcpFit } from './icpService.js';
import { toJsonString } from '../lib/json.js';

export interface CompanyFilterOptions {
  q?: string;
  name?: string;
  industry?: string;
  category?: string;
  companyType?: string;
  country?: string;
  service?: string;
  product?: string;
  certification?: string;
  verificationStatus?: 'UNVERIFIED' | 'CLAIMED' | 'VERIFIED';
  excludeExisting?: boolean;
  page?: number;
  limit?: number;
  sortBy?: 'name' | 'yearEstablished' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export class CompanyService {
  static async findCompanies(filters: CompanyFilterOptions, userOrgId?: string | null) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 12));
    const skip = (page - 1) * limit;

    const where: Prisma.CompanyWhereInput = {};
    const andConditions: Prisma.CompanyWhereInput[] = [];

    // Verification status filter
    if (filters.verificationStatus) {
      where.verificationStatus = filters.verificationStatus;
    }

    // Company name search
    if (filters.name && filters.name.trim()) {
      where.name = { contains: filters.name.trim() };
    }

    // Industry filter (by slug, id, or name)
    if (filters.industry && filters.industry !== 'all') {
      andConditions.push({
        category: {
          industry: {
            OR: [
              { slug: filters.industry },
              { id: filters.industry },
              { name: { contains: filters.industry } },
            ],
          },
        },
      });
    }

    // Category filter (by slug or categoryId)
    if (filters.category && filters.category !== 'all') {
      andConditions.push({
        category: {
          OR: [{ slug: filters.category }, { id: filters.category }],
        },
      });
    }

    // Company type filter
    if (filters.companyType && filters.companyType !== 'all') {
      where.companyType = { contains: filters.companyType.trim() } as any;
    }

    // Country / location filter
    if (filters.country && filters.country !== 'all') {
      where.hqCountry = { contains: filters.country.trim() } as any;
    }

    // Service filter
    if (filters.service && filters.service !== 'all') {
      const svc = filters.service.trim();
      andConditions.push({
        services: {
          some: {
            OR: [
              { name: { contains: svc } },
              { category: { contains: svc } },
            ],
          },
        },
      });
    }

    // Product / component filter
    if (filters.product && filters.product !== 'all') {
      const prod = filters.product.trim();
      andConditions.push({
        products: {
          some: {
            OR: [
              { name: { contains: prod } },
              { category: { contains: prod } },
            ],
          },
        },
      });
    }

    // Certification filter
    if (filters.certification && filters.certification !== 'all') {
      andConditions.push({
        certifications: {
          some: {
            name: {
              contains: filters.certification,
            },
          },
        },
      });
    }

    // Keyword search (SQLite tokenized LIKE search — ASCII case-insensitive)
    if (filters.q && filters.q.trim()) {
      const query = filters.q.trim();
      const tokens = query
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);

      const tokenClauses: Prisma.CompanyWhereInput[] = (tokens.length > 0 ? tokens : [query]).map((token) => ({
        OR: [
          { name: { contains: token } },
          { description: { contains: token } },
          { hqCity: { contains: token } },
          { hqState: { contains: token } },
          { hqCountry: { contains: token } },
          {
            capabilities: {
              some: {
                OR: [
                  { name: { contains: token } },
                  { specifications: { contains: token } },
                ],
              },
            },
          },
          {
            products: {
              some: {
                OR: [
                  { name: { contains: token } },
                  { description: { contains: token } },
                ],
              },
            },
          },
          {
            services: {
              some: {
                OR: [
                  { name: { contains: token } },
                  { description: { contains: token } },
                ],
              },
            },
          },
        ],
      }));

      andConditions.push(...tokenClauses);
    }

    if (filters.excludeExisting && userOrgId) {
      const exclusions = await IcpService.getOrgExclusions(userOrgId);
      if (exclusions.companyIds.length > 0) {
        andConditions.push({ id: { notIn: exclusions.companyIds } });
      }
      for (const dom of exclusions.domains) {
        andConditions.push({
          OR: [
            { website: null },
            { NOT: { website: { contains: dom } } },
          ],
        });
      }
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const orderBy: Prisma.CompanyOrderByWithRelationInput = {};
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder || 'desc';
    orderBy[sortBy] = sortOrder;

    const [total, companies, activeIcp] = await Promise.all([
      prisma.company.count({ where }),
      prisma.company.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          category: {
            select: {
              id: true,
              name: true,
              slug: true,
              industry: {
                select: { id: true, name: true, slug: true },
              },
            },
          },
          capabilities: {
            take: 4,
          },
          products: {
            take: 4,
          },
          services: {
            take: 4,
          },
          certifications: true,
          industriesServed: true,
          intentSignals: {
            orderBy: { signalDate: 'desc' },
            take: 2,
          },
          _count: {
            select: {
              contacts: { where: { isSuppressed: false } },
            },
          },
          savedIn: userOrgId
            ? {
                where: { organizationId: userOrgId },
                select: { id: true, status: true },
              }
            : false,
          watchedByOrgs: userOrgId
            ? {
                where: { organizationId: userOrgId },
                select: { id: true },
              }
            : false,
        },
      }),
      IcpService.getActiveIcpForOrg(userOrgId),
    ]);

    const formatted = companies.map((c) => ({
      ...c,
      isSaved: userOrgId ? (c as any).savedIn?.length > 0 : false,
      savedStatus: userOrgId && (c as any).savedIn?.length > 0 ? (c as any).savedIn[0].status : null,
      isWatched: userOrgId ? (c as any).watchedByOrgs?.length > 0 : false,
      icpFit: activeIcp ? computeIcpFit(c, activeIcp) : null,
    }));

    return {
      companies: formatted,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  static async getCompanyBySlugOrId(slugOrId: string, userOrgId?: string | null) {
    const company = await prisma.company.findFirst({
      where: {
        OR: [{ slug: slugOrId }, { id: slugOrId }],
      },
      include: {
        category: {
          include: { industry: true },
        },
        capabilities: true,
        products: true,
        services: true,
        certifications: true,
        industriesServed: true,
        supplyNeeds: true,
        intentSignals: {
          orderBy: { signalDate: 'desc' },
          take: 10,
        },
        contacts: {
          where: { isSuppressed: false },
          orderBy: [{ emailStatus: 'asc' }, { seniority: 'asc' }],
        },
        savedIn: userOrgId
          ? {
              where: { organizationId: userOrgId },
              include: { user: { select: { fullName: true } } },
            }
          : false,
        watchedByOrgs: userOrgId
          ? {
              where: { organizationId: userOrgId },
              select: { id: true },
            }
          : false,
      },
    });

    if (!company) {
      throw new Error('Company not found.');
    }

    const [revealedIds, activeIcp] = await Promise.all([
      ContactService.getRevealedContactIds(
        userOrgId,
        company.contacts.map((c) => c.id)
      ),
      IcpService.getActiveIcpForOrg(userOrgId),
    ]);
    const maskedContacts = company.contacts.map((c) =>
      ContactService.formatContactForViewer(c, revealedIds)
    );

    const savedRecord = userOrgId && (company as any).savedIn?.length > 0 ? (company as any).savedIn[0] : null;

    return {
      ...company,
      contacts: maskedContacts,
      isSaved: !!savedRecord,
      savedDetails: savedRecord,
      isWatched: userOrgId ? (company as any).watchedByOrgs?.length > 0 : false,
      icpFit: activeIcp ? computeIcpFit(company, activeIcp) : null,
    };
  }

  static async findLookalikes(companyId: string, userOrgId?: string | null, limit = 6) {
    const refCompany = await prisma.company.findUnique({
      where: { id: companyId },
      include: {
        category: { include: { industry: true } },
        capabilities: true,
        products: true,
        services: true,
        certifications: true,
      },
    });

    if (!refCompany) {
      throw Object.assign(new Error('Reference company not found.'), { statusCode: 404 });
    }

    const [candidates, activeIcp, exclusions] = await Promise.all([
      prisma.company.findMany({
        where: { id: { not: refCompany.id } },
        include: {
          category: { include: { industry: true } },
          capabilities: true,
          products: true,
          services: true,
          certifications: true,
          _count: { select: { contacts: { where: { isSuppressed: false } } } },
        },
      }),
      IcpService.getActiveIcpForOrg(userOrgId),
      IcpService.getOrgExclusions(userOrgId),
    ]);

    const refCaps = new Set(refCompany.capabilities.map((c) => c.name.toLowerCase()));
    const refSvcs = new Set(refCompany.services.map((s) => s.name.toLowerCase()));
    const refProds = new Set(refCompany.products.map((p) => p.name.toLowerCase()));
    const refCerts = new Set(refCompany.certifications.map((c) => c.name.toLowerCase()));

    const scored = candidates
      .filter((c) => !exclusions.companyIds.includes(c.id))
      .map((cand) => {
        let score = 0;
        const matchReasons: string[] = [];

        if (cand.categoryId === refCompany.categoryId) {
          score += 28;
          matchReasons.push(`Same category (${cand.category?.name})`);
        } else if (cand.category?.industryId === refCompany.category?.industryId) {
          score += 14;
          matchReasons.push(`Same industry (${cand.category?.industry?.name})`);
        }

        if (cand.companyType.toLowerCase() === refCompany.companyType.toLowerCase()) {
          score += 8;
        }

        const sharedCaps = cand.capabilities
          .map((c) => c.name)
          .filter((name) => refCaps.has(name.toLowerCase()));
        const sharedSvcs = cand.services
          .map((s) => s.name)
          .filter((name) => refSvcs.has(name.toLowerCase()));
        const sharedTechCount = sharedCaps.length + sharedSvcs.length;
        if (sharedTechCount > 0) {
          score += Math.min(28, sharedTechCount * 9);
          matchReasons.push(`Shared capabilities/services: ${[...sharedCaps, ...sharedSvcs].slice(0, 3).join(', ')}`);
        }

        const sharedProds = cand.products
          .map((p) => p.name)
          .filter((name) => refProds.has(name.toLowerCase()));
        if (sharedProds.length > 0) {
          score += Math.min(14, sharedProds.length * 7);
          matchReasons.push(`Similar products: ${sharedProds.slice(0, 2).join(', ')}`);
        }

        const sharedCerts = cand.certifications
          .map((c) => c.name)
          .filter((name) => refCerts.has(name.toLowerCase()));
        if (sharedCerts.length > 0) {
          score += Math.min(12, sharedCerts.length * 6);
          matchReasons.push(`Shared certifications: ${sharedCerts.slice(0, 2).join(', ')}`);
        }

        if (cand.hqCountry.toLowerCase() === refCompany.hqCountry.toLowerCase()) {
          score += 6;
          matchReasons.push(`Same region (${cand.hqCountry})`);
        }

        if (cand.employeeCountRange && cand.employeeCountRange === refCompany.employeeCountRange) {
          score += 4;
        }

        return {
          company: {
            ...cand,
            icpFit: activeIcp ? computeIcpFit(cand, activeIcp) : null,
          },
          lookalikeScore: Math.min(99, score),
          matchReasons: matchReasons.length > 0 ? matchReasons : ['Adjacent electronics ecosystem supplier'],
        };
      })
      .filter((item) => item.lookalikeScore > 0)
      .sort((a, b) => b.lookalikeScore - a.lookalikeScore)
      .slice(0, limit);

    return {
      referenceCompany: { id: refCompany.id, name: refCompany.name },
      lookalikes: scored,
    };
  }

  static async getSearchSuggestions(query: string) {
    if (!query || query.trim().length < 2) {
      return { companies: [], capabilities: [], products: [] };
    }

    const q = query.trim();

    const [companies, capabilities, products] = await Promise.all([
      prisma.company.findMany({
        where: { name: { contains: q } },
        select: { id: true, name: true, slug: true, hqCountry: true },
        take: 5,
      }),
      prisma.companyCapability.findMany({
        where: { name: { contains: q } },
        select: { name: true, capabilityType: true },
        distinct: ['name'],
        take: 5,
      }),
      prisma.companyProduct.findMany({
        where: { name: { contains: q } },
        select: { name: true, category: true },
        distinct: ['name'],
        take: 5,
      }),
    ]);

    return {
      companies,
      capabilities: capabilities.map((c) => ({ label: c.name, type: c.capabilityType })),
      products: products.map((p) => ({ label: p.name, category: p.category })),
    };
  }

  static async getTaxonomy() {
    return prisma.industry.findMany({
      include: {
        categories: {
          include: {
            _count: {
              select: { companies: true },
            },
          },
        },
      },
    });
  }

  static async getDatabaseFacets() {
    const [totalCompanies, industries, countries, services, products, certifications] = await Promise.all([
      prisma.company.count(),
      prisma.industry.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true },
      }),
      prisma.company.groupBy({
        by: ['hqCountry'],
        _count: { id: true },
        orderBy: { hqCountry: 'asc' },
      }),
      prisma.companyService.findMany({
        select: { name: true },
        distinct: ['name'],
        orderBy: { name: 'asc' },
      }),
      prisma.companyProduct.findMany({
        select: { name: true },
        distinct: ['name'],
        orderBy: { name: 'asc' },
      }),
      prisma.companyCertification.findMany({
        select: { name: true },
        distinct: ['name'],
        orderBy: { name: 'asc' },
      }),
    ]);

    return {
      totalCompanies,
      industries,
      locations: countries.map((c) => ({ country: c.hqCountry, count: c._count.id })),
      services: services.map((s) => s.name),
      products: products.map((p) => p.name),
      certifications: certifications.map((cert) => cert.name),
    };
  }

  static async verifyCompany(
    companyId: string,
    verificationStatus: 'UNVERIFIED' | 'CLAIMED' | 'VERIFIED',
    verificationNotes?: string,
    adminUserId?: string,
    adminEmail?: string
  ) {
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        verificationStatus,
        verificationNotes,
        updatedAt: new Date(),
      },
    });

    // Record audit log
    await prisma.auditLog.create({
      data: {
        userId: adminUserId,
        userEmail: adminEmail,
        action: 'COMPANY_VERIFY',
        entityType: 'Company',
        entityId: companyId,
        details: toJsonString({
          status: verificationStatus,
          notes: verificationNotes,
          companyName: updated.name,
        }, '{}'),
      },
    });

    return updated;
  }
}
