import { and, desc, eq, inArray } from 'drizzle-orm';
import { getCurrentUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { workflowGroups, workflowRuns } from '@/lib/db/schema';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'unauthorized', message: '请先登录' }, { status: 401 });

    const requestedLimit = Number(new URL(request.url).searchParams.get('limit') || 20);
    const limit = Math.min(Math.max(requestedLimit || 20, 1), 50);
    const db = getDb();
    const runs = await db
      .select()
      .from(workflowRuns)
      .where(eq(workflowRuns.userId, user.id))
      .orderBy(desc(workflowRuns.createdAt))
      .limit(limit);

    if (runs.length === 0) return Response.json({ runs: [] });

    const groups = await db
      .select()
      .from(workflowGroups)
      .where(inArray(workflowGroups.runId, runs.map((run) => run.id)))
      .orderBy(workflowGroups.groupIndex);

    return Response.json({
      runs: runs.map((run) => ({
        id: run.id,
        status: run.status,
        mode: run.mode,
        series: run.series,
        topic: run.topic,
        mainObject: run.mainObject,
        character: run.character,
        targetAge: run.targetAge,
        imageStyle: run.imageStyle,
        requestedCount: run.requestedCount,
        includeImage: run.includeImage,
        errorMessage: run.errorMessage,
        createdAt: run.createdAt.toISOString(),
        completedAt: run.completedAt?.toISOString() ?? null,
        groups: groups
          .filter((group) => group.runId === run.id)
          .map((group) => ({
            index: group.groupIndex,
            status: group.status,
            scriptData: group.scriptData,
            promptData: group.promptData,
            imageUrl: group.imageUrl || '',
            captionData: group.captionData,
            errorMessage: group.errorMessage,
          })),
      })),
    });
  } catch (error) {
    console.error('Workflow history error:', error);
    return Response.json({ error: 'service_unavailable', message: '历史记录暂不可用' }, { status: 503 });
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return Response.json({ error: 'unauthorized', message: '请先登录' }, { status: 401 });

    const id = new URL(request.url).searchParams.get('id');
    if (!id) return Response.json({ error: 'invalid_request', message: '缺少记录 ID' }, { status: 400 });

    await getDb()
      .delete(workflowRuns)
      .where(and(eq(workflowRuns.id, id), eq(workflowRuns.userId, user.id)));
    return Response.json({ status: 'deleted' });
  } catch (error) {
    console.error('Workflow history delete error:', error);
    return Response.json({ error: 'service_unavailable', message: '删除历史记录失败' }, { status: 503 });
  }
}

