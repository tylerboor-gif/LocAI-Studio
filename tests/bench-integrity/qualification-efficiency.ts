// v6.8.3.2 Gate A (TQE) — the selective runner must save work WITHOUT ever
// claiming a pass it did not observe. Executed through the real
// `scripts/run-suites.mjs` CLI against a scratch git tree (its own two-suite
// registry, real esbuild via a node_modules link), plus the real repository's
// dependency graph for the shared finance authority.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { selectImpacted, reuseDecision, environmentKey, RUNNER_VERSION, literalPathTokens } from '../../scripts/test-impact.mjs';
import { KNOWN_NONDETERMINISTIC, PERMANENT_SUITES } from '../../src/utils/bench/suites';

const REPO = resolve('.');
const root = mkdtempSync(join(tmpdir(), 'locai-tqe-'));
const sh = (cmd: string, args: string[], env: Record<string, string> = {}) =>
  spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 32 * 1024 * 1024 });
const w = (p: string, s: string) => { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), s); };

// ── scratch tree ─────────────────────────────────────────────────────────────
for (const f of ['run-suites.mjs', 'run-bundled-test.mjs', 'test-impact.mjs', 'test-rusage-hook.mjs', 'test-verdict.mjs']) cpSync(join(REPO, 'scripts', f), join(root, 'scripts', f));
symlinkSync(join(REPO, 'node_modules'), join(root, 'node_modules'), 'dir');
w('.gitignore', 'node_modules\n.locai/\n');
w('package.json', JSON.stringify({ name: 'tqe', version: '0.0.0', type: 'module' }));
w('package-lock.json', '{"lockfileVersion":3}');
w('src/utils/bench/suites.ts', `
export const PERMANENT_SUITES = [{ id: 'x', label: 'X', dir: 'x' }, { id: 'y', label: 'Y', dir: 'y' }, { id: 'z', label: 'Z', dir: 'z' }, { id: 'w', label: 'W', dir: 'w' }];
export const KNOWN_NONDETERMINISTIC = [{ file: 'tests/x/flaky.ts', issue: 'scratch flake' }];
export const UNQUALIFIED_EXIT = 3;
export const isExecutableTestPath = (p: string) => /^tests\\/[^/]+\\/[^/]+\\.tsx?$/.test(p) && !p.startsWith('tests/support/');
export const releaseManifest = () => undefined;
export const releaseManifestProblems = () => [];
`);
w('src/broker.ts', 'export const rate = 1;\n');
w('src/other.ts', 'export const other = 2;\n');
w('src/unrelated.css', '.a { color: red; }\n');
w('tests/x/fixtures/data.json', '{"v":1}');
w('tests/x/broker-user.ts', "import { rate } from '../../src/broker';\nif (rate < 0) process.exit(1);\nconsole.log('broker ok');\n");
w('tests/x/pass.ts', "import { other } from '../../src/other';\nif (other !== 2) process.exit(1);\nconsole.log('pass ok');\n");
w('tests/x/style-reader.ts', "import { readFileSync } from 'node:fs';\nif (!readFileSync('src/unrelated.css', 'utf8').includes('.a')) process.exit(1);\n");
w('tests/x/fixture-reader.ts', "import { readFileSync } from 'node:fs';\nif (JSON.parse(readFileSync('tests/x/fixtures/data.json', 'utf8')).v < 0) process.exit(1);\n");
w('tests/x/fail.ts', "console.error('assertion failed: scratch');\nprocess.exit(1);\n");
w('tests/x/crash.ts', "console.log('about to die');\nprocess.kill(process.pid, 'SIGKILL');\n");
w('tests/x/flaky.ts', "console.log('flaky passed this time');\n");
w('tests/y/hang.ts', "setInterval(() => {}, 1000);\n");
w('tests/z/a-eperm.ts', "console.error('Error: spawnSync /opt/runtime/node EPERM'); process.exit(1);\n");
w('tests/z/b-after.ts', "console.log('still runs after an isolated failure');\n");
for (const n of ['a', 'b', 'c']) w(`tests/w/${n}-crash.ts`, "process.kill(process.pid, 'SIGKILL');\n");
w('tests/w/d-later.ts', "console.log('never reached');\n");
sh('git', ['init', '-q']); sh('git', ['add', '-A']);
sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'scratch']);

