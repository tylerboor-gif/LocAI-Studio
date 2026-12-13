// v6.8.8.3 Gate 0 (G0.1) — stage sleep-1: five results, each within the receipt's limits, none dropped by the receipt, no
// memory or turn text in any of them, the dry run read once. The body comes from the real dryRun on a fixture store.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryStore } from '../tai-store/memory.mjs';
import { createSleepService } from '../tai-store/sleep.mjs';
import { SIGNALS } from '../tai-store/sleepLearn.mjs';
import { buildReceipt } from './receipt.mjs';
import { loadProbeList, probeListProblems } from './kit.mjs';
import { pascal, MAX_RESULT_METRICS } from './probes/sleep1-dry-run.mjs';
import * as memories from './probes/sleep1-memories.mjs';
import * as turnsStep from './probes/sleep1-turns.mjs';
import * as friction from './probes/sleep1-friction.mjs';
import * as learning from './probes/sleep1-learning.mjs';
import * as passesStep from './probes/sleep1-passes.mjs';

const STEPS = { 'sleep1-memories': memories, 'sleep1-turns': turnsStep, 'sleep1-friction': friction, 'sleep1-learning': learning, 'sleep1-passes': passesStep };
const METRIC = /^[a-z][a-zA-Z0-9_]{0,47}$/;
// A stand-in for the router's instructions (test input, never sent to a model).
const BASE_RULES = 'R';
const PLANTED = 'PLANTED-SECRET-TEXT the album Harbour Lights';
const HOUR = 3_600_000;
const NOW = new Date(2026, 10, 27, 10).getTime();
const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40), dirty: false, head: 'a'.repeat(40), expectedCommit: 'a'.repeat(40) };
const mac = { macos: '27.0', build: '1', chip: 'M4', locai: '6.8.8.3' };

/* ───────── the real dry run, on a fixture store ───────── */
const turn = (n, at, intent, o = {}) => ({ turnId: `t${n}`, sessionId: o.sessionId ?? `s${n}`, at, mode: o.mode ?? 'qwen-apple', answeredBy: o.answeredBy ?? 'apple',
  route: { intent, tier: 'apple-model', ...(o.route ?? {}) }, outcome: o.outcome ?? {}, ...(o.apple ? { apple: o.apple } : {}), text: { prompt: o.prompt ?? `${PLANTED} ${n}`, response: PLANTED } });
