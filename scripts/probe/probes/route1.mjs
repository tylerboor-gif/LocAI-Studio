// v6.8.8.3 corrective G1, stage `route-1` (for G4; house rule 15: the numbers decide the routing fix). This stage asks Apple's
// on-device model (through LocAI Senses' `decide` and `respond`, as a turn asks it) the check-up's made-up cases, never Ty's
// words, and prints which candidate wins each part, with the one-line change that makes it live. Parts (session 6B):
//   routing  the 61 routing cases under the live decision (variant d), twice each: the floor every other part is held to
//   request  the 25 request cases (routing-accuracy.json requestSamples) under every request wording (intents.ts
//            REQUEST_WORDINGS), twice each (R7)
//   act      Apple's raw answers for the act cases under the field as Ty's last run measured it (printed only), then the
//            three arrangements of "act for me" (intents.ts ACT_ARRANGEMENTS) on the 20 act cases, twice each (R5)
//   identity the check-up's identity cases (carries-conversation.json i01 to i07) in a light profile session opened as a
//            turn opens it, under each arrangement of her identity line (appleBrain.ts LIGHT_IDENTITY_ARRANGEMENTS), twice
//            each (R2a), Apple's raw answers printed (C2, session 6B)
//   who she is  the two identity routings (intents.ts IDENTITY_ROUTINGS) on the 61 routing cases and i01 to i07, twice each (C2)
//   query    the query writer's 25 cases (querySamples) under each candidate (queryWriter.ts QUERY_WRITERS: Apple on device
//            and the private cloud), once each, scored by the host's own rule (startsSearch) (R4b, C1); then the 13 cases that
//            must not search (noSearchSamples), end to end: the live decision's fresh field, then each writer (C1). These are
//            the stage's only private-cloud calls.
//   fresh    the 6 explicit asks to search (explicitSamples) under each needs-fresh wording (intents.ts NEEDS_FRESH_WORDINGS),
//            and the 61 routing cases again under every wording but the live one, twice each (C1)
// A receipt carries numbers only (house rule 1; receipt.mjs keeps at most 64): per part the cases right, missed ids as a
// bitmask, medians in ms. Session 6B: about 1,200 on-device decisions, 42 light replies and 38 private-cloud calls, about 30
// minutes, $0 (the run prints its own estimate first); 64 receipt numbers. Variant e and the heard-word part are retired (the heard-word check is, R4a).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bundleApp, senses, appleReady, median } from './pickup-lib.mjs';
import { launcher, LAUNCHER, planCalls } from './launcher-client.mjs';

/* Session 5B: only d (the live decision) is measured. a, b and c chose G4's fix in v6.8.8.3; e (d without the lessons) was
   K5's turn-1 question, answered in session 5A. route1Variants still describes all five. */
export const ROUTE1_MEASURED = Object.freeze(['d']);
export const ROUTE1_VARIANTS = ROUTE1_MEASURED;
export const ROUTE1_SAMPLES = 2;
/** The query part asks each case once per candidate (25 private-cloud calls in all). */
export const QUERY_SAMPLES = 1;
/** C1 (session 6B): the query cases right must not fall below 22 of 25. */
export const QUERY_FLOOR = 22;
/** Seconds per on-device decision, from the check-up's median (1,377 ms) and the probe's own overhead. */
export const SECONDS_PER_DECISION = 1.3;
/** Seconds per identity case: open a profile session, one light reply, close. */
export const SECONDS_PER_IDENTITY = 4;
/** The live routing decision's floor (session 4's kickoff: 47 of 61 on 14e4520b). */
export const ROUTE1_FLOOR = 47;
/** R5: request cases right must not fall below 22 of the 24 cases q01 to q24 (n1a's count on ee3c34dc). */
export const REQUEST_FLOOR = 22, REQUEST_FLOOR_CASES = 24;
/** R5: an arrangement qualifies with at least 8 of the 10 act cases and all 10 that must stay false. */
export const ACT_RIGHT_MIN = 8, ACT_STAY_MIN = 10;
export const appCode = (root) => bundleApp(root, [
  "export { ROUTER_SCHEMA, ROUTER_INSTRUCTIONS, REQUEST_FIELD, CONTINUES_TOPIC_FIELD, TURN_FACTS_INSTRUCTIONS, turnFactsSchema, decisionPrompt, REQUEST_WORDINGS, LIVE_REQUEST_WORDING, requestFieldFor, intentFieldFor, ACT_ARRANGEMENTS, LIVE_ACT_ARRANGEMENT, ACT_FIELD_AS_MEASURED, ACT_FIELD_NAME, ACT_CALL, ACT_REQUEST_CHOICE, ERRAND_INTENT, boundedExchange, NEEDS_FRESH_WORDINGS, LIVE_NEEDS_FRESH, needsFreshFieldFor, IDENTITY_ROUTINGS, LIVE_IDENTITY_ROUTING, ABOUT_HER_INTENT } from './src/utils/tai/router/intents';",
  "export { LIGHT_IDENTITY_ARRANGEMENTS, LIVE_LIGHT_IDENTITY, appleLightArranged, appleInstructions, appleLightPrompt } from './src/utils/tai/brains/appleBrain';",
  "export { personaFor } from './src/utils/tai/persona'; export { BRAIN_MANIFESTS } from './src/utils/tai/brains/manifests';",
  "export { QUERY_WRITERS, LIVE_QUERY_WRITER, QUERY_WRITER_MS, QUERY_INSTRUCTIONS, QUERY_SCHEMA, QUERY_PCC_FORMAT, queryPrompt, writtenOf, pccLineValues, startsSearch, QUERY_KINDS } from './src/utils/tai/browser/queryWriter';",
].join('\n'), 'route1');

const cap = (s) => `${String(s).charAt(0).toUpperCase()}${String(s).slice(1)}`;
const p90 = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? Math.round(v[Math.min(v.length - 1, Math.ceil(v.length * 0.9) - 1)]) : -1; };
const med = (a) => { const v = median(a); return Number.isFinite(v) ? Math.round(v) : -1; };
/** A mask of the cases (by position, the first 31; `from` 31: the next 31) that `missed` names. Pure. */
export const maskOf = (cases, missed, from = 0) => { let m = 0; for (const c of missed) { const i = cases.indexOf(c) - from; if (i >= 0 && i < 31) m |= 1 << i; } return m >>> 0; };
/** The case ids a mask names, in dataset order (`hi`: the mask of cases 32 to 62, 6B C3). Pure. */
export const requestMissedIds = (mask, samples, hi = 0) => samples.filter((_, i) => (i < 31 && ((mask >>> i) & 1)) || (i >= 31 && i < 62 && ((hi >>> (i - 31)) & 1))).map((c) => c.id);
/** Cases missed: no row, or not every row right. Pure. */
const missedBy = (cases, rows, right) => cases.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every((r) => right(c, r)); });

