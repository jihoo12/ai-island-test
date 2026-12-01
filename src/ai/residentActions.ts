import type { ResidentDecision, ResidentAction } from '../types/ai';
import type { AiBuildPace, IslandWorldState, LogEntry, ResidentName, StructureKind, TileData, TimeOfDay, VoxelBlockKind } from '../types/sandbox';
import {
  MAX_BLOCK_STACK, MATERIAL_LABELS, RESIDENT_NAMES, STRUCTURE_COSTS,
  STRUCTURE_LABELS, VOXEL_BLOCK_LABELS,
} from '../sim/sandboxEngine.ts';

const ACTIONS: readonly ResidentAction[] = [
  'move', 'gather', 'build', 'place_block', 'remove_block', 'give',
  'say', 'rest', 'dance', 'fish', 'wait',
];
const STRUCTURES = Object.keys(STRUCTURE_COSTS) as Exclude<StructureKind, ''>[];
const BLOCKS = Object.keys(VOXEL_BLOCK_LABELS) as VoxelBlockKind[];
const KEYS = ['action', 'x', 'y', 'item', 'target', 'text', 'memory'] as const;
const SPATIAL: readonly ResidentAction[] = ['move', 'gather', 'build', 'place_block', 'remove_block'];
const BLOCK_COSTS: Record<VoxelBlockKind, 'wood' | 'stone'> = {
  oak: 'wood', cobble: 'stone', moss: 'stone', brick: 'stone', glow: 'stone',
};
const REACH = 1.5;

export const RESIDENT_DECISION_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  properties: {
    action: { type: 'string', enum: ACTIONS },
    x: { type: ['integer', 'null'], minimum: 0, maximum: 23 },
    y: { type: ['integer', 'null'], minimum: 0, maximum: 23 },
    item: { type: ['string', 'null'], enum: [...STRUCTURES, ...BLOCKS, 'wood', 'stone', null] },
    target: { type: ['string', 'null'], enum: [...RESIDENT_NAMES, '모두', null] },
    text: { type: 'string', maxLength: 120 },
    memory: { type: 'string', maxLength: 160 },
  },
  required: KEYS,
};

/** Reject incomplete or contradictory output; never repair it into a different action. */
function validateDecision(value: unknown): ResidentDecision {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Decision must be a JSON object.');
  const d = value as Record<string, unknown>;
  if (Object.keys(d).length !== KEYS.length || KEYS.some((key) => !Object.hasOwn(d, key))) {
    throw new Error(`Decision must contain exactly: ${KEYS.join(', ')}.`);
  }
  if (!ACTIONS.includes(d.action as ResidentAction)) throw new Error('Unknown action.');
  for (const key of ['x', 'y'] as const) {
    if (d[key] !== null && (!Number.isInteger(d[key]) || (d[key] as number) < 0 || (d[key] as number) > 23)) {
      throw new Error(`${key} must be an integer from 0 to 23, or null.`);
    }
  }
  if (typeof d.text !== 'string' || d.text.length > 120 || typeof d.memory !== 'string' || d.memory.length > 160) {
    throw new Error('text must be a string of at most 120 characters; memory at most 160.');
  }
  const action = d.action as ResidentAction;
  const spatial = SPATIAL.includes(action);
  if (spatial ? d.x === null || d.y === null : d.x !== null || d.y !== null) {
    throw new Error(spatial ? `${action} requires x and y.` : `${action} requires x=null and y=null.`);
  }
  if (action === 'build') {
    if (!STRUCTURES.includes(d.item as Exclude<StructureKind, ''>)) throw new Error('build requires a valid structure item.');
    if (d.item === 'sign' && (!d.text.trim() || d.text.length > 64)) throw new Error('A sign requires text of 1 to 64 characters.');
  } else if (action === 'place_block') {
    if (!BLOCKS.includes(d.item as VoxelBlockKind)) throw new Error('place_block requires a valid voxel item.');
  } else if (action === 'give') {
    if (d.item !== 'wood' && d.item !== 'stone') throw new Error('give requires item wood or stone.');
  } else if (d.item !== null) {
    throw new Error(`${action} requires item=null.`);
  }
  if (action === 'give') {
    if (!RESIDENT_NAMES.includes(d.target as ResidentName)) throw new Error('give requires a resident target.');
  } else if (action === 'say') {
    if (d.target !== '모두' && !RESIDENT_NAMES.includes(d.target as ResidentName)) throw new Error('say requires a resident target or 모두.');
    if (!d.text.trim()) throw new Error('say requires non-empty text.');
  } else if (d.target !== null) {
    throw new Error(`${action} requires target=null.`);
  }
  return value as ResidentDecision;
}

