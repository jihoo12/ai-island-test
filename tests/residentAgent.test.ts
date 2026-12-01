import assert from 'node:assert/strict';
import test from 'node:test';
import { ResidentAgentRunner } from '../src/ai/residentAgent.ts';
import { OllamaRequestError } from '../src/ai/ollamaClient.ts';
import type { OllamaChatRequest, OllamaChatResult, requestOllamaChat } from '../src/ai/ollamaClient.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';
import type { AiRuntimeStatus, AiSettings, AiTrace } from '../src/types/ai.ts';
import type { IslandWorldState } from '../src/types/sandbox.ts';

const settings: AiSettings = { model: 'qwen3:0.6b', endpoint: '/ollama/api/chat', timeoutMs: 5_000 };
const options = { aiBuildPace: 'relaxed' as const };
type ModelSelection = { choice: string; text: string; memory: string };
const selection = (choice = 'wait', text = '', memory = ''): ModelSelection => ({ choice, text, memory });

/** Tests inject model replies. This helper does not perform Ollama inference. */
function reply(value: ModelSelection | string): OllamaChatResult {
  const content = typeof value === 'string' ? value : JSON.stringify(value);
  return {
    content,
    rawResponse: JSON.stringify({ model: settings.model, message: { role: 'assistant', content }, done: true }),
    model: settings.model,
    elapsedMs: 35,
    metrics: { promptTokens: 120, outputTokens: 30 },
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => { resolve = yes; });
  return { promise, resolve };
}

function harness(request: typeof requestOllamaChat) {
  let world = createInitialWorld(42, 12);
  world.board = world.board.map((row) => row.map((tile) => ({
    ...tile, biome: 'meadow', item: '', structure: '', text: '', blocks: undefined,
  })));
  world.actors = world.actors.map((actor, index) => ({
    ...actor, x: 5 + index, y: 5, prevX: 5 + index, prevY: 5, lastBuiltAt: 0,
  }));
  world.lastAiBuildAt = 0;
  const traces: AiTrace[] = [];
  const statuses: AiRuntimeStatus[] = [];
  const sounds: string[] = [];
  let updates = 0;
  const runner = new ResidentAgentRunner({
    getWorld: () => world,
    setWorld: (next) => { world = next; updates++; },
    onTrace: (trace) => { traces.push(structuredClone(trace)); },
    onStatus: (status) => { statuses.push({ ...status }); },
    onSound: (sound) => { sounds.push(sound); },
    now: () => 1_900_000_000_000,
    request,
  });
  return {
    runner, traces, statuses, sounds,
    get world() { return world; },
    get updates() { return updates; },
    replaceWorld(next: IslandWorldState) { world = next; },
  };
}

function withoutFeedback(world: IslandWorldState): IslandWorldState {
  return { ...world, actors: world.actors.map((actor) => ({ ...actor, lastFeedback: undefined })) };
}

function completedTraces(h: ReturnType<typeof harness>): AiTrace[] {
  return h.traces.filter((trace) => trace.status !== 'pending');
}

test('single-flight scheduling starts exactly one inference and refuses another while busy', async () => {
  const pending = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => { calls++; return pending.promise; });
  const first = h.runner.run('Nori', settings, options);
  assert.equal(h.runner.busy, true);
  assert.equal(await h.runner.run('Mugi', settings, options), 'busy');
  assert.equal(calls, 1);
  assert.equal(h.world.step, 0);
  pending.resolve(reply(selection()));
  assert.equal(await first, 'applied');
  assert.equal(h.runner.busy, false);
  assert.equal(h.world.step, 1);
});

test('transport errors leave the world unchanged and never trigger a corrective request', async (t) => {
  for (const code of ['network', 'timeout', 'invalid_response'] as const) {
    await t.test(code, async () => {
      const raw = '{"error":"Ollama transport failed"}';
      let calls = 0;
      const h = harness(async () => {
        calls++;
        throw new OllamaRequestError(code, 'Ollama transport failed', { rawResponse: raw, elapsedMs: 42 });
      });
      const initial = structuredClone(h.world);
      assert.equal(await h.runner.run('Nori', settings, options), 'error');
      assert.equal(calls, 1);
      assert.deepEqual(h.world, initial);
      assert.equal(h.updates, 0);
      assert.deepEqual(h.sounds, []);
      assert.equal(h.runner.busy, false);
      assert.equal(h.statuses.at(-1)?.phase, 'error');
      assert.equal(h.traces.at(-1)?.rawResponse, raw);
      assert.equal(h.traces.at(-1)?.status, 'error');
      assert.equal(h.statuses.at(-1)?.completed, 0);
    });
  }
});

