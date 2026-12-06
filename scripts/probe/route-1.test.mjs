// v6.8.8.3 corrective G1: the route-1 probe (scripts/probe/probes/route1.mjs): its five variants, the miss masks, the metrics
// from synthetic rows, the whole run against a fake on-device decision twin, and where the stage is listed. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appCode, route1Variants, missMasks, missedIds, route1Metrics, route1RequestMetrics, wordingPrefix, requestMissedIds, route1RequestWinner, heardRight, heardPrefix, route1HeardMetrics, route1HeardWinner, factsSchemaIn, actPrefix, route1ActMetrics, route1ActWinner, ROUTE1_FLOOR, run, ROUTE1_VARIANTS, ROUTE1_MEASURED, ROUTE1_SAMPLES } from './probes/route1.mjs';
import { buildReceipt, sanitizeResult } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const app = await appCode(root);
const ds = JSON.parse(readFileSync(join(root, 'scripts/tai-native/evals/datasets/routing-accuracy.json'), 'utf8'));
const cases = ds.samples.map((s) => ({ id: s.id, text: s.text, intent: s.intent }));
const LESSONS = 'Lessons: a question about today\'s news is a web lookup.';
const BASE_UNKNOWN = cases.filter((c) => c.intent === 'unknown').length * 2;   // the dataset's own `unknown` cases, both samples
const RECEIPT_METRICS_MAX = 64;   // a receipt carries at most 64 numbers (receipt.mjs)
const KEY = /^[a-z][a-zA-Z0-9_]{0,47}$/;
const names = (v) => v.schema.fields.map((f) => f.name);

test('the dataset is the check-up\'s 61 routing cases', () => {
  assert.equal(cases.length, 61); assert.equal(cases[0].id, 'r01'); assert.equal(cases.at(-1).id, 'r61');
});

