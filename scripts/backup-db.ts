import dotenv from 'dotenv';
dotenv.config();

import { getDb } from '../src/server/db/database';
import { createSqliteBackup } from '../src/server/db/backup';

async function main() {
  const db = getDb();
  const meta = await createSqliteBackup(db);
  console.log(JSON.stringify(meta, null, 2));
}

main().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
