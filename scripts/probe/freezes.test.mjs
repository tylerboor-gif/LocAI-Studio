// v6.8.8 Gate 0b (item 4) — what was running in the longest freezes, from the row the page stored to the receipt.
// The stored row carries `freezes` beside its numbers-and-flags metrics (src/utils/hubProbeRows.ts probeRowWriter); the
// hub-tai and hub-chess build probes pass it on; the receipt keeps only its fixed shape (names and numbers) and only for
// probes marked "freezes" in the probe list. The metrics stay numbers and flags.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as start from './probes/hub-tai-start.mjs';
import * as build from './probes/hub-chess-build.mjs';
import { freezesOf } from './probes/hub-rows.mjs';
import { buildReceipt, receiptShapeProblems, renderComment, privacyFindings, sanitizeFreezes, sanitizeResult, FREEZE_SOURCES } from './receipt.mjs';
import { loadProbeList, probeListProblems, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const FREEZES = { source: 'LOAF_SCRIPTS', entryTypes: ['long-animation-frame', 'longtask'], worst: [
  { ms: 4825, frames: 1, scripts: [{ file: 'index-BUc5wpLl.js', fn: 'syncTaiHub', invoker: 'user-callback', ms: 4100 }, { file: '', fn: '', invoker: 'event-listener', ms: 20 }] },
  { ms: 2666, frames: 1, scripts: [] },
  { ms: 1200, frames: 0, scripts: [] },
] };
const at = ['2026-11-19T10:00:00.000Z', '2026-11-19T10:01:00.000Z'];

test('the three Hub probes are marked to carry freezes, and the probe list says so on their titles', () => {
  const { list } = loadProbeList(KIT_ROOT);
  for (const id of ['hub-tai-start', 'hub-tai-answer', 'hub-chess-build']) {
    assert.equal(list.probes[id].freezes, true, id);
    assert.match(list.probes[id].title, /five longest screen freezes during the job: file and function names, invoker types and durations only/, id);
  }
  assert.deepEqual(probeListProblems(list), []);
  assert.deepEqual(probeListProblems({ trackingIssue: null, probes: { 'x-probe': { kind: 'module', module: 'scripts/probe/probes/x.mjs', platform: 'any', timeoutSec: 1, freezes: 'yes' } }, stages: { s1: ['x-probe'] } }), ['x-probe: freezes must be true or false']);
});

test('a probe passes the stored freezes on; a row without them adds nothing', async () => {
  assert.deepEqual(freezesOf({ metrics: {}, freezes: FREEZES }), { freezes: FREEZES });
  assert.deepEqual(freezesOf({ metrics: {} }), {});
  assert.deepEqual(freezesOf(null), {});
  // Through a probe's run, against a stand-in launcher serving the stored row.
  const now = Date.now();
  const fetchImpl = async url => {
    const u = new URL(url);
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    return Response.json({ runs: [{ suiteId: 'hub-build', source: { ...identity, dirty: false }, runId: 'r', at: now - 100, event: 'hub-build', freezes: FREEZES,
      metrics: { fromBrief: true, planCheckOk: true, go: 1, tasksDone: 1, finished: true, longTasks: 93, longTaskWorstMs: 4825 } }] });
  };
  const r = await build.run({ identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: () => {} }, ask: async () => 'y' });
  assert.equal(r.status, 'pass', r.code);
  assert.deepEqual(r.freezes, FREEZES);
  assert.ok(Object.values(r.metrics).every(v => typeof v === 'number' || typeof v === 'boolean'), 'the metrics stay numbers and flags');
  assert.equal(typeof start.run, 'function');
});

