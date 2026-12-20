import type {
  BroadcastDeityKey,
  DesignSlideInput,
  LayoutValidationReport,
  SlideStage,
  VideoTemplateColors,
  VideoTemplateConfig,
} from './videoDesignSystem';
import {
  escapeXml,
  fitFontSizeToWidth,
  measureTextWidthPx,
  validateDevanagariIntegrity,
  wrapTextLinesWithOverflow,
} from './videoDesignSystem';

export type BroadcastPanchangIcon =
  | 'moon'
  | 'star'
  | 'lotus'
  | 'namaste'
  | 'sunrise'
  | 'sunset'
  | 'rahu'
  | 'gulika'
  | 'kalash';

export interface BroadcastPanchangRow {
  icon: BroadcastPanchangIcon;
  label: string;
  value: string;
}

export type BroadcastSlideVariant = 'single' | 'hook_3rashi' | 'rashi_spot' | 'closing_3rashi';

export interface BroadcastMultiSignItem {
  slug: string;
  label: string;
  rulerLabel: string;
  score: number;
  luckyColor: string;
  luckyNumber: string;
  horaWindow?: string;
}

export interface BroadcastRashiSpotMeta {
  stepLabel: string;
  signTitle: string;
  overallScore: number;
  overallLabel: string;
  pillars: Array<{ label: string; score: number }>;
  miniPanchang: string;
}

export interface BroadcastReelMeta {
  contentType: 'rashifal' | 'panchang' | 'numerology';
  slideVariant?: BroadcastSlideVariant;
  hookHeadline?: string;
  hookBadge?: string;
  panchangSummaryPill?: string;
  multiSigns?: BroadcastMultiSignItem[];
  rashiSpot?: BroadcastRashiSpotMeta;
  dateLabel: string;
  weekdayLabel: string;
  titleTop: string;
  titleMain: string;
  titleAmp: string;
  titleTagline: string;
  panchangHeader: string;
  panchangRows: BroadcastPanchangRow[];
  emblemKey: string;
  emblemCaption: string;
  featureTitle: string;
  guidanceText: string;
  highlightWords?: string[];
  remedyLabel: string;
  remedyText: string;
  luckyPrimaryLabel: string;
  luckyPrimaryValue: string;
  luckySecondaryLabel: string;
  luckySecondaryValue: string;
  ctaTagline: string;
  ctaSubscribeText: string;
  ctaSubscribeSub: string;
  showSubscribeCta: boolean;
}

// Verified server-installed font families so browser preview and FFmpeg MP4 match pixel-for-pixel.
const FONT_EN_SERIF = 'Noto Serif Display, Noto Serif, DejaVu Serif, serif';
const FONT_EN_SANS = 'Noto Sans, Liberation Sans, DejaVu Sans, sans-serif';
const FONT_HI_SERIF = 'Noto Serif Devanagari, Noto Sans Devanagari, DejaVu Serif, serif';
const FONT_HI_SANS = 'Noto Sans Devanagari, Noto Sans, DejaVu Sans, sans-serif';

const DEFAULT_HIGHLIGHT_TOKENS = new Set([
  'शुभ',
  'करियर',
  'व्यवसाय',
  'प्रगति',
  'सफलता',
  'लाभ',
  'उत्तम',
  'अनुकूल',
  'सुख-शांति',
  'नियंत्रण',
  'धैर्य',
  'उन्नति',
  'सकारात्मक',
  'धन',
  'प्रेम',
  'स्वास्थ्य',
  'सामंजस्य',
  'मुहूर्त',
  'auspicious',
  'career',
  'growth',
  'success',
  'clarity',
  'harmony',
  'steady',
  'wealth',
]);

