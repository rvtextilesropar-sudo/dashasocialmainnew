import dotenv from 'dotenv';
dotenv.config();

import path from 'path';
import { config } from '../src/server/config';
import { restoreSqliteBackup } from '../src/server/db/backup';

const backupFile = process.argv[2];
if (!backupFile) {
  console.error('Usage: tsx scripts/restore-db.ts <path-to-backup.db>');
  process.exit(1);
}

const result = restoreSqliteBackup(path.resolve(backupFile), config.databasePath);
console.log(JSON.stringify({ ...result, destination: config.databasePath }, null, 2));
