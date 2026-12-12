import prisma from '../lib/prisma.js';
import { parseJsonArray, toJsonString } from '../lib/json.js';

function formatIcpProfile<T extends Record<string, any>>(icp: T) {
  return {
    ...icp,
    targetIndustries: parseJsonArray(icp.targetIndustries),
    targetCategories: parseJsonArray(icp.targetCategories),
    targetCountries: parseJsonArray(icp.targetCountries),
    employeeRanges: parseJsonArray(icp.employeeRanges),
    requiredCapabilities: parseJsonArray(icp.requiredCapabilities),
    requiredCertifications: parseJsonArray(icp.requiredCertifications),
    targetSeniorities: parseJsonArray(icp.targetSeniorities),
    targetDepartments: parseJsonArray(icp.targetDepartments),
  };
}

export interface IcpFitResult {
  grade: 'A' | 'B' | 'C';
  score: number;
  reasons: string[];
}

export function normalizeDomain(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;
  try {
    const withProto = trimmed.startsWith('http://') || trimmed.startsWith('https://')
      ? trimmed
      : `https://${trimmed}`;
    const host = new URL(withProto).hostname.replace(/^www\./, '');
    return host.includes('.') ? host : null;
  } catch {
    const cleaned = trimmed.replace(/^https?:\/\/(www\.)?/, '').split('/')[0].split('?')[0];
    return cleaned.includes('.') ? cleaned : null;
  }
}

export function computeIcpFit(company: any, icp: any): IcpFitResult {
  if (!icp) {
    return { grade: 'C', score: 0, reasons: [] };
  }

  let score = 0;
  let possible = 0;
  const reasons: string[] = [];

  const targetCategories: string[] = parseJsonArray(icp.targetCategories);
  const targetIndustries: string[] = parseJsonArray(icp.targetIndustries);
  const targetCountries: string[] = parseJsonArray(icp.targetCountries);
  const employeeRanges: string[] = parseJsonArray(icp.employeeRanges);
  const requiredCaps: string[] = parseJsonArray(icp.requiredCapabilities);
  const requiredCerts: string[] = parseJsonArray(icp.requiredCertifications);

  if (targetCategories.length > 0 || targetIndustries.length > 0) {
    possible += 25;
    const catName = (company.category?.name || '').toLowerCase();
    const catSlug = (company.category?.slug || '').toLowerCase();
    const indName = (company.category?.industry?.name || '').toLowerCase();
    const indSlug = (company.category?.industry?.slug || '').toLowerCase();

    const matchedCat = targetCategories.some((t) => {
      const tl = t.toLowerCase();
      return catName.includes(tl) || catSlug === tl;
    });
    const matchedInd = targetIndustries.some((t) => {
      const tl = t.toLowerCase();
      return indName.includes(tl) || indSlug === tl;
    });

    if (matchedCat) {
      score += 25;
      reasons.push(`Matches ICP category (${company.category?.name})`);
    } else if (matchedInd) {
      score += 18;
      reasons.push(`Matches ICP industry (${company.category?.industry?.name || company.category?.name})`);
    }
  }

  if (targetCountries.length > 0) {
    possible += 20;
    const compCountry = (company.hqCountry || '').toLowerCase();
    if (targetCountries.some((c) => c.toLowerCase() === compCountry)) {
      score += 20;
      reasons.push(`Located in target country (${company.hqCountry})`);
    }
  }

  if (employeeRanges.length > 0) {
    possible += 10;
    if (company.employeeCountRange && employeeRanges.includes(company.employeeCountRange)) {
      score += 10;
      reasons.push(`Matches employee size (${company.employeeCountRange})`);
    }
  }

  if (requiredCaps.length > 0) {
    possible += 25;
    const companyCapTokens = [
      ...(company.capabilities || []).map((c: any) => `${c.name} ${c.specifications || ''}`.toLowerCase()),
      ...(company.services || []).map((s: any) => `${s.name} ${s.description || ''}`.toLowerCase()),
    ].join(' ');
    const matchedCaps = requiredCaps.filter((rc) => companyCapTokens.includes(rc.toLowerCase()));
    if (matchedCaps.length > 0) {
      const ratio = matchedCaps.length / requiredCaps.length;
      score += Math.round(25 * ratio);
      reasons.push(`Has required capabilities: ${matchedCaps.join(', ')}`);
    }
  }

  if (requiredCerts.length > 0) {
    possible += 20;
    const companyCerts = (company.certifications || []).map((c: any) => c.name.toLowerCase());
    const matchedCerts = requiredCerts.filter((rc) =>
      companyCerts.some((cc: string) => cc.includes(rc.toLowerCase()) || rc.toLowerCase().includes(cc))
    );
    if (matchedCerts.length > 0) {
      const ratio = matchedCerts.length / requiredCerts.length;
      score += Math.round(20 * ratio);
      reasons.push(`Holds required certifications: ${matchedCerts.join(', ')}`);
    }
  }

  const normalizedScore = possible > 0 ? Math.min(100, Math.round((score / possible) * 100)) : 50;
  const grade: 'A' | 'B' | 'C' = normalizedScore >= 70 ? 'A' : normalizedScore >= 40 ? 'B' : 'C';

  return { grade, score: normalizedScore, reasons };
}

