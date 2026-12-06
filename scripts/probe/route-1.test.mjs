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
  ROUTE1_FLOOR, REQUEST_FLOOR, REQUEST_FLOOR_CASES, ACT_RIGHT_MIN, ACT_STAY_MIN, ROUTE1_VARIANTS, ROUTE1_MEASURED, ROUTE1_SAMPLES, QUERY_SAMPLES, SECONDS_PER_DECISION, SECONDS_PER_IDENTITY,
} from './probes/route1.mjs';
import { buildReceipt, sanitizeResult } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const app = await appCode(root);
const dsPath = join(root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), convPath = join(root, 'scripts/tai-native/evals/datasets/carries-conversation.json');
const ds = JSON.parse(readFileSync(dsPath, 'utf8')), conv = JSON.parse(readFileSync(convPath, 'utf8'));
const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
const asks = ds.requestSamples, acts = ds.actSamples, queries = ds.querySamples;
const idCases = conv.samples.filter((s) => s.kind === 'identity');
const LESSONS = "Lessons: a question about today's news is a web lookup.";
const BASE_UNKNOWN = cases.filter((c) => c.intent === 'unknown').length * ROUTE1_SAMPLES;   // the dataset's own `unknown` cases, every sample
const RECEIPT_METRICS_MAX = 64;   // a receipt carries at most 64 numbers (receipt.mjs)
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const names = (v) => v.schema.fields.map((f) => f.name);
const WORDINGS = Object.keys(app.REQUEST_WORDINGS), ARRANGEMENTS = [...app.ACT_ARRANGEMENTS], ID_ARRANGEMENTS = [...app.LIGHT_IDENTITY_ARRANGEMENTS], WRITERS = [...app.QUERY_WRITERS];
const REQUESTS = ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume'];
const PERSONA = app.personaFor(app.BRAIN_MANIFESTS['apple-intelligence']).text;
const REQUEST_ACT_LINE = app.requestFieldFor('n1a', 'request-choice').description.slice(app.REQUEST_WORDINGS.n1a.length + 1);

