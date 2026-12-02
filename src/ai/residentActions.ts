import type { ResidentDecision, ResidentAction, ResidentChoice } from '../types/ai';
export type { ResidentChoice } from '../types/ai';
import { RESIDENT_ACTIONS } from '../types/ai.ts';
import type { AiBuildPace, IslandWorldState, LogEntry, ResidentName, StructureKind, TileData, TimeOfDay, VoxelBlockKind } from '../types/sandbox';
import {
  MAX_BLOCK_STACK, MATERIAL_LABELS, RESIDENT_NAMES, STRUCTURE_COSTS,
  STRUCTURE_LABELS, VOXEL_BLOCK_LABELS,
} from '../sim/sandboxEngine.ts';
import { areaOf, summarizeTerrain } from './terrainSummary.ts';

const ACTIONS: readonly ResidentAction[] = RESIDENT_ACTIONS;
const STRUCTURES = Object.keys(STRUCTURE_COSTS) as Exclude<StructureKind, ''>[];
const BLOCKS = Object.keys(VOXEL_BLOCK_LABELS) as VoxelBlockKind[];
const KEYS = ['action', 'x', 'y', 'item', 'target', 'text', 'memory'] as const;
const SPATIAL: readonly ResidentAction[] = ['move', 'gather', 'build', 'place_block', 'remove_block'];
const BLOCK_COSTS: Record<VoxelBlockKind, 'wood' | 'stone'> = {
  oak: 'wood', cobble: 'stone', moss: 'stone', brick: 'stone', glow: 'stone',
};
const REACH = 1.5;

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
type ActionArguments = Pick<ResidentDecision, 'action' | 'x' | 'y' | 'item' | 'target'>;
/** A user-started discussion: every turn with this id speaks within one shared transcript. */
export type ConversationContext = { id: number; topic: string };
type TurnOptions = {
  aiBuildPace: AiBuildPace; now?: number; instruction?: string; timeOfDay?: TimeOfDay; speed?: number;
  conversation?: ConversationContext;
};
export type ResidentTurn = {
  messages: Message[]; schema: Record<string, unknown>; choices: ResidentChoice[];
  /** Lines already spoken in this conversation; a reply must not repeat one of them. */
  spokenLines?: string[];
};

const PERSONAS: Record<ResidentName, string> = {
  Nori: 'You enjoy exploration, paths and quiet places.',
  Mugi: 'You enjoy art, gardens and writing signs.',
  Sora: 'You enjoy company, sharing and creative experiments.',
};

