// v6.8.8 P1a — the steps of stage afm-3 (one probe-list entry each). Programs and the app's text are in afm3-lib.mjs;
// this file runs them and judges their numbers into receipt results. Pure judges are tested on Linux
// (scripts/probe/afm-3.test.mjs) with fixture outputs.
import { compileAndRun, compileFailure, errorInto, medianOf, notRanResult, sdkGate, worstOf } from './afm2-lib.mjs';
import { AFM3_PRELUDE, STAGE, SAMPLES, KINDS, CONDITIONS, LOCKER, FRESH_QUESTIONS, STALE_QUESTIONS, CANDIDATE_DESCRIPTION, BEFORE_P1B_DESCRIPTION, FRESH_FIELD, ABOUT_TY_QUESTIONS, NOT_ABOUT_TY_QUESTIONS, TY_GUARDRAILS, ABOUT_TY_CONTROL_QUESTION, ROUTER_TEXT_IDS, schemaWithAboutTy, appCode, stageText, schemaWith,
  switchRealProgram, oneSessionPrograms, permissiveProgram, guidedTextProgram, guidedSchemaProgram, decideWarmPrograms,
  permissiveSplitPrograms, SPLIT_VARIANTS, SPLIT_RUN_TIMEOUT_MS } from './afm3-lib.mjs';
import { senses, appleReady, codeOf } from './pickup-lib.mjs';
import { launcher, LAUNCHER } from './launcher-client.mjs';

const bool = v => v === true;
const int = v => (Number.isFinite(v) ? Math.round(v) : -1);
const nums = v => (Array.isArray(v) ? v.map(Number).filter(Number.isFinite) : []);
const words = xs => xs.filter(x => x >= 0).length;
const OPTS = { stage: STAGE, prelude: AFM3_PRELUDE };

/** The app's text for this run (cached on ctx), or a failure result. */
async function textOf(ctx) {
  if (ctx.afm3Text) return { t: ctx.afm3Text };
  try { ctx.afm3Text = stageText(ctx.app ?? await appCode(ctx.root)); return { t: ctx.afm3Text }; }
  catch (e) { return { failed: { status: 'fail', code: 'APP_CODE_NOT_READ', detail: { error: String(e?.message ?? e).split('\n')[0].slice(0, 200) } } }; }
}
/** Compile and run the first variant that compiles; compile evidence for those that did not. */
function firstCompiling(ctx, part, variants, opts = {}) {
  const metrics = {}, detail = {};
  for (const v of variants) {
    const c = compileAndRun(ctx, part, v, { ...OPTS, ...opts });
    const p = variants.length > 1 ? v.id : '';
    if (!c.compiled) { const f = compileFailure(c, p); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); continue; }
    metrics.compileMs = c.compileMs; metrics.runMs = c.runMs ?? 0;
    if (variants.length > 1) metrics.variantUsed = variants.indexOf(v) + 1;
    return { c, metrics, detail };
  }
  return { failed: true, metrics: { compiled: false, ...metrics }, detail };
}
const withDetail = (r, detail) => ({ ...r, ...(Object.keys(detail).length ? { detail: { ...detail, ...(r.detail ?? {}) } } : {}) });

/** A standalone part: gate, the app's text, compile, run, judge. */
async function standalone(ctx, name, variantsOf, judge, opts) {
  const gate = sdkGate(ctx); if (gate) return gate;
  const { t, failed } = await textOf(ctx); if (failed) return failed;
  ctx.event?.(`compiling ${name}`);
  const r = firstCompiling(ctx, name, variantsOf(t), opts);
  if (r.failed) return { status: 'fail', code: 'DOES_NOT_COMPILE', metrics: r.metrics, detail: r.detail };
  const metrics = { compiled: true, ...r.metrics }, detail = { ...r.detail };
  const early = notRanResult(r.c, metrics); if (early) return withDetail(early, detail);
  return withDetail({ ...judge(r.c.out, metrics, detail), metrics }, detail);
}