/* ── the datasets ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('the dataset is the check-up\'s 61 routing cases', () => {
  assert.equal(cases.length, 61); assert.equal(cases[0].id, 'r01'); assert.equal(cases.at(-1).id, 'r61');
});

test('the request dataset: 25 cases (14 none), unique ids, every value a real request, and the cases the kickoffs name, q25 last', () => {
  assert.equal(asks.length, 25, `${asks.length} request cases`);
  assert.deepEqual(asks.map((c) => c.id), Array.from({ length: 25 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`), 'q01 to q25 in order');
  assert.equal(new Set(asks.map((c) => c.id)).size, asks.length, 'ids are unique');
  for (const c of asks) {
    assert.ok(Array.isArray(c.request) && c.request.length === 1, `${c.id}: one allowed value`);
    assert.ok(REQUESTS.includes(c.request[0]), `${c.id}: ${c.request[0]} is one of the real requests (act is no request case)`);
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`); assert.ok(typeof c.why === 'string' && c.why.trim(), `${c.id} has a why`);
    if (c.exchange) assert.ok(typeof c.exchange.reply === 'string' && c.exchange.reply, `${c.id}: an exchange has her reply`);
  }
  const none = asks.filter((c) => c.request[0] === 'none');
  assert.equal(none.length, 14, 'the 13 none cases of session 5A and q25'); assert.ok(none.length * 2 >= asks.length, `${none.length} of ${asks.length} are none`);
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
  const all = [...cases, ...asks, ...acts, ...queries].map((c) => c.text);
  assert.equal(new Set(all).size, all.length, 'no two cases share their text (the scripted twin finds each case by it)');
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

test('R7: the wordings are n1a (live), n1c and n1d; n1c and n1d differ from n1a only in the hold and waiting descriptions; wordingPrefix names three keys', () => {
  assert.deepEqual(WORDINGS, ['n1a', 'n1c', 'n1d']); assert.equal(app.LIVE_REQUEST_WORDING, 'n1a'); assert.equal(app.REQUEST_FIELD.description, app.REQUEST_WORDINGS.n1a);
  assert.deepEqual(WORDINGS.map(wordingPrefix), ['reqN1a', 'reqN1c', 'reqN1d']); assert.equal(new Set(WORDINGS.map((w) => app.REQUEST_WORDINGS[w])).size, 3, 'three different wordings');
  const sentence = (t, from, to) => t.slice(t.indexOf(from), to ? t.indexOf(to) : undefined);
  const n1a = app.REQUEST_WORDINGS.n1a, parts = (t) => ({ none: sentence(t, 'none:', ' hold:'), resume: sentence(t, 'resume:', ' deeper:'), deeper: sentence(t, 'deeper:', ' qwen:'), qwen: sentence(t, 'qwen:', ' waiting:'), save: sentence(t, 'save:') });
  for (const w of ['n1c', 'n1d']) { const t = app.REQUEST_WORDINGS[w]; assert.notEqual(t, n1a); assert.deepEqual(parts(t), parts(n1a), `${w}: none, resume, deeper, qwen and save are n1a's word for word`); assert.ok(t.startsWith(sentence(n1a, 'What', ' none:')), `${w} opens as n1a does`); }
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1c, 'hold:', ' resume:'), sentence(n1a, 'hold:', ' resume:'), 'n1c describes hold in its own words');
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1d, 'hold:', ' resume:'), sentence(n1a, 'hold:', ' resume:'), 'n1d describes hold in its own words');
  assert.equal(sentence(app.REQUEST_WORDINGS.n1d, 'waiting:', ' save:'), sentence(n1a, 'waiting:', ' save:'), 'n1d keeps n1a\'s waiting sentence');
  assert.notEqual(sentence(app.REQUEST_WORDINGS.n1c, 'waiting:', ' save:'), sentence(n1a, 'waiting:', ' save:'), 'n1c describes waiting in its own words');
  assert.equal(sentence(app.REQUEST_WORDINGS.n1c, 'hold:', ' resume:').includes('is none'), true, 'n1c says what is none under hold'); assert.ok(app.REQUEST_WORDINGS.n1d.includes('(no question, request or news)'), 'n1d: hold is a message with nothing of its own');
  assert.equal(ROUTE1_FLOOR, 47); assert.equal(REQUEST_FLOOR, 22); assert.equal(REQUEST_FLOOR_CASES, 24); assert.deepEqual([ACT_RIGHT_MIN, ACT_STAY_MIN], [8, 10]);
  assert.deepEqual(requestMissedIds(0, asks), []); assert.deepEqual(requestMissedIds(0b101, asks), ['q01', 'q03']); assert.deepEqual(requestMissedIds((1 << 24) | 1, asks.slice(0, 31)), ['q01', 'q25']);
});

test('route1RequestMetrics: a case is right when every sample is its request; the miss mask names the others; the prefix names the keys', () => {
  const rowsFor = (pick) => asks.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, request: pick(c, s) })));
  assert.deepEqual(route1RequestMetrics(rowsFor((c) => c.request[0]), asks), { requestCases: 25, requestCorrect: 25, requestMissMask: 0 });
  const some = route1RequestMetrics(rowsFor((c, s) => (c.id === 'q01' && s === 1 ? 'hold' : c.id === 'q03' ? 'hold' : c.request[0])), asks);
  assert.deepEqual([some.requestCorrect, some.requestMissMask], [23, 0b101], 'q01 wrong on one sample, q03 on both'); assert.deepEqual(requestMissedIds(some.requestMissMask, asks), ['q01', 'q03']);
  const failed = route1RequestMetrics(rowsFor((c) => c.request[0]).map((r) => (r.id === 'q02' ? { ...r, ok: false, request: null } : r)), asks); assert.deepEqual([failed.requestCorrect, failed.requestMissMask], [24, 0b10], 'a failed decision is a miss');
  assert.deepEqual(route1RequestMetrics([], asks), { requestCases: 25, requestCorrect: 0, requestMissMask: (2 ** 25 - 1) >>> 0 }, 'no rows: every case missed');
  assert.deepEqual(route1RequestMetrics(rowsFor((c) => c.request[0]), asks, 'reqN1c'), { reqN1cCases: 25, reqN1cCorrect: 25, reqN1cMissMask: 0 });
  assert.equal(route1RequestMetrics(rowsFor(() => 'none'), asks).requestCorrect, 14, 'answering none to everything is right only on the 14 none cases');
  assert.equal(route1RequestMetrics(rowsFor((c) => (c.id === 'q25' ? 'act' : c.request[0])), asks).requestCorrect, 24, 'an `act` answer is never a request case\'s value');
  assert.equal(maskOf(asks, [asks[0], asks[24]]), ((1 << 24) | 1) >>> 0, 'maskOf names cases by position');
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

test('R5: the arrangements are request-choice, own-call and intent, none live; the act field as measured is only for the raw answers', () => {
  assert.deepEqual(ARRANGEMENTS, ['request-choice', 'own-call', 'intent']); assert.equal(app.LIVE_ACT_ARRANGEMENT, null, 'none is live until Ty\'s route-1 picks one');
  assert.deepEqual(ARRANGEMENTS.map(arrangementPrefix), ['actChoice', 'actCall', 'actIntent']); assert.equal(arrangementPrefix('other'), 'actOther');
  assert.equal(app.ACT_REQUEST_CHOICE, 'act'); assert.equal(app.ERRAND_INTENT, 'errand'); assert.equal(app.ACT_FIELD_AS_MEASURED.name, 'act_for_me'); assert.equal(app.ACT_FIELD_AS_MEASURED.kind, 'boolean'); assert.equal(app.ACT_FIELD_NAME, 'act_for_me');
  assert.equal(app.ACT_CALL.schema.fields[0].name, 'act_for_me'); assert.equal(app.ACT_CALL.schema.name, 'TaiTurnAct');
});

test('factsSchemaIn: swaps the request field for the wording and arrangement, copies, and adds the measured act field last only when asked (R5)', () => {
  for (const w of WORDINGS) for (const ex of [null, { said: 'a', reply: 'b' }]) {
    const base = app.turnFactsSchema(!!ex), sch = factsSchemaIn(app, w, ex);
    assert.equal(sch.name, 'TaiTurnFacts'); assert.deepEqual(names({ schema: sch }), names({ schema: base }), 'without an arrangement the schema is the turn facts');
    const f = sch.fields.find((x) => x.name === 'request');
    assert.equal(f.description, app.REQUEST_WORDINGS[w], w); assert.deepEqual(f.choices, REQUESTS, 'no act choice without the arrangement'); assert.notEqual(f.choices, app.REQUEST_FIELD.choices, 'the choices are a copy');
    for (const g of sch.fields.filter((x) => x.name !== 'request')) assert.deepEqual(g, base.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
    const choice = factsSchemaIn(app, w, ex, 'request-choice').fields.find((x) => x.name === 'request');
    assert.deepEqual(choice.choices, [...REQUESTS, 'act'], 'request-choice adds the act choice last'); assert.equal(choice.description, `${app.REQUEST_WORDINGS[w]} ${REQUEST_ACT_LINE}`); assert.match(choice.description, /act: he asks her to carry out a task/);
    for (const a of ['own-call', 'intent']) assert.deepEqual(factsSchemaIn(app, w, ex, a), sch, `${a} leaves the turn facts as they are (its question is asked elsewhere)`);
    const measured = factsSchemaIn(app, w, ex, null, true);
    assert.deepEqual(names({ schema: measured }), [...names({ schema: sch }), 'act_for_me'], 'the measured field comes last, after the request and any exchange field'); assert.deepEqual(measured.fields.at(-1), app.ACT_FIELD_AS_MEASURED); assert.notEqual(measured.fields.at(-1), app.ACT_FIELD_AS_MEASURED, 'a copy');
    assert.deepEqual(measured.fields.find((x) => x.name === 'request').choices, REQUESTS, 'the raw answers are asked with the request field as before');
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
const qs = (o) => ({ id: 'x', search: true, include: ['flour'], exclude: ['flowers'], ...o });
const qRow = (o) => ({ writer: 'apple', id: 'x', ok: true, ms: 100, written: { search: true, query: 'best bread flour' }, ...o });

test('queryRight: within the bound, no search where none is asked, else a search that holds every include word and none of the exclude words', () => {
  assert.equal(app.QUERY_WRITER_MS, BOUND); assert.deepEqual(WRITERS, ['apple', 'pcc']);
  assert.equal(queryRight(qs({}), qRow({}), BOUND), true); assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'Best Bread FLOUR brands' } }), BOUND), true, 'case does not matter');
  assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread flowers' } }), BOUND), false, 'the word he did not mean');
  assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread flour flowers' } }), BOUND), false, 'an excluded word anywhere fails it'); assert.equal(queryRight(qs({}), qRow({ written: { search: true, query: 'best bread' } }), BOUND), false, 'a missing include word');
  assert.equal(queryRight(qs({}), qRow({ written: { search: false } }), BOUND), false, 'no search where one is asked'); assert.equal(queryRight(qs({ include: ['a', 'b'], exclude: [] }), qRow({ written: { search: true, query: 'a only' } }), BOUND), false, 'every include word is needed');
  const none = qs({ search: false, include: [], exclude: [] }); assert.equal(queryRight(none, qRow({ written: { search: false } }), BOUND), true); assert.equal(queryRight(none, qRow({ written: { search: true, query: 'x' } }), BOUND), false, 'a search where none is asked');
  assert.equal(queryRight(qs({}), qRow({ ms: BOUND }), BOUND), true, 'exactly at the bound is in time'); assert.equal(queryRight(qs({}), qRow({ ms: BOUND + 1 }), BOUND), false, 'late: the app would search his words as heard');
  assert.equal(queryRight(qs({}), qRow({ ok: false }), BOUND), false); assert.equal(queryRight(qs({}), qRow({ written: null }), BOUND), false, 'an unusable answer is a miss'); assert.equal(queryRight(none, qRow({ written: null }), BOUND), false, 'unusable is a miss even where no search is asked'); assert.equal(queryRight(qs({}), qRow({ ms: NaN }), BOUND), false);
});

test('route1QueryMetrics: cases right on every row, the miss mask, the median wait of answers that came, and the answers the app would not use', () => {
  const sm = [qs({ id: 'a' }), qs({ id: 'b', search: false, include: [], exclude: [] }), qs({ id: 'c' })];
  const rows = [qRow({ id: 'a', ms: 100 }), qRow({ id: 'b', ms: 300, written: { search: false } }), qRow({ id: 'c', ms: 5000 })];   // c came late
  assert.deepEqual(route1QueryMetrics(rows, sm, 'queryApple', BOUND), { queryAppleCorrect: 2, queryAppleMissMask: 0b100, queryAppleMedianMs: 300, queryAppleUnanswered: 1 }, 'the late answer is a miss and counts as unanswered; its wait is still in the median');
  const bad = route1QueryMetrics([qRow({ id: 'a', ok: false, ms: 50 }), qRow({ id: 'b', written: null }), qRow({ id: 'c', ms: 200 })], sm, 'queryPcc', BOUND);
  assert.deepEqual([bad.queryPccCorrect, bad.queryPccMissMask, bad.queryPccUnanswered], [1, 0b011, 2], 'a failed call and an unusable answer are unanswered');
  const none = route1QueryMetrics([], sm, 'queryApple', BOUND); assert.deepEqual(none, { queryAppleCorrect: 0, queryAppleMissMask: 0b111, queryAppleMedianMs: -1, queryAppleUnanswered: 0 }, 'no rows: every case missed, no median');
  for (const v of Object.values(bad)) assert.ok(typeof v === 'number' && Number.isFinite(v), 'numbers only');
});

test('route1QueryWinner: most right; a tie goes to the shorter wait, then the live one, then the listed order', () => {
  const m = (ac, aw, pc, pw) => ({ queryAppleCorrect: ac, queryAppleMedianMs: aw, queryPccCorrect: pc, queryPccMedianMs: pw });
  assert.equal(route1QueryWinner(m(20, 100, 24, 900), WRITERS, 'apple'), 'pcc', 'more right beats a shorter wait'); assert.equal(route1QueryWinner(m(24, 900, 20, 100), WRITERS, 'pcc'), 'apple');
  assert.equal(route1QueryWinner(m(22, 900, 22, 400), WRITERS, 'apple'), 'pcc', 'a tie goes to the shorter wait'); assert.equal(route1QueryWinner(m(22, 400, 22, 900), WRITERS, 'pcc'), 'apple');
  assert.equal(route1QueryWinner(m(22, 400, 22, 400), WRITERS, 'pcc'), 'pcc', 'a tie in both keeps the live one'); assert.equal(route1QueryWinner(m(22, 400, 22, 400), WRITERS, 'apple'), 'apple');
  assert.equal(route1QueryWinner(m(22, -1, 22, 400), WRITERS, 'apple'), 'pcc', 'no measured wait counts as the longest'); assert.equal(route1QueryWinner({}, WRITERS, 'apple'), 'apple', 'no counts at all: a tie, so live');
  assert.deepEqual(WRITERS.map(queryPrefix), ['queryApple', 'queryPcc']); assert.equal(app.LIVE_QUERY_WRITER, 'apple');
});

/* ── the estimate ───────────────────────────────────────────────────────────────────────────────────────────────── */

