// v6.6.6.4 Gate L — Test Bench evidence integrity. The harness and the grader,
// exercised through their real entry points. $0 — no provider, no network.
import { strict as assert } from 'node:assert';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { decodeAssertions, earnedKind, encodeAssertion } from '../../src/utils/bench/assertions';
import {qualificationClaimLabel,renderQualificationMarkdown} from '../../src/utils/bench/report';
import { gradePlan } from '../../src/utils/bench/planGrading';
import type { PlanClaimManifest } from '../../src/utils/bench/planClaims';
import { proves, finishEvidenceSuite } from '../support/evidence';

const manifest: PlanClaimManifest = {
  release: 'test', schema: 'locai-build-claims-v1', parserVersion: 'x',
  claims: [{ id: 'demo.behavior', required: true, evidence: ['production-behavior'], line: 1 }],
};
const receipt = { path: 'p.md', label: 'p', bytes: 1, sha256: 'a'.repeat(64), release: 'test', schema: 'locai-build-claims-v1', parserVersion: 'x', claimManifestSha256: 'b'.repeat(64), claims: [], createdAt: 1 };
const grade = (assertions: Parameters<typeof gradePlan>[0]['assertions']) => gradePlan({
  planReceipt: receipt as never, manifest, assertions, ranCaseIds: ['c'], inputs: [
    { role: 'baseline', label: 'b', sha256: 'c'.repeat(64) }, { role: 'candidate', label: 'c', sha256: 'd'.repeat(64) }, { role: 'build-plan', label: 'p', sha256: 'a'.repeat(64) },
  ] as never,
});

proves({ claim: ['bench.evidence_kind_earned','qualification.no_proxy_pass'], id: 'v6664.l.grader_refuses_static', evidence: 'production-behavior', sourceRef: 'src/utils/bench/planGrading.ts gradePlan' }, () => {
  // A packet that SAYS production-behavior but was produced by static inspection.
  const { assertions, problems } = decodeAssertions(encodeAssertion({ id: 'x', claimId: 'demo.behavior', passed: true, evidenceKind: 'production-behavior', mechanism: 'static' }));
  assert.equal(assertions[0].evidenceKind, 'source-static', 'decode re-labels by mechanism');
  assert.ok(problems.some(p => /recorded as `source-static`/.test(p)));
  const g = grade(assertions.map(a => ({ ...a, caseId: 'c' })));
  const claim = g.coverage.claims.find(c => c.id === 'demo.behavior')!;
  assert.equal(claim.verdict, 'UNPROVEN');
  assert.ok(claim.reasons.some(r => /Static inspection and helper calls cannot satisfy production-behavior/.test(r)), claim.reasons.join(' | '));
  assert.notEqual(g.level, 'release', 'release promotion refused on static-only evidence');
});

proves({ claim: 'bench.evidence_kind_earned', id: 'v6664.l.grader_accepts_behavior', evidence: 'production-behavior', sourceRef: 'src/utils/bench/planGrading.ts gradePlan' }, () => {
  const g = grade([{ id: 'y', claimId: 'demo.behavior', passed: true, evidenceKind: 'production-behavior', mechanism: 'scheduler', caseId: 'c' }]);
  assert.equal(g.coverage.claims[0].verdict, 'PROVEN');
});

proves({ claim: 'bench.evidence_kind_earned', id: 'v6664.l.helper_capped', evidence: 'production-behavior', sourceRef: 'src/utils/bench/assertions.ts earnedKind' }, () => {
  assert.equal(earnedKind('production-mount', 'helper'), 'helper-unit');
  assert.equal(earnedKind('production-mount', 'component'), 'production-mount');
  assert.equal(earnedKind('artifact', 'static'), 'source-static');
});

proves({claim:undefined as never,id:'reissue.visual_reporting_honest',evidence:'artifact',mechanism:'artifact',sourceRef:'Production qualification report separates deterministic result from subjective owner acceptance'},()=>{
 const id='accounts.provider_chassis.visual_parity';assert.equal(qualificationClaimLabel(id,'PROVEN'),'PASS (deterministic) · PENDING (owner visual)');assert.equal(qualificationClaimLabel(id,'CONTRADICTED'),'CONTRADICTED');assert.equal(qualificationClaimLabel('hub.budget.single_durable_authority','PROVEN'),'PROVEN');
 /* v6.8.7.3 D10: a trimmed copy (1 plan claim, 2 claims) of the old v6.7.9.1 manifest; only its shape is needed. */
 const m=JSON.parse(readFileSync('tests/support/fixtures/qualification/manifest-v6791-trimmed.json','utf8'));m.planCoverage.claims=[{...m.planCoverage.claims[0],id,required:true,verdict:'PROVEN',requiredEvidence:['production-mount'],emittedEvidence:['production-mount']}];const md=renderQualificationMarkdown(m);assert.match(md,/PASS \(deterministic\) · PENDING \(owner visual\)/);assert.doesNotMatch(md,/\| `accounts.provider_chassis.visual_parity` \| yes \| `PROVEN`/);
});

// The harness itself: run a child suite whose "behaviour" check greps source, and
// read back the packet it actually emitted.
proves({ claim: 'bench.evidence_kind_earned', id: 'v6664.l.harness_downgrades_grep', evidence: 'production-behavior', sourceRef: 'tests/support/evidence.ts proves' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'locai-l-'));
  const evidence = join(dir, 'e.jsonl');
  writeFileSync(evidence, '');
  const run = spawnSync(process.execPath, ['-e', `
    import('./scripts/run-bundled-test.mjs').then(m => m.runBundledTest('tests/bench-integrity/fixtures/grep-as-behavior.ts', 'l-fixture')).then(c => process.exit(c));
  `], { env: { ...process.env, LOCAI_EVIDENCE_FILE: evidence }, stdio: 'pipe' });
  assert.equal(run.status, 0, String(run.stderr));
  const packets = decodeAssertions(readFileSync(evidence, 'utf8')).assertions;
  const grep = packets.find(p => p.id === 'fixture.grep')!;
  const real = packets.find(p => p.id === 'fixture.real')!;
  assert.equal(grep.evidenceKind, 'source-static', 'grep check downgraded');
  assert.equal(grep.requestedKind, 'production-behavior');
  assert.equal(real.evidenceKind, 'production-behavior', 'a real call keeps its kind');
});

finishEvidenceSuite('v6.6.6.4 Gate L — evidence integrity');
