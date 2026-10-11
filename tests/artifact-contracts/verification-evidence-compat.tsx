// v6.8.3.1 C-02 — PASS / FAIL / UNVERIFIED / INVALID / NOT RUN over EXISTING job records, without mutating history and
// without inferring success from task completion. $0: no provider call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { checkEvidence, taskEvidence } from '../../src/utils/verificationEvidence';
import { ArtifactVerificationPanel } from '../../src/components/HubMissionControlUI';
import type { HubJob } from '../../src/utils/hub';
import type { InteractiveArtifactRecord } from '../../src/utils/interactiveArtifact';

const deepFreeze = <T,>(o: T): T => { if (o && typeof o === 'object') { Object.values(o as object).forEach(deepFreeze); Object.freeze(o); } return o; };
/* Shapes as stored by v6.8.2.x / v6.8.3 jobs (no `evidence` field existed). */
const legacyChecks = deepFreeze([
  { kind: 'file-exists', passed: true, detail: 'index.html exists (12 KB)' },
  { kind: 'js-syntax', passed: false, detail: 'app.js: Unexpected token } at 41:3' },
  { kind: 'runtime-behavior', passed: false, detail: 'Rotation animation: unsupported in the native verifier (needs a browser runtime)' },
  { kind: 'command', passed: false, detail: 'npm test', inconclusive: 'timeout' as const },
  { kind: 'command', passed: false, detail: 'npm run build', inconclusive: 'cancelled' as const },
]);

proves({ claim: ['v6831.vv.legacy_categories', 'v6831.vv.unsupported_not_failure', 'v6831.vv.history_not_mutated'], id: 'v6831.c.vv_legacy_records', evidence: 'production-behavior', sourceRef: 'verificationEvidence.checkEvidence over stored legacy CheckResult shapes' }, () => {
  const before = JSON.stringify(legacyChecks);
  assert.deepEqual(legacyChecks.map((c) => checkEvidence(c).category), ['PASS', 'FAIL', 'UNVERIFIED', 'UNVERIFIED', 'NOT RUN']);
  assert.match(checkEvidence(legacyChecks[2]).reason, /Legacy record classified from its own detail/);
  assert.ok(legacyChecks.every((c) => checkEvidence(c).legacy), 'legacy derivations are labelled as such');
  assert.equal(JSON.stringify(legacyChecks), before, 'stored records are byte-identical after derivation (they are frozen: any write would have thrown)');
  assert.equal(checkEvidence({ passed: false, detail: 'criterion references a file outside the manifest', evidence: 'INVALID' }).category, 'INVALID', 'an explicit producer category is respected');
  assert.equal(checkEvidence({ passed: true, detail: 'ok', evidence: 'UNVERIFIED', evidenceReason: 'browser runtime not available' }).category, 'UNVERIFIED', 'explicit evidence outranks a legacy boolean');
});

proves({ claim: ['v6831.vv.completion_is_not_pass', 'v6831.vv.task_rollup'], id: 'v6831.c.vv_task_rollup', evidence: 'production-behavior', sourceRef: 'verificationEvidence.taskEvidence' }, () => {
  assert.equal(taskEvidence({ status: 'done' }).category, 'NOT RUN', 'a completed task with no verification is NOT RUN, never PASS');
  assert.match(taskEvidence({ status: 'done' }).reason, /completion is not evidence/);
  assert.equal(taskEvidence({ status: 'done', verification: 'skipped' }).category, 'NOT RUN');
  assert.equal(taskEvidence({ status: 'done', verification: 'passed' }).category, 'PASS', 'a RECORDED verdict without per-check detail stays a pass, labelled legacy');
  assert.equal(taskEvidence({ status: 'done', checkResults: legacyChecks }).category, 'FAIL', 'any real failure dominates');
  assert.equal(taskEvidence({ status: 'done', checkResults: [legacyChecks[0], legacyChecks[2]] }).category, 'UNVERIFIED', 'pass + unsupported is UNVERIFIED, never PASS');
  assert.equal(taskEvidence({ status: 'done', checkResults: [legacyChecks[0]] }).category, 'PASS');
  assert.match(taskEvidence({ checkResults: legacyChecks }).reason, /1 pass · 1 fail · 2 unverified · 0 invalid · 1 not run/);
});

await provesAsync({ claim: ['v6831.vv.panel_shows_categories', 'v6831.vv.existing_job_compat'], id: 'v6831.c.vv_panel', evidence: ['production-mount'], sourceRef: 'ArtifactVerificationPanel over a stored Tesseract-shaped job' }, async () => {
  const job = deepFreeze({ id: 'job-tess', name: 'Tesseract', status: 'stopped', roles: [{ id: 'r1', name: 'Builder', model: 'm', kind: 'worker' }], createdAt: 1, updatedAt: 2, settings: {}, artifacts: [],
    tasks: [{ id: 't1', title: 'Build tesseract', status: 'done', roleId: 'r1', verification: 'failed', checkResults: legacyChecks }] }) as unknown as HubJob;
  const record = { id: 'a1', projectId: '', jobId: 'job-tess', taskId: 't1', title: 'Tesseract', entry: 'index.html', files: ['index.html'], revision: 2, createdAt: 1, type: 'website', verification: 'failed' } as unknown as InteractiveArtifactRecord;
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<ArtifactVerificationPanel job={job} record={record} />); });
  const cats = r.root.findAll((n) => n.props?.['data-check-evidence'] !== undefined).map((n) => n.props['data-check-evidence']);
  assert.deepEqual(cats, ['PASS', 'FAIL', 'UNVERIFIED', 'UNVERIFIED', 'NOT RUN']);
  assert.equal(r.root.findByProps({ 'data-task-evidence': 'FAIL' }).props['data-task-evidence'], 'FAIL', 'the failed verifier stays failed — no success from a working animation');
  await act(async () => r.unmount());
});

finishEvidenceSuite('v6.8.3.1 Gate C — verification evidence categories (existing-record compatibility)');