test('two malformed replies are separately rejected with private feedback and original evidence', async () => {
  const output = reply('not valid JSON');
  let calls = 0;
  const h = harness(async () => { calls++; return output; });
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Mugi', settings, options), 'rejected');
  assert.equal(calls, 2);
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  assert.ok(h.world.actors.find((actor) => actor.name === 'Mugi')?.lastFeedback);
  assert.equal(h.world.actors.find((actor) => actor.name === 'Nori')?.lastFeedback, undefined);
  const traces = completedTraces(h);
  assert.equal(traces.length, 2);
  assert.notEqual(traces[0].id, traces[1].id);
  assert.equal(traces[1].retryOf, traces[0].id);
  assert.deepEqual(traces.map((trace) => trace.attempt), [1, 2]);
  for (const trace of traces) {
    assert.equal(trace.protocol, 'legal-choice-v1');
    assert.ok(trace.offeredChoices?.length);
    assert.equal(trace.rawResponse, output.rawResponse);
    assert.equal(trace.response, output.content);
    assert.equal(trace.status, 'rejected');
    assert.equal(trace.decision, undefined);
  }
  assert.deepEqual(h.sounds, []);
  assert.equal(h.statuses.at(-1)?.completed, 2);
});

test('unknown choices cannot fall back to walking, dialogue, or construction', async () => {
  const h = harness(async () => reply(selection('invent_new_action')));
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Sora', settings, options), 'rejected');
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  assert.equal(completedTraces(h).length, 2);
  assert.ok(completedTraces(h).every((trace) => trace.choiceId === 'invent_new_action'));
  assert.equal(h.traces.at(-1)?.input.includes('invent_new_action'), false);
});

test('blank content, blank speech, and copied protocol text receive at most one correction', async (t) => {
  const examples = [
    '', '  \n',
    JSON.stringify(selection('say:모두', ' ')),
    JSON.stringify(selection('say:모두', 'sign requires text (max64).')),
  ];
  for (const content of examples) {
    await t.test(JSON.stringify(content), async () => {
      let calls = 0;
      const h = harness(async () => { calls++; return reply(content); });
      const before = structuredClone(h.world);
      assert.equal(await h.runner.run('Nori', settings, options), 'rejected');
      assert.equal(calls, 2);
      assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
      assert.ok(completedTraces(h).every((trace) => trace.response === content && trace.status === 'rejected'));
    });
  }
});

test('a corrective model response applies once while the first rejected trace remains visible', async () => {
  const text = '함께 나무를 모으러 가자.';
  const first = reply(selection('not-an-offered-choice'));
  const second = reply(selection('say:모두', text));
  const requests: OllamaChatRequest[] = [];
  const h = harness(async (request) => {
    requests.push(request);
    return requests.length === 1 ? first : second;
  });
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(requests.length, 2);
  assert.equal(requests[0].signal, requests[1].signal);
  assert.equal(h.world.step, 1);
  assert.equal(h.world.speechHistory.length, 1);
  assert.equal(h.world.speechHistory[0].text, text);
  const traces = completedTraces(h);
  assert.deepEqual(traces.map((trace) => trace.status), ['rejected', 'applied']);
  assert.deepEqual(traces.map((trace) => trace.response), [first.content, second.content]);
  assert.deepEqual(traces.map((trace) => trace.rawResponse), [first.rawResponse, second.rawResponse]);
  assert.equal(traces[1].retryOf, traces[0].id);
  assert.equal(h.statuses.at(-1)?.completed, 2);
  const secondPrompt = JSON.stringify(requests[1].messages);
  assert.match(secondPrompt, /correction/);
  assert.equal(secondPrompt.includes('not-an-offered-choice'), false);
});

