import { getPool } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await getPool().query('select 1');
    return Response.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    console.error('Health check error:', error);
    const databaseError = error as { code?: string; message?: string };
    const reason = databaseError.message?.includes('DATABASE_URL')
      ? 'database_not_configured'
      : databaseError.code === '42P01' || databaseError.code === '42703'
        ? 'database_not_migrated'
        : 'database_unreachable';
    return Response.json(
      { status: 'error', database: 'unavailable', reason },
      { status: 503 },
    );
  }
}
