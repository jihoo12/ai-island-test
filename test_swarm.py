"""End-to-end CLI checks with a fake Ollama HTTP endpoint."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import subprocess
import sys
from threading import Event, Thread
import unittest

SCRIPT = Path(__file__).with_name("swarm_test.py")


class SwarmTest(unittest.TestCase):
    def execute(self, *, bad_worker=False, api_error=False, live=False, interrupted=False):
        requests = []
        answer_printed = Event()

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                requests.append((self.path, payload))
                prompt = payload["messages"][-1]["content"]
                terms = re.findall(r"[0-9]+", prompt)
                output = str(sum(map(int, terms)))
                if bad_worker and prompt.startswith("Add these numbers:") and len(terms) == 3:
                    output = "The answer is " + output
                response = {"message": {"content": output}, "eval_count": 2}
                if api_error:
                    response = {"error": "model not found"}
                self.send_response(404 if api_error else 200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                if not payload["stream"] or api_error:
                    self.wfile.write(json.dumps(response).encode())
                    return

                def send(event):
                    self.wfile.write((json.dumps(event) + "\n").encode())
                    self.wfile.flush()

                if interrupted:
                    send({"message": {"content": output}, "done": False})
                    return
                if payload["think"]:
                    send({"message": {"thinking": "Thinking."}, "done": False})
                send({"message": {"content": output}, "done": False})
                if prompt == "What is 1 + 1?" and not answer_printed.wait(timeout=5):
                    send({"error": "first reply was not printed while streaming"})
                    return
                send({"message": {"content": "\n"}, "done": False})
                send({"message": {"content": ""}, "done": True, "done_reason": "stop", "eval_count": 2})

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                cmd = [sys.executable, str(SCRIPT), "--host", f"http://127.0.0.1:{server.server_port}"]
                if not live:
                    proc = subprocess.run(cmd + ["--json"], capture_output=True, text=True, timeout=10)
                elif interrupted:
                    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=10)
                else:
                    # Keep the warm-up response open until the client flushes its answer.
                    with subprocess.Popen(
                        cmd + ["--think"], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True
                    ) as child:
                        prefix = []

                        # Read characters rather than lines, since a partial answer has no newline yet.
                        def observe_fragment():
                            while not "".join(prefix).endswith("[warm-up | answer] 2"):
                                char = child.stdout.read(1)
                                if not char:
                                    return
                                prefix.append(char)
                            answer_printed.set()

                        reader = Thread(target=observe_fragment, daemon=True)
                        reader.start()
                        reader.join(timeout=7)
                        if reader.is_alive():
                            child.kill()
                            reader.join()
                            self.fail("Timed out waiting for the first streamed fragment")
                        try:
                            rest, stderr = child.communicate(timeout=5)
                        except subprocess.TimeoutExpired:
                            child.kill()
                            child.communicate()
                            raise
                        proc = subprocess.CompletedProcess(cmd, child.returncode, "".join(prefix) + rest, stderr)
            finally:
                server.shutdown()
                thread.join()
        return proc, requests

    def test_single_and_swarm(self):
        proc, requests = self.execute()
        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertTrue(result["single"]["correct"])
        self.assertTrue(result["swarm"]["correct"])
        self.assertTrue(result["swarm"]["reducer"]["matches_worker_sum"])
        self.assertEqual(len(requests), 6)
        for path, payload in requests:
            self.assertEqual(path, "/api/chat")
            self.assertEqual(payload["model"], "qwen3:0.6b")
            self.assertIs(payload["think"], False)
            self.assertIs(payload["stream"], False)
        subtotals = [sum(group) for group in result["groups"]]
        prompt = requests[-1][1]["messages"][-1]["content"]
        self.assertEqual(prompt, f"Add these worker subtotals: {', '.join(map(str, subtotals))}.")

    def test_invalid_worker_does_not_reach_reducer(self):
        proc, requests = self.execute(bad_worker=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertTrue(result["single"]["correct"])
        self.assertFalse(result["swarm"]["correct"])
        self.assertIsNone(result["swarm"]["reducer"])
        self.assertEqual(len(requests), 5)

    def test_live_transcript_flushes_before_stream_ends(self):
        proc, requests = self.execute(live=True)
        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(len(requests), 6)
        for _, payload in requests:
            self.assertIs(payload["stream"], True)
            self.assertIs(payload["think"], True)
        for label in ("warm-up", "single", "worker 1", "worker 2", "worker 3", "reducer"):
            self.assertIn(f"[{label} | thinking] Thinking.", proc.stdout)
            self.assertIn(f"[{label} | answer] ", proc.stdout)
        self.assertIn("[result] swarm: correct", proc.stdout)

    def test_interrupted_stream_is_an_error(self):
        proc, _ = self.execute(live=True, interrupted=True)
        self.assertEqual(proc.returncode, 1)
        self.assertIn("before sending done", proc.stderr)

    def test_api_error(self):
        proc, _ = self.execute(api_error=True)
        self.assertEqual(proc.returncode, 1)
        self.assertIn("model not found", proc.stderr)


if __name__ == "__main__":
    unittest.main()
