// v6.8.8.4 Gate G (page side) — truth during and after the CI wait: a CI read that cannot reach the run says why (G3), the
// checker is chosen against the writer that ran and a read-only seat Ty seated is kept (G4), and zero repairs means zero (G6).
// Production functions on a substituted GitHub transport; nothing sleeps (pollMs 0). $0: no provider, no network.
import { ciReceiptFields } from '../support/sandboxCi';
import '../support/setup';
import { strict as assert } from 'node:assert';
import { role, heldEngine } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ciVerifyCodeChange, ciReadFault, CI_READ_RETRIES, repositoryCrew, writerThatRan, independentChecks, diffReviewer, type CiRun } from '../../src/utils/hubCiLane';
import { crewLine } from '../../src/utils/hubBrief';
import { newBuildRecord } from '../../src/utils/hubBuild';
import { hubCommands } from '../../src/utils/hubCommands';
import { jobThread } from '../../src/utils/hubThread';
import { repairLimitOf, repairLimitLine, DEFAULT_MAX_REPAIRS } from '../../src/utils/hubRepairLimit';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const GREEN = ciReceiptFields();
const sha = 'c'.repeat(40), json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const opts = (waitMs = 60_000) => ({ waitMs, pollMs: 0, now: (() => { let t = 0; return () => (t += 1); })() });

/** The publisher: the push always lands on `sha`; each ci-run read answers from `script` in turn (the last one repeats). */
type Read = CiRun | { error: string; code: string; reason?: string; status?: number };
function launcher(script: Read[]) {
  const calls: Array<Record<string, unknown>> = []; let i = 0;
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body)); calls.push(b);
    if (b.action === 'checkpoint') return json({ ok: true, value: { sha, state: 'pushed' } });
    if (b.action === 'ci-run') { const r = script[Math.min(i++, script.length - 1)]; return 'error' in r ? json({ ok: false, error: r.error, code: r.code, ...(r.reason ? { reason: r.reason } : {}) }, r.status ?? 400) : json({ ok: true, value: r }); }
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
  return { calls, reads: () => calls.filter(c => c.action === 'ci-run').length };
}

