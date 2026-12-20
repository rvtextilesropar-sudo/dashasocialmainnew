import crypto from 'crypto';
import fs from 'fs';
import type Database from 'better-sqlite3';
import { config } from '../config';
import {
  decryptCredentialPayload,
  encryptCredentialPayload,
  maskSecretValue,
  signPublicMediaToken,
} from '../core/crypto_vault';
import { logStructured } from '../core/logger';

export type SocialPlatform = 'youtube' | 'instagram' | 'facebook' | 'twitter';

export interface PlatformPolicyDefaults {
  dailyCapMax: number;
  recommendedDailyCap: number;
  minIntervalFloorMinutes: number;
  recommendedIntervalMinutes: number;
  maxHashtags: number;
  maxCaptionLength: number;
  requiresPublicHttpsUrl: boolean;
}

export const PLATFORM_POLICIES: Record<SocialPlatform, PlatformPolicyDefaults> = {
  youtube: {
    dailyCapMax: 6, // YouTube Data API v3 upload = 1600 quota units out of 10,000 daily default quota
    recommendedDailyCap: 5,
    minIntervalFloorMinutes: 30,
    recommendedIntervalMinutes: 60,
    maxHashtags: 15,
    maxCaptionLength: 4800,
    requiresPublicHttpsUrl: false,
  },
  instagram: {
    dailyCapMax: 25, // Meta IG Graph API strict rolling 24h published media limit is 25-50
    recommendedDailyCap: 6,
    minIntervalFloorMinutes: 30,
    recommendedIntervalMinutes: 60,
    maxHashtags: 10,
    maxCaptionLength: 2100,
    requiresPublicHttpsUrl: true,
  },
  facebook: {
    dailyCapMax: 20,
    recommendedDailyCap: 10,
    minIntervalFloorMinutes: 20,
    recommendedIntervalMinutes: 45,
    maxHashtags: 10,
    maxCaptionLength: 5000,
    requiresPublicHttpsUrl: false,
  },
  twitter: {
    dailyCapMax: 15, // Anti-spam & API rate pacing for automated astro posts
    recommendedDailyCap: 10,
    minIntervalFloorMinutes: 15,
    recommendedIntervalMinutes: 45,
    maxHashtags: 3,
    maxCaptionLength: 270,
    requiresPublicHttpsUrl: false,
  },
};

export interface PublicSocialAccountView {
  platform: SocialPlatform;
  accountLabel: string;
  isEnabled: boolean;
  configured: boolean;
  source: 'database' | 'environment' | 'none';
  maskedHint: string;
  dailyCap: number;
  minIntervalMinutes: number;
  defaultFormat: 'vertical' | 'landscape' | 'square';
  tosComplianceAck: boolean;
  lastVerifiedAt: string | null;
  lastError: string | null;
  policy: PlatformPolicyDefaults;
  postsLast24h: number;
}

function loadEnvCredentials(platform: SocialPlatform): Record<string, string> | null {
  if (platform === 'youtube') {
    const { YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN } = process.env;
    if (YOUTUBE_CLIENT_ID && YOUTUBE_CLIENT_SECRET && YOUTUBE_REFRESH_TOKEN) {
      return {
        clientId: YOUTUBE_CLIENT_ID,
        clientSecret: YOUTUBE_CLIENT_SECRET,
        refreshToken: YOUTUBE_REFRESH_TOKEN,
        privacyStatus: process.env.YOUTUBE_PRIVACY_STATUS || 'public',
      };
    }
  } else if (platform === 'facebook') {
    const { META_FACEBOOK_PAGE_ID, META_PAGE_ACCESS_TOKEN } = process.env;
    if (META_FACEBOOK_PAGE_ID && META_PAGE_ACCESS_TOKEN) {
      return { pageId: META_FACEBOOK_PAGE_ID, pageAccessToken: META_PAGE_ACCESS_TOKEN };
    }
  } else if (platform === 'instagram') {
    const { META_INSTAGRAM_BUSINESS_ID, META_PAGE_ACCESS_TOKEN } = process.env;
    if (META_INSTAGRAM_BUSINESS_ID && META_PAGE_ACCESS_TOKEN) {
      return { igUserId: META_INSTAGRAM_BUSINESS_ID, accessToken: META_PAGE_ACCESS_TOKEN };
    }
  } else if (platform === 'twitter') {
    const { X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_TOKEN_SECRET } = process.env;
    if (X_API_KEY && X_API_SECRET && X_ACCESS_TOKEN && X_ACCESS_TOKEN_SECRET) {
      return {
        apiKey: X_API_KEY,
        apiSecret: X_API_SECRET,
        accessToken: X_ACCESS_TOKEN,
        accessTokenSecret: X_ACCESS_TOKEN_SECRET,
      };
    }
  }
  return null;
}

