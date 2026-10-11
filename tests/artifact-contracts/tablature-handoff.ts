// v6.6.6.4 Gate I — tablature smoke closure, deterministic (§12.7).
// The owner-smoke plan shape, through the REAL planJob → runJob path with a
// scripted provider. Musical accuracy is the owner's live judgment, not this.
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, planApprovalBlockers,
  deriveJobPhase, isJobBusy, unsatisfiedArtifactExpectations,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const TAB = 'Phrase 1 — standard tuning (uncertain: bar 2)\ne|-----0-----|-----------|\nB|---1---1---|---3-------|\nG|--0-----0--|--2--------|\nD|-2---------|-----------|\nA|3----------|-----------|\nE|-----------|-----------|';
const TAB_FIXED = TAB.replace('B|---1---1---|---3-------|', 'B|---1---1---|---1-------|');
const OWNER_SMOKE_PLAN = { tasks: [
  { title: 'Analyze guitar clip', detail: 'Identify tuning and phrases.', role: 'ear', dependsOn: [], requiresAudio: true },
  { title: 'Transcribe phrases', detail: 'Transcribe each phrase.', role: 'ear', dependsOn: ['Analyze guitar clip'], requiresAudio: true },
  { title: 'Write tablature.md', detail: 'Write playable tablature to tablature.md.', role: 'ear', dependsOn: ['Transcribe phrases'], requiresAudio: true },
  { title: 'Proof-listen tab', detail: 'Listen again and list corrections.', role: 'ear', dependsOn: ['Write tablature.md'], requiresAudio: true },
  { title: 'Apply corrections to tablature.md', detail: 'Apply the proof-listen corrections.', role: 'pen', dependsOn: ['Proof-listen tab'] },
  { title: 'Document transcription', detail: 'Summarize the transcription choices.', role: 'doc', dependsOn: ['Apply corrections to tablature.md'] },
] };

/* Kimi is ONE fixture, not the architecture: every crew below differs only in
   which text writer it offers, and the planner must pick whichever is proven. */
const WRITER_CREWS: Array<{ label: string; writers: ReturnType<typeof role>[]; expect: string }> = [
  { label: 'Kimi writer', writers: [role('pen', 'kimi', 'kimi-k3')], expect: 'kimi-k3' },
  { label: 'Claude writer', writers: [role('pen', 'anthropic', 'claude-sonnet-5')], expect: 'claude-sonnet-5' },
  { label: 'Grok writer', writers: [role('pen', 'xai', 'grok-4.6')], expect: 'grok-4.6' },
  // First-listed writer is UNPROVEN (function calling Unknown); the proven one must be chosen.
  { label: 'unproven first', writers: [role('glm', 'zai', 'glm-5.3'), role('pen', 'xai', 'grok-4.6')], expect: 'grok-4.6' },
];
function tabJob(name: string, writers = WRITER_CREWS[0].writers) {
  const j = newJob(name, '', 'Transcribe the selected guitar clip into tablature.', { output: 'job', maxParallel: 2, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  /* v6.6.6.9 WS-A — Tablature semantics apply because this IS the Tablature benchmark (host-owned identity), never because the goal mentions tablature. */
  j.benchmarkId = 'tablature';
  j.roles = [
    role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }),
    role('ear', 'gpt', 'gpt-audio-1.5', { canWrite: true }),
    ...writers,
    role('doc', 'kimi', 'kimi-k2.6', { canWrite: false }),
  ];
  j.settings.audioSource = {
    name: 'riff.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 999,
    originalBase64: 'T1JJR0lOQUxGVUxMRklMRQ==', payloadBase64: 'U0VMRUNURURDTElQ', startSeconds: 2, endSeconds: 42,
    materialized: true, path: 'clips/riff_2-42.wav', containedPath: 'clips/riff_2-42.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64),
    normalizedFormat: 'wav-pcm16', materializer: 'web-audio',
  } as never;
  setJobs(prev => [...prev, j]);
  return j.id;
}
const userText = (a: { messages?: Array<{ content?: unknown }> }) => { const c = a.messages?.[0]?.content; return typeof c === 'string' ? c : Array.isArray(c) ? c.map((p: { text?: string }) => p.text ?? '').join('\n') : ''; };
const audioParts = (a: { messages?: Array<{ content?: unknown }> }) => { const c = a.messages?.[0]?.content; return Array.isArray(c) ? c.filter((p: { type?: string }) => p.type !== 'text') : []; };


async function planned(crew: typeof WRITER_CREWS[number]) {
  const id = tabJob(`Tablature · ${crew.label}`, crew.writers);
  await planJob(scriptedEngine({ plan: OWNER_SMOKE_PLAN }).deps, id);
  return id;
}

