import type { WorkflowEvent, WorkflowRequest, WorkflowStepKey } from './workflow-types';

type WorkflowEventHandler = (event: WorkflowEvent) => void;

const CONNECTION_TIMEOUT_MS = 20_000;
const PROGRESS_TIMEOUT_MS = 150_000;

export class WorkflowRequestError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'WorkflowRequestError';
  }
}

export class WorkflowStreamError extends Error {
  constructor(
    message: string,
    public readonly step: WorkflowStepKey = 'workflow',
  ) {
    super(message);
    this.name = 'WorkflowStreamError';
  }
}

function abortErrorMessage(reason: 'connection' | 'progress') {
  return reason === 'connection'
    ? '无法连接生成服务，请检查服务是否已启动后重试'
    : '生成服务长时间没有返回结果，请检查模型配置或网络后重试';
}

async function readWithDeadline(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  deadline: number,
  controller: AbortController,
) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) {
    controller.abort();
    throw new WorkflowStreamError(abortErrorMessage('progress'));
  }

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          controller.abort();
          reject(new WorkflowStreamError(abortErrorMessage('progress')));
        }, remaining);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function parseSSEBlock(block: string): WorkflowEvent | null {
  const lines = block.split('\n');
  let event = '';
  let data = '';

  for (const line of lines) {
    if (line.startsWith('event: ')) {
      event = line.slice(7);
    } else if (line.startsWith('data: ')) {
      data += line.slice(6);
    }
  }

  if (!event) return null;

  if (event === 'script_delta' || event === 'prompt_delta' || event === 'caption_delta') {
    return { event, data } as WorkflowEvent;
  }

  try {
    return { event, data: JSON.parse(data) } as WorkflowEvent;
  } catch {
    return null;
  }
}

export async function runWorkflowStream(request: WorkflowRequest, onEvent: WorkflowEventHandler) {
  const controller = new AbortController();
  let connectionTimedOut = false;
  const connectionTimeout = setTimeout(() => {
    connectionTimedOut = true;
    controller.abort();
  }, CONNECTION_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch('/api/workflow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
  } catch (error) {
    if (connectionTimedOut) {
      throw new WorkflowStreamError(abortErrorMessage('connection'));
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new WorkflowStreamError('生成请求已中断，请重试');
    }
    throw new WorkflowStreamError('无法连接生成服务，请检查网络后重试');
  } finally {
    clearTimeout(connectionTimeout);
  }

  if (!response.ok) {
    const data = await response.json().catch(() => null) as { message?: string } | null;
    throw new WorkflowRequestError(data?.message || '请求失败', response.status);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream')) {
    throw new WorkflowStreamError('生成服务返回了无法识别的响应，请稍后重试');
  }

  const reader = response.body?.getReader();
  if (!reader) throw new Error('无法读取响应');

  const decoder = new TextDecoder();
  let buffer = '';
  let progressDeadline = Date.now() + PROGRESS_TIMEOUT_MS;
  let completed = false;
  let fatalErrorMessage = '';
  let fatalErrorStep: WorkflowStepKey = 'workflow';

  try {
    while (true) {
      const { done, value } = await readWithDeadline(reader, progressDeadline, controller);
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      const events = buffer.split('\n\n');
      buffer = events.pop() || '';

      for (const eventStr of events) {
        if (!eventStr.trim()) continue;
        const event = parseSSEBlock(eventStr);
        if (!event) continue;

        progressDeadline = Date.now() + PROGRESS_TIMEOUT_MS;
        onEvent(event);

        if (event.event === 'done') completed = true;
        if (event.event === 'error' && event.data.recoverable !== true) {
          fatalErrorMessage = event.data.message;
          fatalErrorStep = event.data.step;
        }
      }
    }
  } catch (error) {
    if (controller.signal.aborted && !(error instanceof WorkflowStreamError)) {
      throw new WorkflowStreamError(abortErrorMessage('progress'));
    }
    throw error;
  } finally {
    reader.releaseLock();
  }

  if (fatalErrorMessage) {
    throw new WorkflowStreamError(fatalErrorMessage, fatalErrorStep);
  }
  if (!completed) {
    throw new WorkflowStreamError('生成连接意外中断，未收到完成结果，请重试');
  }
}
