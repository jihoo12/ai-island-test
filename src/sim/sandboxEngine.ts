import type {
  ActiveConversation,
  ActorData,
  AutonomyLevel,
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
  TileData,
} from '../types/sandbox';

export const RESIDENT_NAMES: readonly ResidentName[] = ['Nori', 'Mugi', 'Sora'];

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
    trait: '돌길·모닥불·돌탑을 꾸미고 바다 산책을 즐기는 탐험가',
    preferredStructures: ['path', 'campfire', 'cairn', 'lantern'],
  },
  Mugi: {
    color: '#9c4f78',
    label: 'Mugi',
    trait: '벤치·꽃밭·표지판에 섬의 이야기를 기록하는 예술가',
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
  walk: '산책 중',
  sprint: '신나게 달려가는 중',
  gather: '재료 채집 중',
  build: '열심히 짓는 중',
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
    '조약돌 따라 바닷가로',
    '해 질 녘 모닥불 모임터',
    '소원을 비는 돌탑 언덕',
    '파도 소리가 제일 좋은 자리',
    '부두 끝에서 노을 보기',
  ],
  Mugi: [
    '꽃향기 머무는 작은 산책길',
    '벤치에 앉아 구름 세는 곳',
    '오늘도 각자의 속도로',
    '노리·소라와 함께 만든 섬',
    '바람이 들려주는 이야기',
  ],
  Sora: [
    '모두의 시원한 우물 터',
    '따뜻한 등불 아래 모여요',
    '함께 춤추고 웃는 광장',
    '언제든 쉬어가는 쉼터',
    '오늘 바다 색이 참 예뻐요',
  ],
};

const FREE_MONOLOGUES: Record<ResidentName, string[]> = {
  Nori: [
    '부두 끝에서 수평선을 바라보면 마음이 탁 트여요.',
    '저쪽 해변에 예쁜 조약돌이 떠밀려 왔을지도 몰라요!',
    '돌길 옆에 돌탑을 하나 쌓아두면 멋지겠는데요?',
    '모닥불 타닥거리는 소리가 참 포근하네요.',
    '오늘은 조금 멀리까지 뛰어다녀 볼까요!',
  ],
  Mugi: [
    '꽃밭 색감이 잔디랑 너무 잘 어울려요.',
    '잠깐 벤치에 앉아서 바닷바람을 느껴야겠어요.',
    '섬이 조금씩 우리만의 정원이 되어가고 있어요.',
    '새로운 표지판 문구가 떠올랐어요!',
    '갈매기들이 아까부터 우리 섬 위를 빙글빙글 돌고 있네요.',
  ],
  Sora: [
    '다 같이 모닥불 앞에서 춤이라도 출까요? 신나요!',
    '우물에서 시원한 물 한 모금 마시고 싶네요.',
    '아까 만든 쉼터가 생각보다 훨씬 아늑해요!',
    '부두에서 낚싯대 드리우고 있으면 시간 가는 줄 모르죠.',
    '누가 새로운 걸 지으면 바로 구경 가야지!',
  ],
};

