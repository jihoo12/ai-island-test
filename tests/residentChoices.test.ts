import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareCategoryRequest, restrictTurnToCategory } from '../src/ai/actionCategories.ts';
import { applyResidentDecision, prepareResidentTurn, resolveResidentChoice } from '../src/ai/residentActions.ts';
import { createInitialWorld, STRUCTURE_COSTS, VOXEL_BLOCK_LABELS } from '../src/sim/sandboxEngine.ts';
import type { ResidentChoice } from '../src/types/ai';
import type { IslandWorldState, ResidentName } from '../src/types/sandbox';

const NOW = 100_000;
const options = { aiBuildPace: 'relaxed' as const, now: NOW };

function fixture(): IslandWorldState {
  const world = createInitialWorld(42, 16);
  world.board = world.board.map((row) => row.map((tile) => ({ ...tile, biome: 'meadow', structure: '', item: '', text: '', blocks: undefined })));
  world.actors = world.actors.map((actor, i) => ({ ...actor, x: 5 + i * 3, y: 5, prevX: 5 + i * 3, prevY: 5, lastBuiltAt: 0, memory: [], lastSpeech: undefined }));
  world.lastAiBuildAt = 0;
  return world;
}

function ids(world: IslandWorldState, name: ResidentName = 'Nori', overrides: Partial<typeof options> = {}): Set<string> {
  return new Set(prepareResidentTurn(world, name, { ...options, ...overrides }).choices.map((choice) => choice.id));
}

function select(choice: string, choices: readonly ResidentChoice[], text = '', memory = '') {
  return resolveResidentChoice(JSON.stringify({ choice, text, memory }), choices);
}

test('catalog, prompt and enum agree; preparation is deterministic and never changes the world', () => {
  const world = fixture();
  world.board[6][5].item = 'wood';
  world.board[4][4].blocks = ['oak', 'brick'];
  world.board[5][4].biome = 'water';
  const before = structuredClone(world);
  const turn = prepareResidentTurn(world, 'Nori', options);
  const state = JSON.parse(turn.messages[1].content);
  const schema = turn.schema as { properties: { choice: { enum: string[] } }; required: string[]; additionalProperties: boolean };
  assert.deepEqual(turn, prepareResidentTurn(world, 'Nori', options));
  assert.deepEqual(state.legal_choices, turn.choices.map((choice) => choice.id));
  assert.deepEqual(schema.properties.choice.enum, state.legal_choices);
  assert.deepEqual(schema.required, ['choice', 'text', 'memory']);
  assert.equal(schema.additionalProperties, false);
  assert.equal(new Set(state.legal_choices).size, turn.choices.length);
  assert.deepEqual(world, before);
  assert.ok(turn.choices.every((choice) => !Object.hasOwn(choice, 'text') && !Object.hasOwn(choice, 'memory')));
  assert.equal(state.nearby_tiles, undefined);
});

test('all legal adjacent positions and affordable structure/block types remain selectable', () => {
  const world = fixture();
  const offered = ids(world);
  // A small model chooses the design and position; no first-N blueprint subset is used.
  for (let y = 4; y <= 6; y++) {
    for (let x = 4; x <= 6; x++) {
      for (const item of Object.keys(STRUCTURE_COSTS)) assert.equal(offered.has(`build:${item}:${x}:${y}`), x !== 5 || y !== 5, `${item} at ${x},${y}`);
      for (const item of Object.keys(VOXEL_BLOCK_LABELS)) assert.equal(offered.has(`place_block:${item}:${x}:${y}`), x !== 5 || y !== 5, `${item} at ${x},${y}`);
    }
  }
  for (const id of ['move:3:3', 'move:7:7', 'say:Mugi', 'say:Sora', 'say:모두', 'rest', 'dance', 'wait']) assert.ok(offered.has(id), id);
  for (const id of ['move:5:5', 'build:bench:3:3', 'build:bench:8:6', 'give:wood:Mugi', 'say:Nori', 'fish']) assert.equal(offered.has(id), false, id);
});