test('route1Variants describes all five: 8, 7, 7, 6 and 6 fields; a to d send the live instructions with the lessons, e the bare ones; the probe measures only d and e', () => {
  const v = route1Variants(app, LESSONS);
  // a, b and c were decided in v6.8.8.3 (G4) and are no longer asked: 64 receipt metrics cannot carry all five. They stay described.
  assert.deepEqual(ROUTE1_VARIANTS, ['d', 'e']); assert.deepEqual(ROUTE1_MEASURED, ['d', 'e']); assert.deepEqual(Object.keys(v), ['a', 'b', 'c', 'd', 'e']);
  assert.deepEqual(Object.keys(v).map((k) => v[k].schema.fields.length), [8, 7, 7, 6, 6]);
  const req = app.REQUEST_FIELD.name, topic = app.CONTINUES_TOPIC_FIELD.name;
  assert.ok(names(v.a).includes(req) && names(v.a).includes(topic));
  assert.ok(!names(v.b).includes(req) && names(v.b).includes(topic));
  assert.ok(names(v.c).includes(req) && !names(v.c).includes(topic));
  for (const k of ['d', 'e']) assert.ok(!names(v[k]).includes(req) && !names(v[k]).includes(topic), k);
  for (const k of ['a', 'b', 'c', 'd']) { assert.ok(v[k].instructions.startsWith(app.ROUTER_INSTRUCTIONS), k); assert.ok(v[k].instructions.includes(LESSONS), `${k} carries the lessons`); }
  assert.equal(v.e.instructions, app.ROUTER_INSTRUCTIONS);
  assert.ok(v.e.instructions.length < v.a.instructions.length);
  // no lessons yet: every variant sends the bare instructions
  for (const k of Object.keys(v)) assert.equal(route1Variants(app, null)[k].instructions, app.ROUTER_INSTRUCTIONS);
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

/** Rows for 61 cases x 2 measured variants (d, e) x 2 samples: every decision right, then the exceptions named per variant. */
function rowsWith(fix) {
  const rows = [];
  for (const v of ROUTE1_VARIANTS) for (let s = 0; s < ROUTE1_SAMPLES; s++) for (const [i, c] of cases.entries()) {
    const r = { variant: v, id: c.id, sample: s, ok: true, intent: c.intent, ms: v === 'e' ? i + 1 : 1000 };
    rows.push(fix(r, i) ?? r);
  }
  return rows;
}

test('route1Metrics counts correct (right on both samples), right, unknown, failed, median, p90 and fields', () => {
  const variants = route1Variants(app, LESSONS);
  const wrong = 'small-talk';
  const rows = rowsWith((r) => {
    if (r.variant !== 'd') return null;
    if (r.id === 'r01' && r.sample === 0) return { ...r, intent: cases[0].intent === wrong ? 'chat' : wrong };   // right on one sample only
    if (r.id === 'r31') return { ...r, intent: 'unknown' };                                                        // unknown on both
    if (r.id === 'r32' && r.sample === 1) return { ...r, ok: false, intent: null, ms: NaN };                        // failed once
    if (r.id === 'r61') return { ...r, intent: cases[60].intent === wrong ? 'chat' : wrong };                        // wrong on both
    return null;
  });
  assert.equal(rows.length, 61 * 2 * 2);
  const m = route1Metrics(rows, cases, variants);
  assert.equal(m.cases, 61);
  assert.deepEqual([m.dCorrect, m.dRight, m.dUnknown, m.dFailed], [57, 122 - 1 - 2 - 1 - 2, BASE_UNKNOWN + 2, 1], 'r01, r31, r32 and r61 are not right on both samples');
  assert.deepEqual(missedIds(m.dMissLo, m.dMissHi), ['r01', 'r31', 'r32', 'r61']);
  assert.deepEqual([m.dMedianMs, m.dP90Ms, m.dFields], [1000, 1000, 6]);
  assert.deepEqual([m.eCorrect, m.eRight, m.eUnknown, m.eFailed, m.eMissLo, m.eMissHi], [61, 122, BASE_UNKNOWN, 0, 0, 0]);
  assert.deepEqual([m.eMedianMs, m.eP90Ms], [31, 55], 'each of 1..61 twice: median 31, p90 the 110th value');
  assert.deepEqual([m.dFields, m.eFields], [6, 6]); assert.ok(!('aCorrect' in m) && !('bCorrect' in m) && !('cCorrect' in m), 'a, b and c are not measured');
  assert.equal(m.dInstructionChars, variants.d.instructions.length); assert.equal(m.eInstructionChars, app.ROUTER_INSTRUCTIONS.length);
  // a case with no row at all counts as missed
  const fewer = route1Metrics(rows.filter((r) => !(r.variant === 'e' && r.id === 'r05')), cases, variants);
  assert.equal(fewer.eCorrect, 60); assert.deepEqual(missedIds(fewer.eMissLo, fewer.eMissHi), ['r05']);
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
const ACT_WORDINGS = Object.keys(app.ACT_WORDINGS);
const acts = ds.actSamples;
const asks = ds.requestSamples;
const REQUESTS = ['none', 'hold', 'deeper', 'qwen', 'waiting', 'save', 'resume'];

test('the request dataset: 24 cases, at least half none, unique ids, every value a real request, and the cases the kickoff names', () => {
  assert.ok(asks.length >= 16, `${asks.length} request cases`); assert.equal(asks.length, 24);
  assert.deepEqual(asks.map((c) => c.id), Array.from({ length: 24 }, (_, i) => `q${String(i + 1).padStart(2, '0')}`));
  assert.equal(new Set(asks.map((c) => c.id)).size, asks.length, 'ids are unique');
  for (const c of asks) {
    assert.ok(Array.isArray(c.request) && c.request.length === 1, `${c.id}: one allowed value`);
    assert.ok(REQUESTS.includes(c.request[0]), `${c.id}: ${c.request[0]} is one of REQUESTS`);
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`); assert.ok(typeof c.why === 'string' && c.why.trim(), `${c.id} has a why`);
    if (c.exchange) assert.ok(typeof c.exchange.reply === 'string' && c.exchange.reply, `${c.id}: an exchange has her reply`);
  }
  const none = asks.filter((c) => c.request[0] === 'none');
  assert.ok(none.length * 2 >= asks.length, `${none.length} of ${asks.length} are none`); assert.equal(none.length, 13);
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
  assert.ok(asks.filter((c) => c.request[0] === 'waiting').length >= 3, 'real waiting asks, and the ordinary asks that use the word are none (q23, q24)');
  for (const id of ['q23', 'q24']) { assert.equal(by(id).request[0], 'none', id); assert.match(by(id).text, /waiting/i, `${id} uses the word`); }
  const q08 = by('q08'); assert.equal(q08.request[0], 'none'); assert.ok(q08.exchange && /waiting for you/i.test(q08.exchange.reply), 'his words after her hold line are none');
  assert.ok(!/waiting/i.test(q08.text), 'q08 is his next words, not a waiting ask');
});

test('wordingPrefix, requestMissedIds and the floor', () => {
  assert.deepEqual(WORDINGS, ['n1', 'n1a', 'n1b']); assert.equal(app.LIVE_REQUEST_WORDING, 'n1');
  assert.deepEqual(WORDINGS.map(wordingPrefix), ['reqN1', 'reqN1a', 'reqN1b']); assert.equal(new Set(WORDINGS.map(wordingPrefix)).size, WORDINGS.length);
  assert.equal(ROUTE1_FLOOR, 47);
  assert.deepEqual(requestMissedIds(0, asks), []); assert.deepEqual(requestMissedIds(0b101, asks), ['q01', 'q03']);
  assert.deepEqual(requestMissedIds((1 << 23) | 1, asks), ['q01', 'q24']);
});

test('route1RequestMetrics: a case is right when every sample is its request; the miss mask names the others; the prefix names the keys', () => {
  const rowsFor = (pick) => asks.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, request: pick(c, s) })));
  const allRight = route1RequestMetrics(rowsFor((c) => c.request[0]), asks);
  assert.deepEqual(allRight, { requestCases: 24, requestCorrect: 24, requestMissMask: 0 });
  const some = route1RequestMetrics(rowsFor((c, s) => (c.id === 'q01' && s === 1 ? 'hold' : c.id === 'q03' ? 'hold' : c.request[0])), asks);
  assert.deepEqual([some.requestCases, some.requestCorrect, some.requestMissMask], [24, 22, 0b101], 'q01 wrong on one sample, q03 on both');
  assert.deepEqual(requestMissedIds(some.requestMissMask, asks), ['q01', 'q03']);
  const failed = route1RequestMetrics(rowsFor((c) => c.request[0]).map((r) => (r.id === 'q02' ? { ...r, ok: false, request: null } : r)), asks);
  assert.deepEqual([failed.requestCorrect, failed.requestMissMask], [23, 0b10], 'a failed decision is a miss');
  assert.deepEqual(route1RequestMetrics([], asks), { requestCases: 24, requestCorrect: 0, requestMissMask: (2 ** 24 - 1) >>> 0 }, 'no rows: every case missed');
  assert.deepEqual(route1RequestMetrics(rowsFor((c) => c.request[0]), asks, 'reqN1a'), { reqN1aCases: 24, reqN1aCorrect: 24, reqN1aMissMask: 0 });
  // a `none` case answered `hold` is a miss (the regression this gate exists for); the right answer to a hold case is not `none`
  assert.equal(route1RequestMetrics(rowsFor(() => 'none'), asks).requestCorrect, 13, 'answering none to everything is right only on the 13 none cases');
});

test('route1RequestWinner: most correct; a tie keeps live, then the listed order; null below the floor', () => {
  const m = (live, a, b, d = 55) => ({ dCorrect: d, reqN1Correct: live, reqN1aCorrect: a, reqN1bCorrect: b });
  assert.equal(route1RequestWinner(m(12, 14, 13), WORDINGS, 'n1'), 'n1a');
  assert.equal(route1RequestWinner(m(12, 11, 13), WORDINGS, 'n1'), 'n1b');
  assert.equal(route1RequestWinner(m(14, 14, 14), WORDINGS, 'n1'), 'n1', 'a tie keeps the live wording');
  assert.equal(route1RequestWinner(m(10, 14, 14), WORDINGS, 'n1'), 'n1a', 'a tie among others takes the earlier listed');
  assert.equal(route1RequestWinner(m(14, 10, 14), WORDINGS, 'n1b'), 'n1b', 'live is whatever the caller names');
  assert.equal(route1RequestWinner(m(14, 10, 14), WORDINGS, 'n1a'), 'n1', 'live not among the leaders: listed order');
  assert.equal(route1RequestWinner(m(24, 0, 0, ROUTE1_FLOOR), WORDINGS, 'n1'), 'n1', '47 is not below the floor');
  assert.equal(route1RequestWinner(m(24, 0, 0, ROUTE1_FLOOR - 1), WORDINGS, 'n1'), null, '46 is below it');
  assert.equal(route1RequestWinner({ reqN1Correct: 5 }, WORDINGS, 'n1'), null, 'no routing count: no winner');
});

test('factsSchemaIn swaps only the request field\'s description, copies, and adds the act field only when an act wording is named (5A F4)', () => {
  const notAct = (f) => f.name !== app.ACT_FIELD_NAME;
  for (const w of WORDINGS) for (const ex of [null, { said: 'a', reply: 'b' }]) {
    const base = app.turnFactsSchema(!!ex), baseFields = base.fields.filter(notAct), sch = factsSchemaIn(app, w, ex);
    assert.equal(sch.name, base.name); assert.deepEqual(sch.fields.map((f) => f.name), baseFields.map((f) => f.name), 'without an act wording the schema has no act_for_me: the request part is measured as before');
    const f = sch.fields.find((x) => x.name === app.REQUEST_FIELD.name);
    assert.equal(f.description, app.REQUEST_WORDINGS[w], w); assert.deepEqual(f.choices, app.REQUEST_FIELD.choices);
    for (const g of sch.fields.filter((x) => x.name !== f.name)) assert.deepEqual(g, baseFields.find((x) => x.name === g.name), `${g.name} unchanged`);
    if (f.choices) assert.notEqual(f.choices, app.REQUEST_FIELD.choices, 'the choices are a copy');
    for (const a of ACT_WORDINGS) {
      const withAct = factsSchemaIn(app, w, ex, a), last = withAct.fields.at(-1);
      assert.deepEqual(withAct.fields.map((x) => x.name), [...sch.fields.map((x) => x.name), 'act_for_me'], `${a}: the act field comes last, after the request and any exchange field`);
      assert.deepEqual(last, { name: 'act_for_me', kind: 'boolean', description: app.ACT_WORDINGS[a] }, `${a}: the field carries that wording`);
      assert.equal(withAct.fields.find((x) => x.name === app.REQUEST_FIELD.name).description, app.REQUEST_WORDINGS[w], 'the request wording is the one asked for');
    }
    assert.deepEqual(factsSchemaIn(app, w, ex, 'no-such-wording').fields.map((x) => x.name), sch.fields.map((x) => x.name), 'an unknown act wording adds nothing');
  }
  assert.equal(app.REQUEST_FIELD.description, app.REQUEST_WORDINGS[app.LIVE_REQUEST_WORDING]);
  assert.deepEqual(factsSchemaIn(app, 'n1', null).fields.map((f) => f.name), [app.REQUEST_FIELD.name]);
  assert.equal(new Set(WORDINGS.map((w) => app.REQUEST_WORDINGS[w])).size, 3, 'three different wordings');
  // K1/K2: the candidates change only how hold and waiting are described: n1's none and resume sentences are in both, and the live wording is n1
  const n1 = app.REQUEST_WORDINGS.n1, none = n1.slice(n1.indexOf('none:'), n1.indexOf(' hold:')), resume = n1.slice(n1.indexOf('resume:'), n1.indexOf(' deeper:'));
  assert.ok(none.length > 20 && resume.length > 20, 'the premise: n1 has a none and a resume sentence');
  for (const w of ['n1a', 'n1b']) { const t = app.REQUEST_WORDINGS[w]; assert.notEqual(t, n1, `${w} differs from n1`); assert.ok(t.includes(none), `${w} keeps n1's none sentence`); assert.ok(t.includes(resume), `${w} keeps n1's resume sentence`); assert.ok(t.includes('deeper: he asks her to think harder about it.') && t.includes('qwen:') && t.includes('save:'), `${w} keeps deeper, qwen and save`); }
});

/** The message part of a turn-facts prompt: after "The message: " when there is an exchange, else the prompt itself. */
const messageOf = (prompt) => { const i = prompt.lastIndexOf('The message: '); return i >= 0 ? prompt.slice(i + 'The message: '.length) : prompt; };
const wordingOf = (args) => { const d = args.schema.fields.find((f) => f.name === 'request')?.description; return WORDINGS.find((w) => app.REQUEST_WORDINGS[w] === d); };
const HEARD_WORDINGS = Object.keys(app.HEARD_WORDINGS), heards = ds.heardSamples;
const actWordingOf = (args) => { const d = args.schema.fields.find((f) => f.name === 'act_for_me')?.description; return ACT_WORDINGS.find((w) => app.ACT_WORDINGS[w] === d); };
const heardWordingOf = (args) => HEARD_WORDINGS.find((w) => app.HEARD_WORDINGS[w] === args.instructions);
/** What a correct on-device heard-word check answers for a sample: the misheard word and a fitting one, or nothing misheard. */
const rightHeard = (c) => (c.heard == null ? { misheard: false, heard_word: '', fitting_word: '' } : { misheard: true, heard_word: c.heard, fitting_word: c.meant[0] });
/** A fake LocAI Senses behind the launcher's invoke endpoint: availability, and a decision that answers the case's own intent.
 *  `wrongFor(c, args)` makes a routing decision unknown; `requestFor(ask, wording, args)` is the request the twin answers;
 *  `heardFor(sample, wording, args)` is what the heard-word check (schema HeardWord) answers; null fails the call.
 *  `actFor(case, actWording, args)` is the act_for_me the twin answers when the call carries that field (5A F4). */
function fakeSenses({ sink, wrongFor = () => false, requestFor = (ask) => ask.request[0], heardFor = (c) => rightHeard(c), actFor = (c) => c.act }) {
  const byText = new Map(cases.map((c) => [c.text, c]));
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/tai/native/invoke') {
      const b = JSON.parse(init.body), frame = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
      if (b.op === 'availability') return frame({ state: 'available' });
      if (b.op === 'decide') {
        sink.push({ kind: 'decide', args: b.args });
        if (b.args.schema.name === 'HeardWord') {   // a heard-word check: the sample by its exact sentence
          const c = heards.find((x) => x.text === b.args.prompt), values = c ? heardFor(c, heardWordingOf(b.args), b.args) : null;
          return values ? frame({ values, ms: 100 }) : new Response(`${JSON.stringify({ t: 'error', error: 'no answer' })}\n`);
        }
        if (b.args.schema.name === 'TaiTurnFacts') {   // a turn-facts call: find the case by its exact message, not a prefix (q03 is q02's first half)
          const msg = messageOf(b.args.prompt), ask = asks.find((q) => q.text === msg), act = acts.find((q) => q.text === msg);
          const carriesAct = b.args.schema.fields.some((f) => f.name === 'act_for_me');   // the fake twin answers the act field only when the call asks it
          return frame({ values: { request: ask ? requestFor(ask, wordingOf(b.args), b.args) : act ? act.request[0] : 'none', ...(carriesAct ? { act_for_me: act ? actFor(act, actWordingOf(b.args), b.args) : ask ? false : false } : {}) }, ms: 100 });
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

test('run: with a fake decision twin it measures, asks 61 x 2 x 2 routing decisions (variants d and e), then 14 x 3 x 2 heard-word checks, then 24 x 3 x 2 request decisions, then (24 + 20) x 2 x 2 act decisions, and says the estimate first', async () => {
  const { log, out } = cap(), variants = route1Variants(app, LESSONS);
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: log }) });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  const allDecides = log.filter((e) => e.kind === 'decide');
  assert.equal(allDecides.length, 61 * 2 * 2 + 14 * 3 * 2 + 24 * 3 * 2 + (24 + 20) * 2 * 2, '244 + 84 + 144 + 176 = 648 decisions');
  const decides = allDecides.slice(0, 244), heardAsksSeen = allDecides.slice(244, 244 + 84), requestAsks = allDecides.slice(328, 472), actAsksSeen = allDecides.slice(472);
  assert.ok(decides.every((d) => d.args.schema.name !== 'TaiTurnFacts' && d.args.schema.name !== 'HeardWord'), 'the 244 routing decisions come first');
  assert.ok(heardAsksSeen.every((d) => d.args.schema.name === 'HeardWord'), 'then the 84 heard-word checks');
  assert.ok(requestAsks.every((d) => d.args.schema.name === 'TaiTurnFacts' && d.args.instructions.startsWith(app.TURN_FACTS_INSTRUCTIONS) && d.args.temperature === 0), 'then the request samples use the turn-facts call');
  // the estimate line comes before the first decision, and says the number of decisions
  const firstDecide = log.findIndex((e) => e.kind === 'decide'), estimate = log.findIndex((e) => e.kind === 'say' && /648 on-device/.test(e.text));
  assert.ok(estimate >= 0 && estimate < firstDecide, 'the estimate line (648 decisions) is printed before the first decision');
  // routing: case-major within a sample, each case asks a..e in turn
  const which = new Map(ROUTE1_VARIANTS.map((v) => [sigOf(variants[v]), v]));
  const order = decides.map((d) => ({ text: d.args.prompt, v: which.get(sigOf(d.args)) }));
  assert.ok(order.every((o) => o.v), 'every routing decision carries variant d or e exactly');
  const expected = [];
  for (let s = 0; s < 2; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) expected.push({ text: c.text, v });
  assert.deepEqual(order, expected);
  // heard checks: sample-major, sample, then every heard wording in turn; the app's own call (the sentence as the prompt, HeardWord, temperature 0)
  const heardOrder = heardAsksSeen.map((d) => ({ text: d.args.prompt, w: heardWordingOf(d.args) }));
  assert.ok(heardOrder.every((o) => o.w), 'every heard check carries one of the three heard wordings exactly');
  const heardExpected = [];
  for (let s = 0; s < 2; s++) for (const c of heards) for (const w of HEARD_WORDINGS) heardExpected.push({ text: c.text, w });
  assert.deepEqual(heardOrder, heardExpected, 'interleaved across wordings: each sentence asks h0, h1, h2 in turn');
  for (const d of heardAsksSeen) { assert.equal(d.args.temperature, 0); assert.deepEqual(d.args.schema.fields.map((f) => f.name), app.HEARD_WORD_SCHEMA.fields.map((f) => f.name)); }
  // request asks: sample-major, case, then every wording in turn; each ask's request-field description is that wording
  const reqOrder = requestAsks.map((d) => ({ msg: messageOf(d.args.prompt), w: wordingOf(d.args) }));
  assert.ok(reqOrder.every((o) => o.w), 'every request ask carries one of the three wordings exactly');
  const reqExpected = [];
  for (let s = 0; s < 2; s++) for (const q of asks) for (const w of WORDINGS) reqExpected.push({ msg: q.text, w });
  assert.deepEqual(reqOrder, reqExpected, 'interleaved across wordings: each case asks n1, n1a, n1b in turn, then the next case');
  for (const d of requestAsks) { const f = d.args.schema.fields.find((x) => x.name === 'request'); assert.equal(f.description, app.REQUEST_WORDINGS[wordingOf(d.args)]); assert.deepEqual(f.choices, REQUESTS); }
  // an exchange case carries the continues-topic field; one without does not
  for (const d of requestAsks) { const q = asks.find((x) => x.text === messageOf(d.args.prompt)); assert.equal(d.args.schema.fields.length, q.exchange ? 2 : 1, q.id); }
  // act asks (5A F4): sample-major, then the 24 request cases and the 20 act cases, each under every act wording in turn, with the request wording that won (the live one here: a tie) and the act field last
  assert.equal(actAsksSeen.length, 176); assert.ok(actAsksSeen.every((d) => d.args.schema.name === 'TaiTurnFacts' && actWordingOf(d.args) && wordingOf(d.args) === app.LIVE_REQUEST_WORDING), 'every act ask names an act wording and carries the winning request wording');
  const actOrder = actAsksSeen.map((d) => ({ msg: messageOf(d.args.prompt), w: actWordingOf(d.args) })), actExpected = [];
  for (let s = 0; s < 2; s++) for (const c of [...asks, ...acts]) for (const w of ACT_WORDINGS) actExpected.push({ msg: c.text, w });
  assert.deepEqual(actOrder, actExpected, 'interleaved across act wordings: each case asks a1, a2 in turn');
  for (const d of actAsksSeen) { assert.equal(d.args.temperature, 0); assert.equal(d.args.schema.fields.at(-1).name, 'act_for_me', 'the act field is the last field'); assert.equal(d.args.schema.fields.at(-1).kind, 'boolean'); }
  // metrics
  assert.equal(r.metrics.cases, 61); assert.equal(r.metrics.lessonsChars, LESSONS.length); assert.equal(r.metrics.requestCases, 24); assert.equal(r.metrics.heardCases, 14);
  for (const v of ROUTE1_VARIANTS) assert.deepEqual([r.metrics[`${v}Correct`], r.metrics[`${v}Right`], r.metrics[`${v}Failed`]], [61, 122, 0], v);
  for (const w of WORDINGS) assert.deepEqual([r.metrics[`${wordingPrefix(w)}Correct`], r.metrics[`${wordingPrefix(w)}MissMask`]], [24, 0], w);
  for (const w of HEARD_WORDINGS) { const p = heardPrefix(w); assert.deepEqual([r.metrics[`${p}Correct`], r.metrics[`${p}MissMask`], r.metrics[`${p}FirstFixed`], r.metrics[`${p}FirstNothing`], r.metrics[`${p}FirstFailed`], r.metrics[`${p}OverBound`]], [14, 0, 2, 0, 0, 0], `${w}: all 14 right, the bread question fixed on both samples`); }
  assert.deepEqual(['heardH0Correct', 'heardH1Correct', 'heardH2Correct'].map((k) => k in r.metrics), [true, true, true]);
  for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number only (a receipt carries no text)`); }
  assert.equal(r.metrics.actCases, 20); for (const w of ACT_WORDINGS) assert.deepEqual([r.metrics[`${actPrefix(w)}Correct`], r.metrics[`${actPrefix(w)}MissMask`], r.metrics[`${actPrefix(w)}RequestCorrect`]], [20, 0, 24], `${w}: all 20 act cases right, none missed, the 24 request cases still right beside it`);
  assert.equal(Object.keys(r.metrics).length, 61, 'lessonsChars, cases, 2 x 10 routing, requestCases, 3 x 2 request, heardCases, 3 x 8 heard, actCases, 2 x 3 act');
  assert.ok(Object.keys(r.metrics).length <= RECEIPT_METRICS_MAX, `${Object.keys(r.metrics).length} metrics, at most ${RECEIPT_METRICS_MAX}`);
  assert.deepEqual(sanitizeResult('route1', { status: r.status, code: r.code, metrics: r.metrics, durationMs: 5 }).metrics, r.metrics, 'sanitizeResult keeps every metric');
  const identity = { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false };
  const rec = buildReceipt({ identity, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', status: r.status, code: r.code, metrics: r.metrics, durationMs: 5 }] }).results[0];
  assert.deepEqual(rec.metrics, r.metrics, 'buildReceipt keeps every metric');
  // printed lines: per wording the routing and request counts, then per heard wording its line, then the heard winner
  const text = sayLines(log);
  assert.match(text, /(^|\n)  d: 61\/61/); assert.match(text, /(^|\n)  e: 61\/61/); assert.doesNotMatch(text, /(^|\n)  [abc]: \d+\/61/, 'a, b and c are not printed');
  for (const w of WORDINGS) assert.match(text, new RegExp(`request wording ${w}( \\(live\\))?: routing 61/61 .*request 24/24, missed none`), w);
  assert.match(text, /request wording n1 \(live\)/); assert.doesNotMatch(text, /request wording n1a \(live\)/);
  for (const w of HEARD_WORDINGS) assert.match(text, new RegExp(`heard wording ${w}( \\(live\\))?: 14/14, missed none; h01 \\(the bread question\\): fixed 2, nothing misheard 0, unusable 0, failed 0; median 100 ms, 0 over 2500 ms`), w);
  assert.match(text, /heard wording h0 \(live\)/); assert.doesNotMatch(text, /heard wording h1 \(live\)/);
  assert.match(text, /heard winner: h0, the live wording\. Change nothing\./);
  for (const w of ACT_WORDINGS) assert.match(text, new RegExp(`act wording ${w}( \\(live\\))?: act 20/20, missed none; request beside it 24/24 \\(the request wording n1 alone: 24/24\\)`), w);
  assert.match(text, /act wording a1 \(live\)/); assert.doesNotMatch(text, /act wording a2 \(live\)/);
  assert.match(text, /act winner: a1, the live wording\. Change nothing\./);
});

test('run: the live wording wins a tie and the line says "Change nothing"', async () => {
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [] }) });   // every wording right on all 24: a tie
  const text = sayLines(log); assert.match(text, /winner: n1, the live wording\. Change nothing\./); assert.doesNotMatch(text, /request.*one-line change|no wording is chosen/);
  assert.equal(r.metrics.reqN1Correct, 24);
  // the live wording ahead of the others alone says it too
  const b = cap();
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: b.out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === app.LIVE_REQUEST_WORDING || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.match(sayLines(b.log), /winner: n1, the live wording\. Change nothing\./);
});

test('run: a non-live wording that answers more cases right wins, and the line names the one-line change', async () => {
  // right only under n1b on the 13 none cases; every other wording reads those as holds
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === 'n1b' || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.deepEqual([r.metrics.reqN1bCorrect, r.metrics.reqN1Correct, r.metrics.reqN1aCorrect], [24, 11, 11]);
  const missed = requestMissedIds(r.metrics.reqN1MissMask, asks); assert.equal(missed.length, 13); assert.ok(missed.every((id) => asks.find((q) => q.id === id).request[0] === 'none'));
  assert.equal(r.metrics.reqN1bMissMask, 0);
  const text = sayLines(log);
  assert.match(text, /winner: n1b\. The one-line change: in src\/utils\/tai\/router\/intents\.ts, LIVE_REQUEST_WORDING = 'n1b'\./); assert.doesNotMatch(text, /winner: n1, the live|no wording is chosen/);
  assert.match(text, /request wording n1 \(live\): routing 61\/61 .*request 11\/24, missed q0/);
  // a different non-live wording, right on a few cases only under it, still wins
  const c = cap();
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: c.out, fetchImpl: fakeSenses({ sink: [], requestFor: (ask, w) => (w === 'n1a' || ['q01', 'q02', 'q03'].every((id) => id !== ask.id) ? ask.request[0] : 'hold') }) });
  assert.match(sayLines(c.log), /winner: n1a\. The one-line change: .*LIVE_REQUEST_WORDING = 'n1a'\./);   // n1a is right on all 24; the others miss q01 to q03
});

