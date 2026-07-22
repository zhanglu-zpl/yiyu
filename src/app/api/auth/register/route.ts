import { randomUUID } from 'node:crypto';
import { eq, or, sql } from 'drizzle-orm';
import { createSession } from '@/lib/auth/session';
import { hashPassword } from '@/lib/auth/password';
import { registerSchema } from '@/lib/auth/schemas';
import { getDb } from '@/lib/db';
import { userSettings, users } from '@/lib/db/schema';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: 'invalid_request', message: '请求体不是有效的 JSON' },
      { status: 400 },
    );
  }

  try {
    const parsed = registerSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: 'invalid_request', message: parsed.error.issues[0]?.message || '注册信息不正确' },
        { status: 400 },
      );
    }

    const db = getDb();
    const conflicts = await db
      .select({ email: users.email, name: users.name })
      .from(users)
      .where(
        or(
          eq(users.email, parsed.data.email),
          sql`lower(${users.name}) = lower(${parsed.data.name})`,
        ),
      );

    if (conflicts.some((account) => account.email === parsed.data.email)) {
      return Response.json(
        { error: 'email_exists', message: '该邮箱已经注册，请直接登录' },
        { status: 409 },
      );
    }
    if (conflicts.length > 0) {
      return Response.json(
        { error: 'name_exists', message: `昵称“${parsed.data.name}”已被使用，请换一个昵称` },
        { status: 409 },
      );
    }

    const user = {
      id: randomUUID(),
      email: parsed.data.email,
      name: parsed.data.name,
      role: 'user' as const,
      passwordHash: await hashPassword(parsed.data.password),
    };

    await db.transaction(async (tx) => {
      await tx.insert(users).values(user);
      await tx.insert(userSettings).values({ userId: user.id });
    });
    await createSession(user.id);

    return Response.json(
      { user: { id: user.id, email: user.email, name: user.name, role: user.role } },
      { status: 201 },
    );
  } catch (error) {
    console.error('Register error:', error);
    const databaseError = error as { code?: string; constraint?: string; message?: string };
    const code = databaseError.code;
    if (code === '23505') {
      if (databaseError.constraint === 'users_name_lower_unique') {
        return Response.json(
          { error: 'name_exists', message: '该昵称已被使用，请换一个昵称' },
          { status: 409 },
        );
      }
      return Response.json(
        { error: 'email_exists', message: '该邮箱已经注册，请直接登录' },
        { status: 409 },
      );
    }
    if (databaseError.message?.includes('DATABASE_URL')) {
      return Response.json(
        { error: 'database_not_configured', message: '数据库尚未连接，请联系管理员配置 DATABASE_URL' },
        { status: 503 },
      );
    }
    if (code === '42P01' || code === '42703') {
      return Response.json(
        { error: 'database_not_migrated', message: '数据库尚未初始化或版本过旧，请联系管理员执行数据库迁移' },
        { status: 503 },
      );
    }
    return Response.json(
      { error: 'service_unavailable', message: '注册服务暂不可用，请确认数据库已配置并完成迁移' },
      { status: 503 },
    );
  }
}
