"""Goal-free island rules, resource conservation and resumable batches."""
import json
import unittest

from sandbox import MAX_TEXT, NAMES, SIZE, World, observation, parse_choice, parse_text, run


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
            self.assertIsNone(parse_choice(bad, choices))
        self.assertEqual(parse_text(json.dumps({"text": "a" * (MAX_TEXT + 1)}), choices), "")
        self.assertEqual(parse_text(json.dumps({"text": "안녕"}), choices), "안녕")

    def test_no_menu_in_text_request_and_echo_does_not_consume_wood(self):
        world = World(42)
        events, writing_prompts = [], []

        def select_sign(name, prompt, count):
            i = next(line.split(".", 1)[0] for line in prompt.splitlines() if ". Build sign" in line)
            return json.dumps({"choice": int(i)})

        def write(name, prompt):
            writing_prompts.append(prompt)
            echo = {"Nori": "Build sign (one wood; provide text)",
                    "Mugi": "Say something (provide text)"}
            return json.dumps({"text": echo.get(name, "Meet by the shore")})

        run(world, select_sign, events.append, lambda: False, rounds=1, write=write)
        self.assertTrue(all("Choose one:" not in p and "provide text" not in p for p in writing_prompts))
        self.assertEqual(world.actors["Nori"].bag["wood"], 1)
        self.assertEqual(world.actors["Mugi"].bag["wood"], 1)
        self.assertEqual(world.actors["Sora"].bag["wood"], 0)
        self.assertEqual(world.tiles[3][2].text, "Meet by the shore")
        self.assertEqual([e["valid"] for e in events if e["type"] == "sandbox_action"],
                         [False, False, True])

    def test_next_resident_can_read_the_actual_dialogue(self):
        world = World(42)
        prompts = []

        def select_say(name, prompt, count):
            i = next(line.split(".", 1)[0] for line in prompt.splitlines() if line.endswith(". Say something"))
            return json.dumps({"choice": int(i)})

        def write(name, prompt):
            prompts.append(prompt)
            line = "Meet by the shore" if name == "Nori" else "I will look for a path"
            return json.dumps({"text": line})

        run(world, select_say, lambda _: None, lambda: False, rounds=1, write=write)
        self.assertNotIn("Meet by the shore", prompts[0])
        self.assertIn("Meet by the shore", prompts[1])
        self.assertEqual(world.speech[0], {"agent": "Nori", "text": "Meet by the shore"})

    def test_batches_resume_and_cancel_without_action(self):
        world = World(42)
        events = []

        def choose(name, prompt, count):
            i = next(line.split(".", 1)[0] for line in prompt.splitlines() if line.endswith(". Wait"))
            return json.dumps({"choice": int(i)})

        def no_write(*args):
            self.fail("Wait should not request text")

        for _ in range(2):
            run(world, choose, events.append, lambda: False, rounds=1, write=no_write)
        self.assertEqual([e["agent"] for e in events if e["type"] == "sandbox_action"], list(NAMES) * 2)
        self.assertEqual([e["step"] for e in events if e["type"] == "sandbox_complete"], [3, 6])
        run(world, choose, events.append, lambda: True, write=no_write)
        self.assertEqual(world.next_step, 6)
