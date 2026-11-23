// v6.8.6.4 Gate 3 — the quick-lane selector, planned against the real repository graph and synthetic cases.
// Plans only: nothing here executes a product test.   node --test scripts/quick-lane.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildGraph, executableTests, loadSuites, pathTokens, planQuickLane, ROOT, BUDGET_MS, scriptTests, suitesRegistrationOnly } from './quick-lane.mjs';

process.chdir(ROOT);
const suites = await loadSuites();
const bundled = executableTests(suites);
const tests = [...bundled, ...scriptTests()];
const graph = buildGraph();
const data = JSON.parse(readFileSync('scripts/quick-lane-data.json', 'utf8'));
const plan = (paths, extra = {}) => planQuickLane({ changed: paths.map(p => typeof p === 'string' ? { path: p } : p), suites, tests, graph, data, ...extra });
const files = p => p.changeImpact.map(c => c.file);

test('tier data is consistent: 25 always-on, held and milestone never always-on, retired files gone', () => {
  assert.equal(suites.ALWAYS_ON_TESTS.length, 25);
  for (const f of suites.ALWAYS_ON_TESTS) assert.ok(tests.includes(f), f);
  for (const f of suites.MILESTONE_ONLY_TESTS) assert.ok(tests.includes(f) && !suites.ALWAYS_ON_TESTS.includes(f), f);
  for (const h of suites.HELD_TESTS) assert.ok(suites.MILESTONE_ONLY_TESTS.includes(h.file), `held ${h.file} is milestone-only`);
  for (const r of suites.RETIRED_TESTS) assert.ok(!tests.includes(r.file), `retired ${r.file} is gone`);
  // 382 kept files at Gate 3; later gates add focused files (v6864-*). The suite only grows by new files, never by the retired.
  assert.ok(bundled.length >= 382, `${bundled.length} permanent test files`);
  for (const f of suites.ALWAYS_ON_TESTS) assert.ok((data.timingsMs[f] ?? 1e9) < 2000, `always-on ${f} is fast`);
  assert.ok(suites.ALWAYS_ON_TESTS.reduce((s, f) => s + data.timingsMs[f], 0) < 15_000, 'always-on set under 15 s of test time');
});

test('every protected area has always-on coverage', () => {
  const areas = new Set(suites.ALWAYS_ON_TESTS.flatMap(f => data.protected[f] ?? []));
  for (const a of ['Security', 'Financial', 'Privacy', 'Governor']) assert.ok(areas.has(a), a);
});