// ── judges (pure) ───────────────────────────────────────────────────────────────────────────────────────────────
/** a. Medians and worsts of first-word time per condition; recall of turn 1 after each. */
export function judgeSwitchReal(o, m) {
  let gave = 0, lost = [];
  for (const c of CONDITIONS) {
    const xs = nums(o[`${c}Ms`]);
    Object.assign(m, { [`${c}Turns`]: words(xs), [`${c}MedianMs`]: medianOf(xs), [`${c}WorstMs`]: worstOf(xs), [`${c}Recalled`]: bool(o[`${c}Recalled`]) });
    gave += words(xs); if (!bool(o[`${c}Recalled`])) lost.push(c);
  }
  for (const c of CONDITIONS.slice(1)) if (m.stayMedianMs >= 0 && m[`${c}MedianMs`] >= 0) m[`${c}CostMedianMs`] = m[`${c}MedianMs`] - m.stayMedianMs;
  Object.assign(m, { historyTurns: int(o.historyTurns), historyFailed: int(o.historyFailed), toolCalls: int(o.toolCalls) });
  if (gave < CONDITIONS.length * 5) return { status: 'fail', code: 'SOME_TURNS_GAVE_NO_WORDS' };
  if (lost.length) return { status: 'fail', code: `FACT_NOT_RECALLED_${lost.length === CONDITIONS.length ? 'AFTER_EVERY_CONDITION' : 'AFTER_SOME_CONDITIONS'}`, detail: { notRecalledAfter: lost.join(',') } };
  return { status: 'pass', code: 'MEASURED' };
}
/** b. Per-turn first words both ways, light and tool turns apart; recall at turn 10 both ways. */
export function judgeOneSession(o, m) {
  const two = nums(o.twoMs), one = nums(o.oneMs);
  const side = (xs, odd) => xs.filter((_, i) => i % 2 === (odd ? 1 : 0));
  Object.assign(m, { turns: int(o.turns), twoTurns: words(two), oneTurns: words(one),
    twoLightMedianMs: medianOf(side(two, false)), twoLightWorstMs: worstOf(side(two, false)), twoToolMedianMs: medianOf(side(two, true)), twoToolWorstMs: worstOf(side(two, true)),
    oneLightMedianMs: medianOf(side(one, false)), oneLightWorstMs: worstOf(side(one, false)), oneToolMedianMs: medianOf(side(one, true)), oneToolWorstMs: worstOf(side(one, true)),
    twoMedianMs: medianOf(two), oneMedianMs: medianOf(one), twoRecalled: bool(o.twoRecalled), oneRecalled: bool(o.oneRecalled), lightRefusals: int(o.lightRefusals), toolCalls: int(o.toolCalls) });
  two.forEach((x, i) => { m[`twoTurn${i + 1}Ms`] = int(x); }); one.forEach((x, i) => { m[`oneTurn${i + 1}Ms`] = int(x); });
  if (m.twoTurns < m.turns || m.oneTurns < m.turns) return { status: 'fail', code: m.oneTurns < m.turns && m.lightRefusals > 0 ? 'LIGHT_PROFILE_TOOL_CALL_REFUSED_A_TURN' : 'SOME_TURNS_GAVE_NO_WORDS' };
  if (!m.oneRecalled || !m.twoRecalled) return { status: 'fail', code: !m.oneRecalled && !m.twoRecalled ? 'FACT_NOT_RECALLED_EITHER_WAY' : !m.oneRecalled ? 'FACT_NOT_RECALLED_ONE_SESSION' : 'FACT_NOT_RECALLED_TWO_SESSIONS' };
  return { status: 'pass', code: 'MEASURED' };
}
/** c. Pass, or the error class, with and without tools. */
export function judgePermissive(o, m, d) {
  for (const k of ['noTools', 'withTools']) { Object.assign(m, { [`${k}Answered`]: bool(o[`${k}Answered`]), [`${k}Correct`]: bool(o[`${k}Correct`]), [`${k}Ms`]: int(o[`${k}Ms`]) }); errorInto(k, o[`${k}Error`], m, d); }
  if (m.noToolsAnswered && m.withToolsAnswered) return { status: 'pass', code: 'PERMISSIVE_PROFILE_WORKS' };
  if (m.noToolsAnswered) return { status: 'fail', code: 'PERMISSIVE_PROFILE_WORKS_WITHOUT_TOOLS_ONLY' };
  if (m.withToolsAnswered) return { status: 'fail', code: 'PERMISSIVE_PROFILE_WORKS_WITH_TOOLS_ONLY' };
  return { status: 'fail', code: 'PERMISSIVE_PROFILE_FAILS' };
}
const cap = s => s[0].toUpperCase() + s.slice(1);
/** c2 (v6.8.8 P1b item 0). The asks each variant makes, in order. */
export const SPLIT_ASKS = Object.freeze({ profileBare: ['plain'], profileTool: ['plain', 'tool'], dynamicBare: ['off', 'on'], dynamicTool: ['off', 'on', 'tool'] });
/** c2. One variant's run → its verdict word and metrics under its name. `c` is compileAndRun's return (compiled). Pure.
 *  Verdicts: PASS; TIMED_OUT_OPENING or TIMED_OUT_IN_<ASK> (the 20 s limit; the ask it was in); ERROR_IN_<ASK> (the error
 *  class goes to detail); STOPPED_IN_<ASK> or RUN_EXIT_<n> (the program ended without finishing); MODEL_UNAVAILABLE;
 *  TOOL_SCHEMA_FAILED. */