export function resolvePlatformCredentials(
  db: Database.Database,
  platform: SocialPlatform
): { creds: Record<string, string> | null; source: 'database' | 'environment' | 'none' } {
  const row = db
    .prepare('SELECT encrypted_credentials FROM social_accounts WHERE platform = ?')
    .get(platform) as { encrypted_credentials: string } | undefined;

  if (row && row.encrypted_credentials && row.encrypted_credentials !== '{}') {
    try {
      const dec = decryptCredentialPayload(row.encrypted_credentials);
      if (Object.values(dec).some((v) => v && v.trim().length > 0)) {
        return { creds: dec, source: 'database' };
      }
    } catch {
      // fall through to env check
    }
  }

  const envCreds = loadEnvCredentials(platform);
  if (envCreds) {
    return { creds: envCreds, source: 'environment' };
  }
  return { creds: null, source: 'none' };
}

export function saveSocialAccountConfig(
  db: Database.Database,
  params: {
    platform: SocialPlatform;
    accountLabel: string;
    isEnabled: boolean;
    credentials?: Record<string, string>;
    dailyCap: number;
    minIntervalMinutes: number;
    defaultFormat: 'vertical' | 'landscape' | 'square';
    tosComplianceAck: boolean;
  }
): void {
  const policy = PLATFORM_POLICIES[params.platform];
  const safeCap = Math.max(1, Math.min(policy.dailyCapMax, Math.round(params.dailyCap)));
  const safeInterval = Math.max(policy.minIntervalFloorMinutes, Math.min(720, Math.round(params.minIntervalMinutes)));

  const existing = db
    .prepare('SELECT encrypted_credentials, masked_hint FROM social_accounts WHERE platform = ?')
    .get(params.platform) as { encrypted_credentials: string; masked_hint: string } | undefined;

  let nextEncrypted = existing?.encrypted_credentials || '{}';
  let nextHint = existing?.masked_hint || '';

  if (params.credentials && Object.values(params.credentials).some((v) => v && v.trim().length > 0)) {
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(params.credentials)) {
      if (typeof v === 'string' && v.trim().length > 0) cleaned[k] = v.trim();
    }
    // Preserve previous secret fields if omitted during partial edit
    if (existing?.encrypted_credentials && existing.encrypted_credentials !== '{}') {
      try {
        const prev = decryptCredentialPayload(existing.encrypted_credentials);
        for (const [k, v] of Object.entries(prev)) {
          if (!cleaned[k]) cleaned[k] = v;
        }
      } catch {
        // ignore stale decrypt
      }
    }
    nextEncrypted = encryptCredentialPayload(cleaned);
    const keySecret =
      cleaned.refreshToken ||
      cleaned.pageAccessToken ||
      cleaned.accessToken ||
      Object.values(cleaned).find(Boolean) ||
      '';
    nextHint = maskSecretValue(keySecret);
  }

  db.prepare(
    `INSERT INTO social_accounts (
       platform, account_label, is_enabled, encrypted_credentials, masked_hint,
       daily_cap, min_interval_minutes, default_format, tos_compliance_ack, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
     ON CONFLICT(platform) DO UPDATE SET
       account_label = excluded.account_label,
       is_enabled = excluded.is_enabled,
       encrypted_credentials = excluded.encrypted_credentials,
       masked_hint = excluded.masked_hint,
       daily_cap = excluded.daily_cap,
       min_interval_minutes = excluded.min_interval_minutes,
       default_format = excluded.default_format,
       tos_compliance_ack = excluded.tos_compliance_ack,
       updated_at = datetime('now')`
  ).run(
    params.platform,
    params.accountLabel.trim(),
    params.isEnabled ? 1 : 0,
    nextEncrypted,
    nextHint,
    safeCap,
    safeInterval,
    params.defaultFormat,
    params.tosComplianceAck ? 1 : 0
  );
}

