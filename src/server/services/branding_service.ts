import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import sharp from 'sharp';
import { config } from '../config';
import { resolveConfinedPath } from '../core/security';
import { FrameStyleId } from '../engines/frame_templates';

export type WatermarkPosition = 'top_left' | 'top_right' | 'bottom_left' | 'bottom_right' | 'center_subtle';
export type WatermarkScale = 'small' | 'medium' | 'large';

export interface BrandWatermarkConfig {
  name: string;
  website: string;
  tagline: string;
  defaultLanguage: 'hi' | 'en';
  logoAssetId: number | null;
  watermarkEnabled: boolean;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number;
  watermarkScale: WatermarkScale;
  frameStyle: FrameStyleId;
}

export const DEFAULT_BRAND_CONFIG: BrandWatermarkConfig = {
  name: 'Dashamarg',
  website: 'https://dashamarg.com',
  tagline: 'Vedic Astronomy & Daily Content Studio',
  defaultLanguage: 'hi',
  logoAssetId: null,
  watermarkEnabled: false,
  watermarkPosition: 'top_right',
  watermarkOpacity: 0.85,
  watermarkScale: 'medium',
  frameStyle: 'temple_toran',
};

export function getBrandWatermarkConfig(db: Database.Database): BrandWatermarkConfig {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get('brand') as
    | { value: string }
    | undefined;
  if (!row) return { ...DEFAULT_BRAND_CONFIG };
  try {
    const parsed = JSON.parse(row.value) as Partial<BrandWatermarkConfig>;
    return {
      ...DEFAULT_BRAND_CONFIG,
      ...parsed,
      watermarkOpacity:
        typeof parsed.watermarkOpacity === 'number'
          ? Math.max(0.1, Math.min(1, parsed.watermarkOpacity))
          : DEFAULT_BRAND_CONFIG.watermarkOpacity,
    };
  } catch {
    return { ...DEFAULT_BRAND_CONFIG };
  }
}

export function updateBrandWatermarkConfig(
  db: Database.Database,
  patch: Partial<BrandWatermarkConfig>
): BrandWatermarkConfig {
  const current = getBrandWatermarkConfig(db);
  const next: BrandWatermarkConfig = {
    ...current,
    ...patch,
    watermarkOpacity:
      typeof patch.watermarkOpacity === 'number'
        ? Math.max(0.1, Math.min(1, patch.watermarkOpacity))
        : current.watermarkOpacity,
  };
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES ('brand', ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(JSON.stringify(next));
  return next;
}

/**
 * Validates an uploaded logo via Sharp, strips metadata, normalizes to clean transparent PNG inside config.brandingDir,
 * stores asset record in media_assets, and activates it as the active studio brand watermark.
 */
export async function saveUploadedBrandLogo(
  db: Database.Database,
  params: {
    tempFilePath: string;
    originalName: string;
    title?: string;
    activateAsDefault?: boolean;
  }
): Promise<{
  id: number;
  title: string;
  fileName: string;
  filePath: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  fs.mkdirSync(config.brandingDir, { recursive: true });

  const meta = await sharp(params.tempFilePath).metadata();
  if (!meta.width || !meta.height || meta.width < 16 || meta.height < 16) {
    throw new Error('Uploaded image is corrupted or too small (minimum 16×16 px).');
  }

  const baseSafe = path
    .basename(params.originalName, path.extname(params.originalName))
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 40) || 'brand_logo';
  const fileName = `logo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${baseSafe}.png`;
  const destPath = resolveConfinedPath(config.brandingDir, path.join(config.brandingDir, fileName));
  if (!destPath) {
    throw new Error('Invalid destination filename for logo.');
  }

  const normalizedBuffer = await sharp(params.tempFilePath)
    .rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .png({ compressionLevel: 7 })
    .toBuffer();

  fs.writeFileSync(destPath, normalizedBuffer);
  const outMeta = await sharp(normalizedBuffer).metadata();
  const fileHash = crypto.createHash('sha256').update(normalizedBuffer).digest('hex');
  const title = (params.title || baseSafe).trim();

  const info = db
    .prepare(
      `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
       VALUES ('brand_logo', ?, ?, ?, ?)`
    )
    .run(
      title,
      destPath,
      fileHash,
      JSON.stringify({
        width: outMeta.width || meta.width,
        height: outMeta.height || meta.height,
        sizeBytes: normalizedBuffer.length,
        originalName: params.originalName,
      })
    );

  const assetId = Number(info.lastInsertRowid);
  if (params.activateAsDefault !== false) {
    updateBrandWatermarkConfig(db, { logoAssetId: assetId, watermarkEnabled: true });
  }

  return {
    id: assetId,
    title,
    fileName,
    filePath: destPath,
    width: outMeta.width || meta.width,
    height: outMeta.height || meta.height,
    sizeBytes: normalizedBuffer.length,
  };
}

