"""Real read-only resolver/ensure/HTTP, fake MLX only. Never loads owner weights or proves Mac audio."""
import importlib.util, json, os, subprocess, sys, tempfile, threading, time, types, urllib.request
from pathlib import Path
spec = importlib.util.spec_from_file_location('tts_worker', Path('scripts/locai-tts-worker.py'))
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
REPO = 'mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit'
BODY = dict(mode='preset', repo=REPO, speaker='Ryan', text='A focused preview test.')

class Model:
    tokenizer = object(); speech_tokenizer = object(); sample_rate = 24000
    def generate_custom_voice(self, *, text, speaker, language='auto', instruct=None, stream=False, streaming_interval=2.0):
        assert speaker == 'Ryan' and language == 'English' and stream and streaming_interval == .4
        if text == 'fail': raise ValueError('generation failed')
        if text != 'empty': yield types.SimpleNamespace(audio=b'\0\0' * 2400)

def runtime(loader=None):
    r = w.MlxAudioRuntime.__new__(w.MlxAudioRuntime)
    r.repo = r.model = r.load_ms = r.resolution = None
    r.mx = types.SimpleNamespace(clear_cache=lambda: None, get_peak_memory=lambda: 0)
    r.load_model = loader or (lambda path: Model())
    r.version = '0.5.9'
    return r

if len(sys.argv) > 1:
    def load(path):
        assert isinstance(path, Path) and path.is_dir()
        if os.environ.get('TEST_LOAD_FAIL'): raise RuntimeError(str(Path.home() / 'private') + ' token=hf_private load failed')
        return Model()
    w.pcm16 = lambda samples: samples
    w.serve('cache-test-token', runtime_factory=lambda: runtime(load))
    sys.exit()

