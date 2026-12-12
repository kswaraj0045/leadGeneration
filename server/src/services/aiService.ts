import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { MatchingRequirements } from './matchingEngine.js';

const KNOWN_COUNTRIES = [
  'India',
  'Taiwan',
  'Singapore',
  'Malaysia',
  'Germany',
  'USA',
  'United States',
  'Japan',
  'South Korea',
  'Netherlands',
  'UK',
  'Vietnam',
];

const KNOWN_CERTS = [
  'ISO 9001',
  'IATF 16949',
  'AS9100D',
  'ISO 13485',
  'ISO 14001',
  'AEC-Q100',
  'AEC-Q200',
  'RoHS',
  'UL 94V-0',
  'IPC-6012',
  'IPC-A-610',
];

const SERVICE_KEYWORDS: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(pcb assembly|smt|pcba|surface mount|box build)\b/i, label: 'PCB Assembly' },
  { pattern: /\b(pcb fab|pcb manufacturing|hdi|rigid-flex|rogers|multilayer)\b/i, label: 'PCB Manufacturing' },
  { pattern: /\b(ic packaging|osat|bga|qfn|wire bond|flip chip|sip)\b/i, label: 'IC Packaging' },
  { pattern: /\b(wafer fab|foundry|hkmg|cmos|28nm|65nm|180nm|mpw)\b/i, label: 'Wafer Fabrication' },
  { pattern: /\b(testing|ate|burn-in|reliability test|x-ray|aoi)\b/i, label: 'Semiconductor Testing' },
  { pattern: /\b(ic design|fabless|rtl|asic|soc|risc-v)\b/i, label: 'IC Design' },
  { pattern: /\b(ems|contract manufactur)\b/i, label: 'Electronics Manufacturing' },
  { pattern: /\b(distribut|component supply|sourcing)\b/i, label: 'Component Distribution' },
];

const PRODUCT_KEYWORDS: { pattern: RegExp; label: string }[] = [
  { pattern: /\b(risc-v|soc|microcontroller|mcu)\b/i, label: 'Microcontrollers' },
  { pattern: /\b(hdi|pcb|printed circuit)\b/i, label: 'HDI PCB' },
  { pattern: /\b(bga|qfn|packaged ic|module)\b/i, label: 'BGA Modules' },
  { pattern: /\b(capacitor|mlcc|resistor|passive|inductor)\b/i, label: 'Passive Components' },
  { pattern: /\b(bms|battery management|ev|power electronics|igbt|mosfet|sic)\b/i, label: 'Power Electronics' },
  { pattern: /\b(sensor|mems|asic)\b/i, label: 'ASIC & Sensors' },
];

function deterministicParsePrompt(text: string): MatchingRequirements {
  const targetServices = Array.from(
    new Set(SERVICE_KEYWORDS.filter((k) => k.pattern.test(text)).map((k) => k.label))
  );
  const targetProducts = Array.from(
    new Set(PRODUCT_KEYWORDS.filter((k) => k.pattern.test(text)).map((k) => k.label))
  );
  const requiredCertifications = KNOWN_CERTS.filter((c) =>
    text.toLowerCase().includes(c.toLowerCase())
  );
  const preferredCountries = KNOWN_COUNTRIES.filter((c) =>
    new RegExp(`\\b${c}\\b`, 'i').test(text)
  ).map((c) => (c === 'United States' ? 'USA' : c));

  const targetCapabilities: string[] = [];
  const capMatches = text.match(/\b(\d+nm|01005|0201|0402|0\.4mm|qfn-\d+|class \d+|rogers\s*\w*|\d+-layer)\b/gi);
  if (capMatches) {
    targetCapabilities.push(...Array.from(new Set(capMatches.map((m) => m.trim()))));
  }

  return {
    targetServices,
    targetProducts,
    targetCapabilities,
    preferredCountries,
    preferredIndustries: [],
    requiredCertifications,
  };
}

