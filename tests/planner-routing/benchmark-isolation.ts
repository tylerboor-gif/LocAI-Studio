// v6.6.6.9 WS-A — benchmarks exercise the Hub; they do not define it.
// Regression matrix through the REAL planJob / runJob path (fixture seat only).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, benchmarkAdapter, BUILT_IN_JOB_PRESETS, type HubJob, type HubTask } from '../../src/utils/hub';
import { effectiveChecks } from '../../src/utils/hubLifecycle';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { role, scriptedEngine, until } from '../support/fixtures';
import { provesAsync, proves, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { readFileSync } from 'node:fs';
import { registeredBenchmarkAdapters, benchmarkAdapterById } from '../../src/utils/benchmarkAdapters';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string): HubJob => getJobs().find(j => j.id === id)!;
const preset = (b: string) => BUILT_IN_JOB_PRESETS.find(p => p.benchmark === b)!;
function job(name: string, goal: string, benchmark?: string, audio = false): HubJob {
  const p = benchmark ? preset(benchmark) : undefined;
  const j = newJob(name, '', goal, { output: 'job', reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 0 } as never);
  if (p) { j.presetName = p.name; j.benchmarkId = p.benchmark; }
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('impl', 'kimi', 'kimi-k3'), role('ear', 'gpt', 'gpt-audio-1.5')];
  if (audio) j.settings.audioSource = { name: 'clip.wav', mimeType: 'audio/wav', format: 'wav', durationSeconds: 60, originalBytes: 9, originalBase64: 'T1JJRw==', payloadBase64: 'U0VMRUNURUQ=', startSeconds: 2, endSeconds: 22, materialized: true, path: 'clips/clip.wav', containedPath: 'clips/clip.wav', clipSha256: 'c'.repeat(64), sourceSha256: 's'.repeat(64), normalizedFormat: 'wav-pcm16', materializer: 'web-audio' } as never;
  setJobs(prev => [...prev, j]);
  return j;
}
const allChecks = (j: HubJob) => j.tasks.flatMap(t => effectiveChecks(j, t));
const benchmarkChecks = (j: HubJob) => allChecks(j).filter(c => (c as { benchmark?: string }).benchmark || c.kind === 'specialist-evidence');

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.chess_never_gets_odd_meter', evidence: 'production-behavior', sourceRef: 'planJob → parsePlanChecks (strip + correction) → effectiveChecks (Task Inspector)' }, async () => {
  const j = job('Chess', preset('chess-vs-grok').goal, 'chess-vs-grok');
  // The v6.6.6.8 defect: the Lead copied the planner example and emitted benchmark:"odd-meter".
  await planJob(scriptedEngine({ plan: { tasks: [{ title: 'Build Chess vs Grok', detail: 'index.html, chess.js', role: 'impl', dependsOn: [], verify: { interactiveWeb: true, entry: 'index.html', benchmark: 'odd-meter' } }] } }).deps, j.id);
  const p = J(j.id);
  assert.deepEqual(benchmarkChecks(p), [], 'no Odd Meter (or any foreign) verifier in the effective contract the Inspector shows');
  assert.deepEqual(effectiveChecks(p, p.tasks[0]).filter(c => c.kind === 'interactive-web').map(c => ({ ...c })), [{ kind: 'interactive-web', entry: 'index.html' }], 'only the GENERIC interactive-web contract');
  assert.ok((p.planWarnings ?? []).some(w => /removed model-proposed benchmark verifier "odd-meter".*this job's benchmark \(chess-vs-grok\)/.test(w)), 'the correction is recorded before approval');
});

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.chess_never_gets_tablature', evidence: 'production-behavior', sourceRef: 'planJob adapter gate (tablature split/obligation) + effectiveChecks specialist-evidence gate' }, async () => {
  const j = job('Chess with audio', 'Build a chess artifact; also listen to the clip and describe the opening commentary.', 'chess-vs-grok', true);
  await planJob(scriptedEngine({ plan: { tasks: [
    { title: 'Listen to the commentary clip', detail: 'Describe what the commentator says. Do not write files.', role: 'ear', dependsOn: [], requiresAudio: true },
    { title: 'Write tablature.md', detail: 'Write tablature.md from the listening notes.', role: 'impl', dependsOn: ['Listen to the commentary clip'], verify: { interactiveWeb: true, benchmark: 'tablature' } },
  ] } }).deps, j.id);
  const p = J(j.id);
  assert.deepEqual(benchmarkChecks(p), [], 'no guitar-evidence check and no tablature validator on a Chess job');
  assert.ok(!p.tasks.some(t => t.expectedArtifact?.shape === 'tablature'), 'no tablature.md obligation stamped');
  assert.ok((p.planWarnings ?? []).some(w => /removed model-proposed benchmark verifier "tablature"/.test(w)));
});

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.adapters_authoritative', evidence: 'production-behavior', sourceRef: 'active benchmark adapters (odd-meter producer checks, tablature obligation + evidence)' }, async () => {
  const om = job('Odd Meter', preset('odd-meter').goal, 'odd-meter');
  await planJob(scriptedEngine({ plan: { tasks: [{ title: 'Build the visualizer', detail: 'index.html + app.js', role: 'impl', dependsOn: [] }] } }).deps, om.id);
  assert.ok(allChecks(J(om.id)).some(c => c.kind === 'interactive-web' && (c as { benchmark?: string }).benchmark === 'odd-meter'), 'Odd Meter receives ITS adapter checks');
  const tab = job('Tablature', preset('tablature').goal, 'tablature', true);
  await planJob(scriptedEngine({ plan: { tasks: [
    { title: 'Transcribe selected guitar passage', detail: 'Return evidence. Do not write files.', role: 'ear', dependsOn: [], requiresAudio: true },
    { title: 'Write tablature.md', detail: 'Materialize tablature.md.', role: 'impl', dependsOn: ['Transcribe selected guitar passage'] },
  ] } }).deps, tab.id);
  const t = J(tab.id);
  assert.equal(t.tasks.find(x => x.title === 'Write tablature.md')!.expectedArtifact?.shape, 'tablature', 'Tablature receives ITS obligation');
  assert.ok(effectiveChecks(t, t.tasks.find(x => x.listenOnly)!).some(c => c.kind === 'specialist-evidence'), 'and ITS evidence check');
});

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.generic_gets_generic_only', evidence: 'production-behavior', sourceRef: 'isOddMeterJob / activeBenchmarkId host-owned; effectiveChecks' }, async () => {
  const site = job('My site', 'Build an interactive odd-time visualizer/metronome web page for my band.');
  assert.equal(benchmarkAdapter(site), undefined, 'goal text never makes a job any benchmark (no adapter)');
  await planJob(scriptedEngine({ plan: { tasks: [{ title: 'Build the visualizer', detail: 'index.html', role: 'impl', dependsOn: [], verify: { interactiveWeb: true, entry: 'index.html' } }] } }).deps, site.id);
  assert.deepEqual(benchmarkChecks(J(site.id)), [], 'a generic website receives no named benchmark validator');
  const pod = job('Podcast notes', 'Listen to this podcast clip and summarize it. Mentions guitar tablature in passing.', undefined, true);
  await planJob(scriptedEngine({ plan: { tasks: [{ title: 'Listen to the podcast clip', detail: 'Summarize. Do not write files.', role: 'ear', dependsOn: [], requiresAudio: true }] } }).deps, pod.id);
  assert.deepEqual(benchmarkChecks(J(pod.id)), [], 'a generic audio task is never judged by guitar semantics');
});

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.runtime_refuses_mismatch', evidence: 'production-behavior', sourceRef: 'runTaskChecks interactive-web: benchmark validator only for the ACTIVE benchmark' }, async () => {
  // A legacy saved plan (pre-v6.6.6.9) still carrying a foreign benchmark check on a Chess job.
  const j = job('Legacy chess', preset('chess-vs-grok').goal, 'chess-vs-grok');
  j.tasks = [{ id: 'b', title: 'Build', detail: 'site', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web', entry: 'index.html', benchmark: 'odd-meter' }] } as HubTask];
  j.status = 'planned'; setJobs(prev => prev.map(x => x.id === j.id ? j : x)); approvePlanRevision(j.id);
  const eng = scriptedEngine({ tasks: { Build: async tool => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'x' }); return 'ok'; } } });
  await runJob(eng.deps, j.id);
  await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'settles', 8000);
  const results = J(j.id).tasks[0].checkResults ?? [];
  assert.ok(results.some(r => r.target === 'benchmark validator' && !r.passed && /Refused to run the "odd-meter" benchmark validator: this job's benchmark is chess-vs-grok/.test(r.detail ?? '')), 'the mismatched validator is REFUSED, never executed');
  assert.ok(!results.some(r => /odd-meter marker|meter|tempo/i.test(r.target ?? '')), 'no Odd Meter marker check ran');
});

