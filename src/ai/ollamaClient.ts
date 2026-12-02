/** Browser-side Ollama transport. The local Vite proxy keeps Ollama on loopback. */
export const DEFAULT_OLLAMA_ENDPOINT = '/ollama/api/chat';
export const DEFAULT_OLLAMA_MODEL = 'qwen3:0.6b';

export interface OllamaMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OllamaMetrics {
  promptTokens?: number;
  outputTokens?: number;
  totalDurationNs?: number;
  loadDurationNs?: number;
  evalDurationNs?: number;
}

export interface OllamaChatResult {
  /** The model's final answer, unmodified. Action parsing belongs to the engine. */
  content: string;
  /** Complete HTTP response body, retained for the inference audit log. */
  rawResponse: string;
  model: string;
  elapsedMs: number;
  metrics: OllamaMetrics;
}

export type OllamaErrorCode =
  | 'network'
  | 'http'
  | 'invalid_response'
  | 'timeout'
  | 'aborted'
  | 'configuration';

export class OllamaRequestError extends Error {
  readonly code: OllamaErrorCode;
  readonly rawResponse: string;
  readonly status?: number;
  readonly elapsedMs?: number;

  constructor(
    code: OllamaErrorCode,
    message: string,
    details: { rawResponse?: string; status?: number; elapsedMs?: number } = {},
  ) {
    super(message);
    this.name = 'OllamaRequestError';
    this.code = code;
    this.rawResponse = details.rawResponse ?? '';
    this.status = details.status;
    this.elapsedMs = details.elapsedMs;
  }
}

export interface OllamaChatRequest {
  messages: readonly OllamaMessage[];
  schema: Record<string, unknown>;
  endpoint?: string;
  model?: string;
  timeoutMs?: number;
  /** Sampling temperature; defaults to 0.4 for action selection. */
  temperature?: number;
  signal?: AbortSignal;
  /** Dependency injection for tests; production uses the browser's fetch. */
  fetchImpl?: typeof fetch;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function metric(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

/**
 * Make exactly one real inference request. Failures never produce an action,
 * cached answer, alternate model, or scripted fallback.
 */
export async function requestOllamaChat(request: OllamaChatRequest): Promise<OllamaChatResult> {
  const endpoint = (request.endpoint ?? DEFAULT_OLLAMA_ENDPOINT).trim();
  const model = (request.model ?? DEFAULT_OLLAMA_MODEL).trim();
  const timeoutMs = request.timeoutMs ?? 60_000;
  if (
    !model ||
    !endpoint ||
    (!/^\/(?!\/)/.test(endpoint) && !/^https?:\/\//i.test(endpoint)) ||
    !Number.isFinite(timeoutMs) ||
    timeoutMs <= 0 ||
    timeoutMs > 300_000 ||
    request.messages.length === 0 ||
    !isObject(request.schema)
  ) {
    throw new OllamaRequestError('configuration', 'Ollama 요청 설정을 확인해 주세요.');
  }
  if (request.signal?.aborted) {
    throw new OllamaRequestError('aborted', 'Ollama 요청이 취소되었어요.');
  }

  const controller = new AbortController();
  let timedOut = false;
  let rawResponse = '';
  let status: number | undefined;
  const startedAt = Date.now();
  const abortFromCaller = () => controller.abort();
  request.signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let rejectAborted: (() => void) | undefined;
  const aborted = new Promise<never>((_resolve, reject) => {
    rejectAborted = () => {
      reject(
        new OllamaRequestError(
          timedOut ? 'timeout' : 'aborted',
          timedOut
            ? 'Ollama 응답 시간이 초과되었어요. 주민은 다음 행동을 하지 않았어요.'
            : 'Ollama 요청이 취소되었어요.',
          { rawResponse, status, elapsedMs: Date.now() - startedAt },
        ),
      );
    };
    controller.signal.addEventListener('abort', rejectAborted, { once: true });
  });

  const performRequest = async (): Promise<OllamaChatResult> => {
    const fetchImpl = request.fetchImpl ?? globalThis.fetch;
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: request.messages,
        format: request.schema,
        stream: false,
        think: false,
        keep_alive: '5m',
        options: { temperature: request.temperature ?? 0.4, num_ctx: 8192, num_predict: 512 },
      }),
    });
    status = response.status;
    rawResponse = await response.text();
    // A cancelled request must never be returned as an executable action, even
    // if a custom transport resolves after cancellation.
    if (controller.signal.aborted) throw new OllamaRequestError('aborted', 'Ollama 요청이 취소되었어요.', { rawResponse, status });

    let payload: unknown;
    try {
      payload = JSON.parse(rawResponse);
    } catch {
      throw new OllamaRequestError(
        response.ok ? 'invalid_response' : 'http',
        response.ok
          ? 'Ollama가 올바른 JSON 응답을 보내지 않았어요. 로컬 프록시 설정을 확인해 주세요.'
          : `Ollama HTTP ${response.status}: 요청에 실패했어요.`,
        { rawResponse, status },
      );
    }

    if (!response.ok || (isObject(payload) && 'error' in payload)) {
      const detail = isObject(payload) && typeof payload.error === 'string'
        ? payload.error.slice(0, 400)
        : response.statusText;
      throw new OllamaRequestError('http', `Ollama HTTP ${response.status}: ${detail}`, { rawResponse, status });
    }
    if (
      !isObject(payload) ||
      payload.done !== true ||
      payload.done_reason === 'length' ||
      typeof payload.model !== 'string' ||
      !payload.model.trim() ||
      !isObject(payload.message) ||
      payload.message.role !== 'assistant' ||
      typeof payload.message.content !== 'string'
    ) {
      throw new OllamaRequestError(
        'invalid_response',
        'Ollama의 완료된 모델 응답을 받지 못했어요. 주민은 다음 행동을 하지 않았어요.',
        { rawResponse, status },
      );
    }

    return {
      content: payload.message.content,
      rawResponse,
      model: payload.model,
      elapsedMs: Date.now() - startedAt,
      metrics: {
        promptTokens: metric(payload.prompt_eval_count),
        outputTokens: metric(payload.eval_count),
        totalDurationNs: metric(payload.total_duration),
        loadDurationNs: metric(payload.load_duration),
        evalDurationNs: metric(payload.eval_duration),
      },
    };
  };

  try {
    return await Promise.race([performRequest(), aborted]);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new OllamaRequestError(
        timedOut ? 'timeout' : 'aborted',
        timedOut ? 'Ollama 응답 시간이 초과되었어요.' : 'Ollama 요청이 취소되었어요.',
        { rawResponse, status, elapsedMs: Date.now() - startedAt },
      );
    }
    if (error instanceof OllamaRequestError) {
      throw new OllamaRequestError(error.code, error.message, {
        rawResponse: error.rawResponse,
        status: error.status,
        elapsedMs: Date.now() - startedAt,
      });
    }
    throw new OllamaRequestError(
      'network',
      'Ollama에 연결하지 못했어요. Ollama 서버와 로컬 프록시를 확인해 주세요.',
      { rawResponse, status, elapsedMs: Date.now() - startedAt },
    );
  } finally {
    clearTimeout(timeout);
    request.signal?.removeEventListener('abort', abortFromCaller);
    if (rejectAborted) controller.signal.removeEventListener('abort', rejectAborted);
  }
}
