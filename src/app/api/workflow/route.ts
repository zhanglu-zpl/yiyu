import { NextRequest } from 'next/server';
import { LLMClient, Config, HeaderUtils, ImageGenerationClient } from 'coze-coding-dev-sdk';
import {
  SCRIPT_SYSTEM_PROMPT,
  IMAGE_PROMPT_SYSTEM_PROMPT,
  CAPTION_SYSTEM_PROMPT,
  STYLE_PROMPT_MAP,
} from '@/lib/prompts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const encoder = new TextEncoder();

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
  } = await request.json();
  const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
  const totalCount = Math.min(Math.max(1, Number(count) || 1), 6);

  const config = new Config();
  const llmClient = new LLMClient(config, customHeaders);
  const imageClient = new ImageGenerationClient(config, customHeaders);

  const responseStream = new TransformStream({
    start(controller) {
      // 立即发送连接成功
      sendJSONEvent(controller, 'connected', { status: 'ok', total_groups: totalCount });

      // 主流程
      (async () => {
        try {
          for (let groupIdx = 0; groupIdx < totalCount; groupIdx++) {
            sendJSONEvent(controller, 'group_start', {
              index: groupIdx,
              total: totalCount,
            });

            // ========== 步骤1：文案生成 ==========
            sendJSONEvent(controller, 'step_start', {
              step: 'script',
              name: '文案生成',
              model: 'deepseek-v3',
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
            const scriptStream = llmClient.stream(scriptMessages, {
              model: 'deepseek-v3-2-251201',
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
            try {
              scriptData = JSON.parse(scriptJsonStr);
            } catch (e) {
              sendJSONEvent(controller, 'error', {
                step: 'script',
                message: '文案解析失败，原始内容已输出',
              });
              scriptData = { raw: scriptJsonStr };
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'script',
              data: scriptData,
            });

            // ========== 步骤2：分镜提示词 ==========
            sendJSONEvent(controller, 'step_start', {
              step: 'image_prompt',
              name: '生图提示词',
              model: 'deepseek-v3',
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
            const promptStream = llmClient.stream(promptMessages, {
              model: 'deepseek-v3-2-251201',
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
            try {
              promptData = JSON.parse(promptJsonStr);
              imagePrompt = (promptData.image_prompt as string) || '';
            } catch (e) {
              sendJSONEvent(controller, 'error', {
                step: 'image_prompt',
                message: '提示词解析失败',
              });
              imagePrompt = promptText;
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'image_prompt',
              data: promptData,
            });

            // ========== 步骤3：发布文案 ==========
            sendJSONEvent(controller, 'step_start', {
              step: 'caption',
              name: '发布文案',
              model: 'deepseek-v3',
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
            const captionStream = llmClient.stream(captionMessages, {
              model: 'deepseek-v3-2-251201',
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
            try {
              captionData = JSON.parse(captionJsonStr);
            } catch (e) {
              captionData = { raw: captionJsonStr };
            }

            sendJSONEvent(controller, 'step_complete', {
              step: 'caption',
              data: captionData,
            });

            // ========== 步骤4：图像生成（可选） ==========
            if (includeImage && imagePrompt) {
              sendJSONEvent(controller, 'step_start', {
                step: 'image',
                name: '图像生成',
                model: 'seedream-5.0',
              });

              try {
                // 9:16 竖屏，使用 1440x2560
                const imageResponse = await imageClient.generate({
                  prompt: imagePrompt,
                  model: 'doubao-seedream-5-0-260128',
                  size: '1440x2560', // 9:16 竖屏
                });

                const helper = imageClient.getResponseHelper(imageResponse);

                if (helper.success && helper.imageUrls.length > 0) {
                  sendJSONEvent(controller, 'step_complete', {
                    step: 'image',
                    data: {
                      image_url: helper.imageUrls[0],
                      image_urls: helper.imageUrls,
                    },
                  });
                } else {
                  sendJSONEvent(controller, 'error', {
                    step: 'image',
                    message: helper.errorMessages.join(', ') || '图像生成失败',
                  });
                }
              } catch (imgError) {
                sendJSONEvent(controller, 'error', {
                  step: 'image',
                  message: imgError instanceof Error ? imgError.message : '图像生成异常',
                });
              }
            }
          }

          // ========== 完成 ==========
          sendJSONEvent(controller, 'done', { status: 'complete' });
          controller.terminate();
        } catch (error) {
          console.error('Workflow error:', error);
          sendJSONEvent(controller, 'error', {
            step: 'workflow',
            message: error instanceof Error ? error.message : '工作流执行失败',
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
