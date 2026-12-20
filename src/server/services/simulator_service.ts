import crypto from 'crypto';
import type Database from 'better-sqlite3';
import { config } from '../config';
import {
  DEFAULT_TEMPLATE_ROTATION,
  normalizeTemplateRotationConfig,
  pickRotatedTemplate,
  rerollTemplate,
  TemplateRotationConfig,
} from '../../shared/templateRotation';
import {
  DEFAULT_VIDEO_DESIGN_PREFERENCES,
  resolveTemplateBackdropKey,
  resolveVideoTemplate,
  VideoTemplateId,
} from '../../shared/videoDesignSystem';
import {
  CarouselContentType,
  CarouselLanguage,
  generateCarouselOrImageDeck,
} from '../engines/carousel_engine';
import {
  formatCompliantPostCopy,
  PLATFORM_POLICIES,
  SocialPlatform,
} from '../engines/social_publisher';
import {
  buildRichSlidesForContent,
  cancelVideoBatchJobs,
  enqueueSingleVideoRender,
  startDailyVideoBatch,
  THREE_RASHI_PRESET_GROUPS,
} from './auto_pipeline_service';
import {
  AccountLanguageScope,
  AccountMediaFormat,
  computeStaggeredIstSlot,
  getAutopilotConfig,
  getNowIstParts,
  listSocialProfiles,
  logAutomationEvent,
  SocialAccountProfileView,
} from './autopilot_service';
import { getAppSetting, getLocationById } from './factory_service';
import { RASHIS } from '../engines/ephemeris_engine';
import type { VideoSlideSpec } from '../engines/video_engine';

const SIMULATOR_STORAGE_KEY = 'autopilot_simulator_latest';

export interface ReadinessCheckItem {
  key: string;
  label: string;
  passed: boolean;
  severity: 'ok' | 'warn' | 'blocker';
  detail: string;
}

export interface SimulationItem {
  id: string;
  slotIndex: number;
  scheduledIstTime: string;
  scheduledUtcIso: string;
  mediaType: AccountMediaFormat;
  contentType: CarouselContentType;
  signOrNumber: string;
  rashiMode?: 'single' | 'triple';
  tripleSigns?: string[];
  language: AccountLanguageScope;
  format: '4:5' | '1:1' | '16:9' | 'vertical' | 'landscape' | 'square';
  platform: SocialPlatform;
  accountId: number | null;
  accountLabel: string;
  accountHandle: string;
  isVirtualPreview: boolean;
  // Rotation & design metadata
  templateId: VideoTemplateId;
  templateCode: string;
  templateName: string;
  deityKey: string;
  deityName: string;
  backdropKey: string;
  themeTone: 'light' | 'dark';
  accentColor: string;
  bgPrimaryColor: string;
  rotationReason: string;
  poolSize: number;
  // Copy & compliance
  title: string;
  caption: string;
  hashtags: string;
  formattedPostText: string;
  hashtagsUsed: string[];
  captionLength: number;
  maxCaptionLength: number;
  hashtagCount: number;
  maxHashtags: number;
  copyCompliant: boolean;
  // Generated assets
  deckId?: number;
  deckKey?: string;
  slideCount?: number;
  videoJobId?: string;
  videoJobStatus?: string;
  videoJobProgress?: number;
  videoJobError?: string | null;
  previewSlides?: VideoSlideSpec[];
  // Status & readiness
  status: 'READY' | 'RENDERING' | 'SIMULATED_OK' | 'WOULD_SKIP' | 'NEEDS_SETUP' | 'FAILED';
  statusNote: string;
  readinessChecks: ReadinessCheckItem[];
}

export interface SimulationPlan {
  simId: string;
  dryRun: true;
  createdAt: string;
  lastDryRunPublishAt: string | null;
  dateIst: string;
  locationId: string;
  locationName: string;
  rotation: TemplateRotationConfig;
  options: {
    languages: AccountLanguageScope[];
    contentTypes: Array<'panchang' | 'rashifal' | 'numerology'>;
    includeCarousels: boolean;
    includeImages: boolean;
    includeVideos: boolean;
    renderRealVideos: boolean;
    signMode: 'top3' | 'triple4' | 'all12' | 'none';
  };
  stats: {
    totalSlots: number;
    carouselCount: number;
    imageCount: number;
    videoCount: number;
    uniqueTemplatesUsed: number;
    lightCount: number;
    darkCount: number;
    simulatedOkCount: number;
    needsSetupCount: number;
    wouldSkipCount: number;
    connectedProfilesCount: number;
    publicHttpsReady: boolean;
  };
  items: SimulationItem[];
}

export interface RunSimulationParams {
  dateIst?: string;
  locationId?: string;
  languages?: AccountLanguageScope[];
  contentTypes?: Array<'panchang' | 'rashifal' | 'numerology'>;
  includeCarousels?: boolean;
  includeImages?: boolean;
  includeVideos?: boolean;
  renderRealVideos?: boolean;
  signMode?: 'top3' | 'triple4' | 'all12' | 'none';
  rotation?: Partial<TemplateRotationConfig>;
}

function saveSimulationPlan(db: Database.Database, plan: SimulationPlan): void {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(SIMULATOR_STORAGE_KEY, JSON.stringify(plan));
}