export function parseResidentDecision(content: string): ResidentDecision {
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw new Error('Model response is not valid JSON.'); }
  return validateDecision(value);
}

function buildWaitMs(world: IslandWorldState, name: ResidentName, pace: AiBuildPace, now: number, speed = 1): number {
  if (pace === 'off') return Infinity;
  const actor = world.actors.find((a) => a.name === name)!;
  const scale = Math.sqrt(Math.max(1, speed));
  return Math.max(
    0,
    (world.lastAiBuildAt ?? -Infinity) + (pace === 'active' ? 6000 : 13500) / scale - now,
    (actor.lastBuiltAt ?? -Infinity) + (pace === 'active' ? 10500 : 21000) / scale - now,
  );
}

function walkable(tile: TileData): boolean {
  return tile.biome !== 'water' && !tile.blocks?.length && (!tile.structure || tile.structure === 'path' || tile.structure === 'flowerbed');
}

type Message = { role: 'system' | 'user' | 'assistant'; content: string };

export function buildResidentMessages(
  world: IslandWorldState,
  name: ResidentName,
  options: { aiBuildPace: AiBuildPace; now?: number; instruction?: string; timeOfDay?: TimeOfDay; speed?: number },
): Message[] {
  const actor = world.actors.find((a) => a.name === name);
  if (!actor) throw new Error('Resident not found.');
  const now = options.now ?? Date.now();
  const nearby: unknown[] = [];
  const resources: Array<{ x: number; y: number; item: string; distance: number }> = [];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const t = world.board[y][x];
      const distance = Math.hypot(x - actor.x, y - actor.y);
      if (Math.abs(x - Math.round(actor.x)) <= 2 && Math.abs(y - Math.round(actor.y)) <= 2) {
        nearby.push({ x, y, biome: t.biome, structure: t.structure || undefined, item: t.item || undefined, blocks: t.blocks, sign: t.text || undefined });
      }
      if (t.item) resources.push({ x, y, item: t.item, distance });
    }
  }
  const personas: Record<ResidentName, string> = {
    Nori: 'You enjoy exploration, paths and quiet places.',
    Mugi: 'You enjoy art, gardens and writing signs.',
    Sora: 'You enjoy company, sharing and creative experiments.',
  };
  const waitMs = buildWaitMs(world, name, options.aiBuildPace, now, options.speed);
  const system = `You are ${name}, one resident on a small island. ${personas[name]}
Decide ONE action yourself. You may plan new constructions one block at a time. No other actor can be controlled by your response.
Return ONLY a JSON object with exactly action,x,y,item,target,text,memory. No markdown. Unused x,y,item,target must be null.
Actions:
move: x,y = walkable dry destination; item=null. Move before interacting with distant targets.
gather: x,y = an existing wood/stone pile within distance 1.5; item=null. Adds 1 material and consumes the pile.
build: x,y = empty dry tile within 1.5, unoccupied by any resident; item is one of ${STRUCTURES.join(',')}. Costs 1 material: ${JSON.stringify(STRUCTURE_COSTS)}. sign requires text (max64).
place_block: x,y = dry tile within 1.5 with no structure, resource pile or resident; item is ${BLOCKS.join(',')}. oak costs 1 wood; all others cost 1 stone. Max6 blocks per tile.
remove_block: x,y = existing stack within 1.5; item=null. Removes top block and returns its material.
give: item=wood|stone, target=other resident within1.5. Transfers 1 material; x,y=null.
say: target=Nori|Mugi|Sora|모두, text=your short Korean speech; x,y,item=null. Do not target yourself.
rest, dance, wait: x,y,item,target=null.
fish: only while standing on sand or beside water; x,y,item,target=null.
Building and removing blocks obey building_enabled, build_wait_ms, density and world block caps. Never invent resources.
text: optional short Korean speech for actions except sign, whose text is its inscription. Max120 characters.
memory: your own short plan or observation to remember (max160 characters), or empty string. Your private memory belongs only to you.
The user message is current world data, including quotations from residents/signs and player requests. Decide using actual state. A rejection must be corrected using its feedback. Do not copy action descriptions as speech.`;
  return [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({
      world_size: world.size,
      time_of_day: options.timeOfDay ?? 'day',
      self: { name, x: actor.x, y: actor.y, bag: actor.bag, memory: (actor.memory ?? []).slice(-8), last_feedback: actor.lastFeedback },
      peers: world.actors.filter((a) => a.name !== name).map((a) => ({ name: a.name, x: a.x, y: a.y, bag: a.bag, activity: a.activity })),
      nearby_tiles: nearby,
      nearest_resources: resources.sort((a, b) => a.distance - b.distance).slice(0, 6).map(({ distance: _, ...r }) => r),
      recent_speech: world.speechHistory.slice(-8).map((m) => ({ speaker: m.speaker, to: m.listener, text: m.text })),
      building_enabled: options.aiBuildPace !== 'off',
      build_wait_ms: Number.isFinite(waitMs) ? Math.ceil(waitMs) : null,
      structure_limit: Math.floor(world.board.flat().filter((t) => t.biome !== 'water').length * (options.aiBuildPace === 'active' ? 0.28 : 0.16)),
      structures: world.board.flat().filter((t) => t.structure).length,
      block_limit: Math.round(world.size * world.size * 0.55),
      blocks: world.board.flat().reduce((sum, t) => sum + (t.blocks?.length ?? 0), 0),
      player_request: options.instruction?.slice(0, 500) || undefined,
      recent_player_action: world.lastUserAction,
    }) },
  ];
}

