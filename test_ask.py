"""Exercise the question CLI over the same HTTP API used for local Ollama."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import Lock, Thread
import unittest

import swarm_test

SCRIPT = Path(__file__).with_name("swarm_test.py")


class TemperatureTest(unittest.TestCase):
    def test_answerers_get_a_rising_spread(self):
        self.assertEqual(swarm_test.answerer_temperatures(3), [0.2, 0.6, 1.0])
        for count in range(2, 9):
            values = swarm_test.answerer_temperatures(count)
            self.assertEqual(len(values), count)
            self.assertEqual(len(set(values)), count)
            self.assertEqual(values[0], 0.2)
            self.assertEqual(values[-1], 1.0)
            self.assertTrue(all(0 <= value <= 1 for value in values))


class ParseVoteTest(unittest.TestCase):
    def test_vote_line_and_reason(self):
        candidate, reason = swarm_test.parse_vote("VOTE: 2\n가장 정확해요.", {1, 2, 3})
        self.assertEqual(candidate, 2)
        self.assertEqual(reason, "가장 정확해요.")

    def test_bare_number_is_accepted(self):
        candidate, reason = swarm_test.parse_vote("2번이 더 좋아요", {1, 2})
        self.assertEqual(candidate, 2)
        self.assertEqual(reason, "2번이 더 좋아요")

    def test_id_outside_the_ballot_is_rejected(self):
        candidate, _ = swarm_test.parse_vote("VOTE: 9", {1, 2})
        self.assertIsNone(candidate)

    def test_empty_reply_is_an_abstention(self):
        self.assertEqual(swarm_test.parse_vote("", {1, 2}), (None, ""))


class AskTest(unittest.TestCase):
    def execute(self, *args, stdin="", empty_worker=False):
        requests = []
        answer_calls = [0]
        counter_lock = Lock()

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                requests.append((self.path, payload))
                system, user = (msg["content"] for msg in payload["messages"])
                if "You are voting" in system:
                    ballot = json.loads(user)["answers"]
                    answer = f"VOTE: {ballot[0]['id']}\n첫 번째 답이 더 정확해 보여요."
                else:
                    with counter_lock:
                        answer_calls[0] += 1
                        first_answer = answer_calls[0] == 1
                    answer = "" if empty_worker and first_answer else f"직접 답변: {user}"
                self.send_response(200)
                self.end_headers()
                if payload["stream"]:
                    for fragment in (answer[:2], answer[2:]):
                        if fragment:
                            self.wfile.write(
                                (json.dumps({"message": {"content": fragment}, "done": False})
                                 + "\n").encode()
                            )
                    self.wfile.write(b'{"done":true,"done_reason":"stop"}\n')
                else:
                    self.wfile.write(json.dumps({
                        "message": {"content": answer, "thinking": "THINKING_NOT_A_CANDIDATE"},
                        "done": True, "done_reason": "stop",
                    }).encode())

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                cmd = [sys.executable, str(SCRIPT), "--host", f"http://127.0.0.1:{server.server_port}"]
                proc = subprocess.run(
                    cmd + list(args), input=stdin, capture_output=True, encoding="utf-8",
                    timeout=15,
                )
            finally:
                server.shutdown()
                thread.join()
        return proc, requests

    def test_answers_vote_and_final_reach_moderator(self):
        question = "백업이 뭐야?"
        proc, requests = self.execute("--json", "--think", "--ask", question)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(requests), 6)
        for path, data in requests:
            self.assertEqual(path, "/api/chat")
            self.assertEqual(data["model"], "qwen3:0.6b")
            self.assertFalse(data["stream"])
            self.assertTrue(data["think"])

        answers, votes = requests[:3], requests[3:6]
        for _, data in answers:
            self.assertEqual(data["messages"][1]["content"], question)
            self.assertIn("Give a direct, concrete answer.", data["messages"][0]["content"])
        self.assertEqual(
            sorted(data["options"]["temperature"] for _, data in answers),
            [0.2, 0.6, 1.0],
        )

        excluded = set()
        for _, data in votes:
            self.assertIn("You are voting", data["messages"][0]["content"])
            self.assertEqual(data["options"]["temperature"], 0)
            packet = json.loads(data["messages"][1]["content"])
            self.assertEqual(packet["question"], question)
            self.assertEqual(len(packet["answers"]), 2)
            self.assertNotIn("THINKING_NOT_A_CANDIDATE", data["messages"][1]["content"])
            voted_ids = {row["id"] for row in packet["answers"]}
            self.assertTrue(voted_ids < {1, 2, 3})
            excluded |= {1, 2, 3} - voted_ids
        self.assertEqual(excluded, {1, 2, 3})

        report = json.loads(proc.stdout)
        self.assertEqual(report["final"]["output"], f"직접 답변: {question}")
        self.assertEqual(report["final"]["votes"], 2)
        self.assertEqual(report["tally"]["winner"], 1)
        self.assertEqual([row["role"] for row in report["candidates"]],
                         ["answerer 1", "answerer 2", "answerer 3"])
        self.assertEqual(
            {row["role"]: row["temperature"] for row in report["workers"]},
            {"answerer 1": 0.2, "answerer 2": 0.6, "answerer 3": 1.0},
        )
        self.assertEqual(len(report["votes"]), 3)

    def test_interactive_questions_and_quit(self):
        proc, requests = self.execute(
            "--ask", stdin="\n첫 번째 질문\n두 번째 질문\n/quit\n무시할 질문\n",
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(requests), 12)
        self.assertIn("You> ", proc.stdout)
        for role in ("answerer 1", "answerer 2", "answerer 3", "final"):
            self.assertGreaterEqual(proc.stdout.count(f"[{role} | answer] "), 2)
        self.assertEqual(proc.stdout.count("[final] selected by the vote"), 2)
        self.assertNotIn("무시할 질문", proc.stdout)
        self.assertEqual(proc.stdout.count("Voted for answer"), 6)
        self.assertEqual(proc.stdout.count("[vote] Counted 3 vote(s)"), 2)
        for offset, question in ((0, "첫 번째 질문"), (6, "두 번째 질문")):
            batch = requests[offset:offset + 6]
            self.assertEqual(
                [payload["messages"][1]["content"] for _, payload in batch[:3]],
                [question] * 3,
            )
            self.assertTrue(all("You are voting" in payload["messages"][0]["content"]
                                for _, payload in batch[3:6]))

    def test_empty_worker_is_not_forwarded(self):
        proc, requests = self.execute("--json", "--ask", "hello", empty_worker=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        report = json.loads(proc.stdout)
        self.assertEqual(len(report["candidates"]), 2)
        self.assertEqual({row["answer"] for row in report["candidates"]},
                         {"직접 답변: hello"})
        self.assertEqual(len(requests), 6)
        self.assertEqual(report["final"]["output"], "직접 답변: hello")


if __name__ == "__main__":
    unittest.main()