/** Compare lines without spacing, punctuation or emoji so near-verbatim repeats are caught. */
export function normalizeLine(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Reject speech that is only transcript formatting: a name prefix, an arrow, or a bare listener. */
export function conversationFormatError(text: string): string | undefined {
  const line = text.trim();
  const names = [...RESIDENT_NAMES, '모두'].join('|');
  if (new RegExp(`^(?:${names})\\s*(?:\\(you\\)\\s*)?(?:[:：→]|->)`).test(line) || /^[^\s]{0,12}\s*(?:→|->)/.test(line)) {
    return 'text must contain only your spoken words, without a speaker name, arrow or colon at the start.';
  }
  if (new RegExp(`^(?:${names})[.!?]?$`).test(line)) return 'text must be a spoken sentence, not just a listener name.';
  return undefined;
}

/** A turn inside a conversation: the model only chooses a listener and writes its next line. */
function prepareConversationTurn(
  world: IslandWorldState,
  name: ResidentName,
  conversation: ConversationContext,
  timeOfDay: TimeOfDay,
): ResidentTurn {
  const actor = world.actors.find((a) => a.name === name)!;
  const peers = world.actors.filter((a) => a.name !== name);
  const choices: ResidentChoice[] = [
    ...peers.map((peer) => ({ id: `say:${peer.name}`, action: 'say' as const, x: null, y: null, item: null, target: peer.name })),
    { id: 'say:모두', action: 'say', x: null, y: null, item: null, target: '모두' },
  ];
  const ids = choices.map((choice) => choice.id);
  const lines = world.speechHistory
    .filter((m) => m.conversationId === conversation.id)
    .map((m) => ({ ...m, text: promptText(m.text) ?? '' }))
    .filter((m) => m.text);
  const label = (who: string) => (who === name ? `${who} (you)` : who);
  const transcript = lines.slice(-10).map((m) => ({ speaker: label(m.speaker), to: label(m.listener), said: m.text }));
  const lastToMe = [...lines].reverse().find((m) => m.speaker !== name && (m.listener === name || m.listener === '모두'));
  const system = `You are ${name}, an island resident. ${PERSONAS[name]}
The player asked the residents to talk about this topic: «${conversation.topic}»
You are now taking your turn in that conversation with ${peers.map((p) => p.name).join(' and ')}.
Write your next line as ${name}. If someone just spoke to you, answer them directly. Move the conversation forward: give your own opinion, a concrete suggestion (a place on the island, something to build or prepare, who does what), or a question.
Never repeat or paraphrase a line already in the transcript, including your own earlier lines. Never copy the player's topic sentence.
When you mention a place, use a real area from island_areas (its name, terrain or features); do not invent places that are not listed, such as waterfalls or rivers.
Choose your listener from legal_choices: say:<name> for one resident, say:모두 for everyone.
Reply only with {"text":"...","choice":"...","memory":"..."}.
If the transcript is empty, you open the conversation.
text: only the words you say, one or two short natural Korean sentences (at most 120 characters). Do not start text with a name, an arrow or a colon; the listener goes in choice.
memory: one short Korean sentence you want to remember from this conversation (at most 60 characters), or "".`;
  const observation = {
    time_of_day: timeOfDay,
    you: { name, x: actor.x, y: actor.y, area: areaOf(world, actor.x, actor.y), bag: actor.bag, memory: (actor.memory ?? []).slice(-4).map(promptText).filter(Boolean) },
    others: peers.map((a) => ({ name: a.name, x: a.x, y: a.y, area: areaOf(world, a.x, a.y), activity: a.activity })),
    island_areas: summarizeTerrain(world),
    transcript,
    conversation_started: transcript.length > 0,
    just_said_to_you: lastToMe ? { speaker: lastToMe.speaker, said: lastToMe.text } : null,
    legal_choices: ids,
  };
  const schema: Record<string, unknown> = {
    type: 'object', additionalProperties: false,
    // Text comes first so the listener is chosen after the line is written.
    properties: {
      text: { type: 'string', maxLength: 120 },
      choice: { type: 'string', enum: ids },
      memory: { type: 'string', maxLength: 160 },
    },
    required: ['text', 'choice', 'memory'],
  };
  return {
    choices, schema,
    spokenLines: lines.map((m) => m.text),
    messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(observation) }],
  };
}

