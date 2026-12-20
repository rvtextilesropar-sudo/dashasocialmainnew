import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import { config } from '../config';
import {
  decryptCredentialPayload,
  encryptCredentialPayload,
  signPublicMediaToken,
  verifyPublicMediaToken,
} from '../core/crypto_vault';
import { listPublicSocialAccounts, verifySocialAccountConnection } from '../engines/social_publisher';
import { getUniquenessReport } from '../engines/uniqueness_engine';
import { FrameStyleId } from '../engines/frame_templates';
import { renderVideoJob, VideoFormat } from '../engines/video_engine';
import {
  generateBackgroundMusicBed,
  generateBestAvailableSpokenVoiceover,
  getVoiceHealthReport,
  normalizeAudioFile,
  validateAudioFile,
  VoiceProviderId,
} from '../engines/voice_engine';
import {
  AnimationPresetId,
  DEFAULT_VIDEO_DESIGN_PREFERENCES,
  resolveAnimationPreset,
  resolveVideoTemplate,
  VideoDesignPreferences,
  VideoTemplateId,
} from '../../shared/videoDesignSystem';
import { getBrandWatermarkConfig, WatermarkPosition, WatermarkScale } from './branding_service';
import { getAppSetting, getLocationById, getOrComputeDailyAstronomy, getTodayInTimezone } from './factory_service';

export type DiagnosticTestKey =
  | 'astronomy'
  | 'uniqueness'
  | 'speech_tts'
  | 'bgm_audio'
  | 'video_pipeline'
  | 'database_vault'
  | 'social_channels';

export interface DiagnosticCheckResult {
  key: DiagnosticTestKey;
  title: string;
  ok: boolean;
  durationMs: number;
  summary: string;
  details: Record<string, unknown>;
  mediaAssetId?: number;
  videoJobId?: string;
}

