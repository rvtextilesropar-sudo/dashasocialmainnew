import crypto from 'crypto';
import fs from 'fs';
import type Database from 'better-sqlite3';
import { config } from '../config';
import { formatCompliantPostCopy, PLATFORM_POLICIES, SocialPlatform } from '../engines/social_publisher';
import {
  checkCrossAccountDuplicateRisk,
  classifyPublishError,
  completePublishAttempt,
  computeEffectiveDailyCap,
  computeTokenExpiryStatus,
  ErrorClass,
  isAccountRestDay,
  PublishAttemptStatus,
  PublishMode,
  recordPublishStep,
  startPublishAttempt,
} from './publish_audit_service';
import {
  DEFAULT_TEMPLATE_ROTATION,
  normalizeTemplateRotationConfig,
  pickRotatedTemplate,
  TemplateRotationConfig,
} from '../../shared/templateRotation';

export interface EngineAccountProfile {
  id: number;
  platform: SocialPlatform;
  accountLabel: string;
  handle: string;
  languageScope: 'hi' | 'en' | 'common';
  contentTypes: Array<'panchang' | 'rashifal' | 'numerology' | 'knowledge'>;
  allowedFormats: Array<'video' | 'carousel' | 'image'>;
  configured: boolean;
  dailyCap: number;
  minIntervalMinutes: number;
  windowStartIst: string;
  windowEndIst: string;
  jitterMinutes: number;
  isEnabled: boolean;
  isPausedByHealth: boolean;
  policyPaused: boolean;
  consecutiveFailures: number;
  tosComplianceAck: boolean;
  tokenExpiresAt: string | null;
  gcpProjectId: string;
  warmupEnabled: boolean;
  warmupStartedAt: string | null;
  createdAt?: string | null;
  accountNiche: string;
  watermarkLabel: string;
  restDays: string[];
  hashtagPack: string[];
  ctaVariant: string;
  rateLimitUsagePct: number;
  postsLast24h: number;
  lastPublishedAt?: string | null;
}

export interface EnginePublishContext {
  runId?: string | null;
  queueId?: number | null;
  jobId: string;
  dateIst: string;
  account: EngineAccountProfile;
  mediaType: 'video' | 'carousel' | 'image';
  contentType: 'panchang' | 'rashifal' | 'numerology' | 'knowledge';
  language: 'hi' | 'en' | 'common';
  format: string;
  title: string;
  caption: string;
  hashtags: string;
  mediaPaths: string[];
  templateId?: string;
  deityKey?: string;
  contentHash: string;
  retryNumber?: number;
  extraRecentItems?: Array<{ accountId: number | null; contentHash: string; caption: string; accountLabel: string }>;
  ytQuotaRemaining?: number;
  ytQuotaSummary?: string;
}

export interface TransportPublishResult {
  remotePostId: string;
  remoteUrl: string;
  apiEndpoint: string;
  httpMethod: string;
  httpStatus: number;
  latencyMs: number;
  rateLimitHeaders?: Record<string, unknown>;
  metaUsagePct?: number;
  payloadPreview?: Record<string, unknown>;
}

export interface FaultInjectionOptions {
  injectRateLimit429?: boolean;
  injectMetaUsage90?: boolean;
  injectExpiredToken?: boolean;
  injectIgFetchTimeout?: boolean;
  injectYoutubeQuota?: boolean;
  injectPolicyStrike?: boolean;
  injectCrashRecovery?: boolean;
}

export interface PublishTransport {
  mode: PublishMode;
  publish: (ctx: EnginePublishContext & { formattedText: string; hashtagsUsed: string[] }) => Promise<TransportPublishResult>;
}

export interface PipelineExecutionOutcome {
  attemptId: number;
  correlationId: string;
  status: PublishAttemptStatus;
  errorClass: ErrorClass;
  errorMessage: string | null;
  remotePostId: string | null;
  remoteUrl: string | null;
  similarityScore: number;
  latencyMs: number;
  shouldAutoPauseAccount: boolean;
  shouldPolicyLock: boolean;
  retryable: boolean;
  nextRetryAt: string | null;
  metaUsagePct?: number;
}

function getMockEndpointForPlatform(platform: SocialPlatform, mediaType: string, handle: string): string {
  const safeHandle = encodeURIComponent((handle || 'account').replace(/^@/, ''));
  if (platform === 'youtube') return 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
  if (platform === 'instagram') return `https://graph.facebook.com/v21.0/${safeHandle}/${mediaType === 'video' ? 'media (REELS)' : 'media'}`;
  if (platform === 'facebook') return `https://graph.facebook.com/v21.0/${safeHandle}/${mediaType === 'video' ? 'videos' : 'photos'}`;
  return 'https://api.twitter.com/2/tweets';
}

