// v6.8.8.8 session 10 (A6): the command reader reaches the sleep service. createSleepService with and without a stub
// commandReader (read-score planned or not, readerWired, the launcher commit on the plan row and in history, the sentence's own
// time `at` handed to the reader), the night report's readerWired and LauncherKnown / LauncherThisBuild metrics, the new why
// codes, and a parse of scripts/locai-tai-services.mjs showing commandReader and launcherSha are options of createSleepService
// itself and not of `practice`. Made-up data, temp folders, a fixed injected clock, no model, no network. $0.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { createMemoryStore } from './memory.mjs';
import { createSleepService } from './sleep.mjs';
import { whyCode } from './sleepRead.mjs';
import { nightReport, nightLearnMetrics } from './nightReport.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2031, 0, 6, 14).getTime();   // a fixed quiet-time afternoon
const tmp = (p) => mkdtempSync(join(tmpdir(), p));
const SHA = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
const TIMER = { kind: 'set_timer', ms: 300_000 };

function world({ withReader = true, launcherSha } = {}) {
  const now = () => NOW;
  const store = createMemoryStore({ dir: tmp('a6-mem-'), now });
  const dir = tmp('a6-dir-');
  const turnsList = [1, 2].map((i) => ({ turnId: `c${i}`, sessionId: `s${i}`, at: NOW - 2 * HOUR - i * 1000, mode: 'qwen-apple', answeredBy: 'qwen',
    route: { intent: 'mac', deepBrain: 'pcc', macCommand: { by: 'deep-brain', outcome: 'done', steps: [{ outcome: 'done', cmd: TIMER }] } }, text: { prompt: `set a timer made up ${i}`, response: 'Timer set.' } }));
  const seen = { choices: [] };
  const pcc = { ready: () => true, plan: async () => ({ allowed: true }), quota: async () => ({ appleState: 'ready' }), chat: async () => ({ text: '{}', receipt: { ok: true, totalMs: 1 } }) };
  const commandReader = { kindOf: { set_timer: 'timer' }, read: async (_text, choices) => { seen.choices.push(choices); return { commands: [TIMER], trace: { why: null, calls: [{}] } }; } };
  const svc = createSleepService({ dir, memory: () => store, turns: () => turnsList, decide: async () => ({ values: {} }), now, autoTick: false, pcc,
    conversationLive: () => false, critical: () => false, idleWork: () => true, routingSet: () => null, rules: () => ({ rules: [] }), setPin: () => {},
    ...(withReader ? { commandReader } : {}), ...(launcherSha !== undefined ? { launcherSha } : {}) });
  return { svc, seen, turnsList, journal: () => svc.diagnosticsRows().journal };
}
const planOf = (w) => w.journal().find((r) => r.type === 'plan');

test('with a command reader the pass plans read-score, and readerWired() is true', async () => {
  const w = world({ launcherSha: SHA });
  assert.equal(w.svc.readerWired(), true);
  await w.svc.run({ scheduled: false });
  assert.ok(planOf(w).steps.some((s) => s.kind === 'read-score'), 'read-score is in the plan');
});

test('without a command reader read-score is not planned and readerWired() is false', async () => {
  const w = world({ withReader: false, launcherSha: SHA });
  assert.equal(w.svc.readerWired(), false);
  await w.svc.run({ scheduled: false });
  assert.ok(!planOf(w).steps.some((s) => s.kind === 'read-score'));
  assert.deepEqual(w.svc.history().passes[0].readStep, { planned: false, ran: false, code: 'not-planned' });
});

test('the plan row keeps the first 12 characters of a hex launcherSha, and history passes carry them', async () => {
  const w = world({ launcherSha: SHA });
  await w.svc.run({ scheduled: false });
  assert.equal(planOf(w).launcherSha, SHA.slice(0, 12));
  assert.equal(w.svc.history().passes[0].launcherSha, SHA.slice(0, 12));
});

test('a launcherSha that is not hex of 7 to 40, or none, is not stored; history says null', async () => {
  for (const bad of ['not-a-sha', 'abc12', 'G'.repeat(12), 'a'.repeat(41), null, undefined, 12345]) {
    const w = world({ launcherSha: bad });
    await w.svc.run({ scheduled: false });
    assert.ok(!('launcherSha' in planOf(w)), `${String(bad)} is not stored`);
    assert.equal(w.svc.history().passes[0].launcherSha, null);
  }
  const short = world({ launcherSha: 'abc1234' });
  await short.svc.run({ scheduled: false });
  assert.equal(planOf(short).launcherSha, 'abc1234', 'seven characters is allowed');
});