function recomputePlanStats(
  plan: SimulationPlan,
  connectedProfilesCount: number,
  publicHttpsReady: boolean
): SimulationPlan {
  const uniqueTpl = new Set(plan.items.map((i) => i.templateId));
  let lightCount = 0;
  let darkCount = 0;
  let carouselCount = 0;
  let imageCount = 0;
  let videoCount = 0;
  let simulatedOkCount = 0;
  let needsSetupCount = 0;
  let wouldSkipCount = 0;

  for (const item of plan.items) {
    if (item.themeTone === 'light') lightCount++;
    else darkCount++;
    if (item.mediaType === 'carousel') carouselCount++;
    else if (item.mediaType === 'image') imageCount++;
    else videoCount++;

    if (item.status === 'SIMULATED_OK') simulatedOkCount++;
    else if (item.status === 'NEEDS_SETUP') needsSetupCount++;
    else if (item.status === 'WOULD_SKIP' || item.status === 'FAILED') wouldSkipCount++;
  }

  return {
    ...plan,
    stats: {
      totalSlots: plan.items.length,
      carouselCount,
      imageCount,
      videoCount,
      uniqueTemplatesUsed: uniqueTpl.size,
      lightCount,
      darkCount,
      simulatedOkCount,
      needsSetupCount,
      wouldSkipCount,
      connectedProfilesCount,
      publicHttpsReady,
    },
  };
}

function buildReadinessChecks(params: {
  profile: SocialAccountProfileView | null;
  platform: SocialPlatform;
  daySlotIndex: number;
  copyCompliant: boolean;
  captionLength: number;
  maxCaptionLength: number;
  hashtagCount: number;
  maxHashtags: number;
  publicHttpsReady: boolean;
}): ReadinessCheckItem[] {
  const checks: ReadinessCheckItem[] = [];
  const policy = PLATFORM_POLICIES[params.platform];

  if (!params.profile) {
    checks.push({
      key: 'account_connected',
      label: 'Account Connected',
      passed: false,
      severity: 'warn',
      detail: `Virtual preview slot — connect a ${params.platform.toUpperCase()} account in Daily Auto-Post before going live.`,
    });
  } else {
    checks.push({
      key: 'account_connected',
      label: 'Account Enabled',
      passed: params.profile.isEnabled && !params.profile.isPausedByHealth,
      severity: params.profile.isEnabled && !params.profile.isPausedByHealth ? 'ok' : 'blocker',
      detail: !params.profile.isEnabled
        ? 'Account is paused/disabled in Daily Auto-Post.'
        : params.profile.isPausedByHealth
          ? `Paused by health guard (${params.profile.consecutiveFailures} failures).`
          : `Active (${params.profile.accountLabel}).`,
    });

    checks.push({
      key: 'credentials',
      label: 'API Credentials',
      passed: params.profile.configured,
      severity: params.profile.configured ? 'ok' : 'blocker',
      detail: params.profile.configured
        ? `Configured (${params.profile.maskedHint || 'token saved'}).`
        : 'Missing OAuth/API tokens — required before live posting.',
    });

    const projectedCount = params.profile.postsLast24h + params.daySlotIndex + 1;
    checks.push({
      key: 'daily_cap',
      label: 'Daily Post Cap',
      passed: projectedCount <= params.profile.dailyCap,
      severity: projectedCount <= params.profile.dailyCap ? 'ok' : 'blocker',
      detail: `${projectedCount}/${params.profile.dailyCap} posts in 24h window.`,
    });

    checks.push({
      key: 'cooldown',
      label: 'Spacing Interval',
      passed: params.profile.minIntervalMinutes >= policy.minIntervalFloorMinutes,
      severity: params.profile.minIntervalMinutes >= policy.minIntervalFloorMinutes ? 'ok' : 'warn',
      detail: `${params.profile.minIntervalMinutes} min minimum gap (platform floor: ${policy.minIntervalFloorMinutes} min).`,
    });
  }

  checks.push({
    key: 'copy_compliance',
    label: 'Caption & Hashtags',
    passed: params.copyCompliant,
    severity: params.copyCompliant ? 'ok' : 'warn',
    detail: `${params.captionLength}/${params.maxCaptionLength} chars · ${params.hashtagCount}/${params.maxHashtags} hashtags.`,
  });

  if (policy.requiresPublicHttpsUrl) {
    checks.push({
      key: 'https_url',
      label: 'Public HTTPS Media URL',
      passed: params.publicHttpsReady,
      severity: params.publicHttpsReady ? 'ok' : 'blocker',
      detail: params.publicHttpsReady
        ? 'Public HTTPS APP_URL is configured for Instagram fetching.'
        : 'Instagram Graph API requires a public https:// APP_URL to fetch media.',
    });
  }

  return checks;
}

function pickTargetAccountForItem(params: {
  profiles: SocialAccountProfileView[];
  mediaType: AccountMediaFormat;
  contentType: CarouselContentType;
  language: AccountLanguageScope;
  slotSeed: number;
}): { profile: SocialAccountProfileView | null; platform: SocialPlatform; isVirtualPreview: boolean } {
  const matching = params.profiles.filter(
    (p) =>
      p.isEnabled &&
      !p.isPausedByHealth &&
      p.allowedFormats.includes(params.mediaType) &&
      (p.contentTypes.length === 0 || p.contentTypes.includes(params.contentType)) &&
      (p.languageScope === 'common' || p.languageScope === params.language || params.language === 'common')
  );

  if (matching.length > 0) {
    const chosen = matching[params.slotSeed % matching.length];
    return { profile: chosen, platform: chosen.platform, isVirtualPreview: false };
  }

  // Fallback virtual preview platform rotation so users can inspect every platform before adding real tokens
  const fallbackPlatforms: SocialPlatform[] =
    params.mediaType === 'video'
      ? ['youtube', 'instagram', 'facebook', 'twitter']
      : params.mediaType === 'carousel'
        ? ['instagram', 'facebook']
        : ['instagram', 'facebook', 'twitter'];
  const platform = fallbackPlatforms[params.slotSeed % fallbackPlatforms.length];
  return { profile: null, platform, isVirtualPreview: true };
}

