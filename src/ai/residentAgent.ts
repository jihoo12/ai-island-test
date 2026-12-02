import type { AiRuntimeStatus, AiSettings, AiTrace } from '../types/ai.ts';
import type { AiBuildPace, IslandWorldState, ResidentName, TimeOfDay } from '../types/sandbox.ts';
import { OllamaRequestError, requestOllamaChat } from './ollamaClient.ts';
import { prepareCategoryRequest, resolveCategory, restrictTurnToCategory } from './actionCategories.ts';
import { applyResidentDecision, conversationFormatError, normalizeLine, prepareResidentTurn, resolveResidentChoice } from './residentActions.ts';
import type { ConversationContext } from './residentActions.ts';

type Sound = 'walk' | 'take' | 'build' | 'dismantle' | 'say' | 'none';
export type RunOutcome = 'applied' | 'rejected' | 'blocked' | 'error' | 'cancelled' | 'busy';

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
  /** Set for user-started discussions: the turn only chooses a listener and writes a line. */
  conversation?: ConversationContext;
}

/** One request in flight, three independent resident memories, no scripted fallback. */
export class ResidentAgentRunner {
  private hooks: RunnerHooks;
  private active?: { controller: AbortController; trace: AiTrace };
  private sequence = 0;
  private completed = 0;
  private rejectedTurns = 0;

  constructor(hooks: RunnerHooks) {
    this.hooks = hooks;
  }

  get busy(): boolean {
    return this.active !== undefined;
  }

