import {
  Prisma,
  Company,
  CompanyCapability,
  CompanyProduct,
  CompanyService,
  CompanyCertification,
  CompanyIndustryServed,
} from '@prisma/client';

export interface CompanyWithRelations extends Company {
  capabilities: CompanyCapability[];
  products: CompanyProduct[];
  services: CompanyService[];
  certifications: CompanyCertification[];
  industriesServed: CompanyIndustryServed[];
  category?: { name: string; slug: string };
}

export interface MatchingWeights {
  capabilities: number;
  products: number;
  industry: number;
  location: number;
  certifications: number;
}

export interface MatchingRequirements {
  targetServices?: string[];
  targetProducts?: string[];
  targetCapabilities?: string[];
  preferredCountries?: string[];
  preferredIndustries?: string[];
  requiredCertifications?: string[];
  customWeights?: Partial<MatchingWeights>;
}

export interface MatchBreakdown {
  capabilitiesScore: number;
  productsScore: number;
  industryScore: number;
  locationScore: number;
  certificationsScore: number;
}

export interface CompanyMatchResult {
  company: CompanyWithRelations;
  totalScore: number; // 0 to 100
  breakdown: MatchBreakdown;
  matchReasons: string[];
  gapNotes: string[];
}

const SYNONYM_GROUPS: string[][] = [
  ['pcb assembly', 'pcba', 'ems', 'smt', 'surface mount', 'electronics manufacturing'],
  ['pcb manufacturing', 'pcb fabrication', 'bare board', 'hdi', 'multilayer pcb', 'printed circuit'],
  ['ic packaging', 'osat', 'bga', 'qfn', 'flip-chip', 'sip', 'wire bonding', 'assembly and test'],
  ['semiconductor testing', 'ate', 'wafer sort', 'wafer probing', 'burn-in', 'reliability testing'],
  ['ic design', 'fabless', 'asic', 'soc', 'rtl', 'microarchitecture'],
  ['foundry', 'wafer fab', 'cmos', 'finfet', 'gan', 'sic', 'epitaxial'],
  ['component distribution', 'distributor', 'authorized distributor', 'bom consolidation'],
  ['pcb design', 'schematic capture', 'layout'],
  ['microcontrollers', 'mcu', 'risc-v', 'arm cortex', 'embedded processor'],
  ['electronic components', 'passives', 'mlcc', 'resistors', 'inductors', 'mosfets', 'diodes'],
];

const STOP_WORDS = new Set(['and', 'the', 'for', 'with', 'services', 'service', 'components', 'provider']);

