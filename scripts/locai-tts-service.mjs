/**
 * LocAI v6.8.6.1 Gate E — TAI's local voice engine: Qwen3-TTS through mlx-audio, mounted in the TAI services.
 *
 *   GET    /tai/tts/status               runtime, worker, loaded model, recent metrics and fallbacks
 *   GET    /tai/tts/models               the Qwen3-TTS models LocAI knows: downloaded? size on disk, else the Hub's
 *                                        metadata at query time ("size unknown" when neither is available)
 *   POST   /tai/tts/download             {model, consent:{model, bytes}} — explicit owner consent for that exact model and
 *                                        the size the owner was shown; NDJSON progress
 *   POST   /tai/tts/delete               {model}
 *   GET    /tai/tts/voices               presets (CustomVoice) and the owner's saved voices
 *   POST   /tai/tts/voices               {name, origin, refText, audioBase64}   save a clip with its exact transcript
 *   POST   /tai/tts/voices/rename        {id, name}       POST /tai/tts/voices/delete {id, activeVoiceId}
 *   POST   /tai/tts/design               {instruct, text} → one WAV (VoiceDesign), for Play and Save as voice
 *   POST   /tai/tts/preview              {voiceId, text}  → one WAV (any voice)
 *
 * The worker is a sibling process (scripts/locai-tts-worker.py) in its own interpreter, managed like the Qwen worker.
 * Speech for a conversation does not come through here: the speech command `speakGenerated` (locai-tai-services.mjs)
 * synthesizes with `synthesize()` and hands the audio to LocAI Voice, the one playback owner.
 *
 * LOCAI_TTS_FIXTURE=1 replaces the worker with a deterministic twin (tones of the right length, simulated latency,
 * failures and missing models; LOCAI_TTS_FIXTURE_BEHAVE): the cloud environment cannot run MLX. Every answer says fixture.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { freemem } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { resolvePath } from './locai-local-services.mjs';
import { createTtsRuntime } from './locai-tts-runtime.mjs';
import ttsModels from './tts-models.json' with { type: 'json' };
import { discoverTtsCache, mergeTtsModelFacts } from './locai-tts-cache.mjs';
import { createVoiceStore, voicesDirFor } from './tai-store/voices.mjs';

const safeDiagnostic=e=>String(e?.message??e).replaceAll(process.env.HOME??'\0','~').replace(/https?:\/\/\S+/g,'[url]').replace(/(?:hf_[a-z0-9]+|bearer\s+\S+|(?:token|password|secret)\s*[=:]\s*\S+)/gi,'[redacted]').replace(/[\x00-\x1f\x7f]/g,' ').slice(0,500);

export const TTS_PROTOCOL = 'locai-tts/1';
export const MLX_AUDIO_VERSION = '0.5.9';
export const TTS_MAX_TEXT = 400;
export const TTS_SAMPLE_RATE = 24000;
/** The Qwen3-TTS models LocAI knows (mlx-community conversions; exact repo names VERIFY on the owner's Mac). */
export const TTS_MODELS = Object.freeze(ttsModels);
export const ROLE_COPY = Object.freeze({ base: 'Clones a saved voice from its clip and exact words (TAI’s own voice)', design: 'Designs a new voice from a description', custom: 'Preset voices, with style instructions' });
/** Presets and descriptions verified from the official CustomVoice card; metadata only, no weights. */
export const PRESET_VOICES = Object.freeze([
  {
    "name": "Vivian",
    "description": "Bright, slightly edgy young female voice. Chinese"
  },
  {
    "name": "Serena",
    "description": "Warm, gentle young female voice. Chinese"
  },
  {
    "name": "Uncle_Fu",
    "description": "Seasoned male voice with a low, mellow timbre. Chinese"
  },
  {
    "name": "Dylan",
    "description": "Youthful Beijing male voice with a clear, natural timbre. Chinese (Beijing Dialect)"
  },
  {
    "name": "Eric",
    "description": "Lively Chengdu male voice with a slightly husky brightness. Chinese (Sichuan Dialect)"
  },
  {
    "name": "Ryan",
    "description": "Dynamic male voice with strong rhythmic drive. English"
  },
  {
    "name": "Aiden",
    "description": "Sunny American male voice with a clear midrange. English"
  },
  {
    "name": "Ono_Anna",
    "description": "Playful Japanese female voice with a light, nimble timbre. Japanese"
  },
  {
    "name": "Sohee",
    "description": "Warm Korean female voice with rich emotion. Korean"
  }
]);
export const PRESET_SOURCE = 'https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice (retrieved 2026-10-28 UTC)';
export const DEFAULT_IDLE_UNLOAD_MS = 10 * 60_000;
/** Gate S round 3: how long a cancelled job's stream is still read for the worker's cancelled metrics. */
export const CANCEL_DRAIN_MS = 5000;
/** Stage 2 checkpoint V (TTS-SCHED-01): after a drain gives up, how long the queue waits for the worker to report idle
 *  before the next sentence is dispatched; and how long a dispatch that met a busy worker waits for it, once. */
export const WORKER_IDLE_WAIT_MS = 10_000;
export const BUSY_RETRY_WAIT_MS = 4000;

