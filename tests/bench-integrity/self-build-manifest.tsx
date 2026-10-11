// v6.6.6.9 WS-F — Self-Build consumes the owner-readable Markdown contract AND a
// derived, canonical structured manifest; drift between them is never green.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseBuildPlanClaims } from '../../src/utils/bench/planClaims';
import { buildSelfBuildManifest, manifestDrift, SELF_BUILD_MANIFEST_SCHEMA } from '../../src/utils/bench/buildManifest';
import { ensureJobsLoaded, setJobs, getJobs, newJob, recordBuildFromPlanQualification } from '../../src/utils/hub';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { SelfBuildFreeze } from '../../src/components/SelfBuildFreeze';

const P = 'tests/bench-integrity/fixtures/contract/primary-plan.md', A = 'tests/bench-integrity/fixtures/contract/corrective-addendum-1.md';
const md = (p: string) => readFileSync(p, 'utf8');
const sha = (t: string) => createHash('sha256').update(t).digest('hex');
const primaryMd = md(P) + '\nImplementation lives in `src/utils/hub.ts` and `src/components/HubWorkspace.tsx`.\n';
const parts = [
  { doc: { role: 'primary' as const, order: 0, name: 'primary-plan.md', sha256: sha(primaryMd) }, markdown: primaryMd, manifest: parseBuildPlanClaims(primaryMd) },
  { doc: { role: 'addendum' as const, order: 1, name: 'corrective-addendum-1.md', sha256: sha(md(A)) }, markdown: md(A), manifest: parseBuildPlanClaims(md(A)) },
];

proves({ claim: 'selfbuild.manifest', id: 'v6669.f.manifest_from_markdown', evidence: 'production-behavior', sourceRef: 'bench/buildManifest.buildSelfBuildManifest (primary + addenda)' }, () => {
  const m = buildSelfBuildManifest(parts);
  assert.equal(m.schema, SELF_BUILD_MANIFEST_SCHEMA); assert.equal(m.release, '9.9.9.9');
  assert.deepEqual(m.contract.docs.map(d => [d.role, d.order, d.sha256]), [['primary', 0, sha(primaryMd)], ['addendum', 1, sha(md(A))]], 'execution identity = the ordered, hashed Markdown documents');
  assert.deepEqual(m.claims.map(c => c.id).sort(), ['fixture.nav.header_row', 'fixture.pricing.alias', 'fixture.reissue.new_claim']);
  assert.equal(m.overrides[0].claimId, 'fixture.pricing.alias', 'overrides survive into the manifest');
  assert.deepEqual(m.acceptance.sort(), ['fixture.nav.header_row', 'fixture.pricing.alias', 'fixture.reissue.new_claim']);
  assert.deepEqual(m.fileExpectations, ['src/components/HubWorkspace.tsx', 'src/utils/hub.ts'], 'file expectations extracted from the reviewed Markdown');
  assert.deepEqual(m.verification, { profile: 'full-release', releaseManifest: '9.9.9.9', requiresBaseline: true });
  assert.deepEqual(m.package, { name: 'LocAI-studio_v9.9.9.9.zip', fingerprintRequired: true });
  assert.throws(() => buildSelfBuildManifest([{ ...parts[0], markdown: primaryMd + '\n```yaml\nrelease: x\n```\n' }]), /primary-plan\.md/, 'an incompletely parsed document is refused');
});

proves({ claim: 'selfbuild.manifest', id: 'v6669.f.drift_detected', evidence: 'production-behavior', sourceRef: 'bench/buildManifest.manifestDrift' }, () => {
  const m = buildSelfBuildManifest(parts);
  assert.deepEqual(manifestDrift(m, m.contract.docs.map(d => ({ name: d.name, sha256: d.sha256 })), m.claims), [], 'no drift when the Markdown is unchanged');
  assert.match(manifestDrift(m, [{ name: 'primary-plan.md', sha256: sha(primaryMd + 'edited') }, { name: 'corrective-addendum-1.md', sha256: sha(md(A)) }]).join(), /primary-plan\.md changed since the manifest was built/);
  assert.match(manifestDrift(m, [{ name: 'primary-plan.md', sha256: sha(primaryMd) }]).join(), /names 2 contract document\(s\); 1 are attached/);
  assert.match(manifestDrift(undefined, []).join(), /No build manifest/);
});

