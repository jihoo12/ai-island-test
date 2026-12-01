import type { AiRuntimeStatus, AiSettings, AiTrace } from '../types/ai.ts';
import type { AiBuildPace, IslandWorldState, ResidentName, TimeOfDay } from '../types/sandbox.ts';
import { OllamaRequestError, requestOllamaChat } from './ollamaClient.ts';
import { applyResidentDecision, buildResidentMessages, parseResidentDecision, RESIDENT_DECISION_SCHEMA } from './residentActions.ts';

type Sound = 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
export type RunOutcome = 'applied' | 'rejected' | 'error' | 'cancelled' | 'busy';

interface RunnerHooks {
  getWorld: () => IslandWorldState;
  setWorld: (world: IslandWorldState) => void;
  onTrace: (trace: AiTrace) => void;
  onStatus: (status: AiRuntimeStatus) => void;
  onSound?: (sound: Sound) => void;
  request?: typeof requestOllamaChat;
  now?: () => number;
}

interface RunOptions {
  aiBuildPace: AiBuildPace;
  speed?: number;
  instruction?: string;
  timeOfDay?: TimeOfDay;
}

/** One request in flight, three independent resident memories, no scripted fallback. */
export class ResidentAgentRunner {
  private hooks: RunnerHooks;
  private active?: { controller: AbortController; trace: AiTrace };
  private sequence = 0;
  private completed = 0;

  constructor(hooks: RunnerHooks) {
    this.hooks = hooks;
  }

  get busy(): boolean {
    return this.active !== undefined;
  }

  cancel(reason = '사용자가 요청을 취소했습니다.'): void {
    const active = this.active;
    this.active = undefined;
    if (active) {
      active.controller.abort();
      this.hooks.onTrace({ ...active.trace, status: 'cancelled', result: reason });
    }
    this.hooks.onStatus({ phase: 'stopped', completed: this.completed });
  }

  reset(): void {
    this.completed = 0;
    this.cancel('새 섬으로 전환하여 이전 요청을 취소했습니다.');
  }

  async run(resident: ResidentName, settings: AiSettings, options: RunOptions): Promise<RunOutcome> {
    if (this.active) return 'busy';
    const now = this.hooks.now ?? Date.now;
    const startedAt = now();
    const messages = buildResidentMessages(this.hooks.getWorld(), resident, { ...options, now: startedAt });
    const active = {
      controller: new AbortController(),
      trace: {
        id: `inference-${startedAt}-${++this.sequence}`,
        resident,
        at: startedAt,
        status: 'pending',
        model: settings.model,
        input: JSON.stringify(messages, null, 2),
      } satisfies AiTrace as AiTrace,
    };
    this.active = active;
    this.hooks.onTrace(active.trace);
    this.hooks.onStatus({ phase: 'thinking', resident, completed: this.completed });

    try {
      const reply = await (this.hooks.request ?? requestOllamaChat)({
        ...settings,
        messages,
        schema: RESIDENT_DECISION_SCHEMA,
        signal: active.controller.signal,
      });
      // Cancellation remains authoritative even if a transport ignores AbortSignal.
      if (this.active !== active) return 'cancelled';
      active.trace = {
        ...active.trace,
        model: reply.model,
        rawResponse: reply.rawResponse,
        response: reply.content,
        durationMs: reply.elapsedMs,
        promptTokens: reply.metrics.promptTokens,
        outputTokens: reply.metrics.outputTokens,
      };

      let outcome: 'applied' | 'rejected';
      try {
        const decision = parseResidentDecision(reply.content);
        active.trace.decision = decision;
        // Re-check resources, terrain and limits against the current world, not the prompt snapshot.
        const result = applyResidentDecision(this.hooks.getWorld(), resident, decision, {
          ...options, now: now(), requestId: active.trace.id,
        });
        outcome = result.accepted ? 'applied' : 'rejected';
        active.trace.result = result.description;
        if (result.accepted) {
          this.hooks.setWorld(result.next);
          // Optional audio must never turn an already executed action into a rejected trace.
          try { this.hooks.onSound?.(result.sound); } catch { /* Audio is cosmetic. */ }
        } else {
          this.feedback(resident, result.description);
        }
      } catch (error) {
        outcome = 'rejected';
        active.trace.result = error instanceof Error ? error.message : '모델의 행동 JSON을 해석할 수 없습니다.';
        this.feedback(resident, active.trace.result);
      }
      this.completed += 1;
      this.active = undefined;
      this.hooks.onTrace({ ...active.trace, status: outcome });
      this.hooks.onStatus({ phase: 'ready', resident, completed: this.completed });
      return outcome;
    } catch (error) {
      if (this.active !== active) return 'cancelled';
      this.active = undefined;
      const detail = error instanceof Error ? error.message : 'Ollama 호출에 실패했습니다.';
      this.hooks.onTrace({
        ...active.trace,
        status: 'error',
        result: detail,
        rawResponse: error instanceof OllamaRequestError ? error.rawResponse : active.trace.rawResponse,
        durationMs: error instanceof OllamaRequestError ? error.elapsedMs : now() - startedAt,
      });
      this.hooks.onStatus({ phase: 'error', resident, error: detail, completed: this.completed });
      return 'error';
    }
  }

  private feedback(resident: ResidentName, message: string): void {
    const world = this.hooks.getWorld();
    this.hooks.setWorld({
      ...world,
      actors: world.actors.map((actor) => actor.name === resident
        ? { ...actor, lastFeedback: `Action rejected: ${message}` }
        : actor),
    });
  }
}
