import assert from 'node:assert/strict';
import test from 'node:test';
import { areaOf, summarizeTerrain } from '../src/ai/terrainSummary.ts';
import { prepareResidentTurn } from '../src/ai/residentActions.ts';
import { createInitialWorld } from '../src/sim/sandboxEngine.ts';
import type { IslandWorldState } from '../src/types/sandbox.ts';

function flatIsland(): IslandWorldState {
  const world = createInitialWorld(42, 12);
  world.board = world.board.map((row, y) => row.map((tile, x) => ({
    ...tile, item: '', structure: '', text: '', blocks: undefined,
    biome: x === 0 || y === 0 || x === 11 || y === 11 ? 'water' : x < 4 ? 'forest' : 'meadow',
  })));
  return world;
}

test('areas follow compass bands with x east and y south', () => {
  const world = flatIsland();
  assert.equal(areaOf(world, 1, 1), '북서');
  assert.equal(areaOf(world, 6, 6), '중앙');
  assert.equal(areaOf(world, 10, 10), '남동');
  assert.equal(areaOf(world, 6, 10), '남');
});

test('summary reports real terrain, structures and inland ponds but not the open sea', () => {
  const world = flatIsland();
  world.board[6][6] = { ...world.board[6][6], structure: 'campfire' };
  world.board[5][6] = { ...world.board[5][6], biome: 'water' };
  const areas = summarizeTerrain(world);
  const west = areas.find((a) => a.area === '서')!;
  assert.deepEqual(west.terrain, ['숲']);
  assert.equal(west.features, undefined);
  const center = areas.find((a) => a.area === '중앙')!;
  assert.deepEqual(center.terrain, ['초원']);
  assert.deepEqual(center.features, ['연못', '모닥불']);
  assert.notEqual(world.board[center.center.y][center.center.x].biome, 'water');
});

test('both turn types carry the terrain summary and the resident area', () => {
  const world = createInitialWorld(42, 16);
  const options = { aiBuildPace: 'relaxed' as const };
  const ordinary = JSON.parse(prepareResidentTurn(world, 'Nori', options).messages[1].content);
  const talk = JSON.parse(prepareResidentTurn(world, 'Nori', { ...options, conversation: { id: 1, topic: '축제' } }).messages[1].content);
  assert.equal(ordinary.island_areas.length, 9);
  assert.deepEqual(talk.island_areas, ordinary.island_areas);
  assert.equal(talk.you.area, ordinary.self.area);
});