test('every offered action resolves and executes against the same unchanged snapshot', () => {
  for (const world of [fixture(), createInitialWorld(5, 16), createInitialWorld(79, 24)]) {
    for (const name of ['Nori', 'Mugi', 'Sora'] as const) {
      for (const pace of ['off', 'relaxed', 'active'] as const) {
        const turnOptions = { ...options, aiBuildPace: pace };
        const turn = prepareResidentTurn(world, name, turnOptions);
        const before = structuredClone(world);
        for (const choice of turn.choices) {
          const text = choice.action === 'say' || choice.item === 'sign' ? '바닷가에서 잠시 쉬어 가요.' : '';
          const result = applyResidentDecision(world, name, select(choice.id, turn.choices, text).decision, turnOptions);
          assert.equal(result.accepted, true, `${name} ${pace} ${choice.id}: ${result.description}`);
        }
        assert.deepEqual(world, before);
      }
    }
  }
});

test('catalog respects each material, reach, occupancy and accessible resource piles', () => {
  const world = fixture();
  world.actors[0].bag = { wood: 0, stone: 2 };
  world.actors[1].x = 6;
  world.board[6][5].item = 'wood';
  world.board[6][6].biome = 'water';
  world.board[4][5].structure = 'well';
  world.board[4][4].blocks = ['oak'];
  world.board[5][4].item = 'stone';
  world.board[5][4].structure = 'path';
  world.board[10][12].item = 'stone';
  const offered = ids(world);
  for (const id of ['gather:5:6', 'remove_block:4:4', 'build:path:4:6', 'place_block:cobble:4:6', 'give:stone:Mugi', 'move:12:10', 'fish']) assert.ok(offered.has(id), id);
  for (const id of ['build:bench:4:6', 'place_block:oak:4:6', 'give:wood:Mugi', 'build:bench:6:5', 'move:6:5', 'build:path:5:6', 'gather:4:5', 'gather:12:10', 'move:6:6', 'move:5:4', 'move:4:4']) assert.equal(offered.has(id), false, id);
  assert.ok([...offered].every((id) => !id.startsWith('build:stone:') && !id.startsWith('gather:wood:')));
});

test('construction cooldown, building mode, density and block caps affect offered choices', () => {
  const world = fixture();
  world.board[6][5].blocks = ['oak'];
  const isConstruction = (choice: ResidentChoice) => ['build', 'place_block', 'remove_block'].includes(choice.action);
  assert.equal(prepareResidentTurn(world, 'Nori', { ...options, aiBuildPace: 'off' }).choices.some(isConstruction), false);
  world.lastAiBuildAt = NOW - 1000;
  assert.equal(prepareResidentTurn(world, 'Nori', options).choices.some(isConstruction), false);
  world.lastAiBuildAt = 0;
  world.actors[0].lastBuiltAt = NOW - 1000;
  assert.equal(prepareResidentTurn(world, 'Nori', options).choices.some(isConstruction), false);
  world.actors[0].lastBuiltAt = NOW - 6000;
  assert.ok(prepareResidentTurn(world, 'Nori', { ...options, aiBuildPace: 'active', speed: 4 }).choices.some(isConstruction));

  const dense = fixture();
  for (let y = 0; y < 3; y++) for (let x = 0; x < 16; x++) dense.board[y][x].structure = 'path';
  const denseChoices = ids(dense);
  assert.equal([...denseChoices].some((id) => id.startsWith('build:')), false);
  assert.ok(denseChoices.has('place_block:oak:5:6'));

  const stacked = fixture();
  stacked.board[6][5].blocks = Array(6).fill('oak');
  assert.ok(ids(stacked).has('remove_block:5:6'));
  assert.equal(ids(stacked).has('place_block:oak:5:6'), false);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 16; x++) stacked.board[y][x].blocks = Array(6).fill('oak');
  const fullChoices = ids(stacked);
  assert.equal([...fullChoices].some((id) => id.startsWith('place_block:')), false);
  assert.ok(fullChoices.has('remove_block:5:6'));
  assert.ok(fullChoices.has('build:bench:4:6'));
});

