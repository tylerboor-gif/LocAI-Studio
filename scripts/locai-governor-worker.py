#!/usr/bin/env python3
"""LocAI v6.8.3 Gate A — supervised local Governor worker (Laya-MLX typed decisions).

Started ONLY by the LocAI launcher (scripts/locai-local-services.mjs). It is a narrow
decision service, not a general runtime:

  * binds 127.0.0.1 only; every request must carry the per-spawn worker token;
  * verbs: GET /health, POST /decide, POST /shutdown — nothing else;
  * /decide accepts a validated, size-capped typed-question payload and returns typed
    answers. No shell, no file writes, no dynamic code, no provider keys, no egress;
  * the model loads from the local Hugging Face cache with network disabled
    (HF_HUB_OFFLINE=1, local_files_only). A missing checkpoint is reported as Missing,
    never downloaded;
  * "ready" means: checkpoint resolved locally, model loaded, AND one bounded self-check
    decision of every kind succeeded with a recognised result shape.

`LOCAI_WORKER_FAKE=1` swaps in a deterministic fixture runtime for $0 protocol tests on
machines without MLX. Health always reports which runtime answered.
"""
from __future__ import annotations

import json
import math
import os
import resource
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

PROTOCOL = "locai-laya-worker/1"
MAX_BODY = 256 * 1024
MAX_QUESTIONS = 12
MAX_OPTIONS = 20  # v6.8.3.1: Laya documents 2–20 options; the worker (incl. fixture runtime) rejects anything else
MAX_STATE_CHARS = 24_000

TOKEN = os.environ.get("LOCAI_WORKER_TOKEN", "")
PORT = int(os.environ.get("LOCAI_WORKER_PORT", "8893"))
# v6.8.3.3 GOV-03 (#14): no default checkpoint. The laya_mlx runtime below is RETIRED adapter code kept for
# provenance; it runs only if a model is configured explicitly. A new candidate needs its own qualified adapter.
MODEL_ID = os.environ.get("LOCAI_GOVERNOR_MODEL", "")
FAKE = os.environ.get("LOCAI_WORKER_FAKE") == "1"

STATE = {
    "state": "starting",          # starting | ready | failed | missing
    "runtime": "fixture" if FAKE else "laya-mlx",
    "model": {"id": MODEL_ID, "path": None, "revision": None, "package": None},
    "schema": None,               # the question schema the self-check proved
    "startedAt": time.time(),
    "loadMs": None,
    "selfCheckMs": None,
    "selfCheckAnswers": None,
    "decisions": 0,
    "lastInferenceMs": None,
    "error": None,
}
LOCK = threading.Lock()   # MLX inference is serialized; one decision at a time.


def rss_mb() -> float | None:
    try:
        peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return round(peak / (1024 * 1024 if sys.platform == "darwin" else 1024), 1)
    except Exception:
        return None


def mlx_memory() -> dict | None:
    if FAKE:
        return None
    try:
        import mlx.core as mx  # type: ignore
        get_active = getattr(mx, "get_active_memory", None) or getattr(getattr(mx, "metal", None), "get_active_memory", None)
        get_peak = getattr(mx, "get_peak_memory", None) or getattr(getattr(mx, "metal", None), "get_peak_memory", None)
        out = {}
        if get_active:
            out["activeMb"] = round(get_active() / 1e6, 1)
        if get_peak:
            out["peakMb"] = round(get_peak() / 1e6, 1)
        return out or None
    except Exception:
        return None


