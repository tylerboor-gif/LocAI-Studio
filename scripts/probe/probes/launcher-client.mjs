// Shared by the Gate 6 probes: calls the running LocAI launcher on loopback with the LocAI client header. Numbers come back;
// nothing the probes send contains the owner's words (fixed sentences only).
import { SEAT_HOLD_HEADER } from '../../local-seat-hold.mjs';
export const LAUNCHER = 'http://127.0.0.1:8890';
const H = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };

/* v6.8.8.9 session 10 (Z3) — the seat hold, the probe's side. Cause (Ty's close-9 of 12-19): while the probe seated Gemma the
   open LocAI page started its own brain again, so most rows labelled Gemma were Qwen's. The kit opens a hold on the launcher
   when a stage starts (kit.mjs openSeatHold) and sets it here; while it is set, every launcher call names it with the
   `x-locai-seat-hold` header, so the probe's own launches and stops are served and keep the hold alive, and anyone else's are
   refused with `seat-held`. `state`: 'held' (the id is sent), 'refused' (another owner holds the seat: a step that seats a
   model is NOT RUN · SEAT_HELD), 'no-route' (an older launcher without the hold: carry on without one), 'unreachable', or
   'none' (no stage, e.g. a test calling a step directly). Tests may set it. */
const HOLD_ID = /^hold-[0-9a-f]{16}$/;
let hold = { state: 'none', id: null, by: null };
export function setSeatHold(h) { hold = h && typeof h === 'object' ? { state: String(h.state ?? 'none'), id: typeof h.id === 'string' && HOLD_ID.test(h.id) ? h.id : null, by: typeof h.by === 'string' ? h.by : null } : { state: 'none', id: null, by: null }; return seatHold(); }
export const seatHold = () => ({ ...hold });
/** The headers of every launcher call: the client header, and the kit's hold while it holds the seat. */
export const launcherHeaders = () => (hold.id ? { ...H, [SEAT_HOLD_HEADER]: hold.id } : { ...H });
export async function launcher(ctx, path, body, timeoutMs = 20_000) {
  const f = ctx.fetchImpl ?? fetch;
  try {
    const r = await f(LAUNCHER + path, { method: body === undefined ? 'GET' : 'POST', headers: launcherHeaders(), ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(timeoutMs), redirect: 'error' });
    const b = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, body: b };
  } catch (e) {
    const code = e?.cause?.code ?? e?.code;
    return { ok: false, status: 0, notRunning: code === 'ECONNREFUSED', timeout: e?.name === 'TimeoutError', body: {} };
  }
}
/** The owner's first installed Pocket voice (or the one named by LOCAI_PROBE_POCKET_VOICE), or a not-run result. */
export async function pocketVoice(ctx) {
  const r = await launcher(ctx, '/tai/pocket/voices');
  if (r.notRunning) return { notRun: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!r.ok) return { notRun: { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` } };
  if (!r.body.ok) return { notRun: { status: 'not-run', code: 'POCKET_NOT_SET_UP' } };
  const wanted = process.env.LOCAI_PROBE_POCKET_VOICE;
  const v = (r.body.voices ?? []).find(x => x.installed && (!wanted || x.id === `pocket:${wanted}`));
  if (!v) return { notRun: { status: 'not-run', code: 'NO_POCKET_VOICE_INSTALLED' } };
  return { voiceId: v.id, installed: (r.body.voices ?? []).filter(x => x.installed).length, listed: (r.body.voices ?? []).length };
}
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));
/** v6.8.8.7 s2 (Gate A4): before a probe spends Apple's cloud, it asks the launcher's account whether it may spend `planned`
 *  calls on that route now, and says the answer in words (what it will spend and what is left, or why not). An older
 *  launcher without the account, or one that does not answer, allows nothing. */
export async function planCalls(ctx, { planned, route = 'pcc', purpose = 'probe' }) {
  const r = await launcher(ctx, '/tai/pcc/plan', { purpose, planned, route });
  const p = r.notRunning ? { allowed: false, why: 'locai-not-running', line: 'LocAI is not running, so nothing was sent.' }
    : r.ok && typeof r.body?.allowed === 'boolean' ? r.body : { allowed: false, why: 'no-account', line: "LocAI could not read its account of private-cloud calls, so nothing was sent." };
  try { (ctx.out ?? process.stdout).write(`  ${p.line}\n`); } catch { /* no terminal */ }
  return p;
}
/** The step's result when the account did not allow it: NOT RUN with the account's reason as its code. Pure. */
export const allowanceNotRun = (p) => ({ status: 'not-run', code: `ALLOWANCE_${String(p?.why ?? 'no-account').toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 40)}` });

/* ── v6.8.8.9 session 10 (Z3): what is in the seat, and putting back what was there ─────────────────────────────────── */
/** The status's own profile (`configured.profile`) and the worker's own (`health.profile`, from LOCAI_LOCAL_MODEL; an older
 *  worker without it: null). Pure. */
export const seatedProfiles = (st) => { const b = st?.body ?? {}; return { state: typeof b.state === 'string' ? b.state : null, configured: typeof b.configured?.profile === 'string' ? b.configured.profile : null, worker: typeof b.health?.profile === 'string' ? b.health.profile : null }; };
/** Ready with `key` in the seat: the status's own profile is `key`, and so is the worker's when it says (when it does not,
 *  the status's alone). Never "any ready". Pure. */
export const seatedIs = (st, key) => { const s = seatedProfiles(st); return s.state === 'ready' && !reloadingOf(st) && s.configured === key && (s.worker === null || s.worker === key); };
/** Z6: the launcher is loading the seat's model once more to heal a load without her kept start (`keptStart.reloading`:
 *  'waiting' or 'reloading'); until it ends the seat is not settled. Pure. */
export const reloadingOf = (st) => { const r = st?.body?.keptStart?.reloading; return r === 'waiting' || r === 'reloading' ? r : null; };
/** Ready (and not about to load again) or failed: the seat has settled. Pure. */
export const seatSettled = (st) => (st?.body?.state === 'ready' && !reloadingOf(st)) || st?.body?.state === 'failed';
/** Wait (bounded by `ms`) for a status `test` accepts; returns the last status read. `ctx.sleep` paces it (1 s). */
export async function untilStatus(ctx, ms, test) {
  const end = Date.now() + ms, pause = ctx.sleep ?? sleep;
  for (;;) { const st = await launcher(ctx, '/tai/local/status'); if (test(st) || Date.now() > end || st.notRunning) return st; await pause(1000); }
}
/** What is in the seat now, to put back later: reachable, ready (or starting), and its profile (the worker's own when it says). */
export async function priorOf(ctx) {
  const st = await launcher(ctx, '/tai/local/status'), s = seatedProfiles(st);
  return { reachable: st.ok === true, ready: s.state === 'ready' || s.state === 'starting', profile: s.worker ?? s.configured };
}
export const PUT_BACK_READY_MS = 240_000;
/** Put back the model that was in the seat and wait (bounded) until it is ready; or stop the seat when nothing was loaded.
 *  Reports whether it did: { done, how } with how 'as-found' | 'relaunched' | 'stopped' | 'held' (another owner holds the
 *  seat) | 'launch-refused' | 'stop-refused' | 'not-ready' (not ready within the bound) | 'unreachable'. */
export async function putBack(ctx, prior, { readyMs = PUT_BACK_READY_MS } = {}) {
  if (!prior?.reachable) return { done: false, how: 'unreachable' };
  const now = await launcher(ctx, '/tai/local/status');
  if (!now.ok) return { done: false, how: 'unreachable' };
  if (prior.ready && prior.profile) {
    if (seatedIs(now, prior.profile)) return { done: true, how: 'as-found' };
    const l = await launcher(ctx, '/tai/local/launch', { profile: prior.profile });
    if (l.status === 423) return { done: false, how: 'held' };
    if (!l.ok) return { done: false, how: 'launch-refused' };
    const st = await untilStatus(ctx, readyMs, seatSettled);
    return seatedIs(st, prior.profile) ? { done: true, how: 'relaunched' } : { done: false, how: 'not-ready' };
  }
  if (!prior.ready && (now.body?.state === 'ready' || now.body?.state === 'starting')) {
    const s = await launcher(ctx, '/tai/local/stop', {});
    return s.ok ? { done: true, how: 'stopped' } : { done: false, how: s.status === 423 ? 'held' : 'stop-refused' };
  }
  return { done: true, how: 'as-found' };
}
