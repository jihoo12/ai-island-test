import type {
  ActorData,
  BuildTool,
  IslandWorldState,
  MaterialKind,
  ResidentActivity,
  ResidentMood,
  ResidentName,
  SignRecord,
  StructureKind,
  TileBiome,
  TileData,
  VoxelBlockKind,
} from '../types/sandbox';

export const RESIDENT_NAMES: readonly ResidentName[] = ['Nori', 'Mugi', 'Sora'];

export const WORLD_SIZES = [12, 16, 24] as const;

export const MAX_BLOCK_STACK = 6;

export const VOXEL_BLOCK_LABELS: Record<VoxelBlockKind, string> = {
  oak: '참나무 블록',
  cobble: '조약돌 블록',
  moss: '이끼 블록',
  brick: '벽돌 블록',
  glow: '발광석 블록',
};

export const BIOME_LABELS: Record<TileBiome, string> = {
  sand: '모래 해변',
  meadow: '초원',
  forest: '소나무 숲',
  hill: '언덕',
  water: '작은 연못',
};

export const RESIDENT_META: Record<
  ResidentName,
  {
    color: string;
    label: string;
    trait: string;
    preferredStructures: Exclude<StructureKind, ''>[];
  }
> = {
  Nori: {
    color: '#2d7a62',
    label: 'Nori',
    trait: '돌길·모닥불·돌탑을 꾸미고 언덕과 바다 산책을 즐기는 탐험가',
    preferredStructures: ['path', 'campfire', 'cairn', 'lantern'],
  },
  Mugi: {
    color: '#9c4f78',
    label: 'Mugi',
    trait: '벤치·꽃밭·표지판에 오픈월드의 이야기를 기록하는 예술가',
    preferredStructures: ['sign', 'bench', 'flowerbed', 'tree'],
  },
  Sora: {
    color: '#4670a6',
    label: 'Sora',
    trait: '쉼터·우물을 짓고 이웃과 수다 떨기 좋아하는 분위기 메이커',
    preferredStructures: ['shelter', 'well', 'lantern', 'flowerbed'],
  },
};

export const STRUCTURE_COSTS: Record<Exclude<StructureKind, ''>, Exclude<MaterialKind, ''>> = {
  path: 'stone',
  bench: 'wood',
  sign: 'wood',
  campfire: 'wood',
  lantern: 'stone',
  tree: 'wood',
  shelter: 'wood',
  flowerbed: 'wood',
  cairn: 'stone',
  well: 'stone',
};

export const STRUCTURE_LABELS: Record<Exclude<StructureKind, ''>, string> = {
  path: '돌길',
  bench: '벤치',
  sign: '표지판',
  campfire: '모닥불',
  lantern: '랜턴',
  tree: '소나무',
  shelter: '쉼터',
  flowerbed: '꽃밭',
  cairn: '돌탑',
  well: '우물',
};

export const MATERIAL_LABELS: Record<Exclude<MaterialKind, ''>, string> = {
  wood: '나무',
  stone: '돌',
};

export const ACTIVITY_LABELS: Record<ResidentActivity, string> = {
  idle: '여유롭게 둘러보는 중',
  walk: '오픈월드 산책 중',
  sprint: '신나게 달려가는 중',
  gather: '재료 채집 중',
  build: '천천히 짓는 중',
  sit: '벤치에서 휴식 중',
  warm: '모닥불 쬐는 중',
  dance: '신나게 춤추는 중',
  wave: '손 흔들며 인사 중',
  fish: '부두에서 낚시 중',
  admire: '풍경 감상 중',
  chat: '이웃과 대화 중',
};

const MOODS: ResidentMood[] = ['평온', '호기심', '신남', '창작욕', '여유'];

/** Deterministic seeded PRNG (Mulberry32) */
export function createRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise for organic Minecraft-like open-world elevation & biome clusters */
function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const hash = (ix: number, iy: number) => {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };

  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);

  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

function fbm2D(x: number, y: number, seed: number): number {
  const n1 = valueNoise2D(x * 0.24, y * 0.24, seed);
  const n2 = valueNoise2D(x * 0.52 + 13.7, y * 0.52 - 9.3, seed + 7919);
  return n1 * 0.72 + n2 * 0.28;
}

