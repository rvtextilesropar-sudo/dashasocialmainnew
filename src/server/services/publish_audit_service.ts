import crypto from 'crypto';
import { EventEmitter } from 'events';
import type Database from 'better-sqlite3';
import type { SocialPlatform } from '../engines/social_publisher';

export type PublishMode = 'live' | 'dry_run' | 'simulation';

export type PublishAttemptStatus =
  | 'RUNNING'
  | 'PUBLISHED'
  | 'SIMULATED_OK'
  | 'SKIPPED'
  | 'RETRYING'
  | 'FAILED'
  | 'POLICY_STOPPED';

export type ErrorClass =
  | 'NONE'
  | 'TRANSIENT'
  | 'RATE_LIMIT'
  | 'AUTH_EXPIRED'
  | 'QUOTA_EXCEEDED'
  | 'POLICY_RISK'
  | 'VALIDATION'
  | 'DUPLICATE_RISK';

export type PublishStepName =
  | 'QUEUED'
  | 'RULE_CHECKED'
  | 'CAP_AND_COOLDOWN'
  | 'SIMILARITY_CHECK'
  | 'ASSET_READY'
  | 'TOKEN_VALID'
  | 'PAYLOAD_PREPARED'
  | 'PUBLISH_REQUEST'
  | 'VERIFIED';

export type PublishStepStatus = 'ok' | 'warn' | 'error' | 'skipped';

export interface PublishAttemptRow {
  id: number;
  correlation_id: string;
  run_id: string | null;
  mode: PublishMode;
  queue_id: number | null;
  job_id: string;
  account_id: number | null;
  account_label: string;
  account_handle: string;
  platform: SocialPlatform;
  media_type: string;
  content_type: string;
  language: string;
  template_id: string;
  deity_key: string;
  content_hash: string;
  similarity_score: number;
  title: string;
  caption_preview: string;
  status: PublishAttemptStatus;
  api_endpoint: string;
  http_method: string;
  http_status: number | null;
  latency_ms: number;
  rate_limit_headers_json: string;
  remote_post_id: string | null;
  remote_url: string | null;
  error_class: ErrorClass;
  error_code: string | null;
  error_message: string | null;
  retry_number: number;
  next_retry_at: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface PublishStepEventRow {
  id: number;
  attempt_id: number;
  correlation_id: string;
  step_name: PublishStepName;
  step_status: PublishStepStatus;
  message: string;
  details_json: string;
  latency_ms: number;
  created_at: string;
}

export interface PublishAuditStreamEvent {
  type: 'attempt_started' | 'step_recorded' | 'attempt_completed';
  attemptId: number;
  correlationId: string;
  mode: PublishMode;
  platform?: string;
  accountLabel?: string;
  status?: PublishAttemptStatus;
  stepName?: PublishStepName;
  stepStatus?: PublishStepStatus;
  message?: string;
  timestamp: string;
}

// In-process pub/sub emitter used by the SSE Automation Console stream
export const publishAuditEvents = new EventEmitter();
publishAuditEvents.setMaxListeners(50);

const SENSITIVE_KEY_RE = /token|secret|password|authorization|cookie|api[-_]?key|client[-_]?secret|sig/i;

/**
 * Strips any token/secret fields and query-string credentials before saving audit logs.
 */
export function sanitizeEndpointUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  try {
    const parsed = new URL(rawUrl);
    for (const key of Array.from(parsed.searchParams.keys())) {
      if (SENSITIVE_KEY_RE.test(key)) {
        parsed.searchParams.set(key, '[REDACTED]');
      }
    }
    return parsed.toString();
  } catch {
    return rawUrl.replace(/([?&](?:access_token|token|client_secret|sig)=)[^&\s]+/gi, '$1[REDACTED]');
  }
}

export function sanitizeDetailsObject(input: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!input) return {};
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      out[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      out[key] = value.length > 500 ? `${value.slice(0, 500)}…` : value;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = sanitizeDetailsObject(value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out;
}

export function createCorrelationId(prefix = 'pub'): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
}