let n = 0;
function run(args: string[], env: Record<string, string> = {}) {
  const dir = join(root, `.locai/r${++n}`);
  const r = sh(process.execPath, ['scripts/run-suites.mjs', ...args, '--report-dir', dir], env);
  const rows: Array<{ file: string; status: string; reason?: string; signal?: string; timedOut?: boolean }> = existsSync(join(dir, 'timing.json')) ? JSON.parse(readFileSync(join(dir, 'timing.json'), 'utf8')) : [];
  const summary = existsSync(join(dir, 'summary.json')) ? JSON.parse(readFileSync(join(dir, 'summary.json'), 'utf8')) : {};
  const by = (f: string) => rows.find(x => x.file === `tests/${f}`);
  return { code: r.status, out: `${r.stdout}${r.stderr}`, rows, summary, by };
}
const index = () => JSON.parse(readFileSync(join(root, '.locai/test-cache/index.json'), 'utf8'));

const first = run(['--suite', 'x', '--reuse-passes']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.first_run_executes_and_classifies', evidence: 'production-behavior', sourceRef: 'scripts/run-suites.mjs enhanced path → run-bundled-test.mjs runBundledTestDetailed' }, () => {
  assert.equal(first.by('x/pass.ts')?.status, 'PASS');
  assert.equal(first.by('x/fail.ts')?.status, 'FAILED', 'a nonzero exit is FAILED');
  assert.equal(first.by('x/crash.ts')?.status, 'UNKNOWN', 'a signal kill is UNKNOWN (no verdict), not PASS and not a plain failure');
  assert.equal(first.by('x/crash.ts')?.signal, 'SIGKILL');
  assert.equal(first.code, 1, 'any FAILED/UNKNOWN fails the run');
  assert.match(first.out, /EXECUTED 7 \(PASS 5\) · REUSED 0 · SKIPPED \(not claimed\) 0 · FAILED 1 · UNKNOWN 1/);
  assert.equal(first.summary.complete, true);
});

proves({ claim: 'tqe.integrity', id: 'v6832.a.no_pass_record_for_fail_crash_flaky', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs recordExecution' }, () => {
  const t = index().tests;
  assert.ok(t['tests/x/pass.ts'].lastPass, 'clean pass recorded');
  const identity=t['tests/x/pass.ts'].lastPass.identity;
  assert.match(identity.sourceCommit,/^[a-f0-9]{40}$/);assert.match(identity.workingTreeHash,/^[a-f0-9]{64}$/);
  assert.equal(identity.testPath,'tests/x/pass.ts');assert.match(identity.testSha256,/^[a-f0-9]{64}$/);assert.ok(identity.runId);
  for (const f of ['fail.ts', 'crash.ts', 'flaky.ts']) assert.equal(t[`tests/x/${f}`].lastPass, undefined, `${f} has no reusable pass`);
  assert.equal(t['tests/x/crash.ts'].lastOutcome.signal, 'SIGKILL');
  assert.equal(t['tests/x/style-reader.ts'].scope, 'tree', 'fs readers are whole-tree scoped');
  assert.equal(t['tests/x/pass.ts'].scope, 'bundle');
});

