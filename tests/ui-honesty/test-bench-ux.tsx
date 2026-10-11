// v6.6.6.8 TB-01/02/03 — the Test Bench explains itself: a disabled Run says
// what is missing, the suites pane scrolls and is keyboard reachable, and the
// page teaches its inputs and terms.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { TestBench, BENCH_TIPS } from '../../src/pages/TestBench';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R, a: string) => r.root.findAll(n => typeof n.type === 'string' && !!n.props && n.props[a] !== undefined);

await provesAsync({ claim: 'bench.owner_ux', id: 'v6668.tb.mounted_readiness_and_scroll', evidence: 'production-mount', sourceRef: 'pages/TestBench (new-run view)' }, async () => {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<TestBench runs={[]} onRun={() => {}} onStage={async () => ({ path: 'p', name: 'n', bytes: 1, sha256: 'a'.repeat(64) })} />); });
  const run = byAttr(r, 'data-run-bench')[0];
  assert.equal(run.props.disabled, true, 'Run is disabled with no inputs');
  assert.equal(textOf(byAttr(r, 'data-run-blocker')[0]), 'Cannot run Full Release: add the Baseline, Build contract.', 'the reason sits beside the button (current tree is the default candidate)');
  assert.deepEqual(byAttr(r, 'data-ready-item').map(n => `${n.props['data-ready-item']}:${n.props['data-ok']}`), ['baseline:no', 'contract:no', 'candidate:yes']);
  const pane = byAttr(r, 'data-suites-pane')[0];
  assert.equal(pane.props.tabIndex, 0, 'keyboard focusable, so it scrolls from the keyboard');
  assert.equal(pane.props.role, 'region'); assert.equal(pane.props['aria-label'], 'Permanent suites');
  assert.match(textOf(byAttr(r, 'data-bench-purpose')[0]), /qualifies a candidate against LocAI's permanent behavioral contracts and this release's build contract\. Deterministic runs cost \$0/);
  assert.deepEqual(byAttr(r, 'data-bench-purpose')[0].findAll(n => n.type === 'dt').map(textOf), ['Baseline', 'Build contract', 'Candidate']);
  assert.equal(byAttr(r, 'data-build-contract').length, 1, 'the Build contract card replaces the single plan input');
  assert.equal(byAttr(r, 'data-add-addendum')[0].props.disabled, true, 'an addendum needs a primary plan first');
  r.unmount();
});

await provesAsync({ claim: 'bench.owner_ux', id: 'v6668.tb.tips_cover_topics', evidence: 'production-mount', sourceRef: 'pages/TestBench BENCH_TIPS (published via usePublishTips)' }, async () => {
  let tr!: R;
  await act(async () => { tr = TestRenderer.create(BENCH_TIPS); });
  const t = textOf(tr.root);
  for (const topic of ['Full Release', 'Targeted lanes', 'Release blockers', 'Advisory findings', 'UNQUALIFIED', 'source-static vs behavior', '$0 fixture canaries', 'Current tree vs uploaded ZIP', 'Build contract']) {
    assert.ok(t.includes(topic), `Tips explain "${topic}"`);
  }
});

finishEvidenceSuite('v6.6.6.8 TB-01/02/03 — Test Bench owner experience');