# ── runtimes ──────────────────────────────────────────────────────────────────
class FixtureRuntime:
    """Deterministic stand-in with the documented laya-mlx answer shapes. Never intelligence."""

    package = "fixture"

    def predict(self, state: str, questions: dict) -> dict:
        answers = {}
        for name, q in questions.items():
            if not isinstance(q.get("instructions"), str) or not q["instructions"].strip():
                raise ValueError("Question is missing instructions")
            if q["type"] == "choice":
                labels = list(q["criteria"])
                weights = [1.0 / (i + 1) for i in range(len(labels))]
                total = sum(weights)
                probs = {label: w / total for label, w in zip(labels, weights)}
                answers[name] = {"choice": labels[0], "probabilities": probs}
            elif q["type"] == "score":
                levels = list(q["criteria"])
                probs = {str(i): (0.6 if i == 0 else 0.4 / max(1, len(levels) - 1)) for i, label in enumerate(levels)}
                expected = sum(i * p for i, p in enumerate(probs.values()))
                answers[name] = {"score": expected, "legend": {str(i): level for i, level in enumerate(levels)}, "probabilities": probs}
            else:
                answers[name] = {"noul": 0.25}
        return {"answers": answers}


def resolve_local_checkpoint(model_id: str) -> tuple[str, str | None]:
    """Resolve a repo id to an already-cached local snapshot. Never downloads."""
    if os.path.isdir(os.path.expanduser(model_id)):
        return os.path.expanduser(model_id), None
    from huggingface_hub import snapshot_download  # type: ignore

    path = snapshot_download(model_id, local_files_only=True)
    revision = os.path.basename(os.path.normpath(path))
    return path, revision


def load_runtime():
    if FAKE:
        return FixtureRuntime()
    if not MODEL_ID:
        raise MissingError("No local Governor model is configured (Laya is retired). Nothing was loaded or downloaded.")
    os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ["TRANSFORMERS_OFFLINE"] = "1"
    try:
        import laya_mlx as laya  # type: ignore
    except ImportError as exc:
        raise MissingError(f"laya_mlx is not importable in this interpreter ({sys.executable}): {exc}")
    try:
        path, revision = resolve_local_checkpoint(MODEL_ID)
    except Exception as exc:  # LocalEntryNotFoundError and friends
        raise MissingError(f"Checkpoint {MODEL_ID} is not in the local Hugging Face cache; nothing was downloaded ({type(exc).__name__}).")
    STATE["model"].update({"path": path, "revision": revision, "package": getattr(laya, "__version__", "unknown")})
    return laya.load(path, dtype="float16")


class MissingError(RuntimeError):
    pass


# Documented laya-mlx 0.3.0 schema. No speculative alternate schemas.
SCHEMAS = [{"name": "instructions-v030"}]


def build_question(schema: dict, kind: str, instructions: str, options: list) -> dict:
    if not isinstance(instructions, str) or not instructions.strip():
        raise ValueError("instructions must be nonempty")
    q = {"type": kind, "instructions": instructions}
    if kind in ("choice", "score"):
        q["criteria"] = options
    return q


def normalize(kind: str, raw: dict, options: list) -> dict:
    """Map one laya-mlx answer to the worker's canonical shape, or raise on an unrecognised shape."""
    if not isinstance(raw, dict):
        raise ValueError("answer is not an object")
    probs = raw.get("probabilities")
    if kind == "score" and isinstance(probs, dict):
        # 0.3.0 emits zero-based string indices, NOT rubric text keys.
        if set(probs) != {str(i) for i in range(len(options))}:
            raise ValueError("score distribution has invalid level indices")
        if raw.get("legend") != {str(i): v for i, v in enumerate(options)}:
            raise ValueError("score legend does not match offered rubric")
        probs = {options[i]: probs[str(i)] for i in range(len(options))}
    dist = None
    if isinstance(probs, dict):
        dist = [{"label": str(k), "p": float(v)} for k, v in probs.items()]
    elif isinstance(probs, list):
        dist = []
        for i, item in enumerate(probs):
            if isinstance(item, dict):
                dist.append({"label": str(item.get("label", item.get("choice", options[i] if i < len(options) else i))), "p": float(item.get("p", item.get("probability", 0)))})
            else:
                dist.append({"label": str(options[i]) if i < len(options) else str(i), "p": float(item)})
    if dist is not None and (len(dist) != len(options) or any(not math.isfinite(d["p"]) or not 0 <= d["p"] <= 1 for d in dist) or abs(sum(d["p"] for d in dist) - 1) > 0.005):
        raise ValueError("invalid probability distribution")
    if kind == "choice":
        choice = raw.get("choice")
        if choice is None or str(choice) not in [str(o) for o in options]:
            raise ValueError("choice answer missing or not an offered option")
        return {"kind": "choice", "choice": str(choice), "distribution": dist, "rawKeys": sorted(raw.keys())}
    if kind == "score":
        expected = raw.get("score")
        if isinstance(expected, bool) or not isinstance(expected, (int, float)) or not 0 <= expected <= len(options) - 1:
            raise ValueError("score answer has no numeric expected level")
        return {"kind": "score", "expected": float(expected), "distribution": dist, "rawKeys": sorted(raw.keys())}
    p_true = raw.get("noul")
    if isinstance(p_true, bool) or not isinstance(p_true, (int, float)) or not 0 <= float(p_true) <= 1:
        raise ValueError("noul answer has no probability in [0,1]")
    return {"kind": "noul", "pTrue": float(p_true), "rawKeys": sorted(raw.keys())}


