import assert from 'node:assert/strict';
import test from 'node:test';
import { ResidentAgentRunner } from '../src/ai/residentAgent.ts';
import type { OllamaChatRequest, OllamaChatResult } from '../src/ai/ollamaClient.ts';
import { conversationFormatError, prepareResidentTurn } from '../src/ai/residentActions.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';
import type { AiSettings, AiTrace } from '../src/types/ai.ts';

const settings: AiSettings = { model: 'qwen3:4b', endpoint: '/ollama/api/chat', timeoutMs: 5_000, selectionMode: 'two-stage' };
const conversation = { id: 7, topic: '축제를 어디서 열까요?' };
const options = { aiBuildPace: 'relaxed' as const, conversation };

function reply(value: Record<string, string>): OllamaChatResult {
  const content = JSON.stringify(value);
  return { content, rawResponse: '{}', model: settings.model, elapsedMs: 10, metrics: {} };
}

function setup(replies: Record<string, string>[]) {
  let world = createInitialWorld(42, 12);
  const requests: OllamaChatRequest[] = [];
  const traces: AiTrace[] = [];
  const runner = new ResidentAgentRunner({
    getWorld: () => world,
    setWorld: (next) => { world = next; },
    onTrace: (trace) => { if (trace.status !== 'pending') traces.push(structuredClone(trace)); },
    onStatus: () => {},
    now: () => 1_900_000_000_000,
    request: async (request) => { requests.push(request); return reply(replies.shift()!); },
  });
  return { runner, requests, traces, get world() { return world; } };
}

test('a conversation turn offers only listeners and the transcript of that conversation', () => {
  const world = createInitialWorld(42, 12);
  world.speechHistory = [
    { id: 1, conversationId: 3, topic: '혼잣말', speaker: 'Mugi', listener: '모두', text: '다른 대화', step: 1, source: 'model' },
    { id: 2, conversationId: 7, topic: conversation.topic, speaker: 'Mugi', listener: 'Nori', text: '해변은 어때요?', step: 2, source: 'model' },
  ];
  const turn = prepareResidentTurn(world, 'Nori', options);
  assert.deepEqual(turn.choices.map((c) => c.id), ['say:Mugi', 'say:Sora', 'say:모두']);
  assert.deepEqual(Object.keys((turn.schema.properties as object)), ['text', 'choice', 'memory']);
  const observation = JSON.parse(turn.messages[1].content);
  assert.deepEqual(observation.transcript, [{ speaker: 'Mugi', to: 'Nori (you)', said: '해변은 어때요?' }]);
  assert.deepEqual(observation.just_said_to_you, { speaker: 'Mugi', said: '해변은 어때요?' });
  assert.match(turn.messages[0].content, /축제를 어디서 열까요\?/);
  assert.deepEqual(turn.spokenLines, ['해변은 어때요?']);
});

test('conversation lines share one conversation id and topic, and skip the category stage', async () => {
  const h = setup([
    { text: '숲 공터에서 열어요.', choice: 'say:모두', memory: '' },
    { text: '좋아요, 등불을 달게요.', choice: 'say:Nori', memory: '' },
  ]);
  assert.equal(await h.runner.run('Nori', settings, options), 'applied');
  assert.equal(await h.runner.run('Mugi', settings, options), 'applied');
  assert.equal(h.requests.length, 2);
  assert.equal(h.requests[0].temperature, 0.7);
  assert.equal(h.traces[0].protocol, 'conversation-v1');
  assert.deepEqual(h.world.speechHistory.map((m) => [m.conversationId, m.topic, m.speaker, m.listener]), [
    [7, conversation.topic, 'Nori', '모두'],
    [7, conversation.topic, 'Mugi', 'Nori'],
  ]);
  const second = JSON.parse(h.requests[1].messages[1].content);
  assert.deepEqual(second.just_said_to_you, { speaker: 'Nori', said: '숲 공터에서 열어요.' });
});

test('a repeated or name-prefixed line is rejected and corrected once, never rewritten', async () => {
  const h = setup([
    { text: '숲 공터에서 열어요.', choice: 'say:모두', memory: '' },
    { text: '숲 공터에서 열어요!', choice: 'say:Nori', memory: '' },
    { text: 'Mugi: 등불을 달게요.', choice: 'say:Nori', memory: '' },
  ]);
  await h.runner.run('Nori', settings, options);
  assert.equal(await h.runner.run('Mugi', settings, options), 'rejected');
  const rejected = h.traces.filter((t) => t.status === 'rejected');
  assert.match(rejected[0].result!, /repeats/);
  assert.match(rejected[1].result!, /speaker name/);
  assert.match(h.requests[2].messages.at(-1)!.content, /correction/);
  assert.equal(h.world.speechHistory.length, 1);
});

test('format check allows natural address but not transcript prefixes', () => {
  assert.ok(conversationFormatError('Sora → 모두: 좋아요'));
  assert.ok(conversationFormatError('Nori (you): 좋아요'));
  assert.ok(conversationFormatError('모두'));
  assert.equal(conversationFormatError('Mugi 씨, 좋아요!'), undefined);
  assert.equal(conversationFormatError('모두에게요! 정원이 좋아요.'), undefined);
});

test('an ordinary turn records an aside separately from conversations', async () => {
  const h = setup([{ choice: 'wait', text: '바람이 좋네.', memory: '' }]);
  assert.equal(await h.runner.run('Nori', { ...settings, selectionMode: 'flat' }, { aiBuildPace: 'relaxed' }), 'applied');
  assert.equal(h.world.speechHistory[0].topic, '혼잣말');
});
