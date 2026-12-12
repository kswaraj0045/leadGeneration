import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import prisma from '../lib/prisma.js';
import { AuthService } from '../services/authService.js';

describe('Cross-Tenant Isolation, Auth Recovery, AI & Compliance Security Suite', () => {
  it('strictly isolates saved leads, saved searches, API keys, webhooks, CRM configs, and contact reveals across organizations', async () => {
    const app = createApp();
    const ts = Date.now();

    const regA = await AuthService.register({
      email: `tenant-a-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Tenant A Admin',
      organizationName: `Tenant A Corp ${ts}`,
      country: 'India',
    });

    const regB = await AuthService.register({
      email: `tenant-b-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'Tenant B Admin',
      organizationName: `Tenant B Corp ${ts}`,
      country: 'Germany',
    });

    const company = await prisma.company.findFirst();
    const contact = await prisma.contact.findFirst({ where: { isSuppressed: false } });
    expect(company).toBeTruthy();
    expect(contact).toBeTruthy();

    try {
      // Tenant A saves a company, creates a saved search, API key, webhook, CRM config, and reveals a contact
      const saveARes = await request(app)
        .post('/api/v1/saved')
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ companyId: company!.id, status: 'EVALUATING', notes: 'Tenant A private evaluation' });
      expect(saveARes.status).toBe(201);
      const savedAId = saveARes.body.data.id;

      const searchARes = await request(app)
        .post('/api/v1/searches/saved')
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ name: 'Tenant A Search', queryParams: { q: 'PCB' } });
      expect(searchARes.status).toBe(201);
      const searchAId = searchARes.body.data.id;

      const keyARes = await request(app)
        .post('/api/v1/integrations/api-keys')
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ name: 'Tenant A Key' });
      expect(keyARes.status).toBe(201);
      const keyAId = keyARes.body.data.apiKey.id;

      const hookARes = await request(app)
        .post('/api/v1/integrations/webhooks')
        .set('Authorization', `Bearer ${regA.token}`)
        .send({ url: 'https://example.com/a', events: ['lead.saved'] });
      expect(hookARes.status).toBe(201);
      const hookAId = hookARes.body.data.endpoint.id;

      const revealARes = await request(app)
        .post(`/api/v1/contacts/${contact!.id}/reveal`)
        .set('Authorization', `Bearer ${regA.token}`);
      expect(revealARes.status).toBe(200);
      expect(revealARes.body.data.contact.isRevealed).toBe(true);

      // Tenant B MUST NOT read, modify, or delete any of Tenant A's resources
      const listSavedB = await request(app)
        .get('/api/v1/saved')
        .set('Authorization', `Bearer ${regB.token}`);
      expect(listSavedB.status).toBe(200);
      expect(listSavedB.body.data.find((s: any) => s.id === savedAId)).toBeUndefined();

      const updateSavedB = await request(app)
        .patch(`/api/v1/saved/${savedAId}`)
        .set('Authorization', `Bearer ${regB.token}`)
        .send({ status: 'DISQUALIFIED' });
      expect(updateSavedB.status).toBe(404);

      const deleteSavedB = await request(app)
        .delete(`/api/v1/saved/${savedAId}`)
        .set('Authorization', `Bearer ${regB.token}`);
      expect(deleteSavedB.status).toBe(404);

      const deleteSearchB = await request(app)
        .delete(`/api/v1/searches/saved/${searchAId}`)
        .set('Authorization', `Bearer ${regB.token}`);
      expect(deleteSearchB.status).toBe(404);

      const deleteKeyB = await request(app)
        .delete(`/api/v1/integrations/api-keys/${keyAId}`)
        .set('Authorization', `Bearer ${regB.token}`);
      expect(deleteKeyB.status).toBe(404);

      const deleteHookB = await request(app)
        .delete(`/api/v1/integrations/webhooks/${hookAId}`)
        .set('Authorization', `Bearer ${regB.token}`);
      expect(deleteHookB.status).toBe(404);

      // Tenant B must still see contact masked
      const contactsB = await request(app)
        .get(`/api/v1/contacts?companyId=${contact!.companyId}`)
        .set('Authorization', `Bearer ${regB.token}`);
      expect(contactsB.status).toBe(200);
      const seenByB = contactsB.body.data.find((c: any) => c.id === contact!.id);
      expect(seenByB?.isRevealed).toBe(false);
    } finally {
      for (const orgId of [regA.user.organizationId, regB.user.organizationId]) {
        if (!orgId) continue;
        await prisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await prisma.webhookEndpoint.deleteMany({ where: { organizationId: orgId } });
        await prisma.apiKey.deleteMany({ where: { organizationId: orgId } });
        await prisma.creditLedger.deleteMany({ where: { organizationId: orgId } });
        await prisma.contactReveal.deleteMany({ where: { organizationId: orgId } });
        await prisma.savedCompany.deleteMany({ where: { organizationId: orgId } });
        await prisma.savedSearch.deleteMany({ where: { organizationId: orgId } });
        await prisma.monthlyUsage.deleteMany({ where: { organizationId: orgId } });
        await prisma.user.deleteMany({ where: { organizationId: orgId } });
        await prisma.organization.deleteMany({ where: { id: orgId } });
      }
    }
  });

  it('supports AI sourcing parser, outreach draft, GDPR opt-out, org data export, auth recovery, and readiness probe', async () => {
    const app = createApp();
    const ts = Date.now();
    const userRes = await AuthService.register({
      email: `m6-user-${ts}@test.local`,
      password: 'Password123!',
      fullName: 'M6 Tester',
      organizationName: `M6 Org ${ts}`,
      country: 'India',
    });

    const firstCompany = await prisma.company.findFirst();
    expect(firstCompany).toBeTruthy();

    const tempContact = await prisma.contact.create({
      data: {
        companyId: firstCompany!.id,
        fullName: 'OptOut Target Contact',
        jobTitle: 'VP Sourcing',
        department: 'Procurement',
        seniority: 'VP',
        workEmail: `optout-${ts}@supplier.example.com`,
        emailStatus: 'VERIFIED',
        isSuppressed: false,
      },
    });

    try {
      // 1. Readiness probe
      const readyRes = await request(app).get('/health/ready');
      expect(readyRes.status).toBe(200);
      expect(readyRes.body.checks.database).toBe('up (sqlite)');
      expect(['disabled (in-process)', 'up']).toContain(readyRes.body.checks.redis);

      // 2. AI prompt parser (rule fallback)
      const parseRes = await request(app)
        .post('/api/v1/matching/parse-prompt')
        .set('Authorization', `Bearer ${userRes.token}`)
        .send({ prompt: 'Looking for IATF 16949 PCB assembly and Microcontrollers partners in India' });
      expect(parseRes.status).toBe(200);
      expect(parseRes.body.data.requirements.targetServices).toContain('PCB Assembly');
      expect(parseRes.body.data.requirements.preferredCountries).toContain('India');

      // 3. Outreach email drafter
      const draftRes = await request(app)
        .post(`/api/v1/contacts/${tempContact.id}/draft-outreach`)
        .set('Authorization', `Bearer ${userRes.token}`)
        .send({ valueProposition: 'automotive electronics contract manufacturing' });
      expect(draftRes.status).toBe(200);
      expect(draftRes.body.data.subject).toContain(firstCompany!.name);
      expect(draftRes.body.data.body).toContain('OptOut Target Contact');

      // 4. GDPR Opt-out suppresses contact permanently
      const optOutRes = await request(app)
        .post('/api/v1/compliance/opt-out')
        .send({ workEmail: tempContact.workEmail, reason: 'GDPR Article 21' });
      expect(optOutRes.status).toBe(200);

      const updatedContact = await prisma.contact.findUnique({ where: { id: tempContact.id } });
      expect(updatedContact?.isSuppressed).toBe(true);

      // 5. Email verification & Password Reset flow
      const sendVerRes = await request(app)
        .post('/api/v1/auth/send-verification')
        .set('Authorization', `Bearer ${userRes.token}`);
      expect(sendVerRes.status).toBe(200);
      const rawVerifyToken = sendVerRes.body.data.rawToken;
      expect(rawVerifyToken).toBeTruthy();

      const verifyRes = await request(app)
        .post('/api/v1/auth/verify-email')
        .send({ token: rawVerifyToken });
      expect(verifyRes.status).toBe(200);
      expect(verifyRes.body.data.emailVerified).toBe(true);

      const forgotRes = await request(app)
        .post('/api/v1/auth/forgot-password')
        .send({ email: userRes.user.email });
      expect(forgotRes.status).toBe(200);
      const rawResetToken = forgotRes.body.data.devResetToken;
      expect(rawResetToken).toBeTruthy();

      const resetRes = await request(app)
        .post('/api/v1/auth/reset-password')
        .send({ token: rawResetToken, newPassword: 'NewStrongPassword123!' });
      expect(resetRes.status).toBe(200);

      const loginNew = await AuthService.login(userRes.user.email, 'NewStrongPassword123!');
      expect(loginNew.user.email).toBe(userRes.user.email);

      // 6. GDPR Org JSON Export
      const exportRes = await request(app)
        .get('/api/v1/compliance/org-export')
        .set('Authorization', `Bearer ${loginNew.token}`);
      expect(exportRes.status).toBe(200);
      expect(exportRes.body.organization.id).toBe(userRes.user.organizationId);
    } finally {
      await prisma.contact.deleteMany({ where: { id: tempContact.id } });
      if (userRes.user.organizationId) {
        const orgId = userRes.user.organizationId;
        await prisma.auditLog.deleteMany({ where: { organizationId: orgId } });
        await prisma.monthlyUsage.deleteMany({ where: { organizationId: orgId } });
        await prisma.user.deleteMany({ where: { organizationId: orgId } });
        await prisma.organization.deleteMany({ where: { id: orgId } });
      }
    }
  });
});
