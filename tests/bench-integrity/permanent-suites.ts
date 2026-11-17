// v6.6.6.6 Gate B — the Bench is a stable engine + permanent suites + a small
// release manifest. These checks run the real registry against the real tree.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, statSync } from 'node:fs';
import { proves, finishEvidenceSuite } from '../support/evidence';
import { PERMANENT_SUITES, RELEASE_MANIFESTS, releaseManifest, releaseManifestProblems, suiteForTestPath } from '../../src/utils/bench/suites';
import { BENCH_CASES, casesForLanes, CURRENT_BENCH_RELEASE, compareReleaseVersions } from '../../src/utils/bench/report';
import { BENCH_PROFILES } from '../../src/utils/bench/profiles';

const testDirs = readdirSync('tests').filter(d => d !== 'support' && statSync(`tests/${d}`).isDirectory());
const testFiles = testDirs.flatMap(d => readdirSync(`tests/${d}`).filter(f => /\.tsx?$/.test(f)).map(f => `tests/${d}/${f}`));

proves({ claim: 'bench.permanent_suites', id: 'v6666.b.no_version_piles', evidence: 'production-behavior', sourceRef: 'src/utils/bench/suites.ts releaseManifestProblems' }, () => {
  for (const d of testDirs) assert.ok(PERMANENT_SUITES.some(s => s.dir === d), `tests/${d} is not a permanent suite folder`);
  for (const f of testFiles) assert.ok(suiteForTestPath(f), `${f} belongs to no permanent suite`);
  // The guard itself: a version pile is rejected loudly.
  assert.match(releaseManifestProblems(RELEASE_MANIFESTS[0], [...testFiles, 'tests/v6667/x.ts']).join('\n'), /version-named pile/);
});

proves({ claim: 'bench.release_manifest', id: 'v6666.b.manifest_valid', evidence: 'production-behavior', sourceRef: 'src/utils/bench/suites.ts RELEASE_MANIFESTS' }, () => {
  const m = releaseManifest('6.6.6.6')!;
  assert.ok(m, 'v6.6.6.6 manifest exists');
  assert.deepEqual(releaseManifestProblems(m, testFiles), []);
  /* v6.6.6.8 — the current release is the NEWEST manifest (never hard-coded here). v6.8.7.5 Gate 0 (F11): newest by
     version, not the list's last entry; the list is not kept in order. */
  for (const other of RELEASE_MANIFESTS) assert.ok(compareReleaseVersions(CURRENT_BENCH_RELEASE, other.version) >= 0, `${CURRENT_BENCH_RELEASE} is at least ${other.version}`);
  assert.ok(compareReleaseVersions('6.8.10', '6.8.9') > 0 && compareReleaseVersions('6.8.7', '6.8.6.6') > 0 && compareReleaseVersions('6.8.7', '6.8.7') === 0);
  for (const m of RELEASE_MANIFESTS) assert.deepEqual(releaseManifestProblems(m, testFiles), [], `manifest ${m.version} is valid`);
  // A manifest names only NEW regressions; retained contracts come from suites.
  assert.ok(m.newRegressions.every(r => !/v666\d/.test(r)));
  assert.match(releaseManifestProblems({ version: 'x', releaseBlocking: ['nope' as never], newRegressions: ['tests/pricing/missing.ts'] }, testFiles).join('\n'), /not a permanent suite[\s\S]*does not exist/);
});

proves({ claim: 'bench.permanent_suites', id: 'v6666.b.cases_derived', evidence: 'production-behavior', sourceRef: 'src/utils/bench/report.ts BENCH_CASES ← PERMANENT_SUITES' }, () => {
  for (const s of PERMANENT_SUITES) {
    const c = BENCH_CASES.find(x => x.id === `suite:${s.id}`);
    assert.ok(c, `suite ${s.id} has a Bench case`);
    assert.deepEqual(c!.command, ['node', 'scripts/run-suites.mjs', '--suite', s.id]);
  }
  assert.ok(!BENCH_CASES.some(c => /^v666/.test(c.id)), 'no version-named Bench cases');
});

proves({ claim: 'bench.release_manifest', id: 'v6666.b.full_release_runs_blocking', evidence: 'production-behavior', sourceRef: 'src/utils/bench/report.ts casesForLanes full-release' }, () => {
  const lanes = BENCH_PROFILES.find(p => p.id === 'full-release')!.lanes;
  const ids = casesForLanes(lanes, 'full-release').map(c => c.id);
  // v6.6.6.5 defect: this list was ['version','typecheck','build'] only.
  for (const id of releaseManifest(CURRENT_BENCH_RELEASE)!.releaseBlocking) assert.ok(ids.includes(`suite:${id}`), `Full Release runs ${id}`);
  for (const core of ['version', 'typecheck', 'build']) assert.ok(ids.includes(core));
});

proves({ claim: 'bench.permanent_suites', id: 'v6666.b.former_presets_owned', evidence: 'production-behavior', sourceRef: 'src/utils/bench/suites.ts replacesHubPreset' }, () => {
  const owned = PERMANENT_SUITES.map(s => s.replacesHubPreset).filter(Boolean).sort();
  assert.deepEqual(owned, ['Button Honesty', 'Parity Audit', 'Path Check']);
});

finishEvidenceSuite('v6.6.6.6 Gate B — permanent Bench suites + release manifest');
