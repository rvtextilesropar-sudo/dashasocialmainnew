import crypto from 'crypto';
import fs from 'fs';
import type Database from 'better-sqlite3';
import { config } from '../config';
import {
  decryptCredentialPayload,
  encryptCredentialPayload,
  maskSecretValue,
  signPublicAssetToken,
  signPublicMediaToken,
} from '../core/crypto_vault';
import { buildOAuth1Header, formatCompliantPostCopy, PLATFORM_POLICIES, SocialPlatform } from '../engines/social_publisher';
import { generateCarouselOrImageDeck, generateDailyCarouselBatch } from '../engines/carousel_engine';
import {
  DEFAULT_TEMPLATE_ROTATION,
  normalizeTemplateRotationConfig,
  TemplateRotationConfig,
} from '../../shared/templateRotation';
import {
  computeEffectiveDailyCap,
  computeTokenExpiryStatus,
  parseMetaRateLimitHeaders,
} from './publish_audit_service';
import {
  createDryRunTransport,
  EngineAccountProfile,
  executePublishPipeline,
  PublishTransport,
} from './publishing_engine';
import { recoverStaleQueueLeases, workerPool } from './worker_pool_service';

export type AccountLanguageScope = 'hi' | 'en' | 'common';
export type AccountContentType = 'panchang' | 'rashifal' | 'numerology' | 'knowledge';
export type AccountMediaFormat = 'video' | 'carousel' | 'image';

export interface SocialAccountProfileView {
  id: number;
  profileKey: string;
  platform: SocialPlatform;
  accountLabel: string;
  handle: string;
  languageScope: AccountLanguageScope;
  contentTypes: AccountContentType[];
  allowedFormats: AccountMediaFormat[];
  configured: boolean;
  maskedHint: string;
  dailyCap: number;
  minIntervalMinutes: number;
  windowStartIst: string;
  windowEndIst: string;
  jitterMinutes: number;
  defaultFormat: 'vertical' | 'landscape' | 'square';
  isEnabled: boolean;
  isPausedByHealth: boolean;
  consecutiveFailures: number;
  tosComplianceAck: boolean;
  tokenExpiresAt: string | null;
  lastVerifiedAt: string | null;
  lastError: string | null;
  postsLast24h: number;
  queuedCount: number;
  healthStatus: 'healthy' | 'warning' | 'paused' | 'unconfigured';
  // Phase 1 anti-ban & identity fields
  gcpProjectId: string;
  warmupEnabled: boolean;
  warmupStartedAt: string | null;
  warmupStage: 'off' | 'day_1_7' | 'day_8_14' | 'mature';
  accountAgeDays: number;
  effectiveDailyCap: number;
  accountNiche: string;
  watermarkLabel: string;
  restDays: string[];
  hashtagPack: string[];
  ctaVariant: string;
  policyPaused: boolean;
  rateLimitUsagePct: number;
  rateLimitResetAt: string | null;
  tokenDaysLeft: number | null;
  tokenAlertLevel: 'ok' | 'warn_14d' | 'warn_7d' | 'critical_2d' | 'expired' | 'unknown';
  lastPublishedAt: string | null;
  lastPublishedUrl: string | null;
  createdAt?: string | null;
}

export interface AutopilotConfig {
  enabled: boolean;
  emergencyStop: boolean;
  dryRun: boolean;
  requireManualApproval: boolean;
  windowStartIst: string;
  windowEndIst: string;
  generationLeadTimeIst: string;
  autoGenerateVideos: boolean;
  autoGenerateCarousels: boolean;
  autoGenerateImages: boolean;
  enabledLanguages: AccountLanguageScope[];
  enabledContentTypes: AccountContentType[];
  signMode: 'top3' | 'all12' | 'triple4' | 'none';
  ttsMode: 'local_only' | 'hybrid' | 'cloud_allowed';
  youtubeDailyQuotaLimit: number;
  templateRotation: TemplateRotationConfig;
}

export const DEFAULT_AUTOPILOT_CONFIG: AutopilotConfig = {
  enabled: false,
  emergencyStop: false,
  dryRun: true,
  requireManualApproval: true,
  windowStartIst: config.autopilotWindowStartIst || '06:00',
  windowEndIst: config.autopilotWindowEndIst || '20:00',
  generationLeadTimeIst: '05:15',
  autoGenerateVideos: true,
  autoGenerateCarousels: true,
  autoGenerateImages: true,
  enabledLanguages: ['hi', 'en', 'common'],
  enabledContentTypes: ['panchang', 'rashifal', 'numerology', 'knowledge'],
  signMode: 'all12',
  ttsMode: config.ttsMode || 'hybrid',
  youtubeDailyQuotaLimit: 10000,
  templateRotation: { ...DEFAULT_TEMPLATE_ROTATION },
};

