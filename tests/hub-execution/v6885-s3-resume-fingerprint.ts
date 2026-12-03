// v6.8.8.5 session 3: Continue on a contained-workspace CI-lane job must not be refused for a missing "durable checkpoint fingerprint".
// Cause (Ty's Mac, 12-03, job_mx7mlc44_6mv6 "Integrate gemini-4-neon"): two writers edited files through the workspace_* tools of the job's contained copy,
// were closed by the old engine and reopened on load held "paused-safely"; Continue was refused twice with "The contained workspace changed but no
// durable checkpoint fingerprint was stored" (buildCrew.workspaceDriftReason). Here a repository job on the REAL engine (the scripted provider at
// globalThis.fetch, the CI lane fakes of the rig as in v6885-s3-gate0-hidden.ts) has its writer edit a file in the contained copy and close; the job is
// stopped in the CI wait, saved as the old engine left it and loaded again (reopenReportedRemaining), then (i) tryAutoFailover runs as the Crew tab runs
// it, and (ii) the owner presses Continue. Three more proofs: a ledger as the pre-fix engine saved it (a task with files changed and no fingerprint, the
// job ledger's equal to the live copy) is accepted; the same with a job fingerprint that is NOT the live copy's is still refused; a second, sequential writer keeps
// its fingerprint. $0: nothing leaves the machine.
import './../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { fixtures } from '../support/publisherFixture';
import { type HubEngineDeps, getJobs, isJobBusy, setJobs, ensureJobsLoaded, tryAutoFailover, __reloadJobsForTests } from '../../src/utils/hub';
import { snapshotDiff } from '../../src/utils/hubCodeJob';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { agreeSheet, loadSheetFacts, openSheet } from '../../src/utils/hubBuild';
import { loadLedger, peekLedger, saveLedger, updateJobLedger, clearWorkspaceFingerprint, __resetLedgersForTests } from '../../src/utils/buildLedger';
import { INDEX_KEY, recordKey, resetJobStoreForTests } from '../../src/utils/hubJobStore';
import { idbPutStrict } from '../../src/utils/idb';
import { setJobStoppedIntent } from '../../src/utils/hubOwnership';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections } from '../support/fixtures';
import { RUN_46470632142 } from '../support/sandboxCi';
import { repositoryJobRig, startRepositoryJob, J, BOX_FILE, type RigContext } from '../support/repositoryJobRig';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const CI_RESULTS = [...RUN_46470632142, { id: 'ci-preflight', status: 'pass' as const, code: 'OK', durationMs: 1, metrics: {} }];
type Call = { name: string; args: Record<string, unknown> };
type WriterStep = (n: number) => { calls?: Call[]; text?: string };
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const geminiText = (n: number, text: string) => sse([
  { event_type: 'interaction.created', interaction: { id: `h-${n}`, status: 'in_progress', model: 'gemini-3.5-flash' } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: `h-${n}`, status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 50 } } },
]);
const openaiReply = (id: string, step: { calls?: Call[]; text?: string }) => sse([
  { type: 'response.created', response: { id } },
  ...(step.calls ?? []).map((c, i) => ({ type: 'response.output_item.done', item: { type: 'function_call', id: `fc_${id}_${i}`, call_id: `call_${id}_${i}`, name: c.name, arguments: JSON.stringify(c.args) } })),
  ...(step.text ? [{ type: 'response.output_text.delta', delta: step.text }] : []),
  { type: 'response.completed', response: { id, status: 'completed', usage: { input_tokens: 500, output_tokens: 40 } } },
]);
const PASS = (ids: string[]) => JSON.stringify({ verdicts: Object.fromEntries(ids.map(i => [i, 'PASS'])), details: Object.fromEntries(ids.map(i => [i, 'The comment now reads "million"; only that word changed.'])) });
function provider(ctx: { plan: any; writer: WriterStep }) {
  let writerN = 0, gem = 0; const writers: number[] = [];
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input).split('?')[0], text = String(init?.body ?? '');
    const ids = ((ctx.plan.acceptanceCriteria ?? []) as Array<{ id: string }>).map(c => c.id);
    if (/\/openai\/v1\/responses$/.test(url)) { const n = writerN++, step = ctx.writer(n); writers.push(n); return openaiReply(`resp_f_${n}`, step); }
    if (/\/gemini\/v1\/interactions$/.test(url)) {
      gem++;
      if (/Produce a plan as JSON ONLY/.test(text)) return geminiText(gem, JSON.stringify(ctx.plan));
      if (/independent artifact content\/quality reviewer/.test(text)) return geminiText(gem, PASS(ids));
      if (/The crew finished/.test(text)) return geminiText(gem, JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: [] }));
      return geminiText(gem, 'ok');
    }
    throw new Error(`the scripted provider has no route for ${url}`);
  };
  return { handler, writers };
}
function rig(writer: WriterStep, o: { ci?: 'running' | 'green'; tasks?: Array<{ title: string; detail: string; role: string; dependsOn: string[] }> } = {}) {
  let prov: ReturnType<typeof provider>;
  const r = repositoryJobRig({
    ci: o.ci ?? 'running', size: 'small', mode: 'box', ciResults: CI_RESULTS,
    engine: (ctx: RigContext) => {
      const plan = o.tasks ? { ...(ctx.plan as object), tasks: o.tasks } : ctx.plan;
      prov = provider({ plan, writer });
      const runTurn = makeRunRoundtableSpeaker({ openaiKey: 'fixture', geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
      return { deps: { runTurn, getConnections: () => connections, onSpend: () => {} } as unknown as HubEngineDeps };
    },
    providerFetch: (input, init) => prov.handler(input, init),
  });
  return Object.assign(r, { get prov() { return prov!; } });
}
type Rig = ReturnType<typeof rig>;
async function begin(r: Rig): Promise<string> {
  const { commands, f } = r;
  const id = await startRepositoryJob(r);
  const go = commands.go(id); assert.equal(go.ok, false); assert.equal(go.needsBuildConsent, true, go.reason);
  const facts = await loadSheetFacts(id, { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } }); assert.equal(facts.ok, true, facts.reason);
  const ok = await commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id))); assert.equal(ok.ok, true, ok.reason);
  assert.equal(J(id).build!.grant!.branch, `locai/job-${f.ws.jobId}`);
  return id;
}
/** The writer: search, read, edit through the contained copy's workspace_* tools, then a plain report. */
const fixing: WriterStep = n => n === 0 ? { calls: [{ name: 'workspace_search', args: { query: 'milion' } }] }
  : n === 1 ? { calls: [{ name: 'workspace_read', args: { path: BOX_FILE } }] }
  : n === 2 ? { calls: [{ name: 'workspace_edit', args: { path: BOX_FILE, old_text: 'milion', new_text: 'million' } }] }
  : { text: 'Fixed the typo "milion" to "million" in the comment at the top of src/utils/hubCost.ts.' };
