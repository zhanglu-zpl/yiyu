import { getCurrentUser } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return Response.json({ error: 'unauthorized', message: '请先登录' }, { status: 401 });
    }
    return Response.json({ user });
  } catch (error) {
    console.error('Session lookup error:', error);
    return Response.json(
      { error: 'service_unavailable', message: '登录服务暂不可用，请确认数据库已配置并完成迁移' },
      { status: 503 },
    );
  }
}