test('an accepted speech choice records exact model text, selection, and resolved arguments', async () => {
  const text = '이 작은 섬에서 나무를 모아 볼래요.';
  const memory = 'Remember the beach.';
  const output = reply(selection('say:모두', text, memory));
  let requested: OllamaChatRequest | undefined;
  const h = harness(async (request) => { requested = request; return output; });
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(h.world.step, 1);
  assert.equal(h.world.speechHistory[0].text, text);
  assert.equal(h.world.speechHistory[0].speaker, 'Nori');
  const trace = h.traces.at(-1)!;
  assert.equal(trace.choiceId, 'say:모두');
  assert.deepEqual(trace.decision, { action: 'say', x: null, y: null, item: null, target: '모두', text, memory });
  assert.equal(trace.response, output.content);
  assert.equal(trace.rawResponse, output.rawResponse);
  assert.equal(trace.promptTokens, 120);
  assert.equal(trace.outputTokens, 30);
  assert.equal(trace.attempt, 1);
  assert.equal(trace.retryOf, undefined);
  assert.deepEqual((requested!.schema.properties as Record<string, { enum?: string[] }>).choice.enum,
    trace.offeredChoices?.map((choice) => choice.id));
  assert.equal(h.statuses.at(-1)?.completed, 1);
});

test('optional audio failure cannot relabel an already executed action as rejected', async () => {
  let world = createInitialWorld(42, 12);
  const traces: AiTrace[] = [];
  const text = '모델이 실제로 말한 문장';
  const runner = new ResidentAgentRunner({
    getWorld: () => world,
    setWorld: (next) => { world = next; },
    onTrace: (trace) => { traces.push(trace); },
    onStatus: () => {},
    onSound: () => { throw new Error('AudioContext unavailable'); },
    request: async () => reply(selection('say:모두', text)),
  });
  assert.equal(await runner.run('Nori', settings, options), 'applied');
  assert.equal(world.step, 1);
  assert.equal(world.speechHistory[0]?.text, text);
  assert.equal(traces.at(-1)?.status, 'applied');
  assert.match(world.actors.find((actor) => actor.name === 'Nori')?.lastFeedback ?? '', /^Executed say/);
});

test('resident memory affects only that resident’s next prompt', async () => {
  const requests: OllamaChatRequest[] = [];
  const secret = 'nori_private_memory_7b9c';
  const h = harness(async (request) => {
    requests.push(structuredClone({ ...request, signal: undefined }));
    return reply(selection('wait', '', requests.length === 1 ? secret : ''));
  });
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(await h.runner.run('Mugi', settings, options), 'applied');
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(JSON.stringify(requests[0].messages).includes(secret), false);
  assert.equal(JSON.stringify(requests[1].messages).includes(secret), false);
  assert.equal(JSON.stringify(requests[2].messages).includes(secret), true);
});

test('cancelling an inference prevents a late successful response from changing anything', async () => {
  const pending = deferred<OllamaChatResult>();
  let signal: AbortSignal | undefined;
  let calls = 0;
  const h = harness(async (request) => { calls++; signal = request.signal; return pending.promise; });
  const before = structuredClone(h.world);
  const run = h.runner.run('Nori', settings, options);
  h.runner.cancel();
  assert.equal(signal?.aborted, true);
  assert.equal(h.runner.busy, false);
  pending.resolve(reply(selection('say:모두', 'Late answer.')));
  assert.equal(await run, 'cancelled');
  assert.equal(calls, 1);
  assert.deepEqual(h.world, before);
  assert.equal(h.traces.at(-1)?.status, 'cancelled');
  assert.equal(h.statuses.at(-1)?.phase, 'stopped');
});

test('cancelling the corrective request preserves the first rejection and ignores its late answer', async () => {
  const pending = deferred<OllamaChatResult>();
  const correctionStarted = deferred<OllamaChatRequest>();
  let calls = 0;
  const h = harness(async (request) => {
    if (++calls === 1) return reply('bad JSON');
    correctionStarted.resolve(request);
    return pending.promise;
  });
  const run = h.runner.run('Nori', settings, options);
  const correctiveRequest = await correctionStarted.promise;
  assert.equal(h.runner.busy, true);
  assert.equal(await h.runner.run('Mugi', settings, options), 'busy');
  const beforeCancel = structuredClone(h.world);
  h.runner.cancel();
  assert.equal(correctiveRequest.signal?.aborted, true);
  pending.resolve(reply(selection('say:모두', 'A late correction.')));
  assert.equal(await run, 'cancelled');
  assert.equal(calls, 2);
  assert.deepEqual(h.world, beforeCancel);
  assert.deepEqual(completedTraces(h).map((trace) => trace.status), ['rejected', 'cancelled']);
  assert.equal(h.statuses.at(-1)?.completed, 1);
});