export function splitVerdict(v, c, m, d) {
  const o = c.out ?? {}, asks = SPLIT_ASKS[v];
  m[`${v}TimedOut`] = c.timedOut === true; m[`${v}RunMs`] = int(c.runMs ?? 0);
  if (!c.ran) return c.timedOut ? 'TIMED_OUT_BEFORE_ANY_OUTPUT' : (c.runCode ?? 'RUN_FAILED');
  if (o.outcome === 'model-unavailable') return 'MODEL_UNAVAILABLE';
  if (o.outcome === 'os-too-old') return 'MACOS_27_REQUIRED';
  if (o.outcome === 'schema-failed') { errorInto(`${v}Schema`, o.error, m, d); return 'TOOL_SCHEMA_FAILED'; }
  m[`${v}Opened`] = bool(o.opened);
  for (const a of asks) {
    if (!bool(o[`${a}Started`])) continue;
    m[`${v}${cap(a)}Answered`] = bool(o[`${a}Answered`]);
    if (bool(o[`${a}Answered`])) { m[`${v}${cap(a)}FirstMs`] = int(o[`${a}FirstMs`]); m[`${v}${cap(a)}Correct`] = bool(o[`${a}Correct`]); }
    errorInto(`${v}${cap(a)}`, o[`${a}Error`], m, d);
  }
  if (Number.isFinite(o.toolCalls)) m[`${v}ToolCalls`] = int(o.toolCalls);
  const stuck = asks.find(a => bool(o[`${a}Started`]) && typeof o[`${a}Answered`] !== 'boolean');
  if (!bool(o.opened)) return c.timedOut ? 'TIMED_OUT_OPENING' : `RUN_EXIT_${c.exit ?? 'SIGNAL'}`;
  if (stuck) return `${c.timedOut ? 'TIMED_OUT' : 'STOPPED'}_IN_${stuck.toUpperCase()}`;
  const erred = asks.find(a => o[`${a}Answered`] === false);
  if (erred) return `ERROR_IN_${erred.toUpperCase()}`;
  if (o.done !== true) return c.timedOut ? 'TIMED_OUT_BETWEEN_ASKS' : `RUN_EXIT_${c.exit ?? 'SIGNAL'}`;
  return 'PASS';
}
/** c2. The step's code from the four verdicts: which Permissive route item 1 can be built on. Pure. */
export function judgeSplit(verdicts) {
  const ok = v => verdicts[v] === 'PASS';
  if (SPLIT_VARIANTS.some(v => verdicts[v] === 'MODEL_UNAVAILABLE')) return { status: 'not-run', code: 'AFM_UNAVAILABLE' };
  if (SPLIT_VARIANTS.some(v => verdicts[v] === 'MACOS_27_REQUIRED')) return { status: 'not-run', code: 'MACOS_27_REQUIRED' };
  if (SPLIT_VARIANTS.every(ok)) return { status: 'pass', code: 'ALL_FOUR_WORK' };
  const profile = ok('profileBare') && ok('profileTool'), dynamic = ok('dynamicBare') && ok('dynamicTool');
  const code = profile && dynamic ? 'BOTH_ROUTES_WORK' : profile ? 'PROFILE_ROUTE_WORKS_ONLY' : dynamic ? 'DYNAMIC_INSTRUCTIONS_ROUTE_WORKS_ONLY'
    : ok('profileBare') && ok('dynamicBare') ? 'BOTH_WORK_WITHOUT_TOOLS_ONLY' : ok('profileBare') ? 'PROFILE_WORKS_WITHOUT_TOOLS_ONLY' : ok('dynamicBare') ? 'DYNAMIC_INSTRUCTIONS_WORK_WITHOUT_TOOLS_ONLY' : 'NO_PERMISSIVE_ROUTE_WORKS';
  return { status: 'fail', code };
}
export const OUTCOMES = Object.freeze(['asked', 'right', 'wrong', 'plain', 'typed']);
/** d. The counts of one program's output under its variants (`memory|fact|right` → memoryFactRight; errors summed per
 *  variant, so the step stays inside the receipt's 64 metrics). Pure. */
