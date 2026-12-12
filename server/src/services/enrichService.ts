import Papa from 'papaparse';
import prisma from '../lib/prisma.js';
import { normalizeDomain } from './icpService.js';
import { ContactService } from './contactService.js';
import { ExportService } from './exportService.js';

export interface EnrichedCompanyRow {
  inputName: string;
  inputDomain: string;
  matched: boolean;
  matchMethod: 'DOMAIN' | 'NAME' | 'UNMATCHED';
  companyId: string | null;
  companyName: string;
  industryCategory: string;
  companyType: string;
  location: string;
  website: string;
  employeeCountRange: string;
  verificationStatus: string;
  capabilities: string;
  certifications: string;
  intentSignalsCount: number;
  availableContactsCount: number;
  topContactName?: string;
  topContactTitle?: string;
  topContactEmail?: string | null;
  topContactPhone?: string | null;
  revealNote?: string;
}

export class EnrichService {
  static async enrichCsvList(params: {
    csvContent: string;
    autoRevealTopContact: boolean;
    userId: string;
    organizationId: string;
    userEmail?: string;
  }): Promise<{
    rows: EnrichedCompanyRow[];
    summary: { totalInput: number; matchedCount: number; revealedCount: number };
  }> {
    const parsed = Papa.parse<Record<string, string>>(params.csvContent.trim(), {
      header: true,
      skipEmptyLines: true,
    });

    // Fallback: if single-column raw lines without recognized headers, treat lines as domain or company names
    let inputEntries: { name: string; domain: string }[] = [];
    if (parsed.meta.fields && parsed.meta.fields.length > 0) {
      const fields = parsed.meta.fields;
      const nameCol = fields.find((f) => /^(company|company_?name|name|account)$/i.test(f.trim()));
      const domainCol = fields.find((f) => /^(domain|website|url|web)$/i.test(f.trim()));

      if (nameCol || domainCol) {
        inputEntries = parsed.data.map((r) => ({
          name: (nameCol ? r[nameCol] : '')?.trim() || '',
          domain: (domainCol ? r[domainCol] : '')?.trim() || '',
        }));
      }
    }

    if (inputEntries.length === 0) {
      inputEntries = params.csvContent
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !/^(name|company|domain|website)/i.test(l))
        .map((line) => {
          const [first, second] = line.split(',').map((s) => s.trim());
          const maybeDomain = normalizeDomain(second || first);
          return {
            name: first || '',
            domain: maybeDomain || (second || ''),
          };
        });
    }

    const allCompanies = await prisma.company.findMany({
      include: {
        category: { select: { name: true } },
        capabilities: { take: 6 },
        certifications: { take: 6 },
        contacts: {
          where: { isSuppressed: false },
          orderBy: [{ emailStatus: 'asc' }, { createdAt: 'asc' }],
          take: 5,
        },
        _count: { select: { intentSignals: true, contacts: { where: { isSuppressed: false } } } },
      },
    });

    const domainIndex = new Map<string, (typeof allCompanies)[number]>();
    for (const comp of allCompanies) {
      const dom = normalizeDomain(comp.website);
      if (dom) domainIndex.set(dom, comp);
    }

    const rows: EnrichedCompanyRow[] = [];
    let matchedCount = 0;
    let revealedCount = 0;
    let revealQuotaExhausted = false;