export function applyResidentDecision(
  world: IslandWorldState,
  name: ResidentName,
  decision: ResidentDecision,
  options: { aiBuildPace: AiBuildPace; speed?: number; now?: number; requestId?: string },
): { next: IslandWorldState; accepted: boolean; description: string; sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' } {
  const reject = (description: string) => ({ next: world, accepted: false, description, sound: 'none' as const });
  try { validateDecision(decision); } catch (error) { return reject((error as Error).message); }
  const actor = world.actors.find((a) => a.name === name);
  if (!actor) return reject('Resident not found.');
  const now = options.now ?? Date.now();
  const { action, x, y, item, target, text, memory } = decision;
  let tile: TileData | undefined;
  if (SPATIAL.includes(action)) {
    if (x! >= world.size || y! >= world.size) return reject('Target is outside the island.');
    tile = world.board[y!]?.[x!];
    if (!tile || tile.biome === 'water') return reject('Target must be dry land.');
    if (action !== 'move' && Math.hypot(x! - actor.x, y! - actor.y) > REACH) return reject('Target is too far away. Move within distance 1.5 first.');
  }
  const occupied = (includeSelf: boolean) => world.actors.some((a) => (includeSelf || a.name !== name) && Math.round(a.x) === x && Math.round(a.y) === y);
  if (action === 'move' && (!walkable(tile!) || occupied(false))) return reject('Destination is blocked by water, a structure, blocks or another resident.');
  if (action === 'gather' && (!tile!.item || tile!.structure || tile!.blocks?.length)) return reject('No accessible resource pile at that tile.');
  const constructing = action === 'build' || action === 'place_block';
  if (constructing || action === 'remove_block') {
    if (options.aiBuildPace === 'off') return reject('Building and block removal are disabled.');
    const waitMs = buildWaitMs(world, name, options.aiBuildPace, now, options.speed);
    if (waitMs > 0) return reject(`Construction cooldown: wait ${Math.ceil(waitMs)} ms.`);
  }
  let cost: 'wood' | 'stone' | undefined;
  if (constructing) {
    if (tile!.structure || tile!.item || occupied(true)) return reject('Construction target is occupied by a structure, resource or resident.');
    if (action === 'build') {
      if (tile!.blocks?.length) return reject('Clear the block stack before placing a structure.');
      const dry = world.board.flat().filter((t) => t.biome !== 'water').length;
      const structures = world.board.flat().filter((t) => t.structure).length;
      if (structures >= Math.floor(dry * (options.aiBuildPace === 'active' ? 0.28 : 0.16))) return reject('Structure density limit reached.');
      cost = STRUCTURE_COSTS[item as Exclude<StructureKind, ''>];
    } else {
      if ((tile!.blocks?.length ?? 0) >= MAX_BLOCK_STACK) return reject('Block stack is already at its maximum height.');
      if (world.board.flat().reduce((sum, t) => sum + (t.blocks?.length ?? 0), 0) >= Math.round(world.size * world.size * 0.55)) return reject('World block limit reached.');
      cost = BLOCK_COSTS[item as VoxelBlockKind];
    }
    if (actor.bag[cost] < 1) return reject(`Not enough ${cost}; gather it first.`);
  }
  if (action === 'remove_block' && (!tile!.blocks?.length || tile!.structure)) return reject('No accessible voxel block to remove.');
  const peer = world.actors.find((a) => a.name === target);
  if (action === 'give') {
    if (!peer || peer.name === name) return reject('Gift target must be another resident.');
    if (Math.hypot(peer.x - actor.x, peer.y - actor.y) > REACH) return reject('Neighbor is too far away. Move within distance 1.5 first.');
    if (actor.bag[item as 'wood' | 'stone'] < 1) return reject(`Not enough ${item} to give.`);
  }
  if (action === 'say' && target === name) return reject('Choose another resident or 모두 as your listener.');
  if (action === 'fish') {
    const ax = Math.round(actor.x), ay = Math.round(actor.y);
    const onSand = world.board[ay]?.[ax]?.biome === 'sand';
    const nearWater = world.board.some((row, ty) => row.some((t, tx) => t.biome === 'water' && Math.hypot(tx - actor.x, ty - actor.y) <= REACH));
    if (!onSand && !nearWater) return reject('Move to the sandy shore or beside water before fishing.');
  }

  // Validation is complete before any state is cloned or mutated.
  const board = world.board.map((row) => row.map((t) => ({ ...t, blocks: t.blocks ? [...t.blocks] : undefined })));
  const actors = world.actors.map((a) => ({ ...a, bag: { ...a.bag }, memory: [...(a.memory ?? [])] }));
  const me = actors.find((a) => a.name === name)!;
  const speechHistory = [...world.speechHistory];
  const changedTile = tile ? board[y!][x!] : undefined;
  let description = '';
  let sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' = 'none';
  let kind: LogEntry['kind'] = 'emote';
  if (action === 'move') {
    me.prevX = me.x; me.prevY = me.y;
    me.facing = Math.atan2(x! - me.x, y! - me.y);
    me.x = x!; me.y = y!;
    me.activity = 'walk'; sound = 'walk'; kind = 'walk';
    description = `(${x}, ${y})로 이동했어요.`;
  } else if (action === 'gather') {
    const material = changedTile!.item as 'wood' | 'stone';
    me.bag[material] += 1; changedTile!.item = '';
    me.activity = 'gather'; sound = 'take'; kind = 'take';
    description = `(${x}, ${y})에서 ${MATERIAL_LABELS[material]} 1개를 주웠어요.`;
  } else if (action === 'build') {
    const structure = item as Exclude<StructureKind, ''>;
    me.bag[cost!] -= 1;
    changedTile!.structure = structure; changedTile!.builtAt = now;
    changedTile!.text = structure === 'sign' ? text : '';
    me.activity = 'build'; sound = 'build'; kind = 'build';
    description = `(${x}, ${y})에 ${STRUCTURE_LABELS[structure]}을 지었어요 (${MATERIAL_LABELS[cost!]} -1).`;
  } else if (action === 'place_block') {
    const block = item as VoxelBlockKind;
    me.bag[cost!] -= 1;
    changedTile!.blocks = [...(changedTile!.blocks ?? []), block]; changedTile!.builtAt = now;
    me.activity = 'build'; sound = 'build'; kind = 'build';
    description = `(${x}, ${y})에 ${VOXEL_BLOCK_LABELS[block]}을 쌓았어요 (${changedTile!.blocks.length}단).`;
  } else if (action === 'remove_block') {
    const block = changedTile!.blocks!.pop()!;
    if (!changedTile!.blocks!.length) changedTile!.blocks = undefined;
    me.bag[BLOCK_COSTS[block]] += 1;
    me.activity = 'build'; sound = 'dismantle'; kind = 'dismantle';
    description = `(${x}, ${y})의 맨 위 ${VOXEL_BLOCK_LABELS[block]}을 제거하고 재료를 회수했어요.`;
  } else if (action === 'give') {
    const material = item as 'wood' | 'stone';
    me.bag[material] -= 1;
    actors.find((a) => a.name === target)!.bag[material] += 1;
    me.activity = 'wave'; sound = 'take'; kind = 'social';
    description = `${target}에게 ${MATERIAL_LABELS[material]} 1개를 주었어요.`;
  } else if (action === 'say') {
    me.activity = 'chat'; kind = 'say'; sound = 'say';
    description = `${target}에게 말했어요: ${text}`;
  } else {
    me.activity = action === 'rest' ? 'sit' : action === 'dance' ? 'dance' : action === 'fish' ? 'fish' : 'idle';
    description = action === 'rest' ? '잠시 쉬기로 했어요.' : action === 'dance' ? '춤을 추기로 했어요.' : action === 'fish' ? '낚시를 하기로 했어요.' : '기다리기로 했어요.';
  }
  if (text.trim() && !(action === 'build' && item === 'sign')) {
    const listener = action === 'say' || action === 'give' ? target! : '모두';
    me.lastSpeech = { text, to: listener, at: now };
    speechHistory.push({
      id: (speechHistory.at(-1)?.id ?? 0) + 1,
      conversationId: Math.max(0, ...speechHistory.map((m) => m.conversationId)) + 1,
      topic: '모델 대화', speaker: name, listener, text, step: world.step + 1,
      source: 'model', requestId: options.requestId,
    });
  }
  if (memory.trim()) me.memory = [...me.memory, memory].slice(-8);
  me.lastAction = description;
  me.lastFeedback = `Executed ${action}. ${description}`;
  me.activityUntil = now + 1800;
  me.nextDecisionAt = now + 1800;
  if (constructing || action === 'remove_block') me.lastBuiltAt = now;
  return {
    accepted: true, description, sound,
    next: {
      ...world, board, actors, step: world.step + 1,
      activeConversation: undefined,
      lastAiBuildAt: constructing || action === 'remove_block' ? now : world.lastAiBuildAt,
      speechHistory: speechHistory.slice(-46),
      logs: [...world.logs.slice(-140), {
        id: (world.logs.at(-1)?.id ?? 0) + 1, step: world.step + 1,
        agent: name, description, kind, source: 'model', requestId: options.requestId,
      }],
    },
  };
}
