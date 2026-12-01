import { RESIDENT_ACTIONS } from '../types/ai.ts';
import type { ExecutedResidentAction } from '../types/ai.ts';
import type { ActorData, ChatMessage, IslandWorldState, LogEntry, ResidentMood, ResidentName, TileData } from '../types/sandbox.ts';
import { MAX_BLOCK_STACK, RESIDENT_NAMES, STRUCTURE_LABELS, VOXEL_BLOCK_LABELS } from '../sim/sandboxEngine.ts';

export const WORLD_STORAGE_KEY = 'little-island-3d-ollama-v4';
export const LEGACY_WORLD_STORAGE_KEY = 'little-island-3d-sandbox-v3';

const BIOMES = ['sand', 'meadow', 'forest', 'hill', 'water'];
const MOODS: ResidentMood[] = ['평온', '호기심', '신남', '창작욕', '여유'];
const LOG_KINDS = ['walk', 'take', 'drop', 'build', 'dismantle', 'say', 'social', 'emote', 'user'];
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const resident = (value: unknown): value is ResidentName => RESIDENT_NAMES.includes(value as ResidentName);
const requestId = (value: unknown): string | undefined => typeof value === 'string' ? value.slice(0, 120) : undefined;

function restoreTile(value: unknown): TileData | null {
  if (!record(value) || !BIOMES.includes(value.biome as string) ||
    !count(value.elevation) || value.elevation > 2 ||
    typeof value.structure !== 'string' || (value.structure !== '' && !Object.hasOwn(STRUCTURE_LABELS, value.structure)) ||
    !['', 'wood', 'stone'].includes(value.item as string) || typeof value.text !== 'string' || !finite(value.variant) ||
    (value.blocks !== undefined && (!Array.isArray(value.blocks) || value.blocks.length > MAX_BLOCK_STACK ||
      !value.blocks.every((block) => typeof block === 'string' && Object.hasOwn(VOXEL_BLOCK_LABELS, block))))) return null;
  return {
    biome: value.biome as TileData['biome'], elevation: value.elevation,
    structure: value.structure as TileData['structure'], item: value.item as TileData['item'],
    text: value.text.slice(0, 64), variant: Math.max(0, Math.min(1, value.variant)),
    blocks: Array.isArray(value.blocks) && value.blocks.length ? [...value.blocks] as TileData['blocks'] : undefined,
    builtAt: finite(value.builtAt) ? value.builtAt : undefined,
  };
}

function restoreSpeech(value: unknown): ChatMessage | null {
  if (!record(value) || value.source !== 'model' || !resident(value.speaker) ||
    (!resident(value.listener) && value.listener !== '모두') || !count(value.id) || !count(value.conversationId) || !count(value.step) ||
    typeof value.text !== 'string' || !value.text.trim() || value.text.length > 120 || typeof value.topic !== 'string') return null;
  return {
    id: value.id, conversationId: value.conversationId, step: value.step,
    speaker: value.speaker, listener: value.listener, text: value.text,
    topic: value.topic.slice(0, 120), source: 'model', requestId: requestId(value.requestId),
  };
}

function restoreExecutedAction(value: unknown, size: number): ExecutedResidentAction | undefined {
  if (!record(value)) return undefined;
  const action = RESIDENT_ACTIONS.find((entry) => entry === value.action);
  const { x, y, item, target, woodDelta, stoneDelta } = value;
  const coordinatesValid = (x === null && y === null) || (count(x) && x < size && count(y) && y < size);
  const itemValid = item === null || (typeof item === 'string' &&
    (item === 'wood' || item === 'stone' || Object.hasOwn(STRUCTURE_LABELS, item) || Object.hasOwn(VOXEL_BLOCK_LABELS, item)));
  const delta = (n: unknown): n is number => n === -1 || n === 0 || n === 1;
  if (!action || !coordinatesValid || !itemValid ||
    (target !== null && target !== '모두' && !resident(target)) || !delta(woodDelta) || !delta(stoneDelta)) return undefined;
  return { action, x, y, item, target, woodDelta, stoneDelta };
}

function restoreLog(value: unknown, legacy: boolean, size: number): LogEntry | null {
  if (!record(value) || !count(value.id) || !count(value.step) ||
    (!resident(value.agent) && value.agent !== '자유 건축') || typeof value.description !== 'string' ||
    !LOG_KINDS.includes(value.kind as string)) return null;
  if (legacy ? value.agent !== '자유 건축' : value.source !== 'model' && value.source !== 'user') return null;
  return {
    id: value.id, step: value.step, agent: value.agent, description: value.description.slice(0, 500),
    kind: value.kind as LogEntry['kind'], source: legacy ? 'user' : value.source as LogEntry['source'],
    requestId: legacy ? undefined : requestId(value.requestId),
    executedAction: !legacy && value.source === 'model' && resident(value.agent)
      ? restoreExecutedAction(value.executedAction, size) : undefined,
  };
}