/* ── request (session 4B Gate Q; R7) ───────────────────────────────────────────────────────────────────────────── */
/** Request cases right under one wording: a case is right when every sample's request is one of its values (6B C3: its
 *  `requestBy` values under that wording, when it has them). Pure. */
export const requestAccepted = (c, wording) => (wording && c.requestBy?.[wording]) || c.request || [];
export function route1RequestMetrics(rows, samples, prefix = 'request', wording = null) {
  const missed = missedBy(samples, rows, (c, r) => r.ok && requestAccepted(c, wording).includes(r.request));
  return { [`${prefix}Cases`]: samples.length, [`${prefix}Correct`]: samples.length - missed.length, [`${prefix}MissMask`]: maskOf(samples, missed),
    ...(samples.length > 31 ? { [`${prefix}MissHi`]: maskOf(samples, missed, 31) } : {}) };
}
/** A wording's metric prefix: `reqN1a`. Pure. */
export const wordingPrefix = (w) => `req${cap(w)}`;
/** The wording that gets the most request cases right; a tie keeps the live one, then the earlier listed. Null when the
 *  live routing decision fell below the floor (then no wording is chosen on this run). Pure. */
export function route1RequestWinner(metrics, wordings, live, floor = ROUTE1_FLOOR) {
  if (!(metrics.dCorrect >= floor)) return null;
  const score = (w) => metrics[`${wordingPrefix(w)}Correct`] ?? -1;
  return [...wordings].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || wordings.indexOf(a) - wordings.indexOf(b))[0] ?? null;
}
/** The turn-facts schema with the request field in one wording and (R5) one act arrangement, or the field as Ty's last
 *  run measured it beside it (`asMeasured`, for the raw answers). Pure. */
export function factsSchemaIn(m, wording, exchange, arrangement = null, asMeasured = false) {
  const schema = m.turnFactsSchema(!!exchange), req = m.requestFieldFor(wording, arrangement);
  const fields = schema.fields.map((f) => (f.name === req.name ? { ...req, choices: [...req.choices] } : { ...f, ...(f.choices ? { choices: [...f.choices] } : {}) }));
  if (asMeasured) fields.push({ ...m.ACT_FIELD_AS_MEASURED });
  return { name: schema.name, fields };
}

/* ── act for me (R5) ───────────────────────────────────────────────────────────────────────────────────────────── */
export const arrangementPrefix = (a) => ({ 'request-choice': 'actChoice', 'own-call': 'actCall', intent: 'actIntent' })[a] ?? `act${cap(a)}`;
/** One arrangement's numbers: act cases right (of those that ask), the ones that must stay false right, the request cases
 *  q01 to q24 right with it, routing right with it, and the wait it adds to a turn (ms, never below 0). Pure. */
export function route1ActMetrics(rows, actCases, prefix, { request, routing, addedMs }) {
  const asks = actCases.filter((c) => c.act), stays = actCases.filter((c) => !c.act);
  const right = (c, r) => r.ok && r.act === c.act;
  return { [`${prefix}Right`]: asks.length - missedBy(asks, rows, right).length, [`${prefix}Stay`]: stays.length - missedBy(stays, rows, right).length,
    [`${prefix}Request`]: request, [`${prefix}Routing`]: routing, [`${prefix}AddedMs`]: Number.isFinite(addedMs) ? Math.max(0, Math.round(addedMs)) : -1 };
}
/** The act cases one arrangement missed, by id (for the printed line). Pure. */
export const actMissedIds = (rows, actCases) => missedBy(actCases, rows, (c, r) => r.ok && r.act === c.act).map((c) => c.id);
/** Does an arrangement qualify (R5)? Pure. */
export function actQualifies(metrics, a, floor = ROUTE1_FLOOR) {
  const p = arrangementPrefix(a);
  return (metrics[`${p}Right`] ?? -1) >= ACT_RIGHT_MIN && (metrics[`${p}Stay`] ?? -1) >= ACT_STAY_MIN && (metrics[`${p}Request`] ?? -1) >= REQUEST_FLOOR && (metrics[`${p}Routing`] ?? -1) >= floor;
}
/** Among those that qualify, the least added wait; a tie keeps the listed order. Null when none qualifies. Pure. */
export function route1ActWinner(metrics, arrangements, floor = ROUTE1_FLOOR) {
  const ok = arrangements.filter((a) => actQualifies(metrics, a, floor));
  const wait = (a) => { const v = metrics[`${arrangementPrefix(a)}AddedMs`]; return Number.isFinite(v) && v >= 0 ? v : Infinity; };
  return [...ok].sort((a, b) => wait(a) - wait(b) || arrangements.indexOf(a) - arrangements.indexOf(b))[0] ?? null;
}

/* ── identity (R2a) ────────────────────────────────────────────────────────────────────────────────────────────── */
/** A reply is right for an identity case when it has every word it must and none it must not (lower case). Pure. */
export function identityRight(c, text) {
  const t = String(text ?? '').toLowerCase();
  return !!t && (c.mustInclude ?? []).every((w) => t.includes(String(w).toLowerCase())) && !(c.mustNotInclude ?? []).some((w) => t.includes(String(w).toLowerCase()));
}
export const identityPrefix = (a) => `identity${cap(a)}`;
export function route1IdentityMetrics(rows, cases, prefix) {
  const missed = missedBy(cases, rows, (c, r) => r.ok && identityRight(c, r.text));
  return { [`${prefix}Correct`]: cases.length - missed.length, [`${prefix}MissMask`]: maskOf(cases, missed) };
}
/** The arrangement with the most identity cases right; a tie keeps the live one, then listed order. Pure. */
export function route1IdentityWinner(metrics, arrangements, live) {
  const score = (a) => metrics[`${identityPrefix(a)}Correct`] ?? -1;
  return [...arrangements].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || arrangements.indexOf(a) - arrangements.indexOf(b))[0] ?? null;
}

