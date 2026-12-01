import type {
  ActiveConversation,
  ActorData,
  AiBuildPace,
  AutonomyLevel,
  BlockPlanStep,
  BlockProject,
  BuildTool,
  ChatMessage,
  ConversationTurn,
  IslandWorldState,
  LogEntry,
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

const SPONTANEOUS_SIGNS: Record<ResidentName, string[]> = {
  Nori: [
    '언덕 너머 바다가 보이는 길',
    '해 질 녘 모닥불 모임터',
    '소원을 비는 돌탑 언덕',
    '파도 소리가 제일 좋은 자리',
    '부두 끝에서 노을 보기',
  ],
  Mugi: [
    '꽃향기 머무는 작은 산책길',
    '벤치에 앉아 구름 세는 곳',
    '오늘도 각자의 속도로',
    '노리·소라와 함께 만든 마을',
    '연못 위로 불어오는 바람',
  ],
  Sora: [
    '모두의 시원한 우물 터',
    '따뜻한 등불 아래 모여요',
    '함께 춤추고 웃는 광장',
    '언제든 쉬어가는 쉼터',
    '넓은 초원 산책로 입구',
  ],
};

const FREE_MONOLOGUES: Record<ResidentName, string[]> = {
  Nori: [
    '언덕 위에 올라오니까 섬 전체가 한눈에 들어와요!',
    '저쪽 해변에 예쁜 조약돌이 떠밀려 왔을지도 몰라요.',
    '길 따라 천천히 걷기만 해도 기분이 참 좋네요.',
    '모닥불 타닥거리는 소리가 참 포근하네요.',
    '소나무 숲 쪽으로 조금 더 멀리 탐험해 볼까요!',
  ],
  Mugi: [
    '초원이 넓어서 여유롭게 산책할 곳이 정말 많아요.',
    '잠깐 벤치에 앉아서 바닷바람을 느껴야겠어요.',
    '연못 물결이 반짝이는 모습이 꼭 그림 같아요.',
    '새로운 표지판 문구가 떠올랐어요!',
    '갈매기들이 아까부터 우리 섬 위를 빙글빙글 돌고 있네요.',
  ],
  Sora: [
    '다 같이 모닥불 앞에서 춤이라도 출까요? 신나요!',
    '우물에서 시원한 물 한 모금 마시고 싶네요.',
    '넓은 들판이 탁 트여서 숨통이 트이는 기분이에요!',
    '부두에서 낚싯대 드리우고 있으면 시간 가는 줄 모르죠.',
    '누가 새로운 걸 지으면 바로 구경 가야지!',
  ],
};

const PLAYER_REACTIONS: Record<ResidentName, string[]> = {
  Nori: [
    '오! 방금 {item}이 생겼네요! 위치가 딱 좋아요!',
    '와, {item} 직접 놓아주신 건가요? 구경 가야지!',
    '멋진 {item}이에요! 주변 풍경이랑 정말 잘 어울려요.',
  ],
  Mugi: [
    '어머, {item}이 생기니까 이 구역 분위기가 확 살아나요!',
    '{item} 너무 예쁘네요. 잠깐 멈춰서 구경할래요.',
    '금방 {item}이 나타났어요! 한참 바라보고 싶네요.',
  ],
  Sora: [
    '우와! {item} 생겼다! 너무 신나요!',
    '{item} 최고예요! 다 같이 여기로 모여봐요!',
    '센스 넘치는 {item}이네요! 섬이 점점 멋져져요!',
  ],
};

interface ConversationTemplate {
  topic: string;
  followUpBuild?: Exclude<StructureKind, ''>;
  turns: (a: ResidentName, b: ResidentName, c: ResidentName) => ConversationTurn[];
}

const GENERAL_CONVERSATIONS: ConversationTemplate[] = [
  {
    topic: '새 꽃밭 꾸미기',
    followUpBuild: 'flowerbed',
    turns: (a, b, c) => [
      { speaker: a, listener: b, text: `${b}, 저쪽 양지바른 초원에 꽃밭 하나만 소박하게 꾸며볼까?`, emote: 'wave' },
      { speaker: b, listener: a, text: '좋아! 너무 빽빽하지 않게 여유 두고 심으면 예쁘겠어.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '바람 불 때마다 들판에 꽃향기가 퍼질 것 같아.', emote: 'dance' },
      { speaker: a, listener: '모두', text: '응, 탁 트인 자리를 잘 골라서 하나만 만들어 볼게!', emote: 'wave' },
    ],
  },
  {
    topic: '밤바다와 등불',
    followUpBuild: 'lantern',
    turns: (a, b) => [
      { speaker: a, listener: b, text: `${b}, 해 지고 나면 외곽 산책길이 조금 어둡지 않아?`, emote: 'chat' },
      { speaker: b, listener: a, text: '맞아, 길목에 따뜻한 랜턴을 하나만 세워두면 딱 좋겠다!', emote: 'chat' },
      { speaker: a, listener: b, text: '노을 질 때 불 켜지는 거 보면 진짜 아늑하더라.', emote: 'admire' },
      { speaker: b, listener: a, text: '좋았어, 이따가 전망 좋은 길목에 랜턴 하나 놓아둘게.', emote: 'wave' },
    ],
  },
  {
    topic: '부두 낚시 수다',
    turns: (a, b, c) => [
      { speaker: a, listener: b, text: '아까 부두 끝에서 바다 봤어? 물이 바닥까지 훤히 보이더라!', emote: 'wave' },
      { speaker: b, listener: a, text: '진짜? 큰 물고기도 지나가는 거 봤어?', emote: 'chat' },
      { speaker: a, listener: b, text: '은빛 작은 물고기 떼가 반짝이면서 지나갔어!', emote: 'dance' },
      { speaker: c, listener: '모두', text: '우와, 이따가 다 같이 낚싯대 들고 부두로 가자!', emote: 'wave' },
    ],
  },
  {
    topic: '언덕 위 전망',
    followUpBuild: 'cairn',
    turns: (a, b) => [
      { speaker: a, listener: b, text: '아까 높은 언덕에 올라가 봤는데 바람이 정말 시원하더라!', emote: 'admire' },
      { speaker: b, listener: a, text: '오, 거기서 연못이랑 바다까지 다 보이지 않아?', emote: 'chat' },
      { speaker: a, listener: b, text: '응! 거기에 소원 돌탑 하나만 쌓아두면 명소가 될 것 같아.', emote: 'wave' },
      { speaker: b, listener: a, text: '멋진 생각이야! 나중에 산책 겸 같이 올라가 보자.', emote: 'dance' },
    ],
  },
  {
    topic: '소나무 숲 산책',
    turns: (a, b, c) => [
      { speaker: a, listener: '모두', text: '소나무 숲 그늘 아래 걸으니까 솔향기가 은은하게 나더라.', emote: 'admire' },
      { speaker: b, listener: a, text: '맞아, 숲은 최대한 그대로 남겨두고 자연스럽게 지내는 게 좋아.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '동의해! 여백이 있어야 섬이 훨씬 평화롭고 넓어 보이잖아.', emote: 'wave' },
    ],
  },
  {
    topic: '섬의 벤치 휴식',
    followUpBuild: 'bench',
    turns: (a, b) => [
      { speaker: a, listener: b, text: `${b}, 오늘은 좀 천천히 바람 쐬면서 쉬고 싶지 않아?`, emote: 'chat' },
      { speaker: b, listener: a, text: '응, 갈매기 날아가는 거 보면서 벤치에 앉아 있으면 최고지.', emote: 'admire' },
      { speaker: a, listener: b, text: '바다나 연못이 잘 보이는 곳에 벤치 하나 놓아둘까?', emote: 'chat' },
      { speaker: b, listener: a, text: '완벽해! 나도 옆자리 꼭 예약할게.', emote: 'wave' },
    ],
  },
  {
    topic: '모닥불 저녁 모임',
    turns: (a, b, c) => [
      { speaker: a, listener: '모두', text: '이따가 해 넘어가면 중앙 모닥불 앞에 둘러앉을까?', emote: 'wave' },
      { speaker: b, listener: a, text: '좋지! 타닥타닥 불꽃 보면서 오늘 탐험한 얘기 나누자.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '나는 신나는 노래도 흥얼거릴래! 벌써 기대된다.', emote: 'dance' },
    ],
  },
  {
    topic: '오픈월드 산책길',
    followUpBuild: 'path',
    turns: (a, b) => [
      { speaker: a, listener: b, text: '캠프장에서 해변 쪽으로 이어지는 작은 돌길을 조금씩 만들어 볼까?', emote: 'chat' },
      { speaker: b, listener: a, text: '좋은 생각이야! 천천히 한 칸씩 이어 나가면 진짜 마을 길 같겠어.', emote: 'chat' },
      { speaker: a, listener: b, text: '응, 서두르지 말고 산책하면서 하나씩 놓아보자.', emote: 'wave' },
    ],
  },
  {
    topic: '블록 건축 대결',
    turns: (a, b, c) => [
      { speaker: a, listener: '모두', text: '우리 블록 쌓아서 각자 멋진 걸 만들어 볼까? 나는 제대로 된 돌 망루 지을래!', emote: 'wave' },
      { speaker: b, listener: a, text: '오! 그럼 나는 감성 넘치는 전위 예술 블록 조각을 쌓아볼게.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '나는 그냥 하늘 닿을 때까지 1칸 기둥이나 쌓아볼까 봐~ 헤헤!', emote: 'dance' },
      { speaker: a, listener: c, text: '잠깐, 1칸 기둥은 대체 왜 쌓는 거야?!', emote: 'wave' },
    ],
  },
];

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

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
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

function pick<T>(arr: readonly T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function clampGrid(val: number, size: number): number {
  return Math.max(0, Math.min(size - 1, Math.round(val)));
}

function isOnGrid(x: number, y: number, size: number): boolean {
  const rx = Math.round(x);
  const ry = Math.round(y);
  return rx >= 0 && rx < size && ry >= 0 && ry < size && Math.abs(x - rx) < 0.35 && Math.abs(y - ry) < 0.35;
}

function nextIntervalMs(autonomy: AutonomyLevel, rng: () => number): number {
  if (autonomy === 'lively') return 1100 + rng() * 1200;
  if (autonomy === 'calm') return 3000 + rng() * 2600;
  return 1750 + rng() * 1950;
}

function nextChatMessageId(history: ChatMessage[]): number {
  return (history[history.length - 1]?.id ?? 0) + 1;
}

function nextConversationId(world: IslandWorldState): number {
  const fromHistory = world.speechHistory.reduce((m, c) => Math.max(m, c.conversationId), 0);
  const fromActive = world.activeConversation?.id ?? 0;
  return Math.max(fromHistory, fromActive) + 1;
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

/** Check if an open-world tile is walkable & buildable (not inland pond water) */
function isBuildableTile(tile: TileData | undefined): boolean {
  return Boolean(tile && tile.biome !== 'water' && !tile.structure && !tile.item);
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

/** Check whether an AI resident is allowed to build right now (prevents map clogging!). */
function canAiBuildNow(
  world: IslandWorldState,
  actor: ActorData,
  aiBuildPace: AiBuildPace,
  now: number,
  speed: number,
): boolean {
  if (aiBuildPace === 'off') return false;

  const speedDiv = Math.max(1, Math.sqrt(speed));
  const globalCooldown = aiBuildPace === 'active' ? 6000 / speedDiv : 13500 / speedDiv;
  const personalCooldown = aiBuildPace === 'active' ? 10500 / speedDiv : 21000 / speedDiv;

  if (world.lastAiBuildAt && now - world.lastAiBuildAt < globalCooldown) return false;
  if (actor.lastBuiltAt && now - actor.lastBuiltAt < personalCooldown) return false;

  const buildableTotal = findTiles(world.board, (t) => t.biome !== 'water').length;
  const currentStructures = findTiles(world.board, (t) => Boolean(t.structure)).length;
  const maxDensity = aiBuildPace === 'active' ? 0.28 : 0.16;
  if (currentStructures >= Math.floor(buildableTotal * maxDensity)) return false;

  return true;
}

function countTotalVoxelBlocks(board: TileData[][]): number {
  let total = 0;
  for (let y = 0; y < board.length; y++) {
    for (let x = 0; x < board[y].length; x++) {
      total += board[y][x].blocks?.length ?? 0;
    }
  }
  return total;
}

/** Check if a tile can safely accept a voxel block (dry land, no conflicting structure, under stack cap) */
function canPlaceVoxelAt(board: TileData[][], x: number, y: number): boolean {
  const tile = board[y]?.[x];
  if (!tile) return false;
  if (tile.biome === 'water' || tile.structure) return false;
  return (tile.blocks?.length ?? 0) < MAX_BLOCK_STACK;
}

/**
 * Generate a multi-step Minecraft-style voxel block project for an AI resident!
 * Roughly half are genuine architectural attempts (watchtower, cabin wall, stairs, brick gate),
 * and half are hilarious/weird sandbox shenanigans (1x1 sky nerd-pole, chaotic modern art,
 * placing & immediately breaking a block in confusion, random wall in an empty field, or photobombing!).
 */
function createBlockProjectForResident(
  world: IslandWorldState,
  actor: ActorData,
  rng: () => number,
): BlockProject | null {
  const board = world.board;
  const size = world.size;
  const maxWorldBlocks = Math.round(size * size * 0.55);
  if (countTotalVoxelBlocks(board) >= maxWorldBlocks) return null;

  // Find a scenic open anchor spot near the resident with breathing room
  const openSpots = findTiles(board, (t, x, y) => {
    if (x < 2 || y < 2 || x > size - 3 || y > size - 3) return false;
    if (!canPlaceVoxelAt(board, x, y) || (t.blocks?.length ?? 0) > 0) return false;
    return countNeighborStructures(board, x, y) <= 1;
  });
  if (openSpots.length === 0) return null;

  const sortedSpots = [...openSpots].sort(
    (a, b) => Math.hypot(a.x - actor.x, a.y - actor.y) - Math.hypot(b.x - actor.x, b.y - actor.y),
  );
  const anchor = pick(sortedSpots.slice(0, Math.min(8, sortedSpots.length)), rng);
  const ax = anchor.x;
  const ay = anchor.y;

  // Each resident has their own tendency toward serious architecture vs. goofy experiments!
  const weirdChance = actor.name === 'Sora' ? 0.62 : actor.name === 'Mugi' ? 0.52 : 0.42;
  const isWeird = rng() < weirdChance;

  const filterValid = (raw: BlockPlanStep[]): BlockPlanStep[] =>
    raw.filter((s) => s.x >= 1 && s.y >= 1 && s.x < size - 1 && s.y < size - 1 && canPlaceVoxelAt(board, s.x, s.y));

  if (!isWeird) {
    // --- GENUINE ARCHITECTURAL ATTEMPTS ---
    const blueprint = Math.floor(rng() * 4);
    if (blueprint === 0) {
      // Stone watchtower with glowing beacon on top
      const steps = filterValid([
        { x: ax, y: ay, block: 'cobble' },
        { x: ax, y: ay, block: 'cobble' },
        { x: ax, y: ay, block: 'cobble' },
        { x: ax, y: ay, block: 'glow' },
        { x: ax + 1, y: ay, block: 'oak' },
      ]);
      if (steps.length >= 3) {
        return { title: '돌 망루 건축', style: 'architect', steps, completed: 0, total: steps.length };
      }
    } else if (blueprint === 1) {
      // Mini oak & brick cottage corner wall
      const steps = filterValid([
        { x: ax, y: ay, block: 'cobble' },
        { x: ax + 1, y: ay, block: 'oak' },
        { x: ax, y: ay + 1, block: 'oak' },
        { x: ax, y: ay, block: 'oak' },
        { x: ax + 1, y: ay, block: 'oak' },
        { x: ax, y: ay + 1, block: 'glow' },
      ]);
      if (steps.length >= 4) {
        return { title: '오두막 벽체 짓기', style: 'architect', steps, completed: 0, total: steps.length };
      }
    } else if (blueprint === 2) {
      // 3-step staircase lookout
      const steps = filterValid([
        { x: ax, y: ay, block: 'oak' },
        { x: ax + 1, y: ay, block: 'cobble' },
        { x: ax + 1, y: ay, block: 'oak' },
        { x: ax + 2, y: ay, block: 'cobble' },
        { x: ax + 2, y: ay, block: 'cobble' },
        { x: ax + 2, y: ay, block: 'glow' },
      ]);
      if (steps.length >= 4) {
        return { title: '계단식 전망대', style: 'architect', steps, completed: 0, total: steps.length };
      }
    } else {
      // Twin brick archway pillars
      const steps = filterValid([
        { x: ax, y: ay, block: 'brick' },
        { x: ax, y: ay, block: 'brick' },
        { x: ax + 2, y: ay, block: 'brick' },
        { x: ax + 2, y: ay, block: 'brick' },
        { x: ax, y: ay, block: 'glow' },
        { x: ax + 2, y: ay, block: 'glow' },
      ]);
      if (steps.length >= 4) {
        return { title: '벽돌 쌍둥이 기둥', style: 'architect', steps, completed: 0, total: steps.length };
      }
    }
  }

  // --- WEIRD / GOOFY / CHAOTIC SANDBOX EXPERIMENTS ---
  const gimmick = Math.floor(rng() * 4);
  if (gimmick === 0) {
    // Classic Minecraft 1x1 sky nerd-pole!
    const poleMat: VoxelBlockKind = pick(['oak', 'moss', 'brick', 'cobble'], rng);
    const steps = filterValid([
      { x: ax, y: ay, block: poleMat },
      { x: ax, y: ay, block: poleMat },
      { x: ax, y: ay, block: poleMat },
      { x: ax, y: ay, block: poleMat },
      { x: ax, y: ay, block: 'glow' },
    ]);
    if (steps.length >= 3) {
      return { title: '하늘 닿는 1칸 기둥', style: 'weird', steps, completed: 0, total: steps.length };
    }
  } else if (gimmick === 1) {
    // Chaotic mismatched "modern art" zig-zag sculpture
    const steps = filterValid([
      { x: ax, y: ay, block: 'moss' },
      { x: ax, y: ay, block: 'brick' },
      { x: ax + 1, y: ay + 1, block: 'glow' },
      { x: ax - 1, y: ay + 1, block: 'oak' },
      { x: ax - 1, y: ay + 1, block: 'moss' },
    ]);
    if (steps.length >= 3) {
      return { title: '정체불명 현대 조각', style: 'weird', steps, completed: 0, total: steps.length };
    }
  } else if (gimmick === 2) {
    // Indecisive builder: places a block, doubts it, smashes it, tries another!
    const steps = filterValid([
      { x: ax, y: ay, block: 'oak' },
      { x: ax, y: ay, block: 'oak', remove: true },
      { x: ax, y: ay, block: 'brick' },
      { x: ax, y: ay, block: 'brick', remove: true },
      { x: ax, y: ay, block: 'moss' },
      { x: ax, y: ay, block: 'glow' },
    ]);
    if (steps.length >= 3) {
      return { title: '쌓았다 부수기 고민', style: 'weird', steps, completed: 0, total: steps.length };
    }
  } else {
    // Random solitary wall in an empty field ("invisible house")
    const steps = filterValid([
      { x: ax, y: ay, block: 'brick' },
      { x: ax + 1, y: ay, block: 'brick' },
      { x: ax, y: ay, block: 'moss' },
      { x: ax + 1, y: ay, block: 'glow' },
    ]);
    if (steps.length >= 3) {
      return { title: '허허벌판 투명 집 벽', style: 'weird', steps, completed: 0, total: steps.length };
    }
  }

  return null;
}

/** Pick a scenic, well-spaced tile for AI construction so meadows never turn into cluttered walls. */
function pickOrganicBuildSpot(
  board: TileData[][],
  actor: ActorData,
  chosenStruct: Exclude<StructureKind, ''>,
  rng: () => number,
): { x: number; y: number; tile: TileData } | null {
  const candidates = findTiles(board, (t, x, y) => {
    if (!isBuildableTile(t) || (t.blocks?.length ?? 0) > 0) return false;
    const neighbors = countNeighborStructures(board, x, y);
    if (chosenStruct === 'path') {
      // Paths look best connecting near existing structures without forming huge solid blocks
      return neighbors >= 1 && neighbors <= 2;
    }
    if (chosenStruct === 'cairn') {
      return neighbors <= 1;
    }
    // Leave breathing room around buildings!
    return neighbors <= 1;
  });

  if (candidates.length === 0) return null;

  // Prefer tiles within comfortable walking radius of the resident (not across the entire map)
  const sorted = [...candidates].sort((a, b) => {
    const da = Math.hypot(a.x - actor.x, a.y - actor.y);
    const db = Math.hypot(b.x - actor.x, b.y - actor.y);
    // Slight bonus for biome match (cairn on hills, flowerbed on meadow, bench near water/sand)
    const bonusA =
      (chosenStruct === 'cairn' && a.tile.biome === 'hill' ? -3 : 0) +
      (chosenStruct === 'flowerbed' && a.tile.biome === 'meadow' ? -2 : 0) +
      (chosenStruct === 'bench' && a.tile.biome === 'sand' ? -2 : 0);
    const bonusB =
      (chosenStruct === 'cairn' && b.tile.biome === 'hill' ? -3 : 0) +
      (chosenStruct === 'flowerbed' && b.tile.biome === 'meadow' ? -2 : 0) +
      (chosenStruct === 'bench' && b.tile.biome === 'sand' ? -2 : 0);
    return da + bonusA - (db + bonusB);
  });

  const pool = sorted.slice(0, Math.min(6, sorted.length));
  return pick(pool, rng);
}

/** Build a contextual multi-turn AI-to-AI conversation script (either spontaneous or user-topic driven). */
function buildConversationScript(
  world: IslandWorldState,
  participants: ResidentName[],
  rng: () => number,
  customTopic?: string,
): {
  topic: string;
  turns: ConversationTurn[];
  followUpBuild?: Exclude<StructureKind, ''>;
} {
  const [a, b, c = participants[0]] = participants;
  const trimmed = customTopic?.trim();

  if (trimmed) {
    const low = trimmed.toLowerCase();
    if (/바다|낚시|물고기|파도|해변|부두/.test(low)) {
      return {
        topic: trimmed,
        turns: [
          { speaker: a, listener: b, text: `"${trimmed}" 얘기 하니까 당장 바닷가로 달려가고 싶어지네!`, emote: 'wave' },
          { speaker: b, listener: a, text: '오늘 파도가 잔잔해서 부두 끝에서 물고기 구경하기 딱 좋아.', emote: 'chat' },
          { speaker: c, listener: '모두', text: '다 같이 넓은 모래사장도 한 바퀴 걷고 낚시도 해보자!', emote: 'dance' },
          { speaker: a, listener: '모두', text: '좋아, 먼저 도착하는 사람이 제일 멋진 자리 잡기!', emote: 'wave' },
        ],
      };
    }
    if (/건축|짓|아이디어|꾸미|집|마을|정원|꽃/.test(low)) {
      const ideas: Exclude<StructureKind, ''>[] = ['flowerbed', 'lantern', 'well', 'bench', 'cairn', 'shelter'];
      const chosen = pick(ideas, rng);
      const label = STRUCTURE_LABELS[chosen];
      return {
        topic: trimmed,
        followUpBuild: chosen,
        turns: [
          { speaker: a, listener: '모두', text: `"${trimmed}" 주제로 다 같이 아이디어 내볼까?`, emote: 'wave' },
          { speaker: b, listener: a, text: `음, 한적한 자리에 ${label}을 하나만 놓으면 분위기가 확 살 것 같아!`, emote: 'chat' },
          { speaker: c, listener: b, text: `오, ${label}! 주변 여백도 살려서 배치하면 정말 예쁘겠다.`, emote: 'dance' },
          { speaker: a, listener: '모두', text: `좋아, 여유가 될 때 멋진 자리 골라서 ${label}을 만들어 볼게!`, emote: 'wave' },
        ],
      };
    }
    if (/불|모닥불|밤|노을|별|캠핑/.test(low)) {
      return {
        topic: trimmed,
        followUpBuild: 'lantern',
        turns: [
          { speaker: a, listener: b, text: `"${trimmed}" 생각만 해도 벌써 포근한 기분이 드네.`, emote: 'admire' },
          { speaker: b, listener: a, text: '맞아, 불빛 아래서 파도 소리 들으면 시간이 멈춘 것 같아.', emote: 'chat' },
          { speaker: c, listener: '모두', text: '랜턴 불빛도 길목에 하나 밝혀두면 밤풍경이 완벽해질 거야!', emote: 'wave' },
        ],
      };
    }
    if (/기분|오늘|날씨|안녕|놀자|춤|축제/.test(low)) {
      return {
        topic: trimmed,
        turns: [
          { speaker: a, listener: '모두', text: `다들 "${trimmed}" 어때? 나는 오늘 기분이 날아갈 것 같아!`, emote: 'wave' },
          { speaker: b, listener: a, text: '바람이 부드럽고 들판이 넓어서 산책하기 딱이야.', emote: 'chat' },
          { speaker: c, listener: '모두', text: '이 기분 그대로 다 같이 잠깐 춤이라도 출까?', emote: 'dance' },
          { speaker: a, listener: c, text: '콜! 작은 섬에서 제일 신나는 순간을 만들자!', emote: 'dance' },
        ],
      };
    }
    return {
      topic: trimmed,
      turns: [
        { speaker: a, listener: b, text: `${b}, 방금 "${trimmed}"에 대해 생각해 봤어?`, emote: 'wave' },
        { speaker: b, listener: a, text: `오, "${trimmed}"! 우리 오픈월드 섬이랑 묘하게 잘 어울리는 이야기네.`, emote: 'chat' },
        { speaker: c, listener: '모두', text: '나도 끼워줘! 그런 얘기는 모닥불 앞에서 계속 나누면 재밌겠다.', emote: 'chat' },
        { speaker: a, listener: '모두', text: '그래, 우리만의 작은 섬 이야기가 하나 더 늘었네!', emote: 'dance' },
      ],
    };
  }

  // React to ongoing or completed voxel block creations (real architecture vs. goofy shenanigans!)
  const builderWithProject = world.actors.find((act) => act.project);
  if (builderWithProject && builderWithProject.project && rng() < 0.38) {
    const builder = builderWithProject.name;
    const observer = participants.find((p) => p !== builder) ?? a;
    const third = participants.find((p) => p !== builder && p !== observer) ?? c;
    const proj = builderWithProject.project;
    if (proj.style === 'weird') {
      return {
        topic: `${builder}의 엉뚱한 블록 실험`,
        turns: [
          { speaker: observer, listener: builder, text: `${builder}, 저기 쌓고 있는 "${proj.title}"... 대체 정체가 뭐야?!`, emote: 'wave' },
          { speaker: builder, listener: observer, text: '쉿! 이건 평범한 건축이 아니라 영감이 폭발한 예술 작품이라고!', emote: 'dance' },
          { speaker: third, listener: '모두', text: '음... 솔직히 엄청 엉뚱한데 묘하게 웃기고 귀여운데?', emote: 'chat' },
          { speaker: builder, listener: '모두', text: '거봐! 끝까지 지켜봐 줘, 곧 전설이 될 거니까!', emote: 'wave' },
        ],
      };
    }
    return {
      topic: `${builder}의 ${proj.title}`,
      turns: [
        { speaker: observer, listener: builder, text: `오 ${builder}, 블록 하나하나 쌓아서 "${proj.title}" 제대로 만들고 있네!`, emote: 'admire' },
        { speaker: builder, listener: observer, text: '응! 균형 맞춰서 튼튼하게 올려보려고 집중하고 있어.', emote: 'chat' },
        { speaker: third, listener: '모두', text: '완성되면 다 같이 올라가서 구경하자! 기대된다~', emote: 'dance' },
      ],
    };
  }

  const blockTiles = findTiles(world.board, (t) => (t.blocks?.length ?? 0) >= 2);
  if (blockTiles.length > 0 && rng() < 0.28) {
    const tall = blockTiles.sort((t1, t2) => (t2.tile.blocks?.length ?? 0) - (t1.tile.blocks?.length ?? 0))[0];
    const h = tall.tile.blocks?.length ?? 2;
    return {
      topic: `${h}단 블록 건축물 구경`,
      turns: [
        { speaker: a, listener: b, text: `저기 (${tall.x}, ${tall.y})에 쌓인 ${h}단짜리 블록 봤어?`, emote: 'admire' },
        { speaker: b, listener: a, text: h >= 4 ? '봤지! 거의 구름에 닿을 기세로 쌓아 올렸던데?' : '응! 블록을 쌓으니까 진짜 마인크래프트 마을 같아졌어.', emote: 'chat' },
        { speaker: c, listener: '모두', text: '우리도 블록으로 신기한 걸 하나 더 시도해 볼까?', emote: 'dance' },
      ],
    };
  }

  const signs = getPostedSigns(world);
  if (signs.length > 0 && rng() < 0.2) {
    const sign = pick(signs, rng);
    return {
      topic: '섬의 표지판 이야기',
      turns: [
        { speaker: a, listener: b, text: `${b}, 아까 "${sign.text}" 표지판 읽어봤어?`, emote: 'wave' },
        { speaker: b, listener: a, text: '응! 지나가다 보고 마음이 참 따뜻해졌어.', emote: 'admire' },
        { speaker: a, listener: b, text: '이렇게 서로 남긴 문구가 쌓이니까 진짜 우리 마을 같다.', emote: 'chat' },
      ],
    };
  }

  const structures = findTiles(world.board, (t) => Boolean(t.structure));
  if (structures.length >= 4 && rng() < 0.2) {
    const sample = pick(structures, rng);
    const sLabel = STRUCTURE_LABELS[sample.tile.structure as Exclude<StructureKind, ''>];
    return {
      topic: `${sLabel} 구경하기`,
      turns: [
        { speaker: a, listener: b, text: `저기 놓인 ${sLabel} 보니까 섬이 진짜 아늑해지지 않았어?`, emote: 'admire' },
        { speaker: b, listener: a, text: `맞아! 주변 들판이 탁 트여서 ${sLabel}이 더 돋보이는 것 같아.`, emote: 'chat' },
        { speaker: c, listener: '모두', text: '이 여유로운 풍경 그대로 천천히 가꿔 나가자!', emote: 'wave' },
      ],
    };
  }

  const tpl = pick(GENERAL_CONVERSATIONS, rng);
  return {
    topic: tpl.topic,
    followUpBuild: tpl.followUpBuild,
    turns: tpl.turns(a, b, c),
  };
}

/**
 * Start a multi-turn AI-to-AI conversation right away!
 * Participants gather close together on walkable ground, face each other, and take turns speaking.
 */
export function startAiConversation(
  world: IslandWorldState,
  customTopic?: string,
  options?: {
    participants?: ResidentName[];
    now?: number;
    speed?: number;
  },
): IslandWorldState {
  const now = options?.now ?? Date.now();
  const speed = options?.speed ?? 1;
  const rng = createRng(hashSeed(`${world.seed}:conv:${world.step}:${now % 100000}:${customTopic ?? ''}`));

  const pool = [...RESIDENT_NAMES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const participants: ResidentName[] =
    options?.participants && options.participants.length >= 2
      ? options.participants
      : customTopic
        ? pool
        : rng() < 0.55
          ? pool.slice(0, 2)
          : pool;

  const script = buildConversationScript(world, participants, rng, customTopic);
  if (script.turns.length === 0) return world;

  const convId = nextConversationId(world);
  const nextActors: ActorData[] = world.actors.map((a) => ({
    ...a,
    bag: { ...a.bag },
    lastSpeech: a.lastSpeech ? { ...a.lastSpeech } : undefined,
  }));

  // Anchor near the first participant (avoiding pond water)
  const anchor = nextActors.find((a) => a.name === participants[0]) ?? nextActors[0];
  let centerX = Math.max(1, Math.min(world.size - 2, anchor.x));
  let centerY = Math.max(1, Math.min(world.size - 2, anchor.y));
  const anchorTile = world.board[clampGrid(centerY, world.size)]?.[clampGrid(centerX, world.size)];
  if (anchorTile?.biome === 'water') {
    centerX = Math.floor(world.size / 2);
    centerY = Math.floor(world.size / 2);
  }
  const radius = participants.length === 2 ? 0.52 : 0.68;

  participants.forEach((pName, idx) => {
    const actor = nextActors.find((a) => a.name === pName);
    if (!actor) return;
    const angle = (idx / participants.length) * Math.PI * 2 + 0.35;
    const tx = centerX + Math.cos(angle) * radius;
    const ty = centerY + Math.sin(angle) * radius;
    actor.prevX = actor.x;
    actor.prevY = actor.y;
    actor.x = tx;
    actor.y = ty;
    actor.facing = Math.atan2(centerX - tx, centerY - ty);
    actor.activity = 'chat';
    actor.activityUntil = now + 7500;
    actor.nextDecisionAt = now + 8500;
  });

  const [firstTurn, ...restTurns] = script.turns;
  const firstSpeaker = nextActors.find((a) => a.name === firstTurn.speaker);
  if (firstSpeaker) {
    firstSpeaker.lastSpeech = { text: firstTurn.text, to: firstTurn.listener, at: now };
    firstSpeaker.activity = firstTurn.emote ?? 'chat';
    firstSpeaker.activityUntil = now + 2800;
    firstSpeaker.lastAction = `${firstTurn.listener}에게 말함: "${firstTurn.text}"`;
  }

  const nextChatId = nextChatMessageId(world.speechHistory);
  const firstMsg: ChatMessage = {
    id: nextChatId,
    conversationId: convId,
    topic: script.topic,
    speaker: firstTurn.speaker,
    listener: firstTurn.listener,
    text: firstTurn.text,
    step: world.step + 1,
  };

  const turnDelay = Math.max(1000, Math.round(2200 / Math.max(1, speed)));
  const activeConversation: ActiveConversation | undefined =
    restTurns.length > 0
      ? {
          id: convId,
          topic: script.topic,
          participants,
          queue: restTurns,
          nextTurnAt: now + turnDelay,
          followUpBuild: script.followUpBuild,
        }
      : undefined;

  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    step: world.step + 1,
    actors: nextActors,
    activeConversation,
    speechHistory: [...world.speechHistory.slice(-45), firstMsg],
    logs: [
      ...world.logs.slice(-140),
      {
        id: nextLogId,
        step: world.step + 1,
        agent: firstTurn.speaker,
        description: `[${script.topic}] ${firstTurn.listener}에게: "${firstTurn.text}"`,
        kind: 'social',
      },
    ],
  };
}

/** Advance the next queued turn in an ongoing multi-turn AI-to-AI conversation. */
function advanceActiveConversation(
  world: IslandWorldState,
  now: number,
  speed: number,
  aiBuildPace: AiBuildPace,
): IslandWorldState {
  const conv = world.activeConversation;
  if (!conv || conv.queue.length === 0) {
    return { ...world, activeConversation: undefined };
  }

  const [turn, ...remaining] = conv.queue;
  const nextBoard: TileData[][] = world.board.map((row) => row.map((t) => ({ ...t })));
  const nextActors: ActorData[] = world.actors.map((a) => ({
    ...a,
    bag: { ...a.bag },
    lastSpeech: a.lastSpeech ? { ...a.lastSpeech } : undefined,
  }));

  const speaker = nextActors.find((a) => a.name === turn.speaker);
  if (speaker) {
    speaker.lastSpeech = { text: turn.text, to: turn.listener, at: now };
    speaker.activity = turn.emote ?? 'chat';
    speaker.activityUntil = now + 2600;
    speaker.lastAction = `${turn.listener}에게 답함: "${turn.text}"`;

    for (const pName of conv.participants) {
      if (pName === speaker.name) continue;
      const peer = nextActors.find((a) => a.name === pName);
      if (peer) {
        peer.facing = Math.atan2(speaker.x - peer.x, speaker.y - peer.y);
        if (peer.activity !== 'dance') {
          peer.activity = 'chat';
          peer.activityUntil = now + 2500;
        }
      }
    }
    if (turn.listener !== '모두') {
      const targetPeer = nextActors.find((a) => a.name === turn.listener);
      if (targetPeer) {
        speaker.facing = Math.atan2(targetPeer.x - speaker.x, targetPeer.y - speaker.y);
      }
    }
  }

  const nextChatId = nextChatMessageId(world.speechHistory);
  const msg: ChatMessage = {
    id: nextChatId,
    conversationId: conv.id,
    topic: conv.topic,
    speaker: turn.speaker,
    listener: turn.listener,
    text: turn.text,
    step: world.step + 1,
  };

  const nextLogs = [...world.logs.slice(-140)];
  let nextLogId = (nextLogs[nextLogs.length - 1]?.id ?? 0) + 1;
  nextLogs.push({
    id: nextLogId++,
    step: world.step + 1,
    agent: turn.speaker,
    description: `[${conv.topic}] ${turn.listener}에게: "${turn.text}"`,
    kind: 'social',
  });

  let nextActive: ActiveConversation | undefined;
  let nextLastAiBuildAt = world.lastAiBuildAt;

  if (remaining.length > 0) {
    const turnDelay = Math.max(1000, Math.round(2200 / Math.max(1, speed)));
    nextActive = {
      ...conv,
      queue: remaining,
      nextTurnAt: now + turnDelay,
    };
  } else {
    const rng = createRng(hashSeed(`${world.seed}:followup:${conv.id}:${now % 10000}`));
    conv.participants.forEach((pName, i) => {
      const actor = nextActors.find((a) => a.name === pName);
      if (actor) {
        actor.nextDecisionAt = now + 1800 + i * 750;
      }
    });

    // Only follow up with an actual build when AI build pace & cooldown allow it!
    if (conv.followUpBuild && speaker && canAiBuildNow(world, speaker, aiBuildPace, now, speed)) {
      const cost = STRUCTURE_COSTS[conv.followUpBuild];
      const canAfford = aiBuildPace === 'active' || speaker.bag[cost] > 0;
      const spot = canAfford ? pickOrganicBuildSpot(nextBoard, speaker, conv.followUpBuild, rng) : null;
      if (spot) {
        if (aiBuildPace !== 'active' && speaker.bag[cost] > 0) {
          speaker.bag[cost] -= 1;
        }
        const tile = nextBoard[spot.y][spot.x];
        tile.structure = conv.followUpBuild;
        tile.builtAt = now;
        tile.variant = rng();
        const standOffsetX = spot.x > (world.size - 1) / 2 ? -0.45 : 0.45;
        speaker.prevX = speaker.x;
        speaker.prevY = speaker.y;
        speaker.x = spot.x + standOffsetX;
        speaker.y = spot.y;
        speaker.facing = Math.atan2(-standOffsetX, 0);
        speaker.activity = 'build';
        speaker.activityUntil = now + 2600;
        speaker.lastBuiltAt = now;
        nextLastAiBuildAt = now;
        const label = STRUCTURE_LABELS[conv.followUpBuild];
        nextLogs.push({
          id: nextLogId++,
          step: world.step + 1,
          agent: speaker.name,
          description: `대화에서 나눈 대로 (${spot.x}, ${spot.y})에 ${label}을 천천히 지었어요.`,
          kind: 'build',
        });
      }
    }
  }

  return {
    ...world,
    step: world.step + 1,
    board: nextBoard,
    actors: nextActors,
    activeConversation: nextActive,
    lastAiBuildAt: nextLastAiBuildAt,
    speechHistory: [...world.speechHistory.slice(-45), msg],
    logs: nextLogs,
  };
}

/**
 * Advance a single free-willed resident by one rich open-world spontaneous action.
 * Emphasizes exploration across biomes (meadow, forest, hills, pond, sandy shore, pier),
 * multi-turn socializing, resting, gathering, and tasteful, well-paced building.
 */
export function stepResidentAutonomy(
  world: IslandWorldState,
  residentName: ResidentName,
  options: {
    autonomy: AutonomyLevel;
    aiBuildPace: AiBuildPace;
    speed?: number;
    now?: number;
  },
): {
  next: IslandWorldState;
  sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
} {
  const now = options.now ?? Date.now();
  const speed = options.speed ?? 1;
  const actorIndex = world.actors.findIndex((a) => a.name === residentName);
  if (actorIndex === -1) return { next: world, sound: 'none' };

  const rng = createRng(hashSeed(`${world.seed}:${world.step}:${residentName}:${now % 100000}`));
  const nextBoard: TileData[][] = world.board.map((row) =>
    row.map((t) => ({ ...t, blocks: t.blocks ? [...t.blocks] : undefined })),
  );
  const nextActors: ActorData[] = world.actors.map((a) => ({
    ...a,
    bag: { ...a.bag },
    project: a.project ? { ...a.project, steps: [...a.project.steps] } : undefined,
    lastSpeech: a.lastSpeech ? { ...a.lastSpeech } : undefined,
  }));

  const me = nextActors[actorIndex];
  const meta = RESIDENT_META[me.name];
  const size = world.size;
  const mid = (size - 1) / 2;

  if (rng() < 0.26) {
    me.mood = pick(MOODS, rng);
  }

  // Only auto-refill in 'active' build pace; in 'relaxed', residents forage naturally!
  if (options.aiBuildPace === 'active' && me.bag.wood + me.bag.stone < 2 && rng() < 0.35) {
    me.bag.wood += 1;
    me.bag.stone += 1;
  }

  let description = '';
  let logKind: LogEntry['kind'] = 'walk';
  let sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' = 'none';
  let nextLastAiBuildAt = world.lastAiBuildAt;
  const nextSpeech: ChatMessage[] = [...world.speechHistory];
  const nextLogs = [...world.logs.slice(-140)];
  let nextLogId = (nextLogs[nextLogs.length - 1]?.id ?? 0) + 1;

  const pushLog = (agent: ResidentName, text: string, kind: LogEntry['kind']) => {
    nextLogs.push({
      id: nextLogId++,
      step: world.step + 1,
      agent,
      description: text,
      kind,
    });
  };

  const setSpeech = (
    actor: ActorData,
    text: string,
    to: ResidentName | '모두' = '모두',
    topic = '섬의 한마디',
  ) => {
    actor.lastSpeech = { text, to, at: now };
    nextSpeech.push({
      id: nextChatMessageId(nextSpeech),
      conversationId: nextConversationId(world),
      topic,
      speaker: actor.name,
      listener: to,
      text,
      step: world.step + 1,
    });
    if (nextSpeech.length > 46) nextSpeech.shift();
  };

  const moveActorTo = (tx: number, ty: number, sprint = false) => {
    const dx = tx - me.x;
    const dy = ty - me.y;
    if (Math.hypot(dx, dy) > 0.05) {
      me.facing = Math.atan2(dx, dy);
    }
    me.prevX = me.x;
    me.prevY = me.y;
    me.x = tx;
    me.y = ty;
    me.activity = sprint ? 'sprint' : 'walk';
    me.activityUntil = now + (sprint ? 1900 : 2500);
  };

  // --- PRIORITY 1: React enthusiastically if the player just placed something! ---
  const recentBuild = world.lastUserAction;
  const userBuiltRecently = recentBuild && now - recentBuild.at < 9500;
  if (userBuiltRecently && rng() < 0.45) {
    const targetX = Math.max(0, Math.min(size - 1, recentBuild.x + (rng() > 0.5 ? 0.65 : -0.65)));
    const targetY = Math.max(0, Math.min(size - 1, recentBuild.y + (rng() > 0.5 ? 0.65 : -0.65)));
    moveActorTo(targetX, targetY, true);
    me.facing = Math.atan2(recentBuild.x - targetX, recentBuild.y - targetY);
    me.activity = 'admire';
    me.mood = '호기심';
    const line = pick(PLAYER_REACTIONS[me.name], rng).replace('{item}', recentBuild.label);
    setSpeech(me, line, '모두', `${recentBuild.label} 구경`);
    description = `새로 놓인 ${recentBuild.label} 쪽으로 달려가 구경했어요: "${line}"`;
    logKind = 'emote';
    sound = 'say';
    me.lastAction = description;
    me.nextDecisionAt = now + nextIntervalMs(options.autonomy, rng) + 1200;
    pushLog(me.name, description, logKind);

    return {
      next: {
        ...world,
        step: world.step + 1,
        board: nextBoard,
        actors: nextActors,
        logs: nextLogs,
        speechHistory: nextSpeech,
        lastUserAction: undefined,
      },
      sound,
    };
  }

  // --- PRIORITY 2: Continue an ongoing multi-block building project or goofy voxel experiment! ---
  if (me.project && options.aiBuildPace !== 'off') {
    if (me.project.steps.length > 0 && rng() < 0.82) {
      const nextStep = me.project.steps.shift()!;
      const targetTile = nextBoard[nextStep.y]?.[nextStep.x];
      const standOffsetX = nextStep.x > mid ? -0.68 : 0.68;
      moveActorTo(nextStep.x + standOffsetX, nextStep.y, false);
      me.facing = Math.atan2(-standOffsetX, 0);
      me.activity = 'build';
      me.activityUntil = now + 2600;

      if (targetTile && targetTile.biome !== 'water' && !targetTile.structure) {
        const stack = targetTile.blocks ? [...targetTile.blocks] : [];
        if (nextStep.remove && stack.length > 0) {
          const popped = stack.pop()!;
          targetTile.blocks = stack.length > 0 ? stack : undefined;
          description = `[${me.project.title}] (${nextStep.x}, ${nextStep.y})의 ${VOXEL_BLOCK_LABELS[popped]}을 갑자기 부쉈어요!`;
          setSpeech(me, '음... 각도가 1도 틀어진 것 같아서 다시 부쉈어요!', '모두', me.project.title);
          logKind = 'dismantle';
          sound = 'dismantle';
        } else if (stack.length < MAX_BLOCK_STACK) {
          targetTile.item = '';
          stack.push(nextStep.block);
          targetTile.blocks = stack;
          targetTile.builtAt = now;
          me.project.completed += 1;
          const bLabel = VOXEL_BLOCK_LABELS[nextStep.block];
          description = `[${me.project.title}] (${nextStep.x}, ${nextStep.y})에 ${bLabel}을 쌓았어요 (${stack.length}단).`;
          if (me.project.steps.length === 0) {
            const doneLine =
              me.project.style === 'weird'
                ? `짜잔! "${me.project.title}" 완성이에요! 나름 예술이지 않나요?`
                : `후우, "${me.project.title}" 완성했어요! 꽤 그럴듯한데요?`;
            setSpeech(me, doneLine, '모두', me.project.title);
            me.activity = 'dance';
            me.activityUntil = now + 3200;
            me.project = undefined;
            me.lastBuiltAt = now;
            nextLastAiBuildAt = now;
          } else if (rng() < 0.45) {
            const midLine =
              me.project.style === 'weird'
                ? pick(
                    [
                      '이걸 계속 올리면 구름에 닿을 것 같아요...',
                      '무슨 모양이 될지는 저도 아직 몰라요!',
                      '여기에 발광석이나 이끼를 섞으면 전위적이겠죠?',
                    ],
                    rng,
                  )
                : pick(
                    [
                      `${bLabel}을 차곡차곡 올려볼게요!`,
                      '오, 슬슬 건축물 모양이 나오기 시작하네요.',
                      '삐뚤어지지 않게 잘 맞춰서 쌓아야지!',
                    ],
                    rng,
                  );
            setSpeech(me, midLine, '모두', me.project.title);
          }
          logKind = 'build';
          sound = 'build';
        } else {
          me.project = undefined;
          me.lastBuiltAt = now;
          description = '블록이 충분히 높게 쌓여서 작업을 마쳤어요.';
          logKind = 'emote';
        }
      } else {
        me.project = undefined;
        description = '자리가 이미 차 있어서 다른 놀 거리를 찾기로 했어요.';
        logKind = 'walk';
      }

      me.lastAction = description;
      const stepDelay = options.aiBuildPace === 'active' ? 2400 : 4200;
      me.nextDecisionAt = now + stepDelay + rng() * 1600;
      pushLog(me.name, description, logKind);

      return {
        next: {
          ...world,
          step: world.step + 1,
          board: nextBoard,
          actors: nextActors,
          lastAiBuildAt: nextLastAiBuildAt,
          logs: nextLogs,
          speechHistory: nextSpeech,
        },
        sound,
      };
    }
  } else if (me.project && options.aiBuildPace === 'off') {
    me.project = undefined;
  }

  const onGrid = isOnGrid(me.x, me.y, size);
  const gx = clampGrid(me.x, size);
  const gy = clampGrid(me.y, size);
  const currentTile = nextBoard[gy][gx];

  const benches = findTiles(nextBoard, (t) => t.structure === 'bench');
  const campfires = findTiles(nextBoard, (t) => t.structure === 'campfire');
  const items = findTiles(nextBoard, (t) => Boolean(t.item) && t.biome !== 'water');
  const hillTiles = findTiles(nextBoard, (t) => t.biome === 'hill' && !t.structure);
  const pondTiles = findTiles(nextBoard, (t) => t.biome === 'water');
  const walkableTiles = findTiles(nextBoard, (t) => t.biome !== 'water');
  const stackedTiles = findTiles(nextBoard, (t) => (t.blocks?.length ?? 0) > 0);

  const peers = nextActors
    .filter((a) => a.name !== me.name)
    .map((a) => ({ actor: a, dist: Math.hypot(a.x - me.x, a.y - me.y) }))
    .sort((a, b) => a.dist - b.dist);
  const nearestPeer = peers[0];

  const allowedToBuild = canAiBuildNow(world, me, options.aiBuildPace, now, speed);
  const hasAnyMaterial = me.bag.wood > 0 || me.bag.stone > 0;

  type DesireKind =
    | 'roam_open_world'
    | 'explore_hill'
    | 'visit_pond'
    | 'roam_beach'
    | 'visit_pier_fish'
    | 'pickup_item'
    | 'forage_shore'
    | 'start_block_project'
    | 'tinker_random_block'
    | 'build_thoughtful'
    | 'sit_bench'
    | 'warm_campfire'
    | 'chat_neighbor'
    | 'gift_neighbor'
    | 'dance_joy'
    | 'monologue';

  const desires: Array<{ kind: DesireKind; weight: number }> = [
    { kind: 'roam_open_world', weight: 2.5 },
    { kind: 'roam_beach', weight: 1.35 },
    { kind: 'visit_pier_fish', weight: 1.05 },
    { kind: 'dance_joy', weight: me.mood === '신남' ? 1.8 : 0.7 },
    { kind: 'monologue', weight: 0.7 },
  ];

  if (hillTiles.length > 0) {
    desires.push({ kind: 'explore_hill', weight: 1.25 });
  }
  if (pondTiles.length > 0) {
    desires.push({ kind: 'visit_pond', weight: 0.95 });
  }
  if (items.length > 0 && me.bag.wood + me.bag.stone < 5) {
    desires.push({ kind: 'pickup_item', weight: 1.6 });
  }
  if (me.bag.wood + me.bag.stone < 2) {
    desires.push({ kind: 'forage_shore', weight: 1.2 });
  }
  if (allowedToBuild) {
    // Residents love trying Minecraft-style voxel block projects (both serious architecture & weird experiments!)
    const projWeight = options.aiBuildPace === 'active' ? 2.6 : 1.55;
    desires.push({ kind: 'start_block_project', weight: projWeight });
    if (stackedTiles.length > 0) {
      desires.push({ kind: 'tinker_random_block', weight: options.aiBuildPace === 'active' ? 1.0 : 0.65 });
    }
    if (options.aiBuildPace === 'active' || hasAnyMaterial) {
      const paceWeight = options.aiBuildPace === 'active' ? 1.3 : 0.6;
      const moodBoost = me.mood === '창작욕' ? 1.3 : 1.0;
      desires.push({ kind: 'build_thoughtful', weight: paceWeight * moodBoost });
    }
  }
  if (benches.length > 0) {
    desires.push({ kind: 'sit_bench', weight: me.mood === '여유' || me.mood === '평온' ? 1.9 : 1.1 });
  }
  if (campfires.length > 0) {
    desires.push({ kind: 'warm_campfire', weight: 1.5 });
  }
  if (nearestPeer && !world.activeConversation) {
    desires.push({ kind: 'chat_neighbor', weight: nearestPeer.dist < 5.0 ? 3.2 : 1.8 });
    if (me.bag.wood + me.bag.stone >= 3) {
      desires.push({ kind: 'gift_neighbor', weight: 0.7 });
    }
  }

  const totalW = desires.reduce((s, d) => s + d.weight, 0);
  let r = rng() * totalW;
  let chosen: DesireKind = desires[0].kind;
  for (const d of desires) {
    r -= d.weight;
    if (r <= 0) {
      chosen = d.kind;
      break;
    }
  }

  // Launch a real multi-turn AI-to-AI conversation!
  if (chosen === 'chat_neighbor' && nearestPeer && !world.activeConversation) {
    const participants: ResidentName[] =
      rng() < 0.45 ? [me.name, nearestPeer.actor.name, peers[1].actor.name] : [me.name, nearestPeer.actor.name];
    const convWorld = startAiConversation(world, undefined, {
      participants,
      now,
      speed,
    });
    return { next: convWorld, sound: 'say' };
  }

  if (chosen === 'roam_open_world' && walkableTiles.length > 0) {
    // Pick a natural walking step within 2..6 tiles so they smoothly traverse the vast open world
    const nearby = walkableTiles.filter((t) => {
      const d = Math.hypot(t.x - me.x, t.y - me.y);
      return d >= 1.5 && d <= 6.2;
    });
    const dest = pick(nearby.length > 0 ? nearby : walkableTiles, rng);
    const tx = dest.x + (rng() - 0.5) * 0.34;
    const ty = dest.y + (rng() - 0.5) * 0.34;
    const sprint = rng() < 0.25 || me.mood === '신남';
    moveActorTo(tx, ty, sprint);
    description = sprint
      ? `${BIOME_LABELS[dest.tile.biome]} (${dest.x}, ${dest.y}) 쪽으로 신나게 달려갔어요.`
      : `${BIOME_LABELS[dest.tile.biome]} (${dest.x}, ${dest.y}) 부근을 자유롭게 산책했어요.`;
    logKind = 'walk';
    sound = 'walk';
  } else if (chosen === 'explore_hill' && hillTiles.length > 0) {
    const hill = pick(hillTiles, rng);
    moveActorTo(hill.x, hill.y, false);
    me.activity = 'admire';
    me.activityUntil = now + 4200;
    me.facing = Math.atan2(hill.x - mid, hill.y - mid);
    if (rng() < 0.55) {
      setSpeech(me, '언덕 꼭대기에서 내려다보니 섬이 정말 넓고 평화로워요!', '모두', '언덕 전망');
    }
    description = `높은 언덕 (${hill.x}, ${hill.y})에 올라가 탁 트인 섬 풍경을 감상했어요.`;
    logKind = 'emote';
    sound = 'walk';
  } else if (chosen === 'visit_pond' && pondTiles.length > 0) {
    const pond = pick(pondTiles, rng);
    // Stand on an adjacent dry bank tile facing the pond
    const bankCandidates = walkableTiles
      .filter((t) => Math.hypot(t.x - pond.x, t.y - pond.y) <= 1.6)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y));
    const bank = bankCandidates[0] ?? walkableTiles[0];
    moveActorTo(bank.x, bank.y, false);
    me.facing = Math.atan2(pond.x - bank.x, pond.y - bank.y);
    me.activity = 'admire';
    me.activityUntil = now + 4000;
    if (rng() < 0.55) {
      setSpeech(me, '작은 연못에 하늘이 그대로 비쳐서 반짝거려요.', '모두', '연못 구경');
    }
    description = `작은 연못가에 들러 잔잔한 물결을 바라보았어요.`;
    logKind = 'emote';
    sound = 'walk';
  } else if (chosen === 'roam_beach') {
    const sandTiles = findTiles(nextBoard, (t) => t.biome === 'sand' && !t.structure);
    if (sandTiles.length > 0 && rng() < 0.7) {
      const sand = pick(sandTiles, rng);
      moveActorTo(sand.x, sand.y, false);
      me.facing = Math.atan2(sand.x - mid, sand.y - mid);
    } else {
      const angle = rng() * Math.PI * 2;
      const beachRadius = size * 0.5 + 0.85;
      moveActorTo(mid + Math.cos(angle) * beachRadius, mid + Math.sin(angle) * beachRadius, false);
      me.facing = Math.atan2(Math.cos(angle), Math.sin(angle));
    }
    me.activity = 'admire';
    description = '모래사장 해변가로 내려가 파도를 구경했어요.';
    if (rng() < 0.4) {
      setSpeech(me, '모래가 따뜻하고 파도 소리가 가까워요.', '모두', '해변 산책');
    }
    logKind = 'walk';
    sound = 'walk';
  } else if (chosen === 'visit_pier_fish') {
    const pierDist = size * 0.5 + 1.95;
    const pierAngle = Math.PI / 2 - 0.25;
    const tx = mid + Math.cos(pierAngle) * pierDist;
    const ty = mid + Math.sin(pierAngle) * pierDist;
    moveActorTo(tx, ty, false);
    me.facing = pierAngle;
    me.activity = 'fish';
    me.activityUntil = now + 5200;
    const line =
      rng() < 0.6
        ? '부두 끝에서 낚싯대를 드리웠어요. 물고기가 물까요?'
        : '잔잔한 바다 위를 천천히 바라보고 있어요.';
    setSpeech(me, line, '모두', '부두 낚시');
    description = '나무 부두 끝으로 걸어가 바다 낚시를 시작했어요.';
    logKind = 'emote';
    sound = 'walk';
  } else if (chosen === 'pickup_item' && items.length > 0) {
    const sorted = [...items].sort(
      (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y),
    );
    const target = sorted[0];
    moveActorTo(target.x, target.y, Math.hypot(target.x - me.x, target.y - me.y) > 4.0);
    const mat = target.tile.item as Exclude<MaterialKind, ''>;
    me.bag[mat] += 1;
    nextBoard[target.y][target.x].item = '';
    me.activity = 'gather';
    description = `(${target.x}, ${target.y})로 가서 ${MATERIAL_LABELS[mat]}를 주웠어요.`;
    logKind = 'take';
    sound = 'take';
  } else if (chosen === 'forage_shore') {
    const sandTiles = findTiles(nextBoard, (t) => t.biome === 'sand' && !t.structure);
    if (sandTiles.length > 0) {
      const sand = pick(sandTiles, rng);
      moveActorTo(sand.x, sand.y, false);
    } else {
      const angle = rng() * Math.PI * 2;
      const rDist = size * 0.5 + 0.75;
      moveActorTo(mid + Math.cos(angle) * rDist, mid + Math.sin(angle) * rDist, false);
    }
    const found: Exclude<MaterialKind, ''> = rng() > 0.5 ? 'wood' : 'stone';
    me.bag[found] += 1;
    me.activity = 'gather';
    const line =
      found === 'wood' ? '해변에 떠밀려 온 튼튼한 유목을 주웠어요!' : '반질반질한 해변 조약돌을 찾았어요!';
    setSpeech(me, line, '모두', '해변 채집');
    description = `해변에서 ${MATERIAL_LABELS[found]} +1을 채집했어요.`;
    logKind = 'take';
    sound = 'take';
  } else if (chosen === 'start_block_project' && allowedToBuild) {
    const proj = createBlockProjectForResident(world, me, rng);
    if (proj && proj.steps.length > 0) {
      const firstStep = proj.steps.shift()!;
      const tile = nextBoard[firstStep.y][firstStep.x];
      const stack = tile.blocks ? [...tile.blocks] : [];
      tile.item = '';
      stack.push(firstStep.block);
      tile.blocks = stack;
      tile.builtAt = now;
      proj.completed = 1;
      me.project = proj;
      nextLastAiBuildAt = now;

      const standOffsetX = firstStep.x > mid ? -0.68 : 0.68;
      moveActorTo(firstStep.x + standOffsetX, firstStep.y, false);
      me.facing = Math.atan2(-standOffsetX, 0);
      me.activity = 'build';
      me.activityUntil = now + 2600;
      me.mood = proj.style === 'weird' ? '신남' : '창작욕';

      const introLine =
        proj.style === 'weird'
          ? `문득 영감이 떠올랐어요! "${proj.title}" 한번 해볼래요!`
          : `좋아, 여기에 블록으로 "${proj.title}"을 시작해 볼게요!`;
      setSpeech(me, introLine, '모두', proj.title);
      description = `[${proj.title}] (${firstStep.x}, ${firstStep.y})에 첫 ${VOXEL_BLOCK_LABELS[firstStep.block]}을 놓았어요.`;
      logKind = 'build';
      sound = 'build';
    } else {
      me.activity = 'admire';
      description = '블록을 쌓을 만한 멋진 빈터를 찾으며 산책했어요.';
      logKind = 'walk';
    }
  } else if (chosen === 'tinker_random_block' && stackedTiles.length > 0) {
    // Either photobomb an existing block stack with a funny extra block, OR pop a block off to remodel!
    const target = pick(stackedTiles, rng);
    const stack = target.tile.blocks ? [...target.tile.blocks] : [];
    const standOffsetX = target.x > mid ? -0.68 : 0.68;
    moveActorTo(target.x + standOffsetX, target.y, false);
    me.facing = Math.atan2(-standOffsetX, 0);
    me.activity = 'build';
    me.activityUntil = now + 2400;
    me.lastBuiltAt = now;
    nextLastAiBuildAt = now;

    if (stack.length >= 4 || (stack.length > 0 && rng() < 0.42)) {
      const removed = stack.pop()!;
      nextBoard[target.y][target.x].blocks = stack.length > 0 ? stack : undefined;
      setSpeech(me, '여기 블록 하나는 살짝 빼두는 게 더 균형 맞을 것 같아요!', '모두', '블록 장난');
      description = `(${target.x}, ${target.y})의 맨 위 ${VOXEL_BLOCK_LABELS[removed]}을 슬쩍 떼어냈어요.`;
      logKind = 'dismantle';
      sound = 'dismantle';
    } else {
      const sillyBlock: VoxelBlockKind = pick(['moss', 'glow', 'brick', 'oak'], rng);
      stack.push(sillyBlock);
      nextBoard[target.y][target.x].blocks = stack;
      nextBoard[target.y][target.x].builtAt = now;
      setSpeech(me, `남의 블록 위에 ${VOXEL_BLOCK_LABELS[sillyBlock]} 하나만 슬쩍 얹어볼까요~ 헤헤!`, '모두', '블록 장난');
      description = `(${target.x}, ${target.y}) 블록 위에 ${VOXEL_BLOCK_LABELS[sillyBlock]}을 뜬금없이 얹었어요 (${stack.length}단).`;
      logKind = 'build';
      sound = 'build';
    }
  } else if (chosen === 'build_thoughtful' && allowedToBuild) {
    const allStructs: Exclude<StructureKind, ''>[] = [
      'path',
      'bench',
      'sign',
      'campfire',
      'lantern',
      'tree',
      'shelter',
      'flowerbed',
      'cairn',
      'well',
    ];
    const affordable =
      options.aiBuildPace === 'active'
        ? allStructs
        : allStructs.filter((s) => me.bag[STRUCTURE_COSTS[s]] > 0);
    const preferredAffordable = affordable.filter((s) => meta.preferredStructures.includes(s));
    const chosenStruct =
      preferredAffordable.length > 0 && rng() < 0.65
        ? pick(preferredAffordable, rng)
        : pick(affordable.length > 0 ? affordable : allStructs, rng);

    const spot = pickOrganicBuildSpot(nextBoard, me, chosenStruct, rng);
    if (spot) {
      const standOffsetX = spot.x > mid ? -0.45 : 0.45;
      moveActorTo(spot.x + standOffsetX, spot.y, false);
      me.facing = Math.atan2(-standOffsetX, 0);
      me.activity = 'build';
      me.activityUntil = now + 2800;
      me.lastBuiltAt = now;
      nextLastAiBuildAt = now;

      const cost = STRUCTURE_COSTS[chosenStruct];
      if (options.aiBuildPace !== 'active' && me.bag[cost] > 0) {
        me.bag[cost] -= 1;
      }

      const tile = nextBoard[spot.y][spot.x];
      tile.structure = chosenStruct;
      tile.builtAt = now;
      tile.variant = rng();

      if (chosenStruct === 'sign') {
        const signText = pick(SPONTANEOUS_SIGNS[me.name], rng);
        tile.text = signText;
        setSpeech(me, `표지판에 "${signText}"라고 적어두었어요.`, '모두', '표지판 기록');
        description = `(${spot.x}, ${spot.y})에 표지판을 세웠어요: "${signText}"`;
      } else {
        tile.text = '';
        if (rng() < 0.55) {
          setSpeech(me, `여기에 어울리는 ${STRUCTURE_LABELS[chosenStruct]}을 하나 꾸며봤어요.`, '모두', '섬 꾸미기');
        }
        description = `(${spot.x}, ${spot.y})에 ${STRUCTURE_LABELS[chosenStruct]}을 여유롭게 배치했어요.`;
      }
      logKind = 'build';
      sound = 'build';
    } else {
      me.activity = 'admire';
      description = '섬 주변을 둘러보며 여백 있는 풍경을 감상했어요.';
      logKind = 'walk';
    }
  } else if (chosen === 'sit_bench' && benches.length > 0) {
    const bench = pick(benches, rng);
    moveActorTo(bench.x, bench.y, false);
    me.activity = 'sit';
    me.activityUntil = now + 5200;
    me.mood = '여유';
    if (rng() < 0.55) {
      setSpeech(me, '벤치에 앉아 잠시 쉬니까 정말 평온해요.', '모두', '휴식');
    }
    description = `(${bench.x}, ${bench.y}) 벤치에 앉아 여유롭게 휴식을 취했어요.`;
    logKind = 'emote';
    sound = 'walk';
  } else if (chosen === 'warm_campfire' && campfires.length > 0) {
    const fire = pick(campfires, rng);
    const angle = rng() * Math.PI * 2;
    const tx = fire.x + Math.cos(angle) * 0.78;
    const ty = fire.y + Math.sin(angle) * 0.78;
    moveActorTo(tx, ty, false);
    me.facing = Math.atan2(fire.x - tx, fire.y - ty);
    me.activity = 'warm';
    me.activityUntil = now + 4800;
    if (rng() < 0.55) {
      setSpeech(me, '모닥불 불꽃을 보고 있으면 마음이 따뜻해져요.', '모두', '모닥불');
    }
    description = `(${fire.x}, ${fire.y}) 모닥불 앞에 모여 불을 쬐었어요.`;
    logKind = 'emote';
    sound = 'walk';
  } else if (chosen === 'gift_neighbor' && nearestPeer) {
    const peer = nearestPeer.actor;
    const mat: Exclude<MaterialKind, ''> = me.bag.wood >= me.bag.stone ? 'wood' : 'stone';
    if (me.bag[mat] > 0) {
      me.bag[mat] -= 1;
      peer.bag[mat] += 1;
    }
    const angle = Math.atan2(me.y - peer.y, me.x - peer.x);
    const tx = peer.x + Math.cos(angle) * 0.78;
    const ty = peer.y + Math.sin(angle) * 0.78;
    moveActorTo(tx, ty, false);
    me.facing = Math.atan2(peer.x - tx, peer.y - ty);
    peer.facing = Math.atan2(tx - peer.x, ty - peer.y);
    me.activity = 'wave';
    peer.activity = 'dance';
    peer.activityUntil = now + 2600;

    const convId = nextConversationId(world);
    const giftLine = `${peer.name}, ${MATERIAL_LABELS[mat]} 하나 줄게! 필요할 때 써!`;
    const replyLine = `와, 고마워 ${me.name}! 잘 챙겨둘게!`;
    me.lastSpeech = { text: giftLine, to: peer.name, at: now };
    peer.lastSpeech = { text: replyLine, to: me.name, at: now + 200 };
    nextSpeech.push(
      {
        id: nextChatMessageId(nextSpeech),
        conversationId: convId,
        topic: '재료 나누기',
        speaker: me.name,
        listener: peer.name,
        text: giftLine,
        step: world.step + 1,
      },
      {
        id: nextChatMessageId(nextSpeech) + 1,
        conversationId: convId,
        topic: '재료 나누기',
        speaker: peer.name,
        listener: me.name,
        text: replyLine,
        step: world.step + 1,
      },
    );
    while (nextSpeech.length > 46) nextSpeech.shift();
    description = `${peer.name}에게 ${MATERIAL_LABELS[mat]} 1개를 선물했어요.`;
    logKind = 'social';
    sound = 'take';
  } else if (chosen === 'dance_joy') {
    me.activity = 'dance';
    me.activityUntil = now + 3400;
    me.mood = '신남';
    if (rng() < 0.6) {
      setSpeech(me, '기분이 좋아서 저절로 콧노래가 나와요! 랄랄라~', '모두', '콧노래');
    }
    description = '신나는 기분에 제자리에서 빙글 돌며 춤을 췄어요.';
    logKind = 'emote';
    sound = 'say';
  } else {
    if (onGrid && !currentTile.structure && rng() < 0.35) {
      me.facing += (rng() - 0.5) * 1.8;
    }
    const line = pick(FREE_MONOLOGUES[me.name], rng);
    setSpeech(me, line, '모두', '혼잣말');
    me.activity = 'admire';
    me.activityUntil = now + 2800;
    description = `"${line}"`;
    logKind = 'say';
    sound = 'say';
  }

  me.lastAction = description;
  me.nextDecisionAt = now + nextIntervalMs(options.autonomy, rng);
  pushLog(me.name, description, logKind);

  return {
    next: {
      ...world,
      step: world.step + 1,
      board: nextBoard,
      actors: nextActors,
      lastAiBuildAt: nextLastAiBuildAt,
      logs: nextLogs,
      speechHistory: nextSpeech,
    },
    sound,
  };
}

/**
 * Tick ongoing multi-turn AI-to-AI conversations AND all residents whose independent
 * decision timer is ready (true asynchronous AI autonomy!).
 */
export function tickFreeAutonomousWorld(
  world: IslandWorldState,
  options: {
    autonomy: AutonomyLevel;
    aiBuildPace: AiBuildPace;
    speed: number;
    now?: number;
  },
): {
  next: IslandWorldState;
  changed: boolean;
  sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
} {
  const now = options.now ?? Date.now();
  let current = world;
  let changed = false;
  let lastSound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' = 'none';

  if (current.activeConversation && now >= current.activeConversation.nextTurnAt) {
    current = advanceActiveConversation(current, now, options.speed, options.aiBuildPace);
    changed = true;
    lastSound = 'say';
  }

  const busyInChat = new Set<ResidentName>(current.activeConversation?.participants ?? []);
  for (const actor of current.actors) {
    if (busyInChat.has(actor.name)) continue;
    if (now >= actor.nextDecisionAt) {
      const res = stepResidentAutonomy(current, actor.name, {
        autonomy: options.autonomy,
        aiBuildPace: options.aiBuildPace,
        speed: options.speed,
        now,
      });
      const updatedActor = res.next.actors.find((a) => a.name === actor.name);
      if (updatedActor && options.speed > 1 && !res.next.activeConversation?.participants.includes(actor.name)) {
        const delta = updatedActor.nextDecisionAt - now;
        updatedActor.nextDecisionAt = now + Math.max(450, Math.round(delta / options.speed));
      }
      current = res.next;
      changed = true;
      if (res.sound !== 'none') lastSound = res.sound;
      if (current.activeConversation) {
        current.activeConversation.participants.forEach((p) => busyInChat.add(p));
      }
    }
  }

  return { next: current, changed, sound: lastSound };
}

/** Trigger an immediate spontaneous island festival at the central meadow! */
export function triggerGroupFestival(world: IslandWorldState): IslandWorldState {
  const now = Date.now();
  const mid = Math.floor(world.size / 2);
  const lines = [
    '다 같이 캠프장 한가운데 모여 축제를 열어요!',
    '오늘 같은 날엔 신나게 춤춰야죠!',
    '모두 함께라 이 넓은 섬이 정말 좋아요!',
  ];
  const convId = nextConversationId(world);
  let nextChatId = nextChatMessageId(world.speechHistory);
  const newMsgs: ChatMessage[] = [];

  const nextActors = world.actors.map((a, i) => {
    const angle = (i / world.actors.length) * Math.PI * 2 + 0.4;
    const tx = mid + Math.cos(angle) * 1.25;
    const ty = mid + Math.sin(angle) * 1.25;
    const text = lines[i % lines.length];
    newMsgs.push({
      id: nextChatId++,
      conversationId: convId,
      topic: '즉흥 축제',
      speaker: a.name,
      listener: '모두',
      text,
      step: world.step + 1,
    });
    return {
      ...a,
      prevX: a.x,
      prevY: a.y,
      x: tx,
      y: ty,
      facing: Math.atan2(mid - tx, mid - ty),
      mood: '신남' as ResidentMood,
      activity: 'dance' as ResidentActivity,
      activityUntil: now + 4500,
      lastSpeech: { text, to: '모두' as const, at: now },
      lastAction: '모두 모여 작은 섬 축제를 열었어요!',
      nextDecisionAt: now + 3800 + i * 500,
    };
  });

  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    step: world.step + 1,
    actors: nextActors,
    activeConversation: undefined,
    speechHistory: [...world.speechHistory.slice(-43), ...newMsgs],
    logs: [
      ...world.logs.slice(-140),
      {
        id: nextLogId,
        step: world.step + 1,
        agent: '자유 건축',
        description: '세 주민이 섬 중앙 광장에 모여 신나는 즉흥 축제를 열었어요!',
        kind: 'emote',
      },
    ],
  };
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
      },
    ],
  };
}

export function commandResidentSay(
  world: IslandWorldState,
  name: ResidentName,
  text: string,
): IslandWorldState {
  const cleaned = text.trim().slice(0, 64);
  if (!cleaned) return world;
  const now = Date.now();
  const others = RESIDENT_NAMES.filter((n) => n !== name);
  const responder = others[Math.floor(Math.random() * others.length)];
  const replyPool = [
    `오, ${name}! 정말 좋은 말이다!`,
    `맞아 ${name}, 나도 똑같이 생각하고 있었어!`,
    `헤헤, ${name} 덕분에 섬 분위기가 확 좋아지네.`,
    `그렇지! 이따가 그 얘기도 더 나눠보자, ${name}.`,
  ];
  const replyText = replyPool[Math.floor(Math.random() * replyPool.length)];
  const convId = nextConversationId(world);

  const nextActors = world.actors.map((a) =>
    a.name === name
      ? {
          ...a,
          activity: 'wave' as ResidentActivity,
          activityUntil: now + 2600,
          lastSpeech: { text: cleaned, to: '모두' as const, at: now },
          lastAction: `"${cleaned}"`,
        }
      : a,
  );

  const nextChatId = nextChatMessageId(world.speechHistory);
  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    actors: nextActors,
    activeConversation: {
      id: convId,
      topic: `${name}의 한마디`,
      participants: [name, responder],
      queue: [{ speaker: responder, listener: name, text: replyText, emote: 'wave' }],
      nextTurnAt: now + 1800,
    },
    speechHistory: [
      ...world.speechHistory.slice(-45),
      {
        id: nextChatId,
        conversationId: convId,
        topic: `${name}의 한마디`,
        speaker: name,
        listener: '모두',
        text: cleaned,
        step: world.step,
      },
    ],
    logs: [
      ...world.logs.slice(-140),
      {
        id: nextLogId,
        step: world.step,
        agent: name,
        description: `"${cleaned}"`,
        kind: 'say',
      },
    ],
  };
}

export function giftMaterialsToResident(world: IslandWorldState, name: ResidentName): IslandWorldState {
  const now = Date.now();
  const nextActors = world.actors.map((a) =>
    a.name === name
      ? {
          ...a,
          bag: { wood: a.bag.wood + 2, stone: a.bag.stone + 2 },
          mood: '신남' as ResidentMood,
          activity: 'dance' as ResidentActivity,
          activityUntil: now + 2400,
          lastSpeech: { text: '선물 고마워요! 필요할 때 멋지게 써볼게요!', to: '모두' as const, at: now },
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
      },
    ],
  };
}