function computeStatusFromChecks(
  checks: ReadinessCheckItem[],
  isVirtual: boolean,
  isRendering: boolean
): { status: SimulationItem['status']; note: string } {
  if (isRendering) {
    return { status: 'RENDERING', note: 'Rendering real MP4 in background — live preview active.' };
  }
  const blocker = checks.find((c) => !c.passed && c.severity === 'blocker');
  if (blocker) {
    return { status: 'NEEDS_SETUP', note: `${blocker.label}: ${blocker.detail}` };
  }
  if (isVirtual) {
    return {
      status: 'READY',
      note: 'Preview ready (virtual slot — no connected account matched this format yet).',
    };
  }
  return { status: 'READY', note: 'Ready for DRY RUN posting check.' };
}

function enrichPlanWithLiveJobs(db: Database.Database, plan: SimulationPlan): SimulationPlan {
  const jobIds = plan.items.map((i) => i.videoJobId).filter((id): id is string => Boolean(id));
  if (jobIds.length === 0) return plan;

  const jobRows = new Map<
    string,
    { status: string; progress: number; error_message: string | null }
  >();
  const stmt = db.prepare(`SELECT job_id, status, progress, error_message FROM render_jobs WHERE job_id = ?`);
  for (const jobId of jobIds) {
    const row = stmt.get(jobId) as
      | { job_id: string; status: string; progress: number; error_message: string | null }
      | undefined;
    if (row) {
      jobRows.set(row.job_id, {
        status: row.status,
        progress: row.progress,
        error_message: row.error_message,
      });
    }
  }

  let changed = false;
  const items = plan.items.map((item) => {
    if (!item.videoJobId) return item;
    const live = jobRows.get(item.videoJobId);
    if (!live) return item;
    const nextItem = {
      ...item,
      videoJobStatus: live.status,
      videoJobProgress: live.progress,
      videoJobError: live.error_message,
    };
    if (live.status === 'COMPLETED' && item.status === 'RENDERING') {
      const hasBlocker = item.readinessChecks.some((c) => !c.passed && c.severity === 'blocker');
      nextItem.status = hasBlocker ? 'NEEDS_SETUP' : 'READY';
      nextItem.statusNote = hasBlocker
        ? item.statusNote
        : 'Real MP4 video rendered and ready to preview.';
      changed = true;
    } else if (live.status === 'CANCELLED' && item.status !== 'WOULD_SKIP') {
      nextItem.status = 'WOULD_SKIP';
      nextItem.statusNote = 'Stopped by user — click Start Simulation Now to generate again.';
      changed = true;
    } else if (live.status === 'FAILED' && item.status !== 'FAILED') {
      nextItem.status = 'FAILED';
      nextItem.statusNote = `Video render failed: ${live.error_message || 'Unknown FFmpeg error'}`;
      changed = true;
    } else if (
      live.status !== item.videoJobStatus ||
      live.progress !== item.videoJobProgress
    ) {
      changed = true;
    }
    return nextItem;
  });

  if (!changed) return plan;
  const profiles = listSocialProfiles(db);
  const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));
  const updated = recomputePlanStats({ ...plan, items }, profiles.filter((p) => p.isEnabled).length, publicHttpsReady);
  saveSimulationPlan(db, updated);
  return updated;
}

export function getLatestSimulation(db: Database.Database): SimulationPlan | null {
  const row = db
    .prepare(`SELECT value FROM app_settings WHERE key = ?`)
    .get(SIMULATOR_STORAGE_KEY) as { value: string } | undefined;
  if (!row) return null;
  try {
    const parsed = JSON.parse(row.value) as SimulationPlan;
    return enrichPlanWithLiveJobs(db, parsed);
  } catch {
    return null;
  }
}