test('distant resource and peer approaches supplement local moves without inventing interactions', () => {
  const world = fixture();
  world.board[12][12].item = 'wood';
  world.actors[1].x = 13; world.actors[1].y = 3;
  const offered = ids(world);
  assert.ok(offered.has('move:12:12'));
  assert.ok(offered.has('move:12:4'));
  assert.equal(offered.has('move:13:3'), false);
  assert.equal(offered.has('gather:12:12'), false);
  assert.equal(offered.has('give:wood:Mugi'), false);
  // Say can address a distant resident, but giving still requires reaching them.
  assert.ok(offered.has('say:Mugi'));
});

test('selection locks arguments to the offered ID and keeps model text and memory byte-for-byte', () => {
  const world = fixture();
  const { choices } = prepareResidentTurn(world, 'Nori', options);
  const text = '  바다를 보는 자리예요. 🌊  ';
  const memory = '  다음에는 꽃을 심어야지.  ';
  const resolved = select('build:sign:5:6', choices, text, memory);
  assert.deepEqual(resolved, {
    choiceId: 'build:sign:5:6',
    decision: { action: 'build', x: 5, y: 6, item: 'sign', target: null, text, memory },
  });
  const result = applyResidentDecision(world, 'Nori', resolved.decision, options);
  assert.equal(result.next.board[6][5].text, text);
  assert.equal(result.next.actors[0].memory?.at(-1), memory);
  assert.equal(result.next.speechHistory.length, 0);
});

test('selection rejects malformed, unknown and injected arguments instead of repairing them', () => {
  const { choices } = prepareResidentTurn(fixture(), 'Nori', options);
  for (const raw of [
    '', '```json\n{}\n```', '{}', 'null', '[]',
    JSON.stringify({ choice: 'wait', text: '' }),
    JSON.stringify({ choice: 'wait', text: '', memory: '', x: 4 }),
    JSON.stringify({ choice: 0, text: '', memory: '' }),
    JSON.stringify({ choice: 'build:bench:12:12', text: '', memory: '' }),
    JSON.stringify({ choice: 'move:5:5', text: '', memory: '' }),
    JSON.stringify({ choice: 'build:stone:5:6', text: '', memory: '' }),
    JSON.stringify({ choice: 'wait', text: null, memory: '' }),
    JSON.stringify({ choice: 'wait', text: '', memory: null }),
    JSON.stringify({ choice: 'wait', text: 'x'.repeat(121), memory: '' }),
    JSON.stringify({ choice: 'wait', text: '', memory: 'x'.repeat(161) }),
  ]) assert.throws(() => resolveResidentChoice(raw, choices), undefined, raw);
  assert.throws(() => select('say:모두', choices, ' '), /non-empty text/);
  assert.throws(() => select('build:sign:5:6', choices), /sign requires text/i);
  assert.throws(() => select('build:sign:5:6', choices, '가'.repeat(65)), /64 characters/);
});

test('a stale selected action is revalidated on the latest world without retargeting', () => {
  const buildWorld = fixture();
  const building = select('build:bench:5:6', prepareResidentTurn(buildWorld, 'Nori', options).choices, '지어 볼까?', '벤치 계획').decision;
  for (const mutate of [
    (world: IslandWorldState) => { world.board[6][5].structure = 'tree'; },
    (world: IslandWorldState) => { world.actors[0].bag.wood = 0; },
    (world: IslandWorldState) => { world.lastAiBuildAt = NOW; },
    (world: IslandWorldState) => { world.actors[0].x = 10; },
  ]) {
    const latest = structuredClone(buildWorld); mutate(latest);
    const before = structuredClone(latest);
    const result = applyResidentDecision(latest, 'Nori', building, options);
    assert.equal(result.accepted, false);
    assert.equal(result.next, latest);
    assert.deepEqual(latest, before);
  }
  const gatherWorld = fixture(); gatherWorld.board[6][5].item = 'wood';
  const gathering = select('gather:5:6', prepareResidentTurn(gatherWorld, 'Nori', options).choices).decision;
  gatherWorld.board[6][5].item = '';
  assert.equal(applyResidentDecision(gatherWorld, 'Nori', gathering, options).accepted, false);
  const giftWorld = fixture(); giftWorld.actors[1].x = 6;
  const giving = select('give:wood:Mugi', prepareResidentTurn(giftWorld, 'Nori', options).choices).decision;
  giftWorld.actors[1].x = 12;
  assert.equal(applyResidentDecision(giftWorld, 'Nori', giving, options).accepted, false);
});