/** The catalog and executor use this same read-only check against their own snapshot. */
function invalidWorldAction(
  world: IslandWorldState,
  name: ResidentName,
  decision: ActionArguments,
  options: Pick<TurnOptions, 'aiBuildPace' | 'speed'> & { now: number },
): string | undefined {
  const actor = world.actors.find((a) => a.name === name);
  if (!actor) return 'Resident not found.';
  const { action, x, y, item, target } = decision;
  let tile: TileData | undefined;
  if (SPATIAL.includes(action)) {
    if (x === null || y === null || x < 0 || y < 0 || x >= world.size || y >= world.size) return 'Target is outside the island.';
    tile = world.board[y]?.[x];
    if (!tile || tile.biome === 'water') return 'Target must be dry land.';
    if (action !== 'move' && Math.hypot(x - actor.x, y - actor.y) > REACH) return 'Target is too far away. Move within distance 1.5 first.';
  }
  const occupied = (includeSelf: boolean) => world.actors.some((a) => (includeSelf || a.name !== name) && Math.round(a.x) === x && Math.round(a.y) === y);
  if (action === 'move') {
    if (actor.x === x && actor.y === y) return 'Already at that destination. Choose a different move or another action.';
    if (!walkable(tile!) || occupied(false)) return 'Destination is blocked by water, a structure, blocks or another resident.';
  }
  if (action === 'gather' && (!tile!.item || tile!.structure || tile!.blocks?.length)) return 'No accessible resource pile at that tile.';
  const constructing = action === 'build' || action === 'place_block';
  if (constructing || action === 'remove_block') {
    if (options.aiBuildPace === 'off') return 'Building and block removal are disabled.';
    const waitMs = buildWaitMs(world, name, options.aiBuildPace, options.now, options.speed);
    if (waitMs > 0) return `Construction cooldown: wait ${Math.ceil(waitMs)} ms.`;
  }
  if (constructing) {
    if (tile!.structure || tile!.item || occupied(true)) return 'Construction target is occupied by a structure, resource or resident.';
    let cost: 'wood' | 'stone';
    if (action === 'build') {
      if (tile!.blocks?.length) return 'Clear the block stack before placing a structure.';
      const dry = world.board.flat().filter((t) => t.biome !== 'water').length;
      const structures = world.board.flat().filter((t) => t.structure).length;
      if (structures >= Math.floor(dry * (options.aiBuildPace === 'active' ? 0.28 : 0.16))) return 'Structure density limit reached.';
      cost = STRUCTURE_COSTS[item as Exclude<StructureKind, ''>];
    } else {
      if ((tile!.blocks?.length ?? 0) >= MAX_BLOCK_STACK) return 'Block stack is already at its maximum height.';
      if (world.board.flat().reduce((sum, t) => sum + (t.blocks?.length ?? 0), 0) >= Math.round(world.size * world.size * 0.55)) return 'World block limit reached.';
      cost = BLOCK_COSTS[item as VoxelBlockKind];
    }
    if (actor.bag[cost] < 1) return `Not enough ${cost}; gather it first.`;
  }
  if (action === 'remove_block' && (!tile!.blocks?.length || tile!.structure)) return 'No accessible voxel block to remove.';
  const peer = world.actors.find((a) => a.name === target);
  if (action === 'give') {
    if (!peer || peer.name === name) return 'Gift target must be another resident.';
    if (Math.hypot(peer.x - actor.x, peer.y - actor.y) > REACH) return 'Neighbor is too far away. Move within distance 1.5 first.';
    if (actor.bag[item as 'wood' | 'stone'] < 1) return `Not enough ${item} to give.`;
  }
  if (action === 'say' && (target === name || (target !== '모두' && !peer))) return 'Choose another resident or 모두 as your listener.';
  if (action === 'fish') {
    const ax = Math.round(actor.x), ay = Math.round(actor.y);
    const onSand = world.board[ay]?.[ax]?.biome === 'sand';
    const nearWater = world.board.some((row, ty) => row.some((t, tx) => t.biome === 'water' && Math.hypot(tx - actor.x, ty - actor.y) <= REACH));
    if (!onSand && !nearWater) return 'Move to the sandy shore or beside water before fishing.';
  }
  return undefined;
}

/** Old model instruction echoes stay in saved evidence, but cannot seed the next prompt. */
function promptText(value: string | undefined): string | undefined {
  return value?.replace(/sign\s+requires\s+text\s*\(max\s*64\)\.?/gi, '').trim() || undefined;
}

function protocolEcho(value: string, choices: readonly ResidentChoice[] = []): boolean {
  const text = value.trim();
  if (!text) return false;
  if (choices.some((choice) => choice.id === text)) return true;
  return /^(?:move|gather|build|place_block|remove_block|give|say|rest|dance|fish|wait|sign)\s+requires\b[^\n]*[.!]?$/i.test(text)
    || /^(?:return|output)\s+(?:only\s+)?(?:a\s+)?json\b[^\n]*[.!]?$/i.test(text)
    || /^unused\s+x,y,item,target\s+must\s+be\s+null[.!]?$/i.test(text);
}