test('route1Estimate: decisions, light replies, private-cloud calls and minutes from the datasets', () => {
  const m = { ...app, identityCases: 7 };
  // routing 61 x 1 x 2 = 122; request 25 x 3 x 2 = 150; act 10 raw + (45 + 20 + 81) x 2 = 302; query 25 (counted once, the private cloud's 25 are `pcc`)
  const e = route1Estimate(ds, m);
  assert.deepEqual([e.decisions, e.identity, e.pcc], [122 + 150 + 302 + 25, 7 * 3 * 2, 25]); assert.equal(e.minutes, Math.round((e.decisions * SECONDS_PER_DECISION + e.identity * SECONDS_PER_IDENTITY) / 60)); assert.equal(e.minutes, 16, 'about 16 minutes');
  const one = route1Estimate(ds, m, 1); assert.deepEqual([one.decisions, one.identity, one.pcc], [61 + 75 + (10 + 146) + 25, 21, 25], 'the query part is asked once whatever the samples');
  const bare = route1Estimate({ samples: ds.samples }, { REQUEST_WORDINGS: app.REQUEST_WORDINGS }); assert.deepEqual([bare.decisions, bare.identity, bare.pcc], [122, 42, 0], 'a dataset with only routing cases: routing alone (the identity cases default to 7)');
  assert.equal(SECONDS_PER_DECISION, 1.3); assert.equal(SECONDS_PER_IDENTITY, 4);
});

