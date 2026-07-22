import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import {
  SCRIPT_SYSTEM_PROMPT,
  IMAGE_PROMPT_SYSTEM_PROMPT,
  CAPTION_SYSTEM_PROMPT,
  STYLE_PROMPT_MAP,
} from '@/lib/prompts';
import { workflowRequestSchema } from '@/lib/workflow-schema';
import { getCurrentUser } from '@/lib/auth/session';
import { getDb } from '@/lib/db';
import { workflowGroups, workflowRuns } from '@/lib/db/schema';
import {
  AIProviderError,
  generateSeedreamImage,
  getImageProviderConfig,
  getTextProviderConfig,
  streamDeepSeekChat,
  type ImageProviderConfig,
  type TextProviderConfig,
} from '@/lib/ai/providers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const encoder = new TextEncoder();

type ExecutingStep = 'script' | 'image_prompt' | 'caption' | 'image' | 'workflow';

const STEP_NAMES: Record<ExecutingStep, string> = {
  script: '文案生成',
  image_prompt: '生图提示词生成',
  caption: '发布文案生成',
  image: '图像生成',
  workflow: '生成任务',
};

function getWorkflowErrorMessage(error: unknown, step: ExecutingStep) {
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  const message = rawMessage.toLowerCase();

  if (error instanceof AIProviderError) {
    if (error.status === 401 || error.status === 403) {
      return '模型服务认证失败，请检查 API Key 和模型服务地址';
    }
    if (error.status === 429 || error.status === 402) {
      return '模型服务请求过于频繁或额度不足，请稍后重试并检查账户额度';
    }
    if (error.code === 'timeout') {
      return `${STEP_NAMES[step]}响应超时，请稍后重试`;
    }
  }

  if (/api key|unauthorized|authentication|credential|\b401\b|\b403\b/.test(message)) {
    return '模型服务认证失败，请检查 API Key 和模型服务地址';
  }
  if (/timeout|timed out|abort/.test(message)) {
    return `${STEP_NAMES[step]}响应超时，请稍后重试`;
  }
  if (/rate limit|too many requests|quota|\b429\b/.test(message)) {
    return '模型服务请求过于频繁或额度不足，请稍后重试并检查账户额度';
  }
  if (/content|moderation|safety|sensitive/.test(message)) {
    return '输入内容可能触发安全审核，请调整主题或角色描述后重试';
  }
  if (/fetch|network|connect|socket|dns|enotfound|econn/.test(message)) {
    return '无法连接模型服务，请检查网络和模型服务地址后重试';
  }

  return `${STEP_NAMES[step]}失败，请稍后重试`;
}

// 从模型流式输出中提取 JSON
async function extractJSONFromStream(
  stream: AsyncGenerator<{ content?: unknown }, unknown, unknown>,
  onChunk?: (text: string) => void,
): Promise<string> {
  let fullText = '';
  for await (const chunk of stream) {
    if (chunk.content) {
      const text = chunk.content.toString();
      fullText += text;
      if (onChunk) {
        onChunk(text);
      }
    }
  }
  // 清理可能的 markdown 代码块标记
  fullText = fullText.replace(/```json\s*/g, '').replace(/```\s*$/g, '').trim();
  // 尝试找到第一个 { 和最后一个 }
  const firstBrace = fullText.indexOf('{');
  const lastBrace = fullText.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    fullText = fullText.slice(firstBrace, lastBrace + 1);
  }
  return fullText;
}

function sendSSEEvent(stream: TransformStreamDefaultController<Uint8Array>, event: string, data: string) {
  stream.enqueue(encoder.encode(`event: ${event}\n`));
  stream.enqueue(encoder.encode(`data: ${data}\n\n`));
}

function sendJSONEvent(
  stream: TransformStreamDefaultController<Uint8Array>,
  event: string,
  data: Record<string, unknown>,
) {
  sendSSEEvent(stream, event, JSON.stringify(data));
}

