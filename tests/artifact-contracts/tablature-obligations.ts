// v6.6.6.5 Gate A — analysis obligations ≠ deliverable obligations.
// The v6.6.6.4 Tab smoke plan shape, through the REAL planJob → runJob path.
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, planApprovalBlockers,
  isJobBusy, deriveJobPhase, unsatisfiedArtifactExpectations, workerFitness,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { eligibleAudioWorkers } from '../../src/utils/audioWorker';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const TAB = 'Phrase 1 — standard tuning\ne|-----0-----|-----------|\nB|---1---1---|---3-------|\nG|--0-----0--|--2--------|\nD|-2---------|-----------|\nA|3----------|-----------|\nE|-----------|-----------|';
const SMOKE_PLAN = { tasks: [
  { title: 'Listen to the guitar clip', detail: 'Identify tuning and phrase boundaries. Do not write files; the writer produces tablature.md.', role: 'ear', dependsOn: [], requiresAudio: true, verify: { kind: 'artifact', path: 'tablature.md' } },
  { title: 'Transcribe the riff', detail: 'Return string/fret candidates, rhythm and techniques for each phrase as your reply.', role: 'ear', dependsOn: ['Listen to the guitar clip'], requiresAudio: true },
  { title: 'Write tablature.md', detail: 'Materialize tablature.md from the transcription.', role: 'pen', dependsOn: ['Transcribe the riff'] },
  { title: 'Proof-listen tablature.md', detail: 'Compare tablature.md with the clip and list corrections to apply.', role: 'ear', dependsOn: ['Write tablature.md'], requiresAudio: true },
  { title: 'Apply corrections to tablature.md', detail: 'Apply the proof-listen corrections to the same file.', role: 'pen', dependsOn: ['Proof-listen tablature.md'] },
  { title: 'Document transcription choices', detail: 'Summarize the choices made.', role: 'doc', dependsOn: ['Apply corrections to tablature.md'] },
] };
const crew = () => [
  role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }),
  role('ear', 'gpt', 'gpt-audio-1.5', { canWrite: true }),
  role('gem', 'gemini', 'gemini-3.8-flash'),
  role('pen', 'xai', 'grok-4.6'),
  role('doc', 'kimi', 'kimi-k2.6', { canWrite: false }),
];
function tabJob() {
  const j = newJob('Tab smoke', '', 'Transcribe the selected guitar clip into tablature.', { output: 'job', maxParallel: 2, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  /* v6.6.6.9 WS-A — Tablature semantics apply because this IS the Tablature benchmark (host-owned identity), never because the goal mentions tablature. */
  j.benchmarkId = 'tablature';
  j.roles = crew();
  j.settings.audioSource = { name: 'riff.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 9, originalBase64: 'T1JJRw==', payloadBase64: 'U0VMRUNURUQ=',
    startSeconds: 2, endSeconds: 42, materialized: true, path: 'clips/riff.wav', containedPath: 'clips/riff.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64), normalizedFormat: 'wav-pcm16', materializer: 'web-audio' } as never;
  setJobs(prev => [...prev, j]);
  return j.id;
}
const T = (id: string, title: string) => J(id).tasks.find(t => t.title === title)!;

let jobId = '';
await provesAsync({ claim: 'tablature.analysis_vs_deliverable', id: 'v6665.a.plan_obligations', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts planJob → separateAnalysisObligations → routing → designation' }, async () => {
  jobId = tabJob();
  // Precondition that made the v6.6.6.4 bug possible: a SECOND audio worker that can write.
  const gem = J(jobId).roles.find(r => r.id === 'gem')!;
  assert.ok(eligibleAudioWorkers([gem]).length === 1, 'Gemini is an eligible Hub audio worker');
  await planJob(scriptedEngine({ plan: SMOKE_PLAN }).deps, jobId);
  for (const title of ['Listen to the guitar clip', 'Transcribe the riff', 'Proof-listen tablature.md']) {
    const t = T(jobId, title);
    assert.equal(t.roleId, 'ear', `${title}: GPT-Audio stays on the listening task`);
    assert.equal(t.listenOnly, true, `${title}: analysis is listen-only`);
    assert.equal(t.expectedArtifact, undefined, `${title}: owes no file`);
    assert.ok(!(t.checks ?? []).some(c => c.kind === 'artifact' || c.kind === 'project-file'), `${title}: no file check`);
    assert.equal(workerFitness(J(jobId).roles.find(r => r.id === 'ear')!, { audio: true, textOnly: false, write: false, tools: [], structuredOutput: false }).fit, 'proven');
  }
  assert.ok(!(J(jobId).planNormalizations ?? []).some(n => n.requestedRoleId === 'ear'), 'no listening task was reassigned away from GPT-Audio');
  assert.ok((J(jobId).planWarnings ?? []).some(w => /is audio analysis, so it owes transcription evidence, not a file; its tablature\.md check belongs to the writer/.test(w)), 'the moved check is disclosed');
  const writer = T(jobId, 'Write tablature.md'), fixer = T(jobId, 'Apply corrections to tablature.md');
  assert.deepEqual(writer.expectedArtifact, { kind: 'file', path: 'tablature.md', shape: 'tablature', required: true, authority: 'job' }, 'the writer alone owes tablature.md');
  assert.deepEqual(fixer.expectedArtifact, writer.expectedArtifact, 'the correction task owes the SAME file');
  assert.equal(T(jobId, 'Document transcription choices').expectedArtifact, undefined);
  assert.deepEqual(planApprovalBlockers(J(jobId)), []);
});

await provesAsync({ claim: 'tablature.analysis_vs_deliverable', id: 'v6665.a.run_pipeline', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts runJob specialist → writer → proof-listen → same-file correction' }, async () => {
  approvePlanRevision(jobId);
  const seen: Record<string, { text: string; audio: boolean }> = {};
  const eng = scriptedEngine({ tasks: {
    'Listen to the guitar clip': () => 'Standard tuning; two phrases.',
    'Transcribe the riff': () => 'EVIDENCE: e0 B1 G0 D2 A3 | bar 2 B3 (uncertain)',
    'Write tablature.md': async (tool: ToolCall) => { await tool('write_file', { name: 'tablature.md', content: TAB, why: 'from evidence' }); return 'wrote'; },
    'Proof-listen tablature.md': () => 'CORRECTION: bar 2 B string fret 1.',
    'Apply corrections to tablature.md': async (tool: ToolCall) => { await tool('edit_file', { name: 'tablature.md', diff: '@@\n-B|---1---1---|---3-------|\n+B|---1---1---|---1-------|', why: 'fix' }); return 'applied'; },
    'Document transcription choices': () => 'Documented.',
  } });
  const orig = eng.deps.runTurn;
  eng.deps.runTurn = async (a: never) => {
    const c = (a as { messages: Array<{ content: unknown }> }).messages[0].content;
    const text = typeof c === 'string' ? c : (c as Array<{ text?: string }>).map(p => p.text ?? '').join('\n');
    const title = /YOUR TASK: (.*)/.exec(text)?.[1]?.trim();
    if (title) seen[title] = { text, audio: Array.isArray(c) && (c as Array<{ type?: string }>).some(p => p.type && p.type !== 'text') };
    return orig(a);
  };
  await runJob(eng.deps, jobId);
  await until(() => !isJobBusy(jobId) && J(jobId).status !== 'running', 'run settles', 8000);
  assert.equal(seen['Listen to the guitar clip'].audio, true);
  assert.match(seen['Write tablature.md'].text, /EVIDENCE: e0 B1/, 'the writer consumes the transcription evidence');
  assert.equal(seen['Write tablature.md'].audio, false);
  assert.equal(seen['Proof-listen tablature.md'].audio, true, 'proof-listen gets the clip…');
  assert.match(seen['Proof-listen tablature.md'].text, /tablature\.md \(current\)[\s\S]*B\|---1---1---\|---3/, '…and the current tablature.md');
  const writer = T(jobId, 'Write tablature.md'), fixer = T(jobId, 'Apply corrections to tablature.md');
  assert.equal(fixer.artifactStatus?.revision, 2);
  assert.equal(fixer.artifactStatus?.previousSha256, writer.artifactStatus?.contentSha256, 'a new revision of the SAME file');
  const files = (await listJobFiles(jobId)).filter(f => f.role !== 'input').map(f => f.name);
  assert.deepEqual(files, ['tablature.md'], 'no side-file');
  assert.deepEqual(unsatisfiedArtifactExpectations(J(jobId)), []);
  assert.equal(deriveJobPhase(J(jobId)), 'complete');
});

finishEvidenceSuite('v6.6.6.5 Gate A — tablature analysis vs deliverable obligations');