test('known legacy instruction echoes are omitted from prompts without deleting saved evidence', () => {
  const world = fixture();
  const echo = 'sign requires text (max64).';
  world.actors[0].memory = [echo, `다음은 해변으로. ${echo}`];
  world.actors[0].lastFeedback = `Executed build. ${echo}`;
  world.board[6][5].structure = 'sign'; world.board[6][5].text = echo;
  world.speechHistory = [
    { id: 1, conversationId: 1, speaker: 'Nori', listener: '모두', topic: '모델 대화', text: echo, step: 1, source: 'model' },
    { id: 2, conversationId: 2, speaker: 'Mugi', listener: '모두', topic: '모델 대화', text: '바다를 보러 가자.', step: 2, source: 'model' },
  ];
  const before = structuredClone(world);
  const turn = prepareResidentTurn(world, 'Nori', options);
  assert.equal(JSON.stringify(turn.messages).includes(echo), false);
  const state = JSON.parse(turn.messages[1].content);
  assert.deepEqual(state.self.memory, ['다음은 해변으로.']);
  assert.equal(state.landmarks.find((landmark: { structure: string }) => landmark.structure === 'sign').sign, undefined);
  assert.deepEqual(state.recent_speech, [{ speaker: 'Mugi', to: '모두', text: '바다를 보러 가자.' }]);
  assert.deepEqual(world, before);
});

test('pure protocol echoes and menu IDs fail without rewriting the model response', () => {
  const { choices } = prepareResidentTurn(fixture(), 'Nori', options);
  for (const text of ['sign requires text (max64).', 'build requires target=null.', 'say:모두', 'Return ONLY JSON.']) {
    const raw = JSON.stringify({ choice: 'say:모두', text, memory: '' });
    assert.throws(() => resolveResidentChoice(raw, choices), /Protocol text was echoed/);
    assert.equal(JSON.parse(raw).text, text);
  }
  assert.throws(() => select('wait', choices, '', 'sign requires text (max64).'), /Protocol text was echoed/);
  assert.equal(select('say:모두', choices, '표지판에는 바닷가 쉼터라고 적을래.').decision.text, '표지판에는 바닷가 쉼터라고 적을래.');
});

test('player requests remain verbatim even when referring to a legacy echo', () => {
  const instruction = '  표지판에 sign requires text (max64).가 있는데 확인해 줘.  ';
  const turn = prepareResidentTurn(fixture(), 'Nori', { ...options, instruction });
  assert.equal(JSON.parse(turn.messages[1].content).player_request, instruction);
});

test('recent executed actions distinguish moving toward wood from actually acquiring it', () => {
  const original = fixture();
  original.board[6][6].item = 'wood';
  const first = prepareResidentTurn(original, 'Nori', options);
  const planned = select('move:5:6', first.choices, '나무를 주웠어요.', 'I already gathered wood.');
  const move = applyResidentDecision(original, 'Nori', planned.decision, options);
  assert.equal(move.accepted, true);
  const moved = prepareResidentTurn(move.next, 'Nori', options);
  const observed = JSON.parse(moved.messages[1].content);
  assert.deepEqual(observed.self.recent_executed_actions, [
    { step: 1, action: 'move', x: 5, y: 6, bag_delta: { wood: 0, stone: 0 } },
  ]);
  assert.deepEqual(observed.self.memory, ['I already gathered wood.']);
  const gather = applyResidentDecision(move.next, 'Nori', select('gather:6:6', moved.choices).decision, options);
  assert.equal(gather.accepted, true);
  const rejected = applyResidentDecision(gather.next, 'Nori', select('gather:6:6', moved.choices).decision, options);
  assert.equal(rejected.accepted, false);
  const follow = JSON.parse(prepareResidentTurn(rejected.next, 'Nori', options).messages[1].content);
  assert.deepEqual(follow.self.recent_executed_actions[1], {
    step: 2, action: 'gather', x: 6, y: 6, item: 'wood', bag_delta: { wood: 1, stone: 0 },
  });
  assert.equal(follow.self.recent_executed_actions.length, 2);
  const peer = JSON.parse(prepareResidentTurn(rejected.next, 'Mugi', options).messages[1].content);
  assert.deepEqual(peer.self.recent_executed_actions, []);
});

