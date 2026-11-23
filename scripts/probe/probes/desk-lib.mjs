// v6.8.7.3 — shared by the desk-1 Desk Lab probes. The reworked Desk Lab records numbers-and-flags rows in LocAI's local
// telemetry store (suite hands-workspace, field `event`, payload in `metrics`); the contract is `DeskRecords` in
// src/utils/tai/senses/deskProtocol.ts: desk-calibrated, desk-sample (once a second), desk-relearn, desk-object, desk-select,
// desk-lift, replica-gesture, desk-hold, desk-debug, desk-replay, plus the per-second `gesture-sample` summaries. A probe
// can't use a desk, so it asks Ty to, then reads the rows back for this exact commit. Numbers, flags and codes only.
import { launcher, sleep } from './launcher-client.mjs';
import { sourceRows, SAMPLE_SETTLE_MS } from './hands-workspace-evidence.mjs';
import { median, p95 } from './pickup-desk-lib.mjs';

const r1 = x => x == null ? -1 : Math.round(x * 10) / 10;
const r4 = x => x == null ? -1 : Math.round(x * 10000) / 10000;
const cap = s => s[0].toUpperCase() + s.slice(1);
const yes = a => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const no = a => ['n', 'no'].includes(String(a ?? '').trim().toLowerCase());
export const answeredYes = yes;
export const answeredNo = no;

/** Every Desk Lab row since `since` for this commit: { notRunning, rows: [{ event, runId, at, metrics }] }. */
export async function deskRows(ctx, since) {
  const r = await launcher(ctx, `/tai/telemetry/bench?suite=hands-workspace&limit=5000&since=${Math.max(0, Math.floor(since))}`);
  if (r.notRunning) return { notRunning: true, rows: [] };
  if (!r.ok) return { rows: [] };
  return { rows: sourceRows(r.body.runs, ctx.identity, since).filter(x => /^desk-|^replica-gesture$|^gesture-sample$|^tai-dock$/.test(String(x.event))).sort((a, b) => a.at - b.at) };
}
const of = (rows, event) => rows.filter(r => r.event === event).map(r => r.metrics ?? {});
export const rowsOf = of;   // desk2-lib.mjs reads the Checkpoint 2 rows the same way
const summaries = rows => of(rows, 'gesture-sample').filter(m => m.summary === true);

/* Ty's desk-1 receipt on c90d681b: three steps came back "not run" although his snapshots show them working. He had
 * already set things down and lifted one before the probe asked. So a step counts what the Desk Lab recorded since the
 * first desk probe of this run began (same commit, same stage), not only since its own question. `own: true` keeps a
 * step to its own seconds (the measurements: shimmer, speed). */
const stageBegan = new Map();
/** v6.8.8 D0: the commits whose desk question was answered y, and from when that step read. A later step of the same
 *  stage that asks nothing (desk3-capture-measure-closeup) reads from there; null when no question was answered y. */
const confirmed = new Map();
export const deskStageBegan = ctx => confirmed.get(ctx.identity?.commit ?? '') ?? null;
/** Ask Ty, wait, read the rows. Returns { result } when the probe can't go on, else { rows }. Shared by every desk probe.
 *  v6.8.8 D1 correction: `steps` (lines) are printed before the question, one per line, so a long instruction is numbered
 *  steps and the question itself stays one short line. `watch(rows)` is called with the rows so far every `ctx.pollMs`
 *  (2 s) while the question is on the screen and returns lines to print (progress such as "object 1 of 3 done"); the
 *  wait is Ty's, so it never counts against the step's limit. */