/* ── the fixture twin (tests and the cloud environment) ─────────────────────────────────────────────────────────── */
const FIXTURE_SIZES = { 'base-1.7b-8bit': 3_100_000_000, 'base-1.7b-4bit': 1_900_000_000, 'base-0.6b-8bit': 1_000_000_000, 'design-1.7b-8bit': 2_400_000_000, 'custom-1.7b-4bit': 1_630_000_000, 'custom-1.7b-8bit': 2_400_000_000, 'custom-0.6b-8bit': 1_000_000_000 };
export function createFixtureTtsBackend({ behave = new Set(), now = () => Date.now() } = {}) {
  const downloaded = new Set(behave.has('all-downloaded') ? TTS_MODELS.map(m => m.id) : behave.has('base-downloaded') ? ['base-1.7b-8bit'] : []);
  let loaded = null, busy = false;
  // Checkpoint V (tests): `[slowtts]` in a sentence makes that one sentence slow, so a reply can be heard and then miss.
  const firstMsFor = (text) => behave.has('slow-first-audio') || String(text).includes('[slowtts]') ? 2500 : 40;
  return {
    fixture: true,
    async health() { return behave.has('not-installed') ? { state: 'failed', error: { code: 'runtime', message: 'mlx-audio is not installed in the configured interpreter (fixture).' } } : { state: 'ready', protocol: TTS_PROTOCOL, runtime: { name: 'mlx-audio', version: MLX_AUDIO_VERSION, fixture: true }, loaded, busy, rssPeakMb: 812 }; },
    async models() { return TTS_MODELS.map(m => ({ repo: m.repo, downloaded: downloaded.has(m.id), bytes: FIXTURE_SIZES[m.id], sizeSource: downloaded.has(m.id) ? 'disk' : 'hub', fixture: true })); },
    async download(model, onProgress, signal) {
      const total = FIXTURE_SIZES[model.id];
      for (let i = 1; i <= 4; i++) { if (signal?.aborted) throw new Error('cancelled'); await new Promise(r => setTimeout(r, 15)); onProgress({ bytes: Math.round(total * i / 4), total }); }
      if (behave.has('download-fails')) throw new Error('The download was interrupted (fixture).');
      downloaded.add(model.id); return { bytes: total };
    },
    async remove(model) { if (loaded === model.repo && busy) throw Object.assign(new Error('That model is speaking right now.'), { code: 'busy' }); downloaded.delete(model.id); if (loaded === model.repo) loaded = null; return { deleted: true }; },
    async unload() { if (busy) throw Object.assign(new Error('Not while speaking.'), { code: 'busy' }); loaded = null; },
    /** Tones (or silence) of the right length: 0.32 s per word, in 0.4 s chunks; deterministic. */
    async synthesize(req, onChunk, signal) {
      const model = TTS_MODELS.find(m => m.repo === req.repo);
      if (!model || !downloaded.has(model.id)) throw Object.assign(new Error('That voice model is not downloaded yet.'), { code: 'not-downloaded' });
      if (busy) throw Object.assign(new Error('One generation at a time.'), { code: 'busy' });
      busy = true;
      try {
        // v6.8.6.3: `slow-load` = a model that takes 2.5 s to load the first time (the lazy-load case); later sentences are fast.
        // Like the real worker, the model counts as loaded only once its load has finished.
        const t0 = now(), loadMs = loaded === req.repo ? 0 : behave.has('slow-load') ? 2500 : 30;
        if (loadMs) { loaded = null; await new Promise(r => setTimeout(r, loadMs)); }
        loaded = req.repo;
        // Abortable, like the worker's per-codec-step cancel (checkpoint V): a cancelled slow sentence stops at once.
        await new Promise(r => { const t = setTimeout(r, firstMsFor(req.text)); signal?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
        if (behave.has('fail')) throw Object.assign(new Error('Synthesis failed (fixture).'), { code: 'synthesis' });
        const words = req.text.split(/\s+/).filter(Boolean).length, total = Math.max(1, Math.round(words * 0.32 * TTS_SAMPLE_RATE)), chunk = Math.round(0.4 * TTS_SAMPLE_RATE);
        let sent = 0, seq = 0, first = null;
        while (sent < total) {
          if (signal?.aborted) break;
          if (behave.has('fail-mid') && seq === 1) throw Object.assign(new Error('Synthesis stopped mid-sentence (fixture).'), { code: 'synthesis' });
          const n = Math.min(chunk, total - sent), pcm = Buffer.alloc(n * 2);
          for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.sin((sent + i) * 2 * Math.PI * 220 / TTS_SAMPLE_RATE) * 3000), i * 2);
          if (first == null) first = now() - t0 - loadMs;
          onChunk({ seq: ++seq, sampleRate: TTS_SAMPLE_RATE, pcm16: pcm.toString('base64'), samples: n });
          sent += n;
          await new Promise(r => setTimeout(r, 5));
        }
        const genMs = now() - t0 - loadMs, audioSec = sent / TTS_SAMPLE_RATE;
        return { loadMs, ttfaMs: first, genMs, audioSec, rtf: audioSec ? (genMs / 1000) / audioSec : null, totalMs: now() - t0, peakMemoryGb: 3.4, samples: sent, fixture: true, ...(signal?.aborted ? { cancelled: true } : {}) };
      } finally { busy = false; }
    },
    shutdown() {},
  };
}

