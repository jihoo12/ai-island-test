import { parseArgs } from 'node:util';
import { ResidentAgentRunner } from '../src/ai/residentAgent.ts';
import { normalizeLine } from '../src/ai/residentActions.ts';
import { createInitialWorld, RESIDENT_NAMES } from '../src/sim/sandboxEngine.ts';
import type { AiTrace } from '../src/types/ai.ts';

/** Replays the app's "AI 대화" queue (each resident speaks twice) against real Ollama models. */
async function main() {
  const { values } = parseArgs({
    options: {
      model: { type: 'string', multiple: true },
      topic: { type: 'string', default: '함께 축제를 열고 싶어요. 어디서 무엇을 할지 이야기해 주세요.' },
      rounds: { type: 'string', default: '2' },
      seed: { type: 'string', default: '42' },
      port: { type: 'string', default: '11434' },
    },
  });
  const models = values.model?.length ? values.model : ['qwen3:0.6b', 'qwen3:4b', 'gemma3:4b', 'gemma4:e4b'];
  const rounds = Number(values.rounds);
  const seed = Number(values.seed);
  for (const model of models) {
    let world = createInitialWorld(seed, 16);
    let now = world.lastAiBuildAt ?? 0;
    let traces: AiTrace[] = [];
    const runner = new ResidentAgentRunner({
      getWorld: () => world, setWorld: (next) => { world = next; },
      onTrace: (trace) => { if (trace.status !== 'pending') traces.push(trace); },
      onStatus: () => {}, now: () => now,
    });
    const conversation = { id: Math.max(0, ...world.speechHistory.map((m) => m.conversationId)) + 1, topic: values.topic };
    let rejected = 0;
    console.log(`\n=== ${model} · seed ${seed} · «${conversation.topic}»`);
    for (let turn = 0; turn < rounds * RESIDENT_NAMES.length; turn++) {
      now += 10_000; traces = [];
      const resident = RESIDENT_NAMES[turn % RESIDENT_NAMES.length];
      const outcome = await runner.run(resident, {
        model, endpoint: `http://127.0.0.1:${values.port}/api/chat`, timeoutMs: 300_000, selectionMode: 'flat',
      }, { aiBuildPace: 'relaxed', timeOfDay: 'day', conversation });
      rejected += traces.filter((t) => t.status === 'rejected').length;
      const last = traces.at(-1);
      if (outcome === 'applied' && last?.decision) console.log(`${resident} → ${last.decision.target}: ${last.decision.text}`);
      else console.log(`${resident} ✗ ${outcome}: ${last?.result ?? ''}`);
      if (outcome === 'error' || outcome === 'blocked') break;
    }
    const lines = world.speechHistory.filter((m) => m.conversationId === conversation.id);
    const unique = new Set(lines.map((m) => normalizeLine(m.text))).size;
    console.log(`--- ${lines.length} lines · ${unique} distinct · ${rejected} rejected attempt(s)`);
  }
}

main().catch((error: Error) => { console.error(error.message); process.exitCode = 1; });