const README = 'src/integrations/README.md';
/** Two sequential writers, each editing its own file. */
const twoWriters: WriterStep = n => n <= 3 ? fixing(n)
  : n === 4 ? { calls: [{ name: 'workspace_read', args: { path: README } }] }
  : n === 5 ? { calls: [{ name: 'workspace_edit', args: { path: README, old_text: 'live', new_text: 'are kept' } }] }
  : { text: 'Changed the line in src/integrations/README.md.' };
const TWO = [
  { title: 'Fix the typo in hubCost', detail: `Correct the misspelt word in the comment at the top of ${BOX_FILE}; change nothing else.`, role: 'builder', dependsOn: [] },
  { title: 'Reword the integrations README', detail: `In ${README} change the word "live" to "are kept"; change nothing else.`, role: 'builder', dependsOn: ['Fix the typo in hubCost'] },
];
async function waitFor(pred: () => boolean, what: string, ms: number, dump: () => unknown = () => ''): Promise<void> {
  const t0 = performance.now();
  while (!pred()) { if (performance.now() - t0 > ms) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(dump())}`.slice(0, 1500)); await new Promise(r => setTimeout(r, 15)); }
}
const REMAINING_REPORT = 'Fixed the typo "milion" to "million" in the comment at the top of src/utils/hubCost.ts.\n\nREMAINING: read the file once more and check the neighbouring comments.';
const ERR = /no durable checkpoint fingerprint/;
const REFUSED = /^The contained workspace /;
const errors = (id: string) => J(id).log.filter(l => l.kind === 'error').map(l => l.text);
const ledgerTask = (id: string, taskId: string) => peekLedger(id)?.tasks[taskId];
const dumpOf = (id: string) => () => ({ status: J(id).status, busy: isJobBusy(id), log: J(id).log.slice(-6).map(l => l.text.slice(0, 200)), tasks: J(id).tasks.map(x => [x.status, x.holdpoint?.reason, x.note]) });

/** A job whose writer edited and closed, stopped in the CI wait, saved as the old engine left it and loaded again: the task is held "paused-safely". */
async function closedStoppedAndReloaded(r: Rig): Promise<{ id: string; taskId: string }> {
  const id = await begin(r);
  await waitFor(() => r.ciReads.length >= 1, 'the writer to close and the push to wait on CI', 60000, dumpOf(id));
  assert.equal(J(id).codeJob?.lane, 'ci-verified', 'a contained-workspace job on the CI lane');
  assert.ok(J(id).log.some(l => /\(contained copy\)/.test(l.text)), 'the writer wrote through the contained copy');
  assert.equal(r.commands.stop(id).ok, true); await waitFor(() => !isJobBusy(id), 'the job to stop', 40000);
  await setJobStoppedIntent(id, false);   // a closed page is not an owner Stop
  const saved = J(id);
  const old = { ...saved, status: 'stopped' as const, ownerStoppedAt: undefined, consentAt: saved.consentAt ?? 1, finalReview: undefined, tasks: saved.tasks.map(t => ({ ...t, status: 'done' as const, holdpoint: undefined, result: REMAINING_REPORT, turnCarry: undefined })) };
  await idbPutStrict(recordKey(id), JSON.stringify(old)); await idbPutStrict(INDEX_KEY, JSON.stringify({ v: 1, ids: [id] }));
  resetJobStoreForTests(); __resetLedgersForTests(); await __reloadJobsForTests();
  const t = J(id).tasks[0];
  assert.deepEqual([t.status, t.holdpoint?.kind], ['todo', 'paused-safely'], 'the load reopened the task, held for Continue');
  await loadLedger(id);
  assert.ok((ledgerTask(id, t.id)?.filesChanged.length ?? 0) > 0, 'the ledger task lists the file the writer changed');
  return { id, taskId: t.id };
}
/** (i) the Crew tab's tryAutoFailover (the job's recovery policy is switched on for the call only: changing it for good would void the approval), then (ii) Continue. */
async function autoThenContinue(r: Rig, id: string): Promise<{ autoErrors: string[]; continued: boolean; continueErrors: string[] }> {
  const original = J(id).settings;
  const withPolicy = (settings: typeof original) => setJobs(getJobs().map(j => j.id === id ? { ...j, settings } : j));
  withPolicy({ ...original, buildCrew: { ...(original as any).buildCrew, enabled: true, autoFailover: true, recoveryPolicy: 'cost-aware' } } as never);
  const before = errors(id).length;
  try { await tryAutoFailover(r.engine.deps, id); } finally { withPolicy(original); }
  const autoErrors = errors(id).slice(before);
  const logged = new Set(errors(id)); const writersBefore = r.prov.writers.length; let sawBusy = false;
  const res = r.commands.resolveStop(id, J(id).tasks[0].id, 'continue'); assert.equal(res.ok, true, res.reason);
  await waitFor(() => { if (isJobBusy(id)) sawBusy = true; return r.prov.writers.length > writersBefore || errors(id).some(e => REFUSED.test(e)) || (sawBusy && !isJobBusy(id)); }, 'the writer\'s next request, a refusal, or the job settling after it ran', 20000, dumpOf(id));
  return { autoErrors, continued: r.prov.writers.length > writersBefore, continueErrors: errors(id).filter(e => !logged.has(e) || REFUSED.test(e)).filter(e => REFUSED.test(e)) };
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.resume.a_contained_ci_lane_writer_that_edited_files_keeps_its_workspace_fingerprint_so_auto_failover_and_continue_are_not_refused',
    evidence: ['production-callsite', 'wire-request', 'production-behavior'],
    sourceRef: 'hub.ts runTask checkpointTask(workspaceFingerprint) over fileToolFor persistWorkspaceFingerprint → buildLedger.checkpointTask Object.assign; reload → tryAutoFailover and resolveStop(continue) → scheduler pre-flight resumeContinuityReason' }, async () => {
    const r = rig(fixing);
    try {
      const failed: string[] = []; const soft = (fn: () => void) => { try { fn(); } catch (e) { failed.push(String((e as Error).message).split('\n')[0]); } };
      const { id, taskId } = await closedStoppedAndReloaded(r);
      const live = (await snapshotDiff(id)).hash;
      soft(() => assert.equal(ledgerTask(id, taskId)?.workspaceFingerprint, live, 'the ledger task carries the live contained copy\'s fingerprint (the worker-reply checkpoint did not erase it)'));
      const out = await autoThenContinue(r, id);
      soft(() => assert.deepEqual(out.autoErrors, [], 'tryAutoFailover did not refuse'));
      soft(() => assert.deepEqual(out.continueErrors, [], 'Continue did not refuse'));
      soft(() => assert.ok(out.continued, 'Continue ran the writer\'s next turn'));
      assert.deepEqual(failed, [], 'every continuity assertion holds');
    } finally { await r.cleanup(); }
  });

  /* Ty's saved state: the pre-fix engine's ledger (files changed, the task's fingerprint absent, the job ledger's = the live copy) */
  for (const drifted of [false, true]) await provesAsync({ claim: undefined as never,
    id: drifted ? 'v6885.s3.resume.a_ledger_task_without_a_fingerprint_is_still_refused_when_the_job_ledger_fingerprint_is_not_the_live_copys'
      : 'v6885.s3.resume.a_ledger_task_saved_without_a_fingerprint_is_accepted_when_the_job_ledger_fingerprint_is_the_live_copys',
    evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'buildCrew.resumeContinuityReason (job-ledger accounting) via tryAutoFailover and the scheduler pre-flight' }, async () => {
    const r = rig(fixing);
    try {
      const { id, taskId } = await closedStoppedAndReloaded(r);
      const live = (await snapshotDiff(id)).hash;
      clearWorkspaceFingerprint(id, taskId); updateJobLedger(id, { workspaceFingerprint: drifted ? 'deadbeef' : live }); assert.equal(await saveLedger(id), true);
      assert.equal(ledgerTask(id, taskId)?.workspaceFingerprint, undefined, 'the task has no fingerprint of its own, as the pre-fix engine left it');
      const out = await autoThenContinue(r, id);
      if (!drifted) {
        assert.deepEqual(out.autoErrors, [], 'tryAutoFailover does not refuse'); assert.deepEqual(out.continueErrors, [], 'Continue does not refuse'); assert.ok(out.continued, 'Continue ran the writer\'s next turn');
      } else {
        assert.ok(out.autoErrors.some(e => REFUSED.test(e)), `tryAutoFailover refuses: ${JSON.stringify(out.autoErrors)}`);
        assert.ok(out.continueErrors.length > 0 && !out.continued, `Continue is refused with the workspace reason and no writer runs: ${JSON.stringify(out.continueErrors)}`);
      }
    } finally { await r.cleanup(); }
  });

  /* a second writer that is not the designated producer */
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.resume.two_sequential_writers_that_each_edit_a_file_each_keep_a_workspace_fingerprint_in_the_ledger',
    evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'hub.ts runTask worker-reply checkpoint, second task (the code-change record already exists)' }, async () => {
    const r = rig(twoWriters, { ci: 'green', tasks: TWO });
    try {
      const id = await begin(r);
      await waitFor(() => !!J(id).build!.pr, 'both writers to close and the draft pull request', 90000, dumpOf(id));
      assert.equal(J(id).tasks.length, 2); assert.equal(r.prov.writers.length, 7, 'both writers made their requests');
      const live = (await snapshotDiff(id)).hash;
      const [a, b] = J(id).tasks.map(t => ledgerTask(id, t.id)!);
      assert.deepEqual(a.filesChanged, [BOX_FILE]); assert.deepEqual(b.filesChanged, [README]);
      assert.ok(a.workspaceFingerprint, 'the first writer keeps a fingerprint'); assert.equal(b.workspaceFingerprint, live, 'the second writer carries the live copy\'s');
    } finally { await r.cleanup(); }
  });
} finally { for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6885-s3-resume-fingerprint'); }
void getJobs;
