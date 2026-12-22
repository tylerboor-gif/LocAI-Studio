// v6.8.6.4 Gate 3 — the quick-lane selector, planned against the real repository graph and synthetic cases.
// Plans only: nothing here executes a product test.   node --test scripts/quick-lane.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { graphFromTexts, spawnTargets, stripComments, buildGraph as buildGraphDirect, listFiles as listFilesDirect } from './import-graph.mjs';
import { buildGraph, deletedImporters, executableTests, slowestRows, loadSuites, pathTokens, planQuickLane, ROOT, BUDGET_MS, scriptTests, suitesRegistrationOnly, recordSpans, changedRecordIds, namesModelId, CARRIED_WHY, LANE_DEADLINE_FLOOR_MS, laneDeadlineMs, rowsOfLaneProcess, PURE_DATA, GRID_LEFT_MS, GRID_LEFT_WHY, declarationTwin, SERIAL_TESTS, SWIFT_INPUT, laneQueue, expectedLaneMs, claimFile, claimedBy, runQueue, jobsFor, budgetLine } from './quick-lane.mjs';
import { runBundledTestDetailed } from './run-bundled-test.mjs';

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
  const p = plan(['scripts/probe/receipt.mjs'], { budgetMs: Infinity });   // v6.8.8.5 session 2: selection, not budget (the Mac's recorded times put it over 240 s)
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

// ── v6.8.8.3 corrective G5: slowest rows, deleted-file importers, graphFromTexts ─────────────────────────────────
test('slowestRows: slowest first, limited, rows without a numeric ms ignored', () => {
  const rows = [{ file: 'a', ms: 5 }, { file: 'b' }, { file: 'c', ms: 50 }, { file: 'd', ms: 'x' }, { file: 'e', ms: 20 }, { file: 'f', ms: null }, { file: 'g', ms: 0 }];
  assert.deepEqual(slowestRows(rows).map(r => r.file), ['c', 'e', 'a', 'g']);
  assert.deepEqual(slowestRows(rows, 2).map(r => r.file), ['c', 'e']);
  assert.deepEqual(slowestRows([]), []);
  const many = Array.from({ length: 30 }, (_, i) => ({ file: `f${i}`, ms: i }));
  assert.equal(slowestRows(many).length, 20); assert.equal(slowestRows(many)[0].file, 'f29');
});

test('planQuickLane: a deleted code file runs the tests that imported it at the base; no DELETED escalation', () => {
  const victim = 'src/utils/forge.ts';
  const t1 = tests.find(t => !suites.ALWAYS_ON_TESTS.includes(t) && !suites.MILESTONE_ONLY_TESTS.includes(t) && !suites.HELD_TESTS.some(h => h.file === t));
  const p = plan([{ path: victim, deleted: true }], { deletedTests: new Map([[victim, [t1]]]) });
  assert.ok(!p.escalations.some(e => e.code === 'DELETED'));
  assert.deepEqual(p.escalations, []);
  const sel = p.changeImpact.find(c => c.file === t1);
  assert.ok(sel, 'the importer is selected'); assert.match(sel.why, /imported src\/utils\/forge\.ts at the base/);
  const note = p.notes.find(n => n.code === 'DELETED_IMPORTERS'); assert.ok(note); assert.equal(note.path, victim); assert.match(note.detail, /1 test\(s\) imported it/);
  assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
});

test('planQuickLane: a deleted code file nobody imported notes it and does not escalate; a null map escalates DELETED as before', () => {
  const victim = 'src/utils/forge.ts';
  const none = plan([{ path: victim, deleted: true }], { deletedTests: new Map([[victim, []]]) });
  assert.deepEqual(none.escalations, []); assert.equal(none.changeImpact.length, 0);
  assert.match(none.notes.find(n => n.code === 'DELETED_IMPORTERS').detail, /no test imported it/);
  for (const deletedTests of [null, undefined, new Map()]) {
    const p = plan([{ path: victim, deleted: true }], { deletedTests });
    assert.deepEqual(p.escalations.map(e => e.code), ['DELETED']); assert.equal(p.verdictCap, 'ESCALATED');
    assert.ok(!p.notes.some(n => n.code === 'DELETED_IMPORTERS'));
  }
});

test('deletedImporters: reads the base commit from git (a Map for a real base, null for a bad one)', () => {
  const base = '7ada15d6';
  const exists = spawnSync('git', ['cat-file', '-e', `${base}^{commit}`], { cwd: ROOT }).status === 0;
  const deleted = ['src/utils/forge.ts', 'src/pages/Home.tsx'];
  assert.equal(deletedImporters(deleted, tests, 'not-a-commit-0000', ROOT), null);
  assert.equal(deletedImporters(deleted, tests, 'f'.repeat(40), ROOT), null);
  assert.deepEqual([...deletedImporters([], tests, 'not-a-commit', ROOT)], [], 'nothing deleted needs no git');
  if (!exists) return;   // shallow checkout without the base
  const m = deletedImporters(deleted, tests, base, ROOT);
  assert.ok(m instanceof Map); assert.deepEqual([...m.keys()], deleted);
  for (const [, list] of m) { assert.ok(Array.isArray(list)); for (const t of list) assert.ok(tests.includes(t), t); }
});

