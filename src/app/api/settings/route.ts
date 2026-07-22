import { eq } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { userSettings } from '@/lib/db/schema';
import { userSettingsSchema } from '@/lib/settings-schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'unauthorized', message: '请先登录' }, { status: 401 });

    const result = await getDb()
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, user.id))
      .limit(1);

    const settings = result[0];
    return Response.json({
      settings: settings
        ? {
            mode: settings.mode,
            series: settings.series,
            targetAge: settings.targetAge,
            imageStyle: settings.imageStyle,
            generateCount: settings.generateCount,
            includeImage: settings.includeImage,
            mainObject: settings.mainObject,
            character: settings.character,
            topic: settings.topic,
          }
        : null,
    });
  } catch (error) {
    console.error('Settings lookup error:', error);
    return Response.json({ error: 'service_unavailable', message: '设置服务暂不可用' }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'unauthorized', message: '请先登录' }, { status: 401 });

    const parsed = userSettingsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return Response.json(
        { error: 'invalid_request', message: parsed.error.issues[0]?.message || '设置参数不正确' },
        { status: 400 },
      );
    }

    const values = {
      userId: user.id,
      ...parsed.data,
      updatedAt: new Date(),
    };
    await getDb()
      .insert(userSettings)
      .values(values)
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: { ...parsed.data, updatedAt: values.updatedAt },
      });

    return Response.json({ status: 'saved' });
  } catch (error) {
    console.error('Settings save error:', error);
    return Response.json({ error: 'service_unavailable', message: '设置保存失败' }, { status: 503 });
  }
}

