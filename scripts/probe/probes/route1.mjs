// v6.8.8.3 corrective G1, stage `route-1` (for G4; house rule 15: the numbers decide the routing fix). The full check-up's
// routing (the base router, no lessons) went 47 (11-24), 43 (11-27), 41 of 61 (11-28), the misses coming back as intent
// `unknown`. v6.8.8.2 added `request` and `continues_topic` to the decision and the sleep pass's lessons to its
// instructions. This stage decides all 61 routing cases of the check-up dataset (scripts/tai-native/evals/datasets/
// routing-accuracy.json; never Ty's words) under five variants, interleaved, twice each, on device only (Apple's model
// through LocAI Senses' `decide`, as a turn asks it; no private-cloud call):
//   a  today: the app's schema plus continues_topic (8 fields), the instructions as a turn sends them (with the lessons)
//   b  without request
//   c  without continues_topic
//   d  without both
//   e  without both, and the instructions without the lessons (the pre-.2 instructions, 186 characters)
// Then (session 4B, Gate Q) the request cases under every request wording (see route1RequestMetrics).
// Per variant: cases right on both samples (of 61), decisions right (of 122), decisions answered `unknown`, the median and
// p90 ms, the instructions' characters and fields, and the ids missed as two bitmasks (a passing receipt carries numbers
// only: `aMissLo` bit i is r(i+1) for r01–r31, `aMissHi` bit i is r(i+32) for r32–r61; `missedIds` decodes them). About
// Session 5A (Gate K): 472 decisions (244 routing: variants d and e only; 144 request: 24 cases × 3 wordings × 2; 84
// heard-word: 14 sentences × 3 wordings × 2), roughly 10 minutes, no spend; 54 receipt numbers. Gate F adds act_for_me:
// 176 (44 cases × 2 act wordings × 2), 648 in all, about 14 minutes; 61 receipt numbers.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';
import { launcher } from './launcher-client.mjs';

/* v6.8.8.6 session 5A: only d (the live decision, the floor every wording is chosen against) and e (d without the lessons;
   K5's turn 1 ran that way) are measured now. a, b and c chose G4's fix in v6.8.8.3 (d won); measuring them again cost
   about 8 minutes of Ty's run, and their 30 numbers pushed the receipt past its 64-number limit (receipt.mjs MAX_METRICS),
   which would have dropped the heard-word numbers. route1Variants still describes all five. */
export const ROUTE1_MEASURED = Object.freeze(['d', 'e']);
export const ROUTE1_VARIANTS = ROUTE1_MEASURED;
export const ROUTE1_SAMPLES = 2;
/** Seconds per on-device decision, from the check-up's median (1,377 ms) and the probe's own overhead. */
export const SECONDS_PER_DECISION = 1.3;
export const appCode = (root) => bundleApp(root, "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, REQUEST_FIELD, CONTINUES_TOPIC_FIELD, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt, REQUEST_WORDINGS, LIVE_REQUEST_WORDING, ACT_WORDINGS, LIVE_ACT_WORDING, ACT_FIELD_NAME } from './src/utils/tai/router/intents'; export { HEARD_WORDINGS, LIVE_HEARD_WORDING, HEARD_WORD_SCHEMA, HEARD_WORD_MS, heardOutcomeOf } from './src/utils/tai/browser/heardWord';", 'route1');

/* v6.8.8.6 session 5A (K4b): the heard-word check's own prompt, measured. The dataset's `heardSamples` (14 made-up spoken
   sentences: 7 with one misheard word, 7 with none; h01 is the shape of Ty's bread question) are asked with the app's own
   call (heardWord.ts: the sentence as the prompt, the wording as the instructions, HEARD_WORD_SCHEMA, temperature 0) under
   every wording in HEARD_WORDINGS, interleaved, ROUTE1_SAMPLES times. Each answer goes through the host's own check
   (heardOutcomeOf), as a turn's would. A case is right when every sample is right: the misheard word and a fitting word, or
   (no misheard word) none. Per wording: the cases right, the first case's answers (fixed / nothing-misheard / unusable /
   failed), the median ms and how many answers took longer than the app waits (HEARD_WORD_MS). Pure. */