export class IcpService {
  static async getActiveIcpForOrg(organizationId: string | null | undefined) {
    if (!organizationId) return null;
    const active = await prisma.icpProfile.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
    return active ? formatIcpProfile(active) : null;
  }

  static async getOrgExclusions(organizationId: string | null | undefined) {
    if (!organizationId) return { companyIds: [] as string[], domains: [] as string[] };
    const rows = await prisma.excludedCompany.findMany({
      where: { organizationId },
      select: { companyId: true, domain: true },
    });
    const companyIds = rows.map((r) => r.companyId).filter((x): x is string => Boolean(x));
    const domains = rows.map((r) => r.domain).filter((x): x is string => Boolean(x));
    return { companyIds, domains };
  }

  static async listIcps(organizationId: string) {
    const items = await prisma.icpProfile.findMany({
      where: { organizationId },
      orderBy: [{ isActive: 'desc' }, { updatedAt: 'desc' }],
    });
    return items.map(formatIcpProfile);
  }

  static async saveIcp(organizationId: string, data: any) {
    const created = await prisma.$transaction(async (tx) => {
      if (data.isActive !== false) {
        await tx.icpProfile.updateMany({
          where: { organizationId, isActive: true },
          data: { isActive: false },
        });
      }
      return tx.icpProfile.create({
        data: {
          organizationId,
          name: data.name,
          isActive: data.isActive ?? true,
          targetIndustries: toJsonString(data.targetIndustries || [], '[]'),
          targetCategories: toJsonString(data.targetCategories || [], '[]'),
          targetCountries: toJsonString(data.targetCountries || [], '[]'),
          employeeRanges: toJsonString(data.employeeRanges || [], '[]'),
          requiredCapabilities: toJsonString(data.requiredCapabilities || [], '[]'),
          requiredCertifications: toJsonString(data.requiredCertifications || [], '[]'),
          targetSeniorities: toJsonString(data.targetSeniorities || [], '[]'),
          targetDepartments: toJsonString(data.targetDepartments || [], '[]'),
        },
      });
    });
    return formatIcpProfile(created);
  }

  static async listExclusions(organizationId: string) {
    return prisma.excludedCompany.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      include: {
        company: { select: { id: true, name: true, website: true, hqCountry: true } },
      },
    });
  }

  static async addExclusions(
    organizationId: string,
    userId: string,
    input: { domainsText?: string; companyId?: string; companyName?: string; reason?: string }
  ) {
    const created: any[] = [];

    if (input.companyId) {
      const comp = await prisma.company.findUnique({ where: { id: input.companyId } });
      if (comp) {
        const domain = normalizeDomain(comp.website);
        const existing = await prisma.excludedCompany.findFirst({
          where: { organizationId, companyId: comp.id },
        });
        if (!existing) {
          created.push(
            await prisma.excludedCompany.create({
              data: {
                organizationId,
                companyId: comp.id,
                companyName: comp.name,
                domain,
                reason: input.reason || 'Existing customer / Do not prospect',
                createdByUserId: userId,
              },
            })
          );
        }
      }
    }

    if (input.domainsText && input.domainsText.trim()) {
      const tokens = input.domainsText
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

      for (const token of tokens) {
        const domain = normalizeDomain(token);
        if (!domain) continue;
        const existing = await prisma.excludedCompany.findFirst({
          where: { organizationId, domain },
        });
        if (existing) continue;

        const matchingComp = await prisma.company.findFirst({
          where: { website: { contains: domain } },
          select: { id: true, name: true },
        });

        created.push(
          await prisma.excludedCompany.create({
            data: {
              organizationId,
              companyId: matchingComp?.id || null,
              companyName: matchingComp?.name || input.companyName || domain,
              domain,
              reason: input.reason || 'Do not prospect list',
              createdByUserId: userId,
            },
          })
        );
      }
    }

    return created;
  }
}
