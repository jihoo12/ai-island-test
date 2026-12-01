import assert from 'node:assert/strict';
import test from 'node:test';
import { applyResidentDecision, buildResidentMessages, parseResidentDecision } from '../src/ai/residentActions.ts';
import { createInitialWorld, giftMaterialsToResident } from '../src/sim/sandboxEngine.ts';
import type { IslandWorldState } from '../src/types/sandbox';
import type { ResidentDecision } from '../src/types/ai';

const NOW = 100_000;
const options = { aiBuildPace: 'relaxed' as const, now: NOW, requestId: 'test-request' };

function fixture(): IslandWorldState {
  const world = createInitialWorld(42, 16);
  world.board = world.board.map((row) => row.map((t) => ({ ...t, biome: 'meadow', structure: '', item: '', text: '', blocks: undefined })));
  world.actors = world.actors.map((a, i) => ({ ...a, x: 5 + i, y: 5, prevX: 5 + i, prevY: 5, lastBuiltAt: 0, memory: [], lastSpeech: undefined }));
  world.lastAiBuildAt = 0;
  return world;
}

function decision(overrides: Partial<ResidentDecision> = {}): ResidentDecision {
  return { action: 'wait', x: null, y: null, item: null, target: null, text: '', memory: '', ...overrides };
}

test('strict JSON parsing rejects fabricated, incomplete and contradictory action arguments', () => {
  assert.deepEqual(parseResidentDecision(JSON.stringify(decision())), decision());
  for (const raw of [
    '```json\n{}\n```', '{}', 'null', '[]',
    JSON.stringify({ ...decision(), imaginary: true }),
    JSON.stringify(decision({ action: 'teleport' as never })),
    JSON.stringify(decision({ action: 'move' })),
    JSON.stringify(decision({ x: 1, y: 1 })),
    JSON.stringify(decision({ action: 'move', x: 1.5, y: 1 })),
    JSON.stringify(decision({ action: 'move', x: 24, y: 1 })),
    JSON.stringify(decision({ action: 'build', x: 1, y: 1, item: 'palace' })),
    JSON.stringify(decision({ action: 'give', item: 'wood', target: '모두' })),
    JSON.stringify(decision({ action: 'say', target: '모두', text: ' ' })),
    JSON.stringify(decision({ action: 'build', item: 'sign', x: 5, y: 6, text: '' })),
    JSON.stringify(decision({ text: 'x'.repeat(121) })),
    JSON.stringify(decision({ memory: 'x'.repeat(161) })),
  ]) assert.throws(() => parseResidentDecision(raw), undefined, raw);
});

test('successful model action is traceable and does not invent speech', () => {
  const world = fixture();
  const before = structuredClone(world);
  const result = applyResidentDecision(world, 'Nori', decision({ action: 'move', x: 4, y: 4, memory: 'Explore the shore next.' }), options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.step, 1);
  assert.equal(result.next.actors[0].x, 4);
  assert.deepEqual(result.next.actors[0].memory, ['Explore the shore next.']);
  assert.equal(result.next.speechHistory.length, 0);
  assert.equal(result.next.logs.at(-1)?.source, 'model');
  assert.equal(result.next.logs.at(-1)?.requestId, options.requestId);
  assert.deepEqual(world, before);
});

test('a move to the current position is rejected without recording progress or speech', () => {
  const world = fixture();
  const before = structuredClone(world);
  const result = applyResidentDecision(world, 'Nori', decision({ action: 'move', x: 5, y: 5, text: 'This must not appear.', memory: 'This must not persist.' }), options);
  assert.equal(result.accepted, false);
  assert.match(result.description, /Already at that destination/);
  assert.equal(result.next, world);
  assert.deepEqual(world, before);
});

test('model speech is exactly its supplied content and no peer reply is fabricated', () => {
  const world = fixture();
  const text = 'Mugi, 같이 바닷가로 갈래?';
  const result = applyResidentDecision(world, 'Nori', decision({ action: 'say', target: 'Mugi', text }), options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.speechHistory.length, 1);
  assert.equal(result.next.speechHistory[0].text, text);
  assert.equal(result.next.speechHistory[0].source, 'model');
  assert.equal(result.next.actors[1].lastSpeech, undefined);
  assert.equal(result.next.actors[0].lastSpeech?.text, text);
  assert.equal(applyResidentDecision(world, 'Nori', decision({ action: 'say', target: 'Nori', text }), options).accepted, false);
});