export function startPublishAttempt(
  db: Database.Database,
  params: {
    correlationId?: string;
    runId?: string | null;
    mode: PublishMode;
    queueId?: number | null;
    jobId: string;
    accountId?: number | null;
    accountLabel: string;
    accountHandle?: string;
    platform: SocialPlatform;
    mediaType: string;
    contentType: string;
    language: string;
    templateId?: string;
    deityKey?: string;
    contentHash?: string;
    title: string;
    caption: string;
    retryNumber?: number;
  }
): { attemptId: number; correlationId: string } {
  const correlationId = params.correlationId || createCorrelationId(params.mode === 'simulation' ? 'sim' : 'pub');
  const captionPreview = params.caption.replace(/\s+/g, ' ').trim().slice(0, 220);

  const info = db
    .prepare(
      `INSERT INTO publish_attempts (
         correlation_id, run_id, mode, queue_id, job_id, account_id, account_label, account_handle,
         platform, media_type, content_type, language, template_id, deity_key, content_hash,
         title, caption_preview, status, retry_number
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RUNNING', ?)`
    )
    .run(
      correlationId,
      params.runId ?? null,
      params.mode,
      params.queueId ?? null,
      params.jobId,
      params.accountId ?? null,
      params.accountLabel,
      params.accountHandle || '',
      params.platform,
      params.mediaType,
      params.contentType,
      params.language,
      params.templateId || '',
      params.deityKey || '',
      params.contentHash || '',
      params.title.slice(0, 180),
      captionPreview,
      params.retryNumber ?? 0
    );

  const attemptId = Number(info.lastInsertRowid);
  publishAuditEvents.emit('event', {
    type: 'attempt_started',
    attemptId,
    correlationId,
    mode: params.mode,
    platform: params.platform,
    accountLabel: params.accountLabel,
    status: 'RUNNING',
    message: `Started ${params.mode} attempt for ${params.accountLabel}`,
    timestamp: new Date().toISOString(),
  } satisfies PublishAuditStreamEvent);

  return { attemptId, correlationId };
}