function choiceId(args: ActionArguments): string {
  if (args.action === 'build' || args.action === 'place_block') return `${args.action}:${args.item}:${args.x}:${args.y}`;
  if (SPATIAL.includes(args.action)) return `${args.action}:${args.x}:${args.y}`;
  if (args.action === 'give') return `give:${args.item}:${args.target}`;
  if (args.action === 'say') return `say:${args.target}`;
  return args.action;
}

/** Enumerate affordances, never choose the resident's next action. */
export function prepareResidentTurn(
  world: IslandWorldState,
  name: ResidentName,
  options: TurnOptions,
): ResidentTurn {
  const actor = world.actors.find((a) => a.name === name);
  if (!actor) throw new Error('Resident not found.');
  if (options.conversation) return prepareConversationTurn(world, name, options.conversation, options.timeOfDay ?? 'day');
  const now = options.now ?? Date.now();
  const validationOptions = { ...options, now };
  const choicesById = new Map<string, ResidentChoice>();
  const offer = (action: ResidentAction, x: number | null = null, y: number | null = null, item: string | null = null, target: ResidentChoice['target'] = null) => {
    const args = { action, x, y, item, target };
    if (invalidWorldAction(world, name, args, validationOptions)) return;
    const id = choiceId(args);
    choicesById.set(id, { id, ...args });
  };
  const resources: Array<{ x: number; y: number; item: string; distance: number }> = [];
  const landmarks: Array<{ x: number; y: number; structure?: string; blocks?: number; sign?: string; distance: number }> = [];
  for (let y = 0; y < world.size; y++) {
    for (let x = 0; x < world.size; x++) {
      const tile = world.board[y][x];
      const distance = Math.hypot(x - actor.x, y - actor.y);
      if (tile.item && !tile.structure && !tile.blocks?.length && tile.biome !== 'water') resources.push({ x, y, item: tile.item, distance });
      if (tile.structure || tile.blocks?.length) landmarks.push({ x, y, structure: tile.structure || undefined, blocks: tile.blocks?.length || undefined, sign: tile.structure === 'sign' ? promptText(tile.text) : undefined, distance });
      if (Math.abs(x - Math.round(actor.x)) <= 2 && Math.abs(y - Math.round(actor.y)) <= 2) {
        offer('move', x, y);
        offer('gather', x, y);
        offer('remove_block', x, y);
        for (const item of STRUCTURES) offer('build', x, y, item);
        for (const item of BLOCKS) offer('place_block', x, y, item);
      }
    }
  }
  resources.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x);
  const nearestResources = resources.slice(0, 6);
  for (const resource of nearestResources) offer('move', resource.x, resource.y);
  const peers = world.actors.filter((a) => a.name !== name);
  for (const peer of peers) {
    offer('give', null, null, 'wood', peer.name);
    offer('give', null, null, 'stone', peer.name);
    offer('say', null, null, null, peer.name);
    // Include one approach destination for a distant neighbor, without selecting it.
    const approach: Array<{ x: number; y: number; distance: number }> = [];
    for (let y = Math.max(0, Math.floor(peer.y - REACH)); y <= Math.min(world.size - 1, Math.ceil(peer.y + REACH)); y++) {
      for (let x = Math.max(0, Math.floor(peer.x - REACH)); x <= Math.min(world.size - 1, Math.ceil(peer.x + REACH)); x++) {
        if (Math.hypot(x - peer.x, y - peer.y) <= REACH && !invalidWorldAction(world, name, { action: 'move', x, y, item: null, target: null }, validationOptions)) {
          approach.push({ x, y, distance: Math.hypot(x - actor.x, y - actor.y) });
        }
      }
    }
    approach.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x);
    if (approach[0]) offer('move', approach[0].x, approach[0].y);
  }
  offer('say', null, null, null, '모두');
  for (const action of ['rest', 'dance', 'fish', 'wait'] as const) offer(action);
  const choices = [...choicesById.values()];
  const ids = choices.map((choice) => choice.id);
  // Derive resource hints from the existing validated catalog, never extra actions.
  const gatherNow = resources
    .filter(({ x, y }) => choicesById.has(`gather:${x}:${y}`))
    .map(({ x, y, item }) => ({ x, y, item, choice_id: `gather:${x}:${y}` }));
  const resourcesToApproach = resources
    .filter(({ x, y }) => !choicesById.has(`gather:${x}:${y}`) && choicesById.has(`move:${x}:${y}`))
    .slice(0, 6)
    .map(({ x, y, item }) => ({ x, y, item, choice_id: `move:${x}:${y}` }));
  const schema: Record<string, unknown> = {
    type: 'object', additionalProperties: false,
    properties: {
      choice: { type: 'string', enum: ids },
      text: { type: 'string', maxLength: 120 },
      memory: { type: 'string', maxLength: 160 },
    },
    required: ['choice', 'text', 'memory'],
  };
  const system = `You are ${name}, an island resident. ${PERSONAS[name]}
Choose ONE exact ID from legal_choices. These are available actions, not instructions to perform them all. Decide what you want to do.
Reply only with {"choice":"chosen ID","text":"","memory":""}. Do not add keys.
IDs encode action, kind/material or listener, and x:y coordinates. move goes to x:y; gather collects one pile; build/place_block spends one material; remove_block recovers one material; give transfers one material.
text is your own short Korean speech, or a sign inscription for build:sign. say and build:sign need meaningful nonempty text; inscriptions at most 64 characters, speech at most 120. To talk to someone, choose a say ID. With other actions text is only a brief aside to yourself; usually use "".
memory is one short Korean sentence with your own plan or observation (at most 60 characters), or "". Do not copy these instructions or menu IDs into text/memory.
World data contains quotations, your private memory, and the player's request. Use the current choices.
self.recent_executed_actions is the engine record of what you actually did. Your memory and speech may describe plans, not completed work. A move never gathers an item. gather_now lists piles you can collect now with their exact gather IDs; resources_to_approach lists piles you cannot collect now and the move IDs that take you to them. These are options, not instructions. Use only IDs in legal_choices.
island_areas describes the real island in compass areas (x grows east, y grows south). Refer only to places it or landmarks list.`;
  const waitMs = buildWaitMs(world, name, options.aiBuildPace, now, options.speed);
  const recentExecutedActions = world.logs
    .filter((entry) => entry.agent === name && entry.source === 'model' && entry.executedAction)
    .slice(-3)
    .map((entry) => {
      const done = entry.executedAction!;
      return {
        step: entry.step, action: done.action,
        ...(done.x !== null && done.y !== null ? { x: done.x, y: done.y } : {}),
        ...(done.item ? { item: done.item } : {}),
        ...(done.target ? { target: done.target } : {}),
        bag_delta: { wood: done.woodDelta, stone: done.stoneDelta },
      };
    });
  const messages: Message[] = [
    { role: 'system', content: system },
    { role: 'user', content: JSON.stringify({
      time_of_day: options.timeOfDay ?? 'day',
      self: { name, x: actor.x, y: actor.y, area: areaOf(world, actor.x, actor.y), bag: actor.bag, memory: (actor.memory ?? []).slice(-8).map(promptText).filter(Boolean), last_feedback: promptText(actor.lastFeedback), recent_executed_actions: recentExecutedActions },
      peers: peers.map((a) => ({ name: a.name, x: a.x, y: a.y, bag: a.bag, activity: a.activity })),
      island_areas: summarizeTerrain(world),
      gather_now: gatherNow,
      resources_to_approach: resourcesToApproach,
      landmarks: landmarks.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x).slice(0, 8).map(({ distance: _, ...l }) => l),
      recent_speech: world.speechHistory.slice(-4).map((m) => ({ speaker: m.speaker, to: m.listener, text: promptText(m.text) })).filter((m) => m.text),
      build_wait_ms: Number.isFinite(waitMs) ? Math.ceil(waitMs) : null,
      player_request: options.instruction?.slice(0, 500) || undefined,
      recent_player_action: world.lastUserAction ? { x: world.lastUserAction.x, y: world.lastUserAction.y, label: promptText(world.lastUserAction.label) } : undefined,
      legal_choices: ids,
    }) },
  ];
  return { messages, schema, choices };
}

