// v6.6.6.6 Gate J — Decisioning provenance: why is a model in this seat?
// A zero-evidence default must never read as an evidence recommendation, and
// Benchmark presets say how their initial crew is chosen.
import '../support/setup';
import { role, scriptedEngine, openTeam } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, roleFromPreset, BUILT_IN_ROLE_PRESETS, BUILT_IN_JOB_PRESETS, type HubEngineDeps } from '../../src/utils/hub';
import { roleSelectionBasis, recommendationBasis } from '../../src/utils/roleProvenance';
import { benchmarkById } from '../../src/data/benchmarks';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
const lead = BUILT_IN_ROLE_PRESETS.find(p => p.kind === 'lead')!;

proves({ claim: 'decisioning.provenance', id: 'v6666.j.bases_stamped', evidence: 'production-behavior', sourceRef: 'hub.roleFromPreset + roleProvenance.recommendationBasis/roleSelectionBasis' }, () => {
  assert.equal(roleSelectionBasis(roleFromPreset({ ...lead, model: 'claude-opus-5-5' })).basis, 'preset-seed', 'a preset that names the model seeds it');
  const filled = roleFromPreset({ ...lead, model: '' }, 'claude-sonnet-5');
  assert.equal(roleSelectionBasis(filled).basis, 'no-evidence-default', 'an empty preset seat filled by a catalog default is NOT evidence');
  assert.equal(roleSelectionBasis(filled).label, 'Default · no evidence');
  // Decisioning: evidence only when observed tasks back it.
  const zero = recommendationBasis({ id: 'rec:code:openai:gpt-6-sol', evidenceTasks: 0 });
  const real = recommendationBasis({ id: 'rec:code:openai:gpt-6-sol', evidenceTasks: 7 });
  assert.equal(zero.selectionBasis, 'no-evidence-default', 'a top-ranked candidate with zero observed tasks is a default');
  assert.match(zero.selectionDetail, /NO observed tasks/);
  assert.equal(real.selectionBasis, 'evidence-recommendation'); assert.match(real.selectionDetail, /7 observed tasks/);
  assert.equal(roleSelectionBasis(roleFromPreset({ ...lead, model: 'gpt-6-sol', ...zero })).basis, 'no-evidence-default', 'a saved preset keeps the stamped basis');
  assert.equal(roleSelectionBasis(roleFromPreset({ ...lead, model: 'gpt-6-sol', ...real })).basis, 'evidence-recommendation');
  assert.equal(roleSelectionBasis({ model: 'x', selectionBasis: 'capability-fallback' }).label, 'Capability fallback');
});

proves({ claim: 'decisioning.provenance', id: 'v6666.j.legacy_origin_unknown', evidence: 'production-behavior', sourceRef: 'roleProvenance.roleSelectionBasis (no stored reason → legacy-unknown)' }, () => {
  // Roles saved before v6.6.6.6 carry NO stored reason. None of these clues is
  // allowed to become a guess — not a preset name, a stale recommendation id,
  // an override flag, or a model that matches today's preset.
  for (const legacy of [
    { model: 'gpt-6-sol', recommendationId: 'rec:x' },
    { model: 'gpt-6-sol', recommendationId: 'rec:x', userOverrode: true },
    { model: 'claude-opus-5-5', preset: 'Lead' },
    { model: lead.model || 'claude-sonnet-5', preset: lead.name },
    { model: 'kimi-k3' },
  ]) {
    const pv = roleSelectionBasis(legacy);
    assert.equal(pv.basis, 'legacy-unknown', JSON.stringify(legacy));
    assert.equal(pv.label, 'Legacy / origin unknown');
    assert.equal(pv.inferred, true);
  }
  assert.match(roleSelectionBasis({ model: 'gpt-6-sol', recommendationId: 'rec:x' }).detail, /not whether evidence backed it/);
});