const second = run(['--suite', 'x', '--reuse-passes']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.unchanged_tree_reuses_only_clean_passes', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs reuseDecision' }, () => {
  for (const f of ['pass.ts', 'broker-user.ts']) assert.equal(second.by(`x/${f}`)?.status, 'REUSED', `${f} reused on an identical tree`);
  for (const f of ['style-reader.ts', 'fixture-reader.ts']) assert.equal(second.by(`x/${f}`)?.status, 'PASS', `${f} executes because runtime reads are not independently validated`);
  assert.equal(second.by('x/fail.ts')?.status, 'FAILED', 'failures always re-execute');
  assert.equal(second.by('x/crash.ts')?.status, 'UNKNOWN', 'a crash is never reused');
  assert.equal(second.by('x/flaky.ts')?.status, 'PASS', 'a known-nondeterministic file executes even after passing');
  assert.match(second.out, /REUSED 2/);
});

writeFileSync(join(root, 'src/broker.ts'), 'export const rate = 2;\n');
const afterBroker = run(['--suite', 'x', '--reuse-passes']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.dirty_edit_invalidates_dependents', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs compileKey/passFingerprint (dirty tree fingerprinted by content)' }, () => {
  assert.equal(afterBroker.by('x/broker-user.ts')?.status, 'PASS', 'importer of the edited file re-executed');
  assert.match(JSON.stringify(afterBroker.by('x/broker-user.ts')), /fingerprint changed/, 'the reuse rejection names its reason');
  assert.equal(afterBroker.by('x/pass.ts')?.status, 'REUSED', 'an unrelated bundle-scoped test keeps its fingerprint');
  assert.equal(afterBroker.by('x/style-reader.ts')?.status, 'PASS', 'tree-scoped tests re-execute on any tree change');
});

const impactBroker = run(['--suite', 'x', '--impacted']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.impacted_selects_importers_skips_unclaimed', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs selectImpacted + changedFiles' }, () => {
  assert.equal(impactBroker.by('x/broker-user.ts')?.status, 'PASS');
  assert.equal(impactBroker.by('x/pass.ts')?.status, 'SKIPPED');
  assert.equal(impactBroker.by('x/style-reader.ts')?.status, 'PASS', 'unvalidated runtime readers fail closed on changed input');
  assert.match(impactBroker.out, /SKIPPED \(not claimed\)/);
  assert.doesNotMatch(impactBroker.out, /all \d+ files in \d+ suites passed/, 'a selective run never prints the full-pass line');
});

sh('git', ['checkout', '-q', '--', 'src/broker.ts']);
writeFileSync(join(root, 'src/unrelated.css'), '.a { color: blue; }\n');
const impactCss = run(['--suite', 'x', '--impacted']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.css_edit_does_not_overselect', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs selectImpacted (literal path tokens)' }, () => {
  assert.equal(impactCss.by('x/style-reader.ts')?.status, 'PASS', 'the test that reads the stylesheet runs');
  for (const f of ['broker-user.ts', 'pass.ts']) assert.equal(impactCss.by(`x/${f}`)?.status, 'PASS', `${f} runs when changed CSS is outside the recorded module graph`);
  assert.equal(impactCss.by('x/fixture-reader.ts')?.status, 'PASS', 'unknown runtime readers are selected conservatively');
});

sh('git', ['checkout', '-q', '--', 'src/unrelated.css']);
writeFileSync(join(root, 'tests/x/fixtures/data.json'), '{"v":2}');
const impactFixture = run(['--suite', 'x', '--impacted']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.fixture_edit_reruns_reader', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs selectImpacted' }, () => {
  assert.equal(impactFixture.by('x/fixture-reader.ts')?.status, 'PASS');
  assert.equal(impactFixture.by('x/pass.ts')?.status, 'PASS', 'an unrecorded fixture cannot establish safe narrowing');
});
sh('git', ['checkout', '-q', '--', 'tests/x/fixtures/data.json']);