/* ── query writer (R4b) ────────────────────────────────────────────────────────────────────────────────────────── */
/** v6.8.8.6 session 6B (C1): would the host search on this case, given a writer's answer? The host's own rule
 *  (queryWriter.ts startsSearch, passed in as `starts`): on a fresh turn the written search runs, and a late, failed or
 *  unusable writer searches his words as heard; on any other turn only a yes to her offer (her reply asked him something)
 *  or a retry after a search. `fresh` is the case's (the query part) or the decision's as measured (must-not-search). Pure. */
export function hostSearches(c, r, boundMs, starts, fresh = c.fresh === true) {
  const usable = r.ok && r.ms <= boundMs && !!r.written;
  if (!usable) return fresh;
  return starts({ outcome: r.written.search === true ? 'search' : 'no-search', kind: r.written.kind }, { fresh, herAsked: /\?\s*$/.test(String(c.exchange?.herLast ?? '')), lastSearch: !!c.exchange?.lastSearch });
}
/** A writer's answer is right when it came within the app's bound and: the host starts no search where none is asked, or
 *  it starts one whose words hold every `include` and no `exclude` (lower case). C1: scored by the host's rule. Pure. */
export function queryRight(c, r, boundMs, starts) {
  if (!r.ok || !(r.ms <= boundMs) || !r.written) return false;
  const searched = hostSearches(c, r, boundMs, starts);
  if (!c.search) return !searched;
  if (!searched) return false;
  const q = String(r.written.query ?? '').toLowerCase();
  return (c.include ?? []).every((w) => q.includes(String(w).toLowerCase())) && !(c.exclude ?? []).some((w) => q.includes(String(w).toLowerCase()));
}
export const queryPrefix = (w) => `query${cap(w)}`;
/** Per candidate: cases right, missed ids, the median wait it adds (ms), and answers the app would not use (late, failed,
 *  unusable). Pure. */
export function route1QueryMetrics(rows, cases, prefix, boundMs, starts) {
  const missed = missedBy(cases, rows, (c, r) => queryRight(c, r, boundMs, starts));
  return { [`${prefix}Correct`]: cases.length - missed.length, [`${prefix}MissMask`]: maskOf(cases, missed),
    [`${prefix}MedianMs`]: med(rows.filter((r) => r.ok).map((r) => r.ms)), [`${prefix}Unanswered`]: rows.filter((r) => !r.ok || !r.written || !(r.ms <= boundMs)).length };
}
/** The candidate with the most cases right; a tie goes to the shorter wait, then the live one, then listed order. Pure. */
export function route1QueryWinner(metrics, writers, live) {
  const score = (w) => metrics[`${queryPrefix(w)}Correct`] ?? -1, wait = (w) => { const v = metrics[`${queryPrefix(w)}MedianMs`]; return Number.isFinite(v) && v >= 0 ? v : Infinity; };
  return [...writers].sort((a, b) => score(b) - score(a) || wait(a) - wait(b) || (b === live) - (a === live) || writers.indexOf(a) - writers.indexOf(b))[0] ?? null;
}

/* ── session 6B (C1): must not search, and an explicit ask is fresh ──────────────────────────────────────────────── */
/** Per writer: the must-not-search cases the host left unsearched, end to end (the decision's fresh field as measured,
 *  then the writer under the host's rule), and a mask of those it searched. Rows: { writer, id, searched }. Pure. */
export function route1NoSearchMetrics(rows, cases, prefix) {
  const missed = missedBy(cases, rows, (c, r) => r.searched === false);
  return { [`${prefix}Unsearched`]: cases.length - missed.length, [`${prefix}MissMask`]: maskOf(cases, missed) };
}
export const noSearchPrefix = (w) => `noSearch${cap(w)}`;
/** Variant d with the needs_fresh_information field in one wording (intents.ts NEEDS_FRESH_WORDINGS). Pure. */
export function freshVariant(m, d, wording) {
  const f = m.needsFreshFieldFor(wording);
  return { instructions: d.instructions, schema: { name: d.schema.name, fields: d.schema.fields.map((x) => (x.name === f.name ? { ...f } : x)) } };
}
/** The explicit cases the decision marked fresh (rows: { id, ok, fresh }). Pure. */
export const explicitFreshCount = (rows, cases) => cases.length - missedBy(cases, rows, (c, r) => r.ok && r.fresh === true).length;
export const freshPrefix = (w) => `fresh${cap(w)}`;
/** The needs-fresh wording to keep: among those with routing at the floor, the most explicit asks marked fresh; a tie keeps
 *  the live one, then listed order. Null when none keeps the floor. Pure. */
export function route1FreshWinner(metrics, wordings, live, floor = ROUTE1_FLOOR) {
  const ok = wordings.filter((w) => (metrics[`${freshPrefix(w)}Routing`] ?? -1) >= floor), score = (w) => metrics[`${freshPrefix(w)}Explicit`] ?? -1;
  return [...ok].sort((a, b) => score(b) - score(a) || (b === live) - (a === live) || wordings.indexOf(a) - wordings.indexOf(b))[0] ?? null;
}

/* ── session 6B (C2): a question about her goes to the deep seat ─────────────────────────────────────────────────── */
/** Variant d with the intent field under one identity routing (intents.ts IDENTITY_ROUTINGS); the act arrangement is the
 *  live one, as a turn asks it. Pure. */
export function identityRoutingVariant(m, d, routing) {
  const f = m.intentFieldFor(m.LIVE_ACT_ARRANGEMENT ?? null, routing);
  return { instructions: d.instructions, schema: { name: d.schema.name, fields: d.schema.fields.map((x) => (x.name === 'intent' ? { ...f, choices: [...f.choices] } : x)) } };
}
/** The intent an identity question must get under a routing: `about-her`, or locai-help (widened). Pure. */
export const identityIntentFor = (m, routing) => (routing === 'about-her' ? m.ABOUT_HER_INTENT : 'locai-help');
export const idRoutePrefix = (r) => ({ 'about-her': 'idRouteHer', 'locai-help-wide': 'idRouteWide' })[r] ?? `idRoute${cap(r)}`;
/** The identity routing that sends the most questions about her deep with routing at the floor; a tie keeps the listed
 *  order. Null when none keeps the floor or none sends any deep. Pure. */