export async function runAutomationSimulation(
  db: Database.Database,
  params: RunSimulationParams
): Promise<SimulationPlan> {
  const auto = getAutopilotConfig(db);
  const loc = getLocationById(db, params.locationId);
  const dateIst =
    params.dateIst && /^\d{4}-\d{2}-\d{2}$/.test(params.dateIst)
      ? params.dateIst
      : getNowIstParts().dateIst;

  const languages: AccountLanguageScope[] =
    params.languages && params.languages.length > 0 ? params.languages : ['hi', 'en'];
  const contentTypes: Array<'panchang' | 'rashifal' | 'numerology'> =
    params.contentTypes && params.contentTypes.length > 0
      ? params.contentTypes
      : ['panchang', 'rashifal', 'numerology'];

  const includeCarousels = params.includeCarousels ?? true;
  const includeImages = params.includeImages ?? true;
  const includeVideos = params.includeVideos ?? true;
  const renderRealVideos = Boolean(params.renderRealVideos && includeVideos);
  const signMode = params.signMode || 'top3';
  const rotation = normalizeTemplateRotationConfig(
    params.rotation ? { ...DEFAULT_TEMPLATE_ROTATION, ...params.rotation } : auto.templateRotation
  );

  const profiles = listSocialProfiles(db);
  const enabledProfiles = profiles.filter((p) => p.isEnabled);
  const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));
  const simId = `sim_${dateIst}_${crypto.randomBytes(3).toString('hex')}`;
  const usedIdsToday = new Set<string>();

  const prevRunRow = db
    .prepare(
      `SELECT summary_json FROM automation_runs WHERE run_type = 'daily_autopilot' AND date_ist < ? ORDER BY date_ist DESC LIMIT 1`
    )
    .get(dateIst) as { summary_json: string } | undefined;
  const previousDayLastId = (() => {
    try {
      return prevRunRow?.summary_json
        ? ((JSON.parse(prevRunRow.summary_json) as { lastTemplateId?: string }).lastTemplateId || null)
        : null;
    } catch {
      return null;
    }
  })();

  const rawItems: Omit<SimulationItem, 'slotIndex' | 'scheduledIstTime' | 'scheduledUtcIso'>[] = [];
  const platformSlotCounter = new Map<string, number>();
  let globalSeed = 0;

  const addItem = (base: {
    id: string;
    mediaType: AccountMediaFormat;
    contentType: CarouselContentType;
    signOrNumber: string;
    rashiMode?: 'single' | 'triple';
    tripleSigns?: string[];
    language: AccountLanguageScope;
    format: SimulationItem['format'];
    pick: ReturnType<typeof pickRotatedTemplate>;
    title: string;
    caption: string;
    hashtags: string;
    deckId?: number;
    deckKey?: string;
    slideCount?: number;
    videoJobId?: string;
    videoJobStatus?: string;
    videoJobProgress?: number;
    previewSlides?: VideoSlideSpec[];
  }) => {
    const target = pickTargetAccountForItem({
      profiles,
      mediaType: base.mediaType,
      contentType: base.contentType,
      language: base.language,
      slotSeed: globalSeed++,
    });
    const policy = PLATFORM_POLICIES[target.platform];
    const formatted = formatCompliantPostCopy({
      platform: target.platform,
      caption: base.caption,
      hashtags: base.hashtags,
    });
    const counterKey = target.profile ? `acc:${target.profile.id}` : `virt:${target.platform}`;
    const daySlotIdx = platformSlotCounter.get(counterKey) || 0;
    platformSlotCounter.set(counterKey, daySlotIdx + 1);

    const copyCompliant =
      formatted.text.length <= policy.maxCaptionLength &&
      formatted.hashtagsUsed.length <= policy.maxHashtags;

    const checks = buildReadinessChecks({
      profile: target.profile,
      platform: target.platform,
      daySlotIndex: daySlotIdx,
      copyCompliant,
      captionLength: formatted.text.length,
      maxCaptionLength: policy.maxCaptionLength,
      hashtagCount: formatted.hashtagsUsed.length,
      maxHashtags: policy.maxHashtags,
      publicHttpsReady,
    });

    const isRendering = Boolean(base.videoJobId && base.videoJobStatus !== 'COMPLETED');
    const st = computeStatusFromChecks(checks, target.isVirtualPreview, isRendering);

    rawItems.push({
      id: base.id,
      mediaType: base.mediaType,
      contentType: base.contentType,
      signOrNumber: base.signOrNumber,
      rashiMode: base.rashiMode,
      tripleSigns: base.tripleSigns,
      language: base.language,
      format: base.format,
      platform: target.platform,
      accountId: target.profile?.id ?? null,
      accountLabel: target.profile?.accountLabel || `${target.platform.toUpperCase()} Preview Slot`,
      accountHandle: target.profile?.handle || '@not-connected-yet',
      isVirtualPreview: target.isVirtualPreview,
      templateId: base.pick.template.id,
      templateCode: base.pick.template.code,
      templateName: base.pick.template.name,
      deityKey: base.pick.template.deityKey,
      deityName: base.pick.template.deityName,
      backdropKey: base.pick.backdropKey,
      themeTone: base.pick.themeTone,
      accentColor: base.pick.template.colors.accent,
      bgPrimaryColor: base.pick.template.colors.bgPrimary,
      rotationReason: base.pick.reason,
      poolSize: base.pick.poolSize,
      title: base.title,
      caption: base.caption,
      hashtags: base.hashtags,
      formattedPostText: formatted.text,
      hashtagsUsed: formatted.hashtagsUsed,
      captionLength: formatted.text.length,
      maxCaptionLength: policy.maxCaptionLength,
      hashtagCount: formatted.hashtagsUsed.length,
      maxHashtags: policy.maxHashtags,
      copyCompliant,
      deckId: base.deckId,
      deckKey: base.deckKey,
      slideCount: base.slideCount,
      videoJobId: base.videoJobId,
      videoJobStatus: base.videoJobStatus,
      videoJobProgress: base.videoJobProgress,
      videoJobError: null,
      previewSlides: base.previewSlides,
      status: st.status,
      statusNote: st.note,
      readinessChecks: checks,
    });
  };

  // 1) Carousels (real PNG decks rendered instantly!)
  if (includeCarousels) {
    for (const lang of languages) {
      for (const ct of contentTypes) {
        const signOrNumber = ct === 'rashifal' ? 'all12' : ct === 'numerology' ? 'all9' : 'daily';
        const pick = pickRotatedTemplate({
          config: rotation,
          seedKey: `${simId}|carousel|${dateIst}|${lang}|${ct}|${signOrNumber}`,
          usedIdsToday,
          previousDayLastId,
        });
        const deck = await generateCarouselOrImageDeck(db, {
          date: dateIst,
          locationId: loc.id,
          mediaType: 'carousel',
          contentType: ct,
          signOrNumber,
          language: lang as CarouselLanguage,
          format: '4:5',
          themeId: pick.template.id,
        });
        addItem({
          id: `item_${crypto.randomBytes(4).toString('hex')}`,
          mediaType: 'carousel',
          contentType: ct,
          signOrNumber,
          language: lang,
          format: '4:5',
          pick,
          title: deck.title,
          caption: deck.caption,
          hashtags: deck.hashtags,
          deckId: deck.id,
          deckKey: deck.deckKey,
          slideCount: deck.slideCount,
        });
      }
    }
  }

  // 2) Single Image cards (real PNG rendered instantly!)
  if (includeImages) {
    for (const lang of languages) {
      const targetImageTypes = contentTypes.includes('panchang')
        ? (['panchang', ...(contentTypes.includes('rashifal') ? ['rashifal'] : [])] as Array<'panchang' | 'rashifal'>)
        : contentTypes.slice(0, 1);

      for (const ct of targetImageTypes) {
        const signOrNumber = ct === 'rashifal' ? 'mesh' : 'daily';
        const pick = pickRotatedTemplate({
          config: rotation,
          seedKey: `${simId}|image|${dateIst}|${lang}|${ct}|${signOrNumber}`,
          usedIdsToday,
          previousDayLastId,
        });
        const deck = await generateCarouselOrImageDeck(db, {
          date: dateIst,
          locationId: loc.id,
          mediaType: 'image',
          contentType: ct,
          signOrNumber,
          language: lang as CarouselLanguage,
          format: '4:5',
          themeId: pick.template.id,
        });
        addItem({
          id: `item_${crypto.randomBytes(4).toString('hex')}`,
          mediaType: 'image',
          contentType: ct,
          signOrNumber,
          language: lang,
          format: '4:5',
          pick,
          title: deck.title,
          caption: deck.caption,
          hashtags: deck.hashtags,
          deckId: deck.id,
          deckKey: deck.deckKey,
          slideCount: deck.slideCount,
        });
      }
    }
  }

  // 3) Videos (instant LiveVideoPreview slides + optional real FFmpeg MP4 render queue)
  if (includeVideos) {
    const videoLangs = Array.from(
      new Set(languages.map((l) => (l === 'en' ? 'en' : 'hi')))
    ) as Array<'hi' | 'en'>;
    const savedDesign = {
      ...DEFAULT_VIDEO_DESIGN_PREFERENCES,
      ...getAppSetting<Record<string, unknown>>(db, 'videoDesign', {}),
    };

    for (const lang of videoLangs) {
      const overrideTemplatesBySign: Record<string, VideoTemplateId> = {};
      const videoSpecs: Array<{
        contentType: 'panchang' | 'rashifal';
        signOrNumber: string;
        rashiMode: 'single' | 'triple';
        tripleSigns?: string[];
        batchIndex?: number;
        pick: ReturnType<typeof pickRotatedTemplate>;
      }> = [];

      if (contentTypes.includes('panchang')) {
        const pick = pickRotatedTemplate({
          config: rotation,
          seedKey: `${simId}|video|${dateIst}|${lang}|panchang|daily`,
          usedIdsToday,
          previousDayLastId,
        });
        videoSpecs.push({
          contentType: 'panchang',
          signOrNumber: 'daily',
          rashiMode: 'single',
          pick,
        });
        overrideTemplatesBySign['panchang:daily'] = pick.template.id;
      }

      if (contentTypes.includes('rashifal') && signMode !== 'none') {
        if (signMode === 'triple4') {
          THREE_RASHI_PRESET_GROUPS.forEach((group, idx) => {
            const signKey = `3rashi_${idx + 1}`;
            const pick = pickRotatedTemplate({
              config: rotation,
              seedKey: `${simId}|video|${dateIst}|${lang}|rashifal|${signKey}`,
              usedIdsToday,
              previousDayLastId,
            });
            videoSpecs.push({
              contentType: 'rashifal',
              signOrNumber: signKey,
              rashiMode: 'triple',
              tripleSigns: [...group],
              batchIndex: idx,
              pick,
            });
            overrideTemplatesBySign[`rashifal:${signKey}`] = pick.template.id;
          });
        } else {
          const slugs =
            signMode === 'top3'
              ? ['mesh', 'vrishabh', 'singh']
              : RASHIS.map((r) => r.slug);
          for (const slug of slugs) {
            const pick = pickRotatedTemplate({
              config: rotation,
              seedKey: `${simId}|video|${dateIst}|${lang}|rashifal|${slug}`,
              usedIdsToday,
              previousDayLastId,
            });
            videoSpecs.push({
              contentType: 'rashifal',
              signOrNumber: slug,
              rashiMode: 'single',
              pick,
            });
            overrideTemplatesBySign[`rashifal:${slug}`] = pick.template.id;
          }
        }
      }

      let realJobBySign = new Map<string, string>();
      if (renderRealVideos && videoSpecs.length > 0) {
        const batch = startDailyVideoBatch(db, {
          date: dateIst,
          locationId: loc.id,
          language: lang,
          format: 'vertical',
          animationPresetId: (savedDesign.currentAnimationId || savedDesign.defaultAnimationId || 'cinematic') as
            | 'cinematic'
            | 'devotional'
            | 'dynamic'
            | 'minimal',
          includePanchang: contentTypes.includes('panchang'),
          signMode: contentTypes.includes('rashifal') ? signMode : 'none',
          autoQueueSocial: false,
          autoQueueMultiAccount: false,
          dryRun: true,
          templateRotation: rotation,
          overrideTemplatesBySign,
        });
        for (const jobId of batch.jobIds) {
          const matchedSpec = videoSpecs.find((sp) => {
            const escapedSign = sp.signOrNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            return new RegExp(`^auto_\\d{4}-\\d{2}-\\d{2}_${escapedSign}_[0-9a-f]+$`).test(jobId);
          });
          if (matchedSpec) {
            realJobBySign.set(matchedSpec.signOrNumber, jobId);
          }
        }
      }

      for (const spec of videoSpecs) {
        const built = buildRichSlidesForContent(db, {
          date: dateIst,
          locationId: loc.id,
          contentType: spec.contentType,
          signOrNumber: spec.signOrNumber,
          language: lang,
          slideDurationSec: 4,
          rashiMode: spec.rashiMode,
          tripleSigns: spec.tripleSigns,
          batchIndex: spec.batchIndex,
          claimHook: false,
        });
        const jobId = realJobBySign.get(spec.signOrNumber);
        addItem({
          id: `item_${crypto.randomBytes(4).toString('hex')}`,
          mediaType: 'video',
          contentType: spec.contentType,
          signOrNumber: spec.signOrNumber,
          rashiMode: spec.rashiMode,
          tripleSigns: spec.tripleSigns,
          language: lang,
          format: 'vertical',
          pick: spec.pick,
          title: built.title,
          caption: built.defaultCaption || built.title,
          hashtags: built.defaultHashtags,
          videoJobId: jobId,
          videoJobStatus: jobId ? 'QUEUED' : undefined,
          videoJobProgress: jobId ? 0 : undefined,
          previewSlides: built.slides,
        });
      }
    }
  }

  // Compute staggered IST schedule slots across the configured Auto-Pilot window
  const totalSlots = Math.max(1, rawItems.length);
  const scheduledItems: SimulationItem[] = rawItems.map((raw, idx) => {
    const slot = computeStaggeredIstSlot({
      dateIst,
      windowStartIst: auto.windowStartIst || '06:00',
      windowEndIst: auto.windowEndIst || '20:00',
      slotIndex: idx,
      totalSlots,
      minIntervalMinutes: 20,
      jitterMinutes: 8,
      seedKey: `${simId}|${idx}|${raw.mediaType}|${raw.platform}`,
    });
    return {
      ...raw,
      slotIndex: idx,
      scheduledIstTime: slot.istTime,
      scheduledUtcIso: slot.utcIso,
    };
  });

  scheduledItems.sort((a, b) => a.scheduledUtcIso.localeCompare(b.scheduledUtcIso));
  scheduledItems.forEach((item, idx) => {
    item.slotIndex = idx;
  });

  const plan = recomputePlanStats(
    {
      simId,
      dryRun: true,
      createdAt: new Date().toISOString(),
      lastDryRunPublishAt: null,
      dateIst,
      locationId: loc.id,
      locationName: loc.name,
      rotation,
      options: {
        languages,
        contentTypes,
        includeCarousels,
        includeImages,
        includeVideos,
        renderRealVideos,
        signMode,
      },
      stats: {
        totalSlots: 0,
        carouselCount: 0,
        imageCount: 0,
        videoCount: 0,
        uniqueTemplatesUsed: 0,
        lightCount: 0,
        darkCount: 0,
        simulatedOkCount: 0,
        needsSetupCount: 0,
        wouldSkipCount: 0,
        connectedProfilesCount: enabledProfiles.length,
        publicHttpsReady,
      },
      items: scheduledItems,
    },
    enabledProfiles.length,
    publicHttpsReady
  );

  saveSimulationPlan(db, plan);

  logAutomationEvent(db, {
    level: 'info',
    category: 'simulator_run',
    message: `DRY RUN simulation created ${plan.stats.totalSlots} slots (${plan.stats.carouselCount} carousels, ${plan.stats.imageCount} images, ${plan.stats.videoCount} videos) using ${plan.stats.uniqueTemplatesUsed} unique templates.`,
    details: {
      simId: plan.simId,
      rotationPool: rotation.pool,
      lordKey: rotation.lordKey,
      renderRealVideos,
    },
  });

  return plan;
}

