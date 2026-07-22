import 'server-only';

import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

const globalForDatabase = globalThis as typeof globalThis & {
  yiyuPool?: Pool;
};

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured');
  }

  const isLocal = /(?:localhost|127\.0\.0\.1)/i.test(connectionString);
  const ssl = process.env.DATABASE_SSL === 'false' || isLocal
    ? undefined
    : { rejectUnauthorized: false };

  return new Pool({
    connectionString,
    ssl,
    max: Number(process.env.DATABASE_POOL_MAX || 10),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export function getPool() {
  if (!globalForDatabase.yiyuPool) {
    globalForDatabase.yiyuPool = createPool();
  }
  return globalForDatabase.yiyuPool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}