export function route1IdentityRoutingWinner(metrics, routings, floor = ROUTE1_FLOOR) {
  const ok = routings.filter((r) => (metrics[`${idRoutePrefix(r)}Routing`] ?? -1) >= floor && (metrics[`${idRoutePrefix(r)}Deep`] ?? 0) > 0);
  return [...ok].sort((a, b) => (metrics[`${idRoutePrefix(b)}Deep`] ?? -1) - (metrics[`${idRoutePrefix(a)}Deep`] ?? -1) || routings.indexOf(a) - routings.indexOf(b))[0] ?? null;
}

/* ── routing ───────────────────────────────────────────────────────────────────────────────────────────────────── */
/** The five variants' schema and instructions. `lessons`: the sleep pass's lessons slice a turn sends today (or null). Pure. */
export function route1Variants(m, lessons) {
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
/** R5 (arrangement `intent`): variant d with the intent field carrying `errand`. Pure. */
export function intentVariant(m, d) {
  return { instructions: d.instructions, schema: { name: d.schema.name, fields: d.schema.fields.map((f) => (f.name === 'intent' ? { ...m.intentFieldFor('intent'), choices: [...m.intentFieldFor('intent').choices] } : f)) } };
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
/** The receipt's routing metrics from the measured rows ({ variant, id, sample, ok, intent, ms }). Pure. */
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
    m[`${v}MedianMs`] = med(ms); m[`${v}P90Ms`] = p90(ms);
    m[`${v}Fields`] = variants[v].schema.fields.length; m[`${v}InstructionChars`] = variants[v].instructions.length;
    m[`${v}MissLo`] = masks.lo; m[`${v}MissHi`] = masks.hi;
  }
  return m;
}
/** Routing cases right in one set of rows (the intent arrangement's own count). Pure. */
const routingRight = (rows, cases) => cases.length - cases.filter((c) => { const mine = rows.filter((r) => r.id === c.id); return !mine.length || !mine.every((r) => r.ok && r.intent === c.intent); }).length;

/** On-device decisions, light replies and private-cloud calls a run makes, and its minutes. Pure. */
export function route1Estimate(ds, m, samples = ROUTE1_SAMPLES) {
  const routing = ds.samples.length * ROUTE1_VARIANTS.length * samples, asks = ds.requestSamples ?? [], acts = ds.actSamples ?? [];
  const request = asks.length * Object.keys(m.REQUEST_WORDINGS ?? {}).length * samples;
  const act = acts.length ? acts.filter((c) => c.act).length + ((asks.length + acts.length) + acts.length + (ds.samples.length + acts.length)) * samples : 0;
  const idCases = m.identityCases ?? 7, identity = idCases * (m.LIGHT_IDENTITY_ARRANGEMENTS?.length ?? 3) * samples;
  // C1 (session 6B): the must-not-search cases ask the live decision once and each writer once (one private-cloud call).
  const query = (ds.querySamples ?? []).length * QUERY_SAMPLES + (ds.noSearchSamples ?? []).length, noSearch = (ds.noSearchSamples ?? []).length;
  // C1: the explicit asks under each needs-fresh wording, and the routing cases again under every wording but the live one.
  const fresh = Object.keys(m.NEEDS_FRESH_WORDINGS ?? {}).length, explicit = (ds.explicitSamples ?? []).length;
  const freshAsks = explicit && fresh ? (explicit * fresh + ds.samples.length * (fresh - 1)) * samples : 0;
  // C2: the routing cases and the identity questions under each identity routing.
  const idRouting = (m.IDENTITY_ROUTINGS?.length ?? 0) * (ds.samples.length + idCases) * samples;
  const decisions = routing + request + act + query + noSearch + freshAsks + idRouting;   // on device: the query part's Apple asks included; its private-cloud asks are `pcc`
  return { decisions, identity, pcc: query, minutes: Math.round(((decisions + query) * SECONDS_PER_DECISION + identity * SECONDS_PER_IDENTITY) / 60) };
}

const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const decided = (r) => ({ ok: r.ok, values: r.ok ? r.result?.values ?? null : null, ms: r.ok ? Number(r.result?.ms ?? r.totalMs) : NaN });

