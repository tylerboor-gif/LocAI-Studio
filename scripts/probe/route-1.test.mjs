// v6.8.8.3 corrective G1: the route-1 probe (scripts/probe/probes/route1.mjs): its five variants, the miss masks, the metrics
// from synthetic rows, the whole run against a fake on-device decision twin, and where the stage is listed. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appCode, route1Variants, missMasks, missedIds, route1Metrics, route1RequestMetrics, wordingPrefix, requestMissedIds, route1RequestWinner, factsSchemaIn, ROUTE1_FLOOR, run, ROUTE1_VARIANTS, ROUTE1_SAMPLES } from './probes/route1.mjs';
import { buildReceipt, sanitizeResult } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const app = await appCode(root);
const ds = JSON.parse(readFileSync(join(root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
const LESSONS = 'Lessons: a question about today\'s news is a web lookup.';
const BASE_UNKNOWN = cases.filter((c) => c.intent === 'unknown').length * 2;   // the dataset's own `unknown` cases, both samples
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const names = (v) => v.schema.fields.map((f) => f.name);

test('the dataset is the check-up\'s 61 routing cases', () => {
  assert.equal(cases.length, 61); assert.equal(cases[0].id, 'r01'); assert.equal(cases.at(-1).id, 'r61');
});

test('route1Variants: 8, 7, 7, 6 and 6 fields; a to d send the live instructions with the lessons, e the bare ones', () => {
  const v = route1Variants(app, LESSONS);
  assert.deepEqual(ROUTE1_VARIANTS, ['a', 'b', 'c', 'd', 'e']); assert.deepEqual(Object.keys(v), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(ROUTE1_VARIANTS.map((k) => v[k].schema.fields.length), [8, 7, 7, 6, 6]);
  const req = app.REQUEST_FIELD.name, topic = app.CONTINUES_TOPIC_FIELD.name;
  assert.ok(names(v.a).includes(req) && names(v.a).includes(topic));
  assert.ok(!names(v.b).includes(req) && names(v.b).includes(topic));
  assert.ok(names(v.c).includes(req) && !names(v.c).includes(topic));
  for (const k of ['d', 'e']) assert.ok(!names(v[k]).includes(req) && !names(v[k]).includes(topic), k);
  for (const k of ['a', 'b', 'c', 'd']) { assert.ok(v[k].instructions.startsWith(app.ROUTER_INSTRUCTIONS), k); assert.ok(v[k].instructions.includes(LESSONS), `${k} carries the lessons`); }
  assert.equal(v.e.instructions, app.ROUTER_INSTRUCTIONS);
  assert.ok(v.e.instructions.length < v.a.instructions.length);
  // no lessons yet: every variant sends the bare instructions
  for (const k of ROUTE1_VARIANTS) assert.equal(route1Variants(app, null)[k].instructions, app.ROUTER_INSTRUCTIONS);
  // the variants are copies: changing one does not change another or the app's schema
  v.b.schema.fields[0].name = 'changed'; assert.notEqual(names(v.a)[0], 'changed'); assert.notEqual(app.ROUTER_SCHEMA.fields[0].name, 'changed');
});

test('missMasks and missedIds round-trip, including the edges r01, r31, r32 and r61', () => {
  const ids = ['r01', 'r31', 'r32', 'r61'], { lo, hi } = missMasks(ids);
  assert.equal(lo, (1 | (1 << 30)) >>> 0); assert.equal(hi, (1 | (1 << 29)) >>> 0);
  assert.ok(lo >= 0 && hi >= 0 && lo < 2 ** 31 && hi < 2 ** 31, 'two 31-bit masks: safe numbers in a receipt');
  assert.deepEqual(missedIds(lo, hi), ids);
  assert.deepEqual(missedIds(...Object.values(missMasks([]))), []);
  for (const id of ['r01', 'r31', 'r32', 'r61']) { const m = missMasks([id]); assert.deepEqual(missedIds(m.lo, m.hi), [id]); }
  const all = cases.map((c) => c.id), m = missMasks(all); assert.deepEqual(missedIds(m.lo, m.hi), all, 'all 61 round-trip');
});

/** Rows for 61 cases x 5 variants x 2 samples: every decision right, then the exceptions named per variant. */
function rowsWith(fix) {
  const rows = [];
  for (const v of ROUTE1_VARIANTS) for (let s = 0; s < ROUTE1_SAMPLES; s++) for (const [i, c] of cases.entries()) {
    const r = { variant: v, id: c.id, sample: s, ok: true, intent: c.intent, ms: v === 'b' ? i + 1 : 1000 };
    rows.push(fix(r, i) ?? r);
  }
  return rows;
}

test('route1Metrics counts correct (right on both samples), right, unknown, failed, median, p90 and fields', () => {
  const variants = route1Variants(app, LESSONS);
  const wrong = 'small-talk';
  const rows = rowsWith((r) => {
    if (r.variant !== 'a') return null;
    if (r.id === 'r01' && r.sample === 0) return { ...r, intent: cases[0].intent === wrong ? 'chat' : wrong };   // right on one sample only
    if (r.id === 'r31') return { ...r, intent: 'unknown' };                                                        // unknown on both
    if (r.id === 'r32' && r.sample === 1) return { ...r, ok: false, intent: null, ms: NaN };                        // failed once
    if (r.id === 'r61') return { ...r, intent: cases[60].intent === wrong ? 'chat' : wrong };                        // wrong on both
    return null;
  });
  assert.equal(rows.length, 61 * 5 * 2);
  const m = route1Metrics(rows, cases, variants);
  assert.equal(m.cases, 61);
  assert.deepEqual([m.aCorrect, m.aRight, m.aUnknown, m.aFailed], [57, 122 - 1 - 2 - 1 - 2, BASE_UNKNOWN + 2, 1], 'r01, r31, r32 and r61 are not right on both samples');
  assert.deepEqual(missedIds(m.aMissLo, m.aMissHi), ['r01', 'r31', 'r32', 'r61']);
  assert.deepEqual([m.aMedianMs, m.aP90Ms, m.aFields], [1000, 1000, 8]);
  assert.deepEqual([m.bCorrect, m.bRight, m.bUnknown, m.bFailed, m.bMissLo, m.bMissHi], [61, 122, BASE_UNKNOWN, 0, 0, 0]);
  assert.deepEqual([m.bMedianMs, m.bP90Ms], [31, 55], 'each of 1..61 twice: median 31, p90 the 110th value');
  assert.deepEqual([m.bFields, m.cFields, m.dFields, m.eFields], [7, 7, 6, 6]);
  assert.equal(m.aInstructionChars, variants.a.instructions.length); assert.equal(m.eInstructionChars, app.ROUTER_INSTRUCTIONS.length);
  // a case with no row at all counts as missed
  const fewer = route1Metrics(rows.filter((r) => !(r.variant === 'c' && r.id === 'r05')), cases, variants);
  assert.equal(fewer.cCorrect, 60); assert.deepEqual(missedIds(fewer.cMissLo, fewer.cMissHi), ['r05']);
});

test('the whole result has at most 64 numbers or booleans with valid names, and every one survives the receipt', () => {
  const metrics = { lessonsChars: LESSONS.length, ...route1Metrics(rowsWith(() => null), cases, route1Variants(app, LESSONS)) };
  assert.ok(Object.keys(metrics).length <= 64, `${Object.keys(metrics).length} metrics`);
  for (const [k, v] of Object.entries(metrics)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); assert.ok(typeof v !== 'number' || Number.isFinite(v), k); }
  const result = { status: 'pass', code: 'MEASURED', metrics, durationMs: 5 };
  assert.deepEqual(sanitizeResult('route1', result).metrics, metrics, 'sanitizeResult keeps every metric');
  const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
  const rec = buildReceipt({ identity, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', ...result }] }).results[0];
  assert.deepEqual([rec.status, rec.code], ['pass', 'MEASURED']); assert.deepEqual(rec.metrics, metrics, 'buildReceipt keeps every metric');
});

const WORDINGS = Object.keys(app.REQUEST_WORDINGS);
const asks = ds.requestSamples;
const REQUESTS = ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume'];

test('the request dataset: 20 cases, at least half none, unique ids, every value a real request, and the cases the kickoff names', () => {
  assert.ok(asks.length >= 16, `${asks.length} request cases`); assert.equal(asks.length, 20);
  assert.deepEqual(asks.map((c) => c.id), Array.from({ length: 20 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`));
  assert.equal(new Set(asks.map((c) => c.id)).size, asks.length, 'ids are unique');
  for (const c of asks) {
    assert.ok(Array.isArray(c.request) && c.request.length === 1, `${c.id}: one allowed value`);
    assert.ok(REQUESTS.includes(c.request[0]), `${c.id}: ${c.request[0]} is one of REQUESTS`);
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`); assert.ok(typeof c.why === 'string' && c.why.trim(), `${c.id} has a why`);
    if (c.exchange) assert.ok(typeof c.exchange.reply === 'string' && c.exchange.reply, `${c.id}: an exchange has her reply`);
  }
  const none = asks.filter((c) => c.request[0] === 'none');
  assert.ok(none.length * 2 >= asks.length, `${none.length} of ${asks.length} are none`); assert.equal(none.length, 11);
  const by = (id) => asks.find((c) => c.id === id);
  const one = (re, want) => { const m = asks.filter((c) => re.test(c.text)); assert.ok(m.length >= 1, String(re)); for (const c of m) assert.equal(c.request[0], want, `${c.id} ${c.text}`); return m; };
  one(/cliffhanger story/, 'none');                          // the story ask
  one(/which flower should I buy/, 'none');                  // flour heard as flower
  one(/short trip to the coast/, 'none');                    // a statement about a trip, nothing asked
  one(/^Thanks, that was really helpful\.$/, 'none');        // a thank-you
  const follow = asks.filter((c) => c.exchange && c.request[0] === 'none' && /\?$/.test(c.text)); assert.ok(follow.length >= 1, 'a follow-up question after an exchange is none');
  const who = by('q07'); assert.equal(who.text, 'Waiting for who?'); assert.equal(who.request[0], 'none'); assert.match(who.exchange.reply, /waiting/i, 'after she says she is waiting');
  assert.ok(asks.filter((c) => c.request[0] === 'hold').length >= 2, 'real holds');
  assert.ok(asks.filter((c) => c.request[0] === 'resume').length >= 3, 'resumes');
  assert.ok(asks.filter((c) => c.request[0] === 'resume' && c.exchange).length >= 3, 'resumes follow an exchange');
  assert.ok(asks.some((c) => c.request[0] === 'waiting' && /what's waiting/i.test(c.text)), "a real what's waiting");
  assert.ok(asks.some((c) => c.request[0] === 'save'), 'a save');
  const q08 = by('q08'); assert.equal(q08.request[0], 'none'); assert.ok(q08.exchange && /waiting for you/i.test(q08.exchange.reply), 'his words after her hold line are none');
  assert.ok(!/waiting/i.test(q08.text), 'q08 is his next words, not a waiting ask');
});

test('wordingPrefix, requestMissedIds and the floor', () => {
  assert.deepEqual(WORDINGS, ['w14e', 's4', 'n1', 'n2']); assert.equal(app.LIVE_REQUEST_WORDING, 'w14e');
  assert.deepEqual(WORDINGS.map(wordingPrefix), ['reqW14e', 'reqS4', 'reqN1', 'reqN2']); assert.equal(new Set(WORDINGS.map(wordingPrefix)).size, WORDINGS.length);
  assert.equal(ROUTE1_FLOOR, 47);
  assert.deepEqual(requestMissedIds(0, asks), []); assert.deepEqual(requestMissedIds(0b101, asks), ['q01', 'q03']);
  assert.deepEqual(requestMissedIds((1 << 19) | 1, asks), ['q01', 'q20']);
});

test('route1RequestMetrics: a case is right when every sample is its request; the miss mask names the others; the prefix names the keys', () => {
  const rowsFor = (pick) => asks.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, request: pick(c, s) })));
  const allRight = route1RequestMetrics(rowsFor((c) => c.request[0]), asks);
  assert.deepEqual(allRight, { requestCases: 20, requestCorrect: 20, requestMissMask: 0 });
  const some = route1RequestMetrics(rowsFor((c, s) => (c.id === 'q01' && s === 1 ? 'hold' : c.id === 'q03' ? 'hold' : c.request[0])), asks);
  assert.deepEqual([some.requestCases, some.requestCorrect, some.requestMissMask], [20, 18, 0b101], 'q01 wrong on one sample, q03 on both');
  assert.deepEqual(requestMissedIds(some.requestMissMask, asks), ['q01', 'q03']);
  const failed = route1RequestMetrics(rowsFor((c) => c.request[0]).map((r) => (r.id === 'q02' ? { ...r, ok: false, request: null } : r)), asks);
  assert.deepEqual([failed.requestCorrect, failed.requestMissMask], [19, 0b10], 'a failed decision is a miss');
  assert.deepEqual(route1RequestMetrics([], asks), { requestCases: 20, requestCorrect: 0, requestMissMask: (2 ** 20 - 1) >>> 0 }, 'no rows: every case missed');
  assert.deepEqual(route1RequestMetrics(rowsFor((c) => c.request[0]), asks, 'reqN2'), { reqN2Cases: 20, reqN2Correct: 20, reqN2MissMask: 0 });
  // a `none` case answered `hold` is a miss (the regression this gate exists for); the right answer to a hold case is not `none`
  assert.equal(route1RequestMetrics(rowsFor(() => 'none'), asks).requestCorrect, 11, 'answering none to everything is right only on the 11 none cases');
});

test('route1RequestWinner: most correct; a tie keeps live, then the listed order; null below the floor', () => {
  const m = (live, s4, n1, n2, d = 55) => ({ dCorrect: d, reqW14eCorrect: live, reqS4Correct: s4, reqN1Correct: n1, reqN2Correct: n2 });
  assert.equal(route1RequestWinner(m(12, 9, 14, 13), WORDINGS, 'w14e'), 'n1');
  assert.equal(route1RequestWinner(m(12, 9, 11, 13), WORDINGS, 'w14e'), 'n2');
  assert.equal(route1RequestWinner(m(14, 9, 14, 14), WORDINGS, 'w14e'), 'w14e', 'a tie keeps the live wording');
  assert.equal(route1RequestWinner(m(10, 9, 14, 14), WORDINGS, 'w14e'), 'n1', 'a tie among others takes the earlier listed');
  assert.equal(route1RequestWinner(m(10, 14, 14, 9), WORDINGS, 's4'), 's4', 'live is whatever the caller names');
  assert.equal(route1RequestWinner(m(10, 14, 14, 9), WORDINGS, 'n2'), 's4', 'live not among the leaders: listed order');
  assert.equal(route1RequestWinner(m(20, 0, 0, 0, ROUTE1_FLOOR), WORDINGS, 'w14e'), 'w14e', '47 is not below the floor');
  assert.equal(route1RequestWinner(m(20, 0, 0, 0, ROUTE1_FLOOR - 1), WORDINGS, 'w14e'), null, '46 is below it');
  assert.equal(route1RequestWinner({ reqW14eCorrect: 5 }, WORDINGS, 'w14e'), null, 'no routing count: no winner');
});

test('factsSchemaIn swaps only the request field\'s description, and copies', () => {
  for (const w of WORDINGS) for (const ex of [null, { said: 'a', reply: 'b' }]) {
    const base = app.turnFactsSchema(!!ex), sch = factsSchemaIn(app, w, ex);
    assert.equal(sch.name, base.name); assert.deepEqual(sch.fields.map((f) => f.name), base.fields.map((f) => f.name));
    const f = sch.fields.find((x) => x.name === app.REQUEST_FIELD.name);
    assert.equal(f.description, app.REQUEST_WORDINGS[w], w); assert.deepEqual(f.choices, app.REQUEST_FIELD.choices);
    for (const g of sch.fields.filter((x) => x.name !== f.name)) assert.deepEqual(g, base.fields.find((x) => x.name === g.name), `${g.name} unchanged`);
    if (f.choices) assert.notEqual(f.choices, app.REQUEST_FIELD.choices, 'the choices are a copy');
  }
  assert.equal(app.REQUEST_FIELD.description, app.REQUEST_WORDINGS[app.LIVE_REQUEST_WORDING]);
  assert.deepEqual(factsSchemaIn(app, 'n1', null).fields.map((f) => f.name), [app.REQUEST_FIELD.name]);
  assert.equal(new Set(WORDINGS.map((w) => app.REQUEST_WORDINGS[w])).size, 4, 'four different wordings');
});

/** The message part of a turn-facts prompt: after "The message: " when there is an exchange, else the prompt itself. */
const messageOf = (prompt) => { const i = prompt.lastIndexOf('The message: '); return i >= 0 ? prompt.slice(i + 'The message: '.length) : prompt; };
const wordingOf = (args) => { const d = args.schema.fields.find((f) => f.name === 'request')?.description; return WORDINGS.find((w) => app.REQUEST_WORDINGS[w] === d); };
/** A fake LocAI Senses behind the launcher's invoke endpoint: availability, and a decision that answers the case's own intent.
 *  `wrongFor(c, args)` makes a routing decision unknown; `requestFor(ask, wording, args)` is the request the twin answers. */
function fakeSenses({ sink, wrongFor = () => false, requestFor = (ask) => ask.request[0] }) {
  const byText = new Map(cases.map((c) => [c.text, c]));
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/tai/native/invoke') {
      const b = JSON.parse(init.body), frame = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
      if (b.op === 'availability') return frame({ state: 'available' });
      if (b.op === 'decide') {
        sink.push({ kind: 'decide', args: b.args });
        if (b.args.schema.name === 'TaiTurnFacts') {   // a turn-facts call: find the case by its exact message, not a prefix (q03 is q02's first half)
          const msg = messageOf(b.args.prompt), ask = asks.find((q) => q.text === msg);
          return frame({ values: { request: ask ? requestFor(ask, wordingOf(b.args), b.args) : 'none' }, ms: 100 });
        }
        const c = byText.get(b.args.prompt);
        return frame({ values: { intent: wrongFor(c, b.args) ? 'unknown' : c?.intent }, ms: 100 });
      }
    }
    return Response.json({});
  };
  return fetchImpl;
}
const cap = () => { const log = []; return { log, out: { write: (t) => { log.push({ kind: 'say', text: String(t) }); } } }; };
const sayLines = (log) => log.filter((e) => e.kind === 'say').map((e) => e.text).join('');
const sigOf = (a) => JSON.stringify([a.instructions, a.schema.fields.map((f) => f.name)]);

test('messageOf finds the message even when q03 is a prefix of q02', () => {
  assert.ok(asks.find((q) => q.id === 'q02').text.startsWith(asks.find((q) => q.id === 'q03').text.replace(/\.$/, '')), 'the premise: q03 is a prefix of q02');
  for (const q of asks) assert.equal(messageOf(app.decisionPrompt(q.text, q.exchange ?? null)), q.text, q.id);
});

test('run: with a fake decision twin it measures, asks 61 x 5 x 2 routing decisions then 20 x 4 x 2 request decisions interleaved, and says the estimate first', async () => {
  const { log, out } = cap(), variants = route1Variants(app, LESSONS);
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: log }) });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  const allDecides = log.filter((e) => e.kind === 'decide');
  assert.equal(allDecides.length, 61 * 5 * 2 + 20 * 4 * 2);
  const decides = allDecides.slice(0, 61 * 5 * 2), requestAsks = allDecides.slice(61 * 5 * 2);
  assert.ok(decides.every((d) => d.args.schema.name !== 'TaiTurnFacts'), 'the 610 routing decisions come first');
  assert.ok(requestAsks.every((d) => d.args.schema.name === 'TaiTurnFacts' && d.args.instructions.startsWith(app.TURN_FACTS_INSTRUCTIONS) && d.args.temperature === 0), 'the request samples use the turn-facts call, after the routing cases');
  // the estimate line comes before the first decision, and says the number of decisions
  const firstDecide = log.findIndex((e) => e.kind === 'decide'), estimate = log.findIndex((e) => e.kind === 'say' && /770/.test(e.text));
  assert.ok(estimate >= 0 && estimate < firstDecide, 'the estimate line (770 decisions) is printed before the first decision');
  // routing: case-major within a sample, each case asks a..e in turn
  const which = new Map(ROUTE1_VARIANTS.map((v) => [sigOf(variants[v]), v]));
  const order = decides.map((d) => ({ text: d.args.prompt, v: which.get(sigOf(d.args)) }));
  assert.ok(order.every((o) => o.v), 'every routing decision carries one of the five variants exactly');
  const expected = [];
  for (let s = 0; s < 2; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) expected.push({ text: c.text, v });
  assert.deepEqual(order, expected);
  // request asks: sample-major, case, then every wording in turn; each ask's request-field description is that wording
  const reqOrder = requestAsks.map((d) => ({ msg: messageOf(d.args.prompt), w: wordingOf(d.args) }));
  assert.ok(reqOrder.every((o) => o.w), 'every request ask carries one of the four wordings exactly');
  const reqExpected = [];
  for (let s = 0; s < 2; s++) for (const q of asks) for (const w of WORDINGS) reqExpected.push({ msg: q.text, w });
  assert.deepEqual(reqOrder, reqExpected, 'interleaved across wordings: each case asks w14e, s4, n1, n2 in turn, then the next case');
  for (const d of requestAsks) { const f = d.args.schema.fields.find((x) => x.name === 'request'); assert.equal(f.description, app.REQUEST_WORDINGS[wordingOf(d.args)]); assert.deepEqual(f.choices, REQUESTS); }
  // an exchange case carries the continues-topic field; one without does not
  for (const d of requestAsks) { const q = asks.find((x) => x.text === messageOf(d.args.prompt)); assert.equal(d.args.schema.fields.length, q.exchange ? 2 : 1, q.id); }
  // metrics
  assert.equal(r.metrics.cases, 61); assert.equal(r.metrics.lessonsChars, LESSONS.length); assert.equal(r.metrics.requestCases, 20);
  for (const v of ROUTE1_VARIANTS) assert.deepEqual([r.metrics[`${v}Correct`], r.metrics[`${v}Right`], r.metrics[`${v}Failed`]], [61, 122, 0], v);
  for (const w of WORDINGS) assert.deepEqual([r.metrics[`${wordingPrefix(w)}Correct`], r.metrics[`${wordingPrefix(w)}MissMask`]], [20, 0], w);
  assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics`);
  for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' && Number.isFinite(v), k); }
  assert.deepEqual(sanitizeResult('route1', { status: r.status, code: r.code, metrics: r.metrics, durationMs: 5 }).metrics, r.metrics, 'sanitizeResult keeps every metric');
  const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
  const rec = buildReceipt({ identity, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', status: r.status, code: r.code, metrics: r.metrics, durationMs: 5 }] }).results[0];
  assert.deepEqual(rec.metrics, r.metrics, 'buildReceipt keeps every metric');
  // printed lines: per wording the routing and request counts
  const text = sayLines(log);
  for (const w of WORDINGS) assert.match(text, new RegExp(`request wording ${w}( \\(live\\))?: routing 61/61 .*request 20/20, missed none`), w);
  assert.match(text, /request wording w14e \(live\)/); assert.doesNotMatch(text, /request wording s4 \(live\)/);
});

test('run: the live wording wins a tie and the line says "Change nothing"', async () => {
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [] }) });   // every wording right on all 20: a tie
  const text = sayLines(log); assert.match(text, /winner: w14e, the live wording\. Change nothing\./); assert.doesNotMatch(text, /one-line change|no wording is chosen/);
  assert.equal(r.metrics.reqW14eCorrect, 20);
  // the live wording ahead of the others alone says it too
  const b = cap();
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: b.out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === app.LIVE_REQUEST_WORDING || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.match(sayLines(b.log), /winner: w14e, the live wording\. Change nothing\./);
});

test('run: a non-live wording that answers more cases right wins, and the line names the one-line change', async () => {
  // right only under n2 on the 11 none cases; every other wording reads those as holds
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === 'n2' || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.deepEqual([r.metrics.reqN2Correct, r.metrics.reqW14eCorrect, r.metrics.reqS4Correct, r.metrics.reqN1Correct], [20, 9, 9, 9]);
  const missed = requestMissedIds(r.metrics.reqW14eMissMask, asks); assert.equal(missed.length, 11); assert.ok(missed.every((id) => asks.find((q) => q.id === id).request[0] === 'none'));
  assert.equal(r.metrics.reqN2MissMask, 0);
  const text = sayLines(log);
  assert.match(text, /winner: n2\. The one-line change: in src\/utils\/tai\/router\/intents\.ts, LIVE_REQUEST_WORDING = 'n2'\./); assert.doesNotMatch(text, /Change nothing|no wording is chosen/);
  assert.match(text, /request wording w14e \(live\): routing 61\/61 .*request 9\/20, missed q01 /);
  // a different non-live wording, right on a few cases only under it, still wins
  const c = cap();
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: c.out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === 's4' || ['q01', 'q02', 'q03'].every((id) => id !== ask.id) ? ask.request[0] : 'hold') }) });
  assert.match(sayLines(c.log), /winner: s4\. The one-line change: .*LIVE_REQUEST_WORDING = 's4'\./);   // s4 is right on all 20; the others miss q01 to q03
});

test('run: with the live routing decision (d) under 47 of 61, no wording is chosen', async () => {
  const variants = route1Variants(app, LESSONS), isD = (args) => sigOf(args) === sigOf(variants.d);
  const first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isD(args) && first20.has(c.id), requestFor: (ask, w) => (w === 'n2' || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.equal(r.metrics.dCorrect, 41); assert.ok(r.metrics.dCorrect < ROUTE1_FLOOR);
  const text = sayLines(log); assert.match(text, /routing 41\/61 is below 47: no wording is chosen on this run\./);
  assert.doesNotMatch(text, /winner:|one-line change|Change nothing/);
  // exactly 47 still chooses
  const last = cap(), first14 = new Set(cases.slice(0, 14).map((c) => c.id));
  const r47 = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: last.out, fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isD(args) && first14.has(c.id) }) });
  assert.equal(r47.metrics.dCorrect, 47); assert.match(sayLines(last.log), /winner: w14e, the live wording\. Change nothing\./);
});

test('run: misses and unknowns are counted per variant in the result', async () => {
  const variants = route1Variants(app, LESSONS), sig = (a) => JSON.stringify([a.instructions, a.schema.fields.map((f) => f.name)]);
  const isC = (args) => sig(args) === sig(variants.c);
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: { write() {} },
    fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isC(args) && (c.id === 'r01' || c.id === 'r61') }) });
  assert.equal(r.metrics.cCorrect, 59); assert.equal(r.metrics.cUnknown, BASE_UNKNOWN + 4); assert.equal(r.metrics.aCorrect, 61);
  assert.deepEqual(missedIds(r.metrics.cMissLo, r.metrics.cMissHi), ['r01', 'r61']);
});

test('run: not run off the Mac without the twin; the Mac check comes first', async () => {
  assert.deepEqual(await run({ platform: 'linux', root, app }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await run({ platform: 'win32', root, app, fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
});

test('the route-1 stage runs the kit check, the launcher and route1, a darwin module probe', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.stages['route-1'], ['kit-self-check', 'locai-launcher', 'route1']);
  assert.equal(list.probes.route1.module, 'scripts/probe/probes/route1.mjs'); assert.equal(list.probes.route1.platform, 'darwin');
  assert.deepEqual(probeListProblems(loadProbeList(KIT_ROOT).list), []);
});