await provesAsync({ claim: 'decisioning.substitution_is_task_level', id: 'v6666.j.task_level_substitution', evidence: 'production-mount', sourceRef: 'hub.planJob → planNormalizations (requested → substitute → reason) → HubWorkspace Plan corrections; role cards unchanged' }, async () => {
  const ear = { ...role('ear', 'gpt', 'gpt-audio-1.5'), selectionBasis: 'owner-selection' as const };
  const pen = { ...role('pen', 'kimi', 'kimi-k3'), selectionBasis: 'preset-seed' as const };
  const j = newJob('Substitution', '', 'Produce the deliverable.', { output: 'job', reviewPolicy: 'off', reviewGate: false } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), ear, pen];
  setJobs([j]);
  await planJob(scriptedEngine({ plan: { tasks: [{ title: 'Write the notes', detail: 'Write notes.md summarizing the brief.', role: 'ear', dependsOn: [] }] } }).deps, j.id);
  const planned = getJobs().find(x => x.id === j.id)!;
  const n = planned.planNormalizations![0];
  assert.deepEqual([n.taskTitle, n.requestedModel, n.substitutedModel], ['Write the notes', 'gpt-audio-1.5', 'kimi-k3'], 'requested → substitute is kept on the TASK');
  assert.match(n.reason, /audio on every request/);
  // Roles keep their own provenance: the substitution is NOT projected onto a role.
  assert.deepEqual(planned.roles.map(r => r.selectionBasis), [planned.roles[0].selectionBasis, 'owner-selection', 'preset-seed']);
  let r!: TestRenderer.ReactTestRenderer;
  const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); });
  await act(async () => { await new Promise(res => setTimeout(res, 30)); });
  const textOf = (x: TestRenderer.ReactTestInstance | string): string => typeof x === 'string' ? x : x.children.map(textOf).join('');
  const chip = r.root.findAll(x => typeof x.type === 'string' && x.props['data-context-chip'] === 'plan-corrections')[0]
    ?? r.root.findAll(x => x.type === 'button' && /Plan corrections/.test(textOf(x)))[0];
  if (chip?.props.onClick) await act(async () => { chip.props.onClick(); });
  const li = r.root.findAll(x => typeof x.type === 'string' && x.props['data-normalization'] !== undefined)[0];
  assert.ok(li, 'the task-level substitution is visible in Plan corrections');
  assert.match(textOf(li), /Write the notes[\s\S]*gpt-audio-1\.5[\s\S]*→[\s\S]*kimi-k3[\s\S]*audio on every request/, 'requested → substitute → reason');
  const team = r.root.findAll(x => x.type === 'button' && x.props.role === 'tab' && /Team/.test(textOf(x)))[0];
  if (team) await act(async () => { team.props.onClick(); });
  const bases = r.root.findAll(x => typeof x.type === 'string' && x.props['data-role-basis'] !== undefined).map(x => x.props['data-role-basis']);
  assert.ok(!bases.includes('capability-fallback'), 'no role card claims a capability fallback for a task-level substitution');
  r.unmount();
});

proves({ claim: 'decisioning.benchmark_crew', id: 'v6666.j.benchmark_crew_selection', evidence: 'production-behavior', sourceRef: 'data/benchmarks.ts crewSelection → presets' }, () => {
  for (const p of BUILT_IN_JOB_PRESETS.filter(x => x.benchmark)) {
    const b = benchmarkById(p.benchmark)!;
    assert.ok(['hard-seeded', 'owner-selected', 'decisioning-generated'].includes(b.crewSelection), `${p.name} declares its crew selection`);
  }
  assert.equal(benchmarkById('behold-seven-beat')!.crewSelection, 'hard-seeded');
  assert.equal(benchmarkById('tablature')!.crewSelection, 'owner-selected');
});

await provesAsync({ claim: 'decisioning.provenance', id: 'v6666.j.mounted_team', evidence: 'production-mount', sourceRef: 'HubWorkspace Team role card data-role-basis + owner edit stamps owner-selection' }, async () => {
  const j = newJob('Crew', '', 'x', { output: 'job' } as never);
  j.roles = [{ ...roleFromPreset({ ...lead, model: '' }, 'claude-sonnet-5'), id: 'L' }, { ...role('w', 'gpt', 'gpt-6-sol'), selectionBasis: 'evidence-recommendation', selectionDetail: 'Decisioning: 4 observed tasks.' }];
  setJobs([j]);
  let r!: TestRenderer.ReactTestRenderer;
  const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); });
  const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
  await openTeam(r);   // v6.8.7.5 Gate 4 — Team is a sheet (More › Team), not a tab
  await act(async () => { await new Promise(res => setTimeout(res, 30)); });
  const chips = r.root.findAll(n => typeof n.type === 'string' && n.props['data-role-basis'] !== undefined);
  assert.deepEqual(chips.map(c => c.props['data-role-basis']), ['no-evidence-default', 'evidence-recommendation'], 'each seat says why it is there (both reasons were stored)');
  assert.equal(textOf(chips[0]), 'Default · no evidence', 'the default does not look like a recommendation');
  // Owner edits the lead model → owner-selection.
  // v6.8.8.4 Gate D3 (rule 19): the Team seat's model is the shared Select (HubSeatChooser), not a native select; call its onChange(value).
  const select = r.root.findAll(n => typeof n.type !== 'string' && n.props?.label === 'Model' && n.props.value === 'claude-sonnet-5' && typeof n.props.onChange === 'function')[0];
  assert.ok(select, "the Lead's Model Select is mounted");
  await act(async () => { select.props.onChange('claude-opus-5-5'); });
  const L = getJobs().find(x => x.id === j.id)!.roles.find(x => x.id === 'L')!;
  assert.equal(L.selectionBasis, 'owner-selection', 'changing the model stamps your choice');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.6 Gate J — Decisioning provenance');
