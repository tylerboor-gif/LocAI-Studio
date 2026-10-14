#!/usr/bin/env python3
"""Owned text-only MLX-VLM 0.7.8 worker. Local paths only; never downloads weights.

The launcher owns lifecycle/token/port. No tools, shell, provider credentials or
filesystem browsing are exposed. Tests inject an explicit fixture Runtime into
serve(); the executable production entry point always constructs MlxRuntime.
"""
from __future__ import annotations

import hashlib
import importlib.metadata
import json
import os
from pathlib import Path
import resource
import signal
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-qwen-text/1"
MODEL = "mlx-community/Qwen3.5-4B-MLX-4bit"
CONTEXT_TOKENS = 16384
MAX_BODY = 256 * 1024
MAX_OUTPUT_TOKENS = 768


class WorkerError(Exception):
    def __init__(self, code, message, status=422):
        self.code, self.status = code, status
        super().__init__(message)


def validate_config(path):
    p = Path(path).expanduser()
    if not p.is_dir():
        raise WorkerError("model-missing", "Configured local model directory is missing; nothing was downloaded.", 424)
    try:
        raw = (p / "config.json").read_bytes()
        c = json.loads(raw)
    except (OSError, ValueError) as e:
        raise WorkerError("model-config", "The selected model has no readable config.json.", 424) from e
    t, q = c.get("text_config", {}), c.get("quantization", c.get("quantization_config", {}))
    if not (c.get("model_type") == "qwen3_5" and t.get("num_hidden_layers") == 32
            and t.get("hidden_size") == 2560 and q.get("bits") == 4 and q.get("group_size") == 64):
        raise WorkerError("model-incompatible", "This worker is qualified only for the Qwen3.5-4B four-bit checkpoint configuration.", 424)
    return p.resolve(), c, hashlib.sha256(raw).hexdigest()


def validate_request(body):
    request_id = body.get("requestId")
    messages = body.get("messages")
    n = body.get("maxTokens", 512)
    if not isinstance(request_id, str) or not (1 <= len(request_id) <= 100) or not all(x.isalnum() or x in "-_:" for x in request_id):
        raise WorkerError("request-id", "A bounded request identity is required.")
    if not isinstance(messages, list) or not (1 <= len(messages) <= 64):
        raise WorkerError("messages", "Supply 1–64 text messages.")
    for i, m in enumerate(messages):
        if not isinstance(m, dict) or set(m) != {"role", "content"}:
            raise WorkerError("messages", "Only role and text content are allowed; no tools or media.")
        if m["role"] not in ("system", "user", "assistant") or (m["role"] == "system" and i != 0):
            raise WorkerError("messages", "Only one leading system instruction is allowed.")
        if not isinstance(m["content"], str) or not (1 <= len(m["content"]) <= 64000):
            raise WorkerError("messages", "Each text message must be nonempty and bounded.")
    if messages[-1]["role"] != "user":
        raise WorkerError("messages", "A conversation request must end with the current user turn.")
    if not isinstance(n, int) or isinstance(n, bool) or not (1 <= n <= MAX_OUTPUT_TOKENS):
        raise WorkerError("output-limit", "Output is bounded to 1–768 tokens.")
    return request_id, messages, n


class VisibleText:
    """Suppress split thinking/tool/control markup before display or speech."""
    def __init__(self):
        self.pending = ""
        self.hidden = []

    def feed(self, text, final=False):
        self.pending += text
        out = ""
        while self.pending:
            i = self.pending.find("<")
            if i < 0:
                if not self.hidden:
                    out += self.pending
                self.pending = ""
                break
            if not self.hidden:
                out += self.pending[:i]
            self.pending = self.pending[i:]
            end = self.pending.find(">")
            if end < 0:
                controls = ("<think>", "</think>", "<tool_call>", "</tool_call>", "<function", "</function", "<parameter", "</parameter", "<|")
                if not any(c.startswith(self.pending) or self.pending.startswith(c) for c in controls):
                    if not self.hidden: out += "<"
                    self.pending = self.pending[1:]
                    continue
                if final:
                    # An incomplete tag/control decision is never spoken.
                    self.pending = ""
                break
            tag, self.pending = self.pending[:end + 1], self.pending[end + 1:]
            if tag in ("<think>", "<tool_call>"):
                self.hidden.append(tag[1:-1])
            elif tag in ("</think>", "</tool_call>"):
                if self.hidden and self.hidden[-1] == tag[2:-1]:
                    self.hidden.pop()
            elif tag.startswith("<|") or self.hidden:
                pass
            elif tag.startswith(("<function", "<parameter", "</function", "</parameter")):
                # Malformed tool fragments have no authority and no speech path.
                self.hidden.append("invalid-control")
            else:
                out += tag
        return out


