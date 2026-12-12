import prisma from '../lib/prisma.js';
import { config } from '../config/index.js';
import { CryptoService } from './cryptoService.js';
import { WebhookService } from './webhookService.js';
import { parseJsonObject, toJsonString } from '../lib/json.js';

export const DEFAULT_HUBSPOT_FIELD_MAPPING = {
  companyName: 'name',
  website: 'domain',
  hqCity: 'city',
  hqCountry: 'country',
  description: 'description',
  verificationStatus: 'viaset_verification_status',
};

export class CrmService {
  static async getStatus(organizationId: string) {
    const integration = await prisma.crmIntegration.findUnique({
      where: { organizationId_provider: { organizationId, provider: 'HUBSPOT' } },
      select: {
        id: true,
        provider: true,
        portalId: true,
        fieldMapping: true,
        isConnected: true,
        lastSyncedAt: true,
        updatedAt: true,
      },
    });

    const oauthConfigured = Boolean(config.hubspot.clientId && config.hubspot.clientSecret);
    const authorizeUrl = oauthConfigured
      ? `https://app.hubspot.com/oauth/authorize?client_id=${encodeURIComponent(
          config.hubspot.clientId
        )}&redirect_uri=${encodeURIComponent(config.hubspot.redirectUri)}&scope=crm.objects.companies.write%20crm.objects.contacts.write`
      : null;

    return {
      integration: integration
        ? {
            ...integration,
            fieldMapping: parseJsonObject(integration.fieldMapping, DEFAULT_HUBSPOT_FIELD_MAPPING),
          }
        : {
            provider: 'HUBSPOT',
            isConnected: false,
            portalId: null,
            fieldMapping: DEFAULT_HUBSPOT_FIELD_MAPPING,
            lastSyncedAt: null,
          },
      oauthConfigured,
      authorizeUrl,
    };
  }

  static async connectHubSpot(params: {
    organizationId: string;
    accessToken: string;
    refreshToken?: string;
    portalId?: string;
    fieldMapping?: Record<string, string>;
  }) {
    const encryptedAccess = CryptoService.encryptSecret(params.accessToken);
    const encryptedRefresh = params.refreshToken
      ? CryptoService.encryptSecret(params.refreshToken)
      : null;

    const integration = await prisma.crmIntegration.upsert({
      where: {
        organizationId_provider: { organizationId: params.organizationId, provider: 'HUBSPOT' },
      },
      update: {
        accessTokenEncrypted: encryptedAccess,
        refreshTokenEncrypted: encryptedRefresh,
        portalId: params.portalId || 'HubSpot-Portal',
        fieldMapping: toJsonString(params.fieldMapping || DEFAULT_HUBSPOT_FIELD_MAPPING, '{}'),
        isConnected: true,
      },
      create: {
        organizationId: params.organizationId,
        provider: 'HUBSPOT',
        accessTokenEncrypted: encryptedAccess,
        refreshTokenEncrypted: encryptedRefresh,
        portalId: params.portalId || 'HubSpot-Portal',
        fieldMapping: toJsonString(params.fieldMapping || DEFAULT_HUBSPOT_FIELD_MAPPING, '{}'),
        isConnected: true,
      },
      select: {
        id: true,
        provider: true,
        portalId: true,
        fieldMapping: true,
        isConnected: true,
        lastSyncedAt: true,
      },
    });

    return {
      ...integration,
      fieldMapping: parseJsonObject(integration.fieldMapping, DEFAULT_HUBSPOT_FIELD_MAPPING),
    };
  }

  static async updateFieldMapping(organizationId: string, fieldMapping: Record<string, string>) {
    const existing = await prisma.crmIntegration.findUnique({
      where: { organizationId_provider: { organizationId, provider: 'HUBSPOT' } },
    });

    const serializedMapping = toJsonString(fieldMapping, '{}');

    if (!existing) {
      const created = await prisma.crmIntegration.create({
        data: {
          organizationId,
          provider: 'HUBSPOT',
          fieldMapping: serializedMapping,
          isConnected: false,
        },
        select: {
          id: true,
          provider: true,
          portalId: true,
          fieldMapping: true,
          isConnected: true,
          lastSyncedAt: true,
        },
      });
      return {
        ...created,
        fieldMapping: parseJsonObject(created.fieldMapping, DEFAULT_HUBSPOT_FIELD_MAPPING),
      };
    }

    const updated = await prisma.crmIntegration.update({
      where: { id: existing.id },
      data: { fieldMapping: serializedMapping },
      select: {
        id: true,
        provider: true,
        portalId: true,
        fieldMapping: true,
        isConnected: true,
        lastSyncedAt: true,
      },
    });
    return {
      ...updated,
      fieldMapping: parseJsonObject(updated.fieldMapping, DEFAULT_HUBSPOT_FIELD_MAPPING),
    };
  }