test('graphFromTexts: relative specifiers resolve against the given file list; non-relative and unknown ones do not', () => {
  const files = ['src/a.ts', 'src/b.ts', 'src/dir/index.ts', 'src/dir/c.tsx', 'tests/t.ts', 'tests/support/h.ts', 'scripts/x.mjs'];
  const texts = new Map([
    ['tests/t.ts', "import { a } from '../src/a';\nimport d from '../src/dir';\nimport h from './support/h';\nimport 'vitest';\nimport z from '../src/missing';\n"],
    ['src/a.ts', "import { b } from './b';\nexport * from './dir/c';\nconst m = await import('./dir/index');\n"],
    ['tests/support/h.ts', "import x from '../../scripts/x.mjs';"],
  ]);
  const g = graphFromTexts(files, texts);
  assert.deepEqual(g.edges.get('tests/t.ts').sort(), ['src/a.ts', 'src/dir/index.ts', 'tests/support/h.ts']);
  assert.deepEqual(g.edges.get('src/a.ts').sort(), ['src/b.ts', 'src/dir/c.tsx', 'src/dir/index.ts']);
  assert.deepEqual(g.edges.get('tests/support/h.ts'), ['scripts/x.mjs']);
  assert.ok(!g.edges.has('src/b.ts'), 'only files in texts get edges');
  assert.equal(g.text.get('src/a.ts'), texts.get('src/a.ts')); assert.equal(g.files.size, files.length);
});

test('buildGraph equals graphFromTexts over the same files', () => {
  const fl = listFilesDirect(ROOT);
  const a = buildGraphDirect(ROOT, fl);
  const b = graphFromTexts(fl, new Map(fl.map(f => [f, readFileSync(f, 'utf8')])));
  assert.deepEqual([...a.edges].sort(([x], [y]) => x < y ? -1 : 1), [...b.edges].sort(([x], [y]) => x < y ? -1 : 1));
  assert.deepEqual(a.files, b.files); assert.equal(a.text.size, b.text.size);
});

// ── v6.8.8.11 session 1 (CI time): one queue for the lane processes ─────────────────────────────────────────────
test('laneQueue: every file once across queue and serial; Swift and the contained profile run alone with reasons', () => {
  const profile = 'tests/hub-execution/v6821-contained-profile.ts';
  assert.ok(SERIAL_TESTS[profile]);
  const list = ['a.ts', 'b.ts', 'swift1.ts', profile, 'c.ts', 'd.ts', 'swift2.ts'];
  const { queue, serial } = laneQueue(list, { requiresSwift: f => f.startsWith('swift') });
  assert.deepEqual([...queue, ...serial.map(s => s.file)].sort(), [...list].sort());
  assert.deepEqual(serial.map(s => s.file).sort(), [profile, 'swift1.ts', 'swift2.ts'].sort());
  for (const s of serial) assert.ok(s.why && s.why.length > 3);
  assert.match(serial.find(s => s.file === 'swift1.ts').why, /Swift/);
  assert.equal(serial.find(s => s.file === profile).why, SERIAL_TESTS[profile]);
});

test('laneQueue: longest first, equal times by name; no files gives an empty queue', () => {
  const t = { f10: 10, f100: 100, b50: 50, a50: 50, f90: 90 };
  assert.deepEqual(laneQueue(Object.keys(t), { ms: f => t[f] }).queue, ['f100', 'f90', 'a50', 'b50', 'f10']);
  assert.deepEqual(laneQueue([]), { queue: [], serial: [] });
});

test('expectedLaneMs: each process takes the next file when free; one long file bounds it', () => {
  const t = { a: 5, b: 4, c: 3, d: 3, long: 100, x: 1, y: 1 };
  const ms = f => t[f];
  assert.equal(expectedLaneMs(['a', 'b', 'c', 'd'], 2, ms), 8, 'lanes a+d and b+c');
  assert.equal(expectedLaneMs(['a', 'b', 'c', 'd'], 1, ms), 15);
  assert.equal(expectedLaneMs(['long', 'x', 'y'], 3, ms), 100);
  assert.equal(expectedLaneMs(['long', 'a', 'b', 'c', 'd'], 2, ms), 100);
  assert.equal(expectedLaneMs([], 3, ms), 0);
  assert.equal(expectedLaneMs(['a', 'b'], 50, ms), 5);
});

