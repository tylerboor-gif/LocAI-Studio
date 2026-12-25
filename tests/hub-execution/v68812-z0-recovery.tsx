// v6.8.8.12 Gate Z.0.2 (3, 5) — one model is one writing task; a cost LocAI cannot know is not a spend ceiling; and another model
// on a blocked seat keeps the plan and waits for Go. Cause (job_my0piuiv_dl2p): one model planned as six tasks; a request refused
// because its cost was not known was called "Spend ceiling" with $4.84 left; after the swap the one step offered was "Plan".
// The real job store, engine, shared speaker, broker and HubWorkspace; fetch is a fake. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { newJob, ensureJobsLoaded, setJobs, getJobs, runJob, approvePlanRevision, patchJob, canContinueJob, deriveJobPhase, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { selectedPosture } from '../../src/utils/spendPosture';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { classifyBlocker, blockerLabel, jobActions } from '../../src/utils/hubJobActions';
import { swapBlockedSeatModel } from '../../src/utils/hubMissionControl';
import { jobShell } from '../../src/utils/hubShell';
import { hubCommands } from '../../src/utils/hubCommands';
import { integrationJob } from '../../src/utils/modelIntake';
import { role, connections, until } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = 'v68812.z0.recovery' as never;
const ID = (s: string) => `v68812.z0.recovery.${s}`;
console.warn = () => {};
/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

/* ── one model, one writing task ── */
const seen = Date.parse('2026-12-20T12:00:00Z');
const opus = { provider: 'anthropic', model: 'claude-opus-9-9', firstSeenAt: seen, label: 'Claude Opus 9.9' };
const astra = { provider: 'openai', model: 'gpt-6.9-astra', firstSeenAt: seen, label: 'GPT-6.9 Astra' };
const briefOf = (r: ReturnType<typeof integrationJob>) => r.files![0].text!;