    for (const entry of inputEntries.slice(0, 100)) {
      if (!entry.name && !entry.domain) continue;

      const normInputDomain = normalizeDomain(entry.domain);
      let matchedCompany = normInputDomain ? domainIndex.get(normInputDomain) : undefined;
      let matchMethod: 'DOMAIN' | 'NAME' | 'UNMATCHED' = matchedCompany ? 'DOMAIN' : 'UNMATCHED';

      if (!matchedCompany && entry.name) {
        const targetLower = entry.name.toLowerCase();
        matchedCompany =
          allCompanies.find((c) => c.name.toLowerCase() === targetLower) ||
          allCompanies.find(
            (c) =>
              c.name.toLowerCase().includes(targetLower) ||
              (targetLower.length >= 4 && targetLower.includes(c.name.toLowerCase().split(' ')[0]))
          );
        if (matchedCompany) matchMethod = 'NAME';
      }

      if (!matchedCompany) {
        rows.push({
          inputName: entry.name || '—',
          inputDomain: entry.domain || '—',
          matched: false,
          matchMethod: 'UNMATCHED',
          companyId: null,
          companyName: entry.name || entry.domain,
          industryCategory: 'Not matched',
          companyType: '—',
          location: '—',
          website: entry.domain || '—',
          employeeCountRange: '—',
          verificationStatus: 'UNMATCHED',
          capabilities: '',
          certifications: '',
          intentSignalsCount: 0,
          availableContactsCount: 0,
        });
        continue;
      }

      matchedCount++;
      let topContactName: string | undefined;
      let topContactTitle: string | undefined;
      let topContactEmail: string | null | undefined;
      let topContactPhone: string | null | undefined;
      let revealNote: string | undefined;

      const bestContact = matchedCompany.contacts[0];
      if (bestContact) {
        topContactName = bestContact.fullName;
        topContactTitle = bestContact.jobTitle;

        if (params.autoRevealTopContact && !revealQuotaExhausted) {
          try {
            const revealed = await ContactService.revealContact(
              bestContact.id,
              params.userId,
              params.organizationId,
              params.userEmail
            );
            topContactEmail = revealed.contact.workEmail;
            topContactPhone = revealed.contact.directPhone;
            if (!revealed.alreadyRevealed) revealedCount++;
            revealNote = revealed.alreadyRevealed ? 'Already revealed by org' : 'Revealed (1 credit)';
          } catch (err: any) {
            revealQuotaExhausted = err?.statusCode === 429;
            revealNote = err?.message || 'Reveal skipped';
            topContactEmail = ContactService.maskEmail(bestContact.workEmail);
            topContactPhone = ContactService.maskPhone(bestContact.directPhone);
          }
        } else {
          const revealedIds = await ContactService.getRevealedContactIds(params.organizationId, [bestContact.id]);
          const formatted = ContactService.formatContactForViewer(bestContact, revealedIds);
          topContactEmail = formatted.workEmail;
          topContactPhone = formatted.directPhone;
          if (revealedIds.has(bestContact.id)) revealNote = 'Already revealed by org';
        }
      }

      rows.push({
        inputName: entry.name || matchedCompany.name,
        inputDomain: entry.domain || normalizeDomain(matchedCompany.website) || '—',
        matched: true,
        matchMethod,
        companyId: matchedCompany.id,
        companyName: matchedCompany.name,
        industryCategory: matchedCompany.category?.name || matchedCompany.companyType,
        companyType: matchedCompany.companyType,
        location: `${matchedCompany.hqCity}, ${matchedCompany.hqCountry}`,
        website: matchedCompany.website || '—',
        employeeCountRange: matchedCompany.employeeCountRange || 'Undisclosed',
        verificationStatus: matchedCompany.verificationStatus,
        capabilities: matchedCompany.capabilities.map((c) => c.name).join('; '),
        certifications: matchedCompany.certifications.map((c) => c.name).join('; '),
        intentSignalsCount: matchedCompany._count.intentSignals,
        availableContactsCount: matchedCompany._count.contacts,
        topContactName,
        topContactTitle,
        topContactEmail,
        topContactPhone,
        revealNote,
      });
    }

    return {
      rows,
      summary: {
        totalInput: rows.length,
        matchedCount,
        revealedCount,
      },
    };
  }

  static toSanitizedCsv(rows: EnrichedCompanyRow[]): string {
    const clean = rows.map((r) => {
      const out: Record<string, any> = {};
      const mapped = {
        'Input Name': r.inputName,
        'Input Domain': r.inputDomain,
        'Match Status': r.matched ? `MATCHED_${r.matchMethod}` : 'UNMATCHED',
        'Matched Company': r.companyName,
        'Industry Category': r.industryCategory,
        'Company Type': r.companyType,
        Location: r.location,
        Website: r.website,
        'Employee Count': r.employeeCountRange,
        'Verification Status': r.verificationStatus,
        Capabilities: r.capabilities,
        Certifications: r.certifications,
        'Intent Signals': r.intentSignalsCount,
        'Decision Makers': r.availableContactsCount,
        'Top Contact': r.topContactName || '',
        'Contact Title': r.topContactTitle || '',
        'Contact Email': r.topContactEmail || '',
        'Contact Phone': r.topContactPhone || '',
      };
      for (const [k, v] of Object.entries(mapped)) {
        out[k] = ExportService.sanitizeCsvCell(v);
      }
      return out;
    });
    return Papa.unparse(clean);
  }
}
