// v6.8.8.4 Gate C (page side) — the Hub's repository job: named refusals (C1), the copy is the commit and the sheet tells the
// truth before anything is spent (C2), the CI lane (C4), what proves a repository job (C5), and money that fits the task (C7).
// Production functions, pure or on substituted transports. $0: no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { appendFileSync } from 'node:fs';
import { role } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureJobsLoaded, setJobs, getJobs, newJob, BUILT_IN_ROLE_PRESETS, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { setGitHubTransportForTests, GitHubClientError } from '../../src/utils/githubClient';
import { refusalSentence, REFUSAL_SENTENCE, baseCheck, buildLanes, sheetLines, newBuildRecord, draftPrOffer, laneLabel, sheetApproveBlock, approveBuild, openSheet, agreeSheet, jobBranchFor, type BaseRead } from '../../src/utils/hubBuild';
import { buildRow, branchKey } from '../../src/utils/hubProbeRows';
import { receiptPassed, receiptRan, type BuildReceipt } from '../../src/utils/hubBuildThread';
import { hubCommands } from '../../src/utils/hubCommands';
import { heldEngine } from '../support/fixtures';
import { ciReceiptFields } from '../support/sandboxCi';
import { ciRunLine, ciVerifyCodeChange, CI_LANE_LABEL, type CiRun } from '../../src/utils/hubCiLane';
import { codeJobToolsFor } from '../../src/utils/hubCodeJob';
import { leadSheet } from '../../src/utils/hubCapabilitySheet';
import { resolveHubRequest, classOutputCap, OUTPUT_CAP_BY_CLASS, hubModelContract } from '../../src/utils/hubModelContract';
import { canonicalTextRates } from '../../src/utils/exactPricing';
import { remoteCallPreview, remoteCallLine } from '../../src/utils/hubRemoteCall';
import { taskOutputRequirement } from '../../src/utils/hubOutputRequirement';
import { TEXT_MODEL_DEFAULTS } from '../../src/utils/modelDefaults';
import { registryKeyFor } from '../../src/utils/providerNames';
import type { BuildSheet } from '../../src/utils/hubBuildThread';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};
const SHA = 'a'.repeat(40), json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });

/** A job on the repository path: a code job on a staged copy with a build record. */
function repoJob(over: Partial<HubJob> = {}): HubJob {
  const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
  j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol'), role('checker', 'gemini', 'gemini-3.5-flash', { canWrite: false })];
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } as never;
  j.build = newBuildRecord(null, 'self');
  return { ...j, ...over };
}

// ── C1 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.each_refusal_code_has_its_own_sentence_and_the_rest_keep_the_launchers_words', evidence: 'production-behavior', sourceRef: 'hubBuild.ts REFUSAL_SENTENCE / refusalSentence ← GitHubClientError.reason' }, () => {
  const codes = Object.keys(REFUSAL_SENTENCE);
  assert.ok(codes.length >= 15, 'about fifteen codes and more');
  for (const reason of ['LOCAL_RUN_ACTIVE', 'PUBLISHER_BUSY', 'BASE_COPY_CHANGED', 'STAGED_COPY_NOT_COMMIT', 'ALREADY_GRANTED', 'JOB_BRANCH_EXISTS', 'RECEIPT_MISMATCH', 'CHECKS_NOT_PASSED', 'NO_RECEIPT', 'GATE_REUSED', 'BRANCH_MOVED', 'CANDIDATE_MOVING', 'GITHUB_OBJECT_MISMATCH', 'NOTHING_PUBLISHED', 'CANDIDATE_CHANGED_SINCE_PUSH', 'PR_READBACK_MISMATCH'])
    assert.ok(REFUSAL_SENTENCE[reason], `${reason} has a sentence`);
  const sentences = codes.map(c => refusalSentence(new GitHubClientError('Remote issue changed. Reload and review both versions.', 'conflict', undefined, c)));
  assert.equal(new Set(sentences).size, codes.length, 'one sentence per code: no two codes read alike');
  for (const s of sentences) { assert.doesNotMatch(s, /Remote issue changed/, 'the flattened sentence is gone'); assert.match(s, /[.?]$/); assert.doesNotMatch(s, /ghp_|github_pat|Bearer/i, 'no secrets'); }
  assert.notEqual(refusalSentence(new GitHubClientError('x', 'conflict', undefined, 'BRANCH_MOVED')), refusalSentence(new GitHubClientError('x', 'conflict', undefined, 'JOB_BRANCH_EXISTS')));
  /* A refusal with no code, or a code this page does not know, keeps the launcher's own words; anything else is said plainly. */
  assert.equal(refusalSentence(new GitHubClientError('Owner approval was declined', 'forbidden')), 'Owner approval was declined.');
  assert.match(refusalSentence(new GitHubClientError('Remote issue changed', 'conflict', undefined, 'NOT_A_CODE_THIS_PAGE_KNOWS')), /^Remote issue changed\.$/);
  assert.equal(refusalSentence(new Error('boom')), 'boom.');
  assert.equal(refusalSentence('plain string'), 'plain string.');
  assert.equal(refusalSentence(undefined), 'undefined.');
});

await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.the_clients_error_carries_the_launchers_reason', evidence: ['production-behavior', 'wire-request'], sourceRef: 'githubClient.ts call() → GitHubClientError.reason ← the launcher\'s { ok:false, code, reason }' }, async () => {
  try {
    setGitHubTransportForTests((async (input: RequestInfo | URL) => String(input).endsWith('/session') ? json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } })
      : json({ ok: false, error: 'Remote issue changed. Reload and review both versions.', code: 'conflict', reason: 'JOB_BRANCH_EXISTS' }, 409)) as typeof fetch);
    const { githubPublisherAction } = await import('../../src/utils/githubClient');
    const e = await githubPublisherAction({ action: 'authorize', jobId: 'j' }).then(() => null, (x: unknown) => x as GitHubClientError);
    assert.ok(e instanceof GitHubClientError); assert.equal(e!.reason, 'JOB_BRANCH_EXISTS'); assert.equal(e!.code, 'conflict');
    assert.equal(refusalSentence(e), REFUSAL_SENTENCE.JOB_BRANCH_EXISTS);
  } finally { setGitHubTransportForTests(null); }
});