export function heardRight(c, r) {
  if (!r.ok) return false;
  if (c.heard == null) return r.outcome !== 'fixed';
  return r.outcome === 'fixed' && String(r.heard).toLowerCase() === c.heard.toLowerCase() && (c.meant ?? []).includes(String(r.meant).toLowerCase());
}
export const heardPrefix = (w) => `heard${String(w).charAt(0).toUpperCase()}${String(w).slice(1)}`;
export function route1HeardMetrics(rows, samples, prefix, boundMs) {
  const missed = samples.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every((r) => heardRight(c, r)); });
  let mask = 0; for (const c of missed) { const i = samples.indexOf(c); if (i >= 0 && i < 31) mask |= 1 << i; }
  const first = samples[0] ? rows.filter((r) => r.id === samples[0].id) : [];
  const ms = rows.filter((r) => r.ok).map((r) => r.ms), med = median(ms);
  return { [`${prefix}Correct`]: samples.length - missed.length, [`${prefix}MissMask`]: mask >>> 0,
    [`${prefix}FirstFixed`]: first.filter((r) => r.ok && r.outcome === 'fixed').length, [`${prefix}FirstNothing`]: first.filter((r) => r.ok && r.outcome === 'nothing-misheard').length,
    [`${prefix}FirstUnusable`]: first.filter((r) => r.ok && r.outcome === 'unusable').length, [`${prefix}FirstFailed`]: first.filter((r) => !r.ok).length,
    [`${prefix}MedianMs`]: Number.isFinite(med) ? Math.round(med) : -1, [`${prefix}OverBound`]: ms.filter((x) => x > boundMs).length };
}
/** The heard wording with the most cases right; a tie keeps the live one, then the earlier listed. Pure. */
export function route1HeardWinner(metrics, wordings, live) {
  const score = (w) => metrics[`${heardPrefix(w)}Correct`] ?? -1;
  return [...wordings].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || wordings.indexOf(a) - wordings.indexOf(b))[0] ?? null;
}

/* v6.8.8.6 session 4B (Gate Q): the request field's wording is chosen by measurement. The dataset's `requestSamples` (20
   cases, at least half `none`) are asked with the app's own turn-facts call (TURN_FACTS_INSTRUCTIONS, turnFactsSchema,
   decisionPrompt with the exchange), on device, ROUTE1_SAMPLES times each, under every wording in intents.ts
   REQUEST_WORDINGS (interleaved: each case asks every wording in turn). The request field sits in that call only: the live
   routing decision (variant d) does not carry it, so a wording cannot move the 61 routing cases; d's count is printed beside
   each wording as the floor. A case is right when every sample's request is its value. Pure. */
export function route1RequestMetrics(rows, samples, prefix = 'request') {
  const ok = new Map(samples.map((c) => [c.id, c.request]));
  const right = (r) => r.ok && (ok.get(r.id) ?? []).includes(r.request);
  const missed = samples.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every(right); });
  let mask = 0; for (const c of missed) { const i = samples.indexOf(c); if (i >= 0 && i < 31) mask |= 1 << i; }
  return { [`${prefix}Cases`]: samples.length, [`${prefix}Correct`]: samples.length - missed.length, [`${prefix}MissMask`]: mask >>> 0 };
}
/** A wording's metric prefix: `reqW14e`, `reqS4`, `reqN1`. Pure. */
export const wordingPrefix = (w) => `req${String(w).charAt(0).toUpperCase()}${String(w).slice(1)}`;
/** The request case ids a mask names, in dataset order. Pure. */
export const requestMissedIds = (mask, samples) => samples.filter((_, i) => i < 31 && ((mask >>> i) & 1)).map((c) => c.id);
/** The wording that gets the most request cases right; a tie keeps the live one, then the earlier listed. Null when the
 *  live routing decision fell below the floor (then no wording is chosen on this run). Pure. */
export function route1RequestWinner(metrics, wordings, live, floor = ROUTE1_FLOOR) {
  if (!(metrics.dCorrect >= floor)) return null;
  const score = (w) => metrics[`${wordingPrefix(w)}Correct`] ?? -1;
  return [...wordings].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || wordings.indexOf(a) - wordings.indexOf(b))[0] ?? null;
}
/** The schema of the turn-facts call with the request field in one wording, and (session 5A, F4) the act field in one act
 *  wording, or without the act field (`act` null: the request part is measured as Ty's last run measured it). Pure. */
