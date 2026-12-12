import { createTransport, Transporter } from 'nodemailer';
import { config } from '../config/index.js';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SentEmailRecord extends EmailMessage {
  id: string;
  sentAt: Date;
  transport: 'smtp' | 'local-fallback';
}

const localOutbox: SentEmailRecord[] = [];
let cachedTransporter: Transporter | null = null;

function getTransporter(): Transporter | null {
  if (!config.smtp.host || !config.smtp.user || !config.smtp.pass) {
    return null;
  }
  if (!cachedTransporter) {
    cachedTransporter = createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.pass,
      },
    });
  }
  return cachedTransporter;
}

export class EmailService {
  static async send(msg: EmailMessage): Promise<SentEmailRecord> {
    const transporter = getTransporter();

    if (transporter && config.nodeEnv !== 'test') {
      const info = await transporter.sendMail({
        from: config.smtp.from,
        to: msg.to,
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
      });

      return {
        ...msg,
        id: info.messageId || `smtp-${Date.now()}`,
        sentAt: new Date(),
        transport: 'smtp',
      };
    }

    // Safe deterministic local/test fallback outbox (capped at 100 recent entries)
    const record: SentEmailRecord = {
      ...msg,
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      sentAt: new Date(),
      transport: 'local-fallback',
    };
    localOutbox.unshift(record);
    if (localOutbox.length > 100) localOutbox.pop();

    if (config.nodeEnv !== 'test') {
      console.log(`[EmailService:local-fallback] To=${msg.to} | Subject="${msg.subject}"`);
    }

    return record;
  }

  static getLocalOutbox(): SentEmailRecord[] {
    return [...localOutbox];
  }

  static clearLocalOutbox(): void {
    localOutbox.length = 0;
  }
}