await provesAsync({ claim: 'tablature.capability_split', id: 'v6664.i.plan_split_any_writer', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts planJob → splitListenAndWrite → routeTasksForTurnPayload' }, async () => {
  for (const crew of WRITER_CREWS) {
    const j = J(await planned(crew));
    const listen = j.tasks.find(t => t.title === 'Listen: Write tablature.md');
    const writer = j.tasks.find(t => t.title === 'Write tablature.md')!;
    const writerRole = j.roles.find(r => r.id === writer.roleId)!;
    assert.ok(listen && listen.roleId === 'ear' && listen.requiresAudio && listen.listenOnly && !listen.expectedArtifact, `${crew.label}: listener split out`);
    assert.equal(writer.requiresAudio, undefined, `${crew.label}: writer gets no audio`);
    assert.equal(writerRole.model, crew.expect, `${crew.label}: the PROVEN eligible writer is chosen, whoever it is`);
    assert.ok(writer.dependsOn.includes(listen!.id));
    assert.deepEqual(writer.expectedArtifact, { kind: 'file', path: 'tablature.md', shape: 'tablature', required: true, authority: 'job' });
    assert.deepEqual(j.tasks.find(t => t.title === 'Apply corrections to tablature.md')!.expectedArtifact, writer.expectedArtifact, `${crew.label}: the corrector owes the IDENTICAL deliverable`);
    assert.ok((j.planNormalizations ?? []).some(n => n.taskTitle === 'Write tablature.md' && n.requestedModel === 'gpt-audio-1.5' && n.substitutedModel === crew.expect));
    assert.deepEqual(planApprovalBlockers(j), [], `${crew.label}: approvable`);
  }
});

function engineFor(jobId: string, seen: Record<string, { user: string; audio: unknown[] }>, correct: (tool: ToolCall) => Promise<string>, extra: Record<string, (tool: ToolCall) => Promise<string> | string> = {}) {
  const eng = scriptedEngine({ tasks: {
    'Analyze guitar clip': () => 'Standard tuning; two phrases.',
    'Transcribe phrases': () => 'PHRASE 1: e0 B1 G0 D2 A3 | bar 2: B3? (uncertain) G2',
    'Listen: Write tablature.md': () => 'TRANSCRIPTION-EVIDENCE: e0 B1 G0 D2 A3 | bar 2 B3 (uncertain) G2',
    'Write tablature.md': async (tool: ToolCall) => { await tool('write_file', { name: 'tablature.md', content: TAB, why: 'from transcription' }); return 'wrote tablature.md'; },
    'Proof-listen tab': async () => { (seen.__mid ??= { user: '', audio: [] }).user = String((await listJobFiles(jobId)).some(f => f.name === 'tablature.md')); return 'CORRECTION: bar 2, B string is fret 1, not 3.'; },
    'Apply corrections to tablature.md': correct,
    'Document transcription': () => 'Documented: standard tuning, bar 2 corrected.',
    ...extra,
  } });
  const origRun = eng.deps.runTurn;
  eng.deps.runTurn = async (a: never) => {
    const title = /YOUR TASK: (.*)/.exec(userText(a))?.[1]?.trim();
    if (title) seen[title] = { user: userText(a), audio: audioParts(a) };
    return origRun(a);
  };
  return eng;
}
const EDIT_IN_PLACE = async (tool: ToolCall) => { await tool('edit_file', { name: 'tablature.md', diff: '@@\n-B|---1---1---|---3-------|\n+B|---1---1---|---1-------|', why: 'proof-listen' }); return 'applied'; };

await provesAsync({ claim: 'tablature.capability_split', id: 'v6664.i.run_same_deliverable', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob → verify lineage (contentSha256 → previousSha256)' }, async () => {
  for (const crew of [WRITER_CREWS[1], WRITER_CREWS[2]]) {   // run end-to-end with NON-Kimi writers
    const jobId = await planned(crew);
    approvePlanRevision(jobId);
    const seen: Record<string, { user: string; audio: unknown[] }> = {};
    await runJob(engineFor(jobId, seen, EDIT_IN_PLACE).deps, jobId);
    await until(() => !isJobBusy(jobId) && J(jobId).status !== 'running', 'the run settles', 8000);

    for (const t of ['Analyze guitar clip', 'Transcribe phrases', 'Listen: Write tablature.md', 'Proof-listen tab']) {
      assert.equal(seen[t]?.audio.length, 1, `${crew.label}: ${t} received the clip`);
      assert.match(JSON.stringify(seen[t].audio), /U0VMRUNURURDTElQ/, 'the selected derivative');
    }
    assert.ok(!JSON.stringify(seen).includes('T1JJR0lOQUxGVUxMRklMRQ=='), 'the full original was never sent');
    for (const t of ['Write tablature.md', 'Apply corrections to tablature.md', 'Document transcription']) assert.equal(seen[t]?.audio.length, 0, `${t} is text-only`);
    assert.match(seen['Write tablature.md'].user, /TRANSCRIPTION-EVIDENCE/);
    assert.match(seen['Proof-listen tab'].user, /tablature\.md \(current\)[\s\S]*B\|---1---1---\|---3/);
    assert.match(seen['Apply corrections to tablature.md'].user, /CORRECTION: bar 2/);
    assert.equal(seen.__mid.user, 'true', 'visible in the Standalone job files as soon as it exists');

    // ── SAME OWED DELIVERABLE, all the way through ───────────────────────
    const j = J(jobId);
    const writer = j.tasks.find(t => t.title === 'Write tablature.md')!;
    const fixer = j.tasks.find(t => t.title === 'Apply corrections to tablature.md')!;
    const files = (await listJobFiles(jobId)).filter(f => f.role !== 'input');
    assert.deepEqual(files.map(f => f.name), ['tablature.md'], 'one deliverable; no replacement side-file');
    assert.match(files[0].text, /B\|---1---1---\|---1-------\|/, 'the correction is IN the owed file');
    assert.deepEqual(fixer.expectedArtifact, writer.expectedArtifact, 'identity, shape and authority unchanged');
    assert.equal(writer.artifactStatus?.authority, 'job'); assert.equal(fixer.artifactStatus?.authority, 'job');
    assert.equal(writer.artifactStatus?.revision, 1);
    assert.equal(fixer.artifactStatus?.revision, 2);
    assert.equal(fixer.artifactStatus?.previousSha256, writer.artifactStatus?.contentSha256, 'revision 2 descends from revision 1');
    assert.notEqual(fixer.artifactStatus?.contentSha256, writer.artifactStatus?.contentSha256);
    assert.equal(fixer.artifactStatus?.produced, true, 'the corrector itself wrote the owed file');
    assert.deepEqual(unsatisfiedArtifactExpectations(j), []);
    assert.equal(deriveJobPhase(j), 'complete');
  }
});

