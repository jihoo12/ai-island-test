"""Goal-free island rules, resource conservation and resumable batches."""
import json
import unittest

from sandbox import MAX_TEXT, NAMES, SIZE, World, observation, parse, run


def option(world, player, kind, detail=None):
    return next(a for a in world.options(player)
                if a.kind == kind and (detail is None or a.detail == detail))


class SandboxTest(unittest.TestCase):
    def test_take_drop_and_build(self):
        world = World(42)
        actor = world.actors["Nori"]
        tile = world.tiles[actor.y][actor.x]
        world.apply("Nori", option(world, "Nori", "drop", "wood"))
        self.assertEqual((tile.item, actor.bag["wood"]), ("wood", 0))
        world.apply("Nori", option(world, "Nori", "take"))
        self.assertEqual((tile.item, actor.bag["wood"]), ("", 1))
        world.apply("Nori", option(world, "Nori", "build", "sign"), "여기서 쉬자")
        self.assertEqual((tile.structure, tile.text, actor.bag["wood"]), ("sign", "여기서 쉬자", 0))
        self.assertIn("여기서 쉬자", observation(world, "Sora", world.options("Sora")))
        world.apply("Nori", option(world, "Nori", "dismantle"))
        self.assertEqual((tile.structure, tile.text, actor.bag["wood"]), ("", "", 1))

    def test_boundaries_and_untrusted_responses(self):
        world = World(42)
        actor = world.actors["Nori"]
        actor.x = actor.y = 0
        choices = world.options("Nori")
        self.assertTrue(all(0 <= n < SIZE for a in choices if a.kind == "walk" for n in a.detail))
        self.assertNotIn("Walk north", [a.label for a in choices])
        for bad in ['{"choice":true}', '{"choice":999}', '{"choice":1,"shell":"ls"}', 'Walk north']:
            self.assertEqual(parse(bad, choices), (None, ""))
        say = next(i for i, a in enumerate(choices, 1) if a.kind == "say")
        self.assertIsNone(parse(json.dumps({"choice": say, "text": "a" * (MAX_TEXT + 1)}), choices)[0])
        self.assertEqual(parse(json.dumps({"choice": say, "text": "안녕"}), choices)[1], "안녕")

    def test_batches_resume_and_cancel_without_action(self):
        world = World(42)
        events = []

        def choose(name, prompt, count):
            i = next(line.split(".", 1)[0] for line in prompt.splitlines() if line.endswith(". Wait"))
            return json.dumps({"choice": int(i)})

        for _ in range(2):
            run(world, choose, events.append, lambda: False, rounds=1)
        self.assertEqual([e["agent"] for e in events if e["type"] == "sandbox_action"], list(NAMES) * 2)
        self.assertEqual([e["step"] for e in events if e["type"] == "sandbox_complete"], [3, 6])
        run(world, choose, events.append, lambda: True)
        self.assertEqual(world.next_step, 6)