export function lightCounts(o, variants, m) {
  for (const v of variants) {
    for (const k of KINDS) for (const w of OUTCOMES) m[`${v}${cap(k)}${cap(w)}`] = int(o?.[`${v}|${k}|${w}`] ?? 0);
    m[`${v}Errors`] = KINDS.reduce((n, k) => n + int(o?.[`${v}|${k}|error`] ?? 0), 0);
  }
}
/** d. The verdict over the three variants' counts. A guided program that did not compile leaves (iii) not run. */
export function judgeGuided(m, guidedRan, samples = SAMPLES) {
  const askedAll = v => KINDS.every(k => m[`${v}${cap(k)}Asked`] >= samples);
  if (!askedAll('memory') || !askedAll('bare')) return { status: 'not-run', code: 'APPLE_CALLS_FAILED' };
  if (!guidedRan) return { status: 'fail', code: 'GUIDED_DOES_NOT_COMPILE_OR_RUN' };
  if (!askedAll('guided')) return { status: 'fail', code: 'GUIDED_CALLS_FAILED' };
  return { status: 'pass', code: 'MEASURED' };
}
/** e. Right per description and per side (fresh questions should say true, the others false). */
export function freshCounts(rows) {
  const m = {};
  for (const desc of ['today', 'candidate']) for (const side of ['fresh', 'stale']) {
    const rs = rows.filter(r => r.desc === desc && r.side === side);
    m[`${desc}${cap(side)}Asked`] = rs.filter(r => r.value != null).length;
    m[`${desc}${cap(side)}Right`] = rs.filter(r => r.value === (side === 'fresh')).length;
  }
  m.errors = rows.filter(r => r.value == null).length;
  return m;
}
export function judgeFresh(m, perSide) {
  if (['todayFresh', 'todayStale', 'candidateFresh', 'candidateStale'].some(k => m[`${k}Asked`] < perSide)) return { status: 'not-run', code: 'APPLE_CALLS_FAILED' };
  return { status: 'pass', code: 'MEASURED' };
}
/** f. Three ways to take the decision; values compared with today's way. */
export function judgeDecideWarm(o, m) {
  const fresh = nums(o.freshMs), kept = nums(o.keptMs), warm = nums(o.warmMs), n = int(o.asks);
  Object.assign(m, { asks: n, freshMedianMs: medianOf(fresh), freshWorstMs: worstOf(fresh), keptMedianMs: medianOf(kept), keptWorstMs: worstOf(kept), warmMedianMs: medianOf(warm), warmWorstMs: worstOf(warm),
    freshAnswered: words(fresh), keptAnswered: words(kept), warmAnswered: words(warm), keptMatches: int(o.keptMatches), warmMatches: int(o.warmMatches), keptTranscriptEntries: int(o.keptCount) });
  if (m.freshAnswered < n || m.keptAnswered < n || m.warmAnswered < n) return { status: 'fail', code: 'SOME_DECISIONS_FAILED' };
  if (m.keptMatches < n || m.warmMatches < n) return { status: 'fail', code: m.keptMatches < n && m.warmMatches < n ? 'KEPT_AND_PREWARM_VALUES_DIFFER' : m.keptMatches < n ? 'KEPT_VALUES_DIFFER' : 'PREWARM_VALUES_DIFFER' };
  return { status: 'pass', code: 'MEASURED' };
}
/** g. Qwen's first words alone and with Apple's decision running at the same moment. */
export function judgeQwen(alone, together, decideMs) {
  const a = alone.filter(x => x != null), t = together.filter(x => x != null);
  const m = { aloneTurns: a.length, togetherTurns: t.length, aloneMedianMs: medianOf(a), aloneWorstMs: worstOf(a), togetherMedianMs: medianOf(t), togetherWorstMs: worstOf(t),
    decideMedianMs: medianOf(decideMs.filter(x => x != null)), decideAnswered: decideMs.filter(x => x != null).length };
  if (m.aloneMedianMs >= 0 && m.togetherMedianMs >= 0) m.contentionMedianMs = m.togetherMedianMs - m.aloneMedianMs;
  if (a.length < alone.length || t.length < together.length) return { status: 'fail', code: 'QWEN_GAVE_NO_WORDS', metrics: m };
  return { status: 'pass', code: 'MEASURED', metrics: m };
}

