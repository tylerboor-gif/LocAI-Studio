// v6.8.2.1 Lane B §integration_and_self_build — Scenarios H2 (new-model integration) and H3 (Self-Build), as full vertical
// rehearsals on the REAL Hub path: contained fixed-copy staging (scripts/heal/session.mjs) → planJob → ONE approval →
// runJob → native Gemini sender (network edge replayed, fake model replies only) → workspace tools → required verification
// profile → bounded repair → candidate package → owner acceptance → Complete. The original source is never modified.
// Fixture repositories stand in for the owner's real repos; owner live integration / Self-Build remain owner smokes.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeWorkspace, stage, status, approveProfile, tool, verify, diff, exportZip } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureJobsLoaded, newJob, setJobs, getJobs, planJob, approvePlanRevision, runJob, isJobBusy, ownerAccept, reviewNextAction } from '../../src/utils/hub';
import { reclaimStaleLeases, resumableTasks, LEASE_STALE_MS } from '../../src/utils/buildLedger';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
import { rehearse, drive } from '../support/v6821-workflow';

await provesAsync({ claim: ['v6821.hub.integration_and_self_build', 'v6821.hub.one_approval_normal_execution'], id: 'v6821.h2.new_model_integration', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'contained stage → planJob → approvePlanRevision → runJob → Gemini sender (replayed) → workspace_edit → required profile → bounded repair → candidate ZIP → ownerAccept' }, async () => {
  const models0 = JSON.stringify({ models: [{ id: 'acme-1', provider: 'acme', inputPerMTok: 1, outputPerMTok: 2, source: 'acme pricing page 2026-09-01' }] }, null, 1);
  const withNew = (price: string) => JSON.stringify({ models: [{ id: 'acme-1', provider: 'acme', inputPerMTok: 1, outputPerMTok: 2, source: 'acme pricing page 2026-09-01' }, { id: 'acme-2', provider: 'acme', inputPerMTok: 3, outputPerMTok: 9, source: price }] }, null, 1);
  const r = await rehearse({ name: 'Integrate acme-2', label: 'Model registry (fixture repo)', maxRepairs: 1,
    goal: 'Add model acme-2 (input $3/MTok, output $9/MTok, verified on the acme pricing page) to src/models.json with dated provenance; keep the original repository unchanged.',
    files: { 'package.json': JSON.stringify({ name: 'model-registry', version: '1.0.0', scripts: { test: 'node check.cjs' } }), 'src/models.json': models0 },
    test: "const m=require('./src/models.json').models.find(x=>x.id==='acme-2');const a=require('node:assert');a.ok(m,'acme-2 registered');a.equal(m.inputPerMTok,3);a.equal(m.outputPerMTok,9);a.match(m.source,/\\d{4}-\\d{2}-\\d{2}/,'dated provenance');\n",
    // First attempt omits the dated provenance (required profile FAILS) → bounded repair adds it.
    edits: [[{ path: 'src/models.json', old_text: models0, new_text: withNew('acme pricing page') }], [{ path: 'src/models.json', old_text: withNew('acme pricing page'), new_text: withNew('acme pricing page 2026-10-08') }]] });
  try {
    await drive(r);
    await until(() => !isJobBusy(r.j.id) && r.J().tasks.every(t => t.status === 'done' || t.status === 'review'), 'repair settled', 20000);
    const change = r.J().codeJob!.change!;
    assert.ok(change.checks.some(c => c.script === 'test' && c.ok), `required profile passes after the bounded repair: ${JSON.stringify(change.checks)}`);
    assert.ok(change.candidate, 'a candidate package was built from the verified copy'); assert.ok(r.kinds.includes('export'));
    assert.equal(r.original('src/models.json'), models0, 'the original repository is unchanged');
    assert.equal(r.kinds.filter(k => k === 'plan').length, 1, 'no re-planning to recover an ordinary check failure');
    assert.ok(r.J().tasks.some(t => t.repairOfTaskId), 'the failure was repaired by a scoped repair task (attempt lineage kept)');
    reclaimStaleLeases(r.j.id, Date.now() + LEASE_STALE_MS + 1); assert.deepEqual(resumableTasks(r.j.id), []);
    if (r.J().status !== 'done') { assert.notEqual(reviewNextAction(r.J())?.paid, true); const a = ownerAccept(r.j.id); assert.ok(a.ok, a.reasons.join('; ')); }
    assert.equal(r.J().status, 'done', 'owner decision → Complete');
  } finally { r.cleanup(); }
});

await provesAsync({ claim: 'v6821.hub.integration_and_self_build', id: 'v6821.h3.self_build_contained', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'contained stage (LocAI self-build fixture copy) → planJob → approve → runJob → workspace_edit → required profile → candidate ZIP with target version → ownerAccept' }, async () => {
  const plan = '# Frozen build plan\n\n- bump version to 6.8.2.2\n- add a release note line\n';
  const pkg0 = JSON.stringify({ name: 'locai-studio', version: '6.8.2.1', scripts: { test: 'node check.cjs' } });
  const notes0 = '# Releases\n';
  const r = await rehearse({ name: 'Self-Build 6.8.2.2', label: 'LocAI (This Repo) · fixture copy', maxRepairs: 0, targetVersion: '6.8.2.2',
    goal: 'Implement the frozen build plan in docs/BUILD_PLAN.md: bump the version to 6.8.2.2 and add a release note. Do not edit the build plan.',
    files: { 'package.json': pkg0, 'docs/BUILD_PLAN.md': plan, 'RELEASES.md': notes0 },
    test: "const a=require('node:assert'),fs=require('node:fs');a.equal(require('./package.json').version,'6.8.2.2');a.match(fs.readFileSync('RELEASES.md','utf8'),/6\\.8\\.2\\.2/);a.equal(fs.readFileSync('docs/BUILD_PLAN.md','utf8').includes('bump version'),true);\n",
    edits: [[{ path: 'package.json', old_text: pkg0, new_text: pkg0.replace('6.8.2.1', '6.8.2.2') }, { path: 'RELEASES.md', old_text: notes0, new_text: notes0 + '\n## 6.8.2.2\n- Self-Build rehearsal\n' }]] });
  try {
    await drive(r);
    const change = r.J().codeJob!.change!;
    assert.ok(change.checks.some(c => c.script === 'test' && c.ok), JSON.stringify(change.checks));
    assert.ok(change.candidate && /6[._]8[._]2[._]2/.test(change.candidate.name), `candidate package carries the target version (${change.candidate?.name})`);
    assert.equal(r.original('package.json'), pkg0, 'the live source is immutable'); assert.equal(r.original('docs/BUILD_PLAN.md'), plan, 'the frozen build plan is untouched');
    assert.equal(r.kinds.filter(k => k === 'plan').length, 1);
    if (r.J().status !== 'done') { const a = ownerAccept(r.j.id); assert.ok(a.ok, a.reasons.join('; ')); }
    assert.equal(r.J().status, 'done');
  } finally { r.cleanup(); }
});
finishEvidenceSuite('v6.8.2.1 · H2 new-model integration + H3 Self-Build rehearsals (contained fixture repos, replayed provider) · $0');
