import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import { config } from '../config';

export interface MediaRetentionConfig {
  enabled: boolean;
  retentionDays: number;
  cleanGenerated: boolean;
  cleanCarousels: boolean;
  cleanAudio: boolean;
  cleanExports: boolean;
  cleanPreviews: boolean;
  cleanTemporary: boolean;
  lastRunAt: string | null;
  lastDeletedFiles: number;
  lastFreedBytes: number;
}

export interface FolderUsageStat {
  key: 'generated' | 'carousels' | 'audio' | 'exports' | 'previews' | 'temporary';
  label: string;
  enabledForCleanup: boolean;
  fileCount: number;
  totalBytes: number;
  eligibleFileCount: number;
  eligibleBytes: number;
}

export interface MediaStorageUsageSummary {
  storageMode: 'local_only';
  retentionDays: number;
  totalFiles: number;
  totalBytes: number;
  eligibleFiles: number;
  eligibleBytes: number;
  folders: FolderUsageStat[];
}

export interface MediaCleanupResult {
  dryRun: boolean;
  retentionDays: number;
  cutoffIso: string;
  deletedFiles: number;
  freedBytes: number;
  skippedFiles: number;
  foldersScanned: number;
  executedAt: string;
}

const DEFAULT_RETENTION_DAYS = (() => {
  const n = Number(process.env.MEDIA_RETENTION_DAYS);
  if (Number.isInteger(n) && n >= 1 && n <= 365) return n;
  return 3;
})();

export const DEFAULT_MEDIA_RETENTION_CONFIG: MediaRetentionConfig = {
  enabled: false,
  retentionDays: DEFAULT_RETENTION_DAYS,
  cleanGenerated: true,
  cleanCarousels: true,
  cleanAudio: true,
  cleanExports: true,
  cleanPreviews: true,
  cleanTemporary: true,
  lastRunAt: null,
  lastDeletedFiles: 0,
  lastFreedBytes: 0,
};

const SETTINGS_KEY = 'mediaRetention';

function getDbSetting<T>(db: Database.Database, key: string, fallback: T): T {
  const row = db.prepare('SELECT value FROM app_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  if (!row) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(row.value) as Partial<T>) };
  } catch {
    return fallback;
  }
}

function saveDbSetting(db: Database.Database, key: string, value: unknown): void {
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(key, JSON.stringify(value));
}

export function getMediaRetentionConfig(db: Database.Database): MediaRetentionConfig {
  const raw = getDbSetting<MediaRetentionConfig>(db, SETTINGS_KEY, DEFAULT_MEDIA_RETENTION_CONFIG);
  const days = Math.min(365, Math.max(1, Math.round(Number(raw.retentionDays) || DEFAULT_RETENTION_DAYS)));
  return {
    enabled: Boolean(raw.enabled),
    retentionDays: days,
    cleanGenerated: raw.cleanGenerated !== false,
    cleanCarousels: raw.cleanCarousels !== false,
    cleanAudio: raw.cleanAudio !== false,
    cleanExports: raw.cleanExports !== false,
    cleanPreviews: raw.cleanPreviews !== false,
    cleanTemporary: raw.cleanTemporary !== false,
    lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : null,
    lastDeletedFiles: Number.isFinite(Number(raw.lastDeletedFiles)) ? Math.max(0, Number(raw.lastDeletedFiles)) : 0,
    lastFreedBytes: Number.isFinite(Number(raw.lastFreedBytes)) ? Math.max(0, Number(raw.lastFreedBytes)) : 0,
  };
}

