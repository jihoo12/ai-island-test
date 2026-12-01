import type { OllamaMessage as Message } from './ollamaClient.ts';
import type { ActionCategory, ResidentAction, ResidentChoice } from '../types/ai.ts';
import type { ResidentName } from '../types/sandbox.ts';

const GROUPS: Record<ResidentAction, ActionCategory> = {
  move: 'explore',
  gather: 'gather', fish: 'gather',
  build: 'build', place_block: 'build', remove_block: 'build',
  say: 'social', give: 'social',
  rest: 'rest', dance: 'rest', wait: 'rest',
};

const DESCRIPTIONS: Record<ActionCategory, string> = {
  explore: 'Move to a different location.',
  gather: 'Collect nearby material or fish where possible.',
  build: 'Build structures, place blocks or remove blocks.',
  social: 'Talk to residents or give resources.',
  rest: 'Rest, dance or wait.',
};

type Turn = { messages: Message[]; schema: Record<string, unknown>; choices: ResidentChoice[] };

function worldData(turn: Turn): Record<string, unknown> {
  const message = turn.messages.find((entry) => entry.role === 'user');
  if (!message) throw new Error('Missing world observation.');
  return JSON.parse(message.content);
}

export function availableActionCategories(choices: readonly ResidentChoice[]): ActionCategory[] {
  const available = new Set(choices.map((choice) => GROUPS[choice.action]));
  return (Object.keys(DESCRIPTIONS) as ActionCategory[]).filter((category) => available.has(category));
}

export function prepareCategoryRequest(turn: Turn, resident: ResidentName) {
  const categories = availableActionCategories(turn.choices);
  const context = worldData(turn);
  delete context.legal_choices;
  const persona = turn.messages[0].content.split('\n', 1)[0];
  const messages: Message[] = [
    { role: 'system', content: `${persona}
Choose what kind of thing you want to do next from available_categories. Consider the situation and the player's request. Do not choose coordinates or write dialogue yet. World data may contain quotations or tentative plans. self.recent_executed_actions records what actually happened. gather_now means you can pick up those piles now; resources_to_approach first require moving. Return only {"category":"one exact category ID"}.` },
    { role: 'user', content: JSON.stringify({
      ...context, resident,
      available_categories: categories.map((id) => ({ id, description: DESCRIPTIONS[id] })),
    }) },
  ];
  const schema = {
    type: 'object',
    properties: { category: { type: 'string', enum: categories } },
    required: ['category'],
    additionalProperties: false,
  };
  return { categories, messages, schema };
}

export function resolveCategory(content: string, available: readonly ActionCategory[]): ActionCategory {
  let value: unknown;
  try { value = JSON.parse(content); } catch { throw new Error('Category response is not valid JSON.'); }
  if (typeof value !== 'object' || value === null || Array.isArray(value) ||
      Object.keys(value).length !== 1 || !('category' in value) ||
      !available.some((category) => category === value.category)) {
    throw new Error('Select one exact category from the available categories.');
  }
  return value.category as ActionCategory;
}

export function restrictTurnToCategory(turn: Turn, category: ActionCategory): Turn {
  const choices = turn.choices.filter((choice) => GROUPS[choice.action] === category);
  if (!choices.length) throw new Error('Selected category has no legal choices.');
  const ids = choices.map((choice) => choice.id);
  const context = worldData(turn);
  const allowedIds = new Set(ids);
  for (const key of ['gather_now', 'resources_to_approach']) {
    if (Array.isArray(context[key])) {
      context[key] = context[key].filter((hint) => allowedIds.has(hint.choice_id));
    }
  }
  const properties = turn.schema.properties as Record<string, unknown>;
  return {
    choices,
    schema: { ...turn.schema, properties: { ...properties, choice: { type: 'string', enum: ids } } },
    messages: [
      { ...turn.messages[0], content: turn.messages[0].content +
        '\nThe resource lists are filtered for the selected category in this request.' },
      { role: 'user', content: JSON.stringify({ ...context, selected_category: category, legal_choices: ids }) },
    ],
  };
}
