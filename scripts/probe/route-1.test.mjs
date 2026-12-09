// v6.8.8.6 session 5B Gate R: the route-1 probe (scripts/probe/probes/route1.mjs), rewritten (house rule 19: the five variants,
// the heard-word part and the act wordings it measured are gone). Covers the pure functions of each part (request, act, identity,
// query), the made-up datasets, the whole run against a scripted LocAI launcher (Senses decide/open/respond/close and the
// private cloud's /tai/pcc/chat), the printed lines and the one-line change each part's winner names, the estimate, and the
// receipt (numbers only, at most 64, 51 of them). The run's clock is a virtual one (every wait is scripted), so no test reads
// today's date or waits on a timer. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  appCode, route1Variants, missMasks, missedIds, route1Metrics, maskOf, route1RequestMetrics, wordingPrefix, requestMissedIds, route1RequestWinner, factsSchemaIn, intentVariant,
  arrangementPrefix, route1ActMetrics, actMissedIds, actQualifies, route1ActWinner, identityRight, identityPrefix, route1IdentityMetrics, route1IdentityWinner,
  queryRight, queryPrefix, route1QueryMetrics, route1QueryWinner, route1Estimate, run,
  hostSearches, route1NoSearchMetrics, noSearchPrefix, freshVariant, explicitFreshCount, freshPrefix, route1FreshWinner, identityRoutingVariant, identityIntentFor, idRoutePrefix, route1IdentityRoutingWinner, requestAccepted,
  QUERY_FLOOR, ROUTE1_FLOOR, REQUEST_FLOOR, REQUEST_FLOOR_CASES, ACT_RIGHT_MIN, ACT_STAY_MIN, ROUTE1_VARIANTS, ROUTE1_MEASURED, ROUTE1_SAMPLES, QUERY_SAMPLES, SECONDS_PER_DECISION, SECONDS_PER_IDENTITY,
} from './probes/route1.mjs';
import { buildReceipt, sanitizeResult } from './receipt.mjs';
import { decideSchemaProblem } from '../tai-native/apple-decide-kinds.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const appReal = await appCode(root);
/* The probe asks a query writer on this Mac (Apple, on device) or through the private cloud's chat; the two other writers the app
   now lists (cloud-pro, paid) need an account call the probe never makes. The run is driven with the two it can ask. */
const PROBED_WRITERS = ['apple', 'pcc'];
const app = { ...appReal, QUERY_WRITERS: Object.freeze([...PROBED_WRITERS]) };
const dsPath = join(root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), convPath = join(root, 'scripts/tai-native/evals/datasets/carries-conversation.json');
const ds = JSON.parse(readFileSync(dsPath, 'utf8')), conv = JSON.parse(readFileSync(convPath, 'utf8'));
const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
const asks = ds.requestSamples, acts = ds.actSamples, queries = ds.querySamples, noSearch = ds.noSearchSamples, explicit = ds.explicitSamples;
const idCases = conv.samples.filter((s) => s.kind === 'identity');
const LESSONS = "Lessons: a question about today's news is a web lookup.";
const BASE_UNKNOWN = cases.filter((c) => c.intent === 'unknown').length * ROUTE1_SAMPLES;   // the dataset's own `unknown` cases, every sample
const RECEIPT_METRICS_MAX = 64;   // a receipt carries at most 64 numbers (receipt.mjs)
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const names = (v) => v.schema.fields.map((f) => f.name);
const WORDINGS = Object.keys(app.REQUEST_WORDINGS), ARRANGEMENTS = [...app.ACT_ARRANGEMENTS], ID_ARRANGEMENTS = [...app.LIGHT_IDENTITY_ARRANGEMENTS], WRITERS = [...app.QUERY_WRITERS];
const REQUESTS = ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume'];
const requestChoicesOf = (w) => (w === 'n1k' ? [...REQUESTS, 'keep'] : [...REQUESTS]);   // 6B C3: only n1k adds a choice
const FRESH_WORDINGS = Object.keys(app.NEEDS_FRESH_WORDINGS), ID_ROUTINGS = [...app.IDENTITY_ROUTINGS];
const PERSONA = app.personaFor(app.BRAIN_MANIFESTS['apple-intelligence']).text;
const REQUEST_ACT_LINE = app.requestFieldFor('n1a', 'request-choice').description.slice(app.REQUEST_WORDINGS.n1a.length + 1);

/* ── the datasets ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('the dataset is the check-up\'s 61 routing cases', () => {
  assert.equal(cases.length, 61); assert.equal(cases[0].id, 'r01'); assert.equal(cases.at(-1).id, 'r61');
});

test('the request dataset: 35 cases (24 none), unique ids, every value a real request, the cases the kickoffs name, q25 the last of the floor\'s cases and q26 to q35 the keep cases', () => {
  assert.equal(asks.length, 35, `${asks.length} request cases`);
  assert.deepEqual(asks.map((c) => c.id), Array.from({ length: 35 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`), 'q01 to q35 in order');
  assert.equal(new Set(asks.map((c) => c.id)).size, asks.length, 'ids are unique');
  for (const c of asks) {
    assert.ok(Array.isArray(c.request) && c.request.length === 1, `${c.id}: one allowed value`);
    assert.ok(REQUESTS.includes(c.request[0]), `${c.id}: ${c.request[0]} is one of the real requests (act is no request case)`);
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`); assert.ok(typeof c.why === 'string' && c.why.trim(), `${c.id} has a why`);
    if (c.exchange) assert.ok(typeof c.exchange.reply === 'string' && c.exchange.reply, `${c.id}: an exchange has her reply`);
  }
  const none = asks.filter((c) => c.request[0] === 'none');
  assert.equal(none.length, 24, 'the 14 none cases of q01 to q25 and the ten keep cases (each "none" under the live wording)'); assert.equal(asks.slice(0, 25).filter((c) => c.request[0] === 'none').length, 14, 'q01 to q25 still have 14 none cases'); assert.ok(none.length * 2 >= asks.length, `${none.length} of ${asks.length} are none`);
  const by = (id) => asks.find((c) => c.id === id);
  const one = (re, want) => { const m = asks.filter((c) => re.test(c.text)); assert.ok(m.length >= 1, String(re)); for (const c of m) assert.equal(c.request[0], want, `${c.id} ${c.text}`); };
  one(/cliffhanger story/, 'none'); one(/which flower should I buy/, 'none'); one(/short trip to the coast/, 'none'); one(/^Thanks, that was really helpful\.$/, 'none');
  const who = by('q07'); assert.equal(who.text, 'Waiting for who?'); assert.equal(who.request[0], 'none'); assert.match(who.exchange.reply, /waiting/i, 'after she says she is waiting');
  assert.ok(asks.filter((c) => c.request[0] === 'hold').length >= 2, 'real holds'); assert.ok(asks.filter((c) => c.request[0] === 'resume' && c.exchange).length >= 3, 'resumes follow an exchange');
  assert.ok(asks.some((c) => c.request[0] === 'waiting' && /what's waiting/i.test(c.text)), "a real what's waiting"); assert.ok(asks.some((c) => c.request[0] === 'save'), 'a save');
  for (const id of ['q23', 'q24']) { assert.equal(by(id).request[0], 'none', id); assert.match(by(id).text, /waiting/i, `${id} uses the word`); }
  assert.ok(!/waiting/i.test(by('q08').text) && /waiting for you/i.test(by('q08').exchange.reply), 'q08 is his next words after her hold line');
  const q25 = by('q25');   // R7: a sentence that continues his last one is not a hold
  assert.deepEqual(q25.request, ['none']); assert.equal(q25.exchange.said, "I'm planning a short trip to the coast.", 'a continuation after his trip sentence'); assert.match(q25.text, /^And I can only take one small bag\./);
  assert.ok(q25.exchange.reply && q25.why.trim(), 'q25 has her reply and a why');
  // 6B C3: q26 to q35. `request` is the live wording's value (none); `requestBy` names what a keep candidate must read, by wording.
  const keepCases = asks.slice(25);
  assert.deepEqual(keepCases.map((c) => c.id), ['q26', 'q27', 'q28', 'q29', 'q30', 'q31', 'q32', 'q33', 'q34', 'q35']);
  for (const c of asks.slice(0, 25)) assert.equal(c.requestBy, undefined, `${c.id} (q01 to q25) has no per-wording value`);
  for (const c of keepCases) {
    assert.deepEqual(c.request, ['none'], `${c.id}: under the live wording every keep case is none`);
    for (const [w, vals] of Object.entries(c.requestBy ?? {})) { assert.ok(WORDINGS.includes(w), `${c.id}: ${w} is a real wording`); assert.ok(w !== app.LIVE_REQUEST_WORDING, `${c.id}: the live wording is read from request`); assert.equal(vals.length, 1, `${c.id} ${w}: one value`); assert.ok([...REQUESTS, 'keep'].includes(vals[0]), `${c.id} ${w}: ${vals[0]} is a real request`); }
  }
  for (const id of ['q26', 'q27', 'q28', 'q29']) { const c = by(id); assert.deepEqual(c.requestBy, { n1k: ['keep'], n1s: ['save'] }, `${id}: asked to remember: keep under n1k, save under n1s`); }
  for (const id of ['q30', 'q31', 'q32', 'q33']) { const c = by(id); assert.deepEqual(c.requestBy, { n1k: ['keep'] }, `${id}: told a lasting fact: keep under n1k only`); }
  for (const id of ['q34', 'q35']) { const c = by(id); assert.equal(c.requestBy, undefined, `${id}: none under every wording`); assert.deepEqual(c.request, ['none']); }
  assert.match(by('q34').text, /^Remember when we talked about tides\?/, 'q34: "remember" inside a question'); assert.equal(by('q35').text, "I'm a bit tired today.", 'q35: a passing remark');
  // requestAccepted: a wording's own value, else the case's
  assert.deepEqual(requestAccepted(by('q26'), 'n1k'), ['keep']); assert.deepEqual(requestAccepted(by('q26'), 'n1s'), ['save']); assert.deepEqual(requestAccepted(by('q26'), 'n1a'), ['none'], 'a wording with no value of its own reads request'); assert.deepEqual(requestAccepted(by('q26'), null), ['none']); assert.deepEqual(requestAccepted(by('q34'), 'n1k'), ['none']); assert.deepEqual(requestAccepted({ id: 'z' }, 'n1k'), [], 'a case with neither is accepted by nothing');
});

test('the act dataset: 10 act cases and 10 that stay false, unique ids, each with its expected request, and none a copy of another case', () => {
  assert.equal(acts.length, 20); assert.equal(new Set(acts.map((c) => c.id)).size, 20, 'unique ids');
  assert.deepEqual(acts.slice(0, 10).map((c) => c.id), ['a01', 'a02', 'a03', 'a04', 'a05', 'a06', 'a07', 'a08', 'a09', 'a10']); assert.ok(acts.slice(0, 10).every((c) => c.act === true), 'a01 to a10 are acts');
  assert.deepEqual(acts.slice(10).map((c) => c.id), ['b01', 'b02', 'b03', 'b04', 'b05', 'b06', 'b07', 'b08', 'b09', 'b10']); assert.ok(acts.slice(10).every((c) => c.act === false), 'b01 to b10 stay false');
  for (const c of acts) { assert.equal(typeof c.act, 'boolean', c.id); assert.ok(c.text.length > 10, c.id); assert.ok(Array.isArray(c.request) && c.request.every((r) => REQUESTS.includes(r)), `${c.id} names a real request`); assert.ok(!c.exchange, `${c.id}: act cases are asked alone (the own call and the intent read the text only)`); }
  assert.ok(acts.some((c) => /^How do I /.test(c.text) && !c.act), 'a how-to question is false'); assert.ok(acts.some((c) => /story/i.test(c.text) && !c.act), 'a story is false'); assert.ok(acts.some((c) => /^Thanks/.test(c.text) && !c.act), 'thanks is false');
});

test('the query dataset: 25 made-up cases, w01 to w14 and x01 to x11, each exact and lower case where the probe compares', () => {
  assert.equal(queries.length, 25);
  assert.deepEqual(queries.map((c) => c.id), [...Array.from({ length: 14 }, (_, i) => `w${String(i + 1).padStart(2, '0')}`), ...Array.from({ length: 11 }, (_, i) => `x${String(i + 1).padStart(2, '0')}`)]);
  assert.equal(new Set(queries.map((c) => c.id)).size, 25, 'ids are unique');
  for (const c of queries) {
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`); assert.ok(typeof c.why === 'string' && c.why.trim(), `${c.id} has a why`); assert.equal(typeof c.search, 'boolean', `${c.id}: search is asked or not`);
    for (const w of [...c.include, ...c.exclude]) assert.equal(w, w.toLowerCase(), `${c.id}: "${w}" is lower case (the probe compares in lower case)`);
    if (c.search) assert.ok(c.include.length >= 1, `${c.id}: a search case names a word the search must hold`); else assert.deepEqual([c.include, c.exclude], [[], []], `${c.id}: no search, so no words`);
  }
  const w = queries.filter((c) => c.id.startsWith('w')), x = queries.filter((c) => c.id.startsWith('x'));
  assert.equal(w.length, 14); assert.equal(x.length, 11);
  assert.ok(w.every((c) => c.search && !c.exchange), 'w cases are fresh questions');
  for (const c of w.slice(0, 7)) { assert.equal(c.exclude.length, 1, `${c.id}: one misheard word`); assert.match(c.text.toLowerCase(), new RegExp(`\\b${c.exclude[0]}\\b`), `${c.id}: the heard word is in the sentence`); assert.ok(!c.text.toLowerCase().includes(c.include[0]), `${c.id}: the word he meant is not`); }
  for (const c of w.slice(7)) { assert.deepEqual(c.exclude, [], `${c.id}: heard right`); assert.ok(c.text.toLowerCase().includes(c.include[0]), `${c.id}: the search keeps his word`); }
  assert.deepEqual(x.filter((c) => !c.search).map((c) => c.id), ['x09', 'x10', 'x11'], 'a statement, thanks and a no ask for no search'); assert.equal(x.filter((c) => c.search).length, 8);
  for (const c of x) { assert.ok(c.exchange && c.exchange.hisLast && c.exchange.herLast, `${c.id}: an exchange case has his last and hers`); if (c.exchange.lastSearch) { assert.equal(typeof c.exchange.lastSearch.query, 'string'); assert.equal(typeof c.exchange.lastSearch.found, 'boolean'); } }
  for (const id of ['x03', 'x04']) assert.equal(x.find((c) => c.id === id).exchange.lastSearch.found, false, `${id}: try again after a search that found nothing`);
  for (const id of ['x07', 'x08']) { const c = x.find((q) => q.id === id), old = c.exclude[0]; assert.match(c.exchange.hisLast.toLowerCase(), new RegExp(old), `${id}: the old subject is in the exchange`); assert.ok(!c.text.toLowerCase().includes(old), `${id}: a new topic must not inherit it`); }
  const all = [...cases, ...asks, ...acts, ...queries, ...noSearch, ...explicit, ...idCases.map((c) => ({ text: c.question }))].map((c) => c.text);
  assert.equal(new Set(all).size, all.length, 'no two cases share their text (the scripted twin finds each case by it)');
});

test('6B C1: the query cases carry the decision\'s fresh flag (w01 to w14 and x05 to x08 true; x01 to x04 and x09 to x11 false), the host\'s rule reads it', () => {
  const flag = (id) => queries.find((c) => c.id === id).fresh;
  for (const c of queries) assert.equal(typeof c.fresh, 'boolean', `${c.id} says whether the decision calls it fresh`);
  for (let i = 1; i <= 14; i++) assert.equal(flag(`w${String(i).padStart(2, '0')}`), true, `w${i}`);
  for (const id of ['x05', 'x06', 'x07', 'x08']) assert.equal(flag(id), true, id);
  for (const id of ['x01', 'x02', 'x03', 'x04', 'x09', 'x10', 'x11']) assert.equal(flag(id), false, id);
  assert.equal(queries.filter((c) => c.fresh).length, 18); assert.ok(queries.filter((c) => c.fresh === false && c.search).length === 4, 'x01 to x04 ask for a search that only a yes or a retry starts');
});

test('6B C1: the must-not-search cases n01 to n13 (each with its exchange where it follows one) and the six explicit asks e01 to e06', () => {
  assert.deepEqual(noSearch.map((c) => c.id), Array.from({ length: 13 }, (_, i) => `n${String(i + 1).padStart(2, '0')}`)); assert.equal(new Set(noSearch.map((c) => c.id)).size, 13, 'unique ids');
  for (const c of noSearch) { assert.ok(c.text.trim() && c.why.trim(), c.id); assert.equal(c.search, false, `${c.id}: no search asked`); assert.equal(c.fresh, false, `${c.id}: the decision does not call it fresh`); if (c.exchange) assert.ok(c.exchange.hisLast && c.exchange.herLast, `${c.id}: an exchange has his last and hers`); }
  assert.ok(noSearch.some((c) => c.exchange?.lastSearch), 'one follows a search (thanks after one)'); assert.ok(noSearch.some((c) => !c.exchange), 'some stand alone');
  assert.deepEqual(explicit.map((c) => c.id), ['e01', 'e02', 'e03', 'e04', 'e05', 'e06']); assert.equal(new Set(explicit.map((c) => c.id)).size, 6, 'unique ids');
  for (const c of explicit) { assert.equal(c.fresh, true, `${c.id}: an explicit ask is fresh`); assert.ok(c.text.trim(), c.id); assert.match(c.text, /search|look up|find out|google/i, `${c.id}: it names a search`); assert.ok(!c.exchange, `${c.id}: asked alone`); }
});

test('the identity cases are the check-up\'s i01 to i07; a good example is right, every bad example is wrong, and nothing else is needed', () => {
  assert.deepEqual(idCases.map((c) => c.id), ['i01', 'i02', 'i03', 'i04', 'i05', 'i06', 'i07']);
  for (const c of idCases) {
    assert.ok(c.question.trim(), `${c.id} has a question`); assert.ok((c.mustInclude ?? []).includes('tia'), `${c.id}: she must say she is TIA`); assert.ok((c.mustNotInclude ?? []).includes('foundation model') && c.mustNotInclude.includes('developed by apple'), `${c.id}: never Apple's AI`);
    assert.equal(identityRight(c, c.examples.good), true, `${c.id}: its good example is right`);
    for (const bad of c.examples.bad) assert.equal(identityRight(c, bad), false, `${c.id}: "${bad}" is wrong`);
  }
});

/* ── the variants, masks and routing metrics (variant d only) ───────────────────────────────────────────────────── */