/** One record for every one of the 16 signals (some in the old shape, some with Gate F's fields), several modes, tiers, a late decision. */
function turnsFixture() {
  const t = NOW - 5 * HOUR, rs = [];
  const add = (...a) => rs.push(turn(rs.length, t + rs.length * 1000, ...a));
  add('chat', { answeredBy: 'apple-then-qwen' });                                                              // double-handled
  add('chat', { route: { handUp: { by: 'apple' } } });                                                         // hand-up
  add('chat', { route: { lateDecision: true } });                                                              // late-decision
  add('chat', { outcome: { reaskedWithin30s: true } });                                                        // re-asked
  add('chat', { outcome: { ownerCorrection: true } });                                                         // corrected
  add('chat', { outcome: { cutOff: true, cutOffFacts: { echo: 'keep', playing: true }, endedBy: 'barge-in' } });             // cut-off (v6.8.8.3 E3.2: Ty barged in on audible playback, echo not dropped)
  add('chat', { route: { needsFreshInformation: true } });                                                     // fresh-without-lookup
  add('calendar', {});                                                                                         // calendar-without-read
  rs.push(turn('offer', t + 50_000, 'chat', { sessionId: 'so', route: { offer: { kind: 'lookup' } } }));
  rs.push(turn('offered', t + 51_000, 'chat', { sessionId: 'so', route: { continuesTopic: true, offerAccepted: { ran: false }, lookup: { source: 'turn' } } }));   // offer-accepted-not-done, lookup-query-off-subject
  add('web', { route: { lookup: { followUp: true } }, outcome: { reaskedWithin30s: true } });                  // followup-other-topic
  add('chat', { route: { deepDeclined: true } });                                                              // deep-declined-without-lookup
  add('chat', { route: { repeatedOwnLine: true } });                                                           // repeated-own-line
  add('chat', { route: { refusal: true } });                                                                   // guardrail-refusal
  add('file-search', { apple: { tools: [{ capability: 'file', outcome: 'failed' }] } });                       // tool-missed-files
  add('chat', { apple: { tools: [{ capability: 'mail', outcome: 'failed' }] } });                              // tool-missed-mail
  // no intent at all: a late decision, a refused one; and one typed unknown
  add(undefined, { route: { decisionLate: true } });
  add(undefined, { route: { refusal: true, tier: 'qwen' } });
  add('unknown', {});
  // modes and tiers beyond the pair
  add('chat', { mode: 'qwen-only', answeredBy: 'qwen', route: { tier: 'qwen', deepBrain: 'qwen', memory: { ids: ['m1'], scores: [0.5] } } });
  add('chat', { mode: 'cloud', answeredBy: 'cloud', route: { tier: 'cloud', deepBrain: 'cloud', memory: { ids: [], scores: [] } } });
  add('chat', { mode: 'apple-only', route: { tier: 'apple-fast' } });
  // a miss with a writing pin bar missed (many intents, so more than four misses)
  for (const intent of ['writing', 'code', 'math', 'maps', 'music', 'news']) for (let i = 0; i < 3; i++) add(intent, { outcome: i === 0 ? { reaskedWithin30s: true } : {} });
  return rs;
}
function pccFake() {
  return { ready: () => true, quota: async () => ({ appleState: 'approaching-limit' }), chat: async () => ({ text: '{}', receipt: { ok: true, totalMs: 4 } }) };
}
async function realBody() {
  let t = NOW;
  const store = createMemoryStore({ dir: mkdtempSync(join(tmpdir(), 's1-mem-')), now: () => t });
  store.put({ text: `Ty likes ${PLANTED} a lot`, kind: 'fact', source: 'owner' }, { by: 'owner' });
  store.put({ text: 'Ty is learning Portuguese for a trip', kind: 'preference', source: 'tai-learned' }, { by: 'tai' });
  store.put({ text: 'Ty went climbing with Mara last spring', kind: 'event', source: 'tai-noticed' }, { by: 'noticer' });
  store.put({ text: 'Imported note about the garden shed', kind: 'note', source: 'imported' }, { by: 'import' });
  const dead = store.put({ text: 'Ty prefers tea in the evening', kind: 'preference', source: 'owner' }, { by: 'owner' }).memory;
  store.remove(dead.id, { by: 'owner' });
  const dir = mkdtempSync(join(tmpdir(), 's1-dir-'));
  const turns = turnsFixture();
  const svc = createSleepService({ dir, memory: () => store, turns: () => turns, decide: async () => ({ values: {} }), now: () => t, autoTick: false, pcc: pccFake(),
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: () => ({ samples: [], router: { instructions: BASE_RULES, schema: { name: 'R', fields: [] } } }),
    rules: () => ({ rules: [] }), setPin: () => {} });
  // ten finished passes and two older (the body keeps the last ten), a yield, and private-cloud rows in the last day
  const rows = [];
  for (let i = 12; i >= 1; i--) rows.push({ type: 'finished', passId: `p${i}`, at: NOW - i * 3 * HOUR, steps: 5 + i, changes: i % 3, looked: { turns: 3, memories: 4 }, candidates: i % 4, kept: i % 2, dropped: 0, brains: i % 2 ? 'on-device only' : 'on-device + private cloud', pccCalls: i % 5, seen: {} });
  rows.push({ type: 'yield', passId: 'p3', at: NOW - 9 * HOUR, why: 'conversation' }, { type: 'yield', passId: 'p4', at: NOW - 12 * HOUR, why: 'conversation' });
  for (let i = 0; i < 4; i++) rows.push({ type: 'pcc', passId: 'p1', at: NOW - 3 * HOUR - i, what: 'merge', ok: true });
  appendFileSync(join(dir, 'journal.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  return JSON.parse(JSON.stringify(await svc.dryRun()));
}
/** The worst case a careless builder could produce: planted words in every kind of string field, extra fields, lots of modes. */
function worstBody() {
  const map = (prefix, n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`${prefix}${i}`, i + 1]));
  return {
    memories: { live: 12, retired: 3, liveByTier: { core: 2, known: 6, noticed: 4 }, liveBySource: { owner: 5, 'tai-learned': 2, imported: 1 }, liveByKind: map('kind', 6), retiredBySource: { owner: 1 }, text: PLANTED },
    turns: { day: { n: 20, withRoute: 20, withMemoryIds: 3, withMemoryIdsNonEmpty: 2, deepTurns: 4, deepWithMemory: 1, byMode: map('mode', 8) },
      week: { n: 90, withRoute: 90, withMemoryIds: 30, withMemoryIdsNonEmpty: 20, deepTurns: 25, deepWithMemory: 10, byMode: map('mode', 8), byTier: map('tier', 5), byAnsweredBy: map('by', 6), byDeepBrain: map('deep', 3),
        intent: { missing: 7, unknown: 2, missingLate: 3, missingByTier: map('tier', 4), unknownByTier: map('tier', 2), unknownBySignal: map('sig', 3) } } },
    friction: { signals: Object.fromEntries(SIGNALS.map((s, i) => [s, i + 1])), seen: { 'repeated-own-line': 2, 'tool-missed-files': 1 }, remedies: { a: PLANTED }, signalsNewOnly: [PLANTED], known: [PLANTED],
      newRecords: 10, oldRecords: 80, newSignals: Object.fromEntries(SIGNALS.map((s, i) => [s, i])), oldSignals: Object.fromEntries(SIGNALS.map((s, i) => [s, i + 2])) },
    consolidation: { steps: map('step', 10) },
    candidates: { byKind: { 'routing-pin': 1, 'decision-lesson': 2 }, skipped: { pinned: 0, taught: 1, dismissed: 0, tried: 2 }, draftable: 3, unjudgeable: 2, quiet: false, draftsLeft: 2, draftsUsed: 1,
      misses: Array.from({ length: 7 }, (_, i) => ({ intent: `intent-${i}`, turns: 10 + i, appleShare: 0.5, frictionRate: 0.2, missed: ['rate', 'worse', 'turns'], text: PLANTED })) },
    fit: { used: 11, unused: 4, minScore: 0.35, basis: PLANTED, needed: 10 },
    privateCloud: { reachable: true, mayWrite: false, callsLeft: 15, perNight: 15, used: 0, appleState: 'approaching-limit', why: 'limited' },
    passes: Array.from({ length: 10 }, (_, i) => ({ at: NOW - (10 - i) * HOUR, steps: 9, changes: 2, yields: 0, brains: PLANTED, candidates: 2, kept: 1, pccCalls: 1, text: PLANTED })),
    windowDays: 7, notes: PLANTED, memoryTexts: [PLANTED], turnText: PLANTED,
  };
}

