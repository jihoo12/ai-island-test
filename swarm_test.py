#!/usr/bin/env python3
"""Benchmark or ask a swarm of local Ollama agents."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import random
import re
import sys
from threading import Lock
from time import perf_counter
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SYSTEM = "Solve the arithmetic task. Reply with exactly one integer and nothing else."


class Transcript:
    """Keep concurrent fragments readable without waiting for an agent to finish."""

    def __init__(self):
        self.lock = Lock()
        self.active = None

    def event(self, event):
        """Render one structured agent event; subclasses can forward it instead."""
        kind = event.get("type")
        if kind == "question":
            self.line("you", event["text"])
        elif kind in ("prompt", "note"):
            self.line(event["label"], event["text"])
        elif kind == "delta":
            self.chunk(event["label"], event["kind"], event["text"])
        elif kind == "done":
            if event.get("reason") == "vote":
                self.line(event["label"], "selected by the vote")
            else:
                reason = event.get("reason") or "done"
                self.line(event["label"], f"{reason} ({event['seconds']:.3f}s)")
        elif kind == "vote_start":
            self.line(event["label"], "Voting for the best answer...")
        elif kind == "vote":
            if event["candidate"] is None:
                detail = f": {event['reason']}" if event.get("reason") else ""
                self.line(event["label"], f"Vote not counted{detail}")
            else:
                target = f"answer {event['candidate']}"
                if event.get("candidate_label"):
                    target += f" ({event['candidate_label']})"
                detail = f": {event['reason']}" if event.get("reason") else ""
                self.line(event["label"], f"Voted for {target}{detail}")
        elif kind == "tally":
            self.line("vote", f"Counted {event['counted']} vote(s)")
            for row in event["counts"]:
                self.line("vote", f"answer {row['id']} ({row['role']}): {row['votes']} vote(s)")
            if event["winner"] is None:
                self.line("vote", "No valid votes; using the first answer.")
            elif event["tie"]:
                self.line("vote", (
                    f"Winner: answer {event['winner']} ({event['winner_label']}) "
                    "after a tie-break"
                ))
            else:
                self.line("vote", (
                    f"Winner: answer {event['winner']} ({event['winner_label']})"
                ))

    def chunk(self, label, kind, text):
        if not text:
            return
        speaker = (label, kind)
        with self.lock:
            if self.active != speaker:
                if self.active is not None:
                    print()
                print(f"[{label} | {kind}] ", end="")
                self.active = speaker
            print(text, end="", flush=True)

    def line(self, label, text):
        with self.lock:
            if self.active is not None:
                print()
                self.active = None
            print(f"[{label}] {text}", flush=True)


def stream_reply(response, emit):
    parts = {"content": [], "thinking": []}
    for line in response:
        if not line.strip():
            continue
        event = json.loads(line)
        if not isinstance(event, dict):
            raise RuntimeError("Unexpected Ollama streaming event")
        if "error" in event:
            raise RuntimeError(f"Ollama stream: {event['error']}")
        message = event.get("message", {})
        if not isinstance(message, dict):
            raise RuntimeError("Unexpected Ollama streaming message")
        for kind in ("thinking", "content"):
            text = message.get(kind, "")
            if not isinstance(text, str):
                raise RuntimeError(f"Ollama stream returned invalid message.{kind}")
            if text:
                parts[kind].append(text)
                emit(kind, text)
        if event.get("done") is True:
            return {
                **event,
                "message": {kind: "".join(chunks) for kind, chunks in parts.items()},
            }
    raise RuntimeError("Ollama closed the stream before sending done")


def chat(url, model, prompt, timeout, *, emit=None, think=False, system=SYSTEM, limit=None,
         temperature=0, format_schema=None):
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": prompt},
        ],
        "stream": emit is not None,
        "think": think,
        "keep_alive": "5m",
        "options": {
            "temperature": temperature,
            "num_predict": limit if limit is not None else (512 if think else 32),
        },
    }
    if format_schema is not None:
        payload["format"] = format_schema
    request = Request(url, json.dumps(payload).encode(), {"Content-Type": "application/json"})
    start = perf_counter()
    try:
        with urlopen(request, timeout=timeout) as response:
            data = json.load(response) if emit is None else stream_reply(response, emit)
    except HTTPError as exc:
        detail = exc.read(2048).decode(errors="replace")
        raise RuntimeError(f"Ollama HTTP {exc.code}: {detail}") from exc
    except (URLError, OSError) as exc:
        raise RuntimeError(f"Ollama at {url}: {exc}") from exc
    except (ValueError, UnicodeError) as exc:
        raise RuntimeError("Ollama returned invalid JSON") from exc

    if not isinstance(data, dict) or not isinstance(data.get("message"), dict):
        raise RuntimeError(f"Unexpected Ollama response: {str(data)[:300]}")
    output = data["message"].get("content")
    if not isinstance(output, str):
        raise RuntimeError("Ollama response is missing message.content")
    output = output.strip()
    result = {
        "answer": int(output) if re.fullmatch(r"[+-]?[0-9]{1,16}", output) else None,
        "output": output,
        "seconds": round(perf_counter() - start, 3),
        "output_tokens": data.get("eval_count"),
        "done_reason": data.get("done_reason"),
    }
    if think:
        result["thinking"] = data["message"].get("thinking", "")
    return result


def score(result, expected):
    return {**result, "expected": expected, "correct": result["answer"] == expected}


def sum_prompt(numbers, label="numbers"):
    return f"Add these {label}: " + ", ".join(map(str, numbers)) + "."


def make_caller(args, transcript):
    url = args.host.rstrip("/") + "/api/chat"

    def call(label, prompt, *, system=SYSTEM, limit=None, display=None, visible=True,
             temperature=0):
        emit = None
        if transcript is not None and visible:
            transcript.event({
                "type": "prompt", "label": label,
                "text": prompt if display is None else display,
            })

            def emit(kind, text):
                transcript.event({
                    "type": "delta", "label": label,
                    "kind": "answer" if kind == "content" else kind, "text": text,
                })

        result = chat(
            url, args.model, prompt, args.timeout,
            emit=emit, think=args.think, system=system, limit=limit,
            temperature=temperature,
        )
        if transcript is not None and visible:
            transcript.event({
                "type": "done", "label": label,
                "seconds": result["seconds"], "reason": result["done_reason"],
            })
        return result

    return call


def run(args, transcript=None):
    rng = random.Random(args.seed)
    groups = [[rng.randint(1, 9) for _ in range(3)] for _ in range(args.workers)]
    numbers = [n for group in groups for n in group]
    expected = sum(numbers)
    call = make_caller(args, transcript)

    def worker(item):
        index, group = item
        return call(f"worker {index}", sum_prompt(group))

    # Warm up before timing either approach; do not include this request in results.
    call("warm-up", "What is 1 + 1?")
    report = {"model": args.model, "seed": args.seed, "groups": groups, "expected": expected}
    if args.mode in ("single", "both"):
        report["single"] = score(call("single", sum_prompt(numbers)), expected)

    if args.mode in ("swarm", "both"):
        start = perf_counter()
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            raw_workers = list(pool.map(worker, enumerate(groups, start=1)))
        workers = [score(raw, sum(group)) for raw, group in zip(raw_workers, groups)]
        subtotals = [worker["answer"] for worker in workers]
        # Give the reducer only the workers' answers, not the original numbers.
        if any(answer is None for answer in subtotals):
            reducer = None
            error = "At least one worker did not return a single integer; skipped reducer."
        else:
            reducer = score(call("reducer", sum_prompt(subtotals, "worker subtotals")), expected)
            reducer["matches_worker_sum"] = reducer["answer"] == sum(subtotals)
            error = None
        report["swarm"] = {
            "workers": workers,
            "reducer": reducer,
            "error": error,
            "correct": reducer is not None and reducer["correct"],
            "seconds": round(perf_counter() - start, 3),
        }
    return report


QA_SYSTEM = "Answer in the same language as the question. Be concise. Say when uncertain."
ANSWERER_SYSTEM = QA_SYSTEM + " Give a direct, concrete answer."
VOTE_SYSTEM = (
    QA_SYSTEM + " You are voting on answers written by other agents. "
    "Choose the single most correct answer to the question. "
    "Reply with `VOTE: <id>` on the first line, then one short sentence explaining your choice. "
    "Use only an id from the provided list."
)


def answerer_labels(count):
    return [f"answerer {index}" for index in range(1, count + 1)]


def answerer_temperatures(count):
    """Spread answerers from calm to creative so their answers can differ."""
    if count <= 1:
        return [0.2]
    return [round(0.2 + 0.8 * index / (count - 1), 2) for index in range(count)]


VOTE_PATTERN = re.compile(r"VOTE\s*[:：]?\s*([0-9]+)", re.IGNORECASE)
VOTE_PREFIX = re.compile(r"^\s*VOTE\s*[:：]?\s*[0-9]+\s*[.:\-–—]?\s*", re.IGNORECASE)


def parse_vote(output, allowed):
    """Turn a small model's vote reply into a candidate id and a short reason."""
    if not isinstance(output, str):
        return None, ""
    allowed = set(allowed)
    match = VOTE_PATTERN.search(output)
    if match is None:
        match = re.search(r"([0-9]{1,3})", output)
    candidate = int(match.group(1)) if match else None
    if candidate not in allowed:
        candidate = None
    reason = " ".join(VOTE_PREFIX.sub("", output).split())
    return candidate, reason[:240]