export async function POST(request: NextRequest) {
  let user;
  try {
    user = await getCurrentUser();
  } catch (error) {
    console.error('Workflow auth error:', error);
    return Response.json(
      { error: 'service_unavailable', message: '登录服务暂不可用，请确认数据库已配置并完成迁移' },
      { status: 503 },
    );
  }
  if (!user) {
    return Response.json({ error: 'unauthorized', message: '请先登录后再生成内容' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'invalid_request', message: '请求体不是有效的 JSON' }, { status: 400 });
  }
  const parsed = workflowRequestSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json(
      {
        error: 'invalid_request',
        message: parsed.error.issues[0]?.message || '请求参数不正确',
        issues: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  const {
    mode = 'theme',
    series,
    topic = '',
    mainObject = '',
    character = '',
    targetAge = '3-6岁',
    imageStyle = 'children_watercolor',
    count = 1,
    includeImage = true,
  } = parsed.data;
  const totalCount = Math.min(Math.max(1, Number(count) || 1), 6);

  let textProvider: TextProviderConfig;
  let imageProvider: ImageProviderConfig | null = null;
  try {
    textProvider = getTextProviderConfig();
    if (includeImage) imageProvider = getImageProviderConfig();
  } catch (error) {
    console.error('Workflow model configuration error:', error);
    const isImageProvider = error instanceof AIProviderError && error.provider === 'seedream';
    return Response.json(
      {
        error: 'model_not_configured',
        message: isImageProvider
          ? 'Seedream 图片服务尚未配置，请设置 ARK_API_KEY，或关闭“生成配图”后继续'
          : 'DeepSeek 文本服务尚未配置，请在 .env.local 中设置 DEEPSEEK_API_KEY',
      },
      { status: 503 },
    );
  }

  const db = getDb();
  const runId = randomUUID();
  const groupIds = Array.from({ length: totalCount }, () => randomUUID());

  try {
    await db.transaction(async (tx) => {
      await tx.insert(workflowRuns).values({
        id: runId,
        userId: user.id,
        status: 'running',
        mode,
        series,
        topic,
        mainObject,
        character,
        targetAge,
        imageStyle,
        requestedCount: totalCount,
        includeImage,
      });
      await tx.insert(workflowGroups).values(
        groupIds.map((id, groupIndex) => ({
          id,
          runId,
          groupIndex,
          status: 'running',
        })),
      );
    });
  } catch (error) {
    console.error('Workflow persistence setup error:', error);
    return Response.json(
      { error: 'service_unavailable', message: '无法创建生成任务，请确认数据库连接正常' },
      { status: 503 },
    );
  }

  const responseStream = new TransformStream({
    start(controller) {
      // 立即发送连接成功
      sendJSONEvent(controller, 'connected', {
        status: 'ok',
        total_groups: totalCount,
        run_id: runId,
      });

      // 主流程
      (async () => {
        let activeStep: ExecutingStep = 'workflow';
        try {
          let runHasError = false;
          for (let groupIdx = 0; groupIdx < totalCount; groupIdx++) {
            let groupHasError = false;
            sendJSONEvent(controller, 'group_start', {
              index: groupIdx,
              total: totalCount,
            });

            // ========== 步骤1：文案生成 ==========
            activeStep = 'script';
            sendJSONEvent(controller, 'step_start', {
              step: 'script',
              name: '文案生成',
              model: textProvider.model,
            });

            const scriptMessages = [
              { role: 'system' as const, content: SCRIPT_SYSTEM_PROMPT },
              {
                role: 'user' as const,
                content:
                  mode === 'theme'
                    ? `生成模式：主题系列模式
主题系列：${series}
目标年龄段：${targetAge}
画面风格：${imageStyle}
当前是第 ${groupIdx + 1} / ${totalCount} 组。

请创作一套**有故事性的英语启蒙文案**。

核心要求：
1. 这不是填空题，是在讲一个小片段、一个小故事
2. 每组的主角、故事线、场景、情绪都要不一样（如果是水果篇就不能每组都是苹果）
3. 有角色、有动作、有小小的事件发生，不是静态描述
4. 句子数量 5-8 句，根据故事需要灵活调整
5. 词汇难度匹配${targetAge}年龄段
6. 输出严格JSON格式`
                    : `生成模式：自定义主题模式
主题系列：${series}
具体描述：${topic}
主物品：${mainObject}
主角色：${character}
目标年龄段：${targetAge}
画面风格：${imageStyle}
当前是第 ${groupIdx + 1} / ${totalCount} 组。

请创作一套**有故事性的英语启蒙文案**。

核心要求：
1. 这不是填空题，是在讲一个小片段、一个小故事
2. 多组生成时，每组要有明显差异——可以是不同场景、不同故事线、不同情绪
3. 如果总数 ≥ 3，可以考虑做成有先后顺序的连续小故事
4. 有角色、有动作、有小小的事件发生，不是静态描述
5. 句子数量 5-8 句，根据故事需要灵活调整
6. 词汇难度匹配${targetAge}年龄段
7. 如果主物品或主角色为空，请从主题系列中自动补充
8. 输出严格JSON格式`,
              },
            ];

            let scriptText = '';
            const scriptStream = streamDeepSeekChat(textProvider, scriptMessages, {
              temperature: 0.8 + groupIdx * 0.05,
            });

            for await (const chunk of scriptStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                scriptText += text;
                sendSSEEvent(controller, 'script_delta', text);
              }
            }

            // 解析 JSON
            const scriptJsonStr = await extractJSONFromStream(
              (async function* () {
                yield { content: scriptText };
              })(),
            );

            let scriptData: Record<string, unknown> = {};
            let scriptParseError = '';
            try {
              scriptData = JSON.parse(scriptJsonStr);
              if (!Array.isArray(scriptData.sentences) || scriptData.sentences.length === 0) {
                throw new Error('Missing sentences');
              }
            } catch (e) {
              groupHasError = true;
              runHasError = true;
              scriptParseError = '模型返回的文案格式不正确，已保留原始内容';
              scriptData = { raw: scriptJsonStr };
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'script',
              data: scriptData,
            });
            if (scriptParseError) {
              sendJSONEvent(controller, 'error', {
                step: 'script',
                code: 'invalid_model_response',
                message: scriptParseError,
                recoverable: true,
              });
            }
            await db
              .update(workflowGroups)
              .set({ scriptData, updatedAt: new Date() })
              .where(eq(workflowGroups.id, groupIds[groupIdx]));

            // ========== 步骤2：分镜提示词 ==========
            activeStep = 'image_prompt';
            sendJSONEvent(controller, 'step_start', {
              step: 'image_prompt',
              name: '生图提示词',
              model: textProvider.model,
            });

            const promptMessages = [
              { role: 'system' as const, content: IMAGE_PROMPT_SYSTEM_PROMPT },
              {
                role: 'user' as const,
                content: `主题系列：${series}
具体主题：${topic}
主物品：${mainObject}
主角色：${character}
画面风格：${imageStyle}

文案内容：
${JSON.stringify(scriptData, null, 2)}

请根据以上信息，生成主视觉图的生图提示词。

参考风格词（请融入到 image_prompt 末尾）：
${STYLE_PROMPT_MAP[imageStyle] || STYLE_PROMPT_MAP.children_watercolor}`,
              },
            ];

            let promptText = '';
            const promptStream = streamDeepSeekChat(textProvider, promptMessages, {
              temperature: 0.7,
            });

            for await (const chunk of promptStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                promptText += text;
                sendSSEEvent(controller, 'prompt_delta', text);
              }
            }

            const promptJsonStr = await extractJSONFromStream(
              (async function* () {
                yield { content: promptText };
              })(),
            );

            let promptData: Record<string, unknown> = {};
            let imagePrompt = '';
            let promptParseError = '';
            try {
              promptData = JSON.parse(promptJsonStr);
              imagePrompt = (promptData.image_prompt as string) || '';
              if (!imagePrompt.trim()) {
                throw new Error('Missing image_prompt');
              }
            } catch (e) {
              groupHasError = true;
              runHasError = true;
              promptParseError = '模型返回的生图提示词格式不正确，已保留原始内容';
              imagePrompt = promptText;
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'image_prompt',
              data: promptData,
            });
            if (promptParseError) {
              sendJSONEvent(controller, 'error', {
                step: 'image_prompt',
                code: 'invalid_model_response',
                message: promptParseError,
                recoverable: true,
              });
            }
            await db
              .update(workflowGroups)
              .set({ promptData, updatedAt: new Date() })
              .where(eq(workflowGroups.id, groupIds[groupIdx]));

            // ========== 步骤3：发布文案 ==========
            activeStep = 'caption';
            sendJSONEvent(controller, 'step_start', {
              step: 'caption',
              name: '发布文案',
              model: textProvider.model,
            });

            const captionMessages = [
              { role: 'system' as const, content: CAPTION_SYSTEM_PROMPT },
              {
                role: 'user' as const,
                content: `主题：${topic}
系列：${series}
核心词汇：
${JSON.stringify((scriptData.vocabulary as unknown[] | undefined) || [])}
当前是第 ${groupIdx + 1} / ${totalCount} 组，请写出不同的文案风格和角度。

请为这条英语启蒙视频撰写抖音和小红书的发布文案。`,
              },
            ];

            let captionText = '';
            const captionStream = streamDeepSeekChat(textProvider, captionMessages, {
              temperature: 0.8,
            });

            for await (const chunk of captionStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                captionText += text;
                sendSSEEvent(controller, 'caption_delta', text);
              }
            }

            const captionJsonStr = await extractJSONFromStream(
              (async function* () {
                yield { content: captionText };
              })(),
            );

            let captionData: Record<string, unknown> = {};
            let captionParseError = '';
            try {
              captionData = JSON.parse(captionJsonStr);
              if (!captionData.douyin || !captionData.xiaohongshu) {
                throw new Error('Missing platform captions');
              }
            } catch (e) {
              groupHasError = true;
              runHasError = true;
              captionParseError = '模型返回的发布文案格式不正确，已保留原始内容';
              captionData = { raw: captionJsonStr };
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'caption',
              data: captionData,
            });
            if (captionParseError) {
              sendJSONEvent(controller, 'error', {
                step: 'caption',
                code: 'invalid_model_response',
                message: captionParseError,
                recoverable: true,
              });
            }
            await db
              .update(workflowGroups)
              .set({ captionData, updatedAt: new Date() })
              .where(eq(workflowGroups.id, groupIds[groupIdx]));

            // ========== 步骤4：图像生成（可选） ==========
            if (includeImage && imagePrompt && imageProvider) {
              activeStep = 'image';
              sendJSONEvent(controller, 'step_start', {
                step: 'image',
                name: '图像生成',
                model: imageProvider.model,
              });

              try {
                // 9:16 竖屏，使用 1440x2560
                const imageUrls = await generateSeedreamImage(imageProvider, {
                  prompt: imagePrompt,
                  size: '1440x2560', // 9:16 竖屏
                });

                await db
                  .update(workflowGroups)
                  .set({
                    imageUrl: imageUrls[0],
                    imageUrls,
                    updatedAt: new Date(),
                  })
                  .where(eq(workflowGroups.id, groupIds[groupIdx]));
                sendJSONEvent(controller, 'step_complete', {
                  step: 'image',
                  data: {
                    image_url: imageUrls[0],
                    image_urls: imageUrls,
                  },
                });
              } catch (imgError) {
                groupHasError = true;
                runHasError = true;
                sendJSONEvent(controller, 'error', {
                  step: 'image',
                  code: 'image_generation_failed',
                  message: getWorkflowErrorMessage(imgError, 'image'),
                  recoverable: true,
                });
              }
            }

            await db
              .update(workflowGroups)
              .set({ status: groupHasError ? 'partial' : 'completed', updatedAt: new Date() })
              .where(eq(workflowGroups.id, groupIds[groupIdx]));
          }

          // ========== 完成 ==========
          activeStep = 'workflow';
          await db
            .update(workflowRuns)
            .set({
              status: runHasError ? 'partial' : 'completed',
              completedAt: new Date(),
            })
            .where(eq(workflowRuns.id, runId));
          sendJSONEvent(controller, 'done', { status: runHasError ? 'partial' : 'complete' });
          controller.terminate();
        } catch (error) {
          console.error('Workflow error:', error);
          try {
            await db
              .update(workflowRuns)
              .set({
                status: 'failed',
                errorMessage: error instanceof Error ? error.message : '工作流执行失败',
                completedAt: new Date(),
              })
              .where(eq(workflowRuns.id, runId));
          } catch (persistenceError) {
            console.error('Workflow failure persistence error:', persistenceError);
          }
          sendJSONEvent(controller, 'error', {
            step: activeStep,
            code: 'workflow_failed',
            message: getWorkflowErrorMessage(error, activeStep),
            recoverable: false,
          });
          controller.terminate();
        }
      })();
    },
  });

  return new Response(responseStream.readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