/* ── G3: no access is not "still waiting" ───────────────────────────────────────────────────────────────────────────── */
await provesAsync({ claim: undefined as never, id: 'v6884.gate_g.a_forbidden_or_private_ci_read_ends_the_wait_at_once_naming_the_actions_permission', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange / ciReadFault: code forbidden|private → one read, inconclusive, fault' }, async () => {
  try {
    for (const code of ['forbidden', 'private']) {
      const l = launcher([{ error: 'GitHub says no', code, status: 403 }, { state: 'green', sha, ...GREEN }]);
      const r = await ciVerifyCodeChange('job1', 'g', undefined, opts());
      assert.equal(l.reads(), 1, `${code}: the wait ends at the first read, no retry`);
      assert.deepEqual([r.passed, r.inconclusive, r.fault], [false, 'unavailable', code]);
      assert.match(r.detail, /Actions: Read-only/, `${code}: the detail names the token's Actions permission`);
      assert.match(r.detail, /Recheck/); assert.doesNotMatch(r.detail, /no run yet|still running/);
      assert.equal(r.sha, sha, 'it still names the pushed commit');
    }
    assert.match(ciReadFault(Object.assign(new Error('x'), {})).line, /could not read the CI run \(offline\)/, 'not a GitHubClientError: a passing fault, offline');
  } finally { setGitHubTransportForTests(null); }
});
await provesAsync({ claim: undefined as never, id: 'v6884.gate_g.auth_and_not_connected_say_connect_github_and_a_publisher_refusal_names_its_reason', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciReadFault: auth | not_connected → connect; reason → definite' }, async () => {
  try {
    for (const code of ['auth', 'not_connected']) {
      const l = launcher([{ error: 'no token', code, status: 401 }, { state: 'green', sha, ...GREEN }]);
      const r = await ciVerifyCodeChange('job1', 'g', undefined, opts());
      assert.equal(l.reads(), 1); assert.deepEqual([r.passed, r.inconclusive, r.fault], [false, 'unavailable', code]);
      assert.match(r.detail, /Connect GitHub in Settings/); assert.doesNotMatch(r.detail, /Actions: Read-only/);
    }
    const l = launcher([{ error: 'This job has no grant.', code: 'refused', reason: 'NO_GRANT', status: 400 }, { state: 'green', sha, ...GREEN }]);
    const r = await ciVerifyCodeChange('job1', 'g', undefined, opts());
    assert.equal(l.reads(), 1, 'a publisher refusal with a reason is definite');
    assert.deepEqual([r.passed, r.inconclusive, r.fault], [false, 'unavailable', 'NO_GRANT']);
    assert.match(r.detail, /The publisher refused to read the CI run \(NO_GRANT\): This job has no grant\./);
  } finally { setGitHubTransportForTests(null); }
});
await provesAsync({ claim: undefined as never, id: 'v6884.gate_g.a_passing_fault_is_read_again_and_the_last_state_is_kept_three_in_a_row_is_reported', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange: CI_READ_RETRIES passing faults in a row, the last run kept, a good read resets the count' }, async () => {
  try {
    assert.equal(CI_READ_RETRIES, 3);
    /* offline twice, then green: passes */
    let l = launcher([{ error: 'x', code: 'offline', status: 500 }, { error: 'x', code: 'offline', status: 500 }, { state: 'green', sha, runId: 9, url: 'https://github.com/x/y/actions/runs/9', ...GREEN }]);
    const ok = await ciVerifyCodeChange('job1', 'g', undefined, opts());
    assert.equal(l.reads(), 3); assert.equal(ok.passed, true); assert.equal(ok.inconclusive, undefined); assert.equal(ok.fault, undefined);
    /* the last state read is kept across a fault: running, offline, green (it is not reset to "no run yet") */
    l = launcher([{ state: 'running', sha }, { error: 'x', code: 'offline', status: 500 }, { state: 'green', sha, runId: 9, ...GREEN }]);
    assert.equal((await ciVerifyCodeChange('job1', 'g', undefined, opts())).passed, true);
    /* running, then three offline in a row: inconclusive with the reason, the count, and the kept state ("running", not "no run") */
    l = launcher([{ state: 'running', sha, url: 'https://github.com/x/y/actions/runs/9' }, { error: 'x', code: 'offline', status: 500 }]);
    const three = await ciVerifyCodeChange('job1', 'g', undefined, opts());
    assert.equal(l.reads(), 1 + CI_READ_RETRIES, 'one good read, then three faults, then it stops');
    assert.deepEqual([three.passed, three.inconclusive, three.fault], [false, 'unavailable', 'offline']);
    assert.match(three.detail, /could not read the CI run \(offline\)/); assert.match(three.detail, /3 times in a row/);
    assert.match(three.detail, /last state read was: .*running/i, 'the last state is the running run, not "no run yet"');
    /* a good read in between resets the count: two faults, a running read, two faults, green */
    l = launcher([{ error: 'x', code: 'offline', status: 500 }, { error: 'x', code: 'offline', status: 500 }, { state: 'running', sha }, { error: 'x', code: 'offline', status: 500 }, { error: 'x', code: 'offline', status: 500 }, { state: 'green', sha, ...GREEN }]);
    assert.equal((await ciVerifyCodeChange('job1', 'g', undefined, opts())).passed, true, 'faults are counted in a row');
    assert.equal(l.reads(), 6);
  } finally { setGitHubTransportForTests(null); }
});