const PLAYER_REACTIONS: Record<ResidentName, string[]> = {
  Nori: [
    '오! 방금 {item}이 생겼네요! 위치가 딱 좋아요!',
    '와, {item} 직접 놓아주신 건가요? 구경 가야지!',
    '멋진 {item}이에요! 저도 주변을 맞춰서 꾸며볼게요.',
  ],
  Mugi: [
    '어머, {item}이 생기니까 섬 분위기가 확 살아나요!',
    '{item} 너무 예쁘네요. 옆에 표지판이라도 남길까요?',
    '금방 {item}이 나타났어요! 한참 바라보고 싶네요.',
  ],
  Sora: [
    '우와! {item} 생겼다! 너무 신나요!',
    '{item} 최고예요! 다 같이 여기로 모여봐요!',
    '센스 넘치는 {item}이네요! 저도 힘내서 더 지어볼게요!',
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
      { speaker: a, listener: b, text: `${b}, 우리 섬 빈 잔디에 꽃밭 하나 더 꾸며볼까?`, emote: 'wave' },
      { speaker: b, listener: a, text: '완전 좋아! 노란 꽃이랑 분홍 꽃이 같이 피면 환해지겠어.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '나도 찬성! 바람 불 때마다 꽃향기 날 것 같아.', emote: 'dance' },
      { speaker: a, listener: '모두', text: '좋아, 그럼 내가 바로 좋은 자리 찾아서 심어볼게!', emote: 'wave' },
    ],
  },
  {
    topic: '밤바다와 등불',
    followUpBuild: 'lantern',
    turns: (a, b) => [
      { speaker: a, listener: b, text: `${b}, 해 지고 나면 산책길이 조금 어둡지 않아?`, emote: 'chat' },
      { speaker: b, listener: a, text: '맞아, 따뜻한 랜턴이 하나 더 있으면 분위기가 끝내줄 텐데!', emote: 'chat' },
      { speaker: a, listener: b, text: '노을 질 때 불 켜지는 거 보면 진짜 아늑하더라.', emote: 'admire' },
      { speaker: b, listener: a, text: '좋았어, 지금 바로 랜턴 놓을 자리를 골라볼게!', emote: 'wave' },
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
    topic: '소원의 돌탑',
    followUpBuild: 'cairn',
    turns: (a, b) => [
      { speaker: a, listener: b, text: '해변에서 납작하고 반질반질한 돌을 꽤 많이 주웠어.', emote: 'chat' },
      { speaker: b, listener: a, text: '오! 그걸로 작은 소원 돌탑 쌓아보면 멋지겠다!', emote: 'wave' },
      { speaker: a, listener: b, text: '그치? 하나씩 올리면서 소원 하나씩 빌어보자.', emote: 'admire' },
      { speaker: b, listener: a, text: '나는 우리 섬이 늘 평온하길 빌래! 바로 쌓으러 가자.', emote: 'dance' },
    ],
  },
  {
    topic: '시원한 우물터',
    followUpBuild: 'well',
    turns: (a, b, c) => [
      { speaker: a, listener: '모두', text: '한참 뛰어다녔더니 시원한 물이 간절하네~', emote: 'wave' },
      { speaker: b, listener: a, text: '그러게, 섬 한쪽에 돌 우물이 하나 있으면 딱 좋겠다!', emote: 'chat' },
      { speaker: c, listener: b, text: '지붕 달린 아담한 우물! 지나가다 쉬어가기도 좋고.', emote: 'chat' },
      { speaker: b, listener: '모두', text: '다들 원하니까 내가 시원한 우물 하나 만들어 볼게!', emote: 'wave' },
    ],
  },
  {
    topic: '섬의 벤치 휴식',
    followUpBuild: 'bench',
    turns: (a, b) => [
      { speaker: a, listener: b, text: `${b}, 오늘은 좀 천천히 바람 쐬면서 쉬고 싶지 않아?`, emote: 'chat' },
      { speaker: b, listener: a, text: '응, 갈매기 날아가는 거 보면서 벤치에 앉아 있으면 최고지.', emote: 'admire' },
      { speaker: a, listener: b, text: '바다가 잘 보이는 쪽에 벤치 하나 더 놓아둘까?', emote: 'chat' },
      { speaker: b, listener: a, text: '완벽해! 나도 옆자리 꼭 예약할게.', emote: 'wave' },
    ],
  },
  {
    topic: '모닥불 저녁 모임',
    turns: (a, b, c) => [
      { speaker: a, listener: '모두', text: '이따가 해 넘어가면 모닥불 앞에 둘러앉을까?', emote: 'wave' },
      { speaker: b, listener: a, text: '좋지! 타닥타닥 불꽃 보면서 오늘 있던 일 얘기하자.', emote: 'chat' },
      { speaker: c, listener: '모두', text: '나는 신나는 노래도 흥얼거릴래! 벌써 기대된다.', emote: 'dance' },
    ],
  },
  {
    topic: '섬 산책 코스',
    followUpBuild: 'path',
    turns: (a, b) => [
      { speaker: a, listener: b, text: '해변이랑 섬 가운데를 잇는 돌길을 조금 더 넓히면 어때?', emote: 'chat' },
      { speaker: b, listener: a, text: '좋은 생각이야! 걸을 때 발걸음 소리도 경쾌하고 예쁘잖아.', emote: 'chat' },
      { speaker: a, listener: b, text: '그럼 내가 빈 잔디에 조약돌 길을 이어볼게!', emote: 'wave' },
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
  if (autonomy === 'lively') return 850 + rng() * 1050;
  if (autonomy === 'calm') return 2600 + rng() * 2300;
  return 1400 + rng() * 1650;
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

export function createInitialWorld(seed: number, size: number = 5): IslandWorldState {
  const safeSize = size === 7 ? 7 : 5;
  const rng = createRng(seed);
  const now = Date.now();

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

  const actors: ActorData[] = RESIDENT_NAMES.map((name, idx) => {
    const [x, y] = startPositions[name];
    return {
      name,
      x,
      y,
      prevX: x,
      prevY: y,
      facing: rng() * Math.PI * 2,
      bag: { wood: 3, stone: 3 },
      mood: MOODS[idx % MOODS.length],
      activity: 'idle',
      activityUntil: now,
      nextDecisionAt: now + 600 + idx * 600,
    };
  });

  const occupied = new Set(actors.map((a) => `${Math.round(a.x)},${Math.round(a.y)}`));
  const cells: Array<[number, number]> = [];
  for (let y = 0; y < safeSize; y++) {
    for (let x = 0; x < safeSize; x++) {
      if (!occupied.has(`${x},${y}`)) {
        cells.push([x, y]);
      }
    }
  }

  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }

  // Starter centerpiece campfire + welcoming bench so residents immediately gather & chat
  const centerTile = board[mid][mid];
  if (!occupied.has(`${mid},${mid}`)) {
    centerTile.structure = 'campfire';
    centerTile.builtAt = now;
  }

  const benchX = Math.max(0, mid - 1);
  if (!occupied.has(`${benchX},${mid}`) && !board[mid][benchX].structure) {
    board[mid][benchX].structure = 'bench';
    board[mid][benchX].builtAt = now;
  }

  const itemCount = safeSize === 5 ? 8 : 14;
  let placed = 0;
  for (const [x, y] of cells) {
    if (placed >= itemCount) break;
    if (board[y][x].structure) continue;
    board[y][x].item = placed % 2 === 0 ? 'wood' : 'stone';
    placed++;
  }

  return {
    seed,
    size: safeSize,
    step: 0,
    board,
    actors,
    logs: [
      {
        id: 1,
        step: 0,
        agent: '자유 건축',
        description: `시드 ${seed} (${safeSize}×${safeSize}) 작은 섬이 열렸어요. Nori, Mugi, Sora가 자유롭게 누비며 서로 대화를 나눕니다.`,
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
          { speaker: c, listener: '모두', text: '다 같이 모래사장도 한 바퀴 걷고 낚시도 해보자!', emote: 'dance' },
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
          { speaker: b, listener: a, text: `음, 지금 섬에 ${label}을 하나 더 놓으면 분위기가 확 살 것 같아!`, emote: 'chat' },
          { speaker: c, listener: b, text: `오, ${label}! 나도 그 생각 막 하고 있었어. 정말 잘 어울리겠다.`, emote: 'dance' },
          { speaker: a, listener: '모두', text: `결정! 그럼 내가 바로 ${label}을 만들어 볼게!`, emote: 'wave' },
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
          { speaker: c, listener: '모두', text: '랜턴 불빛도 하나 더 밝히면 밤풍경이 완벽해질 거야!', emote: 'wave' },
        ],
      };
    }
    if (/기분|오늘|날씨|안녕|놀자|춤|축제/.test(low)) {
      return {
        topic: trimmed,
        turns: [
          { speaker: a, listener: '모두', text: `다들 "${trimmed}" 어때? 나는 오늘 기분이 날아갈 것 같아!`, emote: 'wave' },
          { speaker: b, listener: a, text: '바람이 부드럽고 햇살도 좋아서 산책하기 딱이야.', emote: 'chat' },
          { speaker: c, listener: '모두', text: '이 기분 그대로 다 같이 잠깐 춤이라도 출까?', emote: 'dance' },
          { speaker: a, listener: c, text: '콜! 작은 섬에서 제일 신나는 순간을 만들자!', emote: 'dance' },
        ],
      };
    }
    // Generic custom user topic woven cleanly into natural 3-way dialogue
    return {
      topic: trimmed,
      turns: [
        { speaker: a, listener: b, text: `${b}, 방금 "${trimmed}"에 대해 생각해 봤어?`, emote: 'wave' },
        { speaker: b, listener: a, text: `오, "${trimmed}"! 우리 섬이랑 묘하게 잘 어울리는 이야기네.`, emote: 'chat' },
        { speaker: c, listener: '모두', text: '나도 끼워줘! 그런 얘기는 모닥불 앞에서 계속 나누면 재밌겠다.', emote: 'chat' },
        { speaker: a, listener: '모두', text: '그래, 우리만의 작은 섬 이야기가 하나 더 늘었네!', emote: 'dance' },
      ],
    };
  }

  // Contextual reaction if there is a real sign on the island
  const signs = getPostedSigns(world);
  if (signs.length > 0 && rng() < 0.25) {
    const sign = pick(signs, rng);
    return {
      topic: '섬의 표지판 이야기',
      turns: [
        { speaker: a, listener: b, text: `${b}, 아까 "${sign.text}" 표지판 읽어봤어?`, emote: 'wave' },
        { speaker: b, listener: a, text: '응! 지나가다 보고 마음이 참 따뜻해졌어.', emote: 'admire' },
        { speaker: a, listener: b, text: '이렇게 서로 남긴 문구가 쌓이니까 진짜 우리 섬 같다.', emote: 'chat' },
      ],
    };
  }

  // Contextual reaction to existing structures
  const structures = findTiles(world.board, (t) => Boolean(t.structure));
  if (structures.length >= 4 && rng() < 0.25) {
    const sample = pick(structures, rng);
    const sLabel = STRUCTURE_LABELS[sample.tile.structure as Exclude<StructureKind, ''>];
    return {
      topic: `${sLabel} 구경하기`,
      turns: [
        { speaker: a, listener: b, text: `저기 놓인 ${sLabel} 보니까 섬이 진짜 아늑해지지 않았어?`, emote: 'admire' },
        { speaker: b, listener: a, text: `맞아! ${sLabel} 덕분에 여기저기 구경하는 재미가 생겼어.`, emote: 'chat' },
        { speaker: c, listener: '모두', text: '다음엔 옆에 어울리는 소품도 하나 더 놓아보자!', emote: 'wave' },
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
 * Participants gather close together, face each other, and take turns speaking sequentially.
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

  // Pick participants: user-triggered topics gather all 3; spontaneous chats pick 2 or 3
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

  // Compute cozy gathering center near first participant (clamped gently inside island plateau)
  const anchor = nextActors.find((a) => a.name === participants[0]) ?? nextActors[0];
  const centerX = Math.max(0.4, Math.min(world.size - 1.4, anchor.x));
  const centerY = Math.max(0.4, Math.min(world.size - 1.4, anchor.y));
  const radius = participants.length === 2 ? 0.46 : 0.62;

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

  // Deliver turn 1 immediately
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

  const turnDelay = Math.max(950, Math.round(2150 / Math.max(1, speed)));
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
  creativeAi: boolean,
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

    // Listeners smoothly turn toward the active speaker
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
    // Speaker faces their direct listener (if a specific person)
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
  if (remaining.length > 0) {
    const turnDelay = Math.max(950, Math.round(2150 / Math.max(1, speed)));
    nextActive = {
      ...conv,
      queue: remaining,
      nextTurnAt: now + turnDelay,
    };
  } else {
    // Conversation finished! Release participants & execute optional agreed follow-up build!
    const rng = createRng(hashSeed(`${world.seed}:followup:${conv.id}:${now % 10000}`));
    conv.participants.forEach((pName, i) => {
      const actor = nextActors.find((a) => a.name === pName);
      if (actor) {
        actor.nextDecisionAt = now + 1500 + i * 700;
      }
    });

    if (conv.followUpBuild && speaker) {
      const emptyTiles = findTiles(nextBoard, (t) => !t.structure && !t.item);
      if (emptyTiles.length > 0) {
        const sorted = [...emptyTiles].sort(
          (t1, t2) => Math.hypot(t1.x - speaker.x, t1.y - speaker.y) - Math.hypot(t2.x - speaker.x, t2.y - speaker.y),
        );
        const spot = sorted[0];
        const cost = STRUCTURE_COSTS[conv.followUpBuild];
        if (creativeAi || speaker.bag[cost] > 0) {
          if (!creativeAi && speaker.bag[cost] > 0) {
            speaker.bag[cost] -= 1;
          }
          const tile = nextBoard[spot.y][spot.x];
          tile.structure = conv.followUpBuild;
          tile.builtAt = now;
          tile.variant = rng();
          const standOffsetX = spot.x > (world.size - 1) / 2 ? -0.42 : 0.42;
          speaker.prevX = speaker.x;
          speaker.prevY = speaker.y;
          speaker.x = spot.x + standOffsetX;
          speaker.y = spot.y;
          speaker.facing = Math.atan2(-standOffsetX, 0);
          speaker.activity = 'build';
          speaker.activityUntil = now + 2600;
          const label = STRUCTURE_LABELS[conv.followUpBuild];
          nextLogs.push({
            id: nextLogId++,
            step: world.step + 1,
            agent: speaker.name,
            description: `대화에서 나눈 대로 (${spot.x}, ${spot.y})에 ${label}을 바로 지었어요!`,
            kind: 'build',
          });
        }
      }
    }
  }

  return {
    ...world,
    step: world.step + 1,
    board: nextBoard,
    actors: nextActors,
    activeConversation: nextActive,
    speechHistory: [...world.speechHistory.slice(-45), msg],
    logs: nextLogs,
  };
}

/**
 * Advance a single free-willed resident by one rich spontaneous action.
 * Residents can roam freely across the grid, sandy beach, and wooden pier,
 * sit on benches, warm up by campfires, dance, fish, start multi-turn AI-to-AI
 * conversations, share materials, react to player builds, and creatively decorate!
 */
export function stepResidentAutonomy(
  world: IslandWorldState,
  residentName: ResidentName,
  options: {
    autonomy: AutonomyLevel;
    creativeAi: boolean;
    speed?: number;
    now?: number;
  },
): {
  next: IslandWorldState;
  sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
} {
  const now = options.now ?? Date.now();
  const actorIndex = world.actors.findIndex((a) => a.name === residentName);
  if (actorIndex === -1) return { next: world, sound: 'none' };

  const rng = createRng(hashSeed(`${world.seed}:${world.step}:${residentName}:${now % 100000}`));
  const nextBoard: TileData[][] = world.board.map((row) => row.map((t) => ({ ...t })));
  const nextActors: ActorData[] = world.actors.map((a) => ({
    ...a,
    bag: { ...a.bag },
    lastSpeech: a.lastSpeech ? { ...a.lastSpeech } : undefined,
  }));

  const me = nextActors[actorIndex];
  const meta = RESIDENT_META[me.name];
  const size = world.size;
  const mid = (size - 1) / 2;

  // Occasionally shift mood organically
  if (rng() < 0.28) {
    me.mood = pick(MOODS, rng);
  }

  // Creative AI periodically forages naturally so residents never stall with empty bags
  if (options.creativeAi && me.bag.wood + me.bag.stone < 2 && rng() < 0.5) {
    me.bag.wood += 1;
    me.bag.stone += 1;
  }

  let description = '';
  let logKind: LogEntry['kind'] = 'walk';
  let sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' = 'none';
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
    me.activityUntil = now + (sprint ? 1600 : 2100);
  };

  // --- PRIORITY 1: React enthusiastically if the player just placed something nearby! ---
  const recentBuild = world.lastUserAction;
  const userBuiltRecently = recentBuild && now - recentBuild.at < 9000;
  if (userBuiltRecently && rng() < 0.45) {
    const targetX = Math.max(0, Math.min(size - 1, recentBuild.x + (rng() > 0.5 ? 0.55 : -0.55)));
    const targetY = Math.max(0, Math.min(size - 1, recentBuild.y + (rng() > 0.5 ? 0.55 : -0.55)));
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

  // Gather awareness of the world
  const onGrid = isOnGrid(me.x, me.y, size);
  const gx = clampGrid(me.x, size);
  const gy = clampGrid(me.y, size);
  const currentTile = nextBoard[gy][gx];

  const benches = findTiles(nextBoard, (t) => t.structure === 'bench');
  const campfires = findTiles(nextBoard, (t) => t.structure === 'campfire');
  const items = findTiles(nextBoard, (t) => Boolean(t.item));
  const emptyTiles = findTiles(nextBoard, (t) => !t.structure && !t.item);
  const allStructures = findTiles(nextBoard, (t) => Boolean(t.structure));

  const peers = nextActors
    .filter((a) => a.name !== me.name)
    .map((a) => ({ actor: a, dist: Math.hypot(a.x - me.x, a.y - me.y) }))
    .sort((a, b) => a.dist - b.dist);
  const nearestPeer = peers[0];

  type DesireKind =
    | 'roam_grid'
    | 'roam_beach'
    | 'visit_pier_fish'
    | 'pickup_item'
    | 'forage_shore'
    | 'build_creative'
    | 'remodel_dismantle'
    | 'sit_bench'
    | 'warm_campfire'
    | 'chat_neighbor'
    | 'gift_neighbor'
    | 'dance_joy'
    | 'monologue';

  const desires: Array<{ kind: DesireKind; weight: number }> = [
    { kind: 'roam_grid', weight: 1.9 },
    { kind: 'roam_beach', weight: 1.55 },
    { kind: 'visit_pier_fish', weight: 1.15 },
    { kind: 'dance_joy', weight: me.mood === '신남' ? 2.0 : 0.85 },
    { kind: 'monologue', weight: 0.7 },
  ];

  if (items.length > 0 && me.bag.wood + me.bag.stone < 6) {
    desires.push({ kind: 'pickup_item', weight: 2.4 });
  }
  if (me.bag.wood + me.bag.stone < 2) {
    desires.push({ kind: 'forage_shore', weight: 2.1 });
  }
  if (emptyTiles.length > 0 && (options.creativeAi || me.bag.wood > 0 || me.bag.stone > 0)) {
    const buildBoost = me.mood === '창작욕' ? 1.45 : 1.0;
    const crowdPenalty = allStructures.length > size * size * 0.58 ? 0.35 : 1.0;
    desires.push({ kind: 'build_creative', weight: 3.0 * buildBoost * crowdPenalty });
  }
  if (allStructures.length > size * size * 0.52) {
    desires.push({ kind: 'remodel_dismantle', weight: 1.25 });
  }
  if (benches.length > 0) {
    desires.push({ kind: 'sit_bench', weight: me.mood === '여유' || me.mood === '평온' ? 2.1 : 1.2 });
  }
  if (campfires.length > 0) {
    desires.push({ kind: 'warm_campfire', weight: 1.65 });
  }
  // High weight for starting real multi-turn AI-to-AI conversations when no conversation is active!
  if (nearestPeer && !world.activeConversation) {
    desires.push({ kind: 'chat_neighbor', weight: nearestPeer.dist < 3.4 ? 3.5 : 2.1 });
    if (me.bag.wood + me.bag.stone >= 3) {
      desires.push({ kind: 'gift_neighbor', weight: 0.85 });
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
      speed: options.speed ?? 1,
    });
    return { next: convWorld, sound: 'say' };
  }

  if (chosen === 'roam_grid') {
    const tx = Math.floor(rng() * size) + (rng() - 0.5) * 0.36;
    const ty = Math.floor(rng() * size) + (rng() - 0.5) * 0.36;
    const sprint = rng() < 0.32 || me.mood === '신남';
    moveActorTo(tx, ty, sprint);
    description = sprint
      ? `(${Math.round(tx)}, ${Math.round(ty)}) 부근으로 신나게 달려갔어요.`
      : `(${Math.round(tx)}, ${Math.round(ty)}) 쪽으로 자유롭게 산책했어요.`;
    logKind = 'walk';
    sound = 'walk';
  } else if (chosen === 'roam_beach') {
    const angle = rng() * Math.PI * 2;
    const beachRadius = size * 0.5 + 0.95 + rng() * 0.65;
    const tx = mid + Math.cos(angle) * beachRadius;
    const ty = mid + Math.sin(angle) * beachRadius;
    moveActorTo(tx, ty, false);
    me.activity = 'admire';
    me.facing = Math.atan2(Math.cos(angle), Math.sin(angle));
    description = '모래사장 해변가로 내려가 파도를 구경했어요.';
    if (rng() < 0.4) {
      setSpeech(me, '모래가 따뜻하고 파도 소리가 가까워요.', '모두', '해변 산책');
    }
    logKind = 'walk';
    sound = 'walk';
  } else if (chosen === 'visit_pier_fish') {
    const pierDist = size * 0.5 + 1.85;
    const pierAngle = Math.PI / 2 - 0.25;
    const tx = mid + Math.cos(pierAngle) * pierDist;
    const ty = mid + Math.sin(pierAngle) * pierDist;
    moveActorTo(tx, ty, false);
    me.facing = pierAngle;
    me.activity = 'fish';
    me.activityUntil = now + 4800;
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
    moveActorTo(target.x, target.y, Math.hypot(target.x - me.x, target.y - me.y) > 2.2);
    const mat = target.tile.item as Exclude<MaterialKind, ''>;
    me.bag[mat] += 1;
    nextBoard[target.y][target.x].item = '';
    me.activity = 'gather';
    description = `(${target.x}, ${target.y})로 가서 ${MATERIAL_LABELS[mat]}를 주웠어요.`;
    logKind = 'take';
    sound = 'take';
  } else if (chosen === 'forage_shore') {
    const angle = rng() * Math.PI * 2;
    const rDist = size * 0.5 + 0.85;
    moveActorTo(mid + Math.cos(angle) * rDist, mid + Math.sin(angle) * rDist, false);
    const found: Exclude<MaterialKind, ''> = rng() > 0.5 ? 'wood' : 'stone';
    me.bag[found] += 2;
    me.activity = 'gather';
    const line =
      found === 'wood' ? '해변에 떠밀려 온 튼튼한 유목을 주웠어요!' : '반질반질한 해변 조약돌을 찾았어요!';
    setSpeech(me, line, '모두', '해변 채집');
    description = `해변에서 ${MATERIAL_LABELS[found]} +2를 채집했어요.`;
    logKind = 'take';
    sound = 'take';
  } else if (chosen === 'build_creative' && emptyTiles.length > 0) {
    const sortedEmpty = [...emptyTiles].sort(
      (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y),
    );
    const pickPool = sortedEmpty.slice(0, Math.min(4, sortedEmpty.length));
    const spot = pick(pickPool, rng);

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
    const affordable = options.creativeAi
      ? allStructs
      : allStructs.filter((s) => me.bag[STRUCTURE_COSTS[s]] > 0);

    const preferredAffordable = affordable.filter((s) => meta.preferredStructures.includes(s));
    const chosenStruct =
      preferredAffordable.length > 0 && rng() < 0.65
        ? pick(preferredAffordable, rng)
        : pick(affordable.length > 0 ? affordable : allStructs, rng);

    const standOffsetX = spot.x > mid ? -0.42 : 0.42;
    moveActorTo(spot.x + standOffsetX, spot.y, false);
    me.facing = Math.atan2(-standOffsetX, 0);
    me.activity = 'build';
    me.activityUntil = now + 2600;

    const cost = STRUCTURE_COSTS[chosenStruct];
    if (!options.creativeAi && me.bag[cost] > 0) {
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
      if (rng() < 0.5) {
        setSpeech(me, `여기에 ${STRUCTURE_LABELS[chosenStruct]}을 새로 꾸며봤어요!`, '모두', '섬 꾸미기');
      }
      description = `(${spot.x}, ${spot.y})에 ${STRUCTURE_LABELS[chosenStruct]}을 자유롭게 만들었어요.`;
    }
    logKind = 'build';
    sound = 'build';
  } else if (chosen === 'remodel_dismantle' && allStructures.length > 0) {
    const target = pick(allStructures, rng);
    const oldStruct = target.tile.structure as Exclude<StructureKind, ''>;
    moveActorTo(target.x, target.y, false);
    const refund = STRUCTURE_COSTS[oldStruct];
    me.bag[refund] += 1;
    nextBoard[target.y][target.x].structure = '';
    nextBoard[target.y][target.x].text = '';
    me.activity = 'build';
    setSpeech(me, '이 자리는 비워두고 다른 걸 만들어 볼까요?', '모두', '섬 새 단장');
    description = `(${target.x}, ${target.y})의 ${STRUCTURE_LABELS[oldStruct]}을 정리하고 ${MATERIAL_LABELS[refund]}를 회수했어요.`;
    logKind = 'dismantle';
    sound = 'dismantle';
  } else if (chosen === 'sit_bench' && benches.length > 0) {
    const bench = pick(benches, rng);
    moveActorTo(bench.x, bench.y, false);
    me.activity = 'sit';
    me.activityUntil = now + 4500;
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
    const tx = fire.x + Math.cos(angle) * 0.72;
    const ty = fire.y + Math.sin(angle) * 0.72;
    moveActorTo(tx, ty, false);
    me.facing = Math.atan2(fire.x - tx, fire.y - ty);
    me.activity = 'warm';
    me.activityUntil = now + 4200;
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
    const tx = peer.x + Math.cos(angle) * 0.75;
    const ty = peer.y + Math.sin(angle) * 0.75;
    moveActorTo(tx, ty, false);
    me.facing = Math.atan2(peer.x - tx, peer.y - ty);
    peer.facing = Math.atan2(tx - peer.x, ty - peer.y);
    me.activity = 'wave';
    peer.activity = 'dance';
    peer.activityUntil = now + 2600;

    const convId = nextConversationId(world);
    const giftLine = `${peer.name}, ${MATERIAL_LABELS[mat]} 하나 줄게! 멋진 거 만들어!`;
    const replyLine = `와, 고마워 ${me.name}! 잘 쓸게!`;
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
    me.activityUntil = now + 3200;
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
    me.activityUntil = now + 2600;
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
    creativeAi: boolean;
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

  // 1. Advance active multi-turn AI-to-AI conversation if its next turn is due
  if (current.activeConversation && now >= current.activeConversation.nextTurnAt) {
    current = advanceActiveConversation(current, now, options.speed, options.creativeAi);
    changed = true;
    lastSound = 'say';
  }

  // 2. Tick free-roaming residents who are NOT currently locked inside an active conversation
  const busyInChat = new Set<ResidentName>(current.activeConversation?.participants ?? []);
  for (const actor of current.actors) {
    if (busyInChat.has(actor.name)) continue;
    if (now >= actor.nextDecisionAt) {
      const res = stepResidentAutonomy(current, actor.name, {
        autonomy: options.autonomy,
        creativeAi: options.creativeAi,
        speed: options.speed,
        now,
      });
      const updatedActor = res.next.actors.find((a) => a.name === actor.name);
      if (updatedActor && options.speed > 1 && !res.next.activeConversation?.participants.includes(actor.name)) {
        const delta = updatedActor.nextDecisionAt - now;
        updatedActor.nextDecisionAt = now + Math.max(420, Math.round(delta / options.speed));
      }
      current = res.next;
      changed = true;
      if (res.sound !== 'none') lastSound = res.sound;
      // If a resident just started a conversation, refresh busy set for remaining actors
      if (current.activeConversation) {
        current.activeConversation.participants.forEach((p) => busyInChat.add(p));
      }
    }
  }

  return { next: current, changed, sound: lastSound };
}

/** Trigger an immediate spontaneous island festival! */
export function triggerGroupFestival(world: IslandWorldState): IslandWorldState {
  const now = Date.now();
  const mid = (world.size - 1) / 2;
  const lines = [
    '다 같이 섬 한가운데 모여 축제를 열어요!',
    '오늘 같은 날엔 신나게 춤춰야죠!',
    '모두 함께라 이 작은 섬이 정말 좋아요!',
  ];
  const convId = nextConversationId(world);
  let nextChatId = nextChatMessageId(world.speechHistory);
  const newMsgs: ChatMessage[] = [];

  const nextActors = world.actors.map((a, i) => {
    const angle = (i / world.actors.length) * Math.PI * 2 + 0.4;
    const tx = mid + Math.cos(angle) * 1.15;
    const ty = mid + Math.sin(angle) * 1.15;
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
        description: '세 주민이 섬 중앙에 모여 신나는 즉흥 축제를 열었어요!',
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

  const nextBoard: TileData[][] = world.board.map((row) => row.map((t) => ({ ...t })));
  const tile = nextBoard[y][x];
  const now = Date.now();
  let description = '';
  let label = '';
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
    label = MATERIAL_LABELS[tool];
    description = `(${x}, ${y})에 ${label} 재료를 놓았어요.`;
    sound = 'take';
  } else {
    tile.item = '';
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

/** Command a resident to speak AND queue an immediate neighbor reply so residents actually respond! */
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
          lastSpeech: { text: '선물 고마워요! 이걸로 멋진 걸 지어볼게요!', to: '모두' as const, at: now },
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
