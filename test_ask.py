"""Exercise the question CLI over the same HTTP API used for local Ollama."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import subprocess
import sys
from threading import Thread
import unittest

SCRIPT = Path(__file__).with_name("swarm_test.py")


class AskTest(unittest.TestCase):
    def execute(self, *args, stdin="", empty_worker=False):
        requests = []

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                requests.append((self.path, payload))
                system, user = (msg["content"] for msg in payload["messages"])
                if system.startswith("Answer in") and "Write one final answer" in system:
                    answer = "종합 답변"
                elif "flag likely mistakes" in system:
                    answer = "" if empty_worker else "검토한 답변"
                elif "with an example" in system:
                    answer = "설명하는 답변"
                else:
                    answer = f"직접 답변: {user}"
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
                    timeout=10,
                )
            finally:
                server.shutdown()
                thread.join()
        return proc, requests

    def test_one_question_role_responses_reach_final_agent(self):
        question = "백업이 뭐야?"
        proc, requests = self.execute("--json", "--think", "--ask", question)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(requests), 4)
        for path, data in requests:
            self.assertEqual(path, "/api/chat")
            self.assertEqual(data["model"], "qwen3:0.6b")
            self.assertFalse(data["stream"])
            self.assertTrue(data["think"])
        self.assertEqual({data["messages"][1]["content"] for _, data in requests[:3]}, {question})
        final_input = requests[-1][1]["messages"][1]["content"]
        self.assertNotIn("THINKING_NOT_A_CANDIDATE", final_input)
        packet = json.loads(final_input)
        self.assertEqual(packet["question"], question)
        self.assertEqual([row["role"] for row in packet["candidates"]],
                         ["answerer", "reviewer", "explainer"])
        self.assertEqual([row["answer"] for row in packet["candidates"]],
                         [f"직접 답변: {question}", "검토한 답변", "설명하는 답변"])
        self.assertEqual(json.loads(proc.stdout)["final"]["output"], "종합 답변")

    def test_interactive_questions_and_quit(self):
        proc, requests = self.execute(
            "--ask", stdin="\n첫 번째 질문\n두 번째 질문\n/quit\n무시할 질문\n",
        )
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(requests), 8)
        self.assertIn("You> ", proc.stdout)
        for role in ("answerer", "reviewer", "explainer", "final"):
            self.assertGreaterEqual(proc.stdout.count(f"[{role} | answer] "), 2)
        self.assertEqual(proc.stdout.count("종합 답변"), 2)
        self.assertNotIn("무시할 질문", proc.stdout)
        for b, question in ((0, "첫 번째 질문"), (4, "두 번째 질문")):
            inputs = [payload["messages"][1]["content"] for _, payload in requests[b : b + 4]]
            self.assertEqual(inputs[:3], [question] * 3)
            self.assertEqual(json.loads(inputs[3])["question"], question)

    def test_empty_worker_is_not_forwarded(self):
        proc, requests = self.execute("--json", "--ask", "hello", empty_worker=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        packet = json.loads(requests[-1][1]["messages"][1]["content"])
        self.assertEqual([item["role"] for item in packet["candidates"]],
                         ["answerer", "explainer"])


if __name__ == "__main__":
    unittest.main()
