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
  POST /cancel {jobId?}        stops that job at its next codec step (a cancel for another job is ignored)
  POST /shutdown

No text, audio or paths are printed to the console. Model files are read from the local cache only while generating
(HF_HUB_OFFLINE for loads); downloading is a separate, explicit call.
"""
import base64, json, os, resource, subprocess, sys, threading, time
import re, io, contextlib
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PROTOCOL = "locai-tts/1"
MLX_AUDIO_VERSION = "0.5.9"
MAX_TEXT = 400
MAX_BODY = 64 * 1024
MAX_DESIGN_BODY = 1024
KNOWN_REPOS = {m['repo'] for m in json.loads(Path(__file__).with_name('tts-models.json').read_text())}


def diagnostic(error):
    """Keep exception category/details without home paths, credentials or control characters."""
    message = str(error).replace(str(cache_root()), '<hf-cache>').replace(str(Path.home()), '~')
    message = re.sub(r'https?://\S+', '[url]', message)
    message = re.sub(r'(?i)(?:hf_[a-z0-9]+|bearer\s+\S+|(?:token|password|secret)\s*[=:]\s*\S+)', '[redacted]', message)
    return re.sub(r'[\x00-\x1f\x7f]', ' ', f'{type(error).__name__}: {message}')[:500]


def cache_root():
    return Path(os.environ.get('HF_HUB_CACHE') or os.environ.get('HUGGINGFACE_HUB_CACHE') or
                str(Path(os.environ.get('HF_HOME') or str(Path(os.environ.get('XDG_CACHE_HOME') or str(Path.home() / '.cache')) / 'huggingface')) / 'hub')).absolute()


def cached_snapshot(repo):
    """Read-only contract shared with locai-tts-cache.mjs: main first, then sorted snapshots; the files pinned
    mlx-audio 0.5.9 loads (config.json, top-level weights with complete numbered shards) resolving inside the
    repository. refs/main is optional. No caller path, Hub lookup, cache repair or download."""
    if repo not in KNOWN_REPOS:
        raise WorkerError('repo', 'Only Qwen3-TTS models known to LocAI.')
    root = cache_root()
    try:
        root.stat()
        if not root.is_dir(): raise ValueError('Configured cache root is not a directory')
    except (OSError, ValueError) as e:
        raise WorkerError('cache-resolution', diagnostic(e), 424) from e
    base = root / ('models--' + repo.replace('/', '--'))
    try:
        base.stat()
    except FileNotFoundError as e:
        if base.is_symlink():
            raise WorkerError('cache-resolution', diagnostic(e), 424) from e
        raise WorkerError('not-downloaded', 'Model repository is absent from the configured cache.', 409) from e
    except OSError as e:
        raise WorkerError('cache-resolution', diagnostic(e), 424) from e
    try:
        snapshots = base / 'snapshots'
        names = sorted(p.name for p in snapshots.iterdir())
        try:
            main = (base / 'refs' / 'main').read_text().strip()
            if main in names: names = [main] + [n for n in names if n != main]
        except FileNotFoundError:
            pass
        last_error = None
        for name in names:
            if not re.fullmatch(r'[a-zA-Z0-9_-]+', name): continue
            try:
                directory = snapshots / name
                if snapshots.is_symlink() or directory.is_symlink() or base.is_symlink():
                    raise ValueError('Repository/snapshot directories must not be symlinks')
                # "Installed" means exactly what pinned mlx-audio 0.5.9 reads (utils.load_config/load_weights):
                # config.json and the top-level *.safetensors (else *.npz). Entries the loader never reads (index
                # JSON, README/.gitattributes links, Finder files, a link whose blob is gone) cannot hide a loadable
                # model. Speech-tokenizer and tokenizer problems surface as typed model-load errors, never absence.
                # A file link may point outside the repository (blobs kept on another volume or in another cache):
                # the loader follows it, so discovery does too.
                def required(entry):
                    target = entry.resolve(strict=True)
                    if not target.is_file(): raise ValueError(f'{entry.name}: not a regular file')
                    return target
                config = json.loads(required(directory / 'config.json').read_text())
                if not isinstance(config, dict): raise ValueError('Invalid model configuration')
                top = sorted(directory.iterdir())
                weights = [e for e in top if e.name.endswith('.safetensors')] or [e for e in top if e.name.endswith('.npz')]
                if not weights: raise ValueError('Snapshot has no top-level model weights (*.safetensors)')
                for e in weights:
                    if not required(e).stat().st_size: raise ValueError(f'{e.name}: empty weight file')
                files = []
                def walk(folder):   # size only: unreadable or unusual entries are skipped, never fatal
                    for entry in sorted(folder.iterdir()):
                        try:
                            if entry.is_dir() and not entry.is_symlink(): walk(entry)
                            elif entry.is_file(): files.append(entry)
                        except OSError:
                            continue
                walk(directory)
                for weight in weights:
                    match = re.fullmatch(r'(.+)-(\d+)-of-(\d+)(\.(?:safetensors|bin))', weight.name)
                    if match:
                        prefix, part, total, suffix = match.groups()
                        if not 0 < int(total) <= 10000 or not 0 < int(part) <= int(total): raise ValueError('Invalid shard count')
                        for i in range(1, int(total) + 1):
                            shard = weight.with_name(f'{prefix}-{i:0{len(part)}d}-of-{total}{suffix}')
                            if shard not in weights: raise ValueError('Incomplete weight shards')
                return {'repo': repo, 'downloaded': True, 'weightsPresent': True, 'snapshotResolvable': True,
                        'snapshot': name, 'bytes': sum(f.stat().st_size for f in files), 'sizeSource': 'cache-snapshot', 'discovery': 'verified'}, directory
            except (OSError, ValueError, TypeError, AttributeError) as e:
                last_error = e
        raise last_error or ValueError('No valid cached snapshot')
    except (OSError, ValueError, TypeError, AttributeError) as e:
        raise WorkerError('cache-resolution', diagnostic(e), 424) from e


class SynthesisCancelled(Exception):
    """Raised inside the model's sampling step once this generation's cancel is set (never escapes generate())."""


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
    if not isinstance(repo, str) or repo not in KNOWN_REPOS:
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
        self.resolution = None

    def local_path(self, repo):
        self.resolution, path = cached_snapshot(repo)
        return path

    def ensure(self, repo):
        if self.repo == repo and self.model is not None:
            return False
        self.unload()
        self.resolution = None
        try:
            path = self.local_path(repo)
        except WorkerError:
            raise
        except Exception as e:
            raise WorkerError('cache-resolution', diagnostic(e), 424) from e
        t0 = time.perf_counter()
        # Pinned mlx-audio accepts an existing local Path and loads its tokenizer
        # from that directory. No Hub lookup or repo id is passed to the loader.
        load_log = io.StringIO()
        try:
            with contextlib.redirect_stdout(load_log), contextlib.redirect_stderr(load_log):
                self.model = self.load_model(path)
            if self.model is None: raise ValueError('load_model returned no model')
            if getattr(self.model, 'tokenizer', None) is None or getattr(self.model, 'speech_tokenizer', None) is None:
                raise ValueError('Qwen3-TTS loaded without its text or speech tokenizer. ' + load_log.getvalue()[-350:])
        except Exception as e:
            self.model = None
            raise WorkerError('model-load', diagnostic(e), 424) from e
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
        # v6.8.6.3 Gate S round 3 (VOICE-01): the chunk already generated is yielded before a cancel is honoured, so a
        # job cancelled during its model load or first chunk still reports its time to first audio.
        # v6.8.6.3 Stage 2 checkpoint V (TTS-SCHED-01): a cancel used to be seen only BETWEEN streamed chunks, and on the
        # owner's Mac one first chunk took 12.2 s, so a cancel could take ~6.5 s and the next sentence reached a busy
        # worker. Pinned mlx-audio 0.5.9 samples every codec step through the instance method `_sample_token` (ICL clone,
        # CustomVoice and VoiceDesign loops, read from the wheel), so a guard on THIS instance, for THIS generation only,
        # stops it at the next step (~80 ms of audio). Without that method the chunk-boundary check is kept.
        guarded = callable(getattr(m, "_sample_token", None))
        if guarded:
            original = m._sample_token
            def checked(*a, **k):
                if cancel.is_set():
                    raise SynthesisCancelled()
                return original(*a, **k)
            m._sample_token = checked
        self.cancel_granularity = "codec-step" if guarded else "chunk"
        try:
            for r in it:
                yield r.audio, getattr(m, "sample_rate", 24000)
                if cancel.is_set():
                    break
        except SynthesisCancelled:
            return
        finally:
            if guarded:
                try:
                    del m._sample_token   # back to the class method; nothing outlives this generation
                except AttributeError:
                    pass

    def peak_memory_gb(self):
        try:
            return self.mx.get_peak_memory() / 1e9
        except Exception:
            return None


def model_facts(repos):
    """The same read-only cached-snapshot contract as launcher discovery."""
    out = []
    for repo in repos:
        try:
            facts, _ = cached_snapshot(repo)
            out.append(facts)
        except WorkerError as e:
            missing = e.code == 'not-downloaded'
            out.append({'repo': repo, 'downloaded': False if missing else None,
                        'weightsPresent': False if missing else None, 'snapshotResolvable': False,
                        'bytes': None, 'sizeSource': 'unknown', 'discovery': 'verified' if missing else 'unavailable',
                        'error': {'code': e.code, 'message': str(e)}})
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
    state = {"state": "starting", "protocol": PROTOCOL, "runtime": None, "loaded": None, "busy": False, "jobId": None, "cancelRequestedAt": None, "lastMetrics": None, "error": None,
             "synthesis": {"repo": None, "weightsPresent": None, "snapshotResolvable": None, "modelLoaded": False, "synthesisReady": False, "error": None}}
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
                    # Checkpoint V: a cancel names its job. A late cancel for a job that already ended never stops the
                    # next sentence (one Event serves every job). No jobId: the legacy "cancel whatever runs".
                    want = body.get("jobId")
                    if isinstance(want, str) and want != state.get("jobId"):
                        self.send_json(200, {"ok": True, "matched": False, "busy": state["busy"]}); return
                    cancel.set(); state["cancelRequestedAt"] = time.time(); self.send_json(200, {"ok": True, "matched": True, "busy": state["busy"]}); return
                if self.path == "/models":
                    repos = [r for r in body.get("repos", []) if isinstance(r, str) and r.startswith("mlx-community/Qwen3-TTS-")][:24]
                    self.send_json(200, {"models": model_facts(repos)}); return
                if self.path == "/delete":
                    repo = body.get("repo")
                    if repo not in KNOWN_REPOS: raise WorkerError('repo', 'Only Qwen3-TTS models known to LocAI.')
                    from huggingface_hub import scan_cache_dir
                    cache = scan_cache_dir(cache_dir=cache_root())
                    revs = [rev.commit_hash for r in cache.repos if r.repo_id == repo for rev in r.revisions]
                    if runtime is not None and runtime.repo == repo:
                        if state["busy"]: raise WorkerError("busy", "That model is speaking right now.", 409)
                        runtime.unload(); state["loaded"] = None
                        state['synthesis'].update(modelLoaded=False, synthesisReady=False)
                    if revs: cache.delete_revisions(*revs).execute()
                    self.send_json(200, {"ok": True, "deleted": bool(revs)}); return
                if self.path == "/download":
                    self.download(body); return
                if self.path == "/unload":
                    if state["busy"]: raise WorkerError("busy", "Not while speaking.", 409)
                    if runtime is not None: runtime.unload()
                    state["loaded"] = None
                    state['synthesis'].update(modelLoaded=False, synthesisReady=False)
                    self.send_json(200, {"ok": True}); return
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
                state["busy"] = False; state["jobId"] = None; lock.release()

        def download(self, body):
            repo = body.get("repo")
            if not isinstance(repo, str) or repo not in KNOWN_REPOS:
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
                path = snapshot_download(repo, cache_dir=cache_root(), tqdm_class=Progress)
                emit({"type": "done", "repo": repo, "bytes": sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(path) for f in fs)})
            except Exception as e:
                emit({"type": "error", "message": str(e)[:240]})

        def synthesize(self, mode, repo, body):
            state["busy"] = True; cancel.clear()
            job = body.get("jobId")
            state["jobId"] = job[:80] if isinstance(job, str) else None
            state["cancelRequestedAt"] = None
            state['lastMetrics'] = None
            state['synthesis'] = {'repo': repo, 'weightsPresent': None, 'snapshotResolvable': None,
                                  'modelLoaded': False, 'synthesisReady': False, 'error': None}
            emit = self.stream()
            try:
                t0 = time.perf_counter()
                loaded = runtime.ensure(repo)
                state["loaded"] = repo
                resolution = getattr(runtime, 'resolution', None)
                state['synthesis'].update(weightsPresent=resolution.get('weightsPresent') if resolution else None,
                                          snapshotResolvable=resolution.get('snapshotResolvable') if resolution else None,
                                          snapshot=resolution.get('snapshot') if resolution else None, modelLoaded=True)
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
                if not samples and not cancel.is_set():
                    raise WorkerError('no-audio', 'The model returned no generated audio.', 424)
                audio_sec = samples / rate if rate else 0
                metrics = {"type": "metrics", "loadMs": load_ms, "ttfaMs": first, "genMs": gen * 1000, "audioSec": audio_sec,
                           "rtf": (gen / audio_sec) if audio_sec else None, "totalMs": (time.perf_counter() - t0) * 1000,
                           "peakMemoryGb": runtime.peak_memory_gb(), "rssMb": resident_mb(), "cancelled": cancel.is_set(),
                           "cancelGranularity": getattr(runtime, "cancel_granularity", None),
                           **({"cancelToStopMs": (time.time() - state["cancelRequestedAt"]) * 1000} if state.get("cancelRequestedAt") else {})}
                state["lastMetrics"] = metrics
                state['synthesis']['synthesisReady'] = samples > 0 and not cancel.is_set()
                emit(metrics); emit({"type": "completed", "samples": samples})
            except WorkerError as e:
                resolution = getattr(runtime, 'resolution', None)
                state['loaded'] = getattr(runtime, 'repo', None)
                state['synthesis'].update(weightsPresent=resolution.get('weightsPresent') if resolution else (False if e.code == 'not-downloaded' else None),
                                          snapshotResolvable=bool(resolution), modelLoaded=state['loaded'] == repo,
                                          error={'code': e.code, 'message': str(e)})
                emit({"type": "error", "code": e.code, "message": str(e)})
            except Exception as e:
                error = {'code': 'synthesis', 'message': diagnostic(e)}
                state['synthesis']['error'] = error
                emit({"type": "error", **error})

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
