import { execFile, spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import * as googleTts from 'google-tts-api';
import { config } from '../config';

const execFileAsync = promisify(execFile);

export type VoiceProviderId =
  | 'edge_neural_swara'
  | 'edge_neural_madhur'
  | 'google_tts'
  | 'piper_local'
  | 'edge_tts'
  | 'espeak_ng'
  | 'manual_upload';

export type AudioBedProviderId = 'synthetic_tanpura_bed';

export type VoiceToneId =
  | 'warm_host'
  | 'calm_spiritual'
  | 'natural'
  | 'energetic_hook'
  | 'authoritative';

export type SlideVoiceRole = 'hook' | 'body' | 'remedy' | 'closing';

export interface VoiceTonePreset {
  id: VoiceToneId;
  label: string;
  pitchOffsetHz: number;
  rateOffsetPct: number;
  description: string;
}

export const VOICE_TONE_PRESETS: VoiceTonePreset[] = [
  {
    id: 'warm_host',
    label: 'Warm Host (Human-Like)',
    pitchOffsetHz: -3,
    rateOffsetPct: -4,
    description: 'Gentle chest warmth, natural sentence-to-sentence pitch flow, ideal for daily Rashifal.',
  },
  {
    id: 'calm_spiritual',
    label: 'Calm Spiritual',
    pitchOffsetHz: -5,
    rateOffsetPct: -8,
    description: 'Soothing, slower devotional cadence for Panchang, remedies, and blessings.',
  },
  {
    id: 'natural',
    label: 'Natural Neutral',
    pitchOffsetHz: 0,
    rateOffsetPct: 0,
    description: 'Balanced studio read with light melodic inflection between sentences.',
  },
  {
    id: 'energetic_hook',
    label: 'Engaging Reel Host',
    pitchOffsetHz: 2,
    rateOffsetPct: 3,
    description: 'Brighter, lively pitch swing suited for fast short-form Reels & hooks.',
  },
  {
    id: 'authoritative',
    label: 'Deep Broadcast Anchor',
    pitchOffsetHz: -7,
    rateOffsetPct: -5,
    description: 'Lower grounded news-anchor pitch for confident astrology delivery.',
  },
];

export class VoiceProviderUnavailableError extends Error {
  public readonly statusCode = 503;
  public readonly provider: string;
  public readonly voiceoverProduced = false;

  constructor(provider: string, message: string) {
    super(message);
    this.name = 'VoiceProviderUnavailableError';
    this.provider = provider;
  }
}

export interface VoiceProviderStatus {
  id: VoiceProviderId | AudioBedProviderId;
  role: 'spoken_voiceover' | 'background_music';
  name: string;
  available: boolean;
  offline: boolean;
  modelCount?: number;
  notes: string;
}

export interface VoiceProfile {
  id: string;
  name: string;
  language: 'hi' | 'en';
  provider: VoiceProviderId;
  speed: number;
  pitch: number;
  volume: number;
  tone?: VoiceToneId;
  description: string;
}

export interface AudioValidationReport {
  valid: boolean;
  codec: string;
  sampleRate: number;
  channels: number;
  durationSec: number;
  sizeBytes: number;
  errors: string[];
}

export interface GeneratedAudioResult {
  filePath: string;
  durationSec: number;
  providerUsed: string;
  voiceLabel: string;
  trackRole: 'spoken_voiceover' | 'background_music';
  voiceoverProduced: boolean;
  isSpeechSynthesis: boolean;
  normalized: boolean;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  pitchHz?: number;
  voiceTone?: VoiceToneId;
  processedText: string;
  fileHash: string;
  sizeBytes: number;
  validation: AudioValidationReport;
}

export const DEFAULT_VOICE_PROFILES: VoiceProfile[] = [
  {
    id: 'edge_hi_swara',
    name: 'Swara Neural (Hindi Studio Female)',
    language: 'hi',
    provider: 'edge_neural_swara',
    speed: 1.3,
    pitch: 7,
    volume: 1.0,
    tone: 'calm_spiritual',
    description: 'Warm, 96kbps broadcast-grade neural Hindi female voice (hi-IN-SwaraNeural) with expressive prosody.',
  },
  {
    id: 'edge_hi_madhur',
    name: 'Madhur Neural (Hindi Studio Male)',
    language: 'hi',
    provider: 'edge_neural_madhur',
    speed: 0.96,
    pitch: -3,
    volume: 1.0,
    tone: 'warm_host',
    description: 'Deep, 96kbps neural Hindi male voice (hi-IN-MadhurNeural) with natural pitch flow.',
  },
  {
    id: 'edge_en_neerja',
    name: 'Neerja Neural (Indian English Female)',
    language: 'en',
    provider: 'edge_neural_swara',
    speed: 0.98,
    pitch: -1,
    volume: 1.0,
    tone: 'warm_host',
    description: 'Warm Indian English female narrator (en-IN-NeerjaNeural) at 96kbps.',
  },
  {
    id: 'edge_en_prabhat',
    name: 'Prabhat Neural (Indian English Male)',
    language: 'en',
    provider: 'edge_neural_madhur',
    speed: 0.96,
    pitch: -3,
    volume: 1.0,
    tone: 'warm_host',
    description: 'Grounded Indian English male narrator (en-IN-PrabhatNeural) at 96kbps.',
  },
  {
    id: 'google_hi_standard',
    name: 'Google TTS (Hindi / English Backup)',
    language: 'hi',
    provider: 'google_tts',
    speed: 1.0,
    pitch: 0,
    volume: 1.0,
    tone: 'natural',
    description: 'Reliable HTTP chunked speech synthesis backup with broadcast vocal mastering.',
  },
  {
    id: 'piper_hi_rohan',
    name: 'Piper Hindi (Offline Local ONNX)',
    language: 'hi',
    provider: 'piper_local',
    speed: 1.0,
    pitch: 0,
    volume: 1.0,
    tone: 'natural',
    description: 'Offline neural Hindi speech synthesis when Piper binary + local .onnx model are installed.',
  },
  {
    id: 'manual_studio_hi',
    name: 'Manual Studio Voiceover Upload',
    language: 'hi',
    provider: 'manual_upload',
    speed: 1.0,
    pitch: 0,
    volume: 1.0,
    tone: 'natural',
    description: 'Pre-recorded Hindi WAV/MP3 studio track validated via ffprobe and loudness-normalized (-16 LUFS).',
  },
];

async function commandExists(cmd: string): Promise<boolean> {
  try {
    await execFileAsync('which', [cmd]);
    return true;
  } catch {
    return false;
  }
}

export function findPiperHindiModels(): string[] {
  const modelDir = path.join(config.storageDir, 'voice_models');
  if (!fs.existsSync(modelDir)) return [];
  return fs
    .readdirSync(modelDir)
    .filter((f) => f.endsWith('.onnx') && (f.includes('hi_IN') || f.includes('hi-IN') || f.includes('en_')))
    .map((f) => path.join(modelDir, f));
}

export async function detectVoiceProviders(): Promise<VoiceProviderStatus[]> {
  const [hasPiper, hasEspeak, hasFfmpeg] = await Promise.all([
    commandExists('piper'),
    commandExists('espeak-ng'),
    commandExists('ffmpeg'),
  ]);
  const piperModels = findPiperHindiModels();
  const piperReady = hasPiper && piperModels.length > 0;

  return [
    {
      id: 'edge_neural_swara',
      role: 'spoken_voiceover',
      name: 'Swara / Neerja Neural TTS (Built-in)',
      available: hasFfmpeg,
      offline: false,
      notes: 'Expressive studio female voice (hi-IN-SwaraNeural / en-IN-NeerjaNeural). Ready out of the box.',
    },
    {
      id: 'edge_neural_madhur',
      role: 'spoken_voiceover',
      name: 'Madhur / Prabhat Neural TTS (Built-in)',
      available: hasFfmpeg,
      offline: false,
      notes: 'Deep studio male voice (hi-IN-MadhurNeural / en-IN-PrabhatNeural). Ready out of the box.',
    },
    {
      id: 'google_tts',
      role: 'spoken_voiceover',
      name: 'Google Speech Synthesis Fallback (Built-in)',
      available: hasFfmpeg,
      offline: false,
      notes: 'Chunked Hindi & English narration fallback mastered to -16 LUFS.',
    },
    {
      id: 'piper_local',
      role: 'spoken_voiceover',
      name: 'Piper Local Neural TTS (Offline)',
      available: piperReady,
      offline: true,
      modelCount: piperModels.length,
      notes: !hasPiper
        ? 'Piper binary not installed; built-in Neural TTS (Swara/Madhur) is active by default.'
        : piperModels.length === 0
          ? 'Piper binary found, no .onnx models in storage/voice_models.'
          : `Ready with ${piperModels.length} local ONNX model(s).`,
    },
    {
      id: 'espeak_ng',
      role: 'spoken_voiceover',
      name: 'eSpeak NG Local Synthesizer',
      available: hasEspeak,
      offline: true,
      notes: hasEspeak ? 'eSpeak NG offline binary detected.' : 'espeak-ng binary is not installed in this container.',
    },
    {
      id: 'manual_upload',
      role: 'spoken_voiceover',
      name: 'Manual WAV/MP3 Voiceover Upload',
      available: hasFfmpeg,
      offline: true,
      notes: 'Validates uploaded WAV/MP3 via ffprobe, normalizes loudness (-16 LUFS), and syncs subtitles.',
    },
    {
      id: 'synthetic_tanpura_bed',
      role: 'background_music',
      name: '432Hz Harmonic Tanpura BGM Pad',
      available: hasFfmpeg,
      offline: true,
      notes: 'Generates gentle devotional background music bed (mixed under voiceover, never marked as speech).',
    },
  ];
}

export async function getVoiceHealthReport() {
  const providers = await detectVoiceProviders();
  const spokenProviders = providers.filter((p) => p.role === 'spoken_voiceover' && p.id !== 'manual_upload');
  const automatedTtsReady = spokenProviders.some((p) => p.available);
  return {
    automatedTtsReady,
    manualUploadReady: Boolean(providers.find((p) => p.id === 'manual_upload')?.available),
    bgmGeneratorReady: Boolean(providers.find((p) => p.id === 'synthetic_tanpura_bed')?.available),
    modelsDirectory: path.join(config.storageDir, 'voice_models'),
    detectedModels: findPiperHindiModels().map((m) => path.basename(m)),
    providers,
    checkedAtUtc: new Date().toISOString(),
  };
}

const DEFAULT_SPOKEN_PRONUNCIATION: Record<string, string> = {
  'दशमार्ग': 'दशा मार्ग',
  'दश-मार्ग': 'दशा मार्ग',
};

export function applyPronunciationDictionary(text: string, dictionary: Record<string, string>): string {
  let out = text;
  const merged = { ...DEFAULT_SPOKEN_PRONUNCIATION, ...dictionary };
  if (merged['दशमार्ग'] === 'दश-मार्ग') {
    merged['दशमार्ग'] = 'दशा मार्ग';
  }
  const entries = Object.entries(merged).sort((a, b) => b[0].length - a[0].length);
  for (const [term, replacement] of entries) {
    if (term.trim()) {
      out = out.split(term).join(replacement);
    }
  }
  return out;
}

export function estimateSpeechDurationSec(text: string, speed = 1.0): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const wordsPerSec = 2.15 * Math.max(0.6, Math.min(1.6, speed));
  return Math.max(4, Math.min(240, Math.round(words / wordsPerSec)));
}