export async function rerollSimulationItem(
  db: Database.Database,
  params: { itemId: string; rotation?: Partial<TemplateRotationConfig> }
): Promise<SimulationPlan> {
  const plan = getLatestSimulation(db);
  if (!plan) {
    throw new Error('No active simulation found. Run a simulation first.');
  }
  const target = plan.items.find((i) => i.id === params.itemId);
  if (!target) {
    throw new Error('Simulation item not found.');
  }

  const effectiveRotation = normalizeTemplateRotationConfig(
    params.rotation ? { ...plan.rotation, ...params.rotation } : plan.rotation
  );
  const excludeIds = plan.items.filter((i) => i.id !== target.id).map((i) => i.templateId);
  const pick = rerollTemplate({
    config: effectiveRotation,
    currentTemplateId: target.templateId,
    excludeIds,
    nonce: `${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
  });

  let updatedDeckId = target.deckId;
  let updatedDeckKey = target.deckKey;
  let updatedSlideCount = target.slideCount;
  if (target.mediaType === 'carousel' || target.mediaType === 'image') {
    const regenerated = await generateCarouselOrImageDeck(db, {
      date: plan.dateIst,
      locationId: plan.locationId,
      mediaType: target.mediaType,
      contentType: target.contentType,
      signOrNumber: target.signOrNumber,
      language: target.language as CarouselLanguage,
      format: target.format === '1:1' || target.format === '16:9' ? target.format : '4:5',
      themeId: pick.template.id,
    });
    updatedDeckId = regenerated.id;
    updatedDeckKey = regenerated.deckKey;
    updatedSlideCount = regenerated.slideCount;
  }

  const items = plan.items.map((item) => {
    if (item.id !== target.id) return item;
    return {
      ...item,
      templateId: pick.template.id,
      templateCode: pick.template.code,
      templateName: pick.template.name,
      deityKey: pick.template.deityKey,
      deityName: pick.template.deityName,
      backdropKey: pick.backdropKey,
      themeTone: pick.themeTone,
      accentColor: pick.template.colors.accent,
      bgPrimaryColor: pick.template.colors.bgPrimary,
      rotationReason: pick.reason,
      poolSize: pick.poolSize,
      deckId: updatedDeckId,
      deckKey: updatedDeckKey,
      slideCount: updatedSlideCount,
      statusNote:
        item.mediaType === 'video'
          ? `Re-rolled preview to #${pick.template.code} (${pick.template.deityName}). Click "Start Simulation" with Real MP4 enabled to re-render.`
          : `Re-rendered PNG slides with #${pick.template.code} (${pick.template.deityName}).`,
    };
  });

  const profiles = listSocialProfiles(db);
  const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));
  const next = recomputePlanStats(
    { ...plan, rotation: effectiveRotation, items },
    profiles.filter((p) => p.isEnabled).length,
    publicHttpsReady
  );
  saveSimulationPlan(db, next);
  return next;
}

