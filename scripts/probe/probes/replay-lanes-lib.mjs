// v6.8.8.7 session 1, Gate C (C1) — stage `replay-1`: three ways to Apple's cloud, once each, with one short made-up prompt:
//   lane-pcc       fm serve's `pcc` model, through the launcher (POST /tai/pcc/chat), as a turn's deep seat reaches it;
//   lane-cloud     the "TAI Cloud" shortcut (brains/cloudLane.ts, LANE_SHORTCUTS['apple-cloud']), run by LocAI Senses;
//   lane-cloud-pro a shortcut named "TAI Cloud Pro", if Ty made one (the same shortcut with Use Model set to Cloud Pro);
//                  NOT RUN when it is not on this Mac.
// Each reports answered or not, the code and the time. Together they tell a limit on Ty's account (every lane refused)
// from a fault in fm serve (the shortcut answers, fm serve does not), and whether Cloud Pro is a second free lane. Three
// private-cloud calls. Each shortcut call is logged in LocAI's private-cloud usage (via shortcut, purpose probe), as the
// app logs its own. Never the answer's text: only whether it was the one word asked for.
import { senses, codeOf } from './pickup-lib.mjs';
import { launcher, LAUNCHER, planCalls, allowanceNotRun } from './launcher-client.mjs';

export const PROMPT = 'Reply with the single word ready.';
export const CLOUD = 'TAI Cloud', CLOUD_PRO = 'TAI Cloud Pro';
export const DEADLINE_MS = 90_000;
const ready = (t) => /^\W*ready\W*$/i.test(String(t ?? ''));

/** fm serve's answer, read from the launcher's NDJSON. Pure. */
export function pccLaneResult(lines, ms, httpStatus = 200) {
  let text = '', err = null, receipt = null;
  for (const j of lines) { if (j?.type === 'text') text += j.text ?? ''; if (j?.type === 'done') receipt = j.receipt ?? null; if (j?.type === 'error') { err = j; receipt = j.receipt ?? null; } }
  const metrics = { ms, answered: !err && text.trim().length > 0, saidReady: ready(text), httpStatus: receipt?.httpStatus ?? httpStatus, bytes: receipt?.bytes ?? 0 };
  if (metrics.answered) return { status: 'pass', code: metrics.saidReady ? 'ANSWERED' : 'ANSWERED_OTHER_WORDS', metrics };
  // P1: Apple's own code when it gave one, else the receipt's.
  return { status: 'fail', code: codeOf('PCC', err?.receipt?.error?.apple ?? err?.code ?? 'empty'), metrics };
}
/** A shortcut's answer, from LocAI Senses' result (pickup-pcc-escalation's reading). Pure. */
export function shortcutLaneResult(r) {
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: r.code === 'deadline' || r.code === 'timeout' ? 'SHORTCUT_TIMED_OUT' : codeOf('SHORTCUT', r.code), metrics: { ms: r.totalMs ?? 0, answered: false } };
  const x = r.result ?? {}, text = typeof x.text === 'string' ? x.text : '', outcome = String(x.outcome ?? 'unknown');
  const metrics = { ms: Number.isFinite(x.ms) ? x.ms : r.totalMs ?? 0, answered: outcome === 'ok' && text.trim().length > 0, saidReady: ready(text), exitCode: Number.isInteger(x.exitCode) ? x.exitCode : -1 };
  if (metrics.answered) return { status: 'pass', code: metrics.saidReady ? 'ANSWERED' : 'ANSWERED_OTHER_WORDS', metrics };
  return { status: 'fail', code: outcome === 'ok' ? 'SHORTCUT_EMPTY' : codeOf('SHORTCUT', outcome), metrics };
}
/** Whether a shortcut of this exact name is on this Mac (LocAI Senses' list of every shortcut, names only). */
export async function hasShortcut(ctx, name) {
  const l = await senses(ctx, 'shortcuts', 'list', { folder: 'TAI', all: true }, { deadlineMs: 50_000 });
  if (l.notRunning) return { notRunning: true };
  if (!l.ok) return { unknown: true, code: l.code };
  return { found: (l.result?.names ?? []).includes(name) };
}

export async function runPccLane(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const allow = await planCalls(ctx, { planned: 1 });   // v6.8.8.7 s2 (A4)
  if (!allow.allowed) return allowanceNotRun(allow);
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/pcc/chat`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(DEADLINE_MS),
      body: JSON.stringify({ requestId: `replay-lane-${Date.now().toString(36)}`, purpose: 'probe', temperature: 0, maxTokens: 20, messages: [{ role: 'user', content: PROMPT }] }) });
    const ms = Math.round(performance.now() - t0);
    if (!r.ok) return { status: 'fail', code: `PCC_HTTP_${r.status}`, metrics: { ms, answered: false, httpStatus: r.status } };
    const lines = (await r.text()).split('\n').filter((l) => l.trim()).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
    return pccLaneResult(lines, ms);
  } catch (e) {
    if ((e?.cause?.code ?? e?.code) === 'ECONNREFUSED') return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
    return { status: 'fail', code: e?.name === 'TimeoutError' ? 'PCC_TIMED_OUT' : 'PCC_REQUEST_FAILED', metrics: { ms: Math.round(performance.now() - t0), answered: false } };
  }
}
async function runShortcutLane(ctx, name) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const has = await hasShortcut(ctx, name);
  if (has.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (has.found === false) return { status: 'not-run', code: 'SHORTCUT_NOT_ON_THIS_MAC' };
  // v6.8.8.7 s2 (A4): "TAI Cloud Pro" spends Cloud Pro's own allowance; "TAI Cloud" the private cloud's.
  const route = name === CLOUD_PRO ? 'cloud-pro' : 'pcc', allow = await planCalls(ctx, { planned: 1, route });
  if (!allow.allowed) return allowanceNotRun(allow);
  ctx.event?.(`running the ${name} shortcut`);
  const r = await senses(ctx, 'shortcuts', 'run', { name, inputText: PROMPT, deadlineMs: DEADLINE_MS }, { deadlineMs: DEADLINE_MS + 5000 });
  const out = shortcutLaneResult(r);
  // Logged like the app's own shortcut-lane calls, so "Private cloud today" counts it (only when it ran).
  if (!r.notRunning && r.ok) await launcher(ctx, '/tai/pcc/usage', { via: 'shortcut', ok: out.status === 'pass', purpose: 'probe', route }).catch(() => undefined);
  return { ...out, metrics: { ...(out.metrics ?? {}), listed: has.found === true } };
}
export const runCloudLane = (ctx) => runShortcutLane(ctx, CLOUD);
export const runCloudProLane = (ctx) => runShortcutLane(ctx, CLOUD_PRO);