// ── C2 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.the_base_line_names_the_commit_and_what_the_folder_leaves_out', evidence: 'production-behavior', sourceRef: 'hubBuild.ts baseCheck ← BaseRead.recorded / leftOut' }, () => {
  /* v6.8.8.4 Gate D (rule 19): the counts are always stated (a clean folder reads as clean), with the ignored count when there is one. */
  const rec = { at: 1, branch: 'main', head: SHA };
  const same = (extra: Partial<BaseRead>): BaseRead => ({ branch: 'main', detached: false, head: SHA, remoteTip: SHA, relation: 'same', ...extra });
  const ok = baseCheck(rec, same({ recorded: { sha: SHA, branch: 'main' }, leftOut: { uncommitted: 3, untracked: 2, ignored: 40 } }));
  assert.equal(ok.ok, true);
  assert.match(ok.line, /^The draft pull request will target main, the branch this job's copy was made from \(at aaaaaaa; GitHub has the same commit\)\. It builds on commit aaaaaaa of main\. 3 uncommitted and 2 untracked files in your folder are not part of it \(nor 40 ignored\)\.$/);
  assert.match(baseCheck(rec, same({ recorded: { sha: SHA, branch: 'main' }, leftOut: { uncommitted: 1, untracked: 0, ignored: 0 } })).line, / 1 uncommitted and 0 untracked file in your folder is not part of it\.$/, 'one file is "file" and "is", not "files" and "are"');
  const clean = baseCheck(rec, same({ recorded: { sha: SHA, branch: 'main' }, leftOut: { uncommitted: 0, untracked: 0, ignored: 0 } }));
  assert.match(clean.line, /It builds on commit aaaaaaa of main\. 0 uncommitted and 0 untracked files in your folder are not part of it\.$/, 'a clean folder states the zero counts');
  assert.doesNotMatch(clean.line, /nor \d+ ignored/, 'and no ignored count when there are none');
  assert.match(baseCheck(rec, same({ recorded: { sha: SHA, branch: 'main' }, leftOut: { uncommitted: 0, untracked: 0, ignored: 9 } })).line, /0 uncommitted and 0 untracked files in your folder are not part of it \(nor 9 ignored\)\.$/, 'ignored files are named even on a clean folder');
  assert.doesNotMatch(baseCheck(rec, same({})).line, /It builds on|not part of it/, 'with nothing recorded it says nothing it does not know');
  assert.doesNotMatch(baseCheck(rec, same({ recorded: { sha: SHA, branch: 'main' } })).line, /not part of it/, 'and with the left-out counts unread it states none');
  /* The refusals still refuse, with their sentence, before anything is spent. */
  assert.equal(baseCheck(rec, same({ relation: 'not-on-github', remoteTip: null })).ok, false);
  assert.match(baseCheck(rec, same({ relation: 'not-on-github', remoteTip: null })).line, /^Push this branch first: main is not on GitHub yet/);
  assert.match(baseCheck(rec, same({ relation: 'github-has-more' })).line, /^Pull first: GitHub has commits on main that this job's copy does not/);
  assert.match(baseCheck(rec, same({ relation: 'detached', detached: true, branch: null })).line, /detached HEAD/);
});

// ── C4 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.the_ci_lane_is_first_the_default_and_in_its_own_words', evidence: 'production-behavior', sourceRef: 'hubBuild.ts buildLanes / sheetLines / laneLabel' }, () => {
  const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
  const job = repoJob();
  const lanes = buildLanes(inputs, job);
  assert.deepEqual(lanes.map(l => [l.id, l.enabled]), [['ci-mac', true], ['openai-shell', true], ['anthropic-managed', true], ['gemini-antigravity', false]], 'the CI lane first, then the lanes admission admits, then Antigravity listed switched off (v6.8.8.5 Gate D: it is a seat environment, not a lane)');
  const ag = lanes.find(l => l.id === 'gemini-antigravity')!; assert.equal(ag.enabled, false); assert.equal(ag.writer, undefined); assert.match(ag.reason!, /can be a seat's environment but not a remote lane: it has no network allowlist LocAI sets and no binary file input/);
  assert.equal(lanes[0].label, 'Checked on your CI Mac'); assert.equal(CI_LANE_LABEL, 'Checked on your CI Mac'); assert.equal(laneLabel('ci-mac'), 'Checked on your CI Mac');
  assert.deepEqual(lanes[0].writer, { provider: 'gpt', model: 'gpt-6-sol' }, 'the job\'s own writer writes in the contained copy');
  /* It is unavailable when no seat can write, and once the job is enrolled with a provider sandbox (that choice is one-way). */
  const none = buildLanes(inputs, { ...job, roles: job.roles.map(r => ({ ...r, canWrite: false })) });
  assert.equal(none[0].enabled, false); assert.match(none[0].reason!, /No seat on this job can write/);
  const enrolled = buildLanes(inputs, { ...job, codeJob: { ...job.codeJob!, remote: { environmentId: 'openai-shell' } as never } });
  assert.equal(enrolled[0].enabled, false); assert.match(enrolled[0].reason!, /already enrolled with OpenAI Hosted Shell/);
  /* The sheet's sentences. */
  const sheet: BuildSheet = { environmentId: 'ci-mac', writer: lanes[0].writer!, pack: { count: 8, cap: 2000, bytes: 231, omit: [], add: [] }, checks: [], allowedPaths: ['src/', 'tests/'], dependencyChanges: false, spendLimitUsd: 2, hours: 8, target: 'main' } as BuildSheet;
  const lines = sheetLines(sheet);
  assert.equal(lines.provider, 'Checked on your CI Mac · gpt-6-sol writes in this job\'s contained copy');
  assert.match(lines.checks, /^Your sandbox CI VM checks the pushed commit with its own steps\. The draft pull request is offered only when that run is green for exactly that commit/);
  assert.match(lines.retention, /^Nothing goes to a provider sandbox\./);
  assert.match(lines.send, /pushing this job's candidate to its own branch on GitHub, as work in progress, for the CI Mac to check/);
  assert.doesNotMatch(lines.send, /One-way|Hosted Shell/, 'no provider enrolment is claimed on this lane');
  assert.doesNotMatch(Object.values(lines).join(' '), /Choose at least one check/, 'no scripts to choose on this lane');
  assert.match(sheetLines({ ...sheet, environmentId: 'openai-shell' }).provider, /^OpenAI Hosted Shell runs it/, 'the provider lane keeps its words');
});

proves({ claim: undefined as never, id: 'v6884.gate_c.the_ci_lane_writer_has_the_file_tools_and_no_check_to_run', evidence: 'production-behavior', sourceRef: 'hubCodeJob.ts codeJobToolsFor' }, () => {
  const job = repoJob(), writer = job.roles[1];
  const names = (j: HubJob) => codeJobToolsFor(j, writer).map(t => t.name);
  const local = names({ ...job, codeJob: { ...job.codeJob!, lane: 'local' } });
  assert.ok(local.includes('workspace_run_check'), 'a local code job still offers the check');
  const ci = names({ ...job, codeJob: { ...job.codeJob!, lane: 'ci-verified' } });
  assert.ok(!ci.includes('workspace_run_check'), 'the CI lane offers no check on this Mac');
  assert.ok(ci.includes('workspace_write_file') || ci.some(n => /write|edit|patch/.test(n)), `it still writes: ${ci.join(', ')}`);
  assert.deepEqual(local.filter(n => n !== 'workspace_run_check'), ci, 'nothing else changed');
  assert.ok(!codeJobToolsFor({ ...job, codeJob: { ...job.codeJob!, lane: 'ci-verified' } }, job.roles[2]).some(n => /write|run_check/.test(n.name)), 'a read-only seat still gets read tools only');
});