/* ── the whole run against a scripted launcher ──────────────────────────────────────────────────────────────────── */

const LAUNCH = 'http://127.0.0.1:8890';
/** The message part of a turn-facts prompt: after "The message: " when there is an exchange, else the prompt itself. */
const messageOf = (prompt) => { const i = prompt.lastIndexOf('The message: '); return i >= 0 ? prompt.slice(i + 'The message: '.length) : prompt; };
const queryTextOf = (prompt) => { const k = "Ty's message now: "; return prompt.slice(prompt.lastIndexOf(k) + k.length); };
const wordingOf = (args) => { const d = args.schema.fields.find((f) => f.name === 'request')?.description; return WORDINGS.find((w) => d.startsWith(app.REQUEST_WORDINGS[w])); };
const cap = () => { const log = []; return { log, out: { write: (t) => { log.push(String(t)); } } }; };
const linesOf = (log) => log.join('').split('\n');
/** A clock the run reads instead of the real one: the twin advances it by each call's scripted wait. */
const virtualClock = () => { let now = 0; return { advance: (ms) => { now += ms; }, install: () => Object.defineProperty(performance, 'now', { value: () => now, configurable: true, writable: true }), restore: () => { delete performance.now; } }; };

/**
 * A fake LocAI launcher: Senses availability, typed decisions (routing, turn facts, the own act call, the query writer), light
 * sessions (open, respond, close), the lessons read, and the private cloud's chat. Every hook has a right-answer default.
 *   route(case, args, errandVariant, right) → intent | null    request(ask, wording, args, kind) → request value
 *   act(case, mode) → boolean (mode: measured | choice | call | intent)   identity(case, arrangement, args) → text | null
 *   query(case, writer) → { search, query } | null    pcc(case, body) → text | Response    open → result | null    ms(kind, args) → ms
 */
