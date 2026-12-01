import assert from 'node:assert/strict';
import test from 'node:test';
import { restoreSavedWorld } from '../src/ai/worldStorage.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';

const NOW = 123_456;

test('legacy migration preserves terrain and inventories but drops scripted speech, projects and resident logs', () => {
  const world = createInitialWorld(42, 16);
  world.board[0][0].blocks = ['oak', 'glow'];
  world.actors[0].project = { title: 'old script', style: 'weird', steps: [{ x: 2, y: 2, block: 'glow' }], completed: 0, total: 1 };
  world.actors[0].lastSpeech = { text: 'scripted line', at: NOW };
  world.actors[0].memory = ['not model memory'];
  world.actors[0].lastFeedback = 'old feedback';
  world.activeConversation = { id: 1, topic: 'old conversation', participants: ['Nori', 'Mugi'], queue: [{ speaker: 'Mugi', listener: 'Nori', text: 'scripted reply' }], nextTurnAt: NOW };
  world.speechHistory = [{ id: 1, conversationId: 1, topic: 'old', speaker: 'Nori', listener: '모두', text: 'scripted history', step: 1 }];
  world.logs.push({ id: 2, step: 1, agent: 'Nori', kind: 'say', description: 'scripted log' });
  const restored = restoreSavedWorld(JSON.stringify(world), true, NOW)!;
  assert.ok(restored);
  assert.deepEqual(restored.board[0][0].blocks, ['oak', 'glow']);
  assert.deepEqual(restored.actors[0].bag, world.actors[0].bag);
  assert.equal(restored.activeConversation, undefined);
  assert.equal(restored.actors[0].project, undefined);
  assert.equal(restored.actors[0].lastSpeech, undefined);
  assert.equal(restored.actors[0].lastFeedback, undefined);
  assert.equal(restored.actors[0].activity, 'idle');
  assert.deepEqual(restored.actors[0].memory, []);
  assert.deepEqual(restored.speechHistory, []);
  assert.ok(restored.logs.every((entry) => entry.agent === '자유 건축' && entry.source === 'user'));
});

test('new saves retain valid model provenance and bound private memories while removing malformed transcript rows', () => {
  const world = createInitialWorld(42, 16);
  world.actors[0].memory = Array.from({ length: 12 }, (_, i) => `memory-${i}`);
  world.actors[0].lastFeedback = 'Actual execution feedback';
  const valid = { id: 1, conversationId: 1, topic: '모델 대화', speaker: 'Nori', listener: '모두', text: '안녕!', step: 1, source: 'model', requestId: 'inference-1' };
  (world as any).speechHistory = [valid, null, { source: 'model' }, { ...valid, id: 2, speaker: 'Ghost' }, { ...valid, id: 3, text: { invalid: true } }, { ...valid, id: 4, source: 'script' }];
  (world as any).logs = [{ id: 1, step: 1, agent: 'Nori', description: '실제 대화', kind: 'say', source: 'model', requestId: 'inference-1' }, null, { source: 'model' }];
  const restored = restoreSavedWorld(JSON.stringify(world), false, NOW)!;
  assert.ok(restored);
  assert.equal(restored.actors[0].memory?.length, 8);
  assert.equal(restored.actors[0].memory?.[0], 'memory-4');
  assert.equal(restored.actors[0].lastFeedback, 'Actual execution feedback');
  assert.equal(restored.speechHistory.length, 1);
  assert.deepEqual(restored.speechHistory[0], valid);
  assert.equal(restored.logs.length, 1);
  assert.equal(restored.logs[0].requestId, 'inference-1');
});

test('malformed terrain is rejected before it can reach the renderer or action engine', () => {
  const mutations: Array<(world: any) => void> = [
    (w) => { w.board[0][0].blocks = {}; },
    (w) => { w.board[0][0].blocks = 'oak'; },
    (w) => { w.board[0][0].blocks = ['unknown']; },
    (w) => { w.board[0][0].blocks = Array(7).fill('oak'); },
    (w) => { w.board[0][0].structure = 'unknown'; },
    (w) => { w.board[0][0].item = 'unknown'; },
    (w) => { w.board[0][0].variant = null; },
    (w) => { w.board[0][0].text = {}; },
    (w) => { w.board[0][0].elevation = 99; },
    (w) => { w.board[0] = null; },
    (w) => { w.board[0].pop(); },
  ];
  for (const mutate of mutations) {
    const world = createInitialWorld(42, 16);
    mutate(world);
    assert.equal(restoreSavedWorld(JSON.stringify(world)), null);
  }
});

