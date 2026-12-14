/**
 * LocAI v6.8.6.4 Gate 6 — TAI's new voice engine: Kyutai Pocket TTS. (Qwen3-TTS, beside it until v6.8.6.6, is removed.)
 *
 *   GET  /tai/pocket/status        manifest facts, worker state, loaded voices, recent receipts and the preload setting
 *   GET  /tai/pocket/voices        the voices the owner's manifest lists: name, source, licence, installed or missing
 *   GET  /tai/pocket/readiness?voiceId=pocket:<id>    the worker's REAL state for that voice (never a promise)
 *   POST /tai/pocket/warm          {voiceId}   load the model and that voice's state now (kept warm)
 *   POST /tai/pocket/settings      {preload: 'start' | 'first-session', idleUnloadMin, keepWarm}
 *                                  keepWarm (v6.8.6.5 close, "Keep TAI ready"): the idle-unload timer is paused while true.
 *   POST /tai/pocket/measure       {voiceId}   the probe kit's numbers (fixed sentence, nothing played)
 *
 * The handshake is the owner's manifest, written by `bash locai-voice-setup.sh install`:
 *   ~/locai-pocket/pocket-voices.json  (LOCAI_POCKET_MANIFEST overrides the path)
 * It names the engine (the Pocket venv's python, or a standalone binary for a later runtime switch), its version, the
 * language and the voice list. LocAI reads it and NEVER downloads, deletes or replaces models or voices (house rule).
 * A missing manifest, interpreter or voice is reported as exactly that.
 *
 * Speech for a conversation comes through the generated-speech path in locai-tai-services.mjs (speakGenerated), the
 * same one Qwen uses: synthesize() streams PCM16 chunks; LocAI Voice plays them; cancel stops generation at the next
 * chunk and the worker stays loaded for the next reply. Every job gets a receipt (engine, voice, first audio, cancel).
 *
 * LOCAI_POCKET_FIXTURE=1 replaces the worker with a deterministic twin (Linux CI cannot run Pocket);
 * LOCAI_POCKET_FIXTURE_BEHAVE: not-installed, no-manifest, manifest-nine (the manifest lists only the first nine voices), slow-load, slow-first, cold-first-gen (the first generation after a load pays initialization unless prepare ran its silent warm-up), no-warmup (the pre-fix behavior: load never generates), fail, fail-mid, missing-voice:<id>.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

export const POCKET_PROTOCOL = 'locai-pocket/1';
export const POCKET_VERSION = '4.0.1';
export const POCKET_LANGUAGE = 'english_2026-10';
export const POCKET_SAMPLE_RATE = 24000;
export const POCKET_MAX_TEXT = 400;
/** Kyutai's 21 English preset voices (v6.8.8 Gate T item 2: the first nine were the v6.8.6.4 pack; the twelve below them
 *  were added so Ty can choose TIA's voice). Sources and licences are the planner's reading of `kyutai/tts-voices`
 *  (2026-11-21); a gender is set only where the source states it. The manifest's `voiceLicensesVerified` still decides
 *  whether the picker says "licence not yet verified".
 *  The roster lives in two places: here, and the manifest written by the owner's setup script (not in this repo). A voice
 *  the manifest does not list is still offered (`listed: false`): pocket-tts serves a preset by its name, and a voice that
 *  does not load says so (`voice-missing`). LocAI never downloads a voice. */
export const POCKET_VOICE_PACK = Object.freeze([
  { id: 'paul', name: 'Paul', gender: 'man', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'charles', name: 'Charles', gender: 'man', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'jean', name: 'Jean', gender: 'man', source: 'EARS', license: 'CC BY-NC 4.0', nonCommercial: true },
  { id: 'michael', name: 'Michael', gender: 'man', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'jane', name: 'Jane', gender: 'woman', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'anna', name: 'Anna', gender: 'woman', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'eve', name: 'Eve', gender: 'woman', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'mary', name: 'Mary', gender: 'woman', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'vera', name: 'Vera', gender: 'woman', source: 'VCTK', license: 'CC BY 4.0' },
  { id: 'alba', name: 'Alba', source: 'alba-mackenna (casual)', license: 'CC BY 4.0' },
  { id: 'azelma', name: 'Azelma', gender: 'woman', source: 'VCTK p303', license: 'CC BY 4.0' },
  { id: 'eponine', name: 'Eponine', gender: 'woman', source: 'VCTK p262', license: 'CC BY 4.0' },
  { id: 'fantine', name: 'Fantine', gender: 'woman', source: 'VCTK p244', license: 'CC BY 4.0' },
  { id: 'george', name: 'George', gender: 'man', source: 'VCTK p315', license: 'CC BY 4.0' },
  { id: 'cosette', name: 'Cosette', source: 'Expresso ex04', license: 'CC BY-NC 4.0', nonCommercial: true },
  { id: 'bill_boerst', name: 'Bill Boerst', source: 'voice-zero', license: 'CC0' },
  { id: 'caro_davy', name: 'Caro Davy', source: 'voice-zero', license: 'CC0' },
  { id: 'peter_yearsley', name: 'Peter Yearsley', source: 'voice-zero', license: 'CC0' },
  { id: 'stuart_bell', name: 'Stuart Bell', source: 'voice-zero', license: 'CC0' },
  { id: 'javert', name: 'Javert', source: 'voice-donations (Butter.wav)', license: 'CC0' },
  { id: 'marius', name: 'Marius', source: 'voice-donations (Selfie.wav)', license: 'CC0' },
]);
/** v6.8.8 Gate T item 2: the pack's voices a manifest does not list, as roster rows. Served by name; never claimed listed. */
export const unlistedPackVoices = (listedIds) => POCKET_VOICE_PACK.filter(p => !listedIds.includes(p.id))
  .map(p => ({ id: p.id, name: p.name, gender: p.gender ?? null, source: p.source ?? null, license: p.license ?? null, nonCommercial: !!p.nonCommercial, prompt: p.id, installed: true, listed: false }));
