export type ResidentName = 'Nori' | 'Mugi' | 'Sora';

export type MaterialKind = '' | 'wood' | 'stone';

export type StructureKind =
  | ''
  | 'path'
  | 'bench'
  | 'sign'
  | 'campfire'
  | 'lantern'
  | 'tree'
  | 'shelter';

export type BuildTool =
  | 'inspect'
  | 'path'
  | 'bench'
  | 'sign'
  | 'campfire'
  | 'lantern'
  | 'tree'
  | 'shelter'
  | 'wood'
  | 'stone'
  | 'erase';

export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night';

export type CameraPreset = 'overview' | 'isometric' | 'close' | 'follow';

export type AppViewMode = 'sandbox3d' | 'storm';

export interface TileData {
  item: MaterialKind;
  structure: StructureKind;
  text: string;
  variant: number;
  builtAt?: number;
}

export interface ActorData {
  name: ResidentName;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  facing: number; // radians around Y
  bag: {
    wood: number;
    stone: number;
  };
  lastSpeech?: {
    text: string;
    at: number;
  };
  lastAction?: string;
}

export interface LogEntry {
  id: number;
  step: number;
  round: number;
  agent: ResidentName | '자유 건축';
  description: string;
  kind: 'walk' | 'take' | 'drop' | 'build' | 'dismantle' | 'say' | 'wait' | 'user';
}

export interface SignRecord {
  x: number;
  y: number;
  text: string;
}

export interface IslandWorldState {
  seed: number;
  size: number;
  step: number;
  round: number;
  board: TileData[][];
  actors: ActorData[];
  logs: LogEntry[];
  speechHistory: Array<{ agent: ResidentName; text: string; step: number }>;
}

export interface ProjectedLabel {
  id: string;
  kind: 'speech' | 'resident' | 'sign';
  x: number;
  y: number;
  visible: boolean;
  title: string;
  body?: string;
  accent?: string;
}

export interface SelectedTarget {
  kind: 'tile' | 'resident';
  x: number;
  y: number;
  residentName?: ResidentName;
}

// Storm Island Mode types (faithful port of island.py)
export type StormPolicy = 'smart' | 'hints' | 'random';

export interface StormAgent {
  name: ResidentName;
  food: number;
  wood: number;
  missed: number;
}

export interface StormStepLog {
  id: number;
  turn: number;
  text: string;
  kind: 'action' | 'meal' | 'result';
}

export interface StormResult {
  seed: number;
  policy: StormPolicy;
  survivors: ResidentName[];
  shelter: number;
  shelterGoal: number;
  shares: number;
  actions: number;
  agents: StormAgent[];
}