export function factsSchemaIn(m, wording, exchange, act = null) {
  const schema = m.turnFactsSchema(!!exchange), actName = m.ACT_FIELD_NAME ?? 'act_for_me';
  const fields = schema.fields.filter((f) => f.name !== actName).map((f) => ({ ...f, ...(f.name === m.REQUEST_FIELD.name ? { description: m.REQUEST_WORDINGS[wording] } : {}), ...(f.choices ? { choices: [...f.choices] } : {}) }));
  if (act && m.ACT_WORDINGS?.[act]) fields.push({ name: actName, kind: 'boolean', description: m.ACT_WORDINGS[act] });
  return { name: schema.name, fields };
}

/* v6.8.8.6 session 5A (Gate F4): act_for_me, measured. Each case of actSamples (10 act, 10 that must stay false) and each
   request case is asked with the turn-facts call carrying the request field in the run's request winner and the act field
   in each act wording, interleaved, ROUTE1_SAMPLES times. Per act wording: act cases right (every sample's act_for_me is
   the case's), their missed ids as a mask, and the request cases right with the act field present. Pure. */
export const actPrefix = (w) => `act${String(w).charAt(0).toUpperCase()}${String(w).slice(1)}`;
export function route1ActMetrics(rows, actCases, requestCases, prefix) {
  const actMissed = actCases.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every((r) => r.ok && r.act === c.act); });
  let mask = 0; for (const c of actMissed) { const i = actCases.indexOf(c); if (i >= 0 && i < 31) mask |= 1 << i; }
  const req = route1RequestMetrics(rows.filter((r) => requestCases.some((c) => c.id === r.id)), requestCases, 'x');
  return { [`${prefix}Correct`]: actCases.length - actMissed.length, [`${prefix}MissMask`]: mask >>> 0, [`${prefix}RequestCorrect`]: req.xCorrect };
}
/** The act wording with the most act cases right among those whose request cases right did not fall below the request
 *  winner's own count; a tie keeps the live one, then listed order. Null when none qualifies or routing d is below the
 *  floor (then the field is turned off by the one-line change: LIVE_ACT_WORDING = null). Pure. */
export function route1ActWinner(metrics, wordings, live, requestBaseline, floor = ROUTE1_FLOOR) {
  if (!(metrics.dCorrect >= floor)) return null;
  const ok = wordings.filter((w) => (metrics[`${actPrefix(w)}RequestCorrect`] ?? -1) >= requestBaseline);
  const score = (w) => metrics[`${actPrefix(w)}Correct`] ?? -1;
  return [...ok].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || wordings.indexOf(a) - wordings.indexOf(b))[0] ?? null;
}
/** The live routing decision's floor (session 4's kickoff: 47 of 61 on 14e4520b). */
export const ROUTE1_FLOOR = 47;

/** The five variants' schema and instructions. `lessons`: the sleep pass's lessons slice a turn sends today (or null). Pure. */
export function route1Variants(m, lessons) {
  /* v6.8.8.3 G4 took variant d: the live ROUTER_SCHEMA no longer has `request`. Variant a stays the decision as it was
     measured (the 7 base fields with `request`, then `continues_topic`), so the stage still measures what it measured. */
  const base = m.ROUTER_SCHEMA.fields.filter((f) => f.name !== m.REQUEST_FIELD.name), today = [...base, m.REQUEST_FIELD, m.CONTINUES_TOPIC_FIELD];
  const without = (names) => today.filter((f) => !names.includes(f.name));
  const live = `${m.ROUTER_INSTRUCTIONS}${lessons ? `\n${lessons}` : ''}`;
  const schema = (fields) => ({ name: m.ROUTER_SCHEMA.name, fields: fields.map((f) => ({ ...f, ...(f.choices ? { choices: [...f.choices] } : {}) })) });
  const req = m.REQUEST_FIELD.name, topic = m.CONTINUES_TOPIC_FIELD.name;
  return {
    a: { instructions: live, schema: schema(today) },
    b: { instructions: live, schema: schema(without([req])) },
    c: { instructions: live, schema: schema(without([topic])) },
    d: { instructions: live, schema: schema(without([req, topic])) },
    e: { instructions: m.ROUTER_INSTRUCTIONS, schema: schema(without([req, topic])) },
  };
}