export const POCKET_CREDIT = 'Voice: Kyutai Pocket TTS (CC BY 4.0).';
export const POCKET_VOICE_ID = /^pocket:[a-z][a-z0-9_-]{0,39}$/;
export const isPocketVoiceId = (id) => typeof id === 'string' && POCKET_VOICE_ID.test(id);
const safe = (e) => String(e?.message ?? e).replaceAll(process.env.HOME ?? '\0', '~').replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 300);
const ring = (arr, v, n = 50) => { arr.unshift(v); if (arr.length > n) arr.length = n; };
const expandHome = (p, home) => (typeof p === 'string' && p.startsWith('~/') ? join(home, p.slice(2)) : p);

/** Read the owner's manifest. Tolerant of field names (the setup script is the owner's), strict about types. */
export function readPocketManifest(path, home = homedir()) {
  if (!existsSync(path)) return { ok: false, code: 'no-manifest', reason: 'Kyutai Pocket TTS is not set up on this Mac yet. Run the voice setup script (bash locai-voice-setup.sh install).' };
  let raw;
  try { raw = JSON.parse(readFileSync(path, 'utf8')); } catch (e) { return { ok: false, code: 'bad-manifest', reason: `The Pocket voice manifest could not be read: ${safe(e)}` }; }
  if (!raw || typeof raw !== 'object') return { ok: false, code: 'bad-manifest', reason: 'The Pocket voice manifest is not an object.' };
  const str = (...ks) => { for (const k of ks) { const v = k.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), raw); if (typeof v === 'string' && v.trim()) return v.trim(); } return null; };
  const runtime = str('runtime') === 'binary' ? 'binary' : 'python';
  const python = expandHome(str('python', 'engine.python', 'enginePath', 'engine.path', 'venvPython'), home);
  const binary = expandHome(str('binary', 'engine.binary'), home);
  const version = str('version', 'engine.version', 'pocketTtsVersion');
  const language = str('language', 'engine.language') ?? POCKET_LANGUAGE;
  const list = Array.isArray(raw.voices) ? raw.voices : [];
  const voices = list.map(v => {
    const o = typeof v === 'string' ? { id: v } : (v && typeof v === 'object' ? v : {});
    const id = String(o.id ?? o.name ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!id) return null;
    const pack = POCKET_VOICE_PACK.find(p => p.id === id);
    const installed = o.installed === false ? false : (typeof o.path === 'string' ? existsSync(expandHome(o.path, home)) : true);
    return { id, name: typeof o.label === 'string' ? o.label : typeof o.displayName === 'string' ? o.displayName : pack?.name ?? id.charAt(0).toUpperCase() + id.slice(1),
      gender: o.gender ?? pack?.gender ?? null, source: typeof o.source === 'string' ? o.source : pack?.source ?? null,
      license: typeof o.license === 'string' ? o.license : pack?.license ?? null, nonCommercial: /\bNC\b/i.test(String(o.license ?? pack?.license ?? '')),
      prompt: typeof o.prompt === 'string' ? expandHome(o.prompt, home) : typeof o.path === 'string' ? expandHome(o.path, home) : id, installed };
  }).filter(Boolean);
  const defaultVoice = str('defaultVoice', 'default_voice', 'default')?.toLowerCase().replace(/[^a-z0-9_-]/g, '') || null;
  return { ok: true, path, mtimeMs: statSync(path).mtimeMs, runtime, python, binary, version, language, voices, defaultVoice, voiceLicensesVerified: raw.voiceLicensesVerified === true, noCloning: raw.voiceCloning !== true };
}