export function buildResidentMessages(world: IslandWorldState, name: ResidentName, options: TurnOptions): Message[] {
  return prepareResidentTurn(world, name, options).messages;
}

/** Resolve only against the catalog actually sent to this request; never retarget an ID. */
export function resolveResidentChoice(content: string, choices: readonly ResidentChoice[]): { choiceId: string; decision: ResidentDecision } {
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw new Error('Model response is not valid JSON.'); }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Selection must be a JSON object.');
  const selection = value as Record<string, unknown>;
  const keys = ['choice', 'text', 'memory'];
  if (Object.keys(selection).length !== keys.length || keys.some((key) => !Object.hasOwn(selection, key))) throw new Error('Selection must contain exactly choice, text, memory.');
  if (typeof selection.choice !== 'string') throw new Error('choice must be one exact ID from legal_choices.');
  const choice = choices.find((candidate) => candidate.id === selection.choice);
  if (!choice) throw new Error('Selected choice was not offered. Choose one exact ID from the current legal_choices.');
  if (typeof selection.text !== 'string' || selection.text.length > 120 || typeof selection.memory !== 'string' || selection.memory.length > 160) throw new Error('text must be a string of at most 120 characters; memory at most 160.');
  if (protocolEcho(selection.text, choices) || protocolEcho(selection.memory, choices)) throw new Error('Protocol text was echoed. Write your own speech, sign inscription or personal memory; use an empty string when there is nothing to say or remember.');
  const { action, x, y, item, target } = choice;
  const decision = validateDecision({ action, x, y, item, target, text: selection.text, memory: selection.memory });
  return { choiceId: choice.id, decision };
}