test('the reader is handed the sentence\'s own time as `at`, beside the shortcuts', async () => {
  const w = world({ launcherSha: SHA });
  await w.svc.run({ scheduled: false });
  assert.ok(w.seen.choices.length >= 2);
  for (const c of w.seen.choices) { assert.ok(Array.isArray(c.shortcuts)); assert.ok(Number.isFinite(c.at)); }
  assert.deepEqual(w.seen.choices.map((c) => c.at).sort(), w.turnsList.map((t) => t.at).sort());
});

/* ── the night report ── */
const report = (shas) => nightReport({ now: NOW, passes: shas.map((sha, i) => ({ passId: `p${i}`, startedAt: NOW - (i + 1) * HOUR, finished: true, launcherSha: sha })) });

test('night report: a pass item carries launcherSha when it is hex and null otherwise', () => {
  const r = report([SHA.slice(0, 12), 'not hex', undefined]);
  assert.deepEqual(r.passes.map((p) => p.launcherSha), [SHA.slice(0, 12), null, null]);
});

test('nightLearnMetrics: readerWired appears only when r.readerWired is a boolean', () => {
  assert.equal(nightLearnMetrics({ ...report([]), readerWired: true }).readerWired, true);
  assert.equal(nightLearnMetrics({ ...report([]), readerWired: false }).readerWired, false);
  assert.ok(!('readerWired' in nightLearnMetrics(report([]))));
  assert.ok(!('readerWired' in nightLearnMetrics({ ...report([]), readerWired: 'yes' })));
});

test('nightLearnMetrics: p<n>LauncherKnown, and p<n>LauncherThisBuild only with a sha', () => {
  const r = report([SHA.slice(0, 12), 'zzz', 'ffffffffffff']);
  const without = nightLearnMetrics(r);
  assert.equal(without.p1LauncherKnown, true); assert.equal(without.p2LauncherKnown, false); assert.equal(without.p3LauncherKnown, true);
  assert.ok(!Object.keys(without).some((k) => /LauncherThisBuild/.test(k)), 'no sha, no this-build');
  const m = nightLearnMetrics(r, { sha: SHA });
  assert.equal(m.p1LauncherThisBuild, true, 'the probe\'s full commit starts with the pass\'s 12');
  assert.equal(m.p2LauncherThisBuild, false, 'no launcher commit known');
  assert.equal(m.p3LauncherThisBuild, false, 'another build');
  assert.equal(nightLearnMetrics(r, { sha: SHA.toUpperCase() }).p1LauncherThisBuild, true, 'case does not matter');
  assert.ok(!Object.keys(nightLearnMetrics(r, { sha: 'not-a-sha' })).some((k) => /LauncherThisBuild/.test(k)), 'a sha that is not hex is not compared');
  for (const [k, v] of Object.entries(m)) assert.ok(typeof v === 'boolean' || Number.isFinite(v), k);
});

test('whyCode: an in-app read and a refused draft have their own codes', () => {
  assert.equal(whyCode('in an app: the deep brain acts in his apps'), 'in-app');
  assert.equal(whyCode("draft: the event's draft lacks a title"), 'draft');
  assert.equal(whyCode("draft: the reminder's draft lacks a day"), 'draft');
  assert.equal(whyCode('act false: not asked'), 'act-false', 'the others are as they were');
});

/* ── the launcher's wiring, from its source ── */
test('locai-tai-services.mjs: commandReader and launcherSha are options of createSleepService, and practice has no commandReader', () => {
  const file = new URL('../locai-tai-services.mjs', import.meta.url);
  const sf = ts.createSourceFile('locai-tai-services.mjs', readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const calls = [];
  const walk = (n) => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'createSleepService') calls.push(n); ts.forEachChild(n, walk); };
  walk(sf);
  assert.equal(calls.length, 1, 'one createSleepService call');
  const opts = calls[0].arguments[0];
  assert.ok(opts && ts.isObjectLiteralExpression(opts), 'its options are an object literal');
  const nameOf = (p) => (p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : null);
  const top = new Map(opts.properties.map((p) => [nameOf(p), p]));
  assert.ok(top.has('commandReader'), 'commandReader is a top-level option');
  assert.ok(top.has('launcherSha'), 'launcherSha is a top-level option');
  const practice = top.get('practice');
  assert.ok(practice && ts.isPropertyAssignment(practice), 'practice is a property');
  // practice's value is `cond ? null : { ... }`: find its object literal
  const objs = []; const find = (n) => { if (ts.isObjectLiteralExpression(n)) objs.push(n); else ts.forEachChild(n, find); };
  find(practice.initializer);
  assert.ok(objs.length >= 1, 'practice holds an object');
  assert.ok(!objs[0].properties.some((p) => nameOf(p) === 'commandReader'), 'practice has no commandReader');
});