export function saveMediaRetentionConfig(
  db: Database.Database,
  patch: Partial<
    Pick<
      MediaRetentionConfig,
      | 'enabled'
      | 'retentionDays'
      | 'cleanGenerated'
      | 'cleanCarousels'
      | 'cleanAudio'
      | 'cleanExports'
      | 'cleanPreviews'
      | 'cleanTemporary'
    >
  >
): MediaRetentionConfig {
  const current = getMediaRetentionConfig(db);
  const nextDays =
    patch.retentionDays !== undefined
      ? Math.min(365, Math.max(1, Math.round(Number(patch.retentionDays))))
      : current.retentionDays;
  const next: MediaRetentionConfig = {
    ...current,
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
    retentionDays: Number.isFinite(nextDays) ? nextDays : current.retentionDays,
    cleanGenerated: patch.cleanGenerated !== undefined ? Boolean(patch.cleanGenerated) : current.cleanGenerated,
    cleanCarousels: patch.cleanCarousels !== undefined ? Boolean(patch.cleanCarousels) : current.cleanCarousels,
    cleanAudio: patch.cleanAudio !== undefined ? Boolean(patch.cleanAudio) : current.cleanAudio,
    cleanExports: patch.cleanExports !== undefined ? Boolean(patch.cleanExports) : current.cleanExports,
    cleanPreviews: patch.cleanPreviews !== undefined ? Boolean(patch.cleanPreviews) : current.cleanPreviews,
    cleanTemporary: patch.cleanTemporary !== undefined ? Boolean(patch.cleanTemporary) : current.cleanTemporary,
  };
  saveDbSetting(db, SETTINGS_KEY, next);
  return next;
}

interface FolderDescriptor {
  key: FolderUsageStat['key'];
  label: string;
  dir: string;
  enabled: boolean;
  /** Skip nested subfolder when scanning generated/ so carousels are not double-counted */
  excludeSubdir?: string;
}

function getManagedFolders(cfg: MediaRetentionConfig): FolderDescriptor[] {
  return [
    {
      key: 'generated',
      label: 'Generated Videos & Images',
      dir: config.generatedDir,
      enabled: cfg.cleanGenerated,
      excludeSubdir: path.resolve(config.carouselsDir),
    },
    {
      key: 'carousels',
      label: 'Carousel Decks',
      dir: config.carouselsDir,
      enabled: cfg.cleanCarousels,
    },
    {
      key: 'audio',
      label: 'Voiceovers & Audio',
      dir: config.audioDir,
      enabled: cfg.cleanAudio,
    },
    {
      key: 'exports',
      label: 'Export ZIPs',
      dir: config.exportsDir,
      enabled: cfg.cleanExports,
    },
    {
      key: 'previews',
      label: 'Preview Frames',
      dir: config.previewsDir,
      enabled: cfg.cleanPreviews,
    },
    {
      key: 'temporary',
      label: 'Temporary Render Files',
      dir: config.temporaryDir,
      enabled: cfg.cleanTemporary,
    },
  ];
}

function isStrictlyInsideStorage(targetPath: string): boolean {
  const baseStorage = path.resolve(config.storageDir);
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(baseStorage + path.sep);
}

function isProtectedPath(targetPath: string): boolean {
  const resolved = path.resolve(targetPath);
  const protectedDirs = [
    path.resolve(config.backupsDir),
    path.resolve(config.brandingDir),
    path.resolve(config.ephemerisDir),
  ];
  if (protectedDirs.some((d) => resolved === d || resolved.startsWith(d + path.sep))) {
    return true;
  }
  const base = path.basename(resolved).toLowerCase();
  if (base.startsWith('dashamarg.db') || base.endsWith('.sqlite') || base.endsWith('.db')) {
    return true;
  }
  return false;
}

function collectFilesRecursively(
  dir: string,
  excludeSubdir?: string
): Array<{ filePath: string; size: number; mtimeMs: number }> {
  const out: Array<{ filePath: string; size: number; mtimeMs: number }> = [];
  if (!isStrictlyInsideStorage(dir) || isProtectedPath(dir)) return out;
  if (!fs.existsSync(dir)) return out;

  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }

  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (!isStrictlyInsideStorage(fullPath) || isProtectedPath(fullPath)) continue;
    if (excludeSubdir && path.resolve(fullPath) === excludeSubdir) continue;

    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(fullPath);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink()) continue;

    if (stat.isDirectory()) {
      out.push(...collectFilesRecursively(fullPath, excludeSubdir));
    } else if (stat.isFile()) {
      out.push({ filePath: fullPath, size: stat.size, mtimeMs: stat.mtimeMs });
    }
  }

  return out;
}

function removeEmptySubdirectories(dir: string, rootDir: string, excludeSubdir?: string): void {
  if (!isStrictlyInsideStorage(dir) || isProtectedPath(dir)) return;
  if (!fs.existsSync(dir)) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const sub = path.join(dir, entry.name);
    if (excludeSubdir && path.resolve(sub) === excludeSubdir) continue;
    removeEmptySubdirectories(sub, rootDir, excludeSubdir);
  }
  if (path.resolve(dir) !== path.resolve(rootDir)) {
    try {
      const remaining = fs.readdirSync(dir);
      if (remaining.length === 0) {
        fs.rmdirSync(dir);
      }
    } catch {
      // ignore busy or non-empty dir
    }
  }
}

