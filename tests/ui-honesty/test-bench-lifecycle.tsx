// v6.6.6.9 WS-G — Test Bench owner-smoke closure: a scroll owner per view, the
// candidate selection is affirmed, a launched run stays visible from every
// view with progress and a path to its report, and history survives reload
// because the launcher reads the immutable manifests on disk.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { TestBench, type LiveBenchRun } from '../../src/pages/TestBench';
import { BannerSlot } from '../../src/components/TipsSlot';
import { mergeBenchRuns, parseBenchProgress } from '../../src/utils/bench/runHistory';
import { runLanes } from '../../src/utils/bench/lanes';
import { manifestFromRun } from '../../src/utils/bench/report';
// @ts-expect-error — plain .mjs launcher helper (the exact function /bench/runs serves)
import { listBenchRunManifests } from '../../scripts/bench-history.mjs';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const by = (r: R, a: string, v?: string) => r.root.findAll(n => typeof n.type === 'string' && !!n.props && n.props[a] !== undefined && (v === undefined || n.props[a] === v));
/* v6.9 s3: the four views are published into the page header's row, so the slot that renders them stands beside the page. */
const Bench = (p: Parameters<typeof TestBench>[0]) => <><BannerSlot /><TestBench {...p} /></>;
const stage = async () => ({ path: 'staged/c.zip', name: 'LocAI-candidate.zip', bytes: 2_097_152, sha256: 'f'.repeat(64) });
/* A REAL manifest (zero lanes, $0) so the Report renders exactly what it renders for owner runs. */
const RUN = manifestFromRun(runLanes({ baselineVersion: 'b', candidateVersion: 'c', profile: 'targeted' }, [], { cwd: mkdtempSync(join(tmpdir(), 'locai-real-')) }), { version: '6.6.6.9', inputs: [] }) as unknown as Record<string, unknown>;
const RUN_ID = String(RUN.runId);

await provesAsync({ claim: 'bench.owner_ux', id: 'v6669.g.scroll_owner_and_ack', evidence: 'production-mount', sourceRef: 'pages/TestBench (.bench-scroll per view; candidate acknowledgement)' }, async () => {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<Bench runs={[]} onRun={() => {}} onStage={stage} />); });
  const owner = by(r, 'data-scroll-owner')[0];
  assert.equal(owner.props['data-scroll-owner'], 'new', 'New run has its own scroll owner');
  assert.ok(owner.findAll(n => n.props && n.props['data-bench-purpose'] !== undefined).length === 1 && owner.findAll(n => n.props && n.props['data-run-bench'] !== undefined).length === 1, 'the whole New run form (incl. Run) lives inside the scroll owner');
  assert.equal(by(r, 'data-bench-view').length, 4, 'the four view controls are there');
  assert.equal(owner.findAll(n => n.props && n.props['data-bench-view'] !== undefined).length, 0, 'the view controls stay OUTSIDE the scroller (always reachable)');
  const ack = () => by(r, 'data-candidate-selected')[0];
  assert.equal(ack().props['data-candidate-selected'], 'current-tree');
  assert.equal(textOf(ack()), '✓ Current LocAI tree selected · identity calculated immediately before run', 'the default selection is AFFIRMED');
  const intake = by(r, 'data-candidate-intake')[0];
  await act(async () => { intake.findAll(n => n.type === 'input' && n.props.type === 'file')[0].props.onChange({ target: { files: [new Blob(['x'])] } }); });
  await act(async () => { await new Promise(res => setTimeout(res, 10)); });
  assert.equal(ack().props['data-candidate-selected'], 'zip'); assert.match(textOf(ack()), /^✓ ZIP selected · LocAI-candidate\.zip · 2\.0 MB · SHA ffffffffffff$/);
  const useTree = r.root.findAll(n => n.type === 'button' && /current LocAI tree/.test(textOf(n)))[0];
  assert.equal(textOf(useTree), 'Use current LocAI tree');
  await act(async () => { useTree.props.onClick(); });
  assert.equal(ack().props['data-candidate-selected'], 'current-tree', 'switching back is a VISIBLE state change');
  assert.equal(textOf(r.root.findAll(n => n.type === 'button' && /current LocAI tree/.test(textOf(n)))[0]), '✓ Using current LocAI tree');
  r.unmount();
});

