// v6.8.8.5 Gate A (A4-A8) — the CI lane's own rules, at unit level. $0: no provider, no network, nothing leaves the machine.
//   A4  a writer that changed nothing is said as that (noChangeLine, verificationDecision), never pushed (publisher EMPTY_CANDIDATE),
//       and ciVerifyCodeChange maps the refusal to ci:no-change.
//   A5  a read that is refused names its reason (readProblem, baseCheck); the publisher's reads wait for a change in flight and run
//       beside each other (READ_ACTIONS, readWaitMs).
//   A6  Start is governed by readiness (repositoryReadiness; hubCommands.start; the box's Start and its reason line).
//   A7  required checks (requiredChecksFor, ciVerdict "incomplete", ciCoverageLine, laneCounts; the publisher's requiredChecks, the
//       ci-run read's `required`, the receipt rows' counts, CI_REQUIRED_NOT_RUN on the draft pull request).
//   A8  a cancelled job never pushes or keeps waiting: wait() and ciVerifyCodeChange with an AbortSignal.
// Production functions on substituted transports and the real publisher over a local bare repository (tests/support/publisherFixture.ts).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createElement } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GitHubFault } from '../../scripts/github/service.mjs';
import { READ_ACTIONS, requiredMissing as publisherRequiredMissing } from '../../scripts/github/publisher.mjs';
import { publisherFixture, fixtures } from '../support/publisherFixture';
import { sandboxLog, RUN_46470632142, stageSandboxRun, type ProbeResult } from '../support/sandboxCi';
import { role, scriptedEngine } from '../support/fixtures';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { setGitHubTransportForTests, GitHubClientError } from '../../src/utils/githubClient';
import { baseCheck, readProblem, REFUSAL_SENTENCE } from '../../src/utils/hubBuild';
import { hubCommands } from '../../src/utils/hubCommands';
import { verificationDecision } from '../../src/utils/hubNextStep';
import { BriefBox } from '../../src/components/HubSayIt';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { CI_NO_CHANGE, noChangeLine, ciVerifyCodeChange, ciVerdict, ciCoverageLine, ciRunLine, laneCounts, requiredChecksFor, REQUIRED_CHECKS_ANY_CHANGE, MODEL_INTEGRATION_CHECK, repositoryReadiness, wait, requiredMissing, type CiRun } from '../../src/utils/hubCiLane';

console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const sha = 'c'.repeat(40);
const reasonOf = (reason: string | null, code?: string) => (e: unknown) => e instanceof GitHubFault && e.reason === reason && (code === undefined || e.code === code);
const ID = (s: string) => `v6885.${s}`;
const claim = undefined as never;

/** The launcher, substituted: the push of the work-in-progress checkpoint and the read of the run. `onRun` sees each ci-run read (its 1-based number). */
function launcher(runs: Array<CiRun | 'throw'>, opts: { pushFails?: string; onRun?: (n: number) => void } = {}) {
  const calls: Array<Record<string, unknown>> = []; let i = 0, n = 0;
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body)); calls.push(b);
    if (b.action === 'checkpoint') return opts.pushFails ? json({ ok: false, error: 'refused', code: 'conflict', reason: opts.pushFails }, 409) : json({ ok: true, value: { sha, state: 'pushed' } });
    if (b.action === 'ci-run') { opts.onRun?.(++n); const r = runs[Math.min(i++, runs.length - 1)]; return r === 'throw' ? json({ ok: false, error: 'x', code: 'offline' }, 500) : json({ ok: true, value: r }); }
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
  return calls;
}
const fast = { waitMs: 5000, pollMs: 1 };
const row = (id: string, result: 'passed' | 'failed' | 'not run' | 'not applicable', code = 'OK', counts: Record<string, number> = {}) => ({ id, result, code, ...counts });
const REQUIRED = [...REQUIRED_CHECKS_ANY_CHANGE];
const GREEN_ROWS = [row('kit-self-check', 'passed'), row('ci-typecheck', 'passed'), row('ci-build', 'passed'), row('ci-preflight', 'passed')];

