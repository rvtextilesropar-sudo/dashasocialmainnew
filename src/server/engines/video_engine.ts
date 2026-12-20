import { ChildProcess, execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import type Database from 'better-sqlite3';
import sharp from 'sharp';
import { getBroadcastStageGeometry } from '../../shared/broadcastReelComposer';
import {
  AnimationPresetId,
  BroadcastReelMeta,
  isBroadcastTemplate,
  resolveAnimationPreset,
  resolveVideoTemplate,
  SlideStage,
  VideoTemplateId,
} from '../../shared/videoDesignSystem';
import { config } from '../config';
import {
  getBrandWatermarkConfig,
  resolveBrandLogoPath,
  WatermarkPosition,
  WatermarkScale,
} from '../services/branding_service';
import { FrameStyleId, normalizeFrameStyle } from './frame_templates';
import {
  renderAnimatedBackdropBuffer,
  renderBroadcastCenterpieceBuffer,
  renderBroadcastDiyaBuffer,
  renderDynamicGoldenFrameBuffer,
  renderGoldenGlintBuffer,
  renderGoldenParticleSheetBuffer,
  renderSlideForegroundBuffer,
  renderTemplateRotatingDecorBuffer,
  SlideBarMetric,
  SlideRingGauge,
  validateSlideLayoutForTemplate,
} from './image_engine';
import { getVisualTheme } from './theme_engine';
import {
  buildAssSubtitleTrack,
  buildSubtitleSyncTrack,
  generateBackgroundMusicBed,
  generateBestAvailableSpokenVoiceover,
  generateSpokenVoiceover,
  SlideVoiceRole,
  VoiceProviderId,
  VoiceToneId,
} from './voice_engine';

const execFileAsync = promisify(execFile);

const activeRenderProcesses = new Map<string, ChildProcess>();

export function abortRenderJobProcess(jobId: string): boolean {
  const proc = activeRenderProcesses.get(jobId);
  if (!proc) return false;
  try {
    proc.kill('SIGKILL');
  } catch {
    try {
      proc.kill('SIGTERM');
    } catch {
      // ignore already exited
    }
  }
  activeRenderProcesses.delete(jobId);
  return true;
}

function runFfmpegForJob(jobId: string, args: string[], checkCancelled: () => boolean): Promise<void> {
  if (checkCancelled()) {
    return Promise.reject(new Error('Render job cancelled by user.'));
  }
  return new Promise((resolve, reject) => {
    const child = execFile('ffmpeg', args, { maxBuffer: 20 * 1024 * 1024 }, (err) => {
      if (activeRenderProcesses.get(jobId) === child) {
        activeRenderProcesses.delete(jobId);
      }
      if (err) {
        reject(checkCancelled() ? new Error('Render job cancelled by user.') : err);
        return;
      }
      resolve();
    });
    activeRenderProcesses.set(jobId, child);
  });
}

export type VideoFormat = 'vertical' | 'landscape' | 'square';

export interface VideoSlideSpec {
  kicker: string;
  headline: string;
  bodyText: string;
  narrationText?: string;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  stage?: SlideStage;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SlideBarMetric[];
  highlightRing?: SlideRingGauge;
  badgeText?: string;
  durationSec: number;
  broadcastMeta?: BroadcastReelMeta;
}

export interface VideoValidationReport {
  valid: boolean;
  fileExists: boolean;
  fileSizeBytes: number;
  width: number;
  height: number;
  codec: string;
  audioCodec: string | null;
  fps: number;
  durationSec: number;
  hasAudioStream: boolean;
  hasSubtitleStream: boolean;
  burnedCaptionsApplied: boolean;
  motionEffectsApplied: boolean;
  particleEffectsApplied: boolean;
  dynamicGoldenFrameApplied: boolean;
  frameStyle: FrameStyleId;
  templateId?: VideoTemplateId;
  templateName?: string;
  animationPresetId?: AnimationPresetId;
  animationPresetName?: string;
  layoutValidation?: {
    allSlidesValid: boolean;
    withinSafeMargins: boolean;
    noOverlapDetected: boolean;
    devanagariIntegrityOk: boolean;
    adjustedSlidesCount: number;
    warnings: string[];
  };
  watermarkApplied: boolean;
  watermarkPosition: string | null;
  decodeVerified: boolean;
  blackFramesDetected: boolean;
  voiceoverIncluded: boolean;
  voiceProviderUsed: string | null;
  voiceSpeed: number;
  voicePitch?: number;
  voiceTone?: VoiceToneId;
  ttsFallbackUsed?: boolean;
  ttsFallbackReason?: string | null;
  bgmIncluded: boolean;
  errors: string[];
}

export function getVideoDimensions(format: VideoFormat): { width: number; height: number } {
  if (format === 'landscape') return { width: 1920, height: 1080 };
  if (format === 'square') return { width: 1080, height: 1080 };
  return { width: 1080, height: 1920 };
}

/**
 * Computes exact per-slide display durations strictly from each slide's measured TTS completion time
 * plus a brief natural pause — never clamping or forcing uniform ~10-13s durations across Rashi slides.
 */
export function computeSyncedSlideDurations(
  speechDurationsSec: number[],
  pauseDurationsSec: number[]
): { slideDurations: number[]; totalDurationSec: number } {
  const slideDurations = speechDurationsSec.map((speechSec, idx) => {
    const safeSpeech = Math.max(0.8, Number.isFinite(speechSec) ? speechSec : 2.0);
    const pause = Math.max(0.1, Number.isFinite(pauseDurationsSec[idx]) ? pauseDurationsSec[idx] : 0.25);
    return Number((safeSpeech + pause).toFixed(3));
  });
  const totalDurationSec = Number(slideDurations.reduce((sum, d) => sum + d, 0).toFixed(3));
  return { slideDurations, totalDurationSec };
}

/**
 * Builds an FFmpeg filter `enable` expression from contiguous active intervals `[start, end]`.
 */
export function buildFfmpegEnableExprFromIntervals(
  intervals: Array<{ start: number; end: number }>
): string | null {
  if (!intervals || intervals.length === 0) return null;
  const parts = intervals
    .filter((iv) => Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start)
    .map((iv) => `between(t,${iv.start.toFixed(3)},${iv.end.toFixed(3)})`);
  return parts.length > 0 ? parts.join('+') : null;
}

function buildTimedNarrationSrt(slides: VideoSlideSpec[], durations: number[]): string {
  const cues: Array<{ start: number; end: number; text: string }> = [];
  const fmt = (sec: number) => {
    const ms = Math.round((sec - Math.floor(sec)) * 1000);
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  let cursor = 0;
  for (let i = 0; i < slides.length; i++) {
    const slideDur = durations[i] || slides[i].durationSec;
    const rawNarration = (slides[i].narrationText || `${slides[i].headline}। ${slides[i].bodyText}`).trim();
    const rawSentences = rawNarration
      .split(/(?<=[।.!?])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const phrases: string[] = [];
    for (const s of rawSentences) {
      if (s.length <= 68) {
        phrases.push(s);
      } else {
        const words = s.split(/\s+/);
        let cur = '';
        for (const w of words) {
          if (cur && (cur + ' ' + w).length > 64) {
            phrases.push(cur);
            cur = w;
          } else {
            cur = cur ? `${cur} ${w}` : w;
          }
        }
        if (cur) phrases.push(cur);
      }
    }

    const totalWeight = phrases.reduce((sum, p) => sum + Math.max(8, p.length), 0);
    let innerCursor = cursor;
    for (const p of phrases) {
      const share = totalWeight > 0 ? (slideDur * Math.max(8, p.length)) / totalWeight : slideDur;
      cues.push({ start: innerCursor, end: innerCursor + share, text: p });
      innerCursor += share;
    }
    cursor += slideDur;
  }

  return cues
    .map((c, idx) => `${idx + 1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${c.text}\n`)
    .join('\n');
}

export async function validateVideoFile(
  filePath: string,
  expectedWidth: number,
  expectedHeight: number,
  requireAudio: boolean,
  expectedFps = 30,
  voiceoverIncluded = false,
  bgmIncluded = false,
  options?: {
    burnedCaptionsApplied?: boolean;
    motionEffectsApplied?: boolean;
    particleEffectsApplied?: boolean;
    dynamicGoldenFrameApplied?: boolean;
    frameStyle?: FrameStyleId;
    templateId?: VideoTemplateId;
    templateName?: string;
    animationPresetId?: AnimationPresetId;
    animationPresetName?: string;
    layoutValidation?: VideoValidationReport['layoutValidation'];
    watermarkApplied?: boolean;
    watermarkPosition?: string | null;
    voiceProviderUsed?: string | null;
    voiceSpeed?: number;
    voicePitch?: number;
    voiceTone?: VoiceToneId;
    ttsFallbackUsed?: boolean;
    ttsFallbackReason?: string | null;
  }
): Promise<VideoValidationReport> {
  const errors: string[] = [];
  const frameStyle = normalizeFrameStyle(options?.frameStyle);
  const voiceSpeed = options?.voiceSpeed ?? 1.3;
  const voicePitch = options?.voicePitch ?? 7;
  const voiceTone: VoiceToneId = options?.voiceTone ?? 'calm_spiritual';

  if (!fs.existsSync(filePath)) {
    return {
      valid: false,
      fileExists: false,
      fileSizeBytes: 0,
      width: 0,
      height: 0,
      codec: '',
      audioCodec: null,
      fps: 0,
      durationSec: 0,
      hasAudioStream: false,
      hasSubtitleStream: false,
      burnedCaptionsApplied: Boolean(options?.burnedCaptionsApplied),
      motionEffectsApplied: Boolean(options?.motionEffectsApplied),
      particleEffectsApplied: Boolean(options?.particleEffectsApplied),
      dynamicGoldenFrameApplied: Boolean(options?.dynamicGoldenFrameApplied),
      frameStyle,
      templateId: options?.templateId,
      templateName: options?.templateName,
      animationPresetId: options?.animationPresetId,
      animationPresetName: options?.animationPresetName,
      layoutValidation: options?.layoutValidation,
      watermarkApplied: Boolean(options?.watermarkApplied),
      watermarkPosition: options?.watermarkPosition ?? null,
      decodeVerified: false,
      blackFramesDetected: false,
      voiceoverIncluded,
      voiceProviderUsed: options?.voiceProviderUsed ?? null,
      voiceSpeed,
      voicePitch,
      voiceTone,
      ttsFallbackUsed: Boolean(options?.ttsFallbackUsed),
      ttsFallbackReason: options?.ttsFallbackReason ?? null,
      bgmIncluded,
      errors: ['Output MP4 file does not exist on disk.'],
    };
  }

  const stat = fs.statSync(filePath);
  if (stat.size < 4096) {
    errors.push(`Output MP4 file size (${stat.size} bytes) is unexpectedly small.`);
  }

  let width = 0;
  let height = 0;
  let codec = '';
  let audioCodec: string | null = null;
  let fps = 0;
  let durationSec = 0;
  let hasAudioStream = false;
  let hasSubtitleStream = false;
  let decodeVerified = false;
  let blackFramesDetected = false;

  try {
    const { stdout } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_streams',
      '-show_format',
      '-of',
      'json',
      filePath,
    ]);
    const info = JSON.parse(stdout);
    const streams = (info.streams || []) as Array<Record<string, unknown>>;
    const vStream = streams.find((s) => s.codec_type === 'video');
    const aStream = streams.find((s) => s.codec_type === 'audio');
    const sStream = streams.find((s) => s.codec_type === 'subtitle');

    if (!vStream) {
      errors.push('No decodable video stream found.');
    }

    width = Number(vStream?.width || 0);
    height = Number(vStream?.height || 0);
    codec = String(vStream?.codec_name || '');
    audioCodec = aStream ? String(aStream.codec_name || '') : null;
    hasAudioStream = Boolean(aStream);
    hasSubtitleStream = Boolean(sStream);
    durationSec = Number(info.format?.duration || vStream?.duration || 0);
    const avgFrameRate = String(vStream?.avg_frame_rate || '0/1');
    const [num, den] = avgFrameRate.split('/').map(Number);
    fps = den ? Math.round((num / den) * 100) / 100 : 0;

    if (width !== expectedWidth || height !== expectedHeight) {
      errors.push(`Resolution mismatch: expected ${expectedWidth}x${expectedHeight}, got ${width}x${height}.`);
    }
    if (codec !== 'h264') {
      errors.push(`Unexpected video codec: ${codec} (expected h264).`);
    }
    if (Math.abs(fps - expectedFps) > 1.5) {
      errors.push(`FPS mismatch: expected ~${expectedFps}, got ${fps}.`);
    }
    if (durationSec <= 1) {
      errors.push(`Invalid video duration: ${durationSec}s.`);
    }
    if (requireAudio) {
      if (!aStream) {
        errors.push('Expected audio stream is missing.');
      } else if (audioCodec !== 'aac') {
        errors.push(`Unexpected audio codec: ${audioCodec} (expected aac).`);
      }
    }

    const decodeRes = await execFileAsync('ffmpeg', ['-v', 'error', '-i', filePath, '-f', 'null', '-']);
    if (decodeRes.stderr && decodeRes.stderr.trim().length > 0) {
      errors.push(`FFmpeg decode errors: ${decodeRes.stderr.trim().slice(0, 240)}`);
    } else {
      decodeVerified = true;
    }

    const blackRes = await execFileAsync('ffmpeg', [
      '-i',
      filePath,
      '-vf',
      'blackdetect=d=0.4:pix_th=0.10',
      '-an',
      '-f',
      'null',
      '-',
    ]);
    if (blackRes.stderr && blackRes.stderr.includes('black_start:')) {
      blackFramesDetected = true;
      errors.push('Unexpected black frames detected in rendered output.');
    }

    return {
      valid: errors.length === 0 && decodeVerified && !blackFramesDetected,
      fileExists: true,
      fileSizeBytes: stat.size,
      width,
      height,
      codec,
      audioCodec,
      fps,
      durationSec: Number(durationSec.toFixed(2)),
      hasAudioStream,
      hasSubtitleStream,
      burnedCaptionsApplied: Boolean(options?.burnedCaptionsApplied),
      motionEffectsApplied: Boolean(options?.motionEffectsApplied),
      particleEffectsApplied: Boolean(options?.particleEffectsApplied),
      dynamicGoldenFrameApplied: Boolean(options?.dynamicGoldenFrameApplied),
      frameStyle,
      templateId: options?.templateId,
      templateName: options?.templateName,
      animationPresetId: options?.animationPresetId,
      animationPresetName: options?.animationPresetName,
      layoutValidation: options?.layoutValidation,
      watermarkApplied: Boolean(options?.watermarkApplied),
      watermarkPosition: options?.watermarkPosition ?? null,
      decodeVerified,
      blackFramesDetected,
      voiceoverIncluded,
      voiceProviderUsed: options?.voiceProviderUsed ?? null,
      voiceSpeed,
      voicePitch,
      voiceTone,
      ttsFallbackUsed: Boolean(options?.ttsFallbackUsed),
      ttsFallbackReason: options?.ttsFallbackReason ?? null,
      bgmIncluded,
      errors,
    };
  } catch (err) {
    errors.push(`Video validation failed: ${err instanceof Error ? err.message : String(err)}`);
    return {
      valid: false,
      fileExists: true,
      fileSizeBytes: stat.size,
      width,
      height,
      codec,
      audioCodec,
      fps,
      durationSec,
      hasAudioStream,
      hasSubtitleStream,
      burnedCaptionsApplied: Boolean(options?.burnedCaptionsApplied),
      motionEffectsApplied: Boolean(options?.motionEffectsApplied),
      particleEffectsApplied: Boolean(options?.particleEffectsApplied),
      dynamicGoldenFrameApplied: Boolean(options?.dynamicGoldenFrameApplied),
      frameStyle,
      templateId: options?.templateId,
      templateName: options?.templateName,
      animationPresetId: options?.animationPresetId,
      animationPresetName: options?.animationPresetName,
      layoutValidation: options?.layoutValidation,
      watermarkApplied: Boolean(options?.watermarkApplied),
      watermarkPosition: options?.watermarkPosition ?? null,
      decodeVerified,
      blackFramesDetected,
      voiceoverIncluded,
      voiceProviderUsed: options?.voiceProviderUsed ?? null,
      voiceSpeed,
      voicePitch,
      voiceTone,
      ttsFallbackUsed: Boolean(options?.ttsFallbackUsed),
      ttsFallbackReason: options?.ttsFallbackReason ?? null,
      bgmIncluded,
      errors,
    };
  }
}

function getWatermarkOverlayCoordinates(
  position: WatermarkPosition,
  isVertical: boolean
): { xExpr: string; yExpr: string } {
  const marginX = 46;
  const topY = 40;
  const bottomY = isVertical ? 115 : 44;

  switch (position) {
    case 'top_left':
      return { xExpr: String(marginX), yExpr: String(topY) };
    case 'bottom_left':
      return { xExpr: String(marginX), yExpr: `H-h-${bottomY}` };
    case 'bottom_right':
      return { xExpr: `W-w-${marginX}`, yExpr: `H-h-${bottomY}` };
    case 'center_subtle':
      return { xExpr: '(W-w)/2', yExpr: '(H-h)/2' };
    case 'top_right':
    default:
      return { xExpr: `W-w-${marginX}`, yExpr: String(topY) };
  }
}

export async function renderVideoJob(
  db: Database.Database,
  params: {
    jobId: string;
    title: string;
    subtitleText?: string;
    format: VideoFormat;
    themeName: string;
    templateId?: VideoTemplateId;
    animationPresetId?: AnimationPresetId;
    frameStyle?: FrameStyleId;
    slides: VideoSlideSpec[];
    language: 'hi' | 'en';
    includeAudio: boolean;
    includeBgm?: boolean;
    voiceProvider: VoiceProviderId | 'synthetic_tanpura_bed';
    voiceAssetPath?: string;
    voiceSpeed?: number;
    voicePitch?: number;
    voiceTone?: VoiceToneId;
    fps?: number;
    outputFileName?: string;
    subtitlesSrt?: string;
    burnSubtitles?: boolean;
    enableMotionEffects?: boolean;
    enableParticles?: boolean;
    enableDynamicFrame?: boolean;
    watermarkEnabled?: boolean;
    watermarkPosition?: WatermarkPosition;
    watermarkOpacity?: number;
    watermarkScale?: WatermarkScale;
    logoAssetId?: number | null;
    presenterEnabled?: boolean;
    presenterAssetId?: number | null;
  }
): Promise<{ outputPath: string; validation: VideoValidationReport }> {
  if (!params.slides || params.slides.length === 0) {
    throw new Error('Cannot render video with zero slides.');
  }
  if (params.voiceAssetPath && !fs.existsSync(params.voiceAssetPath)) {
    throw new Error(`Missing voice audio asset: ${params.voiceAssetPath}`);
  }

  const fps = params.fps || 30;
  const { width, height } = getVideoDimensions(params.format);
  const isVertical = height > width;

  const template = resolveVideoTemplate(params.templateId || params.themeName);
  const animPreset = resolveAnimationPreset(params.animationPresetId);
  const theme = getVisualTheme(template.name);
  const brandDefaults = getBrandWatermarkConfig(db);
  const frameStyle = normalizeFrameStyle(params.frameStyle ?? template.defaultFrameStyle ?? brandDefaults.frameStyle);
  const voiceSpeed = Math.max(0.7, Math.min(1.4, params.voiceSpeed ?? 1.3));
  const voicePitch = Math.max(-20, Math.min(20, Math.round(params.voicePitch ?? 7)));
  const voiceTone: VoiceToneId = params.voiceTone ?? 'calm_spiritual';

  let savedPresenterEnabled = true;
  let savedPresenterAssetId: number | null = null;
  try {
    const vdRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('videoDesign') as
      | { value: string }
      | undefined;
    if (vdRow) {
      const parsedVd = JSON.parse(vdRow.value) as {
        presenterEnabled?: boolean;
        presenterAssetId?: number | null;
      };
      if (typeof parsedVd.presenterEnabled === 'boolean') savedPresenterEnabled = parsedVd.presenterEnabled;
      if (typeof parsedVd.presenterAssetId === 'number' || parsedVd.presenterAssetId === null) {
        savedPresenterAssetId = parsedVd.presenterAssetId ?? null;
      }
    }
  } catch {
    // ignore parse fallback
  }

  let voiceDictionary: Record<string, string> = {};
  try {
    const voiceRow = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('voice') as
      | { value: string }
      | undefined;
    if (voiceRow) {
      const parsedVoice = JSON.parse(voiceRow.value) as { pronunciationDictionary?: Record<string, string> };
      if (parsedVoice?.pronunciationDictionary && typeof parsedVoice.pronunciationDictionary === 'object') {
        voiceDictionary = parsedVoice.pronunciationDictionary;
      }
    }
  } catch {
    // ignore parse fallback
  }
  const effectivePresenterEnabled = params.presenterEnabled ?? savedPresenterEnabled;
  const effectivePresenterAssetId =
    params.presenterAssetId !== undefined ? params.presenterAssetId : savedPresenterAssetId;

  const workDir = path.join(config.temporaryDir, params.jobId);
  fs.mkdirSync(workDir, { recursive: true });
  fs.mkdirSync(config.generatedDir, { recursive: true });

  const isBroadcastReel = isBroadcastTemplate(template);
  const burnSubtitles = params.burnSubtitles ?? false;
  const enableMotion = params.enableMotionEffects ?? false;
  const enableParticles = (params.enableParticles ?? true) && animPreset.enableParticles;
  const enableDynamicFrame = isBroadcastReel ? false : (params.enableDynamicFrame ?? false);
  const enableGlints = enableDynamicFrame && animPreset.enableLightSweep;

  const watermarkEnabled = isBroadcastReel ? false : (params.watermarkEnabled ?? false);
  const watermarkPosition: WatermarkPosition = params.watermarkPosition ?? brandDefaults.watermarkPosition;
  const watermarkOpacity = Math.max(
    0.1,
    Math.min(1.0, params.watermarkOpacity ?? brandDefaults.watermarkOpacity)
  );
  const watermarkScale: WatermarkScale = params.watermarkScale ?? brandDefaults.watermarkScale;

  const updateJob = db.prepare(`
    UPDATE render_jobs
    SET status = ?, progress = ?, started_at = COALESCE(started_at, datetime('now')),
        output_path = ?, validation_report = ?, error_message = ?, completed_at = ?
    WHERE job_id = ?
  `);

  const checkCancelled = (): boolean => {
    const row = db.prepare('SELECT status FROM render_jobs WHERE job_id = ?').get(params.jobId) as
      | { status: string }
      | undefined;
    return row?.status === 'CANCELLED';
  };

  try {
    updateJob.run('RUNNING', 5, null, null, null, null, params.jobId);

    // 0. Automatic Layout Validation across all slides before rendering
    const layoutReports = params.slides.map((slide) =>
      validateSlideLayoutForTemplate({
        width,
        height,
        templateId: template.id,
        slide,
      })
    );
    const layoutSummary: NonNullable<VideoValidationReport['layoutValidation']> = {
      allSlidesValid: layoutReports.every((r) => r.valid),
      withinSafeMargins: layoutReports.every((r) => r.withinSafeMargins),
      noOverlapDetected: layoutReports.every((r) => r.noOverlapDetected),
      devanagariIntegrityOk: layoutReports.every((r) => r.devanagariIntegrityOk),
      adjustedSlidesCount: layoutReports.filter((r) => r.adjusted).length,
      warnings: Array.from(new Set(layoutReports.flatMap((r) => r.warnings))),
    };

    // 1A. Template-calibrated backdrop (separate from foreground & rotating decor)
    const backdropPath = path.join(workDir, 'backdrop.png');
    const useRotatingDecor = enableMotion && animPreset.mandalaRotationDegPerSec > 0;
    await fs.promises.writeFile(
      backdropPath,
      await renderAnimatedBackdropBuffer({
        width,
        height,
        theme,
        templateId: template.id,
        includeStaticDecor: !useRotatingDecor,
      })
    );

    // Optional rotating sacred geometry decor sprite (Mandala / Zodiac Ring / Lattice)
    let decorPath: string | null = null;
    let decorCenterOffsetX: number | null = null;
    let decorCenterOffsetY = 0;
    if (useRotatingDecor) {
      const decorInfo = await renderTemplateRotatingDecorBuffer(width, height, template.id);
      decorPath = path.join(workDir, 'decor_rotate.png');
      await fs.promises.writeFile(decorPath, decorInfo.buffer);
      decorCenterOffsetX = decorInfo.centerOffsetX;
      decorCenterOffsetY = decorInfo.centerOffsetY;
    }

    // Sacred deity centerpiece / Studio Presenter Portrait layer for Broadcast Reel templates
    let presenterLayerPath: string | null = null;
    if (isBroadcastReel && effectivePresenterEnabled) {
      const centerpieceBuf = await renderBroadcastCenterpieceBuffer({
        width,
        height,
        template,
        db,
        presenterAssetId: effectivePresenterAssetId,
      });
      if (centerpieceBuf) {
        presenterLayerPath = path.join(workDir, 'presenter.png');
        await fs.promises.writeFile(presenterLayerPath, centerpieceBuf);
      }
    }

    // Glowing brass Diya oil lamp overlay + animated flame halo seated inside the Remedy (Upay) card on Vedic Broadcast Reel
    let diyaLayerPath: string | null = null;
    let diyaGlowPath: string | null = null;
    let diyaGlowX = 0;
    let diyaGlowY = 0;
    let ctaPulsePath: string | null = null;
    let ctaPulseX = 0;
    let ctaPulseY = 0;
    const broadcastGeom = isBroadcastReel ? getBroadcastStageGeometry(width, height) : null;
    if (isBroadcastReel && broadcastGeom) {
      const diyaBuf = await renderBroadcastDiyaBuffer({ width, height });
      if (diyaBuf) {
        diyaLayerPath = path.join(workDir, 'diya.png');
        await fs.promises.writeFile(diyaLayerPath, diyaBuf);
      }
      if (broadcastGeom.diyaBox) {
        const glowSize = Math.round(Math.max(96, broadcastGeom.diyaBox.boxW * 0.92));
        const glowSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${glowSize}" height="${glowSize}" viewBox="0 0 ${glowSize} ${glowSize}">
            <defs>
              <radialGradient id="dfl" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="#FFF5C4" stop-opacity="0.88"/>
                <stop offset="32%" stop-color="#FFC247" stop-opacity="0.52"/>
                <stop offset="68%" stop-color="#F27B1D" stop-opacity="0.18"/>
                <stop offset="100%" stop-color="#F27B1D" stop-opacity="0"/>
              </radialGradient>
            </defs>
            <circle cx="${glowSize / 2}" cy="${glowSize / 2}" r="${glowSize / 2}" fill="url(#dfl)"/>
          </svg>
        `;
        diyaGlowPath = path.join(workDir, 'diya_glow.png');
        await fs.promises.writeFile(diyaGlowPath, await sharp(Buffer.from(glowSvg, 'utf-8')).png().toBuffer());
        diyaGlowX = Math.round(broadcastGeom.diyaBox.x + broadcastGeom.diyaBox.boxW / 2 - glowSize / 2);
        diyaGlowY = Math.round(broadcastGeom.diyaBox.y + broadcastGeom.diyaBox.boxH * 0.30 - glowSize / 2);
      }

      const showCta = params.slides.some((s) => s.broadcastMeta?.showSubscribeCta !== false);
      if (showCta) {
        const pill = broadcastGeom.subscribePillBox;
        const pad = 18;
        const pw = pill.w + pad * 2;
        const ph = pill.h + pad * 2;
        const pulseSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}" viewBox="0 0 ${pw} ${ph}">
            <rect x="4" y="4" width="${pw - 8}" height="${ph - 8}" rx="24" fill="none" stroke="#FF5E4E" stroke-opacity="0.52" stroke-width="6"/>
            <rect x="10" y="10" width="${pw - 20}" height="${ph - 20}" rx="19" fill="none" stroke="#FFE9A3" stroke-opacity="0.88" stroke-width="3.6"/>
            <rect x="${pad + 14}" y="${pad + 2}" width="${pill.w - 28}" height="8" rx="4" fill="#FFFFFF" fill-opacity="0.34"/>
          </svg>
        `;
        ctaPulsePath = path.join(workDir, 'cta_pulse.png');
        await fs.promises.writeFile(ctaPulsePath, await sharp(Buffer.from(pulseSvg, 'utf-8')).png().toBuffer());
        ctaPulseX = pill.x - pad;
        ctaPulseY = pill.y - pad;
      }
    }

    // 1B. Render pixel-locked 1:1 RGBA foreground UI slides
    const slideFiles: Array<{ path: string; duration: number }> = [];
    const totalSlides = params.slides.length;
    for (let i = 0; i < totalSlides; i++) {
      if (checkCancelled()) throw new Error('Render job was cancelled by user.');
      const slide = params.slides[i];
      const fgBuf = await renderSlideForegroundBuffer({
        width,
        height,
        theme,
        templateId: template.id,
        frameStyle,
        signOrNumber: slide.signOrNumber,
        heroNumber: slide.heroNumber,
        heroNumberLabel: slide.heroNumberLabel,
        closingMessage: slide.closingMessage,
        stage: slide.stage,
        kicker: slide.kicker,
        headline: slide.headline,
        bodyText: slide.bodyText,
        metrics: slide.metrics,
        bars: slide.bars,
        highlightRing: slide.highlightRing,
        badgeText: slide.badgeText,
        broadcastMeta: slide.broadcastMeta,
        footerLeft: 'dashamarg.com',
        footerRight: `${i + 1} / ${totalSlides}`,
        slideIndex: i + 1,
        totalSlides,
        omitStaticBorder: true,
      });
      const pngPath = path.join(workDir, `fg_${String(i).padStart(2, '0')}.png`);
      await fs.promises.writeFile(pngPath, fgBuf);
      if (!fs.existsSync(pngPath) || (await fs.promises.stat(pngPath)).size < 1024) {
        throw new Error(`Slide ${i + 1} foreground PNG output is missing or corrupted.`);
      }
      slideFiles.push({ path: pngPath, duration: Math.max(1.5, slide.durationSec) });

      const slideProgress = 10 + Math.round(((i + 1) / totalSlides) * 25);
      updateJob.run('RUNNING', slideProgress, null, null, null, null, params.jobId);
    }

    // 1C. Template-specific Frame, Glints, Particle Spritesheet & Brand Watermark PNGs
    let particlePath: string | null = null;
    if (enableParticles) {
      particlePath = path.join(workDir, 'template_particles.png');
      await fs.promises.writeFile(particlePath, await renderGoldenParticleSheetBuffer(width, height, template.id));
    }

    let framePath: string | null = null;
    let glintPath: string | null = null;
    if (enableDynamicFrame) {
      framePath = path.join(workDir, 'template_frame.png');
      await fs.promises.writeFile(framePath, await renderDynamicGoldenFrameBuffer(width, height, theme, frameStyle, template.id));
      if (enableGlints) {
        glintPath = path.join(workDir, 'template_glint.png');
        await fs.promises.writeFile(glintPath, await renderGoldenGlintBuffer(template.colors.accent));
      }
    }

    let preparedLogoPath: string | null = null;
    if (watermarkEnabled) {
      const resolvedLogo = resolveBrandLogoPath(db, params.logoAssetId);
      if (resolvedLogo && fs.existsSync(resolvedLogo.filePath)) {
        const scaleFactor = watermarkScale === 'small' ? 0.08 : watermarkScale === 'large' ? 0.145 : 0.11;
        const targetLogoW = Math.max(58, Math.round(width * scaleFactor));
        const wmOut = path.join(workDir, 'watermark_logo.png');
        const logoBuf = await sharp(resolvedLogo.filePath)
          .resize(targetLogoW, targetLogoW, { fit: 'inside', withoutEnlargement: false })
          .ensureAlpha()
          .png()
          .toBuffer();
        await fs.promises.writeFile(wmOut, logoBuf);
        preparedLogoPath = wmOut;
      }
    }

    // 2. Spoken voiceover per-slide (exact speech completion drives each slide's duration!) + 432Hz Tanpura ambient bed
    let voicePath: string | null = params.voiceAssetPath || null;
    let voiceProviderUsed: string | null = voicePath ? 'manual_upload' : null;
    let ttsFallbackUsed = false;
    let ttsFallbackReason: string | null = null;
    let bgmPath: string | null = null;
    let totalDur = slideFiles.reduce((acc, s) => acc + s.duration, 0);
    let perSlideTtsSynced = false;

    if (params.includeAudio) {
      if (checkCancelled()) throw new Error('Render job was cancelled by user.');
      if (!voicePath && params.voiceProvider !== 'synthetic_tanpura_bed') {
        const isAutoNeural =
          params.voiceProvider === 'edge_neural_swara' ||
          params.voiceProvider === 'edge_neural_madhur' ||
          params.voiceProvider === 'google_tts';

        const perSlideWavPaths: string[] = [];
        const speechDurations: number[] = [];
        const pauseDurations: number[] = [];
        const providerLabels = new Set<string>();

        try {
          for (let i = 0; i < totalSlides; i++) {
            if (checkCancelled()) throw new Error('Render job was cancelled by user.');
            const slide = params.slides[i];
            const slideText = (slide.narrationText || `${slide.headline}। ${slide.bodyText}`).trim();
            const tmpFilename = `${params.jobId}_slide_${String(i).padStart(2, '0')}.wav`;

            const variant = slide.broadcastMeta?.slideVariant;
            let slideRole: SlideVoiceRole = 'body';
            if (i === 0 || variant === 'hook_3rashi') {
              slideRole = 'hook';
            } else if (i === totalSlides - 1 || variant === 'closing_3rashi') {
              slideRole = 'closing';
            } else if (slide.broadcastMeta?.remedyText && /उपाय|remedy|मंत्र/i.test(slideText)) {
              slideRole = 'remedy';
            }

            const slideRes = isAutoNeural
              ? await generateBestAvailableSpokenVoiceover({
                  text: slideText,
                  language: params.language,
                  preferredProvider: params.voiceProvider,
                  speed: voiceSpeed,
                  pitch: voicePitch,
                  voiceTone,
                  slideRole,
                  dictionary: voiceDictionary,
                  outputFilename: tmpFilename,
                })
              : await generateSpokenVoiceover({
                  text: slideText,
                  language: params.language,
                  provider: params.voiceProvider,
                  speed: voiceSpeed,
                  pitch: voicePitch,
                  voiceTone,
                  slideRole,
                  dictionary: voiceDictionary,
                  outputFilename: tmpFilename,
                });

            perSlideWavPaths.push(slideRes.filePath);
            speechDurations.push(slideRes.durationSec);
            if (slideRes.fallbackUsed) {
              ttsFallbackUsed = true;
              if (slideRes.fallbackReason && !ttsFallbackReason) {
                ttsFallbackReason = slideRes.fallbackReason;
              }
            }
            const pauseSec =
              i === 0 || i === totalSlides - 1 || variant === 'hook_3rashi' || variant === 'closing_3rashi'
                ? 0.25
                : 0.30;
            pauseDurations.push(pauseSec);
            providerLabels.add(`${slideRes.providerUsed} (${slideRes.voiceLabel})`);
          }

          const synced = computeSyncedSlideDurations(speechDurations, pauseDurations);
          for (let i = 0; i < slideFiles.length; i++) {
            slideFiles[i].duration = synced.slideDurations[i];
          }
          totalDur = synced.totalDurationSec;

          const stitchedVoicePath = path.join(config.audioDir, `${params.jobId}_voice.wav`);
          const concatArgs: string[] = ['-y'];
          const filterChains: string[] = [];
          const audioLabels: string[] = [];
          for (let i = 0; i < perSlideWavPaths.length; i++) {
            concatArgs.push('-i', perSlideWavPaths[i]);
            filterChains.push(`[${i}:a]apad=pad_dur=${pauseDurations[i].toFixed(3)}[sa${i}]`);
            audioLabels.push(`[sa${i}]`);
          }
          filterChains.push(`${audioLabels.join('')}concat=n=${perSlideWavPaths.length}:v=0:a=1[vouta]`);
          concatArgs.push('-filter_complex', filterChains.join(';'), '-map', '[vouta]', '-ar', '44100', '-ac', '2', stitchedVoicePath);
          await runFfmpegForJob(params.jobId, concatArgs, checkCancelled);

          voicePath = stitchedVoicePath;
          voiceProviderUsed = Array.from(providerLabels).join(', ');
          perSlideTtsSynced = true;
        } finally {
          for (const p of perSlideWavPaths) {
            try {
              if (fs.existsSync(p)) fs.unlinkSync(p);
            } catch {
              // ignore temp audio cleanup error
            }
          }
        }
      }

      const shouldGenerateBgm = params.includeBgm ?? (Boolean(voicePath) || params.voiceProvider === 'synthetic_tanpura_bed');
      if (shouldGenerateBgm) {
        const bgmRes = await generateBackgroundMusicBed({
          durationSec: Math.ceil(totalDur),
          volume: voicePath ? 0.14 : 0.35,
          outputFilename: `${params.jobId}_bgm.wav`,
        });
        bgmPath = bgmRes.filePath;
      }
      updateJob.run('RUNNING', 58, null, null, null, null, params.jobId);
    }

    // 3. Timed phrase-by-phrase narration SRT + template-calibrated ASS captions
    let srtPath: string | null = null;
    let assPath: string | null = null;
    const rawSrt = buildTimedNarrationSrt(
      params.slides,
      slideFiles.map((sf) => sf.duration)
    );

    if (rawSrt.trim()) {
      const syncedSrt = buildSubtitleSyncTrack(rawSrt, totalDur, {
        preserveExistingTimings: true,
      });
      srtPath = path.join(workDir, 'subtitles.srt');
      await fs.promises.writeFile(srtPath, syncedSrt, 'utf-8');

      if (burnSubtitles && !isBroadcastReel) {
        const assContent = buildAssSubtitleTrack({
          srtText: syncedSrt,
          actualDurationSec: totalDur,
          width,
          height,
          accentHex: template.colors.accent,
          subtitleTextHex: template.colors.subtitleText,
          subtitleOutlineHex: template.colors.subtitleOutline,
          subtitleBoxBgHex: template.colors.subtitleBoxBg,
          preserveExistingTimings: true,
        });
        assPath = path.join(workDir, 'subtitles.ass');
        await fs.promises.writeFile(assPath, assContent, 'utf-8');
      }
    }
    void perSlideTtsSynced;

    // 4. Multi-Layer Motion Broadcast Encoding driven by Animation Preset + Template
    const outName = params.outputFileName || `${params.jobId}.mp4`;
    const outPath = path.join(config.generatedDir, outName);

    const animateBackdrop = enableMotion && !isBroadcastReel;
    const ffArgs: string[] = ['-y'];
    if (animateBackdrop) {
      ffArgs.push('-i', backdropPath);
    } else {
      ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', backdropPath);
    }

    const fgStartIdx = 1;
    for (let i = 0; i < slideFiles.length; i++) {
      const sf = slideFiles[i];
      ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', sf.duration.toFixed(2), '-i', sf.path);
    }

    let nextInputIdx = fgStartIdx + slideFiles.length;
    const decorInputIdx = decorPath ? nextInputIdx++ : null;
    if (decorPath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', decorPath);

    const presenterInputIdx = presenterLayerPath ? nextInputIdx++ : null;
    if (presenterLayerPath) {
      ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', presenterLayerPath);
    }

    const particleInputIdx = particlePath ? nextInputIdx++ : null;
    if (particlePath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', particlePath);

    const frameInputIdx = framePath ? nextInputIdx++ : null;
    if (framePath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', framePath);

    const glintInputIdx = glintPath ? nextInputIdx++ : null;
    if (glintPath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', glintPath);

    const logoInputIdx = preparedLogoPath ? nextInputIdx++ : null;
    if (preparedLogoPath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', preparedLogoPath);

    const diyaInputIdx = diyaLayerPath ? nextInputIdx++ : null;
    if (diyaLayerPath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', diyaLayerPath);

    const diyaGlowInputIdx = diyaGlowPath ? nextInputIdx++ : null;
    if (diyaGlowPath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', diyaGlowPath);

    const ctaPulseInputIdx = ctaPulsePath ? nextInputIdx++ : null;
    if (ctaPulsePath) ffArgs.push('-loop', '1', '-framerate', String(fps), '-t', totalDur.toFixed(2), '-i', ctaPulsePath);

    const voiceInputIdx = voicePath ? nextInputIdx++ : null;
    if (voicePath) ffArgs.push('-i', voicePath);

    const bgmInputIdx = bgmPath ? nextInputIdx++ : null;
    if (bgmPath) ffArgs.push('-i', bgmPath);

    const srtInputIdx = srtPath ? nextInputIdx++ : null;
    if (srtPath) ffArgs.push('-i', srtPath);

    const filterParts: string[] = [];
    const slideFrameCounts = slideFiles.map((sf) => Math.max(1, Math.round(sf.duration * fps)));
    const totalFrames = Math.max(30, slideFrameCounts.reduce((sum, f) => sum + f, 0));
    const exactTotalDur = Number((totalFrames / fps).toFixed(3));

    // Backdrop Ken Burns per AnimationPreset (kept completely static for Vedic Broadcast Reel temple stage)
    if (animateBackdrop) {
      filterParts.push(
        `[0:v]scale=${width}:${height}:flags=lanczos,setsar=1,zoompan=z='min(zoom+${animPreset.kenBurnsStep.toFixed(5)},${animPreset.kenBurnsZoomMax.toFixed(3)})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=${width}x${height}:fps=${fps},trim=end_frame=${totalFrames},setpts=PTS-STARTPTS,format=yuv420p[bg0]`
      );
    } else {
      filterParts.push(
        `[0:v]scale=${width}:${height}:flags=lanczos,setsar=1,fps=${fps},trim=end_frame=${totalFrames},setpts=PTS-STARTPTS,format=yuv420p[bg0]`
      );
    }

    let currentVideoLabel = '[bg0]';

    // Rotating sacred geometry / zodiac ring layer behind presenter & cards
    if (decorInputIdx !== null) {
      const radPerSec = ((animPreset.mandalaRotationDegPerSec * Math.PI) / 180).toFixed(4);
      const xExpr = decorCenterOffsetX !== null ? String(decorCenterOffsetX) : '(W-w)/2';
      filterParts.push(
        `[${decorInputIdx}:v]format=rgba,rotate=a='t*${radPerSec}':ow=iw:oh=ih:c=none[rot];${currentVideoLabel}[rot]overlay=x='${xExpr}':y='${decorCenterOffsetY}':eof_action=pass[vdec]`
      );
      currentVideoLabel = '[vdec]';
    }

    // Studio Broadcast Anchor / Presenter Portrait standing over rotating Zodiac Wheel & behind mid-divider/Panchang card
    if (presenterInputIdx !== null) {
      filterParts.push(
        `[${presenterInputIdx}:v]format=rgba[pr];${currentVideoLabel}[pr]overlay=0:0:eof_action=pass[vpr]`
      );
      currentVideoLabel = '[vpr]';
    }

    // Template-colored Particle Spritesheet with AnimationPreset velocity/sway/opacity
    if (particleInputIdx !== null) {
      const pSpeed = Math.max(8, animPreset.particleSpeedPxPerSec);
      const pSway = animPreset.particleSwayPx;
      const pOpacity = animPreset.particleOpacity.toFixed(2);
      filterParts.push(
        `[${particleInputIdx}:v]format=rgba,colorchannelmixer=aa=${pOpacity}[pt];${currentVideoLabel}[pt]overlay=x='round(sin(t*0.75)*${pSway})':y='-mod(t*${pSpeed},${height})':eof_action=pass[vp]`
      );
      currentVideoLabel = '[vp]';
    }

    // Crisp Pixel-Locked Foreground UI Slides Sequence
    // On Vedic Broadcast Reel, keep frames rock-solid (no full-screen alpha dip blink) so only the dimming spotlights snap cleanly.
    const transDur = animPreset.transitionDurationSec;
    const fgLabels: string[] = [];
    for (let i = 0; i < slideFiles.length; i++) {
      const idx = fgStartIdx + i;
      const dur = slideFrameCounts[i] / fps;
      const fades: string[] = [];
      if (!isBroadcastReel && slideFiles.length > 1) {
        if (i > 0) fades.push(`fade=t=in:st=0:d=${transDur.toFixed(2)}:alpha=1`);
        if (i < slideFiles.length - 1) fades.push(`fade=t=out:st=${Math.max(0.2, dur - transDur).toFixed(2)}:d=${transDur.toFixed(2)}:alpha=1`);
      }
      const fadeChain = fades.length > 0 ? `,${fades.join(',')}` : '';
      filterParts.push(`[${idx}:v]fps=${fps},trim=end_frame=${slideFrameCounts[i]},format=rgba${fadeChain},setpts=PTS-STARTPTS[fg${i}]`);
      fgLabels.push(`[fg${i}]`);
    }
    if (fgLabels.length > 1) {
      filterParts.push(`${fgLabels.join('')}concat=n=${fgLabels.length}:v=1:a=0,format=rgba[fgall]`);
    } else {
      filterParts.push(`${fgLabels[0]}format=rgba[fgall]`);
    }
    filterParts.push(`${currentVideoLabel}[fgall]overlay=0:0:eof_action=pass[vfg]`);
    currentVideoLabel = '[vfg]';

    // Compute active intervals where the brass Diya Remedy card is on screen (hidden on hook_3rashi / closing_3rashi)
    const diyaActiveIntervals: Array<{ start: number; end: number }> = [];
    let slideTimeCursor = 0;
    for (let i = 0; i < slideFiles.length; i++) {
      const dur = slideFrameCounts[i] / fps;
      const variant = params.slides[i]?.broadcastMeta?.slideVariant || 'single';
      if (variant !== 'hook_3rashi' && variant !== 'closing_3rashi') {
        const prev = diyaActiveIntervals[diyaActiveIntervals.length - 1];
        if (prev && Math.abs(prev.end - slideTimeCursor) < 0.005) {
          prev.end = slideTimeCursor + dur;
        } else {
          diyaActiveIntervals.push({ start: slideTimeCursor, end: slideTimeCursor + dur });
        }
      }
      slideTimeCursor += dur;
    }
    const diyaEnableExpr = buildFfmpegEnableExprFromIntervals(diyaActiveIntervals);

    // Glowing brass Diya lamp seated cleanly inside the Remedy card above the glass background
    if (diyaInputIdx !== null && diyaEnableExpr) {
      filterParts.push(
        `[${diyaInputIdx}:v]format=rgba[dy];${currentVideoLabel}[dy]overlay=0:0:eof_action=pass:enable='${diyaEnableExpr}'[vdy]`
      );
      currentVideoLabel = '[vdy]';
    }

    // Live organic flickering Diya flame halo over the wick
    if (diyaGlowInputIdx !== null && diyaEnableExpr) {
      filterParts.push(
        `[${diyaGlowInputIdx}:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(0.52+0.28*sin(2*PI*T*2.2)+0.16*cos(2*PI*T*3.9))'[dyg];${currentVideoLabel}[dyg]overlay=${diyaGlowX}:${diyaGlowY}:eof_action=pass:enable='${diyaEnableExpr}'[vdyg]`
      );
      currentVideoLabel = '[vdyg]';
    }

    // Animated golden-crimson Subscribe CTA pulse across the video
    if (ctaPulseInputIdx !== null && slideFiles.length > 0) {
      filterParts.push(
        `[${ctaPulseInputIdx}:v]format=rgba,geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(0.45+0.55*pow(sin(PI*T*1.6),2))'[ctap];${currentVideoLabel}[ctap]overlay=${ctaPulseX}:${ctaPulseY}:eof_action=pass[vcta]`
      );
      currentVideoLabel = '[vcta]';
    }

    // Template Frame + Optional AnimationPreset Rail Light Sweeps
    if (frameInputIdx !== null) {
      filterParts.push(`[${frameInputIdx}:v]format=rgba[fr];${currentVideoLabel}[fr]overlay=0:0:eof_action=pass[vf0]`);
      currentVideoLabel = '[vf0]';
      if (glintInputIdx !== null) {
        const gSpeed = Math.max(120, animPreset.lightSweepSpeedPxPerSec);
        filterParts.push(
          `[${glintInputIdx}:v]format=rgba,split[gl1][gl2];${currentVideoLabel}[gl1]overlay=x='mod(t*${gSpeed},${width})-130':y='14':eof_action=pass[vf1];[vf1][gl2]overlay=x='W-mod(t*${gSpeed},${width})-130':y='H-30':eof_action=pass[vf]`
        );
        currentVideoLabel = '[vf]';
      }
    }

    // Preserved Brand Logo Watermark Overlay
    if (logoInputIdx !== null) {
      const coords = getWatermarkOverlayCoordinates(watermarkPosition, isVertical);
      filterParts.push(
        `[${logoInputIdx}:v]format=rgba,colorchannelmixer=aa=${watermarkOpacity.toFixed(2)}[wm];${currentVideoLabel}[wm]overlay=${coords.xExpr}:${coords.yExpr}:eof_action=pass[vwm]`
      );
      currentVideoLabel = '[vwm]';
    }

    // Burn-in high-contrast Devanagari ASS subtitles
    if (assPath && fs.existsSync(assPath)) {
      const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
      filterParts.push(
        `${currentVideoLabel}ass='${escapedAss}':fontsdir='/usr/share/fonts/truetype/noto',format=yuv420p[outv]`
      );
    } else {
      filterParts.push(`${currentVideoLabel}format=yuv420p[outv]`);
    }

    let audioMapArg: string | null = null;
    if (voiceInputIdx !== null && bgmInputIdx !== null) {
      filterParts.push(
        `[${voiceInputIdx}:a]apad=whole_dur=${exactTotalDur.toFixed(3)},atrim=0:${exactTotalDur.toFixed(3)},volume=1.08[va];[${bgmInputIdx}:a]apad=whole_dur=${exactTotalDur.toFixed(3)},atrim=0:${exactTotalDur.toFixed(3)},volume=0.14[ba];[va][ba]amix=inputs=2:duration=first:dropout_transition=2[outa]`
      );
      audioMapArg = '[outa]';
    } else if (voiceInputIdx !== null) {
      filterParts.push(`[${voiceInputIdx}:a]apad=whole_dur=${exactTotalDur.toFixed(3)},atrim=0:${exactTotalDur.toFixed(3)}[outa]`);
      audioMapArg = '[outa]';
    } else if (bgmInputIdx !== null) {
      filterParts.push(`[${bgmInputIdx}:a]apad=whole_dur=${exactTotalDur.toFixed(3)},atrim=0:${exactTotalDur.toFixed(3)}[outa]`);
      audioMapArg = '[outa]';
    }

    ffArgs.push(
      '-filter_complex',
      filterParts.join(';'),
      '-map',
      '[outv]',
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-preset',
      'fast',
      '-crf',
      '22',
      '-pix_fmt',
      'yuv420p',
      '-colorspace',
      'bt709',
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-movflags',
      '+faststart'
    );

    if (audioMapArg) {
      ffArgs.push('-map', audioMapArg, '-c:a', 'aac', '-b:a', '192k');
    }
    if (srtInputIdx !== null) {
      ffArgs.push(
        '-map',
        `${srtInputIdx}:s`,
        '-c:s',
        'mov_text',
        `-metadata:s:s:0`,
        `language=${params.language === 'hi' ? 'hin' : 'eng'}`
      );
    }

    ffArgs.push('-t', exactTotalDur.toFixed(3), outPath);

    updateJob.run('RUNNING', 76, null, null, null, null, params.jobId);
    await runFfmpegForJob(params.jobId, ffArgs, checkCancelled);

    const hasAnyAudio = Boolean(voicePath || bgmPath);
    const validation = await validateVideoFile(
      outPath,
      width,
      height,
      hasAnyAudio,
      fps,
      Boolean(voicePath),
      Boolean(bgmPath),
      {
        burnedCaptionsApplied: Boolean(assPath),
        motionEffectsApplied: enableMotion,
        particleEffectsApplied: Boolean(particlePath),
        dynamicGoldenFrameApplied: Boolean(framePath),
        frameStyle,
        templateId: template.id,
        templateName: template.name,
        animationPresetId: animPreset.id,
        animationPresetName: animPreset.name,
        layoutValidation: layoutSummary,
        watermarkApplied: Boolean(preparedLogoPath),
        watermarkPosition: preparedLogoPath ? watermarkPosition : null,
        voiceProviderUsed,
        voiceSpeed,
        voicePitch,
        voiceTone,
        ttsFallbackUsed,
        ttsFallbackReason,
      }
    );
    if (!validation.valid) {
      throw new Error(`Video validation failed: ${validation.errors.join('; ')}`);
    }

    const fileHash = await new Promise<string>((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(outPath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
    db.prepare(
      `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
       VALUES (?, ?, ?, ?, ?)`
    ).run(
      'video_mp4',
      params.title,
      outPath,
      fileHash,
      JSON.stringify({
        jobId: params.jobId,
        format: params.format,
        theme: template.name,
        templateId: template.id,
        animationPresetId: animPreset.id,
        frameStyle,
        voiceSpeed,
        voicePitch,
        voiceTone,
        ttsFallbackUsed,
        validation,
      })
    );

    updateJob.run(
      'COMPLETED',
      100,
      outPath,
      JSON.stringify(validation),
      null,
      new Date().toISOString(),
      params.jobId
    );

    return { outputPath: outPath, validation };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const current = db.prepare('SELECT status FROM render_jobs WHERE job_id = ?').get(params.jobId) as
      | { status: string }
      | undefined;
    if (current?.status !== 'CANCELLED') {
      updateJob.run('FAILED', 0, null, null, msg, new Date().toISOString(), params.jobId);
    }
    throw err;
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup error
    }
  }
}

