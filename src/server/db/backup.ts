import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from '../config';

export interface BackupMetadata {
  fileName: string;
  filePath: string;
  sizeBytes: number;
  sha256: string;
  integrityCheck: string;
  createdAtUtc: string;
}

export async function createSqliteBackup(db: Database.Database, targetDir = config.backupsDir): Promise<BackupMetadata> {
  fs.mkdirSync(targetDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `dashamarg_backup_${stamp}.db`;
  const filePath = path.join(targetDir, fileName);

  // SQLite online backup API cleanly captures WAL state without locking readers
  await db.backup(filePath);

  const verifyDb = new Database(filePath, { readonly: true });
  const integrityRow = verifyDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
  verifyDb.close();

  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  return {
    fileName,
    filePath,
    sizeBytes: buf.length,
    sha256,
    integrityCheck: integrityRow.integrity_check,
    createdAtUtc: new Date().toISOString(),
  };
}

export function listBackups(targetDir = config.backupsDir): Array<{ fileName: string; sizeBytes: number; modifiedAtUtc: string }> {
  if (!fs.existsSync(targetDir)) return [];
  return fs
    .readdirSync(targetDir)
    .filter((f) => f.endsWith('.db') || f.endsWith('.sql'))
    .map((f) => {
      const st = fs.statSync(path.join(targetDir, f));
      return {
        fileName: f,
        sizeBytes: st.size,
        modifiedAtUtc: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.modifiedAtUtc.localeCompare(a.modifiedAtUtc));
}

export function restoreSqliteBackup(backupFilePath: string, destinationDbPath: string): { restored: boolean; integrityCheck: string } {
  if (!fs.existsSync(backupFilePath)) {
    throw new Error(`Backup file not found: ${backupFilePath}`);
  }
  const checkDb = new Database(backupFilePath, { readonly: true });
  const row = checkDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
  checkDb.close();
  if (row.integrity_check !== 'ok') {
    throw new Error(`Backup failed SQLite integrity check: ${row.integrity_check}`);
  }
  fs.mkdirSync(path.dirname(destinationDbPath), { recursive: true });
  fs.copyFileSync(backupFilePath, destinationDbPath);
  return { restored: true, integrityCheck: row.integrity_check };
}