export function simulateDryRunPublish(db: Database.Database): {
  plan: SimulationPlan;
  summary: {
    total: number;
    simulatedOk: number;
    needsSetup: number;
    wouldSkip: number;
  };
} {
  const plan = getLatestSimulation(db);
  if (!plan) {
    throw new Error('No active simulation found. Run a simulation first.');
  }
  const profiles = listSocialProfiles(db);
  const profileMap = new Map(profiles.map((p) => [p.id, p]));
  const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));

  let simulatedOk = 0;
  let needsSetup = 0;
  let wouldSkip = 0;
  const virtualCountByPlatform = new Map<SocialPlatform, number>();
  const realCountByAccount = new Map<number, number>();

  const items: SimulationItem[] = plan.items.map((item) => {
    const profile = item.accountId ? profileMap.get(item.accountId) || null : null;
    const slotCount = profile
      ? realCountByAccount.get(profile.id) || 0
      : virtualCountByPlatform.get(item.platform) || 0;
    if (profile) realCountByAccount.set(profile.id, slotCount + 1);
    else virtualCountByPlatform.set(item.platform, slotCount + 1);

    const checks = buildReadinessChecks({
      profile,
      platform: item.platform,
      daySlotIndex: slotCount,
      copyCompliant: item.copyCompliant,
      captionLength: item.captionLength,
      maxCaptionLength: item.maxCaptionLength,
      hashtagCount: item.hashtagCount,
      maxHashtags: item.maxHashtags,
      publicHttpsReady,
    });

    const blocker = checks.find((c) => !c.passed && c.severity === 'blocker');
    const warnOnly = checks.find((c) => !c.passed && c.severity === 'warn');

    let nextStatus: SimulationItem['status'];
    let nextNote: string;

    if (item.videoJobStatus === 'FAILED') {
      nextStatus = 'FAILED';
      nextNote = `DRY RUN stopped: MP4 render failed (${item.videoJobError || 'check logs'}).`;
      wouldSkip++;
    } else if (blocker) {
      nextStatus = 'NEEDS_SETUP';
      nextNote = `DRY RUN blocked — ${blocker.label}: ${blocker.detail}`;
      needsSetup++;
    } else if (item.isVirtualPreview) {
      nextStatus = 'SIMULATED_OK';
      nextNote = `DRY RUN simulated OK (${item.scheduledIstTime} IST · virtual ${item.platform.toUpperCase()} slot). ${warnOnly ? `Note: ${warnOnly.detail}` : ''}`.trim();
      simulatedOk++;
    } else {
      nextStatus = 'SIMULATED_OK';
      nextNote = `DRY RUN simulated OK — would post to ${item.accountLabel} at ${item.scheduledIstTime} IST with #${item.templateCode} (${item.deityName}). Zero live API calls made.`;
      simulatedOk++;
    }

    logAutomationEvent(db, {
      level: blocker ? 'warn' : 'info',
      category: 'dry_run_simulator',
      accountId: item.accountId,
      platform: item.platform,
      message: `[DRY RUN] ${item.scheduledIstTime} IST · ${item.mediaType.toUpperCase()} · ${item.contentType} (#${item.templateCode} ${item.deityName}) -> ${nextStatus}`,
      details: {
        simId: plan.simId,
        itemId: item.id,
        templateId: item.templateId,
        captionLength: item.captionLength,
        hashtagsUsed: item.hashtagsUsed.length,
        dryRun: true,
      },
    });

    return {
      ...item,
      readinessChecks: checks,
      status: nextStatus,
      statusNote: nextNote,
    };
  });

  const nextPlan = recomputePlanStats(
    {
      ...plan,
      lastDryRunPublishAt: new Date().toISOString(),
      items,
    },
    profiles.filter((p) => p.isEnabled).length,
    publicHttpsReady
  );

  saveSimulationPlan(db, nextPlan);

  return {
    plan: nextPlan,
    summary: {
      total: items.length,
      simulatedOk,
      needsSetup,
      wouldSkip,
    },
  };
}

