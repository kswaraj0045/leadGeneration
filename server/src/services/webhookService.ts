import crypto from 'crypto';
import dns from 'dns/promises';
import net from 'net';
import prisma from '../lib/prisma.js';
import { CryptoService } from './cryptoService.js';
import { getWebhookQueue } from '../jobs/queue.js';
import { config } from '../config/index.js';
import { parseJsonArray, parseJsonObject, toJsonString } from '../lib/json.js';

export const ALLOWED_WEBHOOK_EVENTS = [
  'lead.saved',
  'contact.revealed',
  'rfq.matched',
  'crm.pushed',
] as const;

export type WebhookEventType = (typeof ALLOWED_WEBHOOK_EVENTS)[number];

export function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateOrReservedIp(normalized.slice(7));
  }
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true; // 0.0.0.0/8, 10.0.0.0/8, 127.0.0.0/8
    if (a === 169 && b === 254) return true; // link-local / cloud metadata 169.254.0.0/16
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::' || normalized === '::1') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // ULA fc00::/7
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    return false;
  }
  return true;
}

export async function validateSafeWebhookUrl(rawUrl: string, skipDnsInTest = false): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw Object.assign(new Error('Invalid webhook URL format.'), { statusCode: 400 });
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw Object.assign(new Error('Webhook URL must use http or https protocol.'), { statusCode: 400 });
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw Object.assign(new Error('Webhook URL cannot target localhost or internal hostnames (SSRF blocked).'), {
      statusCode: 400,
    });
  }

  if (net.isIP(host) && isPrivateOrReservedIp(host)) {
    throw Object.assign(new Error('Webhook URL cannot target private, loopback, or link-local IP addresses.'), {
      statusCode: 400,
    });
  }

  if (!skipDnsInTest && !net.isIP(host)) {
    try {
      const addresses = await dns.lookup(host, { all: true });
      if (addresses.length === 0 || addresses.some((a) => isPrivateOrReservedIp(a.address))) {
        throw Object.assign(new Error('Webhook hostname resolves to a private or restricted IP address.'), {
          statusCode: 400,
        });
      }
    } catch (err: any) {
      if (err?.statusCode === 400) throw err;
      // Allow registration if offline DNS fails only when explicitly not resolving private IP; delivery re-checks DNS
    }
  }

  return parsed;
}

export class WebhookService {
  static async listEndpoints(organizationId: string) {
    const endpoints = await prisma.webhookEndpoint.findMany({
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
    return endpoints.map((ep) => ({ ...ep, events: parseJsonArray(ep.events) }));
  }

  static async createEndpoint(params: {
    organizationId: string;
    url: string;
    description?: string;
    events: string[];
  }) {
    await validateSafeWebhookUrl(params.url);
    const rawSecret = `whsec_${crypto.randomBytes(24).toString('hex')}`;
    const secretEncrypted = CryptoService.encryptSecret(rawSecret);

    const endpoint = await prisma.webhookEndpoint.create({
      data: {
        organizationId: params.organizationId,
        url: params.url,
        description: params.description || null,
        secretEncrypted,
        events: toJsonString(params.events, '[]'),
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

    return {
      endpoint: { ...endpoint, events: parseJsonArray(endpoint.events) },
      signingSecret: rawSecret,
    };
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
      data: parseJsonObject(delivery.payload),
    });

    const secret = CryptoService.decryptSecret(delivery.webhookEndpoint.secretEncrypted);
    const signature = CryptoService.signHmacSha256(secret, bodyString);

    try {
      await validateSafeWebhookUrl(delivery.webhookEndpoint.url, false);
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
    const allActive = await prisma.webhookEndpoint.findMany({
      where: {
        organizationId,
        isActive: true,
      },
    });
    const endpoints = allActive.filter((ep) => parseJsonArray(ep.events).includes(eventType));

    if (endpoints.length === 0) return 0;

    const queue = getWebhookQueue();
    let queued = 0;

    for (const ep of endpoints) {
      const delivery = await prisma.webhookDelivery.create({
        data: {
          webhookEndpointId: ep.id,
          eventType,
          payload: toJsonString(payload, '{}'),
          status: 'PENDING',
        },
      });

      if (queue) {
        await queue.add('deliver-webhook', { deliveryId: delivery.id }).catch(async () => {
          await this.deliverWebhook(delivery.id);
        });
      } else if (config.nodeEnv !== 'test') {
        void this.deliverWebhook(delivery.id).catch(() => {});
      }
      queued++;
    }

    return queued;
  }
}
