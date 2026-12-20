import fs from 'fs';
import path from 'path';
import sharp, { OverlayOptions } from 'sharp';
import {
  BACKDROP_SCENE_PREFIX_MAP,
  resolveTemplateBackdropKey,
  VideoTemplateConfig,
} from '../../shared/videoDesignSystem';
import { buildBroadcastDeityCenterpieceSvg } from '../../shared/broadcastReelComposer';
import {
  renderBroadcastDiyaCutoutBoxBuffer,
  renderBroadcastPresenterCutoutBoxBuffer,
  resolveBroadcastAnchorPath,
  resolveBroadcastDiyaPath,
} from './image_engine';

export type SocialFormat = '4:5' | '1:1' | '16:9';
export type SocialSlideKind =
  | 'cover'
  | 'panchang_grid'
  | 'muhurat_timeline'
  | 'sun_moon_card'
  | 'pair_cards'
  | 'single_hero'
  | 'text_feature'
  | 'closing_cta';

export interface SocialCardItem {
  emblemKey: string; // zodiac slug (mesh..meen), 'mulank-1'..'mulank-9', or 'panchang'
  mulankDigit?: string;
  title: string;
  subtitle?: string;
  score?: number;
  scoreLabel?: string;
  body: string;
  chips?: Array<{ label: string; value: string; swatch?: string }>;
  accentTag?: string;
}

export interface SocialBarItem {
  label: string;
  value: number; // 0..100
  display?: string;
}

export interface SocialMuhuratData {
  sunriseMin: number; // minutes from midnight (0..1440)
  sunsetMin: number;
  sunriseLabel: string;
  sunsetLabel: string;
  abhijitAvailable: boolean;
  abhijitStartMin?: number;
  abhijitEndMin?: number;
  abhijitLabel: string;
  rahuStartMin: number;
  rahuEndMin: number;
  rahuLabel: string;
  gulikaStartMin: number;
  gulikaEndMin: number;
  gulikaLabel: string;
  yamagandaLabel: string;
}

export interface SocialPanchangLimb {
  icon: 'moon' | 'star' | 'lotus' | 'karana' | 'sun' | 'chandra';
  label: string;
  value: string;
  detail?: string;
}

export interface SocialSlideSpec {
  kind: SocialSlideKind;
  format: SocialFormat;
  slideIndex: number;
  totalSlides: number;
  isHindi: boolean;
  topicLabel: string; // e.g. 'दैनिक पंचांग', 'मेष राशिफल'
  dateLabel: string; // e.g. '18 Dec 2026'
  locationLabel?: string; // e.g. 'Ludhiana'
  kicker?: string;
  heading: string;
  subheading?: string;
  body?: string;
  hookText?: string;
  emblemKey?: string;
  emblemCaption?: string;
  mulankDigit?: string;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SocialBarItem[];
  limbs?: SocialPanchangLimb[];
  muhurat?: SocialMuhuratData;
  moonPercent?: number;
  moonLabel?: string;
  sunSign?: string;
  moonSign?: string;
  yamagandaLabel?: string;
  sunriseLabel?: string;
  sunsetLabel?: string;
  pairItems?: SocialCardItem[];
  remedyLabel?: string;
  remedyText?: string;
  luckyPlate?: Array<{ label: string; value: string; swatch?: string }>;
  ctaHeadline?: string;
  ctaPoints?: Array<{ title: string; detail: string }>;
  handleLabel?: string;
  showDiya?: boolean;
}

const FONT_HI_SERIF = 'Noto Serif Devanagari, Noto Serif, Georgia, serif';
const FONT_HI_SANS = 'Noto Sans Devanagari, Noto Sans, Arial, sans-serif';
const FONT_EN_SERIF = 'Noto Serif, Georgia, serif';
const FONT_EN_SANS = 'Noto Sans, Arial, sans-serif';

const VALID_ZODIAC_KEYS = new Set([
  'mesh',
  'vrishabh',
  'mithun',
  'kark',
  'singh',
  'kanya',
  'tula',
  'vrishchik',
  'dhanu',
  'makar',
  'kumbh',
  'meen',
]);

// Bounded in-memory caches for crisp fast multi-slide rendering
const bgCache = new Map<string, Buffer>();
const wheelCache = new Map<string, Buffer>();
const medallionCache = new Map<string, Buffer>();
const foilCache = new Map<string, Buffer>();

