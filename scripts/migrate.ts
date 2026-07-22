import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { config } from 'dotenv';
import { Pool } from 'pg';

config({ path: '.env.local', quiet: true });
config({ quiet: true });

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('请先在 .env.local 中配置 DATABASE_URL');
  }

  const isLocal = /(?:localhost|127\.0\.0\.1)/i.test(connectionString);
  const pool = new Pool({
    connectionString,
    ssl: process.env.DATABASE_SSL === 'false' || isLocal
      ? undefined
      : { rejectUnauthorized: false },
  });

  try {
    const migrationPath = resolve(process.cwd(), 'drizzle', '0000_initial.sql');
    const migration = await readFile(migrationPath, 'utf8');
    await pool.query(migration);
    console.log('Database migration completed.');
  } finally {
    await pool.end();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