export function stopSimulationVideoGeneration(
  db: Database.Database,
  onlyJobId?: string
): { plan: SimulationPlan | null; cancelledCount: number; killedActiveCount: number } {
  const plan = getLatestSimulation(db);
  const jobIds = onlyJobId
    ? [onlyJobId]
    : plan
      ? plan.items
          .map((i) => i.videoJobId)
          .filter((id): id is string => Boolean(id))
      : undefined;

  const { cancelledCount, killedActiveCount } = cancelVideoBatchJobs(db, jobIds);

  if (plan) {
    const targetSet = jobIds ? new Set(jobIds) : null;
    const items = plan.items.map((item) => {
      if (!item.videoJobId) return item;
      if (targetSet && !targetSet.has(item.videoJobId)) return item;
      const isActive =
        item.videoJobStatus === 'QUEUED' ||
        item.videoJobStatus === 'RUNNING' ||
        item.videoJobStatus === 'PENDING' ||
        item.videoJobStatus === 'RETRYING' ||
        item.status === 'RENDERING';
      if (!isActive) return item;
      return {
        ...item,
        videoJobStatus: 'CANCELLED',
        videoJobError: 'Stopped by user.',
        status: 'WOULD_SKIP' as const,
        statusNote: 'Stopped by user — click Start Simulation Now to generate again.',
      };
    });
    const profiles = listSocialProfiles(db);
    const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));
    const nextPlan = recomputePlanStats(
      { ...plan, items },
      profiles.filter((p) => p.isEnabled).length,
      publicHttpsReady
    );
    saveSimulationPlan(db, nextPlan);
    logAutomationEvent(db, {
      level: 'warn',
      category: 'simulator_stop',
      message: onlyJobId
        ? `Stopped simulator video render (${onlyJobId}).`
        : `Stopped simulator video generation: ${cancelledCount} job(s) cancelled, ${killedActiveCount} active FFmpeg process(es) terminated.`,
    });
    return { plan: nextPlan, cancelledCount, killedActiveCount };
  }

  return { plan: null, cancelledCount, killedActiveCount };
}

