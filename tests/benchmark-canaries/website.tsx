// v6.6.6.6 Gate C — `$0` canary: Tiny stateful website benchmark.
// Launched from the canonical benchmark definition through the real Hub path
// (planJob → runJob → verification → artifact finalization). Only model output
// is a fixture; the provenance assertion proves zero provider calls.
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords,
  BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, roleFromPreset, type HubJob,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { manifestFromNote } from '../../src/utils/interactiveArtifact';
import { handleArtifactStateRequest, ARTIFACT_BRIDGE_PROTOCOL } from '../../src/utils/artifactRuntimeState';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { benchmarkById } from '../../src/data/benchmarks';
import { until } from '../support/fixtures';
import { fixtureSeat, assertFixtureProvenance } from '../support/canary';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const bm = benchmarkById('tiny-stateful-website')!;
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === bm.id)!;
export const CANARY_MODEL: Record<string, string> = { anthropic: 'claude-sonnet-5', gpt: 'gpt-6-luna', gemini: 'gemini-3.8-flash', kimi: 'kimi-k3', xai: 'grok-4.7' };

await provesAsync({ claim: 'benchmark.canary_website', id: 'v6666.c.website_canary', evidence: 'production-behavior', sourceRef: 'data/benchmarks.ts → hub.ts benchmarkPreset → planJob → runJob → finalizeStandaloneInteractiveArtifact' }, async () => {
  assert.ok(preset, 'the Hub preset is generated from the canonical definition');
  assert.equal(preset.goal, bm.launch!.goal, 'the preset carries the canonical goal, not a copy');
  const j = newJob(preset.name, '', preset.goal, { ...preset.settings, jobCeilingUsd: 0 });
  j.presetName = preset.name; j.benchmarkId = preset.benchmark;
  j.roles = preset.crew.map(n => { const rp = BUILT_IN_ROLE_PRESETS.find(r => r.name === n)!; return roleFromPreset(rp, CANARY_MODEL[rp.provider]); });
  setJobs(prev => [...prev, j]);
  const impl = j.roles.find(r => r.name === 'Implementer')!;
  const seat = fixtureSeat({
    plan: { tasks: [{ title: 'Build the site', detail: 'index.html, styles.css, app.js via write_file.', role: impl.id, dependsOn: [], verify: { kind: 'interactive-web' } }] },
    tasks: { 'Build the site': async tool => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'site' }); return 'site written'; } },
  });
  await planJob(seat.deps, j.id);
  approvePlanRevision(j.id);
  await runJob(seat.deps, j.id);
  const get = (): HubJob => getJobs().find(x => x.id === j.id)!;
  await until(() => !isJobBusy(j.id) && get().status !== 'running', 'run settles', 8000);
  const job = get();
  const producer = job.tasks.find(t => t.title === 'Build the site')!;
  assert.equal(producer.verification, 'passed', 'the production interactive-web verifier passed');
  const rec = jobArtifactRecords(job)[0];
  assert.ok(rec && rec.revision === 1, 'one artifact, revision 1');
  for (const f of bm.files) assert.ok(rec.files.includes(f.path), `benchmark file ${f.path} present`);
  const manifest = manifestFromNote(job.artifacts!.find(a => a.id === rec.id)!.note)!;
  assert.deepEqual(manifest.capabilities, bm.runtime!.capabilities, 'declared capabilities = the benchmark runtime contract');
  assert.ok(await loadArtifactSnapshot(rec.id, 1), 'the revision is pinned');
  const req = (capability: 'state.read' | 'state.write', payload?: unknown) => ({ protocol: ARTIFACT_BRIDGE_PROTOCOL, type: 'request', requestId: `r${Math.random()}`, capability, payload }) as never;
  assert.equal((await handleArtifactStateRequest({ request: req('state.write', { value: { count: 3 } }), manifest, artifactId: rec.id, revision: 1 })).ok, true);
  const back = await handleArtifactStateRequest({ request: req('state.read'), manifest, artifactId: rec.id, revision: 1 });
  assert.deepEqual(back.value, { count: 3 }, 'state persists for this revision');
  assertFixtureProvenance(seat.provenance(), job, { plan: true, minTasks: 1 });
});

finishEvidenceSuite('v6.6.6.6 Gate C — $0 Website Benchmark canary');