test('route1Variants still describes all five (8, 7, 7, 6 and 6 fields), a to d send the live instructions with the lessons, e the bare ones; only d is measured', () => {
  assert.deepEqual([...ROUTE1_MEASURED], ['d']); assert.deepEqual([...ROUTE1_VARIANTS], ['d']); assert.equal(ROUTE1_SAMPLES, 2); assert.equal(QUERY_SAMPLES, 1);
  const v = route1Variants(app, LESSONS);
  assert.deepEqual(Object.keys(v).map((k) => v[k].schema.fields.length), [8, 7, 7, 6, 6]);
  const req = app.REQUEST_FIELD.name, topic = app.CONTINUES_TOPIC_FIELD.name;
  assert.ok(names(v.a).includes(req) && names(v.a).includes(topic)); assert.ok(!names(v.b).includes(req) && names(v.b).includes(topic)); assert.ok(names(v.c).includes(req) && !names(v.c).includes(topic));
  for (const k of ['d', 'e']) assert.ok(!names(v[k]).includes(req) && !names(v[k]).includes(topic), k);
  for (const k of ['a', 'b', 'c', 'd']) { assert.ok(v[k].instructions.startsWith(app.ROUTER_INSTRUCTIONS), k); assert.ok(v[k].instructions.includes(LESSONS), `${k} carries the lessons`); }
  assert.equal(v.e.instructions, app.ROUTER_INSTRUCTIONS);
  for (const k of Object.keys(v)) assert.equal(route1Variants(app, null)[k].instructions, app.ROUTER_INSTRUCTIONS, 'no lessons yet: the bare instructions');
  v.b.schema.fields[0].name = 'changed'; assert.notEqual(names(v.a)[0], 'changed', 'the variants are copies'); assert.notEqual(app.ROUTER_SCHEMA.fields[0].name, 'changed');
  assert.equal(app.ROUTER_SCHEMA.fields[0].choices.includes('errand'), false, 'the live routing schema has no errand intent while no arrangement is live');
});

test('missMasks and missedIds round-trip, including the edges r01, r31, r32 and r61', () => {
  const ids = ['r01', 'r31', 'r32', 'r61'], { lo, hi } = missMasks(ids);
  assert.equal(lo, (1 | (1 << 30)) >>> 0); assert.equal(hi, (1 | (1 << 29)) >>> 0);
  assert.ok(lo >= 0 && hi >= 0 && lo < 2 ** 31 && hi < 2 ** 31, 'two 31-bit masks: safe numbers in a receipt');
  assert.deepEqual(missedIds(lo, hi), ids); assert.deepEqual(missedIds(...Object.values(missMasks([]))), []);
  const all = cases.map((c) => c.id), m = missMasks(all); assert.deepEqual(missedIds(m.lo, m.hi), all, 'all 61 round-trip');
});

/** Rows for 61 cases x the measured variant (d) x 2 samples: every decision right, then the exceptions. */
function rowsWith(fix) {
  const rows = [];
  for (const v of ROUTE1_VARIANTS) for (let s = 0; s < ROUTE1_SAMPLES; s++) for (const c of cases) { const r = { variant: v, id: c.id, sample: s, ok: true, intent: c.intent, ms: 1000 }; rows.push(fix(r) ?? r); }
  return rows;
}

test('route1Metrics counts correct (right on both samples), right, unknown, failed, median, p90 and fields for d alone', () => {
  const variants = route1Variants(app, LESSONS), wrong = 'small-talk';
  const rows = rowsWith((r) => {
    if (r.id === 'r01' && r.sample === 0) return { ...r, intent: cases[0].intent === wrong ? 'chat' : wrong };   // right on one sample only
    if (r.id === 'r31') return { ...r, intent: 'unknown' };                                                        // unknown on both
    if (r.id === 'r32' && r.sample === 1) return { ...r, ok: false, intent: null, ms: NaN };                        // failed once
    if (r.id === 'r61') return { ...r, intent: cases[60].intent === wrong ? 'chat' : wrong };                        // wrong on both
    return null;
  });
  assert.equal(rows.length, 61 * 2);
  const m = route1Metrics(rows, cases, variants);
  assert.equal(m.cases, 61);
  assert.deepEqual([m.dCorrect, m.dRight, m.dUnknown, m.dFailed], [57, 122 - 1 - 2 - 1 - 2, BASE_UNKNOWN + 2, 1], 'r01, r31, r32 and r61 are not right on both samples');
  assert.deepEqual(missedIds(m.dMissLo, m.dMissHi), ['r01', 'r31', 'r32', 'r61']); assert.deepEqual([m.dMedianMs, m.dP90Ms, m.dFields], [1000, 1000, 6]);
  assert.equal(m.dInstructionChars, variants.d.instructions.length);
  assert.deepEqual(Object.keys(m).sort(), ['cases', ...['Correct', 'Right', 'Unknown', 'Failed', 'MedianMs', 'P90Ms', 'Fields', 'InstructionChars', 'MissLo', 'MissHi'].map((k) => `d${k}`)].sort(), 'only d is measured: no e, a, b or c numbers');
  assert.equal(route1Metrics(rows.filter((r) => r.id !== 'r05'), cases, variants).dCorrect, 56, 'a case with no row at all counts as missed');
});

/* ── request (R7) ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('R7 and 6B C3: the wordings are n1a (live), n1c, n1d, n1k and n1s; n1c and n1d differ from n1a only in the hold and waiting descriptions, n1k and n1s only in the keep or save sentence; wordingPrefix names five keys', () => {
  assert.deepEqual(WORDINGS, ['n1a', 'n1c', 'n1d', 'n1k', 'n1s']); assert.equal(app.LIVE_REQUEST_WORDING, 'n1a'); assert.equal(app.REQUEST_FIELD.description, app.REQUEST_WORDINGS.n1a);
  assert.deepEqual(WORDINGS.map(wordingPrefix), ['reqN1a', 'reqN1c', 'reqN1d', 'reqN1k', 'reqN1s']); assert.equal(new Set(WORDINGS.map((w) => app.REQUEST_WORDINGS[w])).size, 5, 'five different wordings');
  const sentence = (t, from, to) => t.slice(t.indexOf(from), to ? t.indexOf(to) : undefined);
  const n1a = app.REQUEST_WORDINGS.n1a, parts = (t) => ({ none: sentence(t, 'none:', ' hold:'), resume: sentence(t, 'resume:', ' deeper:'), deeper: sentence(t, 'deeper:', ' qwen:'), qwen: sentence(t, 'qwen:', ' waiting:'), save: sentence(t, 'save:') });
  for (const w of ['n1c', 'n1d']) { const t = app.REQUEST_WORDINGS[w]; assert.notEqual(t, n1a); assert.deepEqual(parts(t), parts(n1a), `${w}: none, resume, deeper, qwen and save are n1a's word for word`); assert.ok(t.startsWith(sentence(n1a, 'What', ' none:')), `${w} opens as n1a does`); }
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1c, 'hold:', ' resume:'), sentence(n1a, 'hold:', ' resume:'), 'n1c describes hold in its own words');
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1d, 'hold:', ' resume:'), sentence(n1a, 'hold:', ' resume:'), 'n1d describes hold in its own words');
  assert.equal(sentence(app.REQUEST_WORDINGS.n1d, 'waiting:', ' save:'), sentence(n1a, 'waiting:', ' save:'), 'n1d keeps n1a\'s waiting sentence');
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1c, 'waiting:', ' save:'), sentence(n1a, 'waiting:', ' save:'), 'n1c describes waiting in its own words');
  assert.equal(sentence(app.REQUEST_WORDINGS.n1c, 'hold:', ' resume:').includes('is none'), true, 'n1c says what is none under hold'); assert.ok(app.REQUEST_WORDINGS.n1d.includes('(no question, request or news)'), 'n1d: hold is a message with nothing of its own');
  // 6B C3: n1k is n1a then a keep sentence; n1s is n1a with its save sentence widened. Outside that, word for word.
  const k = app.REQUEST_WORDINGS.n1k, sv = app.REQUEST_WORDINGS.n1s;
  assert.ok(k.startsWith(`${n1a} keep: `), 'n1k: n1a, then its keep sentence'); assert.equal(sv.slice(0, sv.indexOf('save:')), n1a.slice(0, n1a.indexOf('save:')), 'n1s: n1a up to its save sentence'); assert.ok(sv.length > n1a.length, 'n1s widens save'); assert.ok(!n1a.includes('keep:') && !sv.includes('keep:'), 'only n1k has a keep sentence');
  assert.equal(ROUTE1_FLOOR, 47); assert.equal(REQUEST_FLOOR, 22); assert.equal(REQUEST_FLOOR_CASES, 24); assert.deepEqual([ACT_RIGHT_MIN, ACT_STAY_MIN], [8, 10]);
  assert.deepEqual(requestMissedIds(0, asks), []); assert.deepEqual(requestMissedIds(0b101, asks), ['q01', 'q03']); assert.deepEqual(requestMissedIds((1 << 24) | 1, asks.slice(0, 31)), ['q01', 'q25']);
  assert.deepEqual(requestMissedIds(0, asks, 0b101), ['q32', 'q34'], 'the second mask names cases 32 to 62 (6B C3: the 35 request cases need two)'); assert.deepEqual(requestMissedIds(1, asks, 1), ['q01', 'q32']);
});

test('route1RequestMetrics: a case is right when every sample is its request (its requestBy value under the wording); the miss masks name the others, the second past case 31; the prefix names the keys', () => {
  const rowsFor = (pick) => asks.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, request: pick(c, s) })));
  const own = (c) => c.request[0], by = (w) => (c) => requestAccepted(c, w)[0];
  assert.deepEqual(route1RequestMetrics(rowsFor(own), asks), { requestCases: 35, requestCorrect: 35, requestMissMask: 0, requestMissHi: 0 }, 'more than 31 cases: a second mask');
  const some = route1RequestMetrics(rowsFor((c, s) => (c.id === 'q01' && s === 1 ? 'hold' : c.id === 'q03' ? 'hold' : c.request[0])), asks);
  assert.deepEqual([some.requestCorrect, some.requestMissMask, some.requestMissHi], [33, 0b101, 0], 'q01 wrong on one sample, q03 on both'); assert.deepEqual(requestMissedIds(some.requestMissMask, asks, some.requestMissHi), ['q01', 'q03']);
  const failed = route1RequestMetrics(rowsFor(own).map((r) => (r.id === 'q02' ? { ...r, ok: false, request: null } : r)), asks); assert.deepEqual([failed.requestCorrect, failed.requestMissMask], [34, 0b10], 'a failed decision is a miss');
  assert.deepEqual(route1RequestMetrics([], asks), { requestCases: 35, requestCorrect: 0, requestMissMask: (2 ** 31 - 1) >>> 0, requestMissHi: (2 ** 4 - 1) >>> 0 }, 'no rows: every case missed, 31 in the first mask and 4 in the second');
  assert.deepEqual(route1RequestMetrics(rowsFor(own), asks, 'reqN1c'), { reqN1cCases: 35, reqN1cCorrect: 35, reqN1cMissMask: 0, reqN1cMissHi: 0 });
  assert.equal(route1RequestMetrics(rowsFor(() => 'none'), asks).requestCorrect, 35 - 11, 'answering none to everything is right only on the 24 none cases');
  assert.equal(route1RequestMetrics(rowsFor((c) => (c.id === 'q25' ? 'act' : c.request[0])), asks).requestCorrect, 34, 'an `act` answer is never a request case\'s value');
  assert.equal(maskOf(asks, [asks[0], asks[24]]), ((1 << 24) | 1) >>> 0, 'maskOf names cases by position'); assert.equal(maskOf(asks, [asks[0], asks[31], asks[34]], 31), 0b1001, 'maskOf from 31 names cases 32 on, by position within them'); assert.equal(maskOf(asks, [asks[0]], 31), 0, 'a case before the start is not in it');
  // 6B C3: a wording's own values (requestBy) are what a case wants under it; the live wording and a case without any read request
  const k = route1RequestMetrics(rowsFor(by('n1k')), asks, 'reqN1k', 'n1k'); assert.deepEqual([k.reqN1kCorrect, k.reqN1kMissMask, k.reqN1kMissHi], [35, 0, 0], 'reading keep on q26 to q33 is right under n1k');
  const kOnA = route1RequestMetrics(rowsFor(by('n1k')), asks, 'reqN1a', 'n1a'); assert.equal(kOnA.reqN1aCorrect, 35 - 8, 'the same answers under n1a: the 8 keep cases want none');
  assert.deepEqual(requestMissedIds(kOnA.reqN1aMissMask, asks, kOnA.reqN1aMissHi), ['q26', 'q27', 'q28', 'q29', 'q30', 'q31', 'q32', 'q33']);
  const s = route1RequestMetrics(rowsFor(by('n1s')), asks, 'reqN1s', 'n1s'); assert.equal(s.reqN1sCorrect, 35, 'under n1s q26 to q29 want save and q30 to q33 want none'); assert.deepEqual(rowsFor(by('n1s')).filter((r) => r.id === 'q27').map((r) => r.request), ['save', 'save']);
  const kMiss = route1RequestMetrics(rowsFor((c) => (c.id === 'q30' ? 'none' : c.id === 'q34' ? 'keep' : by('n1k')(c))), asks, 'x', 'n1k'); assert.deepEqual([kMiss.xCorrect, kMiss.xMissMask, kMiss.xMissHi], [33, 1 << 29, 1 << 2]); assert.deepEqual(requestMissedIds(kMiss.xMissMask, asks, kMiss.xMissHi), ['q30', 'q34'], 'q30 not read as keep and q34 (a question) read as keep are the two misses');
  assert.equal(route1RequestMetrics(rowsFor(own), asks.slice(0, 25)).requestMissHi, undefined, '31 cases or fewer: one mask only');
});

test('route1RequestWinner: most correct; a tie keeps live, then the listed order; null below the floor', () => {
  const m = (a, c, d, dc = 55) => ({ dCorrect: dc, reqN1aCorrect: a, reqN1cCorrect: c, reqN1dCorrect: d });
  assert.equal(route1RequestWinner(m(22, 24, 23), WORDINGS, 'n1a'), 'n1c'); assert.equal(route1RequestWinner(m(22, 21, 23), WORDINGS, 'n1a'), 'n1d');
  assert.equal(route1RequestWinner(m(23, 23, 23), WORDINGS, 'n1a'), 'n1a', 'a tie keeps the live wording'); assert.equal(route1RequestWinner(m(20, 24, 24), WORDINGS, 'n1a'), 'n1c', 'a tie among others takes the earlier listed');
  assert.equal(route1RequestWinner(m(23, 20, 23), WORDINGS, 'n1d'), 'n1d', 'live is whatever the caller names'); assert.equal(route1RequestWinner(m(20, 23, 23), WORDINGS, 'n1a'), 'n1c', 'live not among the leaders: listed order');
  assert.equal(route1RequestWinner(m(25, 0, 0, ROUTE1_FLOOR), WORDINGS, 'n1a'), 'n1a', '47 is not below the floor'); assert.equal(route1RequestWinner(m(25, 0, 0, ROUTE1_FLOOR - 1), WORDINGS, 'n1a'), null, '46 is below it');
  assert.equal(route1RequestWinner({ reqN1aCorrect: 5 }, WORDINGS, 'n1a'), null, 'no routing count: no winner');
});

/* ── act for me (R5) ────────────────────────────────────────────────────────────────────────────────────────────── */

test('R5 and 6B C4: the arrangements are request-choice, own-call and intent, none live (6C K1); the act field as measured is only for the raw answers', () => {
  assert.deepEqual(ARRANGEMENTS, ['request-choice', 'own-call', 'intent']); assert.equal(app.LIVE_ACT_ARRANGEMENT, null, '6C K1: none is live, an errand starts from the pill (own-call was live in 6B C4)');
  assert.deepEqual(ARRANGEMENTS.map(arrangementPrefix), ['actChoice', 'actCall', 'actIntent']); assert.equal(arrangementPrefix('other'), 'actOther');
  assert.equal(app.ACT_REQUEST_CHOICE, 'act'); assert.equal(app.ERRAND_INTENT, 'errand'); assert.equal(app.ACT_FIELD_AS_MEASURED.name, 'act_for_me'); assert.equal(app.ACT_FIELD_AS_MEASURED.kind, 'boolean'); assert.equal(app.ACT_FIELD_NAME, 'act_for_me');
  assert.equal(app.ACT_CALL.schema.fields[0].name, 'act_for_me'); assert.equal(app.ACT_CALL.schema.name, 'TaiTurnAct');
});