proves({ claim: undefined as never, id: 'v6884.gate_c.each_ci_run_is_one_sentence_green_names_what_ran_and_what_did_not_and_never_a_plain_pass', evidence: 'production-behavior', sourceRef: 'hubCiLane.ts ciRunLine' }, () => {
  const sha = 'b'.repeat(40);
  /* v6.8.8.4 session 5 (G2): green names the checks from the run's receipt; a green workflow with no trusted receipt is never a plain "green". */
  assert.equal(ciRunLine({ state: 'green', sha, ...ciReceiptFields() }), 'Sandbox CI green for bbbbbbbbbb: 7 passed, 2 not run: evals-package-build (NEEDS_FULL_XCODE), ci-quick-lane (ESCALATED).');
  assert.equal(ciRunLine({ state: 'green', sha, evidence: 'receipt', checks: [{ id: 'swift', result: 'not run', code: 'NEEDS_XCODE' }, { id: 'probe', result: 'not run', code: 'MAC_ONLY' }] }), 'Sandbox CI green for bbbbbbbbbb: 0 passed, 2 not run: swift (NEEDS_XCODE), probe (MAC_ONLY).');
  assert.match(ciRunLine({ state: 'green', sha }), /^Sandbox CI finished green for bbbbbbbbbb, but evidence missing: .* Not counted as green: open the run, then press Recheck\.$/);
  assert.doesNotMatch(ciRunLine({ state: 'green', sha, notRun: ['swift'] }), /^Sandbox CI green/, 'workflow steps that did not run never make it green');
  assert.equal(ciRunLine({ state: 'red', sha, failed: ['typecheck', 'test:quick'] }), 'Sandbox CI failed for bbbbbbbbbb at: typecheck, test:quick.');
  assert.match(ciRunLine({ state: 'cancelled', sha }), /^Sandbox CI was cancelled for bbbbbbbbbb \(not a failure\)\./);
  assert.match(ciRunLine({ state: 'running', sha }), /still running/);
  assert.match(ciRunLine({ state: 'none', sha: null }), /^No sandbox CI run has started yet\. Is the CI Mac on\?/);
});