export function recordPublishStep(
  db: Database.Database,
  params: {
    attemptId: number;
    correlationId: string;
    mode: PublishMode;
    stepName: PublishStepName;
    stepStatus: PublishStepStatus;
    message: string;
    details?: Record<string, unknown>;
    latencyMs?: number;
  }
): void {
  const safeDetails = sanitizeDetailsObject(params.details);
  const latency = Math.max(0, Math.round(params.latencyMs ?? 0));
  db.prepare(
    `INSERT INTO publish_step_events (
       attempt_id, correlation_id, step_name, step_status, message, details_json, latency_ms
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.attemptId,
    params.correlationId,
    params.stepName,
    params.stepStatus,
    params.message.slice(0, 500),
    JSON.stringify(safeDetails),
    latency
  );

  publishAuditEvents.emit('event', {
    type: 'step_recorded',
    attemptId: params.attemptId,
    correlationId: params.correlationId,
    mode: params.mode,
    stepName: params.stepName,
    stepStatus: params.stepStatus,
    message: params.message,
    timestamp: new Date().toISOString(),
  } satisfies PublishAuditStreamEvent);
}

export function completePublishAttempt(
  db: Database.Database,
  params: {
    attemptId: number;
    correlationId: string;
    mode: PublishMode;
    platform: SocialPlatform;
    accountLabel: string;
    status: PublishAttemptStatus;
    similarityScore?: number;
    apiEndpoint?: string;
    httpMethod?: string;
    httpStatus?: number | null;
    latencyMs?: number;
    rateLimitHeaders?: Record<string, unknown>;
    remotePostId?: string | null;
    remoteUrl?: string | null;
    errorClass?: ErrorClass;
    errorCode?: string | null;
    errorMessage?: string | null;
    nextRetryAt?: string | null;
  }
): void {
  db.prepare(
    `UPDATE publish_attempts SET
       status = ?,
       similarity_score = COALESCE(?, similarity_score),
       api_endpoint = COALESCE(NULLIF(?, ''), api_endpoint),
       http_method = COALESCE(NULLIF(?, ''), http_method),
       http_status = ?,
       latency_ms = ?,
       rate_limit_headers_json = ?,
       remote_post_id = ?,
       remote_url = ?,
       error_class = ?,
       error_code = ?,
       error_message = ?,
       next_retry_at = ?,
       completed_at = datetime('now')
     WHERE id = ?`
  ).run(
    params.status,
    params.similarityScore ?? null,
    sanitizeEndpointUrl(params.apiEndpoint || ''),
    params.httpMethod || '',
    params.httpStatus ?? null,
    Math.max(0, Math.round(params.latencyMs ?? 0)),
    JSON.stringify(sanitizeDetailsObject(params.rateLimitHeaders)),
    params.remotePostId ?? null,
    params.remoteUrl ?? null,
    params.errorClass || 'NONE',
    params.errorCode ?? null,
    params.errorMessage ? params.errorMessage.slice(0, 500) : null,
    params.nextRetryAt ?? null,
    params.attemptId
  );

  publishAuditEvents.emit('event', {
    type: 'attempt_completed',
    attemptId: params.attemptId,
    correlationId: params.correlationId,
    mode: params.mode,
    platform: params.platform,
    accountLabel: params.accountLabel,
    status: params.status,
    message: params.errorMessage || `${params.status} (${params.platform.toUpperCase()})`,
    timestamp: new Date().toISOString(),
  } satisfies PublishAuditStreamEvent);
}

// ---------------- ERROR TAXONOMY & RATE-LIMIT PARSING ----------------
export function classifyPublishError(message: string, httpStatus?: number | null): {
  errorClass: ErrorClass;
  errorCode: string;
  shouldAutoPauseAccount: boolean;
  shouldPolicyLock: boolean;
  retryable: boolean;
} {
  const lower = message.toLowerCase();

  if (
    /policy|spam|community guideline|restricted|suspended|banned|action blocked|copyright|abusive|reused content|strike|violat/.test(
      lower
    )
  ) {
    return {
      errorClass: 'POLICY_RISK',
      errorCode: httpStatus ? `HTTP_${httpStatus}_POLICY` : 'POLICY_FLAG',
      shouldAutoPauseAccount: true,
      shouldPolicyLock: true,
      retryable: false,
    };
  }

  if (/quota|daily project quota|quotaexceeded/.test(lower)) {
    return {
      errorClass: 'QUOTA_EXCEEDED',
      errorCode: 'QUOTA_EXCEEDED',
      shouldAutoPauseAccount: false,
      shouldPolicyLock: false,
      retryable: true,
    };
  }

  if (httpStatus === 429 || /rate limit|too many requests|throttl|x-app-usage|usage limit/.test(lower)) {
    return {
      errorClass: 'RATE_LIMIT',
      errorCode: httpStatus ? `HTTP_${httpStatus}` : 'RATE_LIMIT',
      shouldAutoPauseAccount: false,
      shouldPolicyLock: false,
      retryable: true,
    };
  }

  if (
    httpStatus === 401 ||
    /invalid_grant|expired token|session has expired|error validating access token|oauth|unauthorized|invalid token|credentials missing/.test(
      lower
    )
  ) {
    return {
      errorClass: 'AUTH_EXPIRED',
      errorCode: httpStatus ? `HTTP_${httpStatus}_AUTH` : 'AUTH_EXPIRED',
      shouldAutoPauseAccount: true,
      shouldPolicyLock: false,
      retryable: false,
    };
  }

  if (/duplicate|similarity/.test(lower)) {
    return {
      errorClass: 'DUPLICATE_RISK',
      errorCode: 'DUPLICATE_GUARD',
      shouldAutoPauseAccount: false,
      shouldPolicyLock: false,
      retryable: false,
    };
  }

  if (
    (httpStatus && httpStatus >= 500) ||
    /timed? out|timeout|econnreset|enotfound|fetch failed|network|temporarily unavailable|processing timed out|503|502|504/.test(
      lower
    )
  ) {
    return {
      errorClass: 'TRANSIENT',
      errorCode: httpStatus ? `HTTP_${httpStatus}` : 'TRANSIENT_IO',
      shouldAutoPauseAccount: false,
      shouldPolicyLock: false,
      retryable: true,
    };
  }

  return {
    errorClass: 'VALIDATION',
    errorCode: httpStatus ? `HTTP_${httpStatus}` : 'VALIDATION_ERR',
    shouldAutoPauseAccount: false,
    shouldPolicyLock: false,
    retryable: false,
  };
}

export function parseMetaRateLimitHeaders(headers: Headers | Record<string, string>): {
  maxUsagePct: number;
  raw: Record<string, unknown>;
} {
  const getHeader = (name: string): string | null => {
    if (headers instanceof Headers) return headers.get(name);
    const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
    return key ? headers[key] : null;
  };

  let maxPct = 0;
  const raw: Record<string, unknown> = {};

  for (const name of ['x-app-usage', 'x-page-usage']) {
    const val = getHeader(name);
    if (!val) continue;
    try {
      const parsed = JSON.parse(val) as Record<string, number>;
      raw[name] = parsed;
      for (const metric of Object.values(parsed)) {
        if (typeof metric === 'number' && Number.isFinite(metric)) {
          maxPct = Math.max(maxPct, Math.round(metric));
        }
      }
    } catch {
      raw[name] = val;
    }
  }

  const buc = getHeader('x-business-use-case-usage');
  if (buc) {
    try {
      const parsed = JSON.parse(buc) as Record<string, Array<Record<string, number>>>;
      raw['x-business-use-case-usage'] = parsed;
      for (const list of Object.values(parsed)) {
        if (!Array.isArray(list)) continue;
        for (const entry of list) {
          for (const key of ['call_count', 'total_cputime', 'total_time']) {
            if (typeof entry[key] === 'number' && Number.isFinite(entry[key])) {
              maxPct = Math.max(maxPct, Math.round(entry[key]));
            }
          }
        }
      }
    } catch {
      raw['x-business-use-case-usage'] = buc;
    }
  }

  return { maxUsagePct: Math.min(100, Math.max(0, maxPct)), raw };
}

// ---------------- ANTI-BAN SAFETY HELPERS ----------------
export function computeEffectiveDailyCap(params: {
  dailyCap: number;
  warmupEnabled: boolean;
  warmupStartedAt?: string | null;
  createdAt?: string | null;
  now?: Date;
}): { effectiveDailyCap: number; warmupStage: 'off' | 'day_1_7' | 'day_8_14' | 'mature'; accountAgeDays: number } {
  const baseCap = Math.max(1, params.dailyCap);
  const refStr = params.warmupStartedAt || params.createdAt;
  const refMs = refStr ? new Date(refStr).getTime() : NaN;
  const nowMs = (params.now || new Date()).getTime();
  const ageDays = Number.isFinite(refMs) ? Math.max(1, Math.floor((nowMs - refMs) / 86400000) + 1) : 30;

  if (!params.warmupEnabled) {
    return { effectiveDailyCap: baseCap, warmupStage: 'off', accountAgeDays: ageDays };
  }
  if (ageDays <= 7) {
    return { effectiveDailyCap: Math.min(baseCap, 1), warmupStage: 'day_1_7', accountAgeDays: ageDays };
  }
  if (ageDays <= 14) {
    return { effectiveDailyCap: Math.min(baseCap, 2), warmupStage: 'day_8_14', accountAgeDays: ageDays };
  }
  return { effectiveDailyCap: baseCap, warmupStage: 'mature', accountAgeDays: ageDays };
}

export function isAccountRestDay(restDays: string[], dateIst: string): boolean {
  if (!restDays || restDays.length === 0) return false;
  const [y, m, d] = dateIst.split('-').map(Number);
  if (!y || !m || !d) return false;
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  })
    .format(new Date(Date.UTC(y, m - 1, d, 6, 0, 0)))
    .toLowerCase();
  return restDays.map((x) => x.trim().toLowerCase()).includes(weekday);
}

export function computeTokenExpiryStatus(tokenExpiresAt: string | null | undefined): {
  tokenDaysLeft: number | null;
  tokenAlertLevel: 'ok' | 'warn_14d' | 'warn_7d' | 'critical_2d' | 'expired' | 'unknown';
} {
  if (!tokenExpiresAt) return { tokenDaysLeft: null, tokenAlertLevel: 'unknown' };
  const expMs = new Date(tokenExpiresAt).getTime();
  if (!Number.isFinite(expMs)) return { tokenDaysLeft: null, tokenAlertLevel: 'unknown' };
  const daysLeft = Math.floor((expMs - Date.now()) / 86400000);
  if (daysLeft < 0) return { tokenDaysLeft: daysLeft, tokenAlertLevel: 'expired' };
  if (daysLeft <= 2) return { tokenDaysLeft: daysLeft, tokenAlertLevel: 'critical_2d' };
  if (daysLeft <= 7) return { tokenDaysLeft: daysLeft, tokenAlertLevel: 'warn_7d' };
  if (daysLeft <= 14) return { tokenDaysLeft: daysLeft, tokenAlertLevel: 'warn_14d' };
  return { tokenDaysLeft: daysLeft, tokenAlertLevel: 'ok' };
}

function normalizeTokensForSimilarity(text: string): Set<string> {
  const words = text
    .normalize('NFC')
    .toLowerCase()
    .replace(/#[\p{L}\p{N}_]+/gu, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const shingles = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    shingles.add(words[i]);
    if (i < words.length - 1) shingles.add(`${words[i]}_${words[i + 1]}`);
  }
  return shingles;
}

export function computeTextSimilarityScore(textA: string, textB: string): number {
  const a = normalizeTokensForSimilarity(textA);
  const b = normalizeTokensForSimilarity(textB);
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection++;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 1000) / 1000;
}

export function checkCrossAccountDuplicateRisk(
  db: Database.Database,
  params: {
    accountId: number | null;
    platform: SocialPlatform;
    contentHash: string;
    caption: string;
    lookbackDays?: number;
    warnThreshold?: number;
    extraRecentItems?: Array<{ accountId: number | null; contentHash: string; caption: string; accountLabel: string }>;
  }
): {
  exactDuplicate: boolean;
  maxSimilarity: number;
  matchedAccountLabel: string | null;
  reason: string | null;
} {
  const threshold = params.warnThreshold ?? 0.72;
  const lookback = params.lookbackDays ?? 30;
  const sinceIso = new Date(Date.now() - lookback * 86400000).toISOString();

  let exactDuplicate = false;
  let maxSimilarity = 0;
  let matchedAccountLabel: string | null = null;

  const dbRows = db
    .prepare(
      `SELECT q.account_id, q.content_hash, q.caption, COALESCE(p.account_label, q.platform) AS account_label
       FROM social_publish_queue q
       LEFT JOIN social_account_profiles p ON p.id = q.account_id
       WHERE q.status IN ('PUBLISHED', 'SCHEDULED', 'UPLOADING')
         AND q.created_at >= ?
         AND (? IS NULL OR q.account_id != ?)
       ORDER BY q.id DESC
       LIMIT 150`
    )
    .all(sinceIso, params.accountId, params.accountId) as Array<{
    account_id: number | null;
    content_hash: string;
    caption: string;
    account_label: string;
  }>;

  const candidates = [
    ...dbRows.map((r) => ({
      accountId: r.account_id,
      contentHash: r.content_hash,
      caption: r.caption,
      accountLabel: r.account_label,
    })),
    ...(params.extraRecentItems || []).filter((r) => r.accountId !== params.accountId),
  ];

  for (const row of candidates) {
    if (params.contentHash && row.contentHash && row.contentHash === params.contentHash) {
      exactDuplicate = true;
      maxSimilarity = 1;
      matchedAccountLabel = row.accountLabel;
      break;
    }
    const sim = computeTextSimilarityScore(params.caption, row.caption);
    if (sim > maxSimilarity) {
      maxSimilarity = sim;
      matchedAccountLabel = row.accountLabel;
    }
  }

  if (exactDuplicate) {
    return {
      exactDuplicate: true,
      maxSimilarity: 1,
      matchedAccountLabel,
      reason: `Identical content hash already used on sibling account "${matchedAccountLabel}".`,
    };
  }
  if (maxSimilarity >= threshold) {
    return {
      exactDuplicate: false,
      maxSimilarity,
      matchedAccountLabel,
      reason: `Caption similarity ${Math.round(maxSimilarity * 100)}% matches "${matchedAccountLabel}" (threshold ${Math.round(threshold * 100)}%).`,
    };
  }
  return { exactDuplicate: false, maxSimilarity, matchedAccountLabel, reason: null };
}

// ---------------- QUERY, DETAIL, EXPORT & RETENTION ----------------
export interface AttemptFilterParams {
  mode?: string;
  platform?: string;
  accountId?: number;
  status?: string;
  errorClass?: string;
  runId?: string;
  search?: string;
  limit?: number;
}

export function listPublishAttempts(db: Database.Database, filters: AttemptFilterParams = {}) {
  const where: string[] = [];
  const args: unknown[] = [];

  if (filters.mode && ['live', 'dry_run', 'simulation'].includes(filters.mode)) {
    where.push('mode = ?');
    args.push(filters.mode);
  }
  if (filters.platform && ['youtube', 'instagram', 'facebook', 'twitter'].includes(filters.platform)) {
    where.push('platform = ?');
    args.push(filters.platform);
  }
  if (typeof filters.accountId === 'number' && Number.isFinite(filters.accountId)) {
    where.push('account_id = ?');
    args.push(filters.accountId);
  }
  if (filters.status) {
    where.push('status = ?');
    args.push(filters.status);
  }
  if (filters.errorClass) {
    where.push('error_class = ?');
    args.push(filters.errorClass);
  }
  if (filters.runId) {
    where.push('run_id = ?');
    args.push(filters.runId);
  }
  if (filters.search && filters.search.trim().length > 0) {
    const q = `%${filters.search.trim()}%`;
    where.push('(account_label LIKE ? OR title LIKE ? OR correlation_id LIKE ? OR error_message LIKE ? OR template_id LIKE ?)');
    args.push(q, q, q, q, q);
  }

  const sql = `
    SELECT * FROM publish_attempts
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY id DESC
    LIMIT ?
  `;
  const limit = Math.min(500, Math.max(10, filters.limit ?? 150));
  const rows = db.prepare(sql).all(...args, limit) as PublishAttemptRow[];

  const summary = db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN status = 'PUBLISHED' THEN 1 ELSE 0 END) AS published,
         SUM(CASE WHEN status = 'SIMULATED_OK' THEN 1 ELSE 0 END) AS simulatedOk,
         SUM(CASE WHEN status = 'SKIPPED' THEN 1 ELSE 0 END) AS skipped,
         SUM(CASE WHEN status = 'RETRYING' THEN 1 ELSE 0 END) AS retrying,
         SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed,
         SUM(CASE WHEN status = 'POLICY_STOPPED' THEN 1 ELSE 0 END) AS policyStopped
       FROM publish_attempts
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}`
    )
    .get(...args) as Record<string, number | null>;

  return {
    attempts: rows,
    summary: {
      total: summary.total || 0,
      published: summary.published || 0,
      simulatedOk: summary.simulatedOk || 0,
      skipped: summary.skipped || 0,
      retrying: summary.retrying || 0,
      failed: summary.failed || 0,
      policyStopped: summary.policyStopped || 0,
    },
  };
}

