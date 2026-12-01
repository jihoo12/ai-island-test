import type { ExecutedResidentAction } from './ai';

export type ResidentName = 'Nori' | 'Mugi' | 'Sora';

export type MaterialKind = '' | 'wood' | 'stone';

export type TileBiome = 'sand' | 'meadow' | 'forest' | 'hill' | 'water';

export type VoxelBlockKind = 'oak' | 'cobble' | 'moss' | 'brick' | 'glow';

export type StructureKind =
  | ''
  | 'path'
  | 'bench'
  | 'sign'
  | 'campfire'
  | 'lantern'
  | 'tree'
  | 'shelter'
  | 'flowerbed'
  | 'cairn'
  | 'well';

export type BuildTool =
  | 'inspect'
  | 'block_oak'
  | 'block_cobble'
  | 'block_moss'
  | 'block_brick'
  | 'block_glow'
  | 'path'
  | 'bench'
  | 'sign'
  | 'campfire'
  | 'lantern'
  | 'tree'
  | 'shelter'
  | 'flowerbed'
  | 'cairn'
  | 'well'
  | 'wood'
  | 'stone'
  | 'erase';

export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night';

export type CameraPreset = 'overview' | 'isometric' | 'close' | 'follow';

export type AutonomyLevel = 'calm' | 'free' | 'lively';

export type AiBuildPace = 'off' | 'relaxed' | 'active';

export type ResidentActivity =
  | 'idle'
  | 'walk'
  | 'sprint'
  | 'gather'
  | 'build'
  | 'sit'
  | 'warm'
  | 'dance'
  | 'wave'
  | 'fish'
  | 'admire'
  | 'chat';

export type ResidentMood = '평온' | '호기심' | '신남' | '창작욕' | '여유';

export interface TileData {
  item: MaterialKind;
  structure: StructureKind;
  text: string;
  variant: number;
  /** Stepped voxel-style terrain height: 0 = shoreline/lowland, 1 = meadow/forest, 2 = highland hill */
  elevation: number;
  biome: TileBiome;
  /** Stackable Minecraft-style voxel blocks placed on top of this tile (bottom -> top, max 6) */
  blocks?: VoxelBlockKind[];
  builtAt?: number;
}

export interface BlockPlanStep {
  x: number;
  y: number;
  block: VoxelBlockKind;
  /** Optional mischievous step: pop the top block right back off! */
  remove?: boolean;
}

export interface BlockProject {
  title: string;
  /** 'architect' = genuine structure attempt; 'weird' = funny/absurd sandbox shenanigans */
  style: 'architect' | 'weird';
  steps: BlockPlanStep[];
  completed: number;
  total: number;
}

export interface ActorData {
  name: ResidentName;
  /** Model-authored private memory; never shared with other residents. */
  memory?: string[];
  /** Last execution outcome is returned to this resident in its next observation. */
  lastFeedback?: string;
  /** Continuous coordinates in grid space (can step outside 0..size-1 onto the surrounding beach & pier) */
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  facing: number;
  bag: {
    wood: number;
    stone: number;
  };
  mood: ResidentMood;
  activity: ResidentActivity;
  activityUntil: number;
  activityTarget?: string;
  /** Ongoing multi-block building attempt or goofy voxel experiment */
  project?: BlockProject;
  lastSpeech?: {
    text: string;
    to?: ResidentName | '모두';
    at: number;
  };
  lastAction?: string;
  /** Timestamp when this resident is ready to decide their next spontaneous action */
  nextDecisionAt: number;
  /** Timestamp of this resident's last AI construction (prevents build spam) */
  lastBuiltAt?: number;
}

export interface LogEntry {
  id: number;
  step: number;
  agent: ResidentName | '자유 건축';
  description: string;
  source?: 'model' | 'user';
  requestId?: string;
  executedAction?: ExecutedResidentAction;
  kind:
    | 'walk'
    | 'take'
    | 'drop'
    | 'build'
    | 'dismantle'
    | 'say'
    | 'social'
    | 'emote'
    | 'user';
}

export interface SignRecord {
  x: number;
  y: number;
  text: string;
}

export interface ConversationTurn {
  speaker: ResidentName;
  listener: ResidentName | '모두';
  text: string;
  emote?: ResidentActivity;
}

export interface ActiveConversation {
  id: number;
  topic: string;
  participants: ResidentName[];
  queue: ConversationTurn[];
  nextTurnAt: number;
  followUpBuild?: Exclude<StructureKind, ''>;
}

export interface ChatMessage {
  source?: 'model';
  requestId?: string;
  id: number;
  conversationId: number;
  topic: string;
  speaker: ResidentName;
  listener: ResidentName | '모두';
  text: string;
  step: number;
}

export interface IslandWorldState {
  seed: number;
  size: number;
  step: number;
  board: TileData[][];
  actors: ActorData[];
  logs: LogEntry[];
  speechHistory: ChatMessage[];
  activeConversation?: ActiveConversation;
  /** Global timestamp of last AI-initiated build to preserve open meadows & calm pacing */
  lastAiBuildAt?: number;
  lastUserAction?: {
    x: number;
    y: number;
    label: string;
    at: number;
  };
}

export interface ProjectedLabel {
  id: string;
  kind: 'speech' | 'resident';
  x: number;
  y: number;
  visible: boolean;
  title: string;
  subtitle?: string;
  recipient?: string;
  body?: string;
  accent?: string;
}

export interface SelectedTarget {
  kind: 'tile' | 'resident';
  x: number;
  y: number;
  residentName?: ResidentName;
}