export function listBrandLogos(db: Database.Database): Array<{
  id: number;
  title: string;
  file_path: string;
  metadata: string;
  created_at: string;
}> {
  return db
    .prepare(`SELECT id, title, file_path, metadata, created_at FROM media_assets WHERE asset_type = 'brand_logo' ORDER BY created_at DESC LIMIT 20`)
    .all() as Array<{
    id: number;
    title: string;
    file_path: string;
    metadata: string;
    created_at: string;
  }>;
}

export function resolveBrandLogoPath(
  db: Database.Database,
  logoAssetId?: number | null
): { filePath: string; isCustomUpload: boolean } | null {
  const effectiveId = logoAssetId ?? getBrandWatermarkConfig(db).logoAssetId;
  if (effectiveId) {
    const row = db
      .prepare(`SELECT file_path FROM media_assets WHERE id = ? AND asset_type = 'brand_logo'`)
      .get(effectiveId) as { file_path: string } | undefined;
    if (row) {
      const confined = resolveConfinedPath(config.brandingDir, row.file_path);
      if (confined && fs.existsSync(confined)) {
        return { filePath: confined, isCustomUpload: true };
      }
    }
  }

  // Fallback to default studio emblem so watermarks still look crisp if no custom logo was uploaded yet
  const assetDir = path.resolve(process.cwd(), 'src/assets/images');
  if (fs.existsSync(assetDir)) {
    const emblem = fs.readdirSync(assetDir).find((f) => f.startsWith('dashamarg_emblem') && /\.(jpg|jpeg|png)$/i.test(f));
    if (emblem) {
      return { filePath: path.join(assetDir, emblem), isCustomUpload: false };
    }
  }
  return null;
}

/**
 * Validates and saves a custom anchor/presenter portrait photo (PNG/JPG/WebP) into config.brandingDir
 * as a clean studio-ready RGBA PNG under asset_type 'presenter_portrait'.
 */
export async function saveUploadedPresenterPortrait(
  db: Database.Database,
  params: {
    tempFilePath: string;
    originalName: string;
    title?: string;
  }
): Promise<{
  id: number;
  title: string;
  fileName: string;
  filePath: string;
  width: number;
  height: number;
  sizeBytes: number;
}> {
  fs.mkdirSync(config.brandingDir, { recursive: true });

  const meta = await sharp(params.tempFilePath).metadata();
  if (!meta.width || !meta.height || meta.width < 64 || meta.height < 64) {
    throw new Error('Uploaded presenter portrait is corrupted or too small (minimum 64×64 px).');
  }

  const baseSafe =
    path
      .basename(params.originalName, path.extname(params.originalName))
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 40) || 'presenter_portrait';
  const fileName = `presenter_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${baseSafe}.png`;
  const destPath = resolveConfinedPath(config.brandingDir, path.join(config.brandingDir, fileName));
  if (!destPath) {
    throw new Error('Invalid destination filename for presenter portrait.');
  }

  const normalizedBuffer = await sharp(params.tempFilePath)
    .rotate()
    .resize(1200, 1600, { fit: 'inside', withoutEnlargement: true })
    .ensureAlpha()
    .png({ compressionLevel: 7 })
    .toBuffer();

  fs.writeFileSync(destPath, normalizedBuffer);
  const outMeta = await sharp(normalizedBuffer).metadata();
  const fileHash = crypto.createHash('sha256').update(normalizedBuffer).digest('hex');
  const title = (params.title || baseSafe).trim();

  const info = db
    .prepare(
      `INSERT INTO media_assets (asset_type, title, file_path, file_hash, metadata)
       VALUES ('presenter_portrait', ?, ?, ?, ?)`
    )
    .run(
      title,
      destPath,
      fileHash,
      JSON.stringify({
        width: outMeta.width || meta.width,
        height: outMeta.height || meta.height,
        sizeBytes: normalizedBuffer.length,
        originalName: params.originalName,
      })
    );

  return {
    id: Number(info.lastInsertRowid),
    title,
    fileName,
    filePath: destPath,
    width: outMeta.width || meta.width,
    height: outMeta.height || meta.height,
    sizeBytes: normalizedBuffer.length,
  };
}

export function listPresenterPortraits(db: Database.Database): Array<{
  id: number;
  title: string;
  file_path: string;
  metadata: string;
  created_at: string;
}> {
  return db
    .prepare(
      `SELECT id, title, file_path, metadata, created_at FROM media_assets WHERE asset_type = 'presenter_portrait' ORDER BY created_at DESC LIMIT 20`
    )
    .all() as Array<{
    id: number;
    title: string;
    file_path: string;
    metadata: string;
    created_at: string;
  }>;
}
