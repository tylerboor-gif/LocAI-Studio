// Probe (os-check): the Pocket (voice) and Qwen (language) Python environments still import and run after an OS or toolchain
// change, and which device MLX uses. Offline: nothing is downloaded (HF_HUB_OFFLINE). Pocket is warmed through LocAI (which now
// also runs its silent warm-up generation); Qwen is exercised by a tiny MLX computation, and by one short generation only when
// the owner already has it running (this probe never starts Qwen). Numbers, booleans and codes only.
import { homedir } from 'node:os';
import { existsSync, readFileSync } from 'node:fs';
import { launcher } from './launcher-client.mjs';
import { qwenFirstText } from './knowing-responsiveness.mjs';

const POCKET_CODE = 'import json,sys\nimport pocket_tts, torch\nprint(json.dumps({"torch": torch.__version__, "mps": bool(getattr(torch.backends, "mps", None) and torch.backends.mps.is_available())}))';
const MLX_CODE = 'import json,time\nt=time.time()\nimport mlx.core as mx\ntry:\n    import mlx_vlm\n    vlm=True\nexcept Exception:\n    vlm=False\nd=str(mx.default_device())\nmx.eval(mx.ones((64,64))@mx.ones((64,64)))\nprint(json.dumps({"device":d,"vlm":vlm,"ms":int((time.time()-t)*1000),"mlx":getattr(mx,"__version__","")}))';
const lastJson = s => { for (const line of String(s ?? '').trim().split('\n').reverse()) { try { return JSON.parse(line); } catch { /* not the JSON line */ } } return null; };
const minor = s => { const m = /^(\d+)\.(\d+)/.exec(String(s ?? '')); return m ? Number(m[2]) : 0; };
const major = s => { const m = /^(\d+)\./.exec(String(s ?? '')); return m ? Number(m[1]) : 0; };
const expand = p => String(p ?? '').replace(/^~(?=\/|$)/, homedir());

function pocketPython(manifestPath) {
  try {
    const raw = JSON.parse(readFileSync(expand(manifestPath), 'utf8'));
    return expand(raw.python ?? raw.engine?.python ?? raw.enginePath ?? raw.engine?.path ?? raw.venvPython ?? '');
  } catch { return ''; }
}

export async function run(ctx) {
  const exec = ctx.exec ?? (() => ({ status: 1, stdout: '' }));
  const py = (python, code) => exec(python, ['-I', '-c', code], { timeout: 120_000, env: { ...process.env, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1' } });
  const ps = await launcher(ctx, '/tai/pocket/status');
  if (ps.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const qs = await launcher(ctx, '/tai/local/status');
  const metrics = {}; let failure = null;
  const fail = code => { failure ??= code; };

  // Pocket: the interpreter imports its packages, and the worker loads a voice (warm-up included) through LocAI.
  const pocketPy = pocketPython(ps.body?.manifest?.path);
  if (!pocketPy || !(ctx.exists ?? existsSync)(pocketPy)) { metrics.pocketSetUp = false; fail('POCKET_NOT_SET_UP'); }
  else {
    metrics.pocketSetUp = true;
    const r = py(pocketPy, POCKET_CODE), j = r?.status === 0 ? lastJson(r.stdout) : null;
    metrics.pocketImports = !!j;
    if (j) Object.assign(metrics, { torchMajor: major(j.torch), torchMinor: minor(j.torch), torchMps: j.mps === true }); else fail('POCKET_IMPORT_FAILED');
    const vs = await launcher(ctx, '/tai/pocket/voices');
    const voice = vs.body?.defaultVoice ?? (vs.body?.voices ?? []).find(v => v.installed)?.id ?? null;
    if (voice) {
      const t = performance.now(), w = await launcher(ctx, '/tai/pocket/warm', { voiceId: voice }, 190_000);
      metrics.pocketWarmOk = w.ok && w.body?.ok === true; metrics.pocketWarmMs = Math.round(performance.now() - t);
      if (typeof w.body?.warmupMs === 'number') metrics.pocketWarmupMs = w.body.warmupMs;
      if (!metrics.pocketWarmOk) fail('POCKET_WARM_FAILED');
    } else { metrics.pocketWarmOk = false; fail('POCKET_NO_VOICE'); }
  }

  // Qwen and MLX: the environment imports, MLX runs a small computation and reports its device.
  const qwenPy = qs.body?.configured?.python;
  if (!qwenPy || qs.body?.configured?.pythonExists !== true) { metrics.qwenSetUp = false; fail('QWEN_NOT_SET_UP'); }
  else {
    metrics.qwenSetUp = true;
    const r = py(qwenPy, MLX_CODE), j = r?.status === 0 ? lastJson(r.stdout) : null;
    metrics.mlxImports = !!j;
    if (j) {
      Object.assign(metrics, { mlxGpu: /gpu/i.test(String(j.device)), mlxRan: true, mlxMs: Number(j.ms) || 0, mlxMajor: major(j.mlx), mlxMinor: minor(j.mlx), mlxVlmImports: j.vlm === true });
      if (!metrics.mlxGpu) fail('MLX_NOT_ON_GPU'); else if (!metrics.mlxVlmImports) fail('QWEN_IMPORT_FAILED');
    } else fail('QWEN_IMPORT_FAILED');
    if (qs.body?.state === 'ready') { const q = await qwenFirstText(ctx); metrics.qwenGenerated = typeof q?.first === 'number'; if (!metrics.qwenGenerated) fail('QWEN_DID_NOT_GENERATE'); } else metrics.qwenRunning = false;
  }
  return failure ? { status: 'fail', code: failure, metrics } : { status: 'pass', code: 'OK', metrics };
}
