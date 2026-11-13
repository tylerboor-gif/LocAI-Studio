// v6.8.7.3 D6 — the pickup-b Desk Lab probes (camera sharing, speed) against a stand-in launcher serving the Desk Lab's
// per-second summaries: the codes they report, that they read only this commit's latest run, and that their receipts
// carry numbers, flags and codes only (house rule 1). No Mac, no camera.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run as share } from './probes/pickup-desk-camera-share.mjs';
import { run as speed, performanceResult } from './probes/pickup-desk-performance.mjs';
import { classifyShare, performanceOf, median } from './probes/pickup-desk-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const second = (o = {}) => ({ summary: true, frames: 15, fps: 15, delayMs: 60, visionMs: 9, cpuPercent: 22, confidence: 0.9, hands: 1, analysisRate: 15, videoFps: 30, pageVideoLive: true, sensesTracking: true, previewFallback: false, accepted: false, rejected: true, noAction: true, ...o });
function standIn(metricsRows, o = {}) {
  // Written while Ty ran the Desk Lab: after the probe's question, before it reads them back.
  const rowsAt = (now) => {
    const runs = metricsRows.map((metrics, i) => ({ suiteId: 'hands-workspace', source: { ...identity, dirty: false }, runId: o.runId?.(i) ?? 'run-1', at: now - (metricsRows.length - i), event: 'gesture-sample', metrics }));
    if (o.otherCommit) runs.push({ suiteId: 'hands-workspace', source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: 'gesture-sample', metrics: second({ pageVideoLive: false }) });
    return runs;
  };
  return async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const path = new URL(url).pathname;
    if (path === '/tai/native/status') return Response.json({ state: 'ready' });
    if (path === '/tai/telemetry/bench') return Response.json({ runs: rowsAt(Date.now()) });
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
}
const ctx = (fetchImpl, answers = ['y', 'y']) => { const asked = []; return { asked, identity, platform: 'darwin', fetchImpl, settleMs: 0, now: () => Date.now() - 1000, ask: async q => { asked.push(q); return answers.shift() ?? ''; } }; };

test('desk probes: not running and no owner are NOT RUN, never PASS', async () => {
  for (const run of [share, speed]) {
    assert.equal((await run({ identity, fetchImpl: standIn([], { down: true }), ask: async () => 'y' })).code, 'LOCAI_NOT_RUNNING');
    assert.equal((await run({ identity, fetchImpl: standIn([]), ask: null })).code, 'OWNER_CHECK_NEEDED');
    assert.equal((await run(ctx(standIn([]), ['s']))).code, 'OWNER_SKIPPED');
    assert.equal((await run(ctx(standIn([]), ['y', 'y']))).status, 'not-run', 'no Desk Lab status: not run');
  }
});

test('camera share: both at once is SHARE_WORKS; the fallback is said with its reason', async () => {
  const both = await share(ctx(standIn(Array.from({ length: 10 }, () => second()), { otherCommit: true })));
  assert.equal(both.status, 'pass'); assert.equal(both.code, 'SHARE_WORKS'); assert.equal(both.metrics.shareWorks, true);
  assert.equal(both.metrics.bothSeconds, 10); assert.equal(both.metrics.videoFps, 30); assert.equal(both.metrics.analysisFps, 15);
  const fell = classifyShare([second(), second(), ...Array.from({ length: 8 }, () => second({ pageVideoLive: false, previewFallback: true, videoFps: 11, reasonBlack: true }))]);
  assert.equal(fell.code, 'NO_SHARE_PREVIEW_FALLBACK'); assert.equal(fell.metrics.shareWorks, false); assert.equal(fell.metrics.reasonBlack, true); assert.equal(fell.metrics.previewFps, 11);
  assert.equal(classifyShare(Array.from({ length: 5 }, () => second({ pageVideoLive: false, previewFallback: true, videoFps: 0, reasonDenied: true }))).code, 'PREVIEW_NO_PICTURES');
  assert.equal(classifyShare(Array.from({ length: 5 }, () => second({ sensesTracking: false, fps: 0 }))).code, 'SENSES_NOT_TRACKING');
  assert.equal(classifyShare(Array.from({ length: 5 }, () => second({ pageVideoLive: false }))).code, 'PAGE_VIDEO_NEVER_LIVE');
  // Only the latest run since the question counts.
  const two = await share(ctx(standIn([...Array.from({ length: 4 }, () => second({ pageVideoLive: false })), ...Array.from({ length: 5 }, () => second())], { runId: i => i < 4 ? 'first' : 'second' })));
  assert.equal(two.code, 'SHARE_WORKS'); assert.equal(two.metrics.seconds, 5);
});

test('performance: after-figures from the Desk Lab readouts; before is never claimed', async () => {
  const rows = [...Array.from({ length: 16 }, (_, i) => second({ delayMs: 50 + i, cpuPercent: 20 + i })), ...Array.from({ length: 5 }, () => second({ hands: 0, fps: 5, analysisRate: 5 }))];
  const r = await speed(ctx(standIn(rows), ['y', 'y']));
  assert.equal(r.status, 'pass'); assert.equal(r.code, 'MEASURED_OWNER_SMOOTH');
  assert.equal(r.metrics.analysisFpsWithHand, 15); assert.equal(r.metrics.analysisFpsNoHand, 5); assert.equal(r.metrics.videoFps, 30);
  assert.equal(r.metrics.delayMs, median(rows.map(x => x.delayMs))); assert.equal(r.metrics.beforeMeasured, false); assert.equal(r.metrics.ownerSmooth, true);
  assert.equal(performanceResult(rows, false).code, 'OWNER_SAW_STUTTER');
  assert.equal(performanceResult(rows.slice(0, 5), true).code, 'RUN_TOO_SHORT');
  assert.equal(performanceResult(rows.map(x => ({ ...x, hands: 0 })), null).code, 'NO_HAND_IN_VIEW');
  assert.equal(performanceOf([]).seconds, 0);
});

test('desk probes: receipts carry numbers, flags and codes only; listed in pickup-b after its pickup-a steps', async () => {
  const fell = classifyShare(Array.from({ length: 6 }, () => second({ pageVideoLive: false, previewFallback: true, videoFps: 9, reasonUnmatched: true })));
  const clean = sanitizeResult('pickup-desk-camera-share', { ...fell, durationMs: 1 });
  assert.deepEqual(clean.metrics, fell.metrics, 'nothing dropped: every metric is a number or a flag');
  assert.ok(Object.values(clean.metrics).every(v => typeof v === 'number' || typeof v === 'boolean'));
  const { list } = loadProbeList(KIT_ROOT);
  // Later Desk Lab steps (Gates 5 and 6) follow these at the end of pickup-b.
  const b = list.stages['pickup-b'], at = b.indexOf('pickup-desk-camera-share');
  assert.ok(at > b.indexOf('pickup-store-import'), 'after the pickup-a steps');
  assert.deepEqual(b.slice(at, at + 2), ['pickup-desk-camera-share', 'pickup-desk-performance']);
  for (const id of ['pickup-desk-camera-share', 'pickup-desk-performance']) assert.equal(list.probes[id].platform, 'darwin');
});