export function logAutomationEvent(
  db: Database.Database,
  params: {
    level: 'info' | 'warn' | 'error';
    category: string;
    message: string;
    accountId?: number | null;
    platform?: string | null;
    details?: Record<string, unknown>;
  }
): void {
  db.prepare(
    `INSERT INTO automation_logs (level, category, account_id, platform, message, details_json)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.level,
    params.category,
    params.accountId ?? null,
    params.platform ?? null,
    params.message,
    JSON.stringify(params.details || {})
  );
}

export function getAutopilotConfig(db: Database.Database): AutopilotConfig {
  const row = db.prepare(`SELECT value FROM app_settings WHERE key = 'autopilot'`).get() as { value: string } | undefined;
  if (!row) {
    return {
      ...DEFAULT_AUTOPILOT_CONFIG,
      templateRotation: { ...DEFAULT_TEMPLATE_ROTATION },
    };
  }
  try {
    const parsed = JSON.parse(row.value) as Partial<AutopilotConfig>;
    return {
      ...DEFAULT_AUTOPILOT_CONFIG,
      ...parsed,
      templateRotation: normalizeTemplateRotationConfig(parsed.templateRotation),
    };
  } catch {
    return {
      ...DEFAULT_AUTOPILOT_CONFIG,
      templateRotation: { ...DEFAULT_TEMPLATE_ROTATION },
    };
  }
}

export function saveAutopilotConfig(db: Database.Database, patch: Partial<AutopilotConfig>): AutopilotConfig {
  const current = getAutopilotConfig(db);
  const next: AutopilotConfig = {
    ...current,
    ...patch,
    windowStartIst: patch.windowStartIst && /^\d{2}:\d{2}$/.test(patch.windowStartIst) ? patch.windowStartIst : current.windowStartIst,
    windowEndIst: patch.windowEndIst && /^\d{2}:\d{2}$/.test(patch.windowEndIst) ? patch.windowEndIst : current.windowEndIst,
    generationLeadTimeIst:
      patch.generationLeadTimeIst && /^\d{2}:\d{2}$/.test(patch.generationLeadTimeIst)
        ? patch.generationLeadTimeIst
        : current.generationLeadTimeIst,
    templateRotation: patch.templateRotation
      ? normalizeTemplateRotationConfig({ ...current.templateRotation, ...patch.templateRotation })
      : normalizeTemplateRotationConfig(current.templateRotation),
  };
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ('autopilot', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(JSON.stringify(next));

  if (patch.emergencyStop === true && !current.emergencyStop) {
    logAutomationEvent(db, {
      level: 'warn',
      category: 'emergency_stop',
      message: 'EMERGENCY STOP activated — all automated social publishing halted immediately.',
    });
  } else if (patch.emergencyStop === false && current.emergencyStop) {
    logAutomationEvent(db, {
      level: 'info',
      category: 'emergency_stop',
      message: 'Emergency stop cleared. Publishing remains gated by enabled, approval, and dry-run settings.',
    });
  }
  return next;
}

// ---------------- IST WINDOW HELPERS ----------------
export function getNowIstParts(now = new Date()): { dateIst: string; timeIst: string; minutesOfDay: number } {
  const dateIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const timeIst = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  const [hh, mm] = timeIst.split(':').map(Number);
  return { dateIst, timeIst, minutesOfDay: hh * 60 + mm };
}

export function hhmmToMinutes(hhmm: string, fallback: number): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return fallback;
  return Math.max(0, Math.min(23 * 60 + 59, Number(m[1]) * 60 + Number(m[2])));
}

export function isWithinIstWindow(date: Date, startIst = '06:00', endIst = '20:00'): boolean {
  const { minutesOfDay } = getNowIstParts(date);
  const start = hhmmToMinutes(startIst, 6 * 60);
  const end = hhmmToMinutes(endIst, 20 * 60);
  return minutesOfDay >= start && minutesOfDay <= end;
}

/**
 * Converts an IST calendar date (YYYY-MM-DD) + minute offset from IST midnight into a UTC Date.
 * India Standard Time is fixed UTC+05:30 with no daylight saving transitions.
 */
export function istDateMinutesToUtc(dateIst: string, minutesFromMidnight: number): Date {
  const [y, m, d] = dateIst.split('-').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, 0, minutesFromMidnight, 0, 0) - 330 * 60 * 1000;
  return new Date(utcMs);
}

export function computeStaggeredIstSlot(params: {
  dateIst: string;
  windowStartIst: string;
  windowEndIst: string;
  slotIndex: number;
  totalSlots: number;
  minIntervalMinutes: number;
  jitterMinutes: number;
  seedKey: string;
}): { utcIso: string; istTime: string } {
  const startMin = hhmmToMinutes(params.windowStartIst, 6 * 60);
  const endMin = hhmmToMinutes(params.windowEndIst, 20 * 60);
  const span = Math.max(60, endMin - startMin);
  const count = Math.max(1, params.totalSlots);
  const step = Math.max(params.minIntervalMinutes, Math.floor(span / count));
  const rawMin = startMin + params.slotIndex * step;
  const jitterSeed = crypto.createHash('sha256').update(params.seedKey).digest()[0];
  const jitterRange = Math.max(0, Math.min(20, params.jitterMinutes));
  const jitterOffset = jitterRange > 0 ? (jitterSeed % (jitterRange * 2 + 1)) - jitterRange : 0;
  const clampedMin = Math.max(startMin, Math.min(endMin, rawMin + jitterOffset));
  const utcDate = istDateMinutesToUtc(params.dateIst, clampedMin);
  const hh = String(Math.floor(clampedMin / 60)).padStart(2, '0');
  const mm = String(clampedMin % 60).padStart(2, '0');
  return { utcIso: utcDate.toISOString(), istTime: `${hh}:${mm}` };
}

// ---------------- MULTI-ACCOUNT PROFILES CRUD ----------------
interface RawSocialProfileRow {
  id: number;
  profile_key: string;
  platform: SocialPlatform;
  account_label: string;
  handle: string;
  language_scope: AccountLanguageScope;
  content_types_json: string;
  allowed_formats_json: string;
  encrypted_credentials: string;
  masked_hint: string;
  daily_cap: number;
  min_interval_minutes: number;
  window_start_ist: string;
  window_end_ist: string;
  jitter_minutes: number;
  default_format: 'vertical' | 'landscape' | 'square';
  is_enabled: number;
  is_paused_by_health: number;
  consecutive_failures: number;
  tos_compliance_ack: number;
  token_expires_at: string | null;
  last_verified_at: string | null;
  last_error: string | null;
  created_at?: string | null;
  gcp_project_id?: string | null;
  warmup_enabled?: number | null;
  warmup_started_at?: string | null;
  account_niche?: string | null;
  watermark_label?: string | null;
  rest_days_json?: string | null;
  hashtag_pack_json?: string | null;
  cta_variant?: string | null;
  policy_paused?: number | null;
  rate_limit_usage_pct?: number | null;
  rate_limit_reset_at?: string | null;
}

interface ProfileCountsMap {
  posts24h: Map<number, number>;
  queued: Map<number, number>;
  lastPub: Map<number, { published_at: string | null; remote_url: string | null }>;
}

function loadBatchedProfileCounts(db: Database.Database): ProfileCountsMap {
  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const posts24h = new Map<number, number>();
  const queued = new Map<number, number>();
  const lastPub = new Map<number, { published_at: string | null; remote_url: string | null }>();

  const pubRows = db
    .prepare(
      `SELECT account_id, COUNT(*) AS c FROM social_publish_queue
       WHERE account_id IS NOT NULL AND status = 'PUBLISHED' AND dry_run = 0 AND published_at >= ?
       GROUP BY account_id`
    )
    .all(since24h) as Array<{ account_id: number; c: number }>;
  for (const r of pubRows) posts24h.set(r.account_id, r.c);

  const qRows = db
    .prepare(
      `SELECT account_id, COUNT(*) AS c FROM social_publish_queue
       WHERE account_id IS NOT NULL AND status = 'SCHEDULED'
       GROUP BY account_id`
    )
    .all() as Array<{ account_id: number; c: number }>;
  for (const r of qRows) queued.set(r.account_id, r.c);

  const latestRows = db
    .prepare(
      `SELECT q.account_id, q.published_at, q.remote_url
       FROM social_publish_queue q
       INNER JOIN (
         SELECT account_id, MAX(published_at) AS max_pub
         FROM social_publish_queue
         WHERE account_id IS NOT NULL AND status = 'PUBLISHED' AND dry_run = 0
         GROUP BY account_id
       ) m ON m.account_id = q.account_id AND m.max_pub = q.published_at`
    )
    .all() as Array<{ account_id: number; published_at: string | null; remote_url: string | null }>;
  for (const r of latestRows) lastPub.set(r.account_id, { published_at: r.published_at, remote_url: r.remote_url });

  return { posts24h, queued, lastPub };
}

function safeParseStringArray(raw: string | null | undefined, fallback: string[] = []): string[] {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : fallback;
  } catch {
    return fallback;
  }
}

function rowToProfileView(
  db: Database.Database,
  row: RawSocialProfileRow,
  counts?: ProfileCountsMap
): SocialAccountProfileView {
  let postsLast24h = 0;
  let queuedCount = 0;
  let lastPublishedAt: string | null = null;
  let lastPublishedUrl: string | null = null;

  if (counts) {
    postsLast24h = counts.posts24h.get(row.id) || 0;
    queuedCount = counts.queued.get(row.id) || 0;
    const lp = counts.lastPub.get(row.id);
    lastPublishedAt = lp?.published_at ?? null;
    lastPublishedUrl = lp?.remote_url ?? null;
  } else {
    const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    postsLast24h = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM social_publish_queue
           WHERE account_id = ? AND status = 'PUBLISHED' AND dry_run = 0 AND published_at >= ?`
        )
        .get(row.id, since24h) as { c: number }
    ).c;
    queuedCount = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM social_publish_queue
           WHERE account_id = ? AND status = 'SCHEDULED'`
        )
        .get(row.id) as { c: number }
    ).c;
    const lp = db
      .prepare(
        `SELECT published_at, remote_url FROM social_publish_queue
         WHERE account_id = ? AND status = 'PUBLISHED' AND dry_run = 0
         ORDER BY published_at DESC LIMIT 1`
      )
      .get(row.id) as { published_at: string | null; remote_url: string | null } | undefined;
    lastPublishedAt = lp?.published_at ?? null;
    lastPublishedUrl = lp?.remote_url ?? null;
  }

  const configured = Boolean(row.encrypted_credentials && row.encrypted_credentials !== '{}');
  const policyPaused = Boolean(row.policy_paused);
  const warmupEnabled = row.warmup_enabled === undefined || row.warmup_enabled === null ? true : Boolean(row.warmup_enabled);
  const warmup = computeEffectiveDailyCap({
    dailyCap: row.daily_cap,
    warmupEnabled,
    warmupStartedAt: row.warmup_started_at ?? null,
    createdAt: row.created_at ?? null,
  });
  const tokenStatus = computeTokenExpiryStatus(row.token_expires_at);
  const rateLimitUsagePct = Math.max(0, Math.min(100, Number(row.rate_limit_usage_pct || 0)));

  let healthStatus: SocialAccountProfileView['healthStatus'] = 'healthy';
  if (!configured) healthStatus = 'unconfigured';
  else if (row.is_paused_by_health || policyPaused) healthStatus = 'paused';
  else if (
    row.consecutive_failures > 0 ||
    row.last_error ||
    rateLimitUsagePct >= 75 ||
    tokenStatus.tokenAlertLevel === 'expired' ||
    tokenStatus.tokenAlertLevel === 'critical_2d' ||
    tokenStatus.tokenAlertLevel === 'warn_7d'
  ) {
    healthStatus = 'warning';
  }

  return {
    id: row.id,
    profileKey: row.profile_key,
    platform: row.platform,
    accountLabel: row.account_label,
    handle: row.handle,
    languageScope: row.language_scope,
    contentTypes: safeParseStringArray(row.content_types_json, ['panchang', 'rashifal', 'numerology', 'knowledge']) as AccountContentType[],
    allowedFormats: safeParseStringArray(row.allowed_formats_json, ['video', 'carousel', 'image']) as AccountMediaFormat[],
    configured,
    maskedHint: row.masked_hint,
    dailyCap: row.daily_cap,
    minIntervalMinutes: row.min_interval_minutes,
    windowStartIst: row.window_start_ist,
    windowEndIst: row.window_end_ist,
    jitterMinutes: row.jitter_minutes,
    defaultFormat: row.default_format,
    isEnabled: Boolean(row.is_enabled),
    isPausedByHealth: Boolean(row.is_paused_by_health),
    consecutiveFailures: row.consecutive_failures,
    tosComplianceAck: Boolean(row.tos_compliance_ack),
    tokenExpiresAt: row.token_expires_at,
    lastVerifiedAt: row.last_verified_at,
    lastError: row.last_error,
    postsLast24h,
    queuedCount,
    healthStatus,
    gcpProjectId: row.gcp_project_id || 'default',
    warmupEnabled,
    warmupStartedAt: row.warmup_started_at ?? null,
    warmupStage: warmup.warmupStage,
    accountAgeDays: warmup.accountAgeDays,
    effectiveDailyCap: warmup.effectiveDailyCap,
    accountNiche: row.account_niche || '',
    watermarkLabel: row.watermark_label || '',
    restDays: safeParseStringArray(row.rest_days_json, []),
    hashtagPack: safeParseStringArray(row.hashtag_pack_json, []),
    ctaVariant: row.cta_variant || '',
    policyPaused,
    rateLimitUsagePct,
    rateLimitResetAt: row.rate_limit_reset_at ?? null,
    tokenDaysLeft: tokenStatus.tokenDaysLeft,
    tokenAlertLevel: tokenStatus.tokenAlertLevel,
    lastPublishedAt,
    lastPublishedUrl,
    createdAt: row.created_at ?? null,
  };
}

export function listSocialProfiles(db: Database.Database): SocialAccountProfileView[] {
  const rows = db.prepare(`SELECT * FROM social_account_profiles ORDER BY platform ASC, id ASC`).all() as RawSocialProfileRow[];
  if (rows.length === 0) return [];
  // Zero N+1: 3 batched GROUP BY queries for the entire fleet
  const counts = loadBatchedProfileCounts(db);
  return rows.map((r) => rowToProfileView(db, r, counts));
}

export function getFleetHealthMatrix(db: Database.Database) {
  const profiles = listSocialProfiles(db);
  const ytQuota = getYouTubeDailyQuotaStatus(db);
  return {
    profiles,
    youtubeQuota: ytQuota,
    summary: {
      totalAccounts: profiles.length,
      healthy: profiles.filter((p) => p.healthStatus === 'healthy').length,
      warning: profiles.filter((p) => p.healthStatus === 'warning').length,
      paused: profiles.filter((p) => p.healthStatus === 'paused').length,
      unconfigured: profiles.filter((p) => p.healthStatus === 'unconfigured').length,
      policyLocked: profiles.filter((p) => p.policyPaused).length,
      expiringTokens: profiles.filter(
        (p) =>
          p.tokenAlertLevel === 'expired' ||
          p.tokenAlertLevel === 'critical_2d' ||
          p.tokenAlertLevel === 'warn_7d'
      ).length,
      inWarmup: profiles.filter((p) => p.warmupStage === 'day_1_7' || p.warmupStage === 'day_8_14').length,
    },
  };
}

export function upsertSocialProfile(
  db: Database.Database,
  params: {
    id?: number;
    platform: SocialPlatform;
    accountLabel: string;
    handle?: string;
    languageScope: AccountLanguageScope;
    contentTypes: AccountContentType[];
    allowedFormats: AccountMediaFormat[];
    credentials?: Record<string, string>;
    dailyCap: number;
    minIntervalMinutes: number;
    windowStartIst?: string;
    windowEndIst?: string;
    jitterMinutes?: number;
    defaultFormat?: 'vertical' | 'landscape' | 'square';
    isEnabled?: boolean;
    tosComplianceAck?: boolean;
    tokenExpiresAt?: string | null;
    gcpProjectId?: string;
    warmupEnabled?: boolean;
    accountNiche?: string;
    watermarkLabel?: string;
    restDays?: string[];
    hashtagPack?: string[];
    ctaVariant?: string;
  }
): SocialAccountProfileView {
  const policy = PLATFORM_POLICIES[params.platform];
  const safeCap = Math.max(1, Math.min(policy.dailyCapMax, Math.round(params.dailyCap)));
  const safeInterval = Math.max(policy.minIntervalFloorMinutes, Math.min(720, Math.round(params.minIntervalMinutes)));
  const safeJitter = Math.max(0, Math.min(20, Math.round(params.jitterMinutes ?? 8)));
  const contentTypesJson = JSON.stringify(params.contentTypes.length ? params.contentTypes : ['panchang', 'rashifal']);
  const allowedFormatsJson = JSON.stringify(params.allowedFormats.length ? params.allowedFormats : ['image', 'carousel']);
  const safeGcpProject = (params.gcpProjectId || 'default').trim().slice(0, 64) || 'default';
  const safeWarmup = params.warmupEnabled === false ? 0 : 1;
  const safeNiche = (params.accountNiche || '').trim().slice(0, 120);
  const safeWatermark = (params.watermarkLabel || '').trim().slice(0, 48);
  const safeRestDaysJson = JSON.stringify((params.restDays || []).map((d) => d.trim().toLowerCase()).filter(Boolean));
  const safeHashtagPackJson = JSON.stringify((params.hashtagPack || []).map((t) => t.trim()).filter(Boolean).slice(0, 15));
  const safeCtaVariant = (params.ctaVariant || '').trim().slice(0, 200);

  if (params.id) {
    const existing = db.prepare(`SELECT * FROM social_account_profiles WHERE id = ?`).get(params.id) as
      | { encrypted_credentials: string; masked_hint: string }
      | undefined;
    if (!existing) throw new Error('Account profile not found.');
    let enc = existing.encrypted_credentials;
    let hint = existing.masked_hint;

    if (params.credentials && Object.values(params.credentials).some((v) => v && v.trim().length > 0)) {
      const merged: Record<string, string> = {};
      if (enc && enc !== '{}') {
        try {
          Object.assign(merged, decryptCredentialPayload(enc));
        } catch {
          // ignore stale payload
        }
      }
      for (const [k, v] of Object.entries(params.credentials)) {
        if (typeof v === 'string' && v.trim().length > 0) merged[k] = v.trim();
      }
      enc = encryptCredentialPayload(merged);
      const sample = merged.refreshToken || merged.pageAccessToken || merged.accessToken || Object.values(merged)[0] || '';
      hint = maskSecretValue(sample);
    }

    db.prepare(
      `UPDATE social_account_profiles SET
         platform = ?, account_label = ?, handle = ?, language_scope = ?,
         content_types_json = ?, allowed_formats_json = ?,
         encrypted_credentials = ?, masked_hint = ?,
         daily_cap = ?, min_interval_minutes = ?,
         window_start_ist = ?, window_end_ist = ?, jitter_minutes = ?,
         default_format = ?, is_enabled = ?, tos_compliance_ack = ?,
         token_expires_at = ?, gcp_project_id = ?, warmup_enabled = ?,
         account_niche = ?, watermark_label = ?, rest_days_json = ?,
         hashtag_pack_json = ?, cta_variant = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      params.platform,
      params.accountLabel.trim(),
      (params.handle || '').trim(),
      params.languageScope,
      contentTypesJson,
      allowedFormatsJson,
      enc,
      hint,
      safeCap,
      safeInterval,
      params.windowStartIst || '06:00',
      params.windowEndIst || '20:00',
      safeJitter,
      params.defaultFormat || 'vertical',
      params.isEnabled ? 1 : 0,
      params.tosComplianceAck === false ? 0 : 1,
      params.tokenExpiresAt || null,
      safeGcpProject,
      safeWarmup,
      safeNiche,
      safeWatermark,
      safeRestDaysJson,
      safeHashtagPackJson,
      safeCtaVariant,
      params.id
    );
    const updated = db.prepare(`SELECT * FROM social_account_profiles WHERE id = ?`).get(params.id) as RawSocialProfileRow;
    return rowToProfileView(db, updated);
  }

  let enc = '{}';
  let hint = '';
  if (params.credentials && Object.values(params.credentials).some((v) => v && v.trim().length > 0)) {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.credentials)) {
      if (typeof v === 'string' && v.trim().length > 0) cleaned[k] = v.trim();
    }
    enc = encryptCredentialPayload(cleaned);
    const sample = cleaned.refreshToken || cleaned.pageAccessToken || cleaned.accessToken || Object.values(cleaned)[0] || '';
    hint = maskSecretValue(sample);
  }

  const profileKey = `${params.platform}_${params.languageScope}_${crypto.randomBytes(4).toString('hex')}`;
  const info = db
    .prepare(
      `INSERT INTO social_account_profiles (
         profile_key, platform, account_label, handle, language_scope,
         content_types_json, allowed_formats_json,
         encrypted_credentials, masked_hint,
         daily_cap, min_interval_minutes, window_start_ist, window_end_ist, jitter_minutes,
         default_format, is_enabled, tos_compliance_ack, token_expires_at,
         gcp_project_id, warmup_enabled, warmup_started_at, account_niche,
         watermark_label, rest_days_json, hashtag_pack_json, cta_variant
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), ?, ?, ?, ?, ?)`
    )
    .run(
      profileKey,
      params.platform,
      params.accountLabel.trim(),
      (params.handle || '').trim(),
      params.languageScope,
      contentTypesJson,
      allowedFormatsJson,
      enc,
      hint,
      safeCap,
      safeInterval,
      params.windowStartIst || '06:00',
      params.windowEndIst || '20:00',
      safeJitter,
      params.defaultFormat || 'vertical',
      params.isEnabled ? 1 : 0,
      params.tosComplianceAck === false ? 0 : 1,
      params.tokenExpiresAt || null,
      safeGcpProject,
      safeWarmup,
      safeNiche,
      safeWatermark,
      safeRestDaysJson,
      safeHashtagPackJson,
      safeCtaVariant
    );

  logAutomationEvent(db, {
    level: 'info',
    category: 'account_profile',
    accountId: Number(info.lastInsertRowid),
    platform: params.platform,
    message: `Created account profile: ${params.accountLabel} (${params.languageScope})`,
  });

  const created = db.prepare(`SELECT * FROM social_account_profiles WHERE id = ?`).get(info.lastInsertRowid) as RawSocialProfileRow;
  return rowToProfileView(db, created);
}