function twin(o = {}) {
  const sink = o.sink ?? [], clock = o.clock, by = (l) => new Map(l.map((c) => [c.text, c]));
  const routeBy = by(cases), askBy = by(asks), actBy = by(acts), queryBy = by(queries), idBy = new Map(idCases.map((c) => [c.id, c]));
  const ms = (kind, args) => (o.ms ? o.ms(kind, args) : 100);
  const frame = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`), fail = () => new Response(`${JSON.stringify({ t: 'error', code: 'no-answer', message: 'no answer' })}\n`);
  const act = (c, mode) => (o.act ? o.act(c, mode) : c.act);
  const sessionOf = (sid) => { const m = /-(i\d\d)-(last|first|turn)-(\d)$/.exec(String(sid)); return m ? { c: idBy.get(m[1]), arrangement: m[2], id: m[1] } : null; };
  return async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/tai/telemetry/rules') return Response.json(o.rules === undefined ? {} : o.rules);
    if (u.pathname === '/tai/pcc/chat') {
      const body = JSON.parse(init.body), user = body.messages.at(-1).content, c = queryBy.get(queryTextOf(user));
      sink.push({ kind: 'pcc', label: `query-pcc ${c?.id}`, url: String(url), init, body, case: c }); clock?.advance(ms('pcc', body));
      if (o.pccStatus) return new Response('{}', { status: o.pccStatus });
      const r = o.pcc ? o.pcc(c, body) : c.search ? `SEARCH: ${c.include.join(' ')}` : 'NO SEARCH';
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
    const name = a.schema.name, fields = a.schema.fields;
    if (name === 'TaiTurnRoute') {
      const errandVariant = fields.find((f) => f.name === 'intent').choices.includes(app.ERRAND_INTENT), c = routeBy.get(a.prompt) ?? actBy.get(a.prompt);
      const right = routeBy.has(a.prompt) ? c.intent : act(c, 'intent') ? app.ERRAND_INTENT : 'small-talk';
      sink.push({ kind: errandVariant ? 'act-intent' : 'route', label: `${errandVariant ? 'act-intent' : 'route'} ${c.id}`, args: a, case: c });
      const v = o.route ? o.route(c, a, errandVariant, right) : right; clock?.advance(ms(errandVariant ? 'intent' : 'route', a));
      return v == null ? fail() : frame({ values: { intent: v }, ms: ms(errandVariant ? 'intent' : 'route', a) });
    }
    if (name === 'TaiTurnFacts') {
      const msg = messageOf(a.prompt), ask = askBy.get(msg), c = ask ?? actBy.get(msg), req = fields.find((f) => f.name === 'request');
      const choice = req.choices.includes(app.ACT_REQUEST_CHOICE), measured = fields.some((f) => f.name === app.ACT_FIELD_NAME), kind = measured ? 'measured' : choice ? 'choice' : 'facts';
      const label = measured ? 'act-raw' : choice ? 'act-choice' : 'request';
      if (o.failFor?.(kind, c)) { sink.push({ kind, label: `${label} ${c.id}`, args: a, case: c, wording: wordingOf(a) }); return fail(); }
      sink.push({ kind, label: `${label} ${c.id}${kind === 'facts' ? ` ${wordingOf(a)}` : ''}`, args: a, case: c, wording: wordingOf(a) });
      let request = ask ? (o.request ? o.request(ask, wordingOf(a), a, kind) : ask.request[0]) : c.request[0];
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
      const v = o.query ? o.query(c, 'apple') : { search: c.search, query: c.search ? c.include.join(' ') : '' };
      return v == null ? fail() : frame({ values: v, ms: 1 });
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

test('run: with a perfect twin it asks routing, request, act, identity and query in that order, case by case, and says the estimate first', async () => {
  const { r, lines, sink, events } = await go();
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  const want = ['availability'];
  for (let s = 0; s < 2; s++) for (const c of cases) want.push(`route ${c.id}`);
  for (let s = 0; s < 2; s++) for (const q of asks) for (const w of WORDINGS) want.push(`request ${q.id} ${w}`);
  for (const c of acts.filter((x) => x.act)) want.push(`act-raw ${c.id}`);
  for (let s = 0; s < 2; s++) { for (const c of [...asks, ...acts]) want.push(`act-choice ${c.id}`); for (const c of acts) want.push(`act-call ${c.id}`); for (const c of [...cases, ...acts]) want.push(`act-intent ${c.id}`); }
  for (let s = 0; s < 2; s++) for (const c of idCases) for (const a of ID_ARRANGEMENTS) want.push(`identity-open ${c.id} ${a}`, `identity-respond ${c.id} ${a}`, `identity-close ${c.id} ${a}`);
  for (const c of queries) want.push(`query-apple ${c.id}`, `query-pcc ${c.id}`);
  assert.deepEqual(sink.map((e) => e.label), want, 'the order of every call the run made');
  assert.equal(rowsOf(sink, ['route', 'facts', 'measured', 'choice', 'call', 'act-intent', 'query-apple']).length, 122 + 150 + 10 + 2 * (45 + 20 + 81) + 25, 'on-device decisions made: 599');
  assert.equal(sink.filter((e) => e.kind === 'respond').length, 42, '42 light replies'); assert.equal(sink.filter((e) => e.kind === 'pcc').length, 25, '25 private-cloud calls');
  assert.match(lines[0], /^route-1: \d+ on-device decisions, 42 light replies and 25 private-cloud calls, about 16 minutes\. No spend; only the query part's private-cloud calls leave the Mac \(made-up sentences\)\.$/, 'the estimate is the first line');
  assert.equal(events[0], 'sample 1: r01 d'); assert.ok(events.includes('sample 2: q25 request n1d'), 'progress events name sample, case and candidate'); assert.ok(events.includes('sample 1: a01 act request-choice') && events.includes('sample 2: b10 act intent') && events.includes('sample 1: i01 identity turn') && events.includes('sample 1: x11 query pcc'));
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

test('run: the perfect twin gives 51 numbers, every one a number, within the receipt\'s 64, and they survive sanitizeResult and buildReceipt', async () => {
  const { r } = await go(), m = r.metrics, keys = Object.keys(m);
  assert.equal(keys.length, 51, `lessonsChars, cases, 10 for d, requestCases + 3 x 2, actCases + 3 x 5, identityCases + 3 x 2, queryCases + 2 x 4: ${keys.join(' ')}`); assert.ok(keys.length <= RECEIPT_METRICS_MAX, `${keys.length} metrics, at most ${RECEIPT_METRICS_MAX}`);
  for (const [k, v] of Object.entries(m)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number only (a receipt carries no text)`); }
  assert.deepEqual([m.lessonsChars, m.cases, m.dCorrect, m.dRight, m.dFailed, m.dUnknown, m.dMedianMs, m.dP90Ms, m.dMissLo, m.dMissHi, m.dFields], [LESSONS.length, 61, 61, 122, 0, BASE_UNKNOWN, 100, 100, 0, 0, 6]);
  assert.equal(m.requestCases, 25); for (const w of WORDINGS) assert.deepEqual([m[`${wordingPrefix(w)}Correct`], m[`${wordingPrefix(w)}MissMask`]], [25, 0], w);
  assert.equal(m.actCases, 20); for (const a of ARRANGEMENTS) { const p = arrangementPrefix(a); assert.deepEqual([m[`${p}Right`], m[`${p}Stay`], m[`${p}Request`], m[`${p}Routing`], m[`${p}AddedMs`]], [10, 10, 24, 61, 0], a); }
  assert.equal(m.identityCases, 7); for (const a of ID_ARRANGEMENTS) assert.deepEqual([m[`${identityPrefix(a)}Correct`], m[`${identityPrefix(a)}MissMask`]], [7, 0], a);
  assert.equal(m.queryCases, 25); for (const w of WRITERS) assert.deepEqual([m[`${queryPrefix(w)}Correct`], m[`${queryPrefix(w)}MissMask`], m[`${queryPrefix(w)}MedianMs`], m[`${queryPrefix(w)}Unanswered`]], [25, 0, 100, 0], w);
  for (const gone of ['eCorrect', 'aCorrect', 'heardCases', 'heardH0Correct', 'actA1Correct', 'actA2Correct', 'reqN1Correct', 'reqN1bCorrect']) assert.ok(!(gone in m), `${gone} is retired`);
  const result = { status: r.status, code: r.code, metrics: m, durationMs: 5 };
  assert.deepEqual(sanitizeResult('route1', result).metrics, m, 'sanitizeResult keeps every metric');
  const rec = buildReceipt({ identity: { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false }, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', ...result }] }).results[0];
  assert.deepEqual([rec.status, rec.code], ['pass', 'MEASURED']); assert.deepEqual(rec.metrics, m, 'buildReceipt keeps every metric');
});

