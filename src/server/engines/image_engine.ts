import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import sharp, { OverlayOptions } from 'sharp';
import {
  buildBroadcastBackdropDecorSvg,
  buildBroadcastDeityCenterpieceSvg,
  buildBroadcastZodiacWheelMarkup,
  getBroadcastStageGeometry,
  getBroadcastThreeSignSlots,
} from '../../shared/broadcastReelComposer';
import {
  BACKDROP_SCENE_PREFIX_MAP,
  BackdropSceneKey,
  BroadcastDeityKey,
  BroadcastReelMeta,
  buildTemplateDecorSvg,
  buildTemplateFrameSvg,
  buildTemplateParticlesSvg,
  buildTemplateSlideSvg,
  computeAndValidateSlideLayout,
  DesignSlideInput,
  isBroadcastTemplate,
  LayoutValidationReport,
  resolveTemplateBackdropKey,
  resolveVideoTemplate,
  SlideStage,
  VideoTemplateConfig,
  VideoTemplateId,
} from '../../shared/videoDesignSystem';
import { config } from '../config';
import { resolveConfinedPath } from '../core/security';
import { FrameStyleId } from './frame_templates';
import { getVisualTheme, VisualTheme } from './theme_engine';

export type CreativeFormat =
  | 'instagram_poster'
  | 'youtube_thumbnail'
  | 'facebook_creative'
  | 'carousel_slide'
  | 'zodiac_card'
  | 'numerology_card'
  | 'panchang_card';

export interface CreativeDimensions {
  width: number;
  height: number;
}

export interface SlideBarMetric {
  label: string;
  score: number;
}

export interface SlideRingGauge {
  label: string;
  value: string;
  percent: number;
}

export function getCreativeDimensions(format: CreativeFormat): CreativeDimensions {
  switch (format) {
    case 'instagram_poster':
    case 'carousel_slide':
      return { width: 1080, height: 1350 };
    case 'youtube_thumbnail':
      return { width: 1280, height: 720 };
    case 'facebook_creative':
      return { width: 1200, height: 630 };
    case 'zodiac_card':
    case 'numerology_card':
    case 'panchang_card':
    default:
      return { width: 1080, height: 1080 };
  }
}

export function measureVisualWidthUnits(text: string): number {
  let units = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0) || 0;
    if (ch === ' ') {
      units += 0.36;
    } else if (
      (code >= 0x0900 && code <= 0x0903) ||
      (code >= 0x093a && code <= 0x094f) ||
      (code >= 0x0951 && code <= 0x0957) ||
      (code >= 0x0962 && code <= 0x0963) ||
      code === 0x200d ||
      code === 0x200c
    ) {
      units += 0.22;
    } else if (code >= 0x0904 && code <= 0x097f) {
      units += 0.94;
    } else if (code >= 65 && code <= 90) {
      units += 0.78;
    } else if ((code >= 97 && code <= 122) || (code >= 48 && code <= 57)) {
      units += 0.62;
    } else {
      units += 0.68;
    }
  }
  return units;
}

export function wrapTextLinesWithOverflow(
  text: string,
  maxCharsPerLine: number,
  maxLines = 8
): { lines: string[]; truncated: boolean } {
  const words = text.replace(/\n+/g, ' ').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  let truncated = false;
  const maxUnits = maxCharsPerLine * 0.92;

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const candidate = current ? `${current} ${w}` : w;
    if (current && measureVisualWidthUnits(candidate) > maxUnits) {
      lines.push(current.trim());
      current = w;
      if (lines.length >= maxLines) {
        truncated = true;
        break;
      }
    } else {
      current = candidate;
    }
  }
  if (!truncated && current && lines.length < maxLines) {
    lines.push(current.trim());
  } else if (truncated && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] = last.length > 3 ? `${last.slice(0, Math.max(4, last.length - 3))}...` : `${last}...`;
  }
  return { lines, truncated };
}

export function buildSlideSvg(params: {
  width: number;
  height: number;
  theme: VisualTheme;
  templateId?: VideoTemplateId;
  frameStyle?: FrameStyleId;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  stage?: SlideStage;
  kicker: string;
  headline: string;
  bodyText: string;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SlideBarMetric[];
  highlightRing?: SlideRingGauge;
  badgeText?: string;
  footerLeft: string;
  footerRight: string;
  slideIndex?: number;
  totalSlides?: number;
  transparentBackdrop?: boolean;
  fullyTransparent?: boolean;
  omitStaticBorder?: boolean;
  broadcastMeta?: BroadcastReelMeta;
  useRasterAssets?: boolean;
}): string {
  const template = resolveVideoTemplate(params.templateId || params.theme?.name);
  const slide: DesignSlideInput = {
    kicker: params.kicker,
    headline: params.headline,
    bodyText: params.bodyText,
    signOrNumber: params.signOrNumber,
    heroNumber: params.heroNumber,
    heroNumberLabel: params.heroNumberLabel,
    closingMessage: params.closingMessage,
    stage: params.stage,
    metrics: params.metrics,
    bars: params.bars,
    highlightRing: params.highlightRing,
    badgeText: params.badgeText,
    broadcastMeta: params.broadcastMeta,
  };
  return buildTemplateSlideSvg({
    width: params.width,
    height: params.height,
    template,
    slide,
    footerLeft: params.footerLeft,
    footerRight: params.footerRight,
    slideIndex: params.slideIndex,
    totalSlides: params.totalSlides,
    transparentBackdrop: params.transparentBackdrop,
    fullyTransparent: params.fullyTransparent,
    omitDecorAndBorder: params.omitStaticBorder,
    useRasterAssets: params.useRasterAssets,
  }).svg;
}

export function validateSlideLayoutForTemplate(params: {
  width: number;
  height: number;
  templateId?: VideoTemplateId | string;
  slide: DesignSlideInput;
}): LayoutValidationReport {
  const template = resolveVideoTemplate(params.templateId);
  return computeAndValidateSlideLayout({
    width: params.width,
    height: params.height,
    template,
    slide: params.slide,
  }).validation;
}

export async function renderDynamicGoldenFrameBuffer(
  width: number,
  height: number,
  theme: VisualTheme,
  _frameStyle: FrameStyleId = 'temple_toran',
  templateId?: VideoTemplateId
): Promise<Buffer> {
  const template = resolveVideoTemplate(templateId || theme.name);
  const svg = buildTemplateFrameSvg(width, height, template);
  return sharp(Buffer.from(svg, 'utf-8')).png().toBuffer();
}