test('build consumes one actual material only after all constraints pass', () => {
  const world = fixture();
  const build = decision({ action: 'build', x: 5, y: 6, item: 'bench', memory: 'Bench complete.' });
  const result = applyResidentDecision(world, 'Nori', build, options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.board[6][5].structure, 'bench');
  assert.equal(result.next.actors[0].bag.wood, 1);
  assert.equal(result.next.lastAiBuildAt, NOW);
  assert.equal(result.next.actors[0].lastBuiltAt, NOW);
  assert.equal(world.board[6][5].structure, '');
  assert.equal(world.actors[0].bag.wood, 2);
  const second = applyResidentDecision(result.next, 'Nori', decision({ ...build, x: 4 }), { ...options, now: NOW + 100 });
  assert.equal(second.accepted, false);
  assert.equal(second.next, result.next);
});

test('rejected actions preserve every part of the current world, including memory and speech', () => {
  const baseline = decision({ action: 'build', x: 5, y: 6, item: 'bench', text: 'Never display this rejected line.', memory: 'Never remember this rejected plan.' });
  const cases: Array<(world: IslandWorldState) => ResidentDecision> = [
    (w) => { w.actors[0].bag.wood = 0; return baseline; },
    (w) => { w.board[6][5].biome = 'water'; return baseline; },
    (w) => { w.board[6][5].item = 'wood'; return baseline; },
    (w) => { w.board[6][5].structure = 'well'; return baseline; },
    (w) => { w.board[6][5].blocks = ['oak']; return baseline; },
    () => decision({ ...baseline, x: 5, y: 5 }),
    () => decision({ ...baseline, x: 6, y: 5 }),
    () => decision({ ...baseline, x: 12, y: 12 }),
    () => decision({ ...baseline, x: 20, y: 20 }),
  ];
  for (const make of cases) {
    const world = fixture();
    const action = make(world);
    const before = structuredClone(world);
    const result = applyResidentDecision(world, 'Nori', action, options);
    assert.equal(result.accepted, false);
    assert.equal(result.next, world);
    assert.deepEqual(world, before);
  }
});

test('building off, density limits and global/personal cooldowns apply to model commands', () => {
  const build = decision({ action: 'build', x: 5, y: 6, item: 'bench' });
  assert.equal(applyResidentDecision(fixture(), 'Nori', build, { ...options, aiBuildPace: 'off' }).accepted, false);
  const global = fixture(); global.lastAiBuildAt = NOW - 500;
  assert.equal(applyResidentDecision(global, 'Nori', build, options).accepted, false);
  const personal = fixture(); personal.actors[0].lastBuiltAt = NOW - 500;
  assert.equal(applyResidentDecision(personal, 'Nori', build, options).accepted, false);
  const dense = fixture();
  for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) dense.board[y][x].structure = 'path';
  assert.equal(applyResidentDecision(dense, 'Nori', build, options).accepted, false);
});

test('each voxel placement is a separate paid model decision, with stack/world caps', () => {
  const world = fixture();
  world.board[6][5].blocks = Array(5).fill('oak');
  const place = decision({ action: 'place_block', x: 5, y: 6, item: 'glow' });
  const result = applyResidentDecision(world, 'Nori', place, options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.board[6][5].blocks?.length, 6);
  assert.equal(result.next.board[6][5].blocks?.at(-1), 'glow');
  assert.equal(result.next.actors[0].bag.stone, 1);
  assert.equal(applyResidentDecision(result.next, 'Nori', place, { ...options, now: NOW + 30_000 }).accepted, false);
  const full = fixture();
  for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) full.board[y][x].blocks = Array(6).fill('oak');
  assert.equal(applyResidentDecision(full, 'Nori', place, options).accepted, false);
});

