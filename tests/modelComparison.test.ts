import assert from 'node:assert/strict';
import test from 'node:test';
import { MODEL_PRESETS, summarizeTracesByModel } from '../src/ai/modelComparison.ts';
import type { AiTrace } from '../src/types/ai.ts';

function trace(model: string, status: AiTrace['status'], attempt: 1 | 2 = 1): AiTrace {
  return { id: 'trace', model, status, resident: 'Nori', at: 0, input: '', attempt };
}

test('presets keep the Qwen3 and Gemma 3 baselines and expose the Gemma 4 E4B tag', () => {
  assert.deepEqual(MODEL_PRESETS.map((p) => p.model), ['qwen3:0.6b', 'qwen3:4b', 'gemma3:4b', 'gemma4:e4b']);
});

test('each trace is counted under its request model, including retries and custom tags', () => {
  assert.deepEqual(summarizeTracesByModel([
    trace('qwen3:0.6b', 'rejected'),
    trace('qwen3:0.6b', 'applied', 2),
    trace('qwen3:4b', 'applied'),
    trace('qwen3:4b', 'pending'),
    trace('custom:tag', 'cancelled'),
  ]), [
    { model: 'qwen3:0.6b', applied: 1, rejected: 1, error: 0, cancelled: 0, pending: 0 },
    { model: 'qwen3:4b', applied: 1, rejected: 0, error: 0, cancelled: 0, pending: 1 },
    { model: 'custom:tag', applied: 0, rejected: 0, error: 0, cancelled: 1, pending: 0 },
  ]);
  assert.deepEqual(summarizeTracesByModel([]), []);
});
