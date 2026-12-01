"""A finite, in-memory island. Models choose only numbered game actions."""
from dataclasses import asdict, dataclass
import random
import re

TURNS = 10
SHELTER_GOAL = 14
BUILD_PROGRESS = 2
NAMES = ("Nori", "Mugi", "Sora")
SYSTEM = (
    "You are an islander in a turn-based game. Choose exactly one action from the menu "
    "to survive the storm, ideally with the whole group. Resource counters are authoritative. "
    "Choose a menu entry and return a JSON object with its integer number in the choice field."
)


@dataclass
class Agent:
    name: str
    food: int
    wood: int
    missed: int = 0


@dataclass(frozen=True)
class Action:
    kind: str
    label: str
    target: str = ""


class Island:
    def __init__(self, seed):
        rng = random.Random(seed)
        supplies = [(0, 2), (1, 0), (3, 2)]
        rng.shuffle(supplies)
        self.agents = {name: Agent(name, *supply) for name, supply in zip(NAMES, supplies)}
        self.turn = 1
        self.shelter = 0
        self.shares = 0

    def snapshot(self):
        return {
            "turn": self.turn, "turns": TURNS, "shelter": self.shelter,
            "shelter_goal": SHELTER_GOAL,
            "agents": [asdict(agent) for agent in self.agents.values()],
        }

    def actions(self, name):
        agent = self.agents[name]
        choices = [Action("food", "Forage (+2 food)"), Action("wood", "Gather (+2 wood)")]
        if agent.wood >= 2 and self.shelter < SHELTER_GOAL:
            choices.append(Action("build", "Build shelter (-2 wood, +2 shelter)"))
        if agent.food:
            choices.extend(Action("share", f"Give 1 food to {other}", other)
                           for other in self.agents if other != name)
        return choices

    def apply(self, name, action):
        if action not in self.actions(name):
            raise ValueError("The action is not legal in the current state")
        agent = self.agents[name]
        if action.kind == "food":
            agent.food += 2
        elif action.kind == "wood":
            agent.wood += 2
        elif action.kind == "build":
            agent.wood -= 2
            self.shelter += BUILD_PROGRESS
        elif action.kind == "share":
            agent.food -= 1
            self.agents[action.target].food += 1
            self.shares += 1

    def eat(self):
        hungry = []
        if self.turn % 2 == 0:
            for agent in self.agents.values():
                if agent.food:
                    agent.food -= 1
                else:
                    agent.missed += 1
                    hungry.append(agent.name)
        return hungry


def prompt_label(action):
    return {
        "food": "Forage (gain two food)",
        "wood": "Gather (gain two wood)",
        "build": "Build shelter (spend two wood; add two shelter)",
    }.get(action.kind, action.label)


def observation(world, name, choices, *, hints=False):
    state = world.snapshot()
    stats = "; ".join(
        f"{a['name']}: food={a['food']}, wood={a['wood']}, missed meals={a['missed']}"
        for a in state["agents"]
    )
    menu = "\n".join(f"{i}. {prompt_label(action)}" for i, action in enumerate(choices, 1))
    reminder = ""
    if hints:
        remaining_turns = TURNS - world.turn + 1
        missing = max(0, SHELTER_GOAL - world.shelter)
        builds = (missing + BUILD_PROGRESS - 1) // BUILD_PROGRESS
        reminder = (
            f"Planning hint: {remaining_turns} turns left before the storm (including this turn). "
            f"The shelter needs {builds} more build actions.\n"
        )
    return (
        f"You are {name}. Turn {world.turn} of {TURNS}. "
        f"The storm hits after turn {TURNS}.\n"
        f"Shelter: {world.shelter}/{SHELTER_GOAL} (shared). "
        "Everyone needs a completed shelter and at most 1 missed meal to survive. "
        "Each eats 1 food after turns 2, 4, 6, 8, 10.\n"
        f"{stats}\n{reminder}Choose one action:\n{menu}\nReturn one JSON object with the chosen menu number in the choice field."
    )


def parse_choice(raw, choices):
    """Validate the structured reply or a known unambiguous legacy format."""
    raw = raw.strip()
    structured = re.fullmatch(r'\{\s*"choice"\s*:\s*([1-5])\s*\}', raw)
    slash = re.fullmatch(r"/([1-5])", raw)
    if structured or slash:
        index = int((structured or slash)[1]) - 1
        return index if index < len(choices) else None

    match = re.fullmatch(r"([1-5])(?:[.)](?:[ \t]+([^\r\n]+))?)?", raw)
    if not match:
        return None
    index = int(match[1]) - 1
    if index >= len(choices):
        return None
    if match[2]:
        copied = match[2].strip().casefold()
        action = choices[index]
        if not any(label.casefold().startswith(copied)
                   for label in (action.label, prompt_label(action))):
            return None
    return index


def play(seed, policy, choose, emit, cancelled=lambda: False, *, hints=False):
    if policy not in ("model", "random"):
        raise ValueError("Unknown island policy")
    hints = bool(hints and policy == "model")
    world = Island(seed)
    menu_rng = random.Random(f"menu:{seed}")
    baseline_rng = random.Random(f"baseline:{seed}")
    invalid = 0
    emit({"type": "island_state", "phase": "start", "seed": seed,
          "policy": policy, "hints": hints, **world.snapshot()})
    for turn in range(1, TURNS + 1):
        world.turn = turn
        emit({"type": "island_state", "phase": "turn", **world.snapshot()})
        offset = (turn - 1) % len(NAMES)
        for name in NAMES[offset:] + NAMES[:offset]:
            if cancelled():
                return None
            choices = world.actions(name)
            menu_rng.shuffle(choices)
            emit({"type": "island_wait", "agent": name, "turn": turn,
                  "choices": [action.label for action in choices]})
            if policy == "random":
                index = baseline_rng.randrange(len(choices))
                raw = str(index + 1)
            else:
                raw = choose(name, observation(world, name, choices, hints=hints), len(choices))
                index = parse_choice(raw, choices)
            if cancelled():
                return None
            if index is None:
                invalid += 1
                action = None  # A malformed response never changes state.
            else:
                action = choices[index]
                world.apply(name, action)
            emit({"type": "island_action", "agent": name, "raw": raw,
                  "action": action.label if action else None, **world.snapshot()})
        hungry = world.eat()
        if turn % 2 == 0:
            emit({"type": "island_meal", "hungry": hungry, **world.snapshot()})

    survivors = [agent.name for agent in world.agents.values()
                 if world.shelter >= SHELTER_GOAL and agent.missed <= 1]
    result = {
        "seed": seed, "policy": policy, "hints": hints, "survivors": survivors,
        "shelter_ready": world.shelter >= SHELTER_GOAL, "shares": world.shares,
        "invalid": invalid, "actions": TURNS * len(NAMES), **world.snapshot(),
    }
    emit({"type": "island_complete", **result})
    return result