test('a cancelled request finishing during a new run cannot overwrite the new run', async () => {
  const old = deferred<OllamaChatResult>();
  const current = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => (++calls === 1 ? old.promise : current.promise));
  const first = h.runner.run('Nori', settings, options);
  h.runner.cancel();
  const second = h.runner.run('Sora', settings, options);
  const currentTraceId = h.traces.at(-1)?.id;
  old.resolve(reply(selection('say:모두', 'Stale answer.')));
  assert.equal(await first, 'cancelled');
  assert.equal(h.runner.busy, true);
  assert.equal(h.world.step, 0);
  assert.equal(h.traces.at(-1)?.id, currentTraceId);
  assert.equal(h.statuses.at(-1)?.resident, 'Sora');
  current.resolve(reply(selection()));
  assert.equal(await second, 'applied');
  assert.equal(h.world.step, 1);
  assert.equal(h.world.speechHistory.length, 0);
  assert.equal(h.statuses.at(-1)?.completed, 1);
});

test('resource revalidation rejects stale arguments and refreshes the correction catalog', async () => {
  const pending = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => ++calls === 1 ? pending.promise : reply(selection('give:stone:Mugi')));
  const run = h.runner.run('Nori', settings, options);
  assert.ok(h.traces[0].offeredChoices?.some((choice) => choice.id === 'give:stone:Mugi'));
  h.replaceWorld({
    ...h.world,
    actors: h.world.actors.map((actor) => actor.name === 'Nori'
      ? { ...actor, bag: { ...actor.bag, stone: 0 } } : actor),
  });
  const before = structuredClone(h.world);
  pending.resolve(reply(selection('give:stone:Mugi')));
  assert.equal(await run, 'rejected');
  assert.equal(calls, 2);
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  const traces = completedTraces(h);
  assert.match(traces[0].result ?? '', /not enough stone/i);
  assert.equal(traces[0].decision?.item, 'stone');
  assert.equal(traces[1].offeredChoices?.some((choice) => choice.id === 'give:stone:Mugi'), false);
  assert.equal(traces[1].decision, undefined);
  assert.match(traces[1].result ?? '', /not offered/i);
});

test('a stale selected tile is never retargeted to another newly available resource', async () => {
  const pending = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => ++calls === 1 ? pending.promise : reply(selection('gather:4:5')));
  h.world.board[5][4].item = 'wood';
  const run = h.runner.run('Nori', settings, options);
  assert.ok(h.traces[0].offeredChoices?.some((choice) => choice.id === 'gather:4:5'));
  const updated = structuredClone(h.world);
  updated.board[5][4].item = '';
  updated.board[6][5].item = 'stone';
  h.replaceWorld(updated);
  const before = structuredClone(h.world);
  pending.resolve(reply(selection('gather:4:5')));
  assert.equal(await run, 'rejected');
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  const traces = completedTraces(h);
  assert.equal(traces[0].decision?.x, 4);
  assert.equal(traces[0].decision?.y, 5);
  assert.equal(traces[1].offeredChoices?.some((choice) => choice.id === 'gather:4:5'), false);
  assert.ok(traces[1].offeredChoices?.some((choice) => choice.id === 'gather:5:6'));
  assert.equal(h.world.board[6][5].item, 'stone');
});

test('a transport failure on the correction stops after two requests with both traces retained', async () => {
  let calls = 0;
  const h = harness(async () => {
    if (++calls === 1) return reply('malformed');
    throw new OllamaRequestError('timeout', 'Timed out.');
  });
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Nori', settings, options), 'error');
  assert.equal(calls, 2);
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  assert.deepEqual(completedTraces(h).map((trace) => trace.status), ['rejected', 'error']);
  assert.equal(h.statuses.at(-1)?.completed, 1);
});

test('three consecutively rejected turns stop after six requests and an explicit restart gets a fresh budget', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return reply(selection('unknown')); });
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Nori', settings, options), 'rejected');
  assert.equal(await h.runner.run('Mugi', settings, options), 'rejected');
  assert.equal(await h.runner.run('Sora', settings, options), 'blocked');
  assert.equal(calls, 6);
  assert.equal(completedTraces(h).length, 6);
  assert.ok(completedTraces(h).every((trace) => trace.status === 'rejected'));
  assert.deepEqual(withoutFeedback(h.world), withoutFeedback(before));
  assert.equal(h.statuses.at(-1)?.phase, 'error');
  assert.equal(h.statuses.at(-1)?.completed, 6);
  assert.match(h.statuses.at(-1)?.error ?? '', /3턴/);
  assert.equal(await h.runner.run('Nori', settings, options), 'rejected');
  assert.equal(calls, 8);
});

