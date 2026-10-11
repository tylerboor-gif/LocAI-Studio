// v6.6.6.6 Gate A — repair the cause, not the symptom.
// The v6.6.6.5 Tablature smoke, reproduced through the REAL planJob/runJob path:
// an audio preamble must not settle; a writer that lacked evidence is not
// retried — its empty upstream is repaired; repair is bounded; lineage holds.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, type HubJob, type HubTask,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { peekLedger } from '../../src/utils/buildLedger';
import { dependencyInputFingerprint } from '../../src/utils/dependencyInputs';
import { audioSpecialistEvidence, causalUpstreamFor } from '../../src/utils/specialistEvidence';
import { role, until } from '../support/fixtures';
import { fixtureSeat, type CanaryAnswer } from '../support/canary';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const T = (id: string, title: string): HubTask => J(id).tasks.find(t => t.title === title)!;
const TAB = 'Phrase 1 — standard tuning\ne|-----0-----|-----------|\nB|---1---1---|---3-------|\nG|--0-----0--|--2--------|\nD|-2---------|-----------|\nA|3----------|-----------|\nE|-----------|-----------|';
const SHELL = '# Tablature\n\nNo transcription evidence was provided, so no notes were written.';
const PREAMBLE = "I'll transcribe this passage for you. Let me listen carefully to the selected section and work through it.";
const EVIDENCE = 'Standard tuning. Bar 1: e0 B1 G0 D2 A3, eighth notes at 96 bpm, hammer-on G0→2. Bar 2: B3 (uncertain).';
const AUDIO = { name: 'riff.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 9, originalBase64: 'T1JJRw==', payloadBase64: 'U0VMRUNURUQ=',
  startSeconds: 2, endSeconds: 42, materialized: true, path: 'clips/riff.wav', containedPath: 'clips/riff.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64), normalizedFormat: 'wav-pcm16', materializer: 'web-audio' };
const PLAN = { tasks: [
  { title: 'Transcribe selected guitar passage', detail: 'Return tuning, string/fret candidates, rhythm and techniques as your reply. Do not write files.', role: 'ear', dependsOn: [], requiresAudio: true },
  { title: 'Write tablature.md', detail: 'Materialize tablature.md from the transcription.', role: 'pen', dependsOn: ['Transcribe selected guitar passage'] },
] };
function tabJob(maxRepairs = 2) {
  const j = newJob('Tab', '', 'Transcribe the selected guitar clip into tablature.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs } as never);
  /* v6.6.6.9 WS-A — Tablature semantics apply because this IS the Tablature benchmark (host-owned identity), never because the goal mentions tablature. */
  j.benchmarkId = 'tablature';
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('ear', 'gpt', 'gpt-audio-1.5', { canWrite: true }), role('pen', 'xai', 'grok-4.7')];
  j.settings.audioSource = AUDIO as never;
  setJobs(prev => [...prev, j]);
  return j.id;
}
async function settle(id: string) { await until(() => !isJobBusy(id) && J(id).status !== 'running', 'run settles', 8000); }
const writeTab = (text: string): CanaryAnswer => async tool => { await tool('write_file', { name: 'tablature.md', content: text, why: 'tab' }); return 'wrote tablature.md'; };
const writerPrompts: string[] = [];
const recordingWriter = (): CanaryAnswer => async (tool, user) => {
  writerPrompts.push(user);
  return writeTab(/e0 B1/.test(user) ? TAB : SHELL)(tool, user);
};

proves({ claim: 'tablature.specialist_acceptance', id: 'v6666.a.evidence_rules', evidence: 'helper-unit', sourceRef: 'src/utils/specialistEvidence.ts audioSpecialistEvidence' }, () => {
  assert.equal(audioSpecialistEvidence(PREAMBLE).substantive, false, 'a preamble is not evidence');
  assert.equal(audioSpecialistEvidence('').substantive, false);
  assert.deepEqual(audioSpecialistEvidence(EVIDENCE).categories.slice(0, 2), ['tuning', 'string-fret']);
  assert.ok(audioSpecialistEvidence('I cannot distinguish the bass notes in bars 3–4 of this clip because the drums mask them.').categories.includes('bounded-inability'));
  assert.ok(audioSpecialistEvidence('CORRECTION: bar 2 B string fret 1.').substantive);
});

// A2 — a preamble-only specialist reply does not settle; the specialist is repaired, then the writer runs once.
await provesAsync({ claim: 'tablature.specialist_acceptance', id: 'v6666.a.preamble_does_not_settle', evidence: 'production-behavior', sourceRef: 'hubLifecycle.effectiveChecks specialist-evidence → hub.runTaskChecks → hubRepair.requestScopedRepair (audio)' }, async () => {
  const id = tabJob();
  writerPrompts.length = 0;
  const seat = fixtureSeat({ plan: PLAN, tasks: {
    'Transcribe selected guitar passage': () => PREAMBLE,
    'Verifier repair: Transcribe selected guitar passage': () => EVIDENCE,
    'Write tablature.md': recordingWriter(),
  } });
  await planJob(seat.deps, id); approvePlanRevision(id); await runJob(seat.deps, id); await settle(id);
  const turns = seat.provenance().turns.filter(t => t.kind === 'task').map(t => t.title);
  assert.deepEqual(turns, ['Transcribe selected guitar passage', 'Verifier repair: Transcribe selected guitar passage (attempt 1/2)', 'Write tablature.md'], 'the writer never ran on the preamble');
  const listen = T(id, 'Transcribe selected guitar passage');
  assert.equal(listen.verification, 'passed');
  assert.equal(listen.result, EVIDENCE, 'the repaired evidence replaced the preamble as the dependency result');
  const repair = J(id).tasks.find(t => t.repairOfTaskId === listen.id)!;
  assert.equal(repair.requiresAudio, true); assert.equal(repair.listenOnly, true, 'the specialist repair is still a listen-only audio turn');
  assert.match(repair.detail, /not usable evidence[\s\S]*Do not reply with a preamble/);
  assert.equal(T(id, 'Write tablature.md').verification, 'passed');
  assert.equal(J(id).status, 'done');
});

// A1 — a writer that failed for lack of upstream evidence repairs UPSTREAM; the writer is not repaired.
let causalJob = '';
await provesAsync({ claim: 'tablature.causal_repair', id: 'v6666.a.writer_failure_repairs_upstream', evidence: 'production-behavior', sourceRef: 'hub.runJob → hubRepair.requestCausalRepair → specialistEvidence.causalUpstreamFor' }, async () => {
  // A job carried over from v6.6.6.5: the listener already SETTLED on a preamble (no specialist check back then).
  const id = tabJob(); causalJob = id;
  writerPrompts.length = 0;
  const seatPlan = fixtureSeat({ plan: PLAN });
  await planJob(seatPlan.deps, id);
  const listenId = T(id, 'Transcribe selected guitar passage').id;
  setJobs(prev => prev.map(j => j.id !== id ? j : { ...j, tasks: j.tasks.map(t => t.id === listenId ? { ...t, status: 'done' as const, result: PREAMBLE, verification: undefined } : t) }));
  approvePlanRevision(id);
  assert.deepEqual(causalUpstreamFor(J(id), T(id, 'Write tablature.md').id)?.taskId, listenId, 'the preamble is identified as the causal upstream');
  const seat = fixtureSeat({ tasks: {
    'Verifier repair: Transcribe selected guitar passage': () => EVIDENCE,
    'Write tablature.md': recordingWriter(),
  } });
  await runJob(seat.deps, id); await settle(id);
  const turns = seat.provenance().turns.filter(t => t.kind === 'task').map(t => t.title);
  assert.deepEqual(turns, ['Write tablature.md', 'Verifier repair: Transcribe selected guitar passage (attempt 1/2)', 'Write tablature.md'], 'upstream repaired, then the writer RERAN (not repaired)');
  assert.ok(!J(id).tasks.some(t => t.title.startsWith('Verifier repair: Write tablature.md')), 'no writer repair was ever queued');
  assert.doesNotMatch(writerPrompts[0], /e0 B1/); assert.match(writerPrompts[1], /e0 B1/, 'the rerun received the repaired evidence');
  const writer = T(id, 'Write tablature.md');
  assert.equal(writer.verification, 'passed');
  assert.equal(writer.invalidatedBy, J(id).tasks.find(t => t.repairOfTaskId === listenId)!.id, 'the rerun is attributed to the upstream repair');
  assert.equal(J(id).status, 'done');
});

// Owner regression — the writer reruns ONCE against repaired evidence and replaces its own invalid
// tablature.md with no workspace reconciliation: a fresh attempt, history preserved.
await provesAsync({ claim: 'hub.dependency_invalidation', id: 'v6666.a.fresh_attempt_no_reconciliation', evidence: 'production-behavior', sourceRef: 'hub.invalidateDependents → buildLedger.invalidateTaskCheckpoint → runTask preflight (resumeContinuityReason passes)' }, async () => {
  const id = causalJob;
  const writer = T(id, 'Write tablature.md');
  assert.ok(!J(id).log.some(l => /reconcil/i.test(l.text)), 'no workspace-reconciliation block was raised');
  assert.equal(writer.priorAttempts?.length, 1, 'the stale attempt is kept in history');
  assert.equal(writer.priorAttempts![0].result, 'wrote tablature.md');
  assert.equal(writer.priorAttempts![0].verification, 'failed');
  assert.deepEqual(writer.priorAttempts![0].producedFiles, ['tablature.md'], 'what the stale attempt produced is recorded, not erased');
  assert.deepEqual(writer.producedFiles, ['tablature.md'], 'the fresh attempt\'s own bookkeeping starts clean and records its own write');
  const ledger = peekLedger(id)!.tasks[writer.id];
  assert.equal(ledger.attempts.length, 2, 'two attempts in the ledger');
  assert.ok(ledger.attempts[0].invalidated, 'the first attempt is marked invalidated (history kept)');
  assert.ok(!ledger.attempts[1].invalidated && !ledger.attempts[1].resumedFromAttemptId, 'the second is a FRESH attempt, not a resume');
  assert.ok(ledger.attempts[1].inputFingerprint && ledger.attempts[1].inputFingerprint !== ledger.attempts[0].inputFingerprint, 'each attempt records the inputs it worked against');
  assert.equal(ledger.inputFingerprint, dependencyInputFingerprint(J(id), writer), 'the checkpoint is valid for the CURRENT inputs');
  assert.equal(ledger.state, 'complete');
});

// Automatic — checkpoint validity includes dependency outputs: when an input changes and the task is
// rerun WITHOUT any explicit invalidation, the stale checkpoint is invalidated at preflight.
await provesAsync({ claim: 'hub.dependency_invalidation', id: 'v6666.a.input_change_auto_invalidates', evidence: 'production-behavior', sourceRef: 'hub.runTask preflight dependencyInputFingerprint ≠ ledger.inputFingerprint → invalidateTaskCheckpoint' }, async () => {
  const id = causalJob;
  const listenId = T(id, 'Transcribe selected guitar passage').id;
  const writerId = T(id, 'Write tablature.md').id;
  const before = peekLedger(id)!.tasks[writerId].inputFingerprint;
  // The upstream's output changes and the writer is simply put back to run (no invalidateDependents call).
  setJobs(prev => prev.map(j => j.id !== id ? j : { ...j, status: 'planned' as never, tasks: j.tasks.map(t =>
    t.id === listenId ? { ...t, result: EVIDENCE + ' Bar 3: A5 power chord.' } : t.id === writerId ? { ...t, status: 'todo' as const } : t) }));
  approvePlanRevision(id);
  const seat = fixtureSeat({ tasks: { 'Write tablature.md': writeTab(TAB + '\n') } });
  await runJob(seat.deps, id); await settle(id);
  assert.equal(seat.provenance().turns.filter(t => t.title === 'Write tablature.md').length, 1, 'the writer ran once');
  assert.ok(J(id).log.some(l => /inputs changed since the last checkpoint, so this is a fresh attempt/.test(l.text)), 'the preflight detected changed inputs');
  assert.ok(!J(id).log.some(l => /reconcil/i.test(l.text)), 'no reconciliation block');
  const ledger = peekLedger(id)!.tasks[writerId];
  assert.notEqual(ledger.inputFingerprint, before);
  assert.equal(ledger.attempts.length, 3); assert.ok(ledger.attempts[1].invalidated, 'the previous checkpoint was invalidated, not resumed');
});

await provesAsync({ claim: 'tablature.same_file_lineage', id: 'v6666.a.same_file_lineage', evidence: 'production-behavior', sourceRef: 'hub.ts write_file lineage across the invalidated rerun' }, async () => {
  const files = await listJobFiles(causalJob);
  const tabs = files.filter(f => f.name === 'tablature.md');
  assert.equal(tabs.length, 1, 'ONE tablature.md — the rerun rewrote the same file');
  assert.equal(tabs[0].text.trimEnd(), TAB, 'the same file now holds the real tablature');
  const status = T(causalJob, 'Write tablature.md').artifactStatus;
  assert.ok(status?.contentSha256, 'content hash recorded');
  assert.ok(status?.previousSha256 && status.previousSha256 !== status.contentSha256, 'prior hash kept: the shell revision is the lineage parent');
});

// Bounded — upstream never yields evidence: it runs out of repairs and the writer stops honestly, once.
await provesAsync({ claim: 'tablature.causal_repair', id: 'v6666.a.bounded_terminates', evidence: 'production-behavior', sourceRef: 'hubRepair.requestScopedRepair ceiling → requestCausalRepair blocked' }, async () => {
  const id = tabJob(1);
  const seatPlan = fixtureSeat({ plan: PLAN });
  await planJob(seatPlan.deps, id);
  const listenId = T(id, 'Transcribe selected guitar passage').id;
  setJobs(prev => prev.map(j => j.id !== id ? j : { ...j, tasks: j.tasks.map(t => t.id === listenId ? { ...t, status: 'done' as const, result: PREAMBLE } : t) }));
  approvePlanRevision(id);
  const seat = fixtureSeat({ tasks: {
    'Verifier repair: Transcribe selected guitar passage': () => PREAMBLE,
    'Write tablature.md': writeTab(SHELL),
  } });
  await runJob(seat.deps, id); await settle(id);
  const writerRuns = seat.provenance().turns.filter(t => t.title === 'Write tablature.md').length;
  assert.equal(writerRuns, 1, 'the writer is not re-run while its evidence is missing');
  assert.equal(J(id).tasks.filter(t => t.repairRootTaskId === listenId).length, 1, 'upstream repairs are bounded by the ceiling');
  assert.notEqual(J(id).status, 'running'); assert.notEqual(J(id).status, 'done', 'no false success');
  assert.ok(J(id).tasks.some(t => t.status === 'blocked'), 'an honest blocked terminal state');
});

finishEvidenceSuite('v6.6.6.6 Gate A — Tablature causal repair + specialist acceptance');