export function listPublicSocialAccounts(db: Database.Database): PublicSocialAccountView[] {
  const platforms: SocialPlatform[] = ['youtube', 'instagram', 'facebook', 'twitter'];
  const since24h = new Date(Date.now() - 24 * 3600 * 1000).toISOString();

  return platforms.map((platform) => {
    const policy = PLATFORM_POLICIES[platform];
    const row = db.prepare('SELECT * FROM social_accounts WHERE platform = ?').get(platform) as
      | {
          account_label: string;
          is_enabled: number;
          masked_hint: string;
          daily_cap: number;
          min_interval_minutes: number;
          default_format: 'vertical' | 'landscape' | 'square';
          tos_compliance_ack: number;
          last_verified_at: string | null;
          last_error: string | null;
        }
      | undefined;

    const resolved = resolvePlatformCredentials(db, platform);
    const postsLast24h = (
      db
        .prepare(
          `SELECT COUNT(*) as c FROM social_publish_queue
           WHERE platform = ? AND status = 'PUBLISHED' AND published_at >= ?`
        )
        .get(platform, since24h) as { c: number }
    ).c;

    return {
      platform,
      accountLabel: row?.account_label || `${platform.toUpperCase()} Channel`,
      isEnabled: Boolean(row?.is_enabled),
      configured: resolved.source !== 'none',
      source: resolved.source,
      maskedHint:
        row?.masked_hint ||
        (resolved.source === 'environment' && resolved.creds
          ? maskSecretValue(Object.values(resolved.creds)[0])
          : ''),
      dailyCap: row?.daily_cap ?? policy.recommendedDailyCap,
      minIntervalMinutes: row?.min_interval_minutes ?? policy.recommendedIntervalMinutes,
      defaultFormat: row?.default_format || (platform === 'youtube' ? 'vertical' : 'vertical'),
      tosComplianceAck: row ? Boolean(row.tos_compliance_ack) : true,
      lastVerifiedAt: row?.last_verified_at ?? null,
      lastError: row?.last_error ?? null,
      policy,
      postsLast24h,
    };
  });
}

/**
 * Formats caption + hashtags cleanly to obey each platform's character & hashtag spam policies.
 */
export function formatCompliantPostCopy(params: {
  platform: SocialPlatform;
  caption: string;
  hashtags: string;
}): { text: string; hashtagsUsed: string[] } {
  const policy = PLATFORM_POLICIES[params.platform];
  const rawTags = params.hashtags
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.startsWith('#') && t.length > 1);
  const uniqueTags = Array.from(new Set(rawTags)).slice(0, policy.maxHashtags);
  const tagLine = uniqueTags.join(' ');

  const cleanCaption = params.caption.trim();
  const joined = tagLine ? `${cleanCaption}\n\n${tagLine}` : cleanCaption;
  if (joined.length <= policy.maxCaptionLength) {
    return { text: joined, hashtagsUsed: uniqueTags };
  }
  const availableForBody = Math.max(40, policy.maxCaptionLength - tagLine.length - 5);
  const trimmedBody = cleanCaption.slice(0, availableForBody).trim() + '...';
  return {
    text: tagLine ? `${trimmedBody}\n\n${tagLine}` : trimmedBody,
    hashtagsUsed: uniqueTags,
  };
}

/**
 * Pre-flight compliance & Terms-of-Service safety gate run right before any upload:
 * 1. Verifies account has ToS acknowledgment & active credentials
 * 2. Enforces rolling 24h post cap (never exceeds safe platform API thresholds)
 * 3. Enforces minimum inter-post time cooldown (`minIntervalMinutes`)
 * 4. Prevents duplicate upload of the exact same job/media to the same platform
 */