// The publisher's wait timer is unref'd (the launcher's server keeps a real process alive); nothing else would here.
const keepAlive = setInterval(() => {}, 50);
try {
// ══ A4 · a writer that changed nothing is said as that ═════════════════════════════════════════════════════════════
await provesAsync({ claim, id: ID('a4.no_change_line_quotes_the_last_message_says_none_was_sent_and_cuts_a_long_one'), evidence: 'production-behavior', sourceRef: 'hubCiLane.noChangeLine, CI_NO_CHANGE' }, async () => {
  assert.equal(CI_NO_CHANGE, 'ci:no-change');
  const quoted = noChangeLine('I looked at the file and it already says that.');
  assert.match(quoted, /^The writer made no change/); assert.match(quoted, /nothing was pushed/i);
  assert.ok(quoted.includes('I looked at the file and it already says that.'), 'the last message is quoted');
  assert.match(noChangeLine(''), /sent no message/i); assert.match(noChangeLine('   \n  '), /sent no message/i, 'blank is no message');
  assert.equal(noChangeLine('a\n\n   b\tc').includes('a b c'), true, 'whitespace is collapsed to one line');
  const long = noChangeLine('x'.repeat(2000));
  assert.ok(long.includes('…'), 'a long message is cut with an ellipsis'); assert.ok(long.length < 700, `bounded (${long.length})`); assert.ok(!long.includes('x'.repeat(401)));
  assert.ok(!noChangeLine('x'.repeat(400)).includes('…'), 'a message at the bound is not cut');
});

const task = (over: Partial<HubTask> = {}): HubTask => ({ id: 'A', title: 'A', detail: 'Change it.', roleId: 'w', status: 'review', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, estimateUsd: 0.05,
  verification: 'failed', producedFiles: ['index.js'], ...over });
const noChangeJob = (tools: string[] | null, last = 'Nothing to change.'): HubJob => {
  const j = newJob('No change', '', 'Change the message.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), maxRepairs: 2 } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-sol')];
  return { ...j, status: 'stopped', consentAt: 1, startedAt: 1, tasks: [task({
    checkResults: [{ kind: 'script', passed: false, target: CI_NO_CHANGE, detail: noChangeLine(last), inconclusive: 'unavailable' }] as never,
    ...(tools ? { writerTurns: [{ at: 1, tools, grant: null, stagedCommit: null, changedFiles: 0 }] } : {}) } as Partial<HubTask>)] };
};
await provesAsync({ claim, id: ID('a4.the_decision_says_the_writer_made_no_change_and_offers_no_recheck'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision (target ci:no-change)' }, async () => {
  const d = verificationDecision(noChangeJob(['workspace_read', 'workspace_edit']))!;
  assert.ok(d, 'the task waits for a decision');
  assert.match(d.sentence, /^The writer made no change/);
  assert.doesNotMatch(d.sentence, /checks? (did not run|could not run|failed)/, 'not the generic "checks did not run"');
  assert.equal(d.recheck, undefined, 'nothing was pushed, so there is nothing to run again');
  const after = verificationDecision({ ...noChangeJob(['workspace_edit']), tasks: [task({ checkResults: noChangeJob(null).tasks[0].checkResults }), task({ id: 'A-r1', repairOfTaskId: 'A', repairRootTaskId: 'A', checkResults: noChangeJob(null).tasks[0].checkResults, writerTurns: [{ at: 1, tools: ['workspace_edit'], grant: null, stagedCommit: null, changedFiles: 0 }] } as Partial<HubTask>)] })!;
  assert.match(after.sentence, /^The writer made no change after 1 repair/);
});
await provesAsync({ claim, id: ID('a4.the_repair_is_disabled_with_the_tools_the_writer_had_unless_it_had_a_tool_that_changes_the_copy'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision ← WriterTurnRecord.tools, COPY_WRITE_TOOLS' }, async () => {
  const readOnly = verificationDecision(noChangeJob(['workspace_search', 'workspace_read']))!;
  assert.equal(readOnly.repair.enabled, false);
  assert.match(readOnly.repair.reason!, /workspace_search/); assert.match(readOnly.repair.reason!, /workspace_read/, 'it names the tools the writer had');
  assert.match(readOnly.repair.reason!, /not offered a tool that changes the copy/);
  assert.match(verificationDecision(noChangeJob([]))!.repair.reason!, /none/, 'a writer with no tools at all says none');
  for (const write of ['workspace_edit', 'workspace_write', 'workspace_delete', 'workspace_move']) {
    const d = verificationDecision(noChangeJob(['workspace_read', write]))!;
    assert.equal(d.repair.enabled, true, `${write} is a tool that changes the copy`); assert.equal(d.repair.reason, undefined);
  }
  assert.equal(verificationDecision(noChangeJob(null))!.repair.enabled, true, 'no turn recorded: the repair is not blocked on a guess');
  const busy = verificationDecision(noChangeJob(['workspace_read']), { busy: true })!;
  assert.equal(busy.repair.enabled, false); assert.match(busy.repair.reason!, /still working/, 'a busy job says so first');
});

await provesAsync({ claim, id: ID('a4.ci_verify_maps_an_empty_candidate_refusal_to_no_change_and_reads_no_run'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange (EMPTY_CANDIDATE → ci:no-change)' }, async () => {
  const calls = launcher([{ state: 'green', sha }], { pushFails: 'EMPTY_CANDIDATE' });
  const r = await ciVerifyCodeChange('job1', 'g', undefined, fast);
  assert.deepEqual([r.passed, r.target, r.inconclusive], [false, CI_NO_CHANGE, 'unavailable']);
  assert.match(r.detail, /^The writer made no change/); assert.doesNotMatch(r.detail, /could not be pushed|EMPTY_CANDIDATE/);
  assert.deepEqual(calls.map(c => c.action), ['checkpoint'], 'no CI run is read for a candidate that was not pushed');
  assert.equal(REFUSAL_SENTENCE.EMPTY_CANDIDATE.length > 20, true, 'the refusal has its own sentence for any other caller');
  launcher([], { pushFails: 'JOB_BRANCH_EXISTS' });
  assert.equal((await ciVerifyCodeChange('job1', 'g', undefined, fast)).target, 'ci:push', 'any other refusal stays a push failure');
});

await provesAsync({ claim, id: ID('a4.the_publisher_refuses_an_empty_candidate_and_pushes_nothing'), evidence: ['production-behavior'], sourceRef: 'publisher.checkpoint → EMPTY_CANDIDATE' }, async () => {
  const f = publisherFixture({ repository: true }); await f.auth({ issue: null });
  await assert.rejects(() => f.call({ action: 'checkpoint', gate: 'ci-1', wip: true }), reasonOf('EMPTY_CANDIDATE', 'conflict'), 'the copy is the commit it was staged from');
  assert.equal(f.git(f.remote, ['branch', '--list', 'locai/*']), '', 'nothing was pushed'); assert.ok(!f.writes.some(w => /\/git\/(refs|commits)/.test(w)), 'nothing was written to GitHub');
  writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("changed");\n');
  assert.equal((await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true })).state, 'pushed', 'a real change is pushed (the same gate was not used up by the refusal)');
  f.unchanged();
});

// ══ A5 · a refused read names its reason; reads wait and run side by side ══════════════════════════════════════════
const rec = { at: 1, branch: 'main', head: sha };
proves({ claim, id: ID('a5.a_refused_read_names_the_reason_and_the_refusals_own_sentence_a_network_error_keeps_check_the_connection'), evidence: 'production-behavior', sourceRef: 'hubBuild.readProblem / baseCheck(problem)' }, () => {
  const busy = readProblem(new GitHubClientError('x', 'conflict', undefined, 'PUBLISHER_BUSY'));
  assert.deepEqual(busy, { sentence: REFUSAL_SENTENCE.PUBLISHER_BUSY, reason: 'PUBLISHER_BUSY' });
  const c = baseCheck(rec, null, busy);
  assert.equal(c.ok, false); assert.equal(c.reason, 'PUBLISHER_BUSY');
  assert.match(c.line, /PUBLISHER_BUSY/, 'the line names the reason'); assert.ok(c.line.includes('The publisher was answering another request'), 'and the refusal\'s own sentence');
  assert.doesNotMatch(c.line, /Check the connection/, 'a refusal is not a connection problem');
  const net = readProblem(new Error('fetch failed'));
  assert.equal(net.reason, undefined); assert.equal('reason' in net, false);
  const n = baseCheck(rec, null, net);
  assert.equal(n.reason, undefined); assert.match(n.line, /Check the connection/); assert.match(n.line, /fetch failed/);
  const bare = baseCheck(rec, null);
  assert.equal(bare.reason, undefined); assert.match(bare.line, /Check the connection/);
  const other = baseCheck(rec, null, readProblem(new GitHubClientError('x', 'conflict', undefined, 'LOCAL_RUN_ACTIVE')));
  assert.equal(other.reason, 'LOCAL_RUN_ACTIVE'); assert.ok(other.line.includes(REFUSAL_SENTENCE.LOCAL_RUN_ACTIVE.replace(/\.$/, '')));
});

await provesAsync({ claim, id: ID('a5.two_reads_at_once_both_succeed_and_a_read_is_never_refused_for_another_read'), evidence: 'production-behavior', sourceRef: 'publisher.exclusive (READ_ACTIONS: status, base, ci-run)' }, async () => {
  assert.deepEqual([...READ_ACTIONS].sort(), ['base', 'ci-run', 'pr-state', 'status']);
  const f = publisherFixture({ repository: true }); await f.auth({ issue: null });
  const [a, b, c, d] = await Promise.all([f.call({ action: 'status' }), f.call({ action: 'status' }), f.call({ action: 'ci-run' }), f.call({ action: 'base' })]);
  assert.ok(a && b && a.authorization, 'both status reads answered'); assert.deepEqual(a, b);
  assert.equal(c.state, 'none'); assert.ok(d, 'the base read answered beside them');
  assert.ok(!f.writes.length || f.writes.every(w => !/PUBLISHER_BUSY/.test(w)));
});
await provesAsync({ claim, id: ID('a5.a_read_waiting_longer_than_the_wait_is_refused_publisher_busy_saying_it_waited_and_a_change_still_refuses_a_change'), evidence: 'production-behavior', sourceRef: 'publisher.exclusive until(): readWaitMs → PUBLISHER_BUSY' }, async () => {
  let release!: () => void; const gate = new Promise<void>(r => { release = r; });
  const f = publisherFixture({ production: true, repository: true, readWaitMs: 1200, native: () => gate });
  const grant = () => f.auth({ egress: 'github-source-only', environmentId: undefined, scripts: undefined, issue: null });
  const change = grant();   // the native dialog stays open: a change is in flight
  const started = Date.now();
  const e = await f.call({ action: 'status' }).then(() => null, (x: unknown) => x as GitHubFault);
  assert.ok(e instanceof GitHubFault && e.reason === 'PUBLISHER_BUSY' && e.code === 'conflict', `refused PUBLISHER_BUSY (${e?.message})`);
  assert.match(String(e!.message), /waited/i, 'the detail says it waited'); assert.ok(Date.now() - started >= 1000, 'it did wait for the change first');
  await assert.rejects(() => f.call({ action: 'authorize', ownerApproved: true }), reasonOf('PUBLISHER_BUSY', 'conflict'), 'another change is refused at once, not waited for');
  release(); assert.equal((await change).lane, 'ci-verified');
  assert.ok((await f.call({ action: 'status' }))?.authorization, 'once the change ends, reads answer again');
});

// ══ A6 · Start is governed by readiness ════════════════════════════════════════════════════════════════════════════
proves({ claim, id: ID('a6.repository_readiness_needs_a_seat_a_writer_and_a_checker_on_another_provider'), evidence: 'production-behavior', sourceRef: 'hubCiLane.repositoryReadiness' }, () => {
  const none = repositoryReadiness([]);
  assert.equal(none.ready, false); assert.match(none.reason!, /no crew is seated/i);
  const local = repositoryReadiness([role('l', 'ollama', 'llama', { kind: 'lead', canWrite: true, resource: 'ollama' } as never)]);
  assert.equal(local.ready, false, 'a retired local seat is not a crew');
  const noWriter = repositoryReadiness([role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('c', 'claude', 'claude-sonnet-5', { canWrite: false })]);
  assert.equal(noWriter.ready, false); assert.match(noWriter.reason!, /no seat can change code/i);
  const sameProvider = repositoryReadiness([role('lead', 'gpt', 'gpt-6-sol', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-sol')]);
  assert.equal(sameProvider.ready, false); assert.match(sameProvider.reason!, /different provider/); assert.match(sameProvider.reason!, /\bw\b/, 'it names the writer it cannot check');
  const ready = repositoryReadiness([role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-sol')]);
  assert.deepEqual(ready, { ready: true });
  assert.equal(repositoryReadiness([role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-sol'), role('c', 'gpt', 'gpt-6-luna', { canWrite: false })]).ready, true, 'the Lead is on another provider from the writer: that checks it');
  const twoWriters = repositoryReadiness([role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('w1', 'gpt', 'gpt-6-sol'), role('w2', 'gemini', 'gemini-3.5-flash')]);
  assert.equal(twoWriters.ready, true, 'each writer has a seat on another provider');
});

await provesAsync({ claim, id: ID('a6.start_with_repository_and_an_unready_crew_is_refused_before_any_job_or_turn'), evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubCommands.start → repositoryReadiness' }, async () => {
  setJobs([]);
  const engine = scriptedEngine({}); const commands = hubCommands(engine.deps);
  const settings = { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, maxRepairs: 2 } as never;
  const unready = [role('lead', 'gpt', 'gpt-6-sol', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-luna')];
  const refused = commands.start({ ask: 'Change the message.', repository: { rootId: 'self' }, roles: unready, settings });
  assert.equal(refused.ok, false); assert.match(refused.reason!, /^Not ready to start/); assert.match(refused.reason!, /different provider/);
  assert.equal(getJobs().length, 0, 'no job was created'); assert.equal(engine.calls.length, 0, 'no turn was spent');
  const noSeat = commands.start({ ask: 'Change the message.', repository: { rootId: 'self' }, roles: [], settings });
  assert.equal(noSeat.ok, false); assert.match(noSeat.reason!, /^Not ready to start/); assert.equal(getJobs().length, 0);
  const viaIntegrate = commands.start({ ask: 'Integrate it.', repository: { rootId: 'self' }, integrates: [{ provider: 'gemini', model: 'gemini-4-unwired-fixture' }], roles: unready, settings });
  assert.equal(viaIntegrate.ok, false, '"Integrate with the Hub" starts the same way and is refused the same way'); assert.match(viaIntegrate.reason!, /^Not ready to start/); assert.equal(getJobs().length, 0);
  const ready = commands.start({ ask: 'Change the message.', repository: { rootId: 'self' }, roles: [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false }), role('w', 'gpt', 'gpt-6-sol')], settings });
  assert.equal(ready.ok, true, ready.reason); assert.equal(getJobs().length, 1, 'a ready crew starts');
  const plain = commands.start({ ask: 'Write a note.', roles: unready, settings });
  assert.equal(plain.ok, true, `a job that is not on LocAI's code is not governed by repository readiness (${plain.reason})`);
  setJobs([]);
});

await provesAsync({ claim, id: ID('a6.the_box_disables_start_and_shows_the_reason_when_locais_code_is_on_with_an_unready_crew'), evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt BriefBox [data-brief-start], [data-brief-not-ready] ← repositoryReadiness' }, async () => {
  (Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
  const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
  const click = async (el: Element | null) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
  const typeInto = async (el: Element | null, value: string) => { const key = Object.keys(el!).find(k => k.startsWith('__reactProps$'))!; await act(async () => { (el as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value } }); }); };
  const crewOf = (writerProvider: string) => ({
    roles: [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', writerProvider, 'gpt-6.1-sol', { name: 'Writer' })],
    seats: [{ seat: 'leads' as const, roleId: 'lead', why: '' }, { seat: 'builds' as const, roleId: 'w', why: '' }],
  });
  for (const [writerProvider, ready] of [['anthropic', false], ['gpt', true]] as const) {
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const starts: unknown[] = [];
    try {
      await act(async () => root.render(createElement(BriefBox, { crew: crewOf(writerProvider) as never, onStart: ((...a: unknown[]) => { starts.push(a); return undefined; }) as never, onByHand: () => {}, estimate: () => 'est $1' })));
      await typeInto(host.querySelector('[data-brief-ask]'), 'Make a page.');
      const start = () => host.querySelector('[data-brief-start]') as HTMLButtonElement;
      assert.equal(start().disabled, false, 'off LocAI\'s code the crew is not judged for repository work'); assert.equal(host.querySelector('[data-brief-not-ready]'), null);
      await click(host.querySelector('[data-brief-target="locai"]'));
      if (ready) {
        assert.equal(start().disabled, false); assert.equal(host.querySelector('[data-brief-not-ready]'), null); assert.match(start().textContent!, /^Start · plan est/);
        await click(start()); assert.equal(starts.length, 1, 'a ready crew starts');
      } else {
        assert.equal(start().disabled, true, 'Start is not offered');
        const line = host.querySelector('[data-brief-not-ready]');
        assert.ok(line, 'the reason is shown'); assert.match(line!.textContent!, /different provider/); assert.match(line!.textContent!, /not ready/i);
        assert.match(String(start().getAttribute('title')), /different provider/, 'and on Start itself');
        assert.equal(start().textContent, 'Start', 'no estimate is shown for a crew that cannot finish');
        await click(start()); assert.equal(starts.length, 0, 'pressing it starts nothing');
        await click(host.querySelector('[data-brief-target="locai"]'));
        assert.equal(host.querySelector('[data-brief-not-ready]'), null, 'LocAI\'s code off again: the reason goes');
        assert.equal(start().disabled, false);
      }
    } finally { await act(async () => root.unmount()); host.remove(); }
  }
});

// ══ A7 · required checks ═══════════════════════════════════════════════════════════════════════════════════════════
proves({ claim, id: ID('a7.required_checks_for_any_change_and_for_a_model_integration'), evidence: 'production-behavior', sourceRef: 'hubCiLane.requiredChecksFor' }, () => {
  assert.deepEqual(REQUIRED, ['ci-typecheck', 'ci-build', 'ci-preflight']);
  assert.deepEqual(requiredChecksFor({}), REQUIRED); assert.deepEqual(requiredChecksFor({ build: null }), REQUIRED); assert.deepEqual(requiredChecksFor({ build: {} }), REQUIRED);
  assert.equal(MODEL_INTEGRATION_CHECK, 'ci-model-integration');
  /* v6.8.8.5 Gate B (B2): each model has its own required check; a job saved before holds ONE object and still reads */
  assert.deepEqual(requiredChecksFor({ build: { integrates: [{ provider: 'gemini', model: 'm' }] } }), [...REQUIRED, 'ci-model-integration', 'ci-model-integration:m']);
  assert.deepEqual(requiredChecksFor({ build: { integrates: { provider: 'gemini', model: 'm' } } }), [...REQUIRED, 'ci-model-integration', 'ci-model-integration:m'], 'a job saved before: one object');
  assert.deepEqual(requiredChecksFor({ build: { integrates: [{ provider: 'gemini', model: 'a' }, { provider: 'openai', model: 'b' }] } }), [...REQUIRED, 'ci-model-integration', 'ci-model-integration:a', 'ci-model-integration:b']);
});
proves({ claim, id: ID('a7.a_green_receipt_missing_a_required_check_is_incomplete_not_green'), evidence: 'production-behavior', sourceRef: 'hubCiLane.ciVerdict / requiredMissing / ciRunLine' }, () => {
  const run = (checks: ReturnType<typeof row>[], required = REQUIRED): CiRun => ({ state: 'green', sha, evidence: 'receipt', checks, required });
  assert.equal(ciVerdict(run(GREEN_ROWS)), 'green', 'all required passed');
  assert.equal(ciVerdict(run(GREEN_ROWS.filter(r => r.id !== 'ci-preflight'))), 'incomplete', 'one required check has no row');
  assert.equal(ciVerdict(run(GREEN_ROWS.map(r => r.id === 'ci-build' ? row('ci-build', 'not run', 'ESCALATED') : r))), 'incomplete', 'a required check that did not run');
  assert.equal(ciVerdict(run(GREEN_ROWS.map(r => r.id === 'ci-build' ? row('ci-build', 'not applicable', 'X') : r))), 'incomplete');
  assert.equal(ciVerdict(run(GREEN_ROWS.map(r => r.id === 'ci-build' ? row('ci-build', 'failed', 'BOOM') : r))), 'red', 'a failed check is red, not incomplete');
  assert.equal(ciVerdict(run(GREEN_ROWS, [...REQUIRED, 'ci-model-integration'])), 'incomplete', 'a model integration also needs its own check');
  assert.equal(ciVerdict(run([...GREEN_ROWS, row('ci-model-integration', 'passed')], [...REQUIRED, 'ci-model-integration'])), 'green');
  assert.equal(ciVerdict(run([row('only', 'passed')], [])), 'green', 'no required checks: the old rule');
  assert.equal(ciVerdict({ state: 'green', evidence: 'missing', required: REQUIRED }), 'evidence-missing', 'evidence missing still comes first');
  assert.deepEqual(requiredMissing(run(GREEN_ROWS.slice(0, 2))), ['ci-build', 'ci-preflight']);
  assert.deepEqual(requiredMissing({ checks: [], required: undefined }), []);
  assert.deepEqual(publisherRequiredMissing(run(GREEN_ROWS.slice(0, 2))), requiredMissing(run(GREEN_ROWS.slice(0, 2))), 'the publisher and the page judge the same rows the same way');
  const line = ciRunLine(run(GREEN_ROWS.filter(r => r.id !== 'ci-preflight')));
  assert.match(line, /ci-preflight/); assert.match(line, /Not counted as green/i); assert.doesNotMatch(line, /^Sandbox CI green for [0-9a-f]{10}:/, 'it is not worded as green');
  assert.match(ciRunLine(run(GREEN_ROWS)), /^Sandbox CI green for cccccccccc: /);
});
proves({ claim, id: ID('a7.the_coverage_line_never_says_a_lane_that_deferred_files_ran_everything_and_names_an_escalated_lane_and_the_missing_required_check'), evidence: 'production-behavior', sourceRef: 'hubCiLane.laneCounts / ciCoverageLine' }, () => {
  assert.equal(laneCounts({}), undefined, 'no counts, nothing said');
  assert.equal(laneCounts({ files: 552, passed: 552, deferred: 0 }), '552 files ran and passed, none deferred');
  assert.equal(laneCounts({ files: 552, passed: 552 }), '552 files ran and passed, none deferred');
  const d = laneCounts({ files: 500, passed: 500, deferred: 52 })!;
  assert.match(d, /500 of 552 files ran/); assert.match(d, /52 deferred/); assert.doesNotMatch(d, /none deferred/, 'a lane that deferred files never reads as complete');
  assert.match(laneCounts({ files: 10, passed: 8, deferred: 0 })!, /8 passed/);
  const deferred = ciCoverageLine({ evidence: 'receipt', checks: [...GREEN_ROWS, row('ci-quick-lane', 'passed', 'OK', { files: 500, passed: 500, deferred: 52 })], required: REQUIRED });
  assert.match(deferred, /ci-quick-lane \(500 of 552 files ran.*52 deferred\)/); assert.doesNotMatch(deferred, /none deferred/);
  const clean = ciCoverageLine({ evidence: 'receipt', checks: [...GREEN_ROWS, row('ci-quick-lane', 'passed', 'OK', { files: 552, passed: 552, deferred: 0 })], required: REQUIRED });
  assert.match(clean, /ci-quick-lane \(552 files ran and passed, none deferred\)/);
  const escalated = ciCoverageLine({ evidence: 'receipt', checks: [...GREEN_ROWS, row('ci-quick-lane', 'not run', 'ESCALATED', { files: 385, passed: 385, deferred: 0 })], required: REQUIRED });
  assert.match(escalated, /1 ran with an escalation: ci-quick-lane \(385 files ran and passed, none deferred; ESCALATED/); assert.doesNotMatch(escalated, /not run: ci-quick-lane/, 'it ran, so it is not "not run"');
  const escalatedNone = ciCoverageLine({ evidence: 'receipt', checks: [...GREEN_ROWS, row('ci-quick-lane', 'not run', 'ESCALATED')], required: REQUIRED });
  assert.match(escalatedNone, /1 not run: ci-quick-lane \(ESCALATED\)/, 'with no files it ran nothing: not run');
  assert.doesNotMatch(escalatedNone, /ran with an escalation/);
  const other = ciCoverageLine({ evidence: 'receipt', checks: [...GREEN_ROWS, row('ci-quick-lane', 'not run', 'TIMEOUT', { files: 5, passed: 5 })], required: REQUIRED });
  assert.match(other, /not run: ci-quick-lane \(TIMEOUT\)/, 'only an ESCALATED lane is said to have run');
  const missing = ciCoverageLine({ evidence: 'receipt', checks: GREEN_ROWS.slice(0, 2), required: REQUIRED });
  assert.match(missing, /required but not passed: ci-build, ci-preflight/);
  assert.doesNotMatch(ciCoverageLine({ evidence: 'receipt', checks: GREEN_ROWS, required: REQUIRED }), /required but not passed/);
  assert.match(ciCoverageLine({ evidence: 'missing', evidenceCode: 'NO_RECEIPT_IN_LOG' }), /^evidence missing/);
});

/** A repository job on the CI lane with one pushed commit; `f.call` is the real publisher. */
async function pushed(requiredChecks?: unknown) {
  const f = publisherFixture({ repository: true });
  const a = await f.auth({ issue: null, ...(requiredChecks === undefined ? {} : { requiredChecks }) });
  writeFileSync(join(f.ws.repo, 'index.js'), 'console.log("ci");\n');
  const c = await f.call({ action: 'checkpoint', gate: 'ci-1', wip: true });
  return { f, a, head: c.sha as string };
}
const withPreflight: ProbeResult[] = [...RUN_46470632142, { id: 'ci-preflight', status: 'pass', code: 'OK', durationMs: 4000, metrics: { tests: 2000 } }];
await provesAsync({ claim, id: ID('a7.authorize_stores_required_checks_and_refuses_bad_ones'), evidence: 'production-behavior', sourceRef: 'publisher.authorization requiredChecks (validated, bound to the grant)' }, async () => {
  const { a } = await pushed(REQUIRED);
  assert.deepEqual(a.requiredChecks, REQUIRED, 'the grant carries them');
  const none = await publisherFixture({ repository: true }).auth({ issue: null });
  assert.deepEqual(none.requiredChecks ?? [], [], 'a grant without them requires none (the old rule)');
  /* v6.8.8.5 Gate B (B2): a model's own required check is `ci-model-integration:<model id>` (a-z 0-9 . _ -) */
  const perModel = [...REQUIRED, 'ci-model-integration', 'ci-model-integration:gpt-6.1-terra', 'ci-model-integration:gemini-4_x'];
  assert.deepEqual((await pushed(perModel)).a.requiredChecks, perModel, 'the per-model ids are accepted and carried');
  for (const bad of [['ci-model-integration:Bad Model'], ['ci-model-integration:'], ['ci-model-integration:a/b']])
    await assert.rejects(() => publisherFixture({ repository: true }).auth({ issue: null, requiredChecks: bad }), undefined, `refused: ${JSON.stringify(bad)}`);
  for (const bad of ['ci-build', ['Ci-Build'], ['ci build'], [5], ['x'], ['../x'], ['ci-build', 'ci-build'], Array.from({ length: 13 }, (_, i) => `ci-check-${i}`), [`a${'b'.repeat(60)}`]])
    await assert.rejects(() => publisherFixture({ repository: true }).auth({ issue: null, requiredChecks: bad }), undefined, `refused: ${JSON.stringify(bad)}`);
  const remote = await publisherFixture({ production: true, repository: false }).auth({ requiredChecks: ['whatever'] }).then(() => 'granted', () => 'refused');
  assert.ok(['granted', 'refused'].includes(remote), 'not the CI lane: no claim made here');
});
await provesAsync({ claim, id: ID('a7.the_ci_run_read_returns_required_and_the_receipt_rows_carry_their_counts'), evidence: 'production-behavior', sourceRef: 'publisher.ciRun (required), sandboxEvidence (files, passed, deferred)' }, async () => {
  const { f, head } = await pushed(REQUIRED);
  const results: ProbeResult[] = withPreflight.map(r => r.id === 'ci-quick-lane' ? { id: 'ci-quick-lane', status: 'not-run' as const, code: 'ESCALATED', durationMs: 5, metrics: { files: 500, passed: 498, deferred: 52, escalations: 1 } } : r);
  stageSandboxRun(f, { id: 1, sha: head, log: sandboxLog(head, results) });
  const run = await f.call({ action: 'ci-run' });
  assert.equal(run.state, 'green'); assert.deepEqual(run.required, REQUIRED);
  const lane = run.checks.find((c: any) => c.id === 'ci-quick-lane');
  assert.deepEqual([lane.files, lane.passed, lane.deferred, lane.result, lane.code], [500, 498, 52, 'not run', 'ESCALATED']);
  assert.deepEqual(Object.keys(lane).sort(), ['code', 'deferred', 'files', 'id', 'passed', 'result'], 'only those three counts, numbers only');
  const kit = run.checks.find((c: any) => c.id === 'kit-self-check'); assert.deepEqual(Object.keys(kit).sort(), ['code', 'id', 'result'], 'a row without those metrics has no counts');
  assert.equal(run.checks.find((c: any) => c.id === 'ci-swift-tests').files, 15);
  assert.equal(ciVerdict(run), 'green', 'and the page reads the same read as green');
  assert.match(ciCoverageLine(run), /ran with an escalation: ci-quick-lane \(500 of 552 files ran, 498 passed, 52 deferred/);
  const bare = await pushed(); stageSandboxRun(bare.f, { id: 2, sha: bare.head, log: sandboxLog(bare.head, RUN_46470632142) });
  assert.equal('required' in (await bare.f.call({ action: 'ci-run' })), false, 'no grant requirement: the read carries no `required`');
});
await provesAsync({ claim, id: ID('a7.the_draft_pull_request_is_refused_when_a_required_check_did_not_run_at_preview_and_at_approval'), evidence: 'production-behavior', sourceRef: 'publisher.ciGate → CI_REQUIRED_NOT_RUN (preview-pr, approve-pr)' }, async () => {
  const { f, head } = await pushed(REQUIRED); const title = 'AI-authored fixture proposal';
  const preview = () => f.call({ action: 'preview-pr', target: 'baseline', title });
  stageSandboxRun(f, { id: 1, sha: head, log: sandboxLog(head, RUN_46470632142) });   // green, nine checks, no ci-preflight
  assert.equal((await f.call({ action: 'ci-run' })).state, 'green');
  await assert.rejects(preview, reasonOf('CI_REQUIRED_NOT_RUN', 'conflict'), 'green by the workflow, but a required check has no row');
  assert.ok(!f.writes.some(w => /\/pulls/.test(w)));
  stageSandboxRun(f, { id: 2, sha: head, log: sandboxLog(head, withPreflight.map(r => r.id === 'ci-build' ? { ...r, status: 'not-run' as const, code: 'SKIPPED' } : r)) });
  await assert.rejects(preview, reasonOf('CI_REQUIRED_NOT_RUN', 'conflict'), 'a required check that did not run');
  stageSandboxRun(f, { id: 3, sha: head, log: sandboxLog(head, withPreflight) });
  const p = await preview(); assert.equal(p.head, head);
  stageSandboxRun(f, { id: 4, sha: head, log: sandboxLog(head, RUN_46470632142) });   // the run read again at approval has lost it
  await assert.rejects(() => f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true }), reasonOf('CI_REQUIRED_NOT_RUN', 'conflict'));
  assert.ok(!f.writes.some(w => /\/pulls/.test(w)), 'no pull request was opened');
  stageSandboxRun(f, { id: 5, sha: head, log: sandboxLog(head, withPreflight) });
  assert.equal((await f.call({ action: 'approve-pr', previewId: p.previewId, ownerApproved: true })).status, 'STOP FOR OWNER SMOKE');
  assert.ok(f.writes.includes('POST /pulls'));
  const lax = await pushed(); stageSandboxRun(lax.f, { id: 6, sha: lax.head, log: sandboxLog(lax.head, RUN_46470632142) });
  assert.ok((await lax.f.call({ action: 'preview-pr', target: 'baseline', title })).head, 'a grant that requires nothing keeps the old rule');
});

// ══ A8 · a cancelled job never pushes or keeps waiting ═════════════════════════════════════════════════════════════
const aborted = (e: unknown) => (e as { name?: string })?.name === 'AbortError';
await provesAsync({ claim, id: ID('a8.wait_rejects_at_once_for_an_aborted_signal_and_removes_its_listener_when_the_timer_wins'), evidence: 'production-behavior', sourceRef: 'hubCiLane.wait' }, async () => {
  const ac = new AbortController(); ac.abort();
  const t0 = Date.now();
  await assert.rejects(() => wait(30_000, ac.signal), aborted); assert.ok(Date.now() - t0 < 1000, 'at once, not after the interval');
  const reason = new Error('job stopped'); const ac2 = new AbortController(); ac2.abort(reason);
  await assert.rejects(() => wait(30_000, ac2.signal), (e: unknown) => e === reason, 'with the signal\'s own reason');
  let adds = 0, removes = 0; const fns = new Set<unknown>();
  const sig = { aborted: false, reason: undefined, addEventListener: (_t: string, fn: unknown) => { adds++; fns.add(fn); }, removeEventListener: (_t: string, fn: unknown) => { removes++; assert.ok(fns.delete(fn), 'it removes the very listener it added'); } } as unknown as AbortSignal;
  await wait(5, sig);
  assert.deepEqual([adds, removes, fns.size], [1, 1, 0], 'the timer won: no listener is left behind');
  for (let i = 0; i < 20; i++) await wait(1, sig);
  assert.equal(fns.size, 0, 'a long wait of many polls leaks nothing');
  const live = new AbortController(); const pending = wait(30_000, live.signal); live.abort();
  await assert.rejects(() => pending, aborted); assert.equal(await wait(0), undefined, 'no signal at all still works');
});
await provesAsync({ claim, id: ID('a8.a_signal_aborted_before_the_call_never_pushes'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange (throwIfAborted before checkpoint)' }, async () => {
  const calls = launcher([{ state: 'green', sha }]); const ac = new AbortController(); ac.abort();
  await assert.rejects(() => ciVerifyCodeChange('job1', 'g', ac.signal, fast), aborted);
  assert.deepEqual(calls, [], 'not even a checkpoint was sent: nothing was pushed');
  launcher([{ state: 'green', sha, evidence: 'receipt', checks: GREEN_ROWS, required: REQUIRED }]);
  assert.equal((await ciVerifyCodeChange('job1', 'g', new AbortController().signal, fast)).passed, true, 'a live signal still works');
});
await provesAsync({ claim, id: ID('a8.aborted_during_the_ci_wait_after_the_push_rejects_and_polls_no_more'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange (loop: throwIfAborted, wait)' }, async () => {
  const ac = new AbortController();
  const calls = launcher([{ state: 'running', sha }], { onRun: n => { if (n === 2) ac.abort(); } });
  await assert.rejects(() => ciVerifyCodeChange('job1', 'g', ac.signal, { waitMs: 60_000, pollMs: 1 }), aborted);
  assert.deepEqual(calls.map(c => c.action), ['checkpoint', 'ci-run', 'ci-run'], 'it pushed, read twice, was cancelled, and read no more');
  await new Promise(r => setTimeout(r, 30)); assert.equal(calls.filter(c => c.action === 'ci-run').length, 2, 'nothing polls after the rejection');
  const early = new AbortController();
  const calls2 = launcher([{ state: 'running', sha }], { onRun: n => { if (n === 1) early.abort(); } });
  await assert.rejects(() => ciVerifyCodeChange('job1', 'g', early.signal, { waitMs: 60_000, pollMs: 30_000 }), aborted);
  assert.equal(calls2.filter(c => c.action === 'ci-run').length, 1, 'aborted in the first read: the 30 s interval is not waited out');
});
await provesAsync({ claim, id: ID('a8.aborted_as_the_run_went_green_rejects_rather_than_passing'), evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ciVerifyCodeChange (throwIfAborted after the wait)' }, async () => {
  const ac = new AbortController();
  const calls = launcher([{ state: 'running', sha }, { state: 'green', sha, evidence: 'receipt', checks: GREEN_ROWS, required: REQUIRED }], { onRun: n => { if (n === 2) ac.abort(); } });
  await assert.rejects(() => ciVerifyCodeChange('job1', 'g', ac.signal, fast), aborted, 'a job cancelled as its run went green settles nothing');
  assert.equal(calls.filter(c => c.action === 'ci-run').length, 2);
  const live = new AbortController(); launcher([{ state: 'green', sha, evidence: 'receipt', checks: GREEN_ROWS, required: REQUIRED }]);
  const ok = await ciVerifyCodeChange('job1', 'g', live.signal, fast); assert.equal(ok.passed, true, 'the same run, not cancelled, passes');
  launcher([{ state: 'green', sha, evidence: 'receipt', checks: GREEN_ROWS.slice(0, 2), required: REQUIRED }]);
  const incomplete = await ciVerifyCodeChange('job1', 'g', undefined, fast);
  assert.equal(incomplete.passed, false, 'a green run missing a required check is not a pass'); assert.match(incomplete.detail, /ci-preflight/); assert.match(incomplete.detail, /not counted as green/i);
});
} finally { clearInterval(keepAlive); setGitHubTransportForTests(null); for (const d of fixtures) rmSync(d, { recursive: true, force: true }); }
finishEvidenceSuite('v6885-gate-a-lane');