const respond = (body) => { const calls = []; const f = async (url, o) => { calls.push({ url, method: o?.method }); return { ok: true, status: 200, json: async () => body }; }; f.calls = calls; return f; };
const ctxOf = (fetchImpl) => ({ platform: 'darwin', fetchImpl, now: () => NOW });
const roundTrip = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);

async function runAll(body) {
  const f = respond(body), results = [];
  for (const [id, m] of Object.entries(STEPS)) results.push({ id, ...(await m.run(ctxOf(f))) });
  return { results, f };
}
const receiptOf = (results) => buildReceipt({ identity, stage: 'sleep-1', probeListSha256: 'c'.repeat(64), mac, results, startedAt: '2026-11-27T10:00:00Z', finishedAt: '2026-11-27T10:01:00Z', detailFor: () => true });

/* ───────── leaf coverage ───────── */
function leaves(o, path = []) {
  if (typeof o === 'number' || typeof o === 'boolean') return [path];
  if (Array.isArray(o)) return o.flatMap((v, i) => leaves(v, [...path, i]));
  if (o && typeof o === 'object') return Object.entries(o).flatMap(([k, v]) => leaves(v, [...path, k]));
  return [];
}
const get = (o, p) => p.reduce((x, k) => x?.[k], o);
/** The metric a body leaf is expected under, written here from the metric naming rule (prefix + PascalCase key), not taken from the library. */
const MAPS = [['memories.liveByTier', 'liveTier'], ['memories.liveBySource', 'liveSource'], ['memories.liveByKind', 'liveKind'], ['memories.retiredBySource', 'retiredSource'],
  ['turns.week.byMode', 'weekMode'], ['turns.week.byTier', 'weekTier'], ['turns.week.byAnsweredBy', 'weekBy'], ['turns.week.byDeepBrain', 'weekDeep'], ['turns.week.intent.missingByTier', 'weekNoIntentTier'], ['turns.week.intent.unknownByTier', 'weekUnknownTier'], ['turns.week.intent.unknownBySignal', 'weekUnknownSignal'],
  ['friction.signals', 'friction'], ['friction.seen', 'seen'], ['friction.newSignals', 'newSig'], ['friction.oldSignals', 'oldSig'],
  ['consolidation.steps', 'step'], ['candidates.byKind', 'cand'], ['candidates.skipped', 'skipped']];