test('docs-only change: only the 25 always-on tests run, and it can pass', () => {
  const p = plan(['docs/TESTING.md']);
  assert.equal(p.alwaysOn.length, 25);
  assert.deepEqual(files(p), []);
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

test('Native capabilities page: its direct test plus the source scanners, no escalation', () => {
  const p = plan(['src/components/NativeCapabilitiesLab.tsx']);
  assert.ok(files(p).includes('tests/mounted-ui/native-capabilities-lab.tsx'));
  assert.ok(files(p).length <= 8, `small selection (${files(p).length})`);
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

test('package-lock.json (e.g. the Vite bump) escalates to the milestone lane (E1), never a pass', () => {
  const p = plan(['package-lock.json']);
  assert.equal(p.verdictCap, 'ESCALATED');
  assert.ok(p.escalations.some(e => e.code === 'E1'));
});

test('a source file with no direct test runs its transitive set (E2)', () => {
  // v6.8.8 Gate T: TaiPocketVoices.tsx was the example until its own mounted test (v688-gate-t-cards.tsx) imported it.
  const p = plan(['src/components/AppleGovernorReadinessCard.tsx']);
  assert.ok(p.notes.some(n => n.code === 'E2'));
  assert.ok(files(p).length > 0);
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

test('a new file no test reaches is UNCOVERED, never a pass', () => {
  const g = { ...graph, edges: new Map(graph.edges), text: new Map(graph.text) };
  g.edges.set('src/utils/brandNew.ts', []); g.text.set('src/utils/brandNew.ts', '');
  const p = planQuickLane({ changed: [{ path: 'src/utils/brandNew.ts' }], suites, tests, graph: g, data });
  assert.equal(p.verdictCap, 'UNCOVERED');
});

test('a deleted code file escalates', () => {
  assert.equal(plan([{ path: 'src/utils/goneForGood.ts', deleted: true }]).verdictCap, 'ESCALATED');
});

test('a protected module runs its protected tests (E3)', () => {
  const p = plan(['scripts/github/mutations.mjs']);
  assert.ok(p.notes.some(n => n.code === 'E3'));
  assert.ok(files(p).includes('tests/work-queue/github-workqueue.tsx') || suites.ALWAYS_ON_TESTS.includes('tests/work-queue/github-mutations.ts'));
});

test('over budget: protected tests first, the rest deferred, ESCALATED (E4)', () => {
  const p = plan(['src/utils/hub.ts'], { budgetMs: 30_000 });
  assert.equal(p.verdictCap, 'ESCALATED');
  assert.ok(p.escalations.some(e => e.code === 'E4'));
  assert.ok(p.changeImpact.every(c => c.protected), 'only protected tests kept');
  assert.ok(p.deferred.length > 0);
  assert.equal(BUDGET_MS, 240_000);
});

test('held tests never run in the quick lane, even when touched', () => {
  // Exercise the held policy even when all real holds have been repaired.
  const held = suites.MILESTONE_ONLY_TESTS[0];
  const p = plan([held], { suites: { ...suites, HELD_TESTS: [{ file: held, issue: null, reason: 'synthetic selector fixture' }] } });
  assert.ok(!files(p).includes(held));
  assert.ok(p.deferred.some(d => d.file === held));
  const recovered = plan([held], { suites: { ...suites, HELD_TESTS: [] } });
  assert.ok(files(recovered).includes(held), 'a repaired test returns to selection when its hold is removed');
});

test('a changed milestone-tier test runs because it changed', () => {
  const m = suites.MILESTONE_ONLY_TESTS.find(f => !suites.HELD_TESTS.some(h => h.file === f));
  assert.ok(files(plan([m])).includes(m));
});

test('path tokens: comments ignored, folder walks count, bare prefixes do not', () => {
  const t = pathTokens("walk('src'); join('scripts','tai-native','x.mjs'); readFileSync('docs/a.md'); p.startsWith('docs/'); // 'src/utils/hub.ts'");
  assert.deepEqual([...t].sort(), ['docs/a.md', 'scripts/tai-native/x.mjs', 'src']);
});

test('a stylesheet is covered by the cascade tests that read src/styles', () => {
  const p = plan(['src/styles/77-v6863-stage3.css']);
  assert.ok(files(p).includes('tests/ui-honesty/layer-contract.ts'));
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

test('a changed script runs the node tests that import it', () => {
  const p = plan(['scripts/probe/receipt.mjs']);
  assert.ok(files(p).includes('scripts/probe/probe.test.mjs'));
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

// Grid modernization (2026-11-17, Ty's answer 6b and 6c).
const SUITES_TEXT = [
  "const V6874_REGRESSIONS: readonly string[] = [",
  "  'tests/live-session/v6874-floor.ts',",
  "  'tests/live-session/v6874-new.ts',            // D9: a new thing",
  "];",
  "export const ALWAYS_ON_TESTS: readonly string[] = [",
  "  'tests/live-session/fast.ts',",
  "  'tests/live-session/promoted.ts',",
  "];",
  "export const RELEASE_MANIFESTS = [{ version: '6.8.7', newRegressions: [",
  "    ...V6874_REGRESSIONS,",
  "    'tests/mounted-ui/v687-added.tsx',",
  "] }];",
].join('\n');
test('a suites.ts change that only adds tests to a regression list is a registration, not E1 (6b)', () => {
  assert.deepEqual(suitesRegistrationOnly('diff\n@@ -2,0 +3 @@\n+  \'tests/live-session/v6874-new.ts\',', SUITES_TEXT), ['tests/live-session/v6874-new.ts']);
  assert.deepEqual(suitesRegistrationOnly('diff\n@@ -10,0 +11 @@\n+x', SUITES_TEXT), ['tests/mounted-ui/v687-added.tsx'], 'a manifest newRegressions entry');
  assert.equal(suitesRegistrationOnly('diff\n@@ -6,0 +7 @@\n+x', SUITES_TEXT), null, 'adding to ALWAYS_ON_TESTS changes a tier: still E1');
  assert.equal(suitesRegistrationOnly('diff\n@@ -3 +3 @@\n-x\n+y', SUITES_TEXT), null, 'a changed line is not a registration');
  assert.equal(suitesRegistrationOnly('diff\n@@ -3,1 +2,0 @@\n-x', SUITES_TEXT), null, 'a removal is not a registration');
  assert.equal(suitesRegistrationOnly('diff\n@@ -1,0 +1 @@\n+x', SUITES_TEXT), null, 'a new list declaration is not a registration');
  const t = tests.find(f => f.startsWith('tests/live-session/'));
  const reg = plan(['src/utils/bench/suites.ts'], { suitesRegistered: [t] });
  assert.ok(!reg.escalations.some(e => e.code === 'E1'), 'no E1');
  assert.ok(reg.notes.some(n => n.code === 'REGISTERED'));
  assert.ok(files(reg).includes(t) || reg.alwaysOn.includes(t) || reg.deferred.some(d => d.file === t), 'the registered test is selected');
  assert.ok(plan(['src/utils/bench/suites.ts']).escalations.some(e => e.code === 'E1'), 'any other suites.ts change stays E1');
});

test('a probe-kit step no lane test reaches is noted PROBE, not UNCOVERED; other unreached code still is (6c)', () => {
  const g = { ...graph, text: new Map(graph.text) };
  const p = planQuickLane({ changed: [{ path: 'scripts/probe/probes/brand-new-step.mjs' }, { path: 'src/utils/brandNew.ts' }], suites, tests, graph: g, data });
  assert.ok(p.notes.some(n => n.code === 'PROBE' && n.path === 'scripts/probe/probes/brand-new-step.mjs'));
  assert.deepEqual(p.escalations.filter(e => e.code === 'UNCOVERED').map(e => e.path), ['src/utils/brandNew.ts']);
});


// v6.8.8 — Ty's option A: a pre-push verdict inside the budget; what it leaves runs on the push with no budget.
test('pre-push: direct tests only, transitive and over-budget tests left to the push, never escalated for them', () => {
  const full = plan(['src/utils/hub.ts']);
  const pre = plan(['src/utils/hub.ts'], { prePush: true });
  assert.equal(pre.verdictCap, 'PRE_PUSH');
  assert.ok(!pre.escalations.some(e => e.code === 'E4'), 'over budget is not an escalation before a push');
  assert.ok(pre.estimateMs <= BUDGET_MS + pre.alwaysOn.reduce((s, f) => s + (data.timingsMs[f] ?? 5_000), 0), 'the change-impact part fits the budget');
  const now = new Set(files(pre)), later = new Set(pre.onPush.map(d => d.file));
  assert.ok(later.size > 0, 'something is left to the push');
  for (const f of now) assert.ok(!later.has(f), `${f} is not both run now and left`);
  for (const f of files(full)) assert.ok(now.has(f) || later.has(f) || full.deferred.some(d => d.file === f), `${f} runs now or on the push`);
  assert.ok(pre.onPush.every(d => /budget|E2|E3/.test(d.why)), 'each left test says why');
});

test('pre-push: a protected module runs its direct importers now and its transitive protected tests on the push (E3)', () => {
  const pre = plan(['src/data/exactModelContracts.ts'], { prePush: true });
  const e3 = pre.notes.find(n => n.code === 'E3');
  assert.ok(e3 && /run on the push/.test(e3.detail), e3?.detail);
  assert.ok(files(pre).includes('tests/surface-parity/exact-contract-parity.ts'), 'a test importing it directly runs now');
  assert.ok(pre.onPush.some(d => d.why.includes('(E3)')), 'the transitive protected set is left to the push');
});

test('pre-push keeps E1 and UNCOVERED listed for the milestone run; --no-budget runs the full selection with no E4', () => {
  assert.ok(plan(['package-lock.json'], { prePush: true }).escalations.some(e => e.code === 'E1'));
  const all = plan(['src/utils/hub.ts'], { budgetMs: Infinity });
  assert.ok(!all.escalations.some(e => e.code === 'E4'));
  assert.equal(all.deferred.filter(d => d.why.startsWith('over budget')).length, 0, 'nothing deferred for time');
  assert.ok(files(all).length > files(plan(['src/utils/hub.ts'])).length, 'the push runs more than the budgeted lane');
});