export function expandTermWithSynonyms(term: string): string[] {
  const normalized = term.trim().toLowerCase();
  if (!normalized) return [];

  const expanded = new Set<string>([normalized]);

  for (const group of SYNONYM_GROUPS) {
    if (group.some((phrase) => normalized.includes(phrase) || phrase.includes(normalized))) {
      for (const phrase of group) {
        expanded.add(phrase);
      }
    }
  }

  // Add significant tokens (>= 3 chars, excluding generic stop words)
  const tokens = normalized
    .split(/[\s/,&-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  for (const token of tokens) {
    expanded.add(token);
  }

  return Array.from(expanded);
}

export class TransparentMatchingEngine {
  private defaultWeights: MatchingWeights = {
    capabilities: 0.35,
    products: 0.25,
    industry: 0.20,
    location: 0.10,
    certifications: 0.10,
  };

  /**
   * Builds a PostgreSQL Prisma `where` pre-filter so matching scales without loading the entire table.
   */
  public buildCandidateWhere(req: MatchingRequirements): Prisma.CompanyWhereInput {
    const orClauses: Prisma.CompanyWhereInput[] = [];

    const capTerms = [...(req.targetCapabilities || []), ...(req.targetServices || [])];
    for (const term of capTerms) {
      for (const variant of expandTermWithSynonyms(term)) {
        orClauses.push(
          { capabilities: { some: { OR: [{ name: { contains: variant, mode: 'insensitive' } }, { specifications: { contains: variant, mode: 'insensitive' } }] } } },
          { services: { some: { OR: [{ name: { contains: variant, mode: 'insensitive' } }, { description: { contains: variant, mode: 'insensitive' } }, { category: { contains: variant, mode: 'insensitive' } }] } } },
          { category: { name: { contains: variant, mode: 'insensitive' } } },
          { description: { contains: variant, mode: 'insensitive' } }
        );
      }
    }

    for (const prod of req.targetProducts || []) {
      for (const variant of expandTermWithSynonyms(prod)) {
        orClauses.push({
          products: {
            some: {
              OR: [
                { name: { contains: variant, mode: 'insensitive' } },
                { category: { contains: variant, mode: 'insensitive' } },
                { description: { contains: variant, mode: 'insensitive' } },
              ],
            },
          },
        });
      }
    }

    for (const ind of req.preferredIndustries || []) {
      const clean = ind.trim();
      if (!clean) continue;
      orClauses.push(
        { industriesServed: { some: { industryName: { contains: clean, mode: 'insensitive' } } } },
        { companyType: { contains: clean, mode: 'insensitive' } },
        { category: { name: { contains: clean, mode: 'insensitive' } } }
      );
    }

    for (const country of req.preferredCountries || []) {
      const clean = country.trim();
      if (!clean) continue;
      orClauses.push(
        { hqCountry: { equals: clean, mode: 'insensitive' } },
        { hqState: { contains: clean, mode: 'insensitive' } },
        { hqCity: { contains: clean, mode: 'insensitive' } }
      );
    }

    for (const cert of req.requiredCertifications || []) {
      const clean = cert.trim();
      if (!clean) continue;
      orClauses.push({
        certifications: { some: { name: { contains: clean, mode: 'insensitive' } } },
      });
    }

    if (orClauses.length === 0) {
      return {};
    }

    return { OR: orClauses };
  }

  /**
   * Evaluates and ranks companies against requirement criteria using an explainable, weighted algorithm.
   */
  public evaluate(companies: CompanyWithRelations[], req: MatchingRequirements): CompanyMatchResult[] {
    const weights: MatchingWeights = {
      ...this.defaultWeights,
      ...(req.customWeights || {}),
    };

    const totalWeight =
      weights.capabilities +
        weights.products +
        weights.industry +
        weights.location +
        weights.certifications || 1;

    const normalizedWeights: MatchingWeights = {
      capabilities: weights.capabilities / totalWeight,
      products: weights.products / totalWeight,
      industry: weights.industry / totalWeight,
      location: weights.location / totalWeight,
      certifications: weights.certifications / totalWeight,
    };

    const results: CompanyMatchResult[] = companies.map((company) => {
      return this.scoreCompany(company, req, normalizedWeights);
    });

    return results.sort((a, b) => b.totalScore - a.totalScore);
  }

  private matchesTextWithSynonyms(
    haystacks: (string | null | undefined)[],
    target: string
  ): { matched: boolean; exact: boolean } {
    const targetLower = target.trim().toLowerCase();
    if (!targetLower) return { matched: false, exact: false };

    const validTexts = haystacks.filter((h): h is string => Boolean(h)).map((h) => h.toLowerCase());
    if (validTexts.some((t) => t.includes(targetLower))) {
      return { matched: true, exact: true };
    }

    const variants = expandTermWithSynonyms(targetLower);
    const matchedVariant = variants.some((v) => validTexts.some((t) => t.includes(v)));
    return { matched: matchedVariant, exact: false };
  }

  private scoreCompany(
    company: CompanyWithRelations,
    req: MatchingRequirements,
    weights: MatchingWeights
  ): CompanyMatchResult {
    const matchReasons: string[] = [];
    const gapNotes: string[] = [];

    // 1. Capabilities & Services Matching (Weight: 35%)
    let capabilitiesScore = 100;
    const targetCaps = Array.from(new Set([...(req.targetCapabilities || []), ...(req.targetServices || [])]));
    if (targetCaps.length > 0) {
      let earned = 0;
      const capAndServiceTexts = [
        ...company.capabilities.flatMap((c) => [c.name, c.specifications, c.capabilityType]),
        ...company.services.flatMap((s) => [s.name, s.description, s.category]),
        company.category?.name,
      ];

      targetCaps.forEach((target) => {
        const res = this.matchesTextWithSynonyms(capAndServiceTexts, target);
        if (res.matched) {
          earned += res.exact ? 1 : 0.85;
          matchReasons.push(
            res.exact
              ? `Provides technical capability or service: "${target}"`
              : `Matches related capability or service for "${target}"`
          );
        } else {
          gapNotes.push(`Does not explicitly list capability/service: "${target}"`);
        }
      });
      capabilitiesScore = Math.round((earned / targetCaps.length) * 100);
    }

    // 2. Products Matching (Weight: 25%)
    let productsScore = 100;
    const targetProds = req.targetProducts || [];
    if (targetProds.length > 0) {
      let earned = 0;
      const productTexts = company.products.flatMap((p) => [p.name, p.description, p.category, p.partNumberOrSpec]);
      targetProds.forEach((prod) => {
        const res = this.matchesTextWithSynonyms(productTexts, prod);
        if (res.matched) {
          earned += res.exact ? 1 : 0.85;
          matchReasons.push(`Manufactures or supplies product: "${prod}"`);
        } else {
          gapNotes.push(`Catalog does not list: "${prod}"`);
        }
      });
      productsScore = Math.round((earned / targetProds.length) * 100);
    }

    // 3. Industry Segment Matching (Weight: 20%)
    let industryScore = 100;
    const targetIndustries = req.preferredIndustries || [];
    if (targetIndustries.length > 0) {
      let matchedCount = 0;
      targetIndustries.forEach((ind) => {
        const indLower = ind.toLowerCase();
        const matched =
          company.industriesServed.some((s) => s.industryName.toLowerCase().includes(indLower)) ||
          company.companyType.toLowerCase().includes(indLower) ||
          (company.category?.name && company.category.name.toLowerCase().includes(indLower));

        if (matched) {
          matchedCount++;
          matchReasons.push(`Serves requested market sector: "${ind}"`);
        } else {
          gapNotes.push(`Does not specifically focus on: "${ind}"`);
        }
      });
      industryScore = Math.round((matchedCount / targetIndustries.length) * 100);
    }

    // 4. Geographical / Location Fit (Weight: 10%)
    let locationScore = 100;
    const preferredCountries = req.preferredCountries || [];
    if (preferredCountries.length > 0) {
      const match = preferredCountries.some(
        (c) =>
          company.hqCountry.toLowerCase() === c.toLowerCase() ||
          company.hqState.toLowerCase() === c.toLowerCase() ||
          company.hqCity.toLowerCase() === c.toLowerCase()
      );
      if (match) {
        locationScore = 100;
        matchReasons.push(`Headquartered in preferred location: ${company.hqCity}, ${company.hqCountry}`);
      } else {
        locationScore = 30;
        gapNotes.push(`Location is outside target regions (located in ${company.hqCountry})`);
      }
    }

    // 5. Certifications Compliance (Weight: 10%)
    let certificationsScore = 100;
    const reqCerts = req.requiredCertifications || [];
    if (reqCerts.length > 0) {
      let matchedCount = 0;
      reqCerts.forEach((cert) => {
        const certLower = cert.toLowerCase();
        const matched = company.certifications.some((c) => c.name.toLowerCase().includes(certLower));
        if (matched) {
          matchedCount++;
          matchReasons.push(`Holds required quality certification: "${cert}"`);
        } else {
          gapNotes.push(`Missing compliance certificate: "${cert}"`);
        }
      });
      certificationsScore = Math.round((matchedCount / reqCerts.length) * 100);
    }

    const totalScore = Math.round(
      capabilitiesScore * weights.capabilities +
        productsScore * weights.products +
        industryScore * weights.industry +
        locationScore * weights.location +
        certificationsScore * weights.certifications
    );

    return {
      company,
      totalScore: Math.min(100, Math.max(0, totalScore)),
      breakdown: {
        capabilitiesScore,
        productsScore,
        industryScore,
        locationScore,
        certificationsScore,
      },
      matchReasons,
      gapNotes,
    };
  }
}

export const matchingEngine = new TransparentMatchingEngine();