export function getAttemptWithSteps(db: Database.Database, attemptId: number): {
  attempt: PublishAttemptRow;
  steps: PublishStepEventRow[];
} | null {
  const attempt = db.prepare(`SELECT * FROM publish_attempts WHERE id = ?`).get(attemptId) as
    | PublishAttemptRow
    | undefined;
  if (!attempt) return null;
  const steps = db
    .prepare(`SELECT * FROM publish_step_events WHERE attempt_id = ? ORDER BY id ASC`)
    .all(attemptId) as PublishStepEventRow[];
  return { attempt, steps };
}

function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportPublishAttemptsCsv(db: Database.Database, filters: AttemptFilterParams = {}): string {
  const { attempts } = listPublishAttempts(db, { ...filters, limit: 500 });
  const headers = [
    'id',
    'created_at',
    'mode',
    'correlation_id',
    'run_id',
    'platform',
    'account_label',
    'account_handle',
    'media_type',
    'content_type',
    'language',
    'template_id',
    'deity_key',
    'similarity_score',
    'status',
    'http_method',
    'http_status',
    'latency_ms',
    'api_endpoint',
    'remote_post_id',
    'remote_url',
    'error_class',
    'error_code',
    'error_message',
    'retry_number',
    'title',
  ];
  const lines = [headers.join(',')];
  for (const row of attempts) {
    lines.push(headers.map((h) => escapeCsvCell((row as unknown as Record<string, unknown>)[h])).join(','));
  }
  return lines.join('\n');
}

export function pruneOldAuditLogs(db: Database.Database, retentionDays = 45): {
  deletedAttempts: number;
  deletedLegacyLogs: number;
} {
  const safeDays = Math.max(7, Math.min(365, Math.round(retentionDays)));
  const attInfo = db
    .prepare(`DELETE FROM publish_attempts WHERE created_at < datetime('now', ?)`)
    .run(`-${safeDays} days`);
  const legInfo = db
    .prepare(`DELETE FROM automation_logs WHERE created_at < datetime('now', ?)`)
    .run(`-${safeDays} days`);
  return {
    deletedAttempts: attInfo.changes,
    deletedLegacyLogs: legInfo.changes,
  };
}
