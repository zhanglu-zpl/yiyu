import { eq } from 'drizzle-orm';
import { verifyPassword } from '@/lib/auth/password';
import { createSession } from '@/lib/auth/session';
import { loginSchema } from '@/lib/auth/schemas';
import { getDb } from '@/lib/db';
import { users } from '@/lib/db/schema';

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
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: 'invalid_request', message: parsed.error.issues[0]?.message || '登录信息不正确' },
        { status: 400 },
      );
    }

    const account = await getDb()
      .select()
      .from(users)
      .where(eq(users.email, parsed.data.email))
      .limit(1);
    const user = account[0];

    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      return Response.json(
        { error: 'invalid_credentials', message: '邮箱或密码不正确' },
        { status: 401 },
      );
    }

    await createSession(user.id);
    return Response.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role === 'staff' ? 'staff' : 'user',
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    const databaseError = error as { code?: string; message?: string };
    if (databaseError.message?.includes('DATABASE_URL')) {
      return Response.json(
        { error: 'database_not_configured', message: '数据库尚未连接，请联系管理员配置 DATABASE_URL' },
        { status: 503 },
      );
    }
    if (databaseError.code === '42P01' || databaseError.code === '42703') {
      return Response.json(
        { error: 'database_not_migrated', message: '数据库尚未初始化或版本过旧，请联系管理员执行数据库迁移' },
        { status: 503 },
      );
    }
    return Response.json(
      { error: 'service_unavailable', message: '登录服务暂不可用，请确认数据库已配置并完成迁移' },
      { status: 503 },
    );
  }
}