RUNTIME = None


def run_predict(state_text: str, questions: list[dict], schema: dict) -> dict:
    # Preserve natural-language keys and map them back to stable names; meaning is supplied in instructions.
    payload = {q["prompt"]: build_question(schema, q["kind"], q["instructions"], q.get("options", [])) for q in questions}
    raw = RUNTIME.predict(state_text, payload)
    answers_raw = raw.get("answers", raw) if isinstance(raw, dict) else None
    if not isinstance(answers_raw, dict):
        raise ValueError("predict() returned no answers mapping")
    out = {}
    for q in questions:
        if q["prompt"] not in answers_raw:
            raise ValueError(f"predict() omitted {q['name']}")
        out[q["name"]] = normalize(q["kind"], answers_raw[q["prompt"]], q.get("options", []))
    return out


def self_check():
    probe = [
        {"name": "probe_choice", "prompt": "colour named", "kind": "choice", "instructions": "Which colour is named?", "options": ["red", "blue"]},
        {"name": "probe_score", "prompt": "urgency", "kind": "score", "instructions": "How urgent is this?", "options": ["low", "medium", "high"]},
        {"name": "probe_noul", "prompt": "names a colour", "kind": "noul", "instructions": "The message names a colour.", "options": []},
    ]
    errors = []
    for schema in SCHEMAS:
        try:
            STATE["selfCheckAnswers"] = run_predict("The message says: red.", probe, schema)
            return schema
        except Exception as exc:  # try the next documented-compatible schema
            errors.append(f"{schema['name']}: {type(exc).__name__}: {exc}")
    raise RuntimeError("Self-check failed for every known question schema — " + " | ".join(errors))


def boot():
    global RUNTIME
    t0 = time.time()
    try:
        RUNTIME = load_runtime()
        STATE["loadMs"] = round((time.time() - t0) * 1000)
        t1 = time.time()
        schema = self_check()
        STATE["selfCheckMs"] = round((time.time() - t1) * 1000)
        STATE["schema"] = schema["name"]
        STATE["state"] = "ready"
    except MissingError as exc:
        STATE.update({"state": "missing", "error": str(exc)})
    except Exception as exc:
        STATE.update({"state": "failed", "error": f"{type(exc).__name__}: {exc}"})