export function validatePublishCompliance(
  db: Database.Database,
  params: {
    platform: SocialPlatform;
    jobId: string;
    mediaPath: string;
    format: string;
  }
): { allowed: boolean; reason?: string; retryAfterMinutes?: number } {
  const account = listPublicSocialAccounts(db).find((a) => a.platform === params.platform);
  if (!account) return { allowed: false, reason: 'Unsupported platform.' };
  if (!account.tosComplianceAck) {
    return { allowed: false, reason: 'Platform Terms-of-Service acknowledgment is required before automated posting.' };
  }
  if (!account.configured) {
    return { allowed: false, reason: `No API credentials saved for ${params.platform}.` };
  }
  if (!fs.existsSync(params.mediaPath)) {
    return { allowed: false, reason: `Rendered MP4 file missing on disk: ${params.mediaPath}` };
  }

  // Duplicate upload check for same render job + platform
  const dup = db
    .prepare(
      `SELECT id FROM social_publish_queue
       WHERE platform = ? AND job_id = ? AND status = 'PUBLISHED' LIMIT 1`
    )
    .get(params.platform, params.jobId);
  if (dup) {
    return { allowed: false, reason: `Video ${params.jobId} was already published to ${params.platform}.` };
  }

  // Daily 24h rolling cap check
  if (account.postsLast24h >= account.dailyCap) {
    return {
      allowed: false,
      reason: `24-hour safe quota reached (${account.postsLast24h}/${account.dailyCap}) for ${params.platform}.`,
      retryAfterMinutes: 120,
    };
  }

  // Minimum spacing check against most recent published post
  const lastPub = db
    .prepare(
      `SELECT published_at FROM social_publish_queue
       WHERE platform = ? AND status = 'PUBLISHED' AND published_at IS NOT NULL
       ORDER BY published_at DESC LIMIT 1`
    )
    .get(params.platform) as { published_at: string } | undefined;

  if (lastPub) {
    const elapsedMin = (Date.now() - new Date(lastPub.published_at).getTime()) / (60 * 1000);
    if (elapsedMin < account.minIntervalMinutes) {
      const waitMin = Math.ceil(account.minIntervalMinutes - elapsedMin);
      return {
        allowed: false,
        reason: `Anti-spam pacing cooldown active for ${params.platform}: ${waitMin}m remaining before next upload.`,
        retryAfterMinutes: waitMin,
      };
    }
  }

  // Instagram Graph API specifically requires a public HTTPS URL so Meta servers can pull Reels MP4
  if (params.platform === 'instagram') {
    const appUrl = config.appUrl;
    if (!appUrl || !appUrl.startsWith('https://') || appUrl.includes('localhost') || appUrl.includes('127.0.0.1')) {
      return {
        allowed: false,
        reason:
          'Instagram Graph API requires a public HTTPS APP_URL so Meta servers can pull your MP4 Reels video. Use a deployed HTTPS URL in APP_URL.',
      };
    }
  }

  return { allowed: true };
}

// ---------------- OAUTH 1.0A SIGNER FOR X / TWITTER ----------------
function percentEncode(str: string): string {
  return encodeURIComponent(str).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
}

export function buildOAuth1Header(params: {
  method: 'GET' | 'POST';
  url: string;
  apiKey: string;
  apiSecret: string;
  accessToken: string;
  accessTokenSecret: string;
  extraParams?: Record<string, string>;
}): string {
  const oauthParams: Record<string, string> = {
    oauth_consumer_key: params.apiKey,
    oauth_nonce: crypto.randomBytes(16).toString('hex'),
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: params.accessToken,
    oauth_version: '1.0',
  };

  const allParams: Record<string, string> = { ...oauthParams, ...(params.extraParams || {}) };
  const sortedKeys = Object.keys(allParams).sort();
  const paramString = sortedKeys.map((k) => `${percentEncode(k)}=${percentEncode(allParams[k])}`).join('&');
  const baseUrl = params.url.split('?')[0];
  const baseString = `${params.method.toUpperCase()}&${percentEncode(baseUrl)}&${percentEncode(paramString)}`;
  const signingKey = `${percentEncode(params.apiSecret)}&${percentEncode(params.accessTokenSecret)}`;
  const signature = crypto.createHmac('sha1', signingKey).update(baseString).digest('base64');

  const headerPairs = Object.entries({ ...oauthParams, oauth_signature: signature })
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => `${percentEncode(k)}="${percentEncode(v)}"`)
    .join(', ');

  return `OAuth ${headerPairs}`;
}

