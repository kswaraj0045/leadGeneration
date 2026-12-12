import { describe, it, expect } from 'vitest';
import { CompanyService } from '../services/companyService.js';
import { AuthService } from '../services/authService.js';
import { ImportService } from '../services/importService.js';
import { ContactService } from '../services/contactService.js';
import { EmailService } from '../services/emailService.js';
import { CryptoService } from '../services/cryptoService.js';
import { CreditService } from '../services/billingService.js';
import { WebhookService } from '../services/webhookService.js';
import { CrmService } from '../services/crmService.js';
import { processSavedSearchAlertJob } from '../jobs/workers.js';
import { createApp } from '../app.js';
import request from 'supertest';
import prisma from '../lib/prisma.js';
import { getCurrentYearMonth } from '../middleware/usage.js';

describe('VIASET Database & Service Layer Tests', () => {
  it('retrieves seeded companies from SQLite database', async () => {
    const result = await CompanyService.findCompanies({ limit: 10 });
    expect(result.companies).toBeDefined();
    expect(result.companies.length).toBeGreaterThan(0);
    expect(result.pagination.total).toBeGreaterThanOrEqual(20);
  });

  it('filters companies by category correctly', async () => {
    const result = await CompanyService.findCompanies({ category: 'semiconductor-foundry' });
    expect(result.companies.length).toBeGreaterThan(0);
    result.companies.forEach((c) => {
      expect(c.category?.slug).toBe('semiconductor-foundry');
    });
  });

  it('filters companies by text query on capabilities', async () => {
    const result = await CompanyService.findCompanies({ q: '28nm' });
    expect(result.companies.length).toBeGreaterThan(0);
  });

  it('fetches complete taxonomy tree with categories and company counts', async () => {
    const taxonomy = await CompanyService.getTaxonomy();
    expect(taxonomy.length).toBeGreaterThan(0);
    const foundryInd = taxonomy.find((t) => t.slug === 'semiconductors-microelectronics');
    expect(foundryInd).toBeDefined();
    expect(foundryInd?.categories.length).toBeGreaterThan(0);
  });

  it('authenticates seeded Platform Admin via AuthService', async () => {
    const { user, token } = await AuthService.login('admin@viaset.io', 'Admin123!');
    expect(user).toBeDefined();
    expect(user.role).toBe('ADMIN');
    expect(token).toBeDefined();

    const profile = await AuthService.getProfile(user.id);
    expect(profile.email).toBe('admin@viaset.io');
    expect(profile.organization?.name).toBe('VIASET Operations & Data Verification');
  });

  it('validates CSV dataset import and detects duplicates correctly', async () => {
    const sampleCsv = `name,categorySlug,companyType,hqCity,hqState,hqCountry,description
Semi-Conductor Laboratory (SCL),semiconductor-foundry,Foundry,Mohali,Punjab,India,"Existing duplicate company"
Bharat Innovative Photonics,semiconductor-foundry,Foundry,Hyderabad,Telangana,India,"New silicon photonics fab"`;

    const preview = await ImportService.previewCSV(sampleCsv);
    expect(preview.totalRows).toBe(2);
    expect(preview.duplicateRows.length).toBe(1); // SCL is already in the database
    expect(preview.validRows.length).toBe(1); // Bharat Innovative Photonics is new
    expect(preview.duplicateRows[0].row.name).toBe('Semi-Conductor Laboratory (SCL)');
    expect(preview.validRows[0].name).toBe('Bharat Innovative Photonics');
  });

  it('retrieves database facets and filters companies by industry, name, service, product, and sort order', async () => {
    const facets = await CompanyService.getDatabaseFacets();
    expect(facets.totalCompanies).toBeGreaterThanOrEqual(20);
    expect(facets.industries.length).toBeGreaterThan(0);
    expect(facets.locations.length).toBeGreaterThan(0);
    expect(facets.services.length).toBeGreaterThan(0);
    expect(facets.products.length).toBeGreaterThan(0);

    const byName = await CompanyService.findCompanies({ name: 'Kaynes', sortBy: 'name', sortOrder: 'asc' });
    expect(byName.companies.length).toBeGreaterThan(0);
    expect(byName.companies[0].name.toLowerCase()).toContain('kaynes');

    const byIndustry = await CompanyService.findCompanies({ industry: facets.industries[0].slug });
    expect(byIndustry.companies.length).toBeGreaterThan(0);

    const byService = await CompanyService.findCompanies({ service: facets.services[0] });
    expect(byService.companies.length).toBeGreaterThan(0);

    const byProduct = await CompanyService.findCompanies({ product: facets.products[0] });
    expect(byProduct.companies.length).toBeGreaterThan(0);
  });

  it('masks unrevealed decision-maker contacts and excludes suppressed records', async () => {
    const searchRes = await ContactService.searchContacts({ verifiedEmailOnly: true, limit: 5 });
    expect(searchRes.contacts.length).toBeGreaterThan(0);
    for (const c of searchRes.contacts) {
      expect(c.emailStatus).toBe('VERIFIED');
      expect(c.isRevealed).toBe(false);
      if (c.workEmail) {
        expect(c.workEmail).toContain('***');
      }
      expect(c.linkedinUrl).toBeNull();
    }

    const firstCompany = await prisma.company.findFirst();
    expect(firstCompany).toBeTruthy();
    const suppressed = await prisma.contact.create({
      data: {
        companyId: firstCompany!.id,
        fullName: 'Suppressed Exec Test',
        jobTitle: 'VP Compliance',
        department: 'Compliance',
        seniority: 'VP',
        workEmail: 'suppressed-test@example.com',
        emailStatus: 'VERIFIED',
        isSuppressed: true,
      },
    });
    try {
      const checkSuppressed = await ContactService.searchContacts({ q: 'Suppressed Exec Test' });
      expect(checkSuppressed.contacts.find((c) => c.id === suppressed.id)).toBeUndefined();
    } finally {
      await prisma.contact.delete({ where: { id: suppressed.id } });
    }
  });

  it('reveals contact once per organization without double-charging teammates', async () => {
    const org = await prisma.organization.create({
      data: {
        name: 'Reveal Test Org',
        slug: `reveal-test-org-${Date.now()}`,
        planCode: 'PRO',
      },
    });
    const user1 = await prisma.user.create({
      data: {
        email: `reveal-u1-${Date.now()}@test.local`,
        passwordHash: 'hash',
        fullName: 'Teammate One',
        role: 'COMPANY_ADMIN',
        organizationId: org.id,
      },
    });
    const user2 = await prisma.user.create({
      data: {
        email: `reveal-u2-${Date.now()}@test.local`,
        passwordHash: 'hash',
        fullName: 'Teammate Two',
        role: 'COMPANY_USER',
        organizationId: org.id,
      },
    });

    const targetContact = await prisma.contact.findFirst({ where: { isSuppressed: false } });
    expect(targetContact).toBeTruthy();

    try {
      const firstReveal = await ContactService.revealContact(targetContact!.id, user1.id, org.id, user1.email);
      expect(firstReveal.alreadyRevealed).toBe(false);
      expect(firstReveal.creditsCharged).toBe(1);
      expect(firstReveal.contact.isRevealed).toBe(true);
      expect(firstReveal.contact.workEmail).toBe(targetContact!.workEmail);

      // Teammate reveals same contact -> 0 additional credits charged
      const secondReveal = await ContactService.revealContact(targetContact!.id, user2.id, org.id, user2.email);
      expect(secondReveal.alreadyRevealed).toBe(true);
      expect(secondReveal.creditsCharged).toBe(0);
      expect(secondReveal.contact.isRevealed).toBe(true);

      const usage = await prisma.monthlyUsage.findUnique({
        where: { organizationId_yearMonth: { organizationId: org.id, yearMonth: getCurrentYearMonth() } },
      });
      expect(usage?.revealsUsed).toBe(1);
    } finally {
      await prisma.auditLog.deleteMany({ where: { organizationId: org.id } });
      await prisma.contactReveal.deleteMany({ where: { organizationId: org.id } });
      await prisma.monthlyUsage.deleteMany({ where: { organizationId: org.id } });
      await prisma.user.deleteMany({ where: { organizationId: org.id } });
      await prisma.organization.delete({ where: { id: org.id } });
    }
  });

  it('supports live RFQ marketplace, auto-matched suppliers, team invites, company claim workflow, and saved search alerts', async () => {
    const app = createApp();
    EmailService.clearLocalOutbox();

    // 1. Live RFQs list + detail with auto-matched suppliers
    const oppListRes = await request(app).get('/api/v1/opportunities');
    expect(oppListRes.status).toBe(200);
    expect(oppListRes.body.data.length).toBeGreaterThanOrEqual(5);

    const firstOppId = oppListRes.body.data[0].id;
    const oppDetailRes = await request(app).get(`/api/v1/opportunities/${firstOppId}`);
    expect(oppDetailRes.status).toBe(200);
    expect(Array.isArray(oppDetailRes.body.data.matchedSuppliers)).toBe(true);
    expect(oppDetailRes.body.data.matchedSuppliers.length).toBeGreaterThan(0);

    // 2. Team Invite + Accept flow
    const { token: companyAdminToken, user: companyAdmin } = await AuthService.login('lead@kaynes-semi.com', 'Company123!');
    const inviteEmail = `teammate-${Date.now()}@kaynes-semi.com`;
    const createInviteRes = await request(app)
      .post('/api/v1/org/invites')
      .set('Authorization', `Bearer ${companyAdminToken}`)
      .send({ email: inviteEmail, role: 'COMPANY_USER' });
    expect(createInviteRes.status).toBe(201);
    const inviteToken = createInviteRes.body.data.token;

    const verifyRes = await request(app).get(`/api/v1/org/invites/verify/${inviteToken}`);
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.email).toBe(inviteEmail);

    const acceptRes = await request(app)
      .post('/api/v1/org/invites/accept')
      .send({ token: inviteToken, fullName: 'Invited Engineer', password: 'StrongPassword123!' });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.user.organizationId).toBe(companyAdmin.organizationId);

    // 3. Company Claim (UNVERIFIED -> CLAIMED -> ADMIN VERIFIED)
    const { token: adminToken } = await AuthService.login('admin@viaset.io', 'Admin123!');
    const targetCategory = await prisma.companyCategory.findFirst();
    const tempCompany = await prisma.company.create({
      data: {
        name: `Test Claim Co ${Date.now()}`,
        slug: `test-claim-co-${Date.now()}`,
        description: 'Temporary semiconductor test facility for claim workflow testing.',
        categoryId: targetCategory!.id,
        companyType: 'OSAT',
        hqCity: 'Pune',
        hqState: 'Maharashtra',
        hqCountry: 'India',
        website: 'https://testclaim-semi.in',
        verificationStatus: 'UNVERIFIED',
      },
    });

    try {
      const claimRes = await request(app)
        .post(`/api/v1/companies/${tempCompany.id}/claim`)
        .set('Authorization', `Bearer ${companyAdminToken}`)
        .send({
          workEmail: 'founder@testclaim-semi.in',
          roleAtCompany: 'VP Operations',
          evidenceNotes: 'Official company registration verified',
        });
      expect(claimRes.status).toBe(201);
      expect(claimRes.body.data.domainMatched).toBe(true);
      const claimVerifyToken = claimRes.body.data.verificationToken;

      const verifyClaimRes = await request(app)
        .post('/api/v1/companies/claims/verify-email')
        .set('Authorization', `Bearer ${companyAdminToken}`)
        .send({ token: claimVerifyToken });
      expect(verifyClaimRes.status).toBe(200);

      const claimedCompany = await prisma.company.findUnique({ where: { id: tempCompany.id } });
      expect(claimedCompany?.verificationStatus).toBe('CLAIMED');

      const adminApproveRes = await request(app)
        .patch(`/api/v1/admin/claims/${claimRes.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'APPROVED', reviewNotes: 'Approved in test' });
      expect(adminApproveRes.status).toBe(200);

      const verifiedCompany = await prisma.company.findUnique({ where: { id: tempCompany.id } });
      expect(verifiedCompany?.verificationStatus).toBe('VERIFIED');

      // 4. Saved search alert digest processor
      const savedSearch = await prisma.savedSearch.create({
        data: {
          organizationId: companyAdmin.organizationId!,
          userId: companyAdmin.id,
          name: 'Test PCB Alert',
          queryParams: JSON.stringify({ q: 'PCB' }),
          alertFrequency: 'DAILY',
        },
      });
      const alertResult = await processSavedSearchAlertJob(savedSearch.id);
      expect(alertResult.emailSent).toBe(true);
      expect(alertResult.matchCount).toBeGreaterThan(0);
      expect(EmailService.getLocalOutbox().some((e) => e.subject.includes('Test PCB Alert'))).toBe(true);
      await prisma.savedSearch.delete({ where: { id: savedSearch.id } });
    } finally {
      await prisma.auditLog.deleteMany({
        where: {
          OR: [
            { entityType: 'CompanyClaimRequest' },
            { entityType: 'TeamInvite' },
          ],
        },
      });
      await prisma.companyClaimRequest.deleteMany({ where: { companyId: tempCompany.id } });
      await prisma.company.delete({ where: { id: tempCompany.id } });
      await prisma.teamInvite.deleteMany({ where: { email: inviteEmail } });
      await prisma.user.deleteMany({ where: { email: inviteEmail } });
    }
  });

  it('enforces AES-256-GCM encryption, bonus credit ledger, API key auth, HMAC webhooks, and CRM lead sync', async () => {
    const app = createApp();

    // 1. AES-256-GCM encryption round-trip
    const cipher = CryptoService.encryptSecret('whsec_secret_12345');
    expect(cipher).not.toContain('whsec_secret_12345');
    expect(CryptoService.decryptSecret(cipher)).toBe('whsec_secret_12345');

    // Create isolated test org + admin
    const org = await prisma.organization.create({
      data: {
        name: 'Milestone5 Integration Org',
        slug: `m5-org-${Date.now()}`,
        planCode: 'BASIC',
      },
    });
    const adminUser = await prisma.user.create({
      data: {
        email: `m5-admin-${Date.now()}@test.local`,
        passwordHash: 'hash',
        fullName: 'M5 Org Admin',
        role: 'COMPANY_ADMIN',
        organizationId: org.id,
      },
    });
    const { token: platformAdminToken } = await AuthService.login('admin@viaset.io', 'Admin123!');

    const company = await prisma.company.findFirst();
    expect(company).toBeTruthy();

    try {
      // 2. Admin grants 15 bonus credits -> verify CreditLedger + entitlements
      const grantRes = await request(app)
        .post('/api/v1/admin/credits/grant')
        .set('Authorization', `Bearer ${platformAdminToken}`)
        .send({ organizationId: org.id, amount: 15, creditType: 'REVEAL', notes: 'Enterprise trial bonus' });
      expect(grantRes.status).toBe(201);

      const entitlements = await CreditService.getOrgEntitlements(org.id);
      expect(entitlements.entitlements.reveals.bonusCredits).toBe(15);
      expect(entitlements.ledger.length).toBeGreaterThan(0);

      // 3. Create API key and authenticate /analytics/credits via X-API-Key
      const { token: orgToken } = await (async () => {
        const jwt = await import('jsonwebtoken');
        const { config } = await import('../config/index.js');
        return {
          token: jwt.default.sign(
            { userId: adminUser.id, email: adminUser.email, role: 'COMPANY_ADMIN', organizationId: org.id },
            config.jwtSecret,
            { expiresIn: '1h' }
          ),
        };
      })();

      const apiKeyRes = await request(app)
        .post('/api/v1/integrations/api-keys')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({ name: 'ERP Sync Key' });
      expect(apiKeyRes.status).toBe(201);
      const rawKey = apiKeyRes.body.data.rawKey;
      expect(rawKey).toMatch(/^vsk_live_/);

      const apiAuthRes = await request(app)
        .get('/api/v1/analytics/credits')
        .set('X-API-Key', rawKey);
      expect(apiAuthRes.status).toBe(200);
      expect(apiAuthRes.body.data.entitlements.reveals.bonusCredits).toBe(15);

      // 4. Register Webhook endpoint & dispatch lead.saved event
      const hookRes = await request(app)
        .post('/api/v1/integrations/webhooks')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({
          url: 'https://example.com/webhooks/viaset',
          events: ['lead.saved', 'crm.pushed'],
        });
      expect(hookRes.status).toBe(201);
      expect(hookRes.body.data.signingSecret).toMatch(/^whsec_/);

      const dispatched = await WebhookService.dispatchEvent(org.id, 'lead.saved', { companyId: company!.id });
      expect(dispatched).toBe(1);

      // 5. Connect HubSpot (sandbox token encrypted at rest) + Push Lead to CRM
      const crmConnectRes = await request(app)
        .post('/api/v1/integrations/crm/connect')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({ accessToken: 'pat-demo-viaset-sandbox', portalId: '998877' });
      expect(crmConnectRes.status).toBe(200);
      expect(crmConnectRes.body.data.isConnected).toBe(true);

      const pushRes = await request(app)
        .post('/api/v1/integrations/crm/push-lead')
        .set('Authorization', `Bearer ${orgToken}`)
        .send({ companyId: company!.id });
      expect(pushRes.status).toBe(200);
      expect(pushRes.body.data.syncMode).toBe('SANDBOX_MODE');

      const crmStatus = await CrmService.getStatus(org.id);
      expect(crmStatus.integration.isConnected).toBe(true);
    } finally {
      await prisma.auditLog.deleteMany({ where: { organizationId: org.id } });
      await prisma.webhookEndpoint.deleteMany({ where: { organizationId: org.id } });
      await prisma.apiKey.deleteMany({ where: { organizationId: org.id } });
      await prisma.crmIntegration.deleteMany({ where: { organizationId: org.id } });
      await prisma.creditLedger.deleteMany({ where: { organizationId: org.id } });
      await prisma.user.deleteMany({ where: { organizationId: org.id } });
      await prisma.organization.delete({ where: { id: org.id } });
    }
  });
});