test('run: with the live routing decision (d) under 47 of 61, no wording is chosen', async () => {
  const variants = route1Variants(app, LESSONS), isD = (args) => sigOf(args) === sigOf(variants.d);
  const first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isD(args) && first20.has(c.id), requestFor: (ask, w) => (w === 'n1b' || ask.request[0] !== 'none' ? ask.request[0] : 'hold') }) });
  assert.equal(r.metrics.dCorrect, 41); assert.ok(r.metrics.dCorrect < ROUTE1_FLOOR);
  const text = sayLines(log); assert.match(text, /routing 41\/61 is below 47: no wording is chosen on this run\./);
  assert.doesNotMatch(text, /(^|\n)  winner:|LIVE_REQUEST_WORDING|Change nothing\.\n.*routing/);
  // exactly 47 still chooses
  const last = cap(), first14 = new Set(cases.slice(0, 14).map((c) => c.id));
  const r47 = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: last.out, fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isD(args) && first14.has(c.id) }) });
  assert.equal(r47.metrics.dCorrect, 47); assert.match(sayLines(last.log), /winner: n1, the live wording\. Change nothing\./);
});

test('run: misses and unknowns are counted per measured variant in the result', async () => {
  const variants = route1Variants(app, LESSONS), sig = (a) => JSON.stringify([a.instructions, a.schema.fields.map((f) => f.name)]);
  const isE = (args) => sig(args) === sig(variants.e);
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: { write() {} },
    fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isE(args) && (c.id === 'r01' || c.id === 'r61') }) });
  assert.equal(r.metrics.eCorrect, 59); assert.equal(r.metrics.eUnknown, BASE_UNKNOWN + 4); assert.equal(r.metrics.dCorrect, 61);
  assert.deepEqual(missedIds(r.metrics.eMissLo, r.metrics.eMissHi), ['r01', 'r61']);
});