await provesAsync({ claim: 'hub.benchmark_isolation', id: 'v6669.a.planner_prompt_generic', evidence: 'production-behavior', sourceRef: 'hub.planJob planner prompt as sent' }, async () => {
  const j = job('Generic prompt', 'Build a small web page.');
  const eng = scriptedEngine({ plan: { tasks: [{ title: 'Build', detail: 'x', role: 'impl', dependsOn: [] }] } });
  await planJob(eng.deps, j.id);
  const prompt = JSON.stringify(eng.calls.map(c => c.args.messages));
  assert.doesNotMatch(prompt, /odd-meter|"benchmark"\s*:|tablature|chess|behold/i, 'the generic planner prompt teaches no benchmark literal');
});

proves({ claim: 'hub.benchmark_isolation', id: 'reissue.b.adapters_registered', evidence: 'production-behavior', sourceRef: 'benchmarkAdapters registry ← ./benchmarkAdapters/*' }, () => {
  assert.deepEqual(registeredBenchmarkAdapters(), ['odd-meter', 'tablature'], 'specialist semantics live in adapters');
  assert.equal(benchmarkAdapterById('odd-meter')!.producerRule, 'deepest-writer');
  assert.equal(benchmarkAdapterById('tablature')!.specialistEvidence, true);
  assert.equal(benchmarkAdapterById('chess-vs-grok'), undefined, 'Chess needs no Hub-side specialist semantics (its runtime contract is benchmark DATA)');
});

