import 'server-only';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type TextProviderConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
};

export type ImageProviderConfig = {
  apiKey: string;
  baseUrl: string;
  model: string;
  timeoutMs: number;
};

export class AIProviderError extends Error {
  constructor(
    message: string,
    public readonly provider: 'deepseek' | 'seedream',
    public readonly code: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}

function normalizeBaseUrl(url: string) {
  return url.replace(/\/+$/, '');
}

function configuredTimeout() {
  const timeout = Number(process.env.MODEL_REQUEST_TIMEOUT_MS || 120_000);
  return Number.isFinite(timeout) && timeout > 0 ? timeout : 120_000;
}

export function getTextProviderConfig(): TextProviderConfig {
  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    throw new AIProviderError(
      'DEEPSEEK_API_KEY is not configured',
      'deepseek',
      'missing_api_key',
    );
  }

  return {
    apiKey,
    baseUrl: normalizeBaseUrl(process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com'),
    model: process.env.DEEPSEEK_MODEL?.trim() || 'deepseek-chat',
    timeoutMs: configuredTimeout(),
  };
}

export function getImageProviderConfig(): ImageProviderConfig {
  const apiKey = process.env.ARK_API_KEY?.trim();
  if (!apiKey) {
    throw new AIProviderError(
      'ARK_API_KEY is not configured',
      'seedream',
      'missing_api_key',
    );
  }

  return {
    apiKey,
    baseUrl: normalizeBaseUrl(
      process.env.ARK_BASE_URL?.trim() || 'https://ark.cn-beijing.volces.com/api/v3',
    ),
    model: process.env.SEEDREAM_MODEL?.trim() || 'doubao-seedream-5-0-260128',
    timeoutMs: configuredTimeout(),
  };
}

async function readErrorMessage(response: Response) {
  const body = await response.text();
  if (!body) return `HTTP ${response.status}`;

  try {
    const data = JSON.parse(body) as {
      error?: { message?: string; code?: string };
      message?: string;
    };
    return data.error?.message || data.message || body.slice(0, 300);
  } catch {
    return body.slice(0, 300);
  }
}

export async function* streamDeepSeekChat(
  config: TextProviderConfig,
  messages: ChatMessage[],
  options: { temperature: number },
): AsyncGenerator<{ content?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature,
        response_format: { type: 'json_object' },
        stream: true,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AIProviderError(
        await readErrorMessage(response),
        'deepseek',
        'request_failed',
        response.status,
      );
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new AIProviderError('DeepSeek response body is empty', 'deepseek', 'empty_response');
    }

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';

      for (const block of blocks) {
        const dataLines = block
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim());

        for (const data of dataLines) {
          if (!data || data === '[DONE]') continue;
          try {
            const event = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
              error?: { message?: string };
            };
            if (event.error?.message) {
              throw new AIProviderError(event.error.message, 'deepseek', 'stream_error');
            }
            const content = event.choices?.[0]?.delta?.content;
            if (content) yield { content };
          } catch (error) {
            if (error instanceof AIProviderError) throw error;
            throw new AIProviderError('DeepSeek returned an invalid stream event', 'deepseek', 'invalid_response');
          }
        }
      }
    }
  } catch (error) {
    if (error instanceof AIProviderError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AIProviderError('DeepSeek request timed out', 'deepseek', 'timeout');
    }
    throw new AIProviderError(
      error instanceof Error ? error.message : 'DeepSeek request failed',
      'deepseek',
      'network_error',
    );
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateSeedreamImage(
  config: ImageProviderConfig,
  input: { prompt: string; size: string },
) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const response = await fetch(`${config.baseUrl}/images/generations`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        prompt: input.prompt,
        size: input.size,
        response_format: 'url',
        watermark: false,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AIProviderError(
        await readErrorMessage(response),
        'seedream',
        'request_failed',
        response.status,
      );
    }

    const data = await response.json() as {
      data?: Array<{ url?: string; b64_json?: string }>;
    };
    const imageUrls = (data.data || [])
      .map((image) => image.url || (image.b64_json ? `data:image/png;base64,${image.b64_json}` : ''))
      .filter(Boolean);

    if (imageUrls.length === 0) {
      throw new AIProviderError('Seedream returned no image', 'seedream', 'empty_response');
    }

    return imageUrls;
  } catch (error) {
    if (error instanceof AIProviderError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new AIProviderError('Seedream request timed out', 'seedream', 'timeout');
    }
    throw new AIProviderError(
      error instanceof Error ? error.message : 'Seedream request failed',
      'seedream',
      'network_error',
    );
  } finally {
    clearTimeout(timeout);
  }
}
