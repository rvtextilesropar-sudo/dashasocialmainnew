import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface AppConfig {
  port: number;
  nodeEnv: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  accessTokenTtlSec: number;
  refreshTokenTtlDays: number;
  databasePath: string;
  storageDir: string;
  generatedDir: string;
  previewsDir: string;
  exportsDir: string;
  temporaryDir: string;
  audioDir: string;
  creativesDir: string;
  carouselsDir: string;
  ephemerisDir: string;
  brandingDir: string;
  backupsDir: string;
  defaultTimezone: string;
  defaultLocationId: string;
  rulesetVersion: string;
  allowedOrigins: string[];
  appUrl: string;
  socialEncryptionKey: string;
  socialEncryptionKeyIsEphemeral: boolean;
  ephemerisBackend: 'auto' | 'swisseph' | 'astronomy_engine';
  swissEphPath: string;
  ttsMode: 'local_only' | 'hybrid' | 'cloud_allowed';
  autopilotWindowStartIst: string;
  autopilotWindowEndIst: string;
}

const rootDir = process.cwd();
const storageDir = path.resolve(rootDir, process.env.STORAGE_DIR || 'storage');

// Ephemeral in-memory fallback when env secrets are unset (never written to local files)
const ephemeralAccessSecret = crypto.randomBytes(32).toString('hex');
const ephemeralRefreshSecret = crypto.randomBytes(32).toString('hex');

function resolveInMemorySecret(envKey: string, ephemeralFallback: string): string {
  const fromEnv = process.env[envKey];
  if (fromEnv && fromEnv.length >= 16 && !fromEnv.startsWith('CHANGE_ME')) {
    return fromEnv;
  }
  return ephemeralFallback;
}

const jwtSecret = resolveInMemorySecret('JWT_SECRET', ephemeralAccessSecret);
const rawSocialKey = process.env.SOCIAL_CREDENTIALS_ENCRYPTION_KEY;
const hasPersistentSocialKey = Boolean(
  (rawSocialKey && rawSocialKey.length >= 16 && !rawSocialKey.startsWith('CHANGE_ME')) ||
    (process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16 && !process.env.JWT_SECRET.startsWith('CHANGE_ME'))
);

function parseEphemerisBackend(): 'auto' | 'swisseph' | 'astronomy_engine' {
  const v = (process.env.EPHEMERIS_BACKEND || 'auto').toLowerCase();
  if (v === 'swisseph' || v === 'astronomy_engine') return v;
  return 'auto';
}

function parseTtsMode(): 'local_only' | 'hybrid' | 'cloud_allowed' {
  const v = (process.env.TTS_MODE || 'hybrid').toLowerCase();
  if (v === 'local_only' || v === 'cloud_allowed') return v;
  return 'hybrid';
}

export const config: AppConfig = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret,
  jwtRefreshSecret: resolveInMemorySecret('JWT_REFRESH_SECRET', ephemeralRefreshSecret),
  accessTokenTtlSec: 60 * 60, // 1 hour
  refreshTokenTtlDays: 7,
  databasePath: path.resolve(rootDir, process.env.DATABASE_PATH || 'storage/dashamarg.db'),
  storageDir,
  generatedDir: path.join(storageDir, 'generated'),
  previewsDir: path.join(storageDir, 'previews'),
  exportsDir: path.join(storageDir, 'exports'),
  temporaryDir: path.join(storageDir, 'temporary'),
  audioDir: path.join(storageDir, 'audio'),
  creativesDir: path.join(storageDir, 'generated', 'creatives'),
  carouselsDir: path.join(storageDir, 'generated', 'carousels'),
  ephemerisDir: path.resolve(rootDir, process.env.SWISSEPH_PATH || path.join(storageDir, 'ephemeris')),
  brandingDir: path.join(storageDir, 'branding'),
  backupsDir: path.join(storageDir, 'backups'),
  defaultTimezone: process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata',
  defaultLocationId: process.env.DEFAULT_LOCATION_ID || 'ludhiana-in',
  rulesetVersion: 'dashamarg-vedic-v1.0.0',
  allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  appUrl: (process.env.APP_URL || '').replace(/\/+$/, ''),
  socialEncryptionKey: resolveInMemorySecret('SOCIAL_CREDENTIALS_ENCRYPTION_KEY', jwtSecret),
  socialEncryptionKeyIsEphemeral: !hasPersistentSocialKey,
  ephemerisBackend: parseEphemerisBackend(),
  swissEphPath: path.resolve(rootDir, process.env.SWISSEPH_PATH || path.join(storageDir, 'ephemeris')),
  ttsMode: parseTtsMode(),
  autopilotWindowStartIst: process.env.AUTOPILOT_WINDOW_START_IST || '06:00',
  autopilotWindowEndIst: process.env.AUTOPILOT_WINDOW_END_IST || '20:00',
};

export function ensureStorageDirectories(): void {
  const dirs = [
    config.storageDir,
    config.generatedDir,
    config.previewsDir,
    config.exportsDir,
    config.temporaryDir,
    config.audioDir,
    config.creativesDir,
    config.carouselsDir,
    config.ephemerisDir,
    config.brandingDir,
    config.backupsDir,
  ];
  for (const dir of dirs) {
    fs.mkdirSync(dir, { recursive: true });
  }
}