export async function renderTemplateRotatingDecorBuffer(
  width: number,
  height: number,
  templateId?: VideoTemplateId | string
): Promise<{ buffer: Buffer; size: number; centerOffsetX: number; centerOffsetY: number }> {
  const template = resolveVideoTemplate(templateId);

  if (isBroadcastTemplate(template)) {
    const geom = getBroadcastStageGeometry(width, height);
    const size = geom.spriteSize;
    const isLight = template.colors.isLightTheme;
    if (cachedRashiWheelPath === undefined) cachedRashiWheelPath = findAssetImage('vedic_rashi_chakra_wheel');
    if (cachedRashiWheelPath && fs.existsSync(cachedRashiWheelPath)) {
      const buffer = await renderRashiChakraWheelSprite(cachedRashiWheelPath, size, isLight);
      return {
        buffer,
        size,
        centerOffsetX: Math.round(geom.wheelCx - size / 2),
        centerOffsetY: Math.round(geom.wheelCy - size / 2),
      };
    }
    if (cachedMandalaPath === undefined) cachedMandalaPath = findAssetImage('dashamarg_emblem');
    if (cachedMandalaPath && fs.existsSync(cachedMandalaPath)) {
      const buffer = await renderGoldMandalaTransparentSprite(cachedMandalaPath, size);
      return {
        buffer,
        size,
        centerOffsetX: Math.round(geom.wheelCx - size / 2),
        centerOffsetY: Math.round(geom.wheelCy - size / 2),
      };
    }
    const svg = buildTemplateDecorSvg(size, size, template, { isSprite: true });
    const buffer = await sharp(Buffer.from(svg, 'utf-8')).png().toBuffer();
    return {
      buffer,
      size,
      centerOffsetX: Math.round(geom.wheelCx - size / 2),
      centerOffsetY: Math.round(geom.wheelCy - size / 2),
    };
  }

  let size = Math.round(Math.min(width, height) * 0.78);
  if (size % 2 !== 0) size += 1;
  // Render decor centered cleanly inside the square sprite for rotation
  const inner = buildTemplateDecorSvg(size, size, {
    ...template,
  });
  // Shift vertical center inside square svg to exact middle (size/2) for seamless FFmpeg rotation
  const cyFromBuilder = Math.round(size * 0.44);
  const cyTarget = Math.round(size / 2);
  const deltaY = cyTarget - cyFromBuilder;
  const centeredSvg = inner.replace(
    `viewBox="0 0 ${size} ${size}">`,
    `viewBox="0 0 ${size} ${size}"><g transform="translate(0, ${deltaY})">`
  ).replace('</svg>', '</g></svg>');

  const buffer = await sharp(Buffer.from(centeredSvg, 'utf-8')).png().toBuffer();
  const centerOffsetX = Math.round((width - size) / 2);
  const centerOffsetY = Math.round(height * 0.44 - size / 2);
  return { buffer, size, centerOffsetX, centerOffsetY };
}