// ---------------- CONNECTION VERIFICATION ----------------
export async function verifySocialAccountConnection(
  db: Database.Database,
  platform: SocialPlatform
): Promise<{ ok: boolean; accountLabel?: string; details: string }> {
  const { creds } = resolvePlatformCredentials(db, platform);
  if (!creds) {
    return { ok: false, details: `No credentials configured for ${platform}.` };
  }

  try {
    if (platform === 'youtube') {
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
      const tokenJson = (await tokenRes.json()) as { access_token?: string; error_description?: string; error?: string };
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || tokenJson.error || 'OAuth refresh token rejected by Google.');
      }
      const chanRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const chanJson = (await chanRes.json()) as { items?: Array<{ snippet?: { title?: string } }>; error?: { message?: string } };
      if (!chanRes.ok || !chanJson.items?.length) {
        throw new Error(chanJson.error?.message || 'Unable to read YouTube channel details.');
      }
      const label = chanJson.items[0].snippet?.title || 'YouTube Channel';
      db.prepare(`UPDATE social_accounts SET account_label = ?, last_verified_at = datetime('now'), last_error = NULL WHERE platform = 'youtube'`).run(label);
      return { ok: true, accountLabel: label, details: `Connected to YouTube channel: ${label}` };
    }

    if (platform === 'facebook') {
      const pageId = creds.pageId || '';
      const token = creds.pageAccessToken || '';
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}?fields=id,name&access_token=${encodeURIComponent(token)}`
      );
      const data = (await res.json()) as { id?: string; name?: string; error?: { message?: string } };
      if (!res.ok || !data.id) {
        throw new Error(data.error?.message || 'Facebook Page verification failed.');
      }
      const label = data.name || `Page ${data.id}`;
      db.prepare(`UPDATE social_accounts SET account_label = ?, last_verified_at = datetime('now'), last_error = NULL WHERE platform = 'facebook'`).run(label);
      return { ok: true, accountLabel: label, details: `Connected to Facebook Page: ${label}` };
    }

    if (platform === 'instagram') {
      const igId = creds.igUserId || '';
      const token = creds.accessToken || creds.pageAccessToken || '';
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}?fields=id,username&access_token=${encodeURIComponent(token)}`
      );
      const data = (await res.json()) as { id?: string; username?: string; error?: { message?: string } };
      if (!res.ok || !data.id) {
        throw new Error(data.error?.message || 'Instagram Business verification failed.');
      }
      const label = data.username ? `@${data.username}` : `IG ${data.id}`;
      db.prepare(`UPDATE social_accounts SET account_label = ?, last_verified_at = datetime('now'), last_error = NULL WHERE platform = 'instagram'`).run(label);
      return { ok: true, accountLabel: label, details: `Connected to Instagram Business: ${label}` };
    }

    // X / Twitter
    const url = 'https://api.twitter.com/2/users/me';
    const authHeader = buildOAuth1Header({
      method: 'GET',
      url,
      apiKey: creds.apiKey || '',
      apiSecret: creds.apiSecret || '',
      accessToken: creds.accessToken || '',
      accessTokenSecret: creds.accessTokenSecret || '',
    });
    const res = await fetch(url, { headers: { Authorization: authHeader } });
    const data = (await res.json()) as { data?: { username?: string }; detail?: string; title?: string };
    if (!res.ok || !data.data?.username) {
      throw new Error(data.detail || data.title || 'X/Twitter OAuth 1.0a verification failed.');
    }
    const label = `@${data.data.username}`;
    db.prepare(`UPDATE social_accounts SET account_label = ?, last_verified_at = datetime('now'), last_error = NULL WHERE platform = 'twitter'`).run(label);
    return { ok: true, accountLabel: label, details: `Connected to X account: ${label}` };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    db.prepare(`UPDATE social_accounts SET last_error = ? WHERE platform = ?`).run(msg, platform);
    return { ok: false, details: msg };
  }
}