function findTiles(
  board: TileData[][],
  predicate: (tile: TileData, x: number, y: number) => boolean,
): Array<{ x: number; y: number; tile: TileData }> {
  const res: Array<{ x: number; y: number; tile: TileData }> = [];
  for (let y = 0; y < board.length; y++) {
    for (let x = 0; x < board[y].length; x++) {
      if (predicate(board[y][x], x, y)) {
        res.push({ x, y, tile: board[y][x] });
      }
    }
  }
  return res;
}

/** Count how many 8-way neighboring tiles already contain a structure (for organic spacing!) */
function countNeighborStructures(board: TileData[][], x: number, y: number): number {
  let count = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const t = board[y + dy]?.[x + dx];
      if (t && t.structure) count++;
    }
  }
  return count;
}

/**
 * Create a spacious Minecraft-inspired terraced open-world island (12×12, 16×16, or 24×24)
 * featuring sandy shorelines, rolling meadow plains, pine forest groves, terraced rocky hills,
 * a tranquil inland pond, and a cozy starter camp at the heart of the island.
 */
export function createInitialWorld(seed: number, size: number = 16): IslandWorldState {
  const safeSize = size === 12 || size === 16 || size === 24 ? size : 16;
  const rng = createRng(seed);
  const now = Date.now();
  const mid = Math.floor(safeSize / 2);
  const half = (safeSize - 1) / 2;

  // Pick a scenic off-center location for a small tranquil inland pond
  const pondAngle = rng() * Math.PI * 2;
  const pondDist = safeSize * 0.27;
  const pondCx = half + Math.cos(pondAngle) * pondDist;
  const pondCy = half + Math.sin(pondAngle) * pondDist;

  const board: TileData[][] = Array.from({ length: safeSize }, (_, y) =>
    Array.from({ length: safeSize }, (_, x) => {
      const distCenter = Math.hypot(x - half, y - half);
      const edgeDist = Math.min(x, y, safeSize - 1 - x, safeSize - 1 - y);
      const elevNoise = fbm2D(x + 3.1, y + 7.4, seed);
      const forestNoise = fbm2D(x + 41.2, y - 19.8, seed + 313);
      const pondDistTile = Math.hypot(x - pondCx, y - pondCy);

      let elevation = 1;
      let biome: TileBiome = 'meadow';

      // Flat, welcoming starter meadow plaza around center
      if (distCenter < 2.9) {
        elevation = 1;
        biome = 'meadow';
      } else if (edgeDist === 0 || (edgeDist === 1 && elevNoise < 0.48)) {
        // Golden sandy shoreline rim
        elevation = 0;
        biome = 'sand';
      } else if (pondDistTile < (safeSize >= 24 ? 2.1 : 1.55) && edgeDist >= 2) {
        // Shimmering inland pond
        elevation = 0;
        biome = 'water';
      } else if (elevNoise > 0.65 && edgeDist >= 2) {
        // Terraced highland hills
        elevation = 2;
        biome = 'hill';
      } else if (forestNoise > 0.56) {
        elevation = 1;
        biome = 'forest';
      } else if (elevNoise < 0.31 && edgeDist <= 2) {
        elevation = 0;
        biome = 'sand';
      } else {
        elevation = 1;
        biome = 'meadow';
      }

      return {
        item: '',
        structure: '',
        text: '',
        variant: rng(),
        elevation,
        biome,
      };
    }),
  );

  // Place Nori, Mugi, and Sora around the central meadow base camp
  const startPositions: Record<ResidentName, [number, number]> = {
    Nori: [mid - 1, mid - 1],
    Mugi: [mid + 2, mid - 1],
    Sora: [mid, mid + 2],
  };

  const actors: ActorData[] = RESIDENT_NAMES.map((name, idx) => {
    const [x, y] = startPositions[name];
    return {
      name,
      x,
      y,
      prevX: x,
      prevY: y,
      facing: rng() * Math.PI * 2,
      bag: { wood: 2, stone: 2 },
      memory: [],
      mood: MOODS[idx % MOODS.length],
      activity: 'idle',
      activityUntil: now,
      nextDecisionAt: now + 700 + idx * 650,
      lastBuiltAt: now - 4000,
    };
  });

  const occupied = new Set(actors.map((a) => `${Math.round(a.x)},${Math.round(a.y)}`));

  // Cozy central base camp: campfire, bench, lantern, welcome sign, and 2 pebble paths
  const placeStarter = (tx: number, ty: number, structure: Exclude<StructureKind, ''>, text = '') => {
    if (tx < 0 || ty < 0 || tx >= safeSize || ty >= safeSize) return;
    if (occupied.has(`${tx},${ty}`)) return;
    const tile = board[ty][tx];
    tile.biome = 'meadow';
    tile.elevation = 1;
    tile.structure = structure;
    tile.text = text;
    tile.builtAt = now;
  };

  placeStarter(mid, mid, 'campfire');
  placeStarter(mid - 1, mid, 'bench');
  placeStarter(mid + 1, mid, 'lantern');
  placeStarter(mid, mid - 2, 'sign', '넓은 작은 섬에 오신 걸 환영해요');
  placeStarter(mid, mid + 1, 'path');
  placeStarter(mid + 1, mid + 1, 'path');

  // Scatter natural pine trees in forest biomes (keeping generous open clearings!)
  const maxNaturalTrees = Math.round(safeSize * safeSize * 0.065);
  let treeCount = 0;
  for (let y = 1; y < safeSize - 1 && treeCount < maxNaturalTrees; y++) {
    for (let x = 1; x < safeSize - 1 && treeCount < maxNaturalTrees; x++) {
      const tile = board[y][x];
      if (tile.biome !== 'forest' || tile.structure || occupied.has(`${x},${y}`)) continue;
      if (Math.hypot(x - mid, y - mid) < 3.5) continue;
      if (countNeighborStructures(board, x, y) === 0 && rng() < 0.28) {
        tile.structure = 'tree';
        tile.builtAt = now;
        treeCount++;
      }
    }
  }

  // Scatter a few wild flowerbeds in meadows & natural cairns on hills
  for (let y = 1; y < safeSize - 1; y++) {
    for (let x = 1; x < safeSize - 1; x++) {
      const tile = board[y][x];
      if (tile.structure || occupied.has(`${x},${y}`)) continue;
      if (Math.hypot(x - mid, y - mid) < 3.6) continue;
      if (tile.biome === 'meadow' && countNeighborStructures(board, x, y) === 0 && rng() < 0.025) {
        tile.structure = 'flowerbed';
        tile.builtAt = now;
      } else if (tile.biome === 'hill' && countNeighborStructures(board, x, y) === 0 && rng() < 0.045) {
        tile.structure = 'cairn';
        tile.builtAt = now;
      }
    }
  }

  // Scatter natural wood & stone forage piles across the open world
  const walkableCells = findTiles(
    board,
    (t, x, y) => t.biome !== 'water' && !t.structure && !occupied.has(`${x},${y}`),
  );
  for (let i = walkableCells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [walkableCells[i], walkableCells[j]] = [walkableCells[j], walkableCells[i]];
  }
  const itemTarget = Math.min(walkableCells.length, Math.round(safeSize * 1.15));
  for (let i = 0; i < itemTarget; i++) {
    const cell = walkableCells[i];
    cell.tile.item = cell.tile.biome === 'hill' || i % 2 === 1 ? 'stone' : 'wood';
  }

  return {
    seed,
    size: safeSize,
    step: 0,
    board,
    actors,
    lastAiBuildAt: now,
    logs: [
      {
        id: 1,
        step: 0,
        agent: '자유 건축',
        description: `시드 ${seed} (${safeSize}×${safeSize}) 오픈월드 섬이 열렸어요. 초원·소나무 숲·언덕·연못·해변을 자유롭게 탐험해 보세요.`,
        kind: 'user',
        source: 'user',
      },
    ],
    speechHistory: [],
  };
}

