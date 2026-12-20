import crypto from 'crypto';
import { config } from '../config';

function getAes256Key(): Buffer {
  return crypto.createHash('sha256').update(config.socialEncryptionKey, 'utf8').digest();
}

export function encryptCredentialPayload(payload: Record<string, string>): string {
  const key = getAes256Key();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const plaintext = Buffer.from(JSON.stringify(payload), 'utf8');
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();

  return JSON.stringify({
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  });
}

export function decryptCredentialPayload(cipherJson: string): Record<string, string> {
  if (!cipherJson || cipherJson === '{}') return {};
  const parsed = JSON.parse(cipherJson) as { v?: number; iv?: string; tag?: string; data?: string };
  if (!parsed.iv || !parsed.tag || !parsed.data) return {};

  const key = getAes256Key();
  const iv = Buffer.from(parsed.iv, 'base64');
  const tag = Buffer.from(parsed.tag, 'base64');
  const data = Buffer.from(parsed.data, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as Record<string, string>;
}

export function maskSecretValue(val?: string | null): string {
  if (!val || val.trim().length === 0) return '';
  const trimmed = val.trim();
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

/**
 * Generates an HMAC-SHA256 time-bounded public media token so official Instagram Graph API
 * servers can pull a rendered MP4 via GET /api/v1/public-media/:jobId without exposing user JWTs.
 */
export function signPublicMediaToken(jobId: string, expiresUnixSec: number): string {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`public-media:${jobId}:${expiresUnixSec}`)
    .digest('hex');
}

export function verifyPublicMediaToken(jobId: string, expiresUnixSec: number, signature: string): boolean {
  if (!signature || !Number.isFinite(expiresUnixSec) || Math.floor(Date.now() / 1000) > expiresUnixSec) {
    return false;
  }
  const expected = signPublicMediaToken(jobId, expiresUnixSec);
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generates an HMAC-SHA256 time-bounded token for serving PNG single images or carousel slides
 * to official Meta Instagram Graph API servers without exposing admin JWTs.
 */
export function signPublicAssetToken(relativeKey: string, expiresUnixSec: number): string {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`public-asset:${relativeKey}:${expiresUnixSec}`)
    .digest('hex');
}

export function verifyPublicAssetToken(relativeKey: string, expiresUnixSec: number, signature: string): boolean {
  if (!signature || !Number.isFinite(expiresUnixSec) || Math.floor(Date.now() / 1000) > expiresUnixSec) {
    return false;
  }
  const expected = signPublicAssetToken(relativeKey, expiresUnixSec);
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
