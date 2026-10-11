// v6.6.6.8 TB-04 — a REAL primary plan + corrective addendum form ONE release
// contract: both hashed, ordered, never text-merged, override provenance kept —
// proven with the production claim parser AND the production bench-run CLI.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync, mkdtempSync, writeFileSync, readdirSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parseBuildPlanClaims } from '../../src/utils/bench/planClaims';
import { composeBuildContract, contractReportLines } from '../../src/utils/bench/buildContract';
import { benchReadiness } from '../../src/pages/TestBench';
import { proves, finishEvidenceSuite } from '../support/evidence';

const PRIMARY = 'tests/bench-integrity/fixtures/contract/primary-plan.md';
const ADDENDUM = 'tests/bench-integrity/fixtures/contract/corrective-addendum-1.md';
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

proves({ claim: 'bench.build_contract', id: 'v6668.tb.compose_primary_addendum', evidence: 'production-behavior', sourceRef: 'bench/buildContract.composeBuildContract ← planClaims.parseBuildPlanClaims' }, () => {
  const c = composeBuildContract([
    { doc: { role: 'primary', order: 0, name: 'primary-plan.md', sha256: sha(PRIMARY) }, manifest: parseBuildPlanClaims(readFileSync(PRIMARY, 'utf8')) },
    { doc: { role: 'addendum', order: 1, name: 'corrective-addendum-1.md', sha256: sha(ADDENDUM) }, manifest: parseBuildPlanClaims(readFileSync(ADDENDUM, 'utf8')) },
  ]);
  assert.deepEqual(c.manifest.claims.map(x => x.id).sort(), ['fixture.nav.header_row', 'fixture.pricing.alias', 'fixture.reissue.new_claim'], 'effective contract = primary + addendum');
  assert.deepEqual(c.manifest.claims.find(x => x.id === 'fixture.pricing.alias')!.evidence, ['production-mount'], 'the LATER document wins for an overridden claim');
  assert.deepEqual(c.overrides, [{ claimId: 'fixture.pricing.alias', overriddenBy: { name: 'corrective-addendum-1.md', order: 1 }, overrides: { name: 'primary-plan.md', order: 0 } }]);
  assert.deepEqual(c.claimSources['fixture.nav.header_row'], { name: 'primary-plan.md', order: 0 });
  assert.deepEqual(c.claimSources['fixture.reissue.new_claim'], { name: 'corrective-addendum-1.md', order: 1 });
  assert.equal(c.contractId, `0:${sha(PRIMARY)}+1:${sha(ADDENDUM)}`, 'identity = ordered hashes, not merged text');
  assert.throws(() => composeBuildContract([{ doc: { role: 'addendum', order: 0, name: 'x', sha256: 'y' }, manifest: parseBuildPlanClaims(readFileSync(ADDENDUM, 'utf8')) }]), /exactly one primary/);
  assert.match(contractReportLines(c).join('\n'), /Primary plan: primary-plan\.md[\s\S]*Corrective addendum 1: corrective-addendum-1\.md[\s\S]*fixture\.pricing\.alias: corrective-addendum-1\.md \(#1\) overrides primary-plan\.md \(#0\)/);
});

proves({ claim: 'bench.build_contract', id: 'v6668.tb.cli_report_preserves_contract', evidence: 'artifact', sourceRef: 'scripts/bench-run.mjs --plan --addendum → docs/qualification/runs/<runId>.{json,md}' }, () => {
  const scratch = mkdtempSync(join(tmpdir(), 'locai-contract-'));
  writeFileSync(join(scratch, 'package.json'), JSON.stringify({ name: 'contract-fixture', version: '9.9.9.9' }));
  copyFileSync(PRIMARY, join(scratch, 'primary-plan.md'));
  copyFileSync(ADDENDUM, join(scratch, 'corrective-addendum-1.md'));
  // Zero lanes selected: nothing executes ($0, fast); the contract, report and gate still run for real.
  const r = spawnSync(process.execPath, [resolve('scripts/bench-run.mjs'), '--plan', 'primary-plan.md', '--addendum', 'corrective-addendum-1.md', '--profile', 'targeted', '--lanes', 'none', '--candidate', '.'], { cwd: scratch, encoding: 'utf8', timeout: 120_000 });
  assert.match(r.stdout, /contract\s+primary \+ 1 addendum · 1 override\(s\) · 3 effective claims/, `the CLI composed the contract:\n${r.stdout}\n${r.stderr}`);
  const runs = readdirSync(join(scratch, 'docs/qualification/runs'));
  const json = JSON.parse(readFileSync(join(scratch, 'docs/qualification/runs', runs.find(f => f.endsWith('.json'))!), 'utf8'));
  assert.deepEqual(json.buildContract.docs.map((d: { order: number; sha256: string }) => [d.order, d.sha256]), [[0, sha(PRIMARY)], [1, sha(ADDENDUM)]], 'BOTH hashes, in order, in the run record');
  assert.equal(json.buildContract.overrides[0].claimId, 'fixture.pricing.alias');
  assert.equal(json.buildContract.claimSources['fixture.reissue.new_claim'].order, 1, 'claim source survives report generation');
  assert.ok(json.inputs.some((i: { role: string; order?: number; sha256: string }) => i.role === 'build-plan-addendum' && i.order === 1 && i.sha256 === sha(ADDENDUM)), 'the addendum is a first-class hashed input');
  const md = readFileSync(join(scratch, 'docs/qualification/runs', runs.find(f => f.endsWith('.md'))!), 'utf8');
  assert.doesNotMatch(r.stdout + r.stderr, /yaml-fenced blocks/, 'the documents were never text-merged');
  assert.doesNotMatch(r.stdout + r.stderr, /composeBuildContract is not a function|could not be parsed/, 'the CLI bundle carries the composer (v6.6.6.8 defect caught by this test)');
  assert.doesNotMatch(r.stdout, /frozen plan text was not available/, 'every contract document was recounted on its own text');
  assert.match(r.stdout, /fixture\.reissue\.new_claim/, 'the ADDENDUM-only claim is graded as part of the release contract');
  assert.doesNotMatch(r.stdout, /\[1\/\d+\]/, 'nothing executed ($0)');
  assert.match(md, /## Build contract[\s\S]*Corrective addendum 1: corrective-addendum-1\.md · SHA [0-9a-f]{64}[\s\S]*### Overrides[\s\S]*fixture\.pricing\.alias/, 'the human report shows documents and overrides');
});

proves({ claim: 'bench.readiness', id: 'v6668.tb.disabled_run_explains', evidence: 'production-behavior', sourceRef: 'pages/TestBench.benchReadiness' }, () => {
  const base = { baseline: true, contract: true, candidate: true, caseCount: 10, launcher: true, busy: false };
  assert.deepEqual(benchReadiness(base).ready, true);
  const noContract = benchReadiness({ ...base, contract: false });
  assert.equal(noContract.ready, false); assert.equal(noContract.blocker, 'Cannot run Full Release: add the Build contract.');
  assert.deepEqual(noContract.items.map(i => `${i.label}:${i.ok}`), ['Baseline:true', 'Build contract:false', 'Candidate:true']);
  assert.equal(benchReadiness({ ...base, baseline: false, candidate: false }).blocker, 'Cannot run Full Release: add the Baseline, Candidate.');
  assert.match(benchReadiness({ ...base, launcher: false }).blocker!, /launcher is not connected/);
  assert.match(benchReadiness({ ...base, caseCount: 0 }).blocker!, /no lane with cases/);
});

finishEvidenceSuite('v6.6.6.8 TB-01/04 — build contract (primary + addendum) + Run readiness');