test('the receipt keeps freezes only for a marked probe, only in their fixed shape, in any status', () => {
  const raw = { status: 'pass', code: 'BUILT', durationMs: 5, metrics: { longTasks: 93 }, freezes: FREEZES };
  assert.deepEqual(sanitizeResult('hub-chess-build', raw, { allowFreezes: true }).freezes, FREEZES);
  assert.equal('freezes' in sanitizeResult('hub-chess-build', raw), false, 'not marked: dropped');
  assert.deepEqual(sanitizeResult('hub-tai-start', { ...raw, status: 'fail', code: 'X' }, { allowFreezes: true }).freezes, FREEZES, 'a failing result keeps them too');
  // Anything outside the shape is dropped, never passed through.
  const dirty = sanitizeFreezes({ source: 'LOAF_SCRIPTS', note: 'free text', entryTypes: ['longtask', 'Bad Type!', 7], worst: [
    { ms: 10.6, frames: -2, text: 'x', scripts: [
      { file: 'a.js', fn: 'ok', invoker: 'user-callback', ms: 3, invokerName: 'BUTTON#secret' },
      { file: '/Users/ty/Docs/secret.js', fn: 'x', invoker: 'classic-script', ms: 1 },
      { file: 'b.js', fn: 'has space', invoker: 'classic-script', ms: 1 },
      { file: 'c.js', fn: 'f', invoker: 'BUTTON#id.onclick', ms: 1 } ] },
    'not an object', 1, 2, 3, 4, 5 ] });
  assert.deepEqual(dirty, { source: 'LOAF_SCRIPTS', entryTypes: ['longtask'], worst: [{ ms: 11, frames: 0, scripts: [{ file: 'a.js', fn: 'ok', invoker: 'user-callback', ms: 3 }] }] });
  assert.equal(sanitizeFreezes({ source: 'SOMETHING_ELSE', worst: [] }), null, 'only the fixed source words');
  assert.deepEqual([...FREEZE_SOURCES], ['LOAF_SCRIPTS', 'LOAF_NO_SCRIPTS', 'LOAF_NO_FRAMES', 'LOAF_UNSUPPORTED', 'NO_FREEZES', 'NOT_MEASURED']);
});

test('a receipt with freezes is well formed, says what ran in words, and passes the privacy check', () => {
  const results = [{ id: 'hub-tai-start', status: 'pass', code: 'STARTED_AND_TAI_PRESSED_GO', durationMs: 9, metrics: { longTasks: 93, longTaskWorstMs: 4825 }, freezes: FREEZES },
    { id: 'hub-tai-answer', status: 'not-run', code: 'OWNER_SKIPPED', durationMs: 1, metrics: {}, freezes: { source: 'LOAF_UNSUPPORTED', entryTypes: ['longtask'], worst: [{ ms: 400, frames: 0, scripts: [] }] } },
    { id: 'kit-self-check', status: 'pass', code: 'OK', durationMs: 1, metrics: {}, freezes: FREEZES }];
  const receipt = buildReceipt({ identity, stage: 'hub-tai', probeListSha256: 'c'.repeat(64), mac: {}, results, startedAt: at[0], finishedAt: at[1], freezesFor: id => id.startsWith('hub-tai') });
  assert.deepEqual(receiptShapeProblems(receipt), []);
  assert.deepEqual(receipt.results[0].freezes, FREEZES);
  assert.equal('freezes' in receipt.results[2], false, 'a probe not marked never carries them');
  const text = renderComment(receipt);
  assert.match(text, /\*\*Longest screen freezes and what was running\*\*/);
  assert.match(text, /4825 ms · 1 frame · syncTaiHub in index-BUc5wpLl\.js \(user-callback, 4100 ms\); \(no name\) in \(no file\) \(event-listener, 20 ms\)/);
  assert.match(text, /2666 ms · 1 frame · no scripts named/);
  assert.match(text, /`hub-tai-answer` · `LOAF_UNSUPPORTED` · entry types offered: longtask/);
  assert.match(text, /Freezes: file and function names, invoker types and durations only\./);
  assert.deepEqual(privacyFindings(text), []);
  // Tampering: an extra field inside the freezes fails the shape check.
  const bad = structuredClone(receipt); bad.results[0].freezes.worst[0].scripts[0].text = 'source';
  assert.ok(receiptShapeProblems(bad).includes('RESULT_SHAPE:hub-tai-start'));
});