with tempfile.TemporaryDirectory(prefix='locai-cache-resolution-') as temporary:
    root = Path(temporary)
    for key in ('HF_HUB_CACHE', 'HUGGINGFACE_HUB_CACHE', 'HF_HOME', 'XDG_CACHE_HOME'): os.environ.pop(key, None)
    def fixture(cache, repo=REPO, revision='bbb'):
        base = cache / ('models--' + repo.replace('/', '--'))
        snapshot = base / 'snapshots' / revision
        snapshot.mkdir(parents=True); (base / 'blobs').mkdir(exist_ok=True)
        (base / 'blobs' / ('config-' + revision)).write_text('{}')
        (base / 'blobs' / ('weight-' + revision)).write_bytes(b'fake weight fixture')
        (snapshot / 'config.json').symlink_to('../../blobs/config-' + revision)
        (snapshot / 'model.safetensors').symlink_to('../../blobs/weight-' + revision)
        return base, snapshot
    cache = root / 'custom hub'; base, snapshot = fixture(cache)
    os.environ['HF_HUB_CACHE'] = str(cache)
    # No refs/main. Exact repo + complete symlink snapshot must still resolve.
    def compare():
        py = w.model_facts([REPO])[0]
        source = "import {discoverTtsCache} from './scripts/locai-tts-cache.mjs'; console.log(JSON.stringify(discoverTtsCache([process.argv[1]])[0]));"
        node = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', source, REPO], text=True))
        for key in ('downloaded', 'snapshotResolvable', 'weightsPresent', 'snapshot', 'bytes'):
            assert node.get(key) == py.get(key), (key, node, py)
        if py.get('error'): assert node['error']['code'] == py['error']['code']
        return py
    before = {str(p): (p.stat().st_size, p.stat().st_mtime_ns) for p in (base / 'blobs').iterdir()}
    assert compare()['snapshot'] == 'bbb'
    # Hugging Face nested component indexes resolve shard paths beside the index.
    nested = snapshot / 'speech_tokenizer'; nested.mkdir()
    (nested / 'model.safetensors').symlink_to('../../../blobs/weight-bbb')
    (nested / 'model.safetensors.index.json').write_text(json.dumps({'weight_map': {'decoder': 'model.safetensors'}}))
    assert compare()['snapshot'] == 'bbb'
    (base / 'refs').mkdir(); (base / 'refs' / 'main').write_text('stale-missing-revision')
    assert compare()['snapshot'] == 'bbb'
    _, incomplete = fixture(cache, revision='aaa')
    (incomplete / 'model.safetensors').unlink()
    (incomplete / 'model.safetensors.index.json').write_text(json.dumps({'weight_map': {'a': 'missing.safetensors'}}))
    (incomplete / 'model-00001-of-00002.safetensors').symlink_to('../../blobs/weight-aaa')
    assert compare()['snapshot'] == 'bbb'
    # A valid main takes precedence over deterministic alphabetical fallback.
    fixture(cache, revision='ccc'); (base / 'refs' / 'main').write_text('ccc')
    assert compare()['snapshot'] == 'ccc'
    (base / 'refs' / 'main').unlink()
    assert compare()['snapshot'] == 'bbb'
    for key, value in [('HUGGINGFACE_HUB_CACHE', str(cache)), ('HF_HOME', str(cache.parent)), ('XDG_CACHE_HOME', str(root / 'xdg'))]:
        for name in ('HF_HUB_CACHE', 'HUGGINGFACE_HUB_CACHE', 'HF_HOME', 'XDG_CACHE_HOME'): os.environ.pop(name, None)
        os.environ[key] = value
        target = w.cache_root()
        if target != cache: fixture(target)
        assert compare()['downloaded'] is True
    os.environ['HF_HUB_CACHE'] = str(cache)
    outside = root / 'outside-weight'; outside.write_bytes(b'outside')
    for revision in ('bbb', 'ccc'):
        weight = base / 'snapshots' / revision / 'model.safetensors'; weight.unlink(); weight.symlink_to(outside)
    # Weights linked outside the repository (owner layout: blobs on another volume/cache) load in mlx-audio, so they count.
    outer = compare(); assert outer['downloaded'] is True, outer
    outside.unlink()   # ...but a weight link whose target is gone is still unresolvable, never absence
    failed = compare(); assert failed['downloaded'] is None and failed['error']['code'] == 'cache-resolution'
    # Missing *repository* is the only confirmed absence; malformed snapshots aren't.
    os.environ['HF_HUB_CACHE'] = str(root / 'absent')
    assert compare()['downloaded'] is None, 'missing cache root is unavailable discovery'
    (root / 'absent').mkdir()
    assert compare()['downloaded'] is False
    try: w.cached_snapshot(str(snapshot))
    except w.WorkerError as e: assert e.code == 'repo'
    else: raise AssertionError('arbitrary caller path accepted')
    for key, value in before.items(): assert (Path(key).stat().st_size, Path(key).stat().st_mtime_ns) == value
    print('cache parity PASS: missing/stale refs, sorted fallback, main priority, shards, custom roots, weights linked outside the repo, absence, unchanged blobs')

    os.environ['HF_HUB_CACHE'] = str(root / 'load hub'); fixture(w.cache_root())
    loaded_paths = []
    r = runtime(lambda path: (loaded_paths.append(path), Model())[1])
    assert r.ensure(REPO) and not r.ensure(REPO) and isinstance(loaded_paths[0], Path)
    assert r.resolution['snapshotResolvable'] and list(r.generate('preset', BODY, threading.Event()))[0][1] == 24000
    def denied(repo): raise PermissionError(str(Path.home() / 'private') + ' token=hf_abc')
    r.local_path = denied; r.unload()
    try: r.ensure(REPO)
    except w.WorkerError as e:
        assert e.code == 'cache-resolution' and 'PermissionError' in str(e) and str(Path.home()) not in str(e) and 'hf_abc' not in str(e)
    else: raise AssertionError('resolver failure swallowed')
    def bad_load(path): raise ValueError('bad model configuration')
    try: runtime(bad_load).ensure(REPO)
    except w.WorkerError as e: assert e.code == 'model-load' and 'ValueError' in str(e)
    else: raise AssertionError('load failure swallowed')
    try: runtime(lambda path: types.SimpleNamespace(tokenizer=None)).ensure(REPO)
    except w.WorkerError as e: assert e.code == 'model-load'
    else: raise AssertionError('incomplete loaded model accepted')
    print('real ensure PASS: verified Path to loader, load reuse, CustomVoice arguments, typed sanitized resolver/load failures')

    for outcome in ('success', 'load-fail', 'cache-fail'):
        env = {**os.environ}; env.pop('TEST_LOAD_FAIL', None)
        if outcome == 'load-fail': env['TEST_LOAD_FAIL'] = '1'
        if outcome == 'cache-fail': env['HF_HUB_CACHE'] = str(cache)
        child = subprocess.Popen([sys.executable, __file__, 'serve'], env=env, stdout=subprocess.PIPE, text=True)
        try:
            port = json.loads(child.stdout.readline())['port']
            def call(path, body=None):
                req = urllib.request.Request(f'http://127.0.0.1:{port}{path}', data=None if body is None else json.dumps(body).encode(), headers={'X-LocAI-Worker-Token': 'cache-test-token'})
                with urllib.request.urlopen(req, timeout=5) as response: return response.read().decode()
            health = json.loads(call('/health')); assert health['state'] == 'ready' and not health['synthesis']['synthesisReady']
            rows = [json.loads(line) for line in call('/synthesize', BODY).splitlines()]
            health = json.loads(call('/health'))
            if outcome == 'cache-fail':
                assert rows[-1]['code'] == 'cache-resolution' and not health['loaded']
                assert not health['synthesis']['snapshotResolvable'] and not health['synthesis']['synthesisReady']
            elif outcome == 'load-fail':
                assert health['synthesis']['weightsPresent'] and health['synthesis']['snapshotResolvable']
                assert rows[-1]['code'] == 'model-load' and not health['loaded'] and not health['synthesis']['synthesisReady']
                assert 'RuntimeError' in rows[-1]['message'] and 'hf_private' not in rows[-1]['message'] and str(Path.home()) not in rows[-1]['message']
            else:
                assert health['synthesis']['weightsPresent'] and health['synthesis']['snapshotResolvable']
                assert rows[-1]['type'] == 'completed' and rows[-1]['samples'] == 2400
                assert health['synthesis']['modelLoaded'] and health['synthesis']['synthesisReady']
                for text, code in [('fail', 'synthesis'), ('empty', 'no-audio')]:
                    rows = [json.loads(line) for line in call('/synthesize', {**BODY, 'text': text}).splitlines()]
                    health = json.loads(call('/health'))
                    assert rows[-1]['code'] == code and health['synthesis']['error']['code'] == code
                    assert not health['synthesis']['synthesisReady'] and health['lastMetrics'] is None
            call('/shutdown', {}); child.wait(timeout=3)
        finally:
            if child.poll() is None: child.kill(); child.wait()
    print('HTTP diagnostics PASS: worker READY is not synthesis success; actual resolver, load errors, generated samples, generation failure and empty stream')

