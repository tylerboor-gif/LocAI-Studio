// v6.8.2.1 Lane C — Scenario L1: Full Send vs Standard on the REAL Hub path. runJob → shared speaker → inferenceFetch
// (durable budget admission) → native Z.ai wire (network edge replayed). GLM-5.3 has a genuinely Unknown price.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role, connections, until } from '../support/fixtures';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, armFullSend, disarmFullSend, fullSendState, portablePresetSettings, type HubTask } from '../../src/utils/hub';
import { spendingAuthority } from '../../src/utils/fullSendAuthority';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
let zaiCalls = 0;
globalThis.fetch = (async (input: unknown) => {
  if (/zai/.test(String(input))) { zaiCalls++; return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'notes.md written' }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 20 } })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } }); }
  throw new Error(`unexpected ${input}`);
}) as typeof fetch;
const deps = { runTurn: makeRunRoundtableSpeaker({ zaiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never), getConnections: () => connections, onSpend: () => {} };
function job(name: string, ceiling: number) {
  const j = newJob(name, '', 'Write a short note.', { output: 'job', maxParallel: 1, jobCeilingUsd: ceiling, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, fullSend: { armedAt: 1, uncapped: true, uncappedConfirmedAt: 1 } } as never);
  j.roles = [role('pen', 'zai', 'glm-5.3')];
  j.tasks = [{ id: 'T', title: 'Write note', detail: 'Write it', roleId: 'pen', status: 'todo', dependsOn: [], createdBy: 'you', order: 0, spendUsd: 0 } as HubTask];
  setJobs(prev => [...prev, j]); return j.id;
}
await provesAsync({ claim: ['v6821.hub.full_send_single_authority_ui', 'v6821.hub.one_approval_normal_execution', 'v6821.hub.full_send_truthful_receipts'], id: 'v6821.l1.full_send_vs_standard', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'armFullSend → approvePlanRevision binding → runJob → shared speaker → inferenceFetch durable admission → Z.ai wire' }, async () => {
  // Never inherited: a preset/follow-up/clone that carries settings can never carry Full Send.
  const std = job('standard', 1);
  assert.equal(J(std).settings.fullSend, undefined, 'newJob strips Full Send');
  assert.equal('fullSend' in portablePresetSettings({ fullSend: { armedAt: 1, uncapped: false } } as never), false, 'presets never carry Full Send');
  // STANDARD: one approval, Unknown price → one honest blocker, nothing dispatched.
  approvePlanRevision(std); await runJob(deps as never, std); await until(() => !isJobBusy(std), 'standard settled');
  assert.equal(zaiCalls, 0, 'Standard never sends an Unknown-price request under a hard ceiling');
  assert.equal(J(std).tasks[0].spendPolicy?.kind, 'unknown-pricing');
  // FULL SEND: armed in Draft (two-step disclosure enforced by the API), bound at the ONE approval.
  const fs = job('full send', 1);
  assert.equal(armFullSend(fs, { uncapped: true }).ok, false, 'removing the hard stop needs its own confirmation');
  assert.ok(armFullSend(fs, {}).ok); assert.equal(fullSendState(J(fs)), 'armed', 'armed is not yet authority');
  assert.equal(spendingAuthority(J(fs)).generalUnknownApproved, false);
  approvePlanRevision(fs); assert.equal(fullSendState(J(fs)), 'active');
  assert.equal(J(fs).settings.fullSend!.boundPlanFingerprint, J(fs).approvedPlanFingerprint, 'bound to the exact approved plan revision');
  const a = spendingAuthority(J(fs));
  assert.deepEqual([a.generalUnknownApproved, a.executionUnknownApproved, a.knownCeilingMode, a.enforcedJobCeilingUsd], [true, true, 'hard', 1], 'typed dimensions; the hard ceiling is KEPT unless uncapped was confirmed');
  assert.equal(J(fs).settings.allowUnknownSpend, false, 'stored owner switches are not collapsed or rewritten');
  assert.equal(armFullSend(fs, {}).ok, false, 'an approved job is never upgraded in place');
  const traceStart = getRequestTrace().length;
  await runJob(deps as never, fs); await until(() => !isJobBusy(fs), 'full send settled');
  assert.equal(zaiCalls, 1, 'the Unknown-price request was admitted ONCE with no further permission prompt');
  assert.notEqual(J(fs).tasks[0].spendPolicy?.kind, 'unknown-pricing');
  const row = getRequestTrace().slice(traceStart).find(r => r.provider === 'zai')!;
  assert.ok(row, 'real broker trace row'); assert.match(row.note ?? '', /Owner approved Unknown spend/, 'the receipt says Unknown was owner-approved — never a known charge or a cap');
  assert.ok(J(fs).totalUsd === 0 || row.confidence !== 'actual', 'Unknown model price is not reported as a known charge');
  // The settled job makes no further calls: Full Send has ENDED; its authorization stays in history.
  if (J(fs).status === 'done') { assert.equal(fullSendState(J(fs)), 'ended'); assert.equal(disarmFullSend(fs), false); }
  assert.equal(J(fs).settings.fullSend!.boundPlanFingerprint !== undefined, true, 'history preserved');
});
await provesAsync({ claim: 'v6821.hub.full_send_single_authority_ui', id: 'v6821.l1.uncapped_is_advisory_only_when_confirmed', evidence: ['production-behavior'], sourceRef: 'fullSendAuthority.spendingAuthority → hub jobCeilingHit / budget refs' }, async () => {
  const id = job('uncapped', 0.5);
  assert.ok(armFullSend(id, { uncapped: true, uncappedConfirmed: true }).ok);
  assert.equal(spendingAuthority(J(id)).knownCeilingMode, 'hard', 'armed but unapproved: still a hard stop');
  approvePlanRevision(id);
  const a = spendingAuthority(J(id));
  assert.deepEqual([a.knownCeilingMode, a.enforcedJobCeilingUsd, a.targetUsd], ['advisory', 0, 0.5], 'advisory: no enforced ceiling, target kept as an alert');
  // Disarm before/while running: future calls revert to Standard with a HARD stop.
  const d = job('disarm', 0.5); assert.ok(armFullSend(d, { uncapped: true, uncappedConfirmed: true }).ok); approvePlanRevision(d);
  assert.ok(disarmFullSend(d)); assert.equal(fullSendState(J(d)), 'disarmed');
  assert.deepEqual([spendingAuthority(J(d)).generalUnknownApproved, spendingAuthority(J(d)).knownCeilingMode, spendingAuthority(J(d)).enforcedJobCeilingUsd], [false, 'hard', 0.5]);
  // A revised plan unbinds it (plan-revision scoped).
  setJobs(prev => prev.map(j => j.id === id ? { ...j, planStale: true } : j));
  assert.equal(fullSendState(J(id)), 'armed'); assert.equal(spendingAuthority(J(id)).knownCeilingMode, 'hard', 'a revised plan is back to a hard stop until re-approved');
});
finishEvidenceSuite('v6.8.2.1 · L1 Full Send vs Standard · $0');
