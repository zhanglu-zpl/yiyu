'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Sparkles, BookOpen, Palette, Image, Share2, Play, Loader2, Copy, Check, Lightbulb, ChevronRight, History, LogOut, UserRound, AlertCircle, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { runWorkflowStream, WorkflowRequestError, WorkflowStreamError } from '@/lib/workflow-client';
import { AuthScreen } from '@/components/auth-screen';
import { WorkflowHistory, type WorkflowHistoryRun } from '@/components/workflow-history';
import { AGE_OPTIONS, CHARACTER_HINT, SERIES_OPTIONS, STYLE_OPTIONS, WORKFLOW_LIMITS } from '@/lib/workflow-options';
import type { AuthUser } from '@/lib/auth/types';
import type {
  CaptionData,
  ImagePromptData,
  ScriptData,
  ScriptSentence,
  VocabularyItem,
  WorkflowGroupResult,
  WorkflowMode,
  WorkflowStepKey,
  WorkflowStepStatus,
} from '@/lib/workflow-types';

interface WorkflowStep {
  key: Exclude<WorkflowStepKey, 'workflow'>;
  name: string;
  icon: React.ReactNode;
  status: WorkflowStepStatus;
}

interface WorkflowFailure {
  step: WorkflowStepKey;
  message: string;
}

const WORKFLOW_STEP_NAMES: Record<WorkflowStepKey, string> = {
  script: '文案生成',
  image_prompt: '生图提示词',
  caption: '发布文案',
  image: '图像生成',
  workflow: '生成任务',
};

// 带 IME 支持的输入Hook：解决拼音输入法合成中字符被截断的问题
function useImeInput(initialValue: string, maxLength: number) {
  const [value, setValue] = useState(initialValue);
  const [isComposing, setIsComposing] = useState(false);
  const [composingValue, setComposingValue] = useState(initialValue);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    if (isComposing) {
      // 拼音合成中，允许临时超过限制，不截断
      setComposingValue(val);
    } else {
      // 非合成状态，正常截断
      const limited = val.slice(0, maxLength);
      setValue(limited);
      setComposingValue(limited);
    }
  };

  const handleCompositionStart = () => {
    setIsComposing(true);
  };

  const handleCompositionEnd = (e: React.CompositionEvent<HTMLInputElement>) => {
    setIsComposing(false);
    // 合成结束，用最终值做截断
    const finalVal = (e.target as HTMLInputElement).value.slice(0, maxLength);
    setValue(finalVal);
    setComposingValue(finalVal);
  };

  const displayValue = isComposing ? composingValue : value;
  const count = value.length;

  // 外部设置值（如从 localStorage 恢复）
  const setExternalValue = (val: string) => {
    const limited = val.slice(0, maxLength);
    setValue(limited);
    setComposingValue(limited);
  };

  return {
    value,
    setValue: setExternalValue,
    displayValue,
    count,
    handleChange,
    handleCompositionStart,
    handleCompositionEnd,
  };
}

