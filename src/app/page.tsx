'use client';

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import { Sparkles, BookOpen, Palette, Image, Share2, Play, Loader2, Copy, Check, Lightbulb, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';

interface WorkflowStep {
  key: string;
  name: string;
  icon: React.ReactNode;
  status: 'pending' | 'running' | 'done' | 'error';
}

interface ScriptSentence {
  index: number;
  english: string;
  chinese: string;
  focus: string;
}

interface VocabularyItem {
  word: string;
  meaning: string;
}

const SERIES_OPTIONS = [
  // 基础认知类
  { value: '颜色篇', label: '颜色篇 Colors', default: '绿色 Green', object: '苹果', character: '松鼠' },
  { value: '形状篇', label: '形状篇 Shapes', default: '圆形 Circle', object: '皮球', character: '小熊' },
  { value: '数字篇', label: '数字篇 Numbers', default: '数字一 One', object: '气球', character: '小鸟' },
  { value: '字母篇', label: '字母篇 ABC', default: '字母A A', object: '苹果', character: '蚂蚁' },
  { value: '反义词篇', label: '反义词 Opposites', default: '大与小 Big & Small', object: '大象', character: '蚂蚁' },
  // 自然生物类
  { value: '动物篇', label: '动物篇 Animals', default: '小猫 Cat', object: '猫', character: '蝴蝶' },
  { value: '海洋动物篇', label: '海洋动物 Sea Animals', default: '小丑鱼 Fish', object: '小丑鱼', character: '海龟' },
  { value: '昆虫篇', label: '昆虫篇 Insects', default: '蝴蝶 Butterfly', object: '花朵', character: '蝴蝶' },
  { value: '鸟类篇', label: '鸟类 Birds', default: '小鸟 Bird', object: '鸟巢', character: '小鸟' },
  { value: '恐龙篇', label: '恐龙篇 Dinosaurs', default: '霸王龙 T-Rex', object: '火山', character: '霸王龙' },
  // 食物类
  { value: '水果篇', label: '水果篇 Fruits', default: '香蕉 Banana', object: '香蕉', character: '猴子' },
  { value: '蔬菜篇', label: '蔬菜篇 Vegetables', default: '胡萝卜 Carrot', object: '胡萝卜', character: '兔子' },
  { value: '食物篇', label: '食物篇 Food', default: '蛋糕 Cake', object: '蛋糕', character: '小熊' },
  { value: '饮品篇', label: '饮品 Drinks', default: '牛奶 Milk', object: '牛奶', character: '小牛' },
  // 日常生活类
  { value: '交通工具篇', label: '交通工具 Vehicles', default: '小汽车 Car', object: '汽车', character: '兔子' },
  { value: '身体部位篇', label: '身体部位 Body', default: '眼睛 Eyes', object: '脸蛋', character: '小女孩' },
  { value: '衣服篇', label: '衣服 Clothes', default: 'T恤 T-shirt', object: 'T恤', character: '小熊' },
  { value: '家具篇', label: '家具家具 Home', default: '椅子 Chair', object: '椅子', character: '小猫' },
  { value: '玩具篇', label: '玩具篇 Toys', default: '积木 Blocks', object: '积木', character: '小男孩' },
  // 自然场景类
  { value: '天气篇', label: '天气篇 Weather', default: '晴天 Sunny', object: '太阳', character: '小兔子' },
  { value: '季节篇', label: '季节篇 Seasons', default: '春天 Spring', object: '花朵', character: '蝴蝶' },
  { value: '植物篇', label: '植物篇 Plants', default: '向日葵 Sunflower', object: '向日葵', character: '小蜜蜂' },
  { value: '太空篇', label: '太空 Space', default: '月亮 Moon', object: '火箭', character: '宇航员' },
  // 进阶主题
  { value: '职业篇', label: '职业 Jobs', default: '医生 Doctor', object: '听诊器', character: '医生' },
  { value: '运动篇', label: '运动 Sports', default: '足球 Soccer', object: '足球', character: '小男孩' },
  { value: '乐器篇', label: '乐器 Musical', default: '钢琴 Piano', object: '钢琴', character: '小女孩' },
  { value: '节日篇', label: '节日 Festivals', default: '圣诞节 Christmas', object: '圣诞树', character: '雪人' },
];

const AGE_OPTIONS = [
  { value: '3-6岁', label: '3-6岁 幼儿启蒙' },
  { value: '6-9岁', label: '6-9岁 小学低段' },
  { value: '9-12岁', label: '9-12岁 小学高段' },
  { value: '12-15岁', label: '12-15岁 初中阶段' },
];

const STYLE_OPTIONS = [
  { value: 'children_watercolor', label: '儿童绘本水彩', description: '柔和水彩质感，马卡龙色调' },
  { value: 'cute_3d', label: '可爱3D卡通', description: '圆润Q萌，皮克斯风格' },
  { value: 'flat_illustration', label: '扁平插画', description: '简约干净，现代扁平风' },
  { value: 'anime_manga', label: '日系动漫', description: '清新唯美，动漫风格' },
  { value: 'realistic_photo', label: '写实摄影风', description: '真实质感，高清照片' },
  { value: 'chinese_painting', label: '中国风水墨', description: '水墨韵味，国风意境' },
];

const CHARACTER_HINT = '可选：人物（小女孩/宇航员/公主）、动物（小猫/恐龙/兔子）、物品（机器人/精灵/魔法书）、植物（向日葵/精灵树/蘑菇）';
const TOPIC_MAX_LENGTH = 20;
const OBJECT_MAX_LENGTH = 8;
const CHARACTER_MAX_LENGTH = 8;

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
  // 'theme' = 主题选择模式（按系列批量生成）；'custom' = 自定义主题模式
  const [mode, setMode] = useState<'theme' | 'custom'>('theme');
  const [series, setSeries] = useState('水果篇');
  const [targetAge, setTargetAge] = useState('3-6岁');
  const [imageStyle, setImageStyle] = useState('children_watercolor');
  const [generateCount, setGenerateCount] = useState(1);
  const [isRunning, setIsRunning] = useState(false);
  const [currentGroupIndex, setCurrentGroupIndex] = useState(0);
  const [copied, setCopied] = useState<string | null>(null);

  // 带 IME 支持的输入框，解决拼音输入法截断问题
  const topicInput = useImeInput('', TOPIC_MAX_LENGTH);
  const objectInput = useImeInput('', OBJECT_MAX_LENGTH);
  const characterInput = useImeInput('', CHARACTER_MAX_LENGTH);

  const [includeImage, setIncludeImage] = useState(true);

  // ========== 本地存储：加载用户配置 ==========
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    try {
      const saved = localStorage.getItem('yiyu_config');
      if (saved) {
        const cfg = JSON.parse(saved);
        if (cfg.mode) setMode(cfg.mode);
        if (cfg.series) setSeries(cfg.series);
        if (cfg.targetAge) setTargetAge(cfg.targetAge);
        if (cfg.imageStyle) setImageStyle(cfg.imageStyle);
        if (typeof cfg.generateCount === 'number') setGenerateCount(cfg.generateCount);
        if (typeof cfg.includeImage === 'boolean') setIncludeImage(cfg.includeImage);
        if (cfg.objectValue !== undefined) objectInput.setValue(cfg.objectValue);
        if (cfg.characterValue !== undefined) characterInput.setValue(cfg.characterValue);
        if (cfg.topicValue !== undefined) topicInput.setValue(cfg.topicValue);
      }
    } catch {
      // 忽略读取错误
    }
    setHydrated(true);
  }, []);

  // 自动保存配置
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem('yiyu_config', JSON.stringify({
        mode,
        series,
        targetAge,
        imageStyle,
        generateCount,
        includeImage,
        objectValue: objectInput.value,
        characterValue: characterInput.value,
        topicValue: topicInput.value,
      }));
    } catch {
      // 忽略存储错误
    }
  }, [mode, series, targetAge, imageStyle, generateCount, includeImage,
      objectInput.value, characterInput.value, topicInput.value, hydrated]);

  const baseSteps: WorkflowStep[] = [
    { key: 'script', name: '文案生成', icon: <BookOpen className="w-4 h-4" />, status: 'pending' },
    { key: 'image_prompt', name: '生图提示词', icon: <Palette className="w-4 h-4" />, status: 'pending' },
    { key: 'caption', name: '发布文案', icon: <Share2 className="w-4 h-4" />, status: 'pending' },
  ];
  const imageStep: WorkflowStep = { key: 'image', name: '图像生成', icon: <Image className="w-4 h-4" />, status: 'pending' };

  const [stepStatusMap, setStepStatusMap] = useState<Record<string, WorkflowStep['status']>>({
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

  const [groups, setGroups] = useState<Array<{
    scriptText: string;
    scriptData: { story_title?: string; sentences: ScriptSentence[]; vocabulary: VocabularyItem[] } | null;
    promptText: string;
    promptData: { image_prompt: string; scene_description: string; main_color: string } | null;
    imageUrl: string;
    captionText: string;
    captionData: {
      douyin: { title: string; content: string; tags: string[] };
      xiaohongshu: { title: string; content: string; tags: string[] };
    } | null;
  }>>([]);

  const currentGroup = groups[currentGroupIndex] || null;

  const scrollRef = useRef<HTMLDivElement>(null);

  const handleSeriesChange = (value: string) => {
    setSeries(value);
  };

  const handleModeChange = (newMode: 'theme' | 'custom') => {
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
  };

  const updateStepStatus = (key: string, status: WorkflowStep['status']) => {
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
    const initialGroups = Array.from({ length: generateCount }, () => ({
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
      const response = await fetch('/api/workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          series,
          topic: topicInput.value,
          mainObject: objectInput.value,
          character: characterInput.value,
          targetAge,
          imageStyle,
          count: generateCount,
          includeImage,
        }),
      });

      if (!response.ok) {
        throw new Error('请求失败');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('无法读取响应');

      const decoder = new TextDecoder();
      let buffer = '';
      let groupIdx = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const eventStr of events) {
          if (!eventStr.trim()) continue;

          const lines = eventStr.split('\n');
          let event = '';
          let data = '';

          for (const line of lines) {
            if (line.startsWith('event: ')) {
              event = line.slice(7);
            } else if (line.startsWith('data: ')) {
              data += line.slice(6);
            }
          }

          if (!event) continue;

          switch (event) {
            case 'group_start': {
              const groupData = JSON.parse(data) as { index: number };
              groupIdx = groupData.index;
              setCurrentGroupIndex(groupIdx);
              break;
            }
            case 'step_start': {
              const stepData = JSON.parse(data) as { step: string };
              updateStepStatus(stepData.step, 'running');
              break;
            }
            case 'step_complete': {
              const stepData = JSON.parse(data) as {
                step: string;
                data: Record<string, unknown>;
              };
              updateStepStatus(stepData.step, 'done');

              if (stepData.step === 'script') {
                updateGroup(groupIdx, { scriptData: stepData.data as any });
              } else if (stepData.step === 'image_prompt') {
                updateGroup(groupIdx, { promptData: stepData.data as any });
              } else if (stepData.step === 'image') {
                const imgData = stepData.data as { image_url: string };
                updateGroup(groupIdx, { imageUrl: imgData.image_url });
              } else if (stepData.step === 'caption') {
                updateGroup(groupIdx, { captionData: stepData.data as any });
              }
              break;
            }
            case 'script_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], scriptText: next[groupIdx].scriptText + data };
                return next;
              });
              break;
            }
            case 'prompt_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], promptText: next[groupIdx].promptText + data };
                return next;
              });
              break;
            }
            case 'caption_delta': {
              setGroups((prev) => {
                const next = [...prev];
                next[groupIdx] = { ...next[groupIdx], captionText: next[groupIdx].captionText + data };
                return next;
              });
              break;
            }
            case 'error': {
              const errData = JSON.parse(data) as { step: string; message: string };
              updateStepStatus(errData.step, 'error');
              break;
            }
            case 'done': {
              setIsRunning(false);
              break;
            }
          }
        }
      }
    } catch (err) {
      console.error('Workflow error:', err);
      setIsRunning(false);
    }
  }, [isRunning, series, targetAge, imageStyle, generateCount, topicInput.value, objectInput.value, characterInput.value]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [groups, currentGroupIndex]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-rose-50 to-violet-50">
      {/* 顶部标题 */}
      <header className="border-b border-amber-100/60 bg-white/60 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-400 to-pink-400 flex items-center justify-center shadow-lg shadow-violet-200">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold bg-gradient-to-r from-violet-600 to-pink-500 bg-clip-text text-transparent">
                以渔视频/绘本素材生成工作流
              </h1>
              <p className="text-xs text-gray-500">输入主题，一键生成文案+配图+发布文案全套素材</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* 左侧：输入表单 */}
          <div className="lg:col-span-4 space-y-4">
            <Card className="border-amber-100/60 bg-white/80 backdrop-blur-sm shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base font-semibold text-gray-800 flex items-center gap-2">
                  <span className="w-1.5 h-5 rounded-full bg-gradient-to-b from-violet-400 to-pink-400" />
                  输入参数
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 模式切换 */}
                <div className="grid grid-cols-2 gap-2 p-1 bg-amber-50/80 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleModeChange('theme')}
                    className={`py-2 px-3 rounded-md text-sm font-medium transition-all ${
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
                    className={`py-2 px-3 rounded-md text-sm font-medium transition-all ${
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
                  <div className="space-y-4 animate-in fade-in duration-200">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">主题系列 <span className="text-rose-400">*</span></Label>
                      <select
                        value={series}
                        onChange={(e) => handleSeriesChange(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-amber-200 bg-white text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300 transition-all"
                      >
                        {SERIES_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="p-3 bg-gradient-to-br from-violet-50/60 to-pink-50/60 rounded-lg border border-violet-100">
                      <p className="text-xs text-gray-600 leading-relaxed">
                        <span className="font-medium text-violet-600">✨ 智能选题</span><br />
                        选一个系列，AI 会自动挑选 <span className="font-semibold">{generateCount}</span> 个不同的主物品，每组配不同的角色和场景。
                      </p>
                    </div>
                  </div>
                )}

                {/* 自定义主题模式 */}
                {mode === 'custom' && (
                  <div className="space-y-4 animate-in fade-in duration-200">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        自定义主题 <span className="text-xs text-gray-400">（最多{OBJECT_MAX_LENGTH}字）</span>
                      </Label>
                      <Input
                        value={objectInput.displayValue}
                        onChange={objectInput.handleChange}
                        onCompositionStart={objectInput.handleCompositionStart}
                        onCompositionEnd={objectInput.handleCompositionEnd}
                        placeholder="如：苹果、气球、汽车"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                      <p className="text-xs text-gray-400">{objectInput.count}/{OBJECT_MAX_LENGTH}</p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        主角色 <span className="text-xs text-gray-400">（最多{CHARACTER_MAX_LENGTH}字）</span>
                      </Label>
                      <Input
                        value={characterInput.displayValue}
                        onChange={characterInput.handleChange}
                        onCompositionStart={characterInput.handleCompositionStart}
                        onCompositionEnd={characterInput.handleCompositionEnd}
                        placeholder="如：小猫、小女孩、恐龙"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                      <p className="text-xs text-gray-400">{characterInput.count}/{CHARACTER_MAX_LENGTH}</p>
                      <p className="text-xs text-gray-400 leading-relaxed">
                        💡 {CHARACTER_HINT}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium text-gray-700">
                        具体描述 <span className="text-xs text-gray-400">（最多{TOPIC_MAX_LENGTH}字）</span>
                      </Label>
                      <Input
                        value={topicInput.displayValue}
                        onChange={topicInput.handleChange}
                        onCompositionStart={topicInput.handleCompositionStart}
                        onCompositionEnd={topicInput.handleCompositionEnd}
                        placeholder="如：森林里红色的苹果掉了下来"
                        className="border-amber-200 focus-visible:ring-violet-200 focus-visible:border-violet-300"
                      />
                      <p className="text-xs text-gray-400">{topicInput.count}/{TOPIC_MAX_LENGTH}</p>
                      <p className="text-xs text-gray-400 leading-relaxed">
                        💡 描述一个具体场景或故事情境，让文案和配图更有画面感
                      </p>
                    </div>

                    <p className="text-xs text-gray-400 -mt-2">
                      ⚠️ 自定义主题和主角色请至少填写一个
                    </p>
                  </div>
                )}

                <div className="h-px bg-gradient-to-r from-transparent via-amber-200 to-transparent" />

                <div className="space-y-2">
                  <Label className="text-sm font-medium text-gray-700">目标年龄段</Label>
                  <select
                    value={targetAge}
                    onChange={(e) => setTargetAge(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-amber-200 bg-white text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-violet-200 focus:border-violet-300 transition-all"
                  >
                    {AGE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between p-3 rounded-xl bg-gradient-to-r from-violet-50/50 to-amber-50/50 border border-violet-100/50">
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
                <p className="text-xs text-gray-400 -mt-1 leading-relaxed">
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
                        className={`p-2.5 rounded-lg border text-left transition-all ${
                          imageStyle === style.value
                            ? 'border-violet-300 bg-violet-50 ring-2 ring-violet-200'
                            : 'border-amber-200 bg-white hover:border-violet-200'
                        }`}
                      >
                        <div className="text-sm font-medium text-gray-800">{style.label}</div>
                        <div className="text-xs text-gray-500 mt-0.5">{style.description}</div>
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
                        className={`h-10 rounded-lg border text-sm font-medium transition-all ${
                          generateCount === num
                            ? 'border-violet-300 bg-violet-50 text-violet-700 ring-2 ring-violet-200'
                            : 'border-amber-200 bg-white text-gray-600 hover:border-violet-200'
                        } disabled:opacity-50`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400">最多生成 6 组不同的文案与配图</p>
                </div>

                <Button
                  onClick={runWorkflow}
                  disabled={
                    isRunning ||
                    targetAge === '' ||
                    (mode === 'theme' && series === '') ||
                    (mode === 'custom' && !objectInput.value.trim() && !characterInput.value.trim())
                  }
                  className="w-full h-11 bg-gradient-to-r from-violet-500 to-pink-500 hover:from-violet-600 hover:to-pink-600 text-white font-medium rounded-xl shadow-lg shadow-violet-200/50 hover:shadow-violet-300/60 transition-all hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0 disabled:shadow-none"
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
            <Card className="border-dashed border-gray-200 bg-gradient-to-br from-gray-50/60 to-white/40 shadow-sm hover:border-violet-200 hover:from-violet-50/40 transition-all cursor-pointer group">
              <CardContent className="py-2.5 px-3">
                <div
                  className="flex items-center gap-2.5 cursor-pointer"
                  onClick={() => {
                    const email = 'feedback@example.com';
                    window.location.href = `mailto:${email}?subject=${encodeURIComponent('以渔 - 功能建议')}`;
                  }}
                >
                  <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-100 to-pink-100 flex items-center justify-center flex-shrink-0 group-hover:scale-105 transition-transform">
                    <Lightbulb className="w-3.5 h-3.5 text-violet-500" />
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
          <div className="lg:col-span-8 space-y-4" ref={scrollRef}>
            {/* 横向流程图 */}
            <div className="bg-white/80 backdrop-blur-sm border border-amber-100/60 rounded-2xl shadow-sm px-6 py-4">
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
                        : 'bg-white/80 border border-amber-100 text-gray-600 hover:border-violet-200'
                    }`}
                  >
                    {idx + 1}
                  </button>
                ))}
              </div>
            )}

            <Tabs defaultValue="script" className="w-full">
              <TabsList className="grid grid-cols-4 mb-4 bg-white/60 p-1 rounded-xl border border-amber-100/60">
                <TabsTrigger
                  value="script"
                  className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white rounded-lg text-sm"
                >
                  <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                  文案
                </TabsTrigger>
                <TabsTrigger
                  value="prompt"
                  className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white rounded-lg text-sm"
                >
                  <Palette className="w-3.5 h-3.5 mr-1.5" />
                  提示词
                </TabsTrigger>
                <TabsTrigger
                  value="caption"
                  className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white rounded-lg text-sm"
                >
                  <Share2 className="w-3.5 h-3.5 mr-1.5" />
                  发布文案
                </TabsTrigger>
                {includeImage && (
                  <TabsTrigger
                    value="image"
                    className="data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-pink-500 data-[state=active]:text-white rounded-lg text-sm"
                  >
                    <Image className="w-3.5 h-3.5 mr-1.5" />
                    配图
                  </TabsTrigger>
                )}
              </TabsList>

              {/* 文案Tab */}
              <TabsContent value="script" className="mt-0">
                <Card className="border-amber-100/60 bg-white/80 backdrop-blur-sm shadow-sm min-h-[500px]">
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
                                className="p-3 rounded-xl bg-gradient-to-r from-violet-50/80 to-pink-50/80 border border-violet-100/60"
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
                <Card className="border-amber-100/60 bg-white/80 backdrop-blur-sm shadow-sm min-h-[500px]">
                  <CardContent className="pt-5">
                    {currentGroup?.promptData ? (
                      <div className="space-y-4">
                        <div>
                          <h3 className="text-sm font-semibold text-gray-700 mb-2">画面描述</h3>
                          <p className="text-sm text-gray-600 leading-relaxed bg-amber-50/50 p-3 rounded-lg border border-amber-100">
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
                <Card className="border-amber-100/60 bg-white/80 backdrop-blur-sm shadow-sm min-h-[500px]">
                  <CardContent className="pt-5">
                    {currentGroup?.imageUrl ? (
                      <div className="space-y-4">
                        <div className="flex justify-center">
                          <div className="relative w-64 rounded-2xl overflow-hidden shadow-2xl shadow-violet-200/50 border-4 border-white">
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
                            className="rounded-full bg-gradient-to-r from-violet-500 to-pink-500 text-white border-0 hover:from-violet-600 hover:to-pink-600"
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
                        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-violet-200 to-pink-200 flex items-center justify-center mb-4 animate-pulse">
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
                <Card className="border-amber-100/60 bg-white/80 backdrop-blur-sm shadow-sm min-h-[500px]">
                  <CardContent className="pt-5">
                    {currentGroup?.captionData ? (
                      <div className="space-y-4">
                        {/* 抖音 */}
                        <div className="p-4 rounded-xl bg-gradient-to-br from-rose-50 to-orange-50 border border-rose-100">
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
                        <div className="p-4 rounded-xl bg-gradient-to-br from-red-50 to-pink-50 border border-red-100">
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
          </div>
        </div>
      </main>

      {/* 底部 */}
      <footer className="mt-8 pb-6 text-center">
        <p className="text-xs text-gray-400">
          DeepSeek-V3 × Seedream 5.0 · 每日英语听读视频工作流
        </p>
      </footer>
    </div>
  );
}
