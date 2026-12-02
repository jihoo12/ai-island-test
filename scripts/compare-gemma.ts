import { parseArgs } from 'node:util';
import { ResidentAgentRunner } from '../src/ai/residentAgent.ts';
import { createInitialWorld, RESIDENT_NAMES } from '../src/sim/sandboxEngine.ts';
import type { AiTrace } from '../src/types/ai.ts';

const models = ['gemma3:4b', 'gemma4:e4b'] as const;
type Model = typeof models[number];

function integer(raw: string, min: number, max: number, option: string) {
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${option} must be an integer from ${min} to ${max}`);
  }
  return value;
}

async function compare() {
  const { values } = parseArgs({
    options: {
      model: { type: 'string' },
      turns: { type: 'string', default: '12' },
      seed: { type: 'string', default: '42' },
      port: { type: 'string', default: '11434' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) {
    console.log('npm run compare:gemma -- [--model gemma3:4b|gemma4:e4b] [--turns 12] [--seed 42] [--port 11434]');
    return;
  }
  const turns = integer(values.turns, 1, 100, '--turns');
  const seed = integer(values.seed, 0, 4294967295, '--seed');
  const port = integer(values.port, 1, 65535, '--port');
  const selected = models.filter((model) => !values.model || values.model === model);
  if (!selected.length) throw new Error(`--model must be ${models.join(' or ')}`);
  const initial = createInitialWorld(seed, 16);
  console.log(`Seed ${seed} · 16×16 island · flat selection · ${turns} turn(s) per model`);
  for (const model of selected) await runModel(model, initial, turns, port);
}

async function runModel(model: Model, initial: ReturnType<typeof createInitialWorld>, turns: number, port: number) {
  let world = structuredClone(initial);
  let now = initial.lastAiBuildAt;
  let attempts: AiTrace[] = [];
  let applied = 0;
  let rejected = 0;
  let corrections = 0;
  let played = 0;
  const actions: Record<string, number> = {};
  const runner = new ResidentAgentRunner({
    getWorld: () => world,
    setWorld: (next) => { world = next; },
    onTrace: (trace) => { if (trace.status !== 'pending') attempts.push(trace); },
    onStatus: () => {},
    now: () => now,
  });
  for (let turn = 0; turn < turns; turn++) {
    // Keep cooldowns independent of model speed and give both runs the same clock.
    now += 10_000;
    attempts = [];
    const resident = RESIDENT_NAMES[turn % RESIDENT_NAMES.length];
    const outcome = await runner.run(resident, {
      model, endpoint: `http://127.0.0.1:${port}/api/chat`, timeoutMs: 300_000, selectionMode: 'flat',
    }, { aiBuildPace: 'relaxed', timeOfDay: 'day' });
    played++;
    const last = attempts.at(-1);
    if (attempts.some((trace) => trace.retryOf)) corrections++;
    if (outcome === 'applied' && last?.decision) {
      applied++;
      const { action, text } = last.decision;
      actions[action] = (actions[action] ?? 0) + 1;
      console.log(`[${model} ${played} · ${resident}] ${last.choiceId}${text ? ' ' + JSON.stringify(text) : ''}`);
    } else {
      if (outcome === 'rejected' || outcome === 'blocked') rejected++;
      console.log(`[${model} ${played} · ${resident}] ${outcome}: ${last?.result ?? 'No action applied'}`);
      if (outcome !== 'rejected') { process.exitCode = 1; break; }
    }
  }
  console.log(`[${model}] ${applied}/${played} applied · ${rejected} rejected · ${corrections} corrected/retried · actions: ${JSON.stringify(actions)}`);
}

compare().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