await ensureJobsLoaded();
proves({ claim: 'selfbuild.manifest', id: 'v6669.f.drift_never_green', evidence: 'production-behavior', sourceRef: 'hub.recordBuildFromPlanQualification (manifest drift gate)' }, () => {
  const good = buildSelfBuildManifest([parts[0]]);
  const mk = (sha256: string) => { const j = newJob('Self-Build', '', 'Build LocAI', { output: 'job' } as never); j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false })]; j.settings.buildPlan = { path: 'p.md', label: 'primary-plan.md', bytes: 1, sha256, release: '9.9.9.9', schema: 's', parserVersion: 'x', claimManifestSha256: 'c', claims: good.claims, createdAt: 1, buildManifest: good } as never; return j; };
  const ok = mk(sha(primaryMd)), drifted = mk(sha(primaryMd + 'edited after review'));
  setJobs([ok, drifted]);
  const run = { runId: 'r1', gate: 'PASS', level: 'release' } as never;
  recordBuildFromPlanQualification(ok.id, run); recordBuildFromPlanQualification(drifted.id, run);
  assert.equal(getJobs().find(j => j.id === ok.id)!.buildFromPlanStage, 'qualified-green');
  assert.equal(getJobs().find(j => j.id === drifted.id)!.buildFromPlanStage, 'qualified-red', 'a PASS run against a drifted manifest is not green');
  assert.match(getJobs().find(j => j.id === drifted.id)!.log.map(l => l.text).join('\n'), /Build manifest drift — qualification cannot be green: primary-plan\.md changed/);
});

await provesAsync({ claim: 'selfbuild.freeze', id: 'reissue.h3.freeze_md_and_manifest', evidence: 'production-mount', sourceRef: 'components/SelfBuildFreeze → utils/selfBuildFreeze.freezeSelfBuildContract → buildSelfBuildManifest' }, async () => {
  const REF = { kind: 'repository' as const, repositorySnapshot: 'snapF', path: 'src/utils/hub.ts', lineStart: 10, lineEnd: 30, symbol: 'runJob' };
  let out: Array<{ name: string; text: string }> = [];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<SelfBuildFreeze origin={{ surface: 'roundtable', conversationId: 'rt1', turnId: 't7' }} sourceRefs={[REF]} relatedTicketIds={['tkt_1']} attachments={['DESIGN.md']} onFrozen={f => { out = f; }} />); });
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-selfbuild-freeze-open'] !== undefined)[0].props.onClick(); });
  const tx = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(tx).join('');
  const set = (label: RegExp, value: string) => { const f = r.root.findAll(n => n.type === 'label').find(l => label.test(tx(l)))!; f.findAll(n => n.type === 'input' || n.type === 'textarea')[0].props.onChange({ target: { value } }); };
  await act(async () => { set(/Title/, 'Pin grid tracks'); set(/Agreed outcome/, 'New Models cards never overflow.'); set(/Accepted decisions/, 'Pin tracks to minmax(0,1fr)\nContain card inline size'); set(/Required checks/, 'New Models containment regression'); set(/Unresolved/, 'Also Squad cards?'); });
  await act(async () => { await r.root.findAll(n => n.type === 'button' && n.props['data-selfbuild-freeze'] !== undefined)[0].props.onClick(); });
  assert.deepEqual(out.map(f => f.name), ['BUILD_CONTRACT_pin_grid_tracks.md', 'BUILD_CONTRACT_pin_grid_tracks.manifest.json'], 'Build Contract .md + structured companion');
  const md = out[0].text, companion = JSON.parse(out[1].text);
  const parsed = parseBuildPlanClaims(md);
  assert.deepEqual(parsed.claims.map(c => c.id), ['outcome.decision_1', 'outcome.decision_2', 'outcome.check_1'], 'claim ids preserved in the machine appendix');
  assert.equal(companion.manifest.contract.docs[0].sha256, sha(md), 'the manifest identity is the exact frozen Markdown');
  assert.deepEqual(companion.manifest.acceptance, ['outcome.decision_1', 'outcome.decision_2', 'outcome.check_1']);
  assert.equal(companion.frozenFrom.repositorySnapshot, 'snapF'); assert.deepEqual(companion.frozenFrom.sourceRefs, [REF]);
  assert.deepEqual([companion.frozenFrom.decisions, companion.frozenFrom.unresolvedQuestions, companion.frozenFrom.relatedTicketIds, companion.frozenFrom.attachments], [['Pin tracks to minmax(0,1fr)', 'Contain card inline size'], ['Also Squad cards?'], ['tkt_1'], ['DESIGN.md']]);
  assert.deepEqual(companion.frozenFrom.origin, { surface: 'roundtable', conversationId: 'rt1', turnId: 't7' });
  assert.match(md, /^# Build Contract — Pin grid tracks[\s\S]*LocAI source snapshot snapF[\s\S]*src\/utils\/hub\.ts:10-30 \(runJob\)/);
  assert.deepEqual(manifestDrift(companion.manifest, [{ name: out[0].name, sha256: sha(md) }], parsed.claims), [], 'stageable into Hub/Test Bench without drift');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.9 WS-F — Self-Build Markdown contract + canonical manifest');