// ---------------- OFFICIAL PLATFORM PUBLISHERS ----------------
export async function publishVideoToPlatform(
  db: Database.Database,
  params: {
    platform: SocialPlatform;
    jobId: string;
    title: string;
    caption: string;
    hashtags: string;
    mediaPath: string;
    format: string;
  }
): Promise<{ remotePostId: string; remoteUrl: string }> {
  const compliance = validatePublishCompliance(db, {
    platform: params.platform,
    jobId: params.jobId,
    mediaPath: params.mediaPath,
    format: params.format,
  });
  if (!compliance.allowed) {
    throw new Error(compliance.reason || 'Blocked by platform compliance rules.');
  }

  const { creds } = resolvePlatformCredentials(db, params.platform);
  if (!creds) throw new Error(`Credentials unavailable for ${params.platform}`);

  const formatted = formatCompliantPostCopy({
    platform: params.platform,
    caption: params.caption,
    hashtags: params.hashtags,
  });
  const mp4Buffer = fs.readFileSync(params.mediaPath);

  if (params.platform === 'youtube') {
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
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'YouTube OAuth token refresh failed.');
    }

    const ytTitle = (params.format === 'vertical' && !params.title.includes('#Shorts')
      ? `${params.title} #Shorts`
      : params.title
    ).slice(0, 100);

    const initRes = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Length': String(mp4Buffer.length),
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
      }
    );
    const uploadUrl = initRes.headers.get('location');
    if (!initRes.ok || !uploadUrl) {
      const errTxt = await initRes.text();
      throw new Error(`YouTube upload session failed: ${errTxt.slice(0, 200)}`);
    }

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': 'video/mp4',
        'Content-Length': String(mp4Buffer.length),
      },
      body: mp4Buffer,
    });
    const uploaded = (await uploadRes.json()) as { id?: string; error?: { message?: string } };
    if (!uploadRes.ok || !uploaded.id) {
      throw new Error(uploaded.error?.message || 'YouTube MP4 upload failed.');
    }
    return {
      remotePostId: uploaded.id,
      remoteUrl:
        params.format === 'vertical'
          ? `https://www.youtube.com/shorts/${uploaded.id}`
          : `https://www.youtube.com/watch?v=${uploaded.id}`,
    };
  }

  if (params.platform === 'facebook') {
    const fd = new FormData();
    fd.append('access_token', creds.pageAccessToken || '');
    fd.append('title', params.title.slice(0, 120));
    fd.append('description', formatted.text);
    fd.append('source', new Blob([mp4Buffer], { type: 'video/mp4' }), `${params.jobId}.mp4`);

    const fbRes = await fetch(`https://graph-video.facebook.com/v21.0/${encodeURIComponent(creds.pageId || '')}/videos`, {
      method: 'POST',
      body: fd,
    });
    const fbJson = (await fbRes.json()) as { id?: string; error?: { message?: string } };
    if (!fbRes.ok || !fbJson.id) {
      throw new Error(fbJson.error?.message || 'Facebook Page video upload failed.');
    }
    return {
      remotePostId: fbJson.id,
      remoteUrl: `https://www.facebook.com/${creds.pageId}/videos/${fbJson.id}`,
    };
  }

  if (params.platform === 'instagram') {
    const igId = creds.igUserId || '';
    const token = creds.accessToken || creds.pageAccessToken || '';
    const exp = Math.floor(Date.now() / 1000) + 1800;
    const sig = signPublicMediaToken(params.jobId, exp);
    const publicVideoUrl = `${config.appUrl}/api/v1/public-media/${encodeURIComponent(params.jobId)}?exp=${exp}&sig=${sig}`;

    const createRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        media_type: 'REELS',
        video_url: publicVideoUrl,
        caption: formatted.text,
        share_to_feed: 'true',
        access_token: token,
      }),
    });
    const createJson = (await createRes.json()) as { id?: string; error?: { message?: string } };
    if (!createRes.ok || !createJson.id) {
      throw new Error(createJson.error?.message || 'Instagram Reels container creation failed.');
    }

    // Poll until Meta finishes ingesting the MP4 (max ~45s)
    let ready = false;
    for (let i = 0; i < 15; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const statusRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(createJson.id)}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
      );
      const statusJson = (await statusRes.json()) as { status_code?: string; status?: string };
      if (statusJson.status_code === 'FINISHED') {
        ready = true;
        break;
      }
      if (statusJson.status_code === 'ERROR') {
        throw new Error(`Instagram container failed processing: ${statusJson.status || 'ERROR'}`);
      }
    }
    if (!ready) throw new Error('Instagram Reels container processing timed out.');

    const pubRes = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(igId)}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ creation_id: createJson.id, access_token: token }),
    });
    const pubJson = (await pubRes.json()) as { id?: string; error?: { message?: string } };
    if (!pubRes.ok || !pubJson.id) {
      throw new Error(pubJson.error?.message || 'Instagram Reels publish failed.');
    }
    return {
      remotePostId: pubJson.id,
      remoteUrl: `https://www.instagram.com/reel/${pubJson.id}/`,
    };
  }

  // X / Twitter v1.1 Chunked Media Upload + v2 Tweet
  const uploadUrl = 'https://upload.twitter.com/1.1/media/upload.json';
  const initParams = {
    command: 'INIT',
    total_bytes: String(mp4Buffer.length),
    media_type: 'video/mp4',
    media_category: 'tweet_video',
  };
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
  const initJson = (await initRes.json()) as { media_id_string?: string; errors?: Array<{ message?: string }> };
  if (!initRes.ok || !initJson.media_id_string) {
    throw new Error(initJson.errors?.[0]?.message || 'X/Twitter media INIT failed.');
  }

  const mediaId = initJson.media_id_string;
  const chunkSize = 2 * 1024 * 1024;
  let segmentIndex = 0;
  for (let offset = 0; offset < mp4Buffer.length; offset += chunkSize) {
    const chunk = mp4Buffer.subarray(offset, offset + chunkSize);
    const fd = new FormData();
    fd.append('command', 'APPEND');
    fd.append('media_id', mediaId);
    fd.append('segment_index', String(segmentIndex++));
    fd.append('media', new Blob([chunk], { type: 'video/mp4' }), 'video.mp4');

    const appendRes = await fetch(uploadUrl, {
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
    if (!appendRes.ok) {
      throw new Error(`X/Twitter media APPEND failed (HTTP ${appendRes.status}).`);
    }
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
  const finJson = (await finRes.json()) as {
    processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } };
  };
  if (!finRes.ok) {
    throw new Error('X/Twitter media FINALIZE failed.');
  }

  if (finJson.processing_info) {
    let state = finJson.processing_info.state;
    let waitSec = finJson.processing_info.check_after_secs || 3;
    for (let i = 0; i < 12 && (state === 'pending' || state === 'in_progress'); i++) {
      await new Promise((r) => setTimeout(r, waitSec * 1000));
      const statusUrl = `${uploadUrl}?command=STATUS&media_id=${encodeURIComponent(mediaId)}`;
      const stRes = await fetch(statusUrl, {
        headers: {
          Authorization: buildOAuth1Header({
            method: 'GET',
            url: uploadUrl,
            apiKey: creds.apiKey || '',
            apiSecret: creds.apiSecret || '',
            accessToken: creds.accessToken || '',
            accessTokenSecret: creds.accessTokenSecret || '',
            extraParams: { command: 'STATUS', media_id: mediaId },
          }),
        },
      });
      const stJson = (await stRes.json()) as {
        processing_info?: { state: string; check_after_secs?: number; error?: { message?: string } };
      };
      state = stJson.processing_info?.state || 'succeeded';
      waitSec = stJson.processing_info?.check_after_secs || 3;
      if (state === 'failed') {
        throw new Error(stJson.processing_info?.error?.message || 'X/Twitter video processing failed.');
      }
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
    body: JSON.stringify({
      text: formatted.text,
      media: { media_ids: [mediaId] },
    }),
  });
  const tweetJson = (await tweetRes.json()) as { data?: { id?: string }; detail?: string; title?: string };
  if (!tweetRes.ok || !tweetJson.data?.id) {
    throw new Error(tweetJson.detail || tweetJson.title || 'X/Twitter v2 tweet creation failed.');
  }

  logStructured('info', 'social_published', { platform: 'twitter', remoteId: tweetJson.data.id });
  return {
    remotePostId: tweetJson.data.id,
    remoteUrl: `https://x.com/i/web/status/${tweetJson.data.id}`,
  };
}