/* ── the fixture twin (Linux CI) ─────────────────────────────────────────────────────────────────────────────────── */
function createFixtureBackend({ behave, now }) {
  let loaded = false, loadedVoices = new Set(), warmedVoices = new Set(), warmFail = new Map(), warmAttempts = 0, busy = null, firstGenPaid = false;
  const missing = new Set([...behave].filter(b => b.startsWith('missing-voice:')).map(b => b.slice('missing-voice:'.length)));
  return {
    fixture: true,
    async start() { if (behave.has('not-installed')) throw Object.assign(new Error('The Pocket interpreter is not installed (fixture).'), { code: 'not-installed' }); },
    async health() { return { state: behave.has('not-installed') ? 'failed' : loaded ? 'ready' : 'idle', modelLoaded: loaded, voices: [...loadedVoices], warmed: [...warmedVoices], warmupFailures: Object.fromEntries(warmFail), busy: !!busy, rssMb: loaded ? 380 : 40, threads: loaded ? 4 : null, fixture: true }; },
    async load(voice) {
      if (behave.has('not-installed')) throw Object.assign(new Error('The Pocket interpreter is not installed (fixture).'), { code: 'not-installed' });
      if (missing.has(voice)) throw Object.assign(new Error(`The ${voice} voice is not in the Hugging Face cache.`), { code: 'voice-missing' });
      const t0 = now();
      if (!loaded) { await new Promise(r => setTimeout(r, behave.has('slow-load') ? 1200 : 20)); loaded = true; }
      const wasLoaded = loadedVoices.has(voice);
      loadedVoices.add(voice);
      const loadMs = now() - t0;
      // v6.8.6.6 corrective: like the real worker, prepare runs one short silent generation (discarded, never played), so the
      // one-time first-generation initialization is not paid by the first real reply. `cold-first-gen` models that cost.
      // v6.8.6.6 final corrective: "loaded" and "warmed" are separate facts. A silent generation that FAILS (`warmup-fail`,
      // `warmup-fail-once`) leaves the voice loaded, NOT warmed, with a bounded reason, and pays nothing of the initialization;
      // a later prepare retries the generation without reloading.
      let warmupMs = 0;
      if (!warmedVoices.has(voice) && !behave.has('no-warmup')) {
        const w0 = now(); warmAttempts++;
        if (behave.has('warmup-fail') || (behave.has('warmup-fail-once') && warmAttempts === 1)) { warmFail.set(voice, 'RuntimeError: silent generation failed (fixture)'); warmupMs = null; }
        else { if (behave.has('cold-first-gen') && !firstGenPaid) await new Promise(r => setTimeout(r, 300)); firstGenPaid = true; warmedVoices.add(voice); warmFail.delete(voice); warmupMs = now() - w0; }
      }
      return { loadMs: wasLoaded ? 0 : loadMs, warmupMs, modelLoaded: true, voiceLoaded: true, warmed: warmedVoices.has(voice), warmupFailure: warmFail.get(voice) ?? null, ...(wasLoaded ? { retried: true } : {}) };
    },
    async unload() { loaded = false; loadedVoices = new Set(); warmedVoices = new Set(); warmFail = new Map(); firstGenPaid = false; },
    /** Tones of the right length, 0.3 s per word in 0.2 s chunks; stops at the next chunk on cancel. */
    async synthesize(req, onChunk, signal) {
      if (busy) throw Object.assign(new Error('One generation at a time.'), { code: 'busy' });
      busy = req.jobId;
      try {
        const t0 = now();
        const loadMs = loaded && loadedVoices.has(req.voice) ? 0 : (await this.load(req.voice)).loadMs;
        // v6.8.6.6: `slow-first` makes the first chunk late (a contended CPU), for the first-audio fallback fixtures.
        if (!firstGenPaid) { if (behave.has('cold-first-gen')) await new Promise(r => setTimeout(r, 2200)); firstGenPaid = true; warmedVoices.add(req.voice); warmFail.delete(req.voice); }   // no warm-up ran: this sentence pays the initialization
        await new Promise(r => setTimeout(r, behave.has('slow-first') ? 2200 : 25));
        if (behave.has('fail')) throw Object.assign(new Error('Pocket synthesis failed (fixture).'), { code: 'synthesis' });
        const words = req.text.split(/\s+/).filter(Boolean).length, total = Math.max(1, Math.round(words * 0.3 * POCKET_SAMPLE_RATE)), chunk = Math.round(0.2 * POCKET_SAMPLE_RATE);
        let sent = 0, seq = 0, first = null, cancelAt = null;
        signal?.addEventListener('abort', () => { cancelAt = now(); }, { once: true });
        while (sent < total) {
          if (signal?.aborted) break;
          if (behave.has('fail-mid') && seq === 1) throw Object.assign(new Error('Pocket stopped mid-sentence (fixture).'), { code: 'synthesis' });
          const n = Math.min(chunk, total - sent), pcm = Buffer.alloc(n * 2);
          for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(Math.sin((sent + i) * 2 * Math.PI * 330 / POCKET_SAMPLE_RATE) * 2500), i * 2);
          if (first == null) first = now() - t0;
          onChunk({ seq: ++seq, sampleRate: POCKET_SAMPLE_RATE, pcm16: pcm.toString('base64'), samples: n });
          sent += n;
          await new Promise(r => setTimeout(r, 8));
        }
        const genMs = now() - t0, audioSec = sent / POCKET_SAMPLE_RATE;
        return { loadMs, ttfaMs: first, genMs, audioSec, rtf: audioSec ? (genMs / 1000) / audioSec : null, samples: sent, rssMb: 380, fixture: true,
          ...(signal?.aborted ? { cancelled: true, cancelToStopMs: cancelAt != null ? now() - cancelAt : 0, cancelGranularity: 'chunk' } : {}) };
      } finally { busy = null; }
    },
    shutdown() {},
  };
}

