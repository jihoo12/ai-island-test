import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { applyResidentDecision, prepareResidentTurn, resolveResidentChoice } from '../src/ai/residentActions.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';
import type { ActorData, IslandWorldState, ResidentName } from '../src/types/sandbox.ts';

interface ReportedCase {
  case: number;
  resident: ResidentName;
  self: { name: ResidentName; x: number; y: number; bag: ActorData['bag']; memory: string[]; last_feedback?: string };
  peers: Array<{ name: ResidentName; x: number; y: number; bag: ActorData['bag']; activity: ActorData['activity'] }>;
  buildWaitMs: number;
  response: { text: string; memory: string };
}

const fixture = JSON.parse(readFileSync(new URL('./fixtures/qwen-0.6b-rejections.json', import.meta.url), 'utf8')) as {
  seed: number; size: number; cases: ReportedCase[];
};
const NOW = 1_000_000;
const options = { aiBuildPace: 'relaxed' as const, now: NOW };
const copiedInstruction = 'sign requires text (max64).';

/** Reconstruct observed state, not a claim to replay Qwen inference. */
function observedWorld(observation: ReportedCase): IslandWorldState {
  const world = createInitialWorld(fixture.seed, fixture.size);
  world.lastAiBuildAt = 0;
  if (observation.case > 1) {
    world.board[6][7] = { ...world.board[6][7], structure: 'sign', text: copiedInstruction, builtAt: 0 };
  }
  world.actors = world.actors.map((actor) => {
    const isSelf = actor.name === observation.resident;
    const data = isSelf ? observation.self : observation.peers.find((peer) => peer.name === actor.name)!;
    return {
      ...actor, x: data.x, y: data.y, prevX: data.x, prevY: data.y, bag: { ...data.bag },
      memory: isSelf ? [...observation.self.memory] : [],
      lastFeedback: isSelf ? observation.self.last_feedback : undefined,
      // Match the observed remaining cooldown without preserving personal timestamps.
      lastBuiltAt: isSelf && observation.buildWaitMs > 0 ? NOW - 21_000 + observation.buildWaitMs : 0,
    };
  });
  return world;
}

test('all offered choices obey world rules in the 25 reported observation fixtures', async (t) => {
  for (const observation of fixture.cases) {
    await t.test(`reported turn ${observation.case}: ${observation.resident}`, () => {
      const world = observedWorld(observation);
      const before = structuredClone(world);
      const turn = prepareResidentTurn(world, observation.resident, options);
      assert.ok(turn.choices.length > 0);
      assert.ok(turn.choices.length <= 200, `unbounded choice list: ${turn.choices.length}`);
      assert.deepEqual(world, before, 'preparing choices must not act for the model');
      const properties = turn.schema.properties as Record<string, { enum?: string[] }>;
      assert.deepEqual(Object.keys(properties).sort(), ['choice', 'memory', 'text']);
      assert.deepEqual(properties.choice.enum, turn.choices.map((choice) => choice.id));
      for (const choice of turn.choices) {
        const text = '바닷가에 작은 쉼터를 만들고 싶어요.';
        const memory = '주변을 살펴보고 다음 행동을 정하자.';
        const resolved = resolveResidentChoice(JSON.stringify({ choice: choice.id, text, memory }), turn.choices);
        assert.equal(resolved.choiceId, choice.id);
        assert.equal(resolved.decision.text, text);
        assert.equal(resolved.decision.memory, memory);
        const result = applyResidentDecision(world, observation.resident, resolved.decision, options);
        assert.equal(result.accepted, true, `${choice.id}: ${result.description}`);
        assert.deepEqual(world, before, 'validating one option must not consume the next option’s resources');
      }
    });
  }
});

test('reported distant, occupied, water, invalid-item and same-position choices are absent', () => {
  for (const observation of fixture.cases) {
    const turn = prepareResidentTurn(observedWorld(observation), observation.resident, options);
    const ids = turn.choices.map((choice) => choice.id);
    assert.equal(ids.includes(`move:${observation.self.x}:${observation.self.y}`), false);
    assert.equal(ids.some((id) => id.startsWith('build:stone:')), false);
    if (observation.resident === 'Mugi') assert.equal(ids.includes('build:sign:8:6'), false);
    if (observation.resident === 'Sora') {
      assert.equal(ids.includes('build:tree:8:8'), false);
      assert.equal(ids.includes('build:tree:8:10'), false);
      assert.equal(ids.includes('gather:8:10'), false);
    }
    if (observation.resident === 'Nori') assert.equal(ids.includes('move:5:5'), false);
    if (observation.buildWaitMs > 0) {
      assert.equal(turn.choices.some((choice) => ['build', 'place_block', 'remove_block'].includes(choice.action)), false);
    }
  }
});

test('the reported instruction-copy loop is excluded from observations and rejected as new content', () => {
  for (const observation of fixture.cases) {
    const turn = prepareResidentTurn(observedWorld(observation), observation.resident, options);
    assert.equal(JSON.stringify(turn.messages).includes(copiedInstruction), false);
    const sign = turn.choices.find((choice) => choice.action === 'build' && choice.item === 'sign');
    if (sign) {
      assert.throws(() => resolveResidentChoice(JSON.stringify({
        choice: sign.id, text: copiedInstruction, memory: copiedInstruction,
      }), turn.choices));
    }
  }
});