// K4b: the heard-word part. A case is right when every sample is right: the misheard word and a fitting one, or, for a clean sentence, nothing fixed.
const hCase = (heard, meant) => ({ id: 'x', heard, meant });
const hRow = (o) => ({ wording: 'h0', id: 'x', ok: true, outcome: 'nothing-misheard', heard: null, meant: null, ms: 100, ...o });

test('the heard dataset: 14 made-up sentences, 7 misheard and 7 clean, the bread question first, each heard word a whole word of its sentence', () => {
  assert.equal(heards.length, 14); assert.deepEqual(heards.map((c) => c.id), Array.from({ length: 14 }, (_, i) => `h${String(i + 1).padStart(2, '0')}`));
  assert.equal(heards.filter((c) => c.heard != null).length, 7); assert.equal(heards.filter((c) => c.heard == null).length, 7);
  assert.ok(heards[0].heard != null && /flowers/.test(heards[0].text), 'h01 is the shape of the bread question: flowers heard for flour');
  for (const c of heards) {
    assert.ok(typeof c.text === 'string' && c.text.trim(), `${c.id} has text`);
    if (c.heard != null) { assert.ok(new RegExp(`\\b${c.heard}\\b`, 'i').test(c.text), `${c.id}: "${c.heard}" is in its sentence`); assert.ok(Array.isArray(c.meant) && c.meant.length >= 1 && c.meant.every((m) => m === m.toLowerCase() && m !== c.heard), `${c.id}: fitting words`); }
  }
  assert.equal(new Set(heards.map((c) => c.id)).size, 14);
});

