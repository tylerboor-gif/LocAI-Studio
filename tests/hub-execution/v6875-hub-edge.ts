// v6.8.7.5 Gate 0 (F1) — the Hub page's bottom-edge row that the hub-0 probe reads (scripts/probe/probes/hub-edge.mjs).
// Real `measureHubEdge` / `watchHubEdge` on a DOM with fixed element boxes: the 12px short Hub reads as short, a full-height
// Hub reaches the edge, and a row is stored only when the measurement changes. Numbers and flags only. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { measureHubEdge, watchHubEdge, HUB_EDGE_SUITE } from '../../src/utils/hubEdge';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const boxes = new Map<string, number>();
function hubPage(bottoms: { mount: number; hub: number; board?: number; jobs: number }) {
  document.body.innerHTML = `<div data-page-mount aria-hidden="false" data-b="mount"><div class="hub" data-workspace-root="hub" data-b="hub"><aside class="hub-jobs" data-b="jobs"></aside><section class="hub-main">${bottoms.board === undefined ? '' : '<div class="hub-board" data-b="board"></div>'}</section></div></div>`;
  boxes.clear();
  for (const [k, v] of Object.entries(bottoms)) if (v !== undefined) boxes.set(k, v);
  for (const el of document.querySelectorAll('[data-b]')) {
    (el as unknown as { getBoundingClientRect: () => { bottom: number } }).getBoundingClientRect = () => ({ bottom: boxes.get(el.getAttribute('data-b')!) ?? 0 });
  }
}

proves({ claim: 'v6875.hub.reaches_window_edge', id: 'v6875.gate0.edge_measured', evidence: 'production-behavior', sourceRef: 'src/utils/hubEdge.ts measureHubEdge' }, () => {
  hubPage({ mount: 888, hub: 888, board: 815, jobs: 888 });
  const short = measureHubEdge(document, 900)!;
  assert.deepEqual([short.hubGap, short.jobsGap, short.boardGap, short.reachesEdge, short.hasBoard], [12, 12, 85, false, true]);
  hubPage({ mount: 900, hub: 900, board: 815, jobs: 900 });
  const full = measureHubEdge(document, 900)!;
  assert.deepEqual([full.hubGap, full.jobsGap, full.mountBottom, full.reachesEdge], [0, 0, 900, true]);
  hubPage({ mount: 900, hub: 900, jobs: 900 });
  const noJob = measureHubEdge(document, 900)!;
  assert.deepEqual([noJob.hasBoard, noJob.boardBottom, noJob.boardGap], [false, -1, -1]);
  for (const v of Object.values(full)) assert.ok(typeof v === 'number' || typeof v === 'boolean', 'numbers and flags only');
  document.body.innerHTML = '<div></div>';
  assert.equal(measureHubEdge(document, 900), null, 'no Hub on the page: nothing measured');
});

await provesAsync({ claim: 'v6875.hub.reaches_window_edge', id: 'v6875.gate0.edge_row_on_change', evidence: 'production-behavior', sourceRef: 'src/utils/hubEdge.ts watchHubEdge' }, async () => {
  (globalThis as { innerHeight?: number }).innerHeight = 900;
  hubPage({ mount: 900, hub: 900, board: 815, jobs: 900 });
  const stored: Array<Record<string, unknown>> = [];
  const stop = watchHubEdge({ everyMs: 20, store: async run => { stored.push(run); } });
  await new Promise(r => setTimeout(r, 1_200));
  assert.equal(stored.length, 1, 'an unchanged edge is stored once');
  boxes.set('board', 700);
  await new Promise(r => setTimeout(r, 80));
  stop();
  const after = stored.length;
  await new Promise(r => setTimeout(r, 80));
  assert.equal(after, 2, 'a changed edge is stored again');
  assert.equal(stored.length, after, 'nothing is stored after stop');
  const row = stored[1]!;
  assert.deepEqual([row.suiteId, row.kind, row.event], [HUB_EDGE_SUITE, 'probe', 'hub-edge']);
  assert.deepEqual((row.metrics as { boardBottom: number; reachesEdge: boolean }).boardBottom, 700);
  assert.ok(row.source && typeof row.source === 'object', 'the row names the commit the probe matches');
});

finishEvidenceSuite('v6.8.7.5 Gate 0 · the Hub bottom-edge row · $0');