export function deleteSocialProfile(db: Database.Database, id: number): void {
  db.prepare(`UPDATE social_publish_queue SET status = 'CANCELLED' WHERE account_id = ? AND status = 'SCHEDULED'`).run(id);
  db.prepare(`DELETE FROM social_account_profiles WHERE id = ?`).run(id);
  logAutomationEvent(db, {
    level: 'info',
    category: 'account_profile',
    accountId: id,
    message: `Deleted social account profile #${id} and cancelled pending jobs.`,
  });
}

export function resetSocialProfileHealth(db: Database.Database, id: number): void {
  db.prepare(
    `UPDATE social_account_profiles
     SET is_paused_by_health = 0, consecutive_failures = 0, last_error = NULL, updated_at = datetime('now')
     WHERE id = ?`
  ).run(id);
  logAutomationEvent(db, {
    level: 'info',
    category: 'account_health',
    accountId: id,
    message: `Manually cleared health pause & reset error counter for account #${id}.`,
  });
}

export function clearSocialProfilePolicyLock(db: Database.Database, id: number): void {
  db.prepare(
    `UPDATE social_account_profiles
     SET policy_paused = 0, is_paused_by_health = 0, consecutive_failures = 0, last_error = NULL, updated_at = datetime('now')
     WHERE id = ?`
  ).run(id);
  logAutomationEvent(db, {
    level: 'info',
    category: 'policy_review',
    accountId: id,
    message: `Admin cleared policy review lock for account #${id}.`,
  });
}

function getProfileCredentials(db: Database.Database, accountId: number): {
  profile: Parameters<typeof rowToProfileView>[1];
  creds: Record<string, string> | null;
} {
  const profile = db.prepare(`SELECT * FROM social_account_profiles WHERE id = ?`).get(accountId) as
    | Parameters<typeof rowToProfileView>[1]
    | undefined;
  if (!profile) throw new Error(`Account profile #${accountId} not found.`);
  if (!profile.encrypted_credentials || profile.encrypted_credentials === '{}') {
    return { profile, creds: null };
  }
  try {
    return { profile, creds: decryptCredentialPayload(profile.encrypted_credentials) };
  } catch {
    return { profile, creds: null };
  }
}