def ask_swarm(args, question, transcript):
    call = make_caller(args, transcript)
    labels = answerer_labels(args.workers)
    start = perf_counter()

    def answer(item):
        label, temperature = item
        reply = call(
            label, question, system=ANSWERER_SYSTEM,
            limit=768 if args.think else 224,
            display="Generating an independent answer...",
            temperature=temperature,
        )
        return {"role": label, "temperature": temperature, **reply}

    if transcript is not None:
        transcript.event({"type": "question", "text": question})
    assignments = list(zip(labels, answerer_temperatures(len(labels))))
    with ThreadPoolExecutor(max_workers=len(labels)) as pool:
        answers = list(pool.map(answer, assignments))

    # Send only the user-visible answers, not the workers' thinking traces.
    candidates = []
    for index, reply in enumerate(answers, start=1):
        if reply["output"]:
            candidates.append({
                "id": index, "role": reply["role"], "answer": reply["output"],
                "truncated": reply["done_reason"] == "length",
            })
    if not candidates:
        raise RuntimeError("No agent returned an answer. Try again without --think.")
    if transcript is not None and len(candidates) != len(answers):
        transcript.event({
            "type": "note", "label": "swarm",
            "text": f"{len(answers) - len(candidates)} agent(s) returned no answer.",
        })

    votes = []
    if len(candidates) > 1:
        def cast_vote(role):
            ballot = [
                {"id": candidate["id"], "answer": candidate["answer"]}
                for candidate in candidates if candidate["role"] != role
            ]
            if transcript is not None:
                transcript.event({"type": "vote_start", "label": role})
            result = call(
                role, json.dumps({"question": question, "answers": ballot}, ensure_ascii=False),
                system=VOTE_SYSTEM, limit=512 if args.think else 128,
                display="Casting a vote...", visible=False,
            )
            candidate, reason = parse_vote(
                result["output"], {row["id"] for row in ballot},
            )
            candidate_label = next(
                (row["role"] for row in candidates if row["id"] == candidate), None,
            )
            vote = {
                "role": role, "candidate": candidate,
                "candidate_label": candidate_label,
                "reason": reason, "raw": result["output"],
            }
            if transcript is not None:
                transcript.event({"type": "vote", "label": role, **vote})
            return vote

        with ThreadPoolExecutor(max_workers=len(labels)) as pool:
            votes = list(pool.map(cast_vote, labels))

    tally = {candidate["id"]: 0 for candidate in candidates}
    for vote in votes:
        if vote["candidate"] in tally:
            tally[vote["candidate"]] += 1
    counted = sum(tally.values())
    ranked = sorted(candidates, key=lambda candidate: (-tally[candidate["id"]], candidate["id"]))
    winner = ranked[0] if counted else None
    tied = bool(winner) and sum(
        1 for candidate in candidates if tally[candidate["id"]] == tally[winner["id"]]
    ) > 1
    tally_event = {
        "type": "tally", "counted": counted, "tie": tied,
        "winner": winner["id"] if winner else None,
        "winner_label": winner["role"] if winner else None,
        "counts": [
            {"id": candidate["id"], "role": candidate["role"], "votes": tally[candidate["id"]]}
            for candidate in ranked
        ],
    }
    if transcript is not None and len(candidates) > 1:
        transcript.event(tally_event)

    selected = winner if winner is not None else candidates[0]
    final = {
        "answer": None, "output": selected["answer"], "seconds": 0.0,
        "output_tokens": None, "done_reason": "vote",
        "votes": tally[selected["id"]] if winner is not None else 0,
    }
    if transcript is not None:
        transcript.event({
            "type": "prompt", "label": "final",
            "text": "Presenting the answer selected by the vote...",
        })
        transcript.event({
            "type": "delta", "label": "final", "kind": "answer", "text": selected["answer"],
        })
        transcript.event({
            "type": "done", "label": "final", "seconds": 0.0, "reason": "vote",
        })
    elapsed = round(perf_counter() - start, 3)
    if transcript is not None:
        transcript.event({
            "type": "note", "label": "swarm", "text": f"Finished in {elapsed:.3f}s",
        })
    return {
        "model": args.model, "question": question, "workers": answers,
        "candidates": candidates, "votes": votes, "tally": tally_event,
        "final": final, "seconds": elapsed,
    }