// ── runners ─────────────────────────────────────────────────────────────────────────────────────────────────────
export const runSwitchReal = ctx => standalone(ctx, 'switch-real', t => [switchRealProgram(t)], judgeSwitchReal, { runTimeoutMs: 360_000 });
export const runOneSession = ctx => standalone(ctx, 'one-session', oneSessionPrograms, judgeOneSession, { runTimeoutMs: 240_000 });
export const runPermissive = ctx => standalone(ctx, 'permissive-profile', () => [permissiveProgram()], judgePermissive, { runTimeoutMs: 90_000 });
export const runDecideWarm = ctx => standalone(ctx, 'decide-warm', decideWarmPrograms, judgeDecideWarm, { runTimeoutMs: 240_000 });

/** c2 (v6.8.8 P1b item 0). Four programs, each compiled and run by itself with its own 20 s limit, so one hang costs 20 s
 *  and names itself. A variant that does not compile is named with its spelling evidence and the rest still run. */
export async function runPermissiveSplit(ctx) {
  const gate = sdkGate(ctx); if (gate) return gate;
  const programs = permissiveSplitPrograms(), metrics = { runLimitMs: SPLIT_RUN_TIMEOUT_MS }, detail = {}, verdicts = {};
  for (const v of SPLIT_VARIANTS) {
    ctx.event?.(`compiling permissive-split ${v}`);
    const variants = programs[v];
    let c = null;
    for (const p of variants) {
      const r = compileAndRun(ctx, `permissive-split-${v}`, p, { ...OPTS, runTimeoutMs: SPLIT_RUN_TIMEOUT_MS });
      if (!r.compiled) { const f = compileFailure(r, variants.length > 1 ? `${v}${cap(p.id)}` : v); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); continue; }
      if (variants.length > 1) metrics[`${v}SpellingUsed`] = variants.indexOf(p) + 1;
      c = r; break;
    }
    metrics[`${v}Compiled`] = !!c;
    verdicts[v] = c ? splitVerdict(v, c, metrics, detail) : 'DOES_NOT_COMPILE';
    metrics[`${v}Pass`] = verdicts[v] === 'PASS';
    detail[v] = verdicts[v];
  }
  return { ...judgeSplit(verdicts), metrics, detail };
}