export function createSimulatedTransport(faults: FaultInjectionOptions = {}, seedOffset = 0): PublishTransport {
  return {
    mode: 'simulation',
    async publish(ctx) {
      const start = Date.now();
      const endpoint = getMockEndpointForPlatform(ctx.account.platform, ctx.mediaType, ctx.account.handle);
      const slotNum = ctx.account.id + seedOffset;

      // Deterministic fault injection on representative accounts so admins can inspect exact failure traces
      if (faults.injectPolicyStrike && slotNum % 19 === 0) {
        const err = new Error('Platform policy risk: automated spam / reused content strike detected.');
        (err as Error & { httpStatus?: number }).httpStatus = 403;
        throw err;
      }
      if (faults.injectExpiredToken && ctx.account.platform === 'facebook' && slotNum % 7 === 0) {
        const err = new Error('Error validating access token: Session has expired (OAuth 401).');
        (err as Error & { httpStatus?: number }).httpStatus = 401;
        throw err;
      }
      if (faults.injectYoutubeQuota && ctx.account.platform === 'youtube' && slotNum % 5 === 0) {
        const err = new Error(`YouTube daily project quota reached for project "${ctx.account.gcpProjectId}" (10000/10000 units).`);
        (err as Error & { httpStatus?: number }).httpStatus = 403;
        throw err;
      }
      if (faults.injectRateLimit429 && slotNum % 6 === 0) {
        const err = new Error('HTTP 429 Too Many Requests: Rate limit active, retry after backoff.');
        (err as Error & { httpStatus?: number }).httpStatus = 429;
        throw err;
      }
      if (faults.injectIgFetchTimeout && ctx.account.platform === 'instagram' && slotNum % 4 === 0) {
        const err = new Error('Instagram container processing timed out while fetching public HTTPS media URL.');
        (err as Error & { httpStatus?: number }).httpStatus = 504;
        throw err;
      }
      if (faults.injectCrashRecovery && slotNum % 17 === 0) {
        const err = new Error('Simulated worker lease timeout / crash recovery — re-queued safely without duplicate post.');
        (err as Error & { httpStatus?: number }).httpStatus = 503;
        throw err;
      }

      const fakeId = `sim_${ctx.account.platform}_${crypto.randomBytes(4).toString('hex')}`;
      const fakeUrl =
        ctx.account.platform === 'youtube'
          ? `https://youtube.com/shorts/${fakeId}`
          : ctx.account.platform === 'instagram'
            ? `https://instagram.com/reel/${fakeId}/`
            : ctx.account.platform === 'facebook'
              ? `https://facebook.com/${fakeId}`
              : `https://x.com/i/web/status/${fakeId}`;

      const mockUsage = faults.injectMetaUsage90 && (ctx.account.platform === 'facebook' || ctx.account.platform === 'instagram') && slotNum % 3 === 0 ? 92 : 18 + (slotNum % 35);

      return {
        remotePostId: fakeId,
        remoteUrl: fakeUrl,
        apiEndpoint: endpoint,
        httpMethod: 'POST',
        httpStatus: 200,
        latencyMs: Math.max(40, 120 + (slotNum % 260) + (Date.now() - start)),
        rateLimitHeaders:
          ctx.account.platform === 'facebook' || ctx.account.platform === 'instagram'
            ? { 'x-app-usage': { call_count: mockUsage, total_cputime: Math.max(5, mockUsage - 12), total_time: Math.max(8, mockUsage - 8) } }
            : { 'x-quota-project': ctx.account.gcpProjectId },
        metaUsagePct: ctx.account.platform === 'facebook' || ctx.account.platform === 'instagram' ? mockUsage : undefined,
        payloadPreview: {
          title: ctx.title.slice(0, 80),
          mediaType: ctx.mediaType,
          hashtagsCount: ctx.hashtagsUsed.length,
          captionChars: ctx.formattedText.length,
        },
      };
    },
  };
}

export function createDryRunTransport(): PublishTransport {
  return {
    mode: 'dry_run',
    async publish(ctx) {
      const fakeId = `dry_${ctx.queueId ?? 0}_${crypto.randomBytes(3).toString('hex')}`;
      return {
        remotePostId: fakeId,
        remoteUrl: `dry-run://${ctx.account.platform}/${ctx.account.id}/${ctx.jobId}`,
        apiEndpoint: getMockEndpointForPlatform(ctx.account.platform, ctx.mediaType, ctx.account.handle),
        httpMethod: 'DRY_RUN',
        httpStatus: 200,
        latencyMs: 12,
        rateLimitHeaders: { mode: 'dry_run' },
      };
    },
  };
}

/**
 * Single shared 9-step Publishing Engine used identically by:
 * - Live production posting (LiveApiTransport)
 * - Production Dry-Run mode (createDryRunTransport)
 * - 1:1 Fleet Simulator (createSimulatedTransport)
 */