/** The launcher, substituted: the push of the work-in-progress checkpoint and the read of the run. Records every call. */
function ciLauncher(runs: Array<CiRun | 'throw'>, opts: { pushSha?: string | null; pushFails?: string } = {}) {
  const calls: Array<Record<string, unknown>> = []; let i = 0;
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body)); calls.push(b);
    if (b.action === 'checkpoint') return opts.pushFails ? json({ ok: false, error: 'refused', code: 'conflict', reason: opts.pushFails }, 409) : json({ ok: true, value: { sha: opts.pushSha === undefined ? 'c'.repeat(40) : opts.pushSha, state: 'pushed' } });
    if (b.action === 'ci-run') { const r = runs[Math.min(i++, runs.length - 1)]; return r === 'throw' ? json({ ok: false, error: 'x', code: 'offline' }, 500) : json({ ok: true, value: r }); }
    return json({ ok: false, error: `unexpected ${b.action}`, code: 'refused' }, 400);
  }) as typeof fetch);
  return calls;
}
const fast = { waitMs: 1000, pollMs: 1 };
const sha = 'c'.repeat(40);
await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.ci_verify_green_passes_and_it_pushed_a_wip_checkpoint_first', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubCiLane.ts ciVerifyCodeChange → githubPublisherAction checkpoint (wip) then ci-run' }, async () => {
  try {
    const calls = ciLauncher([{ state: 'running', sha }, { state: 'green', sha, runId: 7, url: 'https://github.com/x/y/actions/runs/7', ...ciReceiptFields() }]);
    const r = await ciVerifyCodeChange('job1', 'ci-t1-a1', undefined, fast);
    assert.equal(r.passed, true); assert.equal(r.inconclusive, undefined); assert.equal(r.sha, sha); assert.equal(r.target, `ci:${sha.slice(0, 10)}`);
    assert.match(r.detail, /^Sandbox CI green for cccccccccc: 7 passed, 2 not run: evals-package-build \(NEEDS_FULL_XCODE\), ci-quick-lane \(ESCALATED\)\. https:\/\/github\.com\/x\/y\/actions\/runs\/7$/);
    assert.deepEqual(calls.map(c => c.action), ['checkpoint', 'ci-run', 'ci-run'], 'the push comes first, then the run is read until it finishes');
    assert.deepEqual([calls[0].wip, calls[0].gate, calls[0].jobId], [true, 'ci-t1-a1', 'job1'], 'a work-in-progress checkpoint, never a passing one');
    ciLauncher([{ state: 'green', sha, evidence: 'receipt', checks: [{ id: 'a', result: 'passed', code: 'OK' }, { id: 'swift', result: 'not run', code: 'NEEDS_XCODE' }] }]);
    const g = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.equal(g.passed, true); assert.match(g.detail, /green for cccccccccc: 1 passed, 1 not run: swift \(NEEDS_XCODE\)/, 'green with a check not run says which');
    /* Evidence missing is neither a pass nor a failure: inconclusive, and the run is kept. */
    ciLauncher([{ state: 'green', sha, evidence: 'missing', evidenceCode: 'NO_RECEIPT_IN_LOG' }]);
    const m = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.deepEqual([m.passed, m.inconclusive], [false, 'unavailable']); assert.match(m.detail, /evidence missing.*NO_RECEIPT_IN_LOG.*Not counted as green/); assert.equal(m.run?.state, 'green');
    /* A green workflow with a failed check in its receipt is red: a failure, not inconclusive. */
    ciLauncher([{ state: 'green', sha, evidence: 'receipt', checks: [{ id: 'a', result: 'passed', code: 'OK' }, { id: 'b', result: 'failed', code: 'BOOM' }] }]);
    const bad = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.deepEqual([bad.passed, bad.inconclusive], [false, undefined]); assert.match(bad.detail, /with a failed check: 1 passed, 1 failed: b \(BOOM\)/);
  } finally { setGitHubTransportForTests(null); }
});
await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.ci_verify_red_fails_with_the_failing_steps', evidence: ['production-behavior'], sourceRef: 'hubCiLane.ts ciVerifyCodeChange (red)' }, async () => {
  try {
    ciLauncher([{ state: 'red', sha, failed: ['typecheck'], url: 'https://github.com/x/y/actions/runs/8' }]);
    const r = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.equal(r.passed, false); assert.equal(r.inconclusive, undefined, 'a red run is a real failure, not "unavailable"');
    assert.match(r.detail, /^Sandbox CI failed for cccccccccc at: typecheck\./); assert.equal(r.run?.state, 'red');
  } finally { setGitHubTransportForTests(null); }
});
await provesAsync({ claim: undefined as never, id: 'v6884.a6.a_red_runs_detail_carries_the_failing_jobs_log_tail_and_a_green_or_unlogged_run_does_not', evidence: ['production-behavior'], sourceRef: 'hubCiLane.ts ciVerifyCodeChange: red + run.logTail → detail "The failing job\'s log, last N lines" (repair evidence)' }, async () => {
  try {
    ciLauncher([{ state: 'red', sha, failed: ['Unit tests'], url: 'https://github.com/x/y/actions/runs/8', logTail: ['line 1 of the log', 'Error: expected 3 got 4', 'npm ERR! code 1'] }]);
    const r = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.equal(r.passed, false); assert.equal(r.run?.state, 'red');
    assert.match(r.detail, /^Sandbox CI failed for cccccccccc at: Unit tests\./, 'the run line is unchanged and first');
    assert.match(r.detail, /\nNo receipt could be read; the failing job's log, last 3 lines:\nline 1 of the log\nError: expected 3 got 4\nnpm ERR! code 1$/, 'v6.8.8.5 Gate R1: with no receipt to read, the detail still carries the log tail, now prefixed "No receipt could be read;" (a receipt\'s failure text replaces the tail)');
    // red with no tail (the log could not be read), a green run and a cancelled run: no tail text
    ciLauncher([{ state: 'red', sha, failed: ['Unit tests'], url: 'https://github.com/x/y/actions/runs/8' }]);
    assert.doesNotMatch((await ciVerifyCodeChange('job1', 'g', undefined, fast)).detail, /log, last/);
    ciLauncher([{ state: 'red', sha, failed: ['Unit tests'], logTail: [] }]);
    assert.doesNotMatch((await ciVerifyCodeChange('job1', 'g', undefined, fast)).detail, /log, last/);
    ciLauncher([{ state: 'green', sha, ...ciReceiptFields(), logTail: ['should never be shown'] }]);
    const g = await ciVerifyCodeChange('job1', 'g', undefined, fast); assert.equal(g.passed, true); assert.doesNotMatch(g.detail, /log, last|never be shown/);
    ciLauncher([{ state: 'cancelled', sha, logTail: ['nor this'] }]);
    assert.doesNotMatch((await ciVerifyCodeChange('job1', 'g', undefined, fast)).detail, /log, last|nor this/);
  } finally { setGitHubTransportForTests(null); }
});
await provesAsync({ claim: undefined as never, id: 'v6884.gate_c.ci_verify_cancelled_none_and_a_wait_that_ends_are_inconclusive_never_a_pass', evidence: ['production-behavior'], sourceRef: 'hubCiLane.ts ciVerifyCodeChange (cancelled / none / timeout / wrong commit / push refused)' }, async () => {
  try {
    ciLauncher([{ state: 'cancelled', sha }]);
    const c = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.deepEqual([c.passed, c.inconclusive], [false, 'unavailable']); assert.match(c.detail, /cancelled .*\(not a failure\)/);
    /* Still running when the wait ends: nothing is claimed. */
    const calls = ciLauncher([{ state: 'running', sha }]);
    let t = 0; const timeout = await ciVerifyCodeChange('job1', 'g', undefined, { waitMs: 50, pollMs: 1, now: () => (t += 20) });
    assert.deepEqual([timeout.passed, timeout.inconclusive], [false, 'unavailable']); assert.match(timeout.detail, /still running/);
    assert.ok(calls.filter(x => x.action === 'ci-run').length >= 2, 'it polled before giving up');
    /* A run for a different commit is not this commit's run. */
    ciLauncher([{ state: 'green', sha: 'd'.repeat(40) }]);
    t = 0; const other = await ciVerifyCodeChange('job1', 'g', undefined, { waitMs: 30, pollMs: 1, now: () => (t += 20) });
    assert.equal(other.passed, false); assert.match(other.detail, /^No sandbox CI run has started for cccccccccc yet/, 'a green run of another commit is no evidence');
    /* A read that throws is "none yet", then the end of the wait. */
    ciLauncher(['throw']); t = 0;
    const thrown = await ciVerifyCodeChange('job1', 'g', undefined, { waitMs: 30, pollMs: 1, now: () => (t += 20) });
    assert.deepEqual([thrown.passed, thrown.inconclusive], [false, 'unavailable']);
    /* The push is refused: nothing was checked, and the launcher's code is in the sentence. */
    const pushed = ciLauncher([{ state: 'green', sha }], { pushFails: 'JOB_BRANCH_EXISTS' });
    const refused = await ciVerifyCodeChange('job1', 'g', undefined, fast);
    assert.deepEqual([refused.passed, refused.inconclusive, refused.target], [false, 'unavailable', 'ci:push']); assert.match(refused.detail, /JOB_BRANCH_EXISTS/);
    assert.deepEqual(pushed.map(x => x.action), ['checkpoint'], 'no run is read for a candidate that was not pushed');
    ciLauncher([], { pushSha: null });
    assert.match((await ciVerifyCodeChange('job1', 'g', undefined, fast)).detail, /not pushed to the job branch; nothing was checked/);
  } finally { setGitHubTransportForTests(null); }
});

proves({ claim: undefined as never, id: 'v6884.gate_c.the_draft_pr_on_the_ci_lane_waits_for_a_green_run_of_the_pushed_commit', evidence: 'production-behavior', sourceRef: 'hubBuild.ts draftPrOffer (CI lane)' }, () => {
  const base = repoJob(); const grant = { at: 1, branch: 'locai/job-x', expiresAt: Date.now() + 3600_000 };
  const withReceipt = (ci: { state: string; notRun?: string[] | null; failed?: string[]; evidence?: 'receipt' | 'missing'; evidenceCode?: string; checks?: Array<{ id: string; result: 'passed' | 'failed' | 'not run' | 'not applicable'; code: string }> } | undefined, publication = 'pushed'): HubJob => ({ ...base, codeJob: { ...base.codeJob!, lane: 'ci-verified' },
    build: { ...base.build!, grant, receipts: ci ? [{ gate: 'ci-1', at: 1, passed: ci.state === 'green', wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, publication, sha, ci }] : [] } });
  assert.equal(draftPrOffer({ ...withReceipt(undefined), build: { ...base.build! } }).enabled, false, 'no grant, no offer');
  const none = draftPrOffer(withReceipt(undefined)); assert.equal(none.enabled, false); assert.match(none.reason!, /No sandbox CI run has finished/);
  const GREEN = { state: 'green', ...ciReceiptFields() };
  const offered = draftPrOffer(withReceipt(GREEN));
  assert.equal(offered.enabled, true, 'green for the pushed commit: offered even though the receipt is a wip checkpoint');
  /* v6.8.8.4 session 5 (G5): no checker has read this job, so the offer carries the summary's headline as a caveat (not "ready"). */
  assert.match(offered.summary!, /^Offered as a draft, not ready: no checker read the change/); assert.equal(offered.caveat, offered.summary);
  const missing = draftPrOffer(withReceipt({ state: 'green', evidence: 'missing', evidenceCode: 'NO_RECEIPT_IN_LOG' })); assert.equal(missing.enabled, false); assert.match(missing.reason!, /evidence missing.*Not counted as green/, 'a green workflow with no trusted receipt is not an offer');
  assert.equal(draftPrOffer(withReceipt({ state: 'green' })).enabled, false, 'green with no evidence field is not an offer');
  const failedCheck = draftPrOffer(withReceipt({ state: 'green', evidence: 'receipt', checks: [{ id: 'b', result: 'failed', code: 'BOOM' }] })); assert.equal(failedCheck.enabled, false); assert.match(failedCheck.reason!, /failed check/);
  const red = draftPrOffer(withReceipt({ state: 'red', failed: ['typecheck'] })); assert.equal(red.enabled, false); assert.match(red.reason!, /^Sandbox CI failed for cccccccccc at: typecheck/);
  const cancelled = draftPrOffer(withReceipt({ state: 'cancelled' })); assert.equal(cancelled.enabled, false); assert.match(cancelled.reason!, /cancelled .*not a failure/);
  assert.equal(draftPrOffer(withReceipt(GREEN, 'not-pushed')).enabled, false, 'a green run of something that was not pushed is not an offer');
  /* The provider-sandbox lane keeps its rule: a wip receipt is never enough. */
  const remote = { ...withReceipt(GREEN), codeJob: { ...base.codeJob!, lane: 'remote-verified' as const } };
  assert.equal(draftPrOffer(remote).enabled, false);
});

// ── C5 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.the_lead_is_told_what_a_repository_job_is_and_that_its_criteria_use_reviewer_and_owner', evidence: 'production-behavior', sourceRef: 'hubCapabilitySheet.ts leadSheet' }, () => {
  const job = repoJob();
  const repo = leadSheet(job as never), plain = leadSheet({ ...job, build: undefined } as never);
  assert.match(repo, /THIS IS A REPOSITORY JOB/); assert.doesNotMatch(plain, /THIS IS A REPOSITORY JOB/, 'a plain job is not told');
  assert.match(repo, /mechanism "reviewer" or "owner" ONLY/); assert.match(repo, /"host-script" is for web pages and is never used here/);
  assert.match(repo, /Checked on your CI Mac/); assert.match(repo, /checker on a different provider reading the diff/);
  /* v6.8.8.5 Gate B (Q3): on a repository job the sheet leaves out what only a web page job uses: the page check shapes, the host-script
     criteria, HOST ABILITIES, SELECTABLE MODELS and the page LIMITS. The CI run on the pushed commit is the check. */
  for (const page of [/"interactiveWeb":true/, /mechanism "host-script"/, /HOST ABILITIES/, /SELECTABLE MODELS/, /LIMITS\. A page gets/]) {
    assert.doesNotMatch(repo.replace(/THIS IS A REPOSITORY JOB[\s\S]*?(?=PLAN SHAPE)/, ''), page, `a repository job's sheet leaves out ${page}`);
    assert.match(plain, page, `a plain job's sheet keeps ${page}`);
  }
  assert.match(repo, /TASK CHECKS\. Do not add "verify" to a task: the CI run on the pushed commit is the check\./);
  assert.match(repo, /PLAN SHAPE/); assert.match(repo, /SUCCESS CRITERIA/); assert.match(repo, /SEATS/);
});

