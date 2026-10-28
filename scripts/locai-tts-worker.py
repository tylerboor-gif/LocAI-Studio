#!/usr/bin/env python3
"""LocAI v6.8.6.1 Gate E -- TAI's local Qwen3-TTS worker (mlx-audio), a sibling of the Qwen worker.

Runs in its OWN interpreter (LOCAI_TTS_PYTHON, default ~/locai-tts/.venv/bin/python) because mlx-audio needs newer
mlx/transformers than the source-reviewed mlx-vlm 0.7.8 the Qwen worker pins. Started and stopped by the launcher
(scripts/locai-tts-service.mjs) like the Qwen worker: loopback only, a per-spawn token, bounded bodies, no shell.

  GET  /health                 state, runtime version, loaded model, last metrics, resident memory
  POST /models    {repos}      downloaded or not; size on disk, else Hugging Face file metadata at query time
  POST /download  {repo}       NDJSON progress (explicit owner consent is enforced by the launcher before this)
  POST /delete    {repo}       removes that model from the local cache
  POST /synthesize {...}       NDJSON: started, audio chunks (16-bit PCM, base64), metrics. One sentence-sized text
                               per call (<= 400 characters): long generations can trip the GPU watchdog on Apple Silicon.
  POST /unload                 release the model (idle unload); never while a generation runs
  POST /cancel  POST /shutdown

No text, audio or paths are printed to the console. Model files are read from the local cache only while generating
(HF_HUB_OFFLINE for loads); downloading is a separate, explicit call.
"""
import base64, json, os, resource, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-tts/1"
MLX_AUDIO_VERSION = "0.5.9"
MAX_TEXT = 400
MAX_BODY = 64 * 1024
MAX_DESIGN_BODY = 1024


class WorkerError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message); self.code = code; self.status = status


def validate_synth(body):
    text = body.get("text")
    if not isinstance(text, str) or not text.strip():
        raise WorkerError("text", "Text is required.")
    if len(text) > MAX_TEXT:
        raise WorkerError("text-too-long", f"One sentence-sized chunk per call (at most {MAX_TEXT} characters).")
    mode = body.get("mode")
    if mode not in ("preset", "clone", "design"):
        raise WorkerError("mode", "mode must be preset, clone or design.")
    repo = body.get("repo")
    if not isinstance(repo, str) or not repo.startswith("mlx-community/Qwen3-TTS-"):
        raise WorkerError("repo", "Only Qwen3-TTS models known to LocAI.")
    if mode == "preset" and not isinstance(body.get("speaker"), str):
        raise WorkerError("speaker", "A preset voice needs a speaker.")
    if mode == "clone":
        ref, ref_text = body.get("refAudioPath"), body.get("refText")
        if not isinstance(ref, str) or not os.path.isfile(ref) or not isinstance(ref_text, str) or not ref_text.strip():
            raise WorkerError("reference", "Cloning needs the saved clip and its exact transcript.")
    if mode == "design" and (not isinstance(body.get("instruct"), str) or not body["instruct"].strip() or len(body["instruct"]) > MAX_DESIGN_BODY):
        raise WorkerError("instruct", "Designing a voice needs a description (at most 1,024 characters).")
    return mode, repo, text


def pcm16(samples):
    """float32 [-1, 1] -> little-endian 16-bit PCM bytes."""
    import numpy as np
    a = np.clip(np.asarray(samples, dtype=np.float32).reshape(-1), -1.0, 1.0)
    return (a * 32767.0).astype("<i2").tobytes()


class MlxAudioRuntime:
    """The real runtime (Apple Silicon only). Loads one model at a time from the local cache."""

    def __init__(self):
        import importlib.metadata
        version = importlib.metadata.version("mlx-audio")
        if version != MLX_AUDIO_VERSION:
            raise WorkerError("runtime-version", f"Use mlx-audio {MLX_AUDIO_VERSION} (found {version}); nothing was installed.", 424)
        import mlx.core as mx
        from mlx_audio.tts.utils import load_model
        self.mx, self.load_model, self.version = mx, load_model, version
        self.repo, self.model, self.load_ms = None, None, None

    def local_path(self, repo):
        from huggingface_hub import snapshot_download
        return snapshot_download(repo, local_files_only=True)

    def ensure(self, repo):
        if self.repo == repo and self.model is not None:
            return False
        self.unload()
        try:
            path = self.local_path(repo)
        except Exception:
            raise WorkerError("not-downloaded", "That voice model is not downloaded yet.", 409)
        t0 = time.perf_counter()
        self.model = self.load_model(path)
        self.repo, self.load_ms = repo, (time.perf_counter() - t0) * 1000
        return True

    def unload(self):
        self.model, self.repo = None, None
        try:
            self.mx.clear_cache()
        except Exception:
            pass

    def generate(self, mode, body, cancel):
        """Yields (samples float32, sample_rate). Streams when the model supports it."""
        m = self.model
        lang = body.get("language") or "English"
        kw = dict(stream=True, streaming_interval=0.4)
        if mode == "preset":
            it = m.generate_custom_voice(text=body["text"], speaker=body["speaker"], language=lang, instruct=body.get("instruct"), **kw)
        elif mode == "design":
            it = m.generate_voice_design(text=body["text"], instruct=body["instruct"], language=lang, **kw)
        else:
            it = m.generate(text=body["text"], ref_audio=body["refAudioPath"], ref_text=body["refText"], lang_code="auto", **kw)
        for r in it:
            if cancel.is_set():
                break
            yield r.audio, getattr(m, "sample_rate", 24000)

    def peak_memory_gb(self):
        try:
            return self.mx.get_peak_memory() / 1e9
        except Exception:
            return None


