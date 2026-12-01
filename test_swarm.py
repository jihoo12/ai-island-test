"""End-to-end CLI checks with a fake Ollama HTTP endpoint."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import subprocess
import sys
from threading import Thread
import unittest

SCRIPT = Path(__file__).with_name("swarm_test.py")


class SwarmTest(unittest.TestCase):
    def execute(self, *, bad_worker=False, api_error=False):
        requests = []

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
                self.wfile.write(json.dumps(response).encode())

        with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                proc = subprocess.run(
                    [sys.executable, str(SCRIPT), "--host", f"http://127.0.0.1:{server.server_port}"],
                    capture_output=True, text=True, timeout=10,
                )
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

    def test_api_error(self):
        proc, _ = self.execute(api_error=True)
        self.assertEqual(proc.returncode, 1)
        self.assertIn("model not found", proc.stderr)


if __name__ == "__main__":
    unittest.main()