// ── C7 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.output_reservations_follow_the_task_class_and_a_declared_need_overrides', evidence: 'production-behavior', sourceRef: 'hubModelContract.ts resolveHubRequest(shape) / classOutputCap / OUTPUT_CAP_BY_CLASS' }, () => {
  assert.deepEqual({ ...OUTPUT_CAP_BY_CLASS, generation: 'inf' }, { planning: 16384, 'check-script': 8192, review: 8192, 'code-edit': 32768, generation: 'inf' });
  assert.equal(OUTPUT_CAP_BY_CLASS.generation, Infinity);
  assert.equal(classOutputCap(undefined), Infinity); assert.equal(classOutputCap('planning'), 16384); assert.equal(classOutputCap('planning', 50_000), 50_000, 'a declared need wins over the class'); assert.equal(classOutputCap('review', 0), 8192, 'a zero need is no need');
  /* A model whose own allowance is large (65,536 or more), so the class cap is what binds. */
  const found = [...new Map(Object.entries(TEXT_MODEL_DEFAULTS).filter(([p]) => p !== 'grok').flatMap(([name, ids]) => ids.map(id => { const p = registryKeyFor(name as never); return [`${p}/${id}`, { p, id, max: hubModelContract(p as never, id).limits.maxOutput ?? 0 }] as const; })).values())].map(([, m]) => m).filter(m => m.max >= 65_536);
  assert.ok(found.length > 0, 'the catalogue has models with a large allowance');
  for (const { p, id, max } of found.slice(0, 6)) {
    const free = resolveHubRequest(p as never, id, undefined).production.maxTokens;
    const planning = resolveHubRequest(p as never, id, undefined, undefined, { taskClass: 'planning' }).production.maxTokens;
    const review = resolveHubRequest(p as never, id, undefined, undefined, { taskClass: 'review' }).production.maxTokens;
    const edit = resolveHubRequest(p as never, id, undefined, undefined, { taskClass: 'code-edit' }).production.maxTokens;
    const generation = resolveHubRequest(p as never, id, undefined, undefined, { taskClass: 'generation' }).production.maxTokens;
    const declared = resolveHubRequest(p as never, id, undefined, undefined, { taskClass: 'planning', requiredOutputTokens: 40_000 }).production.maxTokens;
    assert.ok(planning != null && planning <= 16384 && review != null && review <= 8192 && edit != null && edit <= 32768, `${p}/${id}: ${planning} ${review} ${edit}`);
    assert.ok(planning! >= 1024, 'a provider-required minimum is not cut away');
    assert.ok((free ?? max) > 32768, `${p}/${id}: with no shape the reservation was ${free ?? max}`);
    assert.equal(generation, free, 'generation is the model\'s whole allowance, as before');
    assert.ok(declared! > planning!, 'the task\'s own declared need raises it');
  }
  /* With a wallet, the smaller of the wallet and the class cap binds. */
  const { p, id } = found[0];
  const tight = resolveHubRequest(p as never, id, undefined, { remainingUsd: 0.05, inputTokenUpperBound: 1000 }, { taskClass: 'planning' }).production.maxTokens!;
  const none = resolveHubRequest(p as never, id, undefined, { remainingUsd: 0.05, inputTokenUpperBound: 1000 }).production.maxTokens!;
  assert.equal(tight, none, 'a wallet smaller than the class cap still binds exactly (Hard Stop stays exact)');
  const rich = resolveHubRequest(p as never, id, undefined, { remainingUsd: 500, inputTokenUpperBound: 1000 }, { taskClass: 'planning' }).production.maxTokens!;
  assert.ok(rich <= 16384, 'a rich wallet does not raise a planning call above its class');
  assert.ok(resolveHubRequest(p as never, id, undefined, { remainingUsd: 500, inputTokenUpperBound: 1000 }).production.maxTokens! > 16384, 'it did before');
});