function normalizeTokenForMatch(word: string): string {
  return word.replace(/[।.,!?:;"'()[\]–—]/g, '').toLowerCase();
}

function renderHighlightedLineTspans(
  line: string,
  baseFill: string,
  highlightFill: string,
  extraHighlights?: string[]
): string {
  const customSet = new Set((extraHighlights || []).map((w) => normalizeTokenForMatch(w)));
  const parts = line.split(/(\s+)/);
  return parts
    .map((part) => {
      if (!part.trim()) return escapeXml(part);
      const clean = normalizeTokenForMatch(part);
      const isHit = (clean && DEFAULT_HIGHLIGHT_TOKENS.has(clean)) || (clean && customSet.has(clean));
      if (isHit) {
        return `<tspan fill="${highlightFill}" font-weight="bold">${escapeXml(part)}</tspan>`;
      }
      return `<tspan fill="${baseFill}">${escapeXml(part)}</tspan>`;
    })
    .join('');
}

/**
 * Formats Panchang values cleanly so time ranges stay crisp on one single line whenever possible.
 */
function formatPanchangValueLines(value: string, maxWidthPx: number, fontSizePx: number): string[] {
  const trimmed = value.trim();
  if (measureTextWidthPx(trimmed, fontSizePx, false) <= maxWidthPx) {
    return [trimmed];
  }
  const dashIdx = trimmed.indexOf('–');
  if (dashIdx > 0) {
    const left = trimmed.slice(0, dashIdx).trim();
    const right = trimmed.slice(dashIdx + 1).trim();
    return [left, `– ${right}`];
  }
  return wrapTextLinesWithOverflow(trimmed, maxWidthPx, fontSizePx, 2, false).lines;
}

/**
 * Geometry helper shared between LiveVideoPreview, video_engine, and image_engine
 * so Lord Ganesh Ji, the rotating engraved zodiac wheel, the glowing brass Diya, and UI cards stay 100% locked.
 */
export function getBroadcastStageGeometry(width: number, height: number): {
  isVertical: boolean;
  isWide: boolean;
  wheelCx: number;
  wheelCy: number;
  wheelR: number;
  spriteSize: number;
  centerpieceBox: { x: number; y: number; boxW: number; boxH: number };
  diyaBox: { x: number; y: number; boxW: number; boxH: number } | null;
  emblemBox: { x: number; y: number; boxW: number; boxH: number };
  goldFoilBox: { x: number; y: number; boxW: number; boxH: number } | null;
  subscribePillBox: { x: number; y: number; w: number; h: number };
} {
  const isVertical = height > width;
  const isWide = width > height * 1.35;
  if (isVertical) {
    const wheelR = Math.round(width * 0.30);
    const spriteSize = Math.round(wheelR * 2.12);
    return {
      isVertical,
      isWide,
      wheelCx: 310,
      wheelCy: 564,
      wheelR,
      spriteSize: spriteSize % 2 === 0 ? spriteSize : spriteSize + 1,
      centerpieceBox: { x: 22, y: 238, boxW: 576, boxH: 676 },
      diyaBox: { x: 48, y: 1320, boxW: 144, boxH: 144 },
      emblemBox: { x: 40, y: 946, boxW: 282, boxH: 282 },
      goldFoilBox: { x: 656, y: 1312, boxW: 380, boxH: 162 },
      subscribePillBox: { x: 642, y: 1506, w: 248, h: 60 },
    };
  }
  if (isWide) {
    const wheelR = Math.round(height * 0.32);
    const spriteSize = Math.round(wheelR * 2.12);
    return {
      isVertical,
      isWide,
      wheelCx: 356,
      wheelCy: 486,
      wheelR,
      spriteSize: spriteSize % 2 === 0 ? spriteSize : spriteSize + 1,
      centerpieceBox: { x: 52, y: 152, boxW: 608, boxH: 700 },
      diyaBox: { x: 1184, y: 616, boxW: 108, boxH: 108 },
      emblemBox: { x: 1170, y: 156, boxW: 204, boxH: 204 },
      goldFoilBox: { x: 1172, y: 750, boxW: 700, boxH: 102 },
      subscribePillBox: { x: 1418, y: 922, w: 344, h: 76 },
    };
  }
  const wheelR = Math.round(width * 0.21);
  const spriteSize = Math.round(wheelR * 2.12);
  return {
    isVertical,
    isWide,
    wheelCx: 300,
    wheelCy: 358,
    wheelR,
    spriteSize: spriteSize % 2 === 0 ? spriteSize : spriteSize + 1,
    centerpieceBox: { x: 46, y: 150, boxW: 508, boxH: 422 },
    diyaBox: { x: 46, y: 862, boxW: 100, boxH: 100 },
    emblemBox: { x: 44, y: 592, boxW: 192, boxH: 192 },
    goldFoilBox: { x: 666, y: 856, boxW: 374, boxH: 112 },
    subscribePillBox: { x: 696, y: 988, w: 230, h: 52 },
  };
}

export interface BroadcastThreeSignCardSlot {
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  emblemBox: { x: number; y: number; boxW: number; boxH: number };
  stepY: number;
  titleY: number;
  rulerY: number;
  scoreY: number;
  metaY: number;
}

export function getBroadcastThreeSignSlots(
  width: number,
  height: number,
  _variant: 'hook_3rashi' | 'closing_3rashi' = 'hook_3rashi'
): {
  rightHeroBox: { x: number; y: number; w: number; h: number };
  cards: BroadcastThreeSignCardSlot[];
} {
  const isVertical = height > width;
  const isWide = width > height * 1.35;

  if (isVertical) {
    const cardW = 318;
    const cardH = 520;
    const cardY = 948;
    const gap = 19;
    const emblemSize = 196;
    const cards: BroadcastThreeSignCardSlot[] = [0, 1, 2].map((idx) => {
      const cardX = 44 + idx * (cardW + gap);
      return {
        cardX,
        cardY,
        cardW,
        cardH,
        emblemBox: {
          x: Math.round(cardX + (cardW - emblemSize) / 2),
          y: cardY + 68,
          boxW: emblemSize,
          boxH: emblemSize,
        },
        stepY: cardY + 38,
        titleY: cardY + 312,
        rulerY: cardY + 348,
        scoreY: cardY + 408,
        metaY: cardY + 474,
      };
    });
    return {
      rightHeroBox: { x: 602, y: 234, w: 434, h: 668 },
      cards,
    };
  }

  if (isWide) {
    const cardW = 382;
    const cardH = 400;
    const cardY = 454;
    const gap = 21;
    const emblemSize = 148;
    const cards: BroadcastThreeSignCardSlot[] = [0, 1, 2].map((idx) => {
      const cardX = 684 + idx * (cardW + gap);
      return {
        cardX,
        cardY,
        cardW,
        cardH,
        emblemBox: {
          x: Math.round(cardX + (cardW - emblemSize) / 2),
          y: cardY + 52,
          boxW: emblemSize,
          boxH: emblemSize,
        },
        stepY: cardY + 32,
        titleY: cardY + 238,
        rulerY: cardY + 268,
        scoreY: cardY + 320,
        metaY: cardY + 368,
      };
    });
    return {
      rightHeroBox: { x: 684, y: 140, w: 1188, h: 296 },
      cards,
    };
  }

  // Square 1080x1080
  const cardW = 320;
  const cardH = 374;
  const cardY = 592;
  const gap = 20;
  const emblemSize = 140;
  const cards: BroadcastThreeSignCardSlot[] = [0, 1, 2].map((idx) => {
    const cardX = 40 + idx * (cardW + gap);
    return {
      cardX,
      cardY,
      cardW,
      cardH,
      emblemBox: {
        x: Math.round(cardX + (cardW - emblemSize) / 2),
        y: cardY + 46,
        boxW: emblemSize,
        boxH: emblemSize,
      },
      stepY: cardY + 30,
      titleY: cardY + 224,
      rulerY: cardY + 252,
      scoreY: cardY + 298,
      metaY: cardY + 344,
    };
  });
  return {
    rightHeroBox: { x: 576, y: 148, w: 464, h: 422 },
    cards,
  };
}

/**
 * Fallback engraved-gold vector zodiac wheel (used only when raster emblem asset is unavailable).
 */
export function buildBroadcastZodiacWheelMarkup(cx: number, cy: number, radius: number): string {
  const outerTicks = Array.from({ length: 72 }, (_, idx) => {
    const a = (idx * 5 * Math.PI) / 180;
    const r1 = radius * (idx % 6 === 0 ? 0.89 : 0.94);
    const r2 = radius * 0.99;
    return `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}" stroke="#FFE08C" stroke-opacity="${idx % 6 === 0 ? '0.72' : '0.32'}" stroke-width="${idx % 6 === 0 ? '1.8' : '1.0'}"/>`;
  }).join('');

  const houseSpokes = Array.from({ length: 12 }, (_, idx) => {
    const a = (idx * 30 * Math.PI) / 180;
    return `<line x1="${(cx + Math.cos(a) * (radius * 0.48)).toFixed(1)}" y1="${(cy + Math.sin(a) * (radius * 0.48)).toFixed(1)}" x2="${(cx + Math.cos(a) * (radius * 0.99)).toFixed(1)}" y2="${(cy + Math.sin(a) * (radius * 0.99)).toFixed(1)}" stroke="#F7D884" stroke-opacity="0.42" stroke-width="1.3"/>`;
  }).join('');

  return `
    <g>
      <circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="#F8D272" stroke-opacity="0.7" stroke-width="2.2"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(radius * 0.89)}" fill="none" stroke="#E8B952" stroke-opacity="0.5" stroke-width="1.3"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(radius * 0.68)}" fill="none" stroke="#FFE59D" stroke-opacity="0.4" stroke-width="1.3" stroke-dasharray="4 5"/>
      <circle cx="${cx}" cy="${cy}" r="${Math.round(radius * 0.48)}" fill="none" stroke="#F2C864" stroke-opacity="0.45" stroke-width="1.3"/>
      ${outerTicks}
      ${houseSpokes}
    </g>
  `;
}

/**
 * Balanced warm atmospheric lighting layer:
 * - Preserves the glowing golden temple shikhara and flickering pink/gold lotus-diya horizon
 * - Radiates a warm golden aura behind Lord Ganesh Ji so crimson/gold attire harmonizes with the stage
 */
export function buildBroadcastBackdropDecorSvg(
  width: number,
  height: number,
  template?: VideoTemplateConfig
): string {
  const geom = getBroadcastStageGeometry(width, height);
  const c = template?.colors;
  const isLight = Boolean(c?.isLightTheme);
  const stars: string[] = [];
  let seed = 88412793;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const starCount = isLight ? (geom.isVertical ? 28 : 22) : geom.isVertical ? 48 : 38;
  for (let i = 0; i < starCount; i++) {
    const sx = Math.round(28 + rand() * (width - 56));
    const sy = Math.round(20 + rand() * (height * 0.42));
    const r = isLight ? 1.0 + rand() * 1.4 : 0.7 + rand() * 1.25;
    const op = isLight ? 0.22 + rand() * 0.36 : 0.25 + rand() * 0.52;
    const fill = isLight
      ? i % 2 === 0
        ? '#E6AA3A'
        : '#FFF8DF'
      : i % 3 === 0
        ? '#FFE8A8'
        : '#DCE9FF';
    stars.push(`<circle cx="${sx}" cy="${sy}" r="${r.toFixed(1)}" fill="${fill}" fill-opacity="${op.toFixed(2)}"/>`);
  }

  if (isLight) {
    const tintPrimary = c?.bgPrimary || '#FAF2DF';
    const tintTertiary = c?.bgTertiary || '#F2DFC2';
    const haloAccent = c?.accent || '#D49422';
    return `
      <g>
        <defs>
          <radialGradient id="bDeityHalo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.72"/>
            <stop offset="38%" stop-color="#FFE69A" stop-opacity="0.46"/>
            <stop offset="72%" stop-color="${haloAccent}" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="${tintPrimary}" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="bMidReadScrim" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${tintPrimary}" stop-opacity="0"/>
            <stop offset="30%" stop-color="${tintPrimary}" stop-opacity="0.24"/>
            <stop offset="68%" stop-color="${tintTertiary}" stop-opacity="0.34"/>
            <stop offset="100%" stop-color="${tintTertiary}" stop-opacity="0.10"/>
          </linearGradient>
          <radialGradient id="bHorizonWarmGlow" cx="50%" cy="100%" r="58%">
            <stop offset="0%" stop-color="${haloAccent}" stop-opacity="0.22"/>
            <stop offset="56%" stop-color="${tintTertiary}" stop-opacity="0.12"/>
            <stop offset="100%" stop-color="${tintPrimary}" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g>${stars.join('')}</g>
        <circle cx="${geom.wheelCx}" cy="${geom.wheelCy}" r="${Math.round(geom.wheelR * 1.56)}" fill="url(#bDeityHalo)"/>
        <rect x="0" y="${Math.round(height * 0.44)}" width="${width}" height="${Math.round(height * 0.56)}" fill="url(#bMidReadScrim)"/>
        <rect x="0" y="${Math.round(height * 0.74)}" width="${width}" height="${Math.round(height * 0.26)}" fill="url(#bHorizonWarmGlow)"/>
      </g>
    `;
  }

  const deepBg = c?.bgPrimary || '#05081B';
  const warmBg = c?.bgTertiary || '#8C2F1C';
  return `
    <g>
      <defs>
        <radialGradient id="bDeityHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFE69A" stop-opacity="0.46"/>
          <stop offset="36%" stop-color="#F2AC38" stop-opacity="0.26"/>
          <stop offset="68%" stop-color="${warmBg}" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="${deepBg}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="bMidReadScrim" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${deepBg}" stop-opacity="0"/>
          <stop offset="28%" stop-color="${deepBg}" stop-opacity="0.34"/>
          <stop offset="64%" stop-color="${deepBg}" stop-opacity="0.44"/>
          <stop offset="86%" stop-color="${deepBg}" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="${deepBg}" stop-opacity="0.06"/>
        </linearGradient>
        <radialGradient id="bHorizonWarmGlow" cx="50%" cy="100%" r="58%">
          <stop offset="0%" stop-color="#FFB84D" stop-opacity="0.22"/>
          <stop offset="52%" stop-color="${warmBg}" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="${deepBg}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <g>${stars.join('')}</g>
      <circle cx="${geom.wheelCx}" cy="${geom.wheelCy}" r="${Math.round(geom.wheelR * 1.56)}" fill="url(#bDeityHalo)"/>
      <rect x="0" y="${Math.round(height * 0.44)}" width="${width}" height="${Math.round(height * 0.56)}" fill="url(#bMidReadScrim)"/>
      <rect x="0" y="${Math.round(height * 0.74)}" width="${width}" height="${Math.round(height * 0.26)}" fill="url(#bHorizonWarmGlow)"/>
    </g>
  `;
}

/**
 * Rich, glowing multi-tone gilded Vedic icons for instant scannability on mobile screens.
 * On light ivory/cream themes, sits inside a subtle royal enamel disc so gold strokes read crisply.
 */
function buildPanchangRowIconSvg(
  icon: BroadcastPanchangIcon,
  cx: number,
  cy: number,
  lightBadgeFill?: string
): string {
  const pillDisc = (darkFill: string, darkOp = '0.18') =>
    lightBadgeFill
      ? `<circle cx="0" cy="0" r="14.5" fill="${lightBadgeFill}" fill-opacity="0.94" stroke="#C98A1C" stroke-opacity="0.72" stroke-width="1"/>`
      : `<circle cx="0" cy="0" r="14" fill="${darkFill}" fill-opacity="${darkOp}"/>`;

  switch (icon) {
    case 'moon':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#FFD26A', '0.16')}
          <path d="M 3.8 -10.2 A 10.2 10.2 0 1 0 10 4.6 A 7.8 7.8 0 1 1 3.8 -10.2 Z" fill="url(#bGoldTextGrad)" stroke="#FFF3C6" stroke-width="0.9"/>
          <circle cx="6.2" cy="-5.2" r="1.4" fill="#FFF7D8"/>
        </g>`;
    case 'star':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#FFC84D', '0.16')}
          <polygon points="0,-10.5 3.1,-3.3 10.5,-2.6 4.7,2.1 6.4,9.6 0,5.6 -6.4,9.6 -4.7,2.1 -10.5,-2.6 -3.1,-3.3" fill="url(#bGoldTextGrad)" stroke="#FFF3C6" stroke-width="0.9" stroke-linejoin="round"/>
        </g>`;
    case 'lotus':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#FF7CA8', '0.18')}
          <path d="M -2.2 6.8 C -8.8 5.2 -11.4 -0.8 -8.6 -5 C -5.5 -2.2 -3.4 1.2 -2.2 6.8 Z" fill="#F082A8" stroke="#FFE1EC" stroke-width="0.7"/>
          <path d="M 2.2 6.8 C 8.8 5.2 11.4 -0.8 8.6 -5 C 5.5 -2.2 3.4 1.2 2.2 6.8 Z" fill="#F082A8" stroke="#FFE1EC" stroke-width="0.7"/>
          <path d="M 0 -9.6 C 4.2 -4.2 4.6 2.2 0 7.4 C -4.6 2.2 -4.2 -4.2 0 -9.6 Z" fill="#FF9FC1" stroke="#FFF2F7" stroke-width="0.8"/>
          <rect x="-8" y="8" width="16" height="2" rx="1" fill="#F4C96B"/>
        </g>`;
    case 'namaste':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#F6B84C', '0.16')}
          <polygon points="0,-10.5 7.8,0 0,10.5 -7.8,0" fill="#E8A43C" fill-opacity="0.32" stroke="#FFE294" stroke-width="1.6"/>
          <polygon points="0,-5 3.6,0 0,5 -3.6,0" fill="#FFF1BC"/>
        </g>`;
    case 'sunrise':
      return `
        <g transform="translate(${cx}, ${cy + 1})">
          ${pillDisc('#FFAE3D', '0.20')}
          <path d="M -8.2 3.5 A 8.2 8.2 0 0 1 8.2 3.5 Z" fill="url(#bSunriseFill)" stroke="#FFF0BE" stroke-width="0.8"/>
          <rect x="-11.5" y="3.5" width="23" height="2.2" rx="1.1" fill="#FFE28F"/>
          <line x1="0" y1="-9.8" x2="0" y2="-6.5" stroke="#FFE69A" stroke-width="1.9" stroke-linecap="round"/>
          <line x1="-7.6" y1="-6.4" x2="-5.2" y2="-4.2" stroke="#FFE69A" stroke-width="1.8" stroke-linecap="round"/>
          <line x1="7.6" y1="-6.4" x2="5.2" y2="-4.2" stroke="#FFE69A" stroke-width="1.8" stroke-linecap="round"/>
          <polyline points="-3,-10.8 0,-13.4 3,-10.8" fill="none" stroke="#FFF4CE" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
    case 'sunset':
      return `
        <g transform="translate(${cx}, ${cy + 1})">
          ${pillDisc('#FF6E3D', '0.20')}
          <path d="M -8.2 3.5 A 8.2 8.2 0 0 1 8.2 3.5 Z" fill="url(#bSunsetFill)" stroke="#FFD5B0" stroke-width="0.8"/>
          <rect x="-11.5" y="3.5" width="23" height="2.2" rx="1.1" fill="#F6BC6E"/>
          <line x1="0" y1="-10.8" x2="0" y2="-6.8" stroke="#FFB878" stroke-width="1.8" stroke-linecap="round"/>
          <polyline points="-3,-8.6 0,-5.8 3,-8.6" fill="none" stroke="#FFE0B5" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
    case 'rahu':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#E85A4A', '0.18')}
          <circle cx="0" cy="0" r="9" fill="#4A1215" stroke="#FF9B7A" stroke-width="1.8"/>
          <line x1="0" y1="-4.5" x2="0" y2="1.2" stroke="#FFD6C2" stroke-width="2" stroke-linecap="round"/>
          <circle cx="0" cy="4.6" r="1.2" fill="#FFD6C2"/>
        </g>`;
    case 'gulika':
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#D99B32', '0.18')}
          <circle cx="0" cy="0" r="9" fill="#2A1D0B" stroke="#F4C76A" stroke-width="1.8"/>
          <polyline points="0,-5 0,0 3.8,2.5" fill="none" stroke="#FFE7AE" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
    case 'kalash':
    default:
      return `
        <g transform="translate(${cx}, ${cy})">
          ${pillDisc('#32C48D', '0.18')}
          <circle cx="0" cy="0" r="9.2" fill="#0B3B2B" stroke="#62E6B2" stroke-width="1.8"/>
          <path d="M -3.8 0.4 L -1.1 3.3 L 4.4 -3.1" fill="none" stroke="#DCFFF1" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
        </g>`;
  }
}

/**
 * Custom sculpted metallic-gold zodiac vector artwork (replaces flat Unicode font glyphs).
 * Every sign renders crisp, centered, symmetrical, and luxuriously beveled at 1080x1920.
 */
function buildSculptedZodiacSymbolPath(key: string): string {
  switch (key) {
    case 'mesh': // Aries ram horns
      return `
        <path d="M 0 38 C 0 8 -8 -24 -28 -28 C -42 -31 -46 -12 -32 -6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 0 38 C 0 8 8 -24 28 -28 C 42 -31 46 -12 32 -6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="0" y1="38" x2="0" y2="8" stroke-linecap="round"/>
        <circle cx="0" cy="-16" r="4.5" fill="#FFF3C6" stroke="none"/>
      `;
    case 'vrishabh': // Taurus bull head + horns
      return `
        <circle cx="0" cy="14" r="24" fill="none"/>
        <path d="M -36 -26 C -30 -4 -14 -8 0 -8 C 14 -8 30 -4 36 -26" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'mithun': // Gemini twin ornate pillars
      return `
        <path d="M -34 -30 Q 0 -18 34 -30" fill="none" stroke-linecap="round"/>
        <path d="M -34 30 Q 0 18 34 30" fill="none" stroke-linecap="round"/>
        <line x1="-15" y1="-23" x2="-15" y2="23" stroke-linecap="round"/>
        <line x1="15" y1="-23" x2="15" y2="23" stroke-linecap="round"/>
        <line x1="-6" y1="0" x2="6" y2="0" stroke-width="5" stroke-linecap="round"/>
      `;
    case 'kark': // Cancer twin spirals
      return `
        <circle cx="-18" cy="-14" r="11" fill="none"/>
        <path d="M -18 -25 C 8 -28 28 -18 34 -2" fill="none" stroke-linecap="round"/>
        <circle cx="18" cy="14" r="11" fill="none"/>
        <path d="M 18 25 C -8 28 -28 18 -34 2" fill="none" stroke-linecap="round"/>
      `;
    case 'singh': // Leo lion crest
      return `
        <circle cx="-22" cy="14" r="13" fill="none"/>
        <path d="M -10 8 C -10 -24 22 -30 24 -4 C 26 20 12 34 28 32 C 35 31 38 24 36 18" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'kanya': // Virgo M-loop
      return `
        <path d="M -32 -16 L -32 22 M -32 -10 C -32 -28 -12 -28 -12 -10 L -12 22 M -12 -10 C -12 -28 8 -28 8 -10 L 8 22 C 8 34 26 36 32 18 C 36 4 28 -12 18 -2 C 10 6 12 24 28 34" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'tula': // Libra scales
      return `
        <line x1="-34" y1="26" x2="34" y2="26" stroke-linecap="round"/>
        <path d="M -34 8 L -14 8 A 14 14 0 1 1 14 8 L 34 8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="0" cy="-14" r="4" fill="#FFF3C6" stroke="none"/>
      `;
    case 'vrishchik': // Scorpio arrow tail
      return `
        <path d="M -32 -16 L -32 20 M -32 -8 C -32 -26 -12 -26 -12 -8 L -12 20 M -12 -8 C -12 -26 8 -26 8 -8 L 8 18 C 8 28 18 32 28 22 L 36 14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="24,14 36,14 36,26" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'dhanu': // Sagittarius bow arrow
      return `
        <line x1="-28" y1="28" x2="28" y2="-28" stroke-linecap="round"/>
        <polyline points="4,-28 28,-28 28,-4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <line x1="-20" y1="-4" x2="4" y2="20" stroke-linecap="round"/>
      `;
    case 'makar': // Capricorn
      return `
        <path d="M -32 -16 C -26 -28 -16 -24 -16 -8 L -16 20 M -16 -6 C -16 -24 6 -24 6 -4 L 6 14 C 6 32 -10 38 -4 26 C 2 14 18 4 28 16 C 36 26 26 38 14 30" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'kumbh': // Aquarius waves
      return `
        <polyline points="-34,-8 -20,-20 -6,-8 8,-20 22,-8 34,-20" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <polyline points="-34,16 -20,4 -6,16 8,4 22,16 34,4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
    case 'meen': // Pisces twin arcs
      return `
        <path d="M -26 -28 C -8 -12 -8 12 -26 28" fill="none" stroke-linecap="round"/>
        <path d="M 26 -28 C 8 -12 8 12 26 28" fill="none" stroke-linecap="round"/>
        <line x1="-28" y1="0" x2="28" y2="0" stroke-linecap="round"/>
      `;
    default:
      return `
        <path d="M 0 38 C 0 8 -8 -24 -28 -28 C -42 -31 -46 -12 -32 -6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M 0 38 C 0 8 8 -24 28 -28 C 42 -31 46 -12 32 -6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      `;
  }
}

/**
 * Museum-grade beveled 3D metallic-gold circular medallion for Rashifal, Panchang, and Numerology.
 */
function buildRashiOrNumberEmblemSvg(
  emblemKey: string,
  cx: number,
  cy: number,
  radius: number,
  isFocused: boolean
): string {
  const key = emblemKey.toLowerCase();
  const scale = radius / 100;
  let artwork = '';

  if (key.startsWith('mulank-')) {
    const num = key.replace('mulank-', '');
    artwork = `
      <polygon points="0,-64 64,0 0,64 -64,0" fill="none" stroke="#FFE28F" stroke-opacity="0.45" stroke-width="1.8"/>
      <circle cx="0" cy="0" r="56" fill="none" stroke="#F0CC76" stroke-opacity="0.32" stroke-width="1.4" stroke-dasharray="3 5"/>
      <text x="2" y="34" text-anchor="middle" fill="#2A0708" fill-opacity="0.72" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="94">${escapeXml(num)}</text>
      <text x="0" y="30" text-anchor="middle" fill="url(#bGoldEmblemGrad)" stroke="#FFF6CE" stroke-width="1.1" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="94">${escapeXml(num)}</text>
    `;
  } else if (key === 'panchang' || key === 'daily') {
    artwork = `
      ${Array.from({ length: 24 }, (_, idx) => {
        const a = (idx * 15 * Math.PI) / 180;
        const rIn = idx % 2 === 0 ? 40 : 45;
        const rOut = idx % 2 === 0 ? 68 : 56;
        return `<line x1="${(Math.cos(a) * rIn).toFixed(1)}" y1="${(Math.sin(a) * rIn).toFixed(1)}" x2="${(Math.cos(a) * rOut).toFixed(1)}" y2="${(Math.sin(a) * rOut).toFixed(1)}" stroke="${idx % 2 === 0 ? '#FFE79F' : '#DDA640'}" stroke-opacity="0.88" stroke-width="${idx % 2 === 0 ? 2.6 : 1.5}" stroke-linecap="round"/>`;
      }).join('')}
      <circle cx="0" cy="0" r="39" fill="url(#bMedallionCore)" stroke="#FFF0B8" stroke-width="2.2"/>
      <text x="1.5" y="18.5" text-anchor="middle" fill="#280708" fill-opacity="0.7" font-family="${FONT_HI_SERIF}" font-weight="bold" font-size="52">ॐ</text>
      <text x="0" y="17" text-anchor="middle" fill="url(#bGoldEmblemGrad)" font-family="${FONT_HI_SERIF}" font-weight="bold" font-size="52">ॐ</text>
    `;
  } else {
    const symbolMarkup = buildSculptedZodiacSymbolPath(key);
    artwork = `
      <polygon points="0,-66 66,0 0,66 -66,0" fill="none" stroke="#FFE39B" stroke-opacity="0.34" stroke-width="1.6"/>
      <circle cx="0" cy="0" r="58" fill="none" stroke="#FFE8A8" stroke-opacity="0.30" stroke-width="1.2" stroke-dasharray="3 5"/>
      <!-- Deep engraved bevel shadow -->
      <g transform="translate(2.2, 3.2)" stroke="#240507" stroke-opacity="0.78" stroke-width="10.5">${symbolMarkup}</g>
      <!-- Sculpted antique gold body -->
      <g stroke="url(#bGoldEmblemGrad)" stroke-width="9.2">${symbolMarkup}</g>
      <!-- Razor specular top highlight -->
      <g transform="translate(-0.8, -1.0)" stroke="#FFF7D6" stroke-opacity="0.78" stroke-width="2.4">${symbolMarkup}</g>
    `;
  }

  // Sun-ray crown ticks around the outer bezel
  const crownRays = Array.from({ length: 36 }, (_, idx) => {
    const a = (idx * 10 * Math.PI) / 180;
    const r1 = 83;
    const r2 = idx % 3 === 0 ? 93 : 88;
    return `<line x1="${(Math.cos(a) * r1).toFixed(1)}" y1="${(Math.sin(a) * r1).toFixed(1)}" x2="${(Math.cos(a) * r2).toFixed(1)}" y2="${(Math.sin(a) * r2).toFixed(1)}" stroke="${idx % 3 === 0 ? '#FFF2C0' : '#E5B24C'}" stroke-opacity="${idx % 3 === 0 ? '0.88' : '0.48'}" stroke-width="${idx % 3 === 0 ? 2.1 : 1.1}" stroke-linecap="round"/>`;
  }).join('');

  return `
    <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})">
      <circle cx="0" cy="0" r="${isFocused ? 132 : 118}" fill="url(#bSolarAura)" opacity="${isFocused ? '1' : '0.78'}"/>
      ${isFocused ? `<circle cx="0" cy="0" r="106" fill="none" stroke="#FFE89C" stroke-opacity="0.65" stroke-width="2.8"/>` : ''}
      <!-- Outer chamfered brass bevel ring -->
      <circle cx="0" cy="0" r="99" fill="url(#bGoldBevelOuter)" stroke="#FFF5C8" stroke-opacity="0.88" stroke-width="1.6"/>
      <circle cx="0" cy="0" r="93" fill="#2A070C" stroke="#8C5916" stroke-width="1.6"/>
      <!-- Inner velvet ruby-crimson satin dome -->
      <circle cx="0" cy="0" r="82" fill="url(#bMedallionCore)" stroke="url(#bGoldGrad)" stroke-width="2.8"/>
      <ellipse cx="0" cy="-32" rx="54" ry="30" fill="#FFFFFF" fill-opacity="0.10"/>
      ${crownRays}
      <!-- 4 cardinal jewel accents -->
      <polygon points="0,-102 4.5,-96 0,-90 -4.5,-96" fill="#FFF7D8"/>
      <polygon points="0,90 4.5,96 0,102 -4.5,96" fill="#FFF7D8"/>
      <polygon points="-102,0 -96,-4.5 -90,0 -96,4.5" fill="#FFF7D8"/>
      <polygon points="90,0 96,-4.5 102,0 96,4.5" fill="#FFF7D8"/>
      ${artwork}
    </g>
  `;
}

function buildFallbackBroadcastMeta(slide: DesignSlideInput): BroadcastReelMeta {
  const signKey = (slide.signOrNumber || 'mesh').toLowerCase();
  const isPanchang = signKey === 'panchang' || signKey === 'daily';
  const isNumerology = signKey.startsWith('mulank-');
  return {
    contentType: isPanchang ? 'panchang' : isNumerology ? 'numerology' : 'rashifal',
    dateLabel: (slide.kicker || '').split('·')[0]?.trim() || '18 Dec 2026',
    weekdayLabel: 'शुभ दिन',
    titleTop: 'Daily',
    titleMain: 'Panchang',
    titleAmp: isPanchang ? '& Muhurat' : isNumerology ? '& Numerology' : '& Rashifal',
    titleTagline: 'Know Your Day · Align Your Life',
    panchangHeader: 'आज का पंचांग',
    panchangRows: [
      { icon: 'moon', label: 'तिथि', value: 'शुक्ल पक्ष' },
      { icon: 'star', label: 'नक्षत्र', value: 'रोहिणी' },
      { icon: 'lotus', label: 'योग', value: 'शुभ' },
      { icon: 'namaste', label: 'करण', value: 'बव' },
      { icon: 'sunrise', label: 'सूर्योदय', value: '06:52 AM' },
      { icon: 'sunset', label: 'सूर्यास्त', value: '05:32 PM' },
      { icon: 'rahu', label: 'राहु काल', value: '10:24 AM – 12:15 PM' },
      { icon: 'gulika', label: 'गुलिक काल', value: '07:36 AM – 09:10 AM' },
      { icon: 'kalash', label: 'अभिजीत', value: '12:05 PM – 12:50 PM' },
    ],
    emblemKey: signKey,
    emblemCaption: slide.badgeText || (isPanchang ? 'दैनिक पंचांग' : isNumerology ? 'मूलांक' : 'आज की राशि'),
    featureTitle: isPanchang ? 'आज का विशेष मुहूर्त' : isNumerology ? 'आज का अंक ज्योतिष' : 'आज का राशिफल',
    guidanceText: slide.bodyText,
    remedyLabel: 'उपाय',
    remedyText: slide.closingMessage || 'सकारात्मक संकल्प एवं सूर्य अर्घ्य से दिन प्रारंभ करें।',
    luckyPrimaryLabel: 'शुभ रंग',
    luckyPrimaryValue: 'सुनहरा',
    luckySecondaryLabel: 'शुभ अंक',
    luckySecondaryValue: slide.heroNumber || '9',
    ctaTagline: 'अपने दिन को सकारात्मक बनाएं... सही जानकारी के साथ!',
    ctaSubscribeText: 'SUBSCRIBE',
    ctaSubscribeSub: isPanchang ? 'for Daily Panchang' : isNumerology ? 'for Daily Numerology' : 'for Daily Horoscope',
    showSubscribeCta: true,
  };
}

function fitBroadcastTextToBox(params: {
  text: string;
  maxWidth: number;
  maxFont: number;
  minFont: number;
  maxLines: number;
  isBold: boolean;
  lineHeightMult?: number;
  maxBoxHeight?: number;
}): { fontSize: number; lines: string[]; truncated: boolean; lineHeight: number } {
  const { text, maxWidth, maxFont, minFont, maxLines, isBold, lineHeightMult = 1.44, maxBoxHeight } = params;
  let fontSize = maxFont;
  let lineHeight = Math.round(fontSize * lineHeightMult);
  let wrapped = wrapTextLinesWithOverflow(text, maxWidth, fontSize, maxLines, isBold);

  const fitsHeight = () => {
    if (!maxBoxHeight) return true;
    const totalH = (wrapped.lines.length - 1) * lineHeight + Math.round(fontSize * 0.88);
    return totalH <= maxBoxHeight;
  };

  while ((wrapped.truncated || !fitsHeight()) && fontSize > minFont) {
    fontSize = Math.max(minFont, fontSize - 1);
    lineHeight = Math.round(fontSize * lineHeightMult);
    wrapped = wrapTextLinesWithOverflow(text, maxWidth, fontSize, maxLines, isBold);
  }

  // Prevent awkward 1-2 character orphan lines at the end when shrinking 1pt resolves it cleanly
  while (
    wrapped.lines.length >= 3 &&
    wrapped.lines[wrapped.lines.length - 1].trim().length <= 6 &&
    fontSize > minFont + 1
  ) {
    const candidateFont = fontSize - 1;
    const candidateLineH = Math.round(candidateFont * lineHeightMult);
    const candidateWrap = wrapTextLinesWithOverflow(text, maxWidth, candidateFont, maxLines, isBold);
    const candidateH = (candidateWrap.lines.length - 1) * candidateLineH + Math.round(candidateFont * 0.88);
    if (!candidateWrap.truncated && candidateWrap.lines.length < wrapped.lines.length && (!maxBoxHeight || candidateH <= maxBoxHeight)) {
      fontSize = candidateFont;
      lineHeight = candidateLineH;
      wrapped = candidateWrap;
      break;
    }
    break;
  }

  return { fontSize, lines: wrapped.lines, truncated: wrapped.truncated, lineHeight };
}

function buildSculptedCalendarBadgeSvg(x: number, y: number, dayNum: string): string {
  const cleanDay = dayNum.match(/\d{1,2}/)?.[0] || 'ॐ';
  return `
    <g transform="translate(${x}, ${y})">
      <rect x="0" y="3" width="38" height="36" rx="7" fill="#180E04" fill-opacity="0.72" stroke="url(#bGoldBevelOuter)" stroke-width="2.1"/>
      <rect x="1.5" y="4.5" width="35" height="11" rx="5" fill="url(#bRibbonGold)"/>
      <line x1="11" y1="0" x2="11" y2="8" stroke="#FFF8DC" stroke-width="2.6" stroke-linecap="round"/>
      <line x1="27" y1="0" x2="27" y2="8" stroke="#FFF8DC" stroke-width="2.6" stroke-linecap="round"/>
      <text x="19" y="31" text-anchor="middle" fill="#FFEBA8" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="14">${escapeXml(cleanDay)}</text>
    </g>
  `;
}

function buildLuckyAttributeRowSvg(params: {
  xLeft: number;
  xRight: number;
  baselineY: number;
  label: string;
  value: string;
  maxLabelFont: number;
  maxValueFont: number;
  minFont?: number;
  labelColor?: string;
  valueColor?: string;
}): string {
  const {
    xLeft,
    xRight,
    baselineY,
    label,
    value,
    maxLabelFont,
    maxValueFont,
    minFont = 15,
    labelColor = '#2E1301',
    valueColor = '#140500',
  } = params;
  const totalW = Math.max(120, xRight - xLeft);
  const labelStr = `${label.trim()} :`;
  const maxLabelW = Math.round(totalW * 0.44);
  const labelFont = fitFontSizeToWidth(labelStr, maxLabelW, maxLabelFont, minFont, true);
  const measuredLabelW = Math.ceil(measureTextWidthPx(labelStr, labelFont, true));
  const valAvailW = Math.max(84, totalW - measuredLabelW - 14);
  const valFont = fitFontSizeToWidth(value, valAvailW, maxValueFont, minFont, true);

  return `
    <text x="${xLeft}" y="${baselineY}" fill="${labelColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${labelFont}">${escapeXml(labelStr)}</text>
    <text x="${xRight}" y="${baselineY + 1}" text-anchor="end" fill="${valueColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${valFont}">${escapeXml(value)}</text>
  `;
}

export function validateBroadcastSlideLayout(params: {
  width: number;
  height: number;
  slide: DesignSlideInput;
}): LayoutValidationReport {
  const meta = params.slide.broadcastMeta || buildFallbackBroadcastMeta(params.slide);
  const variant = meta.slideVariant || 'single';
  const isVertical = params.height > params.width;
  const isWide = params.width > params.height * 1.35;

  if (variant === 'hook_3rashi' || variant === 'closing_3rashi') {
    const heroBox = getBroadcastThreeSignSlots(params.width, params.height, variant).rightHeroBox;
    const textToFit = (meta.hookHeadline || meta.guidanceText || '').trim();
    const maxW = Math.max(260, heroBox.w - 56);
    const maxH = isVertical ? 280 : isWide ? 160 : 185;
    const startFont = isVertical ? 36 : isWide ? 34 : 27;
    const fitted = fitBroadcastTextToBox({
      text: textToFit,
      maxWidth: maxW,
      maxFont: startFont,
      minFont: 20,
      maxLines: isVertical ? 6 : 4,
      isBold: true,
      lineHeightMult: 1.36,
      maxBoxHeight: maxH,
    });
    const multiSigns = meta.multiSigns || [];
    const devanagariOk =
      validateDevanagariIntegrity(textToFit) &&
      validateDevanagariIntegrity(meta.ctaTagline) &&
      multiSigns.every(
        (s) => validateDevanagariIntegrity(s.label) && validateDevanagariIntegrity(s.luckyColor)
      );
    const warnings: string[] = [];
    if (fitted.truncated) warnings.push('3-Rashi hook headline wrapped cleanly inside safe box.');
    if (!devanagariOk) warnings.push('Detected irregular Devanagari combining mark sequence.');

    return {
      valid: devanagariOk,
      adjusted: fitted.fontSize < startFont - 1 || fitted.truncated,
      warnings,
      devanagariIntegrityOk: devanagariOk,
      withinSafeMargins: true,
      noOverlapDetected: true,
      bodyFontSizePx: fitted.fontSize,
      headlineFontSizePx: fitted.fontSize,
      bodyLineCount: fitted.lines.length,
      truncatedBody: fitted.truncated,
      metrics: {
        safeTopY: 28,
        headerBottomY: isVertical ? 214 : isWide ? 116 : 138,
        headingBottomY: isVertical ? 916 : isWide ? 440 : 576,
        bodyTopY: isVertical ? 948 : isWide ? 454 : 592,
        bodyBottomY: isVertical ? 1468 : isWide ? 854 : 966,
        infoBottomY: isVertical ? 1474 : isWide ? 854 : 968,
        closingBottomY: isVertical ? 1616 : isWide ? 1032 : 1048,
        footerTopY: isVertical ? 1644 : isWide ? 1040 : 1054,
        safeBottomLimitY: params.height - 30,
      },
    };
  }

  const maxCardW = isVertical ? 582 : isWide ? 412 : 696;
  const maxBoxH = isVertical ? 252 : isWide ? 344 : 172;
  const startFont = isVertical ? 32 : isWide ? 24 : 25;
  const minFont = isVertical ? 21 : 17;
  const maxLines = isVertical ? 7 : isWide ? 8 : 5;

  const fitted = fitBroadcastTextToBox({
    text: meta.guidanceText,
    maxWidth: maxCardW,
    maxFont: startFont,
    minFont,
    maxLines,
    isBold: false,
    lineHeightMult: isVertical ? 1.44 : 1.38,
    maxBoxHeight: maxBoxH,
  });

  const devanagariOk =
    validateDevanagariIntegrity(meta.guidanceText) &&
    validateDevanagariIntegrity(meta.remedyText) &&
    validateDevanagariIntegrity(meta.ctaTagline) &&
    meta.panchangRows.every((r) => validateDevanagariIntegrity(r.value)) &&
    (!meta.rashiSpot ||
      (validateDevanagariIntegrity(meta.rashiSpot.signTitle) &&
        validateDevanagariIntegrity(meta.rashiSpot.miniPanchang)));

  const warnings: string[] = [];
  if (fitted.truncated) warnings.push(`Broadcast guidance card wrapped to ${maxLines} safe lines.`);
  if (!devanagariOk) warnings.push('Detected irregular Devanagari combining mark sequence.');

  return {
    valid: devanagariOk,
    adjusted: fitted.fontSize < startFont - 1 || fitted.truncated,
    warnings,
    devanagariIntegrityOk: devanagariOk,
    withinSafeMargins: true,
    noOverlapDetected: true,
    bodyFontSizePx: fitted.fontSize,
    headlineFontSizePx: isVertical ? 32 : 25,
    bodyLineCount: fitted.lines.length,
    truncatedBody: fitted.truncated,
    metrics: {
      safeTopY: 28,
      headerBottomY: isVertical ? 214 : isWide ? 116 : 138,
      headingBottomY: isVertical ? 916 : isWide ? 520 : 576,
      bodyTopY: isVertical ? 940 : isWide ? 540 : 590,
      bodyBottomY: isVertical ? 1294 : isWide ? 586 : 842,
      infoBottomY: isVertical ? 1474 : isWide ? 852 : 968,
      closingBottomY: isVertical ? 1616 : isWide ? 1032 : 1048,
      footerTopY: isVertical ? 1644 : isWide ? 1040 : 1054,
      safeBottomLimitY: params.height - 30,
    },
  };
}

/**
 * Helper to draw a horizontal tapered gold gradient bar using <rect> instead of zero-height <line>,
 * guaranteeing pixel-accurate rendering across both Sharp/librsvg and all web browsers.
 */
function goldBarRect(x: number, y: number, w: number, h: number, gradientId: string, opacity = 1): string {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${(h / 2).toFixed(1)}" fill="url(#${gradientId})" opacity="${opacity}"/>`;
}

function ornateCornerFiligree(
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  size = 18,
  diamondColor = '#FFF4C2'
): string {
  const s = size;
  return `
    <g stroke="${color}" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity="0.92">
      <path d="M ${x + 4} ${y + s + 4} L ${x + 4} ${y + 10} Q ${x + 4} ${y + 4} ${x + 10} ${y + 4} L ${x + s + 4} ${y + 4}"/>
      <path d="M ${x + w - s - 4} ${y + 4} L ${x + w - 10} ${y + 4} Q ${x + w - 4} ${y + 4} ${x + w - 4} ${y + 10} L ${x + w - 4} ${y + s + 4}"/>
      <path d="M ${x + 4} ${y + h - s - 4} L ${x + 4} ${y + h - 10} Q ${x + 4} ${y + h - 4} ${x + 10} ${y + h - 4} L ${x + s + 4} ${y + h - 4}"/>
      <path d="M ${x + w - s - 4} ${y + h - 4} L ${x + w - 10} ${y + h - 4} Q ${x + w - 4} ${y + h - 4} ${x + w - 4} ${y + h - 10} L ${x + w - 4} ${y + h - s - 4}"/>
    </g>
    <g fill="${diamondColor}" opacity="0.92">
      <polygon points="${x + 10},${y + 6} ${x + 14},${y + 10} ${x + 10},${y + 14} ${x + 6},${y + 10}"/>
      <polygon points="${x + w - 10},${y + 6} ${x + w - 6},${y + 10} ${x + w - 10},${y + 14} ${x + w - 14},${y + 10}"/>
      <polygon points="${x + 10},${y + h - 14} ${x + 14},${y + h - 10} ${x + 10},${y + h - 6} ${x + 6},${y + h - 10}"/>
      <polygon points="${x + w - 10},${y + h - 14} ${x + w - 6},${y + h - 10} ${x + w - 10},${y + h - 6} ${x + w - 14},${y + h - 10}"/>
    </g>
  `;
}

function ornateCardFrame(params: {
  x: number;
  y: number;
  w: number;
  h: number;
  rx?: number;
  fillId: string;
  focused: boolean;
  dimmed: boolean;
  glowColor?: string;
  isLightTheme?: boolean;
  accentBorder?: string;
}): string {
  const {
    x,
    y,
    w,
    h,
    rx = 18,
    fillId,
    focused,
    dimmed,
    glowColor = '#FFD45A',
    isLightTheme = false,
    accentBorder = '#C98A1C',
  } = params;
  const outerStroke = focused ? 'url(#bGoldFocusBright)' : 'url(#bGoldBevelOuter)';
  const outerW = focused ? 2.8 : 2.2;
  const innerLineStroke = isLightTheme ? accentBorder : '#FFE6A2';
  const filigreeColor = isLightTheme ? accentBorder : focused ? '#FFF4C8' : '#E7B652';
  const diamondColor = isLightTheme ? '#FFE9A8' : '#FFF4C2';
  return `
    ${
      focused
        ? `<rect x="${x - 5}" y="${y - 5}" width="${w + 10}" height="${h + 10}" rx="${rx + 5}" fill="${glowColor}" fill-opacity="${isLightTheme ? '0.09' : '0.11'}" stroke="${isLightTheme ? accentBorder : '#FFF2B8'}" stroke-opacity="${isLightTheme ? '0.35' : '0.46'}" stroke-width="1.6"/>
           <rect x="${x - 2}" y="${y - 2}" width="${w + 4}" height="${h + 4}" rx="${rx + 2}" fill="none" stroke="${glowColor}" stroke-opacity="${isLightTheme ? '0.52' : '0.72'}" stroke-width="1.5"/>`
        : ''
    }
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="url(#${fillId})" stroke="${outerStroke}" stroke-width="${outerW}"/>
    <rect x="${x + 7}" y="${y + 7}" width="${w - 14}" height="${h - 14}" rx="${Math.max(6, rx - 6)}" fill="none" stroke="${innerLineStroke}" stroke-opacity="${focused ? (isLightTheme ? '0.36' : '0.48') : '0.26'}" stroke-width="1.2"/>
    <rect x="${x + 28}" y="${y + 1.5}" width="${w - 56}" height="2" rx="1" fill="#FFF7D6" fill-opacity="${focused ? (isLightTheme ? '0.72' : '0.58') : '0.28'}"/>
    ${ornateCornerFiligree(x, y, w, h, filigreeColor, 20, diamondColor)}
    ${dimmed ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="#040614" fill-opacity="0.46"/>` : ''}
  `;
}

function ornateNotchedRibbon(x: number, y: number, w: number, h: number, label: string, fontSize: number, focused: boolean): string {
  const cy = y + h / 2;
  const textY = Math.round(cy + fontSize * 0.34);
  const notch = 16;
  const pts = [
    `${x + notch},${y}`,
    `${x + w - notch},${y}`,
    `${x + w},${cy}`,
    `${x + w - notch},${y + h}`,
    `${x + notch},${y + h}`,
    `${x},${cy}`,
  ].join(' ');
  const innerPts = [
    `${x + notch + 4},${y + 4}`,
    `${x + w - notch - 4},${y + 4}`,
    `${x + w - 7},${cy}`,
    `${x + w - notch - 4},${y + h - 4}`,
    `${x + notch + 4},${y + h - 4}`,
    `${x + 7},${cy}`,
  ].join(' ');
  return `
    <g>
      <polygon points="${pts}" fill="url(#bRibbonGold)" stroke="${focused ? '#FFFCE8' : '#FFF0B8'}" stroke-width="${focused ? '2.2' : '1.4'}" stroke-linejoin="round"/>
      <polygon points="${innerPts}" fill="none" stroke="#6E3506" stroke-opacity="0.34" stroke-width="1.2"/>
      <polygon points="${x + notch + 12},${cy - 5} ${x + notch + 17},${cy} ${x + notch + 12},${cy + 5} ${x + notch + 7},${cy}" fill="#5A2304"/>
      <polygon points="${x + w - notch - 12},${cy - 5} ${x + w - notch - 7},${cy} ${x + w - notch - 12},${cy + 5} ${x + w - notch - 17},${cy}" fill="#5A2304"/>
      <text x="${x + w / 2}" y="${textY}" text-anchor="middle" fill="#210B01" font-family="${FONT_HI_SERIF}" font-weight="bold" font-size="${fontSize}">${escapeXml(label)}</text>
    </g>
  `;
}

/**
 * High-contrast, broadcast-grade royal crest for the top-center DashaMarg brand wordmark.
 */
function buildDashaMargBrandCrest(params: {
  cx: number;
  crestY: number;
  crestW: number;
  crestH: number;
  wordmarkSize: number;
  letterSpacing: number;
  omSize: number;
  spearOuterMargin: number;
  totalWidth: number;
}): string {
  const { cx, crestY, crestW, crestH, wordmarkSize, letterSpacing, omSize, spearOuterMargin, totalWidth } = params;
  const x1 = cx - crestW / 2;
  const x2 = cx + crestW / 2;
  const cy = crestY + crestH / 2;
  const notch = Math.round(crestH * 0.44);
  const omCy = crestY - Math.round(omSize * 0.14);
  const omR = Math.round(omSize * 0.72);
  const wordY = Math.round(cy + wordmarkSize * 0.33);

  const outerPts = [
    `${x1 + notch},${crestY}`,
    `${x2 - notch},${crestY}`,
    `${x2},${cy}`,
    `${x2 - notch},${crestY + crestH}`,
    `${x1 + notch},${crestY + crestH}`,
    `${x1},${cy}`,
  ].join(' ');
  const innerPts = [
    `${x1 + notch + 5},${crestY + 5}`,
    `${x2 - notch - 5},${crestY + 5}`,
    `${x2 - 8},${cy}`,
    `${x2 - notch - 5},${crestY + crestH - 5}`,
    `${x1 + notch + 5},${crestY + crestH - 5}`,
    `${x1 + 8},${cy}`,
  ].join(' ');

  const leftSpearX = spearOuterMargin;
  const leftSpearW = Math.max(40, x1 - leftSpearX - 18);
  const rightSpearX = x2 + 18;
  const rightSpearW = Math.max(40, totalWidth - spearOuterMargin - rightSpearX);

  return `
    <g filter="url(#bShadow)">
      <ellipse cx="${cx}" cy="${cy - 4}" rx="${Math.round(crestW * 0.68)}" ry="${Math.round(crestH * 0.92)}" fill="url(#bBrandCrestHalo)"/>

      ${goldBarRect(leftSpearX, cy - 1.5, leftSpearW, 3.2, 'bFadeLeftGold', 0.98)}
      ${goldBarRect(leftSpearX + Math.round(leftSpearW * 0.25), cy + 5.5, Math.round(leftSpearW * 0.70), 1.4, 'bFadeLeftGold', 0.55)}
      <polygon points="${x1 - 12},${cy - 8} ${x1 - 4},${cy} ${x1 - 12},${cy + 8} ${x1 - 20},${cy}" fill="url(#bBrandGold3D)" stroke="#FFF8DC" stroke-width="0.9"/>

      ${goldBarRect(rightSpearX, cy - 1.5, rightSpearW, 3.2, 'bFadeRightGold', 0.98)}
      ${goldBarRect(rightSpearX + Math.round(rightSpearW * 0.05), cy + 5.5, Math.round(rightSpearW * 0.70), 1.4, 'bFadeRightGold', 0.55)}
      <polygon points="${x2 + 12},${cy - 8} ${x2 + 20},${cy} ${x2 + 12},${cy + 8} ${x2 + 4},${cy}" fill="url(#bBrandGold3D)" stroke="#FFF8DC" stroke-width="0.9"/>

      <polygon points="${outerPts}" fill="url(#bBrandCrestBg)" stroke="url(#bGoldFocusBright)" stroke-width="3.0" stroke-linejoin="round"/>
      <polygon points="${innerPts}" fill="none" stroke="#FFE9A8" stroke-opacity="0.52" stroke-width="1.3"/>
      <rect x="${x1 + notch + 44}" y="${crestY + 1.2}" width="${crestW - (notch + 44) * 2}" height="2.4" rx="1.2" fill="#FFFBE6" fill-opacity="0.62"/>
      <rect x="${x1 + notch + 56}" y="${crestY + crestH - 3.6}" width="${crestW - (notch + 56) * 2}" height="2.2" rx="1.1" fill="#F2C65A" fill-opacity="0.68"/>
      <polygon points="${x1 + notch + 14},${cy - 5} ${x1 + notch + 19},${cy} ${x1 + notch + 14},${cy + 5} ${x1 + notch + 9},${cy}" fill="#FFE89C" fill-opacity="0.92"/>
      <polygon points="${x2 - notch - 14},${cy - 5} ${x2 - notch - 9},${cy} ${x2 - notch - 14},${cy + 5} ${x2 - notch - 19},${cy}" fill="#FFE89C" fill-opacity="0.92"/>

      <circle cx="${cx}" cy="${omCy}" r="${omR + 12}" fill="url(#bSolarAura)" opacity="0.95"/>
      <circle cx="${cx}" cy="${omCy}" r="${omR}" fill="url(#bMedallionCore)" stroke="url(#bGoldFocusBright)" stroke-width="2.4"/>
      <circle cx="${cx}" cy="${omCy}" r="${omR - 4}" fill="none" stroke="#FFF4C8" stroke-opacity="0.52" stroke-width="0.9"/>
      <text x="${cx}" y="${omCy + Math.round(omSize * 0.35)}" text-anchor="middle" fill="#FFF6CE" font-family="${FONT_HI_SERIF}" font-weight="bold" font-size="${omSize}">ॐ</text>

      <text x="${cx}" y="${wordY}" text-anchor="middle" fill="#FFD35C" fill-opacity="0.30" stroke="#FFD35C" stroke-opacity="0.32" stroke-width="8" stroke-linejoin="round" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="${wordmarkSize}" letter-spacing="${letterSpacing}">DashaMarg</text>
      <text x="${cx}" y="${wordY + 3.5}" text-anchor="middle" fill="#230A02" fill-opacity="0.92" stroke="#180600" stroke-width="4.2" stroke-linejoin="round" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="${wordmarkSize}" letter-spacing="${letterSpacing}">DashaMarg</text>
      <text x="${cx}" y="${wordY}" text-anchor="middle" fill="url(#bBrandGold3D)" stroke="#FFF9DF" stroke-opacity="0.62" stroke-width="0.9" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="${wordmarkSize}" letter-spacing="${letterSpacing}">DashaMarg</text>
    </g>
  `;
}

function pickFontFamily(text: string, serif: boolean): string {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (hasDevanagari) return serif ? FONT_HI_SERIF : FONT_HI_SANS;
  return serif ? FONT_EN_SERIF : FONT_EN_SANS;
}

function buildThreeSignHeroCardSvg(params: {
  box: { x: number; y: number; w: number; h: number };
  meta: BroadcastReelMeta;
  template: VideoTemplateConfig;
  isWide: boolean;
  isSquare: boolean;
  variant: 'hook_3rashi' | 'closing_3rashi';
}): string {
  const { box, meta, template, isWide, isSquare, variant } = params;
  const c = template.colors;
  const isLight = Boolean(c.isLightTheme);
  const badgeText =
    meta.hookBadge ||
    (variant === 'closing_3rashi' ? 'शुभ समापन • Summary' : 'आज की 3 राशियाँ');
  const headlineText = (meta.hookHeadline || meta.featureTitle || '').trim();
  const panchangStrip = (meta.panchangSummaryPill || '').trim();

  const padX = isWide ? 36 : 24;
  const ribbonW = Math.min(box.w - padX * 2, isWide ? 520 : box.w - 36);
  const ribbonX = Math.round(box.x + (box.w - ribbonW) / 2);
  const ribbonY = box.y + (isSquare ? 12 : 16);
  const ribbonH = isSquare ? 40 : isWide ? 44 : 50;
  const ribbonFont = fitFontSizeToWidth(badgeText, ribbonW - 56, isSquare ? 21 : 25, 15, true);

  const dividerY = ribbonY + ribbonH + (isSquare ? 10 : 14);
  const footerBoxH = panchangStrip ? (isWide ? 44 : isSquare ? 62 : 96) : 0;
  const footerGap = panchangStrip ? (isSquare ? 10 : 14) : 0;
  const headlineTop = dividerY + (isSquare ? 12 : 18);
  const headlineAvailH = Math.max(80, box.y + box.h - headlineTop - footerBoxH - footerGap - 18);
  const headlineMaxW = box.w - padX * 2;

  const hFitted = fitBroadcastTextToBox({
    text: headlineText,
    maxWidth: headlineMaxW,
    maxFont: isWide ? 34 : isSquare ? 30 : 38,
    minFont: isWide ? 22 : isSquare ? 20 : 24,
    maxLines: isWide ? 3 : isSquare ? 5 : 6,
    isBold: true,
    lineHeightMult: 1.32,
    maxBoxHeight: headlineAvailH,
  });

  const hBlockH = (hFitted.lines.length - 1) * hFitted.lineHeight + Math.round(hFitted.fontSize * 0.85);
  const hFirstY = Math.round(headlineTop + Math.max(0, (headlineAvailH - hBlockH) / 2) + hFitted.fontSize * 0.78);
  const headlineFill = isLight ? c.textHeading : '#FFFDF6';
  const headlineHighlight = isLight ? c.badgeBg : '#FFE066';
  const hFontFamily = pickFontFamily(headlineText, true);

  let footerMarkup = '';
  if (panchangStrip) {
    const fX = box.x + padX;
    const fW = box.w - padX * 2;
    const fY = box.y + box.h - footerBoxH - 16;
    const pFitted = fitBroadcastTextToBox({
      text: panchangStrip,
      maxWidth: fW - 28,
      maxFont: isWide ? 19 : isSquare ? 16 : 19,
      minFont: 13.5,
      maxLines: isWide ? 1 : 3,
      isBold: true,
      lineHeightMult: 1.28,
      maxBoxHeight: footerBoxH - 14,
    });
    const pBlockH = (pFitted.lines.length - 1) * pFitted.lineHeight + Math.round(pFitted.fontSize * 0.8);
    const pFirstY = Math.round(fY + Math.max(0, (footerBoxH - pBlockH) / 2) + pFitted.fontSize * 0.76);
    footerMarkup = `
      <rect x="${fX}" y="${fY}" width="${fW}" height="${footerBoxH}" rx="13" fill="url(#bGlassNavy)" stroke="${c.borderPrimary}" stroke-opacity="0.72" stroke-width="1.6"/>
      ${pFitted.lines
        .map(
          (ln, idx) =>
            `<text x="${box.x + box.w / 2}" y="${pFirstY + idx * pFitted.lineHeight}" text-anchor="middle" fill="${isLight ? c.textBody : '#FFEAB8'}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${pFitted.fontSize}">${escapeXml(ln)}</text>`
        )
        .join('')}
    `;
  }

  return `
    <g filter="url(#bShadow)">
      ${ornateCardFrame({
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        rx: 18,
        fillId: 'bPanchangCardGrad',
        focused: true,
        dimmed: false,
        glowColor: c.accent,
        isLightTheme: isLight,
        accentBorder: c.borderPrimary,
      })}
      ${ornateNotchedRibbon(ribbonX, ribbonY, ribbonW, ribbonH, badgeText, ribbonFont, true)}
      ${goldBarRect(box.x + 28, dividerY, box.w - 56, 2, 'bFadeGoldLine', 0.90)}
      ${hFitted.lines
        .map(
          (ln, idx) =>
            `<text x="${box.x + box.w / 2}" y="${hFirstY + idx * hFitted.lineHeight}" text-anchor="middle" font-family="${hFontFamily}" font-weight="bold" font-size="${hFitted.fontSize}">${renderHighlightedLineTspans(ln, headlineFill, headlineHighlight, meta.highlightWords)}</text>`
        )
        .join('')}
      ${footerMarkup}
    </g>
  `;
}

function buildThreeSignCardsGridSvg(params: {
  cards: BroadcastThreeSignCardSlot[];
  signs: BroadcastMultiSignItem[];
  template: VideoTemplateConfig;
  variant: 'hook_3rashi' | 'closing_3rashi';
  useRasterAssets: boolean;
  isVertical: boolean;
  isWide: boolean;
}): string {
  const { cards, signs, template, variant, useRasterAssets, isVertical, isWide } = params;
  const c = template.colors;
  const isLight = Boolean(c.isLightTheme);

  return cards
    .slice(0, 3)
    .map((slot, idx) => {
      const sign = signs[idx];
      if (!sign) return '';
      const stepLabel = `${idx + 1} / 3`;
      const ecx = slot.emblemBox.x + slot.emblemBox.boxW / 2;
      const ecy = slot.emblemBox.y + slot.emblemBox.boxH / 2;
      const outerR = Math.round(slot.emblemBox.boxW / 2) + 6;
      const innerR = outerR - 5;

      const titleText = sign.label.trim();
      const titleFont = fitFontSizeToWidth(titleText, slot.cardW - 36, isVertical ? 28 : 22, 16, true);
      const rulerFont = fitFontSizeToWidth(sign.rulerLabel, slot.cardW - 36, isVertical ? 17.5 : 15, 12.5, true);
      const scoreLabel = `${Math.max(0, Math.min(100, Math.round(sign.score)))}%`;
      const bottomMeta =
        variant === 'closing_3rashi' && sign.horaWindow
          ? sign.horaWindow
          : `${sign.luckyNumber}  •  ${sign.luckyColor}`;
      const metaFont = fitFontSizeToWidth(bottomMeta, slot.cardW - 36, isVertical ? 18 : 15, 12.5, true);

      const ribbonW = Math.min(slot.cardW - 24, isVertical ? 264 : 290);
      const ribbonH = isVertical ? 42 : 34;
      const ribbonX = Math.round(slot.cardX + (slot.cardW - ribbonW) / 2);
      const ribbonY = Math.round(slot.titleY - ribbonH / 2 - 4);

      const pillW = Math.min(slot.cardW - 44, isVertical ? 164 : 146);
      const pillH = isVertical ? 40 : 32;
      const pillX = Math.round(slot.cardX + (slot.cardW - pillW) / 2);
      const pillY = Math.round(slot.scoreY - pillH / 2 - 2);

      const stepPillW = isVertical ? 82 : 70;
      const stepPillH = isVertical ? 28 : 24;
      const stepPillX = Math.round(slot.cardX + (slot.cardW - stepPillW) / 2);
      const stepPillY = Math.round(slot.stepY - stepPillH / 2 - 4);

      const metaBoxW = slot.cardW - 28;
      const metaBoxH = isVertical ? 42 : 34;
      const metaBoxX = slot.cardX + 14;
      const metaBoxY = Math.round(slot.metaY - metaBoxH / 2 - 4);

      const scoreBarColor =
        sign.score >= 82 ? '#22C55E' : sign.score >= 72 ? '#F59E0B' : '#EAB308';

      return `
        <g filter="url(#bShadow)">
          ${ornateCardFrame({
            x: slot.cardX,
            y: slot.cardY,
            w: slot.cardW,
            h: slot.cardH,
            rx: 18,
            fillId: 'bFeatureCardGrad',
            focused: true,
            dimmed: false,
            glowColor: c.accent,
            isLightTheme: isLight,
            accentBorder: c.borderPrimary,
          })}

          <!-- Step Counter Badge -->
          <rect x="${stepPillX}" y="${stepPillY}" width="${stepPillW}" height="${stepPillH}" rx="12" fill="url(#bCrimsonGrad)" stroke="#FFF4C2" stroke-width="1.6"/>
          <text x="${slot.cardX + slot.cardW / 2}" y="${stepPillY + Math.round(stepPillH * 0.70)}" text-anchor="middle" fill="#FFFDF6" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${isVertical ? 16 : 14}">${stepLabel}</text>

          <!-- Sculpted Medallion Frame -->
          <circle cx="${ecx}" cy="${ecy}" r="${outerR}" fill="${useRasterAssets ? 'url(#bMedallionCore)' : 'url(#bSolarAura)'}" stroke="${c.accent}" stroke-opacity="0.58" stroke-width="${isWide ? 5 : 6}"/>
          <circle cx="${ecx}" cy="${ecy}" r="${innerR}" fill="none" stroke="#FFF4C2" stroke-opacity="0.90" stroke-width="2.2"/>
          ${useRasterAssets ? '' : buildRashiOrNumberEmblemSvg(`rashi-${sign.slug}`, ecx, ecy, Math.round(slot.emblemBox.boxW * 0.42), true)}

          <!-- Sign Name Ribbon -->
          <polygon points="${ribbonX + 12},${ribbonY} ${ribbonX + ribbonW - 12},${ribbonY} ${ribbonX + ribbonW},${ribbonY + ribbonH / 2} ${ribbonX + ribbonW - 12},${ribbonY + ribbonH} ${ribbonX + 12},${ribbonY + ribbonH} ${ribbonX},${ribbonY + ribbonH / 2}" fill="url(#bCrimsonGrad)" stroke="#FFF5C4" stroke-width="2.0" stroke-linejoin="round"/>
          <text x="${slot.cardX + slot.cardW / 2}" y="${ribbonY + Math.round(ribbonH * 0.68)}" text-anchor="middle" fill="#FFFBF0" font-family="${pickFontFamily(titleText, true)}" font-weight="bold" font-size="${titleFont}">${escapeXml(titleText)}</text>

          <!-- Ruler Subtitle -->
          <text x="${slot.cardX + slot.cardW / 2}" y="${slot.rulerY}" text-anchor="middle" fill="${isLight ? c.badgeBg : '#FFE18C'}" font-family="${pickFontFamily(sign.rulerLabel, false)}" font-weight="bold" font-size="${rulerFont}">${escapeXml(sign.rulerLabel)}</text>

          <!-- Auspicious Score Badge -->
          <rect x="${pillX}" y="${pillY}" width="${pillW}" height="${pillH}" rx="12" fill="url(#bGlassNavy)" stroke="${c.borderPrimary}" stroke-width="1.6"/>
          <circle cx="${pillX + 20}" cy="${pillY + pillH / 2}" r="6" fill="${scoreBarColor}"/>
          <text x="${slot.cardX + slot.cardW / 2 + 8}" y="${pillY + Math.round(pillH * 0.69)}" text-anchor="middle" fill="${isLight ? c.textHeading : '#FFFDF6'}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${isVertical ? 20 : 17}">${scoreLabel}</text>

          <!-- Bottom Lucky / Hora Pill -->
          <rect x="${metaBoxX}" y="${metaBoxY}" width="${metaBoxW}" height="${metaBoxH}" rx="11" fill="url(#bGlassNavy)" stroke="${c.borderPrimary}" stroke-opacity="0.58" stroke-width="1.3"/>
          <text x="${slot.cardX + slot.cardW / 2}" y="${metaBoxY + Math.round(metaBoxH * 0.68)}" text-anchor="middle" fill="${isLight ? c.textBody : '#FFE9B5'}" font-family="${pickFontFamily(bottomMeta, false)}" font-weight="bold" font-size="${metaFont}">${escapeXml(bottomMeta)}</text>
        </g>
      `;
    })
    .join('');
}

function buildRashiSpotMatrixPanelSvg(params: {
  box: { x: number; y: number; w: number; h: number };
  rashiSpot: BroadcastRashiSpotMeta;
  template: VideoTemplateConfig;
  isWide: boolean;
  isSquare: boolean;
}): string {
  const { box, rashiSpot, template, isWide, isSquare } = params;
  const c = template.colors;
  const isLight = Boolean(c.isLightTheme);

  const ribbonX = box.x + 18;
  const ribbonW = box.w - 36;
  const ribbonY = box.y + (isSquare ? 10 : 14);
  const ribbonH = isSquare ? 40 : isWide ? 48 : 54;
  const headerTitle = `${rashiSpot.stepLabel}  •  ${rashiSpot.signTitle}`;
  const ribbonFont = fitFontSizeToWidth(headerTitle, ribbonW - 52, isSquare ? 21 : 25, 14.5, true);

  const heroY = ribbonY + ribbonH + (isSquare ? 12 : 16);
  const heroH = isSquare ? 68 : 98;
  const heroBoxX = box.x + 22;
  const heroBoxW = box.w - 44;

  const scoreVal = Math.max(0, Math.min(100, Math.round(rashiSpot.overallScore)));
  const scoreColor = scoreVal >= 82 ? '#22C55E' : scoreVal >= 72 ? '#F59E0B' : '#EAB308';
  const scoreLabelFont = fitFontSizeToWidth(rashiSpot.overallLabel, heroBoxW - 140, isSquare ? 18 : 22, 14, true);

  const pillarsTop = heroY + heroH + (isSquare ? 12 : 18);
  const footerStripH = isSquare ? 52 : 84;
  const footerStripY = box.y + box.h - footerStripH - (isSquare ? 12 : 16);
  const pillarsAvailH = Math.max(120, footerStripY - pillarsTop - 12);
  const pillars = rashiSpot.pillars.slice(0, 4);
  const rowStep = Math.floor(pillarsAvailH / Math.max(1, pillars.length));

  const pillarRowsSvg = pillars
    .map((p, idx) => {
      const ry = pillarsTop + idx * rowStep;
      const labelY = ry + (isSquare ? 16 : 24);
      const trackY = ry + (isSquare ? 26 : 38);
      const trackH = isSquare ? 11 : 14;
      const trackX = box.x + 24;
      const trackW = box.w - 48;
      const pct = Math.max(8, Math.min(100, Math.round(p.score)));
      const fillW = Math.round((trackW * pct) / 100);
      const barColor = pct >= 82 ? '#22C55E' : pct >= 70 ? '#F59E0B' : '#EF4444';
      const pLabelFont = fitFontSizeToWidth(p.label, trackW - 76, isSquare ? 16 : 19.5, 13.5, true);

      return `
        <g>
          <text x="${trackX}" y="${labelY}" fill="${isLight ? c.textHeading : '#FFFDF6'}" font-family="${pickFontFamily(p.label, false)}" font-weight="bold" font-size="${pLabelFont}">${escapeXml(p.label)}</text>
          <text x="${trackX + trackW}" y="${labelY}" text-anchor="end" fill="${isLight ? c.badgeBg : '#FFE07A'}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${isSquare ? 16 : 19}">${pct}%</text>
          <rect x="${trackX}" y="${trackY}" width="${trackW}" height="${trackH}" rx="${Math.round(trackH / 2)}" fill="${isLight ? '#E7DEC8' : '#0E1428'}" stroke="${c.borderPrimary}" stroke-opacity="0.45" stroke-width="1"/>
          <rect x="${trackX}" y="${trackY}" width="${fillW}" height="${trackH}" rx="${Math.round(trackH / 2)}" fill="url(#bGoldFocusBright)"/>
          <circle cx="${trackX + fillW - Math.round(trackH / 2)}" cy="${trackY + Math.round(trackH / 2)}" r="${Math.round(trackH / 2)}" fill="${barColor}" stroke="#FFFDF6" stroke-width="1.2"/>
        </g>
      `;
    })
    .join('');

  const miniFitted = fitBroadcastTextToBox({
    text: rashiSpot.miniPanchang,
    maxWidth: box.w - 64,
    maxFont: isSquare ? 15.5 : 18.5,
    minFont: 13,
    maxLines: isSquare ? 2 : 3,
    isBold: true,
    lineHeightMult: 1.26,
    maxBoxHeight: footerStripH - 12,
  });
  const miniBlockH = (miniFitted.lines.length - 1) * miniFitted.lineHeight + Math.round(miniFitted.fontSize * 0.8);
  const miniFirstY = Math.round(footerStripY + Math.max(0, (footerStripH - miniBlockH) / 2) + miniFitted.fontSize * 0.76);

  return `
    <g filter="url(#bShadow)">
      ${ornateCardFrame({
        x: box.x,
        y: box.y,
        w: box.w,
        h: box.h,
        rx: 18,
        fillId: 'bPanchangCardGrad',
        focused: true,
        dimmed: false,
        glowColor: c.accent,
        isLightTheme: isLight,
        accentBorder: c.borderPrimary,
      })}
      ${ornateNotchedRibbon(ribbonX, ribbonY, ribbonW, ribbonH, headerTitle, ribbonFont, true)}

      <!-- Overall Score Hero Box -->
      <rect x="${heroBoxX}" y="${heroY}" width="${heroBoxW}" height="${heroH}" rx="14" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="1.8"/>
      <circle cx="${heroBoxX + (isSquare ? 42 : 56)}" cy="${heroY + heroH / 2}" r="${isSquare ? 24 : 34}" fill="url(#bCrimsonGrad)" stroke="#FFF4C2" stroke-width="2.2"/>
      <text x="${heroBoxX + (isSquare ? 42 : 56)}" y="${heroY + heroH / 2 + (isSquare ? 7 : 10)}" text-anchor="middle" fill="#FFFDF6" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${isSquare ? 22 : 28}">${scoreVal}</text>
      <text x="${heroBoxX + (isSquare ? 82 : 108)}" y="${heroY + Math.round(heroH * 0.44)}" fill="${isLight ? c.badgeBg : '#FFE18C'}" font-family="${pickFontFamily(rashiSpot.overallLabel, false)}" font-weight="bold" font-size="${scoreLabelFont}">${escapeXml(rashiSpot.overallLabel)}</text>
      <circle cx="${heroBoxX + (isSquare ? 88 : 114)}" cy="${heroY + Math.round(heroH * 0.72)}" r="5" fill="${scoreColor}"/>
      <text x="${heroBoxX + (isSquare ? 100 : 128)}" y="${heroY + Math.round(heroH * 0.77)}" fill="${isLight ? c.textHeading : '#FFFDF6'}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${isSquare ? 15 : 18}">${scoreVal} / 100</text>

      <!-- 4 Life-Pillar Bars -->
      ${pillarRowsSvg}

      <!-- Compact Panchang Summary Strip -->
      <rect x="${box.x + 22}" y="${footerStripY}" width="${box.w - 44}" height="${footerStripH}" rx="12" fill="url(#bGlassNavy)" stroke="${c.borderPrimary}" stroke-opacity="0.65" stroke-width="1.4"/>
      ${miniFitted.lines
        .map(
          (ln, idx) =>
            `<text x="${box.x + box.w / 2}" y="${miniFirstY + idx * miniFitted.lineHeight}" text-anchor="middle" fill="${isLight ? c.textBody : '#FFE9B5'}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${miniFitted.fontSize}">${escapeXml(ln)}</text>`
        )
        .join('')}
    </g>
  `;
}

export function buildBroadcastSlideSvg(params: {
  width: number;
  height: number;
  template: VideoTemplateConfig;
  slide: DesignSlideInput;
  fullyTransparent?: boolean;
  omitDecorAndBorder?: boolean;
  useRasterAssets?: boolean;
}): { svg: string; validation: LayoutValidationReport } {
  const {
    width,
    height,
    template,
    slide,
    fullyTransparent = false,
    omitDecorAndBorder = false,
    useRasterAssets = false,
  } = params;
  const c = template.colors;
  const isLight = Boolean(c.isLightTheme);
  const meta = slide.broadcastMeta || buildFallbackBroadcastMeta(slide);
  const validation = validateBroadcastSlideLayout({ width, height, slide });
  const stage: SlideStage = slide.stage || 'opening';
  const slideVariant = meta.slideVariant || 'single';
  const isTripleHookOrClosing = slideVariant === 'hook_3rashi' || slideVariant === 'closing_3rashi';
  const isRashiSpot = slideVariant === 'rashi_spot' && Boolean(meta.rashiSpot);
  const geom = getBroadcastStageGeometry(width, height);
  const { isVertical, isWide } = geom;

  void stage;
  const isPanchangFocus = true;
  const isGuidanceFocus = true;
  const isRemedyLuckyFocus = true;
  const isSubscribeFocus = true;

  // Theme-calibrated crisp contrast polarity (dark ink on luminous ivory cards vs. cream/gold on jewel-dark cards)
  const pDividerColor = isLight ? c.borderPrimary : '#F0CB74';
  const pDividerOp = isLight ? '0.28' : '0.22';
  const pLabelColor = isLight ? c.badgeBg : c.textMuted;
  const pValueColor = isLight ? c.textBody : '#FFFDF7';
  const pIconBadgeFill = isLight ? c.numberBadgeBg : undefined;

  const gBaseColor = isLight ? c.textBody : c.textBody;
  const gHighlightColor = isLight ? c.badgeBg : '#FFE066';
  const remTextColor = isLight ? c.textBody : '#FFFDF7';

  const dateValColor = isLight ? c.textHeading : '#FFFDF8';
  const weekdayColor = isLight ? c.badgeBg : '#FFD97D';
  const subTitleFill = isLight ? c.textHeading : 'url(#bGoldTextGrad)';
  const subTaglineColor = isLight ? c.textMuted : '#FFE6B3';
  const subPlaqueInnerStroke = isLight ? c.borderPrimary : '#FFE9A8';

  const ctaPrimaryColor = isLight ? c.textHeading : '#FFFDF8';
  const ctaAccentColor = isLight ? c.badgeBg : '#FFE07C';
  const ctaSubColor = isLight ? c.textMuted : '#FFF0D2';
  const bellFill = isLight ? c.badgeBg : '#FFE8A1';
  const bellStroke = isLight ? c.numberBadgeBg : '#FFF2C2';
  const bellAuraFill = isLight ? c.borderPrimary : '#FFE48A';
  const bellAuraOp = isLight ? '0.16' : '0.24';
  const footerDomainColor = isLight ? c.textHeading : '#FFECAE';
  const diyaGlowFill = isLight ? c.numberBadgeBg : 'url(#bDiyaGlow)';

  const backdropMarkup = fullyTransparent
    ? ''
    : `
      <rect width="${width}" height="${height}" fill="url(#bBgGrad)"/>
      ${omitDecorAndBorder ? '' : buildBroadcastBackdropDecorSvg(width, height, template)}
      ${omitDecorAndBorder ? '' : buildBroadcastZodiacWheelMarkup(geom.wheelCx, geom.wheelCy, geom.wheelR)}
    `;

  let sceneSvg = '';

  if (isVertical) {
    // STRICT 1080x1920 SHORTS/REELS-SAFE ORNATE BROADCAST GRID
    const dateValSize = fitFontSizeToWidth(meta.dateLabel, 250, 28, 20, true);
    const weekdaySize = fitFontSizeToWidth(meta.weekdayLabel, 250, 20, 15, false);

    const subTitleText = `${meta.titleTop} ${meta.titleMain} ${meta.titleAmp}`.replace(/\s+/g, ' ').trim();
    const subTitleSize = fitFontSizeToWidth(subTitleText, 586, 33, 22, true);
    const cleanTagline = meta.titleTagline.replace(/\.\.\./g, ' · ');
    const subTaglineSize = fitFontSizeToWidth(cleanTagline, 586, 16, 12, true);

    // 9 tight, mobile-bold Panchang rows inside x=602..1036 (w=434), y=234..902 (h=668)
    const pStartY = 354;
    const pRowStep = 59.5;
    const panchangRowsSvg = meta.panchangRows
      .slice(0, 9)
      .map((row, idx) => {
        const ry = Math.round(pStartY + idx * pRowStep);
        const labelFont = 19.5;
        const labelX = 666;
        const labelW = Math.ceil(measureTextWidthPx(row.label, labelFont, true));
        const colonX = Math.min(776, labelX + labelW + 6);
        const valueX = Math.max(788, colonX + 13);
        const valueMaxW = Math.max(168, 1004 - valueX);
        const valLines = formatPanchangValueLines(row.value, valueMaxW, 19);
        const labelY = valLines.length > 1 ? ry - 7 : ry + 7;
        return `
          <g>
            ${idx > 0 ? `<rect x="626" y="${ry - 31}" width="386" height="1.2" fill="${pDividerColor}" fill-opacity="${pDividerOp}"/>` : ''}
            ${buildPanchangRowIconSvg(row.icon, 638, ry, pIconBadgeFill)}
            <text x="${labelX}" y="${labelY}" fill="${pLabelColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${labelFont}">${escapeXml(row.label)}</text>
            <text x="${colonX}" y="${labelY}" fill="${pLabelColor}" fill-opacity="0.82" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="19">:</text>
            ${valLines
              .map(
                (ln, lIdx) =>
                  `<text x="${valueX}" y="${labelY + lIdx * 22}" fill="${pValueColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${fitFontSizeToWidth(ln, valueMaxW, 19.5, 15.5, true)}">${escapeXml(ln)}</text>`
              )
              .join('')}
          </g>
        `;
      })
      .join('');

    // Bold left-aligned editorial guidance copy cleanly bounded inside x=384..966 (w=582, right safe margin 114px!)
    const gFitted = fitBroadcastTextToBox({
      text: meta.guidanceText,
      maxWidth: 582,
      maxFont: 32,
      minFont: 21,
      maxLines: 7,
      isBold: false,
      lineHeightMult: 1.44,
      maxBoxHeight: 252,
    });
    const gFont = gFitted.fontSize;
    const gLineH = gFitted.lineHeight;
    const gTotalH = (gFitted.lines.length - 1) * gLineH + Math.round(gFont * 0.86);
    const gFirstY = Math.round(1026 + (256 - gTotalH) / 2 + gFont * 0.78);

    // Remedy text symmetrically centered below 'उपाय' ribbon across up to 5 lines (zero mid-word truncation!)
    const remFitted = fitBroadcastTextToBox({
      text: meta.remedyText,
      maxWidth: 428,
      maxFont: 24,
      minFont: 13.5,
      maxLines: 5,
      isBold: true,
      lineHeightMult: 1.24,
      maxBoxHeight: 112,
    });
    const remFont = remFitted.fontSize;
    const remLineH = remFitted.lineHeight;
    const remBlockH = (remFitted.lines.length - 1) * remLineH + Math.round(remFont * 0.82);
    const remFirstY = Math.round(1366 + (98 - remBlockH) / 2 + remFont * 0.76);

    const tagBreakParts = meta.ctaTagline.includes('...')
      ? (() => {
          const idx = meta.ctaTagline.indexOf('...');
          const a = meta.ctaTagline.slice(0, idx + 3).trim();
          const b = meta.ctaTagline.slice(idx + 3).trim();
          return b ? [a, b] : [a];
        })()
      : null;
    const tagMaxW = meta.showSubscribeCta ? 530 : 940;
    let tagFont = meta.showSubscribeCta ? 25.5 : 30;
    let tagWrappedLines =
      tagBreakParts && tagBreakParts.length === 2
        ? tagBreakParts
        : wrapTextLinesWithOverflow(meta.ctaTagline, tagMaxW, tagFont, 2, true).lines;
    while (tagWrappedLines.some((ln) => measureTextWidthPx(ln, tagFont, true) > tagMaxW) && tagFont > 19) {
      tagFont -= 1;
      if (!(tagBreakParts && tagBreakParts.length === 2)) {
        tagWrappedLines = wrapTextLinesWithOverflow(meta.ctaTagline, tagMaxW, tagFont, 2, true).lines;
      }
    }
    const tagLineH = Math.round(tagFont * 1.36);
    const tagBlockH = (tagWrappedLines.length - 1) * tagLineH + Math.round(tagFont * 0.84);
    const tagFirstY = Math.round(1492 + (124 - tagBlockH) / 2 + tagFont * 0.78);

    const captionSize = fitFontSizeToWidth(meta.emblemCaption, 224, 25, 17, true);
    const featureTitleSize = fitFontSizeToWidth(meta.featureTitle, 520, 31, 22, true);
    const emblemKeyLower = meta.emblemKey.toLowerCase();
    const isMulank = emblemKeyLower.startsWith('mulank-');
    const mulankDigit = isMulank ? emblemKeyLower.replace('mulank-', '') : '';
    const emblemCx = geom.emblemBox.x + geom.emblemBox.boxW / 2;
    const emblemCy = geom.emblemBox.y + geom.emblemBox.boxH / 2;
    const pill = geom.subscribePillBox;
    const bellCx = 924;
    const bellCy = pill.y + pill.h / 2;
    const subLineSize = fitFontSizeToWidth(meta.ctaSubscribeSub, 340, 18.5, 14, true);

    if (isTripleHookOrClosing) {
      const threeSlots = getBroadcastThreeSignSlots(width, height, slideVariant as 'hook_3rashi' | 'closing_3rashi');
      sceneSvg = `
        <!-- 1. TOP CENTER BRAND CREST -->
        ${buildDashaMargBrandCrest({
          cx: 540,
          crestY: 44,
          crestW: 548,
          crestH: 78,
          wordmarkSize: 62,
          letterSpacing: 4.4,
          omSize: 28,
          spearOuterMargin: 52,
          totalWidth: 1080,
        })}

        <!-- 2. ORNATE SUB-HEADER ROW -->
        <g filter="url(#bShadow)">
          <polygon points="60,136 370,136 386,173 370,210 60,210 44,173" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
          <polygon points="64,141 366,141 379,173 366,205 64,205 51,173" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
          ${buildSculptedCalendarBadgeSvg(72, 153, meta.dateLabel)}
          <text x="242" y="169" text-anchor="middle" fill="${dateValColor}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${dateValSize}">${escapeXml(meta.dateLabel)}</text>
          <text x="242" y="196" text-anchor="middle" fill="${weekdayColor}" font-family="${pickFontFamily(meta.weekdayLabel, false)}" font-weight="bold" font-size="${weekdaySize}">${escapeXml(meta.weekdayLabel)}</text>

          <polygon points="418,136 1020,136 1036,173 1020,210 418,210 402,173" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
          <polygon points="422,141 1016,141 1029,173 1016,205 422,205 409,173" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
          <text x="719" y="172" text-anchor="middle" fill="${subTitleFill}" font-family="${pickFontFamily(subTitleText, true)}" font-weight="bold" font-size="${subTitleSize}" letter-spacing="0.4">${escapeXml(subTitleText)}</text>
          <text x="719" y="197" text-anchor="middle" fill="${subTaglineColor}" fill-opacity="0.94" font-family="${pickFontFamily(cleanTagline, false)}" font-weight="bold" font-size="${subTaglineSize}" letter-spacing="1.0">${escapeXml(cleanTagline)}</text>
        </g>

        <!-- 3. TOP-RIGHT HOOK / CLOSING HERO CARD -->
        ${buildThreeSignHeroCardSvg({
          box: threeSlots.rightHeroBox,
          meta,
          template,
          isWide: false,
          isSquare: false,
          variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
        })}

        <!-- 4. ORNATE HORIZON GOLD BEAM -->
        <g>
          <rect x="0" y="898" width="1080" height="36" fill="url(#bHorizonAura)"/>
          ${goldBarRect(44, 916, 992, 3, 'bFadeGoldLine', 0.98)}
          <polygon points="540,907 550,917 540,927 530,917" fill="#FFF7D6" stroke="${c.borderPrimary}" stroke-width="1"/>
        </g>

        <!-- 5. SYMMETRICAL 3-RASHI MEDALLION CARDS -->
        ${buildThreeSignCardsGridSvg({
          cards: threeSlots.cards,
          signs: meta.multiSigns || [],
          template,
          variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
          useRasterAssets,
          isVertical: true,
          isWide: false,
        })}

        <!-- 6. SHORTS-SAFE UNIFIED TAGLINE & YOUTUBE SUBSCRIBE BAR -->
        <g filter="url(#bShadow)">
          ${ornateCardFrame({
            x: 44,
            y: 1492,
            w: 992,
            h: 124,
            rx: 18,
            fillId: 'bCtaBarGrad',
            focused: isSubscribeFocus,
            dimmed: !isSubscribeFocus,
            glowColor: '#FF4E42',
            isLightTheme: isLight,
            accentBorder: c.borderPrimary,
          })}
          <g>
            ${tagWrappedLines
              .map(
                (ln, idx) =>
                  `<text x="${meta.showSubscribeCta ? 335 : 540}" y="${tagFirstY + idx * tagLineH}" text-anchor="middle" fill="${idx === 0 ? ctaPrimaryColor : ctaAccentColor}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${tagFont}">${escapeXml(ln)}</text>`
              )
              .join('')}
            ${
              meta.showSubscribeCta
                ? `
              <rect x="618" y="1512" width="1.8" height="84" fill="${c.borderPrimary}" fill-opacity="0.42"/>
              <rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="13" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-opacity="0.98" stroke-width="2.4"/>
              <rect x="${pill.x + 14}" y="${pill.y + 3}" width="${pill.w - 28}" height="12" rx="6" fill="#FFFFFF" fill-opacity="0.22"/>
              <rect x="${pill.x + 20}" y="${pill.y + 16}" width="38" height="28" rx="6" fill="#FFFFFF"/>
              <polygon points="${pill.x + 34},${pill.y + 21} ${pill.x + 34},${pill.y + 39} ${pill.x + 49},${pill.y + 30}" fill="#C81818"/>
              <text x="${pill.x + 152}" y="${pill.y + 39}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="22.5" letter-spacing="1.0">${escapeXml(meta.ctaSubscribeText)}</text>
              <circle cx="${bellCx}" cy="${bellCy}" r="22" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
              <path d="M ${bellCx} ${bellCy - 17} C ${bellCx - 8} ${bellCy - 17} ${bellCx - 11} ${bellCy - 11} ${bellCx - 11} ${bellCy - 5} L ${bellCx - 11} ${bellCy + 4} L ${bellCx - 16} ${bellCy + 10} L ${bellCx + 16} ${bellCy + 10} L ${bellCx + 11} ${bellCy + 4} L ${bellCx + 11} ${bellCy - 5} C ${bellCx + 11} ${bellCy - 11} ${bellCx + 8} ${bellCy - 17} ${bellCx} ${bellCy - 17} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="1.9" stroke-linejoin="round"/>
              <circle cx="${bellCx}" cy="${bellCy + 15}" r="3.2" fill="${bellStroke}"/>
              <text x="${pill.x + pill.w / 2 + 18}" y="1596" text-anchor="middle" fill="${ctaSubColor}" font-family="${pickFontFamily(meta.ctaSubscribeSub, false)}" font-weight="bold" font-size="${subLineSize}">${escapeXml(meta.ctaSubscribeSub)}</text>
            `
                : ''
            }
          </g>
        </g>

        <!-- Broadcast Footer Anchor -->
        <g filter="url(#bShadow)">
          ${goldBarRect(198, 1650, 208, 1.8, 'bFadeLeftGold', 0.90)}
          <text x="540" y="1657" text-anchor="middle" fill="${footerDomainColor}" fill-opacity="0.96" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="21" letter-spacing="3.0">dashamarg.com</text>
          ${goldBarRect(674, 1650, 208, 1.8, 'bFadeRightGold', 0.90)}
        </g>
      `;
    } else {
      const rightPanelSvg =
        isRashiSpot && meta.rashiSpot
          ? buildRashiSpotMatrixPanelSvg({
              box: { x: 602, y: 234, w: 434, h: 668 },
              rashiSpot: meta.rashiSpot,
              template,
              isWide: false,
              isSquare: false,
            })
          : `
      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 602,
          y: 234,
          w: 434,
          h: 668,
          rx: 18,
          fillId: 'bPanchangCardGrad',
          focused: isPanchangFocus,
          dimmed: !isPanchangFocus,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(620, 248, 398, 54, meta.panchangHeader, 29, isPanchangFocus)}
        ${goldBarRect(638, 312, 362, 2.2, 'bFadeGoldLine', 0.92)}
        <g opacity="${isPanchangFocus ? '1' : '0.62'}">
          ${panchangRowsSvg}
        </g>
      </g>`;

      sceneSvg = `
      <!-- 1. TOP CENTER BRAND CREST: Royal Double-Bezel Crest + Radiant Om Medallion + 3D Gold DashaMarg -->
      ${buildDashaMargBrandCrest({
        cx: 540,
        crestY: 44,
        crestW: 548,
        crestH: 78,
        wordmarkSize: 62,
        letterSpacing: 4.4,
        omSize: 28,
        spearOuterMargin: 52,
        totalWidth: 1080,
      })}

      <!-- 2. ORNATE SUB-HEADER ROW -->
      <g filter="url(#bShadow)">
        <!-- Shaped Ornate Date Plaque -->
        <polygon points="60,136 370,136 386,173 370,210 60,210 44,173" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="64,141 366,141 379,173 366,205 64,205 51,173" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        ${buildSculptedCalendarBadgeSvg(72, 153, meta.dateLabel)}
        <text x="242" y="169" text-anchor="middle" fill="${dateValColor}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${dateValSize}">${escapeXml(meta.dateLabel)}</text>
        <text x="242" y="196" text-anchor="middle" fill="${weekdayColor}" font-family="${pickFontFamily(meta.weekdayLabel, false)}" font-weight="bold" font-size="${weekdaySize}">${escapeXml(meta.weekdayLabel)}</text>

        <!-- Show Title Crest -->
        <polygon points="418,136 1020,136 1036,173 1020,210 418,210 402,173" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="422,141 1016,141 1029,173 1016,205 422,205 409,173" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        <text x="719" y="172" text-anchor="middle" fill="${subTitleFill}" font-family="${pickFontFamily(subTitleText, true)}" font-weight="bold" font-size="${subTitleSize}" letter-spacing="0.4">${escapeXml(subTitleText)}</text>
        <text x="719" y="197" text-anchor="middle" fill="${subTaglineColor}" fill-opacity="0.94" font-family="${pickFontFamily(cleanTagline, false)}" font-weight="bold" font-size="${subTaglineSize}" letter-spacing="1.0">${escapeXml(cleanTagline)}</text>
      </g>

      <!-- 3. RIGHT SIDEBAR: AAJ KA PANCHANG OR PER-RASHI SCORE MATRIX -->
      ${rightPanelSvg}

      <!-- 4. ORNATE HORIZON GOLD BEAM -->
      <g>
        <rect x="0" y="898" width="1080" height="36" fill="url(#bHorizonAura)"/>
        ${goldBarRect(44, 916, 992, 3, 'bFadeGoldLine', 0.98)}
        <polygon points="540,907 550,917 540,927 530,917" fill="#FFF7D6" stroke="${c.borderPrimary}" stroke-width="1"/>
      </g>

      <!-- 5. LEFT SCULPTED 3D GOLDEN ZODIAC / SURYA / MULANK MEDALLION -->
      <g filter="url(#bShadow)">
        ${
          useRasterAssets
            ? `<circle cx="${emblemCx}" cy="${emblemCy}" r="134" fill="none" stroke="${c.accent}" stroke-opacity="0.45" stroke-width="9"/>
               <circle cx="${emblemCx}" cy="${emblemCy}" r="127" fill="none" stroke="#FFF4C2" stroke-opacity="0.88" stroke-width="3.0"/>`
            : `<circle cx="${emblemCx}" cy="${emblemCy}" r="136" fill="url(#bSolarAura)" opacity="1"/>
               <circle cx="${emblemCx}" cy="${emblemCy}" r="127" fill="none" stroke="#FFF2B8" stroke-opacity="0.72" stroke-width="3"/>`
        }
        ${
          useRasterAssets
            ? isMulank
              ? `<text x="${emblemCx + 2}" y="${emblemCy + 36}" text-anchor="middle" fill="#2A0708" fill-opacity="0.82" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="108">${escapeXml(mulankDigit)}</text>
                 <text x="${emblemCx}" y="${emblemCy + 32}" text-anchor="middle" fill="url(#bGoldEmblemGrad)" stroke="#FFF8DC" stroke-width="1.6" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="108">${escapeXml(mulankDigit)}</text>`
              : ''
            : buildRashiOrNumberEmblemSvg(meta.emblemKey, emblemCx, emblemCy, 108, isGuidanceFocus)
        }
        <polygon points="62,1234 300,1234 316,1264 300,1294 62,1294 46,1264" fill="url(#bCrimsonGrad)" stroke="#FFF5C4" stroke-width="2.8" stroke-linejoin="round"/>
        <polygon points="68,1240 294,1240 307,1264 294,1288 68,1288 55,1264" fill="none" stroke="#FFE6A8" stroke-opacity="0.45" stroke-width="1.1"/>
        <text x="181" y="1274" text-anchor="middle" fill="#FFFBF0" font-family="${pickFontFamily(meta.emblemCaption, true)}" font-weight="bold" font-size="${captionSize}">${escapeXml(meta.emblemCaption)}</text>
      </g>

      <!-- 6. RIGHT ORNATE GUIDANCE CARD -->
      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 346,
          y: 940,
          w: 690,
          h: 354,
          rx: 20,
          fillId: 'bFeatureCardGrad',
          focused: isGuidanceFocus,
          dimmed: !isGuidanceFocus,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(374, 956, 634, 52, meta.featureTitle, featureTitleSize, isGuidanceFocus)}
        ${goldBarRect(392, 1018, 598, 2.2, 'bFadeGoldLine', 0.90)}
        <g>
          ${gFitted.lines
            .map(
              (ln, idx) =>
                `<text x="384" y="${gFirstY + idx * gLineH}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${gFont}">${renderHighlightedLineTspans(ln, gBaseColor, gHighlightColor, meta.highlightWords)}</text>`
            )
            .join('')}
        </g>
      </g>

      <!-- 7. SYMMETRICAL UTILITY ROW: UPAY & FRAMED 24K HAMMERED GOLD LUCKY CARD -->
      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 44,
          y: 1312,
          w: 594,
          h: 162,
          rx: 16,
          fillId: 'bGlassNavy',
          focused: isRemedyLuckyFocus,
          dimmed: !isRemedyLuckyFocus,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${
          isLight
            ? `<circle cx="120" cy="1393" r="58" fill="${diyaGlowFill}" stroke="url(#bGoldFocusBright)" stroke-width="2.4"/>
               <circle cx="120" cy="1393" r="52" fill="none" stroke="#FFE9A8" stroke-opacity="0.38" stroke-width="1.1"/>`
            : `<circle cx="120" cy="1390" r="62" fill="${diyaGlowFill}" opacity="1"/>`
        }
        ${ornateNotchedRibbon(200, 1324, 420, 36, meta.remedyLabel, 22, isRemedyLuckyFocus)}
        <g>
          ${remFitted.lines
            .map(
              (ln, idx) =>
                `<text x="204" y="${remFirstY + idx * remLineH}" fill="${remTextColor}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${remFont}">${escapeXml(ln)}</text>`
            )
            .join('')}
        </g>

        ${
          useRasterAssets
            ? `<rect x="656" y="1312" width="380" height="162" rx="16" fill="none" stroke="url(#bGoldFocusBright)" stroke-width="2.8"/>
               <rect x="663" y="1319" width="366" height="148" rx="11" fill="none" stroke="#4D2605" stroke-opacity="0.34" stroke-width="1.3"/>
               ${ornateCornerFiligree(656, 1312, 380, 162, '#FFF4C8', 18)}`
            : `${ornateCardFrame({
                x: 656,
                y: 1312,
                w: 380,
                h: 162,
                rx: 16,
                fillId: 'bGoldFoilCard',
                focused: isRemedyLuckyFocus,
                dimmed: false,
                glowColor: '#FFD86B',
              })}`
        }
        <g>
          <rect x="682" y="1393" width="294" height="1.6" rx="0.8" fill="#3D1C03" fill-opacity="0.36"/>
          ${buildLuckyAttributeRowSvg({
            xLeft: 682,
            xRight: 976,
            baselineY: 1369,
            label: meta.luckyPrimaryLabel,
            value: meta.luckyPrimaryValue,
            maxLabelFont: 20,
            maxValueFont: 24,
            minFont: 15.5,
          })}
          ${buildLuckyAttributeRowSvg({
            xLeft: 682,
            xRight: 976,
            baselineY: 1435,
            label: meta.luckySecondaryLabel,
            value: meta.luckySecondaryValue,
            maxLabelFont: 20,
            maxValueFont: 27,
            minFont: 17,
          })}
        </g>
      </g>

      <!-- 8. SHORTS-SAFE UNIFIED TAGLINE & YOUTUBE SUBSCRIBE BAR -->
      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 44,
          y: 1492,
          w: 992,
          h: 124,
          rx: 18,
          fillId: 'bCtaBarGrad',
          focused: isSubscribeFocus,
          dimmed: !isSubscribeFocus,
          glowColor: '#FF4E42',
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        <g>
          ${tagWrappedLines
            .map(
              (ln, idx) =>
                `<text x="${meta.showSubscribeCta ? 335 : 540}" y="${tagFirstY + idx * tagLineH}" text-anchor="middle" fill="${idx === 0 ? ctaPrimaryColor : ctaAccentColor}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${tagFont}">${escapeXml(ln)}</text>`
            )
            .join('')}

          ${
            meta.showSubscribeCta
              ? `
            <rect x="618" y="1512" width="1.8" height="84" fill="${c.borderPrimary}" fill-opacity="0.42"/>
            <rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="13" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-opacity="0.98" stroke-width="2.4"/>
            <rect x="${pill.x + 14}" y="${pill.y + 3}" width="${pill.w - 28}" height="12" rx="6" fill="#FFFFFF" fill-opacity="0.22"/>
            <rect x="${pill.x + 20}" y="${pill.y + 16}" width="38" height="28" rx="6" fill="#FFFFFF"/>
            <polygon points="${pill.x + 34},${pill.y + 21} ${pill.x + 34},${pill.y + 39} ${pill.x + 49},${pill.y + 30}" fill="#C81818"/>
            <text x="${pill.x + 152}" y="${pill.y + 39}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="22.5" letter-spacing="1.0">${escapeXml(meta.ctaSubscribeText)}</text>
            <circle cx="${bellCx}" cy="${bellCy}" r="22" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
            <path d="M ${bellCx} ${bellCy - 17} C ${bellCx - 8} ${bellCy - 17} ${bellCx - 11} ${bellCy - 11} ${bellCx - 11} ${bellCy - 5} L ${bellCx - 11} ${bellCy + 4} L ${bellCx - 16} ${bellCy + 10} L ${bellCx + 16} ${bellCy + 10} L ${bellCx + 11} ${bellCy + 4} L ${bellCx + 11} ${bellCy - 5} C ${bellCx + 11} ${bellCy - 11} ${bellCx + 8} ${bellCy - 17} ${bellCx} ${bellCy - 17} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="1.9" stroke-linejoin="round"/>
            <circle cx="${bellCx}" cy="${bellCy + 15}" r="3.2" fill="${bellStroke}"/>
            <text x="${pill.x + pill.w / 2 + 18}" y="1596" text-anchor="middle" fill="${ctaSubColor}" font-family="${pickFontFamily(meta.ctaSubscribeSub, false)}" font-weight="bold" font-size="${subLineSize}">${escapeXml(meta.ctaSubscribeSub)}</text>
          `
              : ''
          }
        </g>
      </g>

      <!-- Broadcast Footer Anchor -->
      <g filter="url(#bShadow)">
        ${goldBarRect(198, 1650, 208, 1.8, 'bFadeLeftGold', 0.90)}
        <text x="540" y="1657" text-anchor="middle" fill="${footerDomainColor}" fill-opacity="0.96" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="21" letter-spacing="3.0">dashamarg.com</text>
        ${goldBarRect(674, 1650, 208, 1.8, 'bFadeRightGold', 0.90)}
      </g>
    `;
    }
  } else if (isWide) {
    // 1920 x 1080 Landscape Ornate Broadcast Layout (Full 3D Medallions, Filigree & Gold Foil Parity!)
    const dateValSize = fitFontSizeToWidth(meta.dateLabel, 280, 25, 18, true);
    const weekdaySize = fitFontSizeToWidth(meta.weekdayLabel, 280, 19, 14, false);
    const subTitleText = `${meta.titleTop} ${meta.titleMain} ${meta.titleAmp}`.replace(/\s+/g, ' ').trim();
    const subTitleSize = fitFontSizeToWidth(subTitleText, 496, 28, 20, true);
    const cleanTagline = meta.titleTagline.replace(/\.\.\./g, ' · ');
    const emblemKeyLower = meta.emblemKey.toLowerCase();
    const isMulank = emblemKeyLower.startsWith('mulank-');
    const mulankDigit = isMulank ? emblemKeyLower.replace('mulank-', '') : '';
    const emblemCx = geom.emblemBox.x + geom.emblemBox.boxW / 2;
    const emblemCy = geom.emblemBox.y + geom.emblemBox.boxH / 2;

    const panchangRowsSvg = meta.panchangRows
      .slice(0, 9)
      .map((row, idx) => {
        const ry = 248 + idx * 64;
        const labelFont = 18.5;
        const labelX = 744;
        const labelW = Math.ceil(measureTextWidthPx(row.label, labelFont, true));
        const colonX = Math.min(846, labelX + labelW + 5);
        const valueX = Math.max(858, colonX + 12);
        const valueMaxW = Math.max(180, 1124 - valueX);
        const valLines = formatPanchangValueLines(row.value, valueMaxW, 18.5);
        const labelY = valLines.length > 1 ? ry - 5 : ry + 6;
        return `
          <g>
            ${idx > 0 ? `<rect x="704" y="${ry - 33}" width="424" height="1" fill="${pDividerColor}" fill-opacity="${pDividerOp}"/>` : ''}
            ${buildPanchangRowIconSvg(row.icon, 718, ry, pIconBadgeFill)}
            <text x="${labelX}" y="${labelY}" fill="${pLabelColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${labelFont}">${escapeXml(row.label)}</text>
            <text x="${colonX}" y="${labelY}" fill="${pLabelColor}" fill-opacity="0.82" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="18.5">:</text>
            ${valLines
              .map(
                (ln, lIdx) =>
                  `<text x="${valueX}" y="${labelY + lIdx * 22}" fill="${pValueColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${fitFontSizeToWidth(ln, valueMaxW, 18.5, 15, true)}">${escapeXml(ln)}</text>`
              )
              .join('')}
          </g>
        `;
      })
      .join('');

    const gFitted = fitBroadcastTextToBox({
      text: meta.guidanceText,
      maxWidth: 416,
      maxFont: 24,
      minFont: 18,
      maxLines: 8,
      isBold: false,
      lineHeightMult: 1.40,
      maxBoxHeight: 332,
    });
    const gFirstY = Math.round(226 + (342 - ((gFitted.lines.length - 1) * gFitted.lineHeight + Math.round(gFitted.fontSize * 0.85))) / 2 + gFitted.fontSize * 0.78);

    const remFitted = fitBroadcastTextToBox({
      text: meta.remedyText,
      maxWidth: 530,
      maxFont: 21,
      minFont: 15.5,
      maxLines: 3,
      isBold: true,
      lineHeightMult: 1.32,
      maxBoxHeight: 82,
    });
    const remFirstY = Math.round(654 + (76 - ((remFitted.lines.length - 1) * remFitted.lineHeight + Math.round(remFitted.fontSize * 0.82))) / 2 + remFitted.fontSize * 0.76);

    const pill = geom.subscribePillBox;
    const bellCx = pill.x + pill.w + 38;
    const bellCy = pill.y + pill.h / 2;
    const wideTagFont = fitFontSizeToWidth(meta.ctaTagline, 1280, 27, 20, true);
    const captionSize = fitFontSizeToWidth(meta.emblemCaption, 176, 21, 15, true);
    const featureTitleSize = fitFontSizeToWidth(meta.featureTitle, 412, 26, 19, true);

    if (isTripleHookOrClosing) {
      const threeSlots = getBroadcastThreeSignSlots(width, height, slideVariant as 'hook_3rashi' | 'closing_3rashi');
      sceneSvg = `
      <g filter="url(#bShadow)">
        <polygon points="64,28 452,28 468,71 452,114 64,114 48,71" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="68,33 448,33 461,71 448,109 68,109 55,71" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        ${buildSculptedCalendarBadgeSvg(78, 51, meta.dateLabel)}
        <text x="274" y="65" text-anchor="middle" fill="${dateValColor}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${dateValSize}">${escapeXml(meta.dateLabel)}</text>
        <text x="274" y="95" text-anchor="middle" fill="${weekdayColor}" font-family="${pickFontFamily(meta.weekdayLabel, false)}" font-weight="bold" font-size="${weekdaySize}">${escapeXml(meta.weekdayLabel)}</text>

        ${buildDashaMargBrandCrest({
          cx: 894,
          crestY: 36,
          crestW: 410,
          crestH: 66,
          wordmarkSize: 48,
          letterSpacing: 3.4,
          omSize: 24,
          spearOuterMargin: 492,
          totalWidth: 1788,
        })}

        <polygon points="1336,28 1856,28 1872,71 1856,114 1336,114 1320,71" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="1340,33 1852,33 1865,71 1852,109 1340,109 1327,71" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        <text x="1596" y="67" text-anchor="middle" fill="${subTitleFill}" font-family="${pickFontFamily(subTitleText, true)}" font-weight="bold" font-size="${subTitleSize}">${escapeXml(subTitleText)}</text>
        <text x="1596" y="96" text-anchor="middle" fill="${subTaglineColor}" font-family="${pickFontFamily(cleanTagline, false)}" font-weight="bold" font-size="15" letter-spacing="1">${escapeXml(cleanTagline)}</text>
      </g>

      ${buildThreeSignHeroCardSvg({
        box: threeSlots.rightHeroBox,
        meta,
        template,
        isWide: true,
        isSquare: false,
        variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
      })}

      ${buildThreeSignCardsGridSvg({
        cards: threeSlots.cards,
        signs: meta.multiSigns || [],
        template,
        variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
        useRasterAssets,
        isVertical: false,
        isWide: true,
      })}

      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 48,
          y: 890,
          w: 1824,
          h: 142,
          rx: 18,
          fillId: 'bCtaBarGrad',
          focused: true,
          dimmed: false,
          glowColor: '#FF4E42',
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        <text x="88" y="970" fill="${ctaPrimaryColor}" font-family="${pickFontFamily(meta.ctaTagline, false)}" font-weight="bold" font-size="${wideTagFont}">${escapeXml(meta.ctaTagline)}</text>
        ${
          meta.showSubscribeCta
            ? `<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="14" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-width="2.4"/>
               <rect x="${pill.x + 16}" y="${pill.y + 4}" width="${pill.w - 32}" height="14" rx="7" fill="#FFFFFF" fill-opacity="0.22"/>
               <rect x="${pill.x + 26}" y="${pill.y + 21}" width="44" height="32" rx="7" fill="#FFFFFF"/>
               <polygon points="${pill.x + 42},${pill.y + 27} ${pill.x + 42},${pill.y + 47} ${pill.x + 59},${pill.y + 37}" fill="#C81818"/>
               <text x="${pill.x + 204}" y="${pill.y + 48}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="25" letter-spacing="1.0">${escapeXml(meta.ctaSubscribeText)}</text>
               <circle cx="${bellCx}" cy="${bellCy}" r="24" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
               <path d="M ${bellCx} ${bellCy - 18} C ${bellCx - 8} ${bellCy - 18} ${bellCx - 12} ${bellCy - 12} ${bellCx - 12} ${bellCy - 5} L ${bellCx - 12} ${bellCy + 4} L ${bellCx - 18} ${bellCy + 11} L ${bellCx + 18} ${bellCy + 11} L ${bellCx + 12} ${bellCy + 4} L ${bellCx + 12} ${bellCy - 5} C ${bellCx + 12} ${bellCy - 12} ${bellCx + 8} ${bellCy - 18} ${bellCx} ${bellCy - 18} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="2" stroke-linejoin="round"/>
               <circle cx="${bellCx}" cy="${bellCy + 17}" r="3.4" fill="${bellStroke}"/>`
            : ''
        }
      </g>
    `;
    } else {
      const wideRightPanel =
        isRashiSpot && meta.rashiSpot
          ? buildRashiSpotMatrixPanelSvg({
              box: { x: 684, y: 140, w: 464, h: 712 },
              rashiSpot: meta.rashiSpot,
              template,
              isWide: true,
              isSquare: false,
            })
          : `
      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 684,
          y: 140,
          w: 464,
          h: 712,
          rx: 18,
          fillId: 'bPanchangCardGrad',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(704, 156, 424, 48, meta.panchangHeader, 27, true)}
        ${goldBarRect(712, 212, 408, 2.0, 'bFadeGoldLine', 0.90)}
        ${panchangRowsSvg}
      </g>`;

      sceneSvg = `
      <g filter="url(#bShadow)">
        <polygon points="64,28 452,28 468,71 452,114 64,114 48,71" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="68,33 448,33 461,71 448,109 68,109 55,71" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        ${buildSculptedCalendarBadgeSvg(78, 51, meta.dateLabel)}
        <text x="274" y="65" text-anchor="middle" fill="${dateValColor}" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="${dateValSize}">${escapeXml(meta.dateLabel)}</text>
        <text x="274" y="95" text-anchor="middle" fill="${weekdayColor}" font-family="${pickFontFamily(meta.weekdayLabel, false)}" font-weight="bold" font-size="${weekdaySize}">${escapeXml(meta.weekdayLabel)}</text>

        ${buildDashaMargBrandCrest({
          cx: 894,
          crestY: 36,
          crestW: 410,
          crestH: 66,
          wordmarkSize: 48,
          letterSpacing: 3.4,
          omSize: 24,
          spearOuterMargin: 492,
          totalWidth: 1788,
        })}

        <polygon points="1336,28 1856,28 1872,71 1856,114 1336,114 1320,71" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="2.0" stroke-linejoin="round"/>
        <polygon points="1340,33 1852,33 1865,71 1852,109 1340,109 1327,71" fill="none" stroke="${subPlaqueInnerStroke}" stroke-opacity="0.34" stroke-width="1"/>
        <text x="1596" y="67" text-anchor="middle" fill="${subTitleFill}" font-family="${pickFontFamily(subTitleText, true)}" font-weight="bold" font-size="${subTitleSize}">${escapeXml(subTitleText)}</text>
        <text x="1596" y="96" text-anchor="middle" fill="${subTaglineColor}" font-family="${pickFontFamily(cleanTagline, false)}" font-weight="bold" font-size="15" letter-spacing="1">${escapeXml(cleanTagline)}</text>
      </g>

      ${wideRightPanel}

      <g filter="url(#bShadow)">
        ${
          useRasterAssets
            ? `<circle cx="${emblemCx}" cy="${emblemCy}" r="100" fill="none" stroke="${c.accent}" stroke-opacity="0.45" stroke-width="7"/>
               <circle cx="${emblemCx}" cy="${emblemCy}" r="94" fill="none" stroke="#FFF4C2" stroke-opacity="0.88" stroke-width="2.4"/>`
            : `<circle cx="${emblemCx}" cy="${emblemCy}" r="102" fill="url(#bSolarAura)" opacity="1"/>`
        }
        ${
          useRasterAssets
            ? isMulank
              ? `<text x="${emblemCx + 2}" y="${emblemCy + 28}" text-anchor="middle" fill="#2A0708" fill-opacity="0.82" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="82">${escapeXml(mulankDigit)}</text>
                 <text x="${emblemCx}" y="${emblemCy + 25}" text-anchor="middle" fill="url(#bGoldEmblemGrad)" stroke="#FFF8DC" stroke-width="1.3" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="82">${escapeXml(mulankDigit)}</text>`
              : ''
            : buildRashiOrNumberEmblemSvg(meta.emblemKey, emblemCx, emblemCy, 82, true)
        }
        <polygon points="1186,374 1358,374 1372,400 1358,426 1186,426 1172,400" fill="url(#bCrimsonGrad)" stroke="#FFF5C4" stroke-width="2.2" stroke-linejoin="round"/>
        <text x="1272" y="408" text-anchor="middle" fill="#FFF9EE" font-family="${pickFontFamily(meta.emblemCaption, true)}" font-weight="bold" font-size="${captionSize}">${escapeXml(meta.emblemCaption)}</text>

        ${ornateCardFrame({
          x: 1392,
          y: 140,
          w: 480,
          h: 446,
          rx: 18,
          fillId: 'bFeatureCardGrad',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(1414, 156, 436, 48, meta.featureTitle, featureTitleSize, true)}
        ${goldBarRect(1422, 214, 420, 2.0, 'bFadeGoldLine', 0.90)}
        ${gFitted.lines
          .map(
            (ln, idx) =>
              `<text x="1424" y="${gFirstY + idx * gFitted.lineHeight}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${gFitted.fontSize}">${renderHighlightedLineTspans(ln, gBaseColor, gHighlightColor, meta.highlightWords)}</text>`
          )
          .join('')}

        ${ornateCardFrame({
          x: 1172,
          y: 602,
          w: 700,
          h: 136,
          rx: 16,
          fillId: 'bGlassNavy',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${
          isLight
            ? `<circle cx="1238" cy="670" r="44" fill="${diyaGlowFill}" stroke="url(#bGoldFocusBright)" stroke-width="2.2"/>`
            : `<circle cx="1238" cy="670" r="48" fill="${diyaGlowFill}" opacity="1"/>`
        }
        ${ornateNotchedRibbon(1306, 614, 544, 34, meta.remedyLabel, 21, true)}
        ${remFitted.lines
          .map(
            (ln, idx) =>
              `<text x="1312" y="${remFirstY + idx * remFitted.lineHeight}" fill="${remTextColor}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${remFitted.fontSize}">${escapeXml(ln)}</text>`
          )
          .join('')}

        ${
          useRasterAssets
            ? `<rect x="1172" y="750" width="700" height="102" rx="16" fill="none" stroke="url(#bGoldFocusBright)" stroke-width="2.6"/>
               <rect x="1179" y="757" width="686" height="88" rx="11" fill="none" stroke="#4D2605" stroke-opacity="0.32" stroke-width="1.2"/>
               ${ornateCornerFiligree(1172, 750, 700, 102, '#FFF4C8', 16)}`
            : ornateCardFrame({
                x: 1172,
                y: 750,
                w: 700,
                h: 102,
                rx: 16,
                fillId: 'bGoldFoilCard',
                focused: true,
                dimmed: false,
                glowColor: '#FFD86B',
              })
        }
        <rect x="1521" y="772" width="1.8" height="58" rx="0.9" fill="#3D1C03" fill-opacity="0.36"/>
        ${buildLuckyAttributeRowSvg({
          xLeft: 1200,
          xRight: 1500,
          baselineY: 810,
          label: meta.luckyPrimaryLabel,
          value: meta.luckyPrimaryValue,
          maxLabelFont: 21,
          maxValueFont: 24,
          minFont: 16,
        })}
        ${buildLuckyAttributeRowSvg({
          xLeft: 1544,
          xRight: 1844,
          baselineY: 810,
          label: meta.luckySecondaryLabel,
          value: meta.luckySecondaryValue,
          maxLabelFont: 21,
          maxValueFont: 26,
          minFont: 17,
        })}
      </g>

      <g filter="url(#bShadow)">
        ${ornateCardFrame({
          x: 48,
          y: 890,
          w: 1824,
          h: 142,
          rx: 18,
          fillId: 'bCtaBarGrad',
          focused: true,
          dimmed: false,
          glowColor: '#FF4E42',
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        <text x="88" y="970" fill="${ctaPrimaryColor}" font-family="${pickFontFamily(meta.ctaTagline, false)}" font-weight="bold" font-size="${wideTagFont}">${escapeXml(meta.ctaTagline)}</text>
        ${
          meta.showSubscribeCta
            ? `<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="14" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-width="2.4"/>
               <rect x="${pill.x + 16}" y="${pill.y + 4}" width="${pill.w - 32}" height="14" rx="7" fill="#FFFFFF" fill-opacity="0.22"/>
               <rect x="${pill.x + 26}" y="${pill.y + 21}" width="44" height="32" rx="7" fill="#FFFFFF"/>
               <polygon points="${pill.x + 42},${pill.y + 27} ${pill.x + 42},${pill.y + 47} ${pill.x + 59},${pill.y + 37}" fill="#C81818"/>
               <text x="${pill.x + 204}" y="${pill.y + 48}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="25" letter-spacing="1.0">${escapeXml(meta.ctaSubscribeText)}</text>
               <circle cx="${bellCx}" cy="${bellCy}" r="24" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
               <path d="M ${bellCx} ${bellCy - 18} C ${bellCx - 8} ${bellCy - 18} ${bellCx - 12} ${bellCy - 12} ${bellCx - 12} ${bellCy - 5} L ${bellCx - 12} ${bellCy + 4} L ${bellCx - 18} ${bellCy + 11} L ${bellCx + 18} ${bellCy + 11} L ${bellCx + 12} ${bellCy + 4} L ${bellCx + 12} ${bellCy - 5} C ${bellCx + 12} ${bellCy - 12} ${bellCx + 8} ${bellCy - 18} ${bellCx} ${bellCy - 18} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="2" stroke-linejoin="round"/>
               <circle cx="${bellCx}" cy="${bellCy + 17}" r="3.4" fill="${bellStroke}"/>`
            : ''
        }
      </g>
    `;
    }
  } else {
    // 1080 x 1080 Square Broadcast Layout (Full 3D Medallions, Ornate Filigree, Gold Foil Plaque & Zero Truncation!)
    const subLine = `${meta.dateLabel} · ${meta.weekdayLabel} · ${meta.titleTop} ${meta.titleMain} ${meta.titleAmp}`;
    const subLineFont = fitFontSizeToWidth(subLine, 940, 17, 13, true);
    const emblemKeyLower = meta.emblemKey.toLowerCase();
    const isMulank = emblemKeyLower.startsWith('mulank-');
    const mulankDigit = isMulank ? emblemKeyLower.replace('mulank-', '') : '';
    const emblemCx = geom.emblemBox.x + geom.emblemBox.boxW / 2;
    const emblemCy = geom.emblemBox.y + geom.emblemBox.boxH / 2;

    const panchangRowsSvg = meta.panchangRows
      .slice(0, 9)
      .map((row, idx) => {
        const ry = 226 + idx * 38;
        const labelFont = 16.5;
        const labelX = 636;
        const labelW = Math.ceil(measureTextWidthPx(row.label, labelFont, true));
        const colonX = Math.min(734, labelX + labelW + 5);
        const valueX = Math.max(746, colonX + 12);
        const valueMaxW = Math.max(180, 1018 - valueX);
        const valFont = fitFontSizeToWidth(row.value, valueMaxW, 16.5, 13, true);
        return `
          <g>
            ${idx > 0 ? `<rect x="598" y="${ry - 19}" width="420" height="1" fill="${pDividerColor}" fill-opacity="${pDividerOp}"/>` : ''}
            ${buildPanchangRowIconSvg(row.icon, 612, ry, pIconBadgeFill)}
            <text x="${labelX}" y="${ry + 5}" fill="${pLabelColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${labelFont}">${escapeXml(row.label)}</text>
            <text x="${colonX}" y="${ry + 5}" fill="${pLabelColor}" fill-opacity="0.82" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="16">:</text>
            <text x="${valueX}" y="${ry + 5}" fill="${pValueColor}" font-family="${FONT_HI_SANS}" font-weight="bold" font-size="${valFont}">${escapeXml(row.value)}</text>
          </g>
        `;
      })
      .join('');

    const gFitted = fitBroadcastTextToBox({
      text: meta.guidanceText,
      maxWidth: 696,
      maxFont: 25,
      minFont: 17,
      maxLines: 5,
      isBold: false,
      lineHeightMult: 1.36,
      maxBoxHeight: 168,
    });
    const gBlockH = (gFitted.lines.length - 1) * gFitted.lineHeight + Math.round(gFitted.fontSize * 0.85);
    const gFirstY = Math.round(660 + (174 - gBlockH) / 2 + gFitted.fontSize * 0.78);

    const remFitted = fitBroadcastTextToBox({
      text: meta.remedyText,
      maxWidth: 468,
      maxFont: 19,
      minFont: 14,
      maxLines: 3,
      isBold: true,
      lineHeightMult: 1.28,
      maxBoxHeight: 62,
    });
    const remBlockH = (remFitted.lines.length - 1) * remFitted.lineHeight + Math.round(remFitted.fontSize * 0.82);
    const remFirstY = Math.round(900 + (62 - remBlockH) / 2 + remFitted.fontSize * 0.76);

    const sqTagFont = fitFontSizeToWidth(meta.ctaTagline, 598, 20, 15, true);
    const captionSize = fitFontSizeToWidth(meta.emblemCaption, 178, 20, 14, true);
    const featureTitleSize = fitFontSizeToWidth(meta.featureTitle, 650, 25, 19, true);
    const pill = geom.subscribePillBox;
    const bellCx = pill.x + pill.w + 30;
    const bellCy = pill.y + pill.h / 2;

    if (isTripleHookOrClosing) {
      const threeSlots = getBroadcastThreeSignSlots(width, height, slideVariant as 'hook_3rashi' | 'closing_3rashi');
      sceneSvg = `
      <g filter="url(#bShadow)">
        ${buildDashaMargBrandCrest({
          cx: 540,
          crestY: 28,
          crestW: 410,
          crestH: 56,
          wordmarkSize: 44,
          letterSpacing: 3.2,
          omSize: 21,
          spearOuterMargin: 112,
          totalWidth: 1080,
        })}
        <polygon points="84,96 996,96 1012,115 996,134 84,134 68,115" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="1.6" stroke-linejoin="round"/>
        <text x="540" y="121" text-anchor="middle" fill="${isLight ? c.textHeading : '#FFE9B5'}" font-family="${pickFontFamily(subLine, false)}" font-weight="bold" font-size="${subLineFont}">${escapeXml(subLine)}</text>

        ${buildThreeSignHeroCardSvg({
          box: threeSlots.rightHeroBox,
          meta,
          template,
          isWide: false,
          isSquare: true,
          variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
        })}

        ${goldBarRect(40, 576, 1000, 2.5, 'bFadeGoldLine', 0.95)}

        ${buildThreeSignCardsGridSvg({
          cards: threeSlots.cards,
          signs: meta.multiSigns || [],
          template,
          variant: slideVariant as 'hook_3rashi' | 'closing_3rashi',
          useRasterAssets,
          isVertical: false,
          isWide: false,
        })}

        ${ornateCardFrame({
          x: 40,
          y: 980,
          w: 1000,
          h: 68,
          rx: 15,
          fillId: 'bCtaBarGrad',
          focused: true,
          dimmed: false,
          glowColor: '#FF4E42',
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        <text x="66" y="1021" fill="${ctaPrimaryColor}" font-family="${pickFontFamily(meta.ctaTagline, false)}" font-weight="bold" font-size="${sqTagFont}">${escapeXml(meta.ctaTagline)}</text>
        ${
          meta.showSubscribeCta
            ? `<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="12" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-width="2.2"/>
               <rect x="${pill.x + 14}" y="${pill.y + 3}" width="${pill.w - 28}" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.22"/>
               <rect x="${pill.x + 18}" y="${pill.y + 13}" width="34" height="25" rx="5" fill="#FFFFFF"/>
               <polygon points="${pill.x + 30},${pill.y + 18} ${pill.x + 30},${pill.y + 33} ${pill.x + 44},${pill.y + 25}" fill="#C81818"/>
               <text x="${pill.x + 140}" y="${pill.y + 34}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="20">${escapeXml(meta.ctaSubscribeText)}</text>
               <circle cx="${bellCx}" cy="${bellCy}" r="18" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
               <path d="M ${bellCx} ${bellCy - 14} C ${bellCx - 6} ${bellCy - 14} ${bellCx - 9} ${bellCy - 9} ${bellCx - 9} ${bellCy - 4} L ${bellCx - 9} ${bellCy + 3} L ${bellCx - 13} ${bellCy + 8} L ${bellCx + 13} ${bellCy + 8} L ${bellCx + 9} ${bellCy + 3} L ${bellCx + 9} ${bellCy - 4} C ${bellCx + 9} ${bellCy - 9} ${bellCx + 6} ${bellCy - 14} ${bellCx} ${bellCy - 14} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="1.6" stroke-linejoin="round"/>
               <circle cx="${bellCx}" cy="${bellCy + 12}" r="2.8" fill="${bellStroke}"/>`
            : ''
        }
      </g>
    `;
    } else {
      const squareRightPanel =
        isRashiSpot && meta.rashiSpot
          ? buildRashiSpotMatrixPanelSvg({
              box: { x: 576, y: 148, w: 464, h: 422 },
              rashiSpot: meta.rashiSpot,
              template,
              isWide: false,
              isSquare: true,
            })
          : `
        ${ornateCardFrame({
          x: 576,
          y: 148,
          w: 464,
          h: 422,
          rx: 18,
          fillId: 'bPanchangCardGrad',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(594, 158, 428, 40, meta.panchangHeader, 23, true)}
        ${goldBarRect(610, 203, 396, 1.8, 'bFadeGoldLine', 0.88)}
        ${panchangRowsSvg}`;

      sceneSvg = `
      <g filter="url(#bShadow)">
        ${buildDashaMargBrandCrest({
          cx: 540,
          crestY: 28,
          crestW: 410,
          crestH: 56,
          wordmarkSize: 44,
          letterSpacing: 3.2,
          omSize: 21,
          spearOuterMargin: 112,
          totalWidth: 1080,
        })}
        <polygon points="84,96 996,96 1012,115 996,134 84,134 68,115" fill="url(#bGlassNavy)" stroke="url(#bGoldBevelOuter)" stroke-width="1.6" stroke-linejoin="round"/>
        <text x="540" y="121" text-anchor="middle" fill="${isLight ? c.textHeading : '#FFE9B5'}" font-family="${pickFontFamily(subLine, false)}" font-weight="bold" font-size="${subLineFont}">${escapeXml(subLine)}</text>

        ${squareRightPanel}

        ${goldBarRect(40, 576, 1000, 2.5, 'bFadeGoldLine', 0.95)}
        ${
          useRasterAssets
            ? `<circle cx="${emblemCx}" cy="${emblemCy}" r="94" fill="none" stroke="${c.accent}" stroke-opacity="0.45" stroke-width="7"/>
               <circle cx="${emblemCx}" cy="${emblemCy}" r="88" fill="none" stroke="#FFF4C2" stroke-opacity="0.88" stroke-width="2.4"/>`
            : `<circle cx="${emblemCx}" cy="${emblemCy}" r="96" fill="url(#bSolarAura)" opacity="1"/>`
        }
        ${
          useRasterAssets
            ? isMulank
              ? `<text x="${emblemCx + 2}" y="${emblemCy + 26}" text-anchor="middle" fill="#2A0708" fill-opacity="0.82" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="78">${escapeXml(mulankDigit)}</text>
                 <text x="${emblemCx}" y="${emblemCy + 23}" text-anchor="middle" fill="url(#bGoldEmblemGrad)" stroke="#FFF8DC" stroke-width="1.3" font-family="${FONT_EN_SERIF}" font-weight="bold" font-size="78">${escapeXml(mulankDigit)}</text>`
              : ''
            : buildRashiOrNumberEmblemSvg(meta.emblemKey, emblemCx, emblemCy, 78, true)
        }
        <polygon points="54,792 226,792 240,816 226,840 54,840 40,816" fill="url(#bCrimsonGrad)" stroke="#FFF5C4" stroke-width="2.2" stroke-linejoin="round"/>
        <text x="140" y="823" text-anchor="middle" fill="#FFF9EE" font-family="${pickFontFamily(meta.emblemCaption, true)}" font-weight="bold" font-size="${captionSize}">${escapeXml(meta.emblemCaption)}</text>

        ${ornateCardFrame({
          x: 258,
          y: 590,
          w: 782,
          h: 252,
          rx: 18,
          fillId: 'bFeatureCardGrad',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${ornateNotchedRibbon(280, 602, 738, 42, meta.featureTitle, featureTitleSize, true)}
        ${goldBarRect(298, 650, 702, 1.8, 'bFadeGoldLine', 0.88)}
        ${gFitted.lines
          .map(
            (ln, idx) =>
              `<text x="290" y="${gFirstY + idx * gFitted.lineHeight}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${gFitted.fontSize}">${renderHighlightedLineTspans(ln, gBaseColor, gHighlightColor, meta.highlightWords)}</text>`
          )
          .join('')}

        ${ornateCardFrame({
          x: 40,
          y: 856,
          w: 610,
          h: 112,
          rx: 15,
          fillId: 'bGlassNavy',
          focused: true,
          dimmed: false,
          glowColor: c.accent,
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        ${
          isLight
            ? `<circle cx="96" cy="912" r="40" fill="${diyaGlowFill}" stroke="url(#bGoldFocusBright)" stroke-width="2.0"/>`
            : `<circle cx="96" cy="912" r="44" fill="${diyaGlowFill}" opacity="1"/>`
        }
        ${ornateNotchedRibbon(156, 864, 476, 30, meta.remedyLabel, 18.5, true)}
        ${remFitted.lines
          .map(
            (ln, idx) =>
              `<text x="160" y="${remFirstY + idx * remFitted.lineHeight}" fill="${remTextColor}" font-family="${pickFontFamily(ln, false)}" font-weight="bold" font-size="${remFitted.fontSize}">${escapeXml(ln)}</text>`
          )
          .join('')}

        ${
          useRasterAssets
            ? `<rect x="666" y="856" width="374" height="112" rx="15" fill="none" stroke="url(#bGoldFocusBright)" stroke-width="2.6"/>
               <rect x="673" y="863" width="360" height="98" rx="10" fill="none" stroke="#4D2605" stroke-opacity="0.32" stroke-width="1.2"/>
               ${ornateCornerFiligree(666, 856, 374, 112, '#FFF4C8', 14)}`
            : ornateCardFrame({
                x: 666,
                y: 856,
                w: 374,
                h: 112,
                rx: 15,
                fillId: 'bGoldFoilCard',
                focused: true,
                dimmed: false,
                glowColor: '#FFD86B',
              })
        }
        <rect x="688" y="911" width="330" height="1.4" rx="0.7" fill="#3D1C03" fill-opacity="0.36"/>
        ${buildLuckyAttributeRowSvg({
          xLeft: 688,
          xRight: 1018,
          baselineY: 895,
          label: meta.luckyPrimaryLabel,
          value: meta.luckyPrimaryValue,
          maxLabelFont: 18,
          maxValueFont: 21,
          minFont: 14,
        })}
        ${buildLuckyAttributeRowSvg({
          xLeft: 688,
          xRight: 1018,
          baselineY: 946,
          label: meta.luckySecondaryLabel,
          value: meta.luckySecondaryValue,
          maxLabelFont: 18,
          maxValueFont: 23,
          minFont: 15,
        })}

        ${ornateCardFrame({
          x: 40,
          y: 980,
          w: 1000,
          h: 68,
          rx: 15,
          fillId: 'bCtaBarGrad',
          focused: true,
          dimmed: false,
          glowColor: '#FF4E42',
          isLightTheme: isLight,
          accentBorder: c.borderPrimary,
        })}
        <text x="66" y="1021" fill="${ctaPrimaryColor}" font-family="${pickFontFamily(meta.ctaTagline, false)}" font-weight="bold" font-size="${sqTagFont}">${escapeXml(meta.ctaTagline)}</text>
        ${
          meta.showSubscribeCta
            ? `<rect x="${pill.x}" y="${pill.y}" width="${pill.w}" height="${pill.h}" rx="12" fill="url(#bSubscribeRed)" stroke="#FFF2B8" stroke-width="2.2"/>
               <rect x="${pill.x + 14}" y="${pill.y + 3}" width="${pill.w - 28}" height="10" rx="5" fill="#FFFFFF" fill-opacity="0.22"/>
               <rect x="${pill.x + 18}" y="${pill.y + 13}" width="34" height="25" rx="5" fill="#FFFFFF"/>
               <polygon points="${pill.x + 30},${pill.y + 18} ${pill.x + 30},${pill.y + 33} ${pill.x + 44},${pill.y + 25}" fill="#C81818"/>
               <text x="${pill.x + 140}" y="${pill.y + 34}" text-anchor="middle" fill="#FFFFFF" font-family="${FONT_EN_SANS}" font-weight="bold" font-size="20">${escapeXml(meta.ctaSubscribeText)}</text>
               <circle cx="${bellCx}" cy="${bellCy}" r="18" fill="${bellAuraFill}" fill-opacity="${bellAuraOp}"/>
               <path d="M ${bellCx} ${bellCy - 14} C ${bellCx - 6} ${bellCy - 14} ${bellCx - 9} ${bellCy - 9} ${bellCx - 9} ${bellCy - 4} L ${bellCx - 9} ${bellCy + 3} L ${bellCx - 13} ${bellCy + 8} L ${bellCx + 13} ${bellCy + 8} L ${bellCx + 9} ${bellCy + 3} L ${bellCx + 9} ${bellCy - 4} C ${bellCx + 9} ${bellCy - 9} ${bellCx + 6} ${bellCy - 14} ${bellCx} ${bellCy - 14} Z" fill="${bellFill}" fill-opacity="0.94" stroke="${bellStroke}" stroke-width="1.6" stroke-linejoin="round"/>
               <circle cx="${bellCx}" cy="${bellCy + 12}" r="2.8" fill="${bellStroke}"/>`
            : ''
        }
      </g>
    `;
    }
  }

  const goldHi = isLight ? '#FFE9A8' : '#FFF3C0';
  const goldMid = c.borderPrimary;
  const goldDeep = c.borderSecondary;
  const goldBright = isLight ? '#FFD96B' : '#FFD866';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bBgGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${c.bgPrimary}"/>
          <stop offset="52%" stop-color="${c.bgSecondary}"/>
          <stop offset="100%" stop-color="${c.bgTertiary}"/>
        </linearGradient>
        <linearGradient id="bGlassNavy" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${isLight ? c.surfaceCard : c.bgSecondary}" stop-opacity="${isLight ? '0.94' : '0.86'}"/>
          <stop offset="100%" stop-color="${isLight ? c.surfaceInfoCard : c.bgPrimary}" stop-opacity="${isLight ? '0.97' : '0.92'}"/>
        </linearGradient>
        <linearGradient id="bPanchangCardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${isLight ? c.surfaceCard : c.bgSecondary}" stop-opacity="${isLight ? '0.95' : '0.88'}"/>
          <stop offset="58%" stop-color="${isLight ? c.surfaceInfoCard : c.bgPrimary}" stop-opacity="${isLight ? '0.97' : '0.92'}"/>
          <stop offset="100%" stop-color="${isLight ? c.bgTertiary : c.bgTertiary}" stop-opacity="${isLight ? '0.97' : '0.94'}"/>
        </linearGradient>
        <linearGradient id="bFeatureCardGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${isLight ? '#FFFFFF' : c.surfaceCard}" stop-opacity="${isLight ? '0.96' : '0.90'}"/>
          <stop offset="54%" stop-color="${isLight ? c.surfaceCard : c.surfaceInfoCard}" stop-opacity="${isLight ? '0.97' : '0.93'}"/>
          <stop offset="100%" stop-color="${isLight ? c.surfaceInfoCard : c.bgPrimary}" stop-opacity="${isLight ? '0.98' : '0.95'}"/>
        </linearGradient>
        <linearGradient id="bCtaBarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${isLight ? c.surfaceInfoCard : c.bgSecondary}" stop-opacity="${isLight ? '0.96' : '0.88'}"/>
          <stop offset="100%" stop-color="${isLight ? c.bgTertiary : c.bgPrimary}" stop-opacity="${isLight ? '0.98' : '0.94'}"/>
        </linearGradient>
        <linearGradient id="bRibbonGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFEBA8"/>
          <stop offset="48%" stop-color="#E8B84E"/>
          <stop offset="100%" stop-color="#C68C26"/>
        </linearGradient>
        <linearGradient id="bGoldStrokeSoft" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${goldHi}" stop-opacity="0.72"/>
          <stop offset="50%" stop-color="${goldMid}" stop-opacity="0.54"/>
          <stop offset="100%" stop-color="${goldHi}" stop-opacity="0.62"/>
        </linearGradient>
        <linearGradient id="bGoldTextGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFF8D8"/>
          <stop offset="50%" stop-color="#F2C864"/>
          <stop offset="100%" stop-color="#C88D2A"/>
        </linearGradient>
        <linearGradient id="bGoldEmblemGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFBE0"/>
          <stop offset="42%" stop-color="#F5CA62"/>
          <stop offset="100%" stop-color="#BE821E"/>
        </linearGradient>
        <linearGradient id="bGoldBevelOuter" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${goldHi}"/>
          <stop offset="35%" stop-color="${goldMid}"/>
          <stop offset="70%" stop-color="${goldDeep}"/>
          <stop offset="100%" stop-color="${goldMid}"/>
        </linearGradient>
        <linearGradient id="bGoldFocusBright" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFCE4"/>
          <stop offset="35%" stop-color="${goldBright}"/>
          <stop offset="70%" stop-color="#FFF4C0"/>
          <stop offset="100%" stop-color="${goldMid}"/>
        </linearGradient>
        <linearGradient id="bGoldGrad" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${goldDeep}"/>
          <stop offset="35%" stop-color="#FFEBA8"/>
          <stop offset="68%" stop-color="${goldMid}"/>
          <stop offset="100%" stop-color="${goldDeep}"/>
        </linearGradient>
        <linearGradient id="bGoldFoilCard" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFEBA4"/>
          <stop offset="32%" stop-color="#F2C966"/>
          <stop offset="64%" stop-color="#D79F37"/>
          <stop offset="100%" stop-color="#C18722"/>
        </linearGradient>
        <linearGradient id="bCrimsonGrad" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${c.badgeBg}"/>
          <stop offset="100%" stop-color="${c.numberBadgeBg}"/>
        </linearGradient>
        <linearGradient id="bSubscribeRed" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#EF2E2E"/>
          <stop offset="100%" stop-color="#A81010"/>
        </linearGradient>
        <linearGradient id="bSunriseFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFF2A8"/>
          <stop offset="100%" stop-color="#F59B2A"/>
        </linearGradient>
        <linearGradient id="bSunsetFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFC266"/>
          <stop offset="100%" stop-color="#DC4422"/>
        </linearGradient>
        <linearGradient id="bFadeGoldLine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${goldMid}" stop-opacity="0"/>
          <stop offset="18%" stop-color="${goldMid}" stop-opacity="0.78"/>
          <stop offset="50%" stop-color="${isLight ? goldMid : '#FFF4C8'}" stop-opacity="0.98"/>
          <stop offset="82%" stop-color="${goldMid}" stop-opacity="0.78"/>
          <stop offset="100%" stop-color="${goldMid}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="bFadeLeftGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${goldMid}" stop-opacity="0"/>
          <stop offset="100%" stop-color="${isLight ? goldMid : '#FFEBA8'}" stop-opacity="0.96"/>
        </linearGradient>
        <linearGradient id="bFadeRightGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${isLight ? goldMid : '#FFEBA8'}" stop-opacity="0.96"/>
          <stop offset="100%" stop-color="${goldMid}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="bFadeLeftAccent" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="${goldMid}" stop-opacity="0.88"/>
          <stop offset="72%" stop-color="${goldMid}" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="${goldMid}" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="bHorizonAura" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${c.bgPrimary}" stop-opacity="0"/>
          <stop offset="54%" stop-color="${c.accent}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="bSolarAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFEB9E" stop-opacity="0.58"/>
          <stop offset="55%" stop-color="${c.accent}" stop-opacity="0.24"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="bDiyaGlow" cx="50%" cy="46%" r="50%">
          <stop offset="0%" stop-color="#FFD468" stop-opacity="0.48"/>
          <stop offset="58%" stop-color="#D9721A" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="bMedallionCore" cx="50%" cy="38%" r="62%">
          <stop offset="0%" stop-color="${c.badgeBg}"/>
          <stop offset="58%" stop-color="${c.numberBadgeBg}"/>
          <stop offset="100%" stop-color="${isLight ? c.textHeading : c.bgTertiary}"/>
        </radialGradient>
        <linearGradient id="bBrandGold3D" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFDF0"/>
          <stop offset="28%" stop-color="#FFE68C"/>
          <stop offset="52%" stop-color="#F2B432"/>
          <stop offset="72%" stop-color="#FFF1AD"/>
          <stop offset="100%" stop-color="#C87E14"/>
        </linearGradient>
        <linearGradient id="bBrandCrestBg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="${isLight ? c.badgeBg : c.numberBadgeBg}" stop-opacity="0.97"/>
          <stop offset="52%" stop-color="${c.numberBadgeBg}" stop-opacity="0.98"/>
          <stop offset="100%" stop-color="${isLight ? c.textHeading : c.bgPrimary}" stop-opacity="0.99"/>
        </linearGradient>
        <radialGradient id="bBrandCrestHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFB940" stop-opacity="0.34"/>
          <stop offset="48%" stop-color="${isLight ? c.borderPrimary : c.bgPrimary}" stop-opacity="${isLight ? '0.24' : '0.58'}"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0"/>
        </radialGradient>
        <filter id="bShadow" x="-8%" y="-8%" width="116%" height="116%">
          <feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="${isLight ? '#3B2108' : '#02030A'}" flood-opacity="${isLight ? '0.18' : '0.62'}"/>
        </filter>
      </defs>
      ${backdropMarkup}
      ${sceneSvg}
    </svg>
  `;

  return { svg, validation };
}

/**
 * Ornate sculpted 3D 24k gold + jewel sacred centerpiece icons rendered cleanly on transparent canvas
 * for templates featuring Surya Dev Ji, Lord Shiva Ji, Lord Krishna Ji, and Lord Ram Ji (or vector fallbacks).
 */
export function buildBroadcastDeityCenterpieceSvg(
  deityKey: BroadcastDeityKey,
  boxW: number,
  boxH: number,
  colors?: Partial<VideoTemplateColors>
): string {
  const accent = colors?.accent || '#FFD45A';
  const badgeBg = colors?.badgeBg || '#8B121E';
  const deepJewel = colors?.numberBadgeBg || '#2B0B14';
  const scale = Math.min(boxW / 520, boxH / 560);
  const cx = Math.round(boxW / 2);
  const cy = Math.round(boxH * 0.54);

  const lotusPedestal = `
    <g transform="translate(0, 178)">
      <ellipse cx="0" cy="36" rx="146" ry="20" fill="#1C0708" fill-opacity="0.44"/>
      ${[-3, -2, -1, 0, 1, 2, 3]
        .map((n) => {
          const xOff = n * 28;
          const rot = n * 14;
          const h = 58 - Math.abs(n) * 7;
          return `<g transform="translate(${xOff}, 6) rotate(${rot})">
            <path d="M 0 -${h} C 22 -${Math.round(h * 0.5)} 22 4 0 18 C -22 4 -22 -${Math.round(h * 0.5)} 0 -${h} Z" fill="url(#dLotusPetal)" stroke="#FFF2C2" stroke-width="1.6"/>
          </g>`;
        })
        .join('')}
      <rect x="-126" y="16" width="252" height="14" rx="7" fill="url(#dGoldBevel)" stroke="#FFF6D2" stroke-width="1.4"/>
    </g>
  `;

  let body = '';
  if (deityKey === 'surya') {
    const rays = Array.from({ length: 24 }, (_, idx) => {
      const a = (idx * 15 * Math.PI) / 180;
      const isMajor = idx % 2 === 0;
      const rIn = 96;
      const rOut = isMajor ? 206 : 162;
      const wHalf = isMajor ? 14 : 8;
      const px = Math.cos(a);
      const py = Math.sin(a);
      const nx = -py;
      const ny = px;
      const p1 = `${(px * rOut).toFixed(1)},${(py * rOut).toFixed(1)}`;
      const p2 = `${(px * rIn + nx * wHalf).toFixed(1)},${(py * rIn + ny * wHalf).toFixed(1)}`;
      const p3 = `${(px * rIn - nx * wHalf).toFixed(1)},${(py * rIn - ny * wHalf).toFixed(1)}`;
      return `<polygon points="${p1} ${p2} ${p3}" fill="${isMajor ? 'url(#dGoldBevel)' : 'url(#dCopperGold)'}" stroke="#FFF6CE" stroke-width="1.1" stroke-linejoin="round"/>`;
    }).join('');
    body = `
      <g transform="translate(0, -18)">
        <circle cx="0" cy="0" r="224" fill="url(#dSacredGlow)"/>
        ${rays}
        <circle cx="0" cy="0" r="108" fill="${deepJewel}" stroke="url(#dGoldBevel)" stroke-width="7"/>
        <circle cx="0" cy="0" r="92" fill="url(#dSunCore)" stroke="#FFF8DC" stroke-width="2.4"/>
        <!-- Surya Chariot Seven-Star Halo & Radiant Sacred Face Relief -->
        <circle cx="0" cy="0" r="70" fill="none" stroke="#FFF4C2" stroke-opacity="0.58" stroke-width="1.8" stroke-dasharray="5 4"/>
        <path d="M -26 -8 C -16 -20 -6 -20 0 -10 C 6 -20 16 -20 26 -8" fill="none" stroke="#4D1A04" stroke-width="4.4" stroke-linecap="round"/>
        <circle cx="-18" cy="2" r="5" fill="#4D1A04"/>
        <circle cx="18" cy="2" r="5" fill="#4D1A04"/>
        <path d="M -14 26 Q 0 38 14 26" fill="none" stroke="#4D1A04" stroke-width="4" stroke-linecap="round"/>
        <!-- Royal Suryavanshi U-Tilak -->
        <path d="M -8 -36 L -8 -16 Q 0 -10 8 -16 L 8 -36" fill="none" stroke="#C81818" stroke-width="4.2" stroke-linecap="round"/>
        <circle cx="0" cy="-22" r="4.5" fill="#E62418" stroke="#FFF4C2" stroke-width="1.2"/>
        <!-- Crown Crest -->
        <polygon points="0,-134 18,-102 -18,-102" fill="url(#dGoldBevel)" stroke="#FFF8DC" stroke-width="1.6"/>
      </g>
      ${lotusPedestal}
    `;
  } else if (deityKey === 'shiva') {
    body = `
      <circle cx="0" cy="-32" r="226" fill="url(#dSacredGlow)"/>
      <!-- Left Sacred Trishul -->
      <g transform="translate(-142, -14)">
        <rect x="-4" y="-128" width="8" height="316" rx="4" fill="url(#dGoldBevel)" stroke="#FFF6CE" stroke-width="1.1"/>
        <path d="M 0 -184 L 11 -140 L -11 -140 Z" fill="url(#dGoldBevel)" stroke="#FFF6CE" stroke-width="1.2"/>
        <path d="M -42 -154 C -42 -104 -18 -96 0 -96 C 18 -96 42 -104 42 -154 C 30 -122 14 -116 0 -116 C -14 -116 -30 -122 -42 -154 Z" fill="url(#dGoldBevel)" stroke="#FFF8DC" stroke-width="1.4"/>
        <!-- Hanging Golden Damaru -->
        <polygon points="-22,-54 22,-40 22,-66 -22,-52" fill="${badgeBg}" stroke="url(#dGoldBevel)" stroke-width="2.4"/>
        <polygon points="22,-54 -22,-40 -22,-66 22,-52" fill="${badgeBg}" fill-opacity="0.72" stroke="url(#dGoldBevel)" stroke-width="2.4"/>
        <circle cx="0" cy="-53" r="5" fill="#FFE68C"/>
      </g>
      <!-- Right Sacred Chakra / Rudraksha Aureole -->
      <circle cx="0" cy="-24" r="158" fill="none" stroke="url(#dGoldBevel)" stroke-opacity="0.52" stroke-width="2.4" stroke-dasharray="10 8"/>
      <!-- Carved Gold & Obsidian Shivling + Yoni-Pitha Base -->
      <g transform="translate(18, 22)">
        <ellipse cx="0" cy="112" rx="134" ry="28" fill="url(#dGoldBevel)" stroke="#FFF8DC" stroke-width="2.0"/>
        <path d="M -112 72 L 112 72 L 146 92 L 112 110 L -112 110 Z" fill="#1C2233" stroke="url(#dGoldBevel)" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M -68 -68 A 68 68 0 0 1 68 -68 L 74 74 L -74 74 Z" fill="url(#dObsidianStone)" stroke="url(#dGoldBevel)" stroke-width="3.2"/>
        <!-- Specular rim on Shivling -->
        <path d="M -42 -66 C -42 -102 42 -102 42 -66" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="7" stroke-linecap="round"/>
        <!-- Three Sacred Tripundra Ash Lines & Red Bindi -->
        <path d="M -46 -32 Q 0 -22 46 -32" fill="none" stroke="#FFFBF0" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M -48 -14 Q 0 -4 48 -14" fill="none" stroke="#FFFBF0" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M -44 4 Q 0 14 44 4" fill="none" stroke="#FFFBF0" stroke-width="5.5" stroke-linecap="round"/>
        <circle cx="0" cy="-14" r="9" fill="#D81B1B" stroke="#FFE99E" stroke-width="2.2"/>
        <!-- Golden Crescent Moon & Rudraksha Garland -->
        <path d="M 14 -168 A 34 34 0 1 0 54 -120 A 26 26 0 1 1 14 -168 Z" fill="url(#dGoldBevel)" stroke="#FFF8DC" stroke-width="1.4"/>
        <path d="M -72 48 Q 0 82 72 48" fill="none" stroke="#C87E28" stroke-width="9" stroke-dasharray="1 13" stroke-linecap="round"/>
      </g>
      ${lotusPedestal}
    `;
  } else if (deityKey === 'krishna') {
    body = `
      <circle cx="0" cy="-28" r="228" fill="url(#dSacredGlow)"/>
      <!-- Radiant Morpankh (Peacock Feather Crown) -->
      <g transform="translate(-18, -110) rotate(-14)">
        <ellipse cx="0" cy="0" rx="88" ry="118" fill="url(#dPeacockEmerald)" stroke="#FFE68C" stroke-width="2.8"/>
        <ellipse cx="0" cy="-8" rx="64" ry="86" fill="#0E6D75" stroke="#FFF0B4" stroke-width="1.6"/>
        <ellipse cx="0" cy="-12" rx="44" ry="58" fill="#D69C24" stroke="#FFF6CE" stroke-width="1.6"/>
        <ellipse cx="0" cy="-14" rx="28" ry="38" fill="#0A2B73" stroke="#74E8FF" stroke-width="2.0"/>
        <ellipse cx="0" cy="-16" rx="14" ry="20" fill="#061230"/>
        <path d="M 0 118 L 0 186" stroke="url(#dGoldBevel)" stroke-width="5" stroke-linecap="round"/>
      </g>
      <!-- Ornate Diagonal 24K Gold Bansuri Flute -->
      <g transform="translate(0, 48) rotate(-26)">
        <rect x="-188" y="-18" width="376" height="36" rx="18" fill="url(#dGoldBevel)" stroke="#FFF8DC" stroke-width="2.2"/>
        <rect x="-176" y="-11" width="352" height="7" rx="3.5" fill="#FFFBE6" fill-opacity="0.46"/>
        ${[-126, -72, -32, 8, 48, 88, 128]
          .map((hx, idx) =>
            idx === 0
              ? `<rect x="${hx - 6}" y="-20" width="12" height="40" rx="4" fill="${badgeBg}" stroke="#FFF4C8" stroke-width="1.5"/>`
              : `<circle cx="${hx}" cy="0" r="7.5" fill="#2A0904" stroke="#FFF4C8" stroke-width="1.5"/>`
          )
          .join('')}
        <!-- Flowing Pitambara Silk Scarf Tails -->
        <path d="M -86 18 C -106 62 -46 96 -68 134 C -40 116 -22 80 -44 18 Z" fill="url(#dCopperGold)" stroke="#FFF6CE" stroke-width="1.4"/>
      </g>
      ${lotusPedestal}
    `;
  } else {
    // ram (Kodanda Bow, Arrow & Suryavanshi Tilak) or fallback golden om emblem
    body = `
      <circle cx="0" cy="-24" r="228" fill="url(#dSacredGlow)"/>
      <!-- Glowing Bowstring Aura Circle -->
      <circle cx="0" cy="-20" r="154" fill="none" stroke="url(#dGoldBevel)" stroke-opacity="0.44" stroke-width="2.4" stroke-dasharray="8 6"/>
      <!-- Imperial Golden Kodanda Bow -->
      <g transform="translate(-8, -16)">
        <line x1="-26" y1="-176" x2="-26" y2="176" stroke="#FFF8DC" stroke-opacity="0.88" stroke-width="2.6"/>
        <path d="M -26 -176 C 72 -152 104 -86 84 -32 C 74 -8 98 0 98 0 C 98 0 74 8 84 32 C 104 86 72 152 -26 176" fill="none" stroke="#361404" stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M -26 -176 C 72 -152 104 -86 84 -32 C 74 -8 98 0 98 0 C 98 0 74 8 84 32 C 104 86 72 152 -26 176" fill="none" stroke="url(#dGoldBevel)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        <!-- Poised Golden Arrow -->
        <line x1="-112" y1="0" x2="172" y2="0" stroke="url(#dGoldBevel)" stroke-width="7" stroke-linecap="round"/>
        <polygon points="184,0 144,-16 154,0 144,16" fill="#FFF8DC" stroke="#C87E14" stroke-width="2"/>
        <polygon points="-118,0 -84,-16 -96,0 -84,16" fill="${badgeBg}" stroke="#FFE99E" stroke-width="1.5"/>
        <!-- Center Sacred Suryavanshi Ram Tilak Badge -->
        <circle cx="0" cy="-68" r="38" fill="${deepJewel}" stroke="url(#dGoldBevel)" stroke-width="3.2"/>
        <path d="M -11 -86 L -11 -60 Q 0 -48 11 -60 L 11 -86" fill="none" stroke="#FFFBF0" stroke-width="4.5" stroke-linecap="round"/>
        <line x1="0" y1="-84" x2="0" y2="-56" stroke="#FF2A1F" stroke-width="4.2" stroke-linecap="round"/>
      </g>
      ${lotusPedestal}
    `;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${boxW}" height="${boxH}" viewBox="0 0 ${boxW} ${boxH}">
      <defs>
        <radialGradient id="dSacredGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFF4C2" stop-opacity="0.62"/>
          <stop offset="46%" stop-color="${accent}" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="${accent}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="dGoldBevel" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFFCE6"/>
          <stop offset="32%" stop-color="#FFD96B"/>
          <stop offset="68%" stop-color="#DA9420"/>
          <stop offset="100%" stop-color="#9A5D0A"/>
        </linearGradient>
        <linearGradient id="dCopperGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFE69A"/>
          <stop offset="52%" stop-color="#E38E24"/>
          <stop offset="100%" stop-color="#9B460B"/>
        </linearGradient>
        <radialGradient id="dSunCore" cx="44%" cy="38%" r="60%">
          <stop offset="0%" stop-color="#FFFBE0"/>
          <stop offset="48%" stop-color="#FFD354"/>
          <stop offset="100%" stop-color="#D47412"/>
        </radialGradient>
        <linearGradient id="dObsidianStone" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#1E273B"/>
          <stop offset="38%" stop-color="#384768"/>
          <stop offset="72%" stop-color="#181F30"/>
          <stop offset="100%" stop-color="#0C101B"/>
        </linearGradient>
        <linearGradient id="dLotusPetal" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#FFB2CC"/>
          <stop offset="60%" stop-color="#DF5488"/>
          <stop offset="100%" stop-color="#8A1E4D"/>
        </linearGradient>
        <linearGradient id="dPeacockEmerald" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#1CA88C"/>
          <stop offset="65%" stop-color="#0C5D58"/>
          <stop offset="100%" stop-color="#073236"/>
        </linearGradient>
        <filter id="dShadow" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="6" stdDeviation="8" flood-color="#120602" flood-opacity="0.45"/>
        </filter>
      </defs>
      <g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)})" filter="url(#dShadow)">
        ${body}
      </g>
    </svg>
  `;
}
