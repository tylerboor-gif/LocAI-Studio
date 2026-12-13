// v6.8.8.3 Gate 0 (G0.1), stage sleep-1 (shared library; since G0.1 no step runs this file itself): what the sleep pass would look at and plan, on Ty's real stores, changing nothing.
// It reads the launcher's GET /tai/sleep/dry-run (scripts/tai-store/sleep.mjs dryRun), which plans as a pass would and
// applies nothing. Counts and settings only: no memory text, no turn text, no ids.
//
// Cause of the empty receipt (5d6f6376 posted `metrics: {}`): v6.8.8.2's `flat()` named metrics `memories.live`,
// `friction.signals.hand-up` and so on, but a receipt metric must match ^[a-z][a-zA-Z0-9_]{0,47}$ (receipt.mjs METRIC), so
// `sanitizeResult` dropped every one; and the dry run has more than MAX_METRICS (64) numbers for one result. Now every
// metric is camelCase (`memoriesLive`, `turnsWeekN`, `frictionCutOff`) and the stage posts five results, each within 64:
// sleep1-memories, sleep1-turns, sleep1-friction, sleep1-learning, sleep1-passes. The dry run is read once per stage run.
import { launcher } from './launcher-client.mjs';

export const MAX_RESULT_METRICS = 64;   // receipt.mjs MAX_METRICS
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;

/** `hand-up` → `HandUp`, `qwen-apple` → `QwenApple`, `apple_model` → `AppleModel`. Pure. */
export const pascal = (s) => String(s ?? '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('') || 'None';
/** A receipt-shaped metric name: camelCase prefix plus the key in PascalCase, at most 48 characters. Pure. */
export const metricName = (prefix, key) => `${prefix}${pascal(key)}`.slice(0, 48);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Numbers and booleans of one map (one level), each under `prefix`. Strings, arrays and nested maps are skipped. Pure. */
export function counts(prefix, o, out = {}) {
  for (const [k, v] of Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {})) {
    if (num(v) != null || typeof v === 'boolean') out[metricName(prefix, k)] = v;
  }
  return out;
}

/** sleep1-memories: live and retired, by tier, source and kind. */
export function memoriesMetrics(b) {
  const m = b?.memories ?? {}, out = {};
  out.memoriesLive = num(m.live) ?? 0; out.memoriesRetired = num(m.retired) ?? 0;
  counts('liveTier', m.liveByTier, out); counts('liveSource', m.liveBySource, out); counts('liveKind', m.liveByKind, out);
  counts('retiredSource', m.retiredBySource, out);
  return out;
}

const DAY_SCALARS = ['n', 'withRoute', 'withMemoryIds', 'withMemoryIdsNonEmpty', 'deepTurns', 'deepWithMemory'];
/** sleep1-turns: the last day's totals, the week's by mode, tier, who answered and deep brain, and which records carry no
 *  intent (G0.2 item 3: by tier, and how many were late decisions). */
export function turnsMetrics(b) {
  const t = b?.turns ?? {}, out = {};
  for (const k of DAY_SCALARS) { out[metricName('turnsDay', k)] = num(t.day?.[k]) ?? 0; out[metricName('turnsWeek', k)] = num(t.week?.[k]) ?? 0; }
  counts('weekMode', t.week?.byMode, out); counts('weekTier', t.week?.byTier, out); counts('weekBy', t.week?.byAnsweredBy, out); counts('weekDeep', t.week?.byDeepBrain, out);
  const i = t.week?.intent ?? {};
  out.weekIntentMissing = num(i.missing) ?? 0; out.weekIntentUnknown = num(i.unknown) ?? 0; out.weekIntentMissingLate = num(i.missingLate) ?? 0;
  counts('weekNoIntentTier', i.missingByTier, out);
  counts('weekUnknownTier', i.unknownByTier, out); counts('weekUnknownSignal', i.unknownBySignal, out);   // v6.8.8.3 Gate E3.3: what the typed-unknown turns were
  return out;
}

/** sleep1-friction: every signal over the window, the seen ones, and records old and new with their signals. */
export function frictionMetrics(b) {
  const f = b?.friction ?? {}, out = {};
  counts('friction', f.signals, out); counts('seen', f.seen, out);
  out.recordsNew = num(f.newRecords) ?? 0; out.recordsOld = num(f.oldRecords) ?? 0;
  counts('newSig', f.newSignals, out); counts('oldSig', f.oldSignals, out);
  return out;
}

const APPLE_STATES = ['below-limit', 'approaching-limit', 'limit-reached'];
const PCC_WHY = ['within-budget', 'fm-serve-not-ready', 'limited', 'turn-first', 'check-budget', 'sleep-cap', 'reserve', 'no-account', 'nightly-cap', 'not-wired'];   // v6.8.8.7 s2 (A4): the launcher's plan decides, not Apple's gauge
/** sleep1-learning: consolidation steps, candidates (by kind, skipped, draftable, unjudgeable), the misses (up to four
 *  intents: the decision's own intent names), the memory fit, and the private cloud (its quota state and why it may not
 *  write, as true/false flags: a receipt carries no words). */
