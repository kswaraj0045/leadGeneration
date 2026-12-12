import crypto from 'crypto';
import prisma from '../lib/prisma.js';
import { CryptoService } from './cryptoService.js';
import { getWebhookQueue } from '../jobs/queue.js';

export const ALLOWED_WEBHOOK_EVENTS = [
  'lead.saved',
  'contact.revealed',
  'rfq.matched',
  'crm.pushed',
] as const;

export type WebhookEventType = (typeof ALLOWED_WEBHOOK_EVENTS)[number];

export class WebhookService {
  static async listEndpoints(organizationId: string) {
    return prisma.webhookEndpoint.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        url: true,
        description: true,
        events: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        deliveries: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            eventType: true,
            status: true,
            attemptCount: true,
            responseStatus: true,
            errorMessage: true,
            deliveredAt: true,
            createdAt: true,
          },
        },
      },
    });
  }

  static async createEndpoint(params: {
    organizationId: string;
    url: string;
    description?: string;
    events: string[];
  }) {
    const rawSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const secretEncrypted = CryptoService.encryptSecret(rawSecret);

    const endpoint = await prisma.webhookEndpoint.create({
      data: {
        organizationId: params.organizationId,
        url: params.url,
        description: params.description || null,
        secretEncrypted,
        events: params.events,
        isActive: true,
      },
      select: {
        id: true,
        url: true,
        description: true,
        events: true,
        isActive: true,
        createdAt: true,
      },
    });

    return { endpoint, signingSecret: rawSecret };
  }

  static async deleteEndpoint(id: string, organizationId: string) {
    const existing = await prisma.webhookEndpoint.findUnique({ where: { id } });
    if (!existing || existing.organizationId !== organizationId) {
      return false;
    }
    await prisma.webhookEndpoint.delete({ where: { id } });
    return true;
  }

  static async deliverWebhook(deliveryId: string): Promise<{ delivered: boolean; status?: number }> {
    const delivery = await prisma.webhookDelivery.findUnique({
      where: { id: deliveryId },
      include: { webhookEndpoint: true },
    });

    if (!delivery || !delivery.webhookEndpoint.isActive) {
      return { delivered: false };
    }

    const bodyString = JSON.stringify({
      id: delivery.id,
      event: delivery.eventType,
      timestamp: delivery.createdAt.toISOString(),
      data: delivery.payload,
    });

    const secret = CryptoService.decryptSecret(delivery.webhookEndpoint.secretEncrypted);
    const signature = CryptoService.signHmacSha256(secret, bodyString);

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(delivery.webhookEndpoint.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-VIASET-Event': delivery.eventType,
          'X-VIASET-Signature': `sha256=${signature}`,
        },
        body: bodyString,
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      const responseText = await res.text().catch(() => '');
      const delivered = res.ok;

      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attemptCount: { increment: 1 },
          status: delivered ? 'DELIVERED' : 'FAILED',
          responseStatus: res.status,
          responseBody: responseText.slice(0, 500),
          deliveredAt: delivered ? new Date() : null,
          errorMessage: delivered ? null : `HTTP ${res.status}`,
        },
      });

      return { delivered, status: res.status };
    } catch (err: any) {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          attemptCount: { increment: 1 },
          status: 'FAILED',
          errorMessage: err?.message || 'Webhook delivery request failed.',
        },
      });
      return { delivered: false };
    }
  }

  static async dispatchEvent(
    organizationId: string,
    eventType: WebhookEventType | string,
    payload: Record<string, any>
  ): Promise<number> {
    const endpoints = await prisma.webhookEndpoint.findMany({
      where: {
        organizationId,
        isActive: true,
        events: { has: eventType },
      },
    });

    if (endpoints.length === 0) return 0;

    const queue = getWebhookQueue();
    let queued = 0;

    for (const ep of endpoints) {
      const delivery = await prisma.webhookDelivery.create({
        data: {
          webhookEndpointId: ep.id,
          eventType,
          payload,
          status: 'PENDING',
        },
      });

      if (queue) {
        await queue.add('deliver-webhook', { deliveryId: delivery.id }).catch(async () => {
          await this.deliverWebhook(delivery.id);
        });
      } else {
        // Test/no-Redis fallback executes cleanly when explicitly invoked or leaves signed PENDING delivery record
      }
      queued++;
    }

    return queued;
  }
}