test('run: the printed lines: each part\'s counts, the winners and "Change nothing"; no case text is printed (house rule 1)', async () => {
  const { lines, log } = await go(), has = (l, why) => assert.ok(lines.includes(l), `${why ?? 'missing line'}: ${l}\n--- printed:\n${lines.join('\n')}`);
  has(`  d: 61/61, unknown ${BASE_UNKNOWN}, median 100 ms, missed none`);
  has('  request wording n1a (live): request 25/25, missed none'); has('  request wording n1c: request 25/25, missed none'); has('  request wording n1d: request 25/25, missed none');
  assert.ok(!lines.some((l) => /request wording n1[cd] \(live\)/.test(l)), 'only n1a is live'); has('  request winner: n1a, the live wording. Change nothing.');
  has("  act: Apple's raw answers for the act cases under the field as last measured (request wording n1a):");
  for (const c of acts.filter((x) => x.act)) has(`    ${c.id}: ${JSON.stringify({ request: c.request[0], act_for_me: true })}`, 'a raw answer');
  assert.equal(lines.filter((l) => /^    a\d\d: /.test(l)).length, 10, 'raw answers for the 10 act cases only');
  for (const a of ARRANGEMENTS) has(`  act arrangement ${a}: act 10/10, stay false 10/10, request 24/24, routing 61/61, adds 0 ms, missed none (qualifies)`);
  has("  act winner: request-choice. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = 'request-choice'.", 'a tie in the wait keeps the listed order, and none is live');
  has('  identity last (live): 7/7, missed none'); has('  identity first: 7/7, missed none'); has('  identity turn: 7/7, missed none'); has('  identity winner: last, the live arrangement. Change nothing.');
  has('  query writer apple (live): searches right 25/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed none'); has('  query writer pcc: searches right 25/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed none'); has('  query winner: apple, the live writer. Change nothing.');
  const text = log.join('');
  for (const c of [...cases, ...asks, ...acts, ...queries, ...idCases.map((x) => ({ text: x.question }))]) assert.ok(!text.includes(c.text), `printed lines never carry a case's words (${c.text})`);
});

/* request part */

test('run: the live wording wins a tie; a wording that answers more cases right wins and the line names the one-line change', async () => {
  const none = (ask) => ask.request[0] === 'none';
  const { r, lines } = await go({ request: (ask, w) => (w === 'n1c' || !none(ask) ? ask.request[0] : 'hold') });   // n1a and n1d read the 14 none cases as holds
  assert.deepEqual([r.metrics.reqN1cCorrect, r.metrics.reqN1aCorrect, r.metrics.reqN1dCorrect], [25, 11, 11]); assert.equal(requestMissedIds(r.metrics.reqN1aMissMask, asks).length, 14); assert.equal(r.metrics.reqN1cMissMask, 0);
  assert.ok(lines.includes("  request winner: n1c. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = 'n1c'."), lines.join('\n')); assert.ok(lines.some((l) => /^  request wording n1a \(live\): request 11\/25, missed q0/.test(l)));
  assert.ok(!lines.some((l) => /request winner: n1a/.test(l)));
  // the act part then asks with the winning request wording, not the live one
  const g = await go({ request: (ask, w) => (w === 'n1d' || !none(ask) ? ask.request[0] : 'hold') });
  assert.ok(g.lines.includes("  request winner: n1d. The one-line change: in src/utils/tai/router/intents.ts, LIVE_REQUEST_WORDING = 'n1d'."));
  assert.ok(g.lines.includes("  act: Apple's raw answers for the act cases under the field as last measured (request wording n1d):"));
  assert.ok(rowsOf(g.sink, ['choice', 'measured']).every((e) => e.wording === 'n1d'), 'every act ask carries the winning request wording');
  const live = await go({ request: (ask, w) => (w === 'n1a' ? ask.request[0] : 'hold') }); assert.ok(live.lines.includes('  request winner: n1a, the live wording. Change nothing.'), 'the live wording ahead alone says it too');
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
  assert.deepEqual([r.status, r.code], ['fail', 'DECISIONS_FAILED']); assert.equal(r.metrics.dFailed, 122); assert.equal(r.metrics.dCorrect, 0); assert.equal(r.metrics.dMedianMs, -1, 'no answer, no median'); assert.equal(Object.keys(r.metrics).length, 51);
  const some = await go({ route: (c, a, ev, right) => (!ev && c.id === 'r01' ? null : right) }); assert.deepEqual([some.r.status, some.r.metrics.dFailed, some.r.metrics.dCorrect], ['pass', 2, 60], 'two failures are not a failed run');
});

/* act part */

