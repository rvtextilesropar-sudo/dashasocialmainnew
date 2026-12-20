import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from '../src/server/config';

const TABLES_IN_ORDER = [
  'users',
  'refresh_tokens',
  'locations',
  'daily_astronomy',
  'daily_content',
  'content_versions',
  'phrases',
  'phrase_history',
  'prediction_history',
  'render_jobs',
  'media_assets',
  'app_settings',
  'audit_logs',
  'social_accounts',
  'social_publish_queue',
] as const;

const SERIAL_TABLES = [
  'users',
  'refresh_tokens',
  'daily_astronomy',
  'daily_content',
  'content_versions',
  'phrases',
  'phrase_history',
  'prediction_history',
  'render_jobs',
  'media_assets',
  'audit_logs',
  'social_publish_queue',
] as const;

function sqlLiteral(val: unknown, isBoolCol = false, isJsonCol = false): string {
  if (val === null || val === undefined) return 'NULL';
  if (isBoolCol) return val ? 'TRUE' : 'FALSE';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  const str = String(val);
  const escaped = str.replace(/'/g, "''");
  return isJsonCol ? `'${escaped}'::jsonb` : `'${escaped}'`;
}

export interface MigrationSummary {
  sqlitePath: string;
  sqlOutputPath: string | null;
  dryRun: boolean;
  tableCounts: Record<string, number>;
  sqlSha256: string;
  usersPreserved: number;
  passwordHashesPreserved: number;
}

export function generatePostgresMigrationSql(params: {
  sqlitePath: string;
  sqlOutputPath?: string | null;
  dryRun?: boolean;
}): MigrationSummary {
  if (!fs.existsSync(params.sqlitePath)) {
    throw new Error(`SQLite database not found: ${params.sqlitePath}`);
  }
  const db = new Database(params.sqlitePath, { readonly: true });
  const tableCounts: Record<string, number> = {};
  const lines: string[] = [];

  const schemaSqlPath = path.resolve(process.cwd(), 'deployment/postgres/schema.sql');
  lines.push('-- Dashamarg Non-Destructive SQLite WAL -> PostgreSQL Migration Bundle');
  lines.push(`-- Generated UTC: ${new Date().toISOString()}`);
  lines.push('BEGIN;');
  if (fs.existsSync(schemaSqlPath)) {
    lines.push(fs.readFileSync(schemaSqlPath, 'utf-8'));
  }

  const boolCols = new Set(['is_active', 'is_default', 'is_enabled', 'tos_compliance_ack']);
  const jsonCols = new Set([
    'calculation_metadata',
    'astronomy_data',
    'captions_json',
    'article_json',
    'generation_manifest',
    'tags',
    'input_manifest',
    'validation_report',
    'metadata',
    'value',
    'encrypted_credentials',
  ]);

  let usersPreserved = 0;
  let passwordHashesPreserved = 0;

  for (const table of TABLES_IN_ORDER) {
    const rows = db.prepare(`SELECT * FROM ${table}`).all() as Array<Record<string, unknown>>;
    tableCounts[table] = rows.length;
    if (rows.length === 0) continue;

    lines.push(`\n-- Table: ${table} (${rows.length} rows)`);
    const cols = Object.keys(rows[0]);
    for (const row of rows) {
      if (table === 'users') {
        usersPreserved++;
        if (typeof row.password_hash === 'string' && row.password_hash.startsWith('$2')) {
          passwordHashesPreserved++;
        }
      }
      const values = cols.map((c) => sqlLiteral(row[c], boolCols.has(c), jsonCols.has(c)));
      lines.push(
        `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${values.join(', ')}) ON CONFLICT DO NOTHING;`
      );
    }
  }

  lines.push('\n-- Synchronize PostgreSQL BIGSERIAL sequences safely');
  for (const seqTable of SERIAL_TABLES) {
    lines.push(
      `SELECT setval(pg_get_serial_sequence('${seqTable}', 'id'), COALESCE((SELECT MAX(id) FROM ${seqTable}), 1), (SELECT COUNT(*) > 0 FROM ${seqTable}));`
    );
  }
  lines.push('COMMIT;\n');
  db.close();

  const fullSql = lines.join('\n');
  const sqlSha256 = crypto.createHash('sha256').update(fullSql, 'utf-8').digest('hex');

  if (!params.dryRun && params.sqlOutputPath) {
    fs.mkdirSync(path.dirname(params.sqlOutputPath), { recursive: true });
    fs.writeFileSync(params.sqlOutputPath, fullSql, 'utf-8');
  }

  return {
    sqlitePath: params.sqlitePath,
    sqlOutputPath: params.dryRun ? null : params.sqlOutputPath || null,
    dryRun: Boolean(params.dryRun),
    tableCounts,
    sqlSha256,
    usersPreserved,
    passwordHashesPreserved,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dryRun = process.argv.includes('--dry-run');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = path.join(config.backupsDir, `postgres_migration_${stamp}.sql`);
  const summary = generatePostgresMigrationSql({
    sqlitePath: config.databasePath,
    sqlOutputPath: outPath,
    dryRun,
  });
  console.log(JSON.stringify(summary, null, 2));
}