INTERACTIVE = object()


def run_questions(args, transcript):
    if args.ask is not INTERACTIVE:
        report = ask_swarm(args, args.ask.strip(), transcript)
        if args.json:
            print(json.dumps(report, ensure_ascii=False, indent=2))
        return
    transcript.event({
        "type": "note", "label": "swarm",
        "text": "Ask a question or type /quit to exit. Questions are independent.",
    })
    while True:
        try:
            question = input("You> ").strip()
        except EOFError:
            print()
            return
        if question == "/quit":
            return
        if question:
            ask_swarm(args, question, transcript)


def play_island(args, policy, seed, emit, cancelled=lambda: False, *, hints=False):
    from island import SYSTEM as ISLAND_SYSTEM, play

    def choose(name, prompt, count):
        schema = {
            "type": "object",
            "properties": {"choice": {"type": "integer", "enum": list(range(1, count + 1))}},
            "required": ["choice"],
            "additionalProperties": False,
        }

        def delta(kind, text):
            if args.think and kind == "thinking":
                emit({"type": "island_thinking", "agent": name, "text": text})

        return chat(
            args.host.rstrip("/") + "/api/chat", args.model, prompt, args.timeout,
            emit=delta if args.think else None, think=args.think,
            system=ISLAND_SYSTEM, limit=512 if args.think else 48, temperature=0.3,
            format_schema=schema,
        )["output"]

    return play(seed, policy, choose, emit, cancelled, hints=hints)