export async function executePublishPipeline(
  db: Database.Database,
  ctx: EnginePublishContext,
  transport: PublishTransport,
  hooks?: {
    onMetaUsagePct?: (accountId: number, pct: number) => void;
    onFailureState?: (accountId: number, outcome: PipelineExecutionOutcome) => void;
    onSuccessState?: (accountId: number) => void;
    skipDbDuplicateCheck?: boolean;
  }
): Promise<PipelineExecutionOutcome> {
  const startedAt = Date.now();
  const { attemptId, correlationId } = startPublishAttempt(db, {
    runId: ctx.runId,
    mode: transport.mode,
    queueId: ctx.queueId,
    jobId: ctx.jobId,
    accountId: ctx.account.id,
    accountLabel: ctx.account.accountLabel,
    accountHandle: ctx.account.handle,
    platform: ctx.account.platform,
    mediaType: ctx.mediaType,
    contentType: ctx.contentType,
    language: ctx.language,
    templateId: ctx.templateId,
    deityKey: ctx.deityKey,
    contentHash: ctx.contentHash,
    title: ctx.title,
    caption: ctx.caption,
    retryNumber: ctx.retryNumber ?? 0,
  });

  const finishSkip = (
    stepName: 'RULE_CHECKED' | 'CAP_AND_COOLDOWN' | 'SIMILARITY_CHECK' | 'ASSET_READY' | 'TOKEN_VALID',
    errorClass: ErrorClass,
    message: string,
    status: PublishAttemptStatus = 'SKIPPED',
    similarityScore = 0
  ): PipelineExecutionOutcome => {
    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName,
      stepStatus: status === 'POLICY_STOPPED' ? 'error' : 'warn',
      message,
    });
    completePublishAttempt(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      platform: ctx.account.platform,
      accountLabel: ctx.account.accountLabel,
      status,
      similarityScore,
      latencyMs: Date.now() - startedAt,
      errorClass,
      errorCode: errorClass,
      errorMessage: message,
    });
    return {
      attemptId,
      correlationId,
      status,
      errorClass,
      errorMessage: message,
      remotePostId: null,
      remoteUrl: null,
      similarityScore,
      latencyMs: Date.now() - startedAt,
      shouldAutoPauseAccount: false,
      shouldPolicyLock: status === 'POLICY_STOPPED',
      retryable: false,
      nextRetryAt: null,
    };
  };

  // Step 1: QUEUED
  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'QUEUED',
    stepStatus: 'ok',
    message: `Picked up ${ctx.mediaType.toUpperCase()} (${ctx.contentType}/${ctx.language}) for ${ctx.account.accountLabel}.`,
    details: { jobId: ctx.jobId, dateIst: ctx.dateIst, retryNumber: ctx.retryNumber ?? 0 },
  });

  // Step 2: RULE_CHECKED (account enabled, ToS, policy lock, health breaker, rest day)
  if (!ctx.account.isEnabled) {
    return finishSkip('RULE_CHECKED', 'VALIDATION', `Account "${ctx.account.accountLabel}" is disabled.`);
  }
  if (ctx.account.policyPaused) {
    return finishSkip('RULE_CHECKED', 'POLICY_RISK', `Account "${ctx.account.accountLabel}" is locked for policy review.`, 'POLICY_STOPPED');
  }
  if (ctx.account.isPausedByHealth) {
    return finishSkip('RULE_CHECKED', 'VALIDATION', `Account "${ctx.account.accountLabel}" is auto-paused by health circuit breaker (${ctx.account.consecutiveFailures} failures).`);
  }
  if (!ctx.account.tosComplianceAck) {
    return finishSkip('RULE_CHECKED', 'VALIDATION', 'Platform ToS acknowledgment missing.');
  }
  if (isAccountRestDay(ctx.account.restDays, ctx.dateIst)) {
    return finishSkip('RULE_CHECKED', 'VALIDATION', `Rest day configured for ${ctx.account.accountLabel} on ${ctx.dateIst}.`);
  }
  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'RULE_CHECKED',
    stepStatus: 'ok',
    message: `Enabled, ToS acknowledged, circuit breaker clear, not a rest day.`,
  });

  // Step 3: CAP_AND_COOLDOWN (warm-up ramp, Meta rate-limit usage throttle, YouTube per-project quota, spacing)
  const warmup = computeEffectiveDailyCap({
    dailyCap: ctx.account.dailyCap,
    warmupEnabled: ctx.account.warmupEnabled,
    warmupStartedAt: ctx.account.warmupStartedAt,
    createdAt: ctx.account.createdAt,
  });

  if (ctx.account.rateLimitUsagePct >= 90 && (ctx.account.platform === 'facebook' || ctx.account.platform === 'instagram')) {
    return finishSkip(
      'CAP_AND_COOLDOWN',
      'RATE_LIMIT',
      `Meta API usage throttle active (${ctx.account.rateLimitUsagePct}% >= 90%). Deferred safely.`
    );
  }

  if (transport.mode === 'live' && ctx.account.postsLast24h >= warmup.effectiveDailyCap) {
    return finishSkip(
      'CAP_AND_COOLDOWN',
      'RATE_LIMIT',
      `Effective daily cap reached (${ctx.account.postsLast24h}/${warmup.effectiveDailyCap}; warm-up stage: ${warmup.warmupStage}).`
    );
  }

  if (transport.mode === 'live' && ctx.account.lastPublishedAt) {
    const elapsedMin = (Date.now() - new Date(ctx.account.lastPublishedAt).getTime()) / 60000;
    if (elapsedMin < ctx.account.minIntervalMinutes) {
      const waitMin = Math.ceil(ctx.account.minIntervalMinutes - elapsedMin);
      return finishSkip(
        'CAP_AND_COOLDOWN',
        'RATE_LIMIT',
        `Spacing cooldown active: ${waitMin}m remaining (min gap ${ctx.account.minIntervalMinutes}m).`
      );
    }
  }

  if (ctx.account.platform === 'youtube' && typeof ctx.ytQuotaRemaining === 'number' && ctx.ytQuotaRemaining < 1) {
    return finishSkip(
      'CAP_AND_COOLDOWN',
      'QUOTA_EXCEEDED',
      ctx.ytQuotaSummary || `YouTube daily quota exhausted for GCP project "${ctx.account.gcpProjectId}".`
    );
  }

  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'CAP_AND_COOLDOWN',
    stepStatus: ctx.account.rateLimitUsagePct >= 75 ? 'warn' : 'ok',
    message: `Posts 24h: ${ctx.account.postsLast24h}/${warmup.effectiveDailyCap} (warm-up: ${warmup.warmupStage}) · Min gap: ${ctx.account.minIntervalMinutes}m · API usage: ${ctx.account.rateLimitUsagePct}%`,
    details: { effectiveDailyCap: warmup.effectiveDailyCap, warmupStage: warmup.warmupStage, gcpProjectId: ctx.account.gcpProjectId },
  });

  // Step 4: SIMILARITY_CHECK (cross-account anti-spam guard)
  const sim = hooks?.skipDbDuplicateCheck
    ? checkCrossAccountDuplicateRisk(db, {
        accountId: ctx.account.id,
        platform: ctx.account.platform,
        contentHash: ctx.contentHash,
        caption: ctx.caption,
        extraRecentItems: ctx.extraRecentItems,
        lookbackDays: 0,
      })
    : checkCrossAccountDuplicateRisk(db, {
        accountId: ctx.account.id,
        platform: ctx.account.platform,
        contentHash: ctx.contentHash,
        caption: ctx.caption,
        extraRecentItems: ctx.extraRecentItems,
      });

  if (sim.exactDuplicate) {
    if (transport.mode === 'live') {
      return finishSkip('SIMILARITY_CHECK', 'DUPLICATE_RISK', sim.reason || 'Duplicate content across sibling accounts blocked.', 'SKIPPED', sim.maxSimilarity);
    }
    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'SIMILARITY_CHECK',
      stepStatus: 'warn',
      message: `${sim.reason} (flagged in ${transport.mode})`,
      details: { similarityScore: sim.maxSimilarity, matchedAccount: sim.matchedAccountLabel },
    });
  } else if (sim.reason) {
    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'SIMILARITY_CHECK',
      stepStatus: 'warn',
      message: sim.reason,
      details: { similarityScore: sim.maxSimilarity, matchedAccount: sim.matchedAccountLabel },
    });
  } else {
    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'SIMILARITY_CHECK',
      stepStatus: 'ok',
      message: `Unique content check passed (max similarity ${Math.round(sim.maxSimilarity * 100)}%).`,
      details: { similarityScore: sim.maxSimilarity },
    });
  }

  // Step 5: ASSET_READY
  const policy = PLATFORM_POLICIES[ctx.account.platform];
  if (transport.mode === 'live' && ctx.account.platform !== 'instagram') {
    if (!ctx.mediaPaths.length || !ctx.mediaPaths[0] || !fs.existsSync(ctx.mediaPaths[0])) {
      return finishSkip('ASSET_READY', 'VALIDATION', `Media file missing on disk for job ${ctx.jobId}.`);
    }
  }
  if (transport.mode === 'live' && policy.requiresPublicHttpsUrl) {
    const appUrl = config.appUrl || '';
    if (!appUrl.startsWith('https://') || appUrl.includes('localhost') || appUrl.includes('127.0.0.1')) {
      return finishSkip('ASSET_READY', 'VALIDATION', 'Instagram Graph API requires a public https:// APP_URL.');
    }
  }
  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'ASSET_READY',
    stepStatus: 'ok',
    message: `${ctx.mediaType.toUpperCase()} asset verified for ${ctx.account.platform.toUpperCase()} (${ctx.format}).`,
    details: { filesCount: ctx.mediaPaths.length || 1, requiresPublicHttpsUrl: policy.requiresPublicHttpsUrl },
  });

  // Step 6: TOKEN_VALID
  const tokenStatus = computeTokenExpiryStatus(ctx.account.tokenExpiresAt);
  if (transport.mode === 'live' && !ctx.account.configured) {
    return finishSkip('TOKEN_VALID', 'AUTH_EXPIRED', 'OAuth/API credentials are not configured for this account.');
  }
  if (transport.mode === 'live' && tokenStatus.tokenAlertLevel === 'expired') {
    return finishSkip('TOKEN_VALID', 'AUTH_EXPIRED', `OAuth token expired on ${ctx.account.tokenExpiresAt}. Re-authenticate account.`);
  }
  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'TOKEN_VALID',
    stepStatus: tokenStatus.tokenAlertLevel === 'critical_2d' || tokenStatus.tokenAlertLevel === 'warn_7d' ? 'warn' : 'ok',
    message:
      tokenStatus.tokenDaysLeft !== null
        ? `Credentials present · Token expires in ${tokenStatus.tokenDaysLeft} day(s).`
        : 'Credentials present (expiry date not tracked).',
    details: { tokenAlertLevel: tokenStatus.tokenAlertLevel, tokenDaysLeft: tokenStatus.tokenDaysLeft },
  });

  // Step 7: PAYLOAD_PREPARED
  const combinedHashtags = [
    ctx.hashtags,
    ctx.account.hashtagPack.length > 0 ? ctx.account.hashtagPack.join(' ') : '',
  ]
    .filter(Boolean)
    .join(' ');
  const finalCaption = [ctx.caption, ctx.account.ctaVariant].filter(Boolean).join('\n\n');
  const formatted = formatCompliantPostCopy({
    platform: ctx.account.platform,
    caption: finalCaption,
    hashtags: combinedHashtags,
  });
  recordPublishStep(db, {
    attemptId,
    correlationId,
    mode: transport.mode,
    stepName: 'PAYLOAD_PREPARED',
    stepStatus: 'ok',
    message: `Formatted copy: ${formatted.text.length}/${policy.maxCaptionLength} chars · ${formatted.hashtagsUsed.length}/${policy.maxHashtags} hashtags.`,
    details: {
      templateId: ctx.templateId || '',
      deityKey: ctx.deityKey || '',
      niche: ctx.account.accountNiche || 'general',
    },
  });

  // Step 8: PUBLISH_REQUEST
  const reqStarted = Date.now();
  try {
    const res = await transport.publish({
      ...ctx,
      formattedText: formatted.text,
      hashtagsUsed: formatted.hashtagsUsed,
    });
    const reqLatency = res.latencyMs || Date.now() - reqStarted;
    if (typeof res.metaUsagePct === 'number' && hooks?.onMetaUsagePct) {
      hooks.onMetaUsagePct(ctx.account.id, res.metaUsagePct);
    }

    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'PUBLISH_REQUEST',
      stepStatus: typeof res.metaUsagePct === 'number' && res.metaUsagePct >= 75 ? 'warn' : 'ok',
      message: `${res.httpMethod} ${res.apiEndpoint} → HTTP ${res.httpStatus} (${reqLatency}ms)`,
      details: {
        remotePostId: res.remotePostId,
        rateLimitHeaders: res.rateLimitHeaders || {},
        payloadPreview: res.payloadPreview || {},
      },
      latencyMs: reqLatency,
    });

    // Step 9: VERIFIED
    const finalStatus: PublishAttemptStatus = transport.mode === 'live' ? 'PUBLISHED' : 'SIMULATED_OK';
    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'VERIFIED',
      stepStatus: 'ok',
      message:
        transport.mode === 'live'
          ? `Published & verified on ${ctx.account.platform.toUpperCase()}: ${res.remotePostId}`
          : `[${transport.mode.toUpperCase()}] Completed full 9-step pipeline cleanly (zero live API calls).`,
      details: { remoteUrl: res.remoteUrl },
    });

    completePublishAttempt(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      platform: ctx.account.platform,
      accountLabel: ctx.account.accountLabel,
      status: finalStatus,
      similarityScore: sim.maxSimilarity,
      apiEndpoint: res.apiEndpoint,
      httpMethod: res.httpMethod,
      httpStatus: res.httpStatus,
      latencyMs: Date.now() - startedAt,
      rateLimitHeaders: res.rateLimitHeaders,
      remotePostId: res.remotePostId,
      remoteUrl: res.remoteUrl,
    });

    if (hooks?.onSuccessState) hooks.onSuccessState(ctx.account.id);

    return {
      attemptId,
      correlationId,
      status: finalStatus,
      errorClass: 'NONE',
      errorMessage: null,
      remotePostId: res.remotePostId,
      remoteUrl: res.remoteUrl,
      similarityScore: sim.maxSimilarity,
      latencyMs: Date.now() - startedAt,
      shouldAutoPauseAccount: false,
      shouldPolicyLock: false,
      retryable: false,
      nextRetryAt: null,
      metaUsagePct: res.metaUsagePct,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const httpStatus = (err as { httpStatus?: number }).httpStatus ?? null;
    const classified = classifyPublishError(msg, httpStatus);
    const nextAttempt = (ctx.retryNumber ?? 0) + 1;
    const shouldRetry = classified.retryable && nextAttempt < 3;
    const backoffMin = classified.errorClass === 'RATE_LIMIT' ? 30 * nextAttempt : 15 * nextAttempt;
    const nextRetryAt = shouldRetry ? new Date(Date.now() + backoffMin * 60000).toISOString() : null;
    const finalStatus: PublishAttemptStatus = classified.shouldPolicyLock
      ? 'POLICY_STOPPED'
      : shouldRetry
        ? 'RETRYING'
        : 'FAILED';

    recordPublishStep(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      stepName: 'PUBLISH_REQUEST',
      stepStatus: 'error',
      message: `${classified.errorClass}: ${msg}`,
      details: { httpStatus, errorCode: classified.errorCode, retryNumber: nextAttempt, nextRetryAt },
      latencyMs: Date.now() - reqStarted,
    });

    completePublishAttempt(db, {
      attemptId,
      correlationId,
      mode: transport.mode,
      platform: ctx.account.platform,
      accountLabel: ctx.account.accountLabel,
      status: finalStatus,
      similarityScore: sim.maxSimilarity,
      apiEndpoint: getMockEndpointForPlatform(ctx.account.platform, ctx.mediaType, ctx.account.handle),
      httpMethod: 'POST',
      httpStatus,
      latencyMs: Date.now() - startedAt,
      errorClass: classified.errorClass,
      errorCode: classified.errorCode,
      errorMessage: msg,
      nextRetryAt,
    });

    const outcome: PipelineExecutionOutcome = {
      attemptId,
      correlationId,
      status: finalStatus,
      errorClass: classified.errorClass,
      errorMessage: msg,
      remotePostId: null,
      remoteUrl: null,
      similarityScore: sim.maxSimilarity,
      latencyMs: Date.now() - startedAt,
      shouldAutoPauseAccount: classified.shouldAutoPauseAccount,
      shouldPolicyLock: classified.shouldPolicyLock,
      retryable: shouldRetry,
      nextRetryAt,
    };

    if (hooks?.onFailureState) hooks.onFailureState(ctx.account.id, outcome);
    return outcome;
  }
}

