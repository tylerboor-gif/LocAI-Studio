// ── scripts/probe/kit.mjs (v6.8.6.4 Gate 1b) — run a stage's probes on the owner's Mac ──
//
// Everything that touches git, the filesystem or child processes lives here, with each dependency injectable
// so the Linux CI tests can drive it against a temporary repository.
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildReceipt, isSha, isStage, privacyFindings, receiptKey, renderComment, sha256 } from './receipt.mjs';
import { launcher, setSeatHold, priorOf, putBack, sleep as realSleep } from './probes/launcher-client.mjs';   // v6.8.8 Gate M: the scripted window; v6.8.8.9 s10 (Z3): the seat hold

export const KIT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const PROBE_LIST_PATH = 'scripts/probe/probe-list.json';
const PROBE_ID = /^[a-z][a-z0-9-]{1,63}$/;

const defaultExec = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', timeout: 20000, ...opts });

/** Load and check the probe list. Returns { list, bytes, sha256 }. */
export function loadProbeList(root, { read = p => readFileSync(p) } = {}) {
  const bytes = read(join(root, PROBE_LIST_PATH));
  const list = JSON.parse(String(bytes));
  const problems = probeListProblems(list);
  if (problems.length) throw new Error(`Probe list is invalid: ${problems.join('; ')}`);
  return { list, bytes, sha256: sha256(bytes) };
}

export function probeListProblems(list) {
  const p = [];
  if (!list || typeof list.probes !== 'object' || typeof list.stages !== 'object') return ['probes and stages are required'];
  if (list.trackingIssue !== null && !(Number.isSafeInteger(list.trackingIssue) && list.trackingIssue > 0)) p.push('trackingIssue must be an issue number');
  for (const [id, d] of Object.entries(list.probes)) {
    if (!PROBE_ID.test(id)) p.push(`bad probe id ${id}`);
    if (!['module', 'npm'].includes(d?.kind)) p.push(`${id}: kind must be module or npm`);
    if (d?.kind === 'module' && !/^scripts\/probe\/probes\/[a-z0-9-]+\.mjs$/.test(d.module ?? '')) p.push(`${id}: module must live in scripts/probe/probes/`);
    if (d?.kind === 'npm' && !/^[a-z0-9:-]+$/.test(d.script ?? '')) p.push(`${id}: bad npm script name`);
    if (!['any', 'darwin', 'linux'].includes(d?.platform)) p.push(`${id}: platform must be any, darwin or linux`);
    if (!(Number.isFinite(d?.timeoutSec) && d.timeoutSec > 0 && d.timeoutSec <= 3600)) p.push(`${id}: timeoutSec 1..3600`);
    if ('detail' in (d ?? {}) && typeof d.detail !== 'boolean') p.push(`${id}: detail must be true or false`);
    if ('freezes' in (d ?? {}) && typeof d.freezes !== 'boolean') p.push(`${id}: freezes must be true or false`);
    if ('setup' in (d ?? {}) && typeof d.setup !== 'boolean') p.push(`${id}: setup must be true or false`);
    /* v6.8.8.7 s2 (Gate A4): a step that spends Apple's cloud only when asked for (--with-calls, or --only naming it). */
    if ('withCalls' in (d ?? {}) && typeof d.withCalls !== 'boolean') p.push(`${id}: withCalls must be true or false`);
    /* v6.8.8.8 s4 (Gate R): a step that is part of another runs whenever --only names that one (each part keeps its own
       receipt row, so a measure too large for one row's 64 numbers stays one command for Ty). */
    if ('partOf' in (d ?? {}) && (typeof d.partOf !== 'string' || !list.probes[d.partOf] || list.probes[d.partOf]?.partOf)) p.push(`${id}: partOf must name another step that is not itself a part`);
    /* v6.8.8.5 Gate 0: a native-simulation step names its simulation (scripts/probe/probes/ci-native-sim.mjs). */
    if ('simulation' in (d ?? {}) && !/^[a-z][a-z-]{1,30}$/.test(d.simulation ?? '')) p.push(`${id}: simulation must be a simulation name`);
  }
  /* v6.8.8.4 Gate C (C3): a stage may declare that a dirty folder is what it measures (build-0). Only DIRTY_TREE can be
     declared, only for a listed stage, and it is in the probe list whose hash every receipt records. */
  for (const [stage, allow] of Object.entries(list.stageAllowances ?? {})) {
    if (!list.stages?.[stage]) p.push(`stageAllowances: unknown stage ${stage}`);
    if (!Array.isArray(allow) || allow.some(a => a !== 'DIRTY_TREE')) p.push(`stageAllowances.${stage}: only DIRTY_TREE may be allowed`);
  }
  for (const [stage, ids] of Object.entries(list.stages)) {
    if (!isStage(stage)) p.push(`bad stage name ${stage}`);
    if (!Array.isArray(ids) || !ids.length) p.push(`${stage}: needs at least one probe`);
    else for (const id of ids) if (!list.probes[id]) p.push(`${stage}: unknown probe ${id}`);
  }
  return p;
}