await provesAsync({ claim: 'bench.owner_ux', id: 'v6669.g.run_status_persistent', evidence: 'production-mount', sourceRef: 'pages/TestBench bench-status (above every view) ← parseBenchProgress' }, async () => {
  const running: LiveBenchRun = { token: 'tok1', state: 'running', startedAt: Date.now() - 4000, profile: 'full-release', lanes: ['core'], candidate: '.', output: '  [2/19] suite:pricing … PASS\n  [3/19] suite:ui-honesty … ' };
  let r!: R;
  await act(async () => { r = TestRenderer.create(<Bench runs={[]} onRun={() => {}} live={running} />); });
  for (const tab of ['New run', 'Runs', 'Report']) {
    await act(async () => { r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n).startsWith(tab))[0].props.onClick(); });
    const st = by(r, 'data-bench-status')[0];
    assert.equal(st?.props['data-bench-status'], 'running', `${tab}: the in-flight run is visible`);
    assert.equal(textOf(by(r, 'data-bench-progress')[0]), '3/19 cases · suite:ui-honesty');
  }
  const done: LiveBenchRun = { ...running, state: 'done', runId: RUN_ID, finishedAt: Date.now(), exitCode: 0 };
  await act(async () => { r.update(<Bench runs={[RUN as never]} onRun={() => {}} live={done} onDismissLive={() => {}} />); });
  assert.equal(by(r, 'data-bench-status')[0].props['data-bench-status'], 'done');
  assert.match(textOf(by(r, 'data-bench-status')[0]), /^Complete/, 'completion is obvious, at the top');
  assert.equal(textOf(by(r, 'data-bench-outcome')[0]), 'exit 0');
  await act(async () => { by(r, 'data-open-report')[0].props.onClick(); });
  assert.equal(by(r, 'data-scroll-owner')[0].props['data-scroll-owner'], 'report', 'Open report goes straight to the report');
  r.unmount();
});

proves({ claim: 'bench.owner_ux', id: 'v6669.g.history_survives_reload', evidence: 'production-behavior', sourceRef: 'scripts/bench-history.listBenchRunManifests (GET /bench/runs) + runHistory.mergeBenchRuns' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-runs-'));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'run_old.json'), JSON.stringify({ runId: 'run_old', createdAt: 1 }));
  writeFileSync(join(dir, 'run_new.json'), JSON.stringify({ runId: 'run_new', createdAt: 9 }));
  writeFileSync(join(dir, 'broken.json'), '{not json');
  const fromDisk = listBenchRunManifests(dir);
  assert.deepEqual(fromDisk.map((r: { runId: string }) => r.runId).sort(), ['run_new', 'run_old'], 'the launcher reads every immutable manifest on disk (an unreadable one is skipped)');
  // After a reload, the bundled module graph only knows the OLD run; the disk authority restores the new one.
  const merged = mergeBenchRuns([{ runId: 'run_old', createdAt: 1 }], fromDisk);
  assert.deepEqual(merged.map(r => r.runId), ['run_new', 'run_old'], 'the completed run is back in Runs/Report after reload, newest first');
  assert.equal(mergeBenchRuns(merged, fromDisk).length, 2, 'merging is idempotent (no duplicates from polling)');
  assert.deepEqual(parseBenchProgress('  [1/4] version … PASS\n  [4/4] build … '), { done: 4, total: 4, current: 'build' });
  assert.equal(parseBenchProgress(''), null);
});

finishEvidenceSuite('v6.6.6.9 WS-G — Test Bench scroll, acknowledgement, lifecycle, durable history');
