"""Rules and baseline tests; no Ollama needed."""
import json
from pathlib import Path
import subprocess
import sys
import unittest

from island import Action, Island, NAMES, SHELTER_GOAL, observation, parse_choice, play


class IslandTest(unittest.TestCase):
    def test_resources_and_legal_moves(self):
        world = Island(42)
        giver = next(a for a in world.agents.values() if a.food)
        recipient = next(a for a in world.agents.values() if a.food == 0)
        share = next(a for a in world.actions(giver.name) if a.target == recipient.name)
        total = sum(a.food for a in world.agents.values())
        world.apply(giver.name, share)
        self.assertEqual(recipient.food, 1)
        self.assertEqual(sum(a.food for a in world.agents.values()), total)
        self.assertEqual(world.shares, 1)
        with self.assertRaises(ValueError):
            world.apply(giver.name, Action("share", "Give 1 food", giver.name))

    def test_policy_can_finish_with_full_survival(self):
        events = []

        def choose(name, prompt, count):
            del prompt
            state = events[-2]
            agent = next(a for a in state["agents"] if a["name"] == name)
            choices = events[-1]["choices"]
            self.assertEqual(count, len(choices))
            target = ("Forage" if agent["food"] <= 1 else
                      "Build" if any(s.startswith("Build") for s in choices) else "Gather")
            return str(next(i for i, s in enumerate(choices, 1) if s.startswith(target)))

        report = play(42, "model", choose, events.append)
        self.assertEqual(report["survivors"], list(NAMES))
        self.assertEqual(report["shelter"], SHELTER_GOAL)
        turns = [e["agent"] for e in events if e["type"] == "island_wait"]
        self.assertEqual(turns[:6], ["Nori", "Mugi", "Sora", "Mugi", "Sora", "Nori"])

    def test_invalid_actions_are_noops_and_cancellation_stops(self):
        events = []
        report = play(1, "model", lambda *_: "Build shelter now!", events.append)
        self.assertEqual((report["invalid"], report["shelter"], report["shares"]), (30, 0, 0))
        self.assertEqual(report["survivors"], [])
        calls = []

        def stop(*args):
            calls.append(args)
            return "1"

        self.assertIsNone(play(1, "model", stop, lambda _: None, lambda: bool(calls)))
        self.assertEqual(len(calls), 1)

    def test_numbered_menu_echoes_from_real_transcript(self):
        choices = [
            Action("food", "Forage (+2 food)"),
            Action("wood", "Gather (+2 wood)"),
            Action("build", "Build shelter (-2 wood, +2 shelter)"),
            Action("share", "Give 1 food to Sora", "Sora"),
        ]
        for raw, expected in [
            ('{"choice": 2}', 1), ('{ "choice" : 4 }', 3), ("/4", 3), ("/1", 0),
            ('{"choice": 5}', None), ('{"choice": "2"}', None), ('{"choice": true}', None),
            ('{"choice": 2, "choice": 3}', None), ('{"choice":-2}', None),
            ("/5", None), ("/2/3", None), ("/-2", None),
            ("2", 1), ("2.", 1), ("2. Gather (+2 wood)", 1),
            ("3. Build shelter (-2 wood,", 2), ("4. Give 1 food to S", 3),
            ("2) Gather (gain two", 1), ("5. Build shelter", None),
            ("-2", None), ("+2", None), ("2.5", None), ("2. 5", None),
            ("2. Build shelter", None), ("2. Gather\n3. Build", None),
        ]:
            with self.subTest(raw=raw):
                self.assertEqual(parse_choice(raw, choices), expected)

    def test_planning_hints_change_only_the_observation(self):
        world = Island(42)
        examples = [(1, 0, 10, 7), (7, 8, 4, 3), (10, 14, 1, 0)]
        for turn, shelter, remaining, builds in examples:
            world.turn, world.shelter = turn, shelter
            choices = world.actions("Nori")
            plain = observation(world, "Nori", choices)
            hint = (f"Planning hint: {remaining} turns left before the storm (including this turn). "
                    f"The shelter needs {builds} more build actions.\n")
            self.assertNotIn("Planning hint:", plain)
            self.assertEqual(observation(world, "Nori", choices, hints=True).replace(hint, ""), plain)

        def run(hints):
            trace = []
            report = play(42, "model", lambda *_: '{"choice": 1}', trace.append, hints=hints)
            self.assertEqual(report["hints"], hints)
            return [event for event in trace if event["type"] == "island_action"]

        self.assertEqual(run(False), run(True))

    def test_cli_random_reproducible_and_offline(self):
        cmd = [sys.executable, str(Path(__file__).with_name("swarm_test.py")), "--island",
               "random", "--seed", "42", "--json", "--host", "http://127.0.0.1:1"]
        first = subprocess.check_output(cmd, text=True, timeout=5)
        self.assertEqual(first, subprocess.check_output(cmd, text=True, timeout=5))
        self.assertEqual(json.loads(first)["actions"], 30)


if __name__ == "__main__":
    unittest.main()