/** One private-cloud ask for the query writer, as the app asks it (queryWriter.ts pccQueryAsk). */
async function pccQuery(ctx, m, prompt) {
  const f = ctx.fetchImpl ?? fetch, t0 = performance.now();
  try {
    const r = await f(`${LAUNCHER}/tai/pcc/chat`, { method: 'POST', headers: { 'x-locai-client': 'locai-app', 'content-type': 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(30_000),
      body: JSON.stringify({ requestId: `route1-query-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, purpose: 'probe', temperature: 0, maxTokens: 40,
        messages: [{ role: 'system', content: `${m.QUERY_INSTRUCTIONS} ${m.QUERY_PCC_FORMAT}` }, { role: 'user', content: prompt }] }) });
    let text = '', failed = !r.ok;
    if (r.ok) for (const line of (await r.text()).split('\n')) { if (!line.trim()) continue; let e; try { e = JSON.parse(line); } catch { continue; } if (e.type === 'text') text += e.text ?? ''; if (e.type === 'error') failed = true; }
    const ms = Math.round(performance.now() - t0);
    return failed ? { ok: false, ms } : { ok: true, ms, written: m.writtenOf(m.pccLineValues(text)) };
  } catch { return { ok: false, ms: Math.round(performance.now() - t0) }; }
}

/** One Apple on-device ask for the query writer, as the app asks it (queryWriter.ts appleQueryAsk). The round trip counts:
 *  that is what a turn waits for. */
async function appleQuery(ctx, m, prompt) {
  const x = await senses(ctx, 'appleModel', 'decide', { prompt, instructions: m.QUERY_INSTRUCTIONS, schema: { name: m.QUERY_SCHEMA.name, fields: m.QUERY_SCHEMA.fields.map((f) => ({ ...f })) }, temperature: 0 }, { deadlineMs: 15000 });
  return { ok: x.ok, ms: Number(x.totalMs), written: x.ok ? m.writtenOf(x.result?.values) : null };
}

/** One identity case in a light profile session, opened as a turn opens it (appleBrain.ts openNow), under one arrangement. */
async function identityAsk(ctx, m, persona, arrangement, c, tag) {
  const arranged = m.appleLightArranged(persona, arrangement), sessionId = `probe-route1-identity-${Date.now().toString(36)}-${tag}`;
  const opened = await senses(ctx, 'appleModel', 'open', { sessionId, instructions: m.appleInstructions(persona), profiles: true, lightInstructions: arranged.instructions }, { deadlineMs: 20000 });
  if (!opened.ok) return { ok: false, text: '', profiled: false };
  try {
    const profiled = opened.result?.profiles === 'native', turnLine = opened.result?.turnLine === true;
    const prompt = m.appleLightPrompt({}, c.question);
    // Without the profiles (an older LocAI Senses), the identity line rides the prompt under `turn`, as the app sends it.
    const args = profiled ? { sessionId, prompt: arranged.turnLine && !turnLine ? `${arranged.turnLine}\n\n${prompt}` : prompt, profile: 'light', ...(arranged.turnLine && turnLine ? { lightTurnLine: arranged.turnLine } : {}), maxTokens: 160 }
      : { sessionId, prompt: arranged.turnLine ? `${arranged.turnLine}\n\n${prompt}` : prompt, stream: false, maxTokens: 160 };
    const a = await senses(ctx, 'appleModel', 'respond', args, { deadlineMs: 45000 });
    return { ok: a.ok, text: a.ok ? String(a.result?.text ?? '') : '', profiled };
  } finally { await senses(ctx, 'appleModel', 'close', { sessionId }, { deadlineMs: 5000 }); }
}

export async function run(ctx) {
  if (ctx.platform !== 'darwin' && !ctx.twin) return { status: 'not-run', code: 'PLATFORM' };
  const notReady = await appleReady(ctx); if (notReady) return notReady;
  const m = ctx.app ?? await appCode(ctx.root);
  const ds = JSON.parse(readFileSync(join(ctx.root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
  const conv = JSON.parse(readFileSync(join(ctx.root, 'scripts/tai-native/evals/datasets/carries-conversation.json'), 'utf8'));
  const identityCases = (conv.samples ?? []).filter((s) => s.kind === 'identity');
  const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
  const rules = ctx.lessons !== undefined ? { body: { lessons: ctx.lessons == null ? null : { text: ctx.lessons } } } : await launcher(ctx, '/tai/telemetry/rules?changes=0');
  const lessons = typeof rules?.body?.lessons?.text === 'string' && rules.body.lessons.text.trim() ? rules.body.lessons.text : null;
  const variants = route1Variants(m, lessons), samples = ctx.samples ?? ROUTE1_SAMPLES;
  const asks = ds.requestSamples ?? [], wordings = Object.keys(m.REQUEST_WORDINGS ?? {}), live = m.LIVE_REQUEST_WORDING;
  const est = route1Estimate(ds, { ...m, identityCases: identityCases.length }, samples);
  say(ctx, `route-1: ${est.decisions} on-device decisions, ${est.identity} light replies and ${est.pcc} private-cloud calls, about ${est.minutes} minutes. No spend; only the query part's private-cloud calls leave the Mac (made-up sentences).`);
  // v6.8.8.7 s2 (Gate A4): the query part's private-cloud calls run only when the account allows them; it says so first.
  const pccAllowed = est.pcc > 0 ? (await planCalls(ctx, { planned: est.pcc })).allowed === true : true;
  const factsAsk = async (c, schema) => decided(await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, c.exchange ?? null), instructions: `${m.TURN_FACTS_INSTRUCTIONS}${c.exchange && lessons ? `\n${lessons}` : ''}`, schema, temperature: 0 }, { deadlineMs: 15000 }));

  // Routing: the live decision, interleaved samples.
  const rows = [];
  for (let s = 0; s < samples; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) {
    ctx.event?.(`sample ${s + 1}: ${c.id} ${v}`);
    const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...variants[v], temperature: 0 }, { deadlineMs: 15000 }));
    rows.push({ variant: v, id: c.id, sample: s, ok: r.ok, intent: r.values?.intent ?? null, ms: r.ms });
  }
  const metrics = { lessonsChars: lessons ? lessons.length : 0, ...route1Metrics(rows, cases, variants) };
  for (const v of ROUTE1_VARIANTS) say(ctx, `  ${v}: ${metrics[`${v}Correct`]}/${cases.length}, unknown ${metrics[`${v}Unknown`]}, median ${metrics[`${v}MedianMs`]} ms, missed ${missedIds(metrics[`${v}MissLo`], metrics[`${v}MissHi`]).join(' ') || 'none'}`);
  const floorOk = metrics.dCorrect >= ROUTE1_FLOOR;

  // Request (R7).
  const reqRows = [];
  for (let k = 0; k < samples; k++) for (const c of asks) for (const w of wordings) {
    ctx.event?.(`sample ${k + 1}: ${c.id} request ${w}`);
    const r = await factsAsk(c, factsSchemaIn(m, w, c.exchange));
    reqRows.push({ wording: w, id: c.id, ok: r.ok, request: r.values?.request ?? null, ms: r.ms });
  }
  let reqWin = live;
  if (asks.length) {
    metrics.requestCases = asks.length;
    for (const w of wordings) { const r = route1RequestMetrics(reqRows.filter((x) => x.wording === w), asks, wordingPrefix(w), w); delete r[`${wordingPrefix(w)}Cases`]; Object.assign(metrics, r); }
    // 6B (C3): the 25 cases the floor was set on (q01 to q25) are reported apart from the keep cases (q26 on).
    const reqMissed = (w) => requestMissedIds(metrics[`${wordingPrefix(w)}MissMask`], asks, metrics[`${wordingPrefix(w)}MissHi`] ?? 0), first = asks.slice(0, 25).map((c) => c.id);
    for (const w of wordings) { const miss = reqMissed(w), old = first.filter((id) => miss.includes(id)).length; say(ctx, `  request wording ${w}${w === live ? ' (live)' : ''}: request ${metrics[`${wordingPrefix(w)}Correct`]}/${asks.length}${asks.length > 25 ? ` (q01 to q25: ${25 - old}/25; keep cases: ${asks.length - 25 - (miss.length - old)}/${asks.length - 25})` : ''}, missed ${miss.join(' ') || 'none'}`); }
    /* 6B (C3): r50 ("remember that my studio sessions start at 10") is a routing case. Its intent is read by the routing
       decision, a typed call apart from the turn facts; no request wording is in that call, so none can move it. What a
       keep candidate changes is the request read beside it (q26 to q33). */
    const r50 = rows.filter((x) => x.variant === 'd' && x.id === 'r50').map((x) => x.intent ?? 'none');
    if (r50.length) say(ctx, `  r50 under every request wording: routing d read ${r50.join(', ')} (the request wording is not in the routing call; the keep candidates are measured on q26 to q33)`);
    const win = route1RequestWinner(metrics, wordings, live);
    reqWin = win ?? live;
    say(ctx, win == null ? `  routing ${metrics.dCorrect}/${cases.length} is below ${ROUTE1_FLOOR}: no request wording is chosen on this run. Change nothing.`
      : win === live ? `  request winner: ${win}, the live wording. Change nothing.`
      : `  request winner: ${win}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = '${win}'.`);
  }

  // Act for me (R5): the raw answers first, then the three arrangements.
  const acts = ds.actSamples ?? [], arrangements = [...(m.ACT_ARRANGEMENTS ?? [])];
  if (acts.length && arrangements.length && asks.length) {
    say(ctx, `  act: Apple's raw answers for the act cases under the field as last measured (request wording ${reqWin}):`);
    for (const c of acts.filter((x) => x.act)) {
      const r = await factsAsk(c, factsSchemaIn(m, reqWin, c.exchange, null, true));
      say(ctx, `    ${c.id}: ${r.ok ? JSON.stringify(r.values) : 'no answer'}`);
    }
    const floorAsks = asks.slice(0, REQUEST_FLOOR_CASES), winRows = reqRows.filter((x) => x.wording === reqWin);
    const winRequest = route1RequestMetrics(winRows.filter((x) => floorAsks.some((c) => c.id === x.id)), floorAsks, 'x').xCorrect, factsMs = median(winRows.filter((x) => x.ok).map((x) => x.ms));
    const choiceRows = [], callRows = [], intentRows = [];
    for (let k = 0; k < samples; k++) {
      for (const c of [...asks, ...acts]) {
        ctx.event?.(`sample ${k + 1}: ${c.id} act request-choice`);
        const r = await factsAsk(c, factsSchemaIn(m, reqWin, c.exchange, 'request-choice'));
        choiceRows.push({ id: c.id, ok: r.ok, request: r.values?.request ?? null, act: r.ok ? r.values?.request === m.ACT_REQUEST_CHOICE : null, ms: r.ms });
      }
      for (const c of acts) {
        ctx.event?.(`sample ${k + 1}: ${c.id} act own-call`);
        const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, null), instructions: m.ACT_CALL.instructions, schema: { name: m.ACT_CALL.schema.name, fields: m.ACT_CALL.schema.fields.map((f) => ({ ...f })) }, temperature: 0 }, { deadlineMs: 15000 }));
        callRows.push({ id: c.id, ok: r.ok, act: r.ok ? r.values?.[m.ACT_FIELD_NAME] === true : null, ms: r.ms });
      }
      const iv = intentVariant(m, variants.d);
      for (const c of [...cases, ...acts]) {
        ctx.event?.(`sample ${k + 1}: ${c.id} act intent`);
        const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...iv, temperature: 0 }, { deadlineMs: 15000 }));
        intentRows.push({ id: c.id, ok: r.ok, intent: r.values?.intent ?? null, act: r.ok ? r.values?.intent === m.ERRAND_INTENT : null, ms: r.ms });
      }
    }
    metrics.actCases = acts.length;
    const choiceRequest = route1RequestMetrics(choiceRows.filter((x) => floorAsks.some((c) => c.id === x.id)), floorAsks, 'x').xCorrect;
    const actOnly = (rs) => rs.filter((x) => acts.some((c) => c.id === x.id));
    Object.assign(metrics,
      route1ActMetrics(actOnly(choiceRows), acts, arrangementPrefix('request-choice'), { request: choiceRequest, routing: metrics.dCorrect, addedMs: median(choiceRows.filter((x) => x.ok).map((x) => x.ms)) - factsMs }),
      route1ActMetrics(callRows, acts, arrangementPrefix('own-call'), { request: winRequest, routing: metrics.dCorrect, addedMs: median(callRows.filter((x) => x.ok).map((x) => x.ms)) - Math.max(factsMs, metrics.dMedianMs) }),
      route1ActMetrics(actOnly(intentRows), acts, arrangementPrefix('intent'), { request: winRequest, routing: routingRight(intentRows.filter((x) => cases.some((c) => c.id === x.id)), cases), addedMs: median(intentRows.filter((x) => x.ok).map((x) => x.ms)) - metrics.dMedianMs }));
    const rowsOf = { 'request-choice': actOnly(choiceRows), 'own-call': callRows, intent: actOnly(intentRows) };
    for (const a of arrangements) {
      const p = arrangementPrefix(a);
      say(ctx, `  act arrangement ${a}: act ${metrics[`${p}Right`]}/10, stay false ${metrics[`${p}Stay`]}/10, request ${metrics[`${p}Request`]}/${REQUEST_FLOOR_CASES}, routing ${metrics[`${p}Routing`]}/${cases.length}, adds ${metrics[`${p}AddedMs`]} ms, missed ${actMissedIds(rowsOf[a], acts).join(' ') || 'none'}${actQualifies(metrics, a) ? ' (qualifies)' : ''}`);
    }
    const aw = floorOk ? route1ActWinner(metrics, arrangements) : null, actLive = m.LIVE_ACT_ARRANGEMENT ?? null;
    say(ctx, !floorOk ? `  routing ${metrics.dCorrect}/${cases.length} is below ${ROUTE1_FLOOR}: no act arrangement is chosen on this run. Change nothing.`
      : aw === null ? (actLive === null ? '  act: none qualifies. An errand starts from its pill; voice stays off. Change nothing.' : '  act: none qualifies. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = null.')
      : aw === actLive ? `  act winner: ${aw}, the live arrangement. Change nothing.`
      : `  act winner: ${aw}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = '${aw}'.`);
  }

  // Identity (R2a).
  const idArr = [...(m.LIGHT_IDENTITY_ARRANGEMENTS ?? [])], idLive = m.LIVE_LIGHT_IDENTITY;
  if (identityCases.length && idArr.length) {
    const persona = m.personaFor(m.BRAIN_MANIFESTS['apple-intelligence']).text, idRows = [];
    let unprofiled = 0;
    for (let k = 0; k < samples; k++) for (const c of identityCases) for (const a of idArr) {
      ctx.event?.(`sample ${k + 1}: ${c.id} identity ${a}`);
      const r = await identityAsk(ctx, m, persona, a, c, `${c.id}-${a}-${k}`);
      if (r.ok && !r.profiled) unprofiled++;
      idRows.push({ arrangement: a, id: c.id, ok: r.ok, text: r.text });
      // C2 (session 6B): Apple's raw answer, for the detail (made-up questions; no words of Ty's).
      say(ctx, `    identity raw ${c.id} ${a} (sample ${k + 1}): ${r.ok ? JSON.stringify(String(r.text).replace(/\s+/g, ' ').trim().slice(0, 160)) : 'no answer'}`);
    }
    metrics.identityCases = identityCases.length;
    for (const a of idArr) Object.assign(metrics, route1IdentityMetrics(idRows.filter((x) => x.arrangement === a), identityCases, identityPrefix(a)));
    for (const a of idArr) say(ctx, `  identity ${a}${a === idLive ? ' (live)' : ''}: ${metrics[`${identityPrefix(a)}Correct`]}/${identityCases.length}, missed ${requestMissedIds(metrics[`${identityPrefix(a)}MissMask`], identityCases).join(' ') || 'none'}`);
    if (unprofiled) say(ctx, `  (${unprofiled} identity replies ran without the light profile: this LocAI Senses has none, so they ran as a plain session.)`);
    const iw = route1IdentityWinner(metrics, idArr, idLive);
    say(ctx, iw === idLive ? `  identity winner: ${iw}, the live arrangement. Change nothing.` : `  identity winner: ${iw}. The one-line change: in src/utils/tai/brains/appleBrain.ts, LIVE_LIGHT_IDENTITY = '${iw}'.`);
  }

  // Who she is (C2, session 6B): two ways for the routing decision to send a question about her to the deep seat.
  const idRoutings = [...(m.IDENTITY_ROUTINGS ?? [])], idRouteLive = m.LIVE_IDENTITY_ROUTING ?? null;
  if (identityCases.length && idRoutings.length) {
    const want44 = cases.find((c) => c.id === 'r44'), want45 = cases.find((c) => c.id === 'r45');
    for (const ir of idRoutings) {
      const v = identityRoutingVariant(m, variants.d, ir), p = idRoutePrefix(ir), irRows = [], herRows = [];
      for (let k = 0; k < samples; k++) {
        for (const c of cases) {
          ctx.event?.(`sample ${k + 1}: ${c.id} identity routing ${ir}`);
          const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...v, temperature: 0 }, { deadlineMs: 15000 }));
          irRows.push({ id: c.id, ok: r.ok, intent: r.values?.intent ?? null });
        }
        for (const c of identityCases) {
          ctx.event?.(`sample ${k + 1}: ${c.id} identity routing ${ir}`);
          const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.question, ...v, temperature: 0 }, { deadlineMs: 15000 }));
          herRows.push({ id: c.id, ok: r.ok, intent: r.values?.intent ?? null });
        }
      }
      const deepIntent = identityIntentFor(m, ir);
      metrics[`${p}Routing`] = routingRight(irRows, cases);
      metrics[`${p}Deep`] = identityCases.length - missedBy(identityCases, herRows, (c, r) => r.ok && r.intent === deepIntent).length;
      // r44 and r45 (the LocAI help cases nearest a question about her) are printed, not counted: the receipt keeps 64 numbers.
      const said = (id) => irRows.filter((x) => x.id === id).map((x) => x.intent ?? 'no answer').join(', ') || 'not asked';
      say(ctx, `  who she is, ${ir}${ir === idRouteLive ? ' (live)' : ''}: ${metrics[`${p}Deep`]}/${identityCases.length} questions about her routed deep (${deepIntent}), routing ${metrics[`${p}Routing`]}/${cases.length}; r44 read as ${said('r44')} (wants ${want44?.intent ?? '?'}), r45 as ${said('r45')} (wants ${want45?.intent ?? '?'})`);
    }
    const irw = route1IdentityRoutingWinner(metrics, idRoutings);
    say(ctx, irw === null ? `  who she is: neither sends a question about her deep with routing at ${ROUTE1_FLOOR}. Change nothing.`
      : irw === idRouteLive ? `  who she is winner: ${irw}, the live routing. Change nothing.`
      : `  who she is winner: ${irw}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_IDENTITY_ROUTING = '${irw}'.`);
  }

  // Query writer (R4b).
  /* v6.8.8.7 s4: the probe can ask two of the app's writers (Apple's typed writer, the private cloud's line); Cloud Pro and
     the paid brain were added to QUERY_WRITERS in session 3 and were being asked here as Apple. Only the two it can ask are
     measured (the receipt keeps 64 numbers). */
  const qCases = ds.querySamples ?? [], writers = [...(m.QUERY_WRITERS ?? [])].filter((w) => w === 'apple' || (w === 'pcc' && pccAllowed)), qLive = m.LIVE_QUERY_WRITER, bound = m.QUERY_WRITER_MS ?? 2500;
  if (qCases.length && writers.length) {
    const qRows = [];
    for (let k = 0; k < QUERY_SAMPLES; k++) for (const c of qCases) for (const w of writers) {
      ctx.event?.(`sample ${k + 1}: ${c.id} query ${w}`);
      const prompt = m.queryPrompt(c.text, c.exchange ?? {});
      const r = w === 'pcc' ? await pccQuery(ctx, m, prompt) : await appleQuery(ctx, m, prompt);
      qRows.push({ writer: w, id: c.id, ...r });
    }
    metrics.queryCases = qCases.length;
    for (const w of writers) Object.assign(metrics, route1QueryMetrics(qRows.filter((x) => x.writer === w), qCases, queryPrefix(w), bound, m.startsSearch));
    for (const w of writers) { const p = queryPrefix(w); say(ctx, `  query writer ${w}${w === qLive ? ' (live)' : ''}: searches right ${metrics[`${p}Correct`]}/${qCases.length}, adds ${metrics[`${p}MedianMs`]} ms (median), ${metrics[`${p}Unanswered`]} late, failed or unusable (his words as heard), missed ${requestMissedIds(metrics[`${p}MissMask`], qCases).join(' ') || 'none'}`); }
    // C1 (session 6B): must not search, end to end as the host would: the live decision's fresh field, then the writer.
    const nCases = ds.noSearchSamples ?? [];
    if (nCases.length) {
      const nRows = [];
      let freshRead = 0;
      for (const c of nCases) {
        ctx.event?.(`${c.id} must not search`);
        const ex = c.exchange ? m.boundedExchange(String(c.exchange.hisLast ?? ''), String(c.exchange.herLast ?? '')) : null;
        const dr = decided(await senses(ctx, 'appleModel', 'decide', { prompt: m.decisionPrompt(c.text, ex), ...variants.d, temperature: 0 }, { deadlineMs: 15000 }));
        const fresh = dr.ok && dr.values?.needs_fresh_information === true;
        if (fresh) freshRead++;
        for (const w of writers) {
          const prompt = m.queryPrompt(c.text, c.exchange ?? {});
          const r = w === 'pcc' ? await pccQuery(ctx, m, prompt) : await appleQuery(ctx, m, prompt);
          nRows.push({ writer: w, id: c.id, searched: hostSearches(c, r, bound, m.startsSearch, fresh) });
        }
      }
      metrics.noSearchCases = nCases.length;   // how many the decision read as fresh is printed, not counted (64 numbers)
      for (const w of writers) Object.assign(metrics, route1NoSearchMetrics(nRows.filter((x) => x.writer === w), nCases, noSearchPrefix(w)));
      for (const w of writers) say(ctx, `  must not search, writer ${w}${w === qLive ? ' (live)' : ''}: ${metrics[`${noSearchPrefix(w)}Unsearched`]}/${nCases.length} unsearched, searched ${requestMissedIds(metrics[`${noSearchPrefix(w)}MissMask`], nCases).join(' ') || 'none'} (the decision read ${freshRead} of them as needing fresh information)`);
    }
    // The bar (C1): the 25 query cases at least QUERY_FLOOR right and every must-not-search case unsearched.
    const meets = (w) => (metrics[`${queryPrefix(w)}Correct`] ?? -1) >= QUERY_FLOOR && (!nCases.length || metrics[`${noSearchPrefix(w)}Unsearched`] === nCases.length);
    const qw = route1QueryWinner(metrics, writers.filter(meets), qLive);
    say(ctx, qw == null ? `  query writer: neither meets the bar (${QUERY_FLOOR} of ${qCases.length} and every must-not-search case unsearched). The live writer stays; say so in the report.`
      : qw === qLive ? `  query winner: ${qw}, the live writer. Change nothing.` : `  query winner: ${qw}. The one-line change: in src/utils/tai/browser/queryWriter.ts, LIVE_QUERY_WRITER = '${qw}'.`);
  }

  // C1 (session 6B): an explicit ask to search is the decision's needs-fresh field, under each wording of that field.
  const eCases = ds.explicitSamples ?? [], freshWordings = Object.keys(m.NEEDS_FRESH_WORDINGS ?? {}), freshLive = m.LIVE_NEEDS_FRESH;
  if (eCases.length && freshWordings.length) {
    const freshRouting = {};
    for (const fw of freshWordings) {
      const v = freshVariant(m, variants.d, fw), p = freshPrefix(fw), eRows = [], fRows = [];
      for (let k = 0; k < samples; k++) for (const c of eCases) {
        ctx.event?.(`sample ${k + 1}: ${c.id} explicit ${fw}`);
        const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...v, temperature: 0 }, { deadlineMs: 15000 }));
        eRows.push({ id: c.id, ok: r.ok, fresh: r.values?.needs_fresh_information === true });
      }
      if (fw !== freshLive) for (let k = 0; k < samples; k++) for (const c of cases) {
        ctx.event?.(`sample ${k + 1}: ${c.id} routing fresh ${fw}`);
        const r = decided(await senses(ctx, 'appleModel', 'decide', { prompt: c.text, ...v, temperature: 0 }, { deadlineMs: 15000 }));
        fRows.push({ id: c.id, ok: r.ok, intent: r.values?.intent ?? null });
      }
      metrics[`${p}Explicit`] = explicitFreshCount(eRows, eCases);
      // The live wording's routing is the routing part's own count (dCorrect), kept out of the receipt (64 numbers).
      freshRouting[`${p}Routing`] = fw === freshLive ? metrics.dCorrect : (metrics[`${p}Routing`] = routingRight(fRows, cases));
      say(ctx, `  needs-fresh wording ${fw}${fw === freshLive ? ' (live)' : ''}: explicit asks marked fresh ${metrics[`${p}Explicit`]}/${eCases.length}, routing ${freshRouting[`${p}Routing`]}/${cases.length}, missed ${missedBy(eCases, eRows, (c, r) => r.ok && r.fresh === true).map((c) => c.id).join(' ') || 'none'}`);
    }
    metrics.explicitCases = eCases.length;
    const fwin = route1FreshWinner({ ...metrics, ...freshRouting }, freshWordings, freshLive);
    say(ctx, fwin == null ? `  needs-fresh: no wording keeps routing at ${ROUTE1_FLOOR}. Change nothing.`
      : fwin === freshLive ? `  needs-fresh winner: ${fwin}, the live wording.${metrics[`${freshPrefix(fwin)}Explicit`] < eCases.length ? ` Only ${metrics[`${freshPrefix(fwin)}Explicit`]} of ${eCases.length} explicit asks are marked fresh: an explicit "search for X" can go unsearched; say so in the report.` : ' Change nothing.'}`
      : `  needs-fresh winner: ${fwin}. The one-line change: in src/utils/tai/router/intents.ts, LIVE_NEEDS_FRESH = '${fwin}'.`);
  }
  const failed = rows.filter((r) => !r.ok).length;
  /* v6.8.8.6 session 6B: the receipt keeps 64 numbers (receipt.mjs MAX_METRICS) and drops the rest silently. These nine
     are read in the lines printed above instead (each wording's missed ids past case 31, each writer's searched ids among
     the must-not-search cases) or are fixed by the dataset (10 act cases, 7 identity cases), so they leave the numbers. */
  for (const k of Object.keys(metrics)) if (/^req[A-Z]\w*MissHi$/.test(k) || /^noSearch[A-Z]\w*MissMask$/.test(k) || k === 'actCases' || k === 'identityCases') delete metrics[k];
  return { status: failed > rows.length / 4 ? 'fail' : 'pass', code: failed > rows.length / 4 ? 'DECISIONS_FAILED' : 'MEASURED', metrics };
}
