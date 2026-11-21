// v6.8.8 Block P, P0 — the steps of stage afm-2 (one probe-list entry each). The programs and compile/run helpers are in
// afm2-lib.mjs; this file judges each case's numbers into a receipt result. Pure judges are tested on Linux
// (scripts/probe/afm-2.test.mjs) with a fake exec and a fake launcher.
import { CASES, compileAndRun, compileFailure, errorInto, medianOf, notRanResult, sdkGate, worstOf } from './afm2-lib.mjs';
import { senses } from './pickup-lib.mjs';
import { newestRow, say } from './hub-rows.mjs';

const bool = v => v === true;
const int = v => (Number.isFinite(v) ? Math.round(v) : -1);

/** Run the first variant of a case that compiles. Returns { c, variant, metrics, detail } or { failed } with compile evidence. */
function firstCompiling(ctx, caseId, opts) {
  const metrics = {}, detail = {};
  for (const variant of CASES[caseId]) {
    const c = compileAndRun(ctx, caseId, variant, opts);
    const p = CASES[caseId].length > 1 ? variant.id : '';
    if (!c.compiled) { const f = compileFailure(c, p); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); continue; }
    if (p) metrics[`${p}Compiled`] = true;
    metrics.compileMs = c.compileMs;
    return { c, variant, metrics, detail };
  }
  return { failed: true, metrics: { compiled: false, ...metrics }, detail };
}

export const JUDGES = {
  'tools-per-profile'(o, m, d) {
    Object.assign(m, { firstAnswered: bool(o.aAnswered), callsInFirst: int(o.callsA), codeInFirst: bool(o.codeInA), secondAnswered: bool(o.bAnswered), callsInSecond: int(o.callsB), codeInSecond: bool(o.codeInB), firstMs: int(o.aMs), secondMs: int(o.bMs) });
    errorInto('first', o.aError, m, d); errorInto('second', o.bError, m, d);
    if (!m.firstAnswered) return { status: 'fail', code: 'FIRST_TURN_FAILED' };
    if (m.callsInFirst < 1) return { status: 'fail', code: 'MODEL_DID_NOT_CALL_TOOL_IN_FIRST' };
    if (!m.codeInFirst) return { status: 'fail', code: 'TOOL_CALLED_ANSWER_LACKS_ITS_RESULT' };
    if (m.callsInSecond > 0) return { status: 'fail', code: 'TOOL_CALLED_IN_SECOND_PROFILE' };
    if (m.codeInSecond) return { status: 'fail', code: 'SECOND_PROFILE_GAVE_THE_TOOLS_ANSWER' };
    return { status: 'pass', code: m.secondAnswered ? 'TOOL_ONLY_IN_FIRST_PROFILE' : 'TOOL_ONLY_IN_FIRST_PROFILE_SECOND_ERRED' };
  },
  'tool-call-hook'(o, m, d) {
    Object.assign(m, { threw: bool(o.threw), errorIsHookRefusal: bool(o.errorIsHookRefusal), errorNamesHookRefusal: bool(o.errorNamesHookRefusal), hookCalls: int(o.hookCalls), toolBodyRuns: int(o.toolBodyRuns), ms: int(o.ms), codeInAnswer: bool(o.codeInAnswer) });
    errorInto('caller', o.error, m, d);
    if (m.toolBodyRuns > 0) return { status: 'fail', code: 'TOOL_RAN_DESPITE_HOOK' };
    if (!m.threw) return { status: 'fail', code: m.hookCalls > 0 ? 'HOOK_THREW_BUT_TURN_ANSWERED' : 'MODEL_DID_NOT_CALL_TOOL' };
    if (!m.errorIsHookRefusal && !m.errorNamesHookRefusal) return { status: 'fail', code: m.hookCalls > 0 ? 'HOOK_ERROR_REACHED_CALLER_WRAPPED_UNNAMED' : 'OTHER_ERROR_REACHED_CALLER' };
    return { status: 'pass', code: m.errorIsHookRefusal ? 'HOOK_REFUSED_ERROR_REACHED_CALLER' : 'HOOK_REFUSED_ERROR_REACHED_CALLER_WRAPPED' };
  },
  'history-transform'(o, m, d) {
    Object.assign(m, { keepLast: int(o.keepLast), transformCalls: int(o.transformCalls), transformSawEntries: int(o.transformSawEntries), recalledUnderShort: bool(o.recalledUnderShort), recalledAfter: bool(o.recalledAfter),
      countBefore: int(o.countBefore), countAfterShort: int(o.countAfterShort), countAfterFull: int(o.countAfterFull), shortMs: int(o.shortMs), fullMs: int(o.fullMs) });
    errorInto('short', o.shortError, m, d); errorInto('full', o.fullError, m, d);
    if (m.transformCalls < 1) return { status: 'fail', code: 'TRANSFORM_NEVER_CALLED' };
    if (m.recalledUnderShort) return { status: 'fail', code: 'TRIMMED_PROFILE_STILL_RECALLED' };
    if (m.countAfterShort <= m.countBefore) return { status: 'fail', code: 'STORED_HISTORY_CHANGED' };
    if (!m.recalledAfter) return { status: 'fail', code: 'STORED_HISTORY_NOT_RECALLED_AFTER' };
    return { status: 'pass', code: 'TRIMMED_VIEW_STORED_HISTORY_KEPT' };
  },
  continuity(o, m, d) {
    Object.assign(m, { recalled: bool(o.recalled), countBefore: int(o.countBefore), countAfter: int(o.countAfter), recallMs: int(o.t3Ms) });
    errorInto('recall', o.t3Error, m, d);
    if (!bool(o.t3Answered)) return { status: 'fail', code: 'TURN_AFTER_SWITCH_FAILED' };
    if (m.countAfter <= m.countBefore) return { status: 'fail', code: 'HISTORY_RESET_BY_SWITCH' };
    return m.recalled ? { status: 'pass', code: 'FACT_RECALLED_ACROSS_SWITCH' } : { status: 'fail', code: 'FACT_LOST_ACROSS_SWITCH' };
  },
  'switch-cost'(o, m) {
    const stay = Array.isArray(o.stayMs) ? o.stayMs.map(Number) : [], sw = Array.isArray(o.switchMs) ? o.switchMs.map(Number) : [];
    Object.assign(m, { stayTurns: stay.filter(x => x >= 0).length, switchTurns: sw.filter(x => x >= 0).length, stayMedianMs: medianOf(stay), stayWorstMs: worstOf(stay), switchMedianMs: medianOf(sw), switchWorstMs: worstOf(sw) });
    if (m.stayMedianMs >= 0 && m.switchMedianMs >= 0) m.switchCostMedianMs = m.switchMedianMs - m.stayMedianMs;
    return m.stayTurns === 5 && m.switchTurns === 5 ? { status: 'pass', code: 'MEASURED' } : { status: 'fail', code: 'SOME_TURNS_GAVE_NO_WORDS' };
  },
  'picture-in-session'(o, m, d) {
    Object.assign(m, { pictureAnswered: bool(o.pictureAnswered), pictureMs: int(o.pictureMs), saidRed: bool(o.saidRed), countBefore: int(o.countBefore), countAfterPicture: int(o.countAfterPicture), recalledAfterPicture: bool(o.recalledAfterPicture) });
    errorInto('picture', o.pictureError, m, d);
    return m.pictureAnswered ? { status: 'pass', code: m.saidRed ? 'PICTURE_ANSWERED_IN_SESSION' : 'PICTURE_ANSWERED_OTHER_WORDS' } : { status: 'fail', code: 'PICTURE_NOT_ANSWERED_IN_SESSION' };
  },
};

