'use client';

import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { CaptionData, ImagePromptData, ScriptData } from '@/lib/workflow-types';

export interface WorkflowHistoryRun {
  id: string;
  status: string;
  mode: 'theme' | 'custom';
  series: string | null;
  topic: string;
  mainObject: string;
  character: string;
  targetAge: string;
  imageStyle: string;
  requestedCount: number;
  includeImage: boolean;
  errorMessage: string | null;
  createdAt: string;
  groups: Array<{
    index: number;
    status: string;
    scriptData: ScriptData | null;
    promptData: ImagePromptData | null;
    imageUrl: string;
    captionData: CaptionData | null;
    errorMessage: string | null;
  }>;
}

interface WorkflowHistoryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onLoad: (run: WorkflowHistoryRun) => void;
}

export function WorkflowHistory({ open, onOpenChange, onLoad }: WorkflowHistoryProps) {
  const [runs, setRuns] = useState<WorkflowHistoryRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/workflows?limit=30');
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || '历史记录加载失败');
      setRuns(data.runs as WorkflowHistoryRun[]);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '历史记录加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) void loadRuns();
  }, [open, loadRuns]);

  const deleteRun = async (id: string) => {
    const response = await fetch(`/api/workflows?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    if (response.ok) setRuns((current) => current.filter((run) => run.id !== id));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[82vh] max-w-2xl overflow-hidden p-0">
        <DialogHeader className="border-b px-5 py-4">
          <DialogTitle>生成历史</DialogTitle>
          <DialogDescription>保存在当前账号中的最近任务</DialogDescription>
        </DialogHeader>

        <div className="max-h-[65vh] overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex h-48 items-center justify-center text-[#756d82]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              正在加载
            </div>
          ) : error ? (
            <div className="flex h-48 flex-col items-center justify-center gap-3 text-sm text-[#a34242]">
              <p>{error}</p>
              <Button variant="outline" size="sm" onClick={() => void loadRuns()}>
                <RotateCcw className="h-4 w-4" />重试
              </Button>
            </div>
          ) : runs.length === 0 ? (
            <div className="flex h-48 flex-col items-center justify-center text-[#756d82]">
              <BookOpen className="mb-3 h-8 w-8 text-[#b8afc2]" />
              <p className="text-sm">还没有生成记录</p>
            </div>
          ) : (
            <div className="divide-y divide-[#eee7f2]">
              {runs.map((run) => {
                const title = run.groups[0]?.scriptData?.story_title
                  || run.topic
                  || run.mainObject
                  || run.series
                  || '未命名任务';
                return (
                  <article key={run.id} className="flex items-center gap-3 py-3.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-medium text-[#40394d]">{title}</h3>
                        <span className={`shrink-0 text-xs ${run.status === 'completed' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {run.status === 'completed' ? '已完成' : run.status === 'failed' ? '失败' : '部分完成'}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-xs text-[#81788c]">
                        {new Date(run.createdAt).toLocaleString('zh-CN')} · {run.targetAge} · {run.groups.length} 组
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        onLoad(run);
                        onOpenChange(false);
                      }}
                    >
                      载入
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      title="删除记录"
                      aria-label="删除记录"
                      onClick={() => void deleteRun(run.id)}
                      className="text-[#9a91a6] hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