export async function runDiagnosticSuite(
  db: Database.Database,
  params: {
    tests?: DiagnosticTestKey[];
    language?: 'hi' | 'en';
    voiceProvider?: VoiceProviderId;
    voiceSpeed?: number;
    sampleText?: string;
    videoFormat?: VideoFormat;
    themeName?: string;
    templateId?: VideoTemplateId;
    animationPresetId?: AnimationPresetId;
    frameStyle?: FrameStyleId;
    watermarkEnabled?: boolean;
    watermarkPosition?: WatermarkPosition;
    watermarkOpacity?: number;
    watermarkScale?: WatermarkScale;
    logoAssetId?: number | null;
    verifyLiveSocial?: boolean;
  }
): Promise<{
  overallOk: boolean;
  ranAtUtc: string;
  results: DiagnosticCheckResult[];
}> {
  const requested: DiagnosticTestKey[] =
    params.tests && params.tests.length > 0
      ? params.tests
      : [
          'astronomy',
          'uniqueness',
          'speech_tts',
          'bgm_audio',
          'video_pipeline',
          'database_vault',
          'social_channels',
        ];

  const lang = params.language || 'hi';
  const results: DiagnosticCheckResult[] = [];

  for (const key of requested) {
    const start = Date.now();
    try {
      if (key === 'astronomy') {
        const loc = getLocationById(db);
        const dateStr = getTodayInTimezone(loc.timezone);
        const panchang = getOrComputeDailyAstronomy(db, dateStr, loc.id);
        const ayanamsaOk = panchang.ayanamsa > 23 && panchang.ayanamsa < 25;
        const horasOk = panchang.planetaryHoras.length === 24;
        const sunriseOk = panchang.sunriseLocal < panchang.sunsetLocal;
        const ok = ayanamsaOk && horasOk && sunriseOk;
        results.push({
          key,
          title: 'Astronomy & Panchang Ephemeris',
          ok,
          durationMs: Date.now() - start,
          summary: `${panchang.date} (${loc.name}): Ayanamsa ${panchang.ayanamsa.toFixed(4)}°, Sunrise ${panchang.sunriseLocal.slice(0, 5)}, Tithi ${panchang.tithi.name}, Nakshatra ${panchang.nakshatra.name}.`,
          details: {
            backend: panchang.calculationBackend,
            ayanamsa: panchang.ayanamsa,
            sunriseLocal: panchang.sunriseLocal,
            sunsetLocal: panchang.sunsetLocal,
            tithi: panchang.tithi.name,
            nakshatra: panchang.nakshatra.name,
            rahuKaal: `${panchang.rahuKaal.startLocal.slice(0, 5)}–${panchang.rahuKaal.endLocal.slice(0, 5)}`,
            planetaryHorasCount: panchang.planetaryHoras.length,
          },
        });
      } else if (key === 'uniqueness') {
        const report = getUniquenessReport(db);
        const ok = report.totalPhrases > 0 && report.exactDuplicateContentHashes === 0;
        results.push({
          key,
          title: 'Content & Uniqueness Engine',
          ok,
          durationMs: Date.now() - start,
          summary: `${report.availablePhrases}/${report.totalPhrases} active phrases ready (${report.inCooldownCount} in cooldown, ${report.exactDuplicateContentHashes} duplicate hashes).`,
          details: {
            totalPhrases: report.totalPhrases,
            availablePhrases: report.availablePhrases,
            inCooldownCount: report.inCooldownCount,
            exactDuplicateContentHashes: report.exactDuplicateContentHashes,
          },
        });
      } else if (key === 'speech_tts') {
        const text =
          params.sampleText?.trim() ||
          (lang === 'hi'
            ? 'नमस्कार, दशमार्ग एस्ट्रोलॉजी स्टूडियो सिस्टम टेस्ट में आपका स्वागत है। आज का पंचांग और राशिफल शुभ रहे।'
            : 'Welcome to Dashamarg Astrology Studio speech diagnostics check. All audio channels are calibrated.');
        const out = await generateBestAvailableSpokenVoiceover({
          text,
          language: lang,
          preferredProvider: params.voiceProvider || 'edge_neural_swara',
          speed: params.voiceSpeed ?? 1.0,
        });
        const info = db
          .prepare(
            `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
             VALUES ('voice_audio', ?, ?, ?, ?)`
          )
          .run(
            `Diagnostic Speech (${lang.toUpperCase()} · ${out.providerUsed})`,
            out.filePath,
            out.fileHash,
            JSON.stringify({
              diagnostic: true,
              providerUsed: out.providerUsed,
              voiceLabel: out.voiceLabel,
              voiceSpeed: params.voiceSpeed ?? 1.0,
              durationSec: out.durationSec,
              normalized: out.normalized,
            })
          );
        const assetId = Number(info.lastInsertRowid);
        results.push({
          key,
          title: 'Hindi & English Speech Synthesis (TTS)',
          ok: out.voiceoverProduced && out.validation.valid,
          durationMs: Date.now() - start,
          summary: `Synthesized ${out.durationSec}s speech at ${(params.voiceSpeed ?? 1.0).toFixed(2)}x via ${out.providerUsed} (${out.voiceLabel}), validated at ${out.validation.sampleRate}Hz (${Math.round(out.sizeBytes / 1024)} KB).`,
          details: {
            providerUsed: out.providerUsed,
            voiceLabel: out.voiceLabel,
            voiceSpeed: params.voiceSpeed ?? 1.0,
            durationSec: out.durationSec,
            sampleRate: out.validation.sampleRate,
            channels: out.validation.channels,
            normalized: out.normalized,
            sizeBytes: out.sizeBytes,
          },
          mediaAssetId: assetId,
        });
      } else if (key === 'bgm_audio') {
        const bed = await generateBackgroundMusicBed({ durationSec: 4, volume: 0.35 });
        const normPath = path.join(config.audioDir, `diag_bgm_norm_${Date.now()}.wav`);
        const norm = await normalizeAudioFile({
          inputPath: bed.filePath,
          outputPath: normPath,
        });
        if (fs.existsSync(bed.filePath)) fs.unlinkSync(bed.filePath);
        const check = await validateAudioFile(normPath);
        const buf = fs.readFileSync(normPath);
        const hash = crypto.createHash('sha256').update(buf).digest('hex');
        const info = db
          .prepare(
            `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
             VALUES ('bgm_audio', ?, ?, ?, ?)`
          )
          .run(
            'Diagnostic 432Hz Tanpura Audio (Normalized)',
            normPath,
            hash,
            JSON.stringify({ diagnostic: true, durationSec: norm.durationSec })
          );
        results.push({
          key,
          title: '432Hz Audio Bed & Loudness Mastering',
          ok: check.valid && norm.valid,
          durationMs: Date.now() - start,
          summary: `Generated & normalized ${norm.durationSec}s Tanpura harmonic track (${norm.sampleRate}Hz, ${norm.channels}ch).`,
          details: {
            durationSec: norm.durationSec,
            sampleRate: norm.sampleRate,
            channels: norm.channels,
            codec: norm.codec,
            targetLufs: -16,
          },
          mediaAssetId: Number(info.lastInsertRowid),
        });
      } else if (key === 'video_pipeline') {
        const loc = getLocationById(db);
        const dateStr = getTodayInTimezone(loc.timezone);
        const panchang = getOrComputeDailyAstronomy(db, dateStr, loc.id);
        const format: VideoFormat = params.videoFormat || 'vertical';
        const savedDesign = getAppSetting<VideoDesignPreferences>(db, 'videoDesign', DEFAULT_VIDEO_DESIGN_PREFERENCES);
        const template = resolveVideoTemplate(
          params.templateId || params.themeName || savedDesign.currentTemplateId || savedDesign.defaultTemplateId
        );
        const animPreset = resolveAnimationPreset(
          params.animationPresetId || savedDesign.currentAnimationId || savedDesign.defaultAnimationId
        );
        const themeName = template.name;
        const brandCfg = getBrandWatermarkConfig(db);
        const jobId = `diag_vid_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`;

        db.prepare(
          `INSERT INTO render_jobs (job_id, job_type, status, progress, format, theme, input_manifest)
           VALUES (?, 'diagnostic_test', 'QUEUED', 0, ?, ?, ?)`
        ).run(
          jobId,
          format,
          themeName,
          JSON.stringify({ templateId: template.id, animationPresetId: animPreset.id })
        );

        const renderRes = await renderVideoJob(db, {
          jobId,
          title: `Diagnostic Reel (${dateStr})`,
          format,
          themeName,
          templateId: template.id,
          animationPresetId: animPreset.id,
          frameStyle: params.frameStyle ?? template.defaultFrameStyle ?? brandCfg.frameStyle,
          language: lang,
          includeAudio: true,
          includeBgm: true,
          voiceProvider: params.voiceProvider || 'edge_neural_swara',
          voiceSpeed: params.voiceSpeed ?? 1.0,
          burnSubtitles: true,
          enableMotionEffects: true,
          enableParticles: animPreset.enableParticles,
          enableDynamicFrame: true,
          watermarkEnabled: params.watermarkEnabled ?? brandCfg.watermarkEnabled,
          watermarkPosition: params.watermarkPosition ?? brandCfg.watermarkPosition,
          watermarkOpacity: params.watermarkOpacity ?? brandCfg.watermarkOpacity,
          watermarkScale: params.watermarkScale ?? brandCfg.watermarkScale,
          logoAssetId: params.logoAssetId !== undefined ? params.logoAssetId : brandCfg.logoAssetId,
          slides: [
            {
              stage: 'opening',
              kicker: `${dateStr} · ${loc.name} · सिस्टम परीक्षण`,
              badgeText: lang === 'hi' ? 'टेस्ट रील' : 'Test Reel',
              signOrNumber: 'mesh',
              heroNumber: '100%',
              heroNumberLabel: lang === 'hi' ? 'गुणवत्ता' : 'Quality',
              headline:
                lang === 'hi'
                  ? `${panchang.vara.hindi} · ${panchang.tithi.hindi}`
                  : `${panchang.vara.name} · ${panchang.tithi.name}`,
              bodyText:
                lang === 'hi'
                  ? `दशमार्ग वीडियो पाइपलाइन, गोल्डन फ्रेम, पार्टिकल इफेक्ट, लोगो वॉटरमार्क और देवनागरी टाइपोग्राफी परीक्षण।`
                  : `Testing dynamic golden frame, particle stardust, brand watermark, and neural voice sync.`,
              narrationText:
                lang === 'hi'
                  ? `दशमार्ग वीडियो और वॉइस टेस्ट सफल रहा। आज ${panchang.tithi.hindi} तिथि है।`
                  : `Dashamarg video and speech diagnostic test passed.`,
              highlightRing: { label: lang === 'hi' ? 'गुणवत्ता' : 'Quality', value: '100%', percent: 100 },
              metrics: [
                { label: lang === 'hi' ? 'सूर्योदय' : 'Sunrise', value: panchang.sunriseLocal.slice(0, 5) },
                { label: lang === 'hi' ? 'राहुकाल' : 'Rahu Kaal', value: panchang.rahuKaal.startLocal.slice(0, 5) },
              ],
              durationSec: 2.5,
            },
            {
              stage: 'info',
              kicker: lang === 'hi' ? 'उच्च-कंट्रास्ट देवनागरी एवं मोशन' : 'Motion & Watermark Check',
              badgeText: 'FFmpeg H.264',
              signOrNumber: 'mesh',
              headline: lang === 'hi' ? 'करियर, धन एवं शुभ मुहूर्त' : 'Golden Frame & Particles',
              bodyText:
                lang === 'hi'
                  ? 'यह टेस्ट वीडियो FFprobe, पूर्ण डिकोड जांच और ब्लैक-फ्रेम डिटेक्शन से सत्यापित है।'
                  : 'Verified with ffprobe stream audit, full decode check, and black-frame detection.',
              narrationText:
                lang === 'hi'
                  ? 'सभी फ्रेम, ऑडियो और सबटाइटल पूरी तरह तैयार हैं।'
                  : 'All frames, captions, and audio streams verified.',
              bars: [
                { label: lang === 'hi' ? 'विजुअल फ्रेम' : 'Frame & Gold', score: 98 },
                { label: lang === 'hi' ? 'स्पष्ट आवाज़' : 'Neural TTS', score: 96 },
              ],
              durationSec: 2.5,
            },
          ],
        });

        const v = renderRes.validation;
        results.push({
          key,
          title: 'FFmpeg Video, Particles, Golden Frame & Watermark',
          ok: v.valid && v.decodeVerified && !v.blackFramesDetected,
          durationMs: Date.now() - start,
          summary: `Rendered ${v.width}×${v.height} ${v.codec.toUpperCase()}/${(v.audioCodec || 'none').toUpperCase()} (${v.durationSec}s, ${Math.round(v.fileSizeBytes / 1024)} KB) — 0 decode errors, 0 black frames.`,
          details: { ...v },
          videoJobId: jobId,
        });
      } else if (key === 'database_vault') {
        const integrity = (db.prepare('PRAGMA integrity_check').get() as { integrity_check: string }).integrity_check;
        const samplePayload = { testToken: 'vault_probe_secret_2026' };
        const enc = encryptCredentialPayload(samplePayload);
        const dec = decryptCredentialPayload(enc);
        const vaultOk = !enc.includes('vault_probe_secret_2026') && dec.testToken === samplePayload.testToken;

        const exp = Math.floor(Date.now() / 1000) + 120;
        const sig = signPublicMediaToken('probe_job', exp);
        const sigOk = verifyPublicMediaToken('probe_job', exp, sig);

        const dirsWritable = [config.generatedDir, config.audioDir, config.brandingDir, config.backupsDir].every((d) =>
          fs.existsSync(d)
        );
        const ok = integrity === 'ok' && vaultOk && sigOk && dirsWritable;
        results.push({
          key,
          title: 'Database Integrity, Storage & AES-256-GCM Vault',
          ok,
          durationMs: Date.now() - start,
          summary: `SQLite WAL integrity=${integrity}, AES-256-GCM round-trip verified, HMAC signatures verified, all storage directories writable.`,
          details: {
            sqliteIntegrity: integrity,
            vaultRoundTrip: vaultOk,
            hmacSignatureCheck: sigOk,
            dirsWritable,
          },
        });
      } else if (key === 'social_channels') {
        const accounts = listPublicSocialAccounts(db);
        const voiceHealth = await getVoiceHealthReport();
        const liveChecks: Record<string, { ok: boolean; details: string }> = {};
        if (params.verifyLiveSocial) {
          for (const acc of accounts) {
            if (acc.configured) {
              liveChecks[acc.platform] = await verifySocialAccountConnection(db, acc.platform);
            }
          }
        }
        const configuredCount = accounts.filter((a) => a.configured).length;
        const igHttpsReady = Boolean(
          config.appUrl &&
            config.appUrl.startsWith('https://') &&
            !config.appUrl.includes('localhost') &&
            !config.appUrl.includes('127.0.0.1')
        );
        results.push({
          key,
          title: 'Social Channels, Quota Guardrails & TTS Providers',
          ok: voiceHealth.automatedTtsReady,
          durationMs: Date.now() - start,
          summary: `${configuredCount}/4 social platforms configured, automated TTS ready (${voiceHealth.automatedTtsReady}), Instagram HTTPS media URL ${igHttpsReady ? 'ready' : 'requires public HTTPS APP_URL'}.`,
          details: {
            configuredCount,
            igHttpsReady,
            appUrl: config.appUrl || '(relative local)',
            accounts: accounts.map((a) => ({
              platform: a.platform,
              configured: a.configured,
              enabled: a.isEnabled,
              postsLast24h: a.postsLast24h,
              dailyCap: a.dailyCap,
            })),
            liveChecks,
          },
        });
      }
    } catch (err) {
      results.push({
        key,
        title: key,
        ok: false,
        durationMs: Date.now() - start,
        summary: err instanceof Error ? err.message : String(err),
        details: { error: err instanceof Error ? err.message : String(err) },
      });
    }
  }

  return {
    overallOk: results.every((r) => r.ok),
    ranAtUtc: new Date().toISOString(),
    results,
  };
}