def model_facts(repos):
    """Downloaded state and size for each repo: on disk if cached, else the Hub's file metadata now, else unknown."""
    out = []
    try:
        from huggingface_hub import scan_cache_dir, HfApi
        cached = {r.repo_id: r for r in scan_cache_dir().repos}
        api = HfApi()
    except Exception as e:  # huggingface_hub missing: report honestly
        return [{"repo": r, "downloaded": None, "discovery": "unavailable", "bytes": None, "sizeSource": "unknown", "error": str(e)[:160]} for r in repos]
    for repo in repos:
        if repo in cached:
            out.append({"repo": repo, "downloaded": True, "bytes": cached[repo].size_on_disk, "sizeSource": "disk"})
            continue
        try:
            info = api.model_info(repo, files_metadata=True)
            size = sum((s.size or 0) for s in (info.siblings or []))
            card = getattr(info, "card_data", None) or getattr(info, "cardData", None)
            lic = card.get("license") if isinstance(card, dict) else getattr(card, "license", None) if card else None
            out.append({"repo": repo, "downloaded": False, "bytes": size or None, "sizeSource": "hub" if size else "unknown", "license": lic})
        except Exception as e:
            out.append({"repo": repo, "downloaded": False, "bytes": None, "sizeSource": "unknown", "offered": "not-found" if "404" in str(e) else "unknown"})
    return out


def resident_mb():
    """Current worker RSS (separate from MLX peak); Qwen companion RSS is captured by Gate S."""
    try:
        if sys.platform == "darwin":
            return int(subprocess.check_output(["/bin/ps", "-o", "rss=", "-p", str(os.getpid())], timeout=1).strip()) / 1024
        with open("/proc/self/statm") as f:
            return int(f.read().split()[1]) * os.sysconf("SC_PAGE_SIZE") / 1024**2
    except Exception:
        return None