proves({ claim: undefined as never, id: 'v6884.gate_c.the_writers_minimum_follows_the_class_not_the_models_whole_allowance', evidence: 'production-behavior', sourceRef: 'hubOutputRequirement.ts taskOutputRequirement' }, () => {
  const job = repoJob(); const writer = job.roles[1];
  const task = { id: 't1', title: 'Edit', detail: 'Edit it', roleId: writer.id, status: 'pending', dependsOn: [], expectedArtifact: { kind: 'file', path: 'a.ts' }, artifactExpectation: 'a.ts' } as never;
  const code = taskOutputRequirement(job, writer, task), page = taskOutputRequirement({ ...job, codeJob: undefined }, writer, task);
  assert.ok(code && page, 'a writer with a file to write has a requirement');
  assert.ok(code!.minimumTokens <= 32768, `a code edit asks for at most the code-edit class: ${code!.minimumTokens}`);
  assert.ok(page!.minimumTokens > code!.minimumTokens, `a generation may use the model's whole allowance: ${page!.minimumTokens} vs ${code!.minimumTokens}`);
});

proves({ claim: undefined as never, id: 'v6884.gate_c.the_remote_call_preview_prices_reading_and_writing_apart', evidence: 'production-behavior', sourceRef: 'hubRemoteCall.ts remoteCallPreview / remoteCallLine' }, () => {
  const base = { taskId: 't', roleId: 'r', provider: 'gpt' as never, model: 'gpt-6-sol', environmentId: 'openai-shell', promptChars: 40_000, fileBytes: [100, 200], jobCeilingUsd: 5, jobSpentUsd: 1, at: 1 };
  const p = remoteCallPreview({ ...base, maxAgentTokens: 100_000 });
  assert.ok(p.inputUsd > 0 && p.outputUsd > 0, JSON.stringify(p));
  assert.ok(Math.abs(p.inputUsd + p.outputUsd - p.estimateUsd) < 1e-9, 'the two parts make the estimate');
  const small = remoteCallPreview({ ...base, maxAgentTokens: 1000 });
  assert.ok(Math.abs(small.inputUsd - p.inputUsd) < 1e-9, 'the input part does not depend on the output allowance'); assert.ok(small.outputUsd < p.outputUsd);
  const usd = (n: number) => `$${n.toFixed(n < 0.1 ? 3 : 2)}`;
  const line = remoteCallLine(p);
  assert.ok(line.includes(`up to ${usd(p.estimateUsd)} at the list price (${usd(p.inputUsd)} to read the prompt, up to ${usd(p.outputUsd)} for what it may write)`), line);
  assert.match(remoteCallLine({ ...p, sent: false }), /^The remote call was not sent\./);
});

// ── the numbers GATE_C.md shows: before and after, one planning call and one code-edit call ─────────────────────────
proves({ claim: undefined as never, id: 'v6884.gate_c.reservation_before_and_after_for_a_planning_call_and_a_code_edit', evidence: 'production-behavior', sourceRef: 'resolveHubRequest without and with the class, on the Lead preset\'s and the Implementer preset\'s models' }, () => {
  const seat = (id: string) => BUILT_IN_ROLE_PRESETS.find(r => r.id === id)!;
  const rows: string[] = [];
  for (const [what, preset, taskClass] of [['planning', 'lead', 'planning'], ['planning', 'implementer', 'planning'], ['code-edit', 'lead', 'code-edit'], ['code-edit', 'implementer', 'code-edit']] as const) {
    const key = registryKeyFor(seat(preset).provider), model = TEXT_MODEL_DEFAULTS[seat(preset).provider]?.[0] ?? '';
    assert.ok(model, `a default model for ${key}`);
    const native = hubModelContract(key as never, model).limits.maxOutput;
    for (const wallet of [undefined, { remainingUsd: 2, inputTokenUpperBound: 20_000 }, { remainingUsd: 20, inputTokenUpperBound: 20_000 }]) {
      const b = resolveHubRequest(key as never, model, undefined, wallet).production, a = resolveHubRequest(key as never, model, undefined, wallet, { taskClass }).production;
      const rate = canonicalTextRates(key, model, 20_000)?.rates.output ?? 0;
      /* Before: no max_tokens sent means the broker reserves the model's whole allowance (omitMaxTokens). */
      const before = b.maxTokens ?? native ?? 0, after = a.maxTokens ?? native ?? 0;
      rows.push(`${what} | ${key}/${model} | ${wallet ? `wallet $${wallet.remainingUsd} left` : 'no wallet'} | before ${before} tokens${b.maxTokens == null ? ' (model allowance, none sent)' : ''} = $${(before * rate / 1e6).toFixed(4)} | after ${after} tokens = $${(after * rate / 1e6).toFixed(4)} | output $${rate}/M`);
      assert.ok(after <= OUTPUT_CAP_BY_CLASS[taskClass], `${what}: ${after} is within the class cap: ${rows.at(-1)}`);
    }
  }
  if (process.env.LOCAI_RESERVATION_OUT) appendFileSync(process.env.LOCAI_RESERVATION_OUT, rows.join('\n') + '\n');
});

// ── v6.8.8.4 Gate E (E1): the remote transfer limit gates the provider lanes only ──────────────────────────────────
const ciSheet = (over: Partial<BuildSheet> = {}): BuildSheet => ({ environmentId: 'ci-mac', writer: { provider: 'gpt', model: 'gpt-6-sol' }, pack: { count: 2086, cap: 2000, bytes: 26_400_000, omit: [], add: [] }, checks: [], allowedPaths: ['src/', 'tests/'], dependencyChanges: false, spendLimitUsd: 2, hours: 8, target: 'main', branch: 'locai/job-j1', ...over });
proves({ claim: undefined as never, id: 'v6884.gate_e.sheet_approve_block_one_rule_for_the_button_and_approve_build', evidence: 'production-behavior', sourceRef: 'hubBuild.ts sheetApproveBlock' }, () => {
  const ci = ciSheet(), provider = ciSheet({ environmentId: 'openai-shell', checks: ['typecheck'] });
  const ok = { agreed: true, baseOk: true };
  assert.equal(sheetApproveBlock(ci, ok), null, 'the CI lane: zero checks is fine (the CI VM runs its own steps)');
  assert.equal(sheetApproveBlock(ci, { ...ok, overCap: true }), null, 'the CI lane: the transfer limit is ignored');
  assert.match(sheetApproveBlock({ ...provider, checks: [] }, ok)!, /Choose at least one check/, 'a provider lane: zero checks blocks');
  assert.equal(sheetApproveBlock(provider, ok), null);
  assert.match(sheetApproveBlock(provider, { ...ok, overCap: true })!, /over the limit/, 'a provider lane: an over-cap pack blocks');
  /* Everything else applies on every lane. */
  for (const s of [ci, provider]) {
    assert.match(sheetApproveBlock({ ...s, allowedPaths: [] }, ok)!, /Nothing is ticked that a checkpoint could change/);
    assert.match(sheetApproveBlock(s, { ...ok, agreed: false })!, /I approve exactly what this sheet shows/);
    assert.equal(sheetApproveBlock(s, { ...ok, baseOk: false, baseLine: 'Push this branch first.' }), 'Push this branch first.');
    assert.match(sheetApproveBlock(s, { ...ok, baseOk: false })!, /no branch a draft pull request could target/);
  }
});