export async function verifySocialProfileConnection(
  db: Database.Database,
  accountId: number
): Promise<{ ok: boolean; details: string; handle?: string }> {
  const { profile, creds } = getProfileCredentials(db, accountId);
  if (!creds) return { ok: false, details: 'No credentials stored for this account profile.' };

  try {
    if (profile.platform === 'youtube') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: creds.clientId || '',
          client_secret: creds.clientSecret || '',
          refresh_token: creds.refreshToken || '',
          grant_type: 'refresh_token',
        }),
      });
      const tokenJson = (await tokenRes.json()) as { access_token?: string; error_description?: string };
      if (!tokenRes.ok || !tokenJson.access_token) throw new Error(tokenJson.error_description || 'Google OAuth refresh rejected.');
      const chanRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const chanJson = (await chanRes.json()) as { items?: Array<{ snippet?: { title?: string } }>; error?: { message?: string } };
      if (!chanRes.ok || !chanJson.items?.length) throw new Error(chanJson.error?.message || 'Unable to read channel info.');
      const title = chanJson.items[0].snippet?.title || profile.account_label;
      db.prepare(`UPDATE social_account_profiles SET handle = ?, last_verified_at = datetime('now'), last_error = NULL, consecutive_failures = 0, is_paused_by_health = 0 WHERE id = ?`).run(title, accountId);
      return { ok: true, handle: title, details: `Verified YouTube channel: ${title}` };
    }

    if (profile.platform === 'instagram') {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(creds.igUserId || '')}?fields=id,username&access_token=${encodeURIComponent(creds.accessToken || creds.pageAccessToken || '')}`
      );
      const data = (await res.json()) as { id?: string; username?: string; error?: { message?: string } };
      if (!res.ok || !data.id) throw new Error(data.error?.message || 'Instagram Business verification failed.');
      const handle = data.username ? `@${data.username}` : data.id;
      db.prepare(`UPDATE social_account_profiles SET handle = ?, last_verified_at = datetime('now'), last_error = NULL, consecutive_failures = 0, is_paused_by_health = 0 WHERE id = ?`).run(handle, accountId);
      return { ok: true, handle, details: `Verified Instagram account: ${handle}` };
    }

    if (profile.platform === 'facebook') {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(creds.pageId || '')}?fields=id,name&access_token=${encodeURIComponent(creds.pageAccessToken || '')}`
      );
      const data = (await res.json()) as { id?: string; name?: string; error?: { message?: string } };
      if (!res.ok || !data.id) throw new Error(data.error?.message || 'Facebook Page verification failed.');
      const handle = data.name || data.id;
      db.prepare(`UPDATE social_account_profiles SET handle = ?, last_verified_at = datetime('now'), last_error = NULL, consecutive_failures = 0, is_paused_by_health = 0 WHERE id = ?`).run(handle, accountId);
      return { ok: true, handle, details: `Verified Facebook Page: ${handle}` };
    }

    const url = 'https://api.twitter.com/2/users/me';
    const res = await fetch(url, {
      headers: {
        Authorization: buildOAuth1Header({
          method: 'GET',
          url,
          apiKey: creds.apiKey || '',
          apiSecret: creds.apiSecret || '',
          accessToken: creds.accessToken || '',
          accessTokenSecret: creds.accessTokenSecret || '',
        }),
      },
    });
    const data = (await res.json()) as { data?: { username?: string }; detail?: string };
    if (!res.ok || !data.data?.username) throw new Error(data.detail || 'X account verification failed.');
    const handle = `@${data.data.username}`;
    db.prepare(`UPDATE social_account_profiles SET handle = ?, last_verified_at = datetime('now'), last_error = NULL, consecutive_failures = 0, is_paused_by_health = 0 WHERE id = ?`).run(handle, accountId);
    return { ok: true, handle, details: `Verified X account: ${handle}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    db.prepare(`UPDATE social_account_profiles SET last_error = ? WHERE id = ?`).run(msg, accountId);
    return { ok: false, details: msg };
  }
}

// ---------------- YOUTUBE QUOTA TRACKER (PER GCP PROJECT) ----------------
export interface YouTubeProjectQuotaItem {
  gcpProjectId: string;
  unitsUsed: number;
  uploadsCount: number;
  dailyLimit: number;
  remainingUploads: number;
  channelCount: number;
}

export function getYouTubeDailyQuotaStatus(
  db: Database.Database,
  gcpProjectId?: string
): {
  dateUtc: string;
  gcpProjectId: string;
  unitsUsed: number;
  uploadsCount: number;
  dailyLimit: number;
  remainingUploads: number;
  byProject: YouTubeProjectQuotaItem[];
} {
  const dateUtc = new Date().toISOString().slice(0, 10);
  const auto = getAutopilotConfig(db);
  const limit = Math.max(1600, auto.youtubeDailyQuotaLimit || 10000);

  const projectCounts = db
    .prepare(
      `SELECT COALESCE(NULLIF(gcp_project_id, ''), 'default') AS gcp_project_id, COUNT(*) AS cnt
       FROM social_account_profiles
       WHERE platform = 'youtube'
       GROUP BY COALESCE(NULLIF(gcp_project_id, ''), 'default')`
    )
    .all() as Array<{ gcp_project_id: string; cnt: number }>;

  const usageRows = db
    .prepare(
      `SELECT COALESCE(NULLIF(gcp_project_id, ''), 'default') AS gcp_project_id,
              COALESCE(SUM(units_used), 0) AS units,
              COALESCE(SUM(uploads_count), 0) AS uploads
       FROM youtube_quota_usage
       WHERE date_utc = ?
       GROUP BY COALESCE(NULLIF(gcp_project_id, ''), 'default')`
    )
    .all(dateUtc) as Array<{ gcp_project_id: string; units: number; uploads: number }>;

  const projectSet = new Set<string>(['default']);
  const countMap = new Map<string, number>();
  const usageMap = new Map<string, { units: number; uploads: number }>();

  for (const r of projectCounts) {
    projectSet.add(r.gcp_project_id);
    countMap.set(r.gcp_project_id, r.cnt);
  }
  for (const r of usageRows) {
    projectSet.add(r.gcp_project_id);
    usageMap.set(r.gcp_project_id, { units: r.units, uploads: r.uploads });
  }
  if (gcpProjectId) projectSet.add(gcpProjectId);

  const byProject: YouTubeProjectQuotaItem[] = Array.from(projectSet)
    .sort()
    .map((proj) => {
      const u = usageMap.get(proj) || { units: 0, uploads: 0 };
      return {
        gcpProjectId: proj,
        unitsUsed: u.units,
        uploadsCount: u.uploads,
        dailyLimit: limit,
        remainingUploads: Math.max(0, Math.floor((limit - u.units) / 1600)),
        channelCount: countMap.get(proj) || 0,
      };
    });

  const targetProj = (gcpProjectId || 'default').trim() || 'default';
  const target = byProject.find((p) => p.gcpProjectId === targetProj) || {
    gcpProjectId: targetProj,
    unitsUsed: 0,
    uploadsCount: 0,
    dailyLimit: limit,
    remainingUploads: Math.floor(limit / 1600),
    channelCount: 0,
  };

  return {
    dateUtc,
    gcpProjectId: target.gcpProjectId,
    unitsUsed: target.unitsUsed,
    uploadsCount: target.uploadsCount,
    dailyLimit: limit,
    remainingUploads: target.remainingUploads,
    byProject,
  };
}

function recordYouTubeQuotaUpload(db: Database.Database, accountId: number, gcpProjectId = 'default'): void {
  const dateUtc = new Date().toISOString().slice(0, 10);
  const safeProj = (gcpProjectId || 'default').trim() || 'default';
  db.prepare(
    `INSERT INTO youtube_quota_usage (date_utc, account_id, gcp_project_id, units_used, uploads_count)
     VALUES (?, ?, ?, 1600, 1)
     ON CONFLICT(date_utc, account_id) DO UPDATE SET
       gcp_project_id = excluded.gcp_project_id,
       units_used = units_used + 1600,
       uploads_count = uploads_count + 1`
  ).run(dateUtc, accountId, safeProj);
}

// ---------------- OFFICIAL MULTI-MEDIA API PUBLISHERS ----------------
function buildPublicAssetUrl(deckKey: string, slideIndex: number): string {
  const relKey = `${deckKey}/${slideIndex}`;
  const exp = Math.floor(Date.now() / 1000) + 1800;
  const sig = signPublicAssetToken(relKey, exp);
  return `${config.appUrl}/api/v1/public-media/carousel/${encodeURIComponent(deckKey)}/${slideIndex}?exp=${exp}&sig=${sig}`;
}

export async function publishMediaToAccount(
  db: Database.Database,
  params: {
    accountId: number;
    jobId: string;
    mediaType: AccountMediaFormat;
    title: string;
    caption: string;
    hashtags: string;
    mediaPaths: string[];
    format: string;
    deckKey?: string;
  }
): Promise<{ remotePostId: string; remoteUrl: string }> {
  const { profile, creds } = getProfileCredentials(db, params.accountId);
  if (!creds) throw new Error(`Credentials missing for account ${profile.account_label}.`);

  const formatted = formatCompliantPostCopy({
    platform: profile.platform,
    caption: params.caption,
    hashtags: params.hashtags,
  });

  if (profile.platform !== 'instagram') {
    if (!params.mediaPaths.length || !params.mediaPaths[0] || !fs.existsSync(params.mediaPaths[0])) {
      throw new Error(`Media file missing for job ${params.jobId} (${params.mediaType}).`);
    }
  }

  const captureMetaUsage = (res: Response) => {
    const parsed = parseMetaRateLimitHeaders(res.headers);
    if (parsed.maxUsagePct > 0) {
      db.prepare(`UPDATE social_account_profiles SET rate_limit_usage_pct = ?, updated_at = datetime('now') WHERE id = ?`).run(
        parsed.maxUsagePct,
        params.accountId
      );
    }
  };

  if (profile.platform === 'instagram') {
    const appUrl = config.appUrl;
    if (!appUrl || !appUrl.startsWith('https://') || appUrl.includes('localhost') || appUrl.includes('127.0.0.1')) {
      throw new Error('Instagram Graph API requires a public HTTPS APP_URL so Meta servers can pull media.');
    }
    const igId = creds.igUserId || '';
    const token = creds.accessToken || creds.pageAccessToken || '';

    if (params.mediaType === 'video') {
      const exp = Math.floor(Date.now() / 1000) + 1800;
      const sig = signPublicMediaToken(params.jobId, exp);
      const videoUrl = `${appUrl}/api/v1/public-media/${encodeURIComponent(params.jobId)}?exp=${exp}&sig=${sig}`;
      const createRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          media_type: 'REELS',
          video_url: videoUrl,
          caption: formatted.text,
          share_to_feed: 'true',
          access_token: token,
        }),
      });
      const createJson = (await createRes.json()) as { id?: string; error?: { message?: string } };
      if (!createRes.ok || !createJson.id) throw new Error(createJson.error?.message || 'IG Reels container failed.');
      await pollIgContainerReady(createJson.id, token);
      const pubRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: createJson.id, access_token: token }),
      });
      const pubJson = (await pubRes.json()) as { id?: string; error?: { message?: string } };
      captureMetaUsage(pubRes);
      if (!pubRes.ok || !pubJson.id) throw new Error(pubJson.error?.message || 'IG Reels publish failed.');
      return { remotePostId: pubJson.id, remoteUrl: `https://www.instagram.com/reel/${pubJson.id}/` };
    }

    if (params.mediaType === 'image') {
      const imageUrl = buildPublicAssetUrl(params.deckKey || params.jobId, 1);
      const createRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ image_url: imageUrl, caption: formatted.text, access_token: token }),
      });
      const createJson = (await createRes.json()) as { id?: string; error?: { message?: string } };
      if (!createRes.ok || !createJson.id) throw new Error(createJson.error?.message || 'IG Image container failed.');
      const pubRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media_publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ creation_id: createJson.id, access_token: token }),
      });
      const pubJson = (await pubRes.json()) as { id?: string; error?: { message?: string } };
      captureMetaUsage(pubRes);
      if (!pubRes.ok || !pubJson.id) throw new Error(pubJson.error?.message || 'IG Image publish failed.');
      return { remotePostId: pubJson.id, remoteUrl: `https://www.instagram.com/p/${pubJson.id}/` };
    }

    // IG Carousel (2–10 PNG slides)
    const slideCount = Math.min(10, params.mediaPaths.length);
    const childIds: string[] = [];
    for (let i = 1; i <= slideCount; i++) {
      const imageUrl = buildPublicAssetUrl(params.deckKey || params.jobId, i);
      const childRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ image_url: imageUrl, is_carousel_item: 'true', access_token: token }),
      });
      const childJson = (await childRes.json()) as { id?: string; error?: { message?: string } };
      if (!childRes.ok || !childJson.id) throw new Error(childJson.error?.message || `IG carousel slide ${i} failed.`);
      childIds.push(childJson.id);
    }
    const parentRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        media_type: 'CAROUSEL',
        children: childIds.join(','),
        caption: formatted.text,
        access_token: token,
      }),
    });
    const parentJson = (await parentRes.json()) as { id?: string; error?: { message?: string } };
    if (!parentRes.ok || !parentJson.id) throw new Error(parentJson.error?.message || 'IG carousel container failed.');
    await pollIgContainerReady(parentJson.id, token);
    const pubRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: parentJson.id, access_token: token }),
    });
    const pubJson = (await pubRes.json()) as { id?: string; error?: { message?: string } };
    captureMetaUsage(pubRes);
    if (!pubRes.ok || !pubJson.id) throw new Error(pubJson.error?.message || 'IG carousel publish failed.');
    return { remotePostId: pubJson.id, remoteUrl: `https://www.instagram.com/p/${pubJson.id}/` };
  }

  if (profile.platform === 'facebook') {
    const pageId = creds.pageId || '';
    const token = creds.pageAccessToken || '';

    if (params.mediaType === 'video') {
      const mp4 = fs.readFileSync(params.mediaPaths[0]);
      const fd = new FormData();
      fd.append('access_token', token);
      fd.append('title', params.title.slice(0, 120));
      fd.append('description', formatted.text);
      fd.append('source', new Blob([mp4], { type: 'video/mp4' }), `${params.jobId}.mp4`);
      const res = await fetch(`https://graph-video.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`, { method: 'POST', body: fd });
      const json = (await res.json()) as { id?: string; error?: { message?: string } };
      captureMetaUsage(res);
      if (!res.ok || !json.id) throw new Error(json.error?.message || 'FB Page video upload failed.');
      return { remotePostId: json.id, remoteUrl: `https://www.facebook.com/${pageId}/videos/${json.id}` };
    }

    if (params.mediaType === 'image') {
      const png = fs.readFileSync(params.mediaPaths[0]);
      const fd = new FormData();
      fd.append('access_token', token);
      fd.append('caption', formatted.text);
      fd.append('source', new Blob([png], { type: 'image/png' }), `${params.jobId}.png`);
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`, { method: 'POST', body: fd });
      const json = (await res.json()) as { id?: string; post_id?: string; error?: { message?: string } };
      captureMetaUsage(res);
      if (!res.ok || !json.id) throw new Error(json.error?.message || 'FB Page photo upload failed.');
      return { remotePostId: json.post_id || json.id, remoteUrl: `https://www.facebook.com/${json.post_id || json.id}` };
    }

    // FB Multi-photo post (unpublished photos -> attached_media feed post)
    const attachedIds: string[] = [];
    for (const filePath of params.mediaPaths.slice(0, 10)) {
      const png = fs.readFileSync(filePath);
      const fd = new FormData();
      fd.append('access_token', token);
      fd.append('published', 'false');
      fd.append('source', new Blob([png], { type: 'image/png' }), 'slide.png');
      const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`, { method: 'POST', body: fd });
      const json = (await res.json()) as { id?: string; error?: { message?: string } };
      if (!res.ok || !json.id) throw new Error(json.error?.message || 'FB unpublished photo upload failed.');
      attachedIds.push(json.id);
    }
    const body = new URLSearchParams({ access_token: token, message: formatted.text });
    attachedIds.forEach((id, idx) => body.append(`attached_media[${idx}]`, JSON.stringify({ media_fbid: id })));
    const feedRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const feedJson = (await feedRes.json()) as { id?: string; error?: { message?: string } };
    captureMetaUsage(feedRes);
    if (!feedRes.ok || !feedJson.id) throw new Error(feedJson.error?.message || 'FB multi-photo feed post failed.');
    return { remotePostId: feedJson.id, remoteUrl: `https://www.facebook.com/${feedJson.id}` };
  }

  if (profile.platform === 'youtube') {
    if (params.mediaType !== 'video') {
      throw new Error('YouTube Data API v3 supports video uploads only (not carousels/images).');
    }
    const projId = profile.gcp_project_id || 'default';
    const quota = getYouTubeDailyQuotaStatus(db, projId);
    if (quota.remainingUploads < 1) {
      throw new Error(`YouTube daily project quota reached for "${projId}" (${quota.unitsUsed}/${quota.dailyLimit} units).`);
    }
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: creds.clientId || '',
        client_secret: creds.clientSecret || '',
        refresh_token: creds.refreshToken || '',
        grant_type: 'refresh_token',
      }),
    });
    const tokenJson = (await tokenRes.json()) as { access_token?: string; error_description?: string };
    if (!tokenRes.ok || !tokenJson.access_token) throw new Error(tokenJson.error_description || 'YouTube OAuth refresh failed.');
    const mp4 = fs.readFileSync(params.mediaPaths[0]);
    const ytTitle = (params.format === 'vertical' && !params.title.includes('#Shorts') ? `${params.title} #Shorts` : params.title).slice(0, 100);
    const initRes = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(mp4.length),
        'X-Upload-Content-Type': 'video/mp4',
      },
      body: JSON.stringify({
        snippet: {
          title: ytTitle,
          description: formatted.text,
          tags: formatted.hashtagsUsed.map((t) => t.replace(/^#/, '')),
          categoryId: '22',
        },
        status: {
          privacyStatus: creds.privacyStatus === 'unlisted' || creds.privacyStatus === 'private' ? creds.privacyStatus : 'public',
          selfDeclaredMadeForKids: false,
        },
      }),
    });
    const uploadUrl = initRes.headers.get('location');
    if (!initRes.ok || !uploadUrl) throw new Error('YouTube resumable upload initialization failed.');
    const upRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(mp4.length) },
      body: mp4,
    });
    const upJson = (await upRes.json()) as { id?: string; error?: { message?: string } };
    if (!upRes.ok || !upJson.id) throw new Error(upJson.error?.message || 'YouTube MP4 upload failed.');
    recordYouTubeQuotaUpload(db, params.accountId, profile.gcp_project_id || 'default');
    return {
      remotePostId: upJson.id,
      remoteUrl: params.format === 'vertical' ? `https://www.youtube.com/shorts/${upJson.id}` : `https://www.youtube.com/watch?v=${upJson.id}`,
    };
  }

  // X / Twitter (supports 1 MP4 OR up to 4 PNG images per tweet)
  const uploadUrl = 'https://upload.twitter.com/1.1/media/upload.json';
  const mediaIds: string[] = [];

  if (params.mediaType === 'video') {
    const mp4 = fs.readFileSync(params.mediaPaths[0]);
    const initParams = { command: 'INIT', total_bytes: String(mp4.length), media_type: 'video/mp4', media_category: 'tweet_video' };
    const initRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: buildOAuth1Header({
          method: 'POST',
          url: uploadUrl,
          apiKey: creds.apiKey || '',
          apiSecret: creds.apiSecret || '',
          accessToken: creds.accessToken || '',
          accessTokenSecret: creds.accessTokenSecret || '',
          extraParams: initParams,
        }),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(initParams),
    });
    const initJson = (await initRes.json()) as { media_id_string?: string };
    if (!initRes.ok || !initJson.media_id_string) throw new Error('X video INIT failed.');
    const mediaId = initJson.media_id_string;
    const chunkSize = 2 * 1024 * 1024;
    let seg = 0;
    for (let off = 0; off < mp4.length; off += chunkSize) {
      const fd = new FormData();
      fd.append('command', 'APPEND');
      fd.append('media_id', mediaId);
      fd.append('segment_index', String(seg++));
      fd.append('media', new Blob([mp4.subarray(off, off + chunkSize)], { type: 'video/mp4' }), 'video.mp4');
      const appRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: buildOAuth1Header({
            method: 'POST',
            url: uploadUrl,
            apiKey: creds.apiKey || '',
            apiSecret: creds.apiSecret || '',
            accessToken: creds.accessToken || '',
            accessTokenSecret: creds.accessTokenSecret || '',
          }),
        },
        body: fd,
      });
      if (!appRes.ok) throw new Error(`X video APPEND failed (${appRes.status}).`);
    }
    const finParams = { command: 'FINALIZE', media_id: mediaId };
    const finRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: buildOAuth1Header({
          method: 'POST',
          url: uploadUrl,
          apiKey: creds.apiKey || '',
          apiSecret: creds.apiSecret || '',
          accessToken: creds.accessToken || '',
          accessTokenSecret: creds.accessTokenSecret || '',
          extraParams: finParams,
        }),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams(finParams),
    });
    const finJson = (await finRes.json().catch(() => ({}))) as {
      processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } };
    };
    if (!finRes.ok) {
      throw new Error(`X video FINALIZE failed (${finRes.status}).`);
    }
    // Poll X transcoding STATUS before posting the tweet so larger MP4s do not fail mid-processing
    let procInfo = finJson.processing_info;
    let pollCount = 0;
    while (procInfo && (procInfo.state === 'pending' || procInfo.state === 'in_progress')) {
      if (++pollCount > 20) {
        throw new Error('X video processing timed out after 20 status checks.');
      }
      const waitSec = Math.max(2, Math.min(15, procInfo.check_after_secs || 3));
      await new Promise((resolve) => setTimeout(resolve, waitSec * 1000));
      const statusParams = { command: 'STATUS', media_id: mediaId };
      const statusUrl = `${uploadUrl}?${new URLSearchParams(statusParams).toString()}`;
      const statusRes = await fetch(statusUrl, {
        method: 'GET',
        headers: {
          Authorization: buildOAuth1Header({
            method: 'GET',
            url: uploadUrl,
            apiKey: creds.apiKey || '',
            apiSecret: creds.apiSecret || '',
            accessToken: creds.accessToken || '',
            accessTokenSecret: creds.accessTokenSecret || '',
            extraParams: statusParams,
          }),
        },
      });
      const statusJson = (await statusRes.json().catch(() => ({}))) as {
        processing_info?: { state?: string; check_after_secs?: number; error?: { message?: string } };
      };
      if (!statusRes.ok) {
        throw new Error(`X video STATUS check failed (${statusRes.status}).`);
      }
      procInfo = statusJson.processing_info;
      if (procInfo?.state === 'failed') {
        throw new Error(procInfo.error?.message || 'X video transcoding failed.');
      }
    }
    mediaIds.push(mediaId);
  } else {
    for (const imgPath of params.mediaPaths.slice(0, 4)) {
      const png = fs.readFileSync(imgPath);
      const fd = new FormData();
      fd.append('media', new Blob([png], { type: 'image/png' }), 'slide.png');
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: buildOAuth1Header({
            method: 'POST',
            url: uploadUrl,
            apiKey: creds.apiKey || '',
            apiSecret: creds.apiSecret || '',
            accessToken: creds.accessToken || '',
            accessTokenSecret: creds.accessTokenSecret || '',
          }),
        },
        body: fd,
      });
      const json = (await res.json()) as { media_id_string?: string };
      if (!res.ok || !json.media_id_string) throw new Error('X image upload failed.');
      mediaIds.push(json.media_id_string);
    }
  }

  const tweetUrl = 'https://api.twitter.com/2/tweets';
  const tweetRes = await fetch(tweetUrl, {
    method: 'POST',
    headers: {
      Authorization: buildOAuth1Header({
        method: 'POST',
        url: tweetUrl,
        apiKey: creds.apiKey || '',
        apiSecret: creds.apiSecret || '',
        accessToken: creds.accessToken || '',
        accessTokenSecret: creds.accessTokenSecret || '',
      }),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ text: formatted.text, media: { media_ids: mediaIds } }),
  });
  const tweetJson = (await tweetRes.json()) as { data?: { id?: string }; detail?: string };
  if (!tweetRes.ok || !tweetJson.data?.id) throw new Error(tweetJson.detail || 'X v2 tweet failed.');
  return { remotePostId: tweetJson.data.id, remoteUrl: `https://x.com/i/web/status/${tweetJson.data.id}` };
}

