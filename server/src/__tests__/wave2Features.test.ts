import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import prisma from '../lib/prisma.js';
import { AuthService } from '../services/authService.js';
import { WebhookService } from '../services/webhookService.js';
import { EnrichService } from '../services/enrichService.js';
import { EmailService } from '../services/emailService.js';

describe('Wave 2 Lead-Gen SaaS Features & Security Integration Suite', () => {
  it('enforces SSRF protection on WebhookService and scope enforcement on API keys', async () => {
    const app = createApp();
    const ts = Date.now();
    const reg = await AuthService.register({
      email: `sec-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Sec Test Admin',
      organizationName: `Sec Org ${ts}`,
      country: 'India',
    });
    const orgId = reg.user.organizationId!;

    try {
      // 1. SSRF URL rejections
      const blockedUrls = [
        'http://127.0.0.1:5000/hook',
        'http://localhost/hook',
        'http://169.254.169.254/latest/meta-data',
        'ftp://example.com/hook',
        'http://10.0.0.5/internal',
      ];
      for (const badUrl of blockedUrls) {
        await expect(
          WebhookService.createEndpoint({
            organizationId: orgId,
            url: badUrl,
            events: ['lead.saved'],
          })
        ).rejects.toThrow();
      }

      // 2. API key scope enforcement
      const keyRes = await request(app)
        .post('/api/v1/integrations/api-keys')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({ name: 'ReadOnly Companies Key', scopes: ['companies:read'] });
      expect(keyRes.status).toBe(201);
      const rawKey = keyRes.body.data.rawKey;
      expect(rawKey).toBeTruthy();

      const allowedRes = await request(app)
        .get('/api/v1/companies')
        .set('X-API-Key', rawKey);
      expect(allowedRes.status).toBe(200);

      const deniedExport = await request(app)
        .post('/api/v1/export/contacts?format=CSV')
        .set('X-API-Key', rawKey)
        .send({});
      expect(deniedExport.status).toBe(403);

      const deniedAnalytics = await request(app)
        .get('/api/v1/analytics/roi')
        .set('X-API-Key', rawKey);
      expect(deniedAnalytics.status).toBe(403);
    } finally {
      await prisma.apiKey.deleteMany({ where: { organizationId: orgId } });
      await prisma.user.deleteMany({ where: { id: reg.user.id } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
    }
  });

  it('supports Lookalike Discovery, ICP A/B/C Fit Grading, and Do-Not-Prospect Exclusions', async () => {
    const app = createApp();
    const ts = Date.now();
    const reg = await AuthService.register({
      email: `icp-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'ICP Tester',
      organizationName: `ICP Org ${ts}`,
      country: 'India',
    });
    const orgId = reg.user.organizationId!;

    const companies = await prisma.company.findMany({
      take: 3,
      include: { category: true },
    });
    expect(companies.length).toBeGreaterThanOrEqual(2);
    const targetCompany = companies[0];

    try {
      // 1. Lookalikes
      const lookalikeRes = await request(app)
        .get(`/api/v1/companies/${targetCompany.id}/lookalikes?limit=5`)
        .set('Authorization', `Bearer ${reg.token}`);
      expect(lookalikeRes.status).toBe(200);
      expect(lookalikeRes.body.data.referenceCompany.id).toBe(targetCompany.id);
      const lookalikes = lookalikeRes.body.data.lookalikes;
      expect(Array.isArray(lookalikes)).toBe(true);
      expect(lookalikes.length).toBeGreaterThan(0);
      for (const item of lookalikes) {
        expect(item.company.id).not.toBe(targetCompany.id);
        expect(Array.isArray(item.matchReasons)).toBe(true);
        expect(item.matchReasons.length).toBeGreaterThan(0);
      }

      // 2. Create active ICP profile targeting targetCompany attributes
      const icpRes = await request(app)
        .post('/api/v1/org/icp')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({
          name: 'Semiconductor Priority ICP',
          targetCategories: targetCompany.category ? [targetCompany.category.name] : [],
          targetCountries: [targetCompany.hqCountry],
          targetCompanyTypes: [targetCompany.companyType],
          requiredCapabilities: [],
          requiredCertifications: [],
          targetSeniorities: ['DIRECTOR', 'VP'],
          isActive: true,
        });
      expect(icpRes.status).toBe(201);

      const listWithIcp = await request(app)
        .get('/api/v1/companies?limit=50')
        .set('Authorization', `Bearer ${reg.token}`);
      expect(listWithIcp.status).toBe(200);
      const graded = listWithIcp.body.data.find((c: any) => c.id === targetCompany.id);
      expect(graded).toBeTruthy();
      expect(['A', 'B', 'C']).toContain(graded.icpFit?.grade);

      // 3. Add exclusion for targetCompany and verify excludeExisting=true hides it in Discovery & Matching
      const excRes = await request(app)
        .post('/api/v1/org/exclusions')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({
          companyId: targetCompany.id,
          reason: 'Existing customer',
        });
      expect(excRes.status).toBe(201);

      const filteredDiscovery = await request(app)
        .get('/api/v1/companies?limit=50&excludeExisting=true')
        .set('Authorization', `Bearer ${reg.token}`);
      expect(filteredDiscovery.status).toBe(200);
      expect(filteredDiscovery.body.data.some((c: any) => c.id === targetCompany.id)).toBe(false);

      const filteredMatch = await request(app)
        .post('/api/v1/matching/query')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({
          preferredCountries: [targetCompany.hqCountry],
          excludeExisting: true,
        });
      expect(filteredMatch.status).toBe(200);
      expect(filteredMatch.body.data.matches.some((m: any) => m.company.id === targetCompany.id)).toBe(false);
    } finally {
      await prisma.excludedCompany.deleteMany({ where: { organizationId: orgId } });
      await prisma.icpProfile.deleteMany({ where: { organizationId: orgId } });
      await prisma.searchHistory.deleteMany({ where: { organizationId: orgId } });
      await prisma.monthlyUsage.deleteMany({ where: { organizationId: orgId } });
      await prisma.user.deleteMany({ where: { id: reg.user.id } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
    }
  });

  it('enriches CSV lists with auto-reveal respecting credits and sanitizes exported CSV formulas', async () => {
    const ts = Date.now();
    const reg = await AuthService.register({
      email: `enrich-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Enrich Tester',
      organizationName: `Enrich Org ${ts}`,
      country: 'India',
    });
    const orgId = reg.user.organizationId!;

    const companyWithContact = await prisma.company.findFirst({
      where: {
        website: { not: null },
        contacts: { some: { isSuppressed: false } },
      },
    });
    expect(companyWithContact).toBeTruthy();

    try {
      const csvInput = `company,website\n"${companyWithContact!.name}","${companyWithContact!.website}"\n"=CMD|'/C calc'!A0","nonexistent-domain-xyz.local"`;
      const result = await EnrichService.enrichCsvList({
        csvContent: csvInput,
        autoRevealTopContact: true,
        userId: reg.user.id,
        organizationId: orgId,
        userEmail: reg.user.email,
      });

      expect(result.summary.totalInput).toBe(2);
      expect(result.summary.matchedCount).toBe(1);
      expect(result.rows[0].matched).toBe(true);
      expect(result.rows[0].companyId).toBe(companyWithContact!.id);
      expect(result.rows[0].topContactEmail).not.toContain('*');

      const sanitized = EnrichService.toSanitizedCsv(result.rows);
      expect(sanitized).toContain("'=CMD|'/C calc'!A0");
    } finally {
      await prisma.creditLedger.deleteMany({ where: { organizationId: orgId } });
      await prisma.contactReveal.deleteMany({ where: { organizationId: orgId } });
      await prisma.monthlyUsage.deleteMany({ where: { organizationId: orgId } });
      await prisma.auditLog.deleteMany({ where: { organizationId: orgId } });
      await prisma.user.deleteMany({ where: { id: reg.user.id } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
    }
  });

  it('runs Email Sequences, dispatches step 1, auto-stops on reply, and updates SavedCompany stage', async () => {
    const app = createApp();
    const ts = Date.now();
    const reg = await AuthService.register({
      email: `seq-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Sequence Runner',
      organizationName: `Sequence Org ${ts}`,
      country: 'India',
    });
    const orgId = reg.user.organizationId!;

    const contact = await prisma.contact.findFirst({
      where: { isSuppressed: false, workEmail: { not: null } },
      include: { company: true },
    });
    expect(contact).toBeTruthy();

    try {
      EmailService.clearLocalOutbox();

      // Reveal contact & save company first
      const revRes = await request(app)
        .post(`/api/v1/contacts/${contact!.id}/reveal`)
        .set('Authorization', `Bearer ${reg.token}`);
      expect(revRes.status).toBe(200);

      const saveRes = await request(app)
        .post('/api/v1/saved')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({ companyId: contact!.companyId, status: 'IDENTIFIED' });
      expect(saveRes.status).toBe(201);

      // Create 2-step sequence
      const seqRes = await request(app)
        .post('/api/v1/sequences')
        .set('Authorization', `Bearer ${reg.token}`)
        .send({
          name: `Test Sequence ${ts}`,
          description: 'Integration test sequence',
          steps: [
            {
              stepOrder: 1,
              delayDays: 0,
              subjectTemplate: 'Hello {{firstName}} at {{companyName}}',
              bodyTemplate: 'Checking {{capability}} capacity.',
            },
            {
              stepOrder: 2,
              delayDays: 3,
              subjectTemplate: 'Follow-up {{companyName}}',
              bodyTemplate: 'Following up.',
            },
          ],
        });
      expect(seqRes.status).toBe(201);
      const sequenceId = seqRes.body.data.id;

      // Enroll contact (step 1 delayDays=0 dispatches immediately)
      const enrollRes = await request(app)
        .post(`/api/v1/sequences/${sequenceId}/enroll`)
        .set('Authorization', `Bearer ${reg.token}`)
        .send({ contactId: contact!.id });
      expect(enrollRes.status).toBe(201);
      const enrollmentId = enrollRes.body.data.id;
      expect(EmailService.getLocalOutbox().some((m) => m.to === contact!.workEmail)).toBe(true);

      // Reply webhook stops sequence and moves SavedCompany to CONTACTED
      const replyRes = await request(app)
        .post('/api/v1/sequences/events/reply')
        .send({ enrollmentId });
      expect(replyRes.status).toBe(200);
      expect(replyRes.body.data.status).toBe('REPLIED');

      const updatedSaved = await prisma.savedCompany.findUnique({
        where: { organizationId_companyId: { organizationId: orgId, companyId: contact!.companyId } },
      });
      expect(updatedSaved?.status).toBe('CONTACTED');

      const activities = await prisma.leadActivity.findMany({
        where: { savedCompanyId: updatedSaved!.id },
      });
      expect(
        activities.some((a) => a.activityType === 'EMAIL_SENT' || a.description.toLowerCase().includes('replied'))
      ).toBe(true);
    } finally {
      await prisma.outreachEvent.deleteMany({ where: { enrollment: { organizationId: orgId } } });
      await prisma.sequenceEnrollment.deleteMany({ where: { organizationId: orgId } });
      await prisma.outreachSequence.deleteMany({ where: { organizationId: orgId } });
      await prisma.leadActivity.deleteMany({ where: { savedCompany: { organizationId: orgId } } });
      await prisma.savedCompany.deleteMany({ where: { organizationId: orgId } });
      await prisma.creditLedger.deleteMany({ where: { organizationId: orgId } });
      await prisma.contactReveal.deleteMany({ where: { organizationId: orgId } });
      await prisma.monthlyUsage.deleteMany({ where: { organizationId: orgId } });
      await prisma.auditLog.deleteMany({ where: { organizationId: orgId } });
      await prisma.user.deleteMany({ where: { id: reg.user.id } });
      await prisma.organization.deleteMany({ where: { id: orgId } });
    }
  });

  it('handles Watchlist Hot Leads, Idempotent Bounce Refund with Tenant Isolation, and Revealed-Only Contacts Export', async () => {
    const app = createApp();
    const ts = Date.now();
    const regA = await AuthService.register({
      email: `refund-a-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Org A Lead',
      organizationName: `Refund Org A ${ts}`,
      country: 'India',
    });
    const regB = await AuthService.register({
      email: `refund-b-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Org B Lead',
      organizationName: `Refund Org B ${ts}`,
      country: 'USA',
    });
    const orgAId = regA.user.organizationId!;
    const orgBId = regB.user.organizationId!;

    const targetCompany = await prisma.company.findFirst();
    expect(targetCompany).toBeTruthy();

    // Create dedicated test contacts (revealed + unrevealed + suppressed) so we never mutate seeded catalog rows
    const testContact = await prisma.contact.create({
      data: {
        companyId: targetCompany!.id,
        fullName: `Bounce Test Contact ${ts}`,
        jobTitle: 'VP Engineering',
        department: 'Engineering',
        seniority: 'VP',
        workEmail: `bounce-${ts}@example.com`,
        emailStatus: 'VERIFIED',
        isSuppressed: false,
      },
    });
    const suppressedContact = await prisma.contact.create({
      data: {
        companyId: targetCompany!.id,
        fullName: `Suppressed Contact ${ts}`,
        jobTitle: 'Director QA',
        department: 'Quality',
        seniority: 'DIRECTOR',
        workEmail: `suppressed-${ts}@example.com`,
        emailStatus: 'VERIFIED',
        isSuppressed: true,
      },
    });
    const unrevealedContact = await prisma.contact.create({
      data: {
        companyId: targetCompany!.id,
        fullName: `Unrevealed Contact ${ts}`,
        jobTitle: 'Manager Fab',
        department: 'Operations',
        seniority: 'MANAGER',
        workEmail: `unrevealed-${ts}@example.com`,
        emailStatus: 'VERIFIED',
        isSuppressed: false,
      },
    });

    try {
      // 1. Watchlist & Hot Leads
      const watchRes = await request(app)
        .post(`/api/v1/companies/${targetCompany!.id}/watch`)
        .set('Authorization', `Bearer ${regA.token}`);
      expect(watchRes.status).toBe(201);

      const hotRes = await request(app)
        .get('/api/v1/companies/watchlist/hot-leads')
        .set('Authorization', `Bearer ${regA.token}`);
      expect(hotRes.status).toBe(200);
      expect(hotRes.body.data.watchedAccounts.some((c: any) => c.id === targetCompany!.id)).toBe(true);

      // 2. Org A reveals testContact
      const revA = await request(app)
        .post(`/api/v1/contacts/${testContact.id}/reveal`)
        .set('Authorization', `Bearer ${regA.token}`);
      expect(revA.status).toBe(200);

      // 3. Contacts Export strictly includes revealed non-suppressed contacts and excludes unrevealed & suppressed
      const exportContactsRes = await request(app)
        .post('/api/v1/export/contacts?format=CSV')
        .set('Authorization', `Bearer ${regA.token}`)
        .send({});
      expect(exportContactsRes.status).toBe(200);
      expect(exportContactsRes.text).toContain(testContact.workEmail!);
      expect(exportContactsRes.text).not.toContain(unrevealedContact.workEmail!);
      expect(exportContactsRes.text).not.toContain(suppressedContact.workEmail!);

      // 4. Org A reports bounce -> 1st time issues 1-credit refund
      const repA1 = await request(app)
        .post(`/api/v1/contacts/${testContact.id}/report-outdated`)
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ reason: 'EMAIL_BOUNCED', notes: '550 User unknown' });
      expect(repA1.status).toBe(201);
      expect(repA1.body.data.refundIssued).toBe(true);

      // 5. Org A reports bounce a 2nd time -> idempotent, NO double refund
      const repA2 = await request(app)
        .post(`/api/v1/contacts/${testContact.id}/report-outdated`)
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ reason: 'EMAIL_BOUNCED' });
      expect(repA2.status).toBe(201);
      expect(repA2.body.data.refundIssued).toBe(false);

      const refundEntriesA = await prisma.creditLedger.findMany({
        where: { organizationId: orgAId, reason: 'BOUNCE_REFUND' },
      });
      expect(refundEntriesA.length).toBe(1);

      // 6. Org B (who did NOT reveal testContact) reports bounce -> NO credit refund for Org B
      const repB = await request(app)
        .post(`/api/v1/contacts/${testContact.id}/report-outdated`)
        .set('Authorization', `Bearer ${regB.token}`)
        .send({ reason: 'EMAIL_BOUNCED' });
      expect(repB.status).toBe(201);
      expect(repB.body.data.refundIssued).toBe(false);
    } finally {
      await prisma.dataQualityReport.deleteMany({
        where: { contactId: { in: [testContact.id, suppressedContact.id, unrevealedContact.id] } },
      });
      await prisma.contact.deleteMany({
        where: { id: { in: [testContact.id, suppressedContact.id, unrevealedContact.id] } },
      });
      await prisma.companyWatch.deleteMany({ where: { organizationId: orgAId } });
      await prisma.creditLedger.deleteMany({
        where: { organizationId: { in: [orgAId, orgBId] } },
      });
      await prisma.contactReveal.deleteMany({
        where: { organizationId: { in: [orgAId, orgBId] } },
      });
      await prisma.monthlyUsage.deleteMany({
        where: { organizationId: { in: [orgAId, orgBId] } },
      });
      await prisma.auditLog.deleteMany({
        where: { organizationId: { in: [orgAId, orgBId] } },
      });
      await prisma.user.deleteMany({ where: { id: { in: [regA.user.id, regB.user.id] } } });
      await prisma.organization.deleteMany({ where: { id: { in: [orgAId, orgBId] } } });
    }
  });

  it('supports Shareable Read-Only Shortlists, RFQ Deal Thread Messaging, and ROI Analytics', async () => {
    const app = createApp();
    const ts = Date.now();
    const buyer = await AuthService.register({
      email: `buyer-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Buyer Lead',
      organizationName: `Buyer Org ${ts}`,
      country: 'India',
    });
    const supplier = await AuthService.register({
      email: `supplier-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Supplier Lead',
      organizationName: `Supplier Org ${ts}`,
      country: 'Taiwan',
    });
    const outsider = await AuthService.register({
      email: `outsider-wave2-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Outsider Lead',
      organizationName: `Outsider Org ${ts}`,
      country: 'USA',
    });
    const buyerOrgId = buyer.user.organizationId!;
    const supplierOrgId = supplier.user.organizationId!;
    const outsiderOrgId = outsider.user.organizationId!;

    const company = await prisma.company.findFirst();
    expect(company).toBeTruthy();

    try {
      // 1. Shortlist create + public read-only view
      await request(app)
        .post('/api/v1/saved')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({ companyId: company!.id, status: 'EVALUATING', notes: 'CONFIDENTIAL INTERNAL NOTE' });

      const slRes = await request(app)
        .post('/api/v1/shortlists')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({
          title: 'Q4 OSAT Shortlist',
          notes: 'Approved vendor pool for management review',
          companyIds: [company!.id],
          expiresInDays: 7,
        });
      expect(slRes.status).toBe(201);
      const token = slRes.body.data.token;

      const pubRes = await request(app).get(`/api/v1/shortlists/public/${token}`);
      expect(pubRes.status).toBe(200);
      expect(pubRes.body.data.title).toBe('Q4 OSAT Shortlist');
      expect(pubRes.body.data.companies.length).toBe(1);
      expect(JSON.stringify(pubRes.body.data)).not.toContain('CONFIDENTIAL INTERNAL NOTE');

      // 2. RFQ + Proposal + Direct Deal Thread Messaging (participant-only)
      const oppRes = await request(app)
        .post('/api/v1/opportunities')
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({
          title: `Need 12-layer HDI PCB Assembly ${ts}`,
          summary: 'Looking for IATF 16949 certified SMT assembly line in India or APAC.',
          vertical: 'PCB Assembly',
          targetGeometry: '12-layer HDI, 0201 BGA pitch 0.4mm',
          requiredServices: ['SMT Assembly'],
          volumeRequirement: '5,000 units / quarter',
        });
      expect(oppRes.status).toBe(201);
      const oppId = oppRes.body.data.id;

      const propRes = await request(app)
        .post(`/api/v1/opportunities/${oppId}/proposals`)
        .set('Authorization', `Bearer ${supplier.token}`)
        .send({
          message: 'We have open SMT line capacity for Q3.',
          estimatedLeadTime: '3 weeks',
          quotedUnitPrice: '$14.50',
        });
      expect(propRes.status).toBe(201);
      const proposalId = propRes.body.data.id;

      const msgPost = await request(app)
        .post(`/api/v1/opportunities/${oppId}/proposals/${proposalId}/messages`)
        .set('Authorization', `Bearer ${buyer.token}`)
        .send({ body: 'Please confirm ISO 9001 certificate validity.' });
      expect(msgPost.status).toBe(201);

      const msgGetSupplier = await request(app)
        .get(`/api/v1/opportunities/${oppId}/proposals/${proposalId}/messages`)
        .set('Authorization', `Bearer ${supplier.token}`);
      expect(msgGetSupplier.status).toBe(200);
      expect(msgGetSupplier.body.data.length).toBe(1);

      const outsiderAttempt = await request(app)
        .get(`/api/v1/opportunities/${oppId}/proposals/${proposalId}/messages`)
        .set('Authorization', `Bearer ${outsider.token}`);
      expect(outsiderAttempt.status).toBe(403);

      // 3. ROI Funnel Analytics
      const roiRes = await request(app)
        .get('/api/v1/analytics/roi')
        .set('Authorization', `Bearer ${buyer.token}`);
      expect(roiRes.status).toBe(200);
      expect(Array.isArray(roiRes.body.data.pipelineFunnel)).toBe(true);
      expect(roiRes.body.data.sequenceEngagement).toBeDefined();
      expect(typeof roiRes.body.data.sequenceEngagement.replyRatePct).toBe('number');
      expect(Array.isArray(roiRes.body.data.teamBreakdown)).toBe(true);
      expect(roiRes.body.data.creditsEfficiency).toBeDefined();
    } finally {
      await prisma.opportunityMessage.deleteMany({
        where: { organizationId: { in: [buyerOrgId, supplierOrgId] } },
      });
      await prisma.opportunityProposal.deleteMany({
        where: { organizationId: supplierOrgId },
      });
      await prisma.opportunity.deleteMany({ where: { organizationId: buyerOrgId } });
      await prisma.sharedShortlist.deleteMany({ where: { organizationId: buyerOrgId } });
      await prisma.leadActivity.deleteMany({ where: { savedCompany: { organizationId: buyerOrgId } } });
      await prisma.savedCompany.deleteMany({ where: { organizationId: buyerOrgId } });
      await prisma.monthlyUsage.deleteMany({
        where: { organizationId: { in: [buyerOrgId, supplierOrgId, outsiderOrgId] } },
      });
      await prisma.auditLog.deleteMany({
        where: { organizationId: { in: [buyerOrgId, supplierOrgId, outsiderOrgId] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [buyer.user.id, supplier.user.id, outsider.user.id] } },
      });
      await prisma.organization.deleteMany({
        where: { id: { in: [buyerOrgId, supplierOrgId, outsiderOrgId] } },
      });
    }
  });
});