class MlxRuntime:
    def __init__(self, model_path):
        if sys.platform != "darwin":
            raise WorkerError("platform", "MLX inference requires Apple Silicon macOS; cloud fixtures are not hardware compatibility.", 424)
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
        self.path, self.config, self.config_hash = validate_config(model_path)
        if importlib.metadata.version("mlx-vlm") != "0.7.8":
            raise WorkerError("runtime-version", "Use the source-reviewed mlx-vlm 0.7.8 environment; nothing was installed.", 424)
        import mlx.core as mx
        from mlx_vlm import load, stream_generate
        from mlx_vlm.prompt_utils import apply_chat_template
        self.mx, self.stream, self.template = mx, stream_generate, apply_chat_template
        self.model, self.processor = load(str(self.path), lazy=False, strict=True, local_files_only=True, trust_remote_code=False)
        self.tokenizer = getattr(self.processor, "tokenizer", self.processor)
        self.identity = {"id": MODEL, "runtime": "mlx-vlm", "runtimeVersion": "0.7.8", "configSha256": self.config_hash, "contextTokens": CONTEXT_TOKENS, "fixture": False}

    def prompt(self, messages, max_tokens):
        selected = list(messages)
        dropped = 0
        while True:
            prompt = self.template(self.processor, self.config, selected, num_images=0, num_audios=0, enable_thinking=False)
            count = len(self.tokenizer.encode(prompt))
            if count + max_tokens <= CONTEXT_TOKENS:
                return prompt, count, dropped
            first = 1 if selected[0]["role"] == "system" else 0
            if len(selected) - first <= 1:
                raise WorkerError("context-limit", "The current turn and mandatory instructions exceed the 16K context budget; shorten the request.")
            # Preserve complete oldest turn groups; never silently slice the current turn.
            del selected[first]
            dropped += 1
            while first < len(selected) - 1 and selected[first]["role"] == "assistant":
                del selected[first]
                dropped += 1

    def generate(self, messages, max_tokens, cancelled):
        prompt, count, dropped = self.prompt(messages, max_tokens)
        yield {"type": "context", "promptTokens": count, "droppedMessages": dropped, "contextTokens": CONTEXT_TOKENS}
        filt = VisibleText()
        last = None
        begun, first_token = time.perf_counter(), None
        for packet in self.stream(self.model, self.processor, prompt=prompt, max_tokens=max_tokens,
                                  temperature=0.6, top_p=0.95, max_kv_size=CONTEXT_TOKENS,
                                  prefill_step_size=512, enable_thinking=False, skip_special_tokens=True):
            if cancelled.is_set():
                break
            if first_token is None and packet.generation_tokens > 0:
                first_token = time.perf_counter()
            last = packet
            text = filt.feed(packet.text, packet.finish_reason is not None)
            if text:
                yield {"type": "text", "text": text}
        if last is not None:
            yield {"type": "metrics", "promptTokens": last.prompt_tokens, "outputTokens": last.generation_tokens,
                   "promptTokensPerSecond": last.prompt_tps, "outputTokensPerSecond": last.generation_tps,
                   "mlxPeakMemoryGb": last.peak_memory, "mlxActiveMemoryGb": self.mx.get_active_memory() / 1e9,
                   "firstGeneratedTokenMs": None if first_token is None else (first_token - begun) * 1000,
                   "promptProcessingMs": 1000 * last.prompt_tokens / last.prompt_tps if last.prompt_tps else None,
                   "finishReason": last.finish_reason}
        self.mx.clear_cache()  # release temporary allocator cache, not the resident model weights

    def self_check(self):
        result = list(self.generate([{"role": "user", "content": "Hello."}], 1, threading.Event()))
        if not any(x["type"] == "metrics" and x.get("outputTokens", 0) >= 1 for x in result):
            raise WorkerError("self-check", "The loaded runtime did not produce a real token.", 424)


