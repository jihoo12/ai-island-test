import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_OLLAMA_ENDPOINT,
  DEFAULT_OLLAMA_MODEL,
  OllamaRequestError,
  requestOllamaChat,
} from '../src/ai/ollamaClient.ts';

const schema = { type: 'object', properties: { action: { type: 'string' } }, required: ['action'] };
const messages = [{ role: 'user' as const, content: 'Choose one island action.' }];
const answer = { action: 'wait' };
const envelope = {
  model: 'qwen3:0.6b',
  message: { role: 'assistant', content: JSON.stringify(answer) },
  done: true,
  done_reason: 'stop',
  prompt_eval_count: 100,
  eval_count: 15,
  total_duration: 123_000_000,
  load_duration: 20_000_000,
  eval_duration: 30_000_000,
};

function checkError(code: string, raw?: string) {
  return (error: unknown) => {
    assert.ok(error instanceof OllamaRequestError);
    assert.equal(error.code, code);
    if (raw !== undefined) assert.equal(error.rawResponse, raw);
    return true;
  };
}

test('sends one schema-constrained Qwen request and retains unmodified raw output and metrics', async () => {
  const raw = JSON.stringify(envelope, null, 2);
  let calls = 0;
  const fetchImpl: typeof fetch = async (input, init) => {
    calls++;
    assert.equal(input, DEFAULT_OLLAMA_ENDPOINT);
    assert.equal(init?.method, 'POST');
    assert.ok(init?.signal instanceof AbortSignal);
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, DEFAULT_OLLAMA_MODEL);
    assert.equal(body.think, false);
    assert.equal(body.stream, false);
    assert.deepEqual(body.format, schema);
    assert.deepEqual(body.messages, messages);
    return new Response(raw, { status: 200 });
  };
  const result = await requestOllamaChat({ schema, messages, fetchImpl });
  assert.equal(calls, 1);
  assert.equal(result.rawResponse, raw);
  assert.equal(result.content, JSON.stringify(answer));
  assert.equal(result.model, 'qwen3:0.6b');
  assert.equal(result.metrics.promptTokens, 100);
  assert.equal(result.metrics.outputTokens, 15);
  assert.equal(result.metrics.evalDurationNs, 30_000_000);
  assert.ok(result.elapsedMs >= 0);
});

test('reports a missing model HTTP error without retrying or selecting an alternate model', async () => {
  let calls = 0;
  const raw = '{"error":"model qwen3:0.6b not found"}';
  const fetchImpl: typeof fetch = async () => {
    calls++;
    return new Response(raw, { status: 404 });
  };
  await assert.rejects(requestOllamaChat({ schema, messages, fetchImpl }), (error: unknown) => {
    assert.ok(error instanceof OllamaRequestError);
    assert.equal(error.code, 'http');
    assert.equal(error.status, 404);
    assert.equal(error.rawResponse, raw);
    assert.match(error.message, /not found/);
    assert.ok(error.elapsedMs !== undefined && error.elapsedMs >= 0);
    return true;
  });
  assert.equal(calls, 1);
});

test('preserves non-JSON proxy errors for diagnosis', async () => {
  const raw = '<html>Proxy unavailable</html>';
  const fetchImpl: typeof fetch = async () => new Response(raw, { status: 502 });
  await assert.rejects(requestOllamaChat({ schema, messages, fetchImpl }), checkError('http', raw));
});

test('network failure returns an error with no fallback response', async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls++;
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(requestOllamaChat({ schema, messages, fetchImpl }), checkError('network', ''));
  assert.equal(calls, 1);
});

test('rejects malformed, empty, incomplete, or non-assistant API responses', async (t) => {
  const examples = [
    '',
    'not JSON',
    'null',
    '[]',
    JSON.stringify({ ...envelope, done: false }),
    JSON.stringify({ ...envelope, done_reason: 'length' }),
    JSON.stringify({ ...envelope, model: '' }),
    JSON.stringify({ ...envelope, message: { role: 'user', content: '{}' } }),
    JSON.stringify({ ...envelope, message: { role: 'assistant', content: null } }),
  ];
  for (const raw of examples) {
    await t.test(raw.slice(0, 85), async () => {
      const fetchImpl: typeof fetch = async () => new Response(raw, { status: 200 });
      await assert.rejects(requestOllamaChat({ schema, messages, fetchImpl }), checkError('invalid_response', raw));
    });
  }
});