export async function renderGoldenGlintBuffer(accentHex: string): Promise<Buffer> {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="260" height="16" viewBox="0 0 260 16">
      <defs>
        <radialGradient id="flare" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.98"/>
          <stop offset="35%" stop-color="#FFF0BE" stop-opacity="0.78"/>
          <stop offset="70%" stop-color="${accentHex}" stop-opacity="0.30"/>
          <stop offset="100%" stop-color="${accentHex}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <ellipse cx="130" cy="8" rx="122" ry="6.5" fill="url(#flare)"/>
    </svg>
  `;
  return sharp(Buffer.from(svg, 'utf-8')).png().toBuffer();
}

export async function renderGoldenParticleSheetBuffer(
  width: number,
  height: number,
  templateId?: VideoTemplateId | string
): Promise<Buffer> {
  const template = resolveVideoTemplate(templateId);
  const svg = buildTemplateParticlesSvg(width, height, template);
  return sharp(Buffer.from(svg, 'utf-8')).png().toBuffer();
}

let cachedStarfieldPath: string | null | undefined;
const cachedBackdropPathMap = new Map<BackdropSceneKey, string | null>();

function resolveBackdropImagePath(backdropKey: BackdropSceneKey, fallbackLight: boolean): string | null {
  if (!cachedBackdropPathMap.has(backdropKey)) {
    const prefix = BACKDROP_SCENE_PREFIX_MAP[backdropKey];
    const found =
      findAssetImage(prefix) ||
      (fallbackLight
        ? findAssetImage('vedic_light_temple_stage_bg')
        : findAssetImage('vedic_broadcast_stage_bg') || findAssetImage('vedic_cosmic_temple_bg'));
    cachedBackdropPathMap.set(backdropKey, found);
  }
  return cachedBackdropPathMap.get(backdropKey) || null;
}
let cachedMandalaPath: string | null | undefined;
let cachedRashiWheelPath: string | null | undefined;
let cachedGoldFoilPath: string | null | undefined;
let cachedDiyaPath: string | null | undefined;
const cachedDeityAssetMap = new Map<string, string | null>();
const mandalaSpriteCache = new Map<string, Buffer>();
const rashiWheelCache = new Map<string, Buffer>();
const emblemCutoutCache = new Map<string, Buffer>();
const goldFoilCache = new Map<string, Buffer>();
const diyaCutoutCache = new Map<string, Buffer>();

/**
 * Luminance-keys the engraved antique gold celestial wheel (`dashamarg_emblem`) onto a pure RGBA
 * transparent circle with soft radial feather so it rotates cleanly behind Lord Ganesh Ji with zero square edges.
 */
async function renderGoldMandalaTransparentSprite(sourcePath: string, size: number): Promise<Buffer> {
  const key = `${sourcePath}|${size}`;
  const cached = mandalaSpriteCache.get(key);
  if (cached) return cached;

  const { data: raw } = await sharp(sourcePath)
    .resize(size, size, { fit: 'cover', position: 'center' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const half = size / 2;
  const maxR = half * 0.96;
  const innerFadeR = half * 0.78;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = raw[idx];
      const g = raw[idx + 1];
      const b = raw[idx + 2];
      // Background is deep cool navy [14, 25, 45]; warm engraved gold has R >= G > B.
      const warmSignal = Math.max(0, Math.min(255, Math.max(r, g) - Math.min(b, 55) * 0.65 - 12));
      const lum = Math.max(0, 0.45 * r + 0.45 * g + 0.1 * b - 24);
      const signal = Math.max(warmSignal, lum);
      const dx = x - half;
      const dy = y - half;
      const dist = Math.hypot(dx, dy);
      let radialMask = 1;
      if (dist >= maxR) radialMask = 0;
      else if (dist > innerFadeR) radialMask = (maxR - dist) / (maxR - innerFadeR);

      const alpha = Math.max(0, Math.min(255, Math.round(Math.min(1, signal / 96) * 218 * radialMask)));
      // Lift warm 24k antique gold brilliance so the wheel harmonizes with Lord Ganesh Ji & warm temple firelight
      raw[idx] = Math.min(255, Math.round(r * 1.32 + 34));
      raw[idx + 1] = Math.min(255, Math.round(g * 1.18 + 18));
      raw[idx + 2] = Math.min(255, Math.round(b * 0.72));
      raw[idx + 3] = alpha;
    }
  }

  const out = await sharp(raw, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 5 })
    .toBuffer();
  if (mandalaSpriteCache.size > 6) {
    const first = mandalaSpriteCache.keys().next().value;
    if (first) mandalaSpriteCache.delete(first);
  }
  mandalaSpriteCache.set(key, out);
  return out;
}

export function resolveBroadcastDiyaPath(): string | null {
  if (cachedDiyaPath === undefined) {
    cachedDiyaPath = findAssetImage('vedic_gold_diya_lamp');
  }
  return cachedDiyaPath;
}

const VALID_ZODIAC_ASSET_KEYS = new Set([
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

function resolveBroadcastEmblemAssetPath(emblemKey: string): string | null {
  const key = (emblemKey || '').trim().toLowerCase();
  if (key.startsWith('mulank-')) {
    return findAssetImage('zodiac_3d_numerology_ring');
  }
  if (key === 'panchang' || key === 'daily') {
    return findAssetImage('zodiac_3d_panchang');
  }
  if (VALID_ZODIAC_ASSET_KEYS.has(key)) {
    return findAssetImage(`zodiac_3d_${key}`);
  }
  return findAssetImage('zodiac_3d_panchang');
}

async function renderRashiChakraWheelSprite(sourcePath: string, size: number, isLight = false): Promise<Buffer> {
  const key = `${sourcePath}|${size}|${isLight ? 'L' : 'D'}`;
  const cached = rashiWheelCache.get(key);
  if (cached) return cached;

  const { data: raw } = await sharp(sourcePath)
    .resize(size, size, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const half = size / 2;
  const maxR = half * 0.96;
  const fadeR = half * 0.84;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const r = raw[idx];
      const g = raw[idx + 1];
      const b = raw[idx + 2];
      const maxC = Math.max(r, g, b);
      const dist = Math.hypot(x - half, y - half);
      let radial = 1;
      if (dist >= maxR) radial = 0;
      else if (dist > fadeR) radial = (maxR - dist) / (maxR - fadeR);
      const lumAlpha = maxC <= 18 ? 0 : Math.min(1, (maxC - 18) / 52);
      if (isLight) {
        // Burnished antique bronze-gold strokes so the wheel stands out richly against ivory marble
        raw[idx] = Math.min(255, Math.round(r * 0.78 + 16));
        raw[idx + 1] = Math.min(255, Math.round(g * 0.62 + 8));
        raw[idx + 2] = Math.min(255, Math.round(b * 0.24));
        raw[idx + 3] = Math.max(0, Math.min(255, Math.round(lumAlpha * radial * 212)));
      } else {
        raw[idx] = Math.min(255, Math.round(r * 1.12));
        raw[idx + 1] = Math.min(255, Math.round(g * 1.1));
        raw[idx + 2] = Math.min(255, Math.round(b * 1.15));
        raw[idx + 3] = Math.max(0, Math.min(255, Math.round(lumAlpha * radial * 238)));
      }
    }
  }

  const out = await sharp(raw, { raw: { width: size, height: size, channels: 4 } })
    .png({ compressionLevel: 5 })
    .toBuffer();
  if (rashiWheelCache.size > 8) {
    const first = rashiWheelCache.keys().next().value;
    if (first) rashiWheelCache.delete(first);
  }
  rashiWheelCache.set(key, out);
  return out;
}

async function renderBroadcastEmblemCutoutBox(emblemKey: string, boxW: number, boxH: number): Promise<Buffer | null> {
  const sourcePath = resolveBroadcastEmblemAssetPath(emblemKey);
  if (!sourcePath || !fs.existsSync(sourcePath)) return null;
  const cacheKey = `${sourcePath}|${boxW}x${boxH}`;
  const cached = emblemCutoutCache.get(cacheKey);
  if (cached) return cached;

  const { data: raw } = await sharp(sourcePath)
    .resize(boxW, boxH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const half = Math.min(boxW, boxH) / 2;
  const cx = boxW / 2;
  const cy = boxH / 2;
  for (let y = 0; y < boxH; y++) {
    for (let x = 0; x < boxW; x++) {
      const idx = (y * boxW + x) * 4;
      const r = raw[idx];
      const g = raw[idx + 1];
      const b = raw[idx + 2];
      const maxC = Math.max(r, g, b);
      const distNorm = Math.hypot(x - cx, y - cy) / half;
      const radial = distNorm > 0.88 ? Math.max(0, 1 - (distNorm - 0.88) / 0.12) : 1;
      const lumAlpha = maxC <= 12 ? 0 : Math.min(1, (maxC - 12) / 42);
      raw[idx + 3] = Math.round(raw[idx + 3] * lumAlpha * radial);
    }
  }

  const out = await sharp(raw, { raw: { width: boxW, height: boxH, channels: 4 } })
    .png({ compressionLevel: 5 })
    .toBuffer();
  if (emblemCutoutCache.size > 16) {
    const first = emblemCutoutCache.keys().next().value;
    if (first) emblemCutoutCache.delete(first);
  }
  emblemCutoutCache.set(cacheKey, out);
  return out;
}

async function renderBroadcastGoldFoilBannerBuffer(boxW: number, boxH: number): Promise<Buffer | null> {
  if (cachedGoldFoilPath === undefined) {
    cachedGoldFoilPath = findAssetImage('vedic_gold_foil_banner');
  }
  if (!cachedGoldFoilPath || !fs.existsSync(cachedGoldFoilPath)) return null;
  const cacheKey = `${cachedGoldFoilPath}|${boxW}x${boxH}`;
  const cached = goldFoilCache.get(cacheKey);
  if (cached) return cached;

  const meta = await sharp(cachedGoldFoilPath).metadata();
  const srcW = meta.width || 1376;
  const srcH = meta.height || 768;
  // Extract the pure hammered 24k gold core without outer or inner brushstroke edges
  const cropLeft = Math.round(srcW * 0.19);
  const cropTop = Math.round(srcH * 0.33);
  const cropW = Math.max(1, Math.round(srcW * 0.60));
  const cropH = Math.max(1, Math.round(srcH * 0.35));

  const innerW = Math.max(16, boxW - 4);
  const innerH = Math.max(16, boxH - 4);
  const foilInner = await sharp(cachedGoldFoilPath)
    .extract({ left: cropLeft, top: cropTop, width: cropW, height: cropH })
    .resize(innerW, innerH, { fit: 'cover', position: 'center' })
    .modulate({ brightness: 1.08, saturation: 1.12 })
    .png()
    .toBuffer();

  const maskSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${boxW}" height="${boxH}" viewBox="0 0 ${boxW} ${boxH}">
      <rect x="2" y="2" width="${innerW}" height="${innerH}" rx="14" fill="#FFFFFF"/>
    </svg>
  `;

  const out = await sharp({
    create: {
      width: boxW,
      height: boxH,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      { input: foilInner, left: 2, top: 2, blend: 'over' },
      { input: Buffer.from(maskSvg, 'utf-8'), blend: 'dest-in' },
    ])
    .png({ compressionLevel: 5 })
    .toBuffer();
  if (goldFoilCache.size > 6) {
    const first = goldFoilCache.keys().next().value;
    if (first) goldFoilCache.delete(first);
  }
  goldFoilCache.set(cacheKey, out);
  return out;
}

/**
 * Keys the photorealistic antique brass Diya lamp from its pure pitch-black background
 * using smooth luminance-keying so the glowing golden flame radiates organically over the Remedy card.
 */
export async function renderBroadcastDiyaCutoutBoxBuffer(params: {
  boxW: number;
  boxH: number;
  sourcePath: string;
}): Promise<Buffer> {
  const { boxW, boxH, sourcePath } = params;
  const key = `${sourcePath}|${boxW}x${boxH}`;
  const cached = diyaCutoutCache.get(key);
  if (cached) return cached;

  const { data: raw } = await sharp(sourcePath)
    .resize(boxW, boxH, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const half = Math.min(boxW, boxH) / 2;
  const cx = boxW / 2;
  const cy = boxH / 2;
  for (let y = 0; y < boxH; y++) {
    for (let x = 0; x < boxW; x++) {
      const idx = (y * boxW + x) * 4;
      const r = raw[idx];
      const g = raw[idx + 1];
      const b = raw[idx + 2];
      const maxC = Math.max(r, g, b);
      // Soft radial edge feather keeps any faint bottom reflection organic without a box seam
      const distNorm = Math.hypot(x - cx, y - cy) / half;
      const radial = distNorm > 0.84 ? Math.max(0, 1 - (distNorm - 0.84) / 0.16) : 1;
      const lumAlpha = maxC <= 12 ? 0 : Math.min(1, (maxC - 12) / 56);
      raw[idx + 3] = Math.round(raw[idx + 3] * lumAlpha * radial);
    }
  }

  const out = await sharp(raw, { raw: { width: boxW, height: boxH, channels: 4 } })
    .png({ compressionLevel: 5 })
    .toBuffer();
  if (diyaCutoutCache.size > 6) {
    const first = diyaCutoutCache.keys().next().value;
    if (first) diyaCutoutCache.delete(first);
  }
  diyaCutoutCache.set(key, out);
  return out;
}

export async function renderBroadcastDiyaBuffer(params: {
  width: number;
  height: number;
}): Promise<Buffer | null> {
  const geom = getBroadcastStageGeometry(params.width, params.height);
  if (!geom.diyaBox) return null;
  const diyaPath = resolveBroadcastDiyaPath();
  if (!diyaPath || !fs.existsSync(diyaPath)) return null;

  const boxPng = await renderBroadcastDiyaCutoutBoxBuffer({
    boxW: geom.diyaBox.boxW,
    boxH: geom.diyaBox.boxH,
    sourcePath: diyaPath,
  });

  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: boxPng, left: geom.diyaBox.x, top: geom.diyaBox.y, blend: 'over' }])
    .png({ compressionLevel: 5 })
    .toBuffer();
}

