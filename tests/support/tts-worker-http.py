"""Linux HTTP integration of the production worker with an injected fake runtime. No MLX/model downloads."""
import importlib.util, json, os, subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path
spec = importlib.util.spec_from_file_location('worker', Path('scripts/locai-tts-worker.py'))
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)

class Fake:
    version = '0.5.9'; repo = None; load_ms = 3
    def ensure(self, repo): self.repo = repo; return True
    def unload(self): self.repo = None
    def peak_memory_gb(self): return 0.01
    def generate(self, mode, body, cancel):
        for i in range(8 if body['text'] == 'slow' else 2):
            if cancel.is_set(): break
            time.sleep(.04)
            yield b'\0\0' * 2400, 24000

if len(sys.argv) > 1:
    import tempfile, types
    cache = tempfile.TemporaryDirectory(prefix='locai-worker-http-')
    class Progress:
        def __init__(self, total=9): self.n = 0; self.total = total
        def update(self, n=1): self.n += n
    def snapshot(repo, tqdm_class, **kwargs):
        Path(cache.name, 'fixture.txt').write_bytes(b'fake-data')
        progress = tqdm_class(total=9); progress.update(9)
        return cache.name
    hub = types.ModuleType('huggingface_hub')
    hub.snapshot_download = snapshot
    hub.scan_cache_dir = lambda **kwargs: types.SimpleNamespace(repos=[types.SimpleNamespace(repo_id='mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit', revisions=[types.SimpleNamespace(commit_hash='fixture')])], delete_revisions=lambda *revs: types.SimpleNamespace(execute=lambda: None))
    auto = types.ModuleType('tqdm.auto'); auto.tqdm = Progress
    sys.modules['huggingface_hub'] = hub; sys.modules['tqdm.auto'] = auto
    w.pcm16 = lambda raw: raw
    w.model_facts = lambda repos: [dict(repo=r, downloaded=True, bytes=9600, sizeSource='disk') for r in repos]
    w.serve('fixture-http-token', runtime_factory=Fake)
    sys.exit()
p = subprocess.Popen([sys.executable, __file__, 'serve'], stdout=subprocess.PIPE, text=True)
try:
    port = json.loads(p.stdout.readline())['port']
    def call(path, body=None, token='fixture-http-token'):
        req = urllib.request.Request(f'http://127.0.0.1:{port}{path}', data=None if body is None else json.dumps(body).encode(), headers={'X-LocAI-Worker-Token':token})
        try:
            with urllib.request.urlopen(req, timeout=3) as r: return r.status, r.read().decode()
        except urllib.error.HTTPError as e: return e.code, e.read().decode()
    assert call('/health', token='wrong')[0] == 403
    assert json.loads(call('/health')[1])['state'] == 'ready'
    assert call('/synthesize', {'mode':'preset','repo':'other','text':'x','speaker':'Ryan'})[0] == 400
    body = dict(mode='preset', repo='mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit', speaker='Ryan', text='hello')
    assert call('/synthesize', {**body,'text':'x'*401})[0] == 400
    assert call('/download', {'repo':'unapproved-repo'})[0] == 400
    download = [json.loads(x) for x in call('/download', {'repo':body['repo']})[1].splitlines()]
    assert download[0]['type'] == 'progress' and download[0]['bytes'] == 9
    assert download[-1]['type'] == 'done' and download[-1]['bytes'] == 9
    rows = [json.loads(x) for x in call('/synthesize', body)[1].splitlines()]
    assert [x['type'] for x in rows] == ['started','audio','audio','metrics','completed']
    assert rows[1]['seq'] == 1 and rows[2]['seq'] == 2 and rows[-1]['samples'] == 4800
    assert rows[-2]['ttfaMs'] > 0 and rows[-2]['audioSec'] == .2
    assert json.loads(call('/models', {'repos':[body['repo']]})[1])['models'][0]['bytes'] == 9600
    assert json.loads(call('/health')[1])['loaded'] == body['repo']
    assert call('/unload', {})[0] == 200
    assert json.loads(call('/health')[1])['loaded'] is None
    import threading
    result = []
    t = threading.Thread(target=lambda:result.append(call('/synthesize', {**body,'text':'slow'})))
    t.start(); time.sleep(.06)
    assert call('/unload', {})[0] == 409
    assert call('/delete', {'repo':body['repo']})[0] == 409
    assert call('/synthesize', body)[0] == 409
    assert call('/cancel', {})[0] == 200
    t.join()
    assert any(json.loads(x).get('cancelled') for x in result[0][1].splitlines())
    assert json.loads(call('/delete', {'repo':body['repo']})[1])['deleted'] is True
    assert call('/shutdown', {})[0] == 200
    p.wait(timeout=3)
    print('worker HTTP: PASS (auth, validation, chunks, metrics, models, download, delete, unload, busy, cancel, shutdown; fake runtime)')
finally:
    if p.poll() is None: p.kill(); p.wait()