function uniqueById<T extends { id: number }>(values: T[]): T[] {
  return [...new Map(values.map((value) => [value.id, value])).values()].sort((a, b) => a.id - b.id);
}

/** Restore terrain and verifiable message records, never scripted queues or old animations. */
export function restoreSavedWorld(raw: string, legacy = false, now = Date.now()): IslandWorldState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!record(parsed) || ![12, 16, 24].includes(parsed.size as number) || !finite(parsed.seed) ||
      !Array.isArray(parsed.board) || parsed.board.length !== parsed.size ||
      !Array.isArray(parsed.actors) || parsed.actors.length !== RESIDENT_NAMES.length) return null;
    const size = parsed.size as number;
    const board: TileData[][] = [];
    for (const row of parsed.board) {
      if (!Array.isArray(row) || row.length !== size) return null;
      const tiles = row.map(restoreTile);
      if (tiles.some((tile) => !tile)) return null;
      board.push(tiles as TileData[]);
    }

    const names = new Set<ResidentName>();
    const occupied = new Set<string>();
    const actors: ActorData[] = [];
    for (const actor of parsed.actors) {
      if (!record(actor) || !resident(actor.name) || names.has(actor.name) || !finite(actor.x) || !finite(actor.y) ||
        !record(actor.bag) || !count(actor.bag.wood) || !count(actor.bag.stone)) return null;
      names.add(actor.name);
      // Legacy residents could be off-grid on the decorative pier, inside a new block,
      // or mid-animation. Place them at the nearest free walkable tile deterministically.
      let position: { x: number; y: number; distance: number } | undefined;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const tile = board[y][x];
        if (tile.biome === 'water' || tile.blocks?.length || occupied.has(`${x},${y}`) ||
          (tile.structure && tile.structure !== 'path' && tile.structure !== 'flowerbed')) continue;
        const distance = Math.hypot(x - actor.x, y - actor.y);
        if (!position || distance < position.distance) position = { x, y, distance };
      }
      if (!position) return null;
      const { x, y } = position;
      occupied.add(`${x},${y}`);
      actors.push({
        name: actor.name, x, y, prevX: x, prevY: y,
        facing: finite(actor.facing) ? actor.facing : 0,
        bag: { wood: actor.bag.wood, stone: actor.bag.stone },
        mood: MOODS.includes(actor.mood as ResidentMood) ? actor.mood as ResidentMood : '평온',
        activity: 'idle', activityUntil: now, nextDecisionAt: now,
        lastBuiltAt: finite(actor.lastBuiltAt) ? Math.min(now, actor.lastBuiltAt) : undefined,
        memory: legacy ? [] : (Array.isArray(actor.memory) ? actor.memory : [])
          .filter((entry): entry is string => typeof entry === 'string').slice(-8).map((entry) => entry.slice(0, 160)),
        lastFeedback: !legacy && typeof actor.lastFeedback === 'string' ? actor.lastFeedback.slice(0, 500) : undefined,
      });
    }
    const speechHistory = legacy ? [] : uniqueById((Array.isArray(parsed.speechHistory) ? parsed.speechHistory : [])
      .map(restoreSpeech).filter((entry): entry is ChatMessage => entry !== null)).slice(-46);
    const logs = uniqueById((Array.isArray(parsed.logs) ? parsed.logs : [])
      .map((entry) => restoreLog(entry, legacy, size)).filter((entry): entry is LogEntry => entry !== null)).slice(-140);
    const lastUser = parsed.lastUserAction;
    const lastUserAction = record(lastUser) && count(lastUser.x) && lastUser.x < size && count(lastUser.y) && lastUser.y < size &&
      typeof lastUser.label === 'string' && finite(lastUser.at)
      ? { x: lastUser.x, y: lastUser.y, label: lastUser.label.slice(0, 120), at: lastUser.at } : undefined;
    return {
      seed: parsed.seed, size, board, actors, speechHistory, logs,
      step: count(parsed.step) ? parsed.step : 0,
      lastAiBuildAt: finite(parsed.lastAiBuildAt) ? Math.min(now, parsed.lastAiBuildAt) : undefined,
      lastUserAction,
    };
  } catch {
    return null;
  }
}