/* ── G4: the checker is independent of the writer that ran; a seated reviewer is kept ───────────────────────────────── */
const lead = (p: string, m = 'm') => role('lead', p, m, { kind: 'lead', canWrite: false });
const L = (provider: string, over: Record<string, unknown> = {}) => role(provider + '-' + Math.random().toString(36).slice(2, 5), provider, 'm', over as never);
function repoJob(roles: ReturnType<typeof role>[]): HubJob {
  const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
  j.roles = roles; j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } as never;
  j.build = newBuildRecord(null, 'self');
  return j;
}
proves({ claim: undefined as never, id: 'v6884.gate_g.repositoryCrew_keeps_a_read_only_seat_ty_seated_and_still_drops_a_retired_local_one', evidence: 'production-behavior', sourceRef: 'hubCiLane.repositoryCrew' }, () => {
  const roles = [lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false }), role('local', 'ollama', 'llama', { canWrite: false, resource: 'ollama' } as never), role('localw', 'ollama', 'llama', { resource: 'ollama' } as never)];
  assert.deepEqual(repositoryCrew(roles).map(r => r.id), ['lead', 'builder', 'checker', 'localw'], 'the read-only Gemini seat Ty seated is kept; the read-only local seat is dropped (a writing one is kept as a writer, as before)');
  assert.deepEqual(repositoryCrew([]), []);
});
proves({ claim: undefined as never, id: 'v6884.gate_g.writerThatRan_is_the_replacement_recorded_on_the_task_else_the_seat', evidence: 'production-behavior', sourceRef: 'hubCiLane.writerThatRan' }, () => {
  const roles = [lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol')];
  assert.equal(writerThatRan({ roleId: 'builder', workerOverride: { provider: 'gemini' } }, roles), 'gemini', 'the replacement that ran, not the GPT seat the plan assigned');
  assert.equal(writerThatRan({ roleId: 'builder' }, roles), 'gpt', 'no override: the seat\'s provider');
  assert.equal(writerThatRan({ roleId: 'nobody' }, roles), '', 'no seat, no override: nothing');
  /* and the checker is chosen against it: a Gemini replacement is not read by the Gemini seat, GPT's own task is */
  const crew = [lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  assert.equal(diffReviewer(crew, writerThatRan({ roleId: 'builder', workerOverride: { provider: 'gemini' } }, crew))!.id, 'lead', 'against Gemini the checker is on another provider (the Lead)');
  assert.notEqual(diffReviewer(crew, writerThatRan({ roleId: 'builder', workerOverride: { provider: 'anthropic' } }, crew))!.id, 'lead', 'against the Lead\'s own provider the Lead does not read');
});
proves({ claim: undefined as never, id: 'v6884.gate_g.the_crew_sentence_says_before_any_spend_who_reads_each_writers_diff_or_that_no_one_can', evidence: 'production-behavior', sourceRef: 'hubBrief.crewLine / hubCiLane.independentChecks' }, () => {
  const say = (roles: ReturnType<typeof role>[]) => crewLine(repoJob(roles));
  const CI = 'your CI Mac checks each change';
  /* Claude leads + GPT builds + a read-only Gemini seat: Gemini reads GPT's diff (the Lead here is a seat that writes, so the read-only seat is the first choice) */
  assert.equal(say([role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: true }), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })]), `Claude leads, GPT builds; ${CI} and Gemini reads the diff`);
  /* a read-only Gemini seated ahead of a read-only Lead: it is the first read-only seat on another provider, so it reads */
  assert.equal(say([role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false }), lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol')]), `Claude leads, GPT builds; ${CI} and Gemini reads the diff`);
  /* a read-only Lead listed first: the seated read-only Gemini (not the Lead) still reads GPT's diff; a read-only Lead is the reader only when no other read-only seat is on another provider */
  assert.equal(say([lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })]), `Claude leads, GPT builds; ${CI} and Gemini reads the diff`);
  /* Claude leads + GPT builds, no third seat: Claude reads */
  assert.equal(say([lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol')]), `Claude leads, GPT builds; ${CI} and Claude reads the diff`);
  /* all one provider: no one can */
  assert.equal(say([lead('gpt'), role('builder', 'gpt', 'gpt-6-luna')]), `GPT leads, GPT builds; ${CI}, and no seat on another provider reads the diff yet`);
  assert.equal(say([role('solo', 'anthropic', 'claude-sonnet-5', { kind: 'lead' })]), `Claude plans and builds; ${CI}, and no seat on another provider reads the diff yet`);
  /* GPT and Claude both write, no third provider: each is the other's reader */
  const two = [role('w1', 'gpt', 'gpt-6-sol'), role('w2', 'anthropic', 'claude-sonnet-5')];
  assert.deepEqual(independentChecks(two).map(p => [p.writer.id, p.reviewer?.id]), [['w1', 'w2'], ['w2', 'w1']]);
  assert.equal(say(two), `GPT and Claude builds; ${CI} and Claude and GPT read the diff`);
  /* one reader per writer's provider; an openai seat and a gpt seat are one writer */
  assert.equal(independentChecks([role('a', 'openai', 'gpt-6-sol'), role('b', 'gpt', 'gpt-6-luna'), role('c', 'gemini', 'gemini-3.5-flash')]).length, 2, 'openai and gpt are one provider, so one pair; Gemini writes too');
  /* nothing says "can read X's changes yet" unless a writer's own provider is the only one there: a retired local seat is never a writer or a reader */
  assert.deepEqual(independentChecks([role('w1', 'gpt', 'gpt-6-sol'), role('local', 'ollama', 'llama', { resource: 'ollama' } as never)]).map(p => [p.writer.id, p.reviewer?.id]), [['w1', undefined]]);
  /* the provider sandbox lane says its own checker */
  const sandbox = repoJob([lead('anthropic'), role('builder', 'gpt', 'gpt-6-sol')]); sandbox.codeJob = { ...sandbox.codeJob!, lane: 'remote-verified' } as never;
  assert.equal(crewLine(sandbox), 'Claude leads, GPT builds; the provider sandbox checks each change and Claude reads the diff');
});

/* ── G6: zero repairs means zero ─────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim: undefined as never, id: 'v6884.gate_g.repairLimitOf_keeps_zero_and_defaults_only_when_unset_and_the_line_says_the_limit', evidence: 'production-behavior', sourceRef: 'hubRepairLimit.repairLimitOf / repairLimitLine' }, () => {
  assert.equal(repairLimitOf({ maxRepairs: 0 }), 0, 'before: 0 || 2 was 2');
  assert.equal(repairLimitOf({ maxRepairs: 1 }), 1); assert.equal(repairLimitOf({}), 2); assert.equal(repairLimitOf(undefined), 2); assert.equal(DEFAULT_MAX_REPAIRS, 2);
  assert.match(repairLimitLine(0), /^Repair limit: none\./); assert.match(repairLimitLine(1), /^Repair limit: up to 1 repair per task /); assert.match(repairLimitLine(2), /up to 2 repairs per task/);
});
proves({ claim: undefined as never, id: 'v6884.gate_g.a_repository_job_started_with_zero_repairs_keeps_zero_and_the_plan_entry_ends_with_the_limit', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubCommands.start({repository}) → job.settings.maxRepairs = repairLimitOf; hubThread plan entry' }, () => {
  const commands = hubCommands(heldEngine().deps);
  const roles = () => [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
  const base = { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2 };
  setJobs([]);
  const started = (maxRepairs: number | undefined) => {
    const r = commands.start({ ask: 'Change the message.', repository: { rootId: 'self' }, roles: roles(), settings: { ...base, ...(maxRepairs === undefined ? {} : { maxRepairs }) } as never });
    assert.equal(r.ok, true, r.reason); return getJobs().find(j => j.id === r.jobId)!;
  };
  const zero = started(0), one = started(1), unset = started(undefined);
  assert.deepEqual([zero.settings.maxRepairs, one.settings.maxRepairs, unset.settings.maxRepairs], [0, 1, 2], 'a repository job keeps 0 (it was 2), keeps 1, and takes 2 only when unset');
  /* the plan entry ends with the limit line */
  const planOf = (j: HubJob) => { const withTasks = { ...j, tasks: [{ id: 't1', title: 'Change the message', detail: 'd', roleId: 'builder', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 } as HubTask] } as HubJob; return jobThread(withTasks).find(e => e.kind === 'plan')!; };
  assert.match(planOf(zero).text, /^1\. Change the message[^\n]*\nRepair limit: none\. A failed check stops for you; nothing is retried\.$/);
  assert.match(planOf(one).text, /\nRepair limit: up to 1 repair per task after a failed check, then it stops for you\.$/);
  assert.match(planOf(unset).text, /\nRepair limit: up to 2 repairs per task after a failed check, then it stops for you\.$/);
  setJobs([]);
});

finishEvidenceSuite('v6884-gate-g-hub');