async function pollIgContainerReady(creationId: string, token: string): Promise<void> {
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(creationId)}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    );
    const json = (await res.json()) as { status_code?: string; status?: string };
    if (json.status_code === 'FINISHED') return;
    if (json.status_code === 'ERROR') throw new Error(`IG container error: ${json.status || 'ERROR'}`);
  }
  throw new Error('Instagram media processing timed out.');
}

// ---------------- SELECTIVE QUEUEING, APPROVAL & ANTI-SPAM PROCESSOR ----------------
export function queueDeckToMatchingAccounts(
  db: Database.Database,
  params: {
    deckId: number;
    accountIds?: number[];
    dateIst?: string;
    dryRun?: boolean;
  }
): { scheduledCount: number; skippedReasons: string[] } {
  const deck = db.prepare(`SELECT * FROM image_carousels WHERE id = ?`).get(params.deckId) as
    | {
        id: number;
        deck_key: string;
        date: string;
        media_type: 'image' | 'carousel';
        content_type: AccountContentType;
        sign_or_number: string;
        language: AccountLanguageScope;
        format: string;
        title: string;
        caption: string;
        hashtags: string;
        file_paths_json: string;
        content_hash: string;
      }
    | undefined;
  if (!deck) return { scheduledCount: 0, skippedReasons: ['Carousel/image deck not found.'] };

  const auto = getAutopilotConfig(db);
  const profiles = listSocialProfiles(db);
  const targets =
    params.accountIds && params.accountIds.length > 0
      ? profiles.filter((p) => params.accountIds!.includes(p.id))
      : profiles.filter(
          (p) =>
            p.isEnabled &&
            !p.isPausedByHealth &&
            (p.languageScope === deck.language || p.languageScope === 'common') &&
            p.contentTypes.includes(deck.content_type) &&
            p.allowedFormats.includes(deck.media_type)
        );

  const dateIst = params.dateIst || deck.date || getNowIstParts().dateIst;
  const dryRunFlag = params.dryRun ?? auto.dryRun ? 1 : 0;
  const approval = auto.requireManualApproval ? 'pending_review' : 'approved';
  const skippedReasons: string[] = [];
  let scheduledCount = 0;

  for (const acc of targets) {
    if (!acc.allowedFormats.includes(deck.media_type)) {
      skippedReasons.push(`${acc.accountLabel}: format '${deck.media_type}' disabled.`);
      continue;
    }
    const idempotencyKey = `${acc.id}:${deck.content_hash}:${dateIst}`;
    const dup = db
      .prepare(`SELECT id FROM social_publish_queue WHERE idempotency_key = ? OR (account_id = ? AND content_hash = ? AND status IN ('SCHEDULED','UPLOADING','PUBLISHED')) LIMIT 1`)
      .get(idempotencyKey, acc.id, deck.content_hash);
    if (dup) {
      skippedReasons.push(`${acc.accountLabel}: duplicate content already queued or published.`);
      continue;
    }
    const dayQueued = (
      db
        .prepare(`SELECT COUNT(*) AS c FROM social_publish_queue WHERE account_id = ? AND scheduled_date_ist = ? AND status IN ('SCHEDULED','UPLOADING','PUBLISHED')`)
        .get(acc.id, dateIst) as { c: number }
    ).c;
    if (dayQueued >= acc.dailyCap) {
      skippedReasons.push(`${acc.accountLabel}: daily cap reached (${dayQueued}/${acc.dailyCap}).`);
      continue;
    }

    const slot = computeStaggeredIstSlot({
      dateIst,
      windowStartIst: acc.windowStartIst || auto.windowStartIst,
      windowEndIst: acc.windowEndIst || auto.windowEndIst,
      slotIndex: dayQueued,
      totalSlots: acc.dailyCap,
      minIntervalMinutes: acc.minIntervalMinutes,
      jitterMinutes: acc.jitterMinutes,
      seedKey: idempotencyKey,
    });

    const files = JSON.parse(deck.file_paths_json || '[]') as string[];
    db.prepare(
      `INSERT INTO social_publish_queue (
         job_id, account_id, platform, content_type, zodiac_or_number, title, caption, hashtags,
         media_path, media_type, media_paths_json, format, language_scope, content_hash,
         approval_status, dry_run, scheduled_date_ist, scheduled_for_utc, idempotency_key, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED')`
    ).run(
      deck.deck_key,
      acc.id,
      acc.platform,
      deck.content_type,
      deck.sign_or_number,
      deck.title,
      deck.caption,
      deck.hashtags,
      files[0] || '',
      deck.media_type,
      deck.file_paths_json,
      deck.format,
      deck.language,
      deck.content_hash,
      approval,
      dryRunFlag,
      dateIst,
      slot.utcIso,
      idempotencyKey
    );
    scheduledCount++;
    logAutomationEvent(db, {
      level: 'info',
      category: 'queue_scheduled',
      accountId: acc.id,
      platform: acc.platform,
      message: `Queued ${deck.media_type} "${deck.title}" for ${acc.accountLabel} at ${slot.istTime} IST${dryRunFlag ? ' [DRY RUN]' : ''}.`,
    });
  }

  return { scheduledCount, skippedReasons };
}