const envRun = run(['--suite', 'x', '--reuse-passes', 'pass'], { LOCAI_SCRATCH_FLAG: '1' });
proves({ claim: 'tqe.integrity', id: 'v6832.a.env_and_positional', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs environmentKey; run-suites.mjs positional parsing' }, () => {
  assert.deepEqual(envRun.rows.map(r => r.file), ['tests/x/pass.ts'], 'a positional filter after a boolean flag still filters');
  assert.equal(envRun.by('x/pass.ts')?.status, 'PASS', 'a changed LOCAI_* flag invalidates the fingerprint');
});

const hang = run(['--suite', 'y', '--timeout', '2']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.timeout_is_unknown', evidence: 'production-behavior', sourceRef: 'scripts/run-bundled-test.mjs spawnSync timeout' }, () => {
  assert.equal(hang.by('y/hang.ts')?.status, 'UNKNOWN');
  assert.equal(hang.by('y/hang.ts')?.timedOut, true);
  assert.equal(index().tests['tests/y/hang.ts'].lastPass, undefined);
  assert.equal(hang.code, 1);
});

const zrun = run(['--suite', 'z', '--full', '--no-cache']);
proves({ claim: 'tqe.integrity', id: 'v6832r.runner_continues_and_classifies', evidence: 'production-behavior', sourceRef: 'scripts/run-suites.mjs classifyFailure + environmentProbe' }, () => {
  assert.equal(zrun.by('z/a-eperm.ts')?.status, 'FAILED', 'a launch denial stays a FAIL, never a pass');
  assert.equal((zrun.by('z/a-eperm.ts') as { failureClass?: string })?.failureClass, 'process-launch-denied');
  assert.equal((zrun.by('z/a-eperm.ts') as { environmentSuspect?: boolean })?.environmentSuspect, true);
  assert.equal(zrun.by('z/b-after.ts')?.status, 'PASS', 'an isolated failure does not stop the independent grid');
  assert.equal(zrun.summary.environment.nestedNode, 'ok', 'preflight records nested Node launch capability');
  assert.equal(zrun.summary.stopReason, null);
});
const wrun = run(['--suite', 'w', '--full', '--no-cache']);
proves({ claim: 'tqe.integrity', id: 'v6832r.safety_stop_records_not_run', evidence: 'production-behavior', sourceRef: 'scripts/run-suites.mjs safetyStop (consecutive signal kills)' }, () => {
  for (const n of ['a', 'b', 'c']) assert.equal(wrun.by(`w/${n}-crash.ts`)?.status, 'UNKNOWN');
  assert.equal(wrun.by('w/d-later.ts')?.status, 'NOT_RUN', 'after an environment-instability stop the rest is NOT RUN, never a pass');
  assert.match(String(wrun.by('w/d-later.ts')?.reason), /3 consecutive test processes were killed by signals/);
  assert.match(wrun.summary.stopReason, /environment unstable/);
  assert.equal(wrun.summary.counts.NOT_RUN, 1); assert.equal(wrun.code, 1);
  assert.match(wrun.out, /STOPPED EARLY/);
});