/* ── the real worker (scripts/locai-tts-worker.py) ─────────────────────────────────────────────────────────────── */
function createWorkerBackend({ selfRoot, python, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now(), loadTimeoutMs = 30_000, envValueForWorker = process.env }) {
  let child = null, token = '', port = null, lastError = null, starting = null;
  const call = async (path, body, { signal, timeoutMs = 600_000 } = {}) => {
    if (!port) throw new Error('The voice worker is not running.');
    const bounded = AbortSignal.timeout(timeoutMs);
    return await fetchImpl(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ? AbortSignal.any([signal, bounded]) : bounded });
  };
  async function ensure() {
    if (child && port) return;
    if (starting) return starting;
    starting = (async () => {
      if (!existsSync(python)) { lastError = { code: 'not-installed', message: `No interpreter at ${python}. Open Voice Studio and choose Set up voice engine. Existing model weights are preserved.` }; throw new Error(lastError.message); }
      token = randomBytes(24).toString('hex'); port = null; lastError = null;
      child = spawnImpl(python, [join(selfRoot, 'scripts/locai-tts-worker.py')], { cwd: selfRoot, stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...Object.fromEntries(['HF_HOME','HF_HUB_CACHE','HUGGINGFACE_HUB_CACHE','XDG_CACHE_HOME','HTTP_PROXY','HTTPS_PROXY','SSL_CERT_FILE','REQUESTS_CA_BUNDLE'].filter(k => envValueForWorker[k]).map(k => [k, envValueForWorker[k]])), PATH: process.env.PATH, HOME: process.env.HOME, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: '0', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONUNBUFFERED: '1' } });
      const mine = child;
      mine.stderr?.resume(); mine.on('error', () => { if (child === mine) { child = null; port = null; lastError = { code: 'spawn', message: 'The voice worker could not start.' }; } });
      const lines = createInterface({ input: mine.stdout });
      lines.on('line', line => { try { const j = JSON.parse(line); if (j.protocol === TTS_PROTOCOL && Number.isInteger(j.port)) port = j.port; } catch { /* library output */ } });
      mine.on('exit', () => { lines.close(); if (child === mine) { child = null; port = null; } });
      const end = now() + loadTimeoutMs;
      while (!port && child === mine && now() < end) await new Promise(r => setTimeout(r, 50));
      if (!port) throw new Error(lastError?.message ?? 'The voice worker did not start in time.');
    })().finally(() => { starting = null; });
    return starting;
  }
  /** Poll /health until the worker runs nothing (bounded). */
  async function waitIdle(maxMs, abortSignal) {
    const t0 = now();
    for (;;) {
      const h = await call('/health', undefined, { timeoutMs: 1000 }).then(r => r.json()).catch(() => null);
      if (h && h.busy === false) return { idle: true, waitedMs: now() - t0 };
      if (!port || now() - t0 >= maxMs || abortSignal?.aborted) return { idle: false, waitedMs: now() - t0 };
      await new Promise(r => setTimeout(r, 100));
    }
  }
  const json = async (r) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(b.error?.message ?? `Voice worker HTTP ${r.status}`), { code: b.error?.code }); return b; };
  async function ndjson(r, on) {
    if (!r.ok || !r.body) { await json(r); return; }
    const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
    for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) on(JSON.parse(l)); } }
  }
  return {
    fixture: false,
    async health() { try { await ensure(); return await json(await call('/health')); } catch (e) { return { state: 'failed', error: lastError ?? { code: 'worker', message: String(e.message ?? e) } }; } },
    async models() { await ensure(); return (await json(await call('/models', { repos: TTS_MODELS.map(m => m.repo) }, { timeoutMs: 30_000 }))).models; },
    async download(model, onProgress, signal) {
      await ensure(); let done = null, err = null;
      await ndjson(await call('/download', { repo: model.repo }, { signal, timeoutMs: 6 * 3600_000 }), p => { if (p.type === 'progress') onProgress(p); if (p.type === 'done') done = p; if (p.type === 'error') err = p.message; });
      if (err || !done) throw new Error(err ?? 'The download did not finish.');
      return { bytes: done.bytes };
    },
    async remove(model) { await ensure(); return json(await call('/delete', { repo: model.repo })); },
    async unload() { if (port) await json(await call('/unload', {})); },
    async synthesize(req, onChunk, signal) {
      await ensure(); let metrics = null, err = null, samples = 0, completed = false;
      /* Gate S round 3 (VOICE-01): a cancel asks the worker to stop and then keeps reading its stream (up to
         CANCEL_DRAIN_MS) for the worker's own cancelled metrics, so a cancelled job keeps its load / first-audio timings and
         the worker is idle before the next queued sentence is sent (an aborted fetch used to drop both).
         Stage 2 checkpoint V (TTS-SCHED-01, owner Mac: tts-8 took ~6.5 s to stop, so tts-9/tts-10 were sent while it still
         ran and failed "busy: One generation at a time"): the cancel names its job; when the drain gives up, this call
         does not return (the queue does not move) until the worker reports idle, bounded by WORKER_IDLE_WAIT_MS; and a
         dispatch that still meets a busy worker waits for idle once (BUSY_RETRY_WAIT_MS) instead of failing at once. */
      const local = new AbortController(), jobId = typeof req.jobId === 'string' ? req.jobId : undefined;
      let drain = null, cancelAt = null, gaveUp = false;
      const cancel = () => { cancelAt = now(); void call('/cancel', jobId ? { jobId } : {}).catch(() => undefined); drain = setTimeout(() => { gaveUp = true; local.abort(); }, CANCEL_DRAIN_MS); drain.unref?.(); };
      if (signal?.aborted) throw Object.assign(new Error('Cancelled before it started.'), { code: 'cancelled' });
      signal?.addEventListener('abort', cancel, { once: true });
      const sched = {};
      try {
        try {
          let r = await call('/synthesize', req, { signal: local.signal });
          if (r.status === 409) {
            const b = await r.json().catch(() => ({}));
            if (b.error?.code !== 'busy') throw Object.assign(new Error(b.error?.message ?? 'Voice worker HTTP 409'), { code: b.error?.code });
            const w = await waitIdle(BUSY_RETRY_WAIT_MS, local.signal);
            Object.assign(sched, { busyAtDispatch: true, busyWaitMs: w.waitedMs });
            if (!w.idle) throw Object.assign(new Error('The voice worker is still finishing another sentence.'), { code: 'busy', sched });
            r = await call('/synthesize', req, { signal: local.signal });
          }
          await ndjson(r, p => { if (p.type === 'audio') { const count = Buffer.byteLength(p.pcm16, 'base64') / 2; samples += count; if (!signal?.aborted) onChunk({ seq: p.seq, sampleRate: p.sampleRate, pcm16: p.pcm16, samples: count }); } if (p.type === 'metrics') metrics = p; if (p.type === 'completed') completed = true; if (p.type === 'error') err = p; });
        } catch (e) { if (!signal?.aborted) throw Object.assign(e, Object.keys(sched).length ? { sched: { ...sched, ...e.sched } } : {}); }
        if (signal?.aborted) {
          if (cancelAt != null) sched.drainMs = now() - cancelAt;
          if (gaveUp) { const w = await waitIdle(WORKER_IDLE_WAIT_MS); Object.assign(sched, { drainGaveUp: true, idleWaitMs: w.waitedMs, workerIdle: w.idle }); }
          throw Object.assign(new Error('Cancelled.'), { code: 'cancelled', sched, ...(metrics ? { metrics: { ...metrics, cancelled: true } } : {}) });
        }
        if (err) throw Object.assign(new Error(err.message), { code: err.code });
        if (!metrics) throw Object.assign(new Error('The voice stream ended without completion metrics.'), { code: 'synthesis' });
        if (!completed || !samples) throw Object.assign(new Error('The voice stream did not complete with generated audio.'), { code: 'no-audio' });
        return Object.keys(sched).length ? { ...metrics, sched } : metrics;
      } finally { clearTimeout(drain); signal?.removeEventListener('abort', cancel); }
    },
    shutdown() { if (port) void call('/shutdown', {}, { timeoutMs: 1000 }).catch(() => undefined); setTimeout(() => { try { child?.kill('SIGTERM'); } catch { /* gone */ } }, 1500).unref?.(); },
  };
}