test('the heard wordings: h0 is the live one and the host\'s own prompt; h1 and h2 differ from it and from each other, and every one asks about the sentences together or alone', () => {
  assert.deepEqual(HEARD_WORDINGS, ['h0', 'h1', 'h2']); assert.equal(app.LIVE_HEARD_WORDING, 'h0');
  assert.equal(new Set(HEARD_WORDINGS.map((w) => app.HEARD_WORDINGS[w])).size, 3, 'three different wordings');
  assert.deepEqual(HEARD_WORDINGS.map(heardPrefix), ['heardH0', 'heardH1', 'heardH2']);
  for (const w of HEARD_WORDINGS) assert.match(app.HEARD_WORDINGS[w], /misheard is false/, `${w} says what to answer when every word fits`);
});

test('heardRight: a misheard sample needs the fix\'s word and a fitting word; a clean one is right unless a fix came back; a failed call is never right', () => {
  const bread = hCase('flowers', ['flour', 'flours']), clean = hCase(null);
  assert.equal(heardRight(bread, hRow({ outcome: 'fixed', heard: 'flowers', meant: 'flour' })), true);
  assert.equal(heardRight(bread, hRow({ outcome: 'fixed', heard: 'Flowers', meant: 'flours' })), true, 'case does not matter');
  assert.equal(heardRight(bread, hRow({ outcome: 'fixed', heard: 'flowers', meant: 'flower' })), false, 'a fix to a word that does not fit');
  assert.equal(heardRight(bread, hRow({ outcome: 'fixed', heard: 'buy', meant: 'flour' })), false, 'the wrong word picked');
  assert.equal(heardRight(bread, hRow({ outcome: 'nothing-misheard' })), false, 'nothing found');
  assert.equal(heardRight(bread, hRow({ outcome: 'unusable' })), false, 'a refused word');
  assert.equal(heardRight(clean, hRow({ outcome: 'nothing-misheard' })), true);
  assert.equal(heardRight(clean, hRow({ outcome: 'unusable' })), true, 'a refused word changes nothing in the search');
  assert.equal(heardRight(clean, hRow({ outcome: 'fixed', heard: 'wind', meant: 'wined' })), false, 'a fix on a clean sentence would change the search');
  assert.equal(heardRight(bread, hRow({ ok: false, outcome: null })), false); assert.equal(heardRight(clean, hRow({ ok: false, outcome: null })), false, 'a failed call is a miss on a clean sentence too');
});