/* ── the real worker (scripts/locai-pocket-worker.py on the Pocket venv) ─────────────────────────────────────────── */
function createWorkerBackend({ selfRoot, manifest, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now(), startTimeoutMs = 60_000, restartBaseMs = 1000, restartMaxMs = 30_000, onCrash = () => {} }) {
  let child = null, token = '', port = null, starting = null, lastError = null;
  /* v6.8.6.5 Checkpoint B: the worker is a native process (torch). When it dies without being told to (the owner's Mac: Python
     EXC_BAD_ACCESS / SIGSEGV after Stop), the service notices at once, reports a crash code, forgets what it had loaded, and
     restarts it with a growing pause. It never restarts after a shutdown the service asked for. */
  let crash = null, crashCount = 0, stopping = false, restartTimer = null, restartAt = null;
  const crashCode = (code, signal) => signal ? String(signal) : `exit-${code}`;
  const scheduleRestart = () => {
    clearTimeout(restartTimer);
    const delay = Math.min(restartMaxMs, restartBaseMs * 2 ** Math.max(0, crashCount - 1));
    restartAt = now() + delay;
    restartTimer = setTimeout(() => { restartTimer = null; restartAt = null; void start().catch(() => undefined); }, delay);
    restartTimer.unref?.();
  };
  const call = async (path, body, { signal, timeoutMs = 120_000 } = {}) => {
    if (!port) throw Object.assign(new Error('The Pocket voice worker is not running.'), { code: 'worker' });
    const bounded = AbortSignal.timeout(timeoutMs);
    return fetchImpl(`http://127.0.0.1:${port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ? AbortSignal.any([signal, bounded]) : bounded });
  };
  const json = async (r) => { const b = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(b.error?.message ?? `Pocket worker HTTP ${r.status}`), { code: b.error?.code }); return b; };
  async function start() {
    if (child && port) return;
    if (starting) return starting;
    clearTimeout(restartTimer); restartTimer = null; restartAt = null; stopping = false;
    starting = (async () => {
      const m = manifest();
      if (!m.ok) throw Object.assign(new Error(m.reason), { code: m.code });
      if (m.runtime !== 'python') throw Object.assign(new Error('The manifest selects the standalone Pocket binary; this build runs the Python package (the binary is benchmarked by the probe kit only).'), { code: 'runtime' });
      if (!m.python || !existsSync(m.python)) throw Object.assign(new Error('The Pocket interpreter named in the manifest is missing. Run the voice setup script again.'), { code: 'not-installed' });
      token = randomBytes(24).toString('hex'); port = null; lastError = null;
      child = spawnImpl(m.python, [join(selfRoot, 'scripts/locai-pocket-worker.py')], { cwd: selfRoot, stdio: ['ignore', 'pipe', 'pipe'],
        env: { PATH: process.env.PATH, HOME: process.env.HOME, ...Object.fromEntries(['HF_HOME', 'HF_HUB_CACHE', 'HUGGINGFACE_HUB_CACHE', 'XDG_CACHE_HOME'].filter(k => process.env[k]).map(k => [k, process.env[k]])),
          LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: '0', LOCAI_POCKET_LANGUAGE: m.language, HF_HUB_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONUNBUFFERED: '1',
          // v6.8.6.6 Gate 1c: an optional thread pin for the contention measurement (unset: torch's default).
          ...(/^\d{1,2}$/.test(String(process.env.LOCAI_POCKET_THREADS ?? '')) ? { LOCAI_POCKET_THREADS: String(process.env.LOCAI_POCKET_THREADS) } : {}) } });
      const mine = child;
      mine.stderr?.resume();
      mine.on('error', () => { if (child === mine) { child = null; port = null; lastError = { code: 'spawn', message: 'The Pocket voice worker could not start.' }; } });
      const lines = createInterface({ input: mine.stdout });
      lines.on('line', line => { try { const j = JSON.parse(line); if (j.protocol === POCKET_PROTOCOL && Number.isInteger(j.port)) port = j.port; } catch { /* library output */ } });
      mine.on('exit', (code, signal) => {
        lines.close();
        if (child !== mine) return;
        child = null; port = null;
        if (stopping) return;   // a requested shutdown
        crashCount++; crash = { code: crashCode(code, signal), at: now(), count: crashCount };
        onCrash(crash);
        scheduleRestart();
      });
      const end = now() + startTimeoutMs;
      while (!port && child === mine && now() < end) await new Promise(r => setTimeout(r, 50));
      if (!port) throw Object.assign(new Error(lastError?.message ?? 'The Pocket voice worker did not start in time.'), { code: 'worker' });
    })().finally(() => { starting = null; });
    return starting;
  }
  return {
    fixture: false,
    start,
    crashInfo: () => crash ? { ...crash, restartAt } : null,
    async health() { if (!port) return crash && !child ? { state: 'failed', modelLoaded: false, voices: [], error: { code: 'worker-crash', message: `The Pocket voice worker crashed (${crash.code}); it restarts by itself.`, crashCode: crash.code } } : { state: child ? 'starting' : 'stopped', modelLoaded: false, voices: [] }; try { return await json(await call('/health', undefined, { timeoutMs: 2000 })); } catch (e) { return { state: 'failed', error: { code: e.code ?? 'worker', message: safe(e) } }; } },
    async load(voice, prompt) { await start(); const r = await json(await call('/load', { voice, prompt }, { timeoutMs: 180_000 })); crash = null; crashCount = 0; return r; },
    async unload() { if (port) await json(await call('/unload', {})); },
    async synthesize(req, onChunk, signal) {
      // Inside the restart pause the worker is not started by a sentence: the crash is reported at once (no crash loop).
      if (crash && !child && restartAt && now() < restartAt) throw Object.assign(new Error(`The Pocket voice worker crashed (${crash.code}); it restarts by itself.`), { code: 'worker-crash', crashCode: crash.code });
      await start();
      const crashesAtStart = crashCount, mineChild = child;
      let metrics = null, err = null, completed = false, samples = 0, cancelAt = null;
      const local = new AbortController();
      const cancel = () => { cancelAt = now(); void call('/cancel', { jobId: req.jobId }, { timeoutMs: 2000 }).catch(() => undefined); setTimeout(() => local.abort(), 3000).unref?.(); };
      if (signal?.aborted) throw Object.assign(new Error('Cancelled before it started.'), { code: 'cancelled' });
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        // A cancelled reply's generation can still be finishing its last chunk when the next request arrives: wait for it (bounded).
        let r = await call('/synthesize', req, { signal: local.signal });
        for (let i = 0; r.status === 409 && i < 50 && !signal?.aborted; i++) { await new Promise(x => setTimeout(x, 100)); r = await call('/synthesize', req, { signal: local.signal }); }
        if (!r.ok || !r.body) await json(r);
        const reader = r.body.getReader(), dec = new TextDecoder(); let buf = '';
        for (;;) {
          const { value, done } = await reader.read(); if (done) break;
          buf += dec.decode(value, { stream: true }); let i;
          while ((i = buf.indexOf('\n')) >= 0) {
            const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue;
            const p = JSON.parse(l);
            if (p.type === 'audio') { const n = Buffer.byteLength(p.pcm16, 'base64') / 2; samples += n; if (!signal?.aborted) onChunk({ seq: p.seq, sampleRate: p.sampleRate, pcm16: p.pcm16, samples: n }); }
            if (p.type === 'metrics') metrics = p; if (p.type === 'completed') completed = true; if (p.type === 'error') err = p;
          }
        }
      } catch (e) {
        // The stream broke because the worker process died (not because we cancelled): say so, with its crash code.
        if (!signal?.aborted && child !== mineChild) await new Promise(x => setTimeout(x, 25));   // let the exit event land
        if (!signal?.aborted && (crashCount > crashesAtStart || child !== mineChild) && crash) throw Object.assign(new Error(`The Pocket voice worker crashed (${crash.code}).`), { code: 'worker-crash', crashCode: crash.code });
        if (!signal?.aborted) throw e;
      }
      finally { signal?.removeEventListener('abort', cancel); }
      if (signal?.aborted) throw Object.assign(new Error('Cancelled.'), { code: 'cancelled', metrics: { ...(metrics ?? {}), cancelled: true, ...(cancelAt != null && metrics?.cancelToStopMs == null ? { cancelToStopMs: now() - cancelAt } : {}) } });
      if (err) throw Object.assign(new Error(err.message), { code: err.code });
      if (!completed || !samples) throw Object.assign(new Error('The Pocket stream ended without audio.'), { code: 'no-audio' });
      return metrics ?? {};
    },
    shutdown() { stopping = true; clearTimeout(restartTimer); restartTimer = null; if (port) void call('/shutdown', {}, { timeoutMs: 1000 }).catch(() => undefined); setTimeout(() => { try { child?.kill('SIGTERM'); } catch { /* gone */ } }, 1500).unref?.(); },
  };
}

export function createPocketService({ selfRoot, envValue, now = () => Date.now(), spawnImpl, fetchImpl, home = homedir(), workerOpts = {}, concurrency = () => ({}) }) {
  const fixture = envValue('LOCAI_POCKET_FIXTURE') === '1';
  let lastHealth = null;   // v6.8.6.6: the worker's last /health (threads) for receipts, without a request per sentence
  const health = () => backend.health().then(h => { lastHealth = h; return h; });
  const behave = new Set(String(envValue('LOCAI_POCKET_FIXTURE_BEHAVE') ?? '').split(',').map(s => s.trim()).filter(Boolean));
  const manifestPath = envValue('LOCAI_POCKET_MANIFEST') || join(home, 'locai-pocket', 'pocket-voices.json');
  let cached = null;
  const manifest = () => {
    if (fixture) return behave.has('no-manifest') ? { ok: false, code: 'no-manifest', reason: 'Kyutai Pocket TTS is not set up on this Mac yet (fixture).' }
      : { ok: true, path: 'fixture', runtime: 'python', python: 'fixture', version: POCKET_VERSION, language: POCKET_LANGUAGE, voiceLicensesVerified: false, noCloning: true,
        voices: (behave.has('manifest-nine') ? POCKET_VOICE_PACK.slice(0, 9) : POCKET_VOICE_PACK).map(v => ({ ...v, gender: v.gender ?? null, nonCommercial: !!v.nonCommercial, prompt: v.id, installed: !behave.has(`missing-voice:${v.id}`) })) };
    try { const m = statSync(manifestPath).mtimeMs; if (cached?.ok && cached.mtimeMs === m) return cached; } catch { /* re-read gives the reason */ }
    return (cached = readPocketManifest(manifestPath, home));
  };
  // A dead worker has nothing loaded: forget what was warm so nothing is reported ready or "warm at enqueue" that is not.
  const backend = fixture ? createFixtureBackend({ behave, now }) : createWorkerBackend({ selfRoot, manifest, spawnImpl, fetchImpl, now, ...workerOpts, onCrash: () => { warmed.clear(); unwarmed.clear(); warming.clear(); } });
  const settings = { preload: 'first-session', idleUnloadMin: 10, keepWarm: false };
  const receipts = [];
  const warmed = new Map();      // voice id → { at, loadMs }
  const unwarmed = new Map();    // voice id → { at, failure }: loaded, but its first silent generation has NOT succeeded
  const warmErrors = new Map();  // voice id → { code, message, at }
  const warming = new Map();
  /** v6.8.8.9 s1 Gate V (V2): sentences the worker spoke, and those its length guard cut, since this LocAI started. */
  const lengthGuard = { since: now(), sentences: 0, guarded: 0 };
  let lastWarm = null;           // the newest warm attempt: voice, outcome, code, when (status and the probe read it)
  const appTrace = [];           // v6.8.6.5 Checkpoint B: what the browser's keep-ready says it did (ids, states and codes only)
  let queue = Promise.resolve(), active = 0, seqNo = 0, idleTimer = null;
  /** The bounded reason a silent generation failed (already sanitized by the worker; clipped again here). Never text the owner wrote. */
  const boundedReason = (v) => typeof v === 'string' && v ? v.replace(/[\r\n]+/g, ' ').slice(0, 160) : null;
  const serialized = (fn) => { const p = queue.then(fn); queue = p.catch(() => undefined); return p; };
  const voiceOf = (voiceId) => String(voiceId).slice('pocket:'.length);
  /* v6.8.8 Gate T item 2: every voice LocAI offers: the manifest's, then the presets it does not list (served by name). */
  const offered = (m) => [...m.voices, ...unlistedPackVoices(m.voices.map(v => v.id))];
  const findVoice = (id) => { const m = manifest(); return m.ok ? offered(m).find(v => v.id === id) ?? null : null; };
  function armIdle() {
    clearTimeout(idleTimer);
    if (active || settings.keepWarm) return;   // v6.8.6.5 close: "Keep TAI ready" pauses the idle unload
    idleTimer = setTimeout(() => { void backend.unload().catch(() => undefined); warmed.clear(); unwarmed.clear(); }, settings.idleUnloadMin * 60_000);
    idleTimer.unref?.();
  }
  /** Load the model and this voice's state, kept warm until the idle unload. */
  async function warm(voiceId) {
    const id = voiceOf(voiceId), v = findVoice(id), m = manifest();
    if (!m.ok) { warmErrors.set(id, { code: m.code, message: m.reason, at: now() }); lastWarm = { voice: id, ok: false, code: String(m.code).slice(0, 40), at: now() }; return { ok: false, code: m.code, reason: m.reason }; }
    if (!v) { const reason = `The ${id} voice is not in your Pocket manifest.`; warmErrors.set(id, { code: 'voice-unknown', message: reason, at: now() }); lastWarm = { voice: id, ok: false, code: 'voice-unknown', at: now() }; return { ok: false, code: 'voice-unknown', reason }; }
    if (!v.installed) { const reason = `The ${v.name} voice is listed but not installed. Run the voice setup script again.`; warmErrors.set(id, { code: 'voice-missing', message: reason, at: now() }); lastWarm = { voice: id, ok: false, code: 'voice-missing', at: now() }; return { ok: false, code: 'voice-missing', reason }; }
    if (warming.has(id)) return warming.get(id);
    // A voice that is loaded but not warmed retries only its silent generation (the worker never reloads it). That retry joins the
    // same queue as sentences, so it never overlaps one; while a sentence is being spoken it is simply put off.
    if (unwarmed.has(id) && active > 0) return { ok: true, loaded: true, warmed: false, deferred: 'speaking', warmupFailure: unwarmed.get(id).failure };
    const p = (async () => {
      try {
        const r = await (unwarmed.has(id) ? serialized(() => backend.load(id, v.prompt)) : backend.load(id, v.prompt));
        // `warmed` is the worker's report of a SUCCESSFUL silent generation, strictly: a load that never generated, or whose generation failed, is loaded only.
        const isWarmed = r?.warmed === true, failure = isWarmed ? null : boundedReason(r?.warmupFailure);
        if (isWarmed) { warmed.set(id, { at: now(), loadMs: r?.loadMs ?? null, warmupMs: r?.warmupMs ?? null }); unwarmed.delete(id); }
        else { warmed.delete(id); unwarmed.set(id, { at: now(), failure }); }
        warmErrors.delete(id); armIdle(); void health().catch(() => undefined); /* threads for the receipts */
        lastWarm = { voice: id, ok: true, loaded: true, warmed: isWarmed, ...(failure ? { warmupFailure: failure } : {}), at: now(), loadMs: r?.loadMs ?? null, warmupMs: r?.warmupMs ?? null };
        return { ok: true, loaded: true, warmed: isWarmed, ...(failure ? { warmupFailure: failure } : {}), loadMs: r?.loadMs ?? null, warmupMs: r?.warmupMs ?? null };
      }
      catch (e) { warmErrors.set(id, { code: e.code ?? 'load', message: safe(e), at: now() }); lastWarm = { voice: id, ok: false, code: String(e.code ?? 'load').slice(0, 40), at: now() }; return { ok: false, code: e.code ?? 'load', reason: safe(e) }; }
    })().finally(() => warming.delete(id));
    warming.set(id, p);
    return p;
  }
  /** The browser's keep-ready report of itself (a loopback POST; nothing leaves the Mac). Only ids, enums, booleans and short
   *  state words are kept, never text the owner wrote. The probe reads it to see what the app actually selected and did. */
  const TRACE_KINDS = new Set(['pass', 'skip']), TRACE_SOURCES = new Set(['saved', 'manifest-default', 'first-installed', 'system-default', 'none']);
  const word = (v, n = 40) => typeof v === 'string' && /^[A-Za-z0-9:_.-]{1,64}$/.test(v) ? v.slice(0, n) : null;
  function noteAppTrace(b) {
    if (!b || typeof b !== 'object' || !TRACE_KINDS.has(b.kind)) return false;
    const e = { at: now(), kind: b.kind, mode: word(b.mode), composerMode: word(b.composerMode), preferredMode: word(b.preferredMode), why: word(b.why),
      voiceId: isPocketVoiceId(b.voiceId) ? b.voiceId : word(b.voiceId), voiceSource: TRACE_SOURCES.has(b.voiceSource) ? b.voiceSource : null,
      rosterLoaded: b.rosterLoaded === true, keepReadyOn: b.keepReadyOn === true, prepared: b.prepared === true,
      pocketState: word(b.pocketState), overall: word(b.overall), notReady: Array.isArray(b.notReady) ? b.notReady.map(x => word(x, 20)).filter(Boolean).slice(0, 8) : [] };
    ring(appTrace, e, 20); return true;
  }
  /** The worker's real state for this voice. `ready` only when the model AND this voice's state are loaded now. */
  async function readiness(voiceId) {
    const id = voiceOf(voiceId), m = manifest();
    if (!m.ok) return { voiceId, engine: 'pocket', state: 'unavailable', code: m.code, reason: m.reason };
    const v = offered(m).find(x => x.id === id);
    if (!v) return { voiceId, engine: 'pocket', state: 'unavailable', code: 'voice-unknown', reason: `The ${id} voice is not in your Pocket manifest.` };
    if (!v.installed) return { voiceId, engine: 'pocket', state: 'unavailable', code: 'voice-missing', reason: `The ${v.name} voice is listed but not installed.` };
    if (warming.has(id)) return { voiceId, engine: 'pocket', state: 'warming', reason: 'Loading Kyutai Pocket TTS and this voice now.' };
    const h = await health().catch(() => null);
    if (h?.state === 'failed') return { voiceId, engine: 'pocket', state: 'unavailable', code: h.error?.code ?? 'worker', reason: h.error?.message ?? 'The Pocket worker failed.' };
    const err = warmErrors.get(id);
    if (h?.modelLoaded && Array.isArray(h.voices) && h.voices.includes(id)) {
      // `ready` = model AND voice state loaded (a sentence can be spoken). `warmed` = its first silent generation succeeded: a separate fact the caller can act on (prepare again).
      const isWarmed = Array.isArray(h.warmed) ? h.warmed.includes(id) : warmed.has(id);
      return { voiceId, engine: 'pocket', state: 'ready', warmed: isWarmed, ...(isWarmed ? {} : { warmupFailure: boundedReason(h.warmupFailures?.[id]) ?? unwarmed.get(id)?.failure ?? null }), loadedAt: warmed.get(id)?.at ?? unwarmed.get(id)?.at ?? null, rssMb: h.rssMb ?? null };
    }
    if (err) return { voiceId, engine: 'pocket', state: 'unavailable', code: err.code, reason: err.message };
    return { voiceId, engine: 'pocket', state: 'cold', reason: 'Not loaded. LocAI loads it at start or with your first voice session (your setting).' };
  }
  /** Quick, synchronous: is this voice warm right now (from the last load)? Used at reply time: no waiting. */
  const isWarm = (voiceId) => warmed.has(voiceOf(voiceId)) && !warming.has(voiceOf(voiceId));
  /** One sentence. Calls onChunk per PCM chunk; resolves metrics. Every job keeps a receipt (engine, voice, timings). */
  async function synthesize({ voiceId, text }, onChunk, signal, info = {}) {
    const id = voiceOf(voiceId), v = findVoice(id);
    if (!v || !v.installed) {
      // Checkpoint B: a refused voice still leaves a receipt, so the fallback that follows (Apple, and why) is recorded on it.
      const code = v ? 'voice-missing' : 'voice-unknown';
      const rec = { id: `pocket-${++seqNo}`, engine: 'pocket', voice: id, enqueuedAt: now(), purpose: info.purpose ?? 'other', chars: typeof text === 'string' ? text.length : 0, jobsAhead: active, warmAtEnqueue: false, outcome: 'failed', code,
        ...(info.utteranceId ? { utteranceId: String(info.utteranceId).slice(0, 80) } : {}), ...(info.replyId ? { replyId: String(info.replyId).slice(0, 80) } : {}) };
      info.receipt = rec; ring(receipts, rec);
      throw Object.assign(new Error(v ? `The ${v.name} voice is not installed.` : `The ${id} voice is not in your Pocket manifest.`), { code });
    }
    if (typeof text !== 'string' || !text.trim() || text.length > POCKET_MAX_TEXT) throw Object.assign(new Error('One sentence of at most 400 characters.'), { code: 'invalid' });
    const rec = { id: `pocket-${++seqNo}`, engine: 'pocket', voice: id, enqueuedAt: now(), purpose: info.purpose ?? 'other', chars: text.length, jobsAhead: active, warmAtEnqueue: isWarm(voiceId), warmState: isWarm(voiceId) ? 'warmed' : unwarmed.has(id) ? 'loaded-not-warmed' : 'not-loaded', ...(unwarmed.get(id)?.failure ? { warmupFailure: unwarmed.get(id).failure } : {}), outcome: 'queued',
      ...(info.utteranceId ? { utteranceId: String(info.utteranceId).slice(0, 80) } : {}), ...(info.replyId ? { replyId: String(info.replyId).slice(0, 80) } : {}) };
    info.receipt = rec; ring(receipts, rec);
    active++; clearTimeout(idleTimer);
    const turn = queue.then(async () => {
      if (signal?.aborted) { Object.assign(rec, { outcome: 'abandoned', cancelReason: String(signal.reason ?? 'cancelled').slice(0, 80) }); throw Object.assign(new Error('Cancelled before it started.'), { code: 'cancelled' }); }
      rec.dispatchedAt = now(); rec.queueWaitMs = rec.dispatchedAt - rec.enqueuedAt; rec.outcome = 'running';
      // v6.8.6.6 Gate 1c: was Qwen generating when Pocket started this sentence (the leading contention suspect), and how
      // many CPU threads Pocket's torch uses. Facts for the receipt; nothing is decided from them here.
      const c2 = (() => { try { return concurrency() ?? {}; } catch { return {}; } })();
      if (typeof c2.qwenChatActive === 'boolean') rec.qwenChatActiveAtStart = c2.qwenChatActive;
      const h0 = lastHealth; if (typeof h0?.threads === 'number') rec.pocketThreads = h0.threads;
      let chunks = 0;
      const onAbort = () => { rec.cancelledAtMs = now() - rec.enqueuedAt; rec.cancelReason = String(signal.reason?.message ?? signal.reason ?? 'cancelled').slice(0, 80); };
      signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const m = await backend.synthesize({ jobId: rec.id, voice: id, prompt: v.prompt, text }, c => { if (!chunks) { rec.firstChunkAt = now(); rec.firstChunkMs = rec.firstChunkAt - rec.dispatchedAt; } chunks++; rec.chunks = chunks; onChunk(c); }, signal);
        lengthGuard.sentences++; if (m.lengthGuard === true) lengthGuard.guarded++;   // V2
        Object.assign(rec, facts(m), { outcome: m.cancelled || signal?.aborted ? 'cancelled' : 'completed', doneMs: now() - rec.enqueuedAt });
        if (!m.cancelled) { warmed.set(id, { at: now(), loadMs: warmed.get(id)?.loadMs ?? m.loadMs ?? null, warmupMs: warmed.get(id)?.warmupMs ?? null }); unwarmed.delete(id); }
        if (!lastHealth?.threads) void health().catch(() => undefined);
        return { ...m, engine: 'pocket', voice: id };
      } catch (e) {
        Object.assign(rec, e?.metrics ? facts(e.metrics) : {}, { outcome: signal?.aborted || e?.code === 'cancelled' ? 'cancelled' : 'failed', code: String(e?.code ?? 'synthesis').slice(0, 40), ...(e?.crashCode ? { crashCode: String(e.crashCode).slice(0, 20) } : {}), error: safe(e).slice(0, 160), doneMs: now() - rec.enqueuedAt });
        throw e;
      } finally { signal?.removeEventListener('abort', onAbort); }
    });
    queue = turn.catch(() => undefined);
    try { return await turn; } finally { active--; armIdle(); }
  }
  const facts = (m) => ({ ...(m.lengthGuard === true ? { lengthGuard: true } : {}), loadMs: m.loadMs ?? null, ttfaMs: m.ttfaMs ?? null, genMs: m.genMs ?? null, audioSec: m.audioSec ?? null, rtf: m.rtf ?? null, workerRssMb: m.rssMb ?? null,
    ...(m.cancelled ? { workerCancelled: true, cancelToStopMs: m.cancelToStopMs ?? null, cancelGranularity: m.cancelGranularity ?? 'chunk' } : {}) });
  function voices() {
    const m = manifest();
    if (!m.ok) return { ok: false, code: m.code, reason: m.reason, voices: [], credit: POCKET_CREDIT };
    // The default: the manifest's own `defaultVoice` when installed, else Paul (the owner's pick) when installed; the app then
    // falls to the first installed voice (effectiveVoice.ts).
    const installedIds = m.voices.filter(v => v.installed).map(v => v.id);
    const defaultId = m.defaultVoice && installedIds.includes(m.defaultVoice) ? m.defaultVoice : installedIds.includes('paul') ? 'paul' : null;
    return { ok: true, version: m.version, language: m.language, runtime: m.runtime, voiceLicensesVerified: m.voiceLicensesVerified, credit: POCKET_CREDIT, defaultVoice: defaultId ? `pocket:${defaultId}` : null,
      voices: offered(m).map(v => ({ id: `pocket:${v.id}`, name: v.name, gender: v.gender, source: v.source, license: v.license, nonCommercial: v.nonCommercial, licenseVerified: m.voiceLicensesVerified, installed: v.installed, listed: v.listed !== false, warm: isWarm(`pocket:${v.id}`), ...(warmErrors.has(v.id) ? { loadError: String(warmErrors.get(v.id).message).slice(0, 200) } : {}), ...(v.id === defaultId ? { default: true } : {}) }))   /* Owner Stop B: Paul is TAI's default voice */ };
  }
  async function status() {
    const m = manifest(), h = await health().catch(() => null);
    return { engine: 'pocket', fixture, lengthGuard: { ...lengthGuard }, manifest: m.ok ? { path: m.path === 'fixture' ? 'fixture' : m.path.replace(home, '~'), version: m.version, language: m.language, runtime: m.runtime, voices: m.voices.length, voiceLicensesVerified: m.voiceLicensesVerified } : { missing: true, code: m.code, reason: m.reason },
      versionMatches: m.ok ? m.version == null ? null : m.version === POCKET_VERSION : null, worker: h, crash: backend.crashInfo?.() ?? null, lastWarm, appTrace: appTrace.slice(0, 10).map(t => ({ ...t })), warmed: [...warmed.keys()], loadedNotWarmed: [...unwarmed.entries()].map(([voice, u]) => ({ voice, failure: u.failure })), settings: { ...settings }, receipts: receipts.slice(0, 10).map(r => ({ ...r })) };
  }
  /** The probe kit's measurement (claim v6864.pocket_first_audio): a fixed sentence, nothing played, numbers only.
   *  cold load (unload, then load model + voice), warm first audio ×3 (median), RTF, worker memory, and a cancelled run's
   *  cancel-to-stop. The worker stays loaded afterwards. */
  const MEASURE_TEXT = 'Good morning. Here is a short sentence to measure how quickly my voice starts.';
  async function measure(voiceId) {
    const id = voiceOf(voiceId), v = findVoice(id);
    if (!v || !v.installed) return { ok: false, code: v ? 'voice-missing' : 'voice-unknown' };
    if (active) return { ok: false, code: 'busy' };
    await backend.unload().catch(() => undefined); warmed.delete(id); unwarmed.delete(id);
    const t0 = now(), w = await warm(voiceId);
    if (!w.ok) return { ok: false, code: w.code };
    const coldLoadMs = now() - t0, firsts = [], rtfs = [];
    let streaming = null;
    for (let i = 0; i < 3; i++) {
      const m = await synthesize({ voiceId, text: MEASURE_TEXT }, () => undefined, undefined, { purpose: 'measure' });
      if (m.ttfaMs != null) firsts.push(m.ttfaMs); if (m.rtf != null) rtfs.push(m.rtf); if (typeof m.streaming === 'boolean') streaming = m.streaming;
    }
    const ac = new AbortController(); let cancelToStopMs = null;
    try { await synthesize({ voiceId, text: MEASURE_TEXT }, () => { if (!ac.signal.aborted) ac.abort('measure-cancel'); }, ac.signal, { purpose: 'measure' }); }
    catch (e) { cancelToStopMs = e?.metrics?.cancelToStopMs ?? null; }
    const h = await health().catch(() => null), med = (a) => a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null;
    return { ok: true, engine: 'pocket', voice: id, coldLoadMs, warmFirstAudioMs: med(firsts), warmFirstAudioRuns: firsts.length, rtf: med(rtfs), rssMb: h?.rssMb ?? null, cancelToStopMs, streaming };
  }
  function setIdleMinutes(n) { if (Number.isInteger(n) && n >= 1 && n <= 120) { settings.idleUnloadMin = n; armIdle(); } }
  /** v6.8.6.5 close: true pauses the idle unload (a timer already running is cancelled); false re-arms it. Not persisted:
   *  the browser sends it with its settings and with every spoken sentence, so a restarted launcher learns it again. */
  function setKeepWarm(on) { if (typeof on === 'boolean' && settings.keepWarm !== on) { settings.keepWarm = on; if (on) clearTimeout(idleTimer); else armIdle(); } }
  async function handle(url, req, json, readBody, guard) {
    if (!url.pathname.startsWith('/tai/pocket/')) return false;
    const g = guard ? guard(req, { mutating: req.method !== 'GET' }) : { ok: true };
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.replace(/^\/tai\/pocket\/?/, '');
    if (req.method === 'GET' && p === 'status') { json(200, await status()); return true; }
    if (req.method === 'GET' && p === 'voices') { json(200, voices()); return true; }
    if (req.method === 'GET' && p === 'readiness') { const id = url.searchParams.get('voiceId') ?? ''; if (!isPocketVoiceId(id)) { json(400, { error: 'voiceId must be pocket:<voice>' }); return true; } json(200, await readiness(id)); return true; }
    if (req.method === 'POST' && p === 'trace') { const { body, error } = await readBody(req, 4 * 1024); if (error) { json(400, { error }); return true; } const ok = noteAppTrace(body); json(ok ? 200 : 400, { ok }); return true; }
    if (req.method === 'POST' && (p === 'warm' || p === 'settings' || p === 'measure')) {
      const { body, error } = await readBody(req, 16 * 1024); if (error) { json(400, { error }); return true; }
      if (p === 'measure') { if (!isPocketVoiceId(body?.voiceId)) { json(400, { error: 'voiceId must be pocket:<voice>' }); return true; } json(200, await measure(body.voiceId)); return true; }
      if (p === 'warm') { if (!isPocketVoiceId(body?.voiceId)) { json(400, { error: 'voiceId must be pocket:<voice>' }); return true; } setKeepWarm(body?.keepWarm); json(200, await warm(body.voiceId)); return true; }
      if (body?.preload === 'start' || body?.preload === 'first-session') settings.preload = body.preload;
      setIdleMinutes(body?.idleUnloadMin);
      setKeepWarm(body?.keepWarm);
      json(200, { settings: { ...settings } }); return true;
    }
    return false;
  }
  /** v6.8.7.4 Gate 5 (the memory governor, critical pressure): the voice model is unloaded now if nothing is speaking and
   *  "Keep TAI ready" is off, exactly as the idle unload does later. Nothing is deleted; it loads again when next needed. */
  async function releaseIdle() {
    if (active || settings.keepWarm) return [];
    clearTimeout(idleTimer); await backend.unload().catch(() => undefined); warmed.clear(); unwarmed.clear();
    return ['voice model'];
  }
  return { handle, status, voices, readiness, warm, noteAppTrace, isWarm, synthesize, measure, setIdleMinutes, setKeepWarm, releaseIdle, settings, manifest, receipts: () => receipts.slice(0, 20).map(r => ({ ...r })), fixture, shutdown: () => { clearTimeout(idleTimer); backend.shutdown(); } };
}
