#!/usr/bin/env python3
"""LocAI v6.8.6.4 Gate 6 - the Kyutai Pocket TTS worker (runs on the owner's Pocket venv, ~/locai-pocket/.venv).

Protocol locai-pocket/1, loopback only, every request carries X-LocAI-Worker-Token:
  GET  /health                       {state, modelLoaded, voices, busy, rssMb}
  POST /load      {voice, prompt}    load the model (once) and this voice's state (kept warm)
  POST /synthesize {jobId, voice, prompt, text}   NDJSON: {type:audio, seq, sampleRate, pcm16} ... {type:metrics} {type:completed}
  POST /cancel    {jobId}            stop that job at its next chunk; the model and voice states stay loaded
  POST /unload  · POST /shutdown

The model and voice states stay in memory across replies (warm readiness). Nothing here downloads: HF_HUB_OFFLINE=1 is set
by the launcher, so a voice that is not already in the Hugging Face cache fails with voice-missing instead of fetching.

VERIFY on the owner's Mac (pocket-tts 4.0.1): TTSModel.load_model(language=...), get_state_for_audio_prompt(prompt),
generate_audio_stream(state, text) yielding float tensors, and model.sample_rate. When the stream API is absent the worker
falls back to generate_audio() and sends the result in 0.2 s chunks (first audio is then the whole sentence: reported as
streaming: false in the metrics, never hidden).
"""
import array, base64, inspect, json, os, re, resource, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-pocket/1"
TOKEN = os.environ.get("LOCAI_WORKER_TOKEN", "")
LANGUAGE = os.environ.get("LOCAI_POCKET_LANGUAGE", "english_2026-10")

# One lock serializes everything that touches the model or its voice states (generation, /load, /unload). The server is
# threaded, and Pocket's model (torch) is not safe to mutate while another thread is generating: a /load that added a
# voice state mid-reply is the suspect for the owner's EXC_BAD_ACCESS (SIGSEGV) after he stopped a long story.
# `gen` is taken NON-blocking by /synthesize, so "one generation at a time" is one atomic acquire, not a check-then-set.
state = {"model": None, "voices": {}, "warmed": set(), "warm_fail": {}, "busy": None, "cancel": set(), "lock": threading.Lock(), "gen": threading.Lock()}
WARMUP_TEXT = "Ready."

# v6.8.8.9 s1 Gate V (V1): a sentence's audio is bounded. Cause (the screech of 12-12): one sentence ran 8.8 s where its twin
# ran 3.2 s. Pocket TTS 4.0.1 stops a sentence that never reaches its own end of speech only at tokens / 3 per second + 2 s
# (pocket_tts/models/tts_model.py _TOKENS_PER_SECOND_ESTIMATE, _GEN_SECONDS_PADDING) and only logs a warning; this worker
# sent every chunk. Source of the bound: 93 replies Ty heard between 12-11 and 12-14; all 92 normal ones pass with 22% to
# spare measured on whole replies, and the screech reply is over. At the bound the generation is stopped (the stream's own
# `stop` event when its signature takes one; otherwise this worker stops reading chunks, as a cancel does), the audio ends
# with a 30 ms fade, and the metrics line says lengthGuard: true.
LENGTH_GUARD_BASE_S = 2.0
LENGTH_GUARD_CHARS_PER_S = 11.0
LENGTH_GUARD_FADE_S = 0.03


def length_bound_samples(text, rate):
    """The most audio one sentence may make, in samples: 2.0 s + characters / 11 per second."""
    return int((LENGTH_GUARD_BASE_S + len(text) / LENGTH_GUARD_CHARS_PER_S) * rate)


def takes_stop(fn):
    """Whether the stream API takes a `stop` event (pocket-tts 4.0.1's generate_audio_stream does); checked, not assumed."""
    try:
        return "stop" in inspect.signature(fn).parameters
    except (TypeError, ValueError):
        return False