function findAssetImage(prefix: string): string | null {
  const dir = path.resolve(process.cwd(), 'src/assets/images');
  if (!fs.existsSync(dir)) return null;
  const match = fs.readdirSync(dir).find((f) => f.startsWith(prefix) && /\.(jpg|jpeg|png)$/i.test(f));
  return match ? path.join(dir, match) : null;
}

const DEITY_ASSET_PREFIX_MAP: Partial<Record<BroadcastDeityKey, string>> = {
  ganesh: 'vedic_ganesh_centerpiece',
  laxmi: 'deity_laxmi_mata',
  hanuman: 'deity_hanuman_ji',
  vishnu: 'deity_vishnu_ji',
  brahma: 'deity_brahma_ji',
  shera_wali: 'deity_shera_wali_mata',
};

export const SCULPTED_VECTOR_DEITIES = new Set<BroadcastDeityKey>(['surya', 'shiva', 'krishna', 'ram']);

function findDeityImageAsset(deityKey: BroadcastDeityKey): string | null {
  const prefix = DEITY_ASSET_PREFIX_MAP[deityKey];
  if (!prefix) return null;
  if (!cachedDeityAssetMap.has(prefix)) {
    const found =
      findAssetImage(prefix) ||
      (deityKey === 'ganesh' ? findAssetImage('indian_astrology_anchor') : null);
    cachedDeityAssetMap.set(prefix, found);
  }
  return cachedDeityAssetMap.get(prefix) || null;
}

export function resolveBroadcastAnchorPath(
  db?: Database.Database | null,
  presenterAssetId?: number | null,
  deityKey?: BroadcastDeityKey | null
): { filePath: string; isCustomUpload: boolean } | null {
  let effectiveId = presenterAssetId ?? null;
  if (effectiveId === null && db) {
    try {
      const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('videoDesign') as
        | { value: string }
        | undefined;
      if (row) {
        const parsed = JSON.parse(row.value) as { presenterAssetId?: number | null };
        if (typeof parsed.presenterAssetId === 'number') {
          effectiveId = parsed.presenterAssetId;
        }
      }
    } catch {
      // ignore parse fallback
    }
  }

  if (effectiveId && db) {
    const row = db
      .prepare(`SELECT file_path FROM media_assets WHERE id = ? AND asset_type = 'presenter_portrait'`)
      .get(effectiveId) as { file_path: string } | undefined;
    if (row) {
      const confined = resolveConfinedPath(config.brandingDir, row.file_path);
      if (confined && fs.existsSync(confined)) {
        return { filePath: confined, isCustomUpload: true };
      }
    }
  }

  const effectiveDeity: BroadcastDeityKey = deityKey || 'ganesh';
  if (SCULPTED_VECTOR_DEITIES.has(effectiveDeity)) {
    return null;
  }

  const deityPath = findDeityImageAsset(effectiveDeity);
  if (deityPath && fs.existsSync(deityPath)) {
    return { filePath: deityPath, isCustomUpload: false };
  }
  return null;
}

export function getBroadcastAnchorBox(width: number, height: number): {
  x: number;
  y: number;
  boxW: number;
  boxH: number;
} {
  return getBroadcastStageGeometry(width, height).centerpieceBox;
}

const presenterCutoutCache = new Map<string, Buffer>();

/**
 * Produces a clean RGBA cutout of the deity centerpiece / presenter portrait at (boxW x boxH).
 * Keys out dark pitch-black/slate backdrops via edge-seeded BFS flood fill with gentle defringing
 * so deities float crisply over both dark jewel backdrops and sunlit ivory marble templates.
 */