test('execution history is bounded and excludes player logs and old unstructured records', () => {
  let world = fixture();
  const choice = select('wait', prepareResidentTurn(world, 'Nori', options).choices).decision;
  for (let i = 0; i < 5; i++) world = applyResidentDecision(world, 'Nori', choice, options).next;
  world.logs.push({ id: 1000, step: 8, agent: 'Nori', source: 'model', kind: 'take', description: 'historical unstructured record' });
  world.logs.push({ id: 1001, step: 9, agent: 'Nori', source: 'user', kind: 'take', description: 'user record',
    executedAction: { action: 'gather', x: 5, y: 6, item: 'wood', target: null, woodDelta: 1, stoneDelta: 0 } });
  const input = JSON.parse(prepareResidentTurn(world, 'Nori', options).messages[1].content);
  assert.deepEqual(input.self.recent_executed_actions.map((a: { step: number }) => a.step), [3, 4, 5]);
});

test('resource hints separate exact gather IDs from approach moves without changing the menu', () => {
  const world = fixture();
  world.board[5][5].item = 'wood'; // Standing on the pile is legal.
  world.board[6][6].item = 'stone'; // Within 1.5 tiles.
  world.board[5][9].item = 'wood'; // Visible and reachable, but too far to gather.
  world.board[5][8].item = 'stone'; // Another resident occupies the remote destination.
  world.board[4][5].item = 'stone';
  world.board[4][5].blocks = ['oak']; // Not a legal pile.
  const before = structuredClone(world);
  const turn = prepareResidentTurn(world, 'Nori', options);
  const input = JSON.parse(turn.messages[1].content);
  assert.deepEqual(input.gather_now, [
    { x: 5, y: 5, item: 'wood', choice_id: 'gather:5:5' },
    { x: 6, y: 6, item: 'stone', choice_id: 'gather:6:6' },
  ]);
  assert.deepEqual(input.resources_to_approach, [
    { x: 9, y: 5, item: 'wood', choice_id: 'move:9:5' },
  ]);
  assert.ok(!input.legal_choices.includes('gather:9:5'));
  assert.ok(!input.legal_choices.includes('move:8:5'));
  assert.deepEqual(world, before);

  const first = JSON.parse(prepareCategoryRequest(turn, 'Nori').messages[1].content);
  assert.deepEqual(first.gather_now, input.gather_now);
  assert.deepEqual(first.resources_to_approach, input.resources_to_approach);
  const gather = JSON.parse(restrictTurnToCategory(turn, 'gather').messages[1].content);
  assert.deepEqual(gather.gather_now, input.gather_now);
  assert.deepEqual(gather.resources_to_approach, []);
  const move = JSON.parse(restrictTurnToCategory(turn, 'explore').messages[1].content);
  assert.deepEqual(move.gather_now, []);
  assert.deepEqual(move.resources_to_approach, input.resources_to_approach);
});

test('approaching a pile makes it gatherable only on the following decision', () => {
  const world = fixture();
  world.board[5][9].item = 'wood';
  const turn = prepareResidentTurn(world, 'Nori', options);
  const before = JSON.parse(turn.messages[1].content);
  assert.deepEqual(before.gather_now, []);
  const moved = applyResidentDecision(world, 'Nori', select('move:9:5', turn.choices).decision, options);
  assert.ok(moved.accepted);
  assert.equal(moved.next.board[5][9].item, 'wood');
  assert.deepEqual(moved.next.actors[0].bag, world.actors[0].bag);
  const next = JSON.parse(prepareResidentTurn(moved.next, 'Nori', options).messages[1].content);
  assert.deepEqual(next.gather_now, [{ x: 9, y: 5, item: 'wood', choice_id: 'gather:9:5' }]);
  assert.deepEqual(next.resources_to_approach, []);
});
