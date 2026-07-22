import { deleteCurrentSession } from '@/lib/auth/session';

export const runtime = 'nodejs';

export async function POST() {
  try {
    await deleteCurrentSession();
    return Response.json({ status: 'ok' });
  } catch (error) {
    console.error('Logout error:', error);
    return Response.json({ error: 'logout_failed', message: '退出失败，请稍后重试' }, { status: 500 });
  }
}