/** One standalone case: SDK gate, compile and run, judge. */
export async function runCase(ctx, caseId, opts = {}) {
  const gate = sdkGate(ctx); if (gate) return gate;
  ctx.event?.(`compiling ${caseId}`);
  const r = firstCompiling(ctx, caseId, opts);
  if (r.failed) return { status: 'fail', code: 'DOES_NOT_COMPILE', metrics: r.metrics, detail: r.detail };
  const metrics = { compiled: true, ...r.metrics, runMs: r.c.runMs ?? 0 }, detail = { ...r.detail };
  if (CASES[caseId].length > 1) metrics.variantUsed = CASES[caseId].indexOf(r.variant) + 1;
  const early = notRanResult(r.c, metrics); if (early) return { ...early, ...(Object.keys(detail).length ? { detail: { ...detail, ...(early.detail ?? {}) } } : {}) };
  const verdict = JUDGES[caseId](r.c.out, metrics, detail);
  return { ...verdict, metrics, ...(Object.keys(detail).length ? { detail } : {}) };
}

/** b. modifiers: every variant compiled and run on its own. */
export async function runModifiers(ctx) {
  const gate = sdkGate(ctx); if (gate) return gate;
  const metrics = {}, detail = {};
  let ran = 0;
  for (const v of CASES.modifiers) {
    ctx.event?.(`compiling modifiers ${v.id}`);
    const c = compileAndRun(ctx, 'modifiers', v);
    if (!c.compiled) { const f = compileFailure(c, v.id); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); continue; }
    metrics[`${v.id}Compiled`] = true;
    if (!c.ran) { detail[`${v.id}Run`] = c.runCode ?? 'RUN_FAILED'; continue; }
    if (c.out.outcome === 'model-unavailable') return { status: 'not-run', code: 'AFM_UNAVAILABLE', metrics };
    metrics[`${v.id}Answered`] = bool(c.out.answered); metrics[`${v.id}Correct`] = bool(c.out.correct); metrics[`${v.id}Ms`] = int(c.out.ms);
    errorInto(v.id, c.out.error, metrics, detail);
    if (c.out.answered === true) ran++;
  }
  metrics.modifiers = CASES.modifiers.length; metrics.modifiersAnswered = ran;
  const status = ran === CASES.modifiers.length ? 'pass' : 'fail';
  return { status, code: status === 'pass' ? 'ALL_MODIFIERS_RAN' : ran ? 'SOME_MODIFIERS_FAILED' : 'NO_MODIFIER_RAN', metrics, ...(Object.keys(detail).length ? { detail } : {}) };
}

