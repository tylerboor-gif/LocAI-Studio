// v6.6.6.6 Gate C — `$0` canary: behold · seven-beat SVG, plus the canonical
// benchmark contract's own guarantees (planned benchmarks are not runnable; the
// provenance assertion really fails when a provider call is attempted).
import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobBusy,
  BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, roleFromPreset, type HubJob,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newProject } from '../../src/utils/projectChat';
import { BENCHMARKS, benchmarkById, benchmarkForJob, runnableBenchmark, launchableBenchmarks, RETIRED_BUILT_IN_PRESETS } from '../../src/data/benchmarks';
import { until } from '../support/fixtures';
import { fixtureSeat, assertFixtureProvenance } from '../support/canary';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setJobs([]);
const project = newProject('Behold canary'); setProjects([project]);
const bm = benchmarkById('behold-seven-beat')!;
const preset = BUILT_IN_JOB_PRESETS.find(p => p.benchmark === bm.id)!;
const MODEL: Record<string, string> = { anthropic: 'claude-sonnet-5', gpt: 'gpt-6-luna', gemini: 'gemini-3.8-flash', kimi: 'kimi-k3' };
const svg = (beats: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 100"><title>7/8 as 2+2+3</title>${Array.from({ length: beats }, (_, i) => `<circle data-beat="${i + 1}" cx="${50 + i * 90}" cy="50" r="${[0, 2, 4].includes(i) ? 18 : 10}"/>`).join('')}</svg>`;

async function runBehold(beats: number, maxRepairs = 0, fetchInTurn = false) {
  const j = newJob(preset.name, project.id, preset.goal, { ...preset.settings, jobCeilingUsd: 0, maxRepairs, reviewPolicy: 'off', reviewGate: false } as never);
  j.presetName = preset.name; j.benchmarkId = preset.benchmark;
  j.roles = preset.crew.map(n => { const rp = BUILT_IN_ROLE_PRESETS.find(r => r.name === n)!; return roleFromPreset(rp, MODEL[rp.provider]); });
  setJobs(prev => [...prev, j]);
  const impl = j.roles.find(r => r.name === 'Implementer')!;
  const seat = fixtureSeat({
    plan: { tasks: [{ title: 'Draw SEVEN_BEAT.svg', detail: 'Write SEVEN_BEAT.svg with seven data-beat markers.', role: impl.id, dependsOn: [] }] },
    tasks: { 'Draw SEVEN_BEAT.svg': async tool => {
      if (fetchInTurn) { try { await fetch('https://api.example.invalid/v1/messages'); } catch { /* blocked */ } }
      await tool('write_file', { name: 'SEVEN_BEAT.svg', content: svg(beats), why: 'benchmark' }); return 'drawn';
    } },
  });
  await planJob(seat.deps, j.id);
  approvePlanRevision(j.id);
  await runJob(seat.deps, j.id);
  const get = (): HubJob => getJobs().find(x => x.id === j.id)!;
  await until(() => !isJobBusy(j.id) && get().status !== 'running', 'run settles', 8000);
  return { job: get(), seat };
}

await provesAsync({ claim: 'benchmark.canary_behold', id: 'v6666.c.behold_canary', evidence: 'production-behavior', sourceRef: 'hub.ts planJob → benchmarkForJob producer checks → runJob verification' }, async () => {
  const { job, seat } = await runBehold(7);
  const producer = job.tasks.find(t => t.title === 'Draw SEVEN_BEAT.svg')!;
  assert.deepEqual(producer.checks?.filter(c => c.kind !== 'acceptance').map(c => ({ ...c, path: c.path })).map(c => c.kind + ':' + (c.countRegex ?? c.regex ?? c.notRegex ?? '')),
    bm.producer!.checks.map(c => c.kind + ':' + (c.countRegex ?? c.regex ?? c.notRegex ?? '')), 'producer checks come from the canonical contract');
  assert.equal(producer.verification, 'passed', 'seven beats pass the production verifier');
  assert.equal(benchmarkForJob(job)?.id, bm.id);
  assertFixtureProvenance(seat.provenance(), job, { plan: true, minTasks: 1 });
});

await provesAsync({ claim: 'benchmark.canary_behold', id: 'v6666.c.behold_canary_fails_honestly', evidence: 'production-behavior', sourceRef: 'hub.ts runJob verification (countRegex 7)' }, async () => {
  const { job } = await runBehold(6);
  assert.equal(job.tasks.find(t => t.title === 'Draw SEVEN_BEAT.svg')!.verification, 'failed', 'six beats fail — the canary measures plumbing honestly, not optimistically');
  assert.notEqual(job.status, 'done');
});

await provesAsync({ claim: 'benchmark.canary_provenance', id: 'v6666.c.provenance_bites', evidence: 'production-behavior', sourceRef: 'tests/support/canary.ts fetch spy + assertFixtureProvenance' }, async () => {
  const { job, seat } = await runBehold(7, 0, true);
  assert.equal(seat.provenance().providerCalls, 1, 'the spy counted the attempted provider call');
  assert.throws(() => assertFixtureProvenance(seat.provenance(), job, { plan: true, minTasks: 1 }), /zero provider calls/);
});

proves({ claim: 'benchmark.contract_canonical', id: 'v6666.c.planned_not_runnable', evidence: 'production-behavior', sourceRef: 'data/benchmarks.ts runnableBenchmark / launchableBenchmarks → hub.ts BUILT_IN_JOB_PRESETS' }, () => {
  /* v6.6.6.8 — Chess vs Grok became the ACTIVE Runtime II benchmark; Real Website stays planned. */
  for (const id of ['real-website']) {
    assert.equal(benchmarkById(id)?.status, 'planned');
    assert.equal(runnableBenchmark(id), undefined, `${id} is refused`);
    assert.equal(benchmarkForJob({ benchmarkId: id }), undefined, `a job stamped ${id} does not run as that benchmark`);
    assert.ok(!BUILT_IN_JOB_PRESETS.some(p => p.benchmark === id), `${id} generates no Hub preset`);
  }
  // Every generated benchmark preset is exactly its definition's launch block.
  assert.deepEqual(BUILT_IN_JOB_PRESETS.filter(p => p.benchmark).map(p => p.benchmark).sort(), launchableBenchmarks().map(b => b.id).sort());
  assert.deepEqual(BENCHMARKS.filter(b => b.status === 'active').map(b => b.id).sort(), ['behold-seven-beat', 'chess-vs-grok', 'odd-meter', 'tablature', 'tiny-stateful-website']);
});

proves({ claim: 'benchmark.presets_rationalized', id: 'v6666.c.preset_set', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts BUILT_IN_JOB_PRESETS' }, () => {
  const names = BUILT_IN_JOB_PRESETS.map(p => p.name);
  for (const keep of ['Build LocAI from Plan', 'Repair Ticket Backlog', 'Model Integration', 'Debug this', 'Build plan']) assert.ok(names.includes(keep), keep);
  for (const r of RETIRED_BUILT_IN_PRESETS) assert.ok(!BUILT_IN_JOB_PRESETS.some(p => p.id === r.id || p.name === r.name), `${r.name} retired`);
  assert.equal(BUILT_IN_JOB_PRESETS.filter(p => p.benchmark).length, 5, 'behold, odd-meter, tiny website, Chess vs Grok and (v6.6.6.9) Tablature are labelled Benchmarks');
});

finishEvidenceSuite('v6.6.6.6 Gate C — Behold canary, canonical benchmark contract, preset rationalization');