/**
 * Validates WAV / MP3 / M4A / OGG files using ffprobe + full FFmpeg decode.
 */
export async function validateAudioFile(filePath: string): Promise<AudioValidationReport> {
  const errors: string[] = [];
  if (!fs.existsSync(filePath)) {
    return { valid: false, codec: '', sampleRate: 0, channels: 0, durationSec: 0, sizeBytes: 0, errors: ['Audio file missing.'] };
  }
  const stat = fs.statSync(filePath);
  if (stat.size < 256) {
    errors.push(`Audio file too small (${stat.size} bytes).`);
  }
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
    const aStream = streams.find((s) => s.codec_type === 'audio');
    if (!aStream) {
      errors.push('No decodable audio stream detected by ffprobe.');
    }
    const codec = String(aStream?.codec_name || '');
    const sampleRate = Number(aStream?.sample_rate || 0);
    const channels = Number(aStream?.channels || 0);
    const durationSec = Number(info.format?.duration || aStream?.duration || 0);
    if (durationSec <= 0.1) {
      errors.push(`Invalid audio duration (${durationSec}s).`);
    }
    await execFileAsync('ffmpeg', ['-v', 'error', '-i', filePath, '-f', 'null', '-']);
    return {
      valid: errors.length === 0,
      codec,
      sampleRate,
      channels,
      durationSec: Number(durationSec.toFixed(2)),
      sizeBytes: stat.size,
      errors,
    };
  } catch (err) {
    errors.push(`Audio decode validation failed: ${err instanceof Error ? err.message : String(err)}`);
    return { valid: false, codec: '', sampleRate: 0, channels: 0, durationSec: 0, sizeBytes: stat.size, errors };
  }
}