test('route1HeardMetrics: cases right on every sample, the miss mask, the first case\'s answers, the median ms and the answers over the bound', () => {
  const sm = [{ id: 'a', heard: 'flowers', meant: ['flour'] }, { id: 'b', heard: null }, { id: 'c', heard: null }];
  const fixed = { outcome: 'fixed', heard: 'flowers', meant: 'flour' };
  const rows = [
    { ...hRow({ id: 'a', ...fixed, ms: 100 }) }, { ...hRow({ id: 'a', outcome: 'nothing-misheard', ms: 3000 }) },   // a: right once, nothing once: missed
    { ...hRow({ id: 'b', ms: 200 }) }, { ...hRow({ id: 'b', ms: 300 }) },                                           // b: right on both
    { ...hRow({ id: 'c', ms: 400 }) }, { ...hRow({ id: 'c', ok: false, outcome: null, ms: NaN }) },                  // c: one call failed: missed
  ];
  const m = route1HeardMetrics(rows, sm, 'heardH0', 2500);
  assert.deepEqual(m, { heardH0Correct: 1, heardH0MissMask: 0b101, heardH0FirstFixed: 1, heardH0FirstNothing: 1, heardH0FirstUnusable: 0, heardH0FirstFailed: 0, heardH0MedianMs: 300, heardH0OverBound: 1 });
  assert.deepEqual(Object.keys(m).length, 8); for (const v of Object.values(m)) assert.ok(typeof v === 'number' && Number.isFinite(v), 'numbers only');
  assert.equal(route1HeardMetrics(rows, sm, 'heardH0', 2500).heardH0OverBound, 1); assert.equal(route1HeardMetrics(rows, sm, 'heardH0', 100).heardH0OverBound, 4, 'over the bound given: every answer above 100 ms');
  const none = route1HeardMetrics([], sm, 'heardH1', 2500);
  assert.deepEqual([none.heardH1Correct, none.heardH1MissMask, none.heardH1MedianMs, none.heardH1OverBound], [0, 0b111, -1, 0], 'no rows: every case missed, no median');
  assert.equal(route1HeardMetrics([hRow({ id: 'a', ok: false, outcome: null, ms: NaN })], sm, 'heardH0', 2500).heardH0FirstFailed, 1, 'a failed first answer is counted');
  assert.equal(route1HeardMetrics([hRow({ id: 'a', outcome: 'unusable' })], sm, 'heardH0', 2500).heardH0FirstUnusable, 1);
});

test('route1HeardWinner: most correct; a tie keeps live, then the listed order', () => {
  const m = (a, b, c) => ({ heardH0Correct: a, heardH1Correct: b, heardH2Correct: c });
  assert.equal(route1HeardWinner(m(7, 12, 9), HEARD_WORDINGS, 'h0'), 'h1');
  assert.equal(route1HeardWinner(m(7, 9, 12), HEARD_WORDINGS, 'h0'), 'h2');
  assert.equal(route1HeardWinner(m(12, 12, 12), HEARD_WORDINGS, 'h1'), 'h1', 'a tie keeps the live wording');
  assert.equal(route1HeardWinner(m(5, 12, 12), HEARD_WORDINGS, 'h0'), 'h1', 'a tie among others takes the earlier listed');
  assert.equal(route1HeardWinner({}, HEARD_WORDINGS, 'h0'), 'h0', 'no counts at all: a tie, so live');
});

test('run: a heard wording that answers more sentences right wins, and the line names the one-line change; a failed check is counted, not hidden', async () => {
  // under h0 and h1 Apple finds nothing on the sentences with a misheard word; under h2 it finds the fix
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], heardFor: (c, w) => (w === 'h2' ? rightHeard(c) : { misheard: false, heard_word: '', fitting_word: '' }) }) });
  assert.deepEqual([r.metrics.heardH2Correct, r.metrics.heardH0Correct, r.metrics.heardH1Correct], [14, 7, 7]);
  assert.deepEqual([r.metrics.heardH0FirstFixed, r.metrics.heardH0FirstNothing, r.metrics.heardH2FirstFixed], [0, 2, 2], 'the bread question: nothing misheard under h0, fixed under h2');
  assert.deepEqual(requestMissedIds(r.metrics.heardH0MissMask, heards), heards.filter((c) => c.heard != null).map((c) => c.id), 'the seven misheard sentences are the misses');
  const text = sayLines(log);
  assert.match(text, /heard winner: h2\. The one-line change: in src\/utils\/tai\/browser\/heardWord\.ts, LIVE_HEARD_WORDING = 'h2'\./); assert.doesNotMatch(text, /heard winner: h0/);
  assert.match(text, /heard wording h0 \(live\): 7\/14, missed h01 h02 h03 h04 h05 h06 h07; h01 \(the bread question\): fixed 0, nothing misheard 2, unusable 0, failed 0/);
  assert.match(text, /heard wording h2: 14\/14, missed none/);
  // a word the host refuses (not a near spelling) is `unusable`, and every call failing is `failed`
  const u = cap();
  const ru = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: u.out, fetchImpl: fakeSenses({ sink: [], heardFor: (c) => (c.heard == null ? rightHeard(c) : { misheard: true, heard_word: c.heard, fitting_word: 'refrigerator' }) }) });
  assert.deepEqual([ru.metrics.heardH0FirstUnusable, ru.metrics.heardH0FirstFixed, ru.metrics.heardH0Correct], [2, 0, 7], 'unusable on the bread question; the seven clean ones are right');
  assert.match(sayLines(u.log), /heard wording h0 \(live\): 7\/14, .*unusable 2/);
  const f = cap();
  const rf = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: f.out, fetchImpl: fakeSenses({ sink: [], heardFor: () => null }) });
  assert.deepEqual([rf.metrics.heardH0FirstFailed, rf.metrics.heardH0Correct, rf.metrics.heardH0MedianMs], [2, 0, -1], 'every check failed: counted, no median');
  assert.match(sayLines(f.log), /heard wording h0 \(live\): 0\/14, .*failed 2; median -1 ms/);
});