export function renderSingleSimulationVideo(
  db: Database.Database,
  params: { itemId: string }
): { plan: SimulationPlan; jobId: string } {
  const plan = getLatestSimulation(db);
  if (!plan) {
    throw new Error('No active simulation found. Run a simulation first.');
  }
  const target = plan.items.find((i) => i.id === params.itemId);
  if (!target) {
    throw new Error('Simulation item not found.');
  }
  if (target.mediaType !== 'video') {
    throw new Error('Only video slots can be rendered to MP4.');
  }
  if (target.contentType !== 'panchang' && target.contentType !== 'rashifal') {
    throw new Error(`MP4 rendering supports Panchang and Rashifal video slots (received ${target.contentType}).`);
  }

  const videoLang: 'hi' | 'en' = target.language === 'en' ? 'en' : 'hi';
  const batchIdx = target.signOrNumber.startsWith('3rashi_')
    ? Math.max(0, Number(target.signOrNumber.replace('3rashi_', '')) - 1)
    : undefined;

  const { jobId } = enqueueSingleVideoRender(db, {
    date: plan.dateIst,
    locationId: plan.locationId,
    language: videoLang,
    format: target.format === 'landscape' || target.format === 'square' ? target.format : 'vertical',
    contentType: target.contentType,
    signOrNumber: target.signOrNumber,
    rashiMode: target.rashiMode || (target.signOrNumber.startsWith('3rashi_') ? 'triple' : 'single'),
    tripleSigns: target.tripleSigns,
    batchIndex: batchIdx,
    templateId: target.templateId,
    dryRun: true,
  });

  const items = plan.items.map((item) => {
    if (item.id !== target.id) return item;
    return {
      ...item,
      videoJobId: jobId,
      videoJobStatus: 'QUEUED',
      videoJobProgress: 0,
      videoJobError: null,
      status: 'RENDERING' as const,
      statusNote: `Rendering real MP4 using #${item.templateCode} (${item.deityName})...`,
    };
  });

  const profiles = listSocialProfiles(db);
  const publicHttpsReady = Boolean(config.appUrl && config.appUrl.startsWith('https://'));
  const nextPlan = recomputePlanStats(
    { ...plan, items },
    profiles.filter((p) => p.isEnabled).length,
    publicHttpsReady
  );
  saveSimulationPlan(db, nextPlan);

  logAutomationEvent(db, {
    level: 'info',
    category: 'simulator_render_item',
    message: `Queued single simulator MP4 render (${jobId}) for ${target.contentType}/${target.signOrNumber} (${videoLang.toUpperCase()}) with #${target.templateCode} (${target.deityName}).`,
  });

  return { plan: nextPlan, jobId };
}

export function resolveTemplateMetadata(templateId: string) {
  const tpl = resolveVideoTemplate(templateId);
  return {
    id: tpl.id,
    code: tpl.code,
    name: tpl.name,
    deityKey: tpl.deityKey,
    deityName: tpl.deityName,
    backdropKey: resolveTemplateBackdropKey(tpl),
    themeTone: tpl.colors.isLightTheme ? 'light' : 'dark',
  };
}
