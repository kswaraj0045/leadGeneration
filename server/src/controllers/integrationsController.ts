import crypto from 'crypto';
import { Response, NextFunction } from 'express';
import prisma from '../lib/prisma.js';
import { CryptoService } from '../services/cryptoService.js';
import { WebhookService } from '../services/webhookService.js';
import { CrmService } from '../services/crmService.js';
import {
  createWebhookSchema,
  createApiKeySchema,
  connectCrmSchema,
  crmMappingSchema,
  pushCrmSchema,
} from '../validators/index.js';
import { AuthenticatedRequest } from '../types/index.js';
import { parseJsonArray, toJsonString } from '../lib/json.js';

export class IntegrationsController {
  // === WEBHOOK ENDPOINTS ===
  static async listWebhooks(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const endpoints = await WebhookService.listEndpoints(req.user.organizationId);
      res.json({ success: true, data: endpoints });
    } catch (err) {
      next(err);
    }
  }

  static async createWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const data = createWebhookSchema.parse(req.body);
      const created = await WebhookService.createEndpoint({
        organizationId: req.user.organizationId,
        url: data.url,
        description: data.description,
        events: data.events,
      });

      res.status(201).json({
        success: true,
        message: 'Webhook endpoint registered. Copy your signing secret now; it will not be shown again.',
        data: created,
      });
    } catch (err) {
      next(err);
    }
  }

  static async deleteWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const removed = await WebhookService.deleteEndpoint(req.params.id, req.user.organizationId);
      if (!removed) {
        res.status(404).json({ success: false, message: 'Webhook endpoint not found.' });
        return;
      }
      res.json({ success: true, message: 'Webhook endpoint deleted.' });
    } catch (err) {
      next(err);
    }
  }

  static async testWebhook(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const ep = await prisma.webhookEndpoint.findUnique({ where: { id: req.params.id } });
      if (!ep || ep.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'Webhook endpoint not found.' });
        return;
      }

      const eventsList = parseJsonArray(ep.events);
      const delivery = await prisma.webhookDelivery.create({
        data: {
          webhookEndpointId: ep.id,
          eventType: eventsList[0] || 'lead.saved',
          payload: toJsonString({ test: true, organizationId: req.user.organizationId, triggeredBy: req.user.email }, '{}'),
          status: 'PENDING',
        },
      });

      const outcome = await WebhookService.deliverWebhook(delivery.id);
      res.json({
        success: true,
        message: outcome.delivered ? `Webhook delivered (HTTP ${outcome.status}).` : 'Test delivery attempted (remote did not return 2xx).',
        data: { deliveryId: delivery.id, ...outcome },
      });
    } catch (err) {
      next(err);
    }
  }

  // === API KEYS ===
  static async listApiKeys(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const keys = await prisma.apiKey.findMany({
        where: { organizationId: req.user.organizationId, revokedAt: null },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          name: true,
          keyPrefix: true,
          scopes: true,
          lastUsedAt: true,
          createdAt: true,
        },
      });
      res.json({
        success: true,
        data: keys.map((k) => ({ ...k, scopes: parseJsonArray(k.scopes) })),
      });
    } catch (err) {
      next(err);
    }
  }

  static async createApiKey(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { name, scopes } = createApiKeySchema.parse(req.body);
      const rawKey = `vsk_live_${crypto.randomBytes(24).toString('hex')}`;
      const keyHash = CryptoService.hashApiKey(rawKey);
      const keyPrefix = rawKey.slice(0, 14) + '...';

      const apiKey = await prisma.apiKey.create({
        data: {
          organizationId: req.user.organizationId,
          createdByUserId: req.user.userId,
          name,
          keyPrefix,
          keyHash,
          scopes: toJsonString(scopes, '[]'),
        },
        select: {
          id: true,
          name: true,
          keyPrefix: true,
          scopes: true,
          createdAt: true,
        },
      });

      await prisma.auditLog.create({
        data: {
          organizationId: req.user.organizationId,
          userId: req.user.userId,
          userEmail: req.user.email,
          action: 'API_KEY_CREATED',
          entityType: 'ApiKey',
          entityId: apiKey.id,
          details: toJsonString({ name, scopes }, '{}'),
        },
      });

      res.status(201).json({
        success: true,
        message: 'API key generated. Copy the secret key now; it is only shown once.',
        data: { apiKey: { ...apiKey, scopes: parseJsonArray(apiKey.scopes) }, rawKey },
      });
    } catch (err) {
      next(err);
    }
  }

  static async revokeApiKey(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const existing = await prisma.apiKey.findUnique({ where: { id: req.params.id } });
      if (!existing || existing.organizationId !== req.user.organizationId) {
        res.status(404).json({ success: false, message: 'API key not found.' });
        return;
      }

      await prisma.apiKey.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      res.json({ success: true, message: 'API key revoked.' });
    } catch (err) {
      next(err);
    }
  }

  // === CRM CONNECTOR (HUBSPOT) ===
  static async getCrmStatus(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const status = await CrmService.getStatus(req.user.organizationId);
      res.json({ success: true, data: status });
    } catch (err) {
      next(err);
    }
  }

  static async connectCrm(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const data = connectCrmSchema.parse(req.body);
      const integration = await CrmService.connectHubSpot({
        organizationId: req.user.organizationId,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        portalId: data.portalId,
        fieldMapping: data.fieldMapping,
      });
      res.json({ success: true, message: 'HubSpot CRM connected (tokens encrypted with AES-256-GCM).', data: integration });
    } catch (err) {
      next(err);
    }
  }

  static async updateCrmMapping(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { fieldMapping } = crmMappingSchema.parse(req.body);
      const integration = await CrmService.updateFieldMapping(req.user.organizationId, fieldMapping);
      res.json({ success: true, message: 'CRM field mapping saved.', data: integration });
    } catch (err) {
      next(err);
    }
  }

  static async disconnectCrm(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      await CrmService.disconnectHubSpot(req.user.organizationId);
      res.json({ success: true, message: 'CRM disconnected.' });
    } catch (err) {
      next(err);
    }
  }

  static async pushLeadToCrm(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user?.organizationId) {
        res.status(400).json({ success: false, message: 'Organization required.' });
        return;
      }
      const { companyId } = pushCrmSchema.parse(req.body);
      const result = await CrmService.pushLeadToCrm({
        organizationId: req.user.organizationId,
        userId: req.user.userId,
        userEmail: req.user.email,
        companyId,
      });
      res.json({
        success: true,
        message: `Synced to ${result.provider} (${result.remoteCrmId}).`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
}