proves({ claim, id: ID('i1.one_model_is_asked_and_briefed_as_one_writing_task'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob + integrationBrief' }, () => {
  const one = integrationJob(opus);
  assert.ok(one.ask!.includes('Plan this as ONE writing task'), one.ask);
  assert.ok(one.ask!.includes('at most one more task'), one.ask);
  assert.ok(!one.ask!.includes('one writing task per model'), one.ask);
  assert.ok(briefOf(one).includes('## How to plan it'));
  assert.ok(briefOf(one).includes('One writing task for this model'), briefOf(one));
});

proves({ claim, id: ID('i2.two_models_are_one_writing_task_each_with_no_contradiction'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationJob (several models)' }, () => {
  const two = integrationJob([opus, astra]);
  assert.ok(two.ask!.includes('Plan one writing task per model'), two.ask);
  assert.ok(!two.ask!.includes('ONE writing task'), two.ask);
  assert.ok(!briefOf(two).includes('ONE writing task'), 'no section of the brief asks for one task for the whole job');
  assert.equal(briefOf(two).split('One writing task for this model').length - 1, 2, 'each model\'s section says it for that model');
});

/* ── the refused seat ── */
const sent: Array<{ url: string; body: any }> = [];
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  const u = String(url);
  sent.push({ url: u, body: JSON.parse(String(init?.body ?? '{}')) });
  const events = [{ type: 'response.output_text.delta', delta: 'The note is written.' }, { type: 'response.completed', response: { id: `r${sent.length}`, usage: { input_tokens: 1000, output_tokens: 500 } } }];
  const chat = 'data: ' + JSON.stringify({ choices: [{ delta: { content: 'The note is written.' }, finish_reason: 'stop' }], usage: { prompt_tokens: 1000, completion_tokens: 500 } }) + '\n\ndata: [DONE]\n\n';
  return new Response(u.includes('/responses') ? events.map(e => `data: ${JSON.stringify(e)}`).join('\n\n') + '\n\n' : chat, { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;
const speak = makeRunRoundtableSpeaker({ apiKey: 'fixture', openaiKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', claudeKey: 'fixture', deepseekKey: 'fixture', zaiKey: 'fixture', alibabaKey: 'fixture', alibabaApiBase: '/alibaba', mcpServers: [], xaiPriceFor: () => null });
const planning: string[] = [];
const engine = { runTurn: (a: Parameters<typeof speak>[0]) => { planning.push(String(a.trace?.kind)); return speak(a); }, getConnections: () => connections, onSpend: () => {} } as never;

const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, outputRequirement: { minimumTokens: 32768, basis: 'The plan: a whole file', channel: 'response' }, ...over });
const CARRY = { turns: 3, why: 'remaining' as const, notes: ['Read src/utils/hub.ts lines 1-40.'], calls: [], results: 'what it had read' };
/** A job the owner approved, run for real: task A on grok-4.7, task B on a model with no price, C waiting on B. */
async function refusedJob(): Promise<string> {
  const j = newJob('Two seats', '', 'Write two short notes.', { output: 'job', jobCeilingUsd: 20, maxParallel: 1, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0, readAll: false, spendPosture: selectedPosture('hard', 20) } as never);
  j.roles = [role('a', 'xai', 'grok-4.7', { name: 'Writer', canWrite: false }), role('b', 'xai', 'grok-unknown-fixture', { name: 'Second writer', canWrite: false })];
  j.tasks = [task('A', 'a'), task('B', 'b', { order: 1, dependsOn: ['A'] }), task('C', 'a', { order: 2, dependsOn: ['B'] })];
  setJobs([j]);
  assert.equal(approvePlanRevision(j.id), true);
  await runJob(engine, j.id);
  await until(() => !isJobBusy(j.id), 'the run ended');
  patchJob(j.id, x => ({ tasks: x.tasks.map(t => t.id === 'B' ? { ...t, turnCarry: CARRY } : t) }));
  return j.id;
}
const J = (id: string) => getJobs().find(j => j.id === id)!;
const T = (id: string, t: string) => J(id).tasks.find(x => x.id === t)!;
const primary = (id: string) => jobShell(J(id), null, jobActions(J(id), {}), { running: false, planning: false, phase: deriveJobPhase(J(id)), openArtifactId: null }).primary;

await provesAsync({ claim, id: ID('b1.a_refusal_for_an_unknown_cost_is_named_so_and_points_at_the_team'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'runJob → UnknownPricingBudgetError → hubJobActions.classifyBlocker/blockerLabel' }, async () => {
  const id = await refusedJob();
  assert.equal(T(id, 'A').status, 'done');
  assert.equal(T(id, 'B').status, 'blocked');
  assert.equal(T(id, 'B').spendPolicy?.kind, 'unknown-pricing');
  const b = classifyBlocker(T(id, 'B'), J(id));
  assert.equal(blockerLabel(b), 'Unpriced model / unknown cost');
  assert.equal(b.resolution, 'team');
  assert.match(b.reason, /^Spend policy blocked this task before the provider request was sent\. What this request could cost is not known: .+ Your limit is not the reason/);
});

proves({ claim, id: ID('b2.a_crossed_ceiling_is_still_a_spend_ceiling_and_an_old_record_is_read_by_its_words'), evidence: 'production-behavior', sourceRef: 'hubJobActions.classifyBlocker' }, () => {
  const job = { roles: [], tasks: [] } as unknown as HubJob;
  const blocked = (over: Partial<HubTask>) => classifyBlocker(task('x', 'a', { status: 'blocked', blockerClass: 'spend-policy', ...over }), job);
  const over = blocked({ blockedReason: 'Estimated $3.0000; $2.0000 remains under hub:j:job.', spendPolicy: { kind: 'ceiling-exceeded', budgetId: 'hub:j:job', ceilingUsd: 5, remainingUsd: 2, estimatedUsd: 3, provider: 'xai', model: 'grok-4.7', requestSent: false, at: 1 } as never });
  assert.equal(blockerLabel(over), 'Spend ceiling'); assert.equal(over.resolution, 'budget');
  const old = blocked({ blockedReason: 'Spend policy blocked this task before the provider request was sent. Pricing is unknown; $4.8399 remains under hub:job_my0piuiv_dl2p:job.' });
  assert.equal(blockerLabel(old), 'Unpriced model / unknown cost'); assert.equal(old.resolution, 'team');
});

await provesAsync({ claim, id: ID('s1.another_model_keeps_the_plan_and_the_next_step_is_go_not_plan'), evidence: ['production-behavior', 'production-callsite'], sourceRef: 'hubMissionControl.swapBlockedSeatModel → hubShell.jobShell primary → hubCommands.go' }, async () => {
  const id = await refusedJob();
  const before = J(id).tasks.map(t => ({ ...t }));
  const from = sent.length; planning.length = 0;
  assert.equal(swapBlockedSeatModel(id, 'a', { model: 'grok-4.6' }), false, 'a seat with no refused task is edited as before');
  assert.equal(J(id).roles[0].model, 'grok-4.7');
  assert.equal(swapBlockedSeatModel(id, 'b', { provider: 'xai', model: 'grok-4.7' }), true);
  assert.equal(J(id).roles[1].model, 'grok-4.7');
  assert.deepEqual(J(id).tasks.map(t => t.id), ['A', 'B', 'C']);
  /* The free estimate is refreshed; nothing else of another task changes. */
  const work = ({ estimateUsd, estimateKind, estimateLabel, ...rest }: HubTask) => rest;
  for (const [i, t] of J(id).tasks.entries()) if (t.id !== 'B') assert.deepEqual(work(t), work(before[i]), `${t.id} is untouched`);
  const b = T(id, 'B');
  assert.equal(b.status, 'todo'); assert.equal(b.blockedReason, undefined); assert.equal(b.spendPolicy, undefined);
  assert.deepEqual(b.turnCarry, CARRY, 'what it had read is kept');
  assert.equal(b.detail, before[1].detail);
  assert.ok(!J(id).planStale, 'saved as it stands');
  assert.equal(J(id).consentAt, undefined, 'the approval named the old model');
  assert.equal(primary(id)?.kind, 'go');
  assert.equal(primary(id)?.enabled, true, primary(id)?.reason);
  assert.equal(sent.length, from, 'nothing is sent by the swap');
  const went = hubCommands(engine).go(id);
  assert.equal(went.ok, true, went.reason);
  assert.equal(canContinueJob(id), true);
  await until(() => T(id, 'C').status === 'done' && !isJobBusy(id), 'B and C ran', 20_000);
  assert.equal(T(id, 'B').status, 'done', T(id, 'B').blockedReason);
  assert.ok(!planning.includes('planning'), `no planning turn: ${planning.join()}`);
  assert.ok(!sent.slice(from).some(s => JSON.stringify(s.body).includes('Produce a plan as JSON')), 'no planning call on the wire');
  assert.deepEqual(J(id).tasks.map(t => t.id), ['A', 'B', 'C']);
});

proves({ claim, id: ID('p1.a_job_with_tasks_never_offers_plan_and_one_without_still_does'), evidence: 'production-behavior', sourceRef: 'hubShell.primaryAction' }, () => {
  const j = newJob('Any', '', 'Write a note.', { output: 'job' } as never);
  j.roles = [role('a', 'xai', 'grok-4.7')];
  const shell = (over: Partial<HubJob>) => { const job = { ...j, ...over }; return jobShell(job, null, jobActions(job, {}), { running: false, planning: false, phase: deriveJobPhase(job), openArtifactId: null }).primary; };
  for (const status of ['draft', 'planned', 'stopped', 'error', 'done'] as const) for (const taskStatus of ['todo', 'blocked', 'done'] as const) {
    const p = shell({ status, tasks: [task('A', 'a', { status: taskStatus })] });
    assert.notEqual(p?.kind, 'plan', `${status} job, ${taskStatus} task`);
  }
  assert.equal(shell({ status: 'draft', tasks: [] })?.kind, 'plan');
});

await provesAsync({ claim, id: ID('m1.the_blocked_section_names_the_unknown_cost_and_a_model_picked_there_keeps_the_plan'), evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace blocked StateSection → Team sheet SeatChooser → patchRole → swapBlockedSeatModel' }, async () => {
  const id = await refusedJob();
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root = createRoot(host);
  const settle = () => act(async () => { await new Promise(r => setTimeout(r, 30)); });
  await act(async () => root.render(<HubWorkspace engine={engine} catalogs={{ xai: [{ id: 'grok-4.7' }] } as never} connections={connections as never} settingsRailEl={rail} active />));
  await settle();
  try {
    const title = () => (host.querySelector('.mc-job-title') as HTMLInputElement | null)?.value;
    if (title() !== J(id).name) {
      const card = [...host.querySelectorAll('.hub-jobs .hub-job-name')].find(n => n.textContent === J(id).name) as HTMLElement;
      assert.ok(card, 'the job is in the list'); await act(async () => card.click()); await settle();
    }
    let blocked = host.querySelector('[data-blocked-actions]');
    if (!blocked) {
      const head = host.querySelector('[data-state-section="blocked"] button') as HTMLButtonElement | null;
      assert.ok(head, 'the Blocked section is there'); await act(async () => head!.click()); await settle();
      blocked = host.querySelector('[data-blocked-actions]');
    }
    assert.ok(blocked, 'the Blocked section is open');
    assert.equal(blocked!.querySelector('li[data-blocker="spend-policy"] strong')?.textContent, 'Unpriced model / unknown cost');
    assert.equal(blocked!.querySelector('[data-blocker-action="team"]')?.textContent, 'Change the seat’s model');
    assert.equal(blocked!.querySelector('[data-blocker-action="budget"]'), null);
    assert.ok(!blocked!.textContent!.includes('Review spend ceiling'), blocked!.textContent!);
    assert.ok(!/Spend ceiling/.test(blocked!.textContent!), blocked!.textContent!);
    /* The button opens the crew; picking a model there is the same swap. */
    await act(async () => (blocked!.querySelector('[data-blocker-action="team"]') as HTMLButtonElement).click()); await settle();
    const seats = [...document.querySelectorAll('[data-seat-model] button')] as HTMLButtonElement[];
    assert.equal(seats.length, 2, 'both seats have their model control');
    await act(async () => seats[1].click()); await settle();
    const pick = [...document.querySelectorAll('[role="option"]')].find(o => o.textContent === 'grok-4.7') as HTMLElement;
    assert.ok(pick, 'the other model is offered');
    const from = sent.length;
    await act(async () => pick.click()); await settle();
    assert.equal(J(id).roles[1].model, 'grok-4.7');
    assert.deepEqual(J(id).tasks.map(t => [t.id, t.status]), [['A', 'done'], ['B', 'todo'], ['C', 'todo']]);
    assert.ok(!J(id).planStale, 'the plan is kept and saved');
    assert.equal(J(id).consentAt, undefined);
    assert.ok(host.querySelector('[data-mission-actions] [data-primary-action="go"]'), 'the one next step is Go');
    assert.equal(host.querySelector('[data-mission-actions] [data-primary-action="plan"]'), null);
    assert.equal(sent.length, from, 'nothing was sent');
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); }
});

finishEvidenceSuite('v6.8.8.12 Z.0 — one writing task, honest blockers, the plan kept');