proves({ claim: undefined as never, id: 'v6884.gate_e.the_ci_lane_sheet_says_only_the_change_is_pushed_and_names_the_branch', evidence: 'production-behavior', sourceRef: 'hubBuild.ts sheetLines (CI lane pack / dialogs), jobBranchFor, baseCheck wording' }, () => {
  const ci = sheetLines(ciSheet()), prov = sheetLines(ciSheet({ environmentId: 'openai-shell', checks: ['typecheck'] }), undefined);
  assert.match(ci.pack, /Only the change is pushed: commits to locai\/job-j1 on GitHub/);
  assert.match(ci.pack, /Nothing else of the copy leaves this Mac/); assert.match(ci.pack, /the remote transfer limit does not apply/);
  assert.doesNotMatch(ci.pack, /2,086|2,000|over the limit|entries/, 'no pack count on the CI lane');
  assert.match(sheetLines(ciSheet({ branch: undefined })).pack, /commits to this job's own branch on GitHub/, 'no branch known: said plainly');
  assert.match(ci.dialogs, /macOS shows the publishing grant/); assert.match(ci.dialogs, /When sandbox CI is green for the pushed commit/); assert.match(ci.dialogs, /target \(main\)/);
  assert.match(prov.dialogs, /When the job's last remote check passes/, 'the provider lane keeps its words'); assert.match(prov.pack, /^2,086 of 2,000 entries/);
  assert.equal(jobBranchFor('j1', null), 'locai/job-j1'); assert.equal(jobBranchFor('j1', 63), 'locai/issue-63-job-j1'); assert.equal(jobBranchFor('j1', 0), 'locai/job-j1');
  /* H2: the base check no longer sends a ticketless job back to "the ticket". */
  const rec = { at: 1, branch: 'main', head: 'a'.repeat(40) }, now = (o: Partial<BaseRead>): BaseRead => ({ branch: 'main', detached: false, head: 'a'.repeat(40), remoteTip: 'a'.repeat(40), relation: 'same', ...o });
  for (const read of [now({ head: 'b'.repeat(40) }), now({ branch: 'other' }), now({ relation: 'unusable' }), now({ relation: 'behind' })]) assert.doesNotMatch(baseCheck(rec, read).line, /from the ticket/, baseCheck(rec, read).line);
});

/** A ticketless repository job on the CI lane, and a fetch/transport that answers the launcher the way a repository of 2,086 entries does. */
async function overCapFixture(environmentId: 'ci-mac' | 'openai-shell') {
  const j = repoJob(); j.build = { ...newBuildRecord(null, 'self') };
  j.codeJob = { ...j.codeJob!, staged: { at: 1, baseFingerprint: 'f', files: 2000, label: 'self' } } as never;
  setJobs([j]);
  const overCapPack = { schema: 1, kind: 'default', touches: [], tests: [], entries: [], files: 2078, count: 2086, bytes: 26_400_000, cap: { maxEntries: 2000, maxTotalBytes: 64 * 1048576 }, overCap: true, whole: { entries: 2628, bytes: 30_000_000 }, excluded: [], folders: [] };
  const sheet = ciSheet({ environmentId, checks: environmentId === 'ci-mac' ? [] : ['typecheck'], branch: jobBranchFor(j.id, null) });
  const authorize: Array<Record<string, unknown>> = [], packReads: string[] = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL) => { packReads.push(String(input)); return json({ ok: true, choice: null, pack: overCapPack }); }) as typeof fetch;
  setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/session')) return json({ ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } });
    const b = JSON.parse(String(init?.body ?? '{}'));
    if (b.action === 'authorize') { authorize.push(b); return json({ ok: true, value: { branch: jobBranchFor(j.id, null) } }); }
    return json({ ok: true, value: { branch: 'main', detached: false, head: SHA, remoteTip: SHA, relation: 'same' } });
  }) as typeof fetch);
  const restore = () => { globalThis.fetch = oldFetch; setGitHubTransportForTests(null); setJobs([]); };
  return { j, sheet, authorize, packReads, restore };
}
await provesAsync({ claim: undefined as never, id: 'v6884.gate_e.an_over_the_limit_pack_does_not_stop_the_ci_lane_and_still_stops_a_provider_lane', evidence: ['production-behavior', 'wire-request'], sourceRef: 'hubBuild.ts approveBuild (CI lane: no loadPack, checkBase, authorize egress github-source-only; provider lane: over the limit refused)' }, async () => {
  const ci = await overCapFixture('ci-mac');
  try {
    const job = getJobs()[0], withBase = { ...job, build: { ...job.build!, base: { at: 1, branch: 'main', head: SHA } } };
    setJobs([withBase]);
    const state = agreeSheet(openSheet(ci.sheet), getJobs()[0]);
    assert.equal(sheetApproveBlock(ci.sheet, { agreed: true, baseOk: true, overCap: true }), null, 'the sheet\'s Approve rule, over the limit on the CI lane');
    const r = await approveBuild(job.id, state);
    assert.equal(r.ok, true, r.reason);
    assert.equal(ci.packReads.length, 0, 'the CI lane never reads the pack');
    assert.equal(ci.authorize.length, 1, 'it reached the grant'); assert.equal(ci.authorize[0].egress, 'github-source-only');
    assert.equal(getJobs()[0].codeJob?.lane, 'ci-verified');
  } finally { ci.restore(); }
  const prov = await overCapFixture('openai-shell');
  try {
    const job = getJobs()[0]; setJobs([{ ...job, build: { ...job.build!, base: { at: 1, branch: 'main', head: SHA } } }]);
    const r = await approveBuild(job.id, agreeSheet(openSheet(prov.sheet), getJobs()[0]));
    assert.equal(r.ok, false); assert.match(r.reason!, /over the limit/, 'a provider lane still refuses the over-cap pack');
    assert.ok(prov.packReads.length >= 1, 'it read the pack to find out'); assert.equal(prov.authorize.length, 0, 'and asked for no grant');
  } finally { prov.restore(); }
});