export function getPostedSigns(world: IslandWorldState): SignRecord[] {
  const signs: SignRecord[] = [];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const tile = world.board[y][x];
      if (tile.structure === 'sign' && tile.text) {
        signs.push({ x, y, text: tile.text });
      }
    }
  }
  return signs;
}

/** Apply a direct Free-Mode user tool edit on any tile (no resource limit!). */
export function applyUserToolOnTile(
  world: IslandWorldState,
  x: number,
  y: number,
  tool: BuildTool,
  customSignText: string,
): { next: IslandWorldState; changed: boolean; sound: 'build' | 'dismantle' | 'take' | 'none' } {
  if (x < 0 || y < 0 || x >= world.size || y >= world.size || tool === 'inspect') {
    return { next: world, changed: false, sound: 'none' };
  }

  const nextBoard: TileData[][] = world.board.map((row) =>
    row.map((t) => ({ ...t, blocks: t.blocks ? [...t.blocks] : undefined })),
  );
  const tile = nextBoard[y][x];
  // Don't place structures directly underwater (allow building paths or voxel blocks on dry land)
  if (tile.biome === 'water' && tool !== 'erase' && tool !== 'path') {
    return { next: world, changed: false, sound: 'none' };
  }

  const now = Date.now();
  let description = '';
  let label = '';
  let sound: 'build' | 'dismantle' | 'take' | 'none' = 'build';

  if (tool === 'erase') {
    if (tile.blocks && tile.blocks.length > 0) {
      const removed = tile.blocks.pop()!;
      if (tile.blocks.length === 0) tile.blocks = undefined;
      description = `(${x}, ${y})의 맨 위 ${VOXEL_BLOCK_LABELS[removed]}을 철거했어요.`;
      sound = 'dismantle';
    } else if (tile.structure || tile.item) {
      tile.structure = '';
      tile.item = '';
      tile.text = '';
      description = `(${x}, ${y}) 타일을 깨끗이 비웠어요.`;
      sound = 'dismantle';
    } else {
      return { next: world, changed: false, sound: 'none' };
    }
  } else if (
    tool === 'block_oak' ||
    tool === 'block_cobble' ||
    tool === 'block_moss' ||
    tool === 'block_brick' ||
    tool === 'block_glow'
  ) {
    const blockKind = tool.slice(6) as VoxelBlockKind;
    const stack = tile.blocks ? [...tile.blocks] : [];
    if (stack.length >= MAX_BLOCK_STACK) {
      return { next: world, changed: false, sound: 'none' };
    }
    tile.structure = '';
    tile.item = '';
    tile.text = '';
    stack.push(blockKind);
    tile.blocks = stack;
    tile.builtAt = now;
    label = VOXEL_BLOCK_LABELS[blockKind];
    description = `(${x}, ${y})에 ${label}을 쌓았어요 (${stack.length}단).`;
    sound = 'build';
  } else if (tool === 'wood' || tool === 'stone') {
    tile.structure = '';
    tile.blocks = undefined;
    tile.text = '';
    tile.item = tool;
    tile.builtAt = now;
    label = MATERIAL_LABELS[tool];
    description = `(${x}, ${y})에 ${label} 재료를 놓았어요.`;
    sound = 'take';
  } else {
    tile.item = '';
    tile.blocks = undefined;
    tile.structure = tool;
    tile.builtAt = now;
    tile.variant = Math.random();
    label = STRUCTURE_LABELS[tool];
    if (tool === 'sign') {
      const cleaned = customSignText.trim().slice(0, 64) || '작은 섬에 오신 걸 환영해요';
      tile.text = cleaned;
      description = `(${x}, ${y})에 표지판을 세웠어요: "${cleaned}"`;
    } else {
      tile.text = '';
      description = `(${x}, ${y})에 ${label}을 배치했어요.`;
    }
    sound = 'build';
  }

  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    next: {
      ...world,
      board: nextBoard,
      logs: [
        ...world.logs.slice(-140),
        {
          id: nextLogId,
          step: world.step,
          agent: '자유 건축',
          description,
          kind: 'user',
          source: 'user',
        },
      ],
      lastUserAction: label ? { x, y, label, at: now } : world.lastUserAction,
    },
    changed: true,
    sound,
  };
}

