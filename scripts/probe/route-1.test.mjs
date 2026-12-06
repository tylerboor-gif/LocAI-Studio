// v6.8.8.3 corrective G1: the route-1 probe (scripts/probe/probes/route1.mjs): its five variants, the miss masks, the metrics
// from synthetic rows, the whole run against a fake on-device decision twin, and where the stage is listed. $0; no Mac, no model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { appCode, route1Variants, missMasks, missedIds, route1Metrics, route1RequestMetrics, run, ROUTE1_VARIANTS, ROUTE1_SAMPLES } from './probes/route1.mjs';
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

test('route1RequestMetrics: a case is right when every sample is an allowed request; the miss mask names the others; counts stay in the receipt', () => {
  const asks = ds.requestSamples;
  assert.deepEqual(asks.map((c) => c.id), ['q01', 'q02', 'q03']);
  assert.ok(!asks.some((c) => c.request.includes('hold') && c.id !== 'q03'), '"keep going" and "go on" are never allowed to be a hold');
  assert.deepEqual(asks.find((c) => c.id === 'q03').request, ['hold']);
  const rowsFor = (pick) => asks.flatMap((c) => [0, 1].map((s) => ({ id: c.id, ok: true, request: pick(c, s) })));
  const allRight = route1RequestMetrics(rowsFor((c) => c.request[0]), asks);
  assert.deepEqual(allRight, { requestCases: 3, requestCorrect: 3, requestMissMask: 0 });
  // q01 wrong on one sample (a hold), q03 never answered by a hold: both missed; q02 right.
  const some = route1RequestMetrics(rowsFor((c, s) => (c.id === 'q01' && s === 1 ? 'hold' : c.id === 'q03' ? 'none' : c.request[0])), asks);
  assert.deepEqual([some.requestCases, some.requestCorrect, some.requestMissMask], [3, 1, 0b101]);
  // a failed decision is a miss; a case with no rows at all is a miss
  const failed = route1RequestMetrics(rowsFor((c) => c.request[0]).map((r) => (r.id === 'q02' ? { ...r, ok: false, request: null } : r)), asks);
  assert.deepEqual([failed.requestCorrect, failed.requestMissMask], [2, 0b010]);
  assert.deepEqual(route1RequestMetrics([], asks), { requestCases: 3, requestCorrect: 0, requestMissMask: 0b111 });
  // with the intent metrics: at most 64, valid names, numbers only, and every one survives sanitizeResult
  const metrics = { lessonsChars: LESSONS.length, ...route1Metrics(rowsWith(() => null), cases, route1Variants(app, LESSONS)), ...some };
  assert.ok(Object.keys(metrics).length <= 64, `${Object.keys(metrics).length} metrics`);
  for (const [k, v] of Object.entries(metrics)) { assert.match(k, KEY, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); assert.ok(typeof v !== 'number' || Number.isFinite(v), k); }
  assert.deepEqual(sanitizeResult('route1', { status: 'pass', code: 'MEASURED', metrics, durationMs: 5 }).metrics, metrics, 'sanitizeResult keeps the request metrics');
  assert.equal(metrics.cases, 61, 'the intent counts are unchanged');
});

/** A fake LocAI Senses behind the launcher's invoke endpoint: availability, and a decision that answers the case's own intent. */
function fakeSenses({ sink, wrongFor = () => false }) {
  const byText = new Map(cases.map((c) => [c.text, c]));
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    if (u.pathname === '/tai/native/invoke') {
      const b = JSON.parse(init.body), frame = (result) => new Response(`${JSON.stringify({ t: 'result', result })}\n`);
      if (b.op === 'availability') return frame({ state: 'available' });
      if (b.op === 'decide') {
        sink.push({ kind: 'decide', args: b.args });
        const c = byText.get(b.args.prompt);
        const ask = c ? null : ds.requestSamples.find((q) => b.args.prompt.includes(q.text));   // a turn-facts call (S2): the allowed request
        if (ask) return frame({ values: { request: (wrongFor(ask, b.args) ? 'hold' : ask.request[0]) }, ms: 100 });
        return frame({ values: { intent: wrongFor(c, b.args) ? 'unknown' : c?.intent }, ms: 100 });
      }
    }
    return Response.json({});
  };
  return fetchImpl;
}

test('run: with a fake decision twin it measures, asks exactly 61 x 5 x 2 decisions interleaved, and says the estimate first', async () => {
  const log = [], variants = route1Variants(app, LESSONS);
  const out = { write: (t) => { log.push({ kind: 'say', text: String(t) }); } };
  const r = await run({ platform: 'linux', twin: true, root, app, lessons: LESSONS, out, fetchImpl: fakeSenses({ sink: log }) });
  assert.deepEqual([r.status, r.code], ['pass', 'MEASURED'], JSON.stringify(r));
  const allDecides = log.filter((e) => e.kind === 'decide');
  // v6.8.8.6 session 4 (S2): after the 610 intent decisions, the 3 request samples are asked twice each (6 turn-facts calls).
  assert.equal(allDecides.length, 61 * 5 * 2 + 3 * 2);
  const decides = allDecides.slice(0, 61 * 5 * 2), requestAsks = allDecides.slice(61 * 5 * 2);
  assert.ok(requestAsks.every((d) => d.args.instructions.startsWith(app.TURN_FACTS_INSTRUCTIONS) && d.args.temperature === 0), 'the request samples use the turn-facts call, after the intent cases');
  assert.deepEqual([r.metrics.requestCases, r.metrics.requestCorrect, r.metrics.requestMissMask], [3, 3, 0]);
  // the estimate line comes before the first decision, and says the number of decisions
  const firstDecide = log.findIndex((e) => e.kind === 'decide'), estimate = log.findIndex((e) => e.kind === 'say' && /610/.test(e.text));
  assert.ok(estimate >= 0 && estimate < firstDecide, 'the estimate line is printed before the first decision');
  // which variant a decision was for: the one whose instructions and field names it carries
  const sig = (a) => JSON.stringify([a.instructions, a.schema.fields.map((f) => f.name)]);
  const which = new Map(ROUTE1_VARIANTS.map((v) => [sig(variants[v]), v]));
  const order = decides.map((d) => ({ text: d.args.prompt, v: which.get(sig(d.args)) }));
  assert.ok(order.every((o) => o.v), 'every decision carries one of the five variants exactly');
  const expected = [];
  for (let s = 0; s < 2; s++) for (const c of cases) for (const v of ROUTE1_VARIANTS) expected.push({ text: c.text, v });
  assert.deepEqual(order, expected, 'case-major within a sample: each case asks a, b, c, d, e in turn, then the next case');
  assert.ok(decides.every((d) => d.args.temperature === 0));
  assert.equal(r.metrics.cases, 61); assert.equal(r.metrics.lessonsChars, LESSONS.length);
  for (const v of ROUTE1_VARIANTS) assert.deepEqual([r.metrics[`${v}Correct`], r.metrics[`${v}Right`], r.metrics[`${v}Failed`]], [61, 122, 0], v);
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