/** A minimal PCM16 mono WAV (for Play / Save as voice / previews). */
export function wavFromPcm16(pcm, sampleRate = TTS_SAMPLE_RATE) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(sampleRate, 24); h.writeUInt32LE(sampleRate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export function createTtsService({ selfRoot, envValue, now = () => Date.now(), spawnImpl, fetchImpl, voicesDir, playPreview, concurrency = () => ({}) }) {
  const fixture = envValue('LOCAI_TTS_FIXTURE') === '1';
  const behave = new Set(String(envValue('LOCAI_TTS_FIXTURE_BEHAVE') ?? '').split(',').map(s => s.trim()).filter(Boolean));
  let python = resolvePath(envValue('LOCAI_TTS_PYTHON') || '~/locai-tts/.venv/bin/python', selfRoot);
  let backend = fixture ? createFixtureTtsBackend({ behave, now }) : createWorkerBackend({ selfRoot, python, spawnImpl, fetchImpl, now, envValueForWorker: Object.fromEntries(['HF_HOME','HF_HUB_CACHE','HUGGINGFACE_HUB_CACHE','XDG_CACHE_HOME','HTTP_PROXY','HTTPS_PROXY','SSL_CERT_FILE','REQUESTS_CA_BUNDLE'].map(k => [k, envValue(k) ?? process.env[k]])) });
  const runtimeSetup = createTtsRuntime({envValue,selfRoot});
  let runtimeVerified = false, discovery = null, checkedAt = 0;
  async function discoverRuntime(force=false) {
    if(fixture)return;
    if(discovery)return discovery;
    if(!force&&now()-checkedAt<30000)return;
    discovery=(async()=>{const found=await runtimeSetup.discover();runtimeVerified=!!found;if(found&&(found!==python||force)){backend.shutdown();python=found;backend=createWorkerBackend({selfRoot,python,spawnImpl,fetchImpl,now,envValueForWorker:Object.fromEntries(['HF_HOME','HF_HUB_CACHE','HUGGINGFACE_HUB_CACHE','XDG_CACHE_HOME'].map(k=>[k,envValue(k)??process.env[k]]))});}checkedAt=now();})().finally(()=>{discovery=null;});return discovery;
  }
  const voices = createVoiceStore({ dir: voicesDir ?? voicesDirFor(selfRoot), now });
  const idleUnloadMs = Number(envValue('LOCAI_TTS_IDLE_UNLOAD_MS')) > 0 ? Number(envValue('LOCAI_TTS_IDLE_UNLOAD_MS')) : DEFAULT_IDLE_UNLOAD_MS;
  const metrics = [], fallbacks = [], downloads = new Map();
  let configuredIdleMs = idleUnloadMs;
  const setIdleMinutes = n => { if (Number.isInteger(n) && n >= 1 && n <= 120) configuredIdleMs = n * 60000; };
  let idleTimer = null, active = 0, factsCache = null;
  const lastVerified = new Map();

  const ring = (list, item, n = 20) => { list.unshift(item); list.length = Math.min(list.length, n); };
  function armIdle() { clearTimeout(idleTimer); idleTimer = setTimeout(() => { if (active === 0) void backend.unload().catch(() => undefined); }, configuredIdleMs); idleTimer.unref?.(); }

  async function modelFacts(force = false) {
    if (!force && factsCache && now() - factsCache.at < 30_000) return factsCache.list;
    // Runtime discovery cannot take the independent on-disk catalog down with it.
    let workerError=null;
    try { await discoverRuntime(); } catch(e) { workerError={code:'runtime-discovery',message:safeDiagnostic(e)}; }
    const cached = fixture ? [] : discoverTtsCache(TTS_MODELS.map(m => m.repo), k => envValue(k) ?? process.env[k]);
    let worker=[];
    if(fixture||existsSync(python))try { worker=await backend.models(); } catch(e) { workerError={code:e.code??'worker-discovery',message:safeDiagnostic(e)}; }
    const facts=TTS_MODELS.map(m=>{
      const n=cached.find(f=>f.repo===m.repo),w=worker.find(f=>f.repo===m.repo)??(fixture?null:{repo:m.repo,downloaded:null,...(workerError?{error:workerError}:{})});
      const f=mergeTtsModelFacts(m.repo,n,w,lastVerified.get(m.repo));
      if(f.downloaded===true&&!f.stale)lastVerified.set(m.repo,{downloaded:true,bytes:f.bytes,snapshot:f.snapshot,sizeSource:f.sizeSource});
      if(f.downloaded===false)lastVerified.delete(m.repo);
      return f;
    });

    const list = TTS_MODELS.map(m => { const f = facts.find(x => x.repo === m.repo) ?? {}; return { ...m, roleCopy: ROLE_COPY[m.role], downloaded: f.downloaded === true ? true : f.downloaded === false ? false : null, discovery: f.discovery ?? (typeof f.downloaded === 'boolean' ? 'verified' : 'unavailable'), bytes: typeof f.bytes === 'number' ? f.bytes : null, sizeSource: f.sizeSource ?? 'unknown', ...(f.offered ? { offered: f.offered } : {}), ...(f.license ? { license: f.license } : {}),
      weightsPresent: f.weightsPresent ?? null, snapshotResolvable: f.snapshotResolvable ?? null, snapshot: f.snapshot ?? null, cacheError: f.cacheError ?? null, workerError: f.workerError ?? null, sources:f.sources, stale:f.stale,
      lastMetrics: metrics.find(x => x.repo === m.repo) ?? null, downloading: downloads.get(m.id) ?? null, ...(backend.fixture ? { fixture: true } : {}) }; });
    factsCache = { at: now(), list };
    return list;
  }
  const modelFor = async (role) => {
    const choices = (await modelFacts()).filter(m => m.role === role);
    const byPreference = (a,b) => Number(!!b.preferred)-Number(!!a.preferred);
    // Unknown discovery never blocks an attempt: the worker's own resolver and loader are the authority, and its typed
    // error (cache-resolution with the exact rule, not-downloaded, model-load) is what the owner sees. Only a model
    // confirmed absent is skipped.
    return choices.filter(m => m.downloaded === true).sort(byPreference)[0] ?? choices.filter(m => m.downloaded === null).sort(byPreference)[0] ?? null;
  };

  /** Which model, mode and reference a voice id needs ("qwen:preset:Ryan", "qwen:voice:v-…"). */
  async function plan(voiceId, text, extra = {}) {
    if (typeof text !== 'string' || !text.trim()) return { error: 'Nothing to say.', code: 'text' };
    if (text.length > TTS_MAX_TEXT) return { error: `One sentence at a time (at most ${TTS_MAX_TEXT} characters).`, code: 'text-too-long' };
    if (extra.design) { const m = await modelFor('design'); return m ? { req: { mode: 'design', repo: m.repo, text, instruct: extra.design } } : { error: 'Download the VoiceDesign model first.', code: 'not-downloaded' }; }
    const preset = /^qwen:preset:([A-Za-z_]{1,40})$/.exec(String(voiceId ?? '')), saved = /^qwen:voice:(v-[0-9a-f]{12})$/.exec(String(voiceId ?? ''));
    if (preset) { const m = await modelFor('custom'); return m ? { req: { mode: 'preset', repo: m.repo, text, speaker: preset[1] } } : { error: 'Download the CustomVoice model to use presets.', code: 'not-downloaded' }; }
    if (saved) {
      const v = voices.get(saved[1]); if (!v) return { error: 'That saved voice no longer exists.', code: 'no-voice' };
      const m = await modelFor('base'); return m ? { req: { mode: 'clone', repo: m.repo, text, refAudioPath: voices.clipPath(v.id), refText: v.refText } } : { error: 'Download the Base model to speak in your saved voices.', code: 'not-downloaded' };
    }
    return { error: 'Not a Qwen3-TTS voice.', code: 'voice' };
  }
  /** One sentence. Calls onChunk for each PCM chunk; resolves the metrics. Records them; arms the idle unload. */
  /* The worker runs one generation at a time: sentences queue here (the next sentence of a reply is generated while the
     current one plays, so only the first sentence's time to first audio is exposed). */
  /* v6.8.6.3 Gate S round 3 (VOICE-01) — a bounded receipt for EVERY synthesis job, kept from the moment it is queued,
     so a job that is held, cancelled or fails still explains itself (round 2: only completed jobs kept metrics, and the
     two held sentences on the owner's Mac left none). Times are ms; no text, audio or paths: the voice is "saved" or the
     preset's name. `info.receipt` is set synchronously so the speech path can add its deadline, hold and playback facts. */
  const receipts = [];
  let receiptSeq = 0;
  const voiceLabel = (id) => /^qwen:preset:/.test(String(id)) ? String(id).slice(5) : /^qwen:voice:/.test(String(id)) ? 'saved' : 'design';
  let queue = Promise.resolve();
  /* Stage 2 checkpoint V (TTS-SCHED-01): `draining` counts running jobs that were cancelled and have not yet let the queue
     move (the worker is still stopping them). A warm-up still WAITING in the queue yields to speech: the live sentence
     loads the same model itself, so a queued "Hello." only delays it. A warm-up already running is left to finish. */
  let draining = 0;
  const queuedWarms = new Set();   // { info, ac }: info.receipt appears once the warm-up's plan resolved
  const queueState = () => ({ active, draining, queuedWarms: queuedWarms.size });
  async function synthesize({ voiceId, text, design }, onChunk, signal, info = {}) {
    if (coldPreparing || (coldQualificationUntil > now() && !['live', 'prefetch'].includes(info.purpose))) throw Object.assign(new Error('Cold-start qualification is preparing the next live sentence.'), { code: 'busy' });
    const p = await plan(voiceId, text, { design });
    if (coldPreparing || (coldQualificationUntil > now() && !['live', 'prefetch'].includes(info.purpose))) throw Object.assign(new Error('Cold-start qualification is preparing the next live sentence.'), { code: 'busy' });
    if (info.purpose === 'live') coldQualificationUntil = 0;
    if (p.error) throw Object.assign(new Error(p.error), { code: p.code });
    const c = (() => { try { return concurrency() ?? {}; } catch { return {}; } })();
    const rec = { id: `tts-${++receiptSeq}`, enqueuedAt: now(), purpose: info.purpose ?? 'other', voice: voiceLabel(voiceId), repo: p.req.repo, mode: p.req.mode, chars: text.length,
      ...(info.utteranceId ? { utteranceId: String(info.utteranceId).slice(0, 80) } : {}), ...(info.replyId ? { replyId: String(info.replyId).slice(0, 80) } : {}),
      jobsAhead: active, qwenChatActive: typeof c.qwenChatActive === 'boolean' ? c.qwenChatActive : null, freeMemoryMb: Math.round(freemem() / 1048576), outcome: 'queued' };
    info.receipt = rec; ring(receipts, rec);
    if (rec.purpose === 'live' || rec.purpose === 'prefetch') for (const w of [...queuedWarms]) if (w.info.receipt?.outcome === 'queued') { w.ac.abort('yield-to-speech'); queuedWarms.delete(w); }
    active++; clearTimeout(idleTimer);
    const turn = queue.then(async () => {
      if (signal?.aborted) { rec.outcome = 'abandoned'; rec.cancelReason = String(signal.reason?.message ?? signal.reason ?? 'cancelled').slice(0, 80); rec.cancelledAt = now() - rec.enqueuedAt; throw Object.assign(new Error('Cancelled before it started.'), { code: 'cancelled' }); }
      rec.dispatchedAt = now(); rec.queueWaitMs = rec.dispatchedAt - rec.enqueuedAt; rec.outcome = 'running';
      const c2 = (() => { try { return concurrency() ?? {}; } catch { return {}; } })();
      if (typeof c2.qwenChatActive === 'boolean') rec.qwenChatActiveAtStart = c2.qwenChatActive;
      let counted = false;
      const onAbort = () => { rec.cancelledAt = now() - rec.enqueuedAt; rec.cancelReason = String(signal.reason?.message ?? signal.reason ?? 'cancelled').slice(0, 80); if (!counted) { counted = true; draining++; } };
      signal?.addEventListener('abort', onAbort, { once: true });
      let chunks = 0;
      try {
        const m = await backend.synthesize({ ...p.req, jobId: rec.id }, ch => { if (!chunks) rec.firstChunkMs = now() - rec.dispatchedAt; chunks++; rec.chunks = chunks; onChunk(ch); }, signal);
        const done = { at: now(), repo: p.req.repo, mode: p.req.mode, chars: text.length, ...m };
        ring(metrics, done);
        const cancelled = !!m.cancelled || !!signal?.aborted;
        Object.assign(rec, workerFacts(m), m.sched ? schedFacts(m.sched) : {}, { outcome: cancelled ? 'cancelled' : 'completed', doneMs: now() - rec.enqueuedAt });
        if (!cancelled && chunks) verified.set(String(voiceId), { at: now(), repo: p.req.repo, ttfaMs: m.ttfaMs ?? null, loadMs: m.loadMs ?? null, firstChunkMs: rec.firstChunkMs ?? null });
        return done;
      } catch (e) {
        const partial = e?.metrics ? workerFacts(e.metrics) : {};
        Object.assign(rec, partial, e?.sched ? schedFacts(e.sched) : {}, { outcome: signal?.aborted || e?.code === 'cancelled' ? 'cancelled' : 'failed', code: String(e?.code ?? 'synthesis').slice(0, 40), error: safeDiagnostic(e).slice(0, 160), doneMs: now() - rec.enqueuedAt });
        if (e?.metrics) ring(metrics, { at: now(), repo: p.req.repo, mode: p.req.mode, chars: text.length, ...e.metrics, cancelled: true });
        throw e;
      } finally { signal?.removeEventListener('abort', onAbort); if (counted) draining--; }
    });
    queue = turn.catch(() => undefined);
    try { return await turn; } finally { active--; armIdle(); }
  }
  /** How the queue met the worker: a busy dispatch and its wait, a cancel's time to stop, a drain that gave up. */
  const schedFacts = (x) => ({ ...(x.busyAtDispatch ? { busyAtDispatch: true, busyWaitMs: x.busyWaitMs ?? null } : {}), ...(x.drainMs != null ? { drainMs: x.drainMs } : {}),
    ...(x.drainGaveUp ? { drainGaveUp: true, idleWaitMs: x.idleWaitMs ?? null, workerIdleAfterDrain: x.workerIdle === true } : {}) });
  const workerFacts = (m) => ({ ...(m.cancelGranularity ? { cancelGranularity: m.cancelGranularity } : {}), ...(typeof m.cancelToStopMs === 'number' ? { workerCancelToStopMs: Math.round(m.cancelToStopMs) } : {}), loadMs: m.loadMs ?? null, ttfaMs: m.ttfaMs ?? null, genMs: m.genMs ?? null, audioSec: m.audioSec ?? null, rtf: m.rtf ?? null, workerTotalMs: m.totalMs ?? null, peakMemoryGb: m.peakMemoryGb ?? null, workerRssMb: m.rssMb ?? null, ...(m.cancelled ? { workerCancelled: true } : {}) });
  /** The last receipts, newest first (TAI Diagnostics, the smoke panel). */
  const synthesisReceipts = (n = 10) => receipts.slice(0, n).map(r => ({ ...r }));
  async function wavFor(args) {
    const chunks = []; let rate = TTS_SAMPLE_RATE;
    const m = await synthesize(args, c => { rate = c.sampleRate; chunks.push(Buffer.from(c.pcm16, 'base64')); }, undefined, { purpose: 'preview' });
    return { wav: wavFromPcm16(Buffer.concat(chunks), rate), metrics: m };
  }
  const noteFallback = (f) => ring(fallbacks, { at: now(), ...f });

  /* ── v6.8.6.3 Gate A (§3.2/§3.2b) — warm start and readiness for TAI's chosen voice ─────────────────────────────────
     warm(voiceId) loads the voice's model and synthesizes one short phrase (discarded) through the same serial queue, so
     the first real sentence does not pay the model load.
     Gate S round 3 (VOICE-01): "ready" means a REAL synthesis in this voice succeeded recently, with its time to first
     audio within the live bound; weights in memory are not enough (round 2: readiness said ready, and the reply was
     held). readiness(voiceId, boundMs):
       ready        model loaded, and this voice synthesized within the idle window with first audio ≤ boundMs
       slow         model loaded, last synthesis in this voice took longer than boundMs to first audio
       loaded       model loaded, no recent successful synthesis in this voice (warm() synthesizes one)
       warming      a warm-up is running · cold: not loaded (a reply waits for it) · unavailable: the exact reason
     The evidence (when, how fast, which model) travels with the answer; it never promises the next sentence's deadline. */
  let coldQualificationUntil = 0, coldPreparing = false;
  const warming = new Map();   // voiceId → { promise, startedAt }
  const warmed = new Map();    // voiceId → { at, ms, repo } (last successful warm)
  const warmErrors = new Map();
  const verified = new Map();  // voiceId → last successful synthesis { at, repo, ttfaMs, loadMs, firstChunkMs }
  const DEFAULT_BOUND_MS = 3000;
  const evidence = (id, repo, boundMs) => {
    const v = verified.get(id);
    if (!v || v.repo !== repo || now() - v.at > configuredIdleMs) return null;
    return { verifiedAt: v.at, ageMs: now() - v.at, ttfaMs: v.ttfaMs, loadMs: v.loadMs, boundMs, withinBound: v.ttfaMs != null && v.ttfaMs <= boundMs };
  };
  async function warm(voiceId) {
    const id = String(voiceId ?? '');
    if (coldPreparing || coldQualificationUntil > now()) return { ok: true, suppressed: 'cold-qualification' };
    if (warming.has(id)) return warming.get(id).promise;
    const startedAt = now();
    const promise = (async () => {
      const p = await plan(id, 'Hello.');
      if (p.error) throw Object.assign(new Error(p.error), { code: p.code });
      const h = await backend.health().catch(() => null);
      if (h?.loaded === p.req.repo && evidence(id, p.req.repo, DEFAULT_BOUND_MS)) { warmed.set(id, { at: now(), ms: 0, repo: p.req.repo, loadMs: 0 }); return { ok: true, already: true, ms: 0 }; }   // loaded AND recently heard in this voice
      const ac = new AbortController(), info = { purpose: 'warm' };
      const pending = synthesize({ voiceId: id, text: 'Hello.' }, () => {}, ac.signal, info);
      const entry = { info, ac };
      queuedWarms.add(entry);
      let m;
      try { m = await pending; } catch (e) { if (ac.signal.aborted) return { ok: false, yielded: true, ms: now() - startedAt }; throw e; } finally { queuedWarms.delete(entry); }
      warmed.set(id, { at: now(), ms: now() - startedAt, repo: p.req.repo, loadMs: m.loadMs ?? null });
      warmErrors.delete(id);
      return { ok: true, ms: now() - startedAt, loadMs: m.loadMs ?? null };
    })().catch(e => { if (e.code === 'busy' && (coldPreparing || coldQualificationUntil > now())) return { ok: false, suppressed: 'cold-qualification' }; warmErrors.set(id, { at: now(), code: e.code ?? 'tts', message: String(e.message ?? e).slice(0, 200) }); throw e; })
      .finally(() => { warming.delete(id); });
    warming.set(id, { promise, startedAt });
    return promise;
  }
  async function readiness(voiceId, boundMs = DEFAULT_BOUND_MS) {
    const id = String(voiceId ?? ''), bound = Number.isInteger(boundMs) && boundMs >= 200 && boundMs <= 10000 ? boundMs : DEFAULT_BOUND_MS;
    const p = await plan(id, 'Hello.');
    if (p.error) return { voiceId: id, state: 'unavailable', code: p.code, reason: p.error };
    if (warming.has(id)) return { voiceId: id, state: 'warming', since: warming.get(id).startedAt, repo: p.req.repo };
    const h = await backend.health().catch(() => null);
    if (h?.loaded === p.req.repo) {
      const ev = evidence(id, p.req.repo, bound);
      if (!ev) return { voiceId: id, state: 'loaded', repo: p.req.repo, reason: 'The model is loaded, but this voice has not been heard recently. TAI checks it before he speaks.' };
      if (!ev.withinBound) return { voiceId: id, state: 'slow', repo: p.req.repo, evidence: ev, reason: `Its last sentence took ${Math.round(ev.ttfaMs ?? 0)} ms to first audio (limit ${bound} ms).` };
      return { voiceId: id, state: 'ready', repo: p.req.repo, evidence: ev, warmedAt: warmed.get(id)?.at ?? null, warmMs: warmed.get(id)?.ms ?? null };
    }
    const err = warmErrors.get(id);
    return { voiceId: id, state: err ? 'unavailable' : 'cold', repo: p.req.repo, ...(err ? { code: err.code, reason: err.message } : { reason: 'Not loaded yet. TAI loads it before he speaks.' }) };
  }

  async function status() {
    await discoverRuntime();
    const h = await backend.health().catch(e => ({ state: 'failed', error: { message: String(e.message ?? e) } }));
    return { runtime: { name: 'mlx-audio', version: MLX_AUDIO_VERSION, python: fixture ? 'fixture' : python, installed: fixture ? !behave.has('not-installed') : runtimeVerified, setup: runtimeSetup.status() }, worker: h, fixture,
      idleUnloadMs: configuredIdleMs, lastMetrics: metrics[0] ?? null, metrics: metrics.slice(0, 10), receipts: synthesisReceipts(10), fallbacks: fallbacks.slice(0, 10), license: { runtime: 'mlx-audio · MIT', models: 'Qwen3-TTS · Apache-2.0 (see THIRD_PARTY_NOTICES.md)' } };
  }

  async function handle(url, req, json, res, readBody, guard) {
    if (!url.pathname.startsWith('/tai/tts/')) return false;
    const get = req.method === 'GET';
    const g = guard(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const path = url.pathname.slice('/tai/tts/'.length);
    try {
      if (get && path === 'status') { json(200, await status()); return true; }
      if (get && path === 'readiness') { json(200, await readiness(url.searchParams.get('voiceId'), Number(url.searchParams.get('boundMs')) || undefined)); return true; }
      if (get && path === 'models') { json(200, { models: await modelFacts(url.searchParams.get('refresh') === '1') }); return true; }
      if (get && path === 'voices') {
        // Roster definitions and saved records are independent of model readiness.
        const saved=voices.list().map(v => ({ id: `qwen:voice:${v.id}`, voiceId: v.id, name: v.name, origin: v.origin, createdAt: v.createdAt, durationSec: v.durationSec, refText: v.refText }));
        // Do not wait for a worker/import/cache probe to return saved records.
        const models=factsCache?.list??TTS_MODELS.map(m=>({...m,...lastVerified.get(m.repo),downloaded:lastVerified.has(m.repo)?true:null}));
        const availability=role=>{const choices=models.filter(m=>m.role===role);return choices.some(m=>m.downloaded===true)?true:choices.length&&choices.every(m=>m.downloaded===false)?false:null;};
        json(200, { presets: PRESET_VOICES.map(v => ({ id: `qwen:preset:${v.name}`, name: v.name.replace('_', ' '), description: v.description, model: 'custom', downloaded: availability('custom') })), presetSource: PRESET_SOURCE,
          saved, baseReady:availability('base'), discoveryError:models.map(m=>m.cacheError??m.workerError).find(Boolean)??null });
        return true;
      }
      if (req.method !== 'POST') { json(405, { error: 'Use POST for this operation.' }); return true; }
      const { body, error } = await readBody(req, 12 * 1024 * 1024);
      if (error) { json(400, { error: 'Bad or oversized request.' }); return true; }
      if (path === 'setup') {
        // Explicit request-bound consent; errors/progress persist for polling and retry.
        const info=runtimeSetup.status();
        if(body?.consent?.manifestId!==info.manifestId||body?.consent?.destination!==info.destination||body?.consent?.networkBytes!==info.networkBytes){json(403,{error:'Review and approve this voice-engine installation first.'});return true;}
        if(!info.supported||fixture){json(409,{error:'Setup runs only on the owner Apple Silicon Mac.'});return true;}
        void runtimeSetup.install(body.consent).then(async()=>{await discoverRuntime(true);factsCache=null;await backend.health();}).catch(()=>undefined);
        json(202,{accepted:true});return true;
      }
      if (path === 'qualification/end') { coldQualificationUntil = 0; json(200, { ok: true }); return true; }
      if (path === 'qualification/cold') {
        coldQualificationUntil = now() + 120000;
        const p = await plan(body?.voiceId, 'Hello.');
        if (p.error) { coldQualificationUntil = 0; json(409, { error: p.error }); return true; }
        if (active || warming.size || coldPreparing) { json(409, { error: 'Wait for voice synthesis and warm-up to become idle.', code: 'busy' }); return true; }
        coldPreparing = true;
        try {
          await backend.unload();
          const h = await backend.health();
          if (h?.loaded) { json(409, { error: 'The voice worker did not confirm an unloaded model.' }); return true; }
          warmErrors.delete(String(body.voiceId));
          json(200, { ok: true, state: 'cold', at: now(), voiceId: body.voiceId, prewarmSuppressedUntil: coldQualificationUntil }); return true;
        } finally { coldPreparing = false; }
      }
      if (path === 'settings') {
        const min = body?.idleUnloadMin;
        if (!Number.isInteger(min) || min < 1 || min > 120) { json(422, { error: 'Idle unload must be 1–120 minutes.' }); return true; }
        setIdleMinutes(min); if (!active) armIdle(); json(200, { idleUnloadMs: configuredIdleMs }); return true;
      }
      if (path === 'download') {
        const m = TTS_MODELS.find(x => x.id === body?.model);
        if (!m) { json(422, { error: 'Unknown model.' }); return true; }
        // Explicit owner consent for THIS model and the size the owner was shown (or "size unknown").
        if (!body.consent || body.consent.model !== m.id || !('bytes' in body.consent)) { json(403, { error: 'Downloading needs your explicit consent for this model and its size.', code: 'consent-required' }); return true; }
        const existing = (await modelFacts(true)).find(x => x.id === m.id);
        if (existing.downloaded !== false) { json(409, { error: existing.downloaded ? 'Model already present in cache. Repair the runtime; no download started.' : 'Discovery unavailable. Repair discovery before requesting a download.' }); return true; }
        const shown = (await modelFacts()).find(x => x.id === m.id);
        if (body.consent.bytes !== shown.bytes) { json(409, { error: 'Model size changed. Refresh and confirm the size again.', code: 'consent-stale' }); return true; }
        if (downloads.has(m.id)) { json(409, { error: 'Already downloading.' }); return true; }
        res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' });
        const write = (o) => { try { res.write(JSON.stringify(o) + '\n'); } catch { /* client gone */ } };
        downloads.set(m.id, { bytes: 0, total: body.consent.bytes ?? null });
        try { const r = await backend.download(m, p => { downloads.set(m.id, { bytes: p.bytes, total: p.total }); write({ type: 'progress', ...p }); }); factsCache = null; write({ type: 'done', bytes: r.bytes }); }
        catch (e) { write({ type: 'error', message: String(e.message ?? e).slice(0, 240) }); }
        finally { downloads.delete(m.id); res.end(); }
        return true;
      }
      if (path === 'delete') { const m = TTS_MODELS.find(x => x.id === body?.model); if (!m) { json(422, { error: 'Unknown model.' }); return true; } await backend.remove(m); lastVerified.delete(m.repo); factsCache = null; json(200, { ok: true }); return true; }
      if (path === 'voices') {
        const audio = typeof body?.audioBase64 === 'string' ? Buffer.from(body.audioBase64, 'base64') : null;
        const r = voices.save({ name: body?.name, origin: body?.origin, refText: body?.refText, audio });
        json(r.error ? 422 : 200, r.error ? { error: r.error } : { voice: { ...r.voice, id: `qwen:voice:${r.voice.id}`, voiceId: r.voice.id } }); return true;
      }
      if (path === 'voices/rename') { const r = voices.rename(String(body?.id ?? '').replace(/^qwen:voice:/, ''), body?.name); json(r.error ? 422 : 200, r); return true; }
      if (path === 'voices/delete') {
        if (body?.activeVoiceId && body.activeVoiceId === body.id) { json(409, { error: 'This is TAI’s voice right now. Choose another voice first.', code: 'active-voice' }); return true; }
        const r = voices.remove(String(body?.id ?? '').replace(/^qwen:voice:/, '')); json(r.error ? 422 : 200, r); return true;
      }
      if (path === 'warm') {
        // Answers at once; the warm-up runs in the background (readiness reports it).
        const id = String(body?.voiceId ?? '');
        const p = await plan(id, 'Hello.');
        if (p.error) { json(422, { error: p.error, code: p.code }); return true; }
        void warm(id).catch(() => undefined);
        json(202, { ok: true, warming: true }); return true;
      }
      if (path === 'design' || path === 'preview') {
        const r = await wavFor(path === 'design' ? { design: String(body?.instruct ?? '').slice(0, 1024), text: String(body?.text ?? '') } : { voiceId: body?.voiceId, text: String(body?.text ?? '') });
        if (body?.play === true) { if (!playPreview) throw new Error('LocAI Voice preview playback is unavailable.'); await playPreview({ pcm16: r.wav.subarray(44).toString('base64'), sampleRate: TTS_SAMPLE_RATE, text: String(body.text) }); }
        json(200, { audioBase64: r.wav.toString('base64'), sampleRate: TTS_SAMPLE_RATE, metrics: r.metrics, ...(path === 'design' ? { instruct: String(body?.instruct ?? '').slice(0, 1024) } : {}) });
        return true;
      }
      json(404, { error: 'unknown TTS route' }); return true;
    } catch (e) { json(e.code === 'not-downloaded' || e.code === 'busy' ? 409 : 502, { error: String(e.message ?? e).slice(0, 300), code: e.code ?? 'tts' }); return true; }
  }
  return { handle, status, synthesize, synthesisReceipts, queueState, setIdleMinutes, plan, noteFallback, warm, readiness, models: modelFacts, voices, fixture, shutdown: () => { clearTimeout(idleTimer); runtimeSetup.shutdown(); backend.shutdown(); }, idleUnloadMs };
}
