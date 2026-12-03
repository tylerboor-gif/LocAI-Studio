// v6.8.8.5 session 3, Gate 0.2 to 0.4: a Hub job survives its page being hidden, and says honestly why a run stopped.
// Cause (Ty's Mac, 12-03, job_mx7mlc44_6mv6): the page was hidden, the browser slowed the 8 s lease heartbeat to about once a minute, the
// 30 s lease had run out when the renewal came, the renewal was refused as stale although nobody had taken the job, the run aborted itself
// nine minutes after he walked away, and the log said "stopped by owner". Here:
//   (i)   a repository job on the REAL engine (the scripted provider at globalThis.fetch, as v6885-gate-a-wire.ts) runs a model turn, a CI
//         wait and the draft pull request under a clock that fires every timer at most once a (virtual) minute, the way a hidden page does,
//         with Date.now advancing to match: scheduler.stopped never appears and no task is aborted. During the wait the header says it is
//         waiting on the CI Mac and the writer's attempt is not live.
//   (ii)  a second page cannot take a live job: with a minimal in-memory navigator.locks, acquireJobLease from a second "page" returns
//         undefined while the first holds the run lock, even after the lease's expiresAt has passed; a late renewal / validation by the
//         owner succeeds; without navigator.locks time decides, as before.
//   (iii) once the first page releases, the second takes it, and the first's renewal fails with the words "another scheduler took this job".
//   (iv)  an abort by lease loss is not "stopped by owner" (scheduler.stopped reason; tasks put back with a paused-safely holdpoint and a
//         stop); stopJob's is.
// What this does NOT prove: a real browser's throttling (the clock stands in for it) or a real Web Lock (a fake with the same
// request(name, {ifAvailable}, cb) semantics). $0: nothing leaves the machine.
import './../support/setup';
import { strict as assert } from 'node:assert';
import { rmSync } from 'node:fs';
import { fixtures } from '../support/publisherFixture';
import { type HubEngineDeps, jobActivity, ciWaitOf, ciWaitLine, abortWhy, OWNER_STOP_REASON, getJobs, isJobBusy, setJobs, ensureJobsLoaded } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { agreeSheet, loadSheetFacts, openSheet } from '../../src/utils/hubBuild';
import { missionState } from '../../src/components/MissionHeader';
import { acquireJobLease, releaseJobLease, renewJobLease, validateJobLease, jobRunLockName, type JobLease } from '../../src/utils/hubOwnership';
import { setSteadyClock } from '../../src/utils/steadyTimer';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections } from '../support/fixtures';
import { RUN_46470632142 } from '../support/sandboxCi';
import { repositoryJobRig, startRepositoryJob, J, BOX_FILE, type RigContext } from '../support/repositoryJobRig';
import { provesAsync as provesAsyncRaw, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
const provesAsync = provesAsyncRaw;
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
/** The scripted provider: the writer (OpenAI Responses) answers `writer(n)`; `holdFinal` can keep its final reply back; the Lead and checker are Gemini. */
function provider(ctx: { plan: any; writer: WriterStep; holdFinal?: () => Promise<void> }) {
  let writerN = 0, gem = 0; const writers: number[] = [];
  const handler = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input).split('?')[0], text = String(init?.body ?? '');
    const ids = ((ctx.plan.acceptanceCriteria ?? []) as Array<{ id: string }>).map(c => c.id);
    if (/\/openai\/v1\/responses$/.test(url)) {
      const n = writerN++, step = ctx.writer(n); writers.push(n);
      if (!step.calls?.length && ctx.holdFinal) await ctx.holdFinal();
      return openaiReply(`resp_h_${n}`, step);
    }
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
function rig(o: { writer: WriterStep; holdFinal?: () => Promise<void> }) {
  let prov: ReturnType<typeof provider>;
  const r = repositoryJobRig({
    ci: 'green', size: 'small', mode: 'box', ciResults: CI_RESULTS,
    engine: (ctx: RigContext) => {
      prov = provider({ plan: ctx.plan, ...o });
      const runTurn = makeRunRoundtableSpeaker({ openaiKey: 'fixture', geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
      return { deps: { runTurn, getConnections: () => connections, onSpend: () => {} } as unknown as HubEngineDeps };
    },
    providerFetch: (input, init) => prov.handler(input, init),
  });
  return Object.assign(r, { get prov() { return prov!; } });
}
type Rig = ReturnType<typeof rig>;
/** The brief, the start and the plan; then `beforeGo`, then the sheet's Approve (which starts the run) on the CI lane. */
async function begin(r: Rig, beforeGo: () => void = () => {}): Promise<string> {
  const { commands, f } = r;
  const id = await startRepositoryJob(r);
  const go = commands.go(id); assert.equal(go.ok, false); assert.equal(go.needsBuildConsent, true, go.reason);
  const facts = await loadSheetFacts(id, { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } }); assert.equal(facts.ok, true, facts.reason);
  beforeGo();
  const ok = await commands.approveBuild(id, agreeSheet(openSheet(facts.sheet!), J(id))); assert.equal(ok.ok, true, ok.reason);
  assert.equal(J(id).build!.grant!.branch, `locai/job-${f.ws.jobId}`);
  return id;
}
const fixing: WriterStep = n => n === 0 ? { calls: [{ name: 'workspace_search', args: { query: 'milion' } }] }
  : n === 1 ? { calls: [{ name: 'workspace_read', args: { path: BOX_FILE } }] }
  : n === 2 ? { calls: [{ name: 'workspace_edit', args: { path: BOX_FILE, old_text: 'milion', new_text: 'million' } }] }
  : { text: 'Fixed the typo "milion" to "million" in the comment at the top of src/utils/hubCost.ts.' };
/** A wait that does not read Date.now (a test clock may be moving it). */
async function waitFor(pred: () => boolean, what: string, ms: number, dump: () => unknown = () => ''): Promise<void> {
  const t0 = performance.now();
  while (!pred()) { if (performance.now() - t0 > ms) throw new Error(`timed out waiting for ${what}: ${JSON.stringify(dump())}`.slice(0, 1500)); await new Promise(r => setTimeout(r, 15)); }
}
const stoppedEvents = (id: string) => (J(id).events ?? []).filter(e => e.type === 'scheduler.stopped');
const dumpOf = (r: Rig, id: string) => () => ({ status: J(id).status, tasks: J(id).tasks.map(t => [t.title, t.status, t.holdpoint?.reason]), events: (J(id).events ?? []).slice(-6).map(e => [e.type, e.reason]), log: J(id).log.slice(-4).map(l => l.text), ci: r.ciReads, actions: r.actions });
const realNow = Date.now.bind(Date);

try {
  /* (i) a hidden page: every timer at most once a minute, Date.now moving with it */
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.g0.a_job_runs_through_a_model_turn_and_a_ci_wait_to_the_draft_in_a_page_whose_timers_fire_once_a_minute',
    evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'steadyTimer.setSteadyClock → claimController heartbeatFor (8 s, lease 30 s), the scheduler\'s steadyWait(400), hubCiLane.wait; hubOwnership.renewJobLease late is not stale' }, async () => {
    const RATE = 100, MINUTE = 60_000, T0 = realNow();   // one virtual minute is 600 ms of real time
    const fires: Array<{ ms: number; gap: number }> = [];
    const clock = { every(ms: number, fn: () => void) {
      const period = Math.max(ms, MINUTE); let last = Date.now();
      const h = setInterval(() => { const t = Date.now(); fires.push({ ms, gap: t - last }); last = t; fn(); }, period / RATE);
      return () => clearInterval(h);
    } };
    const r = rig({ writer: fixing }); r.state.ci = 'running';
    let id = ''; const seen = { ciWait: null as ReturnType<typeof ciWaitOf>, live: -1, state: '', label: '', line: '', activity: '' };
    try {
      id = await begin(r, () => { Date.now = () => T0 + (realNow() - T0) * RATE; setSteadyClock(clock); });
      await waitFor(() => r.ciReads.length >= 2 || !!J(id).build!.pr || stoppedEvents(id).length > 0, 'the CI wait to begin', 60000, dumpOf(r, id));
      assert.equal(stoppedEvents(id).length, 0, `the run never stopped itself: ${JSON.stringify(stoppedEvents(id))}`);
      /* during the wait: the header says so, the writer's attempt is not live */
      const a = jobActivity(id); seen.ciWait = ciWaitOf(id); seen.live = a.live.length;
      const m = missionState(J(id), 'running', false, a); seen.state = m.kind; seen.label = m.label; seen.line = seen.ciWait ? ciWaitLine(seen.ciWait) : '';
      assert.ok(seen.ciWait, `the job is waiting on the CI Mac: ${JSON.stringify(dumpOf(r, id)())}`); assert.equal(seen.live, 0, 'no model request is live during the CI wait');
      assert.equal(seen.state, 'ci-wait'); assert.match(seen.label, /^Waiting on your CI Mac/); assert.doesNotMatch(seen.label, /^Live ·/);
      assert.equal(seen.ciWait!.sha, r.state.pushedSha, 'it names the commit that was pushed'); assert.match(seen.line, /No model is working and nothing is being spent/);
      /* the run goes green after a few reads (the CI Mac finishes) */
      await waitFor(() => r.ciReads.length >= 3, 'a third read of the run', 30000, dumpOf(r, id)); r.state.ci = 'green';
      await waitFor(() => !!J(id).build!.pr || stoppedEvents(id).length > 0, 'the draft pull request', 60000, dumpOf(r, id));
      const dump = dumpOf(r, id)();
      assert.equal(stoppedEvents(id).length, 0, `scheduler.stopped never appears: ${JSON.stringify(dump)}`);
      assert.ok(J(id).build!.pr, `the draft pull request was opened: ${JSON.stringify(dump)}`); assert.deepEqual([J(id).build!.pr!.draft, J(id).build!.pr!.sha], [true, r.state.pushedSha]);
      for (const t of J(id).tasks) { assert.ok(!t.holdpoint, `no task was held: ${t.title} ${t.holdpoint?.reason}`); assert.notEqual(t.status, 'todo', `no task was put back: ${t.title}`); }
      assert.ok(!J(id).log.some(l => /stopped without your Stop|Stopped by the owner|Stale/i.test(l.text)), 'nothing in the thread says the run stopped');
      assert.equal(r.prov.writers.length, 4, 'the writer\'s four requests: search, read, edit, final');
      assert.ok(r.ciReads.length >= 3, `the CI wait polled the run: ${r.ciReads}`);
      assert.equal(ciWaitOf(id), null, 'the wait is over');
      /* the clock really was a hidden page's: nothing fired more often than once a minute, and the heartbeat ran late against its 30 s lease */
      assert.ok(fires.length >= 5, `timers fired through the clock: ${fires.length}`); assert.ok(fires.every(f => f.gap >= MINUTE - 1500), `none sooner than a minute: ${JSON.stringify(fires.filter(f => f.gap < MINUTE - 1500))}`);
      const beats = fires.filter(f => f.ms === 8000); assert.ok(beats.length >= 1, 'the lease heartbeat fired at least once'); assert.ok(beats.every(f => f.gap > 30_000), 'every heartbeat came after its 30 s lease had run out');
    } finally { Date.now = realNow; setSteadyClock(null); await r.cleanup(); }
  });

  /* (ii) + (iii) the run lock and the lease, with a minimal in-memory navigator.locks */
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.g0.a_second_page_cannot_take_a_live_job_even_after_its_lease_time_ran_out_and_the_owners_late_renewal_succeeds',
    evidence: ['production-behavior'], sourceRef: 'hubOwnership.acquireJobLease takeRunLock (navigator.locks.request(jobRunLockName, {ifAvailable})) + renewJobLease/validateJobLease sameOwner' }, async () => {
    const held = new Map<string, number>(), requests: string[] = [];
    const locks = { request(name: string, options: { ifAvailable?: boolean }, cb: (lock: unknown) => Promise<void> | void): Promise<unknown> {
      requests.push(name);
      if (options?.ifAvailable && held.has(name)) return Promise.resolve(cb(null));
      held.set(name, (held.get(name) ?? 0) + 1);
      return Promise.resolve(cb({ name })).finally(() => { held.set(name, held.get(name)! - 1); if (!held.get(name)) held.delete(name); });
    } };
    const prev = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    Object.defineProperty(globalThis, 'navigator', { value: { ...((globalThis as { navigator?: object }).navigator ?? {}), locks }, configurable: true, writable: true });
    const leases: JobLease[] = [];
    try {
      const jobId = 'hidden-page-job', now = realNow();
      const first = (await acquireJobLease(jobId, now))!; assert.ok(first); leases.push(first);
      assert.deepEqual(requests, [jobRunLockName(jobId)], 'the run holds a Web Lock named for the job'); assert.ok(held.has(jobRunLockName(jobId)), 'and keeps it while it runs');
      /* the lease's time ran out (the page was hidden for ten minutes), but its page is alive: a second page cannot take the job */
      assert.equal(await acquireJobLease(jobId, now + 10 * 60_000), undefined, 'a second page gets nothing while the first holds the run lock');
      assert.equal(await acquireJobLease(jobId, now + 60 * 60_000), undefined, 'however long it has been');
      /* the owner's late renewal and a dispatch's validation are still the owner's */
      await renewJobLease(first, now + 10 * 60_000);
      const stored = JSON.stringify({ ...first, expiresAt: now + 30_000 });
      assert.doesNotThrow(() => validateJobLease(stored, first, now + 10 * 60_000), 'a dispatch after the lease time is still the owner\'s');
      assert.throws(() => validateJobLease(JSON.stringify({ ...first, stopped: true, expiresAt: 0 }), first, now), /ownership was released/);
      assert.throws(() => validateJobLease(JSON.stringify({ ...first, owner: 'someone-else', epoch: first.epoch + 1 }), first, now), /another scheduler took this job \(epoch 2, this one held 1\)/);
      assert.throws(() => validateJobLease(undefined as never, first, now), /Stale Hub execution owner/);
      await renewJobLease(first, now + 20 * 60_000);   // and again, much later
      /* (iii) the first page goes away (releases): the lock is free, the second takes the job and the first's renewal is refused in words */
      await releaseJobLease(first); assert.ok(!held.has(jobRunLockName(jobId)), 'releasing frees the run lock');
      const second = (await acquireJobLease(jobId, now + 20 * 60_000 + 1))!; assert.ok(second, 'the second page takes it once the first is gone'); leases.push(second);
      assert.equal(second.epoch, first.epoch + 1);
      await assert.rejects(() => renewJobLease(first, now + 20 * 60_000 + 2), /Stale Hub execution owner: .*another scheduler took this job \(epoch 2, this one held 1\)/);
      await renewJobLease(second, now + 20 * 60_000 + 3);   // and the new owner is unaffected
      await releaseJobLease(second);
      /* without navigator.locks time decides, as before: an expired lease is taken (Node, tests) */
      delete (globalThis as { navigator?: object }).navigator; Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true, writable: true });
      const other = 'no-locks-job', a = (await acquireJobLease(other, now))!; leases.push(a);
      assert.equal(await acquireJobLease(other, now + 10_000), undefined, 'an unexpired lease is its owner\'s');
      const b = (await acquireJobLease(other, now + 40_000))!; assert.ok(b, 'without Web Locks, an expired lease is taken'); leases.push(b); assert.equal(b.epoch, a.epoch + 1);
    } finally {
      for (const l of leases) await releaseJobLease(l).catch(() => undefined);
      if (prev) Object.defineProperty(globalThis, 'navigator', prev); else delete (globalThis as { navigator?: object }).navigator;
    }
  });

  /* (iv) who asked for an abort is recorded: lease loss is not "stopped by owner"; the owner's Stop is */
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.g0.an_abort_by_lease_loss_is_not_recorded_as_stopped_by_owner_and_the_owners_stop_is',
    evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'hub.ts heartbeatFor → abortBecause(...); runJob scheduler.stopped reason = abortWhy; stopJob → OWNER_STOP_REASON' }, async () => {
    /* abortWhy reads the reason in words */
    const asString = new AbortController(); asString.abort('because words'); assert.equal(abortWhy(asString.signal), 'because words');
    const asError = new AbortController(); asError.abort(new DOMException('lost it', 'AbortError')); assert.equal(abortWhy(asError.signal), 'lost it');
    const none = new AbortController(); none.abort(); assert.equal(abortWhy(none.signal), 'stopped (no reason was recorded)', 'a bare abort is not "stopped by owner"');
    assert.equal(OWNER_STOP_REASON, 'stopped by owner');
    /* the heartbeat on a fast test clock, so a lost lease is seen within a few real milliseconds */
    setSteadyClock({ every(ms: number, fn: () => void) { const h = setInterval(fn, Math.min(ms, 20)); return () => clearInterval(h); } });
    try {
      /* A: another scheduler takes the job while the writer's turn is in flight */
      let release!: () => void; const gate = new Promise<void>(res => { release = res; });
      const a = rig({ writer: n => (n === 0 ? { text: 'No change needed.' } : { text: 'ok' }), holdFinal: () => gate });
      let stolen: JobLease | undefined;
      try {
        const id = await begin(a);
        await waitFor(() => a.prov.writers.length >= 1, 'the writer\'s request to be in flight', 40000, dumpOf(a, id));
        stolen = await acquireJobLease(id, Date.now() + 10 * 60_000);   // a scheduler that sees the lease as expired takes it (no Web Locks here)
        assert.ok(stolen && stolen.epoch >= 2, 'the second scheduler took the job');
        await waitFor(() => /lost ownership/.test(J(id).log.map(l => l.text).join('\n')) || stoppedEvents(id).length > 0 || J(id).tasks.some(t => /lost ownership/.test(t.holdpoint?.reason ?? '')), 'the run to notice', 3000, dumpOf(a, id)).catch(() => undefined);
        release();
        await waitFor(() => !isJobBusy(id) && stoppedEvents(id).length > 0, 'the run to unwind', 40000, dumpOf(a, id));
        const reason = stoppedEvents(id).at(-1)!.reason!;
        assert.notEqual(reason, OWNER_STOP_REASON, `lease loss is not "stopped by owner": ${reason}`);
        assert.match(reason, /lost ownership of the job: .*another scheduler took this job \(epoch \d+, this one held \d+\)/);
        const held = J(id).tasks.filter(t => t.holdpoint?.kind === 'paused-safely' && /^The run stopped: lost ownership/.test(t.holdpoint.reason));
        assert.ok(held.length >= 1, `a task the run left doing is put back with the reason: ${JSON.stringify(dumpOf(a, id)())}`);
        assert.ok(held.every(t => t.status === 'todo'), 'and is todo, not failed'); assert.equal(J(id).status, 'stopped');
        assert.ok(J(id).log.some(l => /The run stopped without your Stop: lost ownership/.test(l.text)), 'the thread says it stopped without his Stop');
        assert.equal(J(id).ownerStoppedAt, undefined, 'the owner did not stop it');
      } finally { release(); if (stolen) await releaseJobLease(stolen).catch(() => undefined); await a.cleanup(); }
      /* B: the owner presses Stop */
      let release2!: () => void; const gate2 = new Promise<void>(res => { release2 = res; });
      const b = rig({ writer: n => (n === 0 ? { text: 'No change needed.' } : { text: 'ok' }), holdFinal: () => gate2 });
      try {
        const id = await begin(b);
        await waitFor(() => b.prov.writers.length >= 1, 'the writer\'s request to be in flight', 40000, dumpOf(b, id));
        assert.equal(b.commands.stop(id).ok, true); release2();
        await waitFor(() => !isJobBusy(id) && stoppedEvents(id).length > 0, 'the run to unwind', 40000, dumpOf(b, id));
        assert.equal(stoppedEvents(id).at(-1)!.reason, OWNER_STOP_REASON, 'the owner\'s Stop is "stopped by owner"');
        assert.ok(!J(id).log.some(l => /stopped without your Stop/.test(l.text)), 'and is not reported as stopping on its own');
      } finally { release2(); await b.cleanup(); }
    } finally { setSteadyClock(null); }
  });
} finally { Date.now = realNow; for (const dir of fixtures) rmSync(dir, { recursive: true, force: true }); finishEvidenceSuite('v6885-s3-gate0-hidden'); }
void getJobs;