test('an applied turn resets the consecutive rejection streak', async () => {
  let accept = false;
  const h = harness(async () => reply(selection(accept ? 'wait' : 'unknown')));
  assert.equal(await h.runner.run('Nori', settings, options), 'rejected');
  assert.equal(await h.runner.run('Mugi', settings, options), 'rejected');
  accept = true;
  assert.equal(await h.runner.run('Sora', settings, options), 'applied');
  accept = false;
  assert.equal(await h.runner.run('Nori', settings, options), 'rejected');
  assert.equal(h.world.step, 1);
  assert.equal(h.statuses.at(-1)?.phase, 'ready');
});

const twoStageSettings = { ...settings, selectionMode: 'two-stage' as const };

test('two-stage turns present categories first, then restrict choices without applying the category', async () => {
  const h = harness(async (req) => {
    const schema = req.schema as { properties: Record<string, { enum?: string[] }> };
    const view = JSON.parse(req.messages[1].content);
    assert.equal(h.world.step, 0);
    if (schema.properties.category) {
      assert.equal(view.legal_choices, undefined);
      assert.ok(view.available_categories.some((entry: { id: string }) => entry.id === 'social'));
      assert.ok(schema.properties.category.enum?.includes('social'));
      return reply('{"category":"social"}');
    }
    assert.equal(view.selected_category, 'social');
    assert.deepEqual(schema.properties.choice.enum, view.legal_choices);
    assert.ok(view.legal_choices.every((id: string) => id.startsWith('say:') || id.startsWith('give:')));
    return reply(selection('say:모두', '같이 바다를 볼까요?'));
  });
  assert.equal(await h.runner.run('Nori', twoStageSettings, options), 'applied');
  assert.equal(h.world.step, 1);
  const log = completedTraces(h);
  assert.equal(log.length, 1);
  assert.equal(log[0].protocol, 'legal-choice-two-stage-v1');
  assert.equal(log[0].category?.selected, 'social');
  assert.equal(log[0].choiceId, 'say:모두');
  assert.equal(h.statuses.at(-1)?.completed, 2);
});

test('invalid category never triggers a guessed action and is retried once', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return reply('{"category":"unknown"}'); });
  assert.equal(await h.runner.run('Nori', twoStageSettings, options), 'rejected');
  assert.equal(calls, 2);
  assert.equal(h.world.step, 0);
  const logs = completedTraces(h);
  assert.equal(logs.length, 2);
  assert.ok(logs.every((trace) => trace.status === 'rejected' && trace.category?.result));
  assert.equal(logs[1].retryOf, logs[0].id);
});

test('a move returned after choosing social is rejected without acting', async () => {
  let calls = 0;
  const h = harness(async () => {
    calls++;
    return calls % 2 === 1 ? reply('{"category":"social"}') : reply(selection('move:4:5'));
  });
  assert.equal(await h.runner.run('Nori', twoStageSettings, options), 'rejected');
  assert.equal(calls, 4);
  assert.equal(h.world.step, 0);
  assert.ok(completedTraces(h).every((trace) => trace.status === 'rejected'));
});

test('cancellation during category generation suppresses the second stage', async () => {
  const pending = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => { calls++; return pending.promise; });
  const running = h.runner.run('Nori', twoStageSettings, options);
  h.runner.cancel();
  pending.resolve(reply('{"category":"rest"}'));
  assert.equal(await running, 'cancelled');
  assert.equal(calls, 1);
  assert.equal(h.world.step, 0);
  assert.equal(completedTraces(h).at(-1)?.status, 'cancelled');
});

test('the Gemma preset uses Gemma for both stages without changing endpoint or falling back', async () => {
  let call = 0;
  const model = 'gemma3:4b';
  const h = harness(async (req) => {
    assert.equal(req.model, model);
    assert.equal(req.endpoint, settings.endpoint);
    assert.equal(req.timeoutMs, settings.timeoutMs);
    const output = ++call === 1 ? reply('{"category":"social"}') : reply(selection('say:모두', '같이 바다를 볼까요?'));
    return { ...output, model: req.model };
  });
  assert.equal(await h.runner.run('Nori', { ...twoStageSettings, model }, options), 'applied');
  assert.equal(call, 2);
  const log = completedTraces(h).at(-1);
  assert.equal(log?.model, model);
  assert.equal(log?.category?.model, model);
});