/** Git facts for the checkout: commit, tree, whether anything is uncommitted. */
export function gitIdentity(root, { exec = defaultExec } = {}) {
  const git = args => { const r = exec('git', args, { cwd: root }); return r.status === 0 ? String(r.stdout).trim() : null; };
  const commit = git(['rev-parse', 'HEAD']);
  const tree = commit ? git(['rev-parse', 'HEAD^{tree}']) : null;
  // Untracked files count: they can change what a probe builds. .locai/ is git-ignored, so the outbox never dirties it.
  const status = commit ? git(['status', '--porcelain', '--untracked-files=normal']) : null;
  return { commit: isSha(commit) ? commit : null, tree: isSha(tree) ? tree : null, dirty: status === null ? true : status !== '' };
}
/** v6.8.8.4 C3: the folder's dirty state as one value — its status lines, its uncommitted diff, and the contents of its
 *  untracked files — to tell a folder that was dirty before a stage from one the stage changed (an untracked file edited in
 *  place keeps the same status line). Null when git cannot say. */
function gitStatusLines(root, exec) {
  const run = args => { const r = exec('git', args, { cwd: root, maxBuffer: 64 * 1024 * 1024 }); return r.status === 0 ? String(r.stdout) : null; };
  const status = run(['status', '--porcelain', '--untracked-files=normal']);
  const diff = run(['diff', 'HEAD', '--binary']);
  const untracked = (run(['ls-files', '--others', '--exclude-standard']) ?? '').split('\n').filter(Boolean).slice(0, 2000);
  const contents = untracked.length ? run(['hash-object', '--', ...untracked]) : '';
  if (status === null || diff === null || contents === null) return null;
  return createHash('sha256').update(status).update('\0').update(diff).update('\0').update(contents).digest('hex');
}

/** Mac facts: macOS version and build, chip, LocAI version. Non-personal by construction. */
export function macFacts(root, { exec = defaultExec, platform = process.platform } = {}) {
  let locaiVersion = 'unknown';
  try { locaiVersion = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version; } catch { /* stays unknown */ }
  if (platform !== 'darwin') return { platform, macos: 'unknown', build: 'unknown', chip: 'unknown', locaiVersion };
  const out = (cmd, args) => { const r = exec(cmd, args); return r.status === 0 ? String(r.stdout).trim() : 'unknown'; };
  return { platform, macos: out('sw_vers', ['-productVersion']), build: out('sw_vers', ['-buildVersion']), chip: out('sysctl', ['-n', 'machdep.cpu.brand_string']), locaiVersion };
}

const hasTool = (name, exec) => exec('sh', ['-c', `command -v ${name}`]).status === 0;