export async function runGuided(ctx) {
  const gate = sdkGate(ctx); if (gate) return gate;
  const { t, failed } = await textOf(ctx); if (failed) return failed;
  const metrics = { samples: SAMPLES }, detail = {};
  ctx.event?.('compiling guided-light (text)');
  const text = compileAndRun(ctx, 'guided-light', guidedTextProgram(t), { ...OPTS, runTimeoutMs: 240_000 });
  if (!text.compiled) { const f = compileFailure(text, 'text'); return { status: 'fail', code: 'DOES_NOT_COMPILE', metrics: { ...metrics, ...f.metrics }, detail: f.detail }; }
  const early = notRanResult(text, metrics); if (early) return early;
  lightCounts(text.out, ['memory', 'bare'], metrics);
  const memoryFirst = nums(text.out.memoryFirstMs);
  Object.assign(metrics, { memoryFirstMedianMs: medianOf(memoryFirst), memoryFirstWorstMs: worstOf(memoryFirst) });
  ctx.event?.('compiling guided-light (guided)');
  const guided = compileAndRun(ctx, 'guided-light', guidedSchemaProgram(t), { ...OPTS, runTimeoutMs: 180_000 });
  let guidedRan = false;
  if (!guided.compiled) { const f = compileFailure(guided, 'guided'); Object.assign(metrics, f.metrics); Object.assign(detail, f.detail); }
  else if (!guided.ran || guided.out.outcome !== 'ran') { detail.guidedRun = guided.runCode ?? String(guided.out?.outcome ?? 'RUN_FAILED'); errorInto('guidedSchema', guided.out?.error, metrics, detail); }
  else {
    guidedRan = true; lightCounts(guided.out, ['guided'], metrics); errorInto('guided', guided.out.guidedError, metrics, detail);
    const g = nums(guided.out.guidedFirstMs);
    Object.assign(metrics, { guidedFirstMedianMs: medianOf(g), guidedFirstWorstMs: worstOf(g) });
    if (metrics.guidedFirstMedianMs >= 0 && metrics.memoryFirstMedianMs >= 0) metrics.guidedFirstCostMedianMs = metrics.guidedFirstMedianMs - metrics.memoryFirstMedianMs;
  }
  return withDetail({ ...judgeGuided(metrics, guidedRan), metrics }, detail);
}

/** e. The routing decision as the app makes it (LocAI Senses' decide, the app's instructions and schema, temperature 0). */
export const FRESH_SAMPLES = 3;
export async function runFreshField(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const { t, failed } = await textOf(ctx); if (failed) return failed;
  // P1b: `today` is the description before P1b (the app now carries the candidate), so the part still compares the two.
  const schemas = { today: schemaWith(t.schema, BEFORE_P1B_DESCRIPTION), candidate: schemaWith(t.schema, CANDIDATE_DESCRIPTION) };
  const rows = []; let firstError = null;
  const samples = ctx.samples ?? FRESH_SAMPLES;
  for (let i = 0; i < samples; i++) for (const desc of ['today', 'candidate']) for (const [side, qs] of [['fresh', FRESH_QUESTIONS], ['stale', STALE_QUESTIONS]]) for (const q of qs) {
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: q, instructions: t.instructions, schema: schemas[desc], temperature: 0 }, { deadlineMs: 15000 });
    const value = r.ok && typeof r.result?.values?.[FRESH_FIELD] === 'boolean' ? r.result.values[FRESH_FIELD] : null;
    if (value == null) firstError ??= { error: codeOf('DECIDE', r.code ?? 'no-value'), message: r.message ?? '' };
    rows.push({ desc, side, value });
  }
  const metrics = { samples, ...freshCounts(rows) };
  const v = judgeFresh(metrics, samples * 6);
  return { ...v, metrics, ...(v.status !== 'pass' && firstError ? { detail: firstError } : {}) };
}

/** h. v6.8.8 Gate A2 (A2-2 and A2-3). First a control: the question declined 3/3 on 45dc48a2 ("the latest ChatGPT
 *  models") three times under each of three router texts (naming "TIA", naming "Tia", naming nobody), Permissive, with the
 *  schema the app ships (its fields plus about_ty, built as schemaWithAboutTy does). Then the shipped decision (the app's
 *  instructions, the shipped about_ty description) on 12 fixed questions (six about Ty, six not) and on part e's 12, three
 *  times each, temperature 0, under Ty's guardrails. A decision Apple's model declines is counted for its question
 *  (`…Refused`) and never fails the part. Counts and times only. The code names which router text answers the control:
 *  TIA_SPOKEN_NAME_ANSWERS ("Tia" 3/3), ONLY_NO_NAME_ANSWERS (only the text naming nobody 3/3), NO_ROUTER_TEXT_ANSWERS. */
