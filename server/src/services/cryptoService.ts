import crypto from 'crypto';
import { config } from '../config/index.js';

const ALGORITHM = 'aes-256-gcm';

function resolveEncryptionKey(): Buffer {
  if (config.encryptionKey && /^[0-9a-fA-F]{64}$/.test(config.encryptionKey)) {
    return Buffer.from(config.encryptionKey, 'hex');
  }
  if (config.nodeEnv === 'production' && !config.encryptionKey) {
    throw new Error('FATAL: ENCRYPTION_KEY (64 hex chars / 32 bytes) must be set in production.');
  }
  // Deterministic 32-byte fallback key derived from jwtSecret for dev/test only
  return crypto.createHash('sha256').update(config.jwtSecret).digest();
}

export class CryptoService {
  static encryptSecret(plaintext: string): string {
    const key = resolveEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const authTag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  }

  static decryptSecret(ciphertext: string): string {
    const [ivHex, authTagHex, dataHex] = ciphertext.split(':');
    if (!ivHex || !authTagHex || !dataHex) {
      throw new Error('Malformed encrypted payload.');
    }
    const key = resolveEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  }

  static hashApiKey(rawKey: string): string {
    return crypto.createHash('sha256').update(rawKey).digest('hex');
  }

  static signHmacSha256(secret: string, payload: string): string {
    return crypto.createHmac('sha256', secret).update(payload).digest('hex');
  }
}