/** First line that looks like an error in some tool output (TypeScript, Swift, node:test, our runners). */
export function firstErrorLine(output) {
  const lines = String(output ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  return lines.find(l => /\berror\b[:\s]|^FAIL\b|AssertionError|^Error:|^not ok\b|✗|ERR!/i.test(l)) ?? null;
}
/** Last non-empty line of some output (the last thing a step said before it stopped). */
export const lastLine = output => String(output ?? '').split('\n').map(l => l.trim()).filter(Boolean).pop() ?? null;

/**
 * Run one npm-script probe. Full output goes to a local log; the receipt gets exit status and time, and (for a
 * failure) the first error line, the last line and the exit code in `detail`, so nothing that explains a failure
 * lives only in the local log.
 */
export function runNpmProbe(def, { root, logFile, spawnImpl = spawn }) {
  return new Promise(resolve => {
    // The log is a copy for reading later. One that cannot be written (a full disk, no folder) never ends or holds up the run.
    const log = createWriteStream(logFile, { mode: 0o600 });
    log.on('error', () => {});
    const child = spawnImpl('npm', ['run', '--silent', def.script], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: process.env });
    let tail = '';
    const keep = chunk => { tail = (tail + String(chunk)).slice(-65536); if (!log.destroyed) log.write(chunk); };
    child.stdout?.on('data', keep); child.stderr?.on('data', keep);
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); setTimeout(() => child.kill('SIGKILL'), 5000).unref?.(); }, def.timeoutSec * 1000);
    const detail = extra => ({ ...(firstErrorLine(tail) ? { firstError: firstErrorLine(tail) } : {}), ...(lastLine(tail) ? { lastLine: lastLine(tail) } : {}), script: def.script, ...extra });
    // The result comes once the log is closed (or has failed), so whoever has it can read or remove the log at once.
    const done = r => { clearTimeout(timer); if (log.closed) return resolve(r); log.once('close', () => resolve(r)); log.end(); };
    child.on('error', e => done({ status: 'fail', code: 'SPAWN_FAILED', detail: { error: String(e?.message ?? e), script: def.script } }));
    child.on('close', code => done(timedOut ? { status: 'fail', code: 'TIMEOUT', detail: detail({ timeoutSec: def.timeoutSec }) }
      : code === 0 ? { status: 'pass', code: 'OK' }
      : { status: 'fail', code: `EXIT_${Number.isInteger(code) ? code : 'SIGNAL'}`, detail: detail({ exitCode: Number.isInteger(code) ? code : 'signal' }) }));
  });
}

/**
 * A module probe gets `ctx.event(text)` (what it is doing now) and `ctx.note(key, value)` (a fact so far). When it
 * times out or throws, the result still says where it was: the last event, how long ago, and every note.
 *
 * v6.8.7.4 (the close) — R1 and R2, from Ty's onit-b-heartbeat run, where a step timed out while it waited for him and its
 * orphaned question later blocked "Post it?":
 *   · R1: waiting for Ty never counts toward a step's time limit. While a question is on the screen the clock is stopped.
 *     A step that times out cancels its own question (the terminal is free for the next one) and its own waits
 *     (`ctx.signal` aborts, and `ctx.sleep` rejects at once), so nothing of it runs after its row is written.
 *   · R2: a step that is silent for `quietSayMs` (15 s since v6.8.8 D0; 30 s before) prints what it is doing and for how long, again each time, except
 *     while Ty's question is on the screen.
 */