export function getMediaStorageUsageSummary(
  db: Database.Database,
  overrideDays?: number
): MediaStorageUsageSummary {
  const cfg = getMediaRetentionConfig(db);
  const days =
    overrideDays !== undefined && Number.isFinite(overrideDays)
      ? Math.min(365, Math.max(1, Math.round(overrideDays)))
      : cfg.retentionDays;
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;

  let totalFiles = 0;
  let totalBytes = 0;
  let eligibleFiles = 0;
  let eligibleBytes = 0;

  const folders: FolderUsageStat[] = getManagedFolders(cfg).map((folder) => {
    const files = collectFilesRecursively(folder.dir, folder.excludeSubdir);
    let fBytes = 0;
    let eFiles = 0;
    let eBytes = 0;
    for (const file of files) {
      fBytes += file.size;
      if (folder.enabled && file.mtimeMs < cutoffMs) {
        eFiles++;
        eBytes += file.size;
      }
    }
    totalFiles += files.length;
    totalBytes += fBytes;
    eligibleFiles += eFiles;
    eligibleBytes += eBytes;
    return {
      key: folder.key,
      label: folder.label,
      enabledForCleanup: folder.enabled,
      fileCount: files.length,
      totalBytes: fBytes,
      eligibleFileCount: eFiles,
      eligibleBytes: eBytes,
    };
  });

  return {
    storageMode: 'local_only',
    retentionDays: days,
    totalFiles,
    totalBytes,
    eligibleFiles,
    eligibleBytes,
    folders,
  };
}

export function runMediaRetentionCleanup(
  db: Database.Database,
  options?: { dryRun?: boolean; overrideDays?: number; force?: boolean }
): MediaCleanupResult {
  const cfg = getMediaRetentionConfig(db);
  const dryRun = Boolean(options?.dryRun);
  const days =
    options?.overrideDays !== undefined && Number.isFinite(options.overrideDays)
      ? Math.min(365, Math.max(1, Math.round(options.overrideDays)))
      : cfg.retentionDays;
  const cutoffMs = Date.now() - days * 24 * 60 * 60 * 1000;
  const executedAt = new Date().toISOString();

  if (!dryRun && !options?.force && !cfg.enabled) {
    return {
      dryRun,
      retentionDays: days,
      cutoffIso: new Date(cutoffMs).toISOString(),
      deletedFiles: 0,
      freedBytes: 0,
      skippedFiles: 0,
      foldersScanned: 0,
      executedAt,
    };
  }

  let deletedFiles = 0;
  let freedBytes = 0;
  let skippedFiles = 0;
  let foldersScanned = 0;

  for (const folder of getManagedFolders(cfg)) {
    if (!folder.enabled) continue;
    foldersScanned++;
    const files = collectFilesRecursively(folder.dir, folder.excludeSubdir);
    for (const file of files) {
      if (file.mtimeMs >= cutoffMs) continue;
      if (dryRun) {
        deletedFiles++;
        freedBytes += file.size;
        continue;
      }
      try {
        if (!isStrictlyInsideStorage(file.filePath) || isProtectedPath(file.filePath)) {
          skippedFiles++;
          continue;
        }
        fs.unlinkSync(file.filePath);
        deletedFiles++;
        freedBytes += file.size;
      } catch {
        skippedFiles++;
      }
    }
    if (!dryRun) {
      removeEmptySubdirectories(folder.dir, folder.dir, folder.excludeSubdir);
    }
  }

  if (!dryRun) {
    const updated: MediaRetentionConfig = {
      ...cfg,
      lastRunAt: executedAt,
      lastDeletedFiles: deletedFiles,
      lastFreedBytes: freedBytes,
    };
    saveDbSetting(db, SETTINGS_KEY, updated);
  }

  return {
    dryRun,
    retentionDays: days,
    cutoffIso: new Date(cutoffMs).toISOString(),
    deletedFiles,
    freedBytes,
    skippedFiles,
    foldersScanned,
    executedAt,
  };
}