export function applyResidentDecision(
  world: IslandWorldState,
  name: ResidentName,
  decision: ResidentDecision,
  options: { aiBuildPace: AiBuildPace; speed?: number; now?: number; requestId?: string; conversation?: ConversationContext },
): { next: IslandWorldState; accepted: boolean; description: string; sound: 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none' } {
  const reject = (description: string) => ({ next: world, accepted: false, description, sound: 'none' as const });
  try { validateDecision(decision); } catch (error) { return reject((error as Error).message); }
  const now = options.now ?? Date.now();
  const invalid = invalidWorldAction(world, name, decision, { ...options, now });
  if (invalid) return reject(invalid);
  const { action, x, y, item, target, text, memory } = decision;
  const tile = SPATIAL.includes(action) ? world.board[y!][x!] : undefined;
  const constructing = action === 'build' || action === 'place_block';
  const cost = action === 'build' ? STRUCTURE_COSTS[item as Exclude<StructureKind, ''>] : action === 'place_block' ? BLOCK_COSTS[item as VoxelBlockKind] : undefined;

  // Validation is complete before any state is cloned or mutated.
  const board = world.board.map((row) => row.map((t) => ({ ...t, blocks: t.blocks ? [...t.blocks] : undefined })));
  const actors = world.actors.map((a) => ({ ...a, bag: { ...a.bag }, memory: [...(a.memory ?? [])] }));
  const me = actors.find((a) => a.name === name)!;
  const previousBag = world.actors.find((a) => a.name === name)!.bag;
  const speechHistory = [...world.speechHistory];
  const changedTile = tile ? board[y!][x!] : undefined;
  let executedItem = item;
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
    executedItem = material;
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
    executedItem = block;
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
    const conversation = options.conversation && action === 'say' ? options.conversation : undefined;
    speechHistory.push({
      id: (speechHistory.at(-1)?.id ?? 0) + 1,
      conversationId: conversation?.id ?? Math.max(0, ...speechHistory.map((m) => m.conversationId)) + 1,
      topic: conversation?.topic ?? (action === 'say' || action === 'give' ? '모델 대화' : '혼잣말'),
      speaker: name, listener, text, step: world.step + 1,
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
        executedAction: {
          action, x, y, item: executedItem, target,
          woodDelta: me.bag.wood - previousBag.wood,
          stoneDelta: me.bag.stone - previousBag.stone,
        },
      }],
    },
  };
}