# Realistic snapshots the pinned loader (mlx-audio 0.5.9: config.json + top-level *.safetensors) loads must never be
# hidden by files it does not read: index JSON naming unfetched/root-relative files, a dangling README link, Finder
# files. Both resolvers must report them installed (owner-Mac symptom: every installed model "unavailable").
with tempfile.TemporaryDirectory(prefix='locai-cache-realistic-') as temporary:
    for variant in ('nested-index-root-relative', 'index-names-unfetched-file', 'dangling-readme', 'finder-ds-store'):
        cache = Path(temporary) / variant; base = cache / ('models--' + REPO.replace('/', '--')); snap = base / 'snapshots' / 'f1e2d3c4'
        snap.mkdir(parents=True); (base / 'blobs').mkdir(); (base / 'refs').mkdir(); (base / 'refs' / 'main').write_text('f1e2d3c4')
        def put(rel, data):
            p = snap / rel; p.parent.mkdir(parents=True, exist_ok=True); b = base / 'blobs' / (rel.replace('/', '_') + '.blob'); b.write_bytes(data); p.symlink_to(os.path.relpath(b, p.parent))
        for rel, data in [('config.json', b'{"model_type":"qwen3_tts"}'), ('vocab.json', b'{}'), ('README.md', b'card'), ('.gitattributes', b'x'),
                          ('model.safetensors', b'W' * 64), ('speech_tokenizer/config.json', b'{}'), ('speech_tokenizer/model.safetensors', b'S' * 64)]: put(rel, data)
        if variant == 'nested-index-root-relative': put('speech_tokenizer/model.safetensors.index.json', json.dumps({'weight_map': {'a': 'speech_tokenizer/model.safetensors'}}).encode())
        if variant == 'index-names-unfetched-file': put('model.safetensors.index.json', json.dumps({'weight_map': {'a': 'model.safetensors', 'b': 'original/model.bin'}}).encode())
        if variant == 'dangling-readme': (snap / 'README.md').unlink(); (snap / 'README.md').symlink_to('../../blobs/missing-blob')
        if variant == 'finder-ds-store': (snap / '.DS_Store').write_bytes(b'\0')
        os.environ['HF_HUB_CACHE'] = str(cache)
        facts = compare(); assert facts['downloaded'] is True and facts['snapshot'] == 'f1e2d3c4', (variant, facts)
    # A missing top-level weight is still not installed (loader would fail), and stays "cache-resolution", not absent.
    (snap / 'model.safetensors').unlink()
    facts = compare(); assert facts['downloaded'] is None and facts['error']['code'] == 'cache-resolution' and 'top-level model weights' in facts['error']['message'], facts
print('realistic layouts PASS: index/README/Finder entries never hide a loadable snapshot; missing weights still unresolved')
