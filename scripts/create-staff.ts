import { randomUUID } from 'node:crypto';
import { config } from 'dotenv';
import { Pool } from 'pg';
import { hashPassword } from '../src/lib/auth/password';
import { registerSchema } from '../src/lib/auth/schemas';

config({ path: '.env.local', quiet: true });
config({ quiet: true });

async function main() {
  if (!process.env.STAFF_NAME || !process.env.STAFF_EMAIL || !process.env.STAFF_PASSWORD) {
    throw new Error('请在 .env.local 中配置 STAFF_NAME、STAFF_EMAIL 和 STAFF_PASSWORD');
  }

  const parsed = registerSchema.safeParse({
    name: process.env.STAFF_NAME,
    email: process.env.STAFF_EMAIL,
    password: process.env.STAFF_PASSWORD,
  });

  if (!parsed.success) {
    throw new Error(
      `Staff 账号参数不完整：${parsed.error.issues[0]?.message || '请配置 STAFF_NAME、STAFF_EMAIL 和 STAFF_PASSWORD'}`,
    );
  }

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

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existingByEmail = await client.query<{ id: string }>(
      'SELECT id FROM users WHERE email = $1 LIMIT 1',
      [parsed.data.email],
    );
    const existingByName = await client.query<{ id: string; email: string }>(
      'SELECT id, email FROM users WHERE lower(name) = lower($1) LIMIT 1',
      [parsed.data.name],
    );
    const account = existingByEmail.rows[0];
    const nameOwner = existingByName.rows[0];

    if (nameOwner && nameOwner.id !== account?.id) {
      throw new Error(`昵称“${parsed.data.name}”已被使用，请更换 STAFF_NAME`);
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const userId = account?.id || randomUUID();

    if (account) {
      await client.query(
        `UPDATE users
         SET name = $1, password_hash = $2, role = 'staff', updated_at = now()
         WHERE id = $3`,
        [parsed.data.name, passwordHash, userId],
      );
    } else {
      await client.query(
        `INSERT INTO users (id, email, name, role, password_hash)
         VALUES ($1, $2, $3, 'staff', $4)`,
        [userId, parsed.data.email, parsed.data.name, passwordHash],
      );
    }

    await client.query(
      'INSERT INTO user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING',
      [userId],
    );
    await client.query('COMMIT');

    console.log(`Staff account is ready: ${parsed.data.email}`);
  } catch (error) {
    await client.query('ROLLBACK');
    const code = (error as { code?: string }).code;
    if (code === '42P01' || code === '42703') {
      throw new Error('数据库尚未迁移，请先运行 pnpm run db:migrate');
    }
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

void main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