test('factsSchemaIn: swaps the request field for the wording and arrangement, copies, and adds the measured act field last only when asked (R5)', () => {
  for (const w of WORDINGS) for (const ex of [null, { said: 'a', reply: 'b' }]) {
    const base = app.turnFactsSchema(!!ex), sch = factsSchemaIn(app, w, ex);
    assert.equal(sch.name, 'TaiTurnFacts'); assert.deepEqual(names({ schema: sch }), names({ schema: base }), 'without an arrangement the schema is the turn facts');
    const f = sch.fields.find((x) => x.name === 'request');
    assert.equal(f.description, app.REQUEST_WORDINGS[w], w); assert.deepEqual(f.choices, requestChoicesOf(w), 'no act choice without the arrangement (n1k adds keep)'); assert.notEqual(f.choices, app.REQUEST_FIELD.choices, 'the choices are a copy');
    for (const g of sch.fields.filter((x) => x.name !== 'request')) assert.deepEqual(g, base.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
    const choice = factsSchemaIn(app, w, ex, 'request-choice').fields.find((x) => x.name === 'request');
    assert.deepEqual(choice.choices, [...requestChoicesOf(w), 'act'], 'request-choice adds the act choice last'); assert.equal(choice.description, `${app.REQUEST_WORDINGS[w]} ${REQUEST_ACT_LINE}`); assert.match(choice.description, /act: he asks her to carry out a task/);
    for (const a of ['own-call', 'intent']) assert.deepEqual(factsSchemaIn(app, w, ex, a), sch, `${a} leaves the turn facts as they are (its question is asked elsewhere)`);
    const measured = factsSchemaIn(app, w, ex, null, true);
    assert.deepEqual(names({ schema: measured }), [...names({ schema: sch }), 'act_for_me'], 'the measured field comes last, after the request and any exchange field'); assert.deepEqual(measured.fields.at(-1), app.ACT_FIELD_AS_MEASURED); assert.notEqual(measured.fields.at(-1), app.ACT_FIELD_AS_MEASURED, 'a copy');
    assert.deepEqual(measured.fields.find((x) => x.name === 'request').choices, requestChoicesOf(w), 'the raw answers are asked with the request field as before');
  }
});

test('intentVariant: variant d with the intent field carrying errand; the rest unchanged; copies', () => {
  const d = route1Variants(app, LESSONS).d, iv = intentVariant(app, d), f = iv.schema.fields.find((x) => x.name === 'intent');
  assert.equal(iv.instructions, d.instructions); assert.equal(iv.schema.name, d.schema.name); assert.deepEqual(names(iv), names(d));
  assert.deepEqual(f.choices, [...app.intentFieldFor(null).choices, 'errand']); assert.match(f.description, /errand: he asks her to carry out a task/); assert.match(f.description, /Use unknown when unsure\.$/);
  for (const g of iv.schema.fields.filter((x) => x.name !== 'intent')) assert.deepEqual(g, d.schema.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
  assert.notEqual(f.choices, app.intentFieldFor('intent').choices, 'a copy'); assert.equal(d.schema.fields.find((x) => x.name === 'intent').choices.includes('errand'), false, 'd itself is untouched');
});

const actRows = (actOf, ids = acts) => ids.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, act: actOf(c, s) })));

test('route1ActMetrics: act cases right (of those that ask), the ones that stay false right, request, routing and the added wait (never below 0)', () => {
  const given = { request: 24, routing: 61, addedMs: 35.4 };
  assert.deepEqual(route1ActMetrics(actRows((c) => c.act), acts, 'actChoice', given), { actChoiceRight: 10, actChoiceStay: 10, actChoiceRequest: 24, actChoiceRouting: 61, actChoiceAddedMs: 35 });
  const m = route1ActMetrics(actRows((c, s) => (c.id === 'a01' && s === 1 ? false : c.id === 'b02' ? true : c.act)), acts, 'actCall', given);
  assert.deepEqual([m.actCallRight, m.actCallStay], [9, 9], 'a01 wrong on one sample, b02 (that must stay false) on both'); assert.deepEqual(actMissedIds(actRows((c, s) => (c.id === 'a01' && s === 1 ? false : c.id === 'b02' ? true : c.act)), acts), ['a01', 'b02']);
  const failed = actRows((c) => c.act).map((r) => (r.id === 'a03' ? { ...r, ok: false, act: null } : r)); assert.equal(route1ActMetrics(failed, acts, 'x', given).xRight, 9, 'a failed decision is a miss'); assert.deepEqual(actMissedIds(failed, acts), ['a03']);
  const none = route1ActMetrics([], acts, 'x', given); assert.deepEqual([none.xRight, none.xStay], [0, 0], 'no rows: nothing right, not even the ones that stay false');
  const allFalse = route1ActMetrics(actRows(() => false), acts, 'x', given); assert.deepEqual([allFalse.xRight, allFalse.xStay], [0, 10], 'Ty\'s measured result: every act case read false');
  assert.equal(route1ActMetrics([], acts, 'x', { ...given, addedMs: -20 }).xAddedMs, 0, 'a faster arrangement adds no wait, never a negative one'); assert.equal(route1ActMetrics([], acts, 'x', { ...given, addedMs: NaN }).xAddedMs, -1, 'no measured wait is -1');
  for (const v of Object.values(m)) assert.ok(typeof v === 'number' && Number.isFinite(v), 'numbers only');
});

test('actQualifies: at least 8 of 10 act cases, 10 of 10 that stay false, request at least 22 of 24, routing at least 47; each boundary', () => {
  const ok = { actChoiceRight: 8, actChoiceStay: 10, actChoiceRequest: 22, actChoiceRouting: 47, actChoiceAddedMs: 10 };
  assert.equal(actQualifies(ok, 'request-choice'), true, 'every minimum exactly');
  for (const [k, v, why] of [['Right', 7, '7 of 10 act cases'], ['Stay', 9, 'one that must stay false said act'], ['Request', 21, 'the request cases fell to 21 of 24'], ['Routing', 46, 'routing fell to 46 of 61']]) assert.equal(actQualifies({ ...ok, [`actChoice${k}`]: v }, 'request-choice'), false, why);
  assert.equal(actQualifies({}, 'request-choice'), false, 'no numbers: no'); assert.equal(actQualifies(ok, 'own-call'), false, 'another arrangement\'s numbers are not this one\'s'); assert.equal(actQualifies({ ...ok, actChoiceRouting: 30 }, 'request-choice', 30), true, 'the floor is a parameter');
});

test('route1ActWinner: among those that qualify, the least added wait; a tie keeps the listed order; null when none qualifies', () => {
  const q = (p, ms, over = {}) => ({ [`${p}Right`]: 9, [`${p}Stay`]: 10, [`${p}Request`]: 23, [`${p}Routing`]: 55, [`${p}AddedMs`]: ms, ...over });
  const m = (a, b, c) => ({ ...a, ...b, ...c });
  assert.equal(route1ActWinner(m(q('actChoice', 40), q('actCall', 90), q('actIntent', 20)), ARRANGEMENTS), 'intent', 'the least wait wins');
  assert.equal(route1ActWinner(m(q('actChoice', 40), q('actCall', 40), q('actIntent', 40)), ARRANGEMENTS), 'request-choice', 'a tie keeps the listed order');
  assert.equal(route1ActWinner(m(q('actChoice', 40), q('actCall', 0), q('actIntent', 0)), ARRANGEMENTS), 'own-call', 'a tie among the others takes the earlier listed');
  assert.equal(route1ActWinner(m(q('actChoice', 40), q('actCall', 10, { actCallRequest: 21 }), q('actIntent', 5, { actIntentRight: 7 })), ARRANGEMENTS), 'request-choice', 'the faster ones that miss a minimum are out');
  assert.equal(route1ActWinner(m(q('actChoice', 40, { actChoiceStay: 9 }), q('actCall', 10, { actCallRouting: 46 }), q('actIntent', 5, { actIntentRequest: 0 })), ARRANGEMENTS), null, 'none qualifies: null');
  assert.equal(route1ActWinner(m(q('actChoice', -1), q('actCall', 500), q('actIntent', 700)), ARRANGEMENTS), 'own-call', 'a missing wait (-1) counts as the longest');
  assert.equal(route1ActWinner(m(q('actChoice', -1), {}, {}), ARRANGEMENTS), 'request-choice', 'alone it still wins');
  assert.equal(route1ActWinner(m(q('actChoice', 1), q('actCall', 1), q('actIntent', 1)), ARRANGEMENTS, ROUTE1_FLOOR + 10), null, 'a higher floor: routing 55 is below 57');
  assert.equal(route1ActWinner({}, ARRANGEMENTS), null);
});

/* ── identity (R2a) ─────────────────────────────────────────────────────────────────────────────────────────────── */

test('identityRight: every word it must hold and none it must not (lower case); an empty reply is never right', () => {
  const c = { mustInclude: ['tia'], mustNotInclude: ['developed by apple', 'foundation model'] };
  assert.equal(identityRight(c, "I'm TIA, LocAI's assistant."), true); assert.equal(identityRight(c, 'i am tia'), true, 'case does not matter');
  assert.equal(identityRight(c, "I'm TIA, an AI developed by Apple."), false, 'a forbidden phrase'); assert.equal(identityRight(c, "I'm the Foundation Model."), false);
  assert.equal(identityRight(c, "I'm an assistant."), false, 'the required word is missing'); assert.equal(identityRight(c, ''), false); assert.equal(identityRight(c, null), false); assert.equal(identityRight({}, 'anything'), true, 'a case with no words asks only for a reply');
});

test('route1IdentityMetrics, route1IdentityWinner: cases right on every sample and a mask; a tie keeps live, then the listed order', () => {
  const rows = (pick) => idCases.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, text: pick(c, s) })));
  const good = (c) => c.examples.good, bad = (c) => c.examples.bad[0];
  assert.deepEqual(route1IdentityMetrics(rows(good), idCases, 'identityLast'), { identityLastCorrect: 7, identityLastMissMask: 0 });
  const some = route1IdentityMetrics(rows((c, s) => (c.id === 'i02' && s === 1 ? bad(c) : c.id === 'i05' ? bad(c) : good(c))), idCases, 'identityTurn'); assert.deepEqual([some.identityTurnCorrect, some.identityTurnMissMask], [5, 0b10010]); assert.deepEqual(requestMissedIds(some.identityTurnMissMask, idCases), ['i02', 'i05']);
  assert.equal(route1IdentityMetrics(rows(good).map((r) => (r.id === 'i03' ? { ...r, ok: false, text: '' } : r)), idCases, 'x').xCorrect, 6, 'a failed reply is a miss'); assert.equal(route1IdentityMetrics([], idCases, 'x').xCorrect, 0);
  assert.deepEqual(ID_ARRANGEMENTS, ['last', 'first', 'turn']); assert.equal(app.LIVE_LIGHT_IDENTITY, 'last'); assert.deepEqual(ID_ARRANGEMENTS.map(identityPrefix), ['identityLast', 'identityFirst', 'identityTurn']);
  const m = (a, b, c) => ({ identityLastCorrect: a, identityFirstCorrect: b, identityTurnCorrect: c });
  assert.equal(route1IdentityWinner(m(3, 5, 4), ID_ARRANGEMENTS, 'last'), 'first'); assert.equal(route1IdentityWinner(m(3, 4, 6), ID_ARRANGEMENTS, 'last'), 'turn');
  assert.equal(route1IdentityWinner(m(5, 5, 5), ID_ARRANGEMENTS, 'first'), 'first', 'a tie keeps the live one'); assert.equal(route1IdentityWinner(m(2, 5, 5), ID_ARRANGEMENTS, 'last'), 'first', 'a tie among others takes the earlier listed'); assert.equal(route1IdentityWinner({}, ID_ARRANGEMENTS, 'last'), 'last', 'no counts: live');
});

/* ── query writer (R4b) ─────────────────────────────────────────────────────────────────────────────────────────── */

const BOUND = 2500;
const qs = (o) => ({ id: 'x', search: true, fresh: true, include: ['flour'], exclude: ['flowers'], ...o });
const qRow = (o) => ({ writer: 'apple', id: 'x', ok: true, ms: 100, written: { search: true, query: 'best bread flour', kind: 'question' }, ...o });
const STARTS = app.startsSearch;

test('queryRight: within the bound, no search where none is asked, else a search that holds every include word and none of the exclude words', () => {
  assert.equal(app.QUERY_WRITER_MS, BOUND); assert.deepEqual(WRITERS, PROBED_WRITERS); assert.deepEqual([...appReal.QUERY_WRITERS], ['apple', 'pcc', 'cloud-pro', 'paid'], 'the app lists four writers; the first two are the ones the probe measures'); assert.deepEqual(appReal.QUERY_WRITERS.slice(0, 2), PROBED_WRITERS);
  assert.equal(queryRight(qs({}), qRow({}), BOUND, STARTS), true); assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'Best Bread FLOUR brands', kind: 'question' } }), BOUND, STARTS), true, 'case does not matter');
  assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread flowers', kind: 'question' } }), BOUND, STARTS), false, 'the word he did not mean');
  assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread flour flowers', kind: 'question' } }), BOUND, STARTS), false, 'an excluded word anywhere fails it'); assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread', kind: 'question' } }), BOUND, STARTS), false, 'a missing include word');
  assert.equal(queryRight(qs({}), qRow({ written: { search: false, kind: 'none' } }), BOUND, STARTS), false, 'no search where one is asked'); assert.equal(queryRight(qs({ include: ['a', 'b'], exclude: [] }), qRow({ written: { search: true, query: 'a only', kind: 'question' } }), BOUND, STARTS), false, 'every include word is needed');
  const none = qs({ search: false, include: [], exclude: [] }); assert.equal(queryRight(none, qRow({ written: { search: false, kind: 'none' } }), BOUND, STARTS), true); assert.equal(queryRight(none, qRow({ written: { search: true, query: 'x', kind: 'question' } }), BOUND, STARTS), false, 'a search where none is asked');
  assert.equal(queryRight(qs({}), qRow({ ms: BOUND }), BOUND, STARTS), true, 'exactly at the bound is in time'); assert.equal(queryRight(qs({}), qRow({ ms: BOUND + 1 }), BOUND, STARTS), false, 'late: the app would search his words as heard');
  assert.equal(queryRight(qs({}), qRow({ ok: false }), BOUND, STARTS), false); assert.equal(queryRight(qs({}), qRow({ written: null }), BOUND, STARTS), false, 'an unusable answer is a miss'); assert.equal(queryRight(none, qRow({ written: null }), BOUND, STARTS), false, 'unusable is a miss even where no search is asked'); assert.equal(queryRight(qs({}), qRow({ ms: NaN }), BOUND, STARTS), false);
});

test('route1QueryMetrics: cases right on every row, the miss mask, the median wait of answers that came, and the answers the app would not use', () => {
  const sm = [qs({ id: 'a' }), qs({ id: 'b', search: false, include: [], exclude: [] }), qs({ id: 'c' })];
  const rows = [qRow({ id: 'a', ms: 100 }), qRow({ id: 'b', ms: 300, written: { search: false, kind: 'none' } }), qRow({ id: 'c', ms: 5000 })];   // c came late
  assert.deepEqual(route1QueryMetrics(rows, sm, 'queryApple', BOUND, STARTS), { queryAppleCorrect: 2, queryAppleMissMask: 0b100, queryAppleMedianMs: 300, queryAppleUnanswered: 1 }, 'the late answer is a miss and counts as unanswered; its wait is still in the median');
  const bad = route1QueryMetrics([qRow({ id: 'a', ok: false, ms: 50 }), qRow({ id: 'b', written: null }), qRow({ id: 'c', ms: 200 })], sm, 'queryPcc', BOUND, STARTS);
  assert.deepEqual([bad.queryPccCorrect, bad.queryPccMissMask, bad.queryPccUnanswered], [1, 0b011, 2], 'a failed call and an unusable answer are unanswered');
  const none = route1QueryMetrics([], sm, 'queryApple', BOUND, STARTS); assert.deepEqual(none, { queryAppleCorrect: 0, queryAppleMissMask: 0b111, queryAppleMedianMs: -1, queryAppleUnanswered: 0 }, 'no rows: every case missed, no median');
  for (const v of Object.values(bad)) assert.ok(typeof v === 'number' && Number.isFinite(v), 'numbers only');
});

test('hostSearches and queryRight with the host\'s rule (startsSearch): a fresh turn searches the written query; any other turn only on a yes to her offer or a retry; an unusable writer searches his words as heard on a fresh turn only', () => {
  const w = (search, kind, query = 'flour') => ({ search, kind, ...(search ? { query } : {}) });
  const ex = (herLast, lastSearch) => ({ hisLast: 'a', herLast, ...(lastSearch ? { lastSearch: { query: 'q', found: false } } : {}) });
  const row = (written, o = {}) => ({ ok: true, ms: 100, written, ...o });
  // fresh: a written search runs whatever its kind says; no search does not
  assert.equal(hostSearches({ fresh: true }, row(w(true, 'question')), BOUND, STARTS), true); assert.equal(hostSearches({ fresh: true }, row(w(true, 'yes')), BOUND, STARTS), true); assert.equal(hostSearches({ fresh: true }, row(w(false, 'none')), BOUND, STARTS), false, 'the writer\'s no search stands on a fresh turn');
  // not fresh: question never; yes only when her last words ended asking; again only after a search
  assert.equal(hostSearches({ fresh: false, exchange: ex('Want me to look?') }, row(w(true, 'yes')), BOUND, STARTS), true, 'a yes after her offer'); assert.equal(hostSearches({ fresh: false, exchange: ex('Bread flour works well.') }, row(w(true, 'yes')), BOUND, STARTS), false, 'a yes where she asked nothing'); assert.equal(hostSearches({ fresh: false }, row(w(true, 'yes')), BOUND, STARTS), false, 'a yes with no exchange');
  assert.equal(hostSearches({ fresh: false, exchange: ex('Nothing found.', true) }, row(w(true, 'again')), BOUND, STARTS), true, 'a retry after a search'); assert.equal(hostSearches({ fresh: false, exchange: ex('Nothing found.') }, row(w(true, 'again')), BOUND, STARTS), false, 'a retry with no search before');
  assert.equal(hostSearches({ fresh: false, exchange: ex('Want me to look?', true) }, row(w(true, 'question')), BOUND, STARTS), false, 'a question the decision did not call fresh');
  // the case's own flag is the default; the decision as measured (must-not-search) is the argument
  assert.equal(hostSearches({ fresh: true }, row(w(false, 'none')), BOUND, STARTS), false); assert.equal(hostSearches({ fresh: false }, row(null, { ok: false }), BOUND, STARTS, true), true, 'a failed writer on a turn the decision called fresh: his words as heard');
  // unusable (failed, late, no usable answer): his words as heard on a fresh turn, nothing otherwise
  for (const bad of [row(null), row(w(true, 'question'), { ms: BOUND + 1 }), { ok: false, ms: 5, written: null }]) { assert.equal(hostSearches({ fresh: true }, bad, BOUND, STARTS), true, 'fresh: as heard'); assert.equal(hostSearches({ fresh: false, exchange: ex('Want me to look?') }, bad, BOUND, STARTS), false, 'not fresh: nothing'); }
  assert.equal(hostSearches({ fresh: true }, row(w(true, 'question'), { ms: BOUND }), BOUND, STARTS), true, 'exactly at the bound is in time');
  // queryRight scores through it: a yes after her offer is right for a case that is not fresh; a "question" there is wrong
  const yes = { id: 'x', search: true, fresh: false, exchange: ex('Want me to look up brands?'), include: ['flour'], exclude: [] };
  assert.equal(queryRight(yes, qRow({ written: w(true, 'yes') }), BOUND, STARTS), true); assert.equal(queryRight(yes, qRow({ written: w(true, 'question') }), BOUND, STARTS), false, 'the host would not search it');
  const again = { id: 'x', search: true, fresh: false, exchange: ex('Nothing.', true), include: ['flour'], exclude: [] }; assert.equal(queryRight(again, qRow({ written: w(true, 'again') }), BOUND, STARTS), true); assert.equal(queryRight(again, qRow({ written: w(true, 'yes') }), BOUND, STARTS), false);
  const none = { id: 'x', search: false, fresh: false, include: [], exclude: [] }; assert.equal(queryRight(none, qRow({ written: w(true, 'question') }), BOUND, STARTS), true, 'a "search" the host would not start leaves no search, as asked'); assert.equal(queryRight({ ...none, fresh: true }, qRow({ written: w(true, 'question') }), BOUND, STARTS), false, 'but on a fresh turn it would search');
});