const SCALARS = { 'memories.live': 'memoriesLive', 'memories.retired': 'memoriesRetired', 'turns.week.intent.missing': 'weekIntentMissing', 'turns.week.intent.unknown': 'weekIntentUnknown', 'turns.week.intent.missingLate': 'weekIntentMissingLate',
  'friction.newRecords': 'recordsNew', 'friction.oldRecords': 'recordsOld', 'candidates.draftable': 'candDraftable', 'candidates.unjudgeable': 'candUnjudgeable', 'candidates.draftsLeft': 'draftsLeft', 'candidates.draftsUsed': 'draftsUsed24h', 'candidates.quiet': 'quiet',
  'fit.used': 'fitUsed', 'fit.unused': 'fitUnused', 'fit.needed': 'fitNeeded', 'fit.minScore': 'fitMinScore', 'privateCloud.reachable': 'pccReachable', 'privateCloud.mayWrite': 'pccMayWrite', 'privateCloud.callsLeft': 'pccCallsLeft',
  'privateCloud.perNight': 'pccPerNight', 'privateCloud.used': 'pccUsed24h', 'privateCloud.teacher.perNight': 'teacherPerNight', 'privateCloud.teacher.used': 'teacherUsed24h', 'privateCloud.teacher.rows': 'teacherRows', 'windowDays': 'windowDays' };
function expectedMetric(path, body) {
  const dotted = path.join('.');
  if (path[0] === 'passes' && Number.isInteger(path[1]) && ['steps', 'changes', 'candidates', 'kept', 'pccCalls'].includes(path[2])) return `p${Math.min(10, body.passes.length) - path[1]}${pascal(path[2])}`;   // newest first
  if (SCALARS[dotted]) return SCALARS[dotted];
  const [sec, k, leaf] = path;
  if (sec === 'turns' && (k === 'day' || k === 'week') && path.length === 3) return `turns${pascal(k)}${pascal(leaf)}`;
  for (const [p, pre] of MAPS) if (dotted.startsWith(`${p}.`) && path.length === p.split('.').length + 1) return `${pre}${pascal(path.at(-1))}`;
  return null;
}
/** Deliberate exceptions: leaves that are not one metric each. Anything else a body carries as a number or flag must be a metric. */
const EXCEPTIONS = [
  ['turns.day.by*: the last day\'s totals only (turnsMetrics reads the day\'s scalars; the by-maps are the week\'s)', (p) => p[0] === 'turns' && p[1] === 'day' && /^by/.test(p[2])],
  ['passes[].at: becomes pNAgoH (hours ago)', (p) => p[0] === 'passes' && p[2] === 'at'],
  ['passes[].yields: summed into passesYields', (p) => p[0] === 'passes' && p[2] === 'yields'],
  ['candidates.misses[]: the four largest by turns only (checked below); `missed` is an array', (p) => p[0] === 'candidates' && p[1] === 'misses'],
  ['privateCloud.appleState / why are strings, flags (checked below)', (p) => p[0] === 'privateCloud' && ['appleState', 'why'].includes(p[1])],
  ['fit.basis is a string', (p) => p[0] === 'fit' && p[1] === 'basis'],
  ['friction.remedies / known / signalsNewOnly are strings and arrays', (p) => p[0] === 'friction' && ['remedies', 'known', 'signalsNewOnly'].includes(p[1])],
];
const isException = (p) => EXCEPTIONS.some(([, f]) => f(p));

