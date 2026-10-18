// v6.8.5 M10 — Test Lab → TAI native → Speed pass, mounted: each option's latest run against its baseline (Slower /
// Faster / Same), "Use latest as baseline", Run refused while a live session holds LocAI Voice, one read when opened,
// no polling. The benchmark store is a recorded stub here (the real store and runs: tests/live-session/tai-perf.ts). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import TestRenderer, { act } from 'react-test-renderer';
import { TaiPerfPanel } from '../../src/components/TaiPerfPanel';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import type { PerfRun } from '../../src/utils/tai/perf/harness';
import { perfSuiteHash } from '../../src/utils/tai/perf/harness';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const text = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(text).join('');
const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const hash = await perfSuiteHash();
const fp = { macOS: { version: '26.5.2', build: '25F84' } } as PerfRun['fingerprint'];
const metric = (v: number) => ({ value: v, n: 3, p50: v, p90: v, unit: 'ms' as const });
const runOf = (id: string, at: number, firstText: number, extra: Partial<PerfRun> = {}): PerfRun => ({ id, kind: 'perf', suiteId: 'perf-apple-intelligence', suiteVersion: 1, suiteHash: hash, at, durationMs: 9000, status: 'complete', fingerprintId: 'fp', fingerprint: fp,
  result: { metrics: { connectMs: metric(800), 'cold.firstTextMs': metric(firstText), 'cold.firstAudioMs': metric(firstText + 200), 'cold.turnMs': metric(3000), 'warm.firstTextMs': metric(firstText), 'warm.firstAudioMs': metric(firstText + 200), 'warm.turnMs': metric(3000) }, cases: [], notes: [] }, ...extra });
let stored: PerfRun[] = [runOf('perf-a1', 1000, 400), runOf('perf-a2', 2000, 900)];
const calls: string[] = [];
setTelemetryTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = String(input); calls.push(`${init?.method ?? 'GET'} ${u.replace(/^.*\/tai\/telemetry\//, '')}`);
  const json = (x: unknown) => new Response(JSON.stringify(x), { headers: { 'Content-Type': 'application/json' } });
  if (init?.method === 'POST' && u.endsWith('/bench')) { const run = JSON.parse(String(init.body)).run as PerfRun; stored = [...stored.filter(r => r.id !== run.id), run]; return json({ stored: run.id }); }
  const suite = new URL(u, 'http://x').searchParams.get('suite');
  return json({ runs: stored.filter(r => r.suiteId === suite), fingerprints: [] });
}) as typeof fetch);

try {
  await provesAsync({ claim: ['v685.perf_harness'], id: 'v685.m10.speed_pass_panel_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'TaiPerfPanel → perfRuns/baselineFor/comparePerf/markPerfBaseline → telemetry client (recorded stub)' }, async () => {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<TaiPerfPanel sessionLive />); }); await settle();
    const section = () => r.root.findAll(n => n.type === 'section' && n.props['data-perf-mode'] === 'apple-intelligence')[0];
    const row = (label: string) => section().findAll(n => n.type === 'tr' && text(n).startsWith(label))[0];
    assert.match(text(row('Warm · first words')), /400 ms900 msSlower/, 'latest 900 ms against the 400 ms baseline');
    assert.equal(row('Warm · first words').props['data-perf-flag'], 'regressed');
    assert.equal(row('Start').props['data-perf-flag'], 'same');
    assert.match(text(r.root), /not timed yet/, 'options without runs say so');
    const runBtn = () => r.root.findAll(n => n.type === 'button' && text(n) === 'Run speed pass')[0];
    assert.equal(runBtn().props.disabled, true); assert.match(text(r.root), /Stop the live session first/);
    // The owner makes the latest run the baseline.
    await act(async () => { r.root.findAll(n => n.type === 'button' && text(n) === 'Use latest as baseline')[0].props.onClick(); }); await settle();
    assert.ok(stored.find(x => x.id === 'perf-a2')?.baseline, 'stored with the mark');
    assert.match(text(row('Warm · first words')), /900 ms900 msBaseline/);
    assert.equal(r.root.findAll(n => n.type === 'button' && text(n) === 'Use latest as baseline').length, 0);
    const n = calls.length; await settle(200); assert.equal(calls.length, n, 'no polling');
    await act(async () => { r.update(<TaiPerfPanel />); });
    assert.equal(runBtn().props.disabled, false, 'runnable when no session is live');
    await act(async () => r.unmount());
  });
} finally { setTelemetryTransportForTests(null); }

finishEvidenceSuite('v6.8.5 M10 Speed pass panel, mounted');