// ---------------- 1:1 60-ACCOUNT FLEET SIMULATOR ----------------
const FLEET_NICHES = [
  'Daily Panchang & Shubh Muhurat',
  'Mesh to Meen Rashifal Insights',
  'Vedic Remedies & Mantras',
  'Numerology & Mulank Guide',
  'Vastu Shastra & Home Energy',
  'Graha Gochar & Transit Alerts',
  'Festival & Vrat Calendar',
  'Spiritual Motivation & Gita',
];

const FLEET_REGIONS = ['North India', 'Delhi NCR', 'Mumbai', 'Jaipur', 'Varanasi', 'Bengaluru', 'Punjab', 'Gujarat', 'MP', 'Bihar'];

function buildVirtualFleet60(dateIst: string): EngineAccountProfile[] {
  const fleet: EngineAccountProfile[] = [];
  const platforms: Array<{ platform: SocialPlatform; count: number; prefix: string; formats: Array<'video' | 'carousel' | 'image'>; dailyCap: number; minGap: number }> = [
    { platform: 'youtube', count: 20, prefix: 'YT Channel', formats: ['video'], dailyCap: 5, minGap: 60 },
    { platform: 'facebook', count: 20, prefix: 'FB Page', formats: ['video', 'carousel', 'image'], dailyCap: 6, minGap: 45 },
    { platform: 'instagram', count: 20, prefix: 'IG Account', formats: ['video', 'carousel', 'image'], dailyCap: 5, minGap: 45 },
  ];

  let id = 1001;
  for (const group of platforms) {
    for (let i = 1; i <= group.count; i++) {
      const lang: 'hi' | 'en' | 'common' = i % 3 === 0 ? 'en' : i % 5 === 0 ? 'common' : 'hi';
      const gcpProj = group.platform === 'youtube' ? `dashamarg-yt-proj-${Math.ceil(i / 5)}` : 'default';
      const ageOffsetDays = i <= 4 ? 3 : i <= 8 ? 10 : 45;
      const createdAt = new Date(Date.now() - ageOffsetDays * 86400000).toISOString();
      const tokenDays = i % 11 === 0 ? 4 : i % 9 === 0 ? 12 : 48;
      fleet.push({
        id: id++,
        platform: group.platform,
        accountLabel: `${group.prefix} #${String(i).padStart(2, '0')} (${FLEET_REGIONS[(i - 1) % FLEET_REGIONS.length]})`,
        handle: `@dashamarg_${group.platform.slice(0, 2)}_${String(i).padStart(2, '0')}`,
        languageScope: lang,
        contentTypes: ['panchang', 'rashifal', 'numerology', 'knowledge'],
        allowedFormats: group.formats,
        configured: true,
        dailyCap: group.dailyCap,
        minIntervalMinutes: group.minGap,
        windowStartIst: '06:00',
        windowEndIst: '20:00',
        jitterMinutes: 15,
        isEnabled: true,
        isPausedByHealth: false,
        policyPaused: false,
        consecutiveFailures: 0,
        tosComplianceAck: true,
        tokenExpiresAt: new Date(Date.now() + tokenDays * 86400000).toISOString().slice(0, 10),
        gcpProjectId: gcpProj,
        warmupEnabled: true,
        warmupStartedAt: createdAt,
        createdAt,
        accountNiche: FLEET_NICHES[(i - 1) % FLEET_NICHES.length],
        watermarkLabel: `DM-${group.platform.slice(0, 2).toUpperCase()}${i}`,
        restDays: i % 10 === 0 ? ['sunday'] : [],
        hashtagPack: [`#Dashamarg${FLEET_REGIONS[(i - 1) % FLEET_REGIONS.length].replace(/\s+/g, '')}`, `#Vedic${i}`],
        ctaVariant: lang === 'en' ? `Follow DM-${i} for daily guidance.` : `रोज़ाना मार्गदर्शन के लिए DM-${i} को फॉलो करें।`,
        rateLimitUsagePct: 10 + ((i * 7) % 45),
        postsLast24h: i % 8 === 0 ? 1 : 0,
      });
    }
  }
  void dateIst;
  return fleet;
}

