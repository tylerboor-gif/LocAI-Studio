"""v6.8.6.3 Stage 2 checkpoint V — the production TTS worker (scripts/locai-tts-worker.py) with a fake Qwen3-TTS model,
run through the PRODUCTION MlxAudioRuntime.generate (and so its per-codec-step cancel guard). No MLX, no model, no audio.

The fake model mirrors pinned mlx-audio 0.5.9's loop shape: every codec step calls `self._sample_token(...)` (~50 ms here),
and a chunk is yielded every few steps. `[first=N]` in the text makes the first chunk take N steps.

  python3 tests/support/tts-worker-sched.py serve        the worker (launcher protocol line on stdout)
  python3 tests/support/tts-worker-sched.py selftest     direct HTTP checks (job-scoped cancel, step-level stop time)

FAKE_GRANULARITY=chunk removes `_sample_token`, which reproduces the pre-fix behaviour (cancel seen only between chunks;
the owner's Mac took ~6.5 s to stop tts-8)."""
import importlib.util, json, os, re, subprocess, sys, threading, time, urllib.request, urllib.error
from pathlib import Path

spec = importlib.util.spec_from_file_location('worker', Path(__file__).resolve().parents[2] / 'scripts/locai-tts-worker.py')
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
STEP = 0.05


class Result:
    def __init__(self, audio): self.audio = audio


class FakeModel:
    sample_rate = 24000

    def _steps(self, text):
        m = re.search(r'\[first=(\d+)\]', text)
        first = int(m.group(1)) if m else 3
        for i in range(first + 8):
            self._sample_token(i)            # the call the production guard wraps
            time.sleep(STEP)
            if i >= first - 1 and (i - first + 1) % 4 == 0:
                yield Result(b'\1\0' * 2400)

    def _sample_token(self, i): return i

    def generate_custom_voice(self, text, speaker, language, instruct, **kw): return self._steps(text)
    def generate(self, text, **kw): return self._steps(text)
    def generate_voice_design(self, text, instruct, language, **kw): return self._steps(text)


class ChunkOnlyModel(FakeModel):
    """No `_sample_token`: the loop sleeps per step without a hook (cancel only between chunks)."""
    def _steps(self, text):
        m = re.search(r'\[first=(\d+)\]', text)
        first = int(m.group(1)) if m else 3
        for i in range(first + 8):
            time.sleep(STEP)
            if i >= first - 1 and (i - first + 1) % 4 == 0:
                yield Result(b'\1\0' * 2400)
    _sample_token = None


class Runtime(w.MlxAudioRuntime):
    def __init__(self):
        self.version = w.MLX_AUDIO_VERSION; self.repo = None; self.load_ms = 0; self.resolution = None
        self.model = ChunkOnlyModel() if os.environ.get('FAKE_GRANULARITY') == 'chunk' else FakeModel()
    def ensure(self, repo): self.repo = repo; return False
    def unload(self): pass
    def peak_memory_gb(self): return 0.0


def serve():
    w.pcm16 = lambda raw: raw
    w.model_facts = lambda repos: [dict(repo=r, downloaded=True, weightsPresent=True, snapshotResolvable=True, bytes=9600, sizeSource='disk', discovery='verified') for r in repos]
    w.serve(os.environ.get('LOCAI_WORKER_TOKEN') or 'sched-token', int(os.environ.get('LOCAI_WORKER_PORT', '0') or 0), runtime_factory=Runtime)


def selftest():
    p = subprocess.Popen([sys.executable, __file__, 'serve'], stdout=subprocess.PIPE, text=True, env={**os.environ, 'LOCAI_WORKER_TOKEN': 'sched-token'})
    try:
        port = json.loads(p.stdout.readline())['port']
        def call(path, body=None):
            req = urllib.request.Request(f'http://127.0.0.1:{port}{path}', data=None if body is None else json.dumps(body).encode(), headers={'X-LocAI-Worker-Token': 'sched-token'})
            try:
                with urllib.request.urlopen(req, timeout=15) as r: return r.status, r.read().decode()
            except urllib.error.HTTPError as e: return e.code, e.read().decode()
        body = dict(mode='preset', repo='mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit', speaker='Ryan')
        out = {}
        # 1. A cancel naming ANOTHER job does not stop the running one; a cancel naming it stops it at the next step.
        res = []
        t = threading.Thread(target=lambda: res.append(call('/synthesize', {**body, 'text': 'one [first=40]', 'jobId': 'tts-A'})))
        t.start(); time.sleep(0.3)
        other = json.loads(call('/cancel', {'jobId': 'tts-OLD'})[1])
        out['foreignCancelMatched'] = other['matched']
        time.sleep(0.2)
        out['busyAfterForeignCancel'] = json.loads(call('/health')[1])['busy']
        c0 = time.time(); mine = json.loads(call('/cancel', {'jobId': 'tts-A'})[1]); t.join()
        out['ownCancelMatched'] = mine['matched']
        rows = [json.loads(x) for x in res[0][1].splitlines()]
        metrics = next(r for r in rows if r['type'] == 'metrics')
        out['stopMs'] = round((time.time() - c0) * 1000)
        out['cancelled'] = metrics['cancelled']; out['granularity'] = metrics.get('cancelGranularity'); out['workerCancelToStopMs'] = metrics.get('cancelToStopMs')
        out['audioChunks'] = sum(1 for r in rows if r['type'] == 'audio')
        h = json.loads(call('/health')[1]); out['idleAfter'] = h['busy'] is False and h['jobId'] is None
        # 2. The guard is gone after the generation: a normal sentence completes with all its audio.
        rows = [json.loads(x) for x in call('/synthesize', {**body, 'text': 'two', 'jobId': 'tts-B'})[1].splitlines()]
        out['nextCompleted'] = rows[-1]['type'] == 'completed' and not next(r for r in rows if r['type'] == 'metrics')['cancelled']
        call('/shutdown', {}); p.wait(timeout=3)
        print(json.dumps(out))
    finally:
        if p.poll() is None: p.kill(); p.wait()


if __name__ == '__main__':
    {'serve': serve, 'selftest': selftest}[sys.argv[1] if len(sys.argv) > 1 else 'selftest']()