export function queueVideoToMatchingAccounts(
  db: Database.Database,
  params: {
    jobId: string;
    contentType: AccountContentType;
    signOrNumber: string;
    language: AccountLanguageScope;
    format: 'vertical' | 'landscape' | 'square';
    title: string;
    caption: string;
    hashtags: string;
    mediaPath: string;
    dateIst?: string;
    dryRun?: boolean;
    accountIds?: number[];
  }
): { scheduledCount: number; skippedReasons: string[] } {
  const auto = getAutopilotConfig(db);
  const profiles = listSocialProfiles(db);
  const targets =
    params.accountIds && params.accountIds.length > 0
      ? profiles.filter((p) => params.accountIds!.includes(p.id))
      : profiles.filter(
          (p) =>
            p.isEnabled &&
            !p.isPausedByHealth &&
            (p.languageScope === params.language || p.languageScope === 'common') &&
            p.contentTypes.includes(params.contentType) &&
            p.allowedFormats.includes('video')
        );

  const dateIst = params.dateIst || getNowIstParts().dateIst;
  const dryRunFlag = params.dryRun ?? auto.dryRun ? 1 : 0;
  const approval = auto.requireManualApproval ? 'pending_review' : 'approved';
  const contentHash = crypto
    .createHash('sha256')
    .update(`video:${params.contentType}:${params.signOrNumber}:${params.language}:${dateIst}`)
    .digest('hex')
    .slice(0, 24);
  const skippedReasons: string[] = [];
  let scheduledCount = 0;

  for (const acc of targets) {
    if (!acc.allowedFormats.includes('video')) {
      skippedReasons.push(`${acc.accountLabel}: format 'video' disabled.`);
      continue;
    }
    const idempotencyKey = `${acc.id}:${contentHash}:${dateIst}`;
    const dup = db
      .prepare(
        `SELECT id FROM social_publish_queue
         WHERE idempotency_key = ? OR (account_id = ? AND content_hash = ? AND status IN ('SCHEDULED','UPLOADING','PUBLISHED'))
         LIMIT 1`
      )
      .get(idempotencyKey, acc.id, contentHash);
    if (dup) {
      skippedReasons.push(`${acc.accountLabel}: duplicate video already queued or published.`);
      continue;
    }
    const dayQueued = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM social_publish_queue
           WHERE account_id = ? AND scheduled_date_ist = ? AND status IN ('SCHEDULED','UPLOADING','PUBLISHED')`
        )
        .get(acc.id, dateIst) as { c: number }
    ).c;
    if (dayQueued >= acc.dailyCap) {
      skippedReasons.push(`${acc.accountLabel}: daily cap reached (${dayQueued}/${acc.dailyCap}).`);
      continue;
    }

    const slot = computeStaggeredIstSlot({
      dateIst,
      windowStartIst: acc.windowStartIst || auto.windowStartIst,
      windowEndIst: acc.windowEndIst || auto.windowEndIst,
      slotIndex: dayQueued,
      totalSlots: acc.dailyCap,
      minIntervalMinutes: acc.minIntervalMinutes,
      jitterMinutes: acc.jitterMinutes,
      seedKey: idempotencyKey,
    });

    db.prepare(
      `INSERT INTO social_publish_queue (
         job_id, account_id, platform, content_type, zodiac_or_number, title, caption, hashtags,
         media_path, media_type, media_paths_json, format, language_scope, content_hash,
         approval_status, dry_run, scheduled_date_ist, scheduled_for_utc, idempotency_key, status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'video', ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SCHEDULED')`
    ).run(
      params.jobId,
      acc.id,
      acc.platform,
      params.contentType,
      params.signOrNumber,
      params.title,
      params.caption,
      params.hashtags,
      params.mediaPath,
      JSON.stringify([params.mediaPath]),
      params.format,
      params.language,
      contentHash,
      approval,
      dryRunFlag,
      dateIst,
      slot.utcIso,
      idempotencyKey
    );
    scheduledCount++;
    logAutomationEvent(db, {
      level: 'info',
      category: 'queue_scheduled',
      accountId: acc.id,
      platform: acc.platform,
      message: `Queued video "${params.title}" for ${acc.accountLabel} at ${slot.istTime} IST${dryRunFlag ? ' [DRY RUN]' : ''}.`,
    });
  }

  return { scheduledCount, skippedReasons };
}