// ── h. pcc-as-model ─────────────────────────────────────────────────────────────────────────────────────────────
export const PCC_ASK = [
  "This step spends two calls of your free daily Private Cloud Compute allowance (one from a small test program, one from LocAI Senses).",
  'Nothing private is sent: both send only the fixed prompt "Reply with the single word ready."',
  'Start? Type y (yes) or s (skip):',
].join('\n');

/** LocAI Senses' answer (afm2Probe.pccProfile) into metrics and detail. Pure. */
export function sensesPcc(r, m, d) {
  if (r.notRunning) { m.sensesReached = false; d.sensesErrorCode = 'LOCAI_NOT_RUNNING'; return false; }
  if (r.ok) {
    const x = r.result ?? {};
    Object.assign(m, { sensesReached: true, sensesAnswered: bool(x.answered), sensesSaidReady: bool(x.saidReady), sensesMs: int(x.ms) });
    return m.sensesAnswered;
  }
  m.sensesReached = r.code !== 'policy' && r.code !== 'request-failed';
  m.sensesAnswered = false;
  d.sensesErrorCode = r.code === 'policy' ? 'SENSES_HAS_NO_AFM2_PROBE' : r.code === 'not-compiled' ? 'SENSES_SPELLING_NOT_COMPILED' : String(r.code ?? 'unknown').slice(0, 60);
  const parts = /type=(\S*) case=(\S*) domain=(\S*) code=(-?\d+)(?: ms=(\d+))?/.exec(String(r.message ?? ''));
  if (parts) { d.sensesErrorType = parts[1]; d.sensesErrorCase = parts[2]; d.sensesErrorDomain = parts[3]; m.sensesErrorNsCode = Number(parts[4]); if (parts[5]) m.sensesMs = Number(parts[5]); }
  return false;
}

export async function runPcc(ctx, { invokeSenses = senses } = {}) {
  const gate = sdkGate(ctx); if (gate) return gate;
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  if (!/^y/i.test(String((await ctx.ask(PCC_ASK)) ?? '').trim())) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  const metrics = {}, detail = {};
  ctx.event?.('compiling pcc-as-model');
  const c = compileAndRun(ctx, 'pcc-as-model', CASES['pcc-as-model'][0], { runTimeoutMs: 120_000 });
  let standalone = false;
  if (!c.compiled) { const f = compileFailure(c, 'standalone'); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); }
  else {
    metrics.standaloneCompiled = true;
    if (!c.ran) detail.standaloneRun = c.runCode ?? 'RUN_FAILED';
    else { standalone = bool(c.out.answered); Object.assign(metrics, { standaloneAnswered: standalone, standaloneSaidReady: bool(c.out.saidReady), standaloneMs: int(c.out.ms) }); errorInto('standalone', c.out.error, metrics, detail); }
  }
  ctx.event?.('asking LocAI Senses');
  const fromSenses = sensesPcc(await invokeSenses(ctx, 'afm2Probe', 'pccProfile', {}, { deadlineMs: 90_000 }), metrics, detail);
  const code = !c.compiled ? 'STANDALONE_DOES_NOT_COMPILE' : standalone && fromSenses ? 'BOTH_ANSWERED' : standalone ? 'STANDALONE_ONLY' : fromSenses ? 'SENSES_ONLY' : 'NEITHER_ANSWERED';
  return { status: code === 'BOTH_ANSWERED' ? 'pass' : 'fail', code, metrics, ...(Object.keys(detail).length ? { detail } : {}) };
}

// ── picture-compare ─────────────────────────────────────────────────────────────────────────────────────────────
export const COMPARE_FIELDS = ['looks', 'appleScaled', 'qwenAsked', 'qwenAnswered', 'qwenMarked', 'qwenRight', 'qwenMedianMs', 'qwenWorstMs', 'appleAsked', 'appleAnswered', 'appleMarked', 'appleRight', 'appleMedianMs', 'appleWorstMs', 'appleFailed'];
/* v6.8.8 K2 (item 4) — the side-by-side cannot pass empty. Cause: on Ty's run the step returned pass MARKED with looks 1
   and every answered, marked and right count 0: "every answered answer is marked" held for zero answers. Done now also
   needs at least one marked answer from each model. (Gate M replaced K2's 20-minute wait with a question: runCompare.) */