export function updateSignText(
  world: IslandWorldState,
  x: number,
  y: number,
  newText: string,
): IslandWorldState {
  const cleaned = newText.trim().slice(0, 64);
  if (!cleaned) return world;
  const nextBoard = world.board.map((row) => row.map((t) => ({ ...t })));
  if (nextBoard[y]?.[x]?.structure !== 'sign') return world;
  nextBoard[y][x].text = cleaned;

  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    board: nextBoard,
    logs: [
      ...world.logs.slice(-140),
      {
        id: nextLogId,
        step: world.step,
        agent: '자유 건축',
        description: `(${x}, ${y}) 표지판 문구를 수정했어요: "${cleaned}"`,
        kind: 'user',
        source: 'user',
      },
    ],
  };
}

export function giftMaterialsToResident(world: IslandWorldState, name: ResidentName): IslandWorldState {
  const nextActors = world.actors.map((a) =>
    a.name === name
      ? {
          ...a,
          bag: { wood: a.bag.wood + 2, stone: a.bag.stone + 2 },
        }
      : a,
  );
  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    actors: nextActors,
    logs: [
      ...world.logs.slice(-140),
      {
        id: nextLogId,
        step: world.step,
        agent: '자유 건축',
        description: `${name}에게 나무 +2, 돌 +2를 건네주었어요.`,
        kind: 'user',
        source: 'user',
      },
    ],
  };
}
