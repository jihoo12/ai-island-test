import type { IslandWorldState, StructureKind, TileBiome } from '../types/sandbox.ts';
import { STRUCTURE_LABELS } from '../sim/sandboxEngine.ts';

const BIOME_LABELS: Record<Exclude<TileBiome, 'water'>, string> = {
  sand: '모래사장', meadow: '초원', forest: '숲', hill: '언덕',
};
const ROWS = ['북', '', '남'] as const;
const COLUMNS = ['서', '', '동'] as const;

export interface TerrainArea {
  /** Compass area name: x grows east, y grows south. */
  area: string;
  /** A dry tile near the middle of the area, usable as a meeting point. */
  center: { x: number; y: number };
  terrain: string[];
  features?: string[];
}

function areaName(row: number, column: number): string {
  return `${ROWS[row]}${COLUMNS[column]}` || '중앙';
}

function band(value: number, size: number): number {
  return Math.min(2, Math.floor((value * 3) / size));
}

/** Area of the island containing a position, in the same compass names as the summary. */
export function areaOf(world: IslandWorldState, x: number, y: number): string {
  return areaName(band(Math.round(y), world.size), band(Math.round(x), world.size));
}

/** Water tiles not connected to the island edge: inland ponds. */
function inlandWater(world: IslandWorldState): Set<string> {
  const { size, board } = world;
  const sea = new Set<string>();
  const stack: Array<[number, number]> = [];
  for (let i = 0; i < size; i++) stack.push([i, 0], [i, size - 1], [0, i], [size - 1, i]);
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const key = `${x},${y}`;
    if (x < 0 || y < 0 || x >= size || y >= size || sea.has(key) || board[y][x].biome !== 'water') continue;
    sea.add(key);
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  const ponds = new Set<string>();
  board.forEach((row, y) => row.forEach((tile, x) => {
    if (tile.biome === 'water' && !sea.has(`${x},${y}`)) ponds.add(`${x},${y}`);
  }));
  return ponds;
}

/**
 * Describe the actual island in nine compass areas so residents talk about
 * places that exist. Read-only: it never proposes or selects an action.
 */
export function summarizeTerrain(world: IslandWorldState): TerrainArea[] {
  const ponds = inlandWater(world);
  const areas: TerrainArea[] = [];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 3; column++) {
      const biomes = new Map<string, number>();
      const structures = new Map<Exclude<StructureKind, ''>, number>();
      const dry: Array<{ x: number; y: number }> = [];
      let pondTiles = 0;
      let blockTiles = 0;
      world.board.forEach((tiles, y) => tiles.forEach((tile, x) => {
        if (band(y, world.size) !== row || band(x, world.size) !== column) return;
        if (tile.biome === 'water') {
          if (ponds.has(`${x},${y}`)) pondTiles++;
          return;
        }
        dry.push({ x, y });
        const label = BIOME_LABELS[tile.biome];
        biomes.set(label, (biomes.get(label) ?? 0) + 1);
        if (tile.structure) structures.set(tile.structure, (structures.get(tile.structure) ?? 0) + 1);
        if (tile.blocks?.length) blockTiles++;
      }));
      // Open sea only: nothing to talk about as a place.
      if (!dry.length) continue;
      const total = dry.length;
      const terrain = [...biomes.entries()]
        .sort((a, b) => b[1] - a[1])
        .filter(([, count], index) => index === 0 || count / total >= 0.2)
        .map(([label]) => label);
      const cx = dry.reduce((sum, t) => sum + t.x, 0) / total;
      const cy = dry.reduce((sum, t) => sum + t.y, 0) / total;
      const center = dry.reduce((best, t) =>
        Math.hypot(t.x - cx, t.y - cy) < Math.hypot(best.x - cx, best.y - cy) ? t : best);
      const features = [
        ...(pondTiles ? ['연못'] : []),
        ...[...structures.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([kind, count]) => (count > 1 ? `${STRUCTURE_LABELS[kind]} ${count}개` : STRUCTURE_LABELS[kind])),
        ...(blockTiles ? [`블록 더미 ${blockTiles}곳`] : []),
      ];
      areas.push({
        area: areaName(row, column), center, terrain,
        ...(features.length ? { features } : {}),
      });
    }
  }
  return areas;
}
