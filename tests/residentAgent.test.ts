import assert from 'node:assert/strict';
import test from 'node:test';
import { ResidentAgentRunner } from '../src/ai/residentAgent.ts';
import { OllamaRequestError } from '../src/ai/ollamaClient.ts';
import type { OllamaChatRequest, OllamaChatResult, requestOllamaChat } from '../src/ai/ollamaClient.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';
import type { AiRuntimeStatus, AiSettings, AiTrace, ResidentDecision } from '../src/types/ai.ts';
import type { IslandWorldState } from '../src/types/sandbox.ts';

const settings: AiSettings = { model: 'qwen3:0.6b', endpoint: '/ollama/api/chat', timeoutMs: 5_000 };
const options = { aiBuildPace: 'relaxed' as const };
const decision = (changes: Partial<ResidentDecision> = {}): ResidentDecision => ({
  action: 'wait', x: null, y: null, item: null, target: null, text: '', memory: '', ...changes,
});

/** Tests inject model replies. This helper does not perform Ollama inference. */
function reply(value: ResidentDecision | string): OllamaChatResult {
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
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function harness(request: typeof requestOllamaChat) {
  let world = createInitialWorld(42, 12);
  world.lastAiBuildAt = 0;
  world.actors.forEach((actor) => { actor.lastBuiltAt = 0; });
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

test('single-flight scheduling starts exactly one inference and refuses another while busy', async () => {
  const pending = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => { calls++; return pending.promise; });
  const first = h.runner.run('Nori', settings, options);
  assert.equal(h.runner.busy, true);
  assert.equal(await h.runner.run('Mugi', settings, options), 'busy');
  assert.equal(calls, 1);
  assert.equal(h.world.step, 0);
  pending.resolve(reply(decision()));
  assert.equal(await first, 'applied');
  assert.equal(h.runner.busy, false);
  assert.equal(h.world.step, 1);
});

test('a failed real-transport boundary leaves world, speech, and step unchanged', async () => {
  const raw = '{"error":"Ollama is offline"}';
  const h = harness(async () => {
    throw new OllamaRequestError('network', 'Ollama is offline', { rawResponse: raw, elapsedMs: 42 });
  });
  const initial = structuredClone(h.world);
  assert.equal(await h.runner.run('Nori', settings, options), 'error');
  assert.deepEqual(h.world, initial);
  assert.equal(h.updates, 0);
  assert.deepEqual(h.sounds, []);
  assert.equal(h.runner.busy, false);
  assert.equal(h.statuses.at(-1)?.phase, 'error');
  assert.equal(h.traces.at(-1)?.rawResponse, raw);
  assert.equal(h.traces.at(-1)?.status, 'error');
});

test('malformed model JSON is rejected with private feedback and preserved raw evidence', async () => {
  const output = reply('not valid JSON');
  const h = harness(async () => output);
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Mugi', settings, options), 'rejected');
  assert.deepEqual(h.world.board, before.board);
  assert.deepEqual(h.world.speechHistory, before.speechHistory);
  assert.equal(h.world.step, before.step);
  assert.ok(h.world.actors.find((actor) => actor.name === 'Mugi')?.lastFeedback);
  assert.equal(h.world.actors.find((actor) => actor.name === 'Nori')?.lastFeedback, undefined);
  const trace = h.traces.at(-1)!;
  assert.equal(trace.rawResponse, output.rawResponse);
  assert.equal(trace.response, output.content);
  assert.equal(trace.status, 'rejected');
  assert.equal(trace.decision, undefined);
  assert.deepEqual(h.sounds, []);
});

test('unknown model action cannot fall back to walking, dialogue, or a build', async () => {
  const content = JSON.stringify({ ...decision(), action: 'invent_new_action' });
  const h = harness(async () => reply(content));
  const before = structuredClone(h.world);
  assert.equal(await h.runner.run('Sora', settings, options), 'rejected');
  assert.deepEqual(h.world.board, before.board);
  assert.deepEqual(h.world.speechHistory, before.speechHistory);
  assert.deepEqual(h.world.logs, before.logs);
  assert.equal(h.world.step, 0);
  for (const actor of h.world.actors) {
    const original = before.actors.find((candidate) => candidate.name === actor.name)!;
    assert.equal(actor.x, original.x);
    assert.equal(actor.y, original.y);
    assert.deepEqual(actor.bag, original.bag);
  }
});

test('an accepted speech decision uses the model text and records its original output', async () => {
  const text = '이 작은 섬에서 나무를 모아 볼래요.';
  const authored = decision({ action: 'say', target: '모두', text, memory: 'Remember the beach.' });
  const output = reply(authored);
  const h = harness(async () => output);
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(h.world.step, 1);
  assert.equal(h.world.speechHistory.length, 1);
  assert.equal(h.world.speechHistory[0].text, text);
  assert.equal(h.world.speechHistory[0].speaker, 'Nori');
  const trace = h.traces.at(-1)!;
  assert.equal(trace.status, 'applied');
  assert.deepEqual(trace.decision, authored);
  assert.equal(trace.response, output.content);
  assert.equal(trace.rawResponse, output.rawResponse);
  assert.equal(trace.promptTokens, 120);
  assert.equal(trace.outputTokens, 30);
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
    request: async () => reply(decision({ action: 'say', target: '모두', text })),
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
    return reply(decision({ memory: requests.length === 1 ? secret : '' }));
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
  const h = harness(async (request) => { signal = request.signal; return pending.promise; });
  const before = structuredClone(h.world);
  const run = h.runner.run('Nori', settings, options);
  h.runner.cancel();
  assert.equal(signal?.aborted, true);
  assert.equal(h.runner.busy, false);
  pending.resolve(reply(decision({ action: 'say', target: '모두', text: 'Late answer.' })));
  assert.equal(await run, 'cancelled');
  assert.deepEqual(h.world, before);
  assert.equal(h.traces.at(-1)?.status, 'cancelled');
  assert.equal(h.statuses.at(-1)?.phase, 'stopped');
});

test('a cancelled request finishing during a new request cannot overwrite the new run', async () => {
  const old = deferred<OllamaChatResult>();
  const current = deferred<OllamaChatResult>();
  let calls = 0;
  const h = harness(async () => (++calls === 1 ? old.promise : current.promise));
  const first = h.runner.run('Nori', settings, options);
  h.runner.cancel();
  const second = h.runner.run('Sora', settings, options);
  const currentTraceId = h.traces.at(-1)?.id;
  old.resolve(reply(decision({ action: 'say', target: '모두', text: 'Stale answer.' })));
  assert.equal(await first, 'cancelled');
  assert.equal(h.runner.busy, true);
  assert.equal(h.world.step, 0);
  assert.equal(h.traces.at(-1)?.id, currentTraceId);
  assert.equal(h.statuses.at(-1)?.resident, 'Sora');
  assert.equal(h.statuses.at(-1)?.phase, 'thinking');
  current.resolve(reply(decision()));
  assert.equal(await second, 'applied');
  assert.equal(h.world.step, 1);
  assert.equal(h.world.speechHistory.length, 0);
  assert.equal(h.traces.at(-1)?.resident, 'Sora');
  assert.equal(h.statuses.at(-1)?.completed, 1);
});

test('resource validation uses the current world after a pending prompt becomes stale', async () => {
  const pending = deferred<OllamaChatResult>();
  let promptedStone: number | undefined;
  const h = harness(async (request) => {
    promptedStone = JSON.parse(request.messages.find((message) => message.role === 'user')!.content).self.bag.stone;
    return pending.promise;
  });
  const giver = h.world.actors.find((actor) => actor.name === 'Nori')!;
  h.replaceWorld({
    ...h.world,
    actors: h.world.actors.map((actor) => actor.name === 'Mugi'
      ? { ...actor, x: giver.x + 1, y: giver.y }
      : actor),
  });
  const beforeStone = h.world.actors.find((actor) => actor.name === 'Nori')!.bag.stone;
  assert.ok(beforeStone > 0);
  const run = h.runner.run('Nori', settings, options);
  assert.equal(promptedStone, beforeStone);
  h.replaceWorld({
    ...h.world,
    actors: h.world.actors.map((actor) => actor.name === 'Nori'
      ? { ...actor, bag: { ...actor.bag, stone: 0 } }
      : actor),
  });
  const before = structuredClone(h.world);
  pending.resolve(reply(decision({ action: 'give', item: 'stone', target: 'Mugi' })));
  assert.equal(await run, 'rejected');
  assert.equal(h.world.step, 0);
  assert.deepEqual(h.world.speechHistory, before.speechHistory);
  assert.deepEqual(h.world.board, before.board);
  for (const actor of h.world.actors) {
    assert.deepEqual(actor.bag, before.actors.find((candidate) => candidate.name === actor.name)!.bag);
  }
  assert.equal(h.traces.at(-1)?.status, 'rejected');
  assert.match(h.traces.at(-1)?.result ?? '', /not enough stone/i);
});
