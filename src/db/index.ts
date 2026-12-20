import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from './schema';

const connectionString = process.env.DATABASE_URL || undefined;

const pool = new Pool(
  connectionString
    ? { connectionString, ssl: false }
    : {
        host: process.env.SQL_HOST || 'localhost',
        port: Number(process.env.SQL_PORT || 5432),
        user: process.env.SQL_USER || 'postgres',
        password: process.env.SQL_PASSWORD || '',
        database: process.env.SQL_DB_NAME || 'dashamarg',
        ssl: false,
      }
);

export const db = drizzle(pool, { schema });
export { pool };