def play_sandbox(args, world, emit, cancelled):
    from sandbox import (SYSTEM as SANDBOX_SYSTEM, TEXT_SCHEMA, WRITING_SYSTEM,
                         choice_schema, run as run_sandbox)

    def request(name, prompt, system, schema, limit, temperature):
        def delta(kind, text):
            if kind == "thinking":
                emit({"type": "sandbox_thinking", "agent": name, "text": text})

        return chat(
            args.host.rstrip("/") + "/api/chat", args.model, prompt, args.timeout,
            emit=delta if args.think else None, think=args.think,
            system=system, limit=512 if args.think else limit, temperature=temperature,
            format_schema=schema,
        )["output"]

    def choose(name, prompt, count):
        return request(name, prompt, SANDBOX_SYSTEM, choice_schema(count), 48, 0.4)

    def write(name, prompt):
        return request(name, prompt, WRITING_SYSTEM, TEXT_SCHEMA, 96, 0.6)

    run_sandbox(world, choose, emit, cancelled, write=write)


def island_terminal(event):
    kind = event["type"]
    if kind == "island_state" and event["phase"] == "start":
        print(f"[island] Seed {event['seed']} · policy: {event['policy']} · "
              f"hints: {'on' if event['hints'] else 'off'}", flush=True)
    elif kind == "island_state" and event["phase"] == "turn":
        print(f"\n[island] Turn {event['turn']}/{event['turns']}  "
              f"Shelter {event['shelter']}/{event['shelter_goal']}", flush=True)
    elif kind == "island_wait":
        print(f"[{event['agent']}] choosing...", flush=True)
    elif kind == "island_thinking":
        text = "".join(c for c in event["text"] if c.isprintable() or c in "\n\t")
        print(text, end="", flush=True)
    elif kind == "island_action":
        action = event["action"] or f"Wait (invalid choice: {event['raw']!r})"
        print(f"[{event['agent']}] {action}", flush=True)
    elif kind == "island_meal":
        print("[meal] Missed: " + (", ".join(event["hungry"]) or "none"), flush=True)
    elif kind == "island_complete":
        print(f"[storm] Survivors: {len(event['survivors'])}/3; "
              f"shelter {event['shelter']}/{event['shelter_goal']}; "
              f"shares {event['shares']}; invalid choices {event['invalid']}/{event['actions']}",
              flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="http://127.0.0.1:11434")
    parser.add_argument("--model", default="qwen3:0.6b")
    parser.add_argument("--workers", type=int, choices=range(2, 9), metavar="2..8", default=3,
                        help="Number of answerer agents")
    parser.add_argument("--mode", choices=("both", "single", "swarm"), default="both")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--timeout", type=float, default=120, help="Per-request timeout in seconds")
    parser.add_argument("--json", action="store_true", help="Write only the final JSON report")
    parser.add_argument("--ask", nargs="?", const=INTERACTIVE, metavar="QUESTION",
                        help="Ask the swarm a question, or open an interactive prompt")
    parser.add_argument("--think", action="store_true", help="Request model thinking output")
    parser.add_argument("--web", action="store_true", help="Serve a live web UI for asking the swarm")
    parser.add_argument("--island", choices=("model", "random"), nargs="?", const="model",
                        help="Run the ten-turn island (default policy: model)")
    parser.add_argument("--island-hints", action="store_true",
                        help="Add countdown and remaining builds to the model island prompt")
    parser.add_argument("--port", type=int, default=8000, help="Web UI port (default: 8000)")
    parser.add_argument("--bind", default="127.0.0.1",
                        help="Web UI bind address (default: 127.0.0.1, local only)")
    args = parser.parse_args()
    if not 0 < args.timeout < float("inf"):
        parser.error("--timeout must be a finite positive number")
    if args.ask is INTERACTIVE and args.json:
        parser.error("--json with --ask requires a question argument")
    if isinstance(args.ask, str) and not args.ask.strip():
        parser.error("--ask requires a non-empty question")
    if args.island_hints and args.island != "model":
        parser.error("--island-hints requires --island model (or --island)")
    if args.island is not None:
        if not 0 <= args.seed <= 2147483647:
            parser.error("--island requires a seed from 0 to 2147483647")
        if args.web or args.ask is not None:
            parser.error("--island cannot be combined with --web or --ask")
    if args.web and args.ask is not None:
        parser.error("--web cannot be combined with --ask")
    if args.web and args.json:
        parser.error("--web cannot be combined with --json")
    if args.web and not 0 <= args.port <= 65535:
        parser.error("--port must be between 0 and 65535")
    transcript = None if args.json else Transcript()
    try:
        if args.web:
            from webui import serve
            serve(args, ask_swarm, answerer_temperatures, play_island, play_sandbox)
            return 0
        if args.island is not None:
            report = play_island(
                args, args.island, args.seed, (lambda event: None) if args.json else island_terminal,
                hints=args.island_hints,
            )
            if args.json:
                print(json.dumps(report, ensure_ascii=False, indent=2))
            return 0
        if args.ask is not None:
            run_questions(args, transcript)
            return 0
        report = run(args, transcript)
        if transcript is None:
            print(json.dumps(report, indent=2))
        else:
            transcript.event({
                "type": "note", "label": "result",
                "text": f"Expected answer: {report['expected']}",
            })
            for mode in ("single", "swarm"):
                if mode in report:
                    result = report[mode]
                    verdict = "correct" if result["correct"] else "incorrect"
                    transcript.event({
                        "type": "note", "label": "result",
                        "text": f"{mode}: {verdict} ({result['seconds']:.3f}s)",
                    })
                    if result.get("error"):
                        transcript.event({
                            "type": "note", "label": "result", "text": result["error"],
                        })
    except KeyboardInterrupt:
        print(file=sys.stderr)
        return 130
    except RuntimeError as exc:
        if transcript is not None:
            transcript.line("error", "Request failed; see stderr.")
        print(
            f"{exc}\nCheck that Ollama is running and the model has been pulled.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
