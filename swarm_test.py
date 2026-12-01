#!/usr/bin/env python3
"""Compare one Ollama chat with parallel workers and a reducer."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import random
import re
import sys
from time import perf_counter
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

SYSTEM = "Solve the arithmetic task. Reply with exactly one integer and nothing else."


def chat(url, model, prompt, timeout):
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM},
            {"role": "user", "content": prompt},
        ],
        "stream": False,
        "think": False,
        "keep_alive": "5m",
        "options": {"temperature": 0, "num_predict": 32},
    }
    request = Request(url, json.dumps(payload).encode(), {"Content-Type": "application/json"})
    start = perf_counter()
    try:
        with urlopen(request, timeout=timeout) as response:
            data = json.load(response)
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
    return {
        "answer": int(output) if re.fullmatch(r"[+-]?[0-9]{1,16}", output) else None,
        "output": output,
        "seconds": round(perf_counter() - start, 3),
        "output_tokens": data.get("eval_count"),
        "done_reason": data.get("done_reason"),
    }


def score(result, expected):
    return {**result, "expected": expected, "correct": result["answer"] == expected}


def sum_prompt(numbers, label="numbers"):
    return f"Add these {label}: " + ", ".join(map(str, numbers)) + "."


def run(args):
    rng = random.Random(args.seed)
    groups = [[rng.randint(1, 9) for _ in range(3)] for _ in range(args.workers)]
    numbers = [n for group in groups for n in group]
    expected = sum(numbers)
    url = args.host.rstrip("/") + "/api/chat"

    def call(prompt):
        return chat(url, args.model, prompt, args.timeout)

    # Warm up before timing either approach; do not include this request in results.
    call("What is 1 + 1?")
    report = {"model": args.model, "seed": args.seed, "groups": groups, "expected": expected}
    if args.mode in ("single", "both"):
        report["single"] = score(call(sum_prompt(numbers)), expected)

    if args.mode in ("swarm", "both"):
        start = perf_counter()
        with ThreadPoolExecutor(max_workers=args.workers) as pool:
            raw_workers = list(pool.map(lambda group: call(sum_prompt(group)), groups))
        workers = [score(raw, sum(group)) for raw, group in zip(raw_workers, groups)]
        subtotals = [worker["answer"] for worker in workers]
        # Give the reducer only the workers' answers, not the original numbers.
        if any(answer is None for answer in subtotals):
            reducer = None
            error = "At least one worker did not return a single integer; skipped reducer."
        else:
            reducer = score(call(sum_prompt(subtotals, "worker subtotals")), expected)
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="http://127.0.0.1:11434")
    parser.add_argument("--model", default="qwen3:0.6b")
    parser.add_argument("--workers", type=int, choices=range(2, 9), metavar="2..8", default=3)
    parser.add_argument("--mode", choices=("both", "single", "swarm"), default="both")
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--timeout", type=float, default=120, help="Per-request timeout in seconds")
    args = parser.parse_args()
    if not 0 < args.timeout < float("inf"):
        parser.error("--timeout must be a finite positive number")
    try:
        print(json.dumps(run(args), indent=2))
    except RuntimeError as exc:
        print(f"{exc}\nCheck that Ollama is running and the model has been pulled.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
