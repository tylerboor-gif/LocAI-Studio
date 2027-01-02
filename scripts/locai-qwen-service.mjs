/** v6.8.4 — one owned Qwen process inside the established local-services launcher.
 * Uses its loopback guard, bounded bodies and path resolver; exposes no shell/tools.
 * The OS chooses an unused port by default. Only this service's child can be stopped.
 *
 * v6.8.5.1 — one image at a time. LocAI Senses' look capture (tai-native/services.mjs) hands its still to
 * holdImage(); the browser receives an opaque, single-use reference that expires after two minutes, the SHA-256 of
 * the held bytes and those exact bytes as the owner's preview (Vision Evidence). Nothing reaches Qwen until the owner
 * confirms that preview: /vision/confirm binds the slot to the hash the browser computed from what it showed. A
 * generate request may then name the reference and the same hash, and only then do the bytes travel, over loopback
 * with the worker token, to the worker that decodes them in memory. A missing confirmation, a different hash, a
 * replaced or expired capture fails closed. Taking the slot removes it; the bytes are zeroed once sent, on expiry, on
 * replacement, on discard and when the worker stops. No path or URL is ever accepted from the browser.
 */
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { guardRequest, readBoundedJson, resolvePath, portAnswers } from './locai-local-services.mjs';
import localModels from './local-models.json' with { type: 'json' };
import { createLocalLoads, localLoadsPath } from './local-loads.mjs';
import { createSeatHold, seatHeldBody, holdIdOf, SEAT_HELD_STATUS } from './local-seat-hold.mjs';   // v6.8.8.9 s10 (Z3): one model at a time   // v6.8.8.9 s9 (0.2): the record of every local load   // v6.8.8.9 s1 Gate A: the one profile file

/** v6.8.6.3 Gate A: why the browser cancelled (recorded on the cancel row); anything else is recorded as "browser". */
const CANCEL_CAUSES = new Set(['browser', 'barge-in', 'superseded', 'new-turn', 'session-end', 'owner-stop']);

export const QWEN_PROTOCOL = 'locai-qwen-text/1';
/** v6.8.8.9 s1 Gate A: the local models LocAI can seat, one profile each (scripts/local-models.json, the one file the
 *  worker, this service and the page read). The service starts the profile LOCAI_LOCAL_MODEL names (else the default):
 *  its Python, its model folder and its id; LOCAI_QWEN_PYTHON and LOCAI_QWEN_MODEL_PATH still override the paths. */
export const LOCAL_MODELS = Object.freeze(localModels);
export const localModelProfile = (key) => LOCAL_MODELS.profiles.find(p => p.key === (key || LOCAL_MODELS.default)) ?? null;
export const QWEN_MODEL = localModelProfile().id;
export const IMAGE_SLOT_TTL_MS = 120_000;
export const IMAGE_MAX_BYTES = 6 * 1024 * 1024;
const IMAGE_MAGIC = { jpeg: [0xff, 0xd8, 0xff], png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] };
const IMAGE_REF = /^img-[0-9a-f]{18}$/;
const SHA256 = /^[0-9a-f]{64}$/;

/** v6.8.6.3 Gate A (§3.1) — cancellation hardening (see the comments at cancel(), /generate and scheduleRestart):
 *   prefillGraceMs   extra wait, beyond the grace, while a worker that proved it can abort prefill reports it is still
 *                    prefilling (it stops at its next chunk); bounded, recorded on the cancel row.
 *   drainWaitMs      a new request waits this long for a cancelled one to drain instead of being refused as busy.
 *   autoRestart      a worker lost to the last-resort safeguard or a crash restarts by itself (bounded), quietly. */
export const AUTO_RESTART_LIMIT = 3, AUTO_RESTART_WINDOW_MS = 10 * 60_000;
/** v6.8.8.9 s6 (0.5): how long a stop waits for the worker to exit after asking, after SIGTERM and after SIGKILL. */
export const STOP_ASK_MS = 1500, STOP_TERM_MS = 3000, STOP_KILL_MS = 3000;
/** v6.8.7.4 Gate 2: the worker's prefix-cache configuration (scripts/locai-qwen-worker.py cache_settings). */
export const CACHE_ENV_KEYS = Object.freeze(['LOCAI_QWEN_APC_CHECKPOINT_INTERVAL', 'LOCAI_QWEN_APC_CHECKPOINT_ENTRIES', 'LOCAI_QWEN_PRIME_HISTORY']);
/** v6.8.8.9 s2 (A4): the checkpoint intervals the probe's measure may start a worker with, for that worker only (a launch
 *  without one, an auto-restart included, uses the configured setting). 512 is today's default. */
export const MEASURE_CHECKPOINT_INTERVALS = Object.freeze([512, 256, 128]);
/* v6.8.8.9 s6 (0.6) [Ty, 12-18: "the check warns and never refuses"]. Cause (12-18: neither Qwen nor Gemma would start, "she
   needs 4.4 GB, 2.2 GB is free, and her voice needs 2 GB beside her"): session 5's room check refused a launch unless the
   available memory covered her need plus a 2 GB floor. "Available" (vm_stat free + inactive + speculative + purgeable) leaves
   out what macOS frees by compressing other apps: on his receipt of 12-18 Qwen loaded and scored 17 of 18 with 3,271 MB
   available before the load, a start that check refused; and the floor came from one exit whose cause was never proven.
   A launch now always starts. The reading (available MB, macOS's own pressure, the profile's need) is taken at every launch
   and again at ready, kept in `lastRoom`, and said only when macOS's pressure reads warning or critical at the launch. */