/**
 * Applies EBU R128 loudness normalization (-16 LUFS), warm broadcast vocal EQ, and optional speed adjustment.
 */
export async function normalizeAudioFile(params: {
  inputPath: string;
  outputPath: string;
  speed?: number;
  volume?: number;
  vocalPresenceBoost?: boolean;
}): Promise<AudioValidationReport> {
  const speed = Math.max(0.6, Math.min(1.6, params.speed ?? 1.0));
  const volume = Math.max(0.1, Math.min(1.5, params.volume ?? 1.0));
  const filters: string[] = [];
  if (Math.abs(speed - 1.0) > 0.01) {
    filters.push(`atempo=${speed.toFixed(2)}`);
  }
  if (params.vocalPresenceBoost) {
    filters.push(
      'highpass=f=80',
      'equalizer=f=210:width_type=o:width=1.2:g=2.0',
      'equalizer=f=420:width_type=o:width=1.2:g=-1.2',
      'equalizer=f=3000:width_type=o:width=1.3:g=1.6',
      'equalizer=f=6500:width_type=o:width=1.0:g=-2.0',
      'lowpass=f=11500',
      'acompressor=threshold=-20dB:ratio=2.4:attack=15:release=140:makeup=1.5'
    );
  }
  filters.push('loudnorm=I=-16:TP=-1.5:LRA=9');
  if (Math.abs(volume - 1.0) > 0.01) {
    filters.push(`volume=${volume.toFixed(2)}`);
  }
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    params.inputPath,
    '-af',
    filters.join(','),
    '-ar',
    '44100',
    '-ac',
    '2',
    params.outputPath,
  ]);
  return validateAudioFile(params.outputPath);
}

