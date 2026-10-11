import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { acquireApprovedDependency } from '../scripts/dependency-acquire.mjs';
import { workerAcceptsAudio, audioContentPart } from '../src/utils/audioWorker';
import { manifestFromRun, evaluateReleaseGate, isQualificationOutput } from '../src/utils/bench/report';
import { REQUIRED_PLAN_CLAIMS } from '../src/utils/bench/planCoverage';
import type { BenchRun } from '../src/utils/bench/types';

const category = process.argv[2] || 'all';
const src = (p: string) => readFileSync(p, 'utf8');
const evidence = (ref: string) => [{ kind: 'assertion' as const, ref }];

if (category === 'all' || category === 'projects') {
  const workspace = src('src/components/ProjectWorkspace.tsx');
  assert.match(workspace, /<ProjectNavSiblings/);
  assert.doesNotMatch(workspace.slice(workspace.indexOf('pw-convos-label'), workspace.indexOf('{\/\* ── Chat')), /ownChats\.map/);
  console.log('PASS projects production mount uses bounded current-chat navigation');
}
if (category === 'all' || category === 'repository') {
  const hub = src('src/components/HubWorkspace.tsx');
  assert.doesNotMatch(hub.slice(hub.indexOf("setSourceMode(id)"), hub.indexOf("sourceMode === 'project'")), /output:\s*'repo'/);
  assert.match(hub, /c\.settings\.containedSource/); assert.match(hub, /j\.codeJob\s*=/); assert.match(hub, /sourceWorkspaceId/);
  console.log('PASS repository intake reaches job.codeJob without mutating output');
}
if (category === 'all' || category === 'cda-policy' || category === 'cda-runtime') {
  const req = { id: 'req1', ecosystem: 'npm', name: 'ffmpeg-static', version: '5.2.0', registry: 'registry.npmjs.org', requestedBy: 'audio', reason: 'Materialize a selected non-WAV range.', networkPolicy: 'controlled' };
  assert.equal((await acquireApprovedDependency(req, null, async () => ({ ok: true, bytes: new Uint8Array([1]) }))).ok, false);
  assert.equal((await acquireApprovedDependency({ ...req, networkPolicy: 'offline' }, { id: 'approval1', requestId: 'req1', approved: true }, async () => ({ ok: true, bytes: new Uint8Array([1]) }))).ok, false);
  assert.equal((await acquireApprovedDependency(req, { id: 'approval1', requestId: 'wrong', approved: true }, async () => ({ ok: true, bytes: new Uint8Array([1]) }))).ok, false);
  assert.equal((await acquireApprovedDependency({ ...req, registry: 'evil.example' }, { id: 'approval1', requestId: 'req1', approved: true }, async () => ({ ok: true, bytes: new Uint8Array([1]) }))).ok, false);
  const receipt = await acquireApprovedDependency(req, { id: 'approval1', requestId: 'req1', approved: true }, async ({ spec, registry }) => { assert.equal(spec, 'ffmpeg-static@5.2.0'); assert.equal(registry, 'https://registry.npmjs.org/'); return { ok: true, bytes: new Uint8Array([1, 2, 3]), resolvedVersion: '5.2.0' }; });
  assert.equal(receipt.ok, true); assert.equal(receipt.bytes, 3); assert.equal(receipt.sha256?.length, 64); assert.equal(receipt.approvalId, 'approval1');
  const launcher = src('scripts/dev-local.mjs'); assert.match(launcher, /\/dependency\/acquire/); assert.match(launcher, /dependency-receipts/);
  const ui = src('src/components/HubCodeJobUI.tsx'); assert.match(ui, /data-dependency-approval/); assert.match(ui, /acquireDependency\(job\.id/);
  assert.match(src('scripts/heal/runner.mjs'), /requirements = missing\.map/);
  console.log('PASS CDA policy and bounded acquisition receipt');
}
if (category === 'all' || category === 'audio-source') {
  /* v6.6.6.1 §14/§15 — the audio source moved into `AudioClipSource.tsx`; the
     PCM-WAV-only slicer and its button are retired in favour of the injected
     Web Audio path with a real contained file. Supplemental grep only. */
  const hub = src('src/components/HubWorkspace.tsx'); assert.match(hub, /<AudioClipSource/);
  const card = src('src/components/AudioClipSource.tsx'); assert.match(card, /data-audio-source/); assert.match(card, /materializeClip\(/); assert.match(card, /materializeWorkspaceAudio\(/);
  console.log('PASS production audio source is mounted');
}
if (category === 'all' || category === 'audio-wire') {
  assert.equal(workerAcceptsAudio({ provider: 'gpt', model: 'gpt-audio-1.5' }), true);
  assert.equal(workerAcceptsAudio({ provider: 'gpt', model: 'gpt-audio-mini' }), false);
  assert.deepEqual(audioContentPart('AQID', 'wav'), { type: 'input_audio', input_audio: { data: 'AQID', format: 'wav' } });
  const hub = src('src/utils/hub.ts'); assert.match(hub, /messages: \[\{ role: 'user', content: firstContent \}/); assert.match(hub, /tools: consumesAudio && role\.provider === 'gpt' \? \{\}/);
  console.log('PASS exact Hub audio catalog and structured production message');
}
if (category === 'all' || category === 'telemetry') {
  const bridge = src('src/utils/outcomeBridge.ts'); assert.match(bridge, /recordOutcome/);
  for (const file of ['src/pages/Chat.tsx', 'src/components/ProjectWorkspace.tsx', 'src/components/RoundtableWorkspace.tsx']) assert.match(src(file), /bridgeOutcome\(/, `${file} needs a settlement callsite`);
  console.log('PASS Interact, Projects and Roundtable settlement callsites use the existing datastore');
}
if (category === 'all' || category === 'bench-ui' || category === 'ui-contract') {
  const ui = src('src/pages/TestBench.tsx'); const app = src('src/App.tsx'); const css = src('src/styles/35-v666-corrective.css');
  assert.match(ui, /BENCH_PROFILES/); assert.match(ui, /data-shared-intake/); assert.doesNotMatch(ui, /type="text"[^>]*placeholder="LocAI/);
  assert.match(app, /onStage=\{stageBenchInput\}/); assert.match(app, /onRun=\{runBenchFromUi\}/); assert.match(src('scripts/dev-local.mjs'), /\/bench\/intake/); assert.match(css, /var\(--bg-panel\)/);
  for (const f of ['src/styles/31-v6642.css', 'src/styles/32-v6651.css', 'src/styles/33-v6652.css']) assert.doesNotMatch(src(f), /--surface-[123]/);
  console.log('PASS Test Bench controller and UI token contract');
}
if (category === 'all' || category === 'release-authority') {
  const renderer = src('scripts/render-qualification.mjs'); const releases = src('src/pages/Releases.tsx');
  assert.match(renderer, /package\.json/); assert.doesNotMatch(renderer, /v6\.6\.5\.3/);
  assert.match(releases, /QUALIFICATION_SUMMARY/); assert.match(releases, /QUALIFICATION_MANIFEST/);
  assert.match(src('docs/qualification/V6_6_6_SUPERSESSION.md'), /supersed/i);
  console.log('PASS Releases and renderer follow current qualification authority');
}
if (category === 'all' || category === 'artifact') {
  const hub = src('src/utils/hub.ts'); assert.match(hub, /name: 'tablature\.md'/); assert.match(hub, /Source: \$\{source\.name\}/);
  console.log('PASS tablature artifact carries source lineage');
}
if (category === 'all') {
  /* ── v6.6.6.1 §A7 — THE RETIRED CLAIM AUTHORITY ───────────────────────────
     This block used to assemble a manifest from `REQUIRED_PLAN_CLAIMS` — the
     hand-maintained TypeScript claim list — hand every case a full set of
     evidence labels, and assert that the result was a RELEASE. It passed
     because it graded a list somebody remembered to write against evidence
     nobody had to earn.

     `REQUIRED_PLAN_CLAIMS` is preserved so historical v6.6.6 immutable runs
     still resolve; it is no longer the active authority. What is asserted now
     is that it CANNOT be: a run with no frozen build plan is a checkpoint, and
     declared evidence no longer reaches the grader at all. The real grading
     regressions live in `tests/v6661-grader.ts`. */
  assert.equal(isQualificationOutput('src/data/qualificationSummary.ts'), true, 'promotion output cannot mutate candidate identity');

  const results = ['typecheck', 'build', ...new Set(REQUIRED_PLAN_CLAIMS.filter(c => c.provenBy).map(c => c.provenBy!))]
    .map(caseId => ({ caseId, verdict: 'PROVEN' as const, assertions: [], evidence: [...evidence('production-mount'), ...evidence('production-callsite')], exitCode: 0 }));
  const run: BenchRun = { id: 'bench_corrective', input: { baselineVersion: 'v6.6.6-checkpoint', candidateVersion: 'v6.6.6-corrected', profile: 'full-release' }, results, finishedAt: 1 };
  const inputs = [
    { role: 'baseline' as const, label: 'v6.6.6 checkpoint', bytes: 1, sha256: 'a', source: 'baseline.zip', present: true },
    { role: 'candidate' as const, label: 'v6.6.6 corrected', bytes: 2, sha256: 'b', source: '.', present: true },
    { role: 'build-plan' as const, label: 'corrective plan', bytes: 3, sha256: 'c', source: 'plan.md', present: true },
  ];
  const manifest = manifestFromRun(run, { version: '6.6.6.1', inputs });
  assert.equal(manifest.qualificationLevel, 'checkpoint', 'a run with no frozen plan receipt must never be a release');
  assert.equal(evaluateReleaseGate(manifest).ok, false);
  assert.match(evaluateReleaseGate(manifest).reasons.join(' '), /No frozen build plan receipt/);
  assert.equal(manifest.planCoverage.claims.length, 0, 'the retired hand-maintained list must not grade anything');
  console.log('PASS the retired v6.6.6 claim list is no longer an active qualification authority');
}
