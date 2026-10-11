// v6.6.6.4 Gate F — planner capability discipline, through the REAL planJob:
// scripted Lead plan → planJob → routeTasksForTurnPayload / workerFitness →
// planNormalizations + planApprovalBlockers. $0 — no provider.
import { scriptedEngine, role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import {
  ensureJobsLoaded, setJobs, getJobs, newJob, planJob, planApprovalBlockers, assignmentCapabilityNotes,
  workerFitness, taskRequirements, type HubRole,
} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const lead = role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false });
async function planned(name: string, roles: HubRole[], tasks: unknown[], audio = false) {
  const j = newJob(name, '', 'Produce the deliverable.', { output: 'job', maxParallel: 2, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 1 } as never);
  j.roles = [lead, ...roles];
  if (audio) j.settings.audioSource = { name: 'clip.wav', format: 'wav', payloadBase64: 'AAAA', startSeconds: 0, endSeconds: 5, durationSeconds: 5, materialized: true } as never;
  setJobs(prev => [...prev, j]);
  await planJob(scriptedEngine({ plan: { tasks } }).deps, j.id);
  return J(j.id);
}
const audioW = role('ear', 'gpt', 'gpt-audio-1.5');
const writer = role('pen', 'kimi', 'kimi-k3');

await provesAsync({ claim: 'planner.capability_validation', id: 'v6664.f.text_off_audio_worker', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts planJob → routeTasksForTurnPayload → workerFitness' }, async () => {
  const j = await planned('audio text', [audioW, writer], [{ title: 'Write the notes', detail: 'Write notes.md summarizing the brief.', role: 'ear', dependsOn: [] }]);
  const t = j.tasks[0];
  assert.equal(t.roleId, 'pen', 'a text-only task leaves the audio-every-request worker');
  const n = j.planNormalizations?.[0];
  assert.ok(n, 'a structured normalization is persisted');
  assert.equal(n!.requestedRoleId, 'ear'); assert.equal(n!.requestedModel, 'gpt-audio-1.5'); assert.equal(n!.substitutedModel, 'kimi-k3');
  assert.match(n!.reason, /audio on every request/);
  assert.deepEqual(planApprovalBlockers(j).filter(b => /Write the notes/.test(b.message)), [], 'the normalized plan is approvable');
});

await provesAsync({ claim: 'planner.capability_validation', id: 'v6664.f.no_eligible_blocks', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts planApprovalBlockers → assignmentCapabilityProblems' }, async () => {
  // Audio + write, and only GPT-Audio can hear: no worker can do BOTH. Not approvable.
  const j = await planned('audio write', [audioW, role('reader', 'kimi', 'kimi-k3', { canWrite: false })],
    /* v6.6.6.9 WS-A — the deliverable is DECLARED (generic), not inferred from the word "tablature". */
    [{ title: 'Write tablature.md from the clip', detail: 'Write tablature.md', role: 'ear', dependsOn: [], requiresAudio: true, verify: { artifact: 'tablature.md' } }], true);
  const blockers = planApprovalBlockers(j);
  assert.ok(blockers.some(b => /cannot write workspace files on the Hub route/.test(b.message)), blockers.map(b=>b.message).join(' | '));
  assert.equal(j.tasks[0].roleId, 'ear', 'the listener is never silently swapped');
});

await provesAsync({ claim: 'planner.capability_validation', id: 'v6664.f.tools_and_structured', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts workerFitness tools + structured output' }, async () => {
  const grok = role('grok', 'xai', 'grok-4.6');
  const hosted = hubModelContract('xai', 'grok-4.6').hostedTools[0]?.id;
  assert.ok(hosted, 'grok-4.6 has a registered hosted tool to test with');
  const j = await planned('tools', [grok], [
    { title: 'Research', detail: 'look it up', role: 'grok', dependsOn: [], tools: [hosted] },
    { title: 'Emit schema', detail: 'json', role: 'grok', dependsOn: [], tools: ['noSuchTool'], structuredOutput: true },
  ]);
  assert.deepEqual(j.tasks[0].requiredTools, [hosted], 'the plan field reaches the task');
  const b = planApprovalBlockers(j);
  assert.ok(b.some(x => /switched off — enable it on the role/.test(x.message)), 'available-but-off tool blocks with a fix');
  assert.ok(b.some(x => /no hosted tool "noSuchTool"/.test(x.message)));
  assert.ok(b.some(x => /native structured output is not reachable/.test(x.message)));
  const on = { ...grok, tools: { [hosted!]: true } } as HubRole;
  assert.equal(workerFitness(on, taskRequirements(j.tasks[0])).fit, 'proven', 'enabling the tool makes it proven');
});

await provesAsync({ claim: 'planner.capability_validation', id: 'v6664.f.unproven_prefers_proven', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts routeTasksForTurnPayload unproven → proven' }, async () => {
  const glm = role('glm', 'zai', 'glm-5.3');   // function calling Unknown in the census
  const j = await planned('unproven', [glm, writer], [{ title: 'Write report.md', detail: 'Write report.md', role: 'glm', dependsOn: [], verify: { kind: 'artifact', path: 'report.md' } }]);
  assert.equal(j.tasks[0].roleId, 'pen', 'moved to a writer whose workspace writing is proven');
  assert.match(j.planNormalizations![0].reason, /unproven/);
  const alone = await planned('unproven alone', [glm], [{ title: 'Write r2.md', detail: 'Write r2.md', role: 'glm', dependsOn: [], verify: { kind: 'artifact', path: 'r2.md' } }]);
  assert.equal(alone.tasks[0].roleId, 'glm', 'with no proven alternative, Unknown does not block…');
  assert.deepEqual(planApprovalBlockers(alone).filter(b => /r2/.test(b.message)), []);
  assert.ok(assignmentCapabilityNotes(alone).some(n => /unproven/.test(n)), '…but it is disclosed before approval');
});

proves({ claim: 'planner.capability_validation', id: 'v6664.f.param_notes', evidence: 'production-behavior', sourceRef: 'src/utils/hub.ts assignmentCapabilityNotes → resolveHubRequest' }, () => {
  const notes = assignmentCapabilityNotes({ roles: [role('o', 'anthropic', 'claude-opus-5', { requestedModelConfig: { temperature: 0.2 } })], tasks: [] });
  assert.ok(notes.some(n => /temperature 0.2 will not be sent/.test(n)), notes.join(' | '));
});

finishEvidenceSuite('v6.6.6.4 Gate F — planner capability validation');