export async function processAutopilotQueue(
  db: Database.Database,
  options?: { limit?: number; ignoreWindowForManualTest?: boolean }
): Promise<{
  processed: number;
  published: number;
  dryRunSimulated: number;
  skippedWindow: boolean;
  blockedEmergencyStop: boolean;
  rescheduled: number;
  failed: number;
}> {
  const auto = getAutopilotConfig(db);
  if (auto.emergencyStop) {
    return { processed: 0, published: 0, dryRunSimulated: 0, skippedWindow: false, blockedEmergencyStop: true, rescheduled: 0, failed: 0 };
  }

  const now = new Date();
  if (!options?.ignoreWindowForManualTest && !isWithinIstWindow(now, auto.windowStartIst, auto.windowEndIst)) {
    return { processed: 0, published: 0, dryRunSimulated: 0, skippedWindow: true, blockedEmergencyStop: false, rescheduled: 0, failed: 0 };
  }

  const workerId = `worker_${process.pid}`;
  const nowIso = now.toISOString();
  const leaseUntilIso = new Date(Date.now() + 5 * 60 * 1000).toISOString();

  // Recover any expired leases left by interrupted workers before picking up due rows
  recoverStaleQueueLeases(db);

  // Fetch all profiles ONCE (eliminates N+1 inside the queue loop)
  const profileMap = new Map(listSocialProfiles(db).map((p) => [p.id, p]));

  const dueRows = db
    .prepare(
      `SELECT * FROM social_publish_queue
       WHERE status = 'SCHEDULED'
         AND approval_status = 'approved'
         AND scheduled_for_utc <= ?
         AND (next_retry_at IS NULL OR next_retry_at <= ?)
         AND (locked_until IS NULL OR locked_until < ?)
       ORDER BY scheduled_for_utc ASC LIMIT ?`
    )
    .all(nowIso, nowIso, nowIso, options?.limit ?? 12) as Array<{
    id: number;
    job_id: string;
    account_id: number | null;
    platform: SocialPlatform;
    content_type: AccountContentType;
    language_scope: AccountLanguageScope;
    media_type: AccountMediaFormat;
    media_path: string;
    media_paths_json: string;
    title: string;
    caption: string;
    hashtags: string;
    format: string;
    dry_run: number;
    attempts: number;
    content_hash: string;
    scheduled_date_ist: string;
  }>;

  let published = 0;
  let dryRunSimulated = 0;
  let rescheduled = 0;
  let failed = 0;

  const acquireLease = db.prepare(
    `UPDATE social_publish_queue SET locked_by = ?, locked_until = ? WHERE id = ? AND status = 'SCHEDULED' AND (locked_until IS NULL OR locked_until < ?)`
  );
  const releaseLease = db.prepare(`UPDATE social_publish_queue SET locked_by = NULL, locked_until = NULL WHERE id = ?`);

  // Dispatch each account row through its isolated per-platform lane so one slow API never blocks other platforms
  await Promise.allSettled(
    dueRows.map(async (row) => {
      if (!row.account_id) {
        return; // legacy queue rows are handled by processDueSocialQueue
      }
      const leased = acquireLease.run(workerId, leaseUntilIso, row.id, nowIso);
      if (leased.changes === 0) return;

      const profile = profileMap.get(row.account_id);
      if (!profile) {
        db.prepare(`UPDATE social_publish_queue SET status = 'SKIPPED_CAP', error_message = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`).run(
          'Account profile missing.',
          row.id
        );
        return;
      }

      await workerPool.runInLane(row.platform, async () => {

    const files = (() => {
      try {
        const arr = JSON.parse(row.media_paths_json || '[]') as string[];
        return arr.length > 0 ? arr : row.media_path ? [row.media_path] : [];
      } catch {
        return row.media_path ? [row.media_path] : [];
      }
    })();

    const isDryRun = Boolean(row.dry_run || auto.dryRun);
    const ytQuota =
      profile.platform === 'youtube' ? getYouTubeDailyQuotaStatus(db, profile.gcpProjectId) : null;

    const engineAccount: EngineAccountProfile = {
      id: profile.id,
      platform: profile.platform,
      accountLabel: profile.accountLabel,
      handle: profile.handle,
      languageScope: profile.languageScope,
      contentTypes: profile.contentTypes,
      allowedFormats: profile.allowedFormats,
      configured: profile.configured,
      dailyCap: profile.dailyCap,
      minIntervalMinutes: profile.minIntervalMinutes,
      windowStartIst: profile.windowStartIst,
      windowEndIst: profile.windowEndIst,
      jitterMinutes: profile.jitterMinutes,
      isEnabled: profile.isEnabled,
      isPausedByHealth: profile.isPausedByHealth,
      policyPaused: profile.policyPaused,
      consecutiveFailures: profile.consecutiveFailures,
      tosComplianceAck: profile.tosComplianceAck,
      tokenExpiresAt: profile.tokenExpiresAt,
      gcpProjectId: profile.gcpProjectId,
      warmupEnabled: profile.warmupEnabled,
      warmupStartedAt: profile.warmupStartedAt,
      createdAt: profile.createdAt ?? null,
      accountNiche: profile.accountNiche,
      watermarkLabel: profile.watermarkLabel,
      restDays: profile.restDays,
      hashtagPack: profile.hashtagPack,
      ctaVariant: profile.ctaVariant,
      rateLimitUsagePct: profile.rateLimitUsagePct,
      postsLast24h: profile.postsLast24h,
      lastPublishedAt: profile.lastPublishedAt,
    };

    const liveTransport: PublishTransport = {
      mode: 'live',
      async publish(ctx) {
        const started = Date.now();
        const res = await publishMediaToAccount(db, {
          accountId: ctx.account.id,
          jobId: ctx.jobId,
          mediaType: ctx.mediaType,
          title: ctx.title,
          caption: ctx.caption,
          hashtags: ctx.hashtags,
          mediaPaths: ctx.mediaPaths,
          format: ctx.format,
          deckKey: ctx.jobId,
        });
        return {
          remotePostId: res.remotePostId,
          remoteUrl: res.remoteUrl,
          apiEndpoint:
            ctx.account.platform === 'youtube'
              ? 'https://www.googleapis.com/upload/youtube/v3/videos'
              : ctx.account.platform === 'twitter'
                ? 'https://api.twitter.com/2/tweets'
                : `https://graph.facebook.com/v21.0/${ctx.account.platform}`,
          httpMethod: 'POST',
          httpStatus: 200,
          latencyMs: Date.now() - started,
        };
      },
    };

    if (!isDryRun) {
      db.prepare(`UPDATE social_publish_queue SET status = 'UPLOADING', attempts = attempts + 1 WHERE id = ?`).run(row.id);
    }

    const outcome = await executePublishPipeline(
      db,
      {
        queueId: row.id,
        jobId: row.job_id,
        dateIst: row.scheduled_date_ist || getNowIstParts(now).dateIst,
        account: engineAccount,
        mediaType: row.media_type,
        contentType: row.content_type || 'panchang',
        language: row.language_scope || 'hi',
        format: row.format,
        title: row.title,
        caption: row.caption,
        hashtags: row.hashtags,
        mediaPaths: files,
        contentHash: row.content_hash,
        retryNumber: row.attempts,
        ytQuotaRemaining: ytQuota?.remainingUploads,
        ytQuotaSummary: ytQuota
          ? `YouTube quota reached for GCP project "${ytQuota.gcpProjectId}" (${ytQuota.unitsUsed}/${ytQuota.dailyLimit} units).`
          : undefined,
      },
      isDryRun ? createDryRunTransport() : liveTransport,
      {
        onMetaUsagePct(accountId, pct) {
          db.prepare(`UPDATE social_account_profiles SET rate_limit_usage_pct = ?, updated_at = datetime('now') WHERE id = ?`).run(
            Math.max(0, Math.min(100, Math.round(pct))),
            accountId
          );
        },
        onSuccessState(accountId) {
          if (!isDryRun) {
            db.prepare(`UPDATE social_account_profiles SET consecutive_failures = 0, last_error = NULL WHERE id = ?`).run(accountId);
          }
        },
        onFailureState(accountId, failOutcome) {
          const newFailCount = profile.consecutiveFailures + 1;
          const shouldPause = failOutcome.shouldAutoPauseAccount || failOutcome.shouldPolicyLock || newFailCount >= 3;
          db.prepare(
            `UPDATE social_account_profiles SET consecutive_failures = ?, is_paused_by_health = ?, policy_paused = ?, last_error = ?, updated_at = datetime('now') WHERE id = ?`
          ).run(
            newFailCount,
            shouldPause ? 1 : 0,
            failOutcome.shouldPolicyLock ? 1 : profile.policyPaused ? 1 : 0,
            failOutcome.errorMessage,
            accountId
          );
          if (failOutcome.shouldPolicyLock) {
            logAutomationEvent(db, {
              level: 'error',
              category: 'policy_lock',
              accountId,
              platform: profile.platform,
              message: `POLICY LOCK activated on ${profile.accountLabel} — human review required before resuming.`,
              details: { errorClass: failOutcome.errorClass, error: failOutcome.errorMessage },
            });
          } else if (shouldPause) {
            logAutomationEvent(db, {
              level: 'error',
              category: 'circuit_breaker',
              accountId,
              platform: profile.platform,
              message: `Auto-paused ${profile.accountLabel} after ${failOutcome.errorClass} (${newFailCount} failures).`,
              details: { lastError: failOutcome.errorMessage },
            });
          }
        },
      }
    );

    if (outcome.status === 'PUBLISHED') {
      db.prepare(
        `UPDATE social_publish_queue SET status = 'PUBLISHED', remote_post_id = ?, remote_url = ?, error_message = NULL, error_class = 'NONE', correlation_id = ?, published_at = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`
      ).run(outcome.remotePostId, outcome.remoteUrl, outcome.correlationId, new Date().toISOString(), row.id);
      logAutomationEvent(db, {
        level: 'info',
        category: 'publish_success',
        accountId: profile.id,
        platform: profile.platform,
        message: `Published ${row.media_type} "${row.title}" to ${profile.accountLabel}.`,
        details: { remotePostId: outcome.remotePostId, remoteUrl: outcome.remoteUrl, correlationId: outcome.correlationId },
      });
      published++;
    } else if (outcome.status === 'SIMULATED_OK') {
      db.prepare(
        `UPDATE social_publish_queue SET status = 'PUBLISHED', dry_run = 1, remote_post_id = ?, remote_url = ?, error_message = 'DRY_RUN simulated — no external API call made.', error_class = 'NONE', correlation_id = ?, published_at = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`
      ).run(outcome.remotePostId, outcome.remoteUrl, outcome.correlationId, new Date().toISOString(), row.id);
      logAutomationEvent(db, {
        level: 'info',
        category: 'dry_run_publish',
        accountId: profile.id,
        platform: profile.platform,
        message: `[DRY RUN] Simulated ${row.media_type} publish "${row.title}" to ${profile.accountLabel}.`,
        details: { correlationId: outcome.correlationId },
      });
      dryRunSimulated++;
    } else if (outcome.status === 'SKIPPED' || outcome.status === 'POLICY_STOPPED') {
      db.prepare(
        `UPDATE social_publish_queue SET status = 'SKIPPED_CAP', error_message = ?, error_class = ?, correlation_id = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`
      ).run(outcome.errorMessage, outcome.errorClass, outcome.correlationId, row.id);
      rescheduled++;
    } else if (outcome.status === 'RETRYING' && outcome.nextRetryAt) {
      db.prepare(
        `UPDATE social_publish_queue SET status = 'SCHEDULED', next_retry_at = ?, error_message = ?, error_class = ?, correlation_id = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`
      ).run(outcome.nextRetryAt, outcome.errorMessage, outcome.errorClass, outcome.correlationId, row.id);
      rescheduled++;
    } else {
      db.prepare(
        `UPDATE social_publish_queue SET status = 'FAILED', error_message = ?, error_class = ?, correlation_id = ?, locked_by = NULL, locked_until = NULL WHERE id = ?`
      ).run(outcome.errorMessage, outcome.errorClass, outcome.correlationId, row.id);
      failed++;
    }
      releaseLease.run(row.id);
      });
    })
  );

  return {
    processed: dueRows.length,
    published,
    dryRunSimulated,
    skippedWindow: false,
    blockedEmergencyStop: false,
    rescheduled,
    failed,
  };
}

