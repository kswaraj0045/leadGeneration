import { Prisma } from '@prisma/client';
import prisma from '../lib/prisma.js';
import { ContactService } from './contactService.js';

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
      where.name = { contains: filters.name.trim(), mode: 'insensitive' };
    }

    // Industry filter (by slug, id, or name)
    if (filters.industry && filters.industry !== 'all') {
      andConditions.push({
        category: {
          industry: {
            OR: [
              { slug: filters.industry },
              { id: filters.industry },
              { name: { equals: filters.industry, mode: 'insensitive' } },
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
      where.companyType = { equals: filters.companyType, mode: 'insensitive' } as any;
    }

    // Country / location filter
    if (filters.country && filters.country !== 'all') {
      where.hqCountry = { equals: filters.country, mode: 'insensitive' } as any;
    }

    // Service filter
    if (filters.service && filters.service !== 'all') {
      const svc = filters.service.trim();
      andConditions.push({
        services: {
          some: {
            OR: [
              { name: { contains: svc, mode: 'insensitive' } },
              { category: { contains: svc, mode: 'insensitive' } },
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
              { name: { contains: prod, mode: 'insensitive' } },
              { category: { contains: prod, mode: 'insensitive' } },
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
              mode: 'insensitive',
            },
          },
        },
      });
    }

    // Keyword search (PostgreSQL full-text / trigram + tokenized case-insensitive fallback)
    if (filters.q && filters.q.trim()) {
      const query = filters.q.trim();
      const tokens = query
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2);

      // Query PostgreSQL full-text + pg_trgm similarity IDs when available
      let pgMatchedIds: string[] = [];
      try {
        const rows = await prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM "Company"
          WHERE to_tsvector('english', coalesce("name",'') || ' ' || coalesce("description",'') || ' ' || coalesce("hqCity",'') || ' ' || coalesce("hqCountry",''))
                @@ plainto_tsquery('english', ${query})
             OR similarity("name", ${query}) > 0.25
          LIMIT 100
        `;
        pgMatchedIds = rows.map((r) => r.id);
      } catch {
        // Fallback smoothly if pg_trgm/FTS is unavailable
      }

      const tokenClauses: Prisma.CompanyWhereInput[] = (tokens.length > 0 ? tokens : [query]).map((token) => ({
        OR: [
          { name: { contains: token, mode: 'insensitive' } },
          { description: { contains: token, mode: 'insensitive' } },
          { hqCity: { contains: token, mode: 'insensitive' } },
          { hqState: { contains: token, mode: 'insensitive' } },
          { hqCountry: { contains: token, mode: 'insensitive' } },
          {
            capabilities: {
              some: {
                OR: [
                  { name: { contains: token, mode: 'insensitive' } },
                  { specifications: { contains: token, mode: 'insensitive' } },
                ],
              },
            },
          },
          {
            products: {
              some: {
                OR: [
                  { name: { contains: token, mode: 'insensitive' } },
                  { description: { contains: token, mode: 'insensitive' } },
                ],
              },
            },
          },
          {
            services: {
              some: {
                OR: [
                  { name: { contains: token, mode: 'insensitive' } },
                  { description: { contains: token, mode: 'insensitive' } },
                ],
              },
            },
          },
        ],
      }));

      if (pgMatchedIds.length > 0) {
        andConditions.push({
          OR: [{ id: { in: pgMatchedIds } }, { AND: tokenClauses }],
        });
      } else {
        andConditions.push(...tokenClauses);
      }
    }

    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    const orderBy: Prisma.CompanyOrderByWithRelationInput = {};
    const sortBy = filters.sortBy || 'createdAt';
    const sortOrder = filters.sortOrder || 'desc';
    orderBy[sortBy] = sortOrder;

    const [total, companies] = await Promise.all([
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
        },
      }),
    ]);

    const formatted = companies.map((c) => ({
      ...c,
      isSaved: userOrgId ? (c as any).savedIn?.length > 0 : false,
      savedStatus: userOrgId && (c as any).savedIn?.length > 0 ? (c as any).savedIn[0].status : null,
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
      },
    });

    if (!company) {
      throw new Error('Company not found.');
    }

    const revealedIds = await ContactService.getRevealedContactIds(
      userOrgId,
      company.contacts.map((c) => c.id)
    );
    const maskedContacts = company.contacts.map((c) =>
      ContactService.formatContactForViewer(c, revealedIds)
    );

    const savedRecord = userOrgId && (company as any).savedIn?.length > 0 ? (company as any).savedIn[0] : null;

    return {
      ...company,
      contacts: maskedContacts,
      isSaved: !!savedRecord,
      savedDetails: savedRecord,
    };
  }

  static async getSearchSuggestions(query: string) {
    if (!query || query.trim().length < 2) {
      return { companies: [], capabilities: [], products: [] };
    }

    const q = query.trim();

    const [companies, capabilities, products] = await Promise.all([
      prisma.company.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        select: { id: true, name: true, slug: true, hqCountry: true },
        take: 5,
      }),
      prisma.companyCapability.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
        select: { name: true, capabilityType: true },
        distinct: ['name'],
        take: 5,
      }),
      prisma.companyProduct.findMany({
        where: { name: { contains: q, mode: 'insensitive' } },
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
        details: {
          status: verificationStatus,
          notes: verificationNotes,
          companyName: updated.name,
        },
      },
    });

    return updated;
  }
}