test('run: Ty\'s measured result (every act case read false): no arrangement qualifies, and the line says the errand starts from its pill', async () => {
  const { r, lines } = await go({ act: () => false });
  for (const a of ARRANGEMENTS) { const p = arrangementPrefix(a); assert.deepEqual([r.metrics[`${p}Right`], r.metrics[`${p}Stay`]], [0, 10], a); }
  assert.ok(lines.includes('  act: none qualifies. An errand starts from its pill; voice stays off. Change nothing.'), lines.join('\n')); assert.ok(!lines.some((l) => /act winner|\(qualifies\)/.test(l)));
  for (const c of acts.filter((x) => x.act)) assert.ok(lines.includes(`    ${c.id}: {"request":"${c.request[0]}","act_for_me":false}`), `${c.id}'s raw answer is printed as Apple gave it`);
  assert.ok(lines.includes('  act arrangement own-call: act 0/10, stay false 10/10, request 24/24, routing 61/61, adds 0 ms, missed a01 a02 a03 a04 a05 a06 a07 a08 a09 a10'), lines.join('\n'));
  // with an arrangement live that no longer qualifies the line says to turn it off
  const live = await go({ act: () => false }, { app: { ...app, LIVE_ACT_ARRANGEMENT: 'own-call' } });
  assert.ok(live.lines.includes('  act: none qualifies. The one-line change: in src/utils/tai/router/intents.ts, LIVE_ACT_ARRANGEMENT = null.'), live.lines.join('\n'));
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
  assert.ok(a.lines.some((l) => /^  act winner: own-call\./.test(l)), 'own-call is next fastest'); assert.equal(a.r.metrics.actCallRequest, 24, 'the request cases beside the others are the winning wording\'s own');
  const b = await go({ ms, request: (ask, w, args, kind) => (kind === 'choice' && two.has(ask.id) ? 'act' : ask.request[0]) });
  assert.equal(b.r.metrics.actChoiceRequest, 22); assert.ok(b.lines.some((l) => /^  act winner: request-choice\./.test(l)), '22 of 24 is enough');
  // q25 is not one of the 24 the floor reads
  const c = await go({ ms, request: (ask, w, args, kind) => (kind === 'choice' && ask.id === 'q25' ? 'act' : ask.request[0]) }); assert.equal(c.r.metrics.actChoiceRequest, 24, 'q25 is outside q01 to q24');
  const slower = (k) => ({ choice: 130, intent: 120 })[k] ?? 100;   // own-call adds no wait; the others add 30 and 20
  // own-call: one case that must stay false said act: 9 of 10; two misses of the act cases are still enough
  const d = await go({ ms: slower, act: (cs, mode) => (mode === 'call' && cs.id === 'b01' ? true : cs.act) }); assert.equal(d.r.metrics.actCallStay, 9); assert.ok(!d.lines.some((l) => /act winner: own-call/.test(l)));
  const e = await go({ ms: slower, act: (cs, mode) => (mode === 'call' && ['a01', 'a02'].includes(cs.id) ? false : cs.act) }); assert.equal(e.r.metrics.actCallRight, 8); assert.ok(e.lines.some((l) => /^  act winner: own-call\./.test(l)), '8 of 10 qualifies');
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
    put({ querySamples: [] }); const noQuery = await go({}, { root: dir });
    assert.ok(!noQuery.sink.some((e) => e.kind === 'pcc' || e.kind === 'query-apple'), 'no query cases: no private-cloud call'); assert.ok(!('queryCases' in noQuery.r.metrics)); assert.match(noQuery.lines[0], /and 0 private-cloud calls/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  // a different identity set: none of the check-up's identity cases, none asked
  const g = await go({}, { app: { ...app, ACT_ARRANGEMENTS: [], LIGHT_IDENTITY_ARRANGEMENTS: [], QUERY_WRITERS: [] } });
  assert.ok(!g.sink.some((e) => ['measured', 'choice', 'call', 'act-intent', 'open', 'pcc', 'query-apple'].includes(e.kind)), 'no arrangements and no candidates: only routing and the request part');
  assert.equal(Object.keys(g.r.metrics).length, 2 + 10 + 7, 'lessonsChars, cases, d, requestCases and 3 wordings x 2');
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

test('run: the query part: a writer that gets more searches right wins; a tie goes to the shorter wait; the private cloud\'s failures are counted, not hidden', async () => {
  const heardSeven = new Set(['w01', 'w02', 'w03', 'w04', 'w05', 'w06', 'w07']);
  // Apple on device searches the word it heard on the seven misheard sentences; the private cloud writes what he meant
  const apple = await go({ query: (c, w) => (heardSeven.has(c.id) ? { search: true, query: c.exclude.join(' ') } : { search: c.search, query: c.search ? c.include.join(' ') : '' }) });
  assert.deepEqual([apple.r.metrics.queryAppleCorrect, apple.r.metrics.queryPccCorrect], [18, 25]); assert.deepEqual(requestMissedIds(apple.r.metrics.queryAppleMissMask, queries), [...heardSeven]);
  assert.ok(apple.lines.includes("  query winner: pcc. The one-line change: in src/utils/tai/browser/queryWriter.ts, LIVE_QUERY_WRITER = 'pcc'."), apple.lines.join('\n'));
  assert.ok(apple.lines.includes('  query writer apple (live): searches right 18/25, adds 100 ms (median), 0 late, failed or unusable (his words as heard), missed w01 w02 w03 w04 w05 w06 w07'));
  // equal answers: the shorter wait wins; the live writer wins an equal wait
  const slowPcc = await go({ ms: (k) => (k === 'pcc' ? 900 : 100) }); assert.deepEqual([slowPcc.r.metrics.queryAppleMedianMs, slowPcc.r.metrics.queryPccMedianMs], [100, 900]); assert.ok(slowPcc.lines.includes('  query winner: apple, the live writer. Change nothing.'));
  const slowApple = await go({ ms: (k) => (k === 'query-apple' ? 900 : 100) }); assert.ok(slowApple.lines.includes("  query winner: pcc. The one-line change: in src/utils/tai/browser/queryWriter.ts, LIVE_QUERY_WRITER = 'pcc'."), 'both right: the writer that adds less wait');
  // the live writer is whatever the app names
  const livePcc = await go({}, { app: { ...app, LIVE_QUERY_WRITER: 'pcc' } }); assert.ok(livePcc.lines.includes('  query winner: pcc, the live writer. Change nothing.')); assert.ok(livePcc.lines.some((l) => l.startsWith('  query writer pcc (live): ')));
  // a late answer is a miss and is counted as late, failed or unusable
  const late = await go({ ms: (k) => (k === 'pcc' ? 3000 : 100) }); assert.deepEqual([late.r.metrics.queryPccCorrect, late.r.metrics.queryPccUnanswered, late.r.metrics.queryPccMedianMs], [0, 25, 3000], 'over 2500 ms the app would search his words as heard'); assert.ok(late.lines.includes('  query winner: apple, the live writer. Change nothing.'));
  const edge = await go({ ms: (k) => (k === 'pcc' ? 2500 : 100) }); assert.equal(edge.r.metrics.queryPccCorrect, 25, '2,500 ms is in time');
});

test('run: the private cloud\'s failures: an error frame, an HTTP error, an unreadable line and a line the host cannot use', async () => {
  const a = await go({ pcc: () => new Response(`${JSON.stringify({ type: 'error', code: 'refused' })}\n`) }); assert.deepEqual([a.r.metrics.queryPccCorrect, a.r.metrics.queryPccUnanswered, a.r.metrics.queryPccMedianMs], [0, 25, -1], 'every call failed: no answer, no median');
  const b = await go({ pccStatus: 500 }); assert.deepEqual([b.r.metrics.queryPccCorrect, b.r.metrics.queryPccUnanswered], [0, 25], 'an HTTP error is a failed call'); assert.ok(b.lines.includes('  query winner: apple, the live writer. Change nothing.'));
  const c = await go({ pcc: (cs) => `${cs.search ? `SEARCH: ${cs.include.join(' ')}` : 'NO SEARCH'}` }); assert.equal(c.r.metrics.queryPccCorrect, 25, 'the host reads one line');
  const d = await go({ pcc: () => 'I think you should look for flour.' }); assert.deepEqual([d.r.metrics.queryPccCorrect, d.r.metrics.queryPccUnanswered], [0, 25], 'a line that is neither SEARCH: nor NO SEARCH is unusable');
  const e = await go({ pcc: (cs) => new Response(`not json\n\n${JSON.stringify({ type: 'text', text: cs.search ? `search: ${cs.include.join(' ')}` : 'No search.' })}\n`) }); assert.equal(e.r.metrics.queryPccCorrect, 25, 'a stray line is skipped; the verbs are read in any case');
  const f = await go({ query: () => null }); assert.deepEqual([f.r.metrics.queryAppleCorrect, f.r.metrics.queryAppleUnanswered], [0, 25], 'Apple\'s failed decisions are unanswered too'); assert.ok(f.lines.includes("  query winner: pcc. The one-line change: in src/utils/tai/browser/queryWriter.ts, LIVE_QUERY_WRITER = 'pcc'."));
  const g = await go({ query: (cs) => ({ search: true, query: 'x' }) }); assert.equal(g.r.metrics.queryAppleCorrect, 0, 'a one-letter query is unusable (the host needs at least 2 characters)'); assert.equal(g.r.metrics.queryAppleUnanswered, 25);
});

/* lessons and samples */

test('run: the lessons come from the launcher\'s rules read when the context gives none; samples and the lessons change what is asked', async () => {
  const fetched = await go({ rules: { lessons: { text: LESSONS } } }, { lessons: undefined });
  assert.equal(fetched.r.metrics.lessonsChars, LESSONS.length); assert.equal(rowsOf(fetched.sink, ['route'])[0].args.instructions, `${app.ROUTER_INSTRUCTIONS}\n${LESSONS}`, 'routing carries the lessons');
  const none = await go({ rules: { lessons: { text: '   ' } } }, { lessons: undefined }); assert.equal(none.r.metrics.lessonsChars, 0); assert.equal(rowsOf(none.sink, ['route'])[0].args.instructions, app.ROUTER_INSTRUCTIONS); assert.ok(rowsOf(none.sink, ['facts']).every((e) => e.args.instructions === app.TURN_FACTS_INSTRUCTIONS), 'no lessons: the bare facts instructions');
  const nulled = await go({}, { lessons: null }); assert.equal(nulled.r.metrics.lessonsChars, 0);
  const one = await go({}, { samples: 1 });
  assert.equal(rowsOf(one.sink, ['route']).length, 61); assert.equal(rowsOf(one.sink, ['facts']).length, 75); assert.equal(rowsOf(one.sink, ['choice']).length, 45); assert.equal(rowsOf(one.sink, ['respond']).length, 21); assert.equal(rowsOf(one.sink, ['pcc']).length, 25, 'the query part asks once whatever the samples');
  assert.match(one.lines[0], /21 light replies and 25 private-cloud calls/);
  assert.equal(one.r.metrics.dRight, 61); assert.equal(one.r.metrics.cases, 61);
});

/* the stage */

test('the route-1 stage runs the kit check, the launcher and route1, a darwin module probe', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.stages['route-1'], ['kit-self-check', 'locai-launcher', 'route1']);
  assert.equal(list.probes.route1.module, 'scripts/probe/probes/route1.mjs'); assert.equal(list.probes.route1.platform, 'darwin');
  assert.deepEqual(probeListProblems(loadProbeList(KIT_ROOT).list), []);
});