const caseNo = (id) => Number(/^r(\d+)$/.exec(String(id))?.[1] ?? NaN);
/** The missed case ids as two 31-bit masks. Pure. */
export function missMasks(ids) {
  let lo = 0, hi = 0;
  for (const id of ids) { const n = caseNo(id); if (n >= 1 && n <= 31) lo |= 1 << (n - 1); else if (n >= 32 && n <= 62) hi |= 1 << (n - 32); }
  return { lo: lo >>> 0, hi: hi >>> 0 };
}
/** The ids two masks name, in order (`r01`, `r20`, …). Pure. */
export function missedIds(lo, hi) {
  const out = [];
  for (let i = 0; i < 31; i++) if ((lo >>> i) & 1) out.push(`r${String(i + 1).padStart(2, '0')}`);
  for (let i = 0; i < 31; i++) if ((hi >>> i) & 1) out.push(`r${String(i + 32).padStart(2, '0')}`);
  return out;
}
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? Math.round(v[Math.min(v.length - 1, Math.ceil(v.length * 0.9) - 1)]) : -1; };

/** The receipt's metrics from the measured rows ({ variant, id, sample, ok, intent, ms }). Pure. */
export function route1Metrics(rows, cases, variants) {
  const m = { cases: cases.length };
  for (const v of ROUTE1_VARIANTS) {
    const mine = rows.filter((r) => r.variant === v), want = new Map(cases.map((c) => [c.id, c.intent]));
    const right = (r) => r.ok && r.intent === want.get(r.id);
    const missed = cases.filter((c) => !mine.filter((r) => r.id === c.id).every(right) || !mine.some((r) => r.id === c.id)).map((c) => c.id);
    const masks = missMasks(missed), ms = mine.filter((r) => r.ok).map((r) => r.ms);
    m[`${v}Correct`] = cases.length - missed.length;
    m[`${v}Right`] = mine.filter(right).length;
    m[`${v}Unknown`] = mine.filter((r) => r.ok && r.intent === 'unknown').length;
    m[`${v}Failed`] = mine.filter((r) => !r.ok).length;
    const med = median(ms); m[`${v}MedianMs`] = Number.isFinite(med) ? Math.round(med) : -1; m[`${v}P90Ms`] = p90(ms);
    m[`${v}Fields`] = variants[v].schema.fields.length; m[`${v}InstructionChars`] = variants[v].instructions.length;
    m[`${v}MissLo`] = masks.lo; m[`${v}MissHi`] = masks.hi;
  }
  return m;
}

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = JSON.parse(readFileSync(join(ctx.root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
  const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
  // The lessons slice a turn sends today, as the router reads it (the launcher's rules, without the change log).
  const rules = ctx.lessons !== undefined ? { body: { lessons: ctx.lessons == null ? null : { text: ctx.lessons } } } : await launcher(ctx, '/tai/telemetry/rules?changes=0');
  const lessons = typeof rules?.body?.lessons?.text === 'string' && rules.body.lessons.text.trim() ? rules.body.lessons.text : null;
  const variants = route1Variants(m, lessons), samples = ctx.samples ?? ROUTE1_SAMPLES;
  const asks = ds.requestSamples ?? [], wordings = Object.keys(m.REQUEST_WORDINGS ?? {}), live = m.LIVE_REQUEST_WORDING;
  const heardTotal = (ds.heardSamples ?? []).length * Object.keys(m.HEARD_WORDINGS ?? {}).length * samples
    + ((ds.actSamples ?? []).length && (ds.requestSamples ?? []).length ? ((ds.requestSamples ?? []).length + (ds.actSamples ?? []).length) * Object.keys(m.ACT_WORDINGS ?? {}).length * samples : 0);   // 5A F4: the act part
  const total = cases.length * ROUTE1_VARIANTS.length * samples, reqTotal = asks.length * wordings.length * samples;
  say(ctx, `route-1: ${total + reqTotal + heardTotal} on-device decisions (${cases.length} cases × ${ROUTE1_VARIANTS.length} variants × ${samples}, then ${asks.length} request cases × ${wordings.length} wordings × ${samples}, then ${heardTotal} heard-word and act decisions), about ${Math.round((total + reqTotal + heardTotal) * SECONDS_PER_DECISION / 60)} minutes. No spend; nothing leaves the Mac.`);
  const rows = [];
  // Interleaved: each case asks every variant in turn, so drift on the Mac falls on all five alike.
  for (let s = 0; s < samples; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) {
    ctx.event?.(`sample ${s + 1}: ${c.id} ${v}`);
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...variants[v], temperature: 0 }, { deadlineMs: 15000 });
    rows.push({ variant: v, id: c.id, sample: s, ok: r.ok, intent: r.ok ? r.result?.values?.intent ?? null : null, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });
  }
  const heardAsks = ds.heardSamples ?? [], heardWordings = Object.keys(m.HEARD_WORDINGS ?? {}), heardLive = m.LIVE_HEARD_WORDING, heardRows = [];
  for (let k = 0; k < samples; k++) for (const c of heardAsks) for (const w of heardWordings) {
    ctx.event?.(`sample ${k + 1}: ${c.id} heard ${w}`);
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: c.text.slice(0, 600), instructions: m.HEARD_WORDINGS[w], schema: { name: m.HEARD_WORD_SCHEMA.name, fields: m.HEARD_WORD_SCHEMA.fields.map((f) => ({ ...f })) }, temperature: 0 }, { deadlineMs: 15000 });
    const o = r.ok ? m.heardOutcomeOf(c.text, r.result?.values) : null;
    heardRows.push({ wording: w, id: c.id, ok: r.ok, outcome: o?.outcome ?? null, heard: o?.fix?.heard ?? null, meant: o?.fix?.meant ?? null, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });
  }
  const reqRows = [];
  for (let k = 0; k < samples; k++) for (const c of asks) for (const w of wordings) {
    ctx.event?.(`sample ${k + 1}: ${c.id} request ${w}`);
    const ex = c.exchange ?? null;
    const r = await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, ex), instructions: `${m.TURN_FACTS_INSTRUCTIONS}${ex && lessons ? `\n${lessons}` : ''}`, schema: factsSchemaIn(m, w, ex), temperature: 0 }, { deadlineMs: 15000 });
    reqRows.push({ wording: w, id: c.id, ok: r.ok, request: r.ok ? r.result?.values?.request ?? null : null });
  }
  const metrics = { lessonsChars: lessons ? lessons.length : 0, ...route1Metrics(rows, cases, variants) };
  if (asks.length) { metrics.requestCases = asks.length; for (const w of wordings) { const r = route1RequestMetrics(reqRows.filter((x) => x.wording === w), asks, wordingPrefix(w)); delete r[`${wordingPrefix(w)}Cases`]; Object.assign(metrics, r); } }
  for (const v of ROUTE1_VARIANTS) say(ctx, `  ${v}: ${metrics[`${v}Correct`]}/${cases.length}, unknown ${metrics[`${v}Unknown`]}, median ${metrics[`${v}MedianMs`]} ms, missed ${missedIds(metrics[`${v}MissLo`], metrics[`${v}MissHi`]).join(' ') || 'none'}`);
  if (asks.length) {
    for (const w of wordings) say(ctx, `  request wording ${w}${w === live ? ' (live)' : ''}: routing ${metrics.dCorrect}/${cases.length} (the live decision, d, does not carry request), request ${metrics[`${wordingPrefix(w)}Correct`]}/${asks.length}, missed ${requestMissedIds(metrics[`${wordingPrefix(w)}MissMask`], asks).join(' ') || 'none'}`);
    const win = route1RequestWinner(metrics, wordings, live);
    say(ctx, win == null ? `  routing ${metrics.dCorrect}/${cases.length} is below ${ROUTE1_FLOOR}: no wording is chosen on this run.`
      : win === live ? `  winner: ${win}, the live wording. Change nothing.`
      : `  winner: ${win}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = '${win}'.`);
  }
  if (heardAsks.length) {
    metrics.heardCases = heardAsks.length;
    for (const w of heardWordings) Object.assign(metrics, route1HeardMetrics(heardRows.filter((x) => x.wording === w), heardAsks, heardPrefix(w), m.HEARD_WORD_MS));
    for (const w of heardWordings) {
      const p = heardPrefix(w);
      say(ctx, `  heard wording ${w}${w === heardLive ? ' (live)' : ''}: ${metrics[`${p}Correct`]}/${heardAsks.length}, missed ${requestMissedIds(metrics[`${p}MissMask`], heardAsks).join(' ') || 'none'}; ${heardAsks[0].id} (the bread question): fixed ${metrics[`${p}FirstFixed`]}, nothing misheard ${metrics[`${p}FirstNothing`]}, unusable ${metrics[`${p}FirstUnusable`]}, failed ${metrics[`${p}FirstFailed`]}; median ${metrics[`${p}MedianMs`]} ms, ${metrics[`${p}OverBound`]} over ${m.HEARD_WORD_MS} ms`);
    }
    const hw = route1HeardWinner(metrics, heardWordings, heardLive);
    say(ctx, hw === heardLive ? `  heard winner: ${hw}, the live wording. Change nothing.` : `  heard winner: ${hw}. The one-line change: in src/utils/tai/browser/heardWord.ts, LIVE_HEARD_WORDING = '${hw}'.`);
  }
  // Session 5A (F4): act_for_me beside the run's request winner (the live wording when none won), under every act wording.
  const actAsks = ds.actSamples ?? [], actWordings = Object.keys(m.ACT_WORDINGS ?? {}), actLive = m.LIVE_ACT_WORDING ?? null;
  if (actAsks.length && actWordings.length && asks.length) {
    const reqWin = route1RequestWinner(metrics, wordings, live) ?? live, both = [...asks, ...actAsks], actRows = [];
    for (let k = 0; k < samples; k++) for (const c of both) for (const w of actWordings) {
      ctx.event?.(`sample ${k + 1}: ${c.id} act ${w}`);
      const ex = c.exchange ?? null;
      const r = await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, ex), instructions: `${m.TURN_FACTS_INSTRUCTIONS}${ex && lessons ? `\n${lessons}` : ''}`, schema: factsSchemaIn(m, reqWin, ex, w), temperature: 0 }, { deadlineMs: 15000 });
      actRows.push({ wording: w, id: c.id, ok: r.ok, request: r.ok ? r.result?.values?.request ?? null : null, act: r.ok ? r.result?.values?.[m.ACT_FIELD_NAME] === true : null });
    }
    metrics.actCases = actAsks.length;
    for (const w of actWordings) Object.assign(metrics, route1ActMetrics(actRows.filter((x) => x.wording === w), actAsks, asks, actPrefix(w)));
    const base = metrics[`${wordingPrefix(reqWin)}Correct`];
    for (const w of actWordings) { const p = actPrefix(w); say(ctx, `  act wording ${w}${w === actLive ? ' (live)' : ''}: act ${metrics[`${p}Correct`]}/${actAsks.length}, missed ${requestMissedIds(metrics[`${p}MissMask`], actAsks).join(' ') || 'none'}; request beside it ${metrics[`${p}RequestCorrect`]}/${asks.length} (the request wording ${reqWin} alone: ${base}/${asks.length})`); }
    const aw = metrics.dCorrect >= ROUTE1_FLOOR ? route1ActWinner(metrics, actWordings, actLive, base) : undefined;
    say(ctx, aw === undefined ? `  routing ${metrics.dCorrect}/${cases.length} is below ${ROUTE1_FLOOR}: no act wording is chosen on this run. Change nothing.`
      : aw === null ? (actLive === null ? '  act: no wording keeps the request cases right; the field stays off. Change nothing.' : "  act: no wording keeps the request cases right. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_WORDING = null.")
      : aw === actLive ? `  act winner: ${aw}, the live wording. Change nothing.`
      : `  act winner: ${aw}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_WORDING = '${aw}'.`);
  }
  const failed = rows.filter((r) => !r.ok).length;
  return { status: failed > rows.length / 4 ? 'fail' : 'pass', code: failed > rows.length / 4 ? 'DECISIONS_FAILED' : 'MEASURED', metrics };
}