test('off-grid, overlapping and mid-animation legacy residents resume on distinct walkable tiles', () => {
  const world = createInitialWorld(42, 16);
  for (const actor of world.actors) {
    actor.x = 999; actor.y = 999;
    actor.prevX = -99; actor.prevY = -99;
    (actor as any).facing = null;
    actor.activity = 'dance';
  }
  const restored = restoreSavedWorld(JSON.stringify(world), true, NOW)!;
  assert.ok(restored);
  const occupied = new Set<string>();
  for (const actor of restored.actors) {
    assert.ok(actor.x >= 0 && actor.x < 16 && actor.y >= 0 && actor.y < 16);
    assert.equal(actor.x, actor.prevX);
    assert.equal(actor.y, actor.prevY);
    assert.equal(Number.isFinite(actor.facing), true);
    assert.equal(actor.activity, 'idle');
    const tile = restored.board[actor.y][actor.x];
    assert.notEqual(tile.biome, 'water');
    assert.ok(!tile.blocks?.length);
    assert.ok(!tile.structure || tile.structure === 'path' || tile.structure === 'flowerbed');
    occupied.add(`${actor.x},${actor.y}`);
  }
  assert.equal(occupied.size, 3);
});

test('invalid identities, inventory and unusable worlds cannot be loaded', () => {
  for (const raw of ['null', '{}', '[]', 'not json']) assert.equal(restoreSavedWorld(raw), null);
  for (const mutate of [
    (w: any) => { w.actors[1].name = w.actors[0].name; },
    (w: any) => { w.actors[0] = null; },
    (w: any) => { w.actors[0].bag.wood = -1; },
    (w: any) => { w.actors[0].bag.stone = 1.5; },
    (w: any) => { w.actors[0].x = null; },
    (w: any) => { w.size = 99; },
    (w: any) => { for (const row of w.board) for (const tile of row) tile.biome = 'water'; },
  ]) {
    const world = createInitialWorld(42, 16);
    mutate(world);
    assert.equal(restoreSavedWorld(JSON.stringify(world)), null);
  }
});

test('corrupt optional collections and feedback are safely normalized', () => {
  const world: any = createInitialWorld(42, 16);
  world.speechHistory = { not: 'an array' };
  world.logs = { not: 'an array' };
  world.actors[0].memory = ['ok', null, 1, 'x'.repeat(200)];
  world.actors[0].lastFeedback = { invalid: true };
  world.lastUserAction = { x: 90, y: 90, label: {}, at: 0 };
  const restored = restoreSavedWorld(JSON.stringify(world), false, NOW)!;
  assert.ok(restored);
  assert.deepEqual(restored.logs, []);
  assert.deepEqual(restored.speechHistory, []);
  assert.deepEqual(restored.actors[0].memory, ['ok', 'x'.repeat(160)]);
  assert.equal(restored.actors[0].lastFeedback, undefined);
  assert.equal(restored.lastUserAction, undefined);
});

test('structured execution records survive saves without importing arbitrary text or invalid records', () => {
  const world = createInitialWorld(42, 16);
  const executedAction = { action: 'gather', x: 1, y: 2, item: 'wood', target: null, woodDelta: 1, stoneDelta: 0 };
  const made = { step: 1, agent: 'Nori', kind: 'take', source: 'model', description: 'gathered wood' };
  const raw = JSON.stringify({ ...world, logs: [
    { id: 1, ...made, executedAction: { ...executedAction, text: 'unexpected text' } },
    { id: 2, ...made, executedAction: { ...executedAction, x: 999 } },
    { id: 3, ...made, source: 'user', executedAction },
  ] });
  const restored = restoreSavedWorld(raw)!;
  assert.ok(restored);
  assert.deepEqual(restored.logs[0].executedAction, executedAction);
  assert.equal(restored.logs[1].executedAction, undefined);
  assert.equal(restored.logs[2].executedAction, undefined);
});
