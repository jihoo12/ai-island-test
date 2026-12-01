"""End-to-end checks for the optional web UI, against a fake Ollama endpoint."""
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import re
import socket
import subprocess
import sys
from threading import Thread
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

SCRIPT = Path(__file__).with_name("swarm_test.py")


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def parse_sse(raw):
    events = []
    for block in raw.split("\n\n"):
        for line in block.splitlines():
            if line.startswith("data:"):
                events.append(json.loads(line[5:].strip()))
    return events


class WebUITest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.requests = []

        class OllamaHandler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def do_POST(self):
                payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                cls.requests.append((self.path, payload))
                system, user = (message["content"] for message in payload["messages"])
                if "You live on a small island" in system:
                    menu = user.split("Choose one:\n", 1)[1].splitlines()
                    choice = next((line for line in menu if "Build sign" in line),
                                  next(line for line in menu if line.endswith(". Wait")))
                    answer = json.dumps({"choice": int(choice.split(".", 1)[0])})
                elif "Write the exact words" in system:
                    answer = json.dumps({"text": "작은 섬"})
                elif "You are an islander" in system:
                    options = [line for line in user.splitlines() if re.match(r"^[1-5]\. ", line)]
                    schema = payload["format"]
                    assert schema["properties"]["choice"]["enum"] == list(range(1, len(options) + 1))
                    answer = json.dumps({"choice": len(options)})
                elif "You are voting" in system:
                    ballot = json.loads(user)["answers"]
                    answer = f"VOTE: {ballot[0]['id']}\n첫 번째 답이 더 정확해 보여요."
                else:
                    answer = f"직접 답변: {user}"
                self.send_response(200)
                self.send_header("Content-Type", "application/x-ndjson")
                self.end_headers()
                if not payload["stream"]:
                    self.wfile.write(json.dumps({
                        "message": {"content": answer}, "done": True, "done_reason": "stop",
                    }).encode())
                    return
                for index in range(0, len(answer), 3):
                    if payload["think"]:
                        self.wfile.write(
                            (json.dumps({"message": {"thinking": "THINK "}, "done": False})
                             + "\n").encode()
                        )
                    self.wfile.write(
                        (json.dumps({"message": {"content": answer[index:index + 3]}, "done": False})
                         + "\n").encode()
                    )
                self.wfile.write(b'{"done":true,"done_reason":"stop"}\n')

        cls.ollama = ThreadingHTTPServer(("127.0.0.1", 0), OllamaHandler)
        cls.ollama.daemon_threads = True
        cls.ollama_thread = Thread(target=cls.ollama.serve_forever, daemon=True)
        cls.ollama_thread.start()

        cls.port = free_port()
        cls.proc = subprocess.Popen(
            [
                sys.executable, str(SCRIPT), "--web", "--bind", "127.0.0.1",
                "--port", str(cls.port), "--think", "--workers", "3",
                "--host", f"http://127.0.0.1:{cls.ollama.server_port}",
            ],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        lines = []
        reader = Thread(target=lambda: lines.append(cls.proc.stdout.readline()), daemon=True)
        reader.start()
        reader.join(timeout=10)
        if reader.is_alive() or not lines:
            cls.proc.kill()
            cls.proc.communicate()
            raise AssertionError("Web UI did not start in time")
        match = re.search(r"http://\S+", lines[0])
        if not match:
            cls.proc.kill()
            raise AssertionError(f"Unexpected startup line: {lines[0]!r}")
        cls.url = match.group(0)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        try:
            cls.proc.communicate(timeout=5)
        except subprocess.TimeoutExpired:
            cls.proc.kill()
            cls.proc.communicate()
        cls.ollama.shutdown()
        cls.ollama.server_close()
        cls.ollama_thread.join()

    def get(self, path):
        return urlopen(self.url + path, timeout=10)

    def ask(self, question):
        request = Request(
            self.url + "/api/ask",
            data=json.dumps({"question": question}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urlopen(request, timeout=20) as response:
            return response.status, response.read().decode()

    def test_serves_page_and_info(self):
        body = self.get("/").read().decode()
        self.assertIn("<!doctype html", body.lower())
        self.assertIn("Ollama Swarm", body)
        self.assertIn("/api/ask", body)
        self.assertIn("투표 결과", body)

        info = json.loads(self.get("/api/info").read())
        self.assertEqual(info["model"], "qwen3:0.6b")
        self.assertEqual(info["workers"], 3)
        self.assertTrue(info["think"])
        self.assertEqual(info["roles"], ["answerer 1", "answerer 2", "answerer 3"])
        self.assertEqual(info["labels"]["answerer 2"], "답변자 2")
        self.assertEqual(info["labels"]["final"], "종합자")
        self.assertEqual(
            info["temperatures"],
            {"answerer 1": 0.2, "answerer 2": 0.6, "answerer 3": 1.0},
        )

    def test_ask_streams_answers_votes_and_final(self):
        before = len(self.requests)
        status, raw = self.ask("백업이 뭐야?")
        self.assertEqual(status, 200)
        events = parse_sse(raw)
        self.assertGreater(len(events), 8)

        self.assertEqual(events[0]["type"], "meta")
        self.assertEqual(events[0]["roles"], ["answerer 1", "answerer 2", "answerer 3"])
        self.assertEqual(
            events[0]["temperatures"],
            {"answerer 1": 0.2, "answerer 2": 0.6, "answerer 3": 1.0},
        )
        self.assertEqual(events[1]["type"], "question")
        self.assertEqual(events[1]["text"], "백업이 뭐야?")
        self.assertEqual(events[-1]["type"], "complete")

        answers = defaultdict(str)
        thinking = defaultdict(str)
        done = set()
        vote_starts = 0
        vote_events = []
        tallies = []
        for event in events:
            if event["type"] == "delta":
                target = thinking if event["kind"] == "thinking" else answers
                target[event["label"]] += event["text"]
            elif event["type"] == "done":
                done.add(event["label"])
            elif event["type"] == "vote_start":
                vote_starts += 1
            elif event["type"] == "vote":
                vote_events.append(event)
            elif event["type"] == "tally":
                tallies.append(event)

        for index in (1, 2, 3):
            self.assertEqual(answers[f"answerer {index}"], "직접 답변: 백업이 뭐야?")
        self.assertEqual(answers["final"], "직접 답변: 백업이 뭐야?")
        self.assertEqual(done, {"answerer 1", "answerer 2", "answerer 3", "final"})
        self.assertIn("THINK", thinking["answerer 1"])
        self.assertEqual(vote_starts, 3)
        self.assertEqual(len(vote_events), 3)
        self.assertEqual(len(tallies), 1)
        self.assertEqual(events[-1]["answer"], "직접 답변: 백업이 뭐야?")

        tally = tallies[0]
        self.assertEqual(tally["counted"], 3)
        self.assertEqual(sum(row["votes"] for row in tally["counts"]), 3)
        self.assertEqual(tally["winner"], 1)
        self.assertTrue(all(event["candidate"] for event in vote_events))
        self.assertTrue(all(event["candidate_label"] for event in vote_events))

        sent = self.requests[before:]
        self.assertEqual(len(sent), 6)
        for path, payload in sent:
            self.assertEqual(path, "/api/chat")
        for _, payload in sent[:3]:
            self.assertTrue(payload["stream"])
            self.assertTrue(payload["think"])
        self.assertEqual(
            sorted(payload["options"]["temperature"] for _, payload in sent[:3]),
            [0.2, 0.6, 1.0],
        )
        for _, payload in sent[3:6]:
            self.assertFalse(payload["stream"])
            self.assertEqual(payload["options"]["temperature"], 0)
            self.assertIn("You are voting", payload["messages"][0]["content"])

    def post_island(self, policy, seed=42, hints=False):
        return urlopen(Request(
            self.url + "/api/island",
            data=json.dumps({"policy": policy, "seed": seed, "hints": hints}).encode(),
            headers={"Content-Type": "application/json"},
        ), timeout=20)

    def test_island_page_and_streams(self):
        with self.get("/island") as response:
            html = response.read().decode()
        self.assertIn("폭풍 전의 섬", html)
        self.assertIn("/api/island", html)
        before = len(self.requests)
        reports = []
        for policy, hints in (("random", False), ("model", False), ("model", True)):
            with self.post_island(policy, hints=hints) as response:
                self.assertIn("text/event-stream", response.headers["Content-Type"])
                events = parse_sse(response.read().decode())
            self.assertEqual(events[0]["phase"], "start")
            self.assertEqual(events[-1]["type"], "island_complete")
            self.assertIs(events[0]["hints"], hints)
            self.assertIs(events[-1]["hints"], hints)
            actions = [e for e in events if e["type"] == "island_action"]
            self.assertEqual(len(actions), 30)
            self.assertTrue(all(e["action"] for e in actions))
            reports.append(events[0]["agents"])
            if policy == "random":
                self.assertEqual(len(self.requests), before)
        self.assertTrue(all(start == reports[0] for start in reports))
        sent = self.requests[before:]
        self.assertEqual(len(sent), 60)
        self.assertTrue(all('Planning hint:' not in d['messages'][1]['content'] for _, d in sent[:30]))
        self.assertTrue(all('Planning hint:' in d['messages'][1]['content'] for _, d in sent[30:]))
        self.assertTrue(all(path == "/api/chat" and data["model"] == "qwen3:0.6b"
                            for path, data in sent))
        self.assertTrue(all(data["stream"] and data["think"] for _, data in sent))
        self.assertTrue(all(data["format"]["required"] == ["choice"] for _, data in sent))
        self.assertTrue(all(len(data["format"]["properties"]["choice"]["enum"]) >= 2
                            for _, data in sent))

    def test_island_rejects_invalid_parameters(self):
        variants = [("bad", 42, False), ("model", True, False), ("model", -1, False),
                    ("model", 42, "true"), ("random", 42, True)]
        for policy, seed, hints in variants:
            with self.subTest(policy=policy, seed=seed, hints=hints):
                with self.assertRaises(HTTPError) as caught:
                    self.post_island(policy, seed, hints)
                self.assertEqual(caught.exception.code, 400)

    def post_sandbox(self, payload):
        request = Request(
            self.url + "/api/sandbox",
            data=json.dumps(payload).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urlopen(request, timeout=20) as response:
            return parse_sse(response.read().decode())

    def test_sandbox_keeps_structures_across_observations(self):
        with self.get("/sandbox") as response:
            self.assertIn("작은 섬, 자유 모드", response.read().decode())
        before = len(self.requests)
        first = self.post_sandbox({"seed": 42})
        self.assertEqual(first[0]["type"], "sandbox_session")
        self.assertEqual(first[-1]["type"], "sandbox_complete")
        self.assertEqual(first[-1]["step"], 12)
        self.assertEqual(len(first[-1]["board"]), 5)
        self.assertTrue(any(cell["text"] == "작은 섬"
                            for row in first[-1]["board"] for cell in row))
        second = self.post_sandbox({"world": first[0]["world"]})
        self.assertEqual(second[1]["board"], first[-1]["board"])
        self.assertEqual(second[-1]["step"], 24)
        requests = [data for _, data in self.requests[before:]]
        choices = [data for data in requests if data["format"]["required"] == ["choice"]]
        writes = [data for data in requests if data["format"]["required"] == ["text"]]
        self.assertEqual((len(choices), len(writes)), (24, 3))
        self.assertTrue(all(set(data["format"]["properties"]) == {"choice"} for data in choices))
        self.assertTrue(all("Choose one:" not in data["messages"][1]["content"] for data in writes))
        self.assertEqual(sum(e["type"] == "sandbox_writing" for e in first + second), 3)
        self.assertIn("작은 섬", choices[-1]["messages"][1]["content"])
        with self.assertRaises(HTTPError) as caught:
            self.post_sandbox({"world": "unknown"})
        self.assertEqual(caught.exception.code, 404)

    def test_empty_question_is_rejected(self):
        request = Request(
            self.url + "/api/ask",
            data=json.dumps({"question": "   "}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with self.assertRaises(HTTPError) as caught:
            urlopen(request, timeout=10)
        self.assertEqual(caught.exception.code, 400)
        self.assertIn("required", json.load(caught.exception).get("error", ""))

    def test_unknown_path_is_404(self):
        with self.assertRaises(HTTPError) as caught:
            self.get("/nope")
        self.assertEqual(caught.exception.code, 404)


if __name__ == "__main__":
    unittest.main()
