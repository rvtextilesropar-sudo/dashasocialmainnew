import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import path from 'path';
import { config } from '../config';
import { getDb } from '../db/database';
import { logStructured } from './logger';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'editor';
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= 10) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function resetLoginRateLimit(key: string): void {
  loginAttempts.delete(key);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

export function issueAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, fullName: user.fullName, role: user.role },
    config.jwtSecret,
    { expiresIn: config.accessTokenTtlSec }
  );
}

export function issueRefreshToken(userId: number): { rawToken: string; expiresAt: string } {
  const rawToken = crypto.randomBytes(48).toString('hex');
  const expiresAt = new Date(Date.now() + config.refreshTokenTtlDays * 24 * 3600 * 1000).toISOString();
  const db = getDb();
  db.prepare(`INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)`).run(
    userId,
    hashToken(rawToken),
    expiresAt
  );
  return { rawToken, expiresAt };
}

export function revokeRefreshToken(rawToken: string): void {
  const db = getDb();
  db.prepare(
    `UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ? AND revoked_at IS NULL`
  ).run(hashToken(rawToken));
}

export function revokeAllUserRefreshTokens(userId: number): void {
  const db = getDb();
  db.prepare(
    `UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`
  ).run(userId);
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      out[k] = decodeURIComponent(v);
    }
  }
  return out;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') return proto.split(',')[0].trim() === 'https';
  return req.secure;
}

export function setAuthCookies(req: Request, res: Response, accessToken: string, refreshToken: string): void {
  const secure = isHttpsRequest(req);
  const common = secure
    ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
    : 'HttpOnly; SameSite=Lax; Path=/';

  res.setHeader('Set-Cookie', [
    `dashamarg_access=${encodeURIComponent(accessToken)}; Max-Age=${config.accessTokenTtlSec}; ${common}`,
    `dashamarg_refresh=${encodeURIComponent(refreshToken)}; Max-Age=${config.refreshTokenTtlDays * 86400}; ${common}`,
  ]);
}

export function clearAuthCookies(req: Request, res: Response): void {
  const secure = isHttpsRequest(req);
  const common = secure
    ? 'HttpOnly; Secure; SameSite=None; Partitioned; Path=/'
    : 'HttpOnly; SameSite=Lax; Path=/';
  res.setHeader('Set-Cookie', [
    `dashamarg_access=; Max-Age=0; ${common}`,
    `dashamarg_refresh=; Max-Age=0; ${common}`,
  ]);
}

/**
 * Resolves a path strictly within `baseDir`, blocking traversal outside the directory.
 */
export function resolveConfinedPath(baseDir: string, targetPath: string): string | null {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const cookies = parseCookies(req);
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : cookies.dashamarg_access;

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as unknown as {
      sub: number;
      email: string;
      fullName: string;
      role: 'admin' | 'editor';
    };
    const db = getDb();
    const user = db
      .prepare('SELECT id, email, full_name, role, is_active FROM users WHERE id = ?')
      .get(decoded.sub) as
      | { id: number; email: string; full_name: string; role: 'admin' | 'editor'; is_active: number }
      | undefined;
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'Account inactive or not found.' });
      return;
    }
    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token.' });
  }
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges required for this action.' });
    return;
  }
  next();
}

/**
 * Verifies Origin/Host or X-Requested-With header on cookie-authenticated mutations to prevent CSRF.
 */
export function csrfOriginGuard(req: Request, res: Response, next: NextFunction): void {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    next();
    return;
  }
  // If Authorization Bearer header is used explicitly, CSRF via browser cookie does not apply
  if (req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }
  const cookies = parseCookies(req);
  if (!cookies.dashamarg_access && !cookies.dashamarg_refresh) {
    next();
    return;
  }

  const customHdr = req.headers['x-requested-with'];
  if (customHdr === 'DashamargStudio') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();
  if (origin) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through to reject
    }
  }
  res.status(403).json({ error: 'Cross-site request rejected by CSRF origin guard.' });
}

export function recordAuditLog(
  userId: number | null,
  action: string,
  resourceType: string,
  resourceId: string | null,
  metadata: Record<string, unknown> = {}
): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, metadata)
     VALUES (?, ?, ?, ?, ?)`
  ).run(userId, action, resourceType, resourceId, JSON.stringify(metadata));
  logStructured('info', 'audit', { userId, action, resourceType, resourceId });
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
}