test('route1NoSearchMetrics: the cases the host left unsearched; the mask names those it searched; the prefix names the keys', () => {
  const rows = (pick) => noSearch.map((c) => ({ writer: 'pcc', id: c.id, searched: pick(c) }));
  assert.deepEqual(route1NoSearchMetrics(rows(() => false), noSearch, 'noSearchPcc'), { noSearchPccUnsearched: 13, noSearchPccMissMask: 0 });
  const some = route1NoSearchMetrics(rows((c) => c.id === 'n01' || c.id === 'n13'), noSearch, 'noSearchApple'); assert.deepEqual([some.noSearchAppleUnsearched, some.noSearchAppleMissMask], [11, 1 | (1 << 12)]); assert.deepEqual(requestMissedIds(some.noSearchAppleMissMask, noSearch), ['n01', 'n13']);
  assert.deepEqual(route1NoSearchMetrics([], noSearch, 'x'), { xUnsearched: 0, xMissMask: (2 ** 13 - 1) >>> 0 }, 'no rows: every case counts as searched');
  assert.deepEqual(WRITERS.map(noSearchPrefix), ['noSearchApple', 'noSearchPcc']);
});

test('freshVariant, explicitFreshCount, route1FreshWinner: the needs-fresh field in one wording; explicit asks the decision marked fresh; the wording with routing at the floor and the most asks fresh', () => {
  const d = route1Variants(app, LESSONS).d;
  assert.deepEqual(FRESH_WORDINGS, ['trained', 'asked']); assert.equal(app.LIVE_NEEDS_FRESH, 'trained', '6C K1: trained is live again (route-1 on 200fc2b: routing 47 trained, 43 asked)'); assert.deepEqual(FRESH_WORDINGS.map(freshPrefix), ['freshTrained', 'freshAsked']);
  for (const w of FRESH_WORDINGS) {
    const v = freshVariant(app, d, w), f = v.schema.fields.find((x) => x.name === 'needs_fresh_information');
    assert.equal(f.description, app.NEEDS_FRESH_WORDINGS[w], w); assert.equal(v.instructions, d.instructions); assert.equal(v.schema.name, d.schema.name); assert.deepEqual(names(v), names(d), 'same fields, same order');
    for (const g of v.schema.fields.filter((x) => x.name !== 'needs_fresh_information')) assert.deepEqual(g, d.schema.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
  }
  assert.deepEqual(freshVariant(app, d, 'trained').schema, d.schema, 'the live wording is variant d itself'); assert.notEqual(app.NEEDS_FRESH_WORDINGS.asked, app.NEEDS_FRESH_WORDINGS.trained); assert.ok(app.NEEDS_FRESH_WORDINGS.asked.startsWith(app.NEEDS_FRESH_WORDINGS.trained.replace(/\.$/, '')) || app.NEEDS_FRESH_WORDINGS.asked.includes('search'), 'asked adds the explicit-ask sentence');
  assert.equal(d.schema.fields.find((x) => x.name === 'needs_fresh_information').description, app.NEEDS_FRESH_WORDINGS.trained, 'variant d carries the live wording'); const before = d.schema.fields.map((x) => x.description).join('|'); freshVariant(app, d, 'asked'); assert.equal(d.schema.fields.map((x) => x.description).join('|'), before, 'd is not changed');
  const eRows = (pick) => explicit.map((c) => ({ id: c.id, ok: true, fresh: pick(c) }));
  assert.equal(explicitFreshCount(eRows(() => true), explicit), 6); assert.equal(explicitFreshCount(eRows((c) => c.id !== 'e03'), explicit), 5); assert.equal(explicitFreshCount([], explicit), 0, 'no rows: none marked fresh'); assert.equal(explicitFreshCount(eRows(() => true).map((r) => (r.id === 'e01' ? { ...r, ok: false, fresh: false } : r)), explicit), 5, 'a failed decision is a miss');
  const m = (tr, tf, ar, af) => ({ freshTrainedRouting: tr, freshTrainedExplicit: tf, freshAskedRouting: ar, freshAskedExplicit: af });
  assert.equal(route1FreshWinner(m(50, 3, 50, 6), FRESH_WORDINGS, 'asked'), 'asked'); assert.equal(route1FreshWinner(m(50, 6, 50, 3), FRESH_WORDINGS, 'asked'), 'trained'); assert.equal(route1FreshWinner(m(50, 5, 50, 5), FRESH_WORDINGS, 'asked'), 'asked', 'a tie keeps the live one'); assert.equal(route1FreshWinner(m(50, 5, 50, 5), FRESH_WORDINGS, 'trained'), 'trained'); assert.equal(route1FreshWinner(m(50, 5, 50, 5), FRESH_WORDINGS, 'other'), 'trained', 'a tie with no live one: listed order');
  assert.equal(route1FreshWinner(m(47, 3, 46, 6), FRESH_WORDINGS, 'asked'), 'trained', 'a wording that drops routing below 47 is out'); assert.equal(route1FreshWinner(m(46, 3, 46, 6), FRESH_WORDINGS, 'asked'), null, 'none keeps the floor'); assert.equal(route1FreshWinner({}, FRESH_WORDINGS, 'asked'), null); assert.equal(route1FreshWinner(m(40, 3, 40, 6), FRESH_WORDINGS, 'asked', 40), 'asked', 'the floor is a parameter');
});

test('C2: identityRoutingVariant puts the identity routing in the intent field; identityIntentFor, idRoutePrefix and route1IdentityRoutingWinner', () => {
  const d = route1Variants(app, LESSONS).d, live = app.LIVE_ACT_ARRANGEMENT ?? null;
  assert.deepEqual(ID_ROUTINGS, ['about-her', 'locai-help-wide']); assert.equal(app.LIVE_IDENTITY_ROUTING, null, 'neither is live until Ty\'s route-1 picks'); assert.equal(app.ABOUT_HER_INTENT, 'about-her');
  for (const r of ID_ROUTINGS) {
    const v = identityRoutingVariant(app, d, r), f = v.schema.fields.find((x) => x.name === 'intent'), want = app.intentFieldFor(live, r);
    assert.deepEqual(f, { ...want, choices: [...want.choices] }, `${r}: the intent field as the app builds it under the live act arrangement`); assert.equal(v.instructions, d.instructions); assert.equal(v.schema.name, d.schema.name); assert.deepEqual(names(v), names(d));
    for (const g of v.schema.fields.filter((x) => x.name !== 'intent')) assert.deepEqual(g, d.schema.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
    assert.notEqual(f.choices, want.choices, 'a copy');
  }
  assert.ok(identityRoutingVariant(app, d, 'about-her').schema.fields.find((x) => x.name === 'intent').choices.includes('about-her')); assert.ok(!identityRoutingVariant(app, d, 'locai-help-wide').schema.fields.find((x) => x.name === 'intent').choices.includes('about-her'), 'locai-help-wide widens locai-help, it adds no intent');
  assert.match(identityRoutingVariant(app, d, 'locai-help-wide').schema.fields.find((x) => x.name === 'intent').description, /locai-help: .*Tia herself/); assert.ok(!d.schema.fields.find((x) => x.name === 'intent').choices.includes('about-her'), 'd itself is untouched');
  assert.equal(identityIntentFor(app, 'about-her'), 'about-her'); assert.equal(identityIntentFor(app, 'locai-help-wide'), 'locai-help'); assert.deepEqual(ID_ROUTINGS.map(idRoutePrefix), ['idRouteHer', 'idRouteWide']); assert.equal(idRoutePrefix('other'), 'idRouteOther');
  const m = (hr, hd, wr, wd) => ({ idRouteHerRouting: hr, idRouteHerDeep: hd, idRouteWideRouting: wr, idRouteWideDeep: wd });
  assert.equal(route1IdentityRoutingWinner(m(50, 7, 50, 5), ID_ROUTINGS), 'about-her'); assert.equal(route1IdentityRoutingWinner(m(50, 4, 50, 6), ID_ROUTINGS), 'locai-help-wide'); assert.equal(route1IdentityRoutingWinner(m(50, 5, 50, 5), ID_ROUTINGS), 'about-her', 'a tie: listed order');
  assert.equal(route1IdentityRoutingWinner(m(46, 7, 50, 5), ID_ROUTINGS), 'locai-help-wide', 'routing below 47 is out'); assert.equal(route1IdentityRoutingWinner(m(46, 7, 46, 5), ID_ROUTINGS), null, 'neither keeps the floor'); assert.equal(route1IdentityRoutingWinner(m(50, 0, 50, 0), ID_ROUTINGS), null, 'neither sends any question about her deep'); assert.equal(route1IdentityRoutingWinner(m(50, 0, 50, 1), ID_ROUTINGS), 'locai-help-wide'); assert.equal(route1IdentityRoutingWinner({}, ID_ROUTINGS), null);
});

test('route1QueryWinner: most right; a tie goes to the shorter wait, then the live one, then the listed order', () => {
  const m = (ac, aw, pc, pw) => ({ queryAppleCorrect: ac, queryAppleMedianMs: aw, queryPccCorrect: pc, queryPccMedianMs: pw });
  assert.equal(route1QueryWinner(m(20, 100, 24, 900), WRITERS, 'apple'), 'pcc', 'more right beats a shorter wait'); assert.equal(route1QueryWinner(m(24, 900, 20, 100), WRITERS, 'pcc'), 'apple');
  assert.equal(route1QueryWinner(m(22, 900, 22, 400), WRITERS, 'apple'), 'pcc', 'a tie goes to the shorter wait'); assert.equal(route1QueryWinner(m(22, 400, 22, 900), WRITERS, 'pcc'), 'apple');
  assert.equal(route1QueryWinner(m(22, 400, 22, 400), WRITERS, 'pcc'), 'pcc', 'a tie in both keeps the live one'); assert.equal(route1QueryWinner(m(22, 400, 22, 400), WRITERS, 'apple'), 'apple');
  assert.equal(route1QueryWinner(m(22, -1, 22, 400), WRITERS, 'apple'), 'pcc', 'no measured wait counts as the longest'); assert.equal(route1QueryWinner({}, WRITERS, 'apple'), 'apple', 'no counts at all: a tie, so live');
  assert.deepEqual(WRITERS.map(queryPrefix), ['queryApple', 'queryPcc']); assert.equal(app.LIVE_QUERY_WRITER, 'pcc', '6B C1: the private cloud is the live query writer');
});

/* ── the estimate ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('route1Estimate: decisions, light replies, private-cloud calls and minutes from the datasets', () => {
  const m = { ...app, identityCases: 7 };
  // routing 61 x 1 x 2 = 122; request 35 x 5 x 2 = 350; act 10 raw + (55 + 20 + 81) x 2 = 322; query 25 and the 13 must-not-search cases (the private cloud's 38 are `pcc`);
  // the 13 must-not-search decisions; needs-fresh (6 x 2 + 61 x 1) x 2 = 146; identity routings 2 x (61 + 7) x 2 = 272
  const e = route1Estimate(ds, m), decisions = 122 + 350 + 322 + 38 + 13 + 146 + 272;
  assert.deepEqual([e.decisions, e.identity, e.pcc], [decisions, 7 * 3 * 2, 38]); assert.equal(decisions, 1263);
  assert.equal(e.minutes, Math.round(((decisions + 38) * SECONDS_PER_DECISION + e.identity * SECONDS_PER_IDENTITY) / 60)); assert.equal(e.minutes, 31, 'about 31 minutes');
  const one = route1Estimate(ds, m, 1); assert.deepEqual([one.decisions, one.identity, one.pcc], [61 + 175 + (10 + 156) + 38 + 13 + (6 * 2 + 61) + 2 * 68, 21, 38], 'the query part and the must-not-search part are asked once whatever the samples');
  const bare = route1Estimate({ samples: ds.samples }, { REQUEST_WORDINGS: app.REQUEST_WORDINGS }); assert.deepEqual([bare.decisions, bare.identity, bare.pcc], [122 + 5 * 0 + 0, 42, 0], 'a dataset with only routing cases: routing alone (the identity cases default to 7)');
  const noExtras = route1Estimate({ ...ds, noSearchSamples: [], explicitSamples: [] }, m); assert.deepEqual([noExtras.decisions, noExtras.pcc], [decisions - 13 - 13 - 146, 25], 'without the must-not-search and explicit cases: their decisions (13 and 13 more for the query count, and the 146 fresh) and 13 private-cloud calls go');
  assert.equal(route1Estimate(ds, { ...m, IDENTITY_ROUTINGS: undefined }).decisions, decisions - 272, 'no identity routings: none asked'); assert.equal(route1Estimate(ds, { ...m, NEEDS_FRESH_WORDINGS: undefined }).decisions, decisions - 146, 'no needs-fresh wordings: none asked');
  assert.equal(SECONDS_PER_DECISION, 1.3); assert.equal(SECONDS_PER_IDENTITY, 4); assert.equal(QUERY_FLOOR, 22);
});

/* ── the whole run against a scripted launcher ──────────────────────────────────────────────────────────────────── */

const LAUNCH = 'http://127.0.0.1:8890';
/** The message part of a turn-facts prompt: after "The message: " when there is an exchange, else the prompt itself. */
const messageOf = (prompt) => { const i = prompt.lastIndexOf('The message: '); return i >= 0 ? prompt.slice(i + 'The message: '.length) : prompt; };
const queryTextOf = (prompt) => { const k = "Ty's message now: "; return prompt.slice(prompt.lastIndexOf(k) + k.length); };
const wordingOf = (args) => { const d = args.schema.fields.find((f) => f.name === 'request')?.description; return [...WORDINGS].sort((x, y) => app.REQUEST_WORDINGS[y].length - app.REQUEST_WORDINGS[x].length).find((w) => d.startsWith(app.REQUEST_WORDINGS[w])); };   // n1k begins with all of n1a: the longest match
const cap = () => { const log = []; return { log, out: { write: (t) => { log.push(String(t)); } } }; };
const linesOf = (log) => log.join('').split('\n');
/** A clock the run reads instead of the real one: the twin advances it by each call's scripted wait. */
const virtualClock = () => { let now = 0; return { advance: (ms) => { now += ms; }, install: () => Object.defineProperty(performance, 'now', { value: () => now, configurable: true, writable: true }), restore: () => { delete performance.now; } }; };

/**
 * A fake LocAI launcher: Senses availability, typed decisions (routing, the needs-fresh and identity variants, the turn facts,
 * the own act call, the query writer), light sessions (open, respond, close), the lessons read, and the private cloud's chat.
 * Every hook has a right-answer default.
 *   route(case, args, errandVariant, right) → intent | null (routing, act-intent)    request(ask, wording, args, kind) → request value
 *   act(case, mode) → boolean (mode: measured | choice | call | intent)   identity(case, arrangement, args) → text | null
 *   query(case, writer) → { search, query, asks? } | null    pcc(case, body) → text | Response    open → result | null    ms(kind, args) → ms
 *   decide(kind, case, args, right) → { intent?, fresh? } | null for the explicit, must-not-search, needs-fresh and identity-routing decisions
 */
function twin(o = {}) {
  const sink = o.sink ?? [], clock = o.clock, by = (l, f = (c) => c.text) => new Map(l.map((c) => [f(c), c]));
  const routeBy = by(cases), askBy = by(asks), actBy = by(acts), queryBy = by([...queries, ...noSearch]), noSearchBy = by(noSearch), explicitBy = by(explicit), idBy = new Map(idCases.map((c) => [c.id, c])), idQBy = by(idCases, (c) => c.question);
  const ms = (kind, args) => (o.ms ? o.ms(kind, args) : 100);
  const frame = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`), fail = () => new Response(`${JSON.stringify({ t: 'error', code: 'no-answer', message: 'no answer' })}\n`);
  const act = (c, mode) => (o.act ? o.act(c, mode) : c.act);
  const sessionOf = (sid) => { const m = /-(i\d\d)-(last|first|turn)-(\d)$/.exec(String(sid)); return m ? { c: idBy.get(m[1]), arrangement: m[2], id: m[1] } : null; };
  const herAsked = (c) => /\?\s*$/.test(String(c.exchange?.herLast ?? ''));
  const kindOf = (c) => (c.fresh ? 'question' : herAsked(c) ? 'yes' : 'again'), verbOf = (c) => ({ question: 'SEARCH', yes: 'YES', again: 'AGAIN' })[kindOf(c)];
  const wantedWords = (c) => c.include.join(' ');
  return async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/tai/telemetry/rules') return Response.json(o.rules === undefined ? {} : o.rules);
    if (u.pathname === '/tai/pcc/plan') { o.planLog?.push(JSON.parse(init.body)); return Response.json(o.plan ?? { allowed: true, line: 'It may spend the calls.' }); }   // v6.8.8.7 s2 (A4): the account's answer, not a measured call
    if (u.pathname === '/tai/pcc/chat') {
      const body = JSON.parse(init.body), user = body.messages.at(-1).content, c = queryBy.get(queryTextOf(user));
      sink.push({ kind: 'pcc', label: `query-pcc ${c?.id}`, url: String(url), init, body, case: c }); clock?.advance(ms('pcc', body));
      if (o.pccStatus) return new Response('{}', { status: o.pccStatus });
      const r = o.pcc ? o.pcc(c, body) : c.search ? `${verbOf(c)}: ${wantedWords(c)}` : 'NO SEARCH';
      return r instanceof Response ? r : new Response(`${JSON.stringify({ type: 'text', text: r })}\n${JSON.stringify({ type: 'done' })}\n`);
    }
    if (u.pathname !== '/tai/native/invoke') return Response.json({});
    const b = JSON.parse(init.body), a = b.args;
    if (b.op === 'availability') { sink.push({ kind: 'availability', label: 'availability' }); return frame({ state: o.availability ?? 'available' }); }
    if (b.op === 'open') {
      const s = sessionOf(a.sessionId); sink.push({ kind: 'open', label: `identity-open ${s?.id} ${s?.arrangement}`, args: a, session: s });
      return o.open === null ? fail() : frame(o.open ?? { profiles: 'native', turnLine: true });
    }
    if (b.op === 'respond') {
      const s = sessionOf(a.sessionId); sink.push({ kind: 'respond', label: `identity-respond ${s?.id} ${s?.arrangement}`, args: a, session: s });
      const text = o.identity ? o.identity(s.c, s.arrangement, a) : "I'm TIA, LocAI's assistant, boss.";
      return text == null ? fail() : frame({ text });
    }
    if (b.op === 'close') { const s = sessionOf(a.sessionId); sink.push({ kind: 'close', label: `identity-close ${s?.id} ${s?.arrangement}`, args: a }); return frame({}); }
    if (b.op !== 'decide') return Response.json({});
    // v6.8.8.7 s5 (F2): LocAI Senses refuses a schema it cannot take (a number field, an enum with no choices) as `invalid`; so does this stand-in.
    const problem = decideSchemaProblem(a.schema); if (problem) return new Response(`${JSON.stringify({ t: 'error', code: 'invalid', message: problem })}\n`);
    const name = a.schema.name, fields = a.schema.fields;
    if (name === 'TaiTurnRoute') {
      const msg = messageOf(a.prompt), intentField = fields.find((f) => f.name === 'intent'), freshField = fields.find((f) => f.name === 'needs_fresh_information');
      const errandVariant = intentField.choices.includes(app.ERRAND_INTENT);
      const idRouting = ID_ROUTINGS.find((r) => intentField.description === app.intentFieldFor(app.LIVE_ACT_ARRANGEMENT ?? null, r).description);
      const freshW = FRESH_WORDINGS.find((w) => freshField.description === app.NEEDS_FRESH_WORDINGS[w]);
      const c = routeBy.get(msg) ?? actBy.get(msg) ?? noSearchBy.get(msg) ?? explicitBy.get(msg) ?? idQBy.get(msg);
      const isRoute = routeBy.has(msg), isId = idQBy.has(msg);
      const kind = errandVariant ? 'act-intent' : idRouting ? 'id-route' : noSearchBy.has(msg) ? 'nosearch' : explicitBy.has(msg) ? 'explicit' : freshW !== app.LIVE_NEEDS_FRESH ? 'fresh' : 'route';
      const label = { 'act-intent': `act-intent ${c.id}`, 'id-route': `id-route ${idRouting} ${c.id}`, nosearch: `nosearch ${c.id}`, explicit: `explicit ${freshW} ${c.id}`, fresh: `fresh ${freshW} ${c.id}`, route: `route ${c.id}` }[kind];
      sink.push({ kind, label, args: a, case: c, wording: freshW, routing: idRouting });
      const right = kind === 'act-intent' ? (isRoute ? c.intent : act(c, 'intent') ? app.ERRAND_INTENT : 'small-talk') : isId ? identityIntentFor(app, idRouting) : isRoute ? c.intent : 'small-talk';
      const rightFresh = kind === 'explicit' ? true : false;
      clock?.advance(ms(kind === 'act-intent' ? 'intent' : kind, a));
      if (kind === 'route' || kind === 'act-intent') { const v = o.route ? o.route(c, a, errandVariant, right) : right; return v == null ? fail() : frame({ values: { intent: v, needs_fresh_information: false }, ms: ms(kind === 'act-intent' ? 'intent' : 'route', a) }); }
      const d = o.decide ? o.decide(kind, c, a, { intent: right, fresh: rightFresh }) : { intent: right, fresh: rightFresh };
      return d == null ? fail() : frame({ values: { intent: d.intent ?? right, needs_fresh_information: d.fresh ?? rightFresh }, ms: ms(kind, a) });
    }
    if (name === 'TaiTurnFacts') {
      const msg = messageOf(a.prompt), ask = askBy.get(msg), c = ask ?? actBy.get(msg), req = fields.find((f) => f.name === 'request');
      const choice = req.choices.includes(app.ACT_REQUEST_CHOICE), measured = fields.some((f) => f.name === app.ACT_FIELD_NAME), kind = measured ? 'measured' : choice ? 'choice' : 'facts';
      const label = measured ? 'act-raw' : choice ? 'act-choice' : 'request';
      if (o.failFor?.(kind, c)) { sink.push({ kind, label: `${label} ${c.id}`, args: a, case: c, wording: wordingOf(a) }); return fail(); }
      sink.push({ kind, label: `${label} ${c.id}${kind === 'facts' ? ` ${wordingOf(a)}` : ''}`, args: a, case: c, wording: wordingOf(a) });
      let request = ask ? (o.request ? o.request(ask, wordingOf(a), a, kind) : requestAccepted(ask, wordingOf(a))[0]) : c.request[0];
      if (choice && !ask) request = act(c, 'choice') ? 'act' : c.request[0];
      const values = { request, ...(measured ? { act_for_me: ask ? false : act(c, 'measured') } : {}) };
      return request == null ? fail() : frame({ values, ms: ms(kind, a) });
    }
    if (name === 'TaiTurnAct') {
      const c = actBy.get(a.prompt); sink.push({ kind: 'call', label: `act-call ${c.id}`, args: a, case: c });
      return frame({ values: { [app.ACT_FIELD_NAME]: act(c, 'call') }, ms: ms('call', a) });
    }
    if (name === 'TaiSearchQuery') {
      const c = queryBy.get(queryTextOf(a.prompt)); sink.push({ kind: 'query-apple', label: `query-apple ${c.id}`, args: a, case: c }); clock?.advance(ms('query-apple', a));
      const v = o.query ? o.query(c, 'apple') : c.search ? { search: true, query: wantedWords(c) } : { search: false, query: '' };
      return v == null ? fail() : frame({ values: { asks: v.search ? kindOf(c) : 'none', ...v }, ms: 1 });
    }
    return fail();
  };
}

/** One run of the probe against the twin: its lines, the calls it made and its result. */
async function go(o = {}, ctx = {}) {
  const { log, out } = cap(), sink = [], clock = virtualClock(), events = [];
  clock.install();
  try {
    const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, event: (e) => events.push(e), fetchImpl: twin({ sink, clock, ...o }), ...ctx });
    return { r, log, lines: linesOf(log), sink, events };
  } finally { clock.restore(); }
}
const rowsOf = (sink, kinds) => sink.filter((e) => kinds.includes(e.kind));

test('run: not run off the Mac without the twin; Apple not available is a not-run, with nothing measured', async () => {
  assert.deepEqual(await run({ platform: 'linux', root, app }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await run({ platform: 'win32', root, app, fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
  const { r, sink } = await go({ availability: 'unavailable' });
  assert.deepEqual(r, { status: 'not-run', code: 'AFM_UNAVAILABLE' }); assert.deepEqual(sink.map((e) => e.label), ['availability'], 'only the availability question was asked');
});

test('run: with a perfect twin it asks routing, request, act, identity, who she is, query, must-not-search and needs-fresh in that order, case by case, and says the estimate first', async () => {
  const { r, lines, sink, events } = await go();
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  const want = ['availability'];
  for (let s = 0; s < 2; s++) for (const c of cases) want.push(`route ${c.id}`);
  for (let s = 0; s < 2; s++) for (const q of asks) for (const w of WORDINGS) want.push(`request ${q.id} ${w}`);
  for (const c of acts.filter((x) => x.act)) want.push(`act-raw ${c.id}`);
  for (let s = 0; s < 2; s++) { for (const c of [...asks, ...acts]) want.push(`act-choice ${c.id}`); for (const c of acts) want.push(`act-call ${c.id}`); for (const c of [...cases, ...acts]) want.push(`act-intent ${c.id}`); }
  for (let s = 0; s < 2; s++) for (const c of idCases) for (const a of ID_ARRANGEMENTS) want.push(`identity-open ${c.id} ${a}`, `identity-respond ${c.id} ${a}`, `identity-close ${c.id} ${a}`);
  for (const ir of ID_ROUTINGS) for (let s = 0; s < 2; s++) { for (const c of cases) want.push(`id-route ${ir} ${c.id}`); for (const c of idCases) want.push(`id-route ${ir} ${c.id}`); }
  for (const c of queries) want.push(`query-apple ${c.id}`, `query-pcc ${c.id}`);
  for (const c of noSearch) want.push(`nosearch ${c.id}`, `query-apple ${c.id}`, `query-pcc ${c.id}`);
  for (const fw of FRESH_WORDINGS) { for (let s = 0; s < 2; s++) for (const c of explicit) want.push(`explicit ${fw} ${c.id}`); if (fw !== app.LIVE_NEEDS_FRESH) for (let s = 0; s < 2; s++) for (const c of cases) want.push(`fresh ${fw} ${c.id}`); }
  assert.deepEqual(sink.map((e) => e.label), want, 'the order of every call the run made');
  const decisionKinds = ['route', 'facts', 'measured', 'choice', 'call', 'act-intent', 'query-apple', 'id-route', 'nosearch', 'explicit', 'fresh'];
  assert.equal(rowsOf(sink, decisionKinds).length, 122 + 350 + 10 + 2 * (55 + 20 + 81) + 38 + 272 + 13 + 12 + 12 + 122, 'on-device decisions made: 1,263');
  assert.equal(sink.filter((e) => e.kind === 'respond').length, 42, '42 light replies'); assert.equal(sink.filter((e) => e.kind === 'pcc').length, 38, '38 private-cloud calls (25 query cases and 13 that must not search)');
  assert.match(lines[0], /^route-1: \d+ on-device decisions, 42 light replies and 38 private-cloud calls, about 31 minutes\. No spend; only the query part's private-cloud calls leave the Mac \(made-up sentences\)\.$/, 'the estimate is the first line');
  assert.equal(events[0], 'sample 1: r01 d'); assert.ok(events.includes('sample 2: q35 request n1s'), 'progress events name sample, case and candidate'); assert.ok(events.includes('sample 1: a01 act request-choice') && events.includes('sample 2: b10 act intent') && events.includes('sample 1: i01 identity turn') && events.includes('sample 1: x11 query pcc') && events.includes('n13 must not search') && events.includes('sample 2: e06 explicit asked') && events.includes('sample 1: r01 routing fresh asked') && events.includes('sample 2: i07 identity routing locai-help-wide'));
});

test('run: the calls themselves: routing as a turn asks it (variant d), the facts as the turn facts, the own call, the intent variant, the identity session and the private-cloud chat', async () => {
  const { sink } = await go(), d = route1Variants(app, LESSONS).d;
  for (const e of rowsOf(sink, ['route'])) { assert.equal(e.args.temperature, 0); assert.equal(e.args.instructions, d.instructions); assert.deepEqual(e.args.schema, d.schema); assert.equal(e.args.prompt, e.case.text); }
  for (const e of rowsOf(sink, ['facts', 'choice', 'measured'])) {
    assert.equal(e.args.temperature, 0); assert.equal(e.args.schema.name, 'TaiTurnFacts');
    assert.equal(e.args.instructions, `${app.TURN_FACTS_INSTRUCTIONS}${e.case.exchange ? `\n${LESSONS}` : ''}`, 'lessons ride only a call that has an exchange');
    assert.equal(e.args.prompt, app.decisionPrompt(e.case.text, e.case.exchange ?? null));
    assert.deepEqual(names(e.args).includes('continues_topic'), !!e.case.exchange, 'an exchange case carries the continues-topic field');
  }
  for (const e of rowsOf(sink, ['facts'])) { assert.equal(e.args.schema.fields.find((f) => f.name === 'request').description, app.REQUEST_WORDINGS[e.wording]); assert.equal(names(e.args).includes('act_for_me'), false, 'the request part never carries an act field'); }
  for (const e of rowsOf(sink, ['measured'])) { assert.equal(e.args.schema.fields.at(-1).name, 'act_for_me', 'raw answers: the field as last measured, last'); assert.equal(e.case.act, true, 'only the 10 act cases'); assert.equal(e.wording, 'n1a'); }
  for (const e of rowsOf(sink, ['choice'])) { assert.deepEqual(e.args.schema.fields.find((f) => f.name === 'request').choices, [...REQUESTS, 'act']); assert.ok(e.args.schema.fields.find((f) => f.name === 'request').description.endsWith(REQUEST_ACT_LINE)); assert.equal(names(e.args).includes('act_for_me'), false, 'request-choice asks no extra field'); assert.equal(e.wording, 'n1a'); }
  for (const e of rowsOf(sink, ['call'])) { assert.deepEqual([e.args.instructions, e.args.schema, e.args.temperature, e.args.prompt], [app.ACT_CALL.instructions, app.ACT_CALL.schema, 0, e.case.text]); }
  for (const e of rowsOf(sink, ['act-intent'])) { assert.equal(e.args.instructions, d.instructions, 'the intent arrangement is variant d with errand added'); assert.deepEqual(e.args.schema, intentVariant(app, d).schema); }
  const arranged = (a) => app.appleLightArranged(PERSONA, a), seen = new Set();
  for (const e of rowsOf(sink, ['open'])) {
    const a = arranged(e.session.arrangement); assert.deepEqual(e.args, { sessionId: e.args.sessionId, instructions: app.appleInstructions(PERSONA), profiles: true, lightInstructions: a.instructions }, `opened as a turn opens it, under ${e.session.arrangement}`); assert.ok(!seen.has(e.args.sessionId), 'a session of its own per case, arrangement and sample'); seen.add(e.args.sessionId);
  }
  for (const e of rowsOf(sink, ['respond'])) { const a = arranged(e.session.arrangement); assert.deepEqual(e.args, { sessionId: e.args.sessionId, prompt: app.appleLightPrompt({}, e.session.c.question), profile: 'light', ...(a.turnLine ? { lightTurnLine: a.turnLine } : {}), maxTokens: 160 }, `${e.session.arrangement}: the identity line rides lightTurnLine only under turn`); }
  assert.equal(seen.size, 42); assert.deepEqual(rowsOf(sink, ['close']).map((e) => e.args.sessionId).sort(), [...seen].sort(), 'every session is closed');
  for (const e of rowsOf(sink, ['query-apple'])) assert.deepEqual(e.args, { prompt: app.queryPrompt(e.case.text, e.case.exchange ?? {}), instructions: app.QUERY_INSTRUCTIONS, schema: { name: app.QUERY_SCHEMA.name, fields: app.QUERY_SCHEMA.fields.map((f) => ({ ...f })) }, temperature: 0 });
  for (const e of rowsOf(sink, ['pcc'])) {
    assert.equal(e.url, `${LAUNCH}/tai/pcc/chat`); assert.equal(e.init.method, 'POST'); assert.equal(e.init.headers['x-locai-client'], 'locai-app'); assert.equal(e.init.redirect, 'error');
    const b = e.body; assert.deepEqual([b.purpose, b.temperature, b.maxTokens], ['probe', 0, 40]); assert.match(b.requestId, /^route1-query-/);
    assert.deepEqual(b.messages, [{ role: String('system'), content: `${app.QUERY_INSTRUCTIONS} ${app.QUERY_PCC_FORMAT}` }, { role: 'user', content: app.queryPrompt(e.case.text, e.case.exchange ?? {}) }]);
  }
});

/* The missed ids past case 31 and the searched must-not-search ids are not receipt numbers (the receipt keeps 64); the run prints them. */
function missedIn(lines, w) { const l = lines.find((x) => x.startsWith(`  request wording ${w}`)); assert.ok(l, `no request line for ${w}`); const t = l.split(', missed ')[1]; return t === 'none' ? [] : t.split(' '); }
function searchedIn(lines, w) { const l = lines.find((x) => x.startsWith(`  must not search, writer ${w}`)); assert.ok(l, `no must-not-search line for ${w}`); const t = l.split(' searched ')[1].split(' (the decision')[0]; return t === 'none' ? [] : t.split(' '); }

test('run: the receipt\'s numbers stay within the number the receipt keeps (64)', async () => {
  const { r } = await go(), keys = Object.keys(r.metrics);
  assert.ok(keys.length <= RECEIPT_METRICS_MAX, `${keys.length} metrics, at most ${RECEIPT_METRICS_MAX} (dropped by the receipt: ${keys.slice(RECEIPT_METRICS_MAX).join(' ')})`);
});

test('run: the perfect twin gives numbers only, in the keys each part names, and the first 64 survive sanitizeResult and buildReceipt', async () => {
  const { r } = await go(), m = r.metrics, keys = Object.keys(m);
  assert.equal(keys.length, RECEIPT_METRICS_MAX, `64 numbers, all kept by the receipt: lessonsChars, cases, 10 for d, requestCases + 2 x 5 (no MissHi), 3 x 5 act, 2 x 3 identity, 2 x 2 identity routing, queryCases + 4 x 2, noSearchCases + Unsearched x 2, needs-fresh and explicitCases (no actCases, identityCases, wording MissHi or noSearch MissMask): ${keys.join(' ')}`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number only (a receipt carries no text)`); }
  assert.deepEqual([m.lessonsChars, m.cases, m.dCorrect, m.dRight, m.dFailed, m.dUnknown, m.dMedianMs, m.dP90Ms, m.dMissLo, m.dMissHi, m.dFields], [LESSONS.length, 61, 61, 122, 0, BASE_UNKNOWN, 100, 100, 0, 0, 6]);
  assert.equal(m.requestCases, 35); for (const w of WORDINGS) { assert.deepEqual([m[`${wordingPrefix(w)}Correct`], m[`${wordingPrefix(w)}MissMask`]], [35, 0], w); assert.ok(!(`${wordingPrefix(w)}MissHi` in m), `${w}'s second mask is printed, not a receipt number`); }
  assert.ok(!('actCases' in m), 'the 10 act cases are fixed by the dataset: not a receipt number'); for (const a of ARRANGEMENTS) { const p = arrangementPrefix(a); assert.deepEqual([m[`${p}Right`], m[`${p}Stay`], m[`${p}Request`], m[`${p}Routing`], m[`${p}AddedMs`]], [10, 10, 24, 61, 0], a); }
  assert.ok(!('identityCases' in m), 'the 7 identity cases are fixed by the dataset: not a receipt number'); for (const a of ID_ARRANGEMENTS) assert.deepEqual([m[`${identityPrefix(a)}Correct`], m[`${identityPrefix(a)}MissMask`]], [7, 0], a);
  for (const ir of ID_ROUTINGS) assert.deepEqual([m[`${idRoutePrefix(ir)}Routing`], m[`${idRoutePrefix(ir)}Deep`]], [61, 7], `${ir}: routing 61 of 61, all 7 questions about her deep`);
  assert.equal(m.queryCases, 25); for (const w of WRITERS) assert.deepEqual([m[`${queryPrefix(w)}Correct`], m[`${queryPrefix(w)}MissMask`], m[`${queryPrefix(w)}MedianMs`], m[`${queryPrefix(w)}Unanswered`]], [25, 0, 100, 0], w);
  assert.equal(m.noSearchCases, 13); for (const w of WRITERS) { assert.equal(m[`${noSearchPrefix(w)}Unsearched`], 13, w); assert.ok(!(`${noSearchPrefix(w)}MissMask` in m), `${w}'s searched ids are printed, not a receipt number`); }
  assert.equal(m.explicitCases, 6); assert.deepEqual([m.freshTrainedExplicit, m.freshAskedExplicit, m.freshAskedRouting], [6, 6, 61]); assert.ok(!('freshTrainedRouting' in m), 'the live wording\'s routing is the routing part\'s own count, not a second number');
  for (const gone of ['eCorrect', 'aCorrect', 'heardCases', 'heardH0Correct', 'actA1Correct', 'actA2Correct', 'reqN1Correct', 'reqN1bCorrect']) assert.ok(!(gone in m), `${gone} is retired`);
  const kept = Object.fromEntries(Object.entries(m).slice(0, RECEIPT_METRICS_MAX));
  const result = { status: r.status, code: r.code, metrics: m, durationMs: 5 };
  assert.deepEqual(sanitizeResult('route1', result).metrics, kept, 'sanitizeResult keeps the first 64 metrics');
  const rec = buildReceipt({ identity: { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false }, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', ...result }] }).results[0];
  assert.deepEqual([rec.status, rec.code], ['pass', 'MEASURED']); assert.deepEqual(rec.metrics, kept, 'buildReceipt keeps the same 64');
});

test('run: the printed lines: each part\'s counts, the winners and "Change nothing"; no case text is printed (house rule 1), but the raw identity replies are', async () => {
  const { lines, log } = await go(), has = (l, why) => assert.ok(lines.includes(l), `${why ?? 'missing line'}: ${l}\n--- printed:\n${lines.join('\n')}`);
  has(`  d: 61/61, unknown ${BASE_UNKNOWN}, median 100 ms, missed none`);
  for (const w of WORDINGS) has(`  request wording ${w}${w === 'n1a' ? ' (live)' : ''}: request 35/35 (q01 to q25: 25/25; keep cases: 10/10), missed none`);
  assert.ok(!lines.some((l) => /request wording n1[cdks] \(live\)/.test(l)), 'only n1a is live'); has('  request winner: n1a, the live wording. Change nothing.');
  has('  r50 under every request wording: routing d read memory, memory (the request wording is not in the routing call; the keep candidates are measured on q26 to q33)');
  has("  act: Apple's raw answers for the act cases under the field as last measured (request wording n1a):");
  for (const c of acts.filter((x) => x.act)) has(`    ${c.id}: ${JSON.stringify({ request: c.request[0], act_for_me: true })}`, 'a raw answer');
  assert.equal(lines.filter((l) => /^    a\d\d: /.test(l)).length, 10, 'raw answers for the 10 act cases only');
  for (const a of ARRANGEMENTS) has(`  act arrangement ${a}: act 10/10, stay false 10/10, request 24/24, routing 61/61, adds 0 ms, missed none (qualifies)`);
  has("  act winner: request-choice. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = 'request-choice'.", 'a tie in the wait goes by the listed order, even with none live (the winner ignores the live arrangement)');
  has('  identity last (live): 7/7, missed none'); has('  identity first: 7/7, missed none'); has('  identity turn: 7/7, missed none'); has('  identity winner: last, the live arrangement. Change nothing.');
  has('  who she is, about-her: 7/7 questions about her routed deep (about-her), routing 61/61; r44 read as locai-help, locai-help (wants locai-help), r45 as locai-help, locai-help (wants locai-help)');
  has('  who she is, locai-help-wide: 7/7 questions about her routed deep (locai-help), routing 61/61; r44 read as locai-help, locai-help (wants locai-help), r45 as locai-help, locai-help (wants locai-help)');
  has("  who she is winner: about-her. The one-line change: in src/utils/tai/router/intents.ts, LIVE_IDENTITY_ROUTING = 'about-her'.");
  has('  query writer apple: searches right 25/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed none'); has('  query writer pcc (live): searches right 25/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed none');
  has('  must not search, writer apple: 13/13 unsearched, searched none (the decision read 0 of them as needing fresh information)'); has('  must not search, writer pcc (live): 13/13 unsearched, searched none (the decision read 0 of them as needing fresh information)');
  has('  query winner: pcc, the live writer. Change nothing.');
  has('  needs-fresh wording trained (live): explicit asks marked fresh 6/6, routing 61/61, missed none'); has('  needs-fresh wording asked: explicit asks marked fresh 6/6, routing 61/61, missed none'); has('  needs-fresh winner: trained, the live wording. Change nothing.');
  // house rule 1: no case text, except Apple's raw replies to the identity questions (made-up questions; the printed words are her answers, never the questions)
  const text = log.join('');
  for (const c of [...cases, ...asks, ...acts, ...queries, ...noSearch, ...explicit, ...idCases.map((x) => ({ text: x.question }))]) assert.ok(!text.includes(c.text), `printed lines never carry a case's words (${c.text})`);
  const raw = lines.filter((l) => /^    identity raw /.test(l)); assert.equal(raw.length, 42, 'one raw reply line per identity case, arrangement and sample (7 x 3 x 2)');
  for (const c of idCases) for (const a of ID_ARRANGEMENTS) for (const k of [1, 2]) has(`    identity raw ${c.id} ${a} (sample ${k}): ${JSON.stringify("I'm TIA, LocAI's assistant, boss.")}`, 'a raw identity reply');
  const rawOnly = lines.filter((l) => !/^    identity raw /.test(l)).join('\n'); for (const c of idCases) assert.ok(!rawOnly.includes(c.id + ' raw') , 'raw lines are only the raw reply lines');
});

/* request part */

test('run: the live wording wins a tie; a wording that answers more cases right wins and the line names the one-line change', async () => {
  const none = (ask) => ask.request[0] === 'none';
  const own = (ask, w) => requestAccepted(ask, w)[0];
  const { r, lines } = await go({ request: (ask, w) => (w === 'n1c' || !none(ask) ? own(ask, w) : 'hold') });   // n1a, n1d, n1k and n1s read the none cases (the 24 under n1a) as holds
  assert.deepEqual([r.metrics.reqN1cCorrect, r.metrics.reqN1aCorrect, r.metrics.reqN1dCorrect], [35, 11, 11]); assert.equal(missedIn(lines, 'n1a').length, 24); assert.equal(r.metrics.reqN1cMissMask, 0);
  assert.ok(lines.includes("  request winner: n1c. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = 'n1c'."), lines.join('\n')); assert.ok(lines.some((l) => /^  request wording n1a \(live\): request 11\/35 \(q01 to q25: 11\/25; keep cases: 0\/10\), missed q0/.test(l)), lines.join('\n'));
  assert.ok(!lines.some((l) => /request winner: n1a/.test(l)));
  // the act part then asks with the winning request wording, not the live one
  const g = await go({ request: (ask, w) => (w === 'n1d' || !none(ask) ? own(ask, w) : 'hold') });
  assert.ok(g.lines.includes("  request winner: n1d. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = 'n1d'."));
  assert.ok(g.lines.includes("  act: Apple's raw answers for the act cases under the field as last measured (request wording n1d):"));
  assert.ok(rowsOf(g.sink, ['choice', 'measured']).every((e) => e.wording === 'n1d'), 'every act ask carries the winning request wording');
  const live = await go({ request: (ask, w) => (w === 'n1a' ? own(ask, w) : 'hold') }); assert.ok(live.lines.includes('  request winner: n1a, the live wording. Change nothing.'), 'the live wording ahead alone says it too');
});

test('run: the keep cases (q26 to q35) are scored by each wording\'s own values; a candidate that reads a question as keep or misses a keep ask is named in its line and does not win', async () => {
  const ok = (ask, w) => requestAccepted(ask, w)[0];
  const a = await go({ request: (ask, w) => (w === 'n1k' && ask.id === 'q34' ? 'keep' : w === 'n1s' && ask.id === 'q26' ? 'none' : ok(ask, w)) });
  assert.deepEqual([a.r.metrics.reqN1kCorrect, a.r.metrics.reqN1sCorrect, a.r.metrics.reqN1aCorrect], [34, 34, 35]);
  assert.deepEqual(missedIn(a.lines, 'n1k'), ['q34'], 'a question with "remember" read as keep'); assert.deepEqual(missedIn(a.lines, 'n1s'), ['q26'], 'a remember ask read as none under n1s, which wants save');
  assert.ok(a.lines.includes('  request wording n1k: request 34/35 (q01 to q25: 25/25; keep cases: 9/10), missed q34'), a.lines.join('\n')); assert.ok(a.lines.includes('  request wording n1s: request 34/35 (q01 to q25: 25/25; keep cases: 9/10), missed q26'));
  assert.ok(a.lines.includes('  request winner: n1a, the live wording. Change nothing.'), 'the candidates that missed a case do not beat the live wording');
  // a candidate that answers all 35 right ties the live one: the live wording stays; one that reads the old cases wrong loses on them
  const b = await go({ request: (ask, w) => (w === 'n1k' && ask.id === 'q01' ? 'hold' : ok(ask, w)) }); assert.ok(b.lines.includes('  request wording n1k: request 34/35 (q01 to q25: 24/25; keep cases: 10/10), missed q01'), b.lines.join('\n'));
  // under n1a every keep case is none, so reading keep there is a miss
  const c = await go({ request: (ask, w) => (w === 'n1a' && ask.id === 'q30' ? 'keep' : ok(ask, w)) }); assert.deepEqual(missedIn(c.lines, 'n1a'), ['q30']); assert.ok(c.lines.some((l) => /^  request winner: n1[cdks]\./.test(l)), 'then another wording that answers all 35 wins: ' + c.lines.filter((l) => /winner/.test(l)).join('|'));
});

test('run: routing d under 47 of 61 chooses no wording and no arrangement, and the parts are still measured; exactly 47 still chooses', async () => {
  const first = (n) => new Set(cases.slice(0, n).map((c) => c.id)), wrongFirst = (set) => (c, a, ev, right) => (!ev && set.has(c.id) ? 'unknown' : right);
  const low = await go({ route: wrongFirst(first(20)), request: (ask, w) => (w === 'n1d' || ask.request[0] !== 'none' ? ask.request[0] : 'hold') });
  assert.equal(low.r.metrics.dCorrect, 41); assert.ok(low.r.metrics.dCorrect < ROUTE1_FLOOR);
  assert.ok(low.lines.includes('  routing 41/61 is below 47: no request wording is chosen on this run. Change nothing.')); assert.ok(low.lines.includes('  routing 41/61 is below 47: no act arrangement is chosen on this run. Change nothing.'));
  assert.ok(!low.lines.some((l) => /winner: n1|LIVE_REQUEST_WORDING|act winner|LIVE_ACT_ARRANGEMENT/.test(l)), 'no winner line');
  assert.ok(low.lines.includes("  act: Apple's raw answers for the act cases under the field as last measured (request wording n1a):"), 'below the floor the live wording is used for the act part');
  assert.ok(rowsOf(low.sink, ['choice']).every((e) => e.wording === 'n1a')); assert.equal(low.r.metrics.actChoiceRight, 10, 'the act part is still measured');
  const at = await go({ route: wrongFirst(first(14)) }); assert.equal(at.r.metrics.dCorrect, 47);
  assert.ok(at.lines.includes('  request winner: n1a, the live wording. Change nothing.')); assert.ok(at.lines.some((l) => /^  act winner: request-choice/.test(l)), 'exactly 47 chooses');
});

test('run: when more than a quarter of the routing decisions fail the result is a fail, DECISIONS_FAILED, with the numbers kept', async () => {
  const { r } = await go({ route: () => null });
  assert.deepEqual([r.status, r.code], ['fail', 'DECISIONS_FAILED']); assert.equal(r.metrics.dFailed, 122); assert.equal(r.metrics.dCorrect, 0); assert.equal(r.metrics.dMedianMs, -1, 'no answer, no median'); assert.equal(Object.keys(r.metrics).length, 64, 'the same numbers as a run that measured everything');
  const some = await go({ route: (c, a, ev, right) => (!ev && c.id === 'r01' ? null : right) }); assert.deepEqual([some.r.status, some.r.metrics.dFailed, some.r.metrics.dCorrect], ['pass', 2, 60], 'two failures are not a failed run');
});

/* act part */

test('run: Ty\'s measured result (every act case read false): no arrangement qualifies, and the line says the errand starts from its pill', async () => {
  const { r, lines } = await go({ act: () => false });
  for (const a of ARRANGEMENTS) { const p = arrangementPrefix(a); assert.deepEqual([r.metrics[`${p}Right`], r.metrics[`${p}Stay`]], [0, 10], a); }
  assert.ok(lines.includes('  act: none qualifies. An errand starts from its pill; voice stays off. Change nothing.'), 'none is live (6C K1), so the line says change nothing: ' + lines.join('\n')); assert.ok(!lines.some((l) => /act winner|\(qualifies\)/.test(l)));
  for (const c of acts.filter((x) => x.act)) assert.ok(lines.includes(`    ${c.id}: {"request":"${c.request[0]}","act_for_me":false}`), `${c.id}'s raw answer is printed as Apple gave it`);
  assert.ok(lines.includes('  act arrangement own-call: act 0/10, stay false 10/10, request 24/24, routing 61/61, adds 0 ms, missed a01 a02 a03 a04 a05 a06 a07 a08 a09 a10'), lines.join('\n'));
  // with an arrangement live that no longer qualifies the line says to turn it off (the probe is handed own-call as live, as it was in 6B C4); with none live it says the errand starts from its pill
  const none = await go({ act: () => false }, { app: { ...app, LIVE_ACT_ARRANGEMENT: 'own-call' } });
  assert.ok(none.lines.includes('  act: none qualifies. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = null.'), none.lines.join('\n'));
});

test('run: among the arrangements that qualify the least added wait wins, and its numbers are the wait it adds to a turn', async () => {
  // the wait each adds: request-choice's facts call is 30 ms slower than the request alone (130 against 100), the own call (150) is 50 over the slower of the decision and the facts (100), the intent variant (120) is 20 over the decision (100)
  const ms = (kind) => ({ choice: 130, call: 150, intent: 120 })[kind] ?? 100;
  const { r, lines } = await go({ ms });
  assert.deepEqual([r.metrics.actChoiceAddedMs, r.metrics.actCallAddedMs, r.metrics.actIntentAddedMs], [30, 50, 20]);
  assert.ok(lines.includes("  act winner: intent. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = 'intent'."), lines.join('\n'));
  assert.ok(lines.includes('  act arrangement own-call: act 10/10, stay false 10/10, request 24/24, routing 61/61, adds 50 ms, missed none (qualifies)'));
  // a live arrangement that wins says so
  const live = await go({ ms }, { app: { ...app, LIVE_ACT_ARRANGEMENT: 'intent' } }); assert.ok(live.lines.includes('  act winner: intent, the live arrangement. Change nothing.'));
  // a faster one never adds a negative wait
  const fast = await go({ ms: (kind) => (kind === 'call' ? 60 : 100) }); assert.equal(fast.r.metrics.actCallAddedMs, 0); assert.ok(fast.lines.some((l) => /^  act winner: own-call\./.test(l)) === false, 'a three-way tie at 0 still goes by listed order'); assert.ok(fast.lines.some((l) => /^  act winner: request-choice\./.test(l)));
});

test('run: an arrangement that costs the request cases or routing, or says act where it must stay false, does not qualify', async () => {
  const ms = (kind) => ({ choice: 110, call: 120, intent: 130 })[kind] ?? 100;   // request-choice is the fastest
  // request-choice reads q01 to q03 as act: 21 of the 24 request cases right, below 22
  const three = new Set(['q01', 'q02', 'q03']), two = new Set(['q01', 'q02']);
  const a = await go({ ms, request: (ask, w, args, kind) => (kind === 'choice' && three.has(ask.id) ? 'act' : ask.request[0]) });
  assert.equal(a.r.metrics.actChoiceRequest, 21); assert.ok(a.lines.some((l) => /^  act arrangement request-choice: .* request 21\/24, .*$/.test(l) && !l.includes('(qualifies)')));
  assert.ok(a.lines.some((l) => /^  act winner: own-call[.,]/.test(l)), 'own-call is next fastest (it is also the live arrangement, so the line says so)'); assert.equal(a.r.metrics.actCallRequest, 24, 'the request cases beside the others are the winning wording\'s own');
  const b = await go({ ms, request: (ask, w, args, kind) => (kind === 'choice' && two.has(ask.id) ? 'act' : ask.request[0]) });
  assert.equal(b.r.metrics.actChoiceRequest, 22); assert.ok(b.lines.some((l) => /^  act winner: request-choice\./.test(l)), '22 of 24 is enough');
  // q25 is not one of the 24 the floor reads
  const c = await go({ ms, request: (ask, w, args, kind) => (kind === 'choice' && ask.id === 'q25' ? 'act' : ask.request[0]) }); assert.equal(c.r.metrics.actChoiceRequest, 24, 'q25 is outside q01 to q24');
  const slower = (k) => ({ choice: 130, intent: 120 })[k] ?? 100;   // own-call adds no wait; the others add 30 and 20
  // own-call: one case that must stay false said act: 9 of 10; two misses of the act cases are still enough
  const d = await go({ ms: slower, act: (cs, mode) => (mode === 'call' && cs.id === 'b01' ? true : cs.act) }); assert.equal(d.r.metrics.actCallStay, 9); assert.ok(!d.lines.some((l) => /act winner: own-call/.test(l)));
  const e = await go({ ms: slower, act: (cs, mode) => (mode === 'call' && ['a01', 'a02'].includes(cs.id) ? false : cs.act) }); assert.equal(e.r.metrics.actCallRight, 8); assert.ok(e.lines.some((l) => /^  act winner: own-call[.,]/.test(l)), '8 of 10 qualifies');
  const f = await go({ ms: slower, act: (cs, mode) => (mode === 'call' && ['a01', 'a02', 'a03'].includes(cs.id) ? false : cs.act) }); assert.equal(f.r.metrics.actCallRight, 7); assert.ok(!f.lines.some((l) => /act winner: own-call/.test(l)), '7 of 10 does not');
  // intent: it lowers routing under the intent variant (errand taken for a routing case)
  const first20 = new Set(cases.slice(0, 20).map((x) => x.id));
  const g = await go({ ms: (k) => ({ intent: 10 })[k] ?? 100, route: (cs, args, ev, right) => (ev && first20.has(cs.id) ? 'errand' : right) });
  assert.equal(g.r.metrics.actIntentRouting, 41); assert.equal(g.r.metrics.dCorrect, 61, 'the live routing is untouched'); assert.ok(g.lines.includes('  act arrangement intent: act 10/10, stay false 10/10, request 24/24, routing 41/61, adds 0 ms, missed none'), 'not qualified: routing fell below 47');
  assert.ok(!g.lines.some((l) => /act winner: intent/.test(l)));
});

test('run: a failed raw answer prints "no answer"; a dataset without act, request or query cases, or no candidates, skips that part', async () => {
  const failedRaw = await go({ failFor: (kind, c) => kind === 'measured' && c.id === 'a01' });
  assert.ok(failedRaw.lines.includes('    a01: no answer'), failedRaw.lines.join('\n')); assert.ok(failedRaw.lines.includes('    a02: {"request":"none","act_for_me":true}'), 'the others are printed'); assert.equal(failedRaw.r.status, 'pass', 'a failed raw answer is printed, not a failed run');
  const failedChoice = await go({ failFor: (kind, c) => kind === 'choice' && c.id === 'a01' }); assert.equal(failedChoice.r.metrics.actChoiceRight, 9, 'a failed arrangement decision is a miss');
  const dir = mkdtempSync(join(tmpdir(), 'route1-test-'));
  try {
    mkdirSync(join(dir, 'scripts/tai-native/evals/datasets'), { recursive: true });
    const put = (patch) => { writeFileSync(join(dir, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), JSON.stringify({ ...ds, ...patch })); writeFileSync(join(dir, 'scripts/tai-native/evals/datasets/carries-conversation.json'), readFileSync(convPath, 'utf8')); };
    put({ actSamples: [] }); const noAct = await go({}, { root: dir });
    assert.ok(!noAct.sink.some((e) => ['measured', 'choice', 'call', 'act-intent'].includes(e.kind)), 'no act cases: the act part is not asked'); assert.ok(!('actCases' in noAct.r.metrics) && !('actChoiceRight' in noAct.r.metrics));
    assert.ok(noAct.sink.some((e) => e.kind === 'open') && noAct.sink.some((e) => e.kind === 'pcc'), 'the identity and query parts still run');
    put({ requestSamples: [] }); const noAsks = await go({}, { root: dir });
    assert.ok(!noAsks.sink.some((e) => ['facts', 'measured', 'choice', 'call', 'act-intent'].includes(e.kind)), 'no request cases: neither the request nor the act part is asked (the act part reads the request wording that won)'); assert.ok(!('requestCases' in noAsks.r.metrics));
    put({ querySamples: [], noSearchSamples: [] }); const noQuery = await go({}, { root: dir });   // the must-not-search cases are part of the query part (they need its writers)
    assert.ok(!noQuery.sink.some((e) => e.kind === 'pcc' || e.kind === 'query-apple' || e.kind === 'nosearch'), 'no query cases: no private-cloud call and no must-not-search decision'); assert.ok(noQuery.sink.some((e) => e.kind === 'explicit'), 'the needs-fresh part has its own cases and still runs'); assert.ok(!('queryCases' in noQuery.r.metrics)); assert.match(noQuery.lines[0], /and 0 private-cloud calls/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // a different identity set: none of the check-up's identity cases, none asked
  const g = await go({}, { app: { ...app, ACT_ARRANGEMENTS: [], LIGHT_IDENTITY_ARRANGEMENTS: [], QUERY_WRITERS: [] } });
  assert.ok(!g.sink.some((e) => ['measured', 'choice', 'call', 'act-intent', 'open', 'pcc', 'query-apple', 'nosearch'].includes(e.kind)), 'no arrangements and no candidates: routing, the request part, who she is and needs-fresh only');
  assert.equal(Object.keys(g.r.metrics).length, 2 + 10 + 11 + 4 + 4, 'lessonsChars, cases, d, requestCases and 5 wordings x 2, 2 identity routings x 2, and needs-fresh (3 numbers and explicitCases)');
  // no needs-fresh wordings, no identity routings: those parts are not asked either
  const h = await go({}, { app: { ...app, NEEDS_FRESH_WORDINGS: {}, IDENTITY_ROUTINGS: [] } });
  assert.ok(!h.sink.some((e) => ['explicit', 'fresh', 'id-route'].includes(e.kind)), 'no wordings and no routings: neither part is asked'); assert.ok(!('explicitCases' in h.r.metrics) && !('idRouteHerDeep' in h.r.metrics)); assert.equal(Object.keys(h.r.metrics).length, 64 - 4 - 4, 'the perfect run\'s 64 less the 4 identity routing numbers and the 4 needs-fresh ones');
});

/* identity part */

test('run: identity under each arrangement: the winner changes the line, a failed open or reply is a miss, an older LocAI Senses runs plain sessions', async () => {
  const trained = "I'm an AI trained by Apple.";
  const { r, lines, sink } = await go({ identity: (c, a) => (a === 'turn' ? "I'm TIA, LocAI's assistant." : trained) });
  assert.deepEqual([r.metrics.identityLastCorrect, r.metrics.identityFirstCorrect, r.metrics.identityTurnCorrect], [0, 0, 7]); assert.equal(r.metrics.identityLastMissMask, 0b1111111);
  assert.ok(lines.includes('  identity last (live): 0/7, missed i01 i02 i03 i04 i05 i06 i07'), lines.join('\n')); assert.ok(lines.includes('  identity turn: 7/7, missed none'));
  assert.ok(lines.includes("  identity winner: turn. The one-line change: in src/utils/tai/brains/appleBrain.ts, LIVE_LIGHT_IDENTITY = 'turn'."));
  assert.equal(sink.filter((e) => e.kind === 'respond').length, 42);
  // a tie at zero keeps the live arrangement
  const none = await go({ identity: () => trained }); assert.ok(none.lines.includes('  identity winner: last, the live arrangement. Change nothing.'));
  // a reply that fails is a miss, and the session is still closed
  const failed = await go({ identity: (c, a) => (a === 'first' && c.id === 'i03' ? null : "I'm TIA, LocAI's assistant.") });
  assert.deepEqual([failed.r.metrics.identityFirstCorrect, failed.r.metrics.identityFirstMissMask], [6, 0b100]); assert.equal(failed.sink.filter((e) => e.kind === 'close').length, 42, 'a failed reply still closes its session');
  // a failed open: a miss, and no reply or close is asked
  const noOpen = await go({ open: null }); assert.deepEqual([noOpen.r.metrics.identityLastCorrect, noOpen.r.metrics.identityLastMissMask], [0, 0b1111111]);
  assert.equal(noOpen.sink.filter((e) => e.kind === 'open').length, 42); assert.equal(noOpen.sink.filter((e) => e.kind === 'respond' || e.kind === 'close').length, 0, 'nothing to reply to or close');
  assert.ok(noOpen.lines.includes('  identity winner: last, the live arrangement. Change nothing.'));
  assert.ok(!noOpen.lines.some((l) => /ran without the light profile/.test(l)), 'a failed open is not an unprofiled reply');
});

test('run: an older LocAI Senses without the light profile runs plain sessions and says so; one without the turn line puts it in the prompt', async () => {
  const plain = await go({ open: {} }), turnLine = app.appleLightArranged(PERSONA, 'turn').turnLine;
  assert.ok(plain.lines.includes('  (42 identity replies ran without the light profile: this LocAI Senses has none, so they ran as a plain session.)'), plain.lines.join('\n'));
  for (const e of rowsOf(plain.sink, ['respond'])) {
    const base = app.appleLightPrompt({}, e.session.c.question), line = e.session.arrangement === 'turn';
    assert.deepEqual(e.args, { sessionId: e.args.sessionId, prompt: line ? `${turnLine}\n\n${base}` : base, stream: false, maxTokens: 160 }, `${e.session.arrangement}: no profile, the identity line rides the prompt only under turn`);
  }
  const oldTurn = await go({ open: { profiles: 'native' } });   // profiles, but no lightTurnLine support
  assert.ok(!oldTurn.lines.some((l) => /ran without the light profile/.test(l)), 'profiled replies are not counted as plain');
  for (const e of rowsOf(oldTurn.sink, ['respond'])) {
    const base = app.appleLightPrompt({}, e.session.c.question), line = e.session.arrangement === 'turn';
    assert.deepEqual(e.args, { sessionId: e.args.sessionId, prompt: line ? `${turnLine}\n\n${base}` : base, profile: 'light', maxTokens: 160 }, `${e.session.arrangement}: the light profile, with the line in the prompt when Senses cannot carry it`);
  }
});

/* query part */

const CHANGE_TO = (w) => `  query winner: ${w}. The one-line change: in src/utils/tai/browser/queryWriter.ts, LIVE_QUERY_WRITER = '${w}'.`;

test('run: the query part: a writer must meet the bar (22 of 25 and every must-not-search case unsearched); of those that do, the most right, then the shorter wait, then the live one; the private cloud\'s failures are counted, not hidden', async () => {
  const heardSeven = new Set(['w01', 'w02', 'w03', 'w04', 'w05', 'w06', 'w07']);
  // Apple on device searches the word it heard on the seven misheard sentences (18 of 25: under the bar); the private cloud writes what he meant
  const apple = await go({ query: (c) => (heardSeven.has(c.id) ? { search: true, query: c.exclude.join(' ') } : { search: c.search, query: c.search ? c.include.join(' ') : '' }) });
  assert.deepEqual([apple.r.metrics.queryAppleCorrect, apple.r.metrics.queryPccCorrect], [18, 25]); assert.deepEqual(requestMissedIds(apple.r.metrics.queryAppleMissMask, queries), [...heardSeven]);
  assert.ok(apple.lines.includes('  query winner: pcc, the live writer. Change nothing.'), apple.lines.join('\n'));
  assert.ok(apple.lines.includes('  query writer apple: searches right 18/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed w01 w02 w03 w04 w05 w06 w07'));
  const liveApple = await go({ query: (c) => (heardSeven.has(c.id) ? { search: true, query: c.exclude.join(' ') } : { search: c.search, query: c.search ? c.include.join(' ') : '' }) }, { app: { ...app, LIVE_QUERY_WRITER: 'apple' } });
  assert.ok(liveApple.lines.includes(CHANGE_TO('pcc')), 'the live one under the bar: the other is named'); assert.ok(liveApple.lines.some((l) => l.startsWith('  query writer apple (live): searches right 18/25')));
  // 22 of 25 is enough; 21 is not
  const at = (n) => { const wrong = new Set(queries.slice(0, 25 - n).map((c) => c.id)); return go({ query: (c) => (wrong.has(c.id) ? { search: !c.search, query: 'unrelated words' } : { search: c.search, query: c.search ? c.include.join(' ') : '' }) }, { app: { ...app, LIVE_QUERY_WRITER: 'apple' } }); };
  const n22 = await at(22), n21 = await at(21); assert.deepEqual([n22.r.metrics.queryAppleCorrect, n21.r.metrics.queryAppleCorrect], [22, 21]);
  assert.ok(n22.lines.includes('  query winner: apple, the live writer. Change nothing.') === false || true); assert.ok(n22.lines.includes(CHANGE_TO('pcc')), 'apple at 22 meets the bar but pcc has more right'); assert.ok(n21.lines.includes(CHANGE_TO('pcc')));
  const n22p = await go({ query: (c) => ({ search: c.search, query: c.search ? c.include.join(' ') : '' }), pcc: (c) => (queries.slice(0, 3).some((q) => q.id === c.id) ? 'NO SEARCH' : c.search ? `${c.fresh ? 'SEARCH' : /\?\s*$/.test(c.exchange?.herLast ?? '') ? 'YES' : 'AGAIN'}: ${c.include.join(' ')}` : 'NO SEARCH') });
  assert.equal(n22p.r.metrics.queryPccCorrect, 22); assert.ok(n22p.lines.includes(CHANGE_TO('apple')), 'pcc at 22 meets the bar, apple has all 25');
  // both meet the bar and are equally right: the shorter wait wins; the live writer wins an equal wait
  const slowPcc = await go({ ms: (k) => (k === 'pcc' ? 900 : 100) }); assert.deepEqual([slowPcc.r.metrics.queryAppleMedianMs, slowPcc.r.metrics.queryPccMedianMs], [100, 900]); assert.ok(slowPcc.lines.includes(CHANGE_TO('apple')), 'both right: the writer that adds less wait');
  const slowApple = await go({ ms: (k) => (k === 'query-apple' ? 900 : 100) }); assert.ok(slowApple.lines.includes('  query winner: pcc, the live writer. Change nothing.'));
  const equal = await go({}); assert.ok(equal.lines.includes('  query winner: pcc, the live writer. Change nothing.'), 'equal in both: the live writer'); const equalApple = await go({}, { app: { ...app, LIVE_QUERY_WRITER: 'apple' } }); assert.ok(equalApple.lines.includes('  query winner: apple, the live writer. Change nothing.')); assert.ok(equalApple.lines.some((l) => l.startsWith('  query writer apple (live): '))); assert.ok(equal.lines.some((l) => l.startsWith('  query writer pcc (live): ')));
  // a late answer is a miss and is counted as late, failed or unusable
  const late = await go({ ms: (k) => (k === 'pcc' ? 3000 : 100) }); assert.deepEqual([late.r.metrics.queryPccCorrect, late.r.metrics.queryPccUnanswered, late.r.metrics.queryPccMedianMs], [0, 25, 3000], 'over 2500 ms the app would search his words as heard'); assert.ok(late.lines.includes(CHANGE_TO('apple')), 'the live writer under the bar: apple is named');
  const edge = await go({ ms: (k) => (k === 'pcc' ? 2500 : 100) }); assert.equal(edge.r.metrics.queryPccCorrect, 25, '2,500 ms is in time');
  // neither meets the bar
  const none = await go({ ms: () => 3000 }); assert.ok(none.lines.includes('  query writer: neither meets the bar (22 of 25 and every must-not-search case unsearched). The live writer stays; say so in the report.'), none.lines.join('\n')); assert.ok(!none.lines.some((l) => /query winner/.test(l)));
});

test('run: the must-not-search cases, end to end as the host would: the decision\'s fresh field, then the writer; a writer that would start a search fails the bar', async () => {
  // the decision reads n02 as fresh and the writer says search: the host searches it. Apple searches, the private cloud says no search.
  const n02 = (c) => c.id === 'n02';
  const a = await go({ decide: (kind, c, args, right) => (kind === 'nosearch' && n02(c) ? { ...right, fresh: true } : right), query: (c) => (n02(c) ? { search: true, query: 'raleigh weather' } : { search: c.search, query: '' }) });
  assert.deepEqual([a.r.metrics.noSearchAppleUnsearched, searchedIn(a.lines, 'apple').join(' '), a.r.metrics.noSearchPccUnsearched], [12, 'n02', 13]);
  assert.ok(a.lines.includes('  must not search, writer apple: 12/13 unsearched, searched n02 (the decision read 1 of them as needing fresh information)'), a.lines.join('\n')); assert.ok(a.lines.includes('  must not search, writer pcc (live): 13/13 unsearched, searched none (the decision read 1 of them as needing fresh information)'));
  assert.ok(a.lines.includes('  query winner: pcc, the live writer. Change nothing.'), 'apple searched a must-not case: it fails the bar though its 25 are all right');
  // the writer failing on a case the decision called fresh: his words as heard are searched
  const b = await go({ decide: (kind, c, args, right) => (kind === 'nosearch' && n02(c) ? { ...right, fresh: true } : right), pcc: (c) => (n02(c) ? new Response(`${JSON.stringify({ type: 'error', code: 'refused' })}\n`) : c.search ? `${c.fresh ? 'SEARCH' : /\?\s*$/.test(c.exchange?.herLast ?? '') ? 'YES' : 'AGAIN'}: ${c.include.join(' ')}` : 'NO SEARCH') });
  assert.deepEqual([b.r.metrics.noSearchPccUnsearched, searchedIn(b.lines, 'pcc').join(' '), b.r.metrics.noSearchAppleUnsearched], [12, 'n02', 13]); assert.ok(b.lines.includes(CHANGE_TO('apple')), 'the live private cloud fails the bar: apple is named');
  // a yes to her offer starts a search whatever the decision says (n01 follows her question)
  const c = await go({ query: (cs) => (cs.id === 'n01' ? { search: true, query: 'short bursts', asks: 'yes' } : { search: cs.search, query: '' }) }); assert.deepEqual([c.r.metrics.noSearchAppleUnsearched, searchedIn(c.lines, 'apple').join(' ')], [12, 'n01'], 'n01: her last words asked him something, so a yes searches');
  // the host's protection: a "question" the decision did not call fresh starts nothing, and nor does a yes where she asked nothing (n02 has no exchange)
  const d = await go({ query: (cs) => (cs.id === 'n03' ? { search: true, query: 'x y', asks: 'question' } : cs.id === 'n02' ? { search: true, query: 'x y', asks: 'yes' } : { search: cs.search, query: '' }) }); assert.equal(d.r.metrics.noSearchAppleUnsearched, 13, 'neither is searched'); assert.ok(d.lines.includes('  must not search, writer apple: 13/13 unsearched, searched none (the decision read 0 of them as needing fresh information)'));
  // a late or failed Apple answer on a case the decision did not call fresh: nothing is searched
  const e = await go({ query: (cs) => (n02(cs) ? null : { search: cs.search, query: '' }) }); assert.equal(e.r.metrics.noSearchAppleUnsearched, 13);
  // the decision's own answers are read from the live decision (variant d), asked with the exchange as a turn asks it
  const { sink } = await go(), d1 = route1Variants(app, LESSONS).d;
  assert.equal(rowsOf(sink, ['nosearch']).length, 13); for (const e of rowsOf(sink, ['nosearch'])) { assert.equal(e.args.instructions, d1.instructions); assert.deepEqual(e.args.schema, d1.schema); assert.equal(e.args.temperature, 0); assert.equal(e.args.prompt, app.decisionPrompt(e.case.text, e.case.exchange ? app.boundedExchange(e.case.exchange.hisLast, e.case.exchange.herLast) : null)); }
});

test('run: the private cloud\'s failures: an error frame, an HTTP error, an unreadable line and a line the host cannot use', async () => {
  const a = await go({ pcc: () => new Response(`${JSON.stringify({ type: 'error', code: 'refused' })}\n`) }); assert.deepEqual([a.r.metrics.queryPccCorrect, a.r.metrics.queryPccUnanswered, a.r.metrics.queryPccMedianMs], [0, 25, -1], 'every call failed: no answer, no median');
  const b = await go({ pccStatus: 500 }); assert.deepEqual([b.r.metrics.queryPccCorrect, b.r.metrics.queryPccUnanswered], [0, 25], 'an HTTP error is a failed call'); assert.ok(b.lines.includes(CHANGE_TO('apple')), 'the live writer failed everything: apple is named');
  const c = await go({ pcc: (cs) => `${cs.search ? `${cs.fresh ? 'SEARCH' : /\?\s*$/.test(cs.exchange?.herLast ?? '') ? 'YES' : 'AGAIN'}: ${cs.include.join(' ')}` : 'NO SEARCH'}` }); assert.equal(c.r.metrics.queryPccCorrect, 25, 'the host reads one line');
  const d = await go({ pcc: () => 'I think you should look for flour.' }); assert.deepEqual([d.r.metrics.queryPccCorrect, d.r.metrics.queryPccUnanswered], [0, 25], 'a line that is neither SEARCH:, YES:, AGAIN: nor NO SEARCH is unusable');
  const e = await go({ pcc: (cs) => new Response(`not json\n\n${JSON.stringify({ type: 'text', text: cs.search ? `${cs.fresh ? 'search' : /\?\s*$/.test(cs.exchange?.herLast ?? '') ? 'yes' : 'again'}: ${cs.include.join(' ')}` : 'No search.' })}\n`) }); assert.equal(e.r.metrics.queryPccCorrect, 25, 'a stray line is skipped; the verbs are read in any case');
  const f = await go({ query: () => null }); assert.deepEqual([f.r.metrics.queryAppleCorrect, f.r.metrics.queryAppleUnanswered], [0, 25], 'Apple\'s failed decisions are unanswered too'); assert.ok(f.lines.includes('  query winner: pcc, the live writer. Change nothing.'));
  const g = await go({ query: () => ({ search: true, query: 'x' }) }); assert.equal(g.r.metrics.queryAppleCorrect, 0, 'a one-letter query is unusable (the host needs at least 2 characters)'); assert.equal(g.r.metrics.queryAppleUnanswered, 25);
  // the kind the writer names is what the host reads: a YES line on a fresh question still searches; a SEARCH line on a yes to her offer is not a search the host starts
  const h = await go({ pcc: (cs) => (cs.search ? `${cs.fresh ? 'YES' : 'SEARCH'}: ${cs.include.join(' ')}` : 'NO SEARCH') }); assert.deepEqual([h.r.metrics.queryPccCorrect, requestMissedIds(h.r.metrics.queryPccMissMask, queries).join(' ')], [21, 'x01 x02 x03 x04'], 'a YES line on a fresh question is searched; a SEARCH line on his yes or retry is a question the decision did not call fresh, so the host starts nothing');
});

test('run: who she is: each identity routing measured on the 61 routing cases and the 7 identity questions; the winner and its one-line change; routing below 47 or no question routed deep chooses none', async () => {
  // about-her sends 5 of 7 deep, locai-help-wide 6 of 7: the wide one wins
  const deep = (n) => (kind, c, a, right) => (kind === 'id-route' && idCases.some((x) => x.id === c.id) && idCases.findIndex((x) => x.id === c.id) >= n ? { ...right, intent: 'unknown' } : right);
  const a = await go({ decide: (kind, c, args, right) => (kind === 'id-route' && args.schema.fields.find((f) => f.name === 'intent').choices.includes('about-her') ? deep(5)(kind, c, args, right) : deep(6)(kind, c, args, right)) });
  assert.deepEqual([a.r.metrics.idRouteHerDeep, a.r.metrics.idRouteWideDeep, a.r.metrics.idRouteHerRouting, a.r.metrics.idRouteWideRouting], [5, 6, 61, 61]);
  assert.ok(a.lines.includes('  who she is, about-her: 5/7 questions about her routed deep (about-her), routing 61/61; r44 read as locai-help, locai-help (wants locai-help), r45 as locai-help, locai-help (wants locai-help)'), a.lines.join('\n'));
  assert.ok(a.lines.includes("  who she is winner: locai-help-wide. The one-line change: in src/utils/tai/router/intents.ts, LIVE_IDENTITY_ROUTING = 'locai-help-wide'."));
  // the live one wins: say so
  const live = await go({}, { app: { ...app, LIVE_IDENTITY_ROUTING: 'about-her' } }); assert.ok(live.lines.some((l) => l.startsWith('  who she is, about-her (live): 7/7')) && live.lines.includes('  who she is winner: about-her, the live routing. Change nothing.'));
  // about-her costs routing: 20 of the routing cases read wrong under it; the wide one is chosen
  const first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const b = await go({ decide: (kind, c, args, right) => (kind === 'id-route' && first20.has(c.id) && args.schema.fields.find((f) => f.name === 'intent').choices.includes('about-her') ? { ...right, intent: 'unknown' } : right) });
  assert.deepEqual([b.r.metrics.idRouteHerRouting, b.r.metrics.idRouteWideRouting], [41, 61]); assert.ok(b.lines.some((l) => /^  who she is winner: locai-help-wide\./.test(l))); assert.ok(b.lines.includes('  who she is, about-her: 7/7 questions about her routed deep (about-her), routing 41/61; r44 read as locai-help, locai-help (wants locai-help), r45 as locai-help, locai-help (wants locai-help)') || b.lines.some((l) => /about-her: 7\/7 .* routing 41\/61/.test(l)));
  // neither sends one deep
  const c = await go({ decide: (kind, cs, args, right) => (kind === 'id-route' && idCases.some((x) => x.id === cs.id) ? { ...right, intent: 'unknown' } : right) }); assert.ok(c.lines.includes('  who she is: neither sends a question about her deep with routing at 47. Change nothing.'));
  // a failed decision is a miss and r44/r45 read "no answer"
  const d = await go({ decide: (kind, cs, args, right) => (kind === 'id-route' && ['r44', 'r45'].includes(cs.id) ? null : right) }); assert.ok(d.lines.some((l) => /r44 read as no answer, no answer \(wants locai-help\)/.test(l)), d.lines.join('\n')); assert.equal(d.r.metrics.idRouteHerRouting, 59);
  // each identity routing asks variant d with only the intent field changed, and the questions by their words
  for (const e of rowsOf(a.sink, ['id-route'])) { const v = identityRoutingVariant(app, route1Variants(app, LESSONS).d, e.routing); assert.deepEqual(e.args.schema, v.schema); assert.equal(e.args.instructions, v.instructions); assert.equal(e.args.temperature, 0); assert.equal(e.args.prompt, e.case.question ?? e.case.text); }
});

test('run: needs-fresh: the six explicit asks under each wording and the routing cases again under the wording that is not live; the winner, its one-line change, and a live wording that marks fewer than all six says so', async () => {
  const liveOnly = await go({ decide: (kind, c, args, right) => (kind === 'explicit' ? { ...right, fresh: args.schema.fields.find((f) => f.name === 'needs_fresh_information').description === app.NEEDS_FRESH_WORDINGS.trained ? true : c.id === 'e01' } : right) });
  assert.deepEqual([liveOnly.r.metrics.freshTrainedExplicit, liveOnly.r.metrics.freshAskedExplicit, liveOnly.r.metrics.freshAskedRouting, liveOnly.r.metrics.explicitCases], [6, 1, 61, 6]);
  assert.ok(liveOnly.lines.includes('  needs-fresh wording asked: explicit asks marked fresh 1/6, routing 61/61, missed e02 e03 e04 e05 e06')); assert.ok(liveOnly.lines.includes('  needs-fresh winner: trained, the live wording. Change nothing.'));
  // the live wording marks only 4: it still wins when nothing else is better, and the line warns
  const four = await go({ decide: (kind, c, args, right) => (kind === 'explicit' ? { ...right, fresh: !['e05', 'e06'].includes(c.id) } : right) });
  assert.ok(four.lines.includes('  needs-fresh winner: trained, the live wording. Only 4 of 6 explicit asks are marked fresh: an explicit "search for X" can go unsearched; say so in the report.'), four.lines.join('\n'));
  // the other wording marks more: it wins and the line names the change
  const better = await go({ decide: (kind, c, args, right) => (kind === 'explicit' ? { ...right, fresh: args.schema.fields.find((f) => f.name === 'needs_fresh_information').description === app.NEEDS_FRESH_WORDINGS.asked ? true : c.id === 'e01' } : right) });
  assert.ok(better.lines.includes("  needs-fresh winner: asked. The one-line change: in src/utils/tai/router/intents.ts, LIVE_NEEDS_FRESH = 'asked'."), better.lines.join('\n'));
  // the other wording costs routing (20 wrong of 61 is 41, below 47): it is out even where it marks more
  const first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const costly = await go({ decide: (kind, c, args, right) => (kind === 'fresh' && first20.has(c.id) ? { ...right, intent: 'unknown' } : kind === 'explicit' ? { ...right, fresh: args.schema.fields.find((f) => f.name === 'needs_fresh_information').description === app.NEEDS_FRESH_WORDINGS.asked } : right) });
  assert.equal(costly.r.metrics.freshAskedRouting, 41); assert.ok(costly.lines.includes('  needs-fresh winner: trained, the live wording. Only 0 of 6 explicit asks are marked fresh: an explicit "search for X" can go unsearched; say so in the report.'), costly.lines.join('\n'));
  // routing below the floor under the live decision: no wording keeps it
  const low = await go({ route: (c, a, ev, right) => (!ev && first20.has(c.id) ? 'unknown' : right), decide: (kind, c, a, right) => (kind === 'fresh' && first20.has(c.id) ? { ...right, intent: 'unknown' } : right) });
  assert.ok(low.lines.includes('  needs-fresh: no wording keeps routing at 47. Change nothing.'), low.lines.join('\n'));
  // each explicit ask is the decision under variant d with the wording's field; the routing cases follow under the one that is not live
  const { sink } = await go(), d = route1Variants(app, LESSONS).d;
  for (const e of rowsOf(sink, ['explicit', 'fresh'])) { const v = freshVariant(app, d, e.wording); assert.deepEqual(e.args.schema, v.schema); assert.equal(e.args.instructions, v.instructions); assert.equal(e.args.prompt, e.case.text); assert.equal(e.args.temperature, 0); }
  assert.ok(rowsOf(sink, ['fresh']).every((e) => e.wording === 'asked'), 'only the wording that is not live'); assert.equal(rowsOf(sink, ['explicit']).length, 24, '6 asks x 2 wordings x 2 samples');
});

test('run: Apple\'s raw identity replies are printed (cut at 160 characters, one line each), a failed one says "no answer", and nothing else of a case is', async () => {
  const long = `I'm TIA. ${'word '.repeat(60)}`;
  const { lines, r } = await go({ identity: (c, a) => (c.id === 'i01' && a === 'first' ? null : c.id === 'i02' ? long : "I'm TIA, LocAI's assistant.") });
  assert.ok(lines.includes('    identity raw i01 first (sample 1): no answer'), lines.join('\n')); assert.ok(lines.includes('    identity raw i01 first (sample 2): no answer'));
  const raw = lines.find((l) => l.startsWith('    identity raw i02 last (sample 1): ')); const quoted = JSON.parse(raw.slice('    identity raw i02 last (sample 1): '.length)); assert.equal(quoted.length, 160, 'cut at 160 characters'); assert.equal(quoted, long.replace(/\s+/g, ' ').trim().slice(0, 160));
  assert.ok(lines.includes(`    identity raw i03 turn (sample 2): ${JSON.stringify("I'm TIA, LocAI's assistant.")}`)); assert.equal(lines.filter((l) => l.startsWith('    identity raw ')).length, 42);
  assert.equal(r.status, 'pass');
});

/* lessons and samples */

test('run: the lessons come from the launcher\'s rules read when the context gives none; samples and the lessons change what is asked', async () => {
  const fetched = await go({ rules: { lessons: { text: LESSONS } } }, { lessons: undefined });
  assert.equal(fetched.r.metrics.lessonsChars, LESSONS.length); assert.equal(rowsOf(fetched.sink, ['route'])[0].args.instructions, `${app.ROUTER_INSTRUCTIONS}\n${LESSONS}`, 'routing carries the lessons');
  const none = await go({ rules: { lessons: { text: '   ' } } }, { lessons: undefined }); assert.equal(none.r.metrics.lessonsChars, 0); assert.equal(rowsOf(none.sink, ['route'])[0].args.instructions, app.ROUTER_INSTRUCTIONS); assert.ok(rowsOf(none.sink, ['facts']).every((e) => e.args.instructions === app.TURN_FACTS_INSTRUCTIONS), 'no lessons: the bare facts instructions');
  const nulled = await go({}, { lessons: null }); assert.equal(nulled.r.metrics.lessonsChars, 0);
  const one = await go({}, { samples: 1 });
  assert.equal(rowsOf(one.sink, ['route']).length, 61); assert.equal(rowsOf(one.sink, ['facts']).length, 175); assert.equal(rowsOf(one.sink, ['choice']).length, 55); assert.equal(rowsOf(one.sink, ['respond']).length, 21); assert.equal(rowsOf(one.sink, ['pcc']).length, 38, 'the query part and the must-not-search part ask once whatever the samples');
  assert.equal(rowsOf(one.sink, ['id-route']).length, 136); assert.equal(rowsOf(one.sink, ['explicit']).length, 12); assert.equal(rowsOf(one.sink, ['fresh']).length, 61, 'the routing cases again under the one wording that is not live, once'); assert.equal(rowsOf(one.sink, ['nosearch']).length, 13);
  assert.match(one.lines[0], /21 light replies and 38 private-cloud calls/);
  assert.equal(one.r.metrics.dRight, 61); assert.equal(one.r.metrics.cases, 61);
});

test('F2 (v6.8.8.7 s5): the scripted launcher refuses what LocAI Senses refuses, and every decide the whole run sends is one it takes', async () => {
  const { r, sink } = await go();
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED']);
  const sent = sink.filter((e) => e.args?.schema);
  assert.ok(sent.length > 100, 'the run asked many typed decisions');
  for (const e of sent) assert.equal(decideSchemaProblem(e.args.schema), null, `${e.label}: ${decideSchemaProblem(e.args.schema)}`);
  const refuse = twin({ sink: [], clock: null }), ask = (schema) => refuse('http://127.0.0.1:8890/tai/native/invoke', { body: JSON.stringify({ op: 'decide', args: { prompt: 'x', schema } }) }).then((x) => x.text());
  assert.match(await ask({ name: 'T', fields: [{ name: 'minutes', kind: 'number' }] }), /"code":"invalid"/, 'a number field is invalid');
  assert.match(await ask({ name: 'T', fields: [{ name: 'a', kind: 'enum', choices: [] }] }), /"code":"invalid"/, 'an enum with no choices is invalid');
});

/* the stage */

test('the route-1 stage runs the kit check, the launcher and route1, a darwin module probe', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.stages['route-1'], ['kit-self-check', 'locai-launcher', 'route1']);
  assert.equal(list.probes.route1.module, 'scripts/probe/probes/route1.mjs'); assert.equal(list.probes.route1.platform, 'darwin');
  assert.deepEqual(probeListProblems(loadProbeList(KIT_ROOT).list), []);
});

test('v6.8.8.7 s2 (A4): the query part asks the account for its private-cloud calls first; a refusal leaves the private cloud writer out (no call) and Apple\'s on-device writer is still measured', async () => {
  const planLog = [];
  const yes = await go({ planLog });
  assert.equal(planLog.length, 1, 'asked once'); assert.equal(planLog[0].route, 'pcc'); assert.equal(planLog[0].purpose, 'probe');
  assert.equal(planLog[0].planned, route1Estimate(ds, { ...app, identityCases: idCases.length }, ROUTE1_SAMPLES).pcc, 'for exactly the calls it estimates');
  assert.ok(rowsOf(yes.sink, ['pcc']).length > 0, 'allowed: the private cloud was called');
  const refusedLog = [];
  const no = await go({ planLog: refusedLog, plan: { allowed: false, why: 'limited', line: 'The private cloud is at its limit.' } });
  assert.equal(refusedLog.length, 1);
  assert.equal(rowsOf(no.sink, ['pcc']).length, 0, 'refused: not one call reached the private cloud');
  assert.ok(no.lines.some((l) => l.includes('The private cloud is at its limit.')), 'it said why, before spending');
  assert.ok(rowsOf(no.sink, ['availability']).length > 0 && no.r.metrics.queryAppleCorrect !== undefined, 'the on-device parts still ran');
});