export interface FleetSimulationSummary {
  runId: string;
  createdAt: string;
  dateIst: string;
  fleetMode: 'virtual_60' | 'real_accounts';
  faults: FaultInjectionOptions;
  totalAccounts: number;
  totalAttempts: number;
  simulatedOk: number;
  skipped: number;
  retrying: number;
  failed: number;
  policyStopped: number;
  duplicateAudit: {
    uniqueTemplatesUsed: number;
    uniqueHashesUsed: number;
    duplicateHashCollisions: number;
    avgSimilarityPct: number;
    maxSimilarityPct: number;
  };
  byPlatform: Record<string, { total: number; ok: number; skipped: number; retrying: number; failed: number; policyStopped: number }>;
  durationMs: number;
}

const FLEET_SIM_LATEST_KEY = 'autopilot_fleet_sim_latest';

export function getLatestFleetSimulation(db: Database.Database): FleetSimulationSummary | null {
  const row = db.prepare(`SELECT value FROM app_settings WHERE key = ?`).get(FLEET_SIM_LATEST_KEY) as { value: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.value) as FleetSimulationSummary;
  } catch {
    return null;
  }
}

export async function runFleetSimulation(
  db: Database.Database,
  params: {
    dateIst: string;
    fleetMode: 'virtual_60' | 'real_accounts';
    realProfiles?: EngineAccountProfile[];
    faults?: FaultInjectionOptions;
    templateRotation?: Partial<TemplateRotationConfig>;
  }
): Promise<FleetSimulationSummary> {
  const startMs = Date.now();
  const runId = `fleet_${params.dateIst}_${crypto.randomBytes(3).toString('hex')}`;
  const faults: FaultInjectionOptions = params.faults || {};
  const rotation = normalizeTemplateRotationConfig(
    params.templateRotation ? { ...DEFAULT_TEMPLATE_ROTATION, ...params.templateRotation } : DEFAULT_TEMPLATE_ROTATION
  );

  const fleet =
    params.fleetMode === 'real_accounts' && params.realProfiles && params.realProfiles.length > 0
      ? params.realProfiles
      : buildVirtualFleet60(params.dateIst);

  const transport = createSimulatedTransport(faults, 0);
  const usedIds = new Set<string>();
  const recentItems: Array<{ accountId: number | null; contentHash: string; caption: string; accountLabel: string }> = [];
  const usedTemplates = new Set<string>();
  const usedHashes = new Set<string>();

  let simulatedOk = 0;
  let skipped = 0;
  let retrying = 0;
  let failed = 0;
  let policyStopped = 0;
  let duplicateHashCollisions = 0;
  let similaritySum = 0;
  let maxSimilarity = 0;

  const byPlatform: FleetSimulationSummary['byPlatform'] = {};
  const ytProjectCounts = new Map<string, number>();

  for (let i = 0; i < fleet.length; i++) {
    const account = fleet[i];
    const pStat = (byPlatform[account.platform] ||= { total: 0, ok: 0, skipped: 0, retrying: 0, failed: 0, policyStopped: 0 });
    const contentType = account.contentTypes[i % account.contentTypes.length] || 'panchang';
    const mediaType = account.allowedFormats[i % account.allowedFormats.length] || 'video';
    const lang = account.languageScope === 'common' ? (i % 2 === 0 ? 'hi' : 'en') : account.languageScope;

    const pick = pickRotatedTemplate({
      config: rotation,
      seedKey: `${runId}|${account.platform}|${account.id}|${contentType}`,
      usedIdsToday: usedIds,
    });
    usedTemplates.add(pick.template.id);

    // Build genuinely differentiated per-account title & caption (matching Phase 1 anti-ban guidance)
    const uniqueTitle =
      lang === 'en'
        ? `${params.dateIst} ${contentType.toUpperCase()} · ${account.accountNiche} (${account.watermarkLabel || account.id})`
        : `${params.dateIst} ${contentType} मार्गदर्शन · ${account.accountNiche} (${account.watermarkLabel || account.id})`;

    const uniqueCaption =
      lang === 'en'
        ? `Special daily insight for ${account.accountLabel} focused on ${account.accountNiche}. Sacred design #${pick.template.code} (${pick.template.deityName}). Check auspicious timing, remedies, and mindful action steps curated uniquely for slot ${i + 1}.`
        : `${account.accountLabel} के लिए आज का विशेष ${contentType} संदेश — विषय: ${account.accountNiche}। दिव्य टेम्पलेट #${pick.template.code} (${pick.template.deityName}) के साथ शुभ समय, उपाय और सकारात्मक दिशा स्लॉट ${i + 1} हेतु।`;

    const contentHash = crypto
      .createHash('sha256')
      .update(`${params.dateIst}|${account.id}|${pick.template.id}|${contentType}|${account.accountNiche}`)
      .digest('hex')
      .slice(0, 24);

    if (usedHashes.has(contentHash)) duplicateHashCollisions++;
    usedHashes.add(contentHash);

    let ytRemaining: number | undefined;
    let ytSummary: string | undefined;
    if (account.platform === 'youtube') {
      const usedUploads = ytProjectCounts.get(account.gcpProjectId) || 0;
      const maxUploads = Math.floor(10000 / 1600);
      ytRemaining = Math.max(0, maxUploads - usedUploads);
      ytSummary = `YouTube GCP project "${account.gcpProjectId}" quota exhausted (${usedUploads * 1600}/10000 units).`;
    }

    const outcome = await executePublishPipeline(
      db,
      {
        runId,
        jobId: `simjob_${params.dateIst}_${account.id}`,
        dateIst: params.dateIst,
        account,
        mediaType,
        contentType,
        language: lang,
        format: mediaType === 'video' ? 'vertical' : '4:5',
        title: uniqueTitle,
        caption: uniqueCaption,
        hashtags: `#Dashamarg #Astrology #${pick.template.deityKey}`,
        mediaPaths: [],
        templateId: pick.template.id,
        deityKey: pick.template.deityKey,
        contentHash,
        extraRecentItems: recentItems,
        ytQuotaRemaining: ytRemaining,
        ytQuotaSummary: ytSummary,
      },
      transport,
      { skipDbDuplicateCheck: true }
    );

    recentItems.push({ accountId: account.id, contentHash, caption: uniqueCaption, accountLabel: account.accountLabel });
    similaritySum += outcome.similarityScore;
    maxSimilarity = Math.max(maxSimilarity, outcome.similarityScore);

    pStat.total++;
    if (outcome.status === 'SIMULATED_OK' || outcome.status === 'PUBLISHED') {
      simulatedOk++;
      pStat.ok++;
      if (account.platform === 'youtube') {
        ytProjectCounts.set(account.gcpProjectId, (ytProjectCounts.get(account.gcpProjectId) || 0) + 1);
      }
    } else if (outcome.status === 'SKIPPED') {
      skipped++;
      pStat.skipped++;
    } else if (outcome.status === 'RETRYING') {
      retrying++;
      pStat.retrying++;
    } else if (outcome.status === 'POLICY_STOPPED') {
      policyStopped++;
      pStat.policyStopped++;
    } else {
      failed++;
      pStat.failed++;
    }
  }

  const summary: FleetSimulationSummary = {
    runId,
    createdAt: new Date().toISOString(),
    dateIst: params.dateIst,
    fleetMode: params.fleetMode,
    faults,
    totalAccounts: fleet.length,
    totalAttempts: fleet.length,
    simulatedOk,
    skipped,
    retrying,
    failed,
    policyStopped,
    duplicateAudit: {
      uniqueTemplatesUsed: usedTemplates.size,
      uniqueHashesUsed: usedHashes.size,
      duplicateHashCollisions,
      avgSimilarityPct: fleet.length ? Math.round((similaritySum / fleet.length) * 1000) / 10 : 0,
      maxSimilarityPct: Math.round(maxSimilarity * 1000) / 10,
    },
    byPlatform,
    durationMs: Date.now() - startMs,
  };

  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(FLEET_SIM_LATEST_KEY, JSON.stringify(summary));

  return summary;
}