def faded(pcm, rate):
    """The last 30 ms of a little-endian 16-bit chunk faded to silence (a cut sentence never ends on a click)."""
    a = array.array("h")
    a.frombytes(pcm[: len(pcm) - len(pcm) % 2])
    if sys.byteorder != "little":
        a.byteswap()
    n = min(len(a), max(1, int(LENGTH_GUARD_FADE_S * rate)))
    for i in range(n):
        j = len(a) - n + i
        a[j] = int(a[j] * (n - 1 - i) / n)
    if sys.byteorder != "little":
        a.byteswap()
    return a.tobytes()


def rss_mb():
    r = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return round(r / (1024 * 1024) if sys.platform == "darwin" else r / 1024)


def torch_threads():
    """v6.8.6.6 Gate 1c: the CPU threads Pocket's torch uses (reported on /health and every receipt)."""
    try:
        import torch
        return int(torch.get_num_threads())
    except Exception:
        return None


def apply_threads():
    """LOCAI_POCKET_THREADS=<n> pins torch's intra-op threads (an experiment knob for the contention measurement);
    unset leaves torch's own default. Never changes anything else."""
    want = os.environ.get("LOCAI_POCKET_THREADS", "").strip()
    if not want.isdigit() or not 1 <= int(want) <= 64:
        return
    try:
        import torch
        torch.set_num_threads(int(want))
    except Exception:
        pass


def load_model():
    if state["model"] is not None:
        return 0
    t0 = time.time()
    from pocket_tts import TTSModel  # VERIFY: pocket-tts 4.0.1 import path
    # v6.8.7 R3: after the import, which itself calls torch.set_num_threads(1); applied before, the owner's value was
    # overwritten. Default unchanged: unset LOCAI_POCKET_THREADS still leaves torch as pocket_tts set it.
    apply_threads()
    try:
        state["model"] = TTSModel.load_model(language=LANGUAGE)
    except TypeError:
        state["model"] = TTSModel.load_model()
    return int((time.time() - t0) * 1000)


def load_voice(voice, prompt):
    ms = load_model()
    if voice not in state["voices"]:
        t0 = time.time()
        try:
            state["voices"][voice] = state["model"].get_state_for_audio_prompt(prompt or voice)
        except Exception as e:  # not in the cache (offline) or unreadable
            raise RuntimeError(f"voice-missing: {e}")
        ms += int((time.time() - t0) * 1000)
    return ms


def warm_reason(e):
    """A bounded, sanitized reason a silent generation failed: the exception's class and a short message with paths and long
    tokens removed, never the text (the warm-up text is fixed and carries nothing of the owner's)."""
    msg = re.sub(r"(/[^\s:]+)+", "<path>", str(e)).replace("\n", " ")
    msg = re.sub(r"[A-Za-z0-9_\-]{40,}", "<token>", msg)
    return f"{type(e).__name__}: {msg}"[:160]


def warm_up(voice):
    """v6.8.6.6 corrective: loading the model and a voice state does not run a generation, so the first real sentence used to
    pay one-time initialization (kernels, caches, first allocations) and missed its first-audio limit. Run one short silent
    generation now, discard every chunk, never send or play it. Caller holds the generation lock.
    v6.8.6.6 final corrective: "loaded" and "warmed" are different facts. Returns ms when the silent generation SUCCEEDED (the
    voice is then in `warmed`), or None when it failed: the voice stays loaded but NOT warmed, the bounded reason is kept in
    `warm_fail`, and the next /load retries the generation without reloading anything."""
    if voice in state["warmed"]:
        return 0
    t0 = time.time()
    try:
        model, vstate = state["model"], state["voices"][voice]
        gen = getattr(model, "generate_audio_stream", None)
        if gen is not None:
            for _ in gen(vstate, WARMUP_TEXT):
                pass
        else:
            model.generate_audio(vstate, WARMUP_TEXT)
    except Exception as e:
        state["warm_fail"][voice] = warm_reason(e)
        return None
    state["warmed"].add(voice)
    state["warm_fail"].pop(voice, None)
    return int((time.time() - t0) * 1000)


def load_report(voice, load_ms, warm_ms, **extra):
    """What /load says: the three facts apart (model loaded, voice state loaded, first generation warmed)."""
    return {"ok": True, "loadMs": load_ms, "warmupMs": warm_ms, "modelLoaded": state["model"] is not None, "voiceLoaded": voice in state["voices"],
            "warmed": voice in state["warmed"], "warmupFailure": state["warm_fail"].get(voice), **extra}