const ABOUT_SETS = [['about', ABOUT_TY_QUESTIONS], ['other', NOT_ABOUT_TY_QUESTIONS], ['fresh', FRESH_QUESTIONS], ['stale', STALE_QUESTIONS]];
/** A decision the model declined: LocAI Senses' refusal code, or Apple's "may contain sensitive content" error (which the
 *  first run showed LocAI Senses reports as a model error, not as a refusal). */
export const declined = r => !r.ok && (r.code === 'guardrail-refusal' || /sensitive content|guardrail|refus/i.test(String(r.message ?? '')));
export function aboutTyCounts(rows) {
  const m = {};
  // The control, per router text.
  for (const id of ROUTER_TEXT_IDS) {
    const rs = rows.filter(r => r.part === 'control' && r.text === id);
    m[`control${id}Answered`] = rs.filter(r => r.fresh != null).length;
    m[`control${id}Refused`] = rs.filter(r => r.refused).length;
  }
  const main = rows.filter(r => r.part === 'shipped');
  for (const [set] of ABOUT_SETS) {
    const rs = main.filter(r => r.set === set);
    if (set === 'about' || set === 'other') {
      m[`${set}Asked`] = rs.filter(r => r.about != null).length;
      m[`${set}Right`] = rs.filter(r => r.about === (set === 'about')).length;
      for (let q = 0; q < 6; q++) m[`${set}${q + 1}Right`] = rs.filter(r => r.q === q && r.about === (set === 'about')).length;
    } else {
      m[`${set}Asked`] = rs.filter(r => r.fresh != null).length;
      m[`${set}Right`] = rs.filter(r => r.fresh === (set === 'fresh')).length;
    }
    // Refusals per question: only questions that were declined at least once get a key (set, question number).
    for (let q = 0; q < 6; q++) { const n = rs.filter(r => r.q === q && r.refused).length; if (n) m[`${set}${q + 1}Refused`] = n; }
  }
  // The about-Ty questions should not be sent to the web: how many of them were called fresh.
  m.aboutCalledFresh = main.filter(r => r.set === 'about' && r.fresh === true).length;
  const all = rows.filter(r => r.part === 'control' || r.part === 'shipped');
  m.refused = all.filter(r => r.refused).length;
  m.errors = all.filter(r => !r.refused && (r.fresh == null || (r.part === 'shipped' && r.about == null))).length;
  m.ranPermissive = all.filter(r => r.guardrails === TY_GUARDRAILS).length;
  m.ranDefaultAfterPermissiveFailed = all.filter(r => r.guardrails === 'default-after-permissive-failed').length;
  const ms = all.map(r => r.ms).filter(Number.isFinite);
  m.medianMs = medianOf(ms); m.worstMs = worstOf(ms);
  return m;
}
/** Measured when every decision was answered or declined; a call that failed some other way is not a measurement. The
 *  code is A2-2's reading of the control: adopt "Tia" if it answers 3 of 3; else the text naming nobody if it does. */