export async function runDailyAutopilotGeneration(
  db: Database.Database,
  params?: { dateIst?: string; forceDryRun?: boolean; manualTrigger?: boolean }
): Promise<{ runKey: string; decksCreated: number; jobsQueued: number; skippedReason?: string }> {
  const auto = getAutopilotConfig(db);
  const dateIst = params?.dateIst || getNowIstParts().dateIst;
  const runKey = `autopilot_${dateIst}_${params?.manualTrigger ? crypto.randomBytes(2).toString('hex') : 'daily'}`;

  if (auto.emergencyStop) {
    return { runKey, decksCreated: 0, jobsQueued: 0, skippedReason: 'Emergency Stop is active.' };
  }

  const existing = db.prepare(`SELECT status FROM automation_runs WHERE run_key = ?`).get(runKey) as { status: string } | undefined;
  if (existing && !params?.manualTrigger) {
    return { runKey, decksCreated: 0, jobsQueued: 0, skippedReason: `Already ran for ${dateIst} (${existing.status}).` };
  }

  db.prepare(
    `INSERT OR REPLACE INTO automation_runs (run_key, run_type, date_ist, status, summary_json, started_at)
     VALUES (?, 'daily_autopilot', ?, 'RUNNING', '{}', datetime('now'))`
  ).run(runKey, dateIst);

  try {
    let decksCreated = 0;
    let jobsQueued = 0;
    let videoJobsQueued = 0;
    const usedTemplateIdsToday = new Set<string>();
    const prevRunRow = db
      .prepare(`SELECT summary_json FROM automation_runs WHERE run_type = 'daily_autopilot' AND date_ist < ? ORDER BY date_ist DESC LIMIT 1`)
      .get(dateIst) as { summary_json: string } | undefined;
    const previousDayLastTemplateId = (() => {
      try {
        if (!prevRunRow?.summary_json) return null;
        const parsed = JSON.parse(prevRunRow.summary_json) as { lastTemplateId?: string };
        return parsed.lastTemplateId || null;
      } catch {
        return null;
      }
    })();

    if (auto.autoGenerateCarousels || auto.autoGenerateImages) {
      const decks = await generateDailyCarouselBatch(db, {
        date: dateIst,
        languages: auto.enabledLanguages.length ? auto.enabledLanguages : ['hi', 'en', 'common'],
        templateRotation: auto.templateRotation,
        usedTemplateIds: usedTemplateIdsToday,
        previousDayLastId: previousDayLastTemplateId,
        includePanchang: auto.enabledContentTypes.includes('panchang'),
        includeRashifalDigest: auto.enabledContentTypes.includes('rashifal'),
        includeNumerologyDigest: auto.enabledContentTypes.includes('numerology'),
        includeKnowledge: auto.enabledContentTypes.includes('knowledge'),
      });
      decksCreated = decks.length;

      for (const deck of decks) {
        const res = queueDeckToMatchingAccounts(db, {
          deckId: deck.id,
          dateIst,
          dryRun: params?.forceDryRun ?? auto.dryRun,
        });
        jobsQueued += res.scheduledCount;
      }
    }

    if (auto.autoGenerateVideos) {
      const hasVideoProfiles = listSocialProfiles(db).some(
        (p) => p.isEnabled && !p.isPausedByHealth && p.allowedFormats.includes('video')
      );
      if (hasVideoProfiles || params?.manualTrigger) {
        const { startDailyVideoBatch } = await import('./auto_pipeline_service');
        const { DEFAULT_VIDEO_DESIGN_PREFERENCES, resolveDefaultTemplateForFormat } = await import(
          '../../shared/videoDesignSystem'
        );
        const videoLangs = Array.from(
          new Set(
            (auto.enabledLanguages.length ? auto.enabledLanguages : ['hi']).map((l) =>
              l === 'en' ? 'en' : 'hi'
            )
          )
        ) as Array<'hi' | 'en'>;
        const designRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'videoDesign'`).get() as
          | { value: string }
          | undefined;
        const parsedDesign = (() => {
          try {
            return designRow ? (JSON.parse(designRow.value) as Record<string, unknown>) : {};
          } catch {
            return {};
          }
        })();
        const videoDesign = { ...DEFAULT_VIDEO_DESIGN_PREFERENCES, ...parsedDesign };
        const voiceRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'voice'`).get() as
          | { value: string }
          | undefined;
        const voiceCfg = (() => {
          try {
            return voiceRow ? (JSON.parse(voiceRow.value) as { provider?: string }) : {};
          } catch {
            return {};
          }
        })();
        const videoRow = db.prepare(`SELECT value FROM app_settings WHERE key = 'video'`).get() as
          | { value: string }
          | undefined;
        const videoCfg = (() => {
          try {
            return videoRow ? (JSON.parse(videoRow.value) as { defaultFormat?: string }) : {};
          } catch {
            return {};
          }
        })();
        const targetFormat = (
          videoCfg.defaultFormat === 'landscape' || videoCfg.defaultFormat === 'square'
            ? videoCfg.defaultFormat
            : 'vertical'
        ) as 'vertical' | 'landscape' | 'square';
        const targetTemplateId = resolveDefaultTemplateForFormat(videoDesign, targetFormat);

        for (const lang of videoLangs) {
          const batch = startDailyVideoBatch(db, {
            date: dateIst,
            language: lang,
            format: targetFormat,
            templateId: targetTemplateId,
            animationPresetId: (videoDesign.currentAnimationId || videoDesign.defaultAnimationId || 'cinematic') as
              | 'cinematic'
              | 'devotional'
              | 'dynamic'
              | 'minimal',
            voiceProvider: (voiceCfg.provider as 'edge_neural_swara') || 'edge_neural_swara',
            includePanchang: auto.enabledContentTypes.includes('panchang'),
            signMode: auto.enabledContentTypes.includes('rashifal') ? auto.signMode : 'none',
            autoQueueSocial: false,
            autoQueueMultiAccount: true,
            dryRun: params?.forceDryRun ?? auto.dryRun,
            templateRotation: auto.templateRotation,
            usedTemplateIds: usedTemplateIdsToday,
            previousDayLastId: previousDayLastTemplateId,
          });
          videoJobsQueued += batch.jobIds.length;
        }
      }
    }

    const usedList = Array.from(usedTemplateIdsToday);
    const lastTemplateId = usedList.length > 0 ? usedList[usedList.length - 1] : null;
    const finalStatus = (params?.forceDryRun ?? auto.dryRun) ? 'DRY_RUN' : 'COMPLETED';
    db.prepare(
      `UPDATE automation_runs SET status = ?, summary_json = ?, completed_at = datetime('now') WHERE run_key = ?`
    ).run(
      finalStatus,
      JSON.stringify({
        decksCreated,
        jobsQueued,
        videoJobsQueued,
        dryRun: Boolean(params?.forceDryRun ?? auto.dryRun),
        rotatedTemplatesCount: usedList.length,
        lastTemplateId,
        rotationPool: auto.templateRotation.pool,
      }),
      runKey
    );

    logAutomationEvent(db, {
      level: 'info',
      category: 'daily_autopilot',
      message: `Daily auto-pilot ${finalStatus} for ${dateIst}: ${decksCreated} decks created, ${jobsQueued} social slots scheduled, ${videoJobsQueued} videos queued (${usedList.length} unique templates rotated).`,
      details: {
        rotationPool: auto.templateRotation.pool,
        lordKey: auto.templateRotation.lordKey,
        templatesUsed: usedList,
      },
    });

    return { runKey, decksCreated, jobsQueued };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    db.prepare(`UPDATE automation_runs SET status = 'FAILED', summary_json = ?, completed_at = datetime('now') WHERE run_key = ?`).run(
      JSON.stringify({ error: msg }),
      runKey
    );
    logAutomationEvent(db, { level: 'error', category: 'daily_autopilot', message: `Daily auto-pilot failed: ${msg}` });
    throw err;
  }
}

// Helper for Video Studio / auto-pilot to route a single Rashifal/Panchang image card too
export async function generateSingleSignImage(
  db: Database.Database,
  params: { date: string; locationId?: string; signSlug: string; language: AccountLanguageScope; format?: '4:5' | '1:1' | '16:9' }
) {
  return generateCarouselOrImageDeck(db, {
    date: params.date,
    locationId: params.locationId,
    mediaType: 'image',
    contentType: 'rashifal',
    signOrNumber: params.signSlug,
    language: params.language,
    format: params.format || '4:5',
  });
}

export function listAutomationLogs(db: Database.Database, limit = 100) {
  return db.prepare(`SELECT * FROM automation_logs ORDER BY id DESC LIMIT ?`).all(limit);
}

export function listAutomationRuns(db: Database.Database, limit = 30) {
  return db.prepare(`SELECT * FROM automation_runs ORDER BY id DESC LIMIT ?`).all(limit);
}

export function getPublishingCalendarOverview(db: Database.Database) {
  const queueItems = db
    .prepare(
      `SELECT q.id, q.job_id, q.account_id, p.account_label, p.language_scope, q.platform,
              q.media_type, q.content_type, q.title, q.status, q.approval_status, q.dry_run,
              q.scheduled_date_ist, q.scheduled_for_utc, q.published_at, q.remote_url, q.error_message
       FROM social_publish_queue q
       LEFT JOIN social_account_profiles p ON p.id = q.account_id
       ORDER BY q.scheduled_for_utc DESC
       LIMIT 120`
    )
    .all() as Array<{ scheduled_for_utc: string } & Record<string, unknown>>;

  return queueItems.map((item) => {
    const dt = new Date(item.scheduled_for_utc);
    const ist = getNowIstParts(dt);
    return {
      ...item,
      scheduledDateIstResolved: ist.dateIst,
      scheduledTimeIst: ist.timeIst,
    };
  });
}