def to_pcm16(chunk):
    """A float chunk (-1..1) as little-endian 16-bit PCM. v6.8.8.9 s1: without numpy (a Python other than the Pocket venv) the
    same conversion is done in plain Python; before, a missing numpy turned every chunk into nothing, silently."""
    try:
        import numpy as np
    except ImportError:
        np = None
    try:
        if np is not None:
            a = chunk.detach().cpu().numpy() if hasattr(chunk, "detach") else np.asarray(chunk)
            a = np.clip(a.reshape(-1), -1.0, 1.0)
            return (a * 32767).astype("<i2").tobytes()
        vals = chunk.detach().cpu().reshape(-1).tolist() if hasattr(chunk, "detach") else chunk.tolist() if hasattr(chunk, "tolist") else list(chunk)
        out = array.array("h", (int(max(-1.0, min(1.0, float(v))) * 32767) for v in vals))
        if sys.byteorder != "little":
            out.byteswap()
        return out.tobytes()
    except Exception:
        return b""


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def _json(self, code, body):
        raw = json.dumps(body).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"{}") if n else {}

    def _auth(self):
        if self.client_address[0] != "127.0.0.1" or self.headers.get("X-LocAI-Worker-Token") != TOKEN:
            self._json(403, {"error": {"code": "forbidden", "message": "Not LocAI."}})
            return False
        return True

    def do_GET(self):
        if not self._auth():
            return
        if self.path == "/health":
            return self._json(200, {"state": "ready" if state["model"] is not None else "idle", "protocol": PROTOCOL, "modelLoaded": state["model"] is not None,
                                    "voices": sorted(state["voices"].keys()), "warmed": sorted(state["warmed"]), "warmupFailures": dict(state["warm_fail"]), "busy": state["busy"] is not None, "rssMb": rss_mb(), "pid": os.getpid(), "threads": torch_threads() if state["model"] is not None else None})
        self._json(404, {"error": {"code": "not-found", "message": "No such route."}})

    def do_POST(self):
        if not self._auth():
            return
        b = self._body()
        if self.path == "/load":
            voice = str(b.get("voice", ""))
            try:
                with state["lock"]:
                    loaded = state["model"] is not None and voice in state["voices"]
                    # Loaded AND warmed: nothing to change, so it is safe (and instant) even while a reply is being generated.
                    if loaded and voice in state["warmed"]:
                        return self._json(200, load_report(voice, 0, 0, skipped="already-loaded"))
                # A load that would change the model or the voice states waits for no generation: it is refused while one runs.
                # A voice that is loaded but not warmed changes nothing but the warm-up: it never reloads, and while a reply is
                # being generated it simply reports "not warmed" (no 409, nothing delayed) and the next prepare retries.
                if not state["gen"].acquire(blocking=False):
                    if loaded:
                        return self._json(200, load_report(voice, 0, None, skipped="already-loaded", warmupDeferred="busy"))
                    return self._json(409, {"error": {"code": "busy", "message": "A reply is being spoken; the voice loads when it ends."}})
                try:
                    with state["lock"]:
                        ms = load_voice(voice, b.get("prompt"))
                        warm_ms = warm_up(voice)
                finally:
                    state["gen"].release()
                return self._json(200, load_report(voice, ms, warm_ms, **({"retried": True} if loaded else {})))
            except Exception as e:
                code = "voice-missing" if str(e).startswith("voice-missing") else "load"
                return self._json(500, {"error": {"code": code, "message": str(e)[:300]}})
        if self.path == "/cancel":
            state["cancel"].add(str(b.get("jobId", "")))
            return self._json(200, {"ok": True})
        if self.path == "/unload":
            if not state["gen"].acquire(blocking=False):
                return self._json(409, {"error": {"code": "busy", "message": "Not while speaking."}})
            try:
                with state["lock"]:
                    state["model"] = None
                    state["voices"] = {}
                    state["warmed"] = set()
                    state["warm_fail"] = {}
            finally:
                state["gen"].release()
            return self._json(200, {"ok": True})
        if self.path == "/shutdown":
            self._json(200, {"ok": True})
            threading.Thread(target=lambda: (time.sleep(0.2), os._exit(0)), daemon=True).start()
            return
        if self.path == "/synthesize":
            return self._synthesize(b)
        self._json(404, {"error": {"code": "not-found", "message": "No such route."}})

    def _line(self, obj):
        raw = (json.dumps(obj) + "\n").encode()
        self.wfile.write(f"{len(raw):x}\r\n".encode() + raw + b"\r\n")
        self.wfile.flush()

    def _synthesize(self, b):
        job = str(b.get("jobId", ""))
        if not state["gen"].acquire(blocking=False):   # atomic: two requests can never both pass
            return self._json(409, {"error": {"code": "busy", "message": "One generation at a time."}})
        state["busy"] = job
        try:
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Transfer-Encoding", "chunked")
            self.end_headers()
        except Exception:   # the client is gone before it started: never leave the generation lock held
            state["busy"] = None
            state["gen"].release()
            return
        t0 = time.time()
        seq, samples, first, cancel_at, streaming, guarded = 0, 0, None, None, True, False
        stop = threading.Event()
        try:
            with state["lock"]:
                load_ms = load_voice(str(b.get("voice", "")), b.get("prompt"))
            model, vstate = state["model"], state["voices"][str(b.get("voice", ""))]
            rate = int(getattr(model, "sample_rate", 24000))
            text = str(b.get("text", ""))[:400]
            bound = length_bound_samples(text, rate)
            gen = getattr(model, "generate_audio_stream", None)
            if gen is None:
                streaming = False
                audio = model.generate_audio(vstate, text)
                pcm = to_pcm16(audio)
                step = int(0.2 * rate) * 2
                parts = (pcm[i:i + step] for i in range(0, len(pcm), step))
            else:
                parts = (to_pcm16(c) for c in (gen(vstate, text, stop=stop) if takes_stop(gen) else gen(vstate, text)))
            for pcm in parts:
                if job in state["cancel"]:
                    cancel_at = time.time()
                    break
                if not pcm:
                    continue
                if samples + len(pcm) // 2 > bound:
                    # V1: past the sentence's bound: what is left of it goes out faded, and the generation stops.
                    room = max(0, bound - samples) * 2
                    pcm = faded(pcm[:room], rate) if room else b""
                    guarded = True
                    stop.set()
                    if not pcm:
                        break
                if first is None:
                    first = int((time.time() - t0) * 1000) - load_ms
                seq += 1
                samples += len(pcm) // 2
                self._line({"type": "audio", "seq": seq, "sampleRate": rate, "pcm16": base64.b64encode(pcm).decode()})
                if guarded:
                    break
            gen_ms = int((time.time() - t0) * 1000) - load_ms
            audio_sec = samples / rate if rate else 0
            cancelled = job in state["cancel"]
            self._line({"type": "metrics", "loadMs": load_ms, "ttfaMs": first, "genMs": gen_ms, "audioSec": audio_sec, "rtf": (gen_ms / 1000) / audio_sec if audio_sec else None,
                        "rssMb": rss_mb(), "streaming": streaming, **({"lengthGuard": True} if guarded else {}), **({"cancelled": True, "cancelToStopMs": int((time.time() - cancel_at) * 1000) if cancel_at else 0, "cancelGranularity": "chunk"} if cancelled else {})})
            if not cancelled:
                if samples:   # a real sentence that produced audio proves generation works for this voice
                    state["warmed"].add(str(b.get("voice", "")))
                    state["warm_fail"].pop(str(b.get("voice", "")), None)
                self._line({"type": "completed"})
        except Exception as e:
            code = "voice-missing" if str(e).startswith("voice-missing") else "synthesis"
            try:
                self._line({"type": "error", "code": code, "message": str(e)[:300]})
            except Exception:
                pass
        finally:
            state["cancel"].discard(job)
            state["busy"] = None
            state["gen"].release()
            try:
                self.wfile.write(b"0\r\n\r\n")
                self.wfile.flush()
            except Exception:
                pass


def main():
    server = ThreadingHTTPServer(("127.0.0.1", int(os.environ.get("LOCAI_WORKER_PORT", "0"))), Handler)
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1]}), flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