export function judgeAboutTy(m, samples = FRESH_SAMPLES) {
  if (m.errors > 0) return { status: 'not-run', code: 'APPLE_CALLS_FAILED' };
  if (m.controlTiaAnswered === samples) return { status: 'pass', code: 'TIA_SPOKEN_NAME_ANSWERS' };
  if (m.controlNoNameAnswered === samples) return { status: 'pass', code: 'ONLY_NO_NAME_ANSWERS' };
  return { status: 'pass', code: 'NO_ROUTER_TEXT_ANSWERS' };
}
export async function runAboutTy(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const { t, failed } = await textOf(ctx); if (failed) return failed;
  const rows = []; let firstError = null;
  const samples = ctx.samples ?? FRESH_SAMPLES;
  const schema = schemaWithAboutTy(t.schema, t.aboutTy);
  const ask = async (row, prompt, instructions) => {
    const r = await senses(ctx, 'appleModel', 'decide', { prompt, instructions, schema, temperature: 0, guardrails: TY_GUARDRAILS }, { deadlineMs: 15000 });
    const v = r.ok ? r.result?.values : null, refused = declined(r);
    const about = typeof v?.[t.aboutTy.name] === 'boolean' ? v[t.aboutTy.name] : null;
    const fresh = typeof v?.[FRESH_FIELD] === 'boolean' ? v[FRESH_FIELD] : null;
    if (!r.ok && !refused) firstError ??= { error: codeOf('DECIDE', r.code ?? 'no-value'), message: r.message ?? '' };
    rows.push({ ...row, about, fresh, refused, guardrails: r.ok ? r.result?.guardrails : null, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });
  };
  for (let i = 0; i < samples; i++) for (const id of ROUTER_TEXT_IDS) await ask({ part: 'control', text: id }, ABOUT_TY_CONTROL_QUESTION, t.routerTexts[id]);
  for (let i = 0; i < samples; i++) for (const [set, qs] of ABOUT_SETS) for (let q = 0; q < qs.length; q++) await ask({ part: 'shipped', set, q }, qs[q], t.instructions);
  const metrics = { samples, ...aboutTyCounts(rows) };
  const v = judgeAboutTy(metrics, samples);
  return { ...v, metrics, ...(v.status !== 'pass' && firstError ? { detail: firstError } : {}) };
}

/** g. Qwen's first-token time through the launcher (as hands-local-model-eval reaches it), alone and with Apple's
 *  decision at the same moment, five each. Qwen is never launched here: not loaded is not run. */
export const QWEN_PROMPT = Object.freeze([{ role: 'system', content: 'Answer briefly.' }, { role: 'user', content: 'Earlier you explained how a compressor works on a vocal. Can you say a bit more about attack and release?' }]);
const HEADERS = { 'x-locai-client': 'locai-app', 'content-type': 'application/json' };
async function qwenFirst(ctx, i) {
  const requestId = `probe-afm3-qwen-${Date.now()}-${i}`, t0 = Date.now();
  try {
    const r = await (ctx.fetchImpl ?? fetch)(LAUNCHER + '/tai/local/generate', { method: 'POST', headers: HEADERS, body: JSON.stringify({ requestId, messages: QWEN_PROMPT, maxTokens: 32, temperature: 0 }), signal: AbortSignal.timeout(60000), redirect: 'error' });
    if (!r.ok || !r.body) return null;
    const reader = r.body.getReader(), dec = new TextDecoder(); let rest = '', first = null;
    for (;;) {
      const { value, done } = await reader.read(); if (done) break;
      const lines = (rest + dec.decode(value, { stream: true })).split('\n'); rest = lines.pop();
      for (const line of lines.filter(Boolean)) { let f; try { f = JSON.parse(line); } catch { continue; } if (first == null && f.type === 'text' && f.text) first = Date.now() - t0; }
    }
    return first;
  } catch { return null; }
  finally { await launcher(ctx, '/tai/local/cancel', { requestId, cause: 'probe' }).catch(() => undefined); }
}
export async function runQwenContention(ctx) {
  const local = await launcher(ctx, '/tai/local/status');
  if (local.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (local.body?.state !== 'ready') return { status: 'not-run', code: 'QWEN_NOT_LOADED' };
  if (local.body?.health?.identity?.fixture === true && !ctx.twin) return { status: 'not-run', code: 'REAL_LOCAL_MODEL_REQUIRED' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const { t, failed } = await textOf(ctx); if (failed) return failed;
  const alone = [], together = [], decideMs = [];
  for (let i = 0; i < 5; i++) alone.push(await qwenFirst(ctx, `a${i}`));
  for (let i = 0; i < 5; i++) {
    const decide = (async () => { const t0 = Date.now(); const d = await senses(ctx, 'appleModel', 'decide', { prompt: STALE_QUESTIONS[i], instructions: t.instructions, schema: t.schema, temperature: 0 }, { deadlineMs: 15000 }); return d.ok ? Date.now() - t0 : null; })();
    const [q, d] = await Promise.all([qwenFirst(ctx, `t${i}`), decide]);
    together.push(q); decideMs.push(d);
  }
  return judgeQwen(alone, together, decideMs);
}
export { LOCKER };