test('passes completed blank assistant content unchanged to action validation', async () => {
  for (const content of ['', '  \n']) {
    const raw = JSON.stringify({ ...envelope, message: { role: 'assistant', content } });
    const fetchImpl: typeof fetch = async () => new Response(raw, { status: 200 });
    const result = await requestOllamaChat({ schema, messages, fetchImpl });
    assert.equal(result.content, content);
    assert.equal(result.rawResponse, raw);
  }
});

test('rejects an error envelope even when HTTP status is successful', async () => {
  const raw = JSON.stringify({ error: 'generation failed' });
  const fetchImpl: typeof fetch = async () => new Response(raw, { status: 200 });
  await assert.rejects(requestOllamaChat({ schema, messages, fetchImpl }), checkError('http', raw));
});

test('does not strip think tags or invent a valid action from model content', async () => {
  const content = '<think>unfinished</think> definitely not an action';
  const fetchImpl: typeof fetch = async () => new Response(JSON.stringify({
    ...envelope,
    message: { role: 'assistant', content },
  }));
  const result = await requestOllamaChat({ schema, messages, fetchImpl });
  assert.equal(result.content, content);
});

test('a timeout aborts the network request and produces no reply', async () => {
  let signal: AbortSignal | null | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    signal = init?.signal;
    return await new Promise<Response>(() => {});
  };
  await assert.rejects(
    requestOllamaChat({ schema, messages, fetchImpl, timeoutMs: 10 }),
    checkError('timeout'),
  );
  assert.ok(signal?.aborted);
});

test('the timeout also covers a stalled response body', async () => {
  let signal: AbortSignal | null | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    signal = init?.signal;
    return { status: 200, ok: true, text: () => new Promise<string>(() => {}) } as Response;
  };
  await assert.rejects(
    requestOllamaChat({ schema, messages, fetchImpl, timeoutMs: 10 }),
    checkError('timeout'),
  );
  assert.ok(signal?.aborted);
});

test('an already-cancelled caller never starts an HTTP request', async () => {
  const controller = new AbortController();
  controller.abort();
  let called = false;
  const fetchImpl: typeof fetch = async () => {
    called = true;
    return new Response(JSON.stringify(envelope));
  };
  await assert.rejects(
    requestOllamaChat({ schema, messages, fetchImpl, signal: controller.signal }),
    checkError('aborted'),
  );
  assert.equal(called, false);
});

test('cancellation rejects even if a transport ignores its abort signal and finishes late', async () => {
  const controller = new AbortController();
  let finish: ((response: Response) => void) | undefined;
  let signal: AbortSignal | null | undefined;
  const fetchImpl: typeof fetch = async (_input, init) => {
    signal = init?.signal;
    return new Promise<Response>((resolve) => { finish = resolve; });
  };
  const pending = requestOllamaChat({ schema, messages, fetchImpl, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, checkError('aborted'));
  assert.ok(signal?.aborted);
  finish?.(new Response(JSON.stringify(envelope)));
  await new Promise<void>((resolve) => setImmediate(resolve));
});

test('caller cancellation interrupts a stalled response body', async () => {
  const controller = new AbortController();
  let notifyBodyStarted: (() => void) | undefined;
  const bodyStarted = new Promise<void>((resolve) => { notifyBodyStarted = resolve; });
  const fetchImpl: typeof fetch = async () => ({
    status: 200,
    ok: true,
    text: () => {
      notifyBodyStarted?.();
      return new Promise<string>(() => {});
    },
  } as Response);
  const pending = requestOllamaChat({ schema, messages, fetchImpl, signal: controller.signal });
  await bodyStarted;
  controller.abort();
  await assert.rejects(pending, checkError('aborted'));
});

test('rejects invalid configuration before starting any request', async () => {
  let calls = 0;
  const fetchImpl: typeof fetch = async () => {
    calls++;
    return new Response(JSON.stringify(envelope));
  };
  for (const overrides of [{ model: '' }, { timeoutMs: 0 }, { endpoint: 'file:///secret' }]) {
    await assert.rejects(
      requestOllamaChat({ schema, messages, fetchImpl, ...overrides }),
      checkError('configuration'),
    );
  }
  assert.equal(calls, 0);
});