# ── validation ────────────────────────────────────────────────────────────────
def validate(body) -> tuple[str, list[dict]]:
    if not isinstance(body, dict):
        raise ValueError("body must be an object")
    state_text = body.get("state")
    questions = body.get("questions")
    if not isinstance(state_text, str) or not state_text or len(state_text) > MAX_STATE_CHARS:
        raise ValueError("state must be a non-empty string within the size cap")
    if not isinstance(questions, list) or not 0 < len(questions) <= MAX_QUESTIONS:
        raise ValueError("questions must be a non-empty bounded list")
    seen, prompts, clean = set(), set(), []
    for q in questions:
        if not isinstance(q, dict):
            raise ValueError("question must be an object")
        name, kind, instr = q.get("name"), q.get("kind"), q.get("instructions", "")
        prompt = q.get("prompt") or name
        if not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 200 or prompt in prompts:
            raise ValueError("question prompts must be unique non-empty strings of at most 200 characters")
        prompts.add(prompt)
        options = q.get("options", [])
        if not isinstance(name, str) or not name.isidentifier() or name in seen:
            raise ValueError("question names must be unique identifiers")
        if kind not in ("choice", "score", "noul"):
            raise ValueError(f"unsupported kind {kind!r}")
        if not isinstance(instr, str) or not instr.strip() or len(instr) > 2000:
            raise ValueError("instructions must be a bounded string")
        if kind != "noul" and (not isinstance(options, list) or not 2 <= len(options) <= MAX_OPTIONS or len(set(map(str, options))) != len(options)):
            raise ValueError(f"{name}: choice/score need 2..{MAX_OPTIONS} unique options")
        seen.add(name)
        clean.append({"name": name, "prompt": prompt, "kind": kind, "instructions": instr, "options": [str(o) for o in options] if kind != "noul" else []})
    return state_text, clean


def health_body() -> dict:
    return {**STATE, "protocol": PROTOCOL, "ready": STATE["state"] == "ready", "pid": os.getpid(),
            "uptimeMs": round((time.time() - STATE["startedAt"]) * 1000), "rssPeakMb": rss_mb(), "mlx": mlx_memory()}


class Handler(BaseHTTPRequestHandler):
    server_version = "LocAI-Laya-Worker/1"

    def log_message(self, fmt, *args):  # never log bodies; one terse line to stderr
        sys.stderr.write(f"[laya-worker] {self.command} {self.path.split('?')[0]} {args[1] if len(args) > 1 else ''}\n")

    def reply(self, code: int, body: dict):
        data = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def authorized(self) -> bool:
        host = (self.headers.get("Host") or "").split(":")[0]
        if host not in ("127.0.0.1", "localhost") or not TOKEN or self.headers.get("X-LocAI-Worker-Token") != TOKEN:
            self.reply(403, {"error": "forbidden"})
            return False
        return True

    def do_GET(self):
        if not self.authorized():
            return
        if self.path == "/health":
            return self.reply(200, health_body())
        self.reply(404, {"error": "unknown"})

    def do_POST(self):
        if not self.authorized():
            return
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_BODY:
            return self.reply(413, {"error": "request too large"})
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except Exception:
            return self.reply(400, {"error": "invalid JSON"})
        if self.path == "/shutdown":
            self.reply(200, {"ok": True})
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return
        if self.path != "/decide":
            return self.reply(404, {"error": "unknown"})
        if STATE["state"] != "ready":
            return self.reply(503, {"error": f"worker not ready ({STATE['state']})", "detail": STATE["error"]})
        try:
            state_text, questions = validate(body)
        except ValueError as exc:
            return self.reply(422, {"error": str(exc)})
        schema = next(s for s in SCHEMAS if s["name"] == STATE["schema"])
        with LOCK:
            warm = STATE["decisions"] > 0
            t0 = time.time()
            try:
                answers = run_predict(state_text, questions, schema)
            except Exception as exc:
                return self.reply(502, {"error": f"inference failed: {type(exc).__name__}: {exc}"})
            ms = round((time.time() - t0) * 1000, 2)
            STATE["decisions"] += 1
            STATE["lastInferenceMs"] = ms
        self.reply(200, {"protocol": PROTOCOL, "runtime": STATE["runtime"], "model": STATE["model"], "schema": STATE["schema"],
                         "inferenceMs": ms, "warm": warm, "answers": answers, "rssPeakMb": rss_mb(), "mlx": mlx_memory()})


def main():
    if "--self-test" in sys.argv:  # owner preflight: prints the proved schema and raw answer keys, no server
        boot()
        print(json.dumps(health_body(), indent=2))
        return 0 if STATE["state"] == "ready" else 1
    if not TOKEN:
        sys.stderr.write("[laya-worker] refusing to start without LOCAI_WORKER_TOKEN (launcher-only service)\n")
        return 2
    server = HTTPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=boot, daemon=True).start()
    server.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
