// v6.6.6.4 Gate E — per-role parameters reach the REAL production sender.
// runJob → runHubWorkerTurn → resolveHubRequest → resolveProductionRequest →
// deps.runTurn: the args captured at the provider boundary are the wire truth.
import { scriptedEngine, role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act, createElement } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, setRoleModelConfig, planFingerprint,
  type HubTask, type HubRole,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import type { HubRequestedConfig } from '../../src/utils/hubModelContract';
import { RoleModelControls } from '../../src/components/HubRoleControls';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;

/** Run ONE real worker turn for a role and return the args the provider received + the task receipt. */
async function sendFor(provider: string, model: string, cfg: HubRequestedConfig) {
  const j = newJob(`${provider} ${model}`, '', 'Say hi.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  const r: HubRole = { ...role('w', provider, model), requestedModelConfig: cfg };
  const t: HubTask = { id: 'T', title: 'T', detail: 'hi', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 };
  j.roles = [r]; j.tasks = [t];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  const eng = scriptedEngine({});
  await runJob(eng.deps, j.id);
  const call = eng.calls.find(c => c.kind === 'task');
  assert.ok(call, `a provider call happened for ${model}`);
  return { args: call!.args as unknown as Record<string, unknown>, receipt: J(j.id).tasks[0].requestConfig! };
}

await provesAsync({ claim: 'hub.parameter_editing', id: 'v6664.e.wire_multi_provider', evidence: 'wire-request', sourceRef: 'src/utils/hub.ts runHubWorkerTurn → resolveHubRequest → deps.runTurn' }, async () => {
  // Anthropic 5-series: effort honoured, temperature REJECTED by the model → dropped, never sent as claimed.
  let s = await sendFor('anthropic', 'claude-opus-5', { effort: 'max', thinkingMode: 'adaptive', temperature: 0.3 });
  assert.equal(s.args.effort, 'max'); assert.equal(s.args.thinkingMode, 'adaptive');
  assert.ok(s.receipt.dropped.some(d => d.field === 'temperature'), 'rejected temperature is dropped with a reason');
  assert.equal(s.receipt.sent.effort, 'max');

  // OpenAI GPT-5.6: exact six-rung ladder, including Extra.
  s = await sendFor('gpt', 'gpt-5.6-sol', { effort: 'extra' });
  assert.equal(s.args.effort, 'extra');
  s = await sendFor('gpt', 'gpt-5.6-sol', { effort: 'max', temperature: 0.2 });
  assert.equal(s.args.effort, 'max'); assert.equal(s.args.temperature, 1, 'fixed temperature honoured');
  assert.ok(s.receipt.dropped.some(d => d.field === 'temperature' && /own temperature/.test(d.reason)));

  // Kimi K3: temperature fixed at 1; effort off its ladder is refused.
  s = await sendFor('kimi', 'kimi-k3', { temperature: 0.2, effort: 'medium' });
  assert.equal(s.args.temperature, 1);
  assert.ok(s.receipt.dropped.some(d => d.field === 'effort' && /not on this model's ladder/.test(d.reason)));

  // DeepSeek: temperature only with reasoning off — the coupling is enforced both ways.
  s = await sendFor('deepseek', 'deepseek-flash', { effort: 'none', temperature: 0.4 });
  assert.equal(s.args.effort, 'none'); assert.equal(s.args.temperature, 0.4);
  s = await sendFor('deepseek', 'deepseek-flash', { effort: 'high', temperature: 0.4 });
  assert.ok(s.receipt.dropped.some(d => d.field === 'temperature' && /reasoning owns sampling/.test(d.reason)));

  // Haiku 4.5: budget thinking fixes temperature at 1.
  s = await sendFor('anthropic', 'claude-haiku-4-5-20251001', { thinkingMode: 'budget', temperature: 0.5 });
  assert.equal(s.args.thinkingMode, 'budget'); assert.ok(Number(s.args.thinkingBudget) > 0);
  assert.ok(s.receipt.dropped.some(d => d.field === 'temperature' && /fixes temperature at 1/.test(d.reason)));

  // xAI Grok 4.6: both effort and temperature honoured.
  s = await sendFor('xai', 'grok-4.6', { effort: 'extra', temperature: 0.7 });
  assert.equal(s.args.effort, 'extra'); assert.equal(s.args.temperature, 0.7);
  assert.equal(s.receipt.dropped.length, 0);

  // UNKNOWN never becomes silently supported: Kimi K2.6 temperature is unrecorded.
  s = await sendFor('kimi', 'kimi-k2.6', { temperature: 0.3 });
  assert.notEqual(s.args.temperature, 0.3, 'an unknown-support value is not sent');
  assert.ok(s.receipt.dropped.some(d => d.field === 'temperature' && /unknown/.test(d.reason)));
});

proves({ claim: 'hub.parameter_editing', id: 'v6664.e.config_is_execution_policy', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts setRoleModelConfig' }, () => {
  const j = newJob('policy', '', 'x', { output: 'job' } as never);
  j.roles = [role('w', 'xai', 'grok-4.6')];
  j.tasks = [{ id: 'T', title: 'T', detail: 'x', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  setJobs(prev => [...prev, j]); approvePlanRevision(j.id);
  assert.equal(setRoleModelConfig(j.id, 'w', { effort: 'high' }).ok, true);
  const after = J(j.id);
  assert.deepEqual(after.roles[0].requestedModelConfig, { effort: 'high' }, 'persisted on the role');
  assert.equal(planFingerprint(after), after.approvedPlanFingerprint, 'a parameter change does not stale the approved plan');
  assert.ok(!after.planStale);
  setRoleModelConfig(j.id, 'w', { effort: undefined });
  assert.equal(J(j.id).roles[0].requestedModelConfig, undefined, 'clearing every field removes the object');
});

await provesAsync({ claim: 'hub.parameter_editing', id: 'v6664.e.controls_mount', evidence: 'production-mount', sourceRef: 'src/components/HubRoleControls.tsx RoleModelControls' }, async () => {
  const j = newJob('ui', '', 'x', { output: 'job' } as never);
  j.roles = [role('opus', 'anthropic', 'claude-opus-5'), role('k26', 'kimi', 'kimi-k2.6')];
  setJobs(prev => [...prev, j]);
  const render = (roleId: string) => { let r!: TestRenderer.ReactTestRenderer; act(() => { r = TestRenderer.create(createElement(RoleModelControls, { jobId: j.id, role: J(j.id).roles.find(x => x.id === roleId)! })); }); return r; };
  let r = render('opus');
  const radios = () => r.root.findAll(n => n.props.role === 'radio' && typeof n.type === 'string');
  const effortLabels = r.root.findByProps({ 'aria-label': 'Reasoning effort' }).findAll(n => n.props.role === 'radio' && typeof n.type === 'string').map(n => n.props.children);
  assert.deepEqual(effortLabels, ['Low', 'Medium', 'High', 'Extra', 'Max'], 'exact legal ladder, no duplicate default segment (v6.6.6.5 Gate I)');
  const states = () => r.root.findAll(n => typeof n.props['data-control-state'] === 'string' && typeof n.type === 'string').map(n => n.props.children);
  assert.ok(states().includes('Not accepted'), 'Claude 5 temperature is shown as not accepted, not as a slider');
  // Click "Max" → persisted on the role through the production writer.
  const max = radios().find(n => n.props.children === 'Max')!;
  await act(async () => { max.props.onClick(); });
  assert.equal(J(j.id).roles.find(x => x.id === 'opus')!.requestedModelConfig?.effort, 'max');
  r.unmount();
  r = render('k26');
  assert.ok(states().includes('Unknown'), 'unknown support renders Unknown');
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props.type === 'range').length, 0, 'no working temperature control for an unknown');
  r.unmount();
});

finishEvidenceSuite('v6.6.6.4 Gate E — Hub parameter editing');
