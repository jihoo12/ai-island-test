import type { AiTrace } from '../types/ai';

export const MODEL_PRESETS = [
  { model: 'qwen3:0.6b', label: 'Qwen3 0.6B · 기준' },
  { model: 'qwen3:4b', label: 'Qwen3 4B' },
  { model: 'gemma3:4b', label: 'Gemma 3 4B' },
  { model: 'gemma4:e4b', label: 'Gemma 4 E4B' },
] as const;

export function summarizeTracesByModel(traces: readonly AiTrace[]) {
  const byModel = new Map<string, Record<AiTrace['status'], number>>();
  for (const trace of traces) {
    let counts = byModel.get(trace.model);
    if (!counts) {
      counts = { pending: 0, applied: 0, rejected: 0, error: 0, cancelled: 0 };
      byModel.set(trace.model, counts);
    }
    counts[trace.status] += 1;
  }
  return Array.from(byModel, ([model, counts]) => ({ model, ...counts }));
}