provesStatic({ claim: 'hub.benchmark_isolation_static', id: 'reissue.b.generic_hub_names_no_benchmark', sourceRef: 'src/utils/{hub,hubLifecycle,specialistEvidence,hubRepair}.ts' }, () => {
  for (const f of ['src/utils/hub.ts', 'src/utils/hubLifecycle.ts', 'src/utils/specialistEvidence.ts', 'src/utils/hubRepair.ts']) {
    const code = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    const hits = [...code.matchAll(/(?:===?|!==?)\s*'(odd-meter|tablature|chess-vs-grok|behold-seven-beat|tiny-stateful-website)'|'(odd-meter|chess-vs-grok|behold-seven-beat|tiny-stateful-website)'/g)].map(m => m[0]);
    assert.deepEqual(hits, [], `${f} names no benchmark (found ${hits.join(', ')})`);
    assert.doesNotMatch(code, /isOddMeterJob|oddMeterProductionChecks|splitListenAndWrite|taskOwnsTablatureArtifact|checkOddMeterBenchmark/, `${f}: specialist functions moved to adapters`);
    assert.doesNotMatch(code, /shape\?: 'tablature'/, `${f}: no benchmark name in core types (final recovery G2)`);
  }
  {
    const lib = readFileSync('src/utils/artifactChecks.ts', 'utf8');
    assert.doesNotMatch(lib, /oddMeterTaskChecks/, 'the dead Odd Meter task-check remnant is gone (final recovery G2)');
  }
});

finishEvidenceSuite('v6.6.6.9 WS-A — benchmark isolation matrix');
