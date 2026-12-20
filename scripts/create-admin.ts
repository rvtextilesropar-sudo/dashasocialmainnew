import dotenv from 'dotenv';
dotenv.config();

import { hashPassword } from '../src/server/core/security';
import { getDb } from '../src/server/db/database';

async function main() {
  const args = process.argv.slice(2);
  const getArg = (flag: string) => {
    const idx = args.indexOf(flag);
    return idx >= 0 ? args[idx + 1] : undefined;
  };

  const email = (getArg('--email') || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = getArg('--password') || process.env.ADMIN_PASSWORD || '';
  const fullName = getArg('--name') || process.env.ADMIN_NAME || 'Dashamarg Administrator';

  if (!email || !password || password.length < 8) {
    console.error('Usage: npx tsx scripts/create-admin.ts --email admin@dashamarg.com --password <min-8-chars> [--name "Name"]');
    process.exit(1);
  }

  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    console.error(`User ${email} already exists.`);
    process.exit(1);
  }

  const hash = await hashPassword(password);
  const info = db
    .prepare(`INSERT INTO users (email, full_name, password_hash, role) VALUES (?, ?, ?, 'admin')`)
    .run(email, fullName, hash);
  console.log(`Provisioned admin user #${info.lastInsertRowid}: ${email}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
