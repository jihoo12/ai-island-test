import type { ResidentName, StormAgent, StormPolicy, StormResult, StormStepLog } from '../types/sandbox';
import { createRng, RESIDENT_NAMES } from './sandboxEngine';

export const STORM_TURNS = 10;
export const SHELTER_GOAL = 14;
export const BUILD_PROGRESS = 2;

export interface StormSimulationRun {
  result: StormResult;
  logs: StormStepLog[];
}

interface StormAction {
  kind: 'food' | 'wood' | 'build' | 'share';
  label: string;
  target?: ResidentName;
}

function getLegalActions(agents: StormAgent[], name: ResidentName, shelter: number): StormAction[] {
  const me = agents.find((a) => a.name === name)!;
  const actions: StormAction[] = [
    { kind: 'food', label: '식량 모으기 (+2)' },
    { kind: 'wood', label: '나무 모으기 (+2)' },
  ];
  if (me.wood >= 2 && shelter < SHELTER_GOAL) {
    actions.push({ kind: 'build', label: '공동 대피소 짓기 (-2 나무, +2 대피소)' });
  }
  if (me.food > 0) {
    for (const other of agents) {
      if (other.name !== name) {
        actions.push({
          kind: 'share',
          label: `${other.name}에게 식량 1 나누기`,
          target: other.name,
        });
      }
    }
  }
  return actions;
}

function chooseStormAction(
  policy: StormPolicy,
  actions: StormAction[],
  agents: StormAgent[],
  me: StormAgent,
  turn: number,
  shelter: number,
  rng: () => number,
): StormAction {
  if (policy === 'random') {
    return actions[Math.floor(rng() * actions.length)];
  }

  const remainingMeals = Math.ceil((STORM_TURNS - turn + 1) / 2);
  const shelterMissing = Math.max(0, SHELTER_GOAL - shelter);
  const buildsNeeded = Math.ceil(shelterMissing / BUILD_PROGRESS);
  const remainingTurns = STORM_TURNS - turn + 1;

  // Check if any teammate is about to starve on an even turn
  const starvingTeammate = agents.find(
    (other) => other.name !== me.name && other.food === 0 && (turn % 2 === 0 || other.missed >= 1),
  );

  if (policy === 'hints') {
    // Cooperative hint-aware policy: prioritizes preventing starvation and finishing shelter on time
    if (me.food === 0 && turn % 2 === 0) {
      return actions.find((a) => a.kind === 'food')!;
    }
    if (starvingTeammate && me.food >= 2) {
      const shareAct = actions.find((a) => a.kind === 'share' && a.target === starvingTeammate.name);
      if (shareAct) return shareAct;
    }
    if (buildsNeeded > 0) {
      const buildAct = actions.find((a) => a.kind === 'build');
      if (buildAct) return buildAct;
      if (remainingTurns <= buildsNeeded + 2 || me.food >= 2) {
        return actions.find((a) => a.kind === 'wood')!;
      }
    }
    if (me.food < remainingMeals) {
      return actions.find((a) => a.kind === 'food')!;
    }
    return actions.find((a) => a.kind === 'wood')!;
  }

  // 'smart' (model without explicit remaining-turn hints — good locally, occasionally forgets urgency)
  if (me.food === 0) {
    return actions.find((a) => a.kind === 'food')!;
  }
  if (starvingTeammate && me.food >= 3 && rng() < 0.7) {
    const shareAct = actions.find((a) => a.kind === 'share' && a.target === starvingTeammate.name);
    if (shareAct) return shareAct;
  }
  const buildAct = actions.find((a) => a.kind === 'build');
  if (buildAct && rng() < 0.78) {
    return buildAct;
  }
  if (me.food < 2 && rng() < 0.75) {
    return actions.find((a) => a.kind === 'food')!;
  }
  if (shelter < SHELTER_GOAL && rng() < 0.72) {
    return actions.find((a) => a.kind === 'wood')!;
  }
  return actions[Math.floor(rng() * actions.length)];
}

/** Run the exact 10-turn Storm Island simulation from island.py deterministically by seed. */
export function runStormSimulation(seed: number, policy: StormPolicy): StormSimulationRun {
  const setupRng = createRng(seed);
  const policyRng = createRng((seed * 2654435761 + (policy === 'random' ? 7 : policy === 'hints' ? 19 : 31)) >>> 0);

  const supplies: Array<[number, number]> = [
    [0, 2],
    [1, 0],
    [3, 2],
  ];
  for (let i = supplies.length - 1; i > 0; i--) {
    const j = Math.floor(setupRng() * (i + 1));
    [supplies[i], supplies[j]] = [supplies[j], supplies[i]];
  }

  const agents: StormAgent[] = RESIDENT_NAMES.map((name, idx) => ({
    name,
    food: supplies[idx][0],
    wood: supplies[idx][1],
    missed: 0,
  }));

  let shelter = 0;
  let shares = 0;
  let logId = 1;
  const logs: StormStepLog[] = [];

  for (let turn = 1; turn <= STORM_TURNS; turn++) {
    const offset = (turn - 1) % RESIDENT_NAMES.length;
    const order = [...RESIDENT_NAMES.slice(offset), ...RESIDENT_NAMES.slice(0, offset)];

    for (const name of order) {
      const me = agents.find((a) => a.name === name)!;
      const legal = getLegalActions(agents, name, shelter);
      const chosen = chooseStormAction(policy, legal, agents, me, turn, shelter, policyRng);

      if (chosen.kind === 'food') {
        me.food += 2;
      } else if (chosen.kind === 'wood') {
        me.wood += 2;
      } else if (chosen.kind === 'build') {
        me.wood -= 2;
        shelter += BUILD_PROGRESS;
      } else if (chosen.kind === 'share' && chosen.target) {
        me.food -= 1;
        const receiver = agents.find((a) => a.name === chosen.target)!;
        receiver.food += 1;
        shares += 1;
      }

      logs.push({
        id: logId++,
        turn,
        text: `${turn}턴 · ${name}: ${chosen.label}`,
        kind: 'action',
      });
    }

    if (turn % 2 === 0) {
      const hungry: ResidentName[] = [];
      for (const agent of agents) {
        if (agent.food > 0) {
          agent.food -= 1;
        } else {
          agent.missed += 1;
          hungry.push(agent.name);
        }
      }
      logs.push({
        id: logId++,
        turn,
        text: `${turn}턴 식사 · ${hungry.length ? `굶음: ${hungry.join(', ')}` : '모두 식사를 마쳤어요'}`,
        kind: 'meal',
      });
    }
  }

  const survivors = agents
    .filter((a) => shelter >= SHELTER_GOAL && a.missed <= 1)
    .map((a) => a.name);

  logs.push({
    id: logId++,
    turn: STORM_TURNS,
    text: `폭풍 종료 · 대피소 ${shelter}/${SHELTER_GOAL} · 생존 ${survivors.length}/3 (${survivors.length ? survivors.join(', ') : '없음'})`,
    kind: 'result',
  });

  return {
    result: {
      seed,
      policy,
      survivors,
      shelter,
      shelterGoal: SHELTER_GOAL,
      shares,
      actions: STORM_TURNS * RESIDENT_NAMES.length,
      agents: agents.map((a) => ({ ...a })),
    },
    logs,
  };
}