const ERROR_KEY = /^appleError[A-Z][A-Za-z0-9]{0,29}$/;
const compareDone = r => r && r.appleAsked > 0 && r.appleMarked >= r.appleAnswered && r.qwenMarked >= r.qwenAnswered && r.appleMarked >= 1 && r.qwenMarked >= 1;
/** Apple's most frequent error code in the row (`appleErrorGuardrailRefusal` → `GUARDRAIL_REFUSAL`), or null. Pure. */
export function appleErrorOf(row) {
  const top = Object.entries(row ?? {}).filter(([k, v]) => ERROR_KEY.test(k) && Number.isFinite(v) && v > 0).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0].slice('appleError'.length).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase() : null;
}

/** The page's newest `picture-compare` row (numbers only) into a result. Pure. */
export function compareResult(row) {
  if (!row) return { status: 'not-run', code: 'NO_PICTURE_COMPARE_ROW' };
  const metrics = {};
  for (const k of COMPARE_FIELDS) metrics[k] = Number.isFinite(row[k]) ? Math.round(row[k]) : -1;
  for (const [k, v] of Object.entries(row)) if (ERROR_KEY.test(k) && Number.isFinite(v) && v > 0) metrics[k] = Math.round(v);
  if (!(metrics.appleAsked > 0)) return { status: 'not-run', code: 'APPLE_NOT_ASKED', metrics };
  if (!(metrics.appleAnswered > 0)) return { status: 'not-run', code: 'APPLE_DID_NOT_ANSWER', metrics, detail: { appleError: appleErrorOf(row) ?? 'NOT_RECORDED' } };
  if (!(metrics.qwenAnswered > 0)) return { status: 'not-run', code: 'QWEN_DID_NOT_ANSWER', metrics };
  const apple = metrics.appleMarked >= 1, qwen = metrics.qwenMarked >= 1;
  if (!apple || !qwen) return { status: 'not-run', code: !apple && !qwen ? 'NO_MARKED_ANSWER_FROM_EITHER_MODEL' : !apple ? 'NO_MARKED_APPLE_ANSWER' : 'NO_MARKED_QWEN_ANSWER', metrics };
  return { status: 'pass', code: compareDone(metrics) ? 'MARKED' : 'PARTLY_MARKED', metrics };
}

/* v6.8.8 Gate M (item 4b) — a question, like the desk-3 steps (desk-lib.mjs askThenRead). Cause: the step polled for
   up to 20 minutes and never said that the Workbench's table appears only once desk looks exist
   (src/components/insights/PictureCompare.tsx returns nothing without them), so Ty waited at an empty Workbench. It now
   prints what to do first (the looks), then the Workbench path, asks Ty to type y when every answer is marked (s to
   skip), and then reads the row once. Without Ty at the keyboard (--no-ask) it reads once, as before. */
export const COMPARE_STEPS = Object.freeze([
  'THIS STEP IS WAITING FOR YOU. About 10 minutes, no spend.',
  "1. In a conversation with the Desk Lab on, point at three or four objects one at a time and ask 'what is this?'; let TAI answer each.",
  "2. Then LocAI › Hub › Decision Lab › TAI's models › Workbench › Try Apple on a picture: press \"Ask Apple about all of them\" and mark each answer Right or Wrong (at least one of Apple's and one of Qwen's). The table there appears only once those desk looks exist.",
]);
export const COMPARE_ASK = 'Type y when every answer is marked (s to skip).';
export async function runCompare(ctx, { read = newestRow } = {}) {
  const now = () => (ctx.now ?? Date.now)();
  const c = { ...ctx, lookBackMs: ctx.lookBackMs ?? 3 * 60 * 60_000 };
  const t0 = now();
  if (ctx.ask) {
    for (const line of COMPARE_STEPS) say(ctx, line);
    const answer = String((await ctx.ask(COMPARE_ASK)) ?? '').trim().toLowerCase();
    if (answer !== 'y' && answer !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED', metrics: { waitedMs: Math.round(now() - t0) } };
    await (ctx.sleep ?? (ms => new Promise(res => setTimeout(res, ms))))(ctx.settleMs ?? 3_000);   // the page writes its row when it changes
  }
  const r = await read(c, 'picture-compare');
  const out = compareResult(r?.metrics ?? null);
  return { ...out, metrics: { ...(out.metrics ?? {}), waitedMs: Math.round(now() - t0) } };
}