test('run: not run off the Mac without the twin; the Mac check comes first', async () => {
  assert.deepEqual(await run({ platform: 'linux', root, app }), { status: 'not-run', code: 'PLATFORM' });
  assert.deepEqual(await run({ platform: 'win32', root, app, fetchImpl: async () => assert.fail('no call off the Mac') }), { status: 'not-run', code: 'PLATFORM' });
});

// 5A F4: the act part. A case is right when every sample's act_for_me is the case's; the request cases beside it are counted too.
test('the act dataset: 10 act cases and 10 that stay false, unique ids, made-up, every one with its expected request, and none a copy of a request case', () => {
  assert.equal(acts.length, 20); assert.equal(new Set(acts.map((c) => c.id)).size, 20, 'unique ids');
  assert.equal(acts.filter((c) => c.act === true).length, 10); assert.equal(acts.filter((c) => c.act === false).length, 10);
  assert.deepEqual(acts.slice(0, 10).map((c) => c.id), ['a01', 'a02', 'a03', 'a04', 'a05', 'a06', 'a07', 'a08', 'a09', 'a10']); assert.ok(acts.slice(0, 10).every((c) => c.act === true), 'a01 to a10 are acts');
  assert.deepEqual(acts.slice(10).map((c) => c.id), ['b01', 'b02', 'b03', 'b04', 'b05', 'b06', 'b07', 'b08', 'b09', 'b10']); assert.ok(acts.slice(10).every((c) => c.act === false), 'b01 to b10 stay false');
  for (const c of acts) { assert.equal(typeof c.act, 'boolean', c.id); assert.ok(c.text.length > 10, c.id); assert.ok(Array.isArray(c.request) && c.request.every((r) => REQUESTS.includes(r)), `${c.id} names a real request`); }
  assert.ok(acts.some((c) => /^How do I /.test(c.text) && !c.act), 'a how-to question is false'); assert.ok(acts.some((c) => /story/i.test(c.text) && !c.act), 'a story is false'); assert.ok(acts.some((c) => /^Thanks/.test(c.text) && !c.act), 'thanks is false');
  assert.ok(!acts.some((c) => asks.some((q) => q.text === c.text)), 'no act case is also a request case (the twin finds each by its text)');
  assert.deepEqual(ACT_WORDINGS, ['a1', 'a2']); assert.equal(app.LIVE_ACT_WORDING, 'a1'); assert.deepEqual(ACT_WORDINGS.map(actPrefix), ['actA1', 'actA2']);
});

test('route1ActMetrics: an act case is right when every sample says its act; the mask names the others; the request cases beside it are counted', () => {
  const rowsFor = (actOf, reqOf = (q) => q.request[0]) => [...acts.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, act: actOf(c, s) }))), ...asks.flatMap((q) => [0, 1].map((s) => ({ id: q.id, ok: true, request: reqOf(q, s), act: false })))];
  const right = route1ActMetrics(rowsFor((c) => c.act), acts, asks, 'actA1');
  assert.deepEqual(right, { actA1Correct: 20, actA1MissMask: 0, actA1RequestCorrect: 24 });
  const some = route1ActMetrics(rowsFor((c, s) => (c.id === 'a01' && s === 1 ? false : c.id === 'b02' ? true : c.act)), acts, asks, 'actA2');
  assert.deepEqual([some.actA2Correct, some.actA2MissMask], [18, (1 << 0) | (1 << 11)], 'a01 wrong on one sample, b02 (index 11) on both');
  assert.deepEqual(requestMissedIds(some.actA2MissMask, acts), ['a01', 'b02']);
  const failed = route1ActMetrics(rowsFor((c) => c.act).map((r) => (r.id === 'a03' ? { ...r, ok: false, act: null } : r)), acts, asks, 'actA1');
  assert.deepEqual([failed.actA1Correct, failed.actA1MissMask], [19, 1 << 2], 'a failed decision is a miss');
  const none = route1ActMetrics([], acts, asks, 'actA1'); assert.deepEqual([none.actA1Correct, none.actA1MissMask, none.actA1RequestCorrect], [0, (2 ** 20 - 1) >>> 0, 0], 'no rows: every act case missed and no request case right');
  // the act field lowering a request case is seen here, in the request count
  const lowered = route1ActMetrics(rowsFor((c) => c.act, (q) => (q.id === 'q01' ? 'hold' : q.request[0])), acts, asks, 'actA1'); assert.equal(lowered.actA1RequestCorrect, 23, 'one request case lost beside the act field');
  assert.equal(route1ActMetrics(rowsFor(() => false), acts, asks, 'actA1').actA1Correct, 10, 'answering false to everything is right only on the 10 false cases');
});

test('route1ActWinner: most act cases right among the wordings that keep the request cases; a tie keeps live; null when none qualifies or routing is below the floor', () => {
  const m = (a1, a2, r1, r2, d = 55) => ({ dCorrect: d, actA1Correct: a1, actA2Correct: a2, actA1RequestCorrect: r1, actA2RequestCorrect: r2 });
  assert.equal(route1ActWinner(m(18, 19, 24, 24), ACT_WORDINGS, 'a1', 24), 'a2', 'the more correct wins');
  assert.equal(route1ActWinner(m(19, 19, 24, 24), ACT_WORDINGS, 'a1', 24), 'a1', 'a tie keeps the live wording');
  assert.equal(route1ActWinner(m(19, 19, 24, 24), ACT_WORDINGS, 'a2', 24), 'a2', 'live is whatever the caller names');
  assert.equal(route1ActWinner(m(19, 19, 24, 24), ACT_WORDINGS, null, 24), 'a1', 'no live wording (the field is off): listed order');
  assert.equal(route1ActWinner(m(12, 19, 24, 23), ACT_WORDINGS, 'a1', 24), 'a1', 'a2 answers more act cases but lowers the request cases below the baseline: it is out');
  assert.equal(route1ActWinner(m(20, 20, 23, 22), ACT_WORDINGS, 'a1', 24), null, 'neither keeps the request cases: none');
  assert.equal(route1ActWinner(m(5, 5, 24, 24), ACT_WORDINGS, 'a1', 24), 'a1', 'a low act count still wins when it keeps the request cases (the line says what to read)');
  assert.equal(route1ActWinner(m(20, 0, 22, 24, ROUTE1_FLOOR), ACT_WORDINGS, 'a1', 22), 'a1', '47 is not below the floor');
  assert.equal(route1ActWinner(m(20, 0, 24, 24, ROUTE1_FLOOR - 1), ACT_WORDINGS, 'a1', 24), null, '46 is below it: no choice');
  assert.equal(route1ActWinner({ actA1Correct: 20, actA1RequestCorrect: 24 }, ACT_WORDINGS, 'a1', 24), null, 'no routing count: no choice');
  assert.equal(route1ActWinner(m(20, 20, 24, 24), ACT_WORDINGS, 'a1', 25), null, 'a baseline nobody reaches');
});