export default function HomePage() {
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'anonymous'>('loading');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authServiceError, setAuthServiceError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void fetch('/api/auth/me')
      .then(async (response) => {
        const data = await response.json();
        if (cancelled) return;
        if (response.ok) {
          setAuthUser(data.user as AuthUser);
          setAuthStatus('authenticated');
          return;
        }
        if (response.status === 503) setAuthServiceError(data.message || '登录服务暂不可用');
        setAuthStatus('anonymous');
      })
      .catch(() => {
        if (!cancelled) {
          setAuthServiceError('无法连接登录服务');
          setAuthStatus('anonymous');
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 'theme' = 主题选择模式（按系列批量生成）；'custom' = 自定义主题模式
  const [mode, setMode] = useState<WorkflowMode>('theme');
  const [series, setSeries] = useState('水果篇');
  const [targetAge, setTargetAge] = useState('3-6岁');
  const [imageStyle, setImageStyle] = useState('children_watercolor');
  const [generateCount, setGenerateCount] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [workflowFailure, setWorkflowFailure] = useState<WorkflowFailure | null>(null);
  const [currentGroupIndex, setCurrentGroupIndex] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  // 带 IME 支持的输入框，解决拼音输入法截断问题
  const topicInput = useImeInput('', WORKFLOW_LIMITS.topicMaxLength);
  const objectInput = useImeInput('', WORKFLOW_LIMITS.objectMaxLength);
  const characterInput = useImeInput('', WORKFLOW_LIMITS.characterMaxLength);

  const [includeImage, setIncludeImage] = useState(true);

  // ========== 服务端存储：加载用户配置，并迁移旧版本地配置 ==========
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    if (authStatus !== 'authenticated' || !authUser) {
      setHydrated(false);
      return;
    }

    let cancelled = false;
    const loadSettings = async () => {
      try {
        const response = await fetch('/api/settings');
        const data = await response.json();
        if (!response.ok) throw new Error(data.message || '设置加载失败');

        let cfg = data.settings;
        const legacy = localStorage.getItem('yiyu_config');
        const migrationKey = `yiyu_config_migrated_${authUser.id}`;
        if (legacy && !localStorage.getItem(migrationKey)) {
          const oldConfig = JSON.parse(legacy);
          cfg = {
            mode: oldConfig.mode || cfg?.mode || 'theme',
            series: oldConfig.series || cfg?.series || '水果篇',
            targetAge: oldConfig.targetAge || cfg?.targetAge || '3-6岁',
            imageStyle: oldConfig.imageStyle || cfg?.imageStyle || 'children_watercolor',
            generateCount: oldConfig.generateCount || cfg?.generateCount || 1,
            includeImage: typeof oldConfig.includeImage === 'boolean' ? oldConfig.includeImage : true,
            mainObject: oldConfig.objectValue || '',
            character: oldConfig.characterValue || '',
            topic: oldConfig.topicValue || '',
          };
          const migrationResponse = await fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cfg),
          });
          if (migrationResponse.ok) {
            localStorage.setItem(migrationKey, '1');
            localStorage.removeItem('yiyu_config');
          }
        }

        if (!cancelled && cfg) {
          if (cfg.mode) setMode(cfg.mode);
          if (cfg.series) setSeries(cfg.series);
          if (cfg.targetAge) setTargetAge(cfg.targetAge);
          if (cfg.imageStyle) setImageStyle(cfg.imageStyle);
          if (typeof cfg.generateCount === 'number') setGenerateCount(cfg.generateCount);
          if (typeof cfg.includeImage === 'boolean') setIncludeImage(cfg.includeImage);
          objectInput.setValue(cfg.mainObject || '');
          characterInput.setValue(cfg.character || '');
          topicInput.setValue(cfg.topic || '');
        }
      } catch (error) {
        console.error('Settings load error:', error);
      } finally {
        if (!cancelled) setHydrated(true);
      }
    };

    void loadSettings();
    return () => {
      cancelled = true;
    };
  }, [authStatus, authUser]);

  // 自动保存配置到当前账号
  useEffect(() => {
    if (!hydrated || authStatus !== 'authenticated') return;
    const timeout = window.setTimeout(() => {
      void fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          series,
          targetAge,
          imageStyle,
          generateCount,
          includeImage,
          mainObject: objectInput.value,
          character: characterInput.value,
          topic: topicInput.value,
        }),
      });
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [mode, series, targetAge, imageStyle, generateCount, includeImage,
      objectInput.value, characterInput.value, topicInput.value, hydrated, authStatus]);

  const baseSteps: WorkflowStep[] = [
    { key: 'script', name: '文案生成', icon: <BookOpen className="w-4 h-4" />, status: 'pending' },
    { key: 'image_prompt', name: '生图提示词', icon: <Palette className="w-4 h-4" />, status: 'pending' },
    { key: 'caption', name: '发布文案', icon: <Share2 className="w-4 h-4" />, status: 'pending' },
  ];
  const imageStep: WorkflowStep = { key: 'image', name: '图像生成', icon: <Image className="w-4 h-4" />, status: 'pending' };

  const [stepStatusMap, setStepStatusMap] = useState<Record<Exclude<WorkflowStepKey, 'workflow'>, WorkflowStepStatus>>({
    script: 'pending',
    image_prompt: 'pending',
    image: 'pending',
    caption: 'pending',
  });

  // 根据 includeImage 动态计算步骤列表
  const steps = useMemo(() => {
    const allSteps = includeImage ? [...baseSteps, imageStep] : baseSteps;
    return allSteps.map(s => ({ ...s, status: stepStatusMap[s.key] || 'pending' }));
  }, [includeImage, stepStatusMap]);

  // includeImage 变化时，重置 image 步骤状态
  useEffect(() => {
    setStepStatusMap(prev => ({ ...prev, image: 'pending' }));
  }, [includeImage]);

  const [groups, setGroups] = useState<WorkflowGroupResult[]>([]);

  const currentGroup = groups[currentGroupIndex] || null;

  const scrollRef = useRef<HTMLDivElement>(null);

  const handleSeriesChange = (value: string) => {
    setSeries(value);
  };

  const handleModeChange = (newMode: WorkflowMode) => {
    setMode(newMode);
  };

  const resetResults = () => {
    setStepStatusMap({
      script: 'pending',
      image_prompt: 'pending',
      image: 'pending',
      caption: 'pending',
    });
    setGroups([]);
    setCurrentGroupIndex(0);
    setWorkflowFailure(null);
  };

  const updateStepStatus = (key: WorkflowStepKey, status: WorkflowStepStatus) => {
    if (key === 'workflow') return;
    setStepStatusMap(prev => ({ ...prev, [key]: status }));
  };

  const parseJSONSafe = <T,>(text: string): T | null => {
    try {
      const cleaned = text.replace(/```json\s*/g, '').replace(/```\s*$/g, '').trim();
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
        return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
      }
      return JSON.parse(cleaned) as T;
    } catch {
      return null;
    }
  };

  // 文案复制功能
  const copyScript = useCallback((mode: 'full' | 'english' | 'chinese') => {
    const data = currentGroup?.scriptData;
    if (!data?.sentences) return;

    let text = '';
    if (mode === 'english') {
      text = data.sentences.map((s) => s.english).join('\n');
    } else if (mode === 'chinese') {
      text = data.sentences.map((s) => s.chinese).join('\n');
    } else {
      // 全文复制（含故事标题 + 教学重点 + 词汇）
      const titleText = data.story_title ? `【${data.story_title}】\n\n` : '';
      const sentencesText = data.sentences
        .map((s) => `${s.english}\n${s.chinese}\n📌 ${s.focus}`)
        .join('\n\n');
      const vocabText = data.vocabulary
        ? `\n\n今日词汇：\n${data.vocabulary.map((v) => `✅ ${v.word} - ${v.meaning}`).join('\n')}`
        : '';
      text = titleText + sentencesText + vocabText;
    }

    navigator.clipboard.writeText(text).then(() => {
      setCopied(mode);
      setTimeout(() => setCopied(null), 2000);
    });
  }, [currentGroup]);

  const copySingleSentence = useCallback((sentence: { english: string; chinese: string }, lang: 'english' | 'chinese') => {
    const text = lang === 'english' ? sentence.english : sentence.chinese;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(`sentence-${lang}`);
      setTimeout(() => setCopied(null), 1500);
    });
  }, []);

  const runWorkflow = useCallback(async () => {
    if (isRunning) return;

    // 校验
    if (mode === 'theme') {
      // 主题模式：系列 + 年龄 + 风格 + 数量都要有
      if (!series || !targetAge || !imageStyle || !generateCount) {
        alert('请选择主题系列和生成数量');
        return;
      }
    } else {
      // 自定义模式：主物品和主角色至少填一个
      if (!objectInput.value.trim() && !characterInput.value.trim()) {
        alert('自定义主题和主角色请至少填写一个');
        return;
      }
      if (!targetAge || !imageStyle) {
        alert('请选择年龄段和画面风格');
        return;
      }
    }

    setIsRunning(true);
    resetResults();

    // 初始化N组空白结果
    const initialGroups: WorkflowGroupResult[] = Array.from({ length: generateCount }, () => ({
      scriptText: '',
      scriptData: null,
      promptText: '',
      promptData: null,
      imageUrl: '',
      captionText: '',
      captionData: null,
    }));
    setGroups(initialGroups);

    const updateGroup = (idx: number, patch: Partial<(typeof initialGroups)[0]>) => {
      setGroups((prev) => {
        const next = [...prev];
        next[idx] = { ...next[idx], ...patch };
        return next;
      });
    };

    try {
      let groupIdx = 0;

      await runWorkflowStream(
        {
          mode,
          series,
          topic: topicInput.value,
          mainObject: objectInput.value,
          character: characterInput.value,
          targetAge,
          imageStyle,
          count: generateCount,
          includeImage,
        },
        (streamEvent) => {
          switch (streamEvent.event) {
            case 'group_start': {
              groupIdx = streamEvent.data.index;
              setCurrentGroupIndex(groupIdx);
              break;
            }
            case 'step_start': {
              updateStepStatus(streamEvent.data.step, 'running');
              break;
            }
            case 'step_complete': {
              updateStepStatus(streamEvent.data.step, 'done');

              if (streamEvent.data.step === 'script') {
                updateGroup(groupIdx, { scriptData: streamEvent.data.data as unknown as ScriptData });
              } else if (streamEvent.data.step === 'image_prompt') {
                updateGroup(groupIdx, { promptData: streamEvent.data.data as unknown as ImagePromptData });
              } else if (streamEvent.data.step === 'image') {
                const imgData = streamEvent.data.data as { image_url: string };
                updateGroup(groupIdx, { imageUrl: imgData.image_url });
              } else if (streamEvent.data.step === 'caption') {
                updateGroup(groupIdx, { captionData: streamEvent.data.data as unknown as CaptionData });
              }
              break;
            }
            case 'script_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], scriptText: next[groupIdx].scriptText + streamEvent.data };
                return next;
              });
              break;
            }
            case 'prompt_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], promptText: next[groupIdx].promptText + streamEvent.data };
                return next;
              });
              break;
            }
            case 'caption_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], captionText: next[groupIdx].captionText + streamEvent.data };
                return next;
              });
              break;
            }
            case 'error': {
              updateStepStatus(streamEvent.data.step, 'error');
              setWorkflowFailure({
                step: streamEvent.data.step,
                message: streamEvent.data.message,
              });
              break;
            }
            case 'done': {
              break;
            }
          }
        },
      );
    } catch (err) {
      console.error('Workflow error:', err);
      if (err instanceof WorkflowRequestError && err.status === 401) {
        setAuthUser(null);
        setAuthStatus('anonymous');
      } else {
        const step = err instanceof WorkflowStreamError ? err.step : 'workflow';
        setWorkflowFailure({
          step,
          message: err instanceof Error ? err.message : '生成失败，请稍后重试',
        });
        setStepStatusMap((prev) => {
          const next = { ...prev };
          for (const key of Object.keys(next) as Array<keyof typeof next>) {
            if (next[key] === 'running') next[key] = 'error';
          }
          if (step !== 'workflow') next[step] = 'error';
          return next;
        });
      }
    } finally {
      setIsRunning(false);
    }
  }, [isRunning, mode, series, targetAge, imageStyle, generateCount, includeImage, topicInput.value, objectInput.value, characterInput.value]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [groups, currentGroupIndex]);

  const handleAuthenticated = (user: AuthUser) => {
    setAuthUser(user);
    setAuthServiceError('');
    setHydrated(false);
    setAuthStatus('authenticated');
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthUser(null);
    setHydrated(false);
    setGroups([]);
    setAuthStatus('anonymous');
  };

  const handleLoadHistory = (run: WorkflowHistoryRun) => {
    setMode(run.mode);
    if (run.series) setSeries(run.series);
    setTargetAge(run.targetAge);
    setImageStyle(run.imageStyle);
    setGenerateCount(run.requestedCount);
    setIncludeImage(run.includeImage);
    objectInput.setValue(run.mainObject);
    characterInput.setValue(run.character);
    topicInput.setValue(run.topic);
    setGroups(
      run.groups.map((group) => ({
        scriptText: '',
        scriptData: group.scriptData,
        promptText: '',
        promptData: group.promptData,
        imageUrl: group.imageUrl,
        captionText: '',
        captionData: group.captionData,
      })),
    );
    setCurrentGroupIndex(0);
    setStepStatusMap({
      script: run.groups.some((group) => group.scriptData) ? 'done' : 'pending',
      image_prompt: run.groups.some((group) => group.promptData) ? 'done' : 'pending',
      caption: run.groups.some((group) => group.captionData) ? 'done' : 'pending',
      image: run.groups.some((group) => group.imageUrl) ? 'done' : 'pending',
    });
  };

  if (authStatus === 'loading') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#fffdfd] text-[#756d82]">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#8166bf]" />
        正在恢复登录状态
      </main>
    );
  }

  if (authStatus === 'anonymous' || !authUser) {
    return <AuthScreen onAuthenticated={handleAuthenticated} serviceError={authServiceError} />;
  }

  return (
    <div className="min-h-screen text-[#40394d]">
      <main className="mx-auto max-w-[1440px] px-3 py-3 sm:px-4 lg:px-5 lg:py-4">
        <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl border border-violet-100/70 bg-white/75 p-3 shadow-sm backdrop-blur-sm lg:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 to-pink-400 shadow-lg shadow-violet-200">
              <Sparkles className="h-4 w-4 text-white" />
            </div>
            <div className="min-w-0">
              <h1 className="bg-gradient-to-r from-violet-600 to-pink-500 bg-clip-text text-lg font-bold text-transparent">
                以渔素材生成
              </h1>
              <p className="truncate text-xs text-gray-500">
                {authUser.name}{authUser.role === 'staff' ? ' · 工作人员' : ''}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="ghost" size="icon" title="生成历史" aria-label="生成历史" onClick={() => setHistoryOpen(true)}>
              <History className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" title="退出登录" aria-label="退出登录" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[64px_minmax(0,4fr)_minmax(0,6fr)] lg:gap-4 xl:grid-cols-[68px_minmax(0,4fr)_minmax(0,6fr)]">
          <aside className="hidden min-h-[calc(100vh-2rem)] flex-col items-center justify-between rounded-2xl border border-violet-100/70 bg-white/80 px-2 py-4 shadow-sm backdrop-blur-sm lg:flex">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-400 to-pink-400 shadow-lg shadow-violet-200">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <div className="flex flex-1 items-center justify-center py-5">
              <h1 className="bg-gradient-to-b from-violet-600 to-pink-500 bg-clip-text text-xl font-bold tracking-[0.28em] text-transparent [writing-mode:vertical-rl]">
                以渔素材
              </h1>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Button variant="ghost" size="icon" title={`当前账号：${authUser.name}${authUser.role === 'staff' ? '（工作人员）' : ''}`} aria-label={`当前账号：${authUser.name}`}>
                <UserRound className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" title="生成历史" aria-label="生成历史" onClick={() => setHistoryOpen(true)}>
                <History className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" title="退出登录" aria-label="退出登录" onClick={() => void handleLogout()}>
                <LogOut className="h-4 w-4" />
              </Button>
            </div>
          </aside>

          {/* 左侧：输入表单 */}
          <div className="space-y-3 lg:col-start-2">
            <Card className="border-violet-100/70 bg-white/85 shadow-sm">
              <CardContent className="space-y-2.5 p-3 lg:p-3.5">
                {/* 模式切换 */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-violet-50/80 p-1">
                  <button
                    type="button"
                    onClick={() => handleModeChange('theme')}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      mode === 'theme'
                        ? 'bg-white text-violet-600 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    主题选择
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModeChange('custom')}
                    className={`rounded-md px-3 py-1.5 text-sm font-medium transition-all ${
                      mode === 'custom'
                        ? 'bg-white text-violet-600 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    自定义主题
                  </button>
                </div>

                {/* 主题选择模式 */}
                {mode === 'theme' && (
                  <div className="animate-in fade-in duration-200">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">主题系列 <span className="text-rose-400">*</span></Label>
                      <select
                        value={series}
                        onChange={(e) => handleSeriesChange(e.target.value)}
                        className="h-9 w-full rounded-lg border border-amber-200 bg-white px-3 text-sm text-gray-800 transition-all focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-200"
                      >
                        {SERIES_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                  </div>
                )}

                {/* 自定义主题模式 */}
                {mode === 'custom' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        自定义主题 <span className="text-xs text-gray-400">（最多{WORKFLOW_LIMITS.objectMaxLength}字）</span>
                      </Label>
                      <Input
                        value={objectInput.displayValue}
                        onChange={objectInput.handleChange}
                        onCompositionStart={objectInput.handleCompositionStart}
                        onCompositionEnd={objectInput.handleCompositionEnd}
                        placeholder="如：苹果、气球、汽车"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        主角色 <span className="text-xs text-gray-400">（最多{WORKFLOW_LIMITS.characterMaxLength}字）</span>
                      </Label>
                      <Input
                        value={characterInput.displayValue}
                        onChange={characterInput.handleChange}
                        onCompositionStart={characterInput.handleCompositionStart}
                        onCompositionEnd={characterInput.handleCompositionEnd}
                        placeholder="如：小猫、小女孩、恐龙"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                      <p className="text-xs leading-relaxed text-gray-400 lg:hidden">
                        💡 {CHARACTER_HINT}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        具体描述 <span className="text-xs text-gray-400">（最多{WORKFLOW_LIMITS.topicMaxLength}字）</span>
                      </Label>
                      <Input
                        value={topicInput.displayValue}
                        onChange={topicInput.handleChange}
                        onCompositionStart={topicInput.handleCompositionStart}
                        onCompositionEnd={topicInput.handleCompositionEnd}
                        placeholder="如：森林里红色的苹果掉了下来"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                      <p className="text-xs leading-relaxed text-gray-400 lg:hidden">
                        💡 描述一个具体场景或故事情境，让文案和配图更有画面感
                      </p>
                    </div>

                    <p className="-mt-2 text-xs text-gray-400 lg:hidden">
                      ⚠️ 自定义主题和主角色请至少填写一个
                    </p>
                  </div>
                )}

                <div className="h-px bg-violet-100" />

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">目标年龄段</Label>
                  <select
                    value={targetAge}
                    onChange={(e) => setTargetAge(e.target.value)}
                    className="h-9 w-full rounded-lg border border-amber-200 bg-white px-3 text-sm text-gray-800 transition-all focus:border-violet-300 focus:outline-none focus:ring-2 focus:ring-violet-200"
                  >
                    {AGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-violet-100 bg-gradient-to-r from-violet-50/70 to-pink-50/70 p-2">
                  <div className="flex items-center gap-2">
                    <Image className="w-4 h-4 text-violet-400" />
                    <span className="text-sm font-medium text-gray-700">生成配图</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIncludeImage(!includeImage)}
                    className={`w-11 h-6 rounded-full transition-all relative ${
                      includeImage ? 'bg-gradient-to-r from-violet-400 to-purple-500' : 'bg-gray-200'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-md transition-all ${
                        includeImage ? 'left-5' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>
                <p className="-mt-1 text-xs leading-relaxed text-gray-400 lg:hidden">
                  {includeImage ? '已开启，生成完整文案+主视觉配图' : '已关闭，仅生成文案和发布文案，速度更快'}
                </p>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">画面风格</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {STYLE_OPTIONS.map((style) => (
                      <button
                        key={style.value}
                        type="button"
                        onClick={() => setImageStyle(style.value)}
                        className={`rounded-lg border p-2 text-left transition-all ${
                          imageStyle === style.value
                            ? 'border-violet-300 bg-violet-50 ring-2 ring-violet-200'
                            : 'border-violet-100 bg-white hover:border-violet-200'
                        }`}
                      >
                        <div className="text-sm font-medium text-gray-800">{style.label}</div>
                        <div className="mt-0.5 text-xs text-gray-500 lg:hidden">{style.description}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">
                    生成数量
                    {mode === 'theme' && <span className="text-xs text-violet-500 ml-2">（每组内容不同）</span>}
                  </Label>
                  <div className="grid grid-cols-6 gap-2">
                    {[1, 2, 3, 4, 5, 6].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setGenerateCount(num)}
                        disabled={isRunning}
                        className={`h-8 rounded-lg border text-sm font-medium transition-all ${
                          generateCount === num
                            ? 'border-violet-300 bg-violet-50 text-violet-700 ring-2 ring-violet-200'
                            : 'border-violet-100 bg-white text-gray-600 hover:border-violet-200'
                        } disabled:opacity-50`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 lg:hidden">最多生成 6 组不同的文案与配图</p>
                </div>

                <Button
                  onClick={runWorkflow}
                  disabled={
                    isRunning ||
                    targetAge === '' ||
                    (mode === 'theme' && series === '') ||
                    (mode === 'custom' && !objectInput.value.trim() && !characterInput.value.trim())
                  }
                  className="h-11 w-full rounded-xl bg-gradient-to-r from-violet-500 to-pink-500 font-medium text-white shadow-lg shadow-violet-200/50 transition-all hover:-translate-y-0.5 hover:from-violet-600 hover:to-pink-600 disabled:opacity-60 disabled:hover:translate-y-0 disabled:shadow-none"
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      生成中...
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 mr-2" />
                      开始生成
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>

            {/* 待开发 / 需求收集 */}
            <Card className="cursor-pointer border-dashed border-violet-200 bg-white/60 shadow-sm transition-all hover:border-violet-300 hover:bg-violet-50/40 group lg:hidden">
              <CardContent className="py-2.5 px-3">
                <div
                  className="flex items-center gap-2.5 cursor-pointer"
                  onClick={() => {
                    const email = 'feedback@example.com';
                    window.location.href = `mailto:${email}?subject=${encodeURIComponent('以渔 - 功能建议')}`;
                  }}
                >
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-100 to-pink-100 transition-transform group-hover:scale-105">
                    <Lightbulb className="h-3.5 w-3.5 text-violet-500" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-600">待开发功能</span>
                      <span className="text-[9px] px-1 py-0.5 rounded-full bg-violet-100 text-violet-600 font-medium">
                        规划中
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-0.5 truncate">
                      有想要的功能？告诉我
                    </p>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-gray-300" />
                </div>
              </CardContent>
            </Card>

          </div>

          {/* 右侧：输出结果 */}
          <div className="space-y-3 lg:col-start-3" ref={scrollRef}>
            {workflowFailure && (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-800 sm:flex-row sm:items-center"
              >
                <AlertCircle className="h-5 w-5 flex-shrink-0 text-red-500" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">
                    {WORKFLOW_STEP_NAMES[workflowFailure.step]}失败
                  </p>
                  <p className="mt-0.5 text-sm leading-5 text-red-700">
                    {workflowFailure.message}
                  </p>
                </div>
                {!isRunning && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={runWorkflow}
                    className="self-start border-red-200 bg-white text-red-700 hover:bg-red-100 sm:self-auto"
                  >
                    <RotateCcw className="mr-1.5 h-4 w-4" />
                    重试
                  </Button>
                )}
              </div>
            )}

            {/* 横向流程图 */}
            <div className="rounded-2xl border border-violet-100/70 bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm">
              <div className="flex items-center justify-between gap-2">
                {steps.map((step, idx) => (
                  <div key={step.key} className="flex items-center flex-1">
                    <div className="flex flex-col items-center gap-1.5 flex-1">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-medium transition-all shadow-sm ${
                          step.status === 'done'
                            ? 'bg-gradient-to-br from-emerald-400 to-teal-500 text-white'
                            : step.status === 'running'
                            ? 'bg-gradient-to-br from-violet-400 to-purple-500 text-white animate-pulse'
                            : step.status === 'error'
                            ? 'bg-red-400 text-white'
                            : 'bg-gray-100 text-gray-400'
                        }`}
                      >
                        {step.status === 'done' ? (
                          '✓'
                        ) : step.status === 'running' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : step.status === 'error' ? (
                          '!'
                        ) : (
                          <span className="font-medium">{idx + 1}</span>
                        )}
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap ${
                          step.status === 'done'
                            ? 'text-emerald-600'
                            : step.status === 'running'
                            ? 'text-violet-600'
                            : step.status === 'error'
                            ? 'text-red-500'
                            : 'text-gray-400'
                        }`}
                      >
                        {step.name}
                      </span>
                    </div>
                    {idx < steps.length - 1 && (
                      <div className="flex-1 mx-1 -mt-5">
                        <div
                          className={`h-0.5 rounded-full transition-all duration-500 ${
                            step.status === 'done'
                              ? 'bg-gradient-to-r from-emerald-400 to-teal-300'
                              : 'bg-gray-200'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 组选择器（多组生成时显示） */}
            {groups.length > 1 && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium text-gray-600 mr-1">第 {currentGroupIndex + 1} / {groups.length} 组</span>
                {groups.map((_, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentGroupIndex(idx)}
                    className={`w-8 h-8 rounded-lg text-sm font-medium transition-all ${
                      currentGroupIndex === idx
                        ? 'bg-gradient-to-r from-violet-500 to-pink-500 text-white shadow-md'
                        : 'border border-violet-100 bg-white/80 text-gray-600 hover:border-violet-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <Tabs defaultValue="script" className="w-full">
              <TabsList className="mb-4 grid grid-cols-4 rounded-xl border border-violet-100/70 bg-white/60 p-1">
                <TabsTrigger
                  value="script"
                  className="rounded-lg text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white"
                >
                  <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                  文案
                </TabsTrigger>
                <TabsTrigger
                  value="prompt"
                  className="rounded-lg text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white"
                >
                  <Palette className="w-3.5 h-3.5 mr-1.5" />
                  提示词
                </TabsTrigger>
                <TabsTrigger
                  value="caption"
                  className="rounded-lg text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  发布文案
                </TabsTrigger>
                {includeImage && (
                  <TabsTrigger
                    value="image"
                    className="rounded-lg text-sm data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white"
                  >
                    <Image className="w-3.5 h-3.5 mr-1.5" />
                    配图
                  </TabsTrigger>
                )}
              </TabsList>

              {/* 文案Tab */}
              <TabsContent value="script" className="mt-0">
                <Card className="min-h-[500px] border-violet-100/70 bg-white/85 shadow-sm backdrop-blur-sm">
                  <CardContent className="pt-5">
                    {currentGroup?.scriptData ? (
                      <div className="space-y-5">
                        {/* 6句式文案 - 头部 + 复制按钮 */}
                        <div>
                          <div className="flex items-center justify-between mb-3">
                            <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
                              <Badge variant="secondary" className="bg-violet-100 text-violet-700 hover:bg-violet-100">
                                文案故事
                              </Badge>
                              {currentGroup?.scriptData?.story_title && (
                                <span className="text-violet-600 font-medium">
                                  · {currentGroup.scriptData.story_title}
                                </span>
                              )}
                            </h3>
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => copyScript('english')}
                                className="flex items-center gap-1 px-2.5 py-1 text-xs text-violet-600 bg-violet-50 rounded-lg hover:bg-violet-100 transition-colors"
                              >
                                {copied === 'english' ? (
                                  <><Check className="w-3 h-3" />已复制</>
                                ) : (
                                  <><Copy className="w-3 h-3" />复制英文</>
                                )}
                              </button>
                              <button
                                onClick={() => copyScript('chinese')}
                                className="flex items-center gap-1 px-2.5 py-1 text-xs text-teal-600 bg-teal-50 rounded-lg hover:bg-teal-100 transition-colors"
                              >
                                {copied === 'chinese' ? (
                                  <><Check className="w-3 h-3" />已复制</>
                                ) : (
                                  <><Copy className="w-3 h-3" />复制中文</>
                                )}
                              </button>
                              <button
                                onClick={() => copyScript('full')}
                                className="flex items-center gap-1 px-2.5 py-1 text-xs text-pink-600 bg-pink-50 rounded-lg hover:bg-pink-100 transition-colors"
                              >
                                {copied === 'full' ? (
                                  <><Check className="w-3 h-3" />已复制</>
                                ) : (
                                  <><Copy className="w-3 h-3" />复制全文</>
                                )}
                              </button>
                            </div>
                          </div>
                          <div className="space-y-2.5">
                            {currentGroup.scriptData.sentences?.map((s) => (
                              <div
                                key={s.index}
                                className="rounded-xl border border-violet-100/60 bg-gradient-to-r from-violet-50/80 to-pink-50/80 p-3"
                              >
                                <div className="group flex items-start justify-between gap-2 min-w-0">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-base font-medium text-gray-800 leading-relaxed">
                                      {s.english}
                                    </p>
                                    <p className="text-sm text-gray-500 mt-0.5">{s.chinese}</p>
                                    <p className="text-xs text-violet-500 mt-1">📌 {s.focus}</p>
                                  </div>
                                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 shrink-0">
                                    <button
                                      onClick={() => copySingleSentence(s, 'english')}
                                      title="复制英文"
                                      className="p-1.5 rounded-md text-violet-500 hover:text-violet-700 hover:bg-violet-100/80 transition-colors"
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* 词汇卡 */}
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-3 flex items-center gap-2">
                            <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
                              今日词汇
                            </Badge>
                          </h3>
                          <div className="flex flex-wrap gap-2">
                            {currentGroup?.scriptData?.vocabulary?.map((v, i) => (
                              <div
                                key={i}
                                className="px-3 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-sm"
                              >
                                <span className="font-semibold text-emerald-700">{v.word}</span>
                                <span className="text-emerald-600 ml-1.5">· {v.meaning}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : currentGroup?.scriptText ? (
                      <div className="space-y-2">
                        <p className="text-xs text-gray-400 mb-2">生成中...</p>
                        <pre className="text-sm text-gray-600 whitespace-pre-wrap font-mono bg-gray-50 p-4 rounded-lg">
                          {currentGroup.scriptText}
                        </pre>
                      </div>
                    ) : (
                      <div className="h-[400px] flex flex-col items-center justify-center text-gray-400">
                        <BookOpen className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm">输入参数后点击「开始生成」</p>
                        <p className="text-xs mt-1">6句式英语启蒙文案将在这里展示</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* 提示词Tab */}
              <TabsContent value="prompt" className="mt-0">
                <Card className="min-h-[500px] border-violet-100/70 bg-white/85 shadow-sm backdrop-blur-sm">
                  <CardContent className="pt-5">
                    {currentGroup?.promptData ? (
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-2">画面描述</h3>
                          <p className="rounded-lg border border-amber-100 bg-amber-50/50 p-3 text-sm leading-relaxed text-gray-600">
                            {currentGroup.promptData.scene_description}
                          </p>
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-2">
                            英文提示词
                            <span className="ml-2 text-xs font-normal text-gray-400">（可复制到即梦/其他生图工具）</span>
                          </h3>
                          <ScrollArea className="h-[280px] rounded-lg border border-amber-100 bg-gray-50/50 p-4">
                            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                              {currentGroup.promptData.image_prompt}
                            </p>
                          </ScrollArea>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            主色调：{currentGroup.promptData.main_color}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            比例：9:16 竖屏
                          </Badge>
                        </div>
                      </div>
                    ) : currentGroup?.promptText ? (
                      <div className="space-y-2">
                        <p className="text-xs text-gray-400 mb-2">生成中...</p>
                        <pre className="text-sm text-gray-600 whitespace-pre-wrap font-mono bg-gray-50 p-4 rounded-lg">
                          {currentGroup.promptText}
                        </pre>
                      </div>
                    ) : (
                      <div className="h-[400px] flex flex-col items-center justify-center text-gray-400">
                        <Palette className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm">生图提示词将在这里展示</p>
                        <p className="text-xs mt-1">可直接复制到即梦/其他AI绘画工具</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* 配图Tab */}
              <TabsContent value="image" className="mt-0">
                <Card className="min-h-[500px] border-violet-100/70 bg-white/85 shadow-sm backdrop-blur-sm">
                  <CardContent className="pt-5">
                    {currentGroup?.imageUrl ? (
                      <div className="space-y-4">
                        <div className="flex justify-center">
                          <div className="relative w-64 overflow-hidden rounded-2xl border-4 border-white shadow-2xl shadow-violet-200/50">
                            <img
                              src={currentGroup.imageUrl}
                              alt="生成的主视觉图"
                              className="w-full h-auto"
                            />
                            <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-black/40 to-transparent" />
                          </div>
                        </div>
                        <div className="flex justify-center gap-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => window.open(currentGroup.imageUrl, '_blank')}
                            className="rounded-full"
                          >
                            打开原图
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={async () => {
                              try {
                                const res = await fetch(currentGroup.imageUrl);
                                const blob = await res.blob();
                                const url = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `${topicInput.value.replace(/\s+/g, '_')}_cover.png`;
                                a.click();
                                URL.revokeObjectURL(url);
                              } catch (e) {
                                window.open(currentGroup.imageUrl, '_blank');
                              }
                            }}
                            className="rounded-full border-0 bg-gradient-to-r from-violet-500 to-pink-500 text-white hover:from-violet-600 hover:to-pink-600"
                          >
                            下载图片
                          </Button>
                        </div>
                        <p className="text-center text-xs text-gray-400">
                          9:16 竖屏 · 儿童绘本水彩风 · 可直接用于视频主视觉
                        </p>
                      </div>
                    ) : steps.find((s) => s.key === 'image')?.status === 'running' ? (
                      <div className="h-[400px] flex flex-col items-center justify-center">
                        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-violet-200 to-pink-200 animate-pulse">
                          <Image className="w-8 h-8 text-white" />
                        </div>
                        <p className="text-sm text-gray-600 font-medium">正在生成配图...</p>
                        <p className="text-xs text-gray-400 mt-1">Seedream 5.0 绘画中，约需10-20秒</p>
                      </div>
                    ) : (
                      <div className="h-[400px] flex flex-col items-center justify-center text-gray-400">
                        <Image className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm">主视觉图将在这里展示</p>
                        <p className="text-xs mt-1">9:16 竖屏 · 儿童绘本水彩风格</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>

              {/* 发布文案Tab */}
              <TabsContent value="caption" className="mt-0">
                <Card className="min-h-[500px] border-violet-100/70 bg-white/85 shadow-sm backdrop-blur-sm">
                  <CardContent className="pt-5">
                    {currentGroup?.captionData ? (
                      <div className="space-y-4">
                        {/* 抖音 */}
                        <div className="rounded-xl border border-rose-100 bg-gradient-to-br from-rose-50 to-orange-50 p-4">
                          <h3 className="text-sm font-semibold text-rose-600 mb-2 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-rose-500" />
                            抖音
                          </h3>
                          <p className="text-sm font-medium text-gray-800 mb-2">
                            {currentGroup.captionData.douyin?.title}
                          </p>
                          <p className="text-sm text-gray-600 whitespace-pre-wrap leading-relaxed">
                            {currentGroup.captionData.douyin?.content}
                          </p>
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {currentGroup.captionData.douyin?.tags?.map((tag, i) => (
                              <span key={i} className="text-xs text-rose-500">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* 小红书 */}
                        <div className="rounded-xl border border-red-100 bg-gradient-to-br from-red-50 to-pink-50 p-4">
                          <h3 className="text-sm font-semibold text-red-500 mb-2 flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-red-500" />
                            小红书
                          </h3>
                          <p className="text-sm font-medium text-gray-800 mb-2">
                            {currentGroup.captionData.xiaohongshu?.title}
                          </p>
                          <p className="text-sm text-gray-600 whitespace-pre-wrap leading-relaxed">
                            {currentGroup.captionData.xiaohongshu?.content}
                          </p>
                          <div className="flex flex-wrap gap-1.5 mt-3">
                            {currentGroup.captionData.xiaohongshu?.tags?.map((tag, i) => (
                              <span key={i} className="text-xs text-red-400">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    ) : currentGroup?.captionText ? (
                      <div className="space-y-2">
                        <p className="text-xs text-gray-400 mb-2">生成中...</p>
                        <pre className="text-sm text-gray-600 whitespace-pre-wrap font-mono bg-gray-50 p-4 rounded-lg">
                          {currentGroup.captionText}
                        </pre>
                      </div>
                    ) : (
                      <div className="h-[400px] flex flex-col items-center justify-center text-gray-400">
                        <Share2 className="w-12 h-12 mb-3 opacity-30" />
                        <p className="text-sm">发布文案将在这里展示</p>
                        <p className="text-xs mt-1">抖音 + 小红书双平台文案</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

            <Card className="group hidden cursor-pointer border-dashed border-violet-200 bg-white/60 shadow-sm transition-all hover:border-violet-300 hover:bg-violet-50/40 lg:block">
              <CardContent className="px-3 py-2.5">
                <div
                  className="flex cursor-pointer items-center gap-2.5"
                  onClick={() => {
                    const email = 'feedback@example.com';
                    window.location.href = `mailto:${email}?subject=${encodeURIComponent('以渔 - 功能建议')}`;
                  }}
                >
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-violet-100 to-pink-100 transition-transform group-hover:scale-105">
                    <Lightbulb className="h-3.5 w-3.5 text-violet-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-gray-600">待开发功能</span>
                      <span className="rounded-full bg-violet-100 px-1 py-0.5 text-[9px] font-medium text-violet-600">规划中</span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-gray-400">有想要的功能？告诉我</p>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-gray-300" />
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <WorkflowHistory
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        onLoad={handleLoadHistory}
      />

      {/* 底部 */}
      <footer className="mt-8 pb-6 text-center">
        <p className="text-xs text-gray-400">
          DeepSeek-V3 × Seedream 5.0 · 每日英语听读视频工作流
        </p>
      </footer>
    </div>
  );
}