test('remove_block returns the correct material and cannot remove absent blocks', () => {
  const world = fixture(); world.board[6][5].blocks = ['oak', 'cobble'];
  const remove = decision({ action: 'remove_block', x: 5, y: 6 });
  const result = applyResidentDecision(world, 'Nori', remove, options);
  assert.equal(result.accepted, true);
  assert.deepEqual(result.next.board[6][5].blocks, ['oak']);
  assert.equal(result.next.actors[0].bag.stone, 3);
  assert.deepEqual(world.board[6][5].blocks, ['oak', 'cobble']);
  assert.equal(applyResidentDecision(fixture(), 'Nori', remove, options).accepted, false);
  assert.equal(applyResidentDecision(world, 'Nori', remove, { ...options, aiBuildPace: 'off' }).accepted, false);
});

test('gather consumes the actual pile and revalidation rejects a pile already taken', () => {
  const world = fixture(); world.board[6][5].item = 'wood';
  const gather = decision({ action: 'gather', x: 5, y: 6 });
  const result = applyResidentDecision(world, 'Nori', gather, options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.actors[0].bag.wood, 3);
  assert.equal(result.next.board[6][5].item, '');
  assert.equal(applyResidentDecision(result.next, 'Nori', gather, options).accepted, false);
});

test('give conserves materials and does not control the recipient or speak for them', () => {
  const world = fixture();
  const give = decision({ action: 'give', item: 'stone', target: 'Mugi' });
  const result = applyResidentDecision(world, 'Nori', give, options);
  assert.equal(result.accepted, true);
  assert.equal(result.next.actors[0].bag.stone, 1);
  assert.equal(result.next.actors[1].bag.stone, 3);
  assert.equal(result.next.actors[1].activity, world.actors[1].activity);
  assert.equal(result.next.speechHistory.length, 0);
  assert.equal(applyResidentDecision(world, 'Nori', decision({ ...give, target: 'Sora' }), options).accepted, false);
  assert.equal(applyResidentDecision(world, 'Nori', decision({ ...give, target: 'Nori' }), options).accepted, false);
  world.actors[0].bag.stone = 0;
  assert.equal(applyResidentDecision(world, 'Nori', give, options).accepted, false);
});

test('rest, dance and wait are model-chosen while fishing requires nearby water', () => {
  for (const action of ['rest', 'dance', 'wait'] as const) assert.equal(applyResidentDecision(fixture(), 'Nori', decision({ action }), options).accepted, true);
  const world = fixture();
  assert.equal(applyResidentDecision(world, 'Nori', decision({ action: 'fish' }), options).accepted, false);
  world.board[6][5].biome = 'water';
  assert.equal(applyResidentDecision(world, 'Nori', decision({ action: 'fish' }), options).accepted, true);
});

test('private resident memories remain isolated, bounded and available to their owner', () => {
  const world = fixture();
  world.actors[0].memory = Array.from({ length: 10 }, (_, i) => `nori-private-${i}`);
  world.actors[1].memory = ['mugi-private-secret'];
  world.actors[1].lastFeedback = 'mugi-private-feedback';
  world.actors[0].lastFeedback = 'nori-feedback';
  const messages = buildResidentMessages(world, 'Nori', { ...options, instruction: 'Build a new idea.' });
  const serialized = JSON.stringify(messages);
  assert.equal(serialized.includes('mugi-private'), false);
  const state = JSON.parse(messages[1].content);
  assert.equal(state.self.memory.length, 8);
  assert.equal(state.self.memory[0], 'nori-private-2');
  assert.equal(state.self.last_feedback, 'nori-feedback');
  assert.equal(state.player_request, 'Build a new idea.');
  assert.ok(state.legal_choices.includes('wait'));
  assert.ok(state.legal_choices.includes('say:Mugi'));
  assert.equal(state.nearby_tiles, undefined);
  const result = applyResidentDecision(world, 'Nori', decision({ memory: 'one new memory' }), options);
  assert.equal(result.next.actors[0].memory?.length, 8);
  assert.equal(result.next.actors[0].memory?.at(-1), 'one new memory');
  assert.deepEqual(result.next.actors[1].memory, ['mugi-private-secret']);
});

test('manual gifts change inventory without synthetic gratitude or dancing', () => {
  const world = fixture();
  const result = giftMaterialsToResident(world, 'Nori');
  assert.equal(result.actors[0].bag.wood, 4);
  assert.equal(result.actors[0].bag.stone, 4);
  assert.equal(result.actors[0].lastSpeech, undefined);
  assert.equal(result.actors[0].activity, world.actors[0].activity);
  assert.equal(result.logs.at(-1)?.source, 'user');
});