test('run: act lines name the live wording, and when another wording answers more act cases it names the one-line change', async () => {
  // a2 is right on every act case; a1 misses a01 and a02 (reads them false)
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], actFor: (c, w) => (w === 'a1' && ['a01', 'a02'].includes(c.id) ? false : c.act) }) });
  assert.deepEqual([r.metrics.actA1Correct, r.metrics.actA2Correct], [18, 20]); assert.deepEqual(requestMissedIds(r.metrics.actA1MissMask, acts), ['a01', 'a02']); assert.equal(r.metrics.actA2MissMask, 0);
  const text = sayLines(log);
  assert.match(text, /act wording a1 \(live\): act 18\/20, missed a01 a02; request beside it 24\/24/); assert.match(text, /act wording a2: act 20\/20, missed none/);
  assert.match(text, /act winner: a2\. The one-line change: in src\/utils\/tai\/router\/intents\.ts, LIVE_ACT_WORDING = 'a2'\./); assert.doesNotMatch(text, /act winner: a1/);
  // the live wording ahead says "Change nothing"
  const b = cap();
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: b.out, fetchImpl: fakeSenses({ sink: [], actFor: (c, w) => (w === 'a2' && c.id === 'b01' ? true : c.act) }) });
  assert.match(sayLines(b.log), /act winner: a1, the live wording\. Change nothing\./);
});

test('run: when no act wording keeps the request cases right, the line says the field goes off; with routing below the floor no act wording is chosen', async () => {
  // under both act wordings the twin reads q01 as hold (the request cases fall by one below the 24 the request wording alone gets)
  const variants = route1Variants(app, LESSONS), hasAct = (args) => args.schema.fields.some((f) => f.name === 'act_for_me');
  const { log, out } = cap();
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: [], requestFor: (q, w, args) => (hasAct(args) && q.id === 'q01' ? 'hold' : q.request[0]) }) });
  assert.deepEqual([r.metrics.actA1RequestCorrect, r.metrics.actA2RequestCorrect], [23, 23]); assert.equal(r.metrics.reqN1Correct, 24, 'the request wording alone is 24/24');
  const text = sayLines(log); assert.match(text, /act: no wording keeps the request cases right\. The one-line change: in src\/utils\/tai\/router\/intents\.ts, LIVE_ACT_WORDING = null\./); assert.doesNotMatch(text, /act winner/);
  assert.match(text, /act wording a1 \(live\): act 20\/20, missed none; request beside it 23\/24 \(the request wording n1 alone: 24\/24\)/);
  // routing d below 47 of 61: no act choice, and the act cases are still measured
  const isD = (args) => sigOf(args) === sigOf(variants.d), first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const low = cap();
  const rl = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: low.out, fetchImpl: fakeSenses({ sink: [], wrongFor: (c, args) => isD(args) && first20.has(c.id) }) });
  assert.equal(rl.metrics.dCorrect, 41); assert.equal(rl.metrics.actA1Correct, 20, 'still measured');
  const lt = sayLines(low.log); assert.match(lt, /routing 41\/61 is below 47: no act wording is chosen on this run\. Change nothing\./); assert.doesNotMatch(lt, /act winner|LIVE_ACT_WORDING/);
});

test('run: with no request winner (routing below the floor) the act part asks with the live request wording; with the field off in the app the act part is not asked', async () => {
  const variants = route1Variants(app, LESSONS), isD = (args) => sigOf(args) === sigOf(variants.d), first20 = new Set(cases.slice(0, 20).map((c) => c.id));
  const sink = [];
  await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: { write() {} }, fetchImpl: fakeSenses({ sink, wrongFor: (c, args) => isD(args) && first20.has(c.id), requestFor: (q, w) => (w === 'n1b' || q.request[0] !== 'none' ? q.request[0] : 'hold') }) });
  const actAsksSeen = sink.filter((e) => e.kind === 'decide' && e.args.schema.name === 'TaiTurnFacts' && e.args.schema.fields.some((f) => f.name === 'act_for_me'));
  assert.equal(actAsksSeen.length, 176); assert.ok(actAsksSeen.every((d) => wordingOf(d.args) === app.LIVE_REQUEST_WORDING), 'below the floor no request wording won, so the live one is used');
  const off = { ...app, ACT_WORDINGS: {} }, s2 = [];
  const r = await run({ platform: 'linux', twin: true, root, app: off, lessons: LESSONS, out: { write() {} }, fetchImpl: fakeSenses({ sink: s2 }) });
  assert.equal(s2.filter((e) => e.kind === 'decide').length, 472, 'no act wordings: the 472 decisions of before'); assert.equal(r.metrics.actCases, undefined);
});

test('the receipt: with the act part the result carries 61 numbers, at most 64, every one surviving sanitizeResult and buildReceipt', async () => {
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out: { write() {} }, fetchImpl: fakeSenses({ sink: [] }) });
  const keys = Object.keys(r.metrics); assert.equal(keys.length, 61); assert.ok(keys.length <= RECEIPT_METRICS_MAX, `${keys.length} metrics, at most ${RECEIPT_METRICS_MAX}`);
  for (const k of ['actCases', 'actA1Correct', 'actA1MissMask', 'actA1RequestCorrect', 'actA2Correct', 'actA2MissMask', 'actA2RequestCorrect']) assert.ok(k in r.metrics, k);
  for (const [k, v] of Object.entries(r.metrics)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' && Number.isFinite(v), `${k} is a number only`); }
  const result = { status: r.status, code: r.code, metrics: r.metrics, durationMs: 5 };
  assert.deepEqual(sanitizeResult('route1', result).metrics, r.metrics, 'sanitizeResult keeps every metric');
  const rec = buildReceipt({ identity: { commit: 'c'.repeat(40), tree: 'd'.repeat(40), dirty: false }, stage: 'route-1', probeListSha256: 'e'.repeat(64), mac: {}, startedAt: 1, finishedAt: 2, results: [{ id: 'route1', ...result }] }).results[0];
  assert.deepEqual(rec.metrics, r.metrics, 'buildReceipt keeps every metric');
});

test('the route-1 stage runs the kit check, the launcher and route1, a darwin module probe', () => {
  const list = JSON.parse(readFileSync(new URL('./probe-list.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.stages['route-1'], ['kit-self-check', 'locai-launcher', 'route1']);
  assert.equal(list.probes.route1.module, 'scripts/probe/probes/route1.mjs'); assert.equal(list.probes.route1.platform, 'darwin');
  assert.deepEqual(probeListProblems(loadProbeList(KIT_ROOT).list), []);
});