def serve(token, model_path, port=0, runtime_factory=MlxRuntime):
    if not token:
        raise WorkerError("auth", "Missing per-spawn worker token.", 403)
    started = time.perf_counter()
    state = {"state": "starting", "protocol": PROTOCOL, "identity": None, "loadMs": None,
             "selfCheckMs": None, "activeRequestId": None, "requests": 0, "lastMetrics": None, "error": None}
    runtime = None
    inference_lock = threading.Lock()
    cancel = threading.Event()
    cancel_at = None

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass  # no request content, auth headers or generated text in console logs

        def send_json(self, code, body):
            raw = json.dumps(body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def auth(self):
            if self.headers.get("X-LocAI-Worker-Token") != token:
                self.send_json(403, {"error": {"code": "auth", "message": "Worker authentication refused."}})
                return False
            return True

        def do_GET(self):
            if not self.auth(): return
            if self.path != "/health":
                self.send_json(404, {"error": "unknown route"}); return
            peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            self.send_json(200, {**state, "rssPeakMb": peak / (1024 * 1024 if sys.platform == "darwin" else 1024)})

        def do_POST(self):
            nonlocal cancel_at
            if not self.auth(): return
            try:
                size = int(self.headers.get("Content-Length", "-1"))
                if not 0 <= size <= MAX_BODY:
                    raise WorkerError("body-limit", "A bounded Content-Length is required.", 413)
                body = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(body, dict): raise WorkerError("body", "Object request required.")
                if self.path == "/shutdown":
                    cancel.set(); self.send_json(200, {"ok": True})
                    threading.Thread(target=server.shutdown, daemon=True).start(); return
                if self.path == "/cancel":
                    matching = state["activeRequestId"] is not None and body.get("requestId") == state["activeRequestId"]
                    if matching:
                        cancel_at = time.perf_counter(); cancel.set()
                    self.send_json(200, {"ok": True, "matched": matching}); return
                if self.path != "/generate":
                    self.send_json(404, {"error": "unknown route"}); return
                request_id, messages, maximum = validate_request(body)
                if state["state"] != "ready": raise WorkerError("not-ready", "Model readiness has not been established.", 503)
                if not inference_lock.acquire(blocking=False): raise WorkerError("busy", "One generation at a time; no unbounded queue.", 409)
            except WorkerError as e:
                self.send_json(e.status, {"error": {"code": e.code, "message": str(e)}}); return
            except (ValueError, TypeError):
                self.send_json(400, {"error": {"code": "body", "message": "Invalid JSON request."}}); return
            cancel.clear(); cancel_at = None
            state["activeRequestId"] = request_id
            state["lastMetrics"] = None
            begun, first = time.perf_counter(), None
            shown = 0
            self.send_response(200); self.send_header("Content-Type", "application/x-ndjson"); self.send_header("Cache-Control", "no-store"); self.end_headers()
            def emit(packet):
                self.wfile.write((json.dumps({**packet, "requestId": request_id}) + "\n").encode()); self.wfile.flush()
            try:
                emit({"type": "started", "identity": state["identity"]})
                for packet in runtime.generate(messages, maximum, cancel):
                    if cancel.is_set(): break
                    if packet["type"] == "text":
                        shown += len(packet["text"])
                        if shown > 16000: raise WorkerError("output-size", "Generated text exceeded the bounded output size.")
                        if first is None: first = time.perf_counter()
                    if packet["type"] == "metrics": state["lastMetrics"] = packet
                    emit(packet)
                elapsed = (time.perf_counter() - begun) * 1000
                telemetry = {"completionMs": elapsed, "firstVisibleTextMs": None if first is None else (first - begun) * 1000,
                             "cancelLatencyMs": None if cancel_at is None else (time.perf_counter() - cancel_at) * 1000}
                state["lastMetrics"] = {**(state["lastMetrics"] or {}), **telemetry}
                if not cancel.is_set() and shown == 0: raise WorkerError("empty-response", "The model produced no safe conversational text.")
                emit({"type": "cancelled" if cancel.is_set() else "completed", "metrics": state["lastMetrics"]})
                state["requests"] += 1
            except (BrokenPipeError, ConnectionResetError):
                cancel.set()
            except Exception as e:
                try: emit({"type": "error", "code": getattr(e, "code", "inference"), "message": str(e)[:300]})
                except (BrokenPipeError, ConnectionResetError): pass
            finally:
                state["activeRequestId"] = None
                inference_lock.release()

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1]}), flush=True)
    def load():
        nonlocal runtime
        try:
            runtime = runtime_factory(model_path)
            state["loadMs"] = (time.perf_counter() - started) * 1000
            check = time.perf_counter(); runtime.self_check()
            state.update(state="ready", identity=runtime.identity, selfCheckMs=(time.perf_counter() - check) * 1000)
        except Exception as e:
            state.update(state="failed", error={"code": getattr(e, "code", "runtime-unavailable"), "message": str(e)[:300]})
    threading.Thread(target=load, daemon=True).start()
    def terminate(_sig, _frame):
        cancel.set()
        threading.Thread(target=server.shutdown, daemon=True).start()
    signal.signal(signal.SIGTERM, terminate); signal.signal(signal.SIGINT, terminate)
    try: server.serve_forever(poll_interval=0.1)
    finally: server.server_close()


if __name__ == "__main__":
    serve(os.environ.get("LOCAI_WORKER_TOKEN", ""), os.environ.get("LOCAI_QWEN_MODEL_PATH", ""), int(os.environ.get("LOCAI_WORKER_PORT", "0")))