export async function askThenRead(ctx, ask, { since: from, own = false, steps = null, watch = null } = {}) {
  const ping = await launcher(ctx, '/tai/native/status');
  if (ping.notRunning) return { result: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!ctx.ask) return { result: { status: 'not-run', code: 'OWNER_CHECK_NEEDED' } };
  const asked = (ctx.now ?? Date.now)(), key = ctx.identity?.commit ?? '';
  if (!stageBegan.has(key)) stageBegan.set(key, asked);
  const since = from ?? (own ? asked : stageBegan.get(key));
  const say = line => { try { (ctx.out ?? process.stdout).write(`${line}\n`); } catch { /* no terminal */ } };
  for (const line of steps ?? []) say(line);
  let waiting = true, timer = null;
  const poll = async () => {
    if (!waiting) return;
    try { const { rows } = await deskRows(ctx, since); if (waiting) for (const line of (await watch(rows)) ?? []) say(line); } catch { /* progress is a courtesy */ }
    if (waiting) { timer = setTimeout(poll, ctx.pollMs ?? 2000); timer.unref?.(); }
  };
  if (watch) { timer = setTimeout(poll, ctx.pollMs ?? 2000); timer.unref?.(); }
  let answer;
  try { answer = await ctx.ask(ask); } finally { waiting = false; clearTimeout(timer); }
  if (!yes(answer)) return { result: { status: 'not-run', code: 'OWNER_SKIPPED' } };
  confirmed.set(key, since);
  await sleep(ctx.settleMs ?? SAMPLE_SETTLE_MS);
  const { rows, notRunning } = await deskRows(ctx, since);
  if (notRunning) return { result: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  return { rows };
}

export function classifyCalibration(rows) {
  const c = of(rows, 'desk-calibrated'), saved = c.filter(m => m.saved === true), last = saved.at(-1) ?? c.at(-1);
  const metrics = { saved: saved.length > 0, areaShare: last?.areaShare ?? -1, recalibrated: c.some(m => m.recalibrated === true) };
  if (!c.length) return { status: 'not-run', code: 'NO_CALIBRATION_RECORDED', metrics };
  return saved.length ? { status: 'pass', code: 'CALIBRATION_SAVED', metrics } : { status: 'fail', code: 'CALIBRATION_NOT_SAVED', metrics };
}

export function classifyReferenceNoise(rows) {
  const samples = of(rows, 'desk-sample').filter(m => m.replay !== true), quiet = samples.filter(m => m.watching === true && m.hands === 0);
  const noise = quiet.map(m => m.noise).filter(Number.isFinite), relearns = of(rows, 'desk-relearn');
  const metrics = { seconds: quiet.length, referenceNoise: r4(median(noise)), referenceNoiseMax: noise.length ? r4(Math.max(...noise)) : -1,
    relearns: relearns.length, suggestedRecalibrate: relearns.some(m => m.suggestedRecalibrate === true) };
  if (samples.length && !samples.some(m => m.watching === true)) return { status: 'fail', code: 'DESK_NEVER_WATCHING', metrics };
  if (quiet.length < 8) return { status: 'not-run', code: 'TOO_FEW_QUIET_SECONDS', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

export function classifyObjects(rows) {
  const objs = of(rows, 'desk-object'), numbers = [...new Set(objs.filter(m => m.appeared === true).map(m => m.number))].sort((a, b) => a - b);
  const last = n => objs.filter(m => m.number === n && (m.appeared === true || m.refined === true)).at(-1);
  const metrics = { appeared: numbers.length, objects: Math.max(0, ...of(rows, 'desk-sample').map(m => Number.isFinite(m.objects) ? m.objects : 0)) };
  for (let i = 1; i <= 3; i++) {
    const m = numbers[i - 1] === undefined ? undefined : last(numbers[i - 1]);
    Object.assign(metrics, { [`agreement${i}`]: m?.agreement ?? -1, [`instanceScore${i}`]: m?.instanceScore ?? -1, [`outlineShare${i}`]: m?.outlineShare ?? -1, [`dashed${i}`]: m?.dashed === true, [`picture${i}`]: m?.picture === true });
  }
  if (!numbers.length) return { status: 'not-run', code: 'NO_OBJECT_RECORDED', metrics };
  return numbers.length >= 3 ? { status: 'pass', code: 'THREE_OUTLINED', metrics } : { status: 'fail', code: 'FEWER_THAN_THREE', metrics };
}

export function classifySelect(rows) {
  const s = of(rows, 'desk-select'), distinct = f => new Set(s.filter(f).map(m => m.number)).size;
  const metrics = { byPoint: distinct(m => m.byPoint === true), byGrab: distinct(m => m.byGrab === true), byTag: distinct(m => m.byTag === true),
    medianHoldMs: r1(median(s.filter(m => m.byPoint === true).map(m => m.holdMs).filter(x => x >= 0))) };
  if (!s.length) return { status: 'not-run', code: 'NO_SELECTION_RECORDED', metrics };
  if (metrics.byPoint < 3) return { status: 'fail', code: 'POINT_SELECTED_FEWER', metrics };
  return { status: 'pass', code: metrics.byGrab >= 1 ? 'SELECTED_BY_POINT_AND_GRAB' : 'SELECTED_BY_POINT', metrics };
}

export function classifyPickup(rows, ownerSawCopy = null) {
  const lifts = of(rows, 'desk-lift'), picked = lifts.filter(m => m.byPickup === true && m.found === true), best = picked.at(-1);
  const metrics = { lifts: lifts.length, byPickup: lifts.filter(m => m.byPickup === true).length, byPointHold: lifts.filter(m => m.byPointHold === true).length, byButton: lifts.filter(m => m.byButton === true).length,
    found: lifts.filter(m => m.found === true).length, pickupMs: r1(median(picked.map(m => m.ms).filter(x => x >= 0))),
    cutoutWidth: best?.cutoutWidth ?? -1, cutoutHeight: best?.cutoutHeight ?? -1, cutoutBytes: best?.cutoutBytes ?? -1 };
  if (ownerSawCopy !== null) metrics.ownerSawCopy = ownerSawCopy;
  if (!lifts.length) return { status: 'not-run', code: 'NO_LIFT_RECORDED', metrics };
  if (!picked.length) return { status: 'fail', code: 'NO_PICKUP_LIFT', metrics };
  if (ownerSawCopy === false) return { status: 'fail', code: 'OWNER_SAW_NO_COPY', metrics };
  if (ownerSawCopy === null) return { status: 'not-run', code: 'OWNER_DID_NOT_ANSWER', metrics };
  return { status: 'pass', code: 'PEELED_ON_PICKUP', metrics };
}

export const HANDLING = ['grab', 'move', 'turn', 'twoHand', 'shove', 'dock'];
export function classifyHandling(rows) {
  const g = of(rows, 'replica-gesture'), n = k => g.filter(m => m[k] === true).length;
  const metrics = { grab: n('grab'), move: n('move'), turn: n('turn'), twoHand: n('twoHand'), resize: n('resize'), shove: n('shovePush') + n('shoveSwipe'), shovePush: n('shovePush'), shoveSwipe: n('shoveSwipe'),
    dock: n('dock'), drop: n('drop'), hover: n('hover'), flip: n('flip'), fromShelf: n('fromShelf') };   // flip and fromShelf: reported, not required
  for (const k of HANDLING) if (!metrics[k]) metrics[`missing${cap(k)}`] = true;
  if (!g.length) return { status: 'not-run', code: 'NO_GESTURE_RECORDED', metrics };
  return HANDLING.every(k => metrics[k] > 0) ? { status: 'pass', code: 'ALL_HANDLED', metrics } : { status: 'fail', code: 'HANDLING_NOT_RECOGNISED', metrics };
}

export function classifyHoldRates(rows) {
  const h = of(rows, 'desk-hold'), pinch = h.filter(m => m.pinch === true), fist = h.filter(m => m.fist === true);
  const frames = xs => xs.reduce((a, m) => a + (m.held ?? 0) + (m.missed ?? 0), 0), rate = xs => frames(xs) > 0 ? r4(xs.reduce((a, m) => a + (m.held ?? 0), 0) / frames(xs)) : -1;
  const metrics = { pinchGrabs: pinch.length, fistGrabs: fist.length, pinchHoldRate: rate(pinch), fistHoldRate: rate(fist), pinchFrames: frames(pinch), fistFrames: frames(fist) };
  if (!h.length) return { status: 'not-run', code: 'NO_HOLD_RECORDED', metrics };
  const p = metrics.pinchFrames >= 20, f = metrics.fistFrames >= 20;
  if (p && f) return { status: 'pass', code: 'MEASURED_BOTH', metrics };
  if (p) return { status: 'pass', code: 'MEASURED_PINCH_ONLY', metrics };
  if (f) return { status: 'pass', code: 'MEASURED_FIST_ONLY', metrics };
  return { status: 'not-run', code: 'TOO_FEW_HOLD_FRAMES', metrics };
}

export function classifySpeed(rows) {
  const moving = summaries(rows).filter(m => m.hands > 0), at30 = moving.filter(m => m.analysisRate >= 25), ok = xs => xs.filter(x => x >= 0);
  const metrics = { seconds: moving.length, analysisFpsMoving: r1(median(at30.map(m => m.fps))), analysisFpsAll: r1(median(moving.map(m => m.fps))), secondsAt30: at30.length,
    delayMs: r1(median(ok(moving.map(m => m.delayMs)))), delayMsP95: r1(p95(ok(moving.map(m => m.delayMs)))), cpuPercent: r1(median(ok(moving.map(m => m.cpuPercent)))), cpuPercentP95: r1(p95(ok(moving.map(m => m.cpuPercent)))),
    deskMs: r1(median(ok(of(rows, 'desk-sample').map(m => m.deskMs)))) };
  if (metrics.secondsAt30 >= 5 && metrics.analysisFpsMoving >= 24) return { status: 'pass', code: 'MEASURED_30', metrics };
  if (moving.length >= 10) return { status: 'fail', code: 'NOT_30_WHILE_MOVING', metrics };
  return { status: 'not-run', code: 'TOO_FEW_SECONDS', metrics };
}

export function classifyReplay(rows) {
  const clips = of(rows, 'desk-debug').filter(m => m.clip === true), saved = clips.filter(m => m.saved === true), replays = of(rows, 'desk-replay'), last = replays.at(-1), clip = saved.at(-1);
  const metrics = { clipSaved: saved.length > 0, clipFrames: clip?.frames ?? -1, clipBytes: clip?.bytes ?? -1, replayFrames: last?.frames ?? -1, replayEvents: last?.events ?? -1,
    replayObjects: last?.objects ?? -1, replaySelections: last?.selections ?? -1, replayNoise: last?.noise ?? -1, replayRelearns: last?.relearns ?? -1 };
  if (!last) return { status: 'not-run', code: saved.length ? 'NO_REPLAY_RECORDED' : 'NO_CLIP_RECORDED', metrics };
  return last.frames > 0 ? { status: 'pass', code: 'REPLAYED', metrics } : { status: 'fail', code: 'REPLAY_EMPTY', metrics };
}
