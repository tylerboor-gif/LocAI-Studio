// v6.6.6.6 Gate B (owner amendment) — Full Release must ACTUALLY EXECUTE every
// suite its release manifest names, and an empty permanent suite must stay
// UNQUALIFIED. Executed through the production `runLanes` → `runBenchCommand`
// path against a scratch tree whose suite runner records each invocation.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runLanes } from '../../src/utils/bench/lanes';
import { casesForLanes, manifestFromRun, evaluateReleaseGate, CURRENT_BENCH_RELEASE } from '../../src/utils/bench/report';
import { BENCH_PROFILES } from '../../src/utils/bench/profiles';
import { PERMANENT_SUITES, releaseManifest, EMPTY_SUITE_UNQUALIFIED, releaseManifestProblems } from '../../src/utils/bench/suites';
import { proves, finishEvidenceSuite } from '../support/evidence';

const manifest = releaseManifest(CURRENT_BENCH_RELEASE)!;
const lanes = BENCH_PROFILES.find(p => p.id === 'full-release')!.lanes;
const EMPTY = 'work-queue';

function scratchTree(emptySuite?: string) {
  const root = mkdtempSync(join(tmpdir(), 'locai-fr-'));
  const log = join(root, 'invocations.log');
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'fr', version: CURRENT_BENCH_RELEASE, scripts: { typecheck: 'node -e 0', build: 'node -e 0' } }));
  writeFileSync(join(root, 'scripts/check-version.mjs'), 'process.exit(0);\n');
  // The recorder stands in for the suite runner: it logs WHICH suite it was asked to run.
  writeFileSync(join(root, 'scripts/run-suites.mjs'),
    `import { appendFileSync } from 'node:fs';\nconst i = process.argv.indexOf('--suite');\nappendFileSync(${JSON.stringify(log)}, process.argv[i + 1] + '\\n');\n`);
  for (const s of PERMANENT_SUITES) {
    mkdirSync(join(root, 'tests', s.dir), { recursive: true });
    if (s.id !== emptySuite) writeFileSync(join(root, 'tests', s.dir, 'probe.ts'), 'export {};\n');
  }
  return { root, log };
}
const input = { baselineVersion: 'b', candidateVersion: 'c', profile: 'full-release' };

proves({ claim: 'bench.release_manifest', id: 'v6666.b.full_release_executes_every_suite', evidence: 'production-behavior', sourceRef: 'src/utils/bench/lanes.ts runLanes → runner.ts runBenchCommand (full-release)' }, () => {
  const { root, log } = scratchTree();
  const run = runLanes(input, lanes, { cwd: root });
  const executed = readFileSync(log, 'utf8').trim().split('\n').sort();
  assert.deepEqual(executed, [...manifest.releaseBlocking].sort(), 'every release-blocking suite was spawned exactly once, and nothing else');
  for (const id of manifest.releaseBlocking) assert.equal(run.results.find(r => r.caseId === `suite:${id}`)?.verdict, 'PROVEN', `${id} ran and settled`);
  for (const core of ['version', 'typecheck', 'build']) assert.equal(run.results.find(r => r.caseId === core)?.verdict, 'PROVEN');
  assert.equal(run.results.length, casesForLanes(lanes, 'full-release').length);
});

proves({ claim: 'bench.permanent_suites', id: 'v6666.b.empty_suite_unqualified', evidence: 'production-behavior', sourceRef: 'src/utils/bench/lanes.ts runLanes empty-suite rule + report.ts evaluateReleaseGate' }, () => {
  const { root, log } = scratchTree(EMPTY);
  const run = runLanes(input, lanes, { cwd: root });
  const empty = run.results.find(r => r.caseId === `suite:${EMPTY}`)!;
  assert.equal(empty.verdict, 'UNPROVEN', 'an empty suite never passes');
  assert.equal(empty.blocker, EMPTY_SUITE_UNQUALIFIED);
  assert.ok(!readFileSync(log, 'utf8').split('\n').includes(EMPTY), 'nothing was spawned for the empty suite');
  const m = manifestFromRun(run, { version: CURRENT_BENCH_RELEASE, inputs: [] });
  assert.ok(evaluateReleaseGate(m).reasons.some(r => /UNPROVEN/.test(r)), 'the release gate refuses an unqualified suite');
});

proves({ claim: 'bench.permanent_suites', id: 'v6666.b.guard_scoped_to_executable', evidence: 'production-behavior', sourceRef: 'src/utils/bench/suites.ts isExecutableTestPath / releaseManifestProblems' }, () => {
  const files = ['tests/pricing/a.ts', 'tests/bench-integrity/fixtures/v6664/x.ts', 'docs/archive/tests/v6664/gate-a.ts', 'tests/support/v6664.ts'];
  assert.deepEqual(releaseManifestProblems({ version: 'x', releaseBlocking: [], newRegressions: [] }, files), [], 'archive, fixtures and support are not executable locations');
  assert.match(releaseManifestProblems({ version: 'x', releaseBlocking: [], newRegressions: [] }, [...files, 'tests/v6667/gate.ts']).join(), /version-named pile/);
  /* v6.8.7.3 D10: the retired runners left the tree for the archive branch (archive/evidence-pre-v6873); they stay out of scripts/. */
  assert.ok(!existsSync('scripts/run-v6665-tests.mjs'), 'the retired runners are not executable from scripts/');
});

finishEvidenceSuite('v6.6.6.6 Gate B — Full Release execution + unqualified empty suites');