  cancel(reason = '사용자가 요청을 취소했습니다.'): void {
    const active = this.active;
    this.active = undefined;
    this.rejectedTurns = 0;
    if (active) {
      active.controller.abort();
      // A correction uses a new trace. Never overwrite the preceding rejection.
      if (active.trace.status === 'pending') {
        this.hooks.onTrace({ ...active.trace, status: 'cancelled', result: reason });
      }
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
    const conversing = options.conversation !== undefined;
    // A conversation turn offers only say choices, so a category stage would add nothing.
    const twoStage = settings.selectionMode === 'two-stage' && !conversing;
    const protocol = conversing ? 'conversation-v1' as const
      : twoStage ? 'legal-choice-two-stage-v1' as const : 'legal-choice-v1' as const;
    const temperature = conversing ? 0.7 : undefined;
    const request = this.hooks.request ?? requestOllamaChat;
    const active = {
      controller: new AbortController(),
      trace: {
        id: `inference-${startedAt}-${++this.sequence}`,
        resident,
        at: startedAt,
        status: 'pending',
        model: settings.model,
        input: '',
        protocol,
        attempt: 1,
        offeredChoices: [],
      } satisfies AiTrace as AiTrace,
    };
    this.active = active;
    const firstTraceId = active.trace.id;
    let correction: { rejected_choice: string | null; reason: string } | undefined;

    try {
      for (const attempt of [1, 2] as const) {
        if (this.active !== active) return 'cancelled';
        const requestedAt = now();
        if (attempt === 2) {
          active.trace = {
            id: `inference-${requestedAt}-${++this.sequence}`,
            resident,
            at: requestedAt,
            status: 'pending',
            model: settings.model,
            input: '',
            protocol,
            attempt,
            retryOf: firstTraceId,
            offeredChoices: [],
          };
        }
        // Keep this request's catalog. A later world snapshot must not retarget its ID.
        let turn = prepareResidentTurn(this.hooks.getWorld(), resident, { ...options, now: requestedAt });
        let result: ReturnType<typeof applyResidentDecision> | undefined;
        let rejection = '';

        const publishPending = (trace: AiTrace) => {
          active.trace = trace;
          this.hooks.onTrace(active.trace);
          this.hooks.onStatus({ phase: 'thinking', resident, completed: this.completed });
        };
        if (twoStage) {
          const intent = prepareCategoryRequest(turn, resident);
          const messages = correction ? [...intent.messages, {
            role: 'user' as const,
            content: JSON.stringify({ correction, instruction: 'Choose a category again given this feedback.' }),
          }] : intent.messages;
          const category = { available: intent.categories, input: JSON.stringify(messages, null, 2) };
          publishPending({ ...active.trace, category });
          if (this.active !== active) return 'cancelled';
          const reply = await request({ ...settings, messages, schema: intent.schema, signal: active.controller.signal });
          if (this.active !== active) return 'cancelled';
          this.completed += 1;
          const categoryReply = {
            ...category, model: reply.model, response: reply.content,
            rawResponse: reply.rawResponse, durationMs: reply.elapsedMs,
          };
          active.trace = { ...active.trace, category: categoryReply };
          try {
            const selected = resolveCategory(reply.content, intent.categories);
            active.trace = { ...active.trace, category: { ...categoryReply, selected } };
            turn = restrictTurnToCategory(turn, selected);
          } catch (error) {
            rejection = error instanceof Error ? error.message : '행동 종류를 해석할 수 없습니다.';
            active.trace = { ...active.trace, category: { ...categoryReply, result: rejection } };
          }
        }

        if (!rejection) {
          const messages = correction
            ? [...turn.messages, {
              role: 'user' as const,
              content: JSON.stringify({
                correction,
                instruction: conversing
                  ? 'Write a new line that does not repeat the transcript. Return only text, choice, memory.'
                  : 'Choose again from the current choices. Return only choice, text, memory.',
              }),
            }]
            : turn.messages;
          publishPending({ ...active.trace, input: JSON.stringify(messages, null, 2), offeredChoices: turn.choices });
          if (this.active !== active) return 'cancelled';
          const reply = await request({ ...settings, messages, schema: turn.schema, temperature, signal: active.controller.signal });
          if (this.active !== active) return 'cancelled';
          this.completed += 1;
          active.trace = {
            ...active.trace,
            model: reply.model,
            rawResponse: reply.rawResponse,
            response: reply.content,
            choiceId: attemptedChoiceId(reply.content),
            durationMs: reply.elapsedMs,
            promptTokens: reply.metrics.promptTokens,
            outputTokens: reply.metrics.outputTokens,
          };
          try {
            const { choiceId, decision } = resolveResidentChoice(reply.content, turn.choices);
            active.trace = { ...active.trace, choiceId, decision };
            const formatError = conversing ? conversationFormatError(decision.text) : undefined;
            if (formatError) throw new Error(formatError);
            const line = normalizeLine(decision.text);
            if (line && turn.spokenLines?.some((spoken) => normalizeLine(spoken) === line)) {
              throw new Error('This line repeats one already spoken in the conversation. Say something new.');
            }
            // Re-check the chosen action against the latest world before applying it.
            result = applyResidentDecision(this.hooks.getWorld(), resident, decision, {
              ...options, now: now(), requestId: active.trace.id,
            });
            rejection = result.description;
          } catch (error) {
            rejection = error instanceof Error ? error.message : '모델의 행동 선택을 해석할 수 없습니다.';
          }
        }

        if (result?.accepted) {
          this.hooks.setWorld(result.next);
          // Optional audio must never turn an already executed action into a rejected trace.
          try { this.hooks.onSound?.(result.sound); } catch { /* Audio is cosmetic. */ }
          this.rejectedTurns = 0;
          this.active = undefined;
          active.trace = { ...active.trace, status: 'applied', result: result.description };
          this.hooks.onTrace(active.trace);
          this.hooks.onStatus({ phase: 'ready', resident, completed: this.completed });
          return 'applied';
        }

        this.feedback(resident, rejection);
        active.trace = { ...active.trace, status: 'rejected', result: rejection };
        this.hooks.onTrace(active.trace);
        if (this.active !== active) return 'cancelled';
        // A malformed or stale action earns at most one new model request, never a replacement action.
        correction = {
          rejected_choice: turn.choices.some((choice) => choice.id === active.trace.choiceId)
            ? active.trace.choiceId!.slice(0, 120) : null,
          reason: rejection.slice(0, 200),
        };
      }

      this.active = undefined;
      this.rejectedTurns += 1;
      if (this.rejectedTurns >= 3) {
        this.rejectedTurns = 0;
        this.hooks.onStatus({
          phase: 'error', resident, completed: this.completed,
          error: '모델 응답이 3턴 연속으로 두 번씩 거절되어 진행을 멈췄어요. 추론 기록을 확인한 뒤 다시 시작해 주세요.',
        });
        return 'blocked';
      }
      this.hooks.onStatus({ phase: 'ready', resident, completed: this.completed });
      return 'rejected';
    } catch (error) {
      if (this.active !== active) return 'cancelled';
      this.active = undefined;
      this.rejectedTurns = 0;
      const detail = error instanceof Error ? error.message : 'Ollama 호출에 실패했습니다.';
      this.hooks.onTrace({
        ...active.trace,
        status: 'error',
        result: detail,
        rawResponse: error instanceof OllamaRequestError ? error.rawResponse : active.trace.rawResponse,
        durationMs: error instanceof OllamaRequestError ? error.elapsedMs : now() - active.trace.at,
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

/** Retain an unknown choice for auditing without treating it as an executable action. */
function attemptedChoiceId(content: string): string | undefined {
  try {
    const value: unknown = JSON.parse(content);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      && 'choice' in value && typeof value.choice === 'string' ? value.choice : undefined;
  } catch {
    return undefined;
  }
}