function parseSrtTimestampSec(ts: string): number | null {
  const m = ts.trim().match(/^(\d{2}):(\d{2}):(\d{2})[,.](\d{3})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  const s = Number(m[3]);
  const ms = Number(m[4]);
  if ([h, min, s, ms].some((n) => Number.isNaN(n))) return null;
  return h * 3600 + min * 60 + s + ms / 1000;
}

function parseSrtBlocksWithTimings(
  srtText: string
): Array<{ start: number | null; end: number | null; text: string }> {
  const blocks = srtText.trim().split(/\n\s*\n/).filter(Boolean);
  return blocks
    .map((block) => {
      const lines = block.split('\n');
      const timeLine = lines[1] || '';
      let start: number | null = null;
      let end: number | null = null;
      if (timeLine.includes('-->')) {
        const [a, b] = timeLine.split('-->');
        start = parseSrtTimestampSec(a);
        end = parseSrtTimestampSec(b);
      }
      const text = (lines.slice(2).join('\n') || lines[lines.length - 1] || '').trim();
      return { start, end, text };
    })
    .filter((b) => b.text.length > 0);
}

/**
 * Aligns SRT subtitle timings cleanly: preserves exact per-slide timestamps when generated
 * from measured per-slide speech durations, or proportionally rescales uniform tracks.
 */
export function buildSubtitleSyncTrack(
  srtText: string,
  actualAudioDurationSec: number,
  options?: { preserveExistingTimings?: boolean }
): string {
  const parsed = parseSrtBlocksWithTimings(srtText);
  if (parsed.length === 0 || actualAudioDurationSec <= 0) return srtText;

  const hasExactCues =
    Boolean(options?.preserveExistingTimings) &&
    parsed.every((c) => c.start !== null && c.end !== null && (c.end as number) > (c.start as number));

  const perLine = actualAudioDurationSec / parsed.length;
  const fmt = (sec: number) => {
    const safeSec = Math.max(0, sec);
    const ms = Math.round((safeSec - Math.floor(safeSec)) * 1000);
    const total = Math.floor(safeSec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  };

  return parsed
    .map((cue, idx) => {
      const start = hasExactCues ? (cue.start as number) : idx * perLine;
      const end = hasExactCues ? (cue.end as number) : (idx + 1) * perLine;
      return `${idx + 1}\n${fmt(start)} --> ${fmt(end)}\n${cue.text}\n`;
    })
    .join('\n');
}

function hexToAssBgr(hex: string, alpha = '00'): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return `&H${alpha}060A17`;
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H${alpha}${b}${g}${r}`.toUpperCase();
}

/**
 * Converts SRT text to a broadcast-grade ASS subtitle script for burned-in libass rendering
 * with Noto Sans Devanagari font, legible backing box adapted for light/dark templates, and safe lower-margin placement.
 */
export function buildAssSubtitleTrack(params: {
  srtText: string;
  actualDurationSec: number;
  width: number;
  height: number;
  accentHex?: string;
  subtitleTextHex?: string;
  subtitleOutlineHex?: string;
  subtitleBoxBgHex?: string;
  marginVOverride?: number;
  fontSizeOverride?: number;
  preserveExistingTimings?: boolean;
}): string {
  const parsed = parseSrtBlocksWithTimings(params.srtText);
  const perLine =
    parsed.length > 0 && params.actualDurationSec > 0 ? params.actualDurationSec / parsed.length : 3;
  const hasExactCues =
    Boolean(params.preserveExistingTimings) &&
    parsed.every((c) => c.start !== null && c.end !== null && (c.end as number) > (c.start as number));
  const isVertical = params.height > params.width;
  const fontSize = params.fontSizeOverride ?? (isVertical ? 40 : params.width >= 1900 ? 36 : 32);
  const marginV = params.marginVOverride ?? (isVertical ? 168 : 58);

  const primaryAss = params.subtitleTextHex ? hexToAssBgr(params.subtitleTextHex, '00') : '&H00FFF9EE';
  const secondaryAss = params.accentHex ? hexToAssBgr(params.accentHex, '00') : '&H00329BD9';
  const outlineAss = params.subtitleOutlineHex ? hexToAssBgr(params.subtitleOutlineHex, '00') : '&H00060A17';
  const backAss = params.subtitleBoxBgHex ? hexToAssBgr(params.subtitleBoxBgHex, 'CC') : '&HC4060A17';

  const fmtAss = (sec: number) => {
    const safeSec = Math.max(0, sec);
    const h = Math.floor(safeSec / 3600);
    const m = Math.floor((safeSec % 3600) / 60);
    const s = Math.floor(safeSec % 60);
    const cs = Math.min(99, Math.round((safeSec - Math.floor(safeSec)) * 100));
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
  };

  const linesOut: string[] = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${params.width}`,
    `PlayResY: ${params.height}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: DashamargCaption,Noto Sans Devanagari,${fontSize},${primaryAss},${secondaryAss},${outlineAss},${backAss},-1,0,0,0,100,100,0,0,3,10,0,2,88,88,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  parsed.forEach((cue, idx) => {
    const raw = cue.text.replace(/\n+/g, ' ').trim();
    if (!raw) return;
    const clipped = raw.length > 84 ? `${raw.slice(0, 81)}...` : raw;
    const safe = clipped.replace(/[{}\\]/g, '');
    const startSec = hasExactCues ? (cue.start as number) : idx * perLine;
    const rawEnd = hasExactCues ? (cue.end as number) : (idx + 1) * perLine;
    const endSec = Math.max(startSec + 0.35, rawEnd - 0.04);
    linesOut.push(`Dialogue: 0,${fmtAss(startSec)},${fmtAss(endSec)},DashamargCaption,,0,0,0,,{\\fad(90,80)}${safe}`);
  });

  return linesOut.join('\n') + '\n';
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Cleans visual symbols into natural spoken punctuation so TTS pauses smoothly
 * instead of rushing or reading awkward glyphs.
 */
function preprocessSpeechText(text: string): string {
  return text
    .replace(/[•·▪▸★☆✨🌟🙏🕉️☀️🌙🔥💫🎯]+/g, ' ')
    .replace(/\s*\|\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/\.{3,}/g, '। ')
    .replace(/([।!?]){2,}/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getTonePreset(tone?: VoiceToneId): VoiceTonePreset {
  return VOICE_TONE_PRESETS.find((p) => p.id === tone) || VOICE_TONE_PRESETS.find((p) => p.id === 'calm_spiritual')!;
}

function getSlideRoleProsodyOffset(role?: SlideVoiceRole): { pitchHz: number; ratePct: number } {
  switch (role) {
    case 'hook':
      return { pitchHz: 2, ratePct: 2 };
    case 'remedy':
      return { pitchHz: -2, ratePct: -4 };
    case 'closing':
      return { pitchHz: -3, ratePct: -6 };
    case 'body':
    default:
      return { pitchHz: 0, ratePct: 0 };
  }
}

function clampPitchHz(hz: number): number {
  return Math.max(-24, Math.min(24, Math.round(hz)));
}

function clampRatePct(pct: number): number {
  return Math.max(-40, Math.min(45, Math.round(pct)));
}

function buildExpressiveEdgeSsml(params: {
  voiceName: string;
  voiceLocale: string;
  sentences: string[];
  basePitchHz: number;
  baseRatePct: number;
  slideRole?: SlideVoiceRole;
}): string {
  const total = params.sentences.length;
  const prosodyBlocks = params.sentences.map((sentence, idx) => {
    const trimmed = sentence.trim();
    let pitchDelta = 0;
    let rateDelta = 0;

    if (idx === 0 && total > 1) {
      // Gentle opening lift to engage listener
      pitchDelta += 2;
      rateDelta += 1;
    } else if (idx === total - 1 && total > 1) {
      // Warm downward cadence at end of paragraph/slide
      pitchDelta -= 2;
      rateDelta -= 3;
    } else if (total > 2) {
      // Subtle melodic variation across middle sentences to avoid robotic monotone
      pitchDelta += idx % 2 === 0 ? 1 : -1;
      rateDelta += idx % 2 === 0 ? 0 : -1;
    }

    if (trimmed.endsWith('?') || /\b(क्या|कैसे|क्यों|कब)\b/.test(trimmed)) {
      pitchDelta += 2;
    } else if (trimmed.endsWith('!') || params.slideRole === 'hook') {
      pitchDelta += 1;
    }

    const pHz = clampPitchHz(params.basePitchHz + pitchDelta);
    const rPct = clampRatePct(params.baseRatePct + rateDelta);
    const pStr = `${pHz >= 0 ? '+' : ''}${pHz}Hz`;
    const rStr = `${rPct >= 0 ? '+' : ''}${rPct}%`;
    return `<prosody pitch="${pStr}" rate="${rStr}" volume="+0%">${escapeXml(trimmed)}</prosody>`;
  });

  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xmlns:mstts="https://www.w3.org/2001/mstts" xml:lang="${params.voiceLocale}"><voice name="${params.voiceName}">${prosodyBlocks.join(' ')}</voice></speak>`;
}

async function synthesizeEdgeNeuralMp3(params: {
  text: string;
  language: 'hi' | 'en';
  voiceVariant: 'swara' | 'madhur';
  speed: number;
  pitch: number;
  voiceTone?: VoiceToneId;
  slideRole?: SlideVoiceRole;
  outMp3Path: string;
}): Promise<string> {
  const voiceName =
    params.language === 'hi'
      ? params.voiceVariant === 'madhur'
        ? 'hi-IN-MadhurNeural'
        : 'hi-IN-SwaraNeural'
      : params.voiceVariant === 'madhur'
        ? 'en-IN-PrabhatNeural'
        : 'en-IN-NeerjaNeural';
  const voiceLocale = params.language === 'hi' ? 'hi-IN' : 'en-IN';

  const tonePreset = getTonePreset(params.voiceTone);
  const roleOffset = getSlideRoleProsodyOffset(params.slideRole);
  const baseRatePct = clampRatePct(Math.round((params.speed - 1.0) * 100) + tonePreset.rateOffsetPct + roleOffset.ratePct);
  const basePitchHz = clampPitchHz((params.pitch || 0) + tonePreset.pitchOffsetHz + roleOffset.pitchHz);

  const cleanedText = preprocessSpeechText(params.text);
  const sentences = cleanedText
    .split(/(?<=[।.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const effectiveSentences = sentences.length > 0 ? sentences : [cleanedText || params.text.trim()];

  // Group sentences cleanly into ~420-char SSML requests so WebSockets stay fast and reliable
  const sentenceGroups: string[][] = [];
  let currentGroup: string[] = [];
  let currentLen = 0;
  for (const s of effectiveSentences) {
    if (currentGroup.length > 0 && currentLen + s.length + 1 > 420) {
      sentenceGroups.push(currentGroup);
      currentGroup = [s];
      currentLen = s.length;
    } else {
      currentGroup.push(s);
      currentLen += s.length + 1;
    }
  }
  if (currentGroup.length > 0) sentenceGroups.push(currentGroup);

  const tts = new MsEdgeTTS();
  const chunkFiles: string[] = [];
  try {
    await tts.setMetadata(voiceName, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);

    const rateStr = `${baseRatePct >= 0 ? '+' : ''}${baseRatePct}%`;
    const pitchStr = `${basePitchHz >= 0 ? '+' : ''}${basePitchHz}Hz`;

    for (let gi = 0; gi < sentenceGroups.length; gi++) {
      const group = sentenceGroups[gi];
      const buffers: Buffer[] = [];
      try {
        const ssml = buildExpressiveEdgeSsml({
          voiceName,
          voiceLocale,
          sentences: group,
          basePitchHz,
          baseRatePct,
          slideRole: params.slideRole,
        });
        const { audioStream } = tts.rawToStream(ssml);
        for await (const data of audioStream as AsyncIterable<Buffer>) {
          buffers.push(Buffer.isBuffer(data) ? data : Buffer.from(data));
        }
      } catch {
        // Fallback to plain toStream if SSML chunk rejected
        buffers.length = 0;
        const { audioStream } = tts.toStream(group.join(' '), { rate: rateStr, pitch: pitchStr });
        for await (const data of audioStream as AsyncIterable<Buffer>) {
          buffers.push(Buffer.isBuffer(data) ? data : Buffer.from(data));
        }
      }
      const chunkBuf = Buffer.concat(buffers);
      if (chunkBuf.length >= 256) {
        const tmpChunk = `${params.outMp3Path}.part${gi}.mp3`;
        fs.writeFileSync(tmpChunk, chunkBuf);
        chunkFiles.push(tmpChunk);
      }
    }

    if (chunkFiles.length === 0) {
      throw new Error(`Edge Neural TTS (${voiceName}) produced an empty audio stream.`);
    }

    if (chunkFiles.length === 1) {
      fs.renameSync(chunkFiles[0], params.outMp3Path);
      chunkFiles.length = 0;
    } else {
      // Stitch multi-chunk narrations with a natural 200ms breath pause between groups
      const ffArgs: string[] = ['-y'];
      const filters: string[] = [];
      const labels: string[] = [];
      for (let i = 0; i < chunkFiles.length; i++) {
        ffArgs.push('-i', chunkFiles[i]);
        if (i < chunkFiles.length - 1) {
          filters.push(`[${i}:a]apad=pad_dur=0.20[ck${i}]`);
        } else {
          filters.push(`[${i}:a]anull[ck${i}]`);
        }
        labels.push(`[ck${i}]`);
      }
      filters.push(`${labels.join('')}concat=n=${chunkFiles.length}:v=0:a=1[ckout]`);
      ffArgs.push('-filter_complex', filters.join(';'), '-map', '[ckout]', '-c:a', 'libmp3lame', '-b:a', '96k', params.outMp3Path);
      await execFileAsync('ffmpeg', ffArgs);
    }

    return voiceName;
  } finally {
    try {
      tts.close();
    } catch {
      // ignore close errors
    }
    for (const f of chunkFiles) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore cleanup errors
      }
    }
  }
}

async function synthesizeGoogleTtsMp3(params: {
  text: string;
  language: 'hi' | 'en';
  speed: number;
  outMp3Path: string;
}): Promise<string> {
  const results = await googleTts.getAllAudioBase64(params.text, {
    lang: params.language,
    slow: params.speed < 0.85,
    host: 'https://translate.google.com',
    timeout: 12000,
    splitPunct: '।.!?\n,',
  });
  const buffers = results.map((r) => Buffer.from(r.base64, 'base64'));
  const combined = Buffer.concat(buffers);
  if (combined.length < 256) {
    throw new Error('Google TTS returned empty audio chunks.');
  }
  fs.writeFileSync(params.outMp3Path, combined);
  return `google-tts-${params.language}`;
}

/**
 * Generates an actual SPOKEN voiceover using the selected TTS provider.
 * Throws VoiceProviderUnavailableError when the explicitly requested offline/CLI provider is absent —
 * NEVER substitutes a harmonic drone and reports voiceover success.
 */
export async function generateSpokenVoiceover(params: {
  text: string;
  language: 'hi' | 'en';
  provider: VoiceProviderId;
  speed?: number;
  pitch?: number;
  voiceTone?: VoiceToneId;
  slideRole?: SlideVoiceRole;
  volume?: number;
  dictionary?: Record<string, string>;
  outputFilename?: string;
}): Promise<GeneratedAudioResult> {
  fs.mkdirSync(config.audioDir, { recursive: true });
  fs.mkdirSync(config.temporaryDir, { recursive: true });

  const speed = Math.max(0.6, Math.min(1.6, params.speed ?? 1.3));
  const pitch = Math.max(-20, Math.min(20, params.pitch ?? 7));
  const voiceTone: VoiceToneId = params.voiceTone ?? 'calm_spiritual';
  const volume = Math.max(0.1, Math.min(1.2, params.volume ?? 1.0));
  const processedText = applyPronunciationDictionary(params.text, params.dictionary || {});
  const providers = await detectVoiceProviders();
  const chosen = providers.find((p) => p.id === params.provider);

  if (params.provider === 'manual_upload') {
    throw new VoiceProviderUnavailableError('manual_upload', 'Use /voice/upload to supply a recorded WAV or MP3 studio voiceover.');
  }

  if (
    config.ttsMode === 'local_only' &&
    (params.provider === 'edge_neural_swara' ||
      params.provider === 'edge_neural_madhur' ||
      params.provider === 'edge_tts' ||
      params.provider === 'google_tts')
  ) {
    throw new VoiceProviderUnavailableError(
      params.provider,
      'TTS_MODE=local_only is enabled. External cloud TTS providers are blocked; use piper_local, espeak_ng, or manual_upload.'
    );
  }

  if (params.provider === 'piper_local' || params.provider === 'espeak_ng') {
    if (!chosen || !chosen.available) {
      throw new VoiceProviderUnavailableError(
        params.provider,
        `${chosen?.name || params.provider} is unavailable in this environment. ${chosen?.notes || ''}`.trim()
      );
    }
  }

  const stamp = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const rawWavPath = path.join(config.temporaryDir, `raw_${stamp}.wav`);
  const tmpMp3Path = path.join(config.temporaryDir, `raw_${stamp}.mp3`);
  const finalName = params.outputFilename || `voice_${params.language}_${stamp}.wav`;
  const finalPath = path.join(config.audioDir, finalName);

  let voiceLabel = String(params.provider);
  let speedFilterNeeded = false;
  let fallbackUsed = false;
  let fallbackReason: string | undefined;

  try {
    if (params.provider === 'edge_neural_swara' || params.provider === 'edge_neural_madhur' || params.provider === 'edge_tts') {
      const variant = params.provider === 'edge_neural_madhur' ? 'madhur' : 'swara';
      try {
        voiceLabel = await synthesizeEdgeNeuralMp3({
          text: processedText,
          language: params.language,
          voiceVariant: variant,
          speed,
          pitch,
          voiceTone,
          slideRole: params.slideRole,
          outMp3Path: tmpMp3Path,
        });
      } catch (edgeErr) {
        if (params.provider === 'edge_tts') {
          throw new VoiceProviderUnavailableError(
            'edge_tts',
            `Edge Neural TTS failed: ${edgeErr instanceof Error ? edgeErr.message : String(edgeErr)}`
          );
        }
        // Fallback cleanly to Google TTS if Edge WebSocket throttles, and report it transparently
        fallbackUsed = true;
        fallbackReason = edgeErr instanceof Error ? edgeErr.message : String(edgeErr);
        voiceLabel = await synthesizeGoogleTtsMp3({
          text: preprocessSpeechText(processedText),
          language: params.language,
          speed,
          outMp3Path: tmpMp3Path,
        });
        speedFilterNeeded = Math.abs(speed - 1.0) > 0.03;
      }
      await execFileAsync('ffmpeg', ['-y', '-i', tmpMp3Path, '-ar', '44100', '-ac', '2', rawWavPath]);
    } else if (params.provider === 'google_tts') {
      voiceLabel = await synthesizeGoogleTtsMp3({
        text: preprocessSpeechText(processedText),
        language: params.language,
        speed,
        outMp3Path: tmpMp3Path,
      });
      speedFilterNeeded = Math.abs(speed - 1.0) > 0.03;
      await execFileAsync('ffmpeg', ['-y', '-i', tmpMp3Path, '-ar', '44100', '-ac', '2', rawWavPath]);
    } else if (params.provider === 'piper_local') {
      const models = findPiperHindiModels();
      const preferred =
        models.find((m) => (params.language === 'hi' ? m.includes('hi_IN') || m.includes('hi-IN') : m.includes('en_'))) ||
        models[0];
      await new Promise<void>((resolve, reject) => {
        const child = spawn('piper', [
          '--model',
          preferred,
          '--length_scale',
          String((1 / speed).toFixed(2)),
          '--output_file',
          rawWavPath,
        ]);
        let stderr = '';
        child.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        child.on('close', (code: number) => {
          if (code === 0 && fs.existsSync(rawWavPath)) resolve();
          else reject(new Error(`Piper exited with code ${code}: ${stderr}`));
        });
        child.stdin.write(processedText);
        child.stdin.end();
      });
      voiceLabel = path.basename(preferred);
    } else if (params.provider === 'espeak_ng') {
      await execFileAsync('espeak-ng', [
        '-v',
        params.language === 'hi' ? 'hi' : 'en',
        '-s',
        String(Math.round(145 * speed)),
        '-w',
        rawWavPath,
        processedText,
      ]);
      voiceLabel = `espeak-ng-${params.language}`;
    }

    const validation = await normalizeAudioFile({
      inputPath: rawWavPath,
      outputPath: finalPath,
      speed: speedFilterNeeded ? speed : 1.0,
      volume,
      vocalPresenceBoost: true,
    });
    if (!validation.valid) {
      throw new Error(`Normalized voiceover failed validation: ${validation.errors.join('; ')}`);
    }

    const buf = fs.readFileSync(finalPath);
    return {
      filePath: finalPath,
      durationSec: validation.durationSec,
      providerUsed: params.provider,
      voiceLabel,
      trackRole: 'spoken_voiceover',
      voiceoverProduced: true,
      isSpeechSynthesis: true,
      normalized: true,
      fallbackUsed,
      fallbackReason,
      pitchHz: pitch,
      voiceTone,
      processedText,
      fileHash: crypto.createHash('sha256').update(buf).digest('hex'),
      sizeBytes: buf.length,
      validation,
    };
  } catch (err) {
    if (err instanceof VoiceProviderUnavailableError) throw err;
    throw new VoiceProviderUnavailableError(
      params.provider,
      `Spoken TTS synthesis failed (${params.provider}): ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    if (fs.existsSync(rawWavPath)) fs.unlinkSync(rawWavPath);
    if (fs.existsSync(tmpMp3Path)) fs.unlinkSync(tmpMp3Path);
  }
}

/**
 * Tries preferred spoken neural provider (Swara / Madhur) and falls back cleanly to Google TTS
 * before reporting 503 if network/TTS is unreachable.
 */
export async function generateBestAvailableSpokenVoiceover(params: {
  text: string;
  language: 'hi' | 'en';
  preferredProvider?: VoiceProviderId;
  speed?: number;
  pitch?: number;
  voiceTone?: VoiceToneId;
  slideRole?: SlideVoiceRole;
  volume?: number;
  dictionary?: Record<string, string>;
  outputFilename?: string;
}): Promise<GeneratedAudioResult> {
  const order: VoiceProviderId[] = [];
  if (params.preferredProvider && params.preferredProvider !== 'manual_upload') {
    order.push(params.preferredProvider);
  }
  for (const p of ['edge_neural_swara', 'google_tts'] as VoiceProviderId[]) {
    if (!order.includes(p)) order.push(p);
  }

  let lastErr: unknown;
  for (let i = 0; i < order.length; i++) {
    const provider = order[i];
    try {
      const res = await generateSpokenVoiceover({
        text: params.text,
        language: params.language,
        provider,
        speed: params.speed,
        pitch: params.pitch,
        voiceTone: params.voiceTone,
        slideRole: params.slideRole,
        volume: params.volume,
        dictionary: params.dictionary,
        outputFilename: params.outputFilename,
      });
      if (i > 0 && params.preferredProvider && provider !== params.preferredProvider) {
        res.fallbackUsed = true;
        res.fallbackReason =
          res.fallbackReason ||
          (lastErr instanceof Error ? lastErr.message : `Preferred provider ${params.preferredProvider} unavailable.`);
      }
      return res;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error
    ? lastErr
    : new VoiceProviderUnavailableError('tts', 'No spoken TTS provider succeeded.');
}

/**
 * Explicitly generates a soothing 432Hz/136.1Hz harmonic tanpura background pad (NOT spoken speech).
 * Always sets `voiceoverProduced: false` and `trackRole: 'background_music'`.
 */
export async function generateBackgroundMusicBed(params: {
  durationSec: number;
  volume?: number;
  outputFilename?: string;
}): Promise<GeneratedAudioResult> {
  fs.mkdirSync(config.audioDir, { recursive: true });
  const durationSec = Math.max(2, Math.min(240, Math.round(params.durationSec)));
  const volume = Math.max(0.05, Math.min(0.9, params.volume ?? 0.25));
  const outName = params.outputFilename || `bgm_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.wav`;
  const outPath = path.join(config.audioDir, outName);

  const filter = `sine=frequency=136.1:duration=${durationSec}[a];sine=frequency=204.15:duration=${durationSec}[b];sine=frequency=272.2:duration=${durationSec}[c];sine=frequency=408.3:duration=${durationSec}[d];[a][b][c][d]amix=inputs=4:weights='1 0.7 0.45 0.2',lowpass=f=900,volume=${volume.toFixed(2)},afade=t=in:st=0:d=1.2,afade=t=out:st=${Math.max(1, durationSec - 1.4)}:d=1.4`;
  await execFileAsync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
    '-filter_complex',
    filter,
    '-t',
    String(durationSec),
    '-ar',
    '44100',
    '-ac',
    '2',
    outPath,
  ]);

  const validation = await validateAudioFile(outPath);
  const buf = fs.readFileSync(outPath);
  return {
    filePath: outPath,
    durationSec: validation.durationSec,
    providerUsed: 'synthetic_tanpura_bed',
    voiceLabel: '432Hz Om / Tanpura Ambient Pad',
    trackRole: 'background_music',
    voiceoverProduced: false,
    isSpeechSynthesis: false,
    normalized: false,
    processedText: '',
    fileHash: crypto.createHash('sha256').update(buf).digest('hex'),
    sizeBytes: buf.length,
    validation,
  };
}

export async function generateVoiceAudioFile(params: {
  text: string;
  language: 'hi' | 'en';
  provider: VoiceProviderId | AudioBedProviderId;
  speed?: number;
  pitch?: number;
  voiceTone?: VoiceToneId;
  slideRole?: SlideVoiceRole;
  volume?: number;
  dictionary?: Record<string, string>;
  outputFilename?: string;
}): Promise<GeneratedAudioResult> {
  if (params.provider === 'synthetic_tanpura_bed') {
    const dur = estimateSpeechDurationSec(params.text, params.speed ?? 1.0);
    return generateBackgroundMusicBed({
      durationSec: dur,
      volume: params.volume,
      outputFilename: params.outputFilename,
    });
  }
  return generateSpokenVoiceover({
    text: params.text,
    language: params.language,
    provider: params.provider,
    speed: params.speed,
    pitch: params.pitch,
    voiceTone: params.voiceTone,
    slideRole: params.slideRole,
    volume: params.volume,
    dictionary: params.dictionary,
    outputFilename: params.outputFilename,
  });
}