def serve(token, port=0, runtime_factory=None):
    if not token:
        raise WorkerError("auth", "Missing per-spawn worker token.", 403)
    state = {"state": "starting", "protocol": PROTOCOL, "runtime": None, "loaded": None, "busy": False, "lastMetrics": None, "error": None}
    runtime = None
    lock = threading.Lock()
    cancel = threading.Event()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_a):
            pass

        def send_json(self, code, body):
            raw = json.dumps(body).encode()
            self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)

        def auth(self):
            if self.headers.get("X-LocAI-Worker-Token") != token:
                self.send_json(403, {"error": {"code": "auth", "message": "Worker authentication refused."}}); return False
            return True

        def stream(self):
            self.send_response(200); self.send_header("Content-Type", "application/x-ndjson"); self.send_header("Cache-Control", "no-store"); self.end_headers()
            return lambda p: (self.wfile.write((json.dumps(p) + "\n").encode()), self.wfile.flush())

        def do_GET(self):
            if not self.auth(): return
            if self.path != "/health":
                self.send_json(404, {"error": "unknown route"}); return
            rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            self.send_json(200, {**state, "rssMb": resident_mb(), "rssPeakMb": rss / (1024 * 1024 if sys.platform == "darwin" else 1024)})

        def do_POST(self):
            nonlocal runtime
            if not self.auth(): return
            try:
                size = int(self.headers.get("Content-Length", "-1"))
                if not 0 <= size <= MAX_BODY: raise WorkerError("body-limit", "A bounded Content-Length is required.", 413)
                body = json.loads(self.rfile.read(size) or b"{}")
                if not isinstance(body, dict): raise WorkerError("body", "Object request required.")
                if self.path == "/shutdown":
                    cancel.set(); self.send_json(200, {"ok": True}); threading.Thread(target=server.shutdown, daemon=True).start(); return
                if self.path == "/cancel":
                    cancel.set(); self.send_json(200, {"ok": True}); return
                if self.path == "/models":
                    repos = [r for r in body.get("repos", []) if isinstance(r, str) and r.startswith("mlx-community/Qwen3-TTS-")][:24]
                    self.send_json(200, {"models": model_facts(repos)}); return
                if self.path == "/delete":
                    repo = body.get("repo")
                    from huggingface_hub import scan_cache_dir
                    cache = scan_cache_dir()
                    revs = [rev.commit_hash for r in cache.repos if r.repo_id == repo for rev in r.revisions]
                    if runtime is not None and runtime.repo == repo:
                        if state["busy"]: raise WorkerError("busy", "That model is speaking right now.", 409)
                        runtime.unload(); state["loaded"] = None
                    if revs: cache.delete_revisions(*revs).execute()
                    self.send_json(200, {"ok": True, "deleted": bool(revs)}); return
                if self.path == "/download":
                    self.download(body); return
                if self.path == "/unload":
                    if state["busy"]: raise WorkerError("busy", "Not while speaking.", 409)
                    if runtime is not None: runtime.unload()
                    state["loaded"] = None; self.send_json(200, {"ok": True}); return
                if self.path != "/synthesize":
                    self.send_json(404, {"error": "unknown route"}); return
                mode, repo, text = validate_synth(body)
                if runtime is None: raise WorkerError("not-ready", "The voice runtime is not ready.", 503)
                if not lock.acquire(blocking=False): raise WorkerError("busy", "One generation at a time.", 409)
            except WorkerError as e:
                self.send_json(e.status, {"error": {"code": e.code, "message": str(e)}}); return
            except (ValueError, TypeError):
                self.send_json(400, {"error": {"code": "body", "message": "Invalid JSON request."}}); return
            try:
                self.synthesize(mode, repo, body)
            finally:
                state["busy"] = False; lock.release()

        def download(self, body):
            repo = body.get("repo")
            if not isinstance(repo, str) or not repo.startswith("mlx-community/Qwen3-TTS-"):
                raise WorkerError("repo", "Only Qwen3-TTS models known to LocAI.")
            emit = self.stream()
            try:
                from huggingface_hub import snapshot_download
                from tqdm.auto import tqdm as base

                class Progress(base):
                    def update(self, n=1):
                        r = super().update(n)
                        try: emit({"type": "progress", "bytes": int(self.n), "total": int(self.total or 0)})
                        except Exception: pass
                        return r
                path = snapshot_download(repo, tqdm_class=Progress)
                emit({"type": "done", "repo": repo, "bytes": sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(path) for f in fs)})
            except Exception as e:
                emit({"type": "error", "message": str(e)[:240]})

        def synthesize(self, mode, repo, body):
            state["busy"] = True; cancel.clear()
            emit = self.stream()
            try:
                t0 = time.perf_counter()
                loaded = runtime.ensure(repo)
                state["loaded"] = repo
                load_ms = runtime.load_ms if loaded else 0
                emit({"type": "started", "repo": repo, "loadMs": load_ms})
                g0, first, samples, seq, rate = time.perf_counter(), None, 0, 0, 24000
                for audio, rate in runtime.generate(mode, body, cancel):
                    raw = pcm16(audio)
                    if not raw: continue
                    if first is None: first = (time.perf_counter() - g0) * 1000
                    seq += 1; samples += len(raw) // 2
                    emit({"type": "audio", "seq": seq, "sampleRate": rate, "pcm16": base64.b64encode(raw).decode()})
                gen = time.perf_counter() - g0
                audio_sec = samples / rate if rate else 0
                metrics = {"type": "metrics", "loadMs": load_ms, "ttfaMs": first, "genMs": gen * 1000, "audioSec": audio_sec,
                           "rtf": (gen / audio_sec) if audio_sec else None, "totalMs": (time.perf_counter() - t0) * 1000,
                           "peakMemoryGb": runtime.peak_memory_gb(), "rssMb": resident_mb(), "cancelled": cancel.is_set()}
                state["lastMetrics"] = metrics
                emit(metrics); emit({"type": "completed", "samples": samples})
            except WorkerError as e:
                emit({"type": "error", "code": e.code, "message": str(e)})
            except Exception as e:
                emit({"type": "error", "code": "synthesis", "message": str(e)[:240]})

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(json.dumps({"protocol": PROTOCOL, "port": server.server_address[1]}), flush=True)
    try:
        runtime = (runtime_factory or MlxAudioRuntime)()
        state.update(state="ready", runtime={"name": "mlx-audio", "version": getattr(runtime, "version", None)})
    except WorkerError as e:
        state.update(state="failed", error={"code": e.code, "message": str(e)})
    except Exception as e:
        state.update(state="failed", error={"code": "runtime", "message": f"mlx-audio could not load ({type(e).__name__}); nothing was installed."})
    server.serve_forever()


if __name__ == "__main__":
    serve(os.environ.get("LOCAI_WORKER_TOKEN", ""), int(os.environ.get("LOCAI_WORKER_PORT", "0") or 0))
