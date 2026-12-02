import type { ResidentName } from './sandbox';

export const RESIDENT_ACTIONS = [
  'move', 'gather', 'build', 'place_block', 'remove_block',
  'give', 'say', 'rest', 'dance', 'fish', 'wait',
] as const;

export type ResidentAction = typeof RESIDENT_ACTIONS[number];

/** Engine-confirmed action only; never includes model-authored text or memory. */
export interface ExecutedResidentAction {
  action: ResidentAction;
  x: number | null;
  y: number | null;
  item: string | null;
  target: ResidentName | '모두' | null;
  woodDelta: number;
  stoneDelta: number;
}

/** An available action with fixed arguments; the model chooses its exact ID. */
export interface ResidentChoice {
  id: string;
  action: ResidentAction;
  x: number | null;
  y: number | null;
  item: string | null;
  target: ResidentName | '모두' | null;
}

/** Exact arguments of the model's selected action, plus its unmodified text. */
export interface ResidentDecision {
  action: ResidentAction;
  x: number | null;
  y: number | null;
  item: string | null;
  target: ResidentName | '모두' | null;
  text: string;
  memory: string;
}

export type ActionCategory = 'explore' | 'gather' | 'build' | 'social' | 'rest';
export type SelectionMode = 'flat' | 'two-stage';

export interface CategoryTrace {
  available: ActionCategory[];
  input: string;
  selected?: ActionCategory;
  model?: string;
  response?: string;
  rawResponse?: string;
  durationMs?: number;
  result?: string;
}

export interface AiSettings {
  model: string;
  endpoint: string;
  timeoutMs: number;
  selectionMode?: SelectionMode;
}

export interface AiTrace {
  id: string;
  resident: ResidentName;
  at: number;
  status: 'pending' | 'applied' | 'rejected' | 'error' | 'cancelled';
  model: string;
  input: string;
  /** Catalog used by this exact request, retained even when the world changes. */
  offeredChoices?: ResidentChoice[];
  choiceId?: string;
  protocol?: 'legal-choice-v1' | 'legal-choice-two-stage-v1' | 'conversation-v1';
  category?: CategoryTrace;
  attempt?: 1 | 2;
  retryOf?: string;
  rawResponse?: string;
  response?: string;
  decision?: ResidentDecision;
  result?: string;
  durationMs?: number;
  promptTokens?: number;
  outputTokens?: number;
}

export interface AiRuntimeStatus {
  phase: 'stopped' | 'thinking' | 'ready' | 'error';
  resident?: ResidentName;
  error?: string;
  completed: number;
}