  static async disconnectHubSpot(organizationId: string) {
    await prisma.crmIntegration.deleteMany({
      where: { organizationId, provider: 'HUBSPOT' },
    });
  }

  static async pushLeadToCrm(params: {
    organizationId: string;
    userId: string;
    userEmail?: string;
    companyId: string;
  }) {
    const [integration, company, savedLead] = await Promise.all([
      prisma.crmIntegration.findUnique({
        where: { organizationId_provider: { organizationId: params.organizationId, provider: 'HUBSPOT' } },
      }),
      prisma.company.findUnique({
        where: { id: params.companyId },
        include: { category: { select: { name: true } } },
      }),
      prisma.savedCompany.findUnique({
        where: { organizationId_companyId: { organizationId: params.organizationId, companyId: params.companyId } },
      }),
    ]);

    if (!company) {
      throw Object.assign(new Error('Company not found.'), { statusCode: 404 });
    }

    if (!integration || !integration.isConnected || !integration.accessTokenEncrypted) {
      throw Object.assign(new Error('HubSpot CRM integration is not connected. Configure it in Settings -> CRM Sync.'), {
        statusCode: 400,
      });
    }

    const token = CryptoService.decryptSecret(integration.accessTokenEncrypted);
    const mapping = parseJsonObject<Record<string, string>>(integration.fieldMapping, DEFAULT_HUBSPOT_FIELD_MAPPING);

    const properties: Record<string, string> = {};
    if (mapping.companyName) properties[mapping.companyName] = company.name;
    if (mapping.website && company.website) properties[mapping.website] = company.website.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
    if (mapping.hqCity) properties[mapping.hqCity] = company.hqCity;
    if (mapping.hqCountry) properties[mapping.hqCountry] = company.hqCountry;
    if (mapping.description) properties[mapping.description] = company.description.slice(0, 500);
    if (mapping.verificationStatus) properties[mapping.verificationStatus] = company.verificationStatus;

    let remoteCrmId = `hs-local-${company.id.slice(-8)}`;
    let syncMode: 'LIVE_HUBSPOT_API' | 'SANDBOX_MODE' = 'SANDBOX_MODE';

    // Call real HubSpot CRM v3 Companies API when given a live HubSpot token (skip live HTTP for pat-demo / test tokens)
    if (!token.startsWith('pat-demo') && !token.startsWith('test-') && config.nodeEnv !== 'test') {
      const res = await fetch('https://api.hubapi.com/crm/v3/objects/companies', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ properties }),
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        throw Object.assign(new Error(`HubSpot API rejected sync (${res.status}): ${errBody.slice(0, 200)}`), {
          statusCode: 502,
        });
      }
      const data: any = await res.json();
      remoteCrmId = data.id || remoteCrmId;
      syncMode = 'LIVE_HUBSPOT_API';
    }

    await prisma.crmIntegration.update({
      where: { id: integration.id },
      data: { lastSyncedAt: new Date() },
    });

    if (savedLead) {
      await prisma.leadActivity.create({
        data: {
          savedCompanyId: savedLead.id,
          userId: params.userId,
          activityType: 'CRM_PUSHED',
          description: `Pushed ${company.name} to HubSpot CRM (Ref: ${remoteCrmId}).`,
          metadata: toJsonString({ provider: 'HUBSPOT', remoteCrmId, syncMode, mappedFields: Object.values(mapping) }, '{}'),
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        organizationId: params.organizationId,
        userId: params.userId,
        userEmail: params.userEmail,
        action: 'CRM_LEAD_PUSHED',
        entityType: 'Company',
        entityId: company.id,
        details: toJsonString({ provider: 'HUBSPOT', remoteCrmId, syncMode }, '{}'),
      },
    });

    await WebhookService.dispatchEvent(params.organizationId, 'crm.pushed', {
      companyId: company.id,
      companyName: company.name,
      provider: 'HUBSPOT',
      remoteCrmId,
      syncMode,
    });

    return {
      provider: 'HUBSPOT',
      remoteCrmId,
      syncMode,
      mappedProperties: properties,
    };
  }
}
