export type WorkflowMode = 'theme' | 'custom';
export type WorkflowStepKey = 'script' | 'image_prompt' | 'caption' | 'image' | 'workflow';
export type WorkflowStepStatus = 'pending' | 'running' | 'done' | 'error';

export interface WorkflowRequest {
  mode: WorkflowMode;
  series?: string;
  topic?: string;
  mainObject?: string;
  character?: string;
  targetAge: string;
  imageStyle: string;
  count: number;
  includeImage: boolean;
}

export interface ScriptSentence {
  index: number;
  english: string;
  chinese: string;
  focus: string;
}

export interface VocabularyItem {
  word: string;
  meaning: string;
}

export interface ScriptData {
  story_title?: string;
  sentences: ScriptSentence[];
  vocabulary: VocabularyItem[];
  main_object?: string;
  main_character?: string;
  total_duration_seconds?: number;
  raw?: string;
}

export interface ImagePromptData {
  image_prompt: string;
  scene_description: string;
  main_color: string;
}

export interface PlatformCaption {
  title: string;
  content: string;
  tags: string[];
}

export interface CaptionData {
  douyin: PlatformCaption;
  xiaohongshu: PlatformCaption;
  raw?: string;
}

export interface WorkflowGroupResult {
  scriptText: string;
  scriptData: ScriptData | null;
  promptText: string;
  promptData: ImagePromptData | null;
  imageUrl: string;
  captionText: string;
  captionData: CaptionData | null;
}

export type WorkflowEvent =
  | { event: 'connected'; data: { status: 'ok'; total_groups: number; run_id: string } }
  | { event: 'group_start'; data: { index: number; total: number } }
  | { event: 'step_start'; data: { step: WorkflowStepKey; name: string; model: string } }
  | { event: 'step_complete'; data: { step: WorkflowStepKey; data: Record<string, unknown> } }
  | { event: 'script_delta'; data: string }
  | { event: 'prompt_delta'; data: string }
  | { event: 'caption_delta'; data: string }
  | {
      event: 'error';
      data: {
        step: WorkflowStepKey;
        message: string;
        code?: string;
        recoverable?: boolean;
      };
    }
  | { event: 'done'; data: { status: 'complete' | 'partial' } };