export function learningMetrics(b) {
  const out = {};
  counts('step', b?.consolidation?.steps, out);
  counts('cand', b?.candidates?.byKind, out); counts('skipped', b?.candidates?.skipped, out);
  out.candDraftable = num(b?.candidates?.draftable) ?? 0; out.candUnjudgeable = num(b?.candidates?.unjudgeable) ?? 0;
  out.quiet = b?.candidates?.quiet === true;
  out.draftsLeft = num(b?.candidates?.draftsLeft) ?? -1; out.draftsUsed24h = num(b?.candidates?.draftsUsed) ?? -1;   // G0.2: the nightly cap
  const misses = Array.isArray(b?.candidates?.misses) ? b.candidates.misses : [];
  out.missesN = misses.length;
  for (const x of [...misses].sort((p, q) => (q.turns ?? 0) - (p.turns ?? 0)).slice(0, 4)) {
    const k = pascal(x.intent).slice(0, 24);
    out[`miss${k}Turns`] = num(x.turns) ?? 0; out[`miss${k}AppleShare`] = num(x.appleShare) ?? 0; out[`miss${k}Rate`] = num(x.frictionRate) ?? 0;
  }
  out.fitUsed = num(b?.fit?.used) ?? 0; out.fitUnused = num(b?.fit?.unused) ?? 0; out.fitNeeded = num(b?.fit?.needed) ?? 0;
  out.fitMinScore = num(b?.fit?.minScore) ?? -1;
  const pc = b?.privateCloud ?? {};
  out.pccReachable = pc.reachable === true; out.pccMayWrite = pc.mayWrite === true;
  out.pccCallsLeft = num(pc.callsLeft) ?? -1; out.pccPerNight = num(pc.perNight) ?? -1; out.pccUsed24h = num(pc.used) ?? -1;
  // v6.8.8.8 s9 (Y1b): the teacher's share of the night's private-cloud calls (session 8, Gate M), as counts.
  out.teacherPerNight = num(pc.teacher?.perNight) ?? -1; out.teacherUsed24h = num(pc.teacher?.used) ?? -1; out.teacherRows = num(pc.teacher?.rows) ?? -1;
  for (const s of APPLE_STATES) out[metricName('pccState', s)] = pc.appleState === s;
  for (const w of PCC_WHY) out[metricName('pccWhy', w)] = pc.why === w;
  out.windowDays = num(b?.windowDays) ?? -1;
  return out;
}

const PASS_FIELDS = ['steps', 'changes', 'candidates', 'kept', 'pccCalls'];
/** sleep1-passes: the last 10 finished passes as numbers, newest first (`p1` is the newest): hours ago, steps, changes,
 *  candidates replayed, kept, private-cloud calls. `now` is the probe's clock. */
export function passesMetrics(b, now = Date.now()) {
  const passes = (Array.isArray(b?.passes) ? b.passes : []).slice(-10).reverse(), out = { passesN: passes.length, passesYields: 0 };
  passes.forEach((p, i) => {
    out[`p${i + 1}AgoH`] = Number.isFinite(p?.at) ? Math.round(((now - p.at) / 3_600_000) * 10) / 10 : -1;
    for (const k of PASS_FIELDS) out[metricName(`p${i + 1}`, k)] = num(p?.[k]) ?? -1;
    out.passesYields += num(p?.yields) ?? 0;
  });
  return out;
}

export const PARTS = Object.freeze({ memories: memoriesMetrics, turns: turnsMetrics, friction: frictionMetrics, learning: learningMetrics, passes: passesMetrics });

/** Keep a result within the receipt's limits: valid names only, at most 63 metrics plus `metricsDropped` when over. Pure. */
export function within(metrics) {
  const ok = Object.entries(metrics).filter(([k]) => METRIC.test(k));
  if (ok.length <= MAX_RESULT_METRICS) return Object.fromEntries(ok);
  return { ...Object.fromEntries(ok.slice(0, MAX_RESULT_METRICS - 1)), metricsDropped: ok.length - (MAX_RESULT_METRICS - 1) };
}

/* The dry run is read once per stage run (five results share it), keyed by the fetch it went through. */
const reads = new WeakMap();
export function readDryRun(ctx) {
  const key = ctx.fetchImpl ?? globalThis.fetch;
  if (!reads.has(key)) reads.set(key, launcher(ctx, '/tai/sleep/dry-run', undefined, 60_000));
  return reads.get(key);
}

/** One result of the stage: `part` is a key of PARTS. */
export async function runPart(part, ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const r = await readDryRun(ctx);
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok || !r.body?.memories) return { status: 'fail', code: r.status === 404 ? 'SLEEP_NOT_RUNNING' : 'DRY_RUN_FAILED', metrics: { httpStatus: r.status ?? 0 } };
  return { status: 'pass', code: 'MEASURED', metrics: within(PARTS[part](r.body, ctx.now?.() ?? Date.now())) };
}