export async function renderBroadcastPresenterCutoutBoxBuffer(params: {
  boxW: number;
  boxH: number;
  sourcePath: string;
  forLightBackdrop?: boolean;
}): Promise<Buffer> {
  const { boxW, boxH, sourcePath, forLightBackdrop = false } = params;
  const stat = fs.statSync(sourcePath);
  const cacheKey = `${sourcePath}|${boxW}x${boxH}|${stat.mtimeMs}|${forLightBackdrop ? 'L' : 'D'}`;
  const cached = presenterCutoutCache.get(cacheKey);
  if (cached) return cached;

  const { data: rawRgba } = await sharp(sourcePath)
    .rotate()
    .resize(boxW, boxH, {
      fit: 'contain',
      position: 'bottom',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const totalPx = boxW * boxH;
  const cornerIdx = (x: number, y: number) => (y * boxW + x) * 4;
  const isDarkBackdropPixel = (idx: number) => {
    const r = rawRgba[idx];
    const g = rawRgba[idx + 1];
    const b = rawRgba[idx + 2];
    const a = rawRgba[idx + 3];
    if (a < 235) return true;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (forLightBackdrop) {
      return (
        (maxC <= 68 && b >= r && (b - r >= 1 || maxC <= 38)) ||
        (maxC <= 36 && maxC - minC <= 18)
      );
    }
    // Clears pure obsidian-black / cool slate studio backgrounds while stopping cleanly at warm gold/skin/crimson
    return (maxC <= 64 && b >= r && (b - r >= 1 || maxC <= 28)) || (maxC <= 22 && r <= 14);
  };

  const cornersOpaqueDark =
    isDarkBackdropPixel(cornerIdx(4, 4)) && isDarkBackdropPixel(cornerIdx(boxW - 5, 4));

  let cutoutPng: Buffer;

  if (cornersOpaqueDark) {
    // Edge-seeded BFS flood fill across connected dark studio/obsidian pixels
    const bgVisited = new Uint8Array(totalPx);
    const queue = new Int32Array(totalPx);
    let head = 0;
    let tail = 0;

    const trySeed = (x: number, y: number) => {
      if (x < 0 || x >= boxW || y < 0 || y >= boxH) return;
      const p = y * boxW + x;
      if (bgVisited[p]) return;
      if (isDarkBackdropPixel(p * 4)) {
        bgVisited[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < boxW; x++) {
      trySeed(x, 0);
      trySeed(x, boxH - 1);
    }
    for (let y = 0; y < boxH; y++) {
      trySeed(0, y);
      trySeed(boxW - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % boxW;
      const y = (p - x) / boxW;
      if (x > 0) trySeed(x - 1, y);
      if (x + 1 < boxW) trySeed(x + 1, y);
      if (y > 0) trySeed(x, y - 1);
      if (y + 1 < boxH) trySeed(x, y + 1);
    }

    // Build single-channel alpha matte and softly feather edges
    const matteRaw = Buffer.alloc(totalPx);
    for (let p = 0; p < totalPx; p++) {
      matteRaw[p] = bgVisited[p] ? 0 : 255;
    }

    const { data: featheredMatte, info: featheredInfo } = await sharp(matteRaw, {
      raw: { width: boxW, height: boxH, channels: 1 },
    })
      .blur(forLightBackdrop ? 1.6 : 1.4)
      .toColourspace('b-w')
      .raw()
      .toBuffer({ resolveWithObject: true });
    const fChan = featheredInfo.channels || 1;

    // Gentle bottom horizon blend so the lotus pedestal rests organically above the dividing line
    const bottomFadeStart = Math.round(boxH * 0.93);
    for (let y = 0; y < boxH; y++) {
      const botFactor = y >= bottomFadeStart ? Math.max(0, (boxH - 1 - y) / Math.max(1, boxH - bottomFadeStart)) : 1;
      for (let x = 0; x < boxW; x++) {
        const p = y * boxW + x;
        let alpha = featheredMatte[p * fChan];
        alpha = Math.round(alpha * botFactor);
        if (forLightBackdrop && alpha > 0 && alpha < 232) {
          const r = rawRgba[p * 4];
          const g = rawRgba[p * 4 + 1];
          const b = rawRgba[p * 4 + 2];
          const maxC = Math.max(r, g, b);
          if (maxC < 48) {
            alpha = Math.round(alpha * Math.max(0, (maxC - 10) / 38));
          }
        }
        rawRgba[p * 4 + 3] = Math.min(rawRgba[p * 4 + 3], alpha);
      }
    }

    cutoutPng = await sharp(rawRgba, { raw: { width: boxW, height: boxH, channels: 4 } })
      .png({ compressionLevel: 5 })
      .toBuffer();
  } else {
    // Custom PNG with transparency or non-dark backdrop: preserve existing alpha with gentle corner edge feather
    const portraitBuf = await sharp(rawRgba, { raw: { width: boxW, height: boxH, channels: 4 } })
      .png()
      .toBuffer();
    const maskSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${boxW}" height="${boxH}" viewBox="0 0 ${boxW} ${boxH}">
        <defs>
          <radialGradient id="studioVignette" cx="50%" cy="48%" r="54%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
            <stop offset="76%" stop-color="#FFFFFF" stop-opacity="0.98"/>
            <stop offset="92%" stop-color="#FFFFFF" stop-opacity="0.58"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <rect width="${boxW}" height="${boxH}" rx="36" fill="url(#studioVignette)"/>
      </svg>
    `;
    cutoutPng = await sharp(portraitBuf)
      .composite([{ input: Buffer.from(maskSvg, 'utf-8'), blend: 'dest-in' }])
      .png({ compressionLevel: 5 })
      .toBuffer();
  }

  if (presenterCutoutCache.size > 24) {
    const firstKey = presenterCutoutCache.keys().next().value;
    if (firstKey) presenterCutoutCache.delete(firstKey);
  }
  presenterCutoutCache.set(cacheKey, cutoutPng);
  return cutoutPng;
}

/**
 * Renders the Broadcast Anchor Portrait pre-sized & cleanly matted into full-frame RGBA
 * so the sacred figure frames cleanly behind the mid-divider and beside the Panchang sidebar.
 */
export async function renderBroadcastPresenterBuffer(params: {
  width: number;
  height: number;
  sourcePath: string;
  forLightBackdrop?: boolean;
}): Promise<Buffer> {
  const box = getBroadcastAnchorBox(params.width, params.height);
  const featheredPortrait = await renderBroadcastPresenterCutoutBoxBuffer({
    boxW: box.boxW,
    boxH: box.boxH,
    sourcePath: params.sourcePath,
    forLightBackdrop: params.forLightBackdrop,
  });

  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: featheredPortrait, left: box.x, top: box.y, blend: 'over' }])
    .png({ compressionLevel: 5 })
    .toBuffer();
}

/**
 * Renders either the custom uploaded presenter portrait, the template's photorealistic deity cutout PNG,
 * or the sculpted 3D SVG centerpiece (for Surya, Shiva, Krishna, Ram) onto full-frame transparent RGBA.
 */
export async function renderBroadcastCenterpieceBuffer(params: {
  width: number;
  height: number;
  template: VideoTemplateConfig;
  db?: Database.Database | null;
  presenterAssetId?: number | null;
  presenterPath?: string | null;
}): Promise<Buffer | null> {
  const box = getBroadcastAnchorBox(params.width, params.height);
  const explicitPath = params.presenterPath && fs.existsSync(params.presenterPath) ? params.presenterPath : null;
  const resolved = explicitPath
    ? { filePath: explicitPath, isCustomUpload: true }
    : resolveBroadcastAnchorPath(params.db, params.presenterAssetId, params.template.deityKey);

  if (resolved && fs.existsSync(resolved.filePath)) {
    return renderBroadcastPresenterBuffer({
      width: params.width,
      height: params.height,
      sourcePath: resolved.filePath,
      forLightBackdrop: params.template.colors.isLightTheme,
    });
  }

  const sculptedSvg = buildBroadcastDeityCenterpieceSvg(
    params.template.deityKey,
    box.boxW,
    box.boxH,
    params.template.colors
  );
  const sculptedPng = await sharp(Buffer.from(sculptedSvg, 'utf-8')).png({ compressionLevel: 5 }).toBuffer();

  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: sculptedPng, left: box.x, top: box.y, blend: 'over' }])
    .png({ compressionLevel: 5 })
    .toBuffer();
}

/**
 * Renders template-calibrated backdrop buffer (clean parchment/stone luminous gradient for Light Templates,
 * rich palette-tinted starfield + vignette for Dark Templates).
 */
export async function renderAnimatedBackdropBuffer(params: {
  width: number;
  height: number;
  theme: VisualTheme;
  templateId?: VideoTemplateId;
  includeStaticDecor?: boolean;
}): Promise<Buffer> {
  const template: VideoTemplateConfig = resolveVideoTemplate(params.templateId || params.theme.name);
  const c = template.colors;

  if (isBroadcastTemplate(template)) {
    const isLight = c.isLightTheme;
    const layers: OverlayOptions[] = [];

    const backdropKey = resolveTemplateBackdropKey(template);
    const backdropPath = resolveBackdropImagePath(backdropKey, isLight);

    if (isLight) {
      const lightTintSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
          <defs>
            <linearGradient id="lbg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${c.bgPrimary}"/>
              <stop offset="52%" stop-color="${c.bgSecondary}"/>
              <stop offset="100%" stop-color="${c.bgTertiary}"/>
            </linearGradient>
          </defs>
          <rect width="${params.width}" height="${params.height}" fill="url(#lbg)"/>
        </svg>
      `;
      layers.push({ input: Buffer.from(lightTintSvg, 'utf-8'), blend: 'over' });

      if (backdropPath && fs.existsSync(backdropPath)) {
        const lightStageBuf = await sharp(backdropPath)
          .resize(params.width, params.height, { fit: 'cover', position: 'center' })
          .modulate({ brightness: 1.03, saturation: 0.96 })
          .ensureAlpha(0.78)
          .png()
          .toBuffer();
        layers.push({ input: lightStageBuf, blend: 'over' });

        // Gentle theme wash so each light palette stays distinct while preserving the architectural scene
        const washSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
            <defs>
              <linearGradient id="lwash" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="${c.bgPrimary}" stop-opacity="0.28"/>
                <stop offset="50%" stop-color="${c.bgSecondary}" stop-opacity="0.16"/>
                <stop offset="100%" stop-color="${c.bgTertiary}" stop-opacity="0.32"/>
              </linearGradient>
            </defs>
            <rect width="${params.width}" height="${params.height}" fill="url(#lwash)"/>
          </svg>
        `;
        layers.push({ input: Buffer.from(washSvg, 'utf-8'), blend: 'over' });
      }
    } else {
      const darkBaseSvg = `
        <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
          <defs>
            <linearGradient id="dbg" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="${c.bgPrimary}"/>
              <stop offset="52%" stop-color="${c.bgSecondary}"/>
              <stop offset="100%" stop-color="${c.bgTertiary}"/>
            </linearGradient>
          </defs>
          <rect width="${params.width}" height="${params.height}" fill="url(#dbg)"/>
        </svg>
      `;
      layers.push({ input: Buffer.from(darkBaseSvg, 'utf-8'), blend: 'over' });

      if (backdropPath && fs.existsSync(backdropPath)) {
        const isLegacyCosmic = path.basename(backdropPath).startsWith('vedic_cosmic_temple_bg');
        let stagePipeline = sharp(backdropPath);
        if (isLegacyCosmic) {
          const meta = await sharp(backdropPath).metadata();
          const srcW = meta.width || 768;
          const srcH = meta.height || 1376;
          stagePipeline = stagePipeline.extract({ left: 0, top: 0, width: srcW, height: Math.round(srcH * 0.87) });
        }
        const stageOpacity = template.id === 'vedic_broadcast_reel' ? 1.0 : 0.72;
        const cosmicBuf = await stagePipeline
          .resize(params.width, params.height, { fit: 'cover', position: isLegacyCosmic ? 'top' : 'center' })
          .modulate({ brightness: 1.0, saturation: template.id === 'vedic_broadcast_reel' ? 1.12 : 0.94 })
          .ensureAlpha(stageOpacity)
          .png()
          .toBuffer();
        layers.push({ input: cosmicBuf, blend: 'over' });

        if (template.id !== 'vedic_broadcast_reel') {
          const jewelGlazeSvg = `
            <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
              <defs>
                <linearGradient id="jglaze" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stop-color="${c.bgPrimary}" stop-opacity="0.44"/>
                  <stop offset="50%" stop-color="${c.bgSecondary}" stop-opacity="0.32"/>
                  <stop offset="100%" stop-color="${c.bgTertiary}" stop-opacity="0.50"/>
                </linearGradient>
              </defs>
              <rect width="${params.width}" height="${params.height}" fill="url(#jglaze)"/>
            </svg>
          `;
          layers.push({ input: Buffer.from(jewelGlazeSvg, 'utf-8'), blend: 'over' });
        }
      }
    }

    const geom = getBroadcastStageGeometry(params.width, params.height);
    const broadcastDecorSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
        ${buildBroadcastBackdropDecorSvg(params.width, params.height, template)}
      </svg>
    `;
    layers.push({ input: Buffer.from(broadcastDecorSvg, 'utf-8'), blend: 'over' });

    if (params.includeStaticDecor) {
      if (cachedRashiWheelPath === undefined) {
        cachedRashiWheelPath = findAssetImage('vedic_rashi_chakra_wheel');
      }
      if (cachedMandalaPath === undefined) cachedMandalaPath = findAssetImage('dashamarg_emblem');
      if (cachedRashiWheelPath && fs.existsSync(cachedRashiWheelPath)) {
        const spriteBuf = await renderRashiChakraWheelSprite(cachedRashiWheelPath, geom.spriteSize, isLight);
        layers.push({
          input: spriteBuf,
          left: Math.round(geom.wheelCx - geom.spriteSize / 2),
          top: Math.round(geom.wheelCy - geom.spriteSize / 2),
          blend: 'over',
        });
      } else if (cachedMandalaPath && fs.existsSync(cachedMandalaPath)) {
        const spriteBuf = await renderGoldMandalaTransparentSprite(cachedMandalaPath, geom.spriteSize);
        layers.push({
          input: spriteBuf,
          left: Math.round(geom.wheelCx - geom.spriteSize / 2),
          top: Math.round(geom.wheelCy - geom.spriteSize / 2),
          blend: 'over',
        });
      } else {
        const fallbackWheelSvg = `
          <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
            ${buildBroadcastZodiacWheelMarkup(geom.wheelCx, geom.wheelCy, geom.wheelR)}
          </svg>
        `;
        layers.push({ input: Buffer.from(fallbackWheelSvg, 'utf-8'), blend: 'over' });
      }
    }

    return sharp({
      create: {
        width: params.width,
        height: params.height,
        channels: 4,
        background: c.bgPrimary,
      },
    })
      .composite(layers)
      .png({ compressionLevel: 5 })
      .toBuffer();
  }

  if (c.isLightTheme) {
    const decor = params.includeStaticDecor
      ? buildTemplateDecorSvg(params.width, params.height, template, { innerOnly: true })
      : '';
    const lightSvg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
        <defs>
          <linearGradient id="lbg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${c.bgPrimary}"/>
            <stop offset="52%" stop-color="${c.bgSecondary}"/>
            <stop offset="100%" stop-color="${c.bgTertiary}"/>
          </linearGradient>
          <radialGradient id="lglow" cx="50%" cy="38%" r="65%">
            <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65"/>
            <stop offset="60%" stop-color="${c.bgPrimary}" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="${c.bgTertiary}" stop-opacity="0.55"/>
          </radialGradient>
        </defs>
        <rect width="${params.width}" height="${params.height}" fill="url(#lbg)"/>
        <rect width="${params.width}" height="${params.height}" fill="url(#lglow)"/>
        <circle cx="${Math.round(params.width * 0.85)}" cy="${Math.round(params.height * 0.14)}" r="${Math.round(params.width * 0.32)}" fill="${c.accent}" fill-opacity="0.08"/>
        <circle cx="${Math.round(params.width * 0.15)}" cy="${Math.round(params.height * 0.84)}" r="${Math.round(params.width * 0.36)}" fill="${c.borderSecondary}" fill-opacity="0.10"/>
        ${decor}
      </svg>
    `;
    return sharp(Buffer.from(lightSvg, 'utf-8')).png({ compressionLevel: 5 }).toBuffer();
  }

  if (cachedStarfieldPath === undefined) cachedStarfieldPath = findAssetImage('vedic_celestial_backdrop');
  if (cachedMandalaPath === undefined) cachedMandalaPath = findAssetImage('dashamarg_emblem');

  const layers: OverlayOptions[] = [];

  const baseGradSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
      <defs>
        <linearGradient id="dbg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${c.bgPrimary}"/>
          <stop offset="52%" stop-color="${c.bgSecondary}"/>
          <stop offset="100%" stop-color="${c.bgTertiary}"/>
        </linearGradient>
      </defs>
      <rect width="${params.width}" height="${params.height}" fill="url(#dbg)"/>
    </svg>
  `;
  layers.push({ input: Buffer.from(baseGradSvg, 'utf-8'), blend: 'over' });

  if (cachedStarfieldPath && fs.existsSync(cachedStarfieldPath)) {
    const starBg = await sharp(cachedStarfieldPath)
      .resize(params.width, params.height, { fit: 'cover', position: 'center' })
      .modulate({ brightness: 0.72, saturation: 0.9 })
      .ensureAlpha(0.32)
      .png()
      .toBuffer();
    layers.push({ input: starBg, blend: 'soft-light' });
  }

  if (cachedMandalaPath && fs.existsSync(cachedMandalaPath)) {
    const mandalaDim = Math.round(Math.min(params.width, params.height) * 0.56);
    const mandalaBuf = await sharp(cachedMandalaPath)
      .resize(mandalaDim, mandalaDim, { fit: 'contain' })
      .ensureAlpha(0.16)
      .png()
      .toBuffer();
    layers.push({
      input: mandalaBuf,
      left: Math.round((params.width - mandalaDim) / 2),
      top: Math.round(params.height * 0.16),
      blend: 'screen',
    });
  }

  const staticDecorMarkup = params.includeStaticDecor
    ? buildTemplateDecorSvg(params.width, params.height, template, { innerOnly: true })
    : '';

  const vignetteSvg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${params.width}" height="${params.height}" viewBox="0 0 ${params.width} ${params.height}">
      <defs>
        <radialGradient id="centerVignette" cx="50%" cy="38%" r="72%">
          <stop offset="0%" stop-color="${c.bgSecondary}" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="${c.bgPrimary}" stop-opacity="0.72"/>
        </radialGradient>
        <radialGradient id="goldGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${c.accent}" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="${c.accent}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="${params.width}" height="${params.height}" fill="url(#centerVignette)"/>
      <circle cx="${params.width * 0.82}" cy="${params.height * 0.16}" r="${Math.round(params.width * 0.36)}" fill="url(#goldGlow)" opacity="0.22"/>
      <circle cx="${params.width * 0.18}" cy="${params.height * 0.82}" r="${Math.round(params.width * 0.42)}" fill="url(#goldGlow)" opacity="0.15"/>
      ${staticDecorMarkup}
    </svg>
  `;
  layers.push({ input: Buffer.from(vignetteSvg, 'utf-8'), blend: 'over' });

  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: c.bgPrimary,
    },
  })
    .composite(layers)
    .png({ compressionLevel: 5 })
    .toBuffer();
}

export async function renderSlideForegroundBuffer(params: {
  width: number;
  height: number;
  theme: VisualTheme;
  templateId?: VideoTemplateId;
  frameStyle?: FrameStyleId;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  stage?: SlideStage;
  kicker: string;
  headline: string;
  bodyText: string;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SlideBarMetric[];
  highlightRing?: SlideRingGauge;
  badgeText?: string;
  footerLeft: string;
  footerRight: string;
  slideIndex?: number;
  totalSlides?: number;
  omitStaticBorder?: boolean;
  broadcastMeta?: BroadcastReelMeta;
}): Promise<Buffer> {
  const template = resolveVideoTemplate(params.templateId || params.theme.name);
  const isBroadcast = isBroadcastTemplate(template);
  const slideVariant = params.broadcastMeta?.slideVariant || 'single';
  const isTripleHookOrClosing = slideVariant === 'hook_3rashi' || slideVariant === 'closing_3rashi';
  const geom = isBroadcast ? getBroadcastStageGeometry(params.width, params.height) : null;
  const emblemKey =
    params.broadcastMeta?.emblemKey || (params.signOrNumber || 'panchang').toLowerCase();

  let emblemBuf: Buffer | null = null;
  let foilBuf: Buffer | null = null;
  const multiEmblems: Array<{ buf: Buffer; x: number; y: number }> = [];

  if (isBroadcast && geom) {
    if (isTripleHookOrClosing) {
      const threeSlots = getBroadcastThreeSignSlots(
        params.width,
        params.height,
        slideVariant as 'hook_3rashi' | 'closing_3rashi'
      );
      const signs = (params.broadcastMeta?.multiSigns || []).slice(0, 3);
      const cutoutResults = await Promise.all(
        signs.map((sign, idx) => {
          const slot = threeSlots.cards[idx];
          if (!slot) return Promise.resolve(null);
          return renderBroadcastEmblemCutoutBox(
            `rashi-${sign.slug}`,
            slot.emblemBox.boxW,
            slot.emblemBox.boxH
          ).then((buf) => (buf ? { buf, x: slot.emblemBox.x, y: slot.emblemBox.y } : null));
        })
      );
      for (const item of cutoutResults) {
        if (item) multiEmblems.push(item);
      }
    } else {
      [emblemBuf, foilBuf] = await Promise.all([
        renderBroadcastEmblemCutoutBox(emblemKey, geom.emblemBox.boxW, geom.emblemBox.boxH),
        geom.goldFoilBox
          ? renderBroadcastGoldFoilBannerBuffer(geom.goldFoilBox.boxW, geom.goldFoilBox.boxH)
          : Promise.resolve(null),
      ]);
    }
  }

  const useRasterAssets = Boolean(
    isBroadcast && (isTripleHookOrClosing ? multiEmblems.length > 0 : emblemBuf || foilBuf)
  );
  const svg = buildSlideSvg({
    ...params,
    fullyTransparent: true,
    useRasterAssets,
  });
  const svgPng = await sharp(Buffer.from(svg, 'utf-8')).png({ compressionLevel: 5 }).toBuffer();

  if (!isBroadcast || !geom || (!emblemBuf && !foilBuf && multiEmblems.length === 0)) {
    return svgPng;
  }

  const baseLayers: OverlayOptions[] = [];
  if (foilBuf && geom.goldFoilBox) {
    baseLayers.push({
      input: foilBuf,
      left: geom.goldFoilBox.x,
      top: geom.goldFoilBox.y,
      blend: 'over',
    });
  }
  if (emblemBuf) {
    baseLayers.push({
      input: emblemBuf,
      left: geom.emblemBox.x,
      top: geom.emblemBox.y,
      blend: 'over',
    });
  }
  for (const item of multiEmblems) {
    // Composited above card frames below so card fills never cover 3D medallions
  }
  baseLayers.push({ input: svgPng, blend: 'over' });
  for (const item of multiEmblems) {
    baseLayers.push({
      input: item.buf,
      left: item.x,
      top: item.y,
      blend: 'over',
    });
  }

  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(baseLayers)
    .png({ compressionLevel: 5 })
    .toBuffer();
}

export async function renderSlidePngBuffer(params: {
  width: number;
  height: number;
  theme: VisualTheme;
  templateId?: VideoTemplateId;
  frameStyle?: FrameStyleId;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  stage?: SlideStage;
  kicker: string;
  headline: string;
  bodyText: string;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SlideBarMetric[];
  highlightRing?: SlideRingGauge;
  badgeText?: string;
  footerLeft: string;
  footerRight: string;
  slideIndex?: number;
  totalSlides?: number;
  omitStaticBorder?: boolean;
  broadcastMeta?: BroadcastReelMeta;
  presenterEnabled?: boolean;
  presenterPath?: string | null;
}): Promise<Buffer> {
  const template = resolveVideoTemplate(params.templateId || params.theme.name);
  const isBroadcast = isBroadcastTemplate(template);
  const backdropBuf = await renderAnimatedBackdropBuffer({
    width: params.width,
    height: params.height,
    theme: params.theme,
    templateId: template.id,
    includeStaticDecor: true,
  });

  const overlays: OverlayOptions[] = [];
  if (isBroadcast && params.presenterEnabled !== false) {
    const centerpieceBuf = await renderBroadcastCenterpieceBuffer({
      width: params.width,
      height: params.height,
      template,
      db: null,
      presenterPath: params.presenterPath,
    });
    if (centerpieceBuf) {
      overlays.push({ input: centerpieceBuf, blend: 'over' });
    }
  }

  const fgBuf = await renderSlideForegroundBuffer({
    ...params,
    templateId: template.id,
    omitStaticBorder: false,
  });
  overlays.push({ input: fgBuf, blend: 'over' });

  const slideVariant = params.broadcastMeta?.slideVariant || 'single';
  const showDiyaOnSlide =
    isBroadcast && slideVariant !== 'hook_3rashi' && slideVariant !== 'closing_3rashi';
  if (showDiyaOnSlide) {
    const diyaBuf = await renderBroadcastDiyaBuffer({ width: params.width, height: params.height });
    if (diyaBuf) {
      overlays.push({ input: diyaBuf, blend: 'over' });
    }
  }

  return sharp(backdropBuf)
    .composite(overlays)
    .png({ compressionLevel: 6 })
    .toBuffer();
}

export async function renderCreativeImage(params: {
  format: CreativeFormat;
  themeName: string;
  templateId?: VideoTemplateId;
  frameStyle?: FrameStyleId;
  signOrNumber?: string;
  heroNumber?: string;
  heroNumberLabel?: string;
  closingMessage?: string;
  kicker: string;
  headline: string;
  bodyText: string;
  metrics?: Array<{ label: string; value: string }>;
  bars?: SlideBarMetric[];
  highlightRing?: SlideRingGauge;
  badgeText?: string;
  footerLeft?: string;
  footerRight?: string;
  broadcastMeta?: BroadcastReelMeta;
  presenterEnabled?: boolean;
  presenterPath?: string | null;
}): Promise<{ filePath: string; fileName: string; fileHash: string; width: number; height: number; sizeBytes: number; templateId: VideoTemplateId }> {
  fs.mkdirSync(config.creativesDir, { recursive: true });
  const { width, height } = getCreativeDimensions(params.format);
  const template = resolveVideoTemplate(params.templateId || params.themeName);
  const theme = getVisualTheme(template.name);

  const pngBuffer = await renderSlidePngBuffer({
    width,
    height,
    theme,
    templateId: template.id,
    frameStyle: params.frameStyle,
    signOrNumber: params.signOrNumber,
    heroNumber: params.heroNumber,
    heroNumberLabel: params.heroNumberLabel,
    closingMessage: params.closingMessage,
    kicker: params.kicker,
    headline: params.headline,
    bodyText: params.bodyText,
    metrics: params.metrics,
    bars: params.bars,
    highlightRing: params.highlightRing,
    badgeText: params.badgeText,
    footerLeft: params.footerLeft || 'dashamarg.com',
    footerRight: params.footerRight || 'Vedic Astronomy Studio',
    broadcastMeta: params.broadcastMeta,
    presenterEnabled: params.presenterEnabled,
    presenterPath: params.presenterPath,
  });

  const fileName = `${params.format}_${template.id}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.png`;
  const filePath = path.join(config.creativesDir, fileName);
  fs.writeFileSync(filePath, pngBuffer);

  return {
    filePath,
    fileName,
    fileHash: crypto.createHash('sha256').update(pngBuffer).digest('hex'),
    width,
    height,
    sizeBytes: pngBuffer.length,
    templateId: template.id,
  };
}

