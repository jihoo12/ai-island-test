import type { ResidentName } from './sandbox';

export type ResidentAction =
  | 'move' | 'gather' | 'build' | 'place_block' | 'remove_block'
  | 'give' | 'say' | 'rest' | 'dance' | 'fish' | 'wait';

/** Every decision is model-authored. Unused action arguments must be null. */
export interface ResidentDecision {
  action: ResidentAction;
  x: number | null;
  y: number | null;
  item: string | null;
  target: ResidentName | '모두' | null;
  text: string;
  memory: string;
}

export interface AiSettings {
  model: string;
  endpoint: string;
  timeoutMs: number;
}

export interface AiTrace {
  id: string;
  resident: ResidentName;
  at: number;
  status: 'pending' | 'applied' | 'rejected' | 'error' | 'cancelled';
  model: string;
  input: string;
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