export class AiService {
  static async parseSourcingPrompt(promptText: string): Promise<{
    requirements: MatchingRequirements;
    mode: 'LLM' | 'RULE_FALLBACK';
    provider: string;
  }> {
    const cleanText = promptText.trim();

    if (config.ai.openaiApiKey && config.nodeEnv !== 'test') {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.ai.openaiApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'Extract semiconductor/electronics sourcing criteria as JSON with string arrays: targetServices, targetProducts, targetCapabilities, preferredCountries, preferredIndustries, requiredCertifications.',
              },
              { role: 'user', content: cleanText },
            ],
          }),
        });
        if (res.ok) {
          const data: any = await res.json();
          const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
          return {
            requirements: {
              targetServices: Array.isArray(parsed.targetServices) ? parsed.targetServices : [],
              targetProducts: Array.isArray(parsed.targetProducts) ? parsed.targetProducts : [],
              targetCapabilities: Array.isArray(parsed.targetCapabilities) ? parsed.targetCapabilities : [],
              preferredCountries: Array.isArray(parsed.preferredCountries) ? parsed.preferredCountries : [],
              preferredIndustries: Array.isArray(parsed.preferredIndustries) ? parsed.preferredIndustries : [],
              requiredCertifications: Array.isArray(parsed.requiredCertifications) ? parsed.requiredCertifications : [],
            },
            mode: 'LLM',
            provider: 'openai',
          };
        }
      } catch {
        // Fallback deterministically if API call fails
      }
    }

    if (config.ai.geminiApiKey && config.nodeEnv !== 'test') {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
            config.ai.geminiApiKey
          )}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  parts: [
                    {
                      text: `Extract semiconductor/electronics sourcing requirements from the text into strict JSON with keys: targetServices, targetProducts, targetCapabilities, preferredCountries, preferredIndustries, requiredCertifications (all string arrays).\n\nText:\n${cleanText}`,
                    },
                  ],
                },
              ],
              generationConfig: { responseMimeType: 'application/json' },
            }),
          }
        );
        if (res.ok) {
          const data: any = await res.json();
          const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
          const parsed = JSON.parse(rawJson);
          return {
            requirements: {
              targetServices: Array.isArray(parsed.targetServices) ? parsed.targetServices : [],
              targetProducts: Array.isArray(parsed.targetProducts) ? parsed.targetProducts : [],
              targetCapabilities: Array.isArray(parsed.targetCapabilities) ? parsed.targetCapabilities : [],
              preferredCountries: Array.isArray(parsed.preferredCountries) ? parsed.preferredCountries : [],
              preferredIndustries: Array.isArray(parsed.preferredIndustries) ? parsed.preferredIndustries : [],
              requiredCertifications: Array.isArray(parsed.requiredCertifications) ? parsed.requiredCertifications : [],
            },
            mode: 'LLM',
            provider: 'gemini',
          };
        }
      } catch {
        // Fallback deterministically
      }
    }

    return {
      requirements: deterministicParsePrompt(cleanText),
      mode: 'RULE_FALLBACK',
      provider: 'deterministic-parser',
    };
  }

  static async draftOutreachEmail(params: {
    contactId: string;
    organizationId?: string | null;
    userId?: string;
    senderOrgName?: string;
    valueProposition?: string;
  }): Promise<{ subject: string; body: string; mode: 'LLM' | 'TEMPLATE' }> {
    const contact = await prisma.contact.findUnique({
      where: { id: params.contactId },
      include: {
        company: {
          include: {
            services: { take: 4 },
            certifications: { take: 4 },
            intentSignals: { orderBy: { signalDate: 'desc' }, take: 2 },
          },
        },
      },
    });

    if (!contact || contact.isSuppressed) {
      throw Object.assign(new Error('Contact not found or opted out.'), { statusCode: 404 });
    }

    const company = contact.company;
    const servicesList = company.services.map((s) => s.name).join(', ') || company.companyType;
    const certsList = company.certifications.map((c) => c.name).join(', ') || 'ISO quality standards';
    const topSignal = company.intentSignals[0]?.title || `${company.name}'s ${company.companyType} operations in ${company.hqCity}`;
    const orgSender = params.senderOrgName || 'our sourcing & engineering team';
    const pitch =
      params.valueProposition?.trim() ||
      'exploring qualified semiconductor and electronics supply-chain collaboration opportunities';

    let subject = `Partnership Inquiry: ${company.name} capabilities (${servicesList.split(',')[0].trim()})`;
    let body = [
      `Hi ${contact.fullName},`,
      '',
      `I am reaching out from ${orgSender} regarding ${pitch}.`,
      '',
      `We noted ${topSignal} along with ${company.name}'s capabilities in ${servicesList} and compliance with ${certsList}.`,
      '',
      `Could we schedule a brief 15-minute technical alignment call next week to review current capacity, qualification lead times, and upcoming RFQ specifications?`,
      '',
      `Best regards,`,
      `${orgSender}`,
    ].join('\n');

    let mode: 'LLM' | 'TEMPLATE' = 'TEMPLATE';

    if (config.ai.openaiApiKey && config.nodeEnv !== 'test') {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.ai.openaiApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  'Draft a concise, professional B2B procurement outreach email as JSON { "subject": string, "body": string } referencing the supplier capabilities, certifications, and recent signal without inventing facts.',
              },
              {
                role: 'user',
                content: JSON.stringify({
                  recipientName: contact.fullName,
                  recipientTitle: contact.jobTitle,
                  companyName: company.name,
                  services: servicesList,
                  certifications: certsList,
                  recentSignal: topSignal,
                  senderOrgName: orgSender,
                  context: pitch,
                }),
              },
            ],
          }),
        });
        if (res.ok) {
          const data: any = await res.json();
          const parsed = JSON.parse(data.choices?.[0]?.message?.content || '{}');
          if (parsed.subject && parsed.body) {
            subject = parsed.subject;
            body = parsed.body;
            mode = 'LLM';
          }
        }
      } catch {
        // Retain deterministic template
      }
    }

    if (params.organizationId && params.userId) {
      const savedLead = await prisma.savedCompany.findUnique({
        where: {
          organizationId_companyId: {
            organizationId: params.organizationId,
            companyId: company.id,
          },
        },
        select: { id: true },
      });

      if (savedLead) {
        await prisma.leadActivity.create({
          data: {
            savedCompanyId: savedLead.id,
            userId: params.userId,
            activityType: 'OUTREACH_DRAFTED',
            description: `Generated personalized outreach draft for ${contact.fullName} (${contact.jobTitle}).`,
          },
        });
      }
    }

    return { subject, body, mode };
  }
}
