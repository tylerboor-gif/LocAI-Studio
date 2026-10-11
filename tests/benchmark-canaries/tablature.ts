// v6.6.6.6 Gate C — `$0` canary: Tablature benchmark plumbing.
// fixture transcript → writer materializes tablature.md → proof-listen receives
// the CURRENT file → correction edits the SAME file. Only model output is a
// fixture; the provenance assertion proves zero provider calls.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { listJobFiles } from '../../src/utils/jobFiles';
import { benchmarkById } from '../../src/data/benchmarks';
import { role, until } from '../support/fixtures';
import { fixtureSeat, assertFixtureProvenance } from '../support/canary';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const bm = benchmarkById('tablature')!;
const TAB = 'Phrase 1 — standard tuning\ne|-----0-----|-----------|\nB|---1---1---|---3-------|\nG|--0-----0--|--2--------|\nD|-2---------|-----------|\nA|3----------|-----------|\nE|-----------|-----------|';
const FIXED = TAB.replace('B|---1---1---|---3-------|', 'B|---1---1---|---1-------|');
const TRANSCRIPT = 'Standard tuning. Bar 1: e0 B1 G0 D2 A3. Bar 2: B3 (uncertain), G2.';

await provesAsync({ claim: 'benchmark.canary_tablature', id: 'v6666.c.tablature_canary', evidence: 'production-behavior', sourceRef: 'hub.ts planJob (obligation split) → runJob → proof-listen current file → same-file edit' }, async () => {
  const j = newJob('Tablature canary', '', 'Transcribe the selected guitar clip into tablature.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  j.benchmarkId = bm.id;
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('ear', 'gpt', 'gpt-audio-1.5', { canWrite: true }), role('pen', 'xai', 'grok-4.7')];
  j.settings.audioSource = { name: 'riff.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 9, originalBase64: 'T1JJRw==', payloadBase64: 'U0VMRUNURUQ=',
    startSeconds: 2, endSeconds: 42, materialized: true, path: 'clips/riff.wav', containedPath: 'clips/riff.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64), normalizedFormat: 'wav-pcm16', materializer: 'web-audio' } as never;
  setJobs(prev => [...prev, j]);
  let proofPrompt = '';
  const seat = fixtureSeat({
    plan: { tasks: [
      { title: 'Transcribe selected guitar passage', detail: 'Return evidence as your reply. Do not write files.', role: 'ear', dependsOn: [], requiresAudio: true },
      { title: 'Write tablature.md', detail: 'Materialize tablature.md from the transcription.', role: 'pen', dependsOn: ['Transcribe selected guitar passage'] },
      { title: 'Proof-listen tablature.md', detail: 'Compare tablature.md with the clip and list corrections.', role: 'ear', dependsOn: ['Write tablature.md'], requiresAudio: true },
      { title: 'Apply corrections to tablature.md', detail: 'Apply the corrections to the same file.', role: 'pen', dependsOn: ['Proof-listen tablature.md'] },
    ] },
    tasks: {
      'Transcribe selected guitar passage': () => TRANSCRIPT,
      'Write tablature.md': async tool => { await tool('write_file', { name: 'tablature.md', content: TAB, why: 'from transcript' }); return 'wrote'; },
      'Proof-listen tablature.md': (_tool, user) => { proofPrompt = user; return 'CORRECTION: bar 2 B string fret 1.'; },
      'Apply corrections to tablature.md': async tool => { await tool('edit_file', { name: 'tablature.md', diff: '@@\n-B|---1---1---|---3-------|\n+B|---1---1---|---1-------|', why: 'fix' }); return 'applied'; },
    },
  });
  await planJob(seat.deps, j.id); approvePlanRevision(j.id); await runJob(seat.deps, j.id);
  const get = (): HubJob => getJobs().find(x => x.id === j.id)!;
  await until(() => !isJobBusy(j.id) && get().status !== 'running', 'run settles', 8000);
  const job = get();
  assert.ok(job.tasks.length >= bm.topology.minTasks, 'the benchmark topology is met');
  assert.ok(proofPrompt.includes('e|-----0-----|'), 'proof-listen received the current tablature.md contents');
  const files = (await listJobFiles(j.id)).filter(f => f.name === bm.files[0].path);
  assert.equal(files.length, 1, 'ONE tablature.md'); assert.equal(files[0].text.trim(), FIXED, 'the correction landed in the same file');
  const w = job.tasks.find(t => t.title === 'Write tablature.md')!.artifactStatus!;
  const c = job.tasks.find(t => t.title === 'Apply corrections to tablature.md')!.artifactStatus!;
  assert.equal(c.previousSha256, w.contentSha256, 'correction lineage points at the writer revision');
  assert.equal(c.revision, (w.revision ?? 0) + 1);
  assert.equal(job.status, 'done');
  assertFixtureProvenance(seat.provenance(), job, { plan: true, minTasks: 4 });
});

finishEvidenceSuite('v6.6.6.6 Gate C — $0 Tablature Benchmark canary');
