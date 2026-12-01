import type {
  ActorData,
  BuildTool,
  IslandWorldState,
  LogEntry,
  MaterialKind,
  ResidentName,
  SignRecord,
  StructureKind,
  TileData,
} from '../types/sandbox';

export const RESIDENT_NAMES: readonly ResidentName[] = ['Nori', 'Mugi', 'Sora'];

export const RESIDENT_META: Record<
  ResidentName,
  {
    color: string;
    label: string;
    trait: string;
    preferredStructures: StructureKind[];
  }
> = {
  Nori: {
    color: '#2d7a62',
    label: 'Nori',
    trait: '돌길과 모닥불을 즐겨 놓는 길잡이',
    preferredStructures: ['path', 'campfire', 'lantern'],
  },
  Mugi: {
    color: '#9c4f78',
    label: 'Mugi',
    trait: '벤치와 표지판에 짧은 글을 남기는 기록가',
    preferredStructures: ['sign', 'bench', 'tree'],
  },
  Sora: {
    color: '#4670a6',
    label: 'Sora',
    trait: '재료를 모으고 쉼터와 이웃을 챙기는 수다쟁이',
    preferredStructures: ['bench', 'shelter', 'lantern'],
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
};

export const STRUCTURE_LABELS: Record<Exclude<StructureKind, ''>, string> = {
  path: '돌길',
  bench: '벤치',
  sign: '표지판',
  campfire: '모닥불',
  lantern: '랜턴',
  tree: '소나무',
  shelter: '쉼터',
};

export const MATERIAL_LABELS: Record<Exclude<MaterialKind, ''>, string> = {
  wood: '나무',
  stone: '돌',
};

const SIGN_PHRASES: Record<ResidentName, string[]> = {
  Nori: [
    '바닷바람 좋은 길',
    '조약돌 산책로 시작',
    '해 질 녘 모닥불 자리',
    '북쪽 언덕 전망대',
    '발걸음 조심, 평온한 섬',
    '별 보기 좋은 공터',
  ],
  Mugi: [
    '잠시 쉬어가는 벤치 옆',
    '파도 소리가 잘 들리는 곳',
    '오늘도 조용한 작은 섬',
    '노리와 소라에게 안부를',
    '소나무 그늘 아래 쉼표',
    '느리게 걸어도 괜찮아요',
  ],
  Sora: [
    '나무와 돌 나눔 터',
    '다 같이 모이는 광장',
    '바다 건너 수평선',
    '따뜻한 등불 켜두었어요',
    '비 오는 날 쉼터 방향',
    '오늘 하늘이 참 맑다',
  ],
};

const SPEECH_LINES: Record<ResidentName, string[]> = {
  Nori: [
    '여기에 돌길을 이어두면 걷기 편하겠어요.',
    '바다 냄새가 유난히 상쾌한 날이에요.',
    '저녁에는 모닥불 주변에 모여볼까요?',
    '돌이 꽤 반듯해서 바닥에 깔기 좋네요.',
    '섬 한 바퀴 도는 산책로가 생기고 있어요.',
    '파도가 잔잔해서 마음이 놓여요.',
  ],
  Mugi: [
    '이 자리에 표지판 하나 세워두면 기억에 남겠어요.',
    '벤치에 앉아 구름 가는 걸 보고 싶네요.',
    '다들 각자 좋아하는 걸 만들고 있어서 보기 좋아요.',
    '짧은 문장 하나 남겨둘까요?',
    '나무 결이 참 부드럽네요.',
    '조용히 바람 소리만 들어도 충분해요.',
  ],
  Sora: [
    '나무가 모이면 아늑한 쉼터를 지어볼게요!',
    '노리, 무기, 오늘 섬 분위기 너무 좋지 않아요?',
    '랜턴 불빛이 켜지면 밤에도 예쁘겠어요.',
    '저쪽 해변에 재료가 더 있을 것 같아요.',
    '마감도 점수도 없으니 천천히 즐겨요.',
    '모두가 쉬어갈 수 있는 마을이 되어가네요.',
  ],
};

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

function hashStringSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createInitialWorld(seed: number, size: number = 5): IslandWorldState {
  const safeSize = size === 7 ? 7 : 5;
  const rng = createRng(seed);

  const board: TileData[][] = Array.from({ length: safeSize }, () =>
    Array.from({ length: safeSize }, () => ({
      item: '',
      structure: '',
      text: '',
      variant: rng(),
    })),
  );

  const mid = Math.floor(safeSize / 2);
  const startPositions: Record<ResidentName, [number, number]> =
    safeSize === 5
      ? { Nori: [1, 1], Mugi: [3, 1], Sora: [2, 3] }
      : { Nori: [1, 2], Mugi: [5, 2], Sora: [mid, 5] };

  const actors: ActorData[] = RESIDENT_NAMES.map((name) => {
    const [x, y] = startPositions[name];
    return {
      name,
      x,
      y,
      prevX: x,
      prevY: y,
      facing: rng() * Math.PI * 2,
      bag: { wood: 2, stone: 2 },
    };
  });

  // Place a welcoming starter campfire & sign or keep classic feel + rich starter materials
  const occupied = new Set(actors.map((a) => `${a.x},${a.y}`));
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < safeSize; y++) {
    for (let x = 0; x < safeSize; x++) {
      if (!occupied.has(`${x},${y}`)) {
        cells.push([x, y]);
      }
    }
  }

  // Fisher-Yates shuffle with deterministic RNG
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  // Seed initial wood & stone piles (same ratio as sandbox.py: 10 items for 5x5, 16 for 7x7)
  const itemCount = safeSize === 5 ? 10 : 16;
  for (let i = 0; i < Math.min(itemCount, cells.length); i++) {
    const [x, y] = cells[i];
    board[y][x].item = i % 2 === 0 ? 'wood' : 'stone';
  }

  // Place 1 starter cobblestone & 1 lantern on the center/edge so the 3D scene has immediate craft richness
  const centerTile = board[mid][mid];
  if (!occupied.has(`${mid},${mid}`) && !centerTile.item) {
    centerTile.structure = 'campfire';
    centerTile.builtAt = Date.now();
  }

  return {
    seed,
    size: safeSize,
    step: 0,
    round: 1,
    board,
    actors,
    logs: [
      {
        id: 1,
        step: 0,
        round: 1,
        agent: '자유 건축',
        description: `시드 ${seed} (${safeSize}×${safeSize}) 작은 섬이 열렸어요. 주민들을 관찰하거나 타일을 클릭해 자유롭게 꾸며보세요.`,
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

interface CandidateMove {
  kind: 'walk' | 'take' | 'drop' | 'build' | 'dismantle' | 'say' | 'wait';
  detail?: unknown;
  weight: number;
  label: string;
}

/** Advance the autonomous island simulation by 1 resident action (faithful to sandbox.py rules). */
export function stepAutonomousWorld(world: IslandWorldState): {
  next: IslandWorldState;
  sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
} {
  const actorIndex = world.step % RESIDENT_NAMES.length;
  const actor = world.actors[actorIndex];
  const rng = createRng(hashStringSeed(`${world.seed}:${world.step}:${actor.name}`));
  const meta = RESIDENT_META[actor.name];

  // Deep-enough immutable clone
  const nextBoard: TileData[][] = world.board.map((row) => row.map((t) => ({ ...t })));
  const nextActors: ActorData[] = world.actors.map((a) => ({
    ...a,
    bag: { ...a.bag },
    lastSpeech: a.lastSpeech ? { ...a.lastSpeech } : undefined,
  }));
  const currentActor = nextActors[actorIndex];
  const tile = nextBoard[currentActor.y][currentActor.x];

  const moves: CandidateMove[] = [];

  // 1. Walk directions (4-connected inside grid)
  const dirs: Array<[string, number, number]> = [
    ['북쪽', 0, -1],
    ['동쪽', 1, 0],
    ['남쪽', 0, 1],
    ['서쪽', -1, 0],
  ];
  for (const [dirLabel, dx, dy] of dirs) {
    const nx = currentActor.x + dx;
    const ny = currentActor.y + dy;
    if (nx >= 0 && nx < world.size && ny >= 0 && ny < world.size) {
      const targetTile = nextBoard[ny][nx];
      let w = 2.6;
      // Slightly prefer tiles with items if bag is low, or empty tiles if ready to build
      if (targetTile.item && currentActor.bag.wood + currentActor.bag.stone < 4) w += 1.4;
      if (!targetTile.structure && !targetTile.item && currentActor.bag.wood + currentActor.bag.stone >= 2) {
        w += 0.7;
      }
      // Avoid immediately backtracking
      if (nx === currentActor.prevX && ny === currentActor.prevY) w *= 0.45;
      moves.push({ kind: 'walk', detail: [nx, ny, dirLabel], weight: w, label: `${dirLabel}으로 걸어감` });
    }
  }

  // 2. Take material on current tile
  if (tile.item) {
    moves.push({
      kind: 'take',
      detail: tile.item,
      weight: 4.2,
      label: `${MATERIAL_LABELS[tile.item]} 주움`,
    });
  } else if (!tile.structure) {
    // 3. Drop material
    if (currentActor.bag.wood > 2) {
      moves.push({ kind: 'drop', detail: 'wood', weight: 0.7, label: '나무를 내려놓음' });
    }
    if (currentActor.bag.stone > 2) {
      moves.push({ kind: 'drop', detail: 'stone', weight: 0.7, label: '돌을 내려놓음' });
    }

    // 4. Build structures (classic path/bench/sign + campfire/lantern/tree/shelter)
    const buildCandidates: StructureKind[] = ['path', 'bench', 'sign', 'campfire', 'lantern', 'tree', 'shelter'];
    for (const s of buildCandidates) {
      if (!s) continue;
      const cost = STRUCTURE_COSTS[s];
      if (currentActor.bag[cost] > 0) {
        const isPreferred = meta.preferredStructures.includes(s);
        moves.push({
          kind: 'build',
          detail: s,
          weight: isPreferred ? 2.4 : 0.85,
          label: `${STRUCTURE_LABELS[s]} 설치 (${MATERIAL_LABELS[cost]} 1)`,
        });
      }
    }
  } else {
    // 5. Occasional dismantle if island gets crowded
    const structureCount = nextBoard.flat().filter((t) => t.structure).length;
    if (structureCount > Math.floor(world.size * world.size * 0.45)) {
      moves.push({
        kind: 'dismantle',
        detail: tile.structure,
        weight: 1.3,
        label: `${STRUCTURE_LABELS[tile.structure]} 해체하고 재료 회수`,
      });
    }
  }

  // 6. Say something or wait
  const hasNeighborNearby = nextActors.some(
    (other) =>
      other.name !== currentActor.name &&
      Math.abs(other.x - currentActor.x) + Math.abs(other.y - currentActor.y) <= 2,
  );
  moves.push({
    kind: 'say',
    weight: hasNeighborNearby ? 2.3 : 1.15,
    label: '말하기',
  });
  moves.push({
    kind: 'wait',
    weight: 0.45,
    label: '잠시 주변을 둘러봄',
  });

  // Weighted random pick
  const totalWeight = moves.reduce((acc, m) => acc + m.weight, 0);
  let pick = rng() * totalWeight;
  let chosen = moves[0];
  for (const move of moves) {
    pick -= move.weight;
    if (pick <= 0) {
      chosen = move;
      break;
    }
  }

  let description = chosen.label;
  let sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' = 'none';
  const nextSpeech = [...world.speechHistory];
  const now = Date.now();

  if (chosen.kind === 'walk') {
    const [nx, ny, dirLabel] = chosen.detail as [number, number, string];
    const dx = nx - currentActor.x;
    const dy = ny - currentActor.y;
    currentActor.prevX = currentActor.x;
    currentActor.prevY = currentActor.y;
    currentActor.x = nx;
    currentActor.y = ny;
    currentActor.facing = Math.atan2(dx, dy);
    description = `${dirLabel} (${nx}, ${ny})으로 걸어갔어요.`;
    sound = 'walk';
  } else if (chosen.kind === 'take') {
    const mat = chosen.detail as Exclude<MaterialKind, ''>;
    currentActor.bag[mat] += 1;
    tile.item = '';
    description = `(${currentActor.x}, ${currentActor.y})에서 ${MATERIAL_LABELS[mat]}를 주웠어요.`;
    sound = 'take';
  } else if (chosen.kind === 'drop') {
    const mat = chosen.detail as Exclude<MaterialKind, ''>;
    currentActor.bag[mat] = Math.max(0, currentActor.bag[mat] - 1);
    tile.item = mat;
    description = `(${currentActor.x}, ${currentActor.y})에 ${MATERIAL_LABELS[mat]}를 내려놓았어요.`;
    sound = 'take';
  } else if (chosen.kind === 'build') {
    const struct = chosen.detail as Exclude<StructureKind, ''>;
    const cost = STRUCTURE_COSTS[struct];
    currentActor.bag[cost] = Math.max(0, currentActor.bag[cost] - 1);
    tile.structure = struct;
    tile.builtAt = now;
    if (struct === 'sign') {
      const phrases = SIGN_PHRASES[currentActor.name];
      const text = phrases[Math.floor(rng() * phrases.length)];
      tile.text = text;
      description = `표지판을 세웠어요: "${text}"`;
    } else {
      tile.text = '';
      description = `(${currentActor.x}, ${currentActor.y})에 ${STRUCTURE_LABELS[struct]}을 만들었어요.`;
    }
    sound = 'build';
  } else if (chosen.kind === 'dismantle') {
    const prevStruct = tile.structure;
    if (prevStruct) {
      const refund = STRUCTURE_COSTS[prevStruct];
      currentActor.bag[refund] += 1;
      tile.structure = '';
      tile.text = '';
      description = `${STRUCTURE_LABELS[prevStruct]}을 해체해 ${MATERIAL_LABELS[refund]}를 되찾았어요.`;
      sound = 'dismantle';
    }
  } else if (chosen.kind === 'say') {
    const lines = SPEECH_LINES[currentActor.name];
    const words = lines[Math.floor(rng() * lines.length)];
    currentActor.lastSpeech = { text: words, at: now };
    nextSpeech.push({ agent: currentActor.name, text: words, step: world.step + 1 });
    if (nextSpeech.length > 12) nextSpeech.shift();
    description = `"${words}"`;
    sound = 'say';
  } else {
    description = '잠시 멈춰 바닷바람을 쐬었어요.';
  }

  currentActor.lastAction = description;
  const nextStep = world.step + 1;
  const nextRound = Math.floor(nextStep / RESIDENT_NAMES.length) + 1;
  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  const nextLogs: LogEntry[] = [
    ...world.logs.slice(-119),
    {
      id: nextLogId,
      step: nextStep,
      round: nextRound,
      agent: currentActor.name,
      description,
      kind: chosen.kind,
    },
  ];

  return {
    next: {
      ...world,
      step: nextStep,
      round: nextRound,
      board: nextBoard,
      actors: nextActors,
      logs: nextLogs,
      speechHistory: nextSpeech,
    },
    sound,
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

  const nextBoard: TileData[][] = world.board.map((row) => row.map((t) => ({ ...t })));
  const tile = nextBoard[y][x];
  const now = Date.now();
  let description = '';
  let sound: 'build' | 'dismantle' | 'take' | 'none' = 'build';

  if (tool === 'erase') {
    if (!tile.structure && !tile.item) {
      return { next: world, changed: false, sound: 'none' };
    }
    tile.structure = '';
    tile.item = '';
    tile.text = '';
    description = `(${x}, ${y}) 타일을 깨끗이 비웠어요.`;
    sound = 'dismantle';
  } else if (tool === 'wood' || tool === 'stone') {
    tile.structure = '';
    tile.text = '';
    tile.item = tool;
    tile.builtAt = now;
    description = `(${x}, ${y})에 ${MATERIAL_LABELS[tool]} 재료를 놓았어요.`;
    sound = 'take';
  } else {
    // Structure placement
    tile.item = '';
    tile.structure = tool;
    tile.builtAt = now;
    if (tool === 'sign') {
      const cleaned = customSignText.trim().slice(0, 64) || '작은 섬에 오신 걸 환영해요';
      tile.text = cleaned;
      description = `(${x}, ${y})에 표지판을 세웠어요: "${cleaned}"`;
    } else {
      tile.text = '';
      description = `(${x}, ${y})에 ${STRUCTURE_LABELS[tool]}을 배치했어요.`;
    }
    sound = 'build';
  }

  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  const nextLogs: LogEntry[] = [
    ...world.logs.slice(-119),
    {
      id: nextLogId,
      step: world.step,
      round: world.round,
      agent: '자유 건축',
      description,
      kind: 'user',
    },
  ];

  return {
    next: {
      ...world,
      board: nextBoard,
      logs: nextLogs,
    },
    changed: true,
    sound,
  };
}

/** Update text of an existing sign tile */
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
      ...world.logs.slice(-119),
      {
        id: nextLogId,
        step: world.step,
        round: world.round,
        agent: '자유 건축',
        description: `(${x}, ${y}) 표지판 문구를 수정했어요: "${cleaned}"`,
        kind: 'user',
      },
    ],
  };
}

/** Command a resident to say a custom line or walk directly to a tile */
export function commandResidentSay(
  world: IslandWorldState,
  name: ResidentName,
  text: string,
): IslandWorldState {
  const cleaned = text.trim().slice(0, 64);
  if (!cleaned) return world;
  const now = Date.now();
  const nextActors = world.actors.map((a) =>
    a.name === name ? { ...a, lastSpeech: { text: cleaned, at: now }, lastAction: `"${cleaned}"` } : a,
  );
  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    actors: nextActors,
    speechHistory: [...world.speechHistory.slice(-11), { agent: name, text: cleaned, step: world.step }],
    logs: [
      ...world.logs.slice(-119),
      {
        id: nextLogId,
        step: world.step,
        round: world.round,
        agent: name,
        description: `"${cleaned}"`,
        kind: 'say',
      },
    ],
  };
}

export function giftMaterialsToResident(
  world: IslandWorldState,
  name: ResidentName,
): IslandWorldState {
  const nextActors = world.actors.map((a) =>
    a.name === name
      ? { ...a, bag: { wood: a.bag.wood + 2, stone: a.bag.stone + 2 } }
      : a,
  );
  const nextLogId = (world.logs[world.logs.length - 1]?.id ?? 0) + 1;
  return {
    ...world,
    actors: nextActors,
    logs: [
      ...world.logs.slice(-119),
      {
        id: nextLogId,
        step: world.step,
        round: world.round,
        agent: '자유 건축',
        description: `${name}에게 나무 +2, 돌 +2를 건네주었어요.`,
        kind: 'user',
      },
    ],
  };
}