export const PRESSURE_TIGHT = Object.freeze(['warning', 'critical']);
const round1 = (x) => Math.round(x * 10) / 10;
/** The note shown (not an error) when memory is tight at a launch; null otherwise. Pure. */
export function roomNote(profile, reading) {
  if (!reading || !PRESSURE_TIGHT.includes(reading.pressure)) return null;
  const free = Number.isFinite(reading.availableMb) && reading.availableMb >= 0 ? `${round1(reading.availableMb / 1024)} GB free; ` : '';
  const need = Number.isFinite(profile?.memoryGb) ? `${profile.label} uses about ${round1(profile.memoryGb)} GB` : `${profile?.label ?? 'she'} is loading`;
  return `Memory is tight right now (${free}${need}). She is starting anyway, and this Mac may be slow until she is loaded. Closing an app you are not using frees room.`;
}
/** 0.2: a line of the worker's own output, kept for the Diagnostics card: bounded, the home folder written as ~. */
export const workerLine = (line, home = process.env.HOME ?? '') => { let t = String(line).replace(/\s+$/, '').slice(0, 300); if (home) t = t.split(home).join('~'); return t; };
/** v6.8.8.9 s7 (A2): a generate's bound, room for one 30-second clip beside its messages. */
export const GENERATE_MAX_JSON = 2 * 1024 * 1024;
export function createQwenService({ selfRoot, envValue, spawnImpl = spawn, fetchImpl = fetch, now = () => Date.now(), loadTimeoutMs = 120_000, cancelGraceMs = 2000,
  prefillGraceMs = 4000, drainWaitMs = 3000, autoRestart = true, autoRestartDelayMs = 1500, memoryNow = null, freeIdle = null, loadsPath = undefined, seatHoldIdleMs = null }) {
  /* v6.8.8.9 s9 (0.2): every load's features, numbers and memory, and what turned a feature off afterwards, kept on the Mac
     (`.locai/tai/local-loads.jsonl`, the last 50). Recording only: nothing here changes how the cache or a feature behaves. */
  const loads = createLocalLoads({ path: loadsPath === undefined ? localLoadsPath(selfRoot) : loadsPath, now });
  /* v6.8.8.9 s10 (Z3): the seat hold (scripts/local-seat-hold.mjs). While a check holds the seat, a launch, a stop, a profile
     switch or an automatic restart from anyone but its owner is refused with `seat-held`. */
  const seatHold = createSeatHold({ now, ...(seatHoldIdleMs ? { idleMs: seatHoldIdleMs } : {}) });
  /* v6.8.8.9 s5 (0.1b), s6 (0.6): `memoryNow` is the launcher's memory reading (none in tests or with a stand-in worker unless
     a test passes one) and `freeIdle` what LocAI may free of its own; see roomAt. */
  let room = { memoryNow, freeIdle };
  /* 0.2: the last failed start per profile (code, message, step, seconds in, and the worker's last 20 lines), kept until that
     profile is next ready. Cause: lastError was cleared at the next stop, and the worker's own output was dropped. */
  const failedStarts = new Map();
  let workerLines = [];
  /* v6.8.8.9 s4 (Gate G2). Cause: the service started the profile an environment value named, else the default, so his
     choice in the app could not pick a model. A launch now names the profile (his Deep brain setting); a launch for another
     profile stops the running worker first, so one local model is loaded at a time. LOCAI_LOCAL_MODEL is the profile used
     when a launch names none; LOCAI_QWEN_PYTHON and LOCAI_QWEN_MODEL_PATH still override that profile's paths only. */
  const envKey = envValue('LOCAI_LOCAL_MODEL') || LOCAL_MODELS.default;
  let profileKey = envKey, profile = null, python = '', modelPath = '';
  const pathsOf = (p, key) => ({ python: resolvePath((key === envKey && envValue('LOCAI_QWEN_PYTHON')) || p?.python || '', selfRoot), modelPath: resolvePath((key === envKey && envValue('LOCAI_QWEN_MODEL_PATH')) || p?.modelFolder || '', selfRoot) });
  const select = (key) => { profileKey = key; profile = localModelProfile(key); ({ python, modelPath } = pathsOf(profile, key)); };
  select(envKey);
  /** G2/S1: every profile, and whether its Python and model folder are on this Mac (the selector shows the installed). */
  const installedProfiles = () => LOCAL_MODELS.profiles.map(p => { const x = pathsOf(p, p.key); return { key: p.key, label: p.label, pythonExists: existsSync(x.python), modelExists: existsSync(join(x.modelPath, 'config.json')) }; });
  const configuredPort = Number(envValue('LOCAI_QWEN_PORT') || 0);
  /* v6.8.7.4 Gate 2: the prefix cache's settings, passed to the worker as configured (it validates them, falls back to
     its defaults and reports what ran on /health → cacheSettings). Unset keys are not passed. */
  const cacheEnv = Object.fromEntries(CACHE_ENV_KEYS.map(k => [k, envValue(k)]).filter(([, v]) => typeof v === 'string' && v.trim() !== '').map(([k, v]) => [k, v.trim().slice(0, 16)]));
  let primePending = false;
  /* v6.8.8.9 s4 (Gate A1). Cause (Ty's run of 12-14: the one first turn measured came right after the probe had restarted
     her; its warm read was "pending", nothing cached, 10,383 ms): a new worker held no stable start until a conversation's
     own warm read asked for it, and that turn arrived during the read. The launcher keeps the last stable start the page
     pinned for each profile (the system message and her tools; in memory only, never written) and has a new worker of that
     profile read it the moment it is ready, before any conversation starts. */
  const pinnedStarts = new Map();
  /* v6.8.8.10 s1 (0.3). Cause (Ty's 12-20 records: `warmRead.code` prime-busy on the first turn after a start): the read at
     readiness (pinAtReady) and the page's own warm read of the same stable start (qwenResponder prepare) are asked at the
     same moment, and the second was refused while the first read the very prompt it asked for. A warm read asked while one
     of the same messages and tools runs waits for it and is answered with its result (`shared`); a different one is still
     refused, one read at a time. */
  let primeInFlight = null;   // { key, pin, own, askers, stop, done: Promise<{ status, b }> }
  /* v6.9.1 s1 (0.2). Two causes. (a) A page that dropped its warm read (a turn began) ended only its own request: the worker
     read on, and the GPU with it (Ty's iPhone, January 2: 32 s beside her browser and her voice). A read nobody waits for any
     more is now stopped in the worker. (b) At a worker's start the launcher's own read of the last start it knew (pinAtReady)
     and the page's read of the start as it is now were asked together, and the page's, the one her next turn sends, was
     refused prime-busy. The page's ask is the one that counts: the launcher's own read of another start steps aside for it. */
  const PRIME_STOP_MS = 6000;   // the worker stops at its next chunk of 128 tokens; bounded, as its own wait for a turn is
  const stopPrime = async (flight) => {
    flight.stop ??= (async () => {
      for (const until = now() + PRIME_STOP_MS; primeInFlight === flight && now() < until;) {
        const r = await workerCall('/prime-yield', {}).catch(() => null), b = await r?.json().catch(() => null);
        if (!r || r.status === 404 || b?.yielding === true) break;   // told; or a worker that cannot be (its answer ends the read)
        await new Promise(go => { const t = setTimeout(go, 50); t.unref?.(); });   // the read was asked and has not begun
      }
    })();
    await flight.stop;
    await Promise.race([flight.done, new Promise(go => { const t = setTimeout(go, PRIME_STOP_MS); t.unref?.(); })]);
  };
  /** An asker of this read; the returned call says it waits no more. The last one to leave stops a read the launcher did not ask for itself. */
  const askPrime = (flight, res) => {
    flight.askers++;
    let here = true;
    const leave = () => { if (!here) return; here = false; flight.askers--; res?.off?.('close', gone); };
    const gone = () => { const answered = !!res?.writableEnded; leave(); if (!answered && flight.askers === 0 && primeInFlight === flight) void stopPrime(flight); };
    res?.on?.('close', gone);
    return leave;
  };
  const primeKeyOf = (messages, tools) => createHash('sha256').update(JSON.stringify([messages, tools ?? null])).digest('hex');
  async function pinAtReady(mine) {
    const end = now() + loadTimeoutMs;
    while (child === mine && now() < end) {
      await new Promise(r => { const t = setTimeout(r, 500); t.unref?.(); });
      if (child !== mine || !port) continue;
      const st = await status().catch(() => null);
      if (st?.state === 'failed') return;
      if (st?.state !== 'ready') continue;
      const start = pinnedStarts.get(profileKey);
      if (!start || primePending || activeRequest) return;
      primePending = true; primeStats.atReady = (primeStats.atReady ?? 0) + 1;
      let settle; const flight = primeInFlight = { key: primeKeyOf(start.messages, start.tools), pin: true, own: true, askers: 0, stop: null, done: new Promise(r => { settle = r; }) };
      try {
        const r = await workerCall('/prime', { messages: start.messages, ...(start.tools !== undefined ? { tools: start.tools } : {}), pin: true }, AbortSignal.timeout(120_000));
        const b = await r.json().catch(() => ({}));
        notePrime(start.messages, r.status, b); settle({ status: r.status, b });
        if (b?.error?.code === 'prime-unsupported') void noteWarmRefused(b.error.message);   // s10 (Z6)
      } catch { notePrime(start.messages, 503, { code: 'prime-interrupted' }); settle({ status: 503, b: { error: { code: 'prime-interrupted', message: 'The prime did not finish.' } } }); }
      finally { primePending = false; if (primeInFlight === flight) primeInFlight = null; }
      return;
    }
  }
  /* Checkpoint A (C5): onit-a read 0 warm reads although first turns arrived partly cached. The worker's counters live in
     the worker and start again at 0 with every worker start (LocAI stops Qwen when a conversation ends unless it is kept
     ready), so a probe run after the conversations read an empty worker. These live in the launcher, per LocAI start:
     every warm read asked for, how it ended, and how many times the worker was started. Numbers only. */
  /* v6.8.8.9 s7 (G1): `codes` counts every warm read that was not read by its code, so "failed" says which. */
  const primeStats = { asked: 0, read: 0, remembered: 0, yielded: 0, refusedBusy: 0, refusedNotReady: 0, failed: 0, systemOnly: 0, withHistory: 0, workerStarts: 0, lastAt: null, lastMs: null, lastBoundaryTokens: null, lastCachedTokens: null, codes: {}, lastCode: null };
  const notePrime = (messages, status, b) => {
    primeStats.asked++;
    const code = b?.code ?? b?.error?.code;
    if (status === 200) { if (b?.remembered === true) primeStats.remembered++; else { primeStats.read++; primeStats[messages.length > 1 ? 'withHistory' : 'systemOnly']++; }
      primeStats.lastAt = now(); primeStats.lastMs = Number.isFinite(b?.ms) ? Math.round(b.ms) : null; primeStats.lastBoundaryTokens = Number.isFinite(b?.boundaryTokens) ? b.boundaryTokens : null; primeStats.lastCachedTokens = Number.isFinite(b?.cachedPromptTokens) ? b.cachedPromptTokens : null; }
    if (status !== 200) { const c = typeof code === 'string' && code ? code.slice(0, 40) : `http-${status}`; primeStats.codes[c] = (primeStats.codes[c] ?? 0) + 1; primeStats.lastCode = c; }
    if (status === 200) { /* counted above */ }
    else if (code === 'prime-yielded') primeStats.yielded++;
    else if (code === 'busy' || code === 'busy-generating' || code === 'prime-busy') primeStats.refusedBusy++;
    else if (code === 'not-ready' || code === 'restarting') primeStats.refusedNotReady++;
    else primeStats.failed++;
  };
  /* v6.8.8.9 s10 (Z6): a warm read refused as unsupported writes a load-record row with the worker's feature states at that
     moment (read from its health then). One row per worker and reason: the page asks a warm read at every conversation start
     and after each reply, and 50 rows of the same refusal would push the load rows out of the record. */
  const warmRefusedSeen = new Set();
  async function noteWarmRefused(reason) {
    const k = `${child?.pid ?? launchedAt}|${String(reason ?? '')}`;
    if (!child || warmRefusedSeen.has(k)) return;
    warmRefusedSeen.add(k);
    let health = null;
    try { const r = await workerCall('/health'); if (r.ok) health = await r.json(); } catch { /* recorded without the states */ }
    loads.warmRefused({ profile: profileKey, health: health?.protocol === QWEN_PROTOCOL ? health : null, reason });
  }
  /* v6.8.8.9 s10 (Z6): her kept start, healed once. A worker that comes up without it (its prefix cache off: the load's own
     probe failed, or a completed check of her real start failed; a check that errs or is cut short no longer turns it off)
     has the worker's own reason written to the load record (`reload`) and is loaded once more, once per profile per launcher
     start. If the second load is the same, it stays, and the status's `keptStart` gives the selector its line and reason. A
     turn in flight is never interrupted: the reload waits until no reply, warm read, launch or stop is running. It is the
     launcher healing its own load, not a launch or stop from anyone: it is done while a seat hold is open too, for the profile
     loaded then (while a hold is open only the hold's owner can have seated it), and it is dropped if the seat changes. While
     it waits or runs, `keptStart.reloading` says so and a new reply is refused `restarting` once it runs. */
  const keptReloaded = new Set();
  let keptReload = null;   // { profile, at, why, state: 'waiting' | 'reloading' }
  const keptStartOf = (health) => {
    const pc = health?.features?.prefixCache;
    if (!pc || typeof pc !== 'object' || typeof pc.enabled !== 'boolean') return { on: null, why: null };
    return { on: pc.enabled, why: typeof pc.reason === 'string' ? pc.reason.slice(0, 240) : null };
  };
  function watchKeptStart(health) {
    // A real runtime's load only (its identity says fixture: false): a labelled fixture's features are scripted, so loading it
    // again can only give the same.
    if (!child || health?.state !== 'ready' || health?.identity?.fixture !== false || keptReload || keptReloaded.has(profileKey) || keptStartOf(health).on !== false) return;
    keptReloaded.add(profileKey);
    loads.reload({ profile: profileKey, health });
    keptReload = { profile: profileKey, at: now(), why: keptStartOf(health).why, state: 'waiting' };
    void reloadWhenIdle(child, profileKey);
  }
  async function reloadWhenIdle(mine, key) {
    const busy = () => activeRequest || primePending || launchPending || stopping;
    while (child === mine && profileKey === key && busy()) await new Promise(r => { const t = setTimeout(r, 100); t.unref?.(); });
    if (child !== mine || profileKey !== key) { keptReload = null; return; }
    keptReload.state = 'reloading';
    const mark = { at: now(), cause: 'kept-start-reload' };
    if (!restartPending) restartPending = mark;
    try { await stop('kept-start-reload'); if (profileKey === key) await launch(measureInterval); }
    finally { if (restartPending === mark) restartPending = null; keptReload = null; }
  }
  let child = null, token = '', port = null, launchedAt = null, readyObservedAt = null, lastError = null, launchPending = null, stopping = null, readinessTimer = null;
  const streams = new Set();
  const cancelledRequests = new Set();
  let activeRequest = null;
  let clipSource = null;   // v6.8.8.9 s8 (A3): (turnId, ms) => { format, data, ms } | null, set by the launcher's services
  /* v6.8.6.3 Gate A: restarts the launcher made by itself, and the one it has scheduled. */
  const restarts = [];
  let restartTimer = null, restartPending = null;
  function scheduleRestart(cause) {
    if (!autoRestart || restartTimer) return false;
    // Z3: an automatic restart is not the hold's owner: refused while a check holds the seat, and recorded.
    if (seatHold.held()) { restarts.push({ at: now(), cause, outcome: 'seat-held' }); if (restarts.length > 20) restarts.shift(); return false; }
    const t = now(), recent = restarts.filter(r => t - r.at < AUTO_RESTART_WINDOW_MS && r.outcome !== 'limit-reached');
    if (recent.length >= AUTO_RESTART_LIMIT) { restarts.push({ at: t, cause, outcome: 'limit-reached' }); if (restarts.length > 20) restarts.shift(); return false; }
    restartPending = { at: t, cause };
    restartTimer = setTimeout(async () => {
      restartTimer = null;
      const row = { at: now(), cause, outcome: 'started' };
      const r = await launch().catch(() => ({ code: 500 }));
      row.outcome = r.code === 202 ? (r.body?.already ? 'already-running' : 'started') : 'failed';
      restarts.push(row); if (restarts.length > 20) restarts.shift();
      restartPending = null;
    }, autoRestartDelayMs);
    restartTimer.unref?.();
    return true;
  }
  const cancelRestart = () => { if (restartTimer) { clearTimeout(restartTimer); restartTimer = null; restartPending = null; } };
  /* v6.8.5.1 — the single image slot (see header). `lastDiscard` keeps facts about the last image, never its bytes. */
  let slot = null, lastDiscard = null;
  function discardImage(reason) {
    if (!slot) return false;
    clearTimeout(slot.timer); slot.bytes.fill(0);
    lastDiscard = { reason, at: now(), source: slot.source, bytes: slot.bytes.length };
    slot = null; return true;
  }
  function holdImage({ bytes, format, source, meta = {} }) {
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > IMAGE_MAX_BYTES) throw new Error('The capture must be 1 byte to 6 MB.');
    if (!IMAGE_MAGIC[format] || !IMAGE_MAGIC[format].every((b, i) => bytes[i] === b)) throw new Error('The capture is not a JPEG or PNG image.');
    // v6.8.8.2 R2: `given`, a picture Ty handed her ("Ask TIA" on a dropped image), takes the same slot, hash and expiry.
    if (source !== 'camera' && source !== 'screen' && source !== 'given') throw new Error('Only camera and screen captures, or a picture you gave TIA, can be shown to her.');
    discardImage('replaced');
    const ref = `img-${randomBytes(9).toString('hex')}`, at = now();
    const timer = setTimeout(() => { if (slot?.ref === ref) discardImage('expired'); }, IMAGE_SLOT_TTL_MS); timer.unref?.();
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    slot = { ref, bytes, format, source, meta, at, expiresAt: at + IMAGE_SLOT_TTL_MS, timer, sha256, confirmed: false };
    return { imageRef: ref, expiresAt: slot.expiresAt, sha256 };
  }
  /** The owner's "Show TAI this image": binds the slot to the hash of the preview the owner saw. Fails closed. */
  function confirmImage(ref, sha256) {
    if (!slot || slot.ref !== ref) return { code: 410, body: { error: 'That capture expired, was replaced or was discarded; nothing was shown to TIA.', code: 'image-expired' } };
    if (now() > slot.expiresAt) { discardImage('expired'); return { code: 410, body: { error: 'That capture expired; nothing was shown to TIA.', code: 'image-expired' } }; }
    if (typeof sha256 !== 'string' || !SHA256.test(sha256) || sha256 !== slot.sha256) { discardImage('preview-mismatch'); return { code: 409, body: { error: 'The image you saw does not match the capture; it was discarded and nothing was shown to TIA.', code: 'image-mismatch' } }; }
    slot.confirmed = true;
    return { code: 200, body: { ok: true, confirmed: true, expiresAt: slot.expiresAt } };
  }
  /** Single use: the slot is gone whether or not the request that took it succeeds. Only a confirmed slot, same hash. */
  function takeImage(ref, sha256) {
    if (!slot || slot.ref !== ref) return { error: 'image-expired' };
    const mine = slot; clearTimeout(mine.timer); slot = null;
    const drop = (reason) => { mine.bytes.fill(0); lastDiscard = { reason, at: now(), source: mine.source, bytes: mine.bytes.length }; };
    if (now() > mine.expiresAt) { drop('expired'); return { error: 'image-expired' }; }
    if (!mine.confirmed) { drop('not-confirmed'); return { error: 'image-not-confirmed' }; }
    if (sha256 !== mine.sha256) { drop('preview-mismatch'); return { error: 'image-mismatch' }; }
    lastDiscard = { reason: 'sent-to-model', at: now(), source: mine.source, bytes: mine.bytes.length };
    return { image: mine };
  }
  /** Looks are offered only while a real (or, in tests, labelled fixture) worker has passed its vision check in this process. */
  async function visionReady() {
    const s = await status();
    const check = s.health?.visionCheck ?? null;
    if (s.state !== 'ready') return { ready: false, reason: 'Start Qwen first; nothing was captured.' };
    if (!check) return { ready: false, reason: 'Run the vision readiness check first; nothing was captured.' };
    if (!check.passed) return { ready: false, reason: 'Qwen did not pass its vision readiness check, so TIA cannot look; nothing was captured.' };
    return { ready: true, fixture: check.fixture === true || s.health?.identity?.fixture === true };
  }

  let lastRoom = null;
  function noteFailedStart({ code, step, message, secondsIn, room: r, fromWorker = false }) {
    const at = now();
    failedStarts.set(profileKey, { profile: profileKey, label: profile?.label ?? profileKey, code, step, message: String(message ?? '').slice(0, 300),
      secondsIn: Number.isFinite(secondsIn) ? secondsIn : launchedAt != null && step !== 'check' && step !== 'room' ? round1((at - launchedAt) / 1000) : 0, at, lines: workerLines.slice(-20), ...(r ? { room: r } : {}), ...(fromWorker ? { fromWorker: true } : {}) });
  }
  /** 0.6: the room reading at a launch: memory, macOS's pressure and her need. With pressure not normal LocAI still frees what
   *  is its own (an idle document worker); her prefix cache is never lowered on this reading. Never throws, never refuses. */
  async function roomAt(p, when) {
    let m = null; try { m = room.memoryNow ? await room.memoryNow() : null; } catch { m = null; }
    const freed = [];
    if (when === 'launch' && m && PRESSURE_TIGHT.includes(m.pressure) && room.freeIdle) {
      const f = await Promise.resolve().then(() => room.freeIdle()).catch(() => []);
      if (Array.isArray(f) && f.length) freed.push(...f.map(x => String(x).slice(0, 40)));
    }
    const reading = { at: now(), when, availableMb: Number.isFinite(m?.availableMb) ? Math.round(m.availableMb) : -1, pressure: typeof m?.pressure === 'string' ? m.pressure.slice(0, 20) : 'unknown', needGb: Number.isFinite(p?.memoryGb) ? p.memoryGb : null, ...(freed.length ? { freed } : {}), known: !!m };
    return { ...reading, note: when === 'launch' ? roomNote(p, reading) : null };
  }
  const workerCall = async (path, body, signal, timeoutMs = 4000) => {
    if (!child || !port) throw new Error('Qwen worker is not listening.');
    return fetchImpl(`http://127.0.0.1:${port}${path}`, {
      method: body === undefined ? 'GET' : 'POST', headers: { 'X-LocAI-Worker-Token': token, 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: signal ?? AbortSignal.timeout(timeoutMs),
    });
  };
  async function status() {
    let health = null;
    if (child && port) {
      try { const r = await workerCall('/health'); if (r.ok) health = await r.json(); } catch { /* explicit starting/unreachable below */ }
      if (health?.protocol !== QWEN_PROTOCOL) health = null;
    }
    if (health?.state === 'ready' || health?.state === 'failed') { clearTimeout(readinessTimer); readinessTimer = null; }
    if (health?.state === 'ready' && readyObservedAt === null) {
      readyObservedAt = now(); failedStarts.delete(profileKey);
      // 0.6: the reading again at ready, beside the launch's
      const at = lastRoom, p = profile; if (at && p && at.profile === p.key) void roomAt(p, 'ready').then(r => { if (lastRoom === at) lastRoom = { ...at, ready: r }; });
    }
    if (health?.state === 'ready' && child) loads.observe(health, { workerId: child.pid ?? launchedAt, profile: profileKey, launchedAt, readyAt: readyObservedAt, room: lastRoom?.profile === profileKey ? lastRoom.launch : null });
    if (health?.state === 'ready' && child) watchKeptStart(health);   // s10 (Z6)
    if (health?.state === 'failed' && health.error && !failedStarts.get(profileKey)?.fromWorker) noteFailedStart({ code: String(health.error.code ?? 'runtime-unavailable').slice(0, 40), step: ['load', 'self-check', 'probes'].includes(health.error.step) ? health.error.step : 'load', message: String(health.error.message ?? '').slice(0, 300), secondsIn: Number.isFinite(health.error.secondsIn) ? health.error.secondsIn : undefined, fromWorker: true });
    if (activeRequest && cancelledRequests.has(activeRequest) && health && health.activeRequestId !== activeRequest) {
      cancelledRequests.delete(activeRequest); activeRequest = null;
    }
    return { state: child ? health?.state ?? 'starting' : lastError ? 'failed' : 'stopped', owned: !!child, pid: child?.pid ?? null,
      configured: { python, pythonExists: existsSync(python), modelPath, modelExists: existsSync(join(modelPath, 'config.json')), modelId: profile?.id ?? null,
        profile: profileKey, profileKnown: !!profile, label: profile?.label ?? null, profiles: installedProfiles(),
        contextTokens: profile?.contextTokens ?? null, runtime: profile?.runtime ?? null, runtimeVersion: profile?.runtimeVersion ?? null, configuredPort, cache: { ...cacheEnv }, measureInterval: child ? measureInterval : null },
      port, launchedAt, readyObservedAt, coldStartMs: readyObservedAt !== null ? readyObservedAt - launchedAt : null, health,
      lastError: health?.error ?? lastError, cancels: cancels.slice(-12),
      restarts: restarts.slice(-10), restarting: restartPending ? { ...restartPending } : null,
      /* s10 (Z6): her kept start for the seated profile: on (true / false / null: not reported), the worker's reason, whether
         this profile was already loaded once more for it in this launcher start, and a reload waiting or running. */
      keptStart: { ...keptStartOf(health), reloaded: keptReloaded.has(profileKey), ...(keptReload?.profile === profileKey ? { reloading: keptReload.state } : {}) },
      seatHold: seatHold.view(), seatHoldEnded: seatHold.lastEnded(), primeStats: { ...primeStats, codes: { ...primeStats.codes } },
      failedStarts: Object.fromEntries(failedStarts), lastRoom, lastStop, workerLines: workerLines.slice(-20),
      vision: { check: health?.visionCheck ?? null, limits: health?.image ?? null,
        pending: slot ? { source: slot.source, expiresAt: slot.expiresAt, width: slot.meta.width ?? null, height: slot.meta.height ?? null, confirmed: slot.confirmed } : null, lastDiscard } };
  }
  /** v6.8.8.9 s2 (F2): where a finished reply's numbers are written (the launcher's use log; null: nowhere). */
  let useSink = null;
  /** A4: the interval the running worker was started with for a measure (null: the configured setting). */
  let measureInterval = null;
  async function launchOnce(interval = null) {
    if (child) return { code: 202, body: { ok: true, already: true } };
    if (!Number.isInteger(configuredPort) || (configuredPort !== 0 && (configuredPort < 1024 || configuredPort > 65535)))
      return { code: 422, body: { error: 'LOCAI_QWEN_PORT must be 0 (automatic) or an unprivileged port.' } };
    if (!profile)
      return { code: 422, body: { error: `No local model profile named "${profileKey}" in scripts/local-models.json; nothing was started.` } };
    if (!existsSync(python) || !existsSync(join(modelPath, 'config.json'))) {
      noteFailedStart({ code: 'missing', step: 'check', message: `${profile.label}'s ${!existsSync(python) ? 'Python' : 'model folder'} is not on this Mac; nothing was installed or downloaded.` });
      return { code: 424, body: { error: 'The configured Qwen interpreter/model is missing. Set LOCAI_QWEN_PYTHON and LOCAI_QWEN_MODEL_PATH; nothing was installed or downloaded.', code: 'missing' } };
    }
    const fit = await roomAt(profile, 'launch');   // 0.6: read and kept, never a refusal
    lastRoom = { profile: profile.key, launch: fit, ready: null };
    if (configuredPort && await portAnswers(configuredPort))
      return { code: 409, body: { error: 'The configured port is occupied. The unrelated process was left alone; use port 0 for automatic selection.' } };
    token = randomBytes(24).toString('hex'); port = null; lastError = null; launchedAt = now(); primeStats.workerStarts++; readyObservedAt = null;
    try {
      child = spawnImpl(python, [join(selfRoot, 'scripts/locai-qwen-worker.py')], { cwd: selfRoot, stdio: ['ignore', 'pipe', 'pipe'], detached: false,
        env: { PATH: process.env.PATH, HOME: process.env.HOME, LOCAI_WORKER_TOKEN: token, LOCAI_WORKER_PORT: String(configuredPort), LOCAI_QWEN_MODEL_PATH: modelPath, LOCAI_LOCAL_MODEL: profile.key,
          HF_HUB_OFFLINE: '1', TRANSFORMERS_OFFLINE: '1', HF_HUB_DISABLE_TELEMETRY: '1', PYTHONUNBUFFERED: '1', ...cacheEnv,
          ...(interval ? { LOCAI_QWEN_APC_CHECKPOINT_INTERVAL: String(interval) } : {}) } });
      measureInterval = interval;
    } catch { child = null; noteFailedStart({ code: 'spawn', step: 'start', message: `${profile.label}'s Python could not be started.` }); return { code: 500, body: { error: 'Qwen interpreter could not be started.' } }; }
    workerLines = [];
    const mine = child;
    mine.on('error', (e) => { if (child === mine) { child = null; port = null; lastError = { code: 'spawn', message: `Qwen process failed (${e.code ?? 'error'}).` }; } });
    mine.stdout?.on('error', () => {}); mine.stderr?.on('error', () => {});
    // Library warnings can include local paths: kept here (0.2) as the last 20 lines, the home folder as ~, never in receipts.
    // The worker prints no prompt text (its only print is the protocol line); this is the runtime's own output.
    createInterface({ input: mine.stderr }).on('line', (l) => { if (child !== mine) return; workerLines.push(workerLine(l)); if (workerLines.length > 20) workerLines.shift(); });
    const lines = createInterface({ input: mine.stdout });
    lines.on('line', line => {
      if (child !== mine || line.length > 2048) return;
      try { const j = JSON.parse(line); if (j.protocol === QWEN_PROTOCOL && Number.isInteger(j.port) && j.port > 1023 && j.port <= 65535) port = j.port; } catch { /* non-protocol library output */ }
    });
    mine.on('exit', (code, signal) => {
      lines.close();
      if (child !== mine) return;
      child = null; port = null; clearTimeout(readinessTimer); readinessTimer = null;
      discardImage('worker-exited');
      const wasReady = readyObservedAt !== null;
      if (code !== 0 && signal !== 'SIGTERM') {
        lastError = { code: 'crash', message: `Qwen process exited (${signal ?? code}). No fallback occurred.` };
        if (!wasReady) noteFailedStart({ code: signal === 'SIGKILL' ? 'killed' : 'exited', step: 'load', message: signal === 'SIGKILL' ? `${profile?.label ?? 'The local model'} was stopped by macOS while loading (signal 9).` : `${profile?.label ?? 'The local model'} stopped while loading (code ${code ?? signal}).` });
        // v6.8.6.3 Gate A: a worker that had been ready restarts by itself (bounded); the message says which.
        if (wasReady && !stopping && scheduleRestart('crash')) lastError.message += ' LocAI is restarting it.';
        else lastError.message += ' Restart it explicitly.';
      }
      for (const ctl of streams) ctl.abort();
    });
    readinessTimer = setTimeout(() => { if (child === mine) { lastError = { code: 'readiness-timeout', message: 'Qwen did not establish readiness within the loading deadline.' }; noteFailedStart({ code: 'readiness-timeout', step: 'load', message: `${profile.label} did not finish loading within ${Math.round(loadTimeoutMs / 1000)} s.` }); void stop('readiness-timeout', true); } }, loadTimeoutMs);
    readinessTimer.unref?.();
    void pinAtReady(mine);   // A1
    return { code: 202, body: { ok: true, starting: true, room: fit, ...(fit.note ? { roomNote: fit.note } : {}) } };
  }
  function launch(interval = null) {
    cancelRestart();   // an explicit (or the scheduled) launch replaces any pending auto-restart
    if (stopping) return stopping.then(() => launch(interval));
    if (launchPending) return launchPending;
    launchPending = launchOnce(interval).finally(() => { launchPending = null; });
    return launchPending;
  }
  /** 0.5: the worker's process is gone (asked, then SIGTERM, then SIGKILL; each bounded). Never throws. */
  let lastStop = null;
  async function waitGone(proc) {
    const exited = () => proc.exitCode !== null || proc.signalCode !== null;
    const wait = (ms) => exited() ? Promise.resolve(true) : new Promise(resolve => { const t = setTimeout(() => resolve(exited()), ms); proc.once('exit', () => { clearTimeout(t); resolve(true); }); });
    if (await wait(STOP_ASK_MS)) return { gone: true, by: 'asked' };
    try { proc.kill('SIGTERM'); } catch { /* already exited */ }
    if (await wait(STOP_TERM_MS)) return { gone: true, by: 'sigterm' };
    try { proc.kill('SIGKILL'); } catch { /* gone */ }
    return { gone: await wait(STOP_KILL_MS), by: 'sigkill' };
  }
  async function stop(reason = 'owner-stop', retainError = false) {
    if (reason !== 'cancel-timeout') cancelRestart();   // an owner stop (or shutdown) is never undone by an auto-restart
    if (stopping) return stopping;
    stopping = (async () => {
      if (launchPending) await launchPending;
      const mine = child, wasReadyAtStop = readyObservedAt !== null;
      clearTimeout(readinessTimer); readinessTimer = null;
      for (const ctl of streams) ctl.abort();
      discardImage('worker-stopped');
      if (!mine) return { code: 200, body: { ok: true, stopped: false } };
      try { await workerCall('/shutdown', {}, undefined, 1000); } catch { /* owned signal fallback */ }
      /* v6.8.8.9 s6 (0.5). Cause: the stop waited 1.5 s, signalled the worker and returned without waiting for its exit, so a
         switch could load the second model while the first still held its memory. The stop now waits for the process to be
         gone: asked (1.5 s), then SIGTERM (STOP_TERM_MS), then SIGKILL (STOP_KILL_MS); a launch after it starts only then. */
      const t0 = now();
      const gone = await waitGone(mine);
      lastStop = { at: t0, ms: now() - t0, gone: gone.gone, by: gone.by, reason };
      if (child === mine) { child = null; port = null; }
      activeRequest = null; cancelledRequests.clear();
      if (!retainError) lastError = null;
      // v6.8.6.3 Gate A: the last-resort safeguard stopped a worker that had been ready: bring it back quietly.
      if (reason === 'cancel-timeout' && wasReadyAtStop && lastError && scheduleRestart('cancel-timeout'))
        lastError = { ...lastError, message: `${lastError.message.replace(/ Restart locally; no fallback\.$/, '')} LocAI is restarting it; no fallback.` };
      return { code: 200, body: { ok: true, stopped: true, reason } };
    })().finally(() => { stopping = null; });
    return stopping;
  }
  // v6.8.6.2 Gate S R1 (SESSION-01): every cancellation is kept (request id, cause, timings, outcome) so a safety stop can
  // be correlated with what asked for it. The safeguard itself is unchanged: a generation still running (or a worker
  // that no longer answers /health) after the grace period stops the owned worker; nothing falls back to a provider.
  const cancels = [];
  async function cancel(requestId, cause = 'browser') {
    if (typeof requestId !== 'string' || requestId !== activeRequest) {
      if (typeof requestId === 'string') { cancels.push({ at: now(), requestId: requestId.slice(0, 100), cause, outcome: 'not-active' }); if (cancels.length > 50) cancels.shift(); }
      return { code: 200, body: { ok: true, matched: false } };
    }
    if (cancelledRequests.has(requestId)) return { code: 200, body: { ok: true, matched: true, already: true } };   // one grace timer per request
    cancelledRequests.add(requestId);
    const row = { at: now(), requestId: requestId.slice(0, 100), cause, outcome: 'asked', workerAckMs: null, stoppedAfterMs: null };
    cancels.push(row); if (cancels.length > 50) cancels.shift();
    let matched = false;
    const t0 = now();
    try { const r = await workerCall('/cancel', { requestId }); matched = r.ok; row.workerAckMs = now() - t0; } catch { /* grace period below */ }
    const mine = child;
    const expire = async () => {
      if (child !== mine || activeRequest !== requestId) { if (row.outcome === 'asked') { row.outcome = 'stopped'; row.stoppedAfterMs = now() - row.at; } return; }
      const s = await status();
      // v6.8.6.3 Gate A (§3.1): a worker that proved it can abort a prefill, and still reports prefilling this request,
      // stops at its next chunk boundary: wait for it (bounded) instead of stopping the worker. Recorded on the row.
      if (s.health?.activeRequestId === requestId && s.health.phase === 'prefill' && s.health.features?.prefillAbort?.enabled === true && now() - row.at < cancelGraceMs + prefillGraceMs) {
        row.prefillWaitMs = now() - row.at - cancelGraceMs;
        const again = setTimeout(expire, 250); again.unref?.(); return;
      }
      if (s.health?.activeRequestId === requestId || !s.health) {
        row.outcome = s.health ? 'still-generating-after-grace' : 'health-unanswered-after-grace';
        lastError = { code: 'cancel-timeout', message: `Generation did not stop within the cancellation grace period (${cancelGraceMs} ms; cause: ${cause}; ${s.health ? 'still generating' : 'the worker did not answer its health check'}); the owned worker was stopped. Restart locally; no fallback.`, requestId: requestId.slice(0, 100), cause };
        void stop('cancel-timeout', true);
      } else { row.outcome = 'stopped'; row.stoppedAfterMs = now() - row.at; }
    };
    const timer = setTimeout(expire, cancelGraceMs); timer.unref?.();
    return { code: 200, body: { ok: true, matched } };
  }

  async function handle(url, req, json, res) {
    if (!url.pathname.startsWith('/tai/local/')) return false;
    const loadsRoute = url.pathname === '/tai/local/loads';
    const get = url.pathname === '/tai/local/status' || loadsRoute;
    const g = guardRequest(req, { mutating: !get });
    if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const holdId = holdIdOf(req);   // Z3: the owner's calls name its hold and keep it alive
    seatHold.touch(holdId);
    // 0.2: the load record's last rows (numbers, codes and the worker's short reasons), for the probe and Diagnostics.
    if (loadsRoute) { json(200, { rows: loads.rows(Number(url.searchParams.get('limit')) || 10) }); return true; }
    if (get) { json(200, await status()); return true; }
    /* v6.8.8.9 s7 (A2): a generate may carry one clip (16 kHz mono 16-bit, at most 30 s: about 1.3 MB as base64), measured
       only in this session (the probe's gemma-audio); every other request keeps the 256 KB bound. */
    const { body, error } = await readBoundedJson(req, url.pathname === '/tai/local/generate' ? GENERATE_MAX_JSON : undefined);
    if (error) { json(error === 'too-large' ? 413 : 400, { error: 'Invalid or oversized local intelligence request.' }); return true; }
    if (url.pathname === '/tai/local/hold') {
      // Z3: the hold's two calls. Open: { action: 'open', by }; close: { action: 'close', id }.
      if (body?.action === 'open') { const r = seatHold.open(body?.by); json(r.ok ? 200 : r.code === 'seat-held' ? SEAT_HELD_STATUS : 422, r); return true; }
      if (body?.action === 'close') { json(200, seatHold.close(body?.id)); return true; }
      json(422, { ok: false, error: 'A seat hold is { action: "open", by } or { action: "close", id }.' }); return true;
    }
    if ((url.pathname === '/tai/local/launch' || url.pathname === '/tai/local/stop') && !seatHold.allows(holdId)) { json(SEAT_HELD_STATUS, seatHeldBody(seatHold.view())); return true; }
    if (url.pathname === '/tai/local/launch') {
      // A4: a measure's interval, one of three; anything else is refused before anything starts.
      const interval = body?.checkpointInterval ?? null;
      if (interval !== null && !MEASURE_CHECKPOINT_INTERVALS.includes(interval)) { json(422, { error: `checkpointInterval must be one of ${MEASURE_CHECKPOINT_INTERVALS.join(', ')}.` }); return true; }
      // G2: the profile his choice names; another than the running one stops it first (one local model at a time).
      const want = body?.profile ?? null;
      if (want !== null && (typeof want !== 'string' || !LOCAL_MODELS.profiles.some(p => p.key === want))) { json(422, { error: 'No local model profile by that key in scripts/local-models.json; nothing was started.', code: 'profile-unknown' }); return true; }
      if (want !== null && want !== profileKey) { await stop('switch-model'); select(want); }
      const r = await launch(interval); json(r.code, { ...r.body, profile: profileKey }); return true;
    }
    if (url.pathname === '/tai/local/stop') { const r = await stop(); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/local/cancel') { const r = await cancel(body?.requestId, CANCEL_CAUSES.has(body?.cause) ? body.cause : 'browser'); json(r.code, r.body); return true; }
    if (url.pathname === '/tai/local/vision/confirm') {
      const ref = body?.imageRef;
      if (typeof ref !== 'string' || !IMAGE_REF.test(ref)) { json(422, { error: 'A capture reference is required.' }); return true; }
      const r = confirmImage(ref, body?.sha256); json(r.code, r.body); return true;
    }
    if (url.pathname === '/tai/local/vision/discard') {
      const ref = typeof body?.imageRef === 'string' && slot?.ref === body.imageRef;
      json(200, { ok: true, discarded: ref ? discardImage('owner-discarded') : false }); return true;
    }
    if (url.pathname === '/tai/local/vision-check') {
      if (!child || !port) { json(503, { error: `${profile?.label ?? 'The local model'} is not ready; start it first.` }); return true; }
      if (activeRequest) { json(409, { error: 'Qwen is answering; try the check when it is idle.' }); return true; }
      try { const r = await workerCall('/vision-check', {}, undefined, 180_000); json(r.status, await r.json().catch(() => ({ error: 'The vision check returned no result.' }))); }
      catch { json(503, { error: 'The vision check did not finish; nothing fell back to a provider.' }); }
      return true;
    }
    if (url.pathname === '/tai/local/prime') {
      // v6.8.7.4 Gate 2: read the start of the next turn (the system message, optionally the conversation so far ending
      // with TAI's reply) into Qwen's prefix cache while idle. Never while a reply is being written; a reply that arrives
      // during a prime stops it in the worker (the turn wins). Answers numbers only: no text is generated for anyone.
      const asked = Array.isArray(body?.messages) ? body.messages : [];
      if (!child || !port) { notePrime(asked, 503, { code: 'not-ready' }); json(503, { ok: false, error: `${profile?.label ?? 'The local model'} is not ready; nothing was primed.`, code: restartPending ? 'restarting' : 'not-ready' }); return true; }
      if (activeRequest) { notePrime(asked, 409, { code: 'busy-generating' }); json(409, { ok: false, error: 'Qwen is answering; nothing was primed.', code: 'busy-generating' }); return true; }
      const messages = body?.messages;
      // 0.3: the answer to a warm read, from the worker's status and body (shared with a read of the same start).
      const answer = (status, b, extra = {}) => {
        const answeredBy = typeof b?.profile === 'string' ? { profile: b.profile.slice(0, 40) } : {};   // s10 (Z3): the profile that answered
        if (status >= 200 && status < 300) json(200, { ok: true, ...answeredBy, remembered: b.remembered === true, promptTokens: b.promptTokens, cachedPromptTokens: b.cachedPromptTokens, boundaryTokens: b.boundaryTokens, exactBoundary: b.exactBoundary, ms: b.ms, ...(b.pinned === true ? { pinned: true } : {}), ...extra });
        else json(status, { ok: false, ...answeredBy, error: b?.error?.message ?? 'Qwen refused the prime.', code: b?.error?.code ?? 'prime-refused', ...extra });
      };
      if (primePending) {
        const f = primeInFlight;
        if (f && !f.stop && Array.isArray(messages) && f.key === primeKeyOf(messages, body.tools) && (f.pin || body.pin !== true)) {
          const leave = askPrime(f, res); try { const { status, b } = await f.done; answer(status, b, { shared: true }); primeStats.shared = (primeStats.shared ?? 0) + 1; } finally { leave(); }
          return true;
        }
        // v6.9.1 s1 (0.2): the launcher's own read, or one nobody waits for any more, steps aside for this one.
        if (f && (f.own || f.stop)) { if (f.own) primeStats.steppedAside = (primeStats.steppedAside ?? 0) + 1; await stopPrime(f); }
        if (res?.destroyed) return true;   // a turn began meanwhile and the page dropped this ask: nobody waits for it, so it is not read
        if (activeRequest) { notePrime(asked, 409, { code: 'busy-generating' }); json(409, { ok: false, error: 'Qwen is answering; nothing was primed.', code: 'busy-generating' }); return true; }
      }
      if (primePending) {
        notePrime(asked, 409, { code: 'prime-busy' }); json(409, { ok: false, error: 'A prime is already running.', code: 'prime-busy' }); return true;
      }
      if (!Array.isArray(messages) || !messages.length || messages.length > 63 || messages[0]?.role !== 'system') { json(422, { ok: false, error: 'A prime is { messages: [{ role: "system", content }, …] }.', code: 'prime-messages' }); return true; }
      primePending = true;
      let settle; const flight = primeInFlight = { key: primeKeyOf(messages, body.tools), pin: body.pin === true, own: false, askers: 0, stop: null, done: new Promise(r => { settle = r; }) };
      const leave = askPrime(flight, res);
      const ctl = new AbortController(); streams.add(ctl);
      const timer = setTimeout(() => ctl.abort(), 120_000); timer.unref?.();
      try {
        // v6.8.8.9 s1 Gate B (B7): the tools the next turn will offer go with its prime, so the prefix it reads is that turn's.
        const r = await workerCall('/prime', { messages, ...(body.tools !== undefined ? { tools: body.tools } : {}), ...(body.pin === true ? { pin: true } : {}) }, ctl.signal);   // v6.8.8.9 s3 (A1): the stable start, kept
        const b = await r.json().catch(() => ({}));
        notePrime(messages, r.status, b); settle({ status: r.status, b });
        if (r.ok && body.pin === true) pinnedStarts.set(profileKey, { messages, tools: body.tools });   // v6.8.8.9 s4 (A1)
        answer(r.status, b);   // (Z6) a refusal as unsupported is recorded with the worker's states, below
        if (b?.error?.code === 'prime-unsupported') void noteWarmRefused(b.error.message);
      } catch { notePrime(messages, 503, { code: 'prime-interrupted' }); settle({ status: 503, b: { error: { code: 'prime-interrupted', message: 'The prime did not finish; nothing fell back to a provider.' } } }); json(503, { ok: false, error: 'The prime did not finish; nothing fell back to a provider.', code: 'prime-interrupted' }); }
      finally { clearTimeout(timer); streams.delete(ctl); leave(); primePending = false; if (primeInFlight === flight) primeInFlight = null; }
      return true;
    }
    if (url.pathname !== '/tai/local/generate') { json(404, { error: 'Unknown local intelligence route.' }); return true; }
    if (keptReload?.state === 'reloading') { json(503, { error: `${profile?.label ?? 'The local model'} is loading again to keep her start; try again in a moment.`, code: 'restarting' }); return true; }   // s10 (Z6)
    if (!res || !child || !port) { json(503, { error: restartPending ? `${profile?.label ?? 'The local model'} is restarting; try again in a moment.` : `${profile?.label ?? 'The local model'} is not ready; explicitly start the local session.`, code: restartPending ? 'restarting' : 'not-ready' }); return true; }
    // v6.8.6.3 Gate A (§3.1): one in-flight generation; a new request from the same conversation supersedes the old one
    // cleanly. It names the request it replaces (`supersedes`): if that one is still running it is cancelled once (cause
    // "superseded"), and a cancelled request is waited for (bounded) instead of refusing the new one as busy. Anything
    // else still gets the one-at-a-time refusal.
    if (activeRequest && typeof body?.supersedes === 'string' && body.supersedes === activeRequest && !cancelledRequests.has(activeRequest)) void cancel(activeRequest, 'superseded');
    if (activeRequest && cancelledRequests.has(activeRequest)) {
      const until = now() + drainWaitMs;
      while (activeRequest && cancelledRequests.has(activeRequest) && now() < until && child) { await new Promise(r => setTimeout(r, 50)); await status(); }
      if (!child || !port) { json(503, { error: `${profile?.label ?? 'The local model'} is restarting; try again in a moment.`, code: restartPending ? 'restarting' : 'not-ready' }); return true; }
    }
    if (activeRequest) { json(409, { error: 'One Qwen request at a time; no unbounded queue.', code: 'busy', draining: cancelledRequests.has(activeRequest) }); return true; }
    if (typeof body?.requestId !== 'string' || !/^[a-zA-Z0-9_:-]{1,100}$/.test(body.requestId)) { json(422, { error: 'A bounded request identity is required.' }); return true; }
    let image = null;
    if (body.image !== undefined) {
      // Only an opaque reference to the launcher's own capture slot plus the hash the owner confirmed; never bytes,
      // paths or URLs from the browser.
      const ref = body.image?.ref, sha = body.image?.sha256;
      if (!body.image || typeof body.image !== 'object' || Object.keys(body.image).sort().join() !== 'ref,sha256' || typeof ref !== 'string' || !IMAGE_REF.test(ref) || typeof sha !== 'string' || !SHA256.test(sha)) { json(422, { error: 'An image is named only by its capture reference and the hash you confirmed.' }); return true; }
      const ready = await visionReady();
      if (!ready.ready) { if (slot?.ref === ref) discardImage('vision-not-ready'); json(409, { error: ready.reason, code: 'vision-not-ready' }); return true; }
      const taken = takeImage(ref, sha);
      if (!taken.image) {
        const why = { 'image-expired': [410, 'That capture expired, was replaced or was already used; nothing was shown to TIA. Capture again.'], 'image-not-confirmed': [409, 'You have not confirmed this image, so it was discarded and nothing was shown to TIA.'], 'image-mismatch': [409, 'The image differs from the one you confirmed; it was discarded and nothing was shown to TIA.'] }[taken.error];
        json(why[0], { error: why[1], code: taken.error }); return true;
      }
      image = taken.image;
    }
    /* v6.8.8.9 s8 (A3, A4): a turn's clip is named by reference (`audio: { turnId, ms }`), never sent by the page: the launcher
       asks LocAI Voice for it (clipSource) and puts it in the worker's request; with none kept the turn goes on without it. */
    let clipNote = null;
    if (body.audio && typeof body.audio === 'object' && typeof body.audio.turnId === 'string') {
      const c = clipSource ? await clipSource(body.audio.turnId, body.audio.ms).catch(() => null) : null;
      if (c) { body.audio = { format: 'wav', data: c.data }; clipNote = { clipMs: c.ms }; } else { delete body.audio; clipNote = { clipMs: 0, missing: true }; }
    }
    const requestId = body.requestId;
    activeRequest = requestId;
    const ctl = new AbortController(); streams.add(ctl);
    const deadline = setTimeout(() => { void cancel(requestId, 'deadline-90s'); ctl.abort(); }, 90_000);
    const disconnected = () => { if (!res.writableEnded) { void cancel(requestId, 'client-disconnected'); ctl.abort(); } };
    res.on('close', disconnected);
    const socketError = () => { void cancel(requestId, 'socket-error'); ctl.abort(); };
    res.on('error', socketError);
    try {
      let payload = body;
      if ('supersedes' in payload) { const { supersedes: _s, ...rest } = payload; payload = rest; }
      if (image) {
        // v6.8.7.4 Gate 2: `keep` (the summary the history trim must keep, qwenResponder) travels with a look too; it was
        // dropped here, so a long look turn could trim the summary away first.
        payload = { requestId, messages: body.messages, maxTokens: body.maxTokens, ...(body.keep !== undefined ? { keep: body.keep } : {}),
          ...(body.temperature !== undefined ? { temperature: body.temperature } : {}), ...(body.topP !== undefined ? { topP: body.topP } : {}),
          ...(body.topK !== undefined ? { topK: body.topK } : {}),   // v6.8.8.9 s6 (0b.2)
          ...(body.tools !== undefined ? { tools: body.tools } : {}),   // v6.8.8.9 s1 Gate B (B7)
          image: { format: image.format, data: image.bytes.toString('base64'), source: image.source, sha256: image.sha256 } };
        image.bytes.fill(0); image = null;
      }
      let r = await workerCall('/generate', payload, ctl.signal);
      // v6.8.6.3 Gate A: the worker reports idle a moment before it releases its one-generation lock; a request that
      // followed a drained one can arrive in that window. Retry the worker's own busy refusal briefly (bounded).
      for (let i = 0; r.status === 409 && i < 10 && !ctl.signal.aborted; i++) {
        const b = await r.clone().json().catch(() => ({}));
        if (b?.error?.code !== 'busy') break;
        await new Promise(res2 => setTimeout(res2, 50));
        r = await workerCall('/generate', payload, ctl.signal);
      }
      payload = null;
      if (!r.ok || !r.body) { json(r.status, await r.json().catch(() => ({ error: 'Local worker refused the request.' }))); return true; }
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', ...(clipNote ? { 'X-LocAI-Clip-Ms': String(clipNote.clipMs) } : {}) }); res.flushHeaders?.();   // s8 (A4): how long the clip she heard was (0: none kept)
      const reader = r.body.getReader();
      // v6.8.8.9 s2 (F2): the finished reply's token counts go to the use log (numbers only; a probe's ask marked as one).
      const dec = new TextDecoder(); let lines = '';
      const noteUse = (chunk) => {
        if (!useSink) return;
        lines += dec.decode(chunk, { stream: true });
        let i; while ((i = lines.indexOf('\n')) >= 0) {
          const line = lines.slice(0, i); lines = lines.slice(i + 1);
          if (!line.includes('"completed"')) continue;
          try { const e = JSON.parse(line); if (e?.type === 'completed') useSink({ at: now(), model: profile?.id ?? 'local', promptTokens: e.metrics?.promptTokens, cachedPromptTokens: e.metrics?.cachedPromptTokens, outputTokens: e.metrics?.outputTokens, what: /^replay-qwen/.test(String(requestId)) ? 'probe' : 'turn' }); } catch { /* not a frame */ }
        }
        if (lines.length > 65536) lines = '';
      };
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          try { noteUse(value); } catch { /* use is kept best effort */ }
          // Still drain a cancellation receipt, but the browser independently rejects late text.
          if (res.destroyed || res.writableEnded) break;
          if (!res.write(Buffer.from(value))) await new Promise((resolve, reject) => {
            const close = () => { cleanup(); reject(new Error('stream closed')); };
            const drain = () => { cleanup(); resolve(); };
            const cleanup = () => { res.off('close', close); res.off('drain', drain); };
            res.once('close', close); res.once('drain', drain);
          });
        }
      } finally { await reader.cancel().catch(() => {}); }
      if (!res.destroyed && !res.writableEnded) res.end();
    } catch {
      if (!res.headersSent) json(503, { error: 'The owned local worker disconnected. Nothing fell back to a provider.' });
      else if (!res.destroyed && !res.writableEnded) res.end(JSON.stringify({ type: 'error', requestId, code: 'transport', message: 'Local worker stream interrupted; no fallback.' }) + '\n');
    } finally {
      if (image) { image.bytes.fill(0); image = null; }
      clearTimeout(deadline); streams.delete(ctl); res.off('close', disconnected); res.off('error', socketError);
      // A cancelled prefill can still be running after the client goes away. Its grace timer owns cleanup.
      // v6.8.6.3 Gate A: only this request's own slot is released; a newer request that superseded it may already hold
      // the slot (before, this cleared the newer one, so its cancel was "not-active" and the next request hit the busy
      // worker).
      if (activeRequest === requestId) {
        if (!cancelledRequests.has(requestId)) activeRequest = null;
        else {
          const s = await status();
          if (activeRequest === requestId && s.health?.activeRequestId !== requestId) { activeRequest = null; cancelledRequests.delete(requestId); }
        }
      } else cancelledRequests.delete(requestId);
    }
    return true;
  }
  /** v6.8.8.9 s5 (0.4): load a named profile (the check-up's local subject), stopping another first. */
  async function useProfile(key, holdId = null) {
    if (!LOCAL_MODELS.profiles.some(p => p.key === key)) return { code: 422, body: { error: 'No local model profile by that key.', code: 'profile-unknown' } };
    if (!seatHold.allows(holdId)) return { code: SEAT_HELD_STATUS, body: seatHeldBody(seatHold.view()) };   // Z3
    if (key !== profileKey) { await stop('switch-model'); select(key); }
    return launch();
  }
  /* v6.8.8.9 s8 (Gate T, T1): one request answered whole, for the night's teacher (sleep.mjs localAsk): her turn tools
     offered and none run (the first one called is only noted), temperature 0, never while another request runs. Null when
     the worker is not ready or busy, or the request failed. Nothing leaves this Mac. v6.8.8.9 s10 (Z3): `profile`, the
     profile that answered, read from the worker's own context frame (null when the worker did not say). */
  async function askOnce({ messages, tools = null, signal, maxTokens = 400 } = {}) {
    if (!child || !port || activeRequest || !Array.isArray(messages) || !messages.length) return null;
    const requestId = `sleep-${Date.now().toString(36)}`;
    activeRequest = requestId;
    try {
      const r = await workerCall('/generate', { requestId, messages, maxTokens, temperature: 0, ...(Array.isArray(tools) && tools.length ? { tools } : {}) }, signal ?? AbortSignal.timeout(120_000));
      if (!r.ok || !r.body) return null;
      let text = '', tool = null, failed = false, answeredBy = null;
      for (const line of (await r.text()).split('\n')) {
        if (!line.trim()) continue;
        let e; try { e = JSON.parse(line); } catch { continue; }
        if (e?.type === 'context' && typeof e.profile === 'string') answeredBy = e.profile.slice(0, 40);   // s10 (Z3): read from the worker
        if (e?.type === 'text' && typeof e.text === 'string') text += e.text;
        else if (e?.type === 'tool' && typeof e.name === 'string' && !tool) tool = e.name.slice(0, 40);
        else if (e?.type === 'error') failed = true;
      }
      return failed ? null : { text, tool, profile: answeredBy };
    } catch { return null; }
    finally { if (activeRequest === requestId) activeRequest = null; }
  }
  return { handle, status, launch, stop, cancel, useProfile, askOnce, /** s10 (Z3): the seat hold, in-process (the check-up's local subject) */ seatHold: { open: (by) => seatHold.open(by), close: (id) => seatHold.close(id), view: () => seatHold.view(), allows: (id) => seatHold.allows(id) }, /** s8 (A3) */ setClipSource: (f) => { clipSource = typeof f === 'function' ? f : null; }, /** s8 (T1) */ loadedNow: () => !!child && !!port, profileNow: () => ({ key: profileKey, label: profile?.label ?? profileKey }), /** 0.4: the installed profiles */ installed: () => installedProfiles().filter(p => p.pythonExists && p.modelExists).map(p => ({ key: p.key, label: p.label })),
    /** v6.8.8.9 s5 (0.1b): the launcher's memory reading and what it may free */ useRoom: (r) => { room = { ...room, ...r }; }, /** v6.8.8.9 s2 (F2) */ setUseSink: (f) => { useSink = typeof f === 'function' ? f : null; }, /** v6.8.6.3 Gate S round 3: a chat generation is in flight (TTS receipts note it). */ busy: () => activeRequest != null, restarts: () => restarts.slice(), vision: { holdImage, discard: (reason = 'discarded') => discardImage(reason), ready: visionReady, /** v6.8.8.2 B6: the private cloud takes a confirmed picture from the same single-use slot */ take: takeImage }, shutdown() {
    cancelRestart();
    clearTimeout(readinessTimer);
    discardImage('launcher-closed');
    for (const ctl of streams) ctl.abort();
    if (child) { const mine = child;
      // Launcher signal handlers exit synchronously: an unref'ed delayed kill would
      // disappear with the parent. Hard-stop this exact owned read-only worker now.
      try { mine.kill('SIGKILL'); } catch { /* gone */ }
      child = null; port = null;
    }
  } };
}