// ── v6.8.8.4 Gate E (E3): the row the closing probe reads ───────────────────────────────────────────────────────────
const receipt = (over: Partial<BuildReceipt> = {}): BuildReceipt => ({ gate: 'ci-1', at: 1, passed: true, wip: true, applied: true, scripts: ['sandbox-ci'], checksPassed: 0, checksFailed: 0, changed: 1, publication: 'pushed', sha: 'c'.repeat(40), ci: { state: 'green', ...ciReceiptFields() }, ...over });
proves({ claim: undefined as never, id: 'v6884.gate_e.the_build_row_counts_a_ci_lane_receipt_by_its_run_and_reports_the_lane_and_the_branches', evidence: 'production-behavior', sourceRef: 'hubProbeRows.ts buildRow ← hubBuildThread.receiptPassed / receiptRan' }, () => {
  const ciJob = (receipts: BuildReceipt[], ticket = 0): HubJob => { const j = repoJob({ codeJob: { ...repoJob().codeJob!, lane: 'ci-verified' } as never }); j.build = { ...newBuildRecord(ticket ? { id: 'gh-1', title: 't', github: { number: ticket } } as never : null, 'self'), receipts, grant: { at: 1, branch: jobBranchFor(j.id, ticket || null), expiresAt: 9e12 }, consent: ciSheet({ pack: { count: 2086, cap: 2000, bytes: 1, omit: [], add: [] } }) as never }; return j; };
  const green = buildRow(ciJob([receipt()]), null, null);
  assert.deepEqual([green.repositoryJob, green.ciLane, green.fromTicket, green.issueNumber], [true, true, false, 0], 'a no-ticket CI-lane job');
  assert.deepEqual([green.remoteChecksPassed, green.remoteChecksFailed, green.lastRemoteCheckPushed], [1, 0, true], 'a green CI receipt (wip) counts as passed');
  assert.deepEqual([green.packEntries, green.packCap], [0, 0], 'no pack is reported on the CI lane');
  const running = buildRow(ciJob([receipt({ ci: { state: 'running' } })]), null, null);
  assert.deepEqual([running.remoteChecksPassed, running.remoteChecksFailed, running.lastRemoteCheckPushed], [0, 0, false], 'a running CI receipt is neither passed nor failed');
  for (const state of ['none', 'cancelled']) { const r = buildRow(ciJob([receipt({ ci: { state } })]), null, null); assert.deepEqual([r.remoteChecksPassed, r.remoteChecksFailed], [0, 0], state); }
  const red = buildRow(ciJob([receipt({ ci: { state: 'red', failed: ['typecheck'] } })]), null, null);
  assert.deepEqual([red.remoteChecksPassed, red.remoteChecksFailed, red.lastRemoteCheckPushed], [0, 1, false]);
  assert.equal(buildRow(ciJob([receipt({ publication: 'not-published' })]), null, null).remoteChecksPassed, 0, 'green but not pushed is not a pushed pass');
  /* v6.8.8.4 session 5 (G2): a green run whose receipt could not be read neither passed nor ran (evidence missing). */
  const unread = buildRow(ciJob([receipt({ passed: false, ci: { state: 'green', evidence: 'missing', evidenceCode: 'NO_RECEIPT_IN_LOG' } })]), null, null);
  assert.deepEqual([unread.remoteChecksPassed, unread.remoteChecksFailed, unread.lastRemoteCheckPushed], [0, 0, false], 'evidence missing is not a pass');
  assert.deepEqual([receiptPassed(receipt({ ci: { state: 'green' } })), receiptRan(receipt({ ci: { state: 'green' } })), receiptRan(receipt({ passed: false, ci: { state: 'green', evidence: 'missing' } }))], [true, false, false], 'ran needs the receipt; passed follows the recorded verdict');
  /* The two rules the row uses. */
  assert.deepEqual([receiptPassed(receipt()), receiptRan(receipt()), receiptPassed(receipt({ ci: { state: 'running' } })), receiptRan(receipt({ ci: { state: 'running' } }))], [true, true, false, false]);
  assert.equal(receiptPassed(receipt({ ci: undefined, passed: true, wip: false })), true, 'a provider receipt passes when verified, applied, finished and pushed');
  assert.equal(receiptPassed(receipt({ ci: undefined, passed: true, wip: true })), false, 'a provider checkpoint still in progress does not');
  /* A ticket job, a provider-lane job over the cap, and a job that is not a repository job. */
  const tj = ciJob([receipt()], 63), ticket = buildRow(tj, null, null);
  assert.deepEqual([ticket.fromTicket, ticket.issueNumber, ticket.grantBranchKey], [true, 63, branchKey(`locai/issue-63-job-${tj.id}`)]);
  const nj = ciJob([receipt()]);
  assert.equal(buildRow(nj, null, null).grantBranchKey, branchKey(`locai/job-${nj.id}`), 'the branch the grant names, as a number');
  const providerJob = repoJob(); providerJob.build = { ...newBuildRecord(null, 'self'), consent: ciSheet({ environmentId: 'openai-shell', checks: ['typecheck'] }) as never };
  const prov = buildRow(providerJob, null, null);
  assert.deepEqual([prov.repositoryJob, prov.ciLane, prov.packEntries, prov.packCap], [true, false, 2086, 2000], 'the provider lane still reports its pack');
  const plain = buildRow(newJob('Plain', '', 'x', {} as never), null, null);
  assert.deepEqual([plain.repositoryJob, plain.ciLane, plain.fromTicket, plain.integratesModel, plain.modelGaps, plain.modelProven], [false, false, false, false, 0, false]);
  assert.ok(Object.values(green).every(v => typeof v === 'number' || typeof v === 'boolean'), 'numbers and flags only');
  /* The draft and the checked commit are recorded as numbers. */
  const drafted = ciJob([receipt()]); drafted.build!.pr = { at: 1, number: 9, url: 'u', draft: true, target: 'main', branch: drafted.build!.grant!.branch, sha: 'c'.repeat(40) };
  const d = buildRow(drafted, null, null);
  assert.deepEqual([d.prHeadKey === d.grantBranchKey, d.prShaKey === d.checkedShaKey, d.prShaKey > 0], [true, true, true]);
  /* An integration job reports its model's state, never its id. */
  const integ = ciJob([receipt()]); integ.build!.integrates = [{ provider: 'gemini', model: 'gemini-4-unwired-fixture' }];
  const ir = buildRow(integ, null, null);
  assert.deepEqual([ir.integratesModel, ir.modelGaps, ir.modelProven], [true, 14, false], 'the fixture model has its fourteen gaps (five chat surfaces since v6.8.8.13 s2, not six) and is not proven');
});

proves({ claim: undefined as never, id: 'v6884.gate_e.start_with_integrates_records_the_model_on_the_job', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'hubCommands.start({integrates}) → job.build.integrates' }, () => {
  const commands = hubCommands(heldEngine().deps);
  const roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
  const settings = { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, maxRepairs: 2 } as never;
  setJobs([]);
  const input = [{ provider: 'gemini', model: 'gemini-4-unwired-fixture' }, { provider: 'openai', model: 'gpt-9-fixture' }];
  const a = commands.start({ ask: 'Integrate it.', repository: { rootId: 'self' }, integrates: input, roles, settings });
  assert.equal(a.ok, true, a.reason);
  const made = getJobs()[0];
  assert.deepEqual(made.build?.integrates, input, 'v6.8.8.5 Gate B (B1): the list of models, in order'); assert.notEqual(made.build?.integrates, input, 'a copy, not the caller\'s list');
  const b = commands.start({ ask: 'Change the message.', repository: { rootId: 'self' }, roles, settings });
  assert.equal(b.ok, true, b.reason);
  assert.equal(getJobs().find(j => j.id !== made.id)?.build?.integrates, undefined, 'a job started without it records none');
  setJobs([]);
});

void getJobs; void CI_LANE_LABEL;
finishEvidenceSuite('v6884-gate-c-hub');