function lruSet(map: Map<string, Buffer>, key: string, value: Buffer, max = 16): void {
  if (map.size >= max) {
    const first = map.keys().next().value;
    if (first) map.delete(first);
  }
  map.set(key, value);
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function findAsset(prefix: string): string | null {
  const dir = path.resolve(process.cwd(), 'src/assets/images');
  if (!fs.existsSync(dir)) return null;
  const file = fs.readdirSync(dir).find((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png)$/i.test(f));
  return file ? path.join(dir, file) : null;
}

function resolveEmblemPath(emblemKey: string): string | null {
  const key = (emblemKey || '').trim().toLowerCase();
  if (key.startsWith('mulank-') || key === 'numerology') {
    return findAsset('zodiac_3d_numerology_ring');
  }
  if (VALID_ZODIAC_KEYS.has(key)) {
    return findAsset(`zodiac_3d_${key}`);
  }
  return findAsset('zodiac_3d_panchang');
}

function measureUnits(text: string): number {
  let u = 0;
  for (const ch of text) {
    if (/[\u0900-\u097F]/.test(ch)) {
      // Devanagari vowel signs (matras) have narrow/zero advance width
      if (/[\u0901-\u0903\u093C\u093E-\u094D\u0951-\u0954\u0962\u0963]/.test(ch)) u += 0.24;
      else u += 0.86;
    } else if (/[A-ZMW@]/.test(ch)) {
      u += 0.92;
    } else if (/[ilI.,:;!'|()\[\] ]/.test(ch)) {
      u += 0.40;
    } else {
      u += 0.64;
    }
  }
  return u;
}

function wrapLines(text: string, maxPx: number, fontSize: number, maxLines: number): string[] {
  const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return [];
  const words = cleaned.split(' ');
  const lines: string[] = [];
  let current = '';
  const pxPerUnit = fontSize * 0.96;

  for (const w of words) {
    const candidate = current ? `${current} ${w}` : w;
    if (measureUnits(candidate) * pxPerUnit <= maxPx) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        current = w;
        if (lines.length === maxLines) {
          // Ellipsize last line cleanly
          const truncated = `${lines[maxLines - 1]}…`;
          lines[maxLines - 1] = truncated;
          current = '';
          break;
        }
      } else {
        lines.push(w);
        if (lines.length === maxLines) break;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function fitText(
  text: string,
  maxPx: number,
  startFont: number,
  minFont: number,
  maxLines: number,
  lineHeightMult = 1.38
): { fontSize: number; lineHeight: number; lines: string[] } {
  for (let fs = startFont; fs >= minFont; fs -= 2) {
    const lines = wrapLines(text, maxPx, fs, maxLines + 1);
    const fits = lines.length <= maxLines && !lines.some((l) => l.endsWith('…'));
    if (fits) {
      return { fontSize: fs, lineHeight: Math.round(fs * lineHeightMult), lines };
    }
  }
  const lines = wrapLines(text, maxPx, minFont, maxLines);
  return { fontSize: minFont, lineHeight: Math.round(minFont * lineHeightMult), lines };
}

function getDims(format: SocialFormat): { width: number; height: number } {
  if (format === '1:1') return { width: 1080, height: 1080 };
  if (format === '16:9') return { width: 1280, height: 720 };
  return { width: 1080, height: 1350 };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const r = parseInt(full.slice(0, 2), 16) || 20;
  const g = parseInt(full.slice(2, 4), 16) || 20;
  const b = parseInt(full.slice(4, 6), 16) || 30;
  return `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Generates an authentic, color-calibrated temple backdrop matching the chosen Video Studio template.
 */
async function renderStageBackdrop(width: number, height: number, tpl: VideoTemplateConfig): Promise<Buffer> {
  const key = `${tpl.id}|${width}x${height}`;
  const cached = bgCache.get(key);
  if (cached) return cached;

  const isLight = tpl.colors.isLightTheme;
  const backdropPrefix = BACKDROP_SCENE_PREFIX_MAP[resolveTemplateBackdropKey(tpl)];
  const bgFile =
    findAsset(backdropPrefix) ||
    (isLight
      ? findAsset('vedic_light_temple_stage_bg') || findAsset('vedic_broadcast_stage_bg')
      : findAsset('vedic_broadcast_stage_bg') || findAsset('vedic_cosmic_temple_bg'));

  const baseImg = bgFile
    ? await sharp(bgFile)
        .resize(width, height, { fit: 'cover', position: 'center' })
        .modulate(isLight ? { brightness: 1.04, saturation: 0.92 } : { brightness: 0.62, saturation: 1.08 })
        .png()
        .toBuffer()
    : await sharp({
        create: { width, height, channels: 4, background: tpl.colors.bgPrimary },
      })
        .png()
        .toBuffer();

  // Template color wash + vignette so all 16 templates look distinctly rich while keeping text ultra-crisp
  const washSvg = Buffer.from(`
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="tplGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${tpl.colors.bgPrimary}" stop-opacity="${isLight ? '0.68' : '0.78'}"/>
          <stop offset="52%" stop-color="${tpl.colors.bgSecondary}" stop-opacity="${isLight ? '0.54' : '0.64'}"/>
          <stop offset="100%" stop-color="${tpl.colors.bgPrimary}" stop-opacity="${isLight ? '0.78' : '0.88'}"/>
        </linearGradient>
        <radialGradient id="topGlow" cx="50%" cy="22%" r="58%">
          <stop offset="0%" stop-color="${tpl.colors.accent}" stop-opacity="${isLight ? '0.22' : '0.24'}"/>
          <stop offset="100%" stop-color="${tpl.colors.accent}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="cornerVignette" cx="50%" cy="50%" r="72%">
          <stop offset="58%" stop-color="#000000" stop-opacity="0"/>
          <stop offset="100%" stop-color="${isLight ? '#4A3114' : '#03050C'}" stop-opacity="${isLight ? '0.18' : '0.46'}"/>
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#tplGrad)"/>
      <rect width="${width}" height="${height}" fill="url(#topGlow)"/>
      <rect width="${width}" height="${height}" fill="url(#cornerVignette)"/>
    </svg>
  `);

  const out = await sharp(baseImg)
    .composite([{ input: washSvg, blend: 'over' }])
    .png({ compressionLevel: 5 })
    .toBuffer();

  lruSet(bgCache, key, out, 16);
  return out;
}

/**
 * Extracts the engraved 24K gold Rashi Chakra wheel with soft transparent feathering.
 */
async function renderWheelSprite(size: number, isLight: boolean): Promise<Buffer | null> {
  const key = `${size}|${isLight ? 'L' : 'D'}`;
  const cached = wheelCache.get(key);
  if (cached) return cached;

  const src = findAsset('vedic_rashi_chakra_wheel');
  if (!src) return null;

  const { data: raw } = await sharp(src)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const half = size / 2;
  const maxR = half * 0.96;
  const fadeR = half * 0.80;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = raw[idx];
      const g = raw[idx + 1];
      const b = raw[idx + 2];
      const dist = Math.hypot(x - half, y - half);
      let radial = 1;
      if (dist >= maxR) radial = 0;
      else if (dist > fadeR) radial = (maxR - dist) / (maxR - fadeR);

      if (isLight) {
        const lum = Math.max(0, 0.45 * r + 0.45 * g + 0.1 * b);
        const warm = Math.max(0, Math.max(r, g) - b * 0.72);
        const signal = Math.max(warm * 1.15, lum - 30);
        raw[idx] = Math.min(255, Math.round(r * 0.85 + 24));
        raw[idx + 1] = Math.min(255, Math.round(g * 0.66 + 10));
        raw[idx + 2] = Math.min(255, Math.round(b * 0.25));
        raw[idx + 3] = Math.max(0, Math.min(255, Math.round(Math.min(1, signal / 115) * 190 * radial)));
      } else {
        const maxC = Math.max(r, g, b);
        const alpha = maxC <= 18 ? 0 : Math.min(1, (maxC - 18) / 88);
        raw[idx] = Math.min(255, Math.round(r * 1.2 + 22));
        raw[idx + 1] = Math.min(255, Math.round(g * 1.12 + 12));
        raw[idx + 2] = Math.min(255, Math.round(b * 0.92));
        raw[idx + 3] = Math.max(0, Math.min(255, Math.round(alpha * 225 * radial)));
      }
    }
  }

  const out = await sharp(raw, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 5 })
    .toBuffer();
  lruSet(wheelCache, key, out, 8);
  return out;
}

/**
 * Renders a circular 3D zodiac / Panchang / Numerology medallion with crisp double gold bezel.
 * Supports optional engraved-gold Mulank digit overlay (`1`..`9`).
 */
async function renderMedallion(params: {
  emblemKey: string;
  diameter: number;
  accentHex: string;
  mulankDigit?: string;
}): Promise<Buffer | null> {
  const { emblemKey, diameter, accentHex, mulankDigit } = params;
  const cacheKey = `${emblemKey}|${diameter}|${accentHex}|${mulankDigit || ''}`;
  const cached = medallionCache.get(cacheKey);
  if (cached) return cached;

  const src = resolveEmblemPath(emblemKey);
  if (!src) return null;

  const innerSize = Math.max(32, diameter - 12);
  const cropped = await sharp(src)
    .resize(innerSize, innerSize, { fit: 'cover', position: 'center' })
    .ensureAlpha()
    .png()
    .toBuffer();

  const maskSvg = Buffer.from(`
    <svg width="${innerSize}" height="${innerSize}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${innerSize / 2}" cy="${innerSize / 2}" r="${innerSize / 2}" fill="#FFFFFF"/>
    </svg>
  `);

  const circleImg = await sharp(cropped)
    .composite([{ input: maskSvg, blend: 'dest-in' }])
    .png()
    .toBuffer();

  const cx = diameter / 2;
  const digitSvg = mulankDigit
    ? `
      <circle cx="${cx}" cy="${cx}" r="${Math.round(innerSize * 0.34)}" fill="rgba(16, 10, 8, 0.72)" stroke="${accentHex}" stroke-width="2"/>
      <text x="${cx}" y="${cx + Math.round(innerSize * 0.16)}" text-anchor="middle"
            font-family="${FONT_EN_SERIF}" font-weight="700" font-size="${Math.round(innerSize * 0.44)}"
            fill="#FFF2BE" stroke="#5A3306" stroke-width="1.2">${escapeXml(mulankDigit)}</text>
    `
    : '';

  const ringSvg = Buffer.from(`
    <svg width="${diameter}" height="${diameter}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bez" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFF4C2"/>
          <stop offset="48%" stop-color="${accentHex}"/>
          <stop offset="100%" stop-color="#8A5A14"/>
        </linearGradient>
      </defs>
      <circle cx="${cx}" cy="${cx}" r="${diameter / 2 - 2}" fill="none" stroke="url(#bez)" stroke-width="4"/>
      <circle cx="${cx}" cy="${cx}" r="${diameter / 2 - 6}" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.2"/>
      ${digitSvg}
    </svg>
  `);

  const out = await sharp({
    create: { width: diameter, height: diameter, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([
      { input: circleImg, left: 6, top: 6, blend: 'over' },
      { input: ringSvg, left: 0, top: 0, blend: 'over' },
    ])
    .png({ compressionLevel: 5 })
    .toBuffer();

  lruSet(medallionCache, cacheKey, out, 36);
  return out;
}

/**
 * Renders a rounded textured gold-foil plate for lucky numbers / callout strips.
 */
async function renderGoldFoilPlate(width: number, height: number, rx = 20): Promise<Buffer> {
  const key = `svgfoil|${width}x${height}r${rx}`;
  const cached = foilCache.get(key);
  if (cached) return cached;

  const svg = `
    <svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="goldBase" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FBF0C4"/>
          <stop offset="28%" stop-color="#ECD080"/>
          <stop offset="56%" stop-color="#E1BA5E"/>
          <stop offset="82%" stop-color="#F3DD9A"/>
          <stop offset="100%" stop-color="#CFA041"/>
        </linearGradient>
        <linearGradient id="goldSheen" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.45"/>
          <stop offset="48%" stop-color="#FFFFFF" stop-opacity="0.06"/>
          <stop offset="100%" stop-color="#6B4206" stop-opacity="0.18"/>
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" rx="${rx}" fill="url(#goldBase)"/>
      <rect width="${width}" height="${height}" rx="${rx}" fill="url(#goldSheen)"/>
      <rect x="2" y="2" width="${width - 4}" height="${height - 4}" rx="${Math.max(8, rx - 2)}" fill="none" stroke="#FFF7D6" stroke-opacity="0.92" stroke-width="2.5"/>
      <rect x="9" y="9" width="${width - 18}" height="${height - 18}" rx="${Math.max(6, rx - 7)}" fill="none" stroke="#5A3506" stroke-opacity="0.34" stroke-width="1.2"/>
    </svg>
  `;
  const out = await sharp(Buffer.from(svg, 'utf-8')).png({ compressionLevel: 5 }).toBuffer();
  lruSet(foilCache, key, out, 10);
  return out;
}

/**
 * Renders the selected template's real deity artwork (or sculpted vector art for Surya/Shiva/Krishna/Ram).
 */
async function renderDeityCutout(tpl: VideoTemplateConfig, boxW: number, boxH: number): Promise<Buffer | null> {
  const resolved = resolveBroadcastAnchorPath(null, null, tpl.deityKey);
  if (resolved && fs.existsSync(resolved.filePath)) {
    return renderBroadcastPresenterCutoutBoxBuffer({
      boxW,
      boxH,
      sourcePath: resolved.filePath,
      forLightBackdrop: tpl.colors.isLightTheme,
    });
  }
  const svg = buildBroadcastDeityCenterpieceSvg(tpl.deityKey, boxW, boxH, tpl.colors);
  return sharp(Buffer.from(svg, 'utf-8')).png({ compressionLevel: 5 }).toBuffer();
}

function buildPalette(tpl: VideoTemplateConfig) {
  const isLight = tpl.colors.isLightTheme;
  return {
    isLight,
    accent: tpl.colors.accent,
    accentStrong: isLight ? tpl.colors.badgeBg : tpl.colors.accentHighlight || '#FFE599',
    cardFill: isLight ? 'rgba(255, 250, 240, 0.88)' : hexToRgba(tpl.colors.bgPrimary, 0.78),
    cardFillSoft: isLight ? 'rgba(255, 252, 246, 0.72)' : hexToRgba(tpl.colors.bgSecondary, 0.64),
    cardBorder: isLight ? hexToRgba(tpl.colors.accent, 0.75) : hexToRgba(tpl.colors.accent, 0.68),
    heading: isLight ? '#23160C' : '#FFF8EB',
    body: isLight ? '#3B2A1A' : '#EFE6D5',
    muted: isLight ? '#6E563E' : '#C9BCA3',
    pillBg: isLight ? tpl.colors.badgeBg : hexToRgba(tpl.colors.accent, 0.2),
    pillText: isLight ? '#FFF7E8' : '#FFE8A3',
    badgeSolid: tpl.colors.badgeBg || (isLight ? '#8A2A17' : '#A61C1C'),
    trackBg: isLight ? 'rgba(110, 86, 62, 0.16)' : 'rgba(255, 245, 214, 0.15)',
    barGood: isLight ? '#1E7A4D' : '#35C87A',
    barWarn: '#C93A2B',
    barAmber: '#D99326',
  };
}

function buildOuterFrameSvg(width: number, height: number, accent: string, isLight: boolean): string {
  const pad = Math.round(Math.min(width, height) * 0.024);
  const c = 26;
  return `
    <rect x="${pad}" y="${pad}" width="${width - pad * 2}" height="${height - pad * 2}" rx="20"
          fill="none" stroke="${accent}" stroke-opacity="${isLight ? '0.62' : '0.58'}" stroke-width="2"/>
    <rect x="${pad + 8}" y="${pad + 8}" width="${width - (pad + 8) * 2}" height="${height - (pad + 8) * 2}" rx="14"
          fill="none" stroke="${accent}" stroke-opacity="0.26" stroke-width="1"/>
    <!-- Subtle temple corner brackets -->
    <path d="M ${pad + 14} ${pad + c + 14} L ${pad + 14} ${pad + 14} L ${pad + c + 14} ${pad + 14}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <path d="M ${width - pad - c - 14} ${pad + 14} L ${width - pad - 14} ${pad + 14} L ${width - pad - 14} ${pad + c + 14}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <path d="M ${pad + 14} ${height - pad - c - 14} L ${pad + 14} ${height - pad - 14} L ${pad + c + 14} ${height - pad - 14}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
    <path d="M ${width - pad - c - 14} ${height - pad - 14} L ${width - pad - 14} ${height - pad - 14} L ${width - pad - 14} ${height - pad - c - 14}" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
  `;
}

function buildHeaderFooterSvg(
  spec: SocialSlideSpec,
  width: number,
  height: number,
  pal: ReturnType<typeof buildPalette>
): string {
  const isWide = spec.format === '16:9';
  const padX = isWide ? 56 : 64;
  const headerY = isWide ? 50 : 68;
  const footerY = isWide ? height - 46 : height - 66;

  // Brand crest left
  const wordSize = isWide ? 24 : 28;
  const topicText = spec.topicLabel;
  const topicX = padX + 190;
  const topicPillW = Math.min(isWide ? 260 : 320, Math.max(120, Math.round(measureUnits(topicText) * (isWide ? 14 : 16) + 34)));

  // Progress dots / counter right
  const dotsTotal = Math.min(8, Math.max(1, spec.totalSlides));
  const showDots = spec.totalSlides > 1;
  const counterLabel = showDots ? `${String(spec.slideIndex).padStart(2, '0')} / ${String(spec.totalSlides).padStart(2, '0')}` : spec.dateLabel;
  const rightX = width - padX;
  const dotSpacing = isWide ? 15 : 18;
  const dotsStartX = rightX - (dotsTotal - 1) * dotSpacing;
  const dotsSvg = showDots
    ? Array.from({ length: dotsTotal }, (_, i) => {
        const active = i + 1 === spec.slideIndex || (spec.totalSlides > dotsTotal && i === dotsTotal - 1 && spec.slideIndex >= dotsTotal);
        return `<circle cx="${dotsStartX + i * dotSpacing}" cy="${headerY + 18}" r="${active ? 5.5 : 3.5}" fill="${pal.accent}" fill-opacity="${active ? '1' : '0.32'}"/>`;
      }).join('')
    : '';

  // Footer CTA pill (native social media — NO YouTube red button!)
  const isLast = spec.slideIndex >= spec.totalSlides;
  const ctaText =
    spec.totalSlides <= 1
      ? spec.isHindi
        ? 'सेव व शेयर करें'
        : 'Save & Share'
      : isLast
        ? spec.isHindi
          ? 'सेव करें • फॉलो करें'
          : 'Save • Follow'
        : spec.isHindi
          ? 'स्वाइप करें →'
          : 'Swipe Next →';
  const ctaW = Math.max(166, Math.round(measureUnits(ctaText) * (isWide ? 14 : 16) + 46));
  const ctaH = isWide ? 36 : 44;
  const ctaX = rightX - ctaW;
  const ctaY = footerY - (isWide ? 24 : 29);

  const metaLine = [spec.dateLabel, spec.locationLabel].filter(Boolean).join('  ·  ');

  return `
    <!-- Single Cohesive Header -->
    <text x="${padX}" y="${headerY + 6}" font-family="${FONT_EN_SERIF}" font-weight="700" font-size="${wordSize}" fill="${pal.accent}" letter-spacing="2.2">DASHAMARG</text>
    <text x="${padX}" y="${headerY + (isWide ? 24 : 29)}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${isWide ? 13 : 15}" fill="${pal.muted}">${escapeXml(metaLine)}</text>
    ${
      !isWide && width >= 1000
        ? `<rect x="${topicX + 26}" y="${headerY - 14}" width="${topicPillW}" height="36" rx="18" fill="${pal.pillBg}" stroke="${pal.accent}" stroke-opacity="0.5" stroke-width="1"/>
           <text x="${topicX + 26 + topicPillW / 2}" y="${headerY + 10}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="700" font-size="16" fill="${pal.pillText}">${escapeXml(topicText)}</text>`
        : ''
    }
    <text x="${rightX}" y="${headerY + 2}" text-anchor="end" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 18 : 22}" fill="${pal.heading}">${escapeXml(counterLabel)}</text>
    ${dotsSvg}
    <line x1="${padX}" y1="${headerY + (isWide ? 36 : 44)}" x2="${rightX}" y2="${headerY + (isWide ? 36 : 44)}" stroke="${pal.accent}" stroke-opacity="0.32" stroke-width="1.2"/>

    <!-- Single Cohesive Footer -->
    <line x1="${padX}" y1="${ctaY - 14}" x2="${rightX}" y2="${ctaY - 14}" stroke="${pal.accent}" stroke-opacity="0.30" stroke-width="1.2"/>
    <text x="${padX}" y="${footerY - 2}" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 16 : 19}" fill="${pal.accent}" letter-spacing="1.8">DASHAMARG.COM</text>
    <text x="${padX}" y="${footerY + (isWide ? 16 : 19)}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${isWide ? 12 : 14}" fill="${pal.muted}">${escapeXml(spec.isHindi ? 'शुद्ध लाहिड़ी वैदिक ज्योतिष' : 'Authentic Lahiri Vedic Astrology')}</text>
    <rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="${ctaH}" rx="${Math.round(ctaH / 2)}" fill="${pal.badgeSolid}" stroke="${pal.accent}" stroke-opacity="0.82" stroke-width="1.4"/>
    <text x="${ctaX + ctaW / 2}" y="${ctaY + Math.round(ctaH * 0.65)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 15 : 18}" fill="#FFF8EB">${escapeXml(ctaText)}</text>
  `;
}

function buildLimbIconSvg(icon: SocialPanchangLimb['icon'], cx: number, cy: number, accent: string, isLight: boolean): string {
  const fillBg = isLight ? 'rgba(198,164,91,0.18)' : 'rgba(226,190,112,0.16)';
  let glyph = '';
  if (icon === 'moon' || icon === 'chandra') {
    glyph = `<path d="M ${cx + 5} ${cy - 10} A 11 11 0 1 0 ${cx + 5} ${cy + 10} A 8.5 8.5 0 1 1 ${cx + 5} ${cy - 10} Z" fill="${accent}"/>`;
  } else if (icon === 'star') {
    glyph = `<polygon points="${cx},${cy - 11} ${cx + 3.2},${cy - 3.5} ${cx + 11},${cy - 3.2} ${cx + 5},${cy + 2} ${cx + 7},${cy + 10} ${cx},${cy + 5.5} ${cx - 7},${cy + 10} ${cx - 5},${cy + 2} ${cx - 11},${cy - 3.2} ${cx - 3.2},${cy - 3.5}" fill="${accent}"/>`;
  } else if (icon === 'sun') {
    glyph = `<circle cx="${cx}" cy="${cy}" r="6" fill="${accent}"/><circle cx="${cx}" cy="${cy}" r="10.5" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="2.5 3.2"/>`;
  } else if (icon === 'lotus') {
    glyph = `<path d="M ${cx} ${cy - 11} Q ${cx + 8} ${cy - 2} ${cx} ${cy + 9} Q ${cx - 8} ${cy - 2} ${cx} ${cy - 11} Z" fill="${accent}"/><path d="M ${cx - 11} ${cy - 2} Q ${cx - 2} ${cy - 2} ${cx} ${cy + 9} Q ${cx - 9} ${cy + 8} ${cx - 11} ${cy - 2} Z" fill="${accent}" fill-opacity="0.72"/><path d="M ${cx + 11} ${cy - 2} Q ${cx + 2} ${cy - 2} ${cx} ${cy + 9} Q ${cx + 9} ${cy + 8} ${cx + 11} ${cy - 2} Z" fill="${accent}" fill-opacity="0.72"/>`;
  } else {
    glyph = `<polygon points="${cx},${cy - 11} ${cx + 10},${cy} ${cx},${cy + 11} ${cx - 10},${cy}" fill="none" stroke="${accent}" stroke-width="2.5"/><circle cx="${cx}" cy="${cy}" r="3.5" fill="${accent}"/>`;
  }
  return `<circle cx="${cx}" cy="${cy}" r="24" fill="${fillBg}" stroke="${accent}" stroke-opacity="0.6" stroke-width="1.5"/>${glyph}`;
}

function buildMoonPhaseSvg(cx: number, cy: number, r: number, pct: number, accent: string, isLight: boolean): string {
  const clamped = Math.max(0, Math.min(100, pct));
  const rx = Math.round(r * Math.abs(1 - (clamped / 50)));
  const shadowColor = isLight ? '#2D2118' : '#0E1528';
  const litColor = '#FFF1C2';
  const clipId = `moonClip_${Math.round(cx)}_${Math.round(cy)}`;
  const litSide = clamped >= 50;
  return `
    <defs>
      <clipPath id="${clipId}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
      <radialGradient id="moonGlow" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="${cx}" cy="${cy}" r="${r + 28}" fill="url(#moonGlow)"/>
    <circle cx="${cx}" cy="${cy}" r="${r + 6}" fill="none" stroke="${accent}" stroke-opacity="0.55" stroke-width="2"/>
    <g clip-path="url(#${clipId})">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${shadowColor}"/>
      <path d="M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} Z" fill="${litColor}"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${r}" fill="${litSide ? litColor : shadowColor}"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#FFF4C8" stroke-opacity="0.82" stroke-width="2.2"/>
  `;
}

export async function renderSocialSlidePng(spec: SocialSlideSpec, tpl: VideoTemplateConfig): Promise<Buffer> {
  const { width, height } = getDims(spec.format);
  const isWide = spec.format === '16:9';
  const isSquare = spec.format === '1:1';
  const padX = isWide ? 56 : 64;
  const contentW = width - padX * 2;
  const pal = buildPalette(tpl);

  const backdrop = await renderStageBackdrop(width, height, tpl);
  const overlays: OverlayOptions[] = [];
  const frontTextParts: string[] = [];
  const svgParts: string[] = [buildOuterFrameSvg(width, height, pal.accent, pal.isLight)];

  // =========================================================================
  // 1. COVER SLIDE (Scroll-stopping hero hook — clean, giant headline, breathing room!)
  // =========================================================================
  if (spec.kind === 'cover') {
    const wheelSize = isWide ? 470 : isSquare ? 460 : 590;
    const deityW = isWide ? 400 : isSquare ? 370 : 490;
    const deityH = isWide ? 430 : isSquare ? 390 : 520;
    const wheelCx = isWide ? width - 295 : width / 2;
    const wheelCy = isWide ? height / 2 + 12 : isSquare ? 345 : 430;

    const wheel = await renderWheelSprite(wheelSize, pal.isLight);
    if (wheel) {
      overlays.push({
        input: wheel,
        left: Math.round(wheelCx - wheelSize / 2),
        top: Math.round(wheelCy - wheelSize / 2),
        blend: 'over',
      });
    }
    const deity = await renderDeityCutout(tpl, deityW, deityH);
    if (deity) {
      overlays.push({
        input: deity,
        left: Math.round(wheelCx - deityW / 2),
        top: Math.round(wheelCy - deityH / 2 + 10),
        blend: 'over',
      });
    }

    // Add soft halo glow directly behind heading panel on vertical/square covers
    const textMaxW = isWide ? 600 : contentW - 40;
    const textX = isWide ? padX : width / 2;
    const textAnchor = isWide ? 'start' : 'middle';

    const titleFitted = fitText(spec.heading, textMaxW, isWide ? 56 : isSquare ? 56 : 70, 38, 2, 1.24);
    const subText = spec.subheading || spec.hookText || '';
    const subFitted = subText ? fitText(subText, textMaxW - 20, isWide ? 24 : 29, 20, 2, 1.38) : null;

    if (!isWide) {
      // Soft gradient scrim behind bottom text on 4:5 / 1:1 covers for razor-sharp contrast
      const scrimTop = isSquare ? 520 : 655;
      svgParts.push(`
        <defs>
          <linearGradient id="coverScrim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${tpl.colors.bgPrimary}" stop-opacity="0"/>
            <stop offset="30%" stop-color="${tpl.colors.bgPrimary}" stop-opacity="${pal.isLight ? '0.86' : '0.88'}"/>
            <stop offset="100%" stop-color="${tpl.colors.bgPrimary}" stop-opacity="${pal.isLight ? '0.95' : '0.95'}"/>
          </linearGradient>
        </defs>
        <rect x="0" y="${scrimTop}" width="${width}" height="${height - scrimTop}" fill="url(#coverScrim)"/>
      `);
    }

    const kickerY = isWide ? 196 : isSquare ? 610 : 756;
    const kickerText = spec.kicker || spec.topicLabel;
    const kickerW = Math.min(textMaxW, Math.max(200, Math.round(measureUnits(kickerText) * 16 + 52)));
    const kickerX = isWide ? textX : width / 2 - kickerW / 2;
    svgParts.push(`
      <rect x="${kickerX}" y="${kickerY - 26}" width="${kickerW}" height="40" rx="20" fill="${pal.badgeSolid}" stroke="${pal.accent}" stroke-opacity="0.82" stroke-width="1.4"/>
      <text x="${kickerX + kickerW / 2}" y="${kickerY + 1}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="700" font-size="19" fill="#FFF8EB">${escapeXml(kickerText)}</text>
    `);

    const titleStartY = kickerY + (isWide ? 78 : isSquare ? 72 : 90);
    titleFitted.lines.forEach((ln, i) => {
      const ly = titleStartY + i * titleFitted.lineHeight;
      svgParts.push(
        `<text x="${textX}" y="${ly}" text-anchor="${textAnchor}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${titleFitted.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`
      );
    });

    let afterTitleY = titleStartY + titleFitted.lines.length * titleFitted.lineHeight;
    if (subFitted) {
      subFitted.lines.forEach((ln, i) => {
        svgParts.push(
          `<text x="${textX}" y="${afterTitleY + 16 + i * subFitted.lineHeight}" text-anchor="${textAnchor}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${subFitted.fontSize}" fill="${pal.accentStrong}">${escapeXml(ln)}</text>`
        );
      });
      afterTitleY += 16 + subFitted.lines.length * subFitted.lineHeight;
    }

    if (spec.body && !isSquare) {
      const bodyFitted = fitText(spec.body, textMaxW - 20, isWide ? 22 : 27, 19, 2, 1.42);
      bodyFitted.lines.forEach((ln, i) => {
        svgParts.push(
          `<text x="${textX}" y="${afterTitleY + 16 + i * bodyFitted.lineHeight}" text-anchor="${textAnchor}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bodyFitted.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`
        );
      });
    }

    // Large gold-framed highlight chips along bottom
    const chips = (spec.metrics || []).slice(0, 3);
    if (chips.length > 0) {
      const gap = 18;
      const chipAreaW = isWide ? 560 : contentW;
      const chipW = Math.floor((chipAreaW - gap * (chips.length - 1)) / chips.length);
      const chipH = isWide ? 82 : isSquare ? 90 : 108;
      const chipY = isWide ? height - 196 : height - (isSquare ? 186 : 228);
      chips.forEach((m, idx) => {
        const cx = padX + idx * (chipW + gap);
        svgParts.push(`
          <rect x="${cx}" y="${chipY}" width="${chipW}" height="${chipH}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>
          <text x="${cx + chipW / 2}" y="${chipY + Math.round(chipH * 0.36)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 15 : 18}" fill="${pal.muted}">${escapeXml(m.label)}</text>
          <text x="${cx + chipW / 2}" y="${chipY + Math.round(chipH * 0.74)}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 24 : 29}" fill="${pal.accentStrong}">${escapeXml(m.value)}</text>
        `);
      });
    }

  // =========================================================================
  // 2. PANCHANG 5-LIMB GRID (Ultra-readable large stacked icon rows!)
  // =========================================================================
  } else if (spec.kind === 'panchang_grid') {
    const wheel = await renderWheelSprite(isWide ? 360 : 420, pal.isLight);
    if (wheel) {
      overlays.push({ input: wheel, left: width - (isWide ? 240 : 260), top: isWide ? 60 : 90, blend: 'over' });
    }
    const topY = isWide ? 124 : 158;
    const headFit = fitText(spec.heading, contentW - 140, isWide ? 40 : 48, 30, 2, 1.24);
    headFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${padX}" y="${topY + i * headFit.lineHeight}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${headFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });
    const listTop = topY + headFit.lines.length * headFit.lineHeight + (isWide ? 18 : 34);
    const limbs = (spec.limbs || []).slice(0, 6);
    const rowGap = isWide ? 12 : 18;
    const availH = height - listTop - (isWide ? 105 : 150);
    const rowH = Math.min(isWide ? 72 : 122, Math.floor((availH - rowGap * (limbs.length - 1)) / Math.max(1, limbs.length)));

    if (isWide) {
      // 2-column grid for 16:9
      const colW = Math.floor((contentW - 22) / 2);
      limbs.forEach((l, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = padX + col * (colW + 22);
        const y = listTop + row * (rowH + rowGap);
        svgParts.push(`
          <rect x="${x}" y="${y}" width="${colW}" height="${rowH}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="1.8"/>
          ${buildLimbIconSvg(l.icon, x + 42, y + rowH / 2, pal.accent, pal.isLight)}
          <text x="${x + 82}" y="${y + rowH * 0.41}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="16" fill="${pal.muted}">${escapeXml(l.label)}</text>
          <text x="${x + 82}" y="${y + rowH * 0.77}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="23" fill="${pal.heading}">${escapeXml(l.value)}</text>
        `);
      });
    } else {
      limbs.forEach((l, idx) => {
        const y = listTop + idx * (rowH + rowGap);
        svgParts.push(`
          <rect x="${padX}" y="${y}" width="${contentW}" height="${rowH}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>
          ${buildLimbIconSvg(l.icon, padX + 52, y + rowH / 2, pal.accent, pal.isLight)}
          <text x="${padX + 104}" y="${y + Math.round(rowH * 0.40)}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="22" fill="${pal.muted}">${escapeXml(l.label)}</text>
          <text x="${padX + 104}" y="${y + Math.round(rowH * 0.75)}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="33" fill="${pal.heading}">${escapeXml(l.value)}</text>
          ${l.detail ? `<text x="${width - padX - 28}" y="${y + Math.round(rowH * 0.57)}" text-anchor="end" font-family="${FONT_HI_SANS}" font-weight="600" font-size="20" fill="${pal.accentStrong}">${escapeXml(l.detail)}</text>` : ''}
        `);
      });
    }

  // =========================================================================
  // 3. MUHURAT TIMELINE (Visual proportional daylight bar: Abhijit vs Rahu vs Gulika!)
  // =========================================================================
  } else if (spec.kind === 'muhurat_timeline' && spec.muhurat) {
    const m = spec.muhurat;
    const topY = isWide ? 124 : 158;
    const headFit = fitText(spec.heading, contentW, isWide ? 40 : 48, 30, 2, 1.24);
    headFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${padX}" y="${topY + i * headFit.lineHeight}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${headFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });

    const barCardY = topY + headFit.lines.length * headFit.lineHeight + (isWide ? 24 : 42);
    const barCardH = isWide ? 150 : 210;
    svgParts.push(`
      <rect x="${padX}" y="${barCardY}" width="${contentW}" height="${barCardH}" rx="22" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>
      <text x="${padX + 32}" y="${barCardY + 42}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 18 : 22}" fill="${pal.accentStrong}">${escapeXml(spec.isHindi ? 'दिन का समय मानचित्र (सूर्योदय से सूर्यास्त)' : 'Daylight Muhurat Timeline (Sunrise to Sunset)')}</text>
    `);

    const span = Math.max(120, m.sunsetMin - m.sunriseMin);
    const trackX = padX + 34;
    const trackW = contentW - 68;
    const trackY = barCardY + (isWide ? 66 : 94);
    const trackH = isWide ? 34 : 44;
    const toX = (min: number) => trackX + Math.max(0, Math.min(1, (min - m.sunriseMin) / span)) * trackW;

    svgParts.push(`<rect x="${trackX}" y="${trackY}" width="${trackW}" height="${trackH}" rx="${trackH / 2}" fill="${pal.trackBg}"/>`);

    // Gulika (amber)
    const gx1 = toX(m.gulikaStartMin);
    const gx2 = Math.max(gx1 + 14, toX(m.gulikaEndMin));
    svgParts.push(`<rect x="${gx1}" y="${trackY}" width="${gx2 - gx1}" height="${trackH}" rx="8" fill="${pal.barAmber}" fill-opacity="0.88"/>`);

    // Rahu Kaal (crimson caution)
    const rx1 = toX(m.rahuStartMin);
    const rx2 = Math.max(rx1 + 16, toX(m.rahuEndMin));
    svgParts.push(`<rect x="${rx1}" y="${trackY}" width="${rx2 - rx1}" height="${trackH}" rx="8" fill="${pal.barWarn}"/>`);

    // Abhijit (glowing emerald/gold auspicious)
    if (m.abhijitAvailable && m.abhijitStartMin && m.abhijitEndMin) {
      const ax1 = toX(m.abhijitStartMin);
      const ax2 = Math.max(ax1 + 14, toX(m.abhijitEndMin));
      svgParts.push(`<rect x="${ax1}" y="${trackY - 4}" width="${ax2 - ax1}" height="${trackH + 8}" rx="8" fill="${pal.barGood}" stroke="#FFF4C8" stroke-width="2"/>`);
    }

    svgParts.push(`
      <text x="${trackX}" y="${trackY + trackH + (isWide ? 28 : 36)}" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 16 : 20}" fill="${pal.heading}">☀ ${escapeXml(m.sunriseLabel)}</text>
      <text x="${trackX + trackW}" y="${trackY + trackH + (isWide ? 28 : 36)}" text-anchor="end" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 16 : 20}" fill="${pal.heading}">${escapeXml(m.sunsetLabel)} ☾</text>
      <g transform="translate(${trackX + (isWide ? 150 : 210)}, ${trackY + trackH + (isWide ? 22 : 30)})">
        <circle cx="0" cy="-6" r="6" fill="${pal.barAmber}"/><text x="12" y="0" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 13 : 16}" fill="${pal.muted}">${escapeXml(spec.isHindi ? 'गुलिक' : 'Gulika')}</text>
        <circle cx="${isWide ? 90 : 112}" cy="-6" r="6" fill="${pal.barWarn}"/><text x="${isWide ? 102 : 124}" y="0" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 13 : 16}" fill="${pal.muted}">${escapeXml(spec.isHindi ? 'राहु काल' : 'Rahu')}</text>
        <circle cx="${isWide ? 185 : 232}" cy="-6" r="6" fill="${pal.barGood}"/><text x="${isWide ? 197 : 244}" y="0" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 13 : 16}" fill="${pal.muted}">${escapeXml(spec.isHindi ? 'अभिजीत' : 'Abhijit')}</text>
      </g>
    `);

    // 4 large time window cards
    const cardsY = barCardY + barCardH + (isWide ? 22 : 34);
    const items = [
      { color: pal.barGood, title: spec.isHindi ? 'अभिजीत मुहूर्त (सर्वश्रेष्ठ)' : 'Abhijit Muhurat (Best)', time: m.abhijitLabel, note: spec.isHindi ? 'नए शुभ कार्य आरंभ करें' : 'Ideal for launches & key work' },
      { color: pal.barWarn, title: spec.isHindi ? 'राहु काल (सावधानी)' : 'Rahu Kaal (Avoid)', time: m.rahuLabel, note: spec.isHindi ? 'नए अनुबंध व बड़े जोखिम से बचें' : 'Pause new deals & risky moves' },
      { color: pal.barAmber, title: spec.isHindi ? 'गुलिक काल' : 'Gulika Kaal', time: m.gulikaLabel, note: spec.isHindi ? 'सामान्य नियमित कार्य करें' : 'Stick to steady routine tasks' },
      { color: pal.accent, title: spec.isHindi ? 'यमगंड काल' : 'Yamaganda', time: m.yamagandaLabel, note: spec.isHindi ? 'निवेश व यात्रा योजना टालें' : 'Avoid new travel starts' },
    ];
    const gap = isWide ? 16 : 22;
    const colW = Math.floor((contentW - gap) / 2);
    const cardH = isWide ? 104 : 210;
    items.forEach((it, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = padX + col * (colW + gap);
      const y = cardsY + row * (cardH + gap);
      svgParts.push(`
        <rect x="${x}" y="${y}" width="${colW}" height="${cardH}" rx="20" fill="${pal.cardFill}" stroke="${it.color}" stroke-opacity="0.82" stroke-width="2.2"/>
        <rect x="${x}" y="${y + 18}" width="8" height="${cardH - 36}" rx="4" fill="${it.color}"/>
        <text x="${x + 28}" y="${y + Math.round(cardH * 0.28)}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 17 : 22}" fill="${it.color}">${escapeXml(it.title)}</text>
        <text x="${x + 28}" y="${y + Math.round(cardH * 0.57)}" font-family="${FONT_EN_SERIF}" font-weight="700" font-size="${isWide ? 24 : 33}" fill="${pal.heading}">${escapeXml(it.time)}</text>
        <text x="${x + 28}" y="${y + Math.round(cardH * 0.80)}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${isWide ? 14 : 19}" fill="${pal.muted}">${escapeXml(it.note)}</text>
      `);
    });

    if (spec.body && !isWide) {
      const noteY = cardsY + 2 * (cardH + gap) + 12;
      const tipFit = fitText(spec.body, contentW - 56, 25, 20, 2, 1.4);
      svgParts.push(`<rect x="${padX}" y="${noteY}" width="${contentW}" height="${isSquare ? 88 : 112}" rx="18" fill="${pal.cardFillSoft}" stroke="${pal.cardBorder}" stroke-width="1.5"/>`);
      tipFit.lines.forEach((ln, i) => {
        svgParts.push(`<text x="${width / 2}" y="${noteY + 42 + i * tipFit.lineHeight}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${tipFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
      });
    }

  // =========================================================================
  // 4. SUN & MOON ILLUMINATION CARD (Panchang Slide 4)
  // =========================================================================
  } else if (spec.kind === 'sun_moon_card') {
    const moonR = isWide ? 82 : 118;
    const moonCx = isWide ? padX + 165 : width / 2;
    const moonCy = isWide ? height / 2 + 6 : isSquare ? 310 : 385;
    svgParts.push(buildMoonPhaseSvg(moonCx, moonCy, moonR, spec.moonPercent ?? 50, pal.accent, pal.isLight));

    const labelY = isWide ? moonCy + moonR + 48 : moonCy + moonR + 58;
    svgParts.push(`
      <text x="${moonCx}" y="${labelY}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 36 : 50}" fill="${pal.accentStrong}">${Math.round(spec.moonPercent ?? 50)}%</text>
      <text x="${moonCx}" y="${labelY + 34}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 18 : 24}" fill="${pal.heading}">${escapeXml(spec.moonLabel || '')}</text>
    `);

    const panelX = isWide ? padX + 350 : padX;
    const panelW = isWide ? contentW - 350 : contentW;
    const panelY = isWide ? 156 : labelY + 72;
    const tiles = [
      { label: spec.isHindi ? 'चंद्र राशि' : 'Moon Sign', value: spec.moonSign || '—' },
      { label: spec.isHindi ? 'सूर्य राशि' : 'Sun Sign', value: spec.sunSign || '—' },
      { label: spec.isHindi ? 'सूर्योदय' : 'Sunrise', value: spec.sunriseLabel || '—' },
      { label: spec.isHindi ? 'सूर्यास्त' : 'Sunset', value: spec.sunsetLabel || '—' },
    ];
    const gap = 18;
    const tW = Math.floor((panelW - gap) / 2);
    const tH = isWide ? 98 : isSquare ? 112 : 142;
    tiles.forEach((t, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = panelX + col * (tW + gap);
      const ty = panelY + row * (tH + gap);
      svgParts.push(`
        <rect x="${tx}" y="${ty}" width="${tW}" height="${tH}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>
        <text x="${tx + tW / 2}" y="${ty + Math.round(tH * 0.36)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 16 : 21}" fill="${pal.muted}">${escapeXml(t.label)}</text>
        <text x="${tx + tW / 2}" y="${ty + Math.round(tH * 0.72)}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 28 : 38}" fill="${pal.heading}">${escapeXml(t.value)}</text>
      `);
    });

    if (spec.body) {
      const boxY = panelY + 2 * (tH + gap) + 12;
      const boxH = Math.max(96, height - boxY - (isWide ? 100 : 140));
      const bFit = fitText(spec.body, panelW - 56, isWide ? 21 : 27, 19, 3, 1.44);
      svgParts.push(`<rect x="${panelX}" y="${boxY}" width="${panelW}" height="${boxH}" rx="20" fill="${pal.cardFillSoft}" stroke="${pal.cardBorder}" stroke-width="1.6"/>`);
      const textStart = boxY + Math.max(46, Math.round((boxH - bFit.lines.length * bFit.lineHeight) / 2) + bFit.fontSize * 0.7);
      bFit.lines.forEach((ln, i) => {
        svgParts.push(`<text x="${panelX + panelW / 2}" y="${textStart + i * bFit.lineHeight}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
      });
    }

  // =========================================================================
  // 5. PAIR / TRIPLE CARDS (12-Sign Rashifal Digest & Mulank 1-9 Digest)
  //    Each card gets its OWN REAL 3D zodiac emblem or giant gold Mulank digit!
  // =========================================================================
  } else if (spec.kind === 'pair_cards' && spec.pairItems?.length) {
    const items = spec.pairItems.slice(0, 3);
    const topY = isWide ? 124 : 154;
    const headFit = fitText(spec.heading, contentW, isWide ? 36 : 44, 28, 1, 1.2);
    svgParts.push(`<text x="${padX}" y="${topY}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${headFit.fontSize}" fill="${pal.heading}">${escapeXml(headFit.lines[0] || spec.heading)}</text>`);

    const cardsTop = topY + (isWide ? 26 : 36);
    const footerReserve = isWide ? 96 : 138;
    const gap = isWide ? 18 : 26;
    const availH = height - cardsTop - footerReserve;

    if (isWide) {
      // Side-by-side columns on 16:9
      const colW = Math.floor((contentW - gap * (items.length - 1)) / items.length);
      const cardH = Math.min(440, availH);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const x = padX + i * (colW + gap);
        const y = cardsTop;
        svgParts.push(`<rect x="${x}" y="${y}" width="${colW}" height="${cardH}" rx="22" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>`);
        const medSize = items.length === 3 ? 112 : 132;
        const med = await renderMedallion({
          emblemKey: it.emblemKey,
          diameter: medSize,
          accentHex: pal.accent,
          mulankDigit: it.mulankDigit,
        });
        if (med) {
          overlays.push({ input: med, left: Math.round(x + colW / 2 - medSize / 2), top: y + 22, blend: 'over' });
        }
        const ty = y + medSize + 52;
        svgParts.push(`<text x="${x + colW / 2}" y="${ty}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${items.length === 3 ? 25 : 29}" fill="${pal.heading}">${escapeXml(it.title)}</text>`);
        if (typeof it.score === 'number') {
          const bw = colW - 60;
          const bx = x + 30;
          const by = ty + 20;
          svgParts.push(`
            <rect x="${bx}" y="${by}" width="${bw}" height="12" rx="6" fill="${pal.trackBg}"/>
            <rect x="${bx}" y="${by}" width="${Math.max(12, Math.round((bw * Math.max(5, Math.min(100, it.score))) / 100))}" height="12" rx="6" fill="${pal.accent}"/>
            <text x="${bx + bw}" y="${by - 6}" text-anchor="end" font-family="${FONT_EN_SANS}" font-weight="700" font-size="16" fill="${pal.accentStrong}">${it.score}/100</text>
          `);
        }
        const bFit = fitText(it.body, colW - 44, items.length === 3 ? 16 : 18, 14, 4, 1.42);
        bFit.lines.forEach((ln, li) => {
          svgParts.push(`<text x="${x + colW / 2}" y="${ty + 66 + li * bFit.lineHeight}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
        });
      }
    } else {
      // Generous stacked hero cards on 4:5 and 1:1
      const cardH = Math.floor((availH - gap * (items.length - 1)) / items.length);
      const medSize = items.length === 3 ? (isSquare ? 128 : 162) : (isSquare ? 162 : 206);
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const y = cardsTop + i * (cardH + gap);
        svgParts.push(`<rect x="${padX}" y="${y}" width="${contentW}" height="${cardH}" rx="26" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2.2"/>`);

        const medLeft = padX + 28;
        const medTop = y + Math.round((cardH - medSize) / 2);
        const med = await renderMedallion({
          emblemKey: it.emblemKey,
          diameter: medSize,
          accentHex: pal.accent,
          mulankDigit: it.mulankDigit,
        });
        if (med) {
          overlays.push({ input: med, left: medLeft, top: medTop, blend: 'over' });
        }

        const tx = medLeft + medSize + 30;
        const tw = padX + contentW - tx - 30;
        const rowCenterPad = items.length === 3 ? 34 : 52;

        // Title + Score badge
        svgParts.push(`<text x="${tx}" y="${y + rowCenterPad + 6}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${items.length === 3 ? 30 : 38}" fill="${pal.heading}">${escapeXml(it.title)}</text>`);
        if (typeof it.score === 'number') {
          const scoreText = `${it.score}/100`;
          svgParts.push(`
            <rect x="${tx + tw - 118}" y="${y + rowCenterPad - 24}" width="118" height="40" rx="20" fill="${pal.badgeSolid}" stroke="${pal.accent}" stroke-opacity="0.8" stroke-width="1.2"/>
            <text x="${tx + tw - 59}" y="${y + rowCenterPad + 3}" text-anchor="middle" font-family="${FONT_EN_SANS}" font-weight="700" font-size="21" fill="#FFF8EB">${escapeXml(scoreText)}</text>
          `);
          const by = y + rowCenterPad + 24;
          svgParts.push(`
            <rect x="${tx}" y="${by}" width="${tw}" height="12" rx="6" fill="${pal.trackBg}"/>
            <rect x="${tx}" y="${by}" width="${Math.max(14, Math.round((tw * Math.max(5, Math.min(100, it.score))) / 100))}" height="12" rx="6" fill="${pal.accent}"/>
          `);
        }
        if (it.subtitle) {
          svgParts.push(`<text x="${tx}" y="${y + rowCenterPad + 64}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${items.length === 3 ? 18 : 21}" fill="${pal.accentStrong}">${escapeXml(it.subtitle)}</text>`);
        }

        const bodyTop = y + rowCenterPad + (it.subtitle ? 108 : 74);
        const bodyFit = fitText(it.body, tw, items.length === 3 ? 22 : 29, 19, items.length === 3 ? 3 : 4, 1.44);
        bodyFit.lines.forEach((ln, li) => {
          svgParts.push(`<text x="${tx}" y="${bodyTop + li * bodyFit.lineHeight}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bodyFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
        });

        // Lucky chips with subtle hairline divider above
        const chips = (it.chips || []).slice(0, 3);
        if (chips.length > 0 && items.length <= 2) {
          const chipY = y + cardH - 72;
          svgParts.push(`<line x1="${tx}" y1="${chipY - 18}" x2="${tx + tw}" y2="${chipY - 18}" stroke="${pal.accent}" stroke-opacity="0.28" stroke-width="1.2"/>`);
          let cx = tx;
          chips.forEach((ch) => {
            const label = `${ch.label}: ${ch.value}`;
            const cw = Math.min(tw, Math.round(measureUnits(label) * 16 + (ch.swatch ? 56 : 36)));
            if (cx + cw <= padX + contentW - 22) {
              svgParts.push(`
                <rect x="${cx}" y="${chipY}" width="${cw}" height="42" rx="21" fill="${pal.pillBg}" stroke="${pal.accent}" stroke-opacity="0.48" stroke-width="1.2"/>
                ${ch.swatch ? `<circle cx="${cx + 22}" cy="${chipY + 21}" r="9" fill="${ch.swatch}" stroke="#FFF" stroke-width="1.2"/>` : ''}
                <text x="${cx + (ch.swatch ? 40 : 18)}" y="${chipY + 28}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="19" fill="${pal.pillText}">${escapeXml(label)}</text>
              `);
              cx += cw + 14;
            }
          });
        }
      }
    }

  // =========================================================================
  // 6. SINGLE HERO IMAGE (Single Rashi / Single Mulank / Single Panchang)
  //    Clean 3D emblem + actual forecast + 4 score bars + brass Diya remedy + gold-foil lucky strip!
  // =========================================================================
  } else if (spec.kind === 'single_hero') {
    const topY = isWide ? 118 : 146;
    const medSize = isWide ? 196 : isSquare ? 210 : 264;
    const medLeft = padX + 10;
    const medTop = topY + (isWide ? 4 : 8);

    const wheel = await renderWheelSprite(medSize + 70, pal.isLight);
    if (wheel) {
      overlays.push({
        input: wheel,
        left: Math.round(medLeft - 35),
        top: Math.round(medTop - 35),
        blend: 'over',
      });
    }
    const med = await renderMedallion({
      emblemKey: spec.emblemKey || 'panchang',
      diameter: medSize,
      accentHex: pal.accent,
      mulankDigit: spec.mulankDigit,
    });
    if (med) {
      overlays.push({ input: med, left: medLeft, top: medTop, blend: 'over' });
    }

    // Caption under medallion
    if (spec.emblemCaption) {
      const capW = Math.max(150, medSize - 10);
      const capY = medTop + medSize + 10;
      svgParts.push(`
        <rect x="${medLeft + 5}" y="${capY}" width="${capW}" height="38" rx="19" fill="${pal.badgeSolid}" stroke="${pal.accent}" stroke-opacity="0.85" stroke-width="1.4"/>
        <text x="${medLeft + 5 + capW / 2}" y="${capY + 25}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="700" font-size="19" fill="#FFF8EB">${escapeXml(spec.emblemCaption)}</text>
      `);
    }

    // Right side headline + subtitle + real forecast card
    const rx = medLeft + medSize + 34;
    const rw = padX + contentW - rx;
    const hFit = fitText(spec.heading, rw, isWide ? 36 : isSquare ? 38 : 44, 26, 2, 1.24);
    hFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${rx}" y="${topY + 42 + i * hFit.lineHeight}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${hFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });
    let cursorY = topY + 42 + hFit.lines.length * hFit.lineHeight;
    if (spec.subheading) {
      const sFit = fitText(spec.subheading, rw, isWide ? 19 : 23, 17, 1, 1.3);
      svgParts.push(`<text x="${rx}" y="${cursorY + 6}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${sFit.fontSize}" fill="${pal.accentStrong}">${escapeXml(sFit.lines[0] || spec.subheading)}</text>`);
      cursorY += sFit.lineHeight + 8;
    }

    // Forecast body box
    const forecastY = isWide ? cursorY + 12 : cursorY + 16;
    const forecastH = isWide ? 148 : isSquare ? 156 : 194;
    svgParts.push(`<rect x="${rx}" y="${forecastY}" width="${rw}" height="${forecastH}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>`);
    const bFit = fitText(spec.body || '', rw - 44, isWide ? 19 : isSquare ? 22 : 26, 17, 4, 1.42);
    const fStartY = forecastY + Math.max(38, Math.round((forecastH - bFit.lines.length * bFit.lineHeight) / 2) + bFit.fontSize * 0.65);
    bFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${rx + 22}" y="${fStartY + i * bFit.lineHeight}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
    });

    // Visual score bars row (Career / Finance / Love / Health) OR Panchang metric chips
    let midY = Math.max(medTop + medSize + 74, forecastY + forecastH + (isWide ? 20 : 28));
    if (spec.bars && spec.bars.length > 0) {
      const cols = isWide ? Math.min(4, spec.bars.length) : 2;
      const rows = Math.ceil(spec.bars.length / cols);
      const gap = 16;
      const bw = Math.floor((contentW - gap * (cols - 1)) / cols);
      const bh = isWide ? 72 : isSquare ? 82 : 100;
      spec.bars.slice(0, 4).forEach((b, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const bx = padX + col * (bw + gap);
        const by = midY + row * (bh + gap);
        const pct = Math.max(5, Math.min(100, b.value));
        svgParts.push(`
          <rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="1.6"/>
          <text x="${bx + 22}" y="${by + Math.round(bh * 0.42)}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 17 : 22}" fill="${pal.heading}">${escapeXml(b.label)}</text>
          <text x="${bx + bw - 22}" y="${by + Math.round(bh * 0.42)}" text-anchor="end" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 18 : 24}" fill="${pal.accentStrong}">${escapeXml(b.display || `${b.value}/100`)}</text>
          <rect x="${bx + 22}" y="${by + Math.round(bh * 0.62)}" width="${bw - 44}" height="${isWide ? 10 : 14}" rx="7" fill="${pal.trackBg}"/>
          <rect x="${bx + 22}" y="${by + Math.round(bh * 0.62)}" width="${Math.max(14, Math.round(((bw - 44) * pct) / 100))}" height="${isWide ? 10 : 14}" rx="7" fill="${pal.accent}"/>
        `);
      });
      midY += rows * (bh + gap) + 6;
    } else if (spec.metrics && spec.metrics.length > 0) {
      const mList = spec.metrics.slice(0, 3);
      const gap = 16;
      const mw = Math.floor((contentW - gap * (mList.length - 1)) / mList.length);
      const mh = isWide ? 82 : 104;
      mList.forEach((m, idx) => {
        const mx = padX + idx * (mw + gap);
        svgParts.push(`
          <rect x="${mx}" y="${midY}" width="${mw}" height="${mh}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="1.8"/>
          <text x="${mx + mw / 2}" y="${midY + Math.round(mh * 0.36)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 16 : 19}" fill="${pal.muted}">${escapeXml(m.label)}</text>
          <text x="${mx + mw / 2}" y="${midY + Math.round(mh * 0.74)}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 24 : 30}" fill="${pal.accentStrong}">${escapeXml(m.value)}</text>
        `);
      });
      midY += mh + 20;
    }

    // Bottom Remedy card with REAL brass Diya lamp cutout + Textured gold-foil lucky plate
    const bottomH = isWide ? 104 : isSquare ? 132 : 168;
    const bottomY = Math.min(midY + 6, height - (isWide ? 196 : isSquare ? 228 : 292));
    const hasLucky = Boolean(spec.luckyPlate && spec.luckyPlate.length > 0);
    const remW = hasLucky ? Math.round(contentW * 0.62) : contentW;

    svgParts.push(`<rect x="${padX}" y="${bottomY}" width="${remW}" height="${bottomH}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>`);
    const diyaPath = resolveBroadcastDiyaPath();
    const diyaSize = isWide ? 76 : 98;
    if (diyaPath && fs.existsSync(diyaPath) && spec.showDiya !== false) {
      if (pal.isLight) {
        svgParts.push(`<circle cx="${padX + 16 + diyaSize / 2}" cy="${bottomY + bottomH / 2}" r="${Math.round(diyaSize * 0.56)}" fill="rgba(223,177,62,0.20)" stroke="${pal.accent}" stroke-opacity="0.48" stroke-width="1.4"/>`);
      }
      const diyaBuf = await renderBroadcastDiyaCutoutBoxBuffer({ boxW: diyaSize, boxH: diyaSize, sourcePath: diyaPath });
      overlays.push({
        input: diyaBuf,
        left: padX + 16,
        top: bottomY + Math.round((bottomH - diyaSize) / 2),
        blend: 'over',
      });
    }
    const rTextX = padX + (diyaPath && spec.showDiya !== false ? diyaSize + 24 : 28);
    const rTextW = remW - (rTextX - padX) - 22;
    svgParts.push(`<text x="${rTextX}" y="${bottomY + (isWide ? 32 : 42)}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 16 : 21}" fill="${pal.accentStrong}">${escapeXml(spec.remedyLabel || (spec.isHindi ? 'आज का विशेष उपाय' : "Today's Remedy"))}</text>`);
    const rFit = fitText(spec.remedyText || '', rTextW, isWide ? 17 : 22, 15, 3, 1.38);
    rFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${rTextX}" y="${bottomY + (isWide ? 56 : 74) + i * rFit.lineHeight}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${rFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });

    if (hasLucky && spec.luckyPlate) {
      const lx = padX + remW + 18;
      const lw = contentW - remW - 18;
      const foil = await renderGoldFoilPlate(lw, bottomH, 20);
      if (foil) {
        overlays.push({ input: foil, left: lx, top: bottomY, blend: 'over' });
      } else {
        svgParts.push(`<rect x="${lx}" y="${bottomY}" width="${lw}" height="${bottomH}" rx="20" fill="#E8CA7A" stroke="#7A4C0E" stroke-width="2"/>`);
      }
      const lp = spec.luckyPlate.slice(0, 2);
      lp.forEach((item, idx) => {
        const rowY = bottomY + Math.round((bottomH / lp.length) * (idx + 0.56));
        frontTextParts.push(`
          ${idx === 1 ? `<line x1="${lx + 20}" y1="${bottomY + Math.round(bottomH / 2)}" x2="${lx + lw - 20}" y2="${bottomY + Math.round(bottomH / 2)}" stroke="#4D2605" stroke-opacity="0.3" stroke-width="1.2"/>` : ''}
          <text x="${lx + 22}" y="${rowY}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 16 : 19}" fill="#4A2B05">${escapeXml(item.label)}</text>
          ${item.swatch ? `<circle cx="${lx + lw - 28}" cy="${rowY - 6}" r="9" fill="${item.swatch}" stroke="#3D1C03" stroke-width="1"/>` : ''}
          <text x="${lx + lw - (item.swatch ? 44 : 22)}" y="${rowY}" text-anchor="end" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 20 : 25}" fill="#231204">${escapeXml(item.value)}</text>
        `);
      });
    }

  // =========================================================================
  // 7. CLOSING CTA SLIDE (Native Save / Share / Follow — ZERO YouTube logo!)
  // =========================================================================
  } else if (spec.kind === 'closing_cta') {
    const wheelSize = isWide ? 420 : 480;
    const deityW = isWide ? 340 : 380;
    const deityH = isWide ? 360 : 400;
    const wheelCx = isWide ? padX + 220 : width / 2;
    const wheelCy = isWide ? height / 2 + 12 : isSquare ? 310 : 375;

    const wheel = await renderWheelSprite(wheelSize, pal.isLight);
    if (wheel) overlays.push({ input: wheel, left: Math.round(wheelCx - wheelSize / 2), top: Math.round(wheelCy - wheelSize / 2), blend: 'over' });
    const deity = await renderDeityCutout(tpl, deityW, deityH);
    if (deity) overlays.push({ input: deity, left: Math.round(wheelCx - deityW / 2), top: Math.round(wheelCy - deityH / 2 + 10), blend: 'over' });

    const rx = isWide ? padX + 440 : padX;
    const rw = isWide ? contentW - 440 : contentW;
    const headY = isWide ? 206 : isSquare ? 560 : 665;
    const hFit = fitText(spec.ctaHeadline || spec.heading, rw, isWide ? 42 : 52, 32, 2, 1.24);
    hFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${isWide ? rx : width / 2}" y="${headY + i * hFit.lineHeight}" text-anchor="${isWide ? 'start' : 'middle'}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${hFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });

    const bodyY = headY + hFit.lines.length * hFit.lineHeight + 16;
    if (spec.body) {
      const bFit = fitText(spec.body, rw - 24, isWide ? 20 : 25, 18, 2, 1.4);
      bFit.lines.forEach((ln, i) => {
        svgParts.push(`<text x="${isWide ? rx : width / 2}" y="${bodyY + i * bFit.lineHeight}" text-anchor="${isWide ? 'start' : 'middle'}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
      });
    }

    const actions = spec.ctaPoints || [
      { title: spec.isHindi ? 'सेव करें' : 'Save Post', detail: spec.isHindi ? 'शुभ समय कभी न भूलें' : 'Keep today’s timings handy' },
      { title: spec.isHindi ? 'शेयर करें' : 'Share', detail: spec.isHindi ? 'परिवार व मित्रों के साथ' : 'Send to family & friends' },
      { title: spec.isHindi ? 'फॉलो करें' : 'Follow', detail: spec.isHindi ? 'दैनिक सटीक अपडेट हेतु' : 'Daily accurate updates' },
    ];
    const ay = isWide ? height - 216 : height - (isSquare ? 280 : 340);
    const gap = 16;
    const aw = Math.floor((rw - gap * (actions.length - 1)) / actions.length);
    const ah = isWide ? 104 : 132;
    actions.forEach((act, idx) => {
      const ax = rx + idx * (aw + gap);
      svgParts.push(`
        <rect x="${ax}" y="${ay}" width="${aw}" height="${ah}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>
        <text x="${ax + aw / 2}" y="${ay + Math.round(ah * 0.42)}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 22 : 27}" fill="${pal.accentStrong}">${escapeXml(act.title)}</text>
        <text x="${ax + aw / 2}" y="${ay + Math.round(ah * 0.72)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${isWide ? 14 : 18}" fill="${pal.muted}">${escapeXml(act.detail)}</text>
      `);
    });

    const pillW = isWide ? 360 : 420;
    const pillH = isWide ? 54 : 66;
    const pillX = isWide ? rx : width / 2 - pillW / 2;
    const pillY = ay + ah + (isWide ? 18 : 26);
    svgParts.push(`
      <rect x="${pillX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="${pillH / 2}" fill="${pal.badgeSolid}" stroke="${pal.accent}" stroke-width="2"/>
      <text x="${pillX + pillW / 2}" y="${pillY + Math.round(pillH * 0.64)}" text-anchor="middle" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 20 : 25}" fill="#FFF8EB" letter-spacing="1.2">${escapeXml(spec.handleLabel || 'FOLLOW @DASHAMARG')}</text>
    `);

  // =========================================================================
  // 8. TEXT FEATURE CARD (Knowledge slides, single-sign inner slides)
  // =========================================================================
  } else {
    const wheel = await renderWheelSprite(isWide ? 340 : 420, pal.isLight);
    if (wheel) overlays.push({ input: wheel, left: width - (isWide ? 230 : 260), top: isWide ? 60 : 100, blend: 'over' });

    const topY = isWide ? 132 : 168;
    if (spec.kicker) {
      svgParts.push(`<text x="${padX}" y="${topY}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 18 : 22}" fill="${pal.accentStrong}">${escapeXml(spec.kicker)}</text>`);
    }
    const hY = topY + (spec.kicker ? (isWide ? 52 : 66) : 12);
    const hFit = fitText(spec.heading, contentW - 80, isWide ? 42 : 52, 30, 2, 1.24);
    hFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${padX}" y="${hY + i * hFit.lineHeight}" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${hFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
    });

    const cardTop = hY + hFit.lines.length * hFit.lineHeight + (isWide ? 16 : 32);
    const hasBottomStrip = Boolean(spec.remedyText || (spec.bars && spec.bars.length) || (spec.metrics && spec.metrics.length));
    const cardH = Math.min(isWide ? 250 : isSquare ? 360 : 460, height - cardTop - (hasBottomStrip ? (isWide ? 220 : 340) : 150));

    svgParts.push(`<rect x="${padX}" y="${cardTop}" width="${contentW}" height="${cardH}" rx="24" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2.2"/>`);
    const bFit = fitText(spec.body || '', contentW - 76, isWide ? 24 : 31, 20, 7, 1.48);
    const bStart = cardTop + Math.max(58, Math.round((cardH - bFit.lines.length * bFit.lineHeight) / 2) + bFit.fontSize * 0.6);
    bFit.lines.forEach((ln, i) => {
      svgParts.push(`<text x="${padX + 38}" y="${bStart + i * bFit.lineHeight}" font-family="${FONT_HI_SANS}" font-weight="500" font-size="${bFit.fontSize}" fill="${pal.body}">${escapeXml(ln)}</text>`);
    });

    let cursor = cardTop + cardH + 24;
    if (spec.bars && spec.bars.length > 0) {
      const gap = 18;
      const bw = Math.floor((contentW - gap * (spec.bars.length - 1)) / spec.bars.length);
      const bh = isWide ? 90 : 122;
      spec.bars.forEach((b, idx) => {
        const bx = padX + idx * (bw + gap);
        const pct = Math.max(5, Math.min(100, b.value));
        svgParts.push(`
          <rect x="${bx}" y="${cursor}" width="${bw}" height="${bh}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="1.8"/>
          <text x="${bx + 24}" y="${cursor + Math.round(bh * 0.42)}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 18 : 23}" fill="${pal.heading}">${escapeXml(b.label)}</text>
          <text x="${bx + bw - 24}" y="${cursor + Math.round(bh * 0.42)}" text-anchor="end" font-family="${FONT_EN_SANS}" font-weight="700" font-size="${isWide ? 20 : 28}" fill="${pal.accentStrong}">${escapeXml(b.display || `${b.value}/100`)}</text>
          <rect x="${bx + 24}" y="${cursor + Math.round(bh * 0.64)}" width="${bw - 48}" height="14" rx="7" fill="${pal.trackBg}"/>
          <rect x="${bx + 24}" y="${cursor + Math.round(bh * 0.64)}" width="${Math.max(16, Math.round(((bw - 48) * pct) / 100))}" height="14" rx="7" fill="${pal.accent}"/>
        `);
      });
      cursor += bh + 18;
    } else if (spec.metrics && spec.metrics.length > 0) {
      const gap = 18;
      const mw = Math.floor((contentW - gap * (spec.metrics.length - 1)) / spec.metrics.length);
      const mh = isWide ? 92 : 120;
      spec.metrics.slice(0, 3).forEach((m, idx) => {
        const mx = padX + idx * (mw + gap);
        svgParts.push(`
          <rect x="${mx}" y="${cursor}" width="${mw}" height="${mh}" rx="18" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="1.8"/>
          <text x="${mx + mw / 2}" y="${cursor + Math.round(mh * 0.36)}" text-anchor="middle" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${isWide ? 16 : 20}" fill="${pal.muted}">${escapeXml(m.label)}</text>
          <text x="${mx + mw / 2}" y="${cursor + Math.round(mh * 0.74)}" text-anchor="middle" font-family="${FONT_HI_SERIF}" font-weight="700" font-size="${isWide ? 26 : 34}" fill="${pal.accentStrong}">${escapeXml(m.value)}</text>
        `);
      });
      cursor += mh + 18;
    }

    if (spec.remedyText) {
      const rh = isWide ? 82 : 128;
      const ry = Math.min(cursor, height - (isWide ? 170 : 240));
      svgParts.push(`<rect x="${padX}" y="${ry}" width="${contentW}" height="${rh}" rx="20" fill="${pal.cardFill}" stroke="${pal.cardBorder}" stroke-width="2"/>`);
      const diyaPath = resolveBroadcastDiyaPath();
      const dSize = isWide ? 60 : 88;
      if (diyaPath && fs.existsSync(diyaPath) && spec.showDiya !== false) {
        const dBuf = await renderBroadcastDiyaCutoutBoxBuffer({ boxW: dSize, boxH: dSize, sourcePath: diyaPath });
        overlays.push({ input: dBuf, left: padX + 20, top: ry + Math.round((rh - dSize) / 2), blend: 'over' });
      }
      const rx = padX + (diyaPath && spec.showDiya !== false ? dSize + 36 : 30);
      const rFit = fitText(spec.remedyText, contentW - (rx - padX) - 28, isWide ? 19 : 25, 17, 2, 1.38);
      svgParts.push(`<text x="${rx}" y="${ry + Math.round(rh * 0.36)}" font-family="${FONT_HI_SANS}" font-weight="700" font-size="${isWide ? 15 : 19}" fill="${pal.accentStrong}">${escapeXml(spec.remedyLabel || (spec.isHindi ? 'मुख्य बिंदु' : 'Key Takeaway'))}</text>`);
      rFit.lines.forEach((ln, i) => {
        svgParts.push(`<text x="${rx}" y="${ry + Math.round(rh * 0.68) + i * rFit.lineHeight}" font-family="${FONT_HI_SANS}" font-weight="600" font-size="${rFit.fontSize}" fill="${pal.heading}">${escapeXml(ln)}</text>`);
      });
    }
  }

  // Always add single unified header + footer on top of the frame
  svgParts.push(buildHeaderFooterSvg(spec, width, height, pal));

  const mainSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${svgParts.join('\n')}</svg>`);
  const frontTextSvg = frontTextParts.length
    ? Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${frontTextParts.join('\n')}</svg>`)
    : null;

  // Layer order: backdrop -> wheel -> SVG cards/text -> medallions/diya/foil -> engraved foil text
  if (spec.kind === 'pair_cards' || spec.kind === 'single_hero') {
    const wheelOnly = overlays.filter((_, idx) => idx === 0 && spec.kind === 'single_hero');
    const frontOverlays = overlays.filter((_, idx) => !(idx === 0 && spec.kind === 'single_hero'));
    const layers: OverlayOptions[] = [
      ...wheelOnly,
      { input: mainSvg, blend: 'over' },
      ...frontOverlays,
    ];
    if (frontTextSvg) {
      layers.push({ input: frontTextSvg, blend: 'over' });
    }
    return sharp(backdrop).composite(layers).png({ compressionLevel: 6 }).toBuffer();
  }

  // For cover / closing / panchang_grid / text_feature: backdrop -> deity/wheel -> SVG cards/text
  const hasDiyaFront = spec.kind === 'text_feature' && spec.remedyText && spec.showDiya !== false;
  if (hasDiyaFront && overlays.length > 1) {
    const bgSprites = overlays.slice(0, overlays.length - 1);
    const diyaFront = overlays[overlays.length - 1];
    return sharp(backdrop)
      .composite([...bgSprites, { input: mainSvg, blend: 'over' }, diyaFront])
      .png({ compressionLevel: 6 })
      .toBuffer();
  }

  return sharp(backdrop)
    .composite([...overlays, { input: mainSvg, blend: 'over' }])
    .png({ compressionLevel: 6 })
    .toBuffer();
}