function checkRun(body, label) {
  return async () => {
    const { results, f } = await runAll(body);
    const receipt = receiptOf(results);
    assert.equal(f.calls.length, 1, `${label}: the dry run is fetched once for all five steps`);
    assert.deepEqual(f.calls[0], { url: 'http://127.0.0.1:8890/tai/sleep/dry-run', method: 'GET' });
    assert.equal(receipt.results.length, 5);
    const all = {};
    receipt.results.forEach((rr, i) => {
      const made = results[i].metrics;
      assert.equal(results[i].status, 'pass', `${rr.id}: ${results[i].code}`);
      assert.ok(Object.keys(made).length <= MAX_RESULT_METRICS && Object.keys(made).length <= 64, `${rr.id} makes ${Object.keys(made).length} metrics`);
      for (const k of Object.keys(made)) assert.match(k, METRIC, `${rr.id}: ${k}`);
      assert.deepEqual(rr.metrics, Object.fromEntries(Object.entries(made).map(([k, v]) => [k, roundTrip(v)])), `${rr.id}: the receipt dropped or changed a metric`);
      assert.ok(!('metricsDropped' in made), `${rr.id}: over the limit (metricsDropped ${made.metricsDropped})`);
      Object.assign(all, made);
    });
    assert.ok(!JSON.stringify(receipt).includes('PLANTED'), `${label}: planted text in the receipt`);
    assert.ok(!JSON.stringify(receipt).includes('Harbour'));
    return { results, receipt, all };
  };
}

test('real dry run: five steps, every metric survives the receipt, within 64 each, valid names, no planted text, fetched once', async () => {
  const body = await realBody();
  assert.ok(Object.keys(body.friction.signals).length >= 14, 'the fixture shows (nearly) every signal');
  const { all } = await checkRun(body, 'real')();
  assert.ok(Object.keys(all).length > 100, 'a rich body produces plenty of metrics');
});

test('real dry run: every signal of the 16 is in signals, newSignals or oldSignals, and each shows as a metric', async () => {
  const body = await realBody();
  const seen = new Set([...Object.keys(body.friction.signals), ...Object.keys(body.friction.newSignals), ...Object.keys(body.friction.oldSignals)]);
  assert.deepEqual(SIGNALS.filter((s) => !seen.has(s)), [], 'every signal appears in the fixture');
  const { all } = await checkRun(body, 'real')();
  for (const s of SIGNALS) if (body.friction.signals[s] != null) assert.equal(all[`friction${pascal(s)}`], body.friction.signals[s], s);
});

test('worst-case body: five steps, none dropped, within 64, valid names, planted text nowhere', checkRun(worstBody(), 'worst'));

for (const [label, make] of [['real', realBody], ['worst-case', async () => worstBody()]]) {
  test(`coverage (${label}): every number and flag of the dry run is a metric, apart from the listed exceptions`, async () => {
    const body = await make();
    const { all } = await checkRun(body, label)();
    const missing = [];
    for (const p of leaves(body)) {
      if (isException(p)) continue;
      const name = expectedMetric(p, body);
      if (!name) { missing.push(`${p.join('.')}: no metric expected (an unlisted leaf)`); continue; }
      if (!(name in all)) { missing.push(`${p.join('.')}: ${name} is not produced`); continue; }
      if (all[name] !== get(body, p)) missing.push(`${p.join('.')}: ${name} is ${all[name]}, the body says ${get(body, p)}`);
    }
    assert.deepEqual(missing, []);
  });
}