export const STEP_QUIET_SAY_MS = 15_000;   // v6.8.8 D0: checked every 5 s, so a live line comes at least every 20 s (was 30 s)
export class StepStopped extends Error { constructor() { super('This step timed out and was stopped.'); this.name = 'AbortError'; } }
export async function runModuleProbe(def, ctx, { load = m => import(pathToFileURL(join(KIT_ROOT, m)).href), clock = () => Date.now(), quietSayMs = STEP_QUIET_SAY_MS } = {}) {
  const mod = await load(def.module);
  const trail = { last: null, at: 0, notes: {} };
  const out = ctx.out ?? process.stdout;
  const stop = new AbortController();
  const limitMs = def.timeoutSec * 1000, started = clock();
  let asking = 0, askStart = 0, waitedForTy = 0, lastSaid = started, timer = null, watch = null;
  const say = (t) => { lastSaid = clock(); try { out.write(`${t}\n`); } catch { /* no terminal */ } };
  const workedMs = () => clock() - started - waitedForTy - (asking ? clock() - askStart : 0);
  const ask = ctx.ask ? async (q, o = {}) => {
    if (stop.signal.aborted) throw new StepStopped();
    if (!asking++) askStart = clock();
    try { return await ctx.ask(q, { ...o, signal: stop.signal }); }
    finally { if (!--asking) { waitedForTy += clock() - askStart; lastSaid = clock(); } }
  } : ctx.ask;
  const sleep = ctx.sleep ?? ((ms) => new Promise((res, rej) => {
    if (stop.signal.aborted) { rej(new StepStopped()); return; }
    const t = setTimeout(() => { stop.signal.removeEventListener('abort', onAbort); res(); }, ms);
    const onAbort = () => { clearTimeout(t); rej(new StepStopped()); };
    stop.signal.addEventListener('abort', onAbort, { once: true });
  }));
  const write = { write: (t) => { lastSaid = clock(); return out.write(t); } };
  const probeCtx = { ...ctx, step: def, out: write, ask, sleep, signal: stop.signal, waitedForTyMs: () => waitedForTy + (asking ? clock() - askStart : 0),
    event: text => { trail.last = String(text); trail.at = Date.now(); }, note: (k, v) => { trail.notes[k] = v; } };
  const where = () => ({ ...trail.notes, ...(trail.last ? { lastEvent: trail.last, lastEventAgoMs: Date.now() - trail.at } : { lastEvent: '(none recorded)' }), waitedForTyMs: Math.round(probeCtx.waitedForTyMs()) });
  const timeout = new Promise(r => {
    const check = () => {
      const left = limitMs - workedMs();
      if (asking || left > 0) { timer = setTimeout(check, Math.max(250, Math.min(asking ? 1000 : left, 60_000))); timer.unref?.(); return; }
      stop.abort(new StepStopped());   // R1: its own question and its own waits end with it
      r({ status: 'fail', code: 'TIMEOUT', detail: { ...where(), timeoutSec: def.timeoutSec } });
    };
    timer = setTimeout(check, Math.max(250, Math.min(limitMs, 60_000))); timer.unref?.();
  });
  // R2: never silent for more than quietSayMs (Ty's question on the screen is not silence).
  const what = () => trail.last ?? def.title?.split(/[:(]/)[0]?.trim() ?? def.module;
  watch = setInterval(() => {
    if (asking || clock() - lastSaid < quietSayMs) return;
    const s = Math.round((clock() - started - probeCtx.waitedForTyMs()) / 1000);
    say(`  … still working (${s} s of this step so far, limit ${def.timeoutSec} s): ${what()}`);
  }, Math.min(quietSayMs, 5000));
  watch.unref?.();
  const run = (async () => mod.run(probeCtx))();
  run.catch(() => undefined);   // a step stopped by its time limit may still reject; its row is already written
  try { return await Promise.race([run, timeout]); }
  catch (e) { return { status: 'fail', code: 'PROBE_THREW', detail: { error: String(e?.stack ?? e?.message ?? e).split('\n').slice(0, 2).join(' · '), ...where() } }; }
  finally { clearTimeout(timer); clearInterval(watch); if (!stop.signal.aborted) stop.abort(new StepStopped()); }
}

/**
 * Run every probe in a stage, in order. Never throws for a probe: a crash is a FAIL with a code.
 * `overrides` lets tests replace a probe's run function by id.
 */
/**
 * v6.8.8 K2 (item 1) — `--only <step id>` (repeatable). Cause: probe.mjs had no way to run a single step, so Ty walked
 * past steps that had nothing left to prove. With `only`, a stage runs the named steps and its set-up steps (`"setup":
 * true` in the probe list: the self-check, the launcher, the builds); every other step is written NOT RUN ·
 * NOT_SELECTED, so the receipt still names each step of the stage and says it was not run. Returns the problem with
 * `only` (a step that is not in the stage), or null.
 */
export function onlyProblem(list, stage, only) {
  if (!only?.length) return null;
  const ids = list.stages[stage] ?? [];
  const missing = only.filter(id => !ids.includes(id));
  return missing.length ? `--only ${missing.join(', ')}: not a step of stage ${stage}. Its steps: ${ids.join(', ')}` : null;
}
export const isSetupStep = def => def?.setup === true;

/* v6.8.8 Gate M (item 1) — a stage is a scripted run. Cause: TAI's memory learned from the probes' scripted lines (the
   voice probes have Ty speak them into a real conversation) and repeated them as Ty's own. The kit opens a scripted
   window on the launcher when a stage starts and closes it when the stage ends; a conversation that starts inside it
   teaches TAI's memory nothing (scripts/tai-store/memory.mjs). The memory probe's own marked records stay exempt. When
   the launcher cannot be reached (Linux CI, LocAI not running), the stage carries on without one. */
export const SCRIPTED_WINDOW_TIMEOUT_MS = 3000;
export async function openScriptedWindow(fetchImpl) {
  const r = await launcher({ fetchImpl }, '/tai/memory/scripted', { action: 'open', by: 'probe-kit' }, SCRIPTED_WINDOW_TIMEOUT_MS).catch(() => null);
  return r?.ok && typeof r.body?.window?.id === 'string' ? r.body.window.id : null;
}
export async function closeScriptedWindow(fetchImpl, id) {
  if (!id) return false;
  const r = await launcher({ fetchImpl }, '/tai/memory/scripted', { action: 'close', id }, SCRIPTED_WINDOW_TIMEOUT_MS).catch(() => null);
  return !!r?.ok;
}

/* v6.8.8.9 session 10 (Z3) — one model at a time, the kit's side. Cause (Ty's close-9 run of 12-19, issue #101 comment
   7873467927): while the probe seated Gemma the open LocAI page started its own chosen brain again, and most rows labelled
   Gemma were Qwen's. Beside its scripted window the kit takes the launcher's seat hold (`POST /tai/local/hold`, by
   `probe-kit`; scripts/local-seat-hold.mjs) and sets it in the launcher client, so every launcher call of the stage names it
   (`x-locai-seat-hold`): the probe's own launches and stops are served, anyone else's are refused with `seat-held`. A call
   every SEAT_HOLD_KEEPALIVE_MS keeps it alive while a step waits (for Ty, or on a long read), under the hold's own idle bound,
   so a kit that dies stops keeping it and the hold ends by itself. Refused (another owner holds the seat): the hold is not
   taken and a step that seats a model is NOT RUN · SEAT_HELD. An older launcher without the route (404) or none at all:
   the stage carries on without one. At the stage's end the kit puts back the model that was in the seat when it started and
   waits (bounded) until it is ready, then closes the hold; `onSeat` hears what happened ({ hold, putBack, putBackDone }), and
   the receipt's `run.seat` carries it. */
export const SEAT_HOLD_KEEPALIVE_MS = 60_000;
/** Z3: does a step this run will run seat a local model itself? (only: the steps asked, and their parts). Pure. */
export function stageSeatsModel(list, stage, only = null, withCalls = false) {
  return (list.stages[stage] ?? []).some((id) => {
    const d = list.probes[id], named = !!only?.length && (only.includes(id) || (!!d?.partOf && only.includes(d.partOf)));
    if (d?.seatsModel !== true || (only?.length && !named)) return false;
    return !(d.withCalls === true && !withCalls && !named);   // a step that runs only when named or with --with-calls (runSteps' rule)
  });
}
export async function openSeatHold(fetchImpl) {
  const r = await launcher({ fetchImpl }, '/tai/local/hold', { action: 'open', by: 'probe-kit' }, SCRIPTED_WINDOW_TIMEOUT_MS).catch(() => null);
  if (r?.ok && typeof r.body?.hold?.id === 'string') return { state: 'held', id: r.body.hold.id, by: 'probe-kit' };
  if (r?.status === 423) return { state: 'refused', id: null, by: typeof r.body?.hold?.by === 'string' ? r.body.hold.by : null };
  if (r?.status === 404) return { state: 'no-route', id: null, by: null };
  return { state: 'unreachable', id: null, by: null };
}
export async function closeSeatHold(fetchImpl, id) {
  if (!id) return false;
  const r = await launcher({ fetchImpl }, '/tai/local/hold', { action: 'close', id }, SCRIPTED_WINDOW_TIMEOUT_MS).catch(() => null);
  return r?.body?.closed === true;
}

export async function runStage({ root, stage, list, identity, platform = process.platform, exec = defaultExec, spawnImpl, ask = null, fetchImpl, logDir, overrides = {}, now = () => performance.now(), onResult = () => {}, out, only = null, withCalls = false, onlyList = null, localModel = null, onSeat = () => {}, seatSleep = realSleep, putBackReadyMs }) {
  /* v6.8.8.9 s7 (G3): `localModel` (--model <key>) reaches every step: a local-seat measure loads that profile and names it. */
  const ids = list.stages[stage];
  if (!ids) throw new Error(`Unknown stage "${stage}". Stages: ${Object.keys(list.stages).join(', ')}`);
  const problem = onlyProblem(list, stage, only);
  if (problem) throw new Error(problem);
  mkdirSync(logDir, { recursive: true, mode: 0o700 });
  const windowId = await openScriptedWindow(fetchImpl);
  /* Z3: the seat is held only when a step this run will run seats a local model itself (`seatsModel` in probe-list.json).
     A stage whose steps go through the page's own conversation (turn-1, the voice stages) must let the page load its brain. */
  const held = stageSeatsModel(list, stage, only, withCalls) ? await openSeatHold(fetchImpl) : { state: 'not-needed', id: null, by: null };
  setSeatHold(held);
  const seatCtx = { fetchImpl, sleep: seatSleep };
  const prior = held.state === 'held' || held.state === 'no-route' ? await priorOf(seatCtx).catch(() => null) : null;
  const keep = held.id ? setInterval(() => { void launcher(seatCtx, '/tai/local/status', undefined, SCRIPTED_WINDOW_TIMEOUT_MS).catch(() => undefined); }, SEAT_HOLD_KEEPALIVE_MS) : null;
  keep?.unref?.();
  try { return await runSteps(); }
  finally {
    clearInterval(keep);
    const back = prior?.reachable ? await putBack(seatCtx, prior, putBackReadyMs ? { readyMs: putBackReadyMs } : undefined).catch(() => ({ done: false, how: 'threw' })) : null;
    if (back && back.how !== 'as-found') { try { (out ?? process.stdout).write(`  The local model in the seat before the stage: ${back.done ? 'put back' : `not put back (${back.how})`}.\n`); } catch { /* no terminal */ } }
    await closeSeatHold(fetchImpl, held.id);
    setSeatHold(null);
    try { onSeat({ hold: held.state, putBack: back ? back.how : 'not-needed', putBackDone: back ? back.done === true : true }); } catch { /* a listener never fails the stage */ }
    await closeScriptedWindow(fetchImpl, windowId);
  }
  async function runSteps() {
  const results = [];
  /* v6.8.8.4 Gate H (H3): a step marked `stopsStageOnFail` (the typecheck) that fails ends the stage: the steps after it
     are not run and say so, instead of running 24 more minutes on code that does not compile. */
  let stoppedBy = null;
  for (const id of ids) {
    const def = list.probes[id];
    const t = now();
    let r;
    if (stoppedBy) r = { status: 'not-run', code: 'STAGE_STOPPED', detail: { after: stoppedBy } };
    else if (only?.length && !only.includes(id) && !(def.partOf && only.includes(def.partOf)) && !isSetupStep(def)) r = { status: 'not-run', code: 'NOT_SELECTED' };
    else if (def.withCalls === true && !withCalls && !only?.includes(id) && !(def.partOf && only?.includes(def.partOf))) r = { status: 'not-run', code: 'ASKED_FOR_ONLY', detail: { how: 'runs only with --with-calls (a model-reading or private-cloud part, not in the stage by default)' } };
    else if (def.platform !== 'any' && def.platform !== platform) r = { status: 'not-run', code: 'PLATFORM' };
    else if ((def.requires ?? []).some(tool => !hasTool(tool, exec))) r = { status: 'not-run', code: 'TOOLCHAIN_MISSING' };
    else if (overrides[id]) { try { r = await overrides[id]({ root, identity, platform, exec, ask, fetchImpl, event: () => {}, note: () => {} }); } catch (e) { r = { status: 'fail', code: 'PROBE_THREW', detail: { error: String(e?.message ?? e) } }; } }
    else if (def.kind === 'npm') r = await runNpmProbe(def, { root, logFile: join(logDir, `${id}.log`), spawnImpl });
    else r = await runModuleProbe(def, { root, identity, platform, exec, ask, fetchImpl, logDir, results: results.map(x => ({ ...x })), ...(out ? { out } : {}), ...(onlyList ? { onlyList } : {}), ...(localModel ? { localModel } : {}) });   // s6 (D1): logDir, this run's own folder for a step's local file   // v6.8.8.8 s2 (P4)   // `results`: the rows so far (os-diff compares them)
    const result = { ...r, id, durationMs: now() - t };
    if (def.stopsStageOnFail === true && result.status === 'fail') stoppedBy = id;
    results.push(result);
    onResult(result, def);
  }
  return results;
  }
}

/* v6.8.8.9 s9 (0.1): every run keeps its own receipt. The outbox file carries the run's start time
   (`<commit>-<stage>-<YYYYMMDD-HHMMSSmmm>.json`), so a second run of the same commit and stage never replaces the first.
   `runStamp` is the time's digits only, so the same stamp also ends the run's comment key (receiptKey). */
export const runStamp = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?Z$/.exec(String(iso ?? '')); return m ? `${m[1]}${m[2]}${m[3]}-${m[4]}${m[5]}${m[6]}${(m[7] ?? '0').padEnd(3, '0')}` : null; };
export const outboxPath = (root, commit, stage, startedAt) => join(root, '.locai', 'probe', 'outbox', `${commit}-${stage}${runStamp(startedAt) ? `-${runStamp(startedAt)}` : ''}.json`);
const OUTBOX_RUN = /^-(\d{8}-\d{9})(?:\.unposted-\d+)?\.json$/;
/** Every saved run of one commit and stage, newest first: [{ path, stamp }]. A file from before 0.1 (no stamp) is the oldest. */
export function outboxRuns(root, commit, stage) {
  const dir = join(root, '.locai', 'probe', 'outbox'), head = `${commit}-${stage}`;
  if (!commit || !existsSync(dir)) return [];
  const out = [];
  for (const f of readdirSync(dir)) {
    if (!f.startsWith(head)) continue;
    const rest = f.slice(head.length);
    const m = OUTBOX_RUN.exec(rest);
    if (m && !rest.includes('.unposted-')) out.push({ path: join(dir, f), stamp: m[1] });
    else if (rest === '.json') out.push({ path: join(dir, f), stamp: '' });
  }
  return out.sort((a, b) => (a.stamp < b.stamp ? 1 : a.stamp > b.stamp ? -1 : 0));
}
/** `--resend` sends the newest run of this commit and stage. */
export const newestOutbox = (root, commit, stage) => outboxRuns(root, commit, stage)[0]?.path ?? null;