test('claimFile: exactly one caller takes an index; any error but "already taken" is thrown', () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-claim-'));
  try {
    assert.equal(claimFile(dir, 0, 'process-1'), true);
    assert.equal(claimFile(dir, 0, 'process-2'), false);
    assert.equal(claimedBy(dir, 0), 'process-1', 'the second caller does not overwrite the first');
    assert.equal(claimedBy(dir, 1), null);
    assert.throws(() => claimFile(join(dir, 'missing'), 0, 'process-1'), { code: 'ENOENT' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

/* runQueue for real, with tiny script tests. One hangs: only it is lost, and only after its deadline. */
// This runs inside `node --test`, so it also proves a script test runs for real there: `node --test` nested in another runs
// nothing and exits 0 unless the lane takes NODE_TEST_CONTEXT out of its environment.
test('runQueue: every file reported once with its true status; a flake is named; a hung file alone is timed out', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-queue-'));
  const log = join(dir, 'runs.log'), marker = join(dir, 'ran-once');
  const fixture = (name, body) => {
    const file = join(dir, `${name}.test.mjs`);
    writeFileSync(file, `import { test } from 'node:test';\nimport { appendFileSync, existsSync, writeFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(log)}, '${name}\\n');\ntest('${name}', async () => { ${body} });\n`);
    return file;
  };
  const hang = fixture('hang', 'setInterval(() => {}, 1000); await new Promise(() => {});');
  const fail = fixture('fail', "throw new Error('always');");
  const once = fixture('once', `if (!existsSync(${JSON.stringify(marker)})) { writeFileSync(${JSON.stringify(marker)}, ''); throw new Error('first time'); }`);
  const passes = ['pass1', 'pass2', 'pass3'].map(n => fixture(n, ''));
  const all = [hang, fail, once, ...passes];
  try {
    // The hung file is first in the queue, so the other process has to take everything else.
    const rows = await runQueue(all, 2, { ms: f => f === hang ? 1000 : 1, requiresSwift: () => false, known: new Map(), deadlineOf: () => 4500 });
    assert.deepEqual(rows.map(r => r.file).sort(), [...all].sort(), 'each file has exactly one row');
    const row = f => rows.find(r => r.file === f);
    for (const f of passes) assert.equal(row(f).status, 'PASS', f);
    assert.equal(row(fail).status, 'FAILED'); assert.ok(!row(fail).besideOthers && !row(fail).timedOut);
    assert.equal(row(once).status, 'FLAKY'); assert.equal(row(once).besideOthers, true);
    assert.equal(row(hang).status, 'FAILED'); assert.equal(row(hang).timedOut, true);
    assert.ok(row(hang).message.includes(`while running ${hang}`), row(hang).message);
    assert.deepEqual(rows.filter(r => r.timedOut).map(r => r.file), [hang]);
    const ran = readFileSync(log, 'utf8').split('\n').filter(Boolean).sort();
    assert.deepEqual(ran, ['fail', 'fail', 'hang', 'once', 'once', 'pass1', 'pass2', 'pass3'], 'only the two that failed beside others ran again');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

/* One lane process, so the order is the queue's own (longest expected first). */
const inQueueOrder = async (bodies, check) => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-queue-'));
  const log = join(dir, 'runs.log');
  const all = Object.entries(bodies).map(([name, body]) => {
    const file = join(dir, `${name}.test.mjs`);
    writeFileSync(file, `import { test } from 'node:test';\nimport { appendFileSync, writeFileSync } from 'node:fs';\nimport { join } from 'node:path';\nappendFileSync(${JSON.stringify(log)}, '${name}\\n');\ntest('${name}', async () => { ${body} });\n`);
    return file;
  });
  try {
    const rows = await runQueue(all, 1, { ms: f => all.length - all.indexOf(f), requiresSwift: () => false, known: new Map(), deadlineOf: () => 4500 });
    assert.deepEqual(rows.map(r => r.file).sort(), [...all].sort(), 'each file has exactly one row');
    check(all.map(f => rows.find(r => r.file === f)), all, readFileSync(log, 'utf8').split('\n').filter(Boolean));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('runQueue: a file whose claim was cut short is FAILED, never lost', async () => {
  // The first file leaves an empty claim on the second (queue index 1), as a full disk or a kill would.
  await inQueueOrder({ cuts: "writeFileSync(join(process.env.TMPDIR, '..', 'claims', '1'), '', { flag: 'wx' });", skipped: '', after: '' }, (rows, all, ran) => {
    assert.deepEqual(rows.map(r => r.status), ['PASS', 'FAILED', 'PASS']);
    assert.ok(rows[1].message.includes(`no lane process reported it) before ${all[1]} reported`), rows[1].message);
    assert.deepEqual(ran, ['cuts', 'after'], 'no lane process ran the skipped file');
  });
});

test('runQueue: a rows file that is not a list fails each file its process took', async () => {
  // The last file spoils the rows file and hangs, so its process is ended before it can write the rows again.
  await inQueueOrder({ first: '', spoils: "writeFileSync(join(process.env.TMPDIR, '..', 'process-1.rows.json'), '{}'); setInterval(() => {}, 1000); await new Promise(() => {});" }, (rows) => {
    assert.deepEqual(rows.map(r => r.status), ['FAILED', 'FAILED']);
    assert.ok(rows.every(r => r.timedOut && r.message.includes('lane process 1 of 1')), rows.map(r => r.message).join('\n'));
  });
});

test('jobsFor: about three quarters of the cores, at least 1, at most 8', () => {
  assert.equal(jobsFor(4), 3); assert.equal(jobsFor(1), 1); assert.equal(jobsFor(16), 8);
  assert.equal(jobsFor(0), 1); assert.equal(jobsFor(NaN), 1); assert.equal(jobsFor(undefined), 1);
});

test('budgetLine: names the five slowest files with seconds and the lane seconds', () => {
  const rows = [10, 20, 30, 40, 50, 60, 70].map(s => ({ file: `t${s}.ts`, ms: s * 1000 }));
  const line = budgetLine(123_400, rows);
  assert.match(line, /123 s/);
  for (const s of [70, 60, 50, 40, 30]) assert.ok(line.includes(`t${s}.ts ${s} s`), line);
  for (const s of [20, 10]) assert.ok(!line.includes(`t${s}.ts`), line);
  assert.match(budgetLine(5000, []), /none timed/);
});

test('laneJobs: LOCAI_QUICK_JOBS wins; unset or junk falls back to the core rule', async () => {
  const { laneJobs } = await import('./probe/probes/ci-quick-lane.mjs');
  assert.equal(laneJobs({ LOCAI_QUICK_JOBS: '1' }, 8).jobs, 1);
  assert.equal(laneJobs({}, 8).jobs, 6);
  assert.equal(laneJobs({ LOCAI_QUICK_JOBS: 'lots' }, 8).jobs, 6);
  assert.equal(laneJobs({ LOCAI_QUICK_JOBS: '0' }, 4).jobs, 3);
  assert.equal(laneJobs({}, 8).cores, 8);
});

test('summarize: a FLAKY row that failed beside others is named, counted, and the lane time is carried', async () => {
  const { summarize } = await import('./probe/probes/ci-quick-lane.mjs');
  const s = summarize({ verdict: 'PASS', laneMs: 4321, rows: [{ file: 'tests/x.ts', status: 'FLAKY', besideOthers: true, ms: 10 }, { file: 'tests/y.ts', status: 'PASS', ms: 5 }] });
  assert.match(s.detail.besideOthers, /tests\/x\.ts/);
  assert.ok(!s.detail.besideOthers.includes('tests/y.ts'));
  assert.equal(s.metrics.besideOthers, 1);
  assert.equal(s.metrics.laneMs, 4321);
  const none = summarize({ verdict: 'PASS', rows: [{ file: 'tests/y.ts', status: 'PASS', ms: 5 }] });
  assert.equal(none.detail.besideOthers, undefined);
  assert.equal(none.metrics.besideOthers, undefined);
});

// ── v6.8.8.6 Gate 0 (item 1): a test that failed in the branch's last finished run runs again ─────────────────────
const FRONTIER = 'tests/exact-models/frontier-contracts.ts';
test('Gate 0 item 1 (12-04 case): a docs-only push skips frontier-contracts; carried, it is selected with CARRIED_WHY', () => {
  assert.ok(!files(plan(['docs/TESTING.md'])).includes(FRONTIER), 'the old plan skipped it');
  const p = plan(['docs/TESTING.md'], { carried: [FRONTIER] });
  const row = p.changeImpact.find(c => c.file === FRONTIER);
  assert.ok(row, 'carried test is selected');
  assert.equal(row.why, CARRIED_WHY);
  assert.ok(p.notes.some(n => n.code === 'CARRIED' && /1 test\(s\)/.test(n.detail)));
});

test('Gate 0 item 1: a carried path that is not a test file is named in the CARRIED note and not selected', () => {
  const p = plan(['docs/TESTING.md'], { carried: ['tests/support/not-a-test-file.ts'] });
  assert.deepEqual(files(p), []);
  const n = p.notes.find(x => x.code === 'CARRIED');
  assert.ok(n && n.detail.includes('tests/support/not-a-test-file.ts'));
});

test('Gate 0 item 1: a carried always-on test is not duplicated in changeImpact; a carried held test goes to deferred', () => {
  const on = suites.ALWAYS_ON_TESTS[0];
  const p = plan(['docs/TESTING.md'], { carried: [on] });
  assert.ok(!files(p).includes(on));
  assert.equal(p.alwaysOn.filter(f => f === on).length, 1);
  const h = planQuickLane({ changed: [{ path: 'docs/TESTING.md' }], suites: { ...suites, HELD_TESTS: [{ file: FRONTIER }] }, tests, graph, data, carried: [FRONTIER] });
  assert.ok(!files(h).includes(FRONTIER));
  assert.ok(h.deferred.some(d => d.file === FRONTIER && d.why.includes(CARRIED_WHY)));
});

// ── Gate 0 (item 2): a record change runs every test that names an id it adds, edits or removes ────────────────────
test('Gate 0 item 2 (12-04 case): a test that names gpt-6.2-sol without importing the record is selected by the id', () => {
  const T = 'tests/hub-execution/v6885-s5-sol-astra-lesson.ts', rec = 'src/data/exactModelContracts.ts';
  assert.ok(!files(plan([rec], { budgetMs: Infinity })).includes(T), 'without modelIds the old plan skipped it');
  const p = plan([rec], { budgetMs: Infinity, modelIds: ['gpt-6.2-sol'] });
  const row = p.changeImpact.find(c => c.file === T);
  assert.ok(row, 'selected by naming the id');
  assert.match(row.why, /gpt-6\.2-sol/);
  assert.ok(p.notes.some(n => n.code === 'MODEL_IDS' && n.detail.includes('gpt-6.2-sol')));
});

// ── recordSpans / changedRecordIds / namesModelId (fixture ids only) ───────────────────────────────────────────────
const REC_A = `import type { X } from './x';\nconst HEAD = 1;\n`;
const recG = (n = 'a') => `  id: 'gemini-9.9-a-fixture',\n  note: '${n}',\n`;
const recZ = `  id: 'gemini-9.9-z-fixture',\n  note: 'z',\n`;
const recO = (n = 'b') => `    provider: 'openai', model: 'gpt-9.9-b-fixture',\n    note: '${n}',\n`;
test('recordSpans reads both record shapes and ignores lines above the first record', () => {
  const sp = recordSpans(REC_A + recG() + recO());
  assert.deepEqual([...sp.keys()], ['gemini-9.9-a-fixture', 'gpt-9.9-b-fixture']);
  assert.ok(!sp.get('gemini-9.9-a-fixture').includes('HEAD'));
});
test('changedRecordIds: edited, added and removed ids; an import-only change and unchanged records give none', () => {
  assert.deepEqual(changedRecordIds(REC_A + recG('1') + recO(), REC_A + recG('2') + recO()), ['gemini-9.9-a-fixture'], 'edited');
  assert.deepEqual(changedRecordIds(REC_A + recG() + recZ, REC_A + recG() + recO() + recZ), ['gpt-9.9-b-fixture'], 'added');
  assert.deepEqual(changedRecordIds(REC_A + recG() + recO() + recZ, REC_A + recG() + recZ), ['gpt-9.9-b-fixture'], 'removed');
  assert.deepEqual(changedRecordIds(REC_A + recG() + recO(), REC_A.replace('HEAD = 1', 'HEAD = 2') + "import y from 'y';\n" + recG() + recO()), [], 'above the first record');
  assert.deepEqual(changedRecordIds(REC_A + recG() + recO(), REC_A + recG() + recO()), []);
});
test('namesModelId: whole id in quotes, not a longer id, not a comment, yes at a sentence end', () => {
  assert.ok(namesModelId("const m = 'gpt-9.9-b-fixture';", 'gpt-9.9-b-fixture'));
  assert.ok(!namesModelId("const m = 'gpt-9.9-b-fixture-mini';", 'gpt-9.9-b-fixture'));
  assert.ok(!namesModelId("// gpt-9.9-b-fixture only here\nconst m = 1;", 'gpt-9.9-b-fixture'));
  assert.ok(!namesModelId("/* gpt-9.9-b-fixture */ const m = 1;", 'gpt-9.9-b-fixture'));
  assert.ok(namesModelId("const s = 'the model is gpt-9.9-b-fixture.';", 'gpt-9.9-b-fixture'));
});

// ── Gate 0: lane process deadlines and rows ────────────────────────────────────────────────────────────────────────
test('laneDeadlineMs: 600 s floor, three times the expected time above it', () => {
  assert.equal(LANE_DEADLINE_FLOOR_MS, 600_000);
  assert.equal(laneDeadlineMs(0), 600_000);
  assert.equal(laneDeadlineMs(199_000), 600_000);
  assert.equal(laneDeadlineMs(300_000), 900_000);
  assert.equal(laneDeadlineMs(undefined), 600_000);
});
test('rowsOfLaneProcess: reported rows kept, missing files FAILED, timeout names label, deadline and running file', () => {
  const got = [{ file: 'a.ts', status: 'PASS' }];
  const ended = rowsOfLaneProcess(['a.ts', 'b.ts'], got, { label: 'shard 2', code: 1 });
  assert.equal(ended[0], got[0]);
  assert.equal(ended[1].status, 'FAILED'); assert.match(ended[1].message, /shard 2 ended \(exit 1\) before b\.ts reported/);
  const t = rowsOfLaneProcess(['a.ts', 'b.ts', 'c.ts'], got, { label: 'shard 2', code: null, timedOut: true, deadlineMs: 600_000, runningFile: 'b.ts' });
  assert.equal(t[0], got[0]);
  for (const r of t.slice(1)) { assert.equal(r.status, 'FAILED'); assert.equal(r.timedOut, true); assert.match(r.message, /shard 2 passed its deadline of 600 s and was ended while running b\.ts/); }
  assert.match(t[1].message, /this file was running then/);
  assert.match(t[2].message, /this file had not reported/);
  const k = rowsOfLaneProcess(['k.ts'], [], { label: 'x', code: 1, isKnown: f => f === 'k.ts' });
  assert.equal(k[0].status, 'KNOWN');
});

// ── v6.8.8.6 session 2 Gate H: a slow test that only names a changed data file is left to the grid ─────────────────
const DATA_FILE = 'src/data/priceChangeLog.ts';
const gridPlan = (changedPaths, texts, timingsMs) => {
  const fl = ['src/data/priceChangeLog.ts', 'src/utils/gridFakeCode.ts', 'src/utils/gridFakeOther.ts', ...texts.keys()];
  const fixSuites = { ALWAYS_ON_TESTS: [], MILESTONE_ONLY_TESTS: [], HELD_TESTS: [], KNOWN_FAILING: [], RETIRED_TESTS: [] };
  return planQuickLane({ changed: changedPaths.map(path => ({ path })), suites: fixSuites, tests: [...texts.keys()], graph: graphFromTexts(fl, texts), data: { timingsMs, protected: {} } });
};
const namesAsText = p => `const target = '${p}';\nexport {};\n`;

test('gridLeft: a slow test that only names a changed data file as text is deferred with the grid why, not run', () => {
  const t = 'tests/gridfake/slow-names.ts';
  const p = gridPlan([DATA_FILE], new Map([[t, namesAsText(DATA_FILE)]]), { [t]: 65001 });
  assert.ok(!p.changeImpact.some(c => c.file === t), 'not in changeImpact');
  const d = p.deferred.find(x => x.file === t);
  assert.ok(d, 'listed as deferred');
  assert.ok(d.why.startsWith(`${GRID_LEFT_WHY}: names ${DATA_FILE} as text only`), d.why);
  assert.match(d.why, /its recorded time is 65 s/);
  assert.ok(p.notes.some(n => n.code === 'GRID_LEFT' && n.detail.includes(t)));
  assert.ok(GRID_LEFT_MS === 5000 && PURE_DATA.test(DATA_FILE));
});

test('gridLeft: a slow test that imports the changed data file runs', () => {
  const t = 'tests/gridfake/slow-imports.ts';
  const p = gridPlan([DATA_FILE], new Map([[t, `import { x } from '../../src/data/priceChangeLog';\nconst target = '${DATA_FILE}';\n`]]), { [t]: 65001 });
  assert.ok(files(p).includes(t));
  assert.ok(!p.deferred.some(x => x.file === t));
  assert.ok(!p.notes.some(n => n.code === 'GRID_LEFT'));
});

test('gridLeft: a slow text-only test also picked for importing another changed code file runs', () => {
  const t = 'tests/gridfake/slow-both.ts';
  const p = gridPlan([DATA_FILE, 'src/utils/gridFakeCode.ts'], new Map([[t, `import { y } from '../../src/utils/gridFakeCode';\nconst target = '${DATA_FILE}';\n`]]), { [t]: 65001 });
  assert.ok(files(p).includes(t));
  assert.ok(!p.deferred.some(x => x.file === t));
  assert.ok(!p.notes.some(n => n.code === 'GRID_LEFT'));
});

test('gridLeft: a text-only test recorded at or under 5 s runs', () => {
  const a = 'tests/gridfake/fast-names.ts', b = 'tests/gridfake/edge-names.ts';
  const p = gridPlan([DATA_FILE], new Map([[a, namesAsText(DATA_FILE)], [b, namesAsText(DATA_FILE)]]), { [a]: 1200, [b]: GRID_LEFT_MS });
  assert.ok(files(p).includes(a) && files(p).includes(b));
  assert.ok(!p.deferred.some(x => x.file === a || x.file === b));
});

test('gridLeft: a text-only test with no recorded time runs', () => {
  const t = 'tests/gridfake/untimed-names.ts';
  const p = gridPlan([DATA_FILE], new Map([[t, namesAsText(DATA_FILE)]]), {});
  assert.ok(files(p).includes(t));
  assert.ok(!p.deferred.some(x => x.file === t));
  assert.ok(!p.notes.some(n => n.code === 'GRID_LEFT'));
});

test('gridLeft: a non-data path named as text by a slow test still runs', () => {
  const t = 'tests/gridfake/slow-names-code.ts';
  const p = gridPlan(['src/utils/gridFakeOther.ts'], new Map([[t, namesAsText('src/utils/gridFakeOther.ts')]]), { [t]: 65001 });
  assert.ok(files(p).includes(t));
  assert.ok(!p.deferred.some(x => x.file === t));
  assert.ok(!p.notes.some(n => n.code === 'GRID_LEFT'));
});

// ── v6.8.8.8 session 10Z (Z3): a type declaration is planned as its runtime twin ──────────────────────────────────
test('declarationTwin: x.d.mts is x.mjs and x.d.ts is x.js when present; no twin or not a declaration is null', () => {
  const fl = new Set(['scripts/a/x.mjs', 'scripts/a/x.d.mts', 'src/y.js', 'src/y.d.ts', 'src/lonely.d.ts', 'scripts/a/lonely.d.mts', 'src/z.ts']);
  assert.equal(declarationTwin('scripts/a/x.d.mts', fl), 'scripts/a/x.mjs');
  assert.equal(declarationTwin('src/y.d.ts', fl), 'src/y.js');
  assert.equal(declarationTwin('src/lonely.d.ts', fl), null);
  assert.equal(declarationTwin('scripts/a/lonely.d.mts', fl), null);
  assert.equal(declarationTwin('src/z.ts', fl), null);
  assert.equal(declarationTwin('scripts/a/x.mjs', fl), null);
  assert.equal(declarationTwin('scripts/a/x.d.mts', new Set()), null);
});

test('planQuickLane: a changed .d.mts whose .mjs twin a test imports is covered by that test, not UNCOVERED', () => {
  const t = 'tests/twinfake/uses-twin.ts';
  const fl = ['scripts/twinfake/x.mjs', 'scripts/twinfake/x.d.mts', 'scripts/twinfake/orphan.d.mts', t];
  const texts = new Map([[t, "import { f } from '../../scripts/twinfake/x.mjs';\nexport {};\n"]]);
  const fixSuites = { ALWAYS_ON_TESTS: [], MILESTONE_ONLY_TESTS: [], HELD_TESTS: [], KNOWN_FAILING: [], RETIRED_TESTS: [] };
  const run = path => planQuickLane({ changed: [{ path }], suites: fixSuites, tests: [t], graph: graphFromTexts(fl, texts), data: { timingsMs: {}, protected: {} } });
  const p = run('scripts/twinfake/x.d.mts');
  assert.deepEqual(p.escalations, []); assert.equal(p.verdictCap, 'PASS_ELIGIBLE');
  const sel = p.changeImpact.find(c => c.file === t);
  assert.ok(sel, 'the importer of the twin is picked');
  assert.match(sel.why, /imports scripts\/twinfake\/x\.mjs \(the runtime twin of scripts\/twinfake\/x\.d\.mts\)/);
  // A declaration with no twin is still planned by itself and stays UNCOVERED.
  assert.equal(run('scripts/twinfake/orphan.d.mts').verdictCap, 'UNCOVERED');
});

// ── v6.8.8.9 s1 Gate 0 (0.2): a file a script starts as a process is an input of that script ──
test('real repo: a fixture the native broker supervisor starts selects the broker test, as a process input', () => {
  assert.ok(graph.spawns.get('scripts/tai-native/supervisor.mjs')?.includes('scripts/tai-native/fixture-broker.mjs'));
  const p = plan(['scripts/tai-native/fixture-senses.mjs'], { budgetMs: Infinity });
  const row = p.changeImpact.find(c => c.file === 'tests/live-session/tai-native-broker.ts');
  assert.ok(row, 'the broker test is selected');
  assert.match(row.why, /starts a process/);
});

test('spawnTargets: a path computed beside the file, an injected spawn from the root, and a constant', () => {
  const all = () => true;
  assert.deepEqual(spawnTargets('scripts/tai-native/supervisor.mjs', "const c = spawn(process.execPath, [join(nativeDirFor(root), 'fixture-broker.mjs')]);", all), ['scripts/tai-native/fixture-broker.mjs']);
  assert.deepEqual(spawnTargets('scripts/x.mjs', "spawnImpl(python, [join(selfRoot, 'scripts/locai-qwen-worker.py')]);", all), ['scripts/locai-qwen-worker.py']);
  assert.deepEqual(spawnTargets('scripts/y/run.mjs', "const WORKER = resolve(here, 'w.py');\nspawn(py, [WORKER]);", all), ['scripts/y/w.py']);
});

test('spawnTargets: a bare name, a comment, or a non-file gives nothing', () => {
  const all = () => true;
  assert.deepEqual(spawnTargets('scripts/a.mjs', "const n = 'x.mjs';\nconsole.log(n);", all), []);
  assert.deepEqual(spawnTargets('scripts/a.mjs', "// spawn(process.execPath, ['scripts/x.mjs'])\n/* spawn('scripts/x.mjs') */\nexport {};", all), []);
  assert.deepEqual(spawnTargets('scripts/a.mjs', "spawn(process.execPath, ['scripts/x.mjs']);", () => false), []);
});

const spawnFix = (withDirect) => {
  const t = 'tests/spawnfake/uses-a.ts';
  const t2 = 'tests/spawnfake/uses-c.ts';
  const fl = ['scripts/a.mjs', 'scripts/b.mjs', 'scripts/c.mjs', t, t2];
  const texts = new Map([
    [t, "import { a } from '../../scripts/a.mjs';\nexport {};\n"],
    ['scripts/a.mjs', "import { spawn } from 'node:child_process';\nspawn(process.execPath, ['scripts/b.mjs']);\n"],
    ['scripts/b.mjs', "import { c } from './c.mjs';\nexport {};\n"],
    ['scripts/c.mjs', 'export const c = 1;\n'],
  ]);
  if (withDirect) texts.set(t2, "import { c } from '../../scripts/c.mjs';\nexport {};\n");
  const tl = withDirect ? [t, t2] : [t];
  const fixSuites = { ALWAYS_ON_TESTS: [], MILESTONE_ONLY_TESTS: [], HELD_TESTS: [], KNOWN_FAILING: [], RETIRED_TESTS: [] };
  const g = graphFromTexts(fl, texts, { exists: p => fl.includes(p) });
  return { t, g, run: path => planQuickLane({ changed: [{ path }], suites: fixSuites, tests: tl, graph: g, data: { timingsMs: {}, protected: {} } }) };
};

test('planQuickLane: a test that imports a script which spawns another is selected by a change to that process\'s import', () => {
  const { t, g, run } = spawnFix(false);
  assert.deepEqual(g.spawns.get('scripts/a.mjs'), ['scripts/b.mjs']);
  assert.ok(run('scripts/c.mjs').changeImpact.some(c => c.file === t));
});

test('planQuickLane: a file reached only through a process is not direct coverage, so E2 still applies', () => {
  assert.ok(spawnFix(false).run('scripts/c.mjs').notes.some(n => n.code === 'E2'));
  assert.ok(!spawnFix(true).run('scripts/c.mjs').notes.some(n => n.code === 'E2'), 'a direct importer removes E2');
});

// ── v6.8.8.11 session 1: the lane is the Swift tests' only owner ───────────────────────────────────────────────────
const swiftTests = suites.REQUIRES_SWIFT_TESTS;
const swiftNoted = p => p.notes.some(n => n.code === 'SWIFT');
const builtSwift = p => p.changeImpact.filter(c => /builds Swift/.test(c.why)).map(c => c.file);

test('SWIFT: a changed Swift file or simulation runs every Swift test', () => {
  assert.ok(swiftTests.length > 0 && swiftTests.every(f => tests.includes(f)), 'every listed Swift test is on disk');
  for (const path of ['scripts/tai-native/Voice/BargeIn.swift', 'tests/support/made-up.swift', 'scripts/tai-native/bargein-sim.mjs']) {
    assert.ok(SWIFT_INPUT.test(path), path);
    const p = plan([path], { budgetMs: Infinity });
    const run = new Set([...p.alwaysOn, ...files(p)]);
    for (const t of swiftTests) assert.ok(run.has(t), `${path}: ${t}`);
    assert.ok(swiftNoted(p), path);
  }
});

test('SWIFT: a change to no Swift input selects no Swift test for that reason', () => {
  assert.ok(!SWIFT_INPUT.test('scripts/tai-native/build.mjs'));
  for (const path of ['docs/TESTING.md', 'src/components/NativeCapabilitiesLab.tsx']) {
    const p = plan([path]);
    assert.deepEqual(builtSwift(p), [], path);
    assert.ok(!swiftNoted(p), path);
  }
});

test('SWIFT: a milestone-tier Swift test still runs; a held one is deferred', () => {
  const [held, milestone] = swiftTests;
  const p = plan(['tests/support/made-up.swift'], { budgetMs: Infinity, suites: { ...suites, HELD_TESTS: [{ file: held }], MILESTONE_ONLY_TESTS: [held, milestone] } });
  assert.ok(files(p).includes(milestone));
  assert.ok(!files(p).includes(held));
  assert.ok(p.deferred.some(d => d.file === held && /^held: builds Swift/.test(d.why)));
});

/* A test that can start the Swift compiler must be listed, so it runs alone and a Swift change selects it. Any test whose
   code names swiftc or a native simulation counts; these name one and compile nothing. */
const NAMES_SWIFT_BUT_COMPILES_NOTHING = {
  'tests/artifact-contracts/sim-not-run-fails-the-file.ts': 'runs the simulation CLIs with an empty PATH and LOCAI_SWIFTC, to check that they report NOT RUN',
  'tests/live-session/tai-native-build-stall.ts': 'runs build.mjs against a fake toolchain; swiftc is only a command name the fake answers',
  'tests/live-session/v686-macos27-readiness.ts': 'runs build.mjs against a fake toolchain; swiftc is only a command name the fake answers',
  'tests/live-session/v688-gate-t-identity.ts': 'reads the text of bargein-sim.mjs and Swift sources; runs neither',
};
test('REQUIRES_SWIFT_TESTS holds every test that can start the Swift compiler', () => {
  const named = bundled.filter(f => /swiftc|-sim\.mjs/i.test(stripComments(readFileSync(f, 'utf8'))));
  assert.deepEqual(named.filter(f => !swiftTests.includes(f)).sort(), Object.keys(NAMES_SWIFT_BUT_COMPILES_NOTHING).sort());
});

test('runBundledTestDetailed: analyze:false skips the dependency graph, except where something needs it', async () => {
  const fast = suites.ALWAYS_ON_TESTS.reduce((a, b) => (data.timingsMs[b] < data.timingsMs[a] ? b : a));
  const skipped = await runBundledTestDetailed(fast, 'quick-lane-noanalysis', [], { capture: true, analyze: false });
  assert.equal(skipped.exitCode, 0, `${skipped.buildError ?? ''}${skipped.stdout}${skipped.stderr}`);
  assert.equal(skipped.analysis, null); assert.equal(skipped.compile, null);
  const kept = await runBundledTestDetailed(fast, 'quick-lane-analysis', [], { analyzeOnly: true, analyze: false });
  assert.equal(kept.buildError, null);
  assert.ok(kept.analysis?.inputs?.length > 0 && kept.compile);
});