test('the listed exceptions each become what they say: pNAgoH, passesYields, the four largest misses, the apple state and why as flags', async () => {
  const body = worstBody();
  body.passes.forEach((p, i) => { p.yields = i % 2; });
  const { all } = await checkRun(body, 'worst')();
  // passes: newest is the last element; p1 is the newest
  assert.equal(all.p1AgoH, 1); assert.equal(all.p10AgoH, 10);
  assert.equal(all.p1Steps, 9); assert.equal(all.p1PccCalls, 1); assert.equal(all.passesN, 10);
  assert.equal(all.passesYields, body.passes.reduce((n, p) => n + p.yields, 0));
  assert.ok(!Object.keys(all).some((k) => /^p11/.test(k)));
  // misses: only the four largest by turns, the rest are counted
  assert.equal(all.missesN, 7);
  const missKeys = Object.keys(all).filter((k) => /^miss[A-Z].*Turns$/.test(k) && k !== 'missesN');
  assert.deepEqual(missKeys.sort(), ['missIntent3Turns', 'missIntent4Turns', 'missIntent5Turns', 'missIntent6Turns']);
  assert.equal(all.missIntent6Turns, 16);
  // the private cloud's words become true/false flags
  assert.equal(all.pccStateApproachingLimit, true); assert.equal(all.pccStateBelowLimit, false); assert.equal(all.pccStateLimitReached, false);
  assert.equal(all.pccWhyLimited, true); assert.equal(all.pccWhyNightlyCap, false);
  assert.ok(!('fitBasis' in all));
});

test('an empty or missing body still gives valid metrics (no throw, no invalid names)', async () => {
  for (const b of [{ memories: {} }, { memories: { live: 0 }, passes: 'x', candidates: { misses: 'x' } }]) {
    const { results } = await runAll(b);
    for (const r of results) { assert.equal(r.status, 'pass'); for (const k of Object.keys(r.metrics)) assert.match(k, METRIC); }
  }
});

test('not-run PLATFORM off darwin; not-run LOCAI_NOT_RUNNING on ECONNREFUSED; fail SLEEP_NOT_RUNNING on 404; GET on the loopback dry-run path', async () => {
  for (const [id, m] of Object.entries(STEPS)) {
    assert.deepEqual(await m.run({ platform: 'linux' }), { status: 'not-run', code: 'PLATFORM' }, id);
    const refused = async () => { throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } }); };
    assert.deepEqual(await m.run({ platform: 'darwin', fetchImpl: refused }), { status: 'not-run', code: 'LOCAI_NOT_RUNNING' }, id);
    const nf = await m.run({ platform: 'darwin', fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}) }) });
    assert.equal(nf.status, 'fail'); assert.equal(nf.code, 'SLEEP_NOT_RUNNING', id);
    const bad = await m.run({ platform: 'darwin', fetchImpl: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
    assert.equal(bad.status, 'fail'); assert.equal(bad.code, 'DRY_RUN_FAILED', id);
  }
  let seen = null;
  await memories.run({ platform: 'darwin', fetchImpl: async (url, o) => { seen = { url, method: o.method }; return { ok: true, status: 200, json: async () => worstBody() }; } });
  assert.deepEqual(seen, { url: 'http://127.0.0.1:8890/tai/sleep/dry-run', method: 'GET' });
});

test('the dry run is read once per fetch: a second stage run with another fetch reads again', async () => {
  const f1 = respond(worstBody()), f2 = respond(worstBody());
  await memories.run(ctxOf(f1)); await turnsStep.run(ctxOf(f1)); await memories.run(ctxOf(f1));
  assert.equal(f1.calls.length, 1);
  await memories.run(ctxOf(f2));
  assert.equal(f2.calls.length, 1);
});

test('the probe list is valid and stage sleep-1 names the five steps, each a module that exists', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const { list } = loadProbeList(root);
  assert.deepEqual(probeListProblems(list), []);
  const stage = list.stages['sleep-1'];
  for (const id of Object.keys(STEPS)) assert.ok(stage.includes(id), id);
  assert.ok(!stage.includes('sleep1-dry-run'), 'the one big result is gone');
  assert.equal(stage.filter((id) => id.startsWith('sleep1-')).length, 5);
  for (const id of Object.keys(STEPS)) assert.equal(list.probes[id].module, `scripts/probe/probes/${id}.mjs`);
});