const legacy = sh(process.execPath, ['scripts/run-suites.mjs', '--suite', 'x', 'pass']);
proves({ claim: 'tqe.integrity', id: 'v6832.a.legacy_cli_unchanged', evidence: 'production-behavior', sourceRef: 'scripts/run-suites.mjs legacy path; package.json test script' }, () => {
  assert.equal(legacy.status, 0);
  assert.match(legacy.stdout, /Bench suites: all 1 files in 1 suites passed\./);
  assert.doesNotMatch(legacy.stdout, /EXECUTED|REUSED|SKIPPED/);
  const pkg = JSON.parse(readFileSync(join(REPO, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, 'node scripts/run-suites.mjs --release current', 'npm test stays the full release run, never impact-only');
  assert.equal(PERMANENT_SUITES.length, 17);
});

// ── the real repository graph ────────────────────────────────────────────────
const realDir = mkdtempSync(join(tmpdir(), 'locai-tqe-real-'));
const real = spawnSync(process.execPath, ['scripts/run-suites.mjs', '--analyze', '--no-cache', '--report-dir', realDir, '--suite', 'provider-wire', 'canonical-cost-authority', 'hub-spend-authority'], { cwd: REPO, encoding: 'utf8' });
proves({ claim: 'tqe.integrity', id: 'v6832.a.real_finance_authority_selects_critical', evidence: 'production-behavior', sourceRef: 'scripts/test-impact.mjs analyzeMetafile + CRITICAL_TRIGGERS on the real dependency graph' }, () => {
  assert.equal(real.status, 0, real.stderr);
  const rows: Array<{ file: string; dependencies: { inputs: string[]; scope: string; literalTokens: string[]; repoWalk: boolean } }> = JSON.parse(readFileSync(join(realDir, 'timing.json'), 'utf8'));
  assert.equal(rows.length, 2);
  const idx = { version: RUNNER_VERSION, tests: Object.fromEntries(rows.map(r => [r.file, r.dependencies])) };
  const files = rows.map(r => r.file);
  for (const r of rows) assert.ok(r.dependencies.inputs.includes('src/utils/inferenceBroker.ts'), `${r.file} statically reaches the broker`);
  assert.equal(selectImpacted({ files, changed: ['src/utils/inferenceBroker.ts'], index: idx }).size, 2, 'a broker edit selects both');
  assert.equal(selectImpacted({ files, changed: ['src/styles/57-v6831.css'], index: idx }).size, 2, 'unrecorded resolution/runtime inputs fail closed');
  assert.equal(selectImpacted({ files: ['tests/provider-wire/unrecorded.ts'], changed: ['src/styles/57-v6831.css'], index: idx }).size, 1, 'no dependency record → run (never a false narrow pass)');
  assert.equal(selectImpacted({ files, changed: null, index: idx }).size, 2, 'unresolvable ref → run everything');
  assert.equal(selectImpacted({ files, changed: ['tests/support/setup.ts'], index: idx }).size, 2, 'global bootstrap is a broad trigger');
  const lone = { version: RUNNER_VERSION, tests: { 'tests/hub-execution/lone.tsx': { inputs: ['src/x.ts'], scope: 'bundle' }, 'tests/mounted-ui/lone.tsx': { inputs: ['src/x.ts'], scope: 'bundle' } } };
  const crit = selectImpacted({ files: Object.keys(lone.tests), changed: ['src/utils/durableBudget.ts'], index: lone });
  assert.match(crit.get('tests/hub-execution/lone.tsx') ?? '', /critical authority/, 'a finance-authority edit runs the critical suites even without a static import');
  assert.equal(crit.has('tests/mounted-ui/lone.tsx'), true, 'a path outside the recorded graph cannot safely narrow any suite');
});

proves({ claim: 'tqe.integrity', id: 'v6832.a.hx502_never_reused', evidence: 'production-behavior', sourceRef: 'src/utils/bench/suites.ts KNOWN_NONDETERMINISTIC → test-impact.mjs reuseDecision' }, () => {
  const f = 'tests/hub-execution/502-complete-job.tsx';
  assert.ok(KNOWN_NONDETERMINISTIC.some(k => k.file === f && /HX-502/.test(k.issue)));
  const fake = { version: RUNNER_VERSION, tests: { [f]: { inputs: ['src/utils/hub.ts'], scope: 'bundle', lastPass: { fingerprint: 'x', at: 'now' } } } };
  const d = reuseDecision(fake, f, { env: environmentKey(), knownNondeterministic: KNOWN_NONDETERMINISTIC.map(k => k.file), optionsKey: 'v1' });
  assert.equal(d.reuse, false);
  assert.match(d.reason, /never reused/);
  assert.deepEqual([...literalPathTokens("readFileSync(`src/styles/${x}.css`); join('../fixtures/a.json')")].sort(), ['fixtures/a.json', 'src/styles']);
});

finishEvidenceSuite('v6.8.3.2 Gate A — qualification efficiency: impact, reuse and honesty');