await provesAsync({ claim: 'tablature.capability_split', id: 'v6664.i.side_file_cannot_replace', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts verify (owing task must write) → scoped repair → lineage' }, async () => {
  const jobId = await planned(WRITER_CREWS[2]);
  approvePlanRevision(jobId);
  const seen: Record<string, { user: string; audio: unknown[] }> = {};
  const SIDE = async (tool: ToolCall) => { await tool('write_file', { name: 'tablature-corrected.md', content: TAB_FIXED, why: 'side file' }); return 'wrote a corrected copy'; };
  await runJob(engineFor(jobId, seen, SIDE, { 'Verifier repair: Apply corrections to tablature.md': EDIT_IN_PLACE }).deps, jobId);
  await until(() => !isJobBusy(jobId) && J(jobId).status !== 'running', 'settles', 8000);
  const j = J(jobId);
  const writer = j.tasks.find(t => t.title === 'Write tablature.md')!;
  const fixer = j.tasks.find(t => t.title === 'Apply corrections to tablature.md')!;
  assert.equal(fixer.artifactStatus?.produced, false);
  assert.match(fixer.artifactStatus!.detail, /did not write it \(it wrote tablature-corrected\.md instead\)/, 'the side-file is caught');
  const repair = j.tasks.find(t => t.repairOfTaskId === fixer.id)!;
  assert.ok(repair, 'a scoped repair was queued');
  assert.deepEqual(repair.expectedArtifact, writer.expectedArtifact, 'the repair owes the same deliverable');
  assert.ok(repair.writeScope?.includes('tablature.md') && !repair.writeScope.includes('tablature-corrected.md'), 'the repair may write the owed file, not the side-file');
  const file = (await listJobFiles(jobId)).find(f => f.name === 'tablature.md')!;
  assert.match(file.text, /B\|---1---1---\|---1-------\|/, 'the correction landed in the owed file');
  assert.equal(repair.artifactStatus?.produced, true);
  assert.ok((repair.artifactStatus?.revision ?? 0) >= 2 && repair.artifactStatus?.previousSha256, 'lineage continues through the repair');
  assert.deepEqual(unsatisfiedArtifactExpectations(j), [], 'the owed deliverable — not the side-file — satisfies the contract');
  assert.equal(deriveJobPhase(j), 'complete');
});

await provesAsync({ claim: 'tablature.capability_split', id: 'v6664.i.prose_never_artifact', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts verify tablature shape → review-required' }, async () => {
  const id = tabJob('Prose tab');
  J(id).settings.maxRepairs = 0;
  await planJob(scriptedEngine({ plan: { tasks: [OWNER_SMOKE_PLAN.tasks[1], { ...OWNER_SMOKE_PLAN.tasks[2], dependsOn: ['Transcribe phrases'] }].map((t, i) => i === 0 ? { ...t, dependsOn: [] } : t) } }).deps, id);
  approvePlanRevision(id);
  await runJob(scriptedEngine({ tasks: {
    'Transcribe phrases': () => 'e0 B1', 'Listen: Write tablature.md': () => 'e0 B1',
    'Write tablature.md': async (tool: ToolCall) => { await tool('write_file', { name: 'tablature.md', content: 'I will write the tablature once I have listened to the whole clip carefully again.', why: 'x' }); return 'done'; },
  } }).deps, id);
  await until(() => !isJobBusy(id) && J(id).status !== 'running', 'settles', 8000);
  const j = J(id);
  assert.equal(j.tasks.find(t => t.title === 'Write tablature.md')!.artifactStatus?.shapeValid, false, 'prose recorded as an invalid shape');
  assert.ok(unsatisfiedArtifactExpectations(j).length > 0);
  assert.notEqual(deriveJobPhase(j), 'complete', 'the closing review cannot succeed on prose');
});

finishEvidenceSuite('v6.6.6.4 Gate I — tablature handoff');