/** Write the outbox entry first, so a lost connection loses nothing. Atomic replace. */
export function writeOutbox(path, entry) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path + '.tmp', JSON.stringify(entry, null, 2) + '\n', { mode: 0o600 });
  renameSync(path + '.tmp', path);
}
export const readOutbox = path => existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
/** Corrective round 2 (Q5): a saved result that was never posted is never replaced. Before a new result for the same
 *  commit and stage is written, the unposted one is moved beside it (`…-<stage>.unposted-<n>.json`) and stays there.
 *  Returns where it went, or null when there was nothing unposted. */
export function keepUnposted(path) {
  let old = null; try { old = readOutbox(path); } catch { old = null; }
  if (!old || old.state === 'posted') return null;
  for (let n = 1; n < 1000; n++) { const kept = path.replace(/\.json$/, `.unposted-${n}.json`); if (!existsSync(kept)) { renameSync(path, kept); return kept; } }
  return null;
}

/** Everything up to (not including) posting: identity, probes, receipt, comment, privacy check, outbox. */
export async function produceReceipt({ root, stage, expectedCommit = null, issue = null, platform = process.platform, exec = defaultExec, spawnImpl, ask, fetchImpl, overrides, clock = () => new Date(), onResult, readList, out, only = null, withCalls = false, onlyList = null, localModel = null, seatSleep = null }) {
  const { list, sha256: probeListSha256 } = loadProbeList(root, readList ? { read: readList } : undefined);
  if (!list.stages[stage]) throw new Error(`Unknown stage "${stage}". Stages: ${Object.keys(list.stages).join(', ')}`);
  const problem = onlyProblem(list, stage, only);   // before anything runs or is written
  if (problem) throw new Error(problem);
  const id = gitIdentity(root, { exec });
  const identity = { ...id, expectedCommit: expectedCommit ?? id.commit };
  const allowDirty = (list.stageAllowances?.[stage] ?? []).includes('DIRTY_TREE'), statusBefore = allowDirty ? gitStatusLines(root, exec) : null;
  const startedAt = clock().toISOString();
  const logDir = join(root, '.locai', 'probe', 'logs', `${startedAt.replace(/[:.]/g, '-')}-${stage}`);
  let seat = null;   // v6.8.8.9 s10 (Z3): the seat hold and the put-back, for the receipt's run
  const results = await runStage({ root, stage, list, identity, platform, exec, spawnImpl, ask, fetchImpl, logDir, overrides, onResult, only, withCalls, onlyList, localModel, onSeat: (x) => { seat = x; }, ...(seatSleep ? { seatSleep } : {}), ...(out ? { out } : {}) });
  // Re-read git after the probes: a probe that changed the tree must not produce a VALID receipt.
  const after = gitIdentity(root, { exec });
  if (after.commit !== id.commit || after.dirty) identity.dirty = true;
  // v6.8.8.4 C3: a declared allowance excuses a folder that was dirty before the stage, never one the stage changed.
  if (allowDirty && identity.dirty && after.commit === id.commit && statusBefore !== null && gitStatusLines(root, exec) === statusBefore) identity.dirty = false;
  const receipt = buildReceipt({ identity, stage, probeListSha256, mac: macFacts(root, { exec, platform }), results, startedAt, finishedAt: clock().toISOString(), run: { asked: only?.length ? [...only] : list.stages[stage].filter(p => !isSetupStep(list.probes[p])), only: !!only?.length, withCalls: !!withCalls, onlyList: onlyList ?? null, model: localModel ?? null, ...(seat ? { seat } : {}) }, detailFor: pid => list.probes[pid]?.detail === true ? (list.probes[pid]?.detailOnPass === true ? 'always' : true) : false, freezesFor: pid => list.probes[pid]?.freezes === true });
  const titles = Object.fromEntries(list.stages[stage].map(p => [p, list.probes[p].title ?? p]));
  const comment = renderComment(receipt, { titles });
  const findings = privacyFindings(comment);
  const target = issue ?? list.trackingIssue;
  // 0.1: the key ends with this run's stamp, so each run posts its own comment (a resend of the same run edits that one).
  const entry = { receipt, comment, issue: target, key: receiptKey(receipt.commit, stage, only, runStamp(startedAt)), state: findings.length ? 'blocked-privacy' : 'pending', privacyFindings: findings, logDir };
  const path = outboxPath(root, receipt.commit, stage, startedAt);
  const keptUnposted = keepUnposted(path);   // a file of this exact run cannot exist already; kept for an injected clock that repeats
  writeOutbox(path, entry);
  return { entry, path, keptUnposted };
}
