// v6.8.7.5 Gate 7 — stage hub-build (`hub-build-run`, `hub-build-pr`) against a stand-in launcher serving the Hub page's
// own row (src/utils/hubProbeRows.ts) and a stand-in GitHub lookup: pass, fail and not-run codes; one question per part
// with the full path to the button; counts and flags only; a diagnosable failure is a FAIL with a code, never "not run".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as run from './probes/hub-build-run.mjs';
import * as pr from './probes/hub-build-pr.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const identity = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
const SHA = 'c0ffee'.repeat(6) + 'abcd', TICKET_HEAD = 'locai/issue-131-job-job_abc123', JOB_HEAD = 'locai/job-job_abc123';
const ROW = { fromBrief: true, repositoryJob: true, ciLane: false, fromTicket: true, issueNumber: 131, grantBranchKey: pr.branchKey(TICKET_HEAD), prHeadKey: pr.branchKey(TICKET_HEAD), prShaKey: pr.branchKey(SHA), checkedShaKey: pr.branchKey(SHA), integratesModel: false, modelGaps: 0, modelProven: false, consentApproved: true, grantApproved: true, tasks: 2, tasksDone: 2, repairs: 0, go: 1, writingOverlaps: 0,
  remoteChecksPassed: 2, remoteChecksFailed: 0, lastRemoteCheckPushed: true, packEntries: 1855, packCap: 2000, providerCopiesDeleted: 2, providerCopiesNotDeleted: 0, stoppedAtProvider: 0, stopUnconfirmed: 0,
  planningCostMilliUsd: 62, planningEstimateMilliUsd: 140, planningLimitMilliUsd: 280, largestToolResultTokens: 5210, toolResultsCut: 1, planningToolCalls: 3, remoteCallsShown: 2, remoteCallsNotSent: 0, remoteCallEstimateMilliUsd: 790,
  diffFiles: 2, diffAdded: 14, diffRemoved: 3, finished: true, stopped: false, pausedForDecision: false, prExists: true, prNumber: 140, prDraft: true, prTargetsBase: true, baseBranchKey: pr.branchKey('claude/ecstatic-hopper-n3rktv'), ticketInReview: true,
  openWorst: 5, openEvents: 0, openReply: 0, openDesk: 0, openPoll: 2, openWarm: 0, openCall: 1, openHub: 2, launcherWaitWorstMs: 310 };
const PULL = { number: 140, state: 'open', draft: true, merged: false, base: { ref: 'claude/ecstatic-hopper-n3rktv' }, head: { ref: TICKET_HEAD, sha: SHA }, title: 'Video: say what actually stopped', body: 'Issue #131\n\nSTOP FOR OWNER SMOKE', commits: 2, changed_files: 2, additions: 14, deletions: 3 };

function standIn(rows, o = {}) {
  const fetchImpl = async (url) => {
    if (o.down) throw Object.assign(new Error('refused'), { cause: { code: 'ECONNREFUSED' } });
    const u = new URL(url), now = Date.now();
    if (u.pathname === '/tai/telemetry/retention') return Response.json({ days: 30 });
    if (u.pathname === '/tai/telemetry/bench') {
      const suite = u.searchParams.get('suite');
      return Response.json({ runs: [
        ...(suite === 'hub-build' ? rows : []).map((m, i) => ({ suiteId: suite, source: { ...identity, dirty: false }, runId: 'r', at: now - 1000 + i, event: suite, metrics: m })),
        { suiteId: suite, source: { commit: 'c'.repeat(40), tree: identity.tree, dirty: false }, runId: 'old', at: now, event: suite, metrics: { ...ROW, prNumber: 999 } },  // another commit never counts
      ] });
    }
    return Response.json({ error: 'unknown' }, { status: 404 });
  };
  return fetchImpl;
}
const ctx = (fetchImpl, answers = ['y'], extra = {}) => {
  const asked = [], said = [], lookups = [];
  return { asked, said, lookups, c: { identity, platform: 'darwin', fetchImpl, sleep: async () => {}, everyMs: 0, waitMs: 0, out: { write: t => said.push(t) },
    ask: async q => { asked.push(q); return answers.shift() ?? ''; }, githubGet: async path => { lookups.push(path); return { status: 200, pr: PULL }; }, ...extra } };
};
const numbersAndFlags = m => Object.values(m).every(v => typeof v === 'number' || typeof v === 'boolean');

test('run passes for a ticket job that reached a result, and reports its counts', async () => {
  const { c, asked, said } = ctx(standIn([ROW]));
  const r = await run.run(c);
  assert.deepEqual([r.status, r.code], ['pass', 'RESULT_REACHED']);
  assert.equal(asked.length, 1, 'one instruction, one y'); assert.ok(asked[0].startsWith(run.ASK));
  assert.match(asked[0], /Hub › Mission Control › the repository job \(from Integrate with the Hub, or from a ticket with Fix with the Hub\)/, 'the full path to every button');
  assert.match(said[0], /Expected owner time/, 'owner time stated at the top');
  assert.ok(numbersAndFlags(r.metrics), 'numbers and flags only');
  assert.deepEqual([r.metrics.tasks, r.metrics.writingOverlaps, r.metrics.remoteChecksPassed, r.metrics.remoteChecksFailed, r.metrics.packEntries, r.metrics.packCap, r.metrics.providerCopiesDeleted, r.metrics.providerCopiesNotDeleted], [2, 0, 2, 0, 1855, 2000, 2, 0]);
  assert.deepEqual([r.metrics.openWorst, r.metrics.openEvents, r.metrics.openReply, r.metrics.openDesk, r.metrics.openPoll, r.metrics.openWarm, r.metrics.openCall, r.metrics.openHub, r.metrics.launcherWaitWorstMs], [5, 0, 0, 0, 2, 0, 1, 2, 310], 'openWorst with each kind, openHub and the launcher wait');
  assert.deepEqual([r.metrics.planningCostMilliUsd, r.metrics.planningEstimateMilliUsd, r.metrics.largestToolResultTokens], [62, 140, 5210], 'the planning cost, the planning estimate that was shown, and the largest single tool result in tokens, as numbers');
  assert.deepEqual(sanitizeResult('hub-build-run', r).metrics, r.metrics, 'nothing is dropped by the receipt');
});

test('run reports a diagnosable failure as a failure with a code, never as not run', async () => {
  const c = m => run.classifyRun({ metrics: { ...ROW, ...m } });
  const failed = m => { const r = c(m); assert.equal(r.status, 'fail', JSON.stringify(m)); return r.code; };
  assert.equal(failed({ repositoryJob: false }), 'NOT_A_REPOSITORY_JOB');
  assert.equal(failed({ finished: false }), 'JOB_STILL_WORKING');
  assert.equal(failed({ consentApproved: false }), 'CONSENT_SHEET_NOT_APPROVED');
  assert.equal(failed({ grantApproved: false }), 'PUBLISHING_GRANT_NOT_APPROVED');
  assert.equal(failed({ writingOverlaps: 1 }), 'WRITERS_OVERLAPPED');
  assert.equal(failed({ planningCostMilliUsd: 800, planningLimitMilliUsd: 280 }), 'PLANNING_COST_OVER_ITS_LIMIT');
  assert.equal(failed({ remoteCallsNotSent: 1 }), 'REMOTE_CALL_OVER_THE_CEILING');
  assert.equal(c({ largestToolResultTokens: 186000 }).status, 'pass', 'the largest tool result is reported, not judged');
  assert.equal(failed({ packEntries: 2229 }), 'PACK_OVER_THE_CAP');
  assert.equal(failed({ finished: false, stopped: true }), 'STOPPED_BEFORE_A_RESULT');
  assert.equal(failed({ finished: false, stopped: true, stoppedAtProvider: 1, stopUnconfirmed: 1 }), 'STOPPED_PROVIDER_NOT_CONFIRMED');
  assert.equal(failed({ remoteChecksPassed: 0, lastRemoteCheckPushed: false }), 'NO_REMOTE_CHECK_RETURNED');
  assert.equal(failed({ remoteChecksPassed: 0, remoteChecksFailed: 1, lastRemoteCheckPushed: false }), 'REMOTE_CHECK_FAILED');
  assert.equal(failed({ lastRemoteCheckPushed: false }), 'LAST_REMOTE_CHECK_NOT_PUSHED');
  assert.equal(failed({ tasksDone: 0 }), 'NOTHING_BUILT');
  assert.equal(failed({ finished: false, pausedForDecision: true }), 'WAITING_FOR_YOUR_DECISION');
  assert.deepEqual([c({ providerCopiesNotDeleted: 1 }).status, c({ providerCopiesNotDeleted: 1 }).code], ['pass', 'RESULT_REACHED_PROVIDER_COPY_NOT_DELETED'], 'a copy left with the provider is named on a pass');
  assert.equal(c({ openWorst: 6, openHub: 4, launcherWaitWorstMs: 90_000 }).status, 'pass', 'the lag numbers are reported, never judged');
  /* Through the stage: a job that is still working after the wait is a FAIL with its code. */
  const waiting = await run.run(ctx(standIn([{ ...ROW, finished: false }])).c);
  assert.deepEqual([waiting.status, waiting.code], ['fail', 'JOB_STILL_WORKING']);
  const wrongJob = await run.run(ctx(standIn([{ ...ROW, repositoryJob: false }])).c);
  assert.deepEqual([wrongJob.status, wrongJob.code], ['fail', 'NOT_A_REPOSITORY_JOB']);
});

test('pr passes only for an open draft against the recorded base branch, from the job branch, with no closing keyword', async () => {
  const { c, asked, said, lookups } = ctx(standIn([ROW]));
  const r = await pr.run(c);
  assert.deepEqual([r.status, r.code], ['pass', 'DRAFT_PR_READY_TICKET_IN_REVIEW']);
  assert.equal(asked.length, 1, 'one instruction, one y'); assert.match(asked[0], /Hub › Mission Control › the same repository job › Job tab/);
  assert.match(said[0], /Expected owner time/);
  assert.deepEqual(lookups, ['/pulls/140'], 'ONE read-only GitHub lookup, for the pull request LocAI recorded for this commit');
  assert.ok(numbersAndFlags(r.metrics), 'numbers and flags only: no title, body or branch');
  assert.deepEqual([r.metrics.prNumber, r.metrics.ghDraft, r.metrics.ghTargetsBase, r.metrics.ghHeadIsJobBranch, r.metrics.ghClosingKeyword, r.metrics.ghChangedFiles, r.metrics.ghAdditions, r.metrics.ghDeletions], [140, true, true, true, false, 2, 14, 3]);
  assert.deepEqual(sanitizeResult('hub-build-pr', r).metrics, r.metrics);
});

test('pr names what is wrong, with a code', async () => {
  const c = (row, pull, status = 200) => pr.classifyPr({ metrics: { ...ROW, ...row } }, pull === undefined ? { status, pr: PULL } : { status, pr: pull });
  const failed = (...a) => { const r = c(...a); assert.equal(r.status, 'fail'); return r.code; };
  assert.equal(failed({ repositoryJob: false }), 'NOT_A_REPOSITORY_JOB');
  assert.equal(failed({ prExists: false, prNumber: 0 }), 'NO_DRAFT_PR_RECORDED');
  assert.equal(failed({ prDraft: false }), 'RECORD_SAYS_NOT_A_DRAFT');
  assert.equal(failed({ prTargetsBase: false }), 'RECORD_SAYS_TARGET_NOT_THE_BASE_BRANCH');
  assert.equal(failed({ baseBranchKey: 0 }), 'NO_BASE_BRANCH_RECORDED');
  assert.equal(failed({}, null, 404), 'PR_NOT_FOUND_ON_GITHUB');
  assert.equal(failed({}, null, 401), 'GITHUB_LOOKUP_FAILED');
  assert.equal(c({}, null, 401).metrics.githubStatus, 401, 'the HTTP status is on the receipt');
  assert.equal(c({}, { ...PULL, merged: true, state: 'closed' }).code, 'MERGED_AS_RECORDED', 'a merged pull request that is the recorded draft passes (was PR_ALREADY_MERGED)');
  assert.equal(failed({}, { ...PULL, state: 'closed' }), 'PR_CLOSED');
  assert.equal(failed({}, { ...PULL, draft: false }), 'PR_NOT_A_DRAFT');
  assert.equal(failed({}, { ...PULL, base: { ref: 'dev' } }), 'PR_TARGET_NOT_THE_BASE_BRANCH');
  assert.equal(failed({}, { ...PULL, base: { ref: 'main' } }), 'PR_TARGET_NOT_THE_BASE_BRANCH', 'a pull request into main from a job staged on another branch is the fault this check exists for');
  assert.equal(c({ baseBranchKey: pr.branchKey('main') }, { ...PULL, base: { ref: 'main' } }).status, 'pass', 'main is fine when the copy was staged from main');
  assert.ok(typeof c({}).metrics.ghTargetsBase === 'boolean' && !Object.values(c({}).metrics).some(v => typeof v === 'string'), 'the branch name itself is never on the receipt');
  assert.equal(failed({}, { ...PULL, head: { ref: 'feature/other', sha: SHA } }), 'PR_NOT_FROM_THE_JOB_BRANCH');
  assert.equal(failed({}, { ...PULL, head: { ref: 'locai/issue-99-job-x', sha: SHA } }), 'PR_NOT_FROM_THE_JOB_BRANCH', 'another issue\'s branch is not this job\'s');
  for (const body of ['Fixes #131', 'this closes #131.', 'Resolved: #131', 'fix https://github.com/o/r/issues/131', 'Closes o/r#131'])
    assert.equal(failed({}, { ...PULL, body }), 'PR_HAS_A_CLOSING_KEYWORD', body);
  assert.equal(failed({}, { ...PULL, title: 'Fix #131: video message' }), 'PR_HAS_A_CLOSING_KEYWORD');
  for (const body of ['Issue #131', 'Refs #131; the fix is in api.ts', 'Engineering gate one\nIssue #131; publication job:gate'])
    assert.equal(c({}, { ...PULL, body }).status, 'pass', `not a closing keyword: ${body}`);
  assert.equal(c({ ticketInReview: false }).code, 'DRAFT_PR_READY');
  /* Through the stage: no recorded pull request is a FAIL and GitHub is not asked. */
  const none = ctx(standIn([{ ...ROW, prExists: false, prNumber: 0, prDraft: false, prTargetsBase: false }]));
  const r = await pr.run(none.c);
  assert.deepEqual([r.status, r.code, none.lookups.length], ['fail', 'NO_DRAFT_PR_RECORDED', 0]);
  /* A lookup that throws is a FAIL with a code, never a crash and never "not run". */
  const broken = await pr.lookUpPull({ githubGet: async () => { throw Object.assign(new Error('unauthorized'), { status: 401 }); } }, 140);
  assert.deepEqual(broken, { status: 401, pr: null });
});

test('v6.8.8.4 Gate E (E3): run passes for a no-ticket CI-lane job, never judges the pack cap there, and still judges a provider lane', () => {
  const CI = { repositoryJob: true, fromTicket: false, issueNumber: 0, ciLane: true, remoteChecksPassed: 1, remoteChecksFailed: 0, lastRemoteCheckPushed: true, packEntries: 0, packCap: 0 };
  const r = run.classifyRun({ metrics: { ...ROW, ...CI } });
  assert.deepEqual([r.status, r.code], ['pass', 'RESULT_REACHED'], 'a no-ticket CI-lane job reaches a result');
  assert.equal(run.classifyRun({ metrics: { ...ROW, ...CI, packEntries: 2086, packCap: 2000 } }).code, 'RESULT_REACHED', 'a CI-lane job is never PACK_OVER_THE_CAP');
  const provider = run.classifyRun({ metrics: { ...ROW, ciLane: false, packEntries: 2086, packCap: 2000 } });
  assert.deepEqual([provider.status, provider.code], ['fail', 'PACK_OVER_THE_CAP'], 'a provider-lane row over the cap still fails');
  const notRepo = run.classifyRun({ metrics: { ...ROW, repositoryJob: false } });
  assert.deepEqual([notRepo.status, notRepo.code], ['fail', 'NOT_A_REPOSITORY_JOB']);
  for (const m of [r.metrics, provider.metrics]) { assert.ok(Object.keys(m).length <= 64); assert.ok(Object.keys(m).every(k => /^[a-z][a-zA-Z0-9]*$/.test(k)), 'camelCase names'); }
  assert.deepEqual(sanitizeResult('hub-build-run', r).metrics, r.metrics, 'the receipt keeps every new metric');
});

test('v6.8.8.4 Gate E (E3): pr takes the expected head from the grant, for a no-ticket job and a ticket job', () => {
  const NOTICKET = { repositoryJob: true, fromTicket: false, issueNumber: 0, ticketInReview: false, grantBranchKey: pr.branchKey(JOB_HEAD), prHeadKey: pr.branchKey(JOB_HEAD) };
  const c = (row, pull) => pr.classifyPr({ metrics: { ...ROW, ...row } }, { status: 200, pr: pull });
  const noTicket = c(NOTICKET, { ...PULL, head: { ref: JOB_HEAD, sha: SHA } });
  assert.deepEqual([noTicket.status, noTicket.code], ['pass', 'DRAFT_PR_READY'], 'a no-ticket job whose head is the grant branch passes');
  assert.ok(noTicket.metrics.ghHeadIsJobBranch && noTicket.metrics.recordHeadIsGrantBranch);
  for (const ref of ['locai/job-other', 'feature/other', TICKET_HEAD]) assert.equal(c(NOTICKET, { ...PULL, head: { ref, sha: SHA } }).code, 'PR_NOT_FROM_THE_JOB_BRANCH', ref);
  assert.equal(c({ ...NOTICKET, grantBranchKey: pr.branchKey('locai/job-another-grant') }, { ...PULL, head: { ref: JOB_HEAD, sha: SHA } }).code, 'RECORD_SAYS_HEAD_NOT_THE_GRANT_BRANCH', 'the record head must be the grant branch');
  assert.equal(c({ ...NOTICKET, grantBranchKey: 0 }, { ...PULL, head: { ref: JOB_HEAD, sha: SHA } }).code, 'NO_GRANT_BRANCH_RECORDED');
  assert.equal(c({ ...NOTICKET, grantBranchKey: pr.branchKey('locai/job-other'), prHeadKey: pr.branchKey('locai/job-other') }, { ...PULL, head: { ref: JOB_HEAD, sha: SHA } }).code, 'PR_NOT_FROM_THE_JOB_BRANCH', 'a head that does not match grantBranchKey fails');
  /* A ticket job still passes, and a no-ticket head shape is not accepted for a ticket job. */
  const ticket = c({}, { ...PULL, head: { ref: TICKET_HEAD, sha: SHA } });
  assert.deepEqual([ticket.status, ticket.code], ['pass', 'DRAFT_PR_READY_TICKET_IN_REVIEW']);
  assert.equal(c({}, { ...PULL, head: { ref: JOB_HEAD, sha: SHA } }).code, 'PR_NOT_FROM_THE_JOB_BRANCH', 'issue 131 needs an issue-131 head');
});

test('v6.8.8.4 Gate E (E3): pr reconciles a merged pull request with the recorded draft, and an integration job also needs its model proven', () => {
  const MERGED = { ...PULL, state: 'closed', merged: true, draft: false };
  const c = (row, pull) => pr.classifyPr({ metrics: { ...ROW, ...row } }, { status: 200, pr: pull });
  const ok = c({}, MERGED);
  assert.deepEqual([ok.status, ok.code], ['pass', 'MERGED_AS_RECORDED'], 'same head, target and the checked commit');
  const other = 'd'.repeat(40);
  assert.equal(c({}, { ...MERGED, head: { ref: TICKET_HEAD, sha: other } }).code, 'PR_HEAD_NOT_THE_CHECKED_COMMIT', 'merged with a commit CI did not check');
  assert.equal(c({}, { ...PULL, head: { ref: TICKET_HEAD, sha: other } }).code, 'PR_HEAD_NOT_THE_CHECKED_COMMIT', 'an open draft at another commit fails too');
  assert.equal(c({ prShaKey: pr.branchKey(other) }, MERGED).code, 'RECORD_SAYS_DRAFT_NOT_THE_CHECKED_COMMIT');
  assert.equal(c({}, { ...MERGED, base: { ref: 'dev' } }).code, 'PR_TARGET_NOT_THE_BASE_BRANCH');
  assert.equal(c({}, { ...MERGED, head: { ref: 'locai/issue-99-job-x', sha: SHA } }).code, 'PR_NOT_FROM_THE_JOB_BRANCH');
  assert.equal(c({}, { ...PULL, state: 'closed' }).code, 'PR_CLOSED', 'closed without a merge is still a fault');
  const INT = { integratesModel: true, modelGaps: 0, modelProven: true, modelsIntegrated: 2, modelsWithoutGaps: 2 };
  assert.equal(c({ ...INT, modelGaps: 3 }, MERGED).code, 'MODEL_STILL_HAS_GAPS');
  assert.equal(c({ ...INT, modelProven: false }, MERGED).code, 'MODEL_NOT_PROVEN_IN_INTERACT');
  assert.equal(c({ ...INT, modelGaps: 3, modelProven: false }, MERGED).code, 'MODEL_STILL_HAS_GAPS', 'gaps are named first');
  const proven = c(INT, MERGED);
  assert.deepEqual([proven.status, proven.code], ['pass', 'MERGED_AS_RECORDED_MODEL_PROVEN']);
  assert.deepEqual([proven.metrics.modelsIntegrated, proven.metrics.modelsWithoutGaps], [2, 2], 'v6.8.8.5 Gate B (B1): the row carries how many models the job integrates and how many have no gaps');
  assert.equal(c({ ...INT, modelGaps: 3, modelProven: false }, PULL).code, 'DRAFT_PR_READY_TICKET_IN_REVIEW', 'an open draft is not yet judged on the model');
  for (const r of [ok, proven]) { assert.ok(Object.keys(r.metrics).length <= 64, `${Object.keys(r.metrics).length} metrics`); assert.ok(Object.keys(r.metrics).every(k => /^[a-z][a-zA-Z0-9]*$/.test(k))); assert.ok(numbersAndFlags(r.metrics)); }
  assert.deepEqual(sanitizeResult('hub-build-pr', proven).metrics, proven.metrics);
});

test('not running, nobody at the keyboard, a skip and no row for this commit are NOT RUN', async () => {
  assert.equal((await run.run(ctx(standIn([], { down: true })).c)).code, 'LOCAI_NOT_RUNNING');
  assert.equal((await pr.run(ctx(standIn([ROW]), [], { ask: null }).c)).code, 'OWNER_CHECK_NEEDED');
  const skip = ctx(standIn([ROW]), ['s']);
  assert.equal((await pr.run(skip.c)).code, 'OWNER_SKIPPED'); assert.equal(skip.asked.length, 1); assert.equal(skip.lookups.length, 0);
  const empty = await run.run(ctx(standIn([])).c);
  assert.deepEqual([empty.status, empty.code], ['not-run', 'NO_BUILD_ROW'], 'a row from another commit never counts');
});

test('the stage is listed: kit, launcher, then run and pr', () => {
  const { list } = loadProbeList(KIT_ROOT);
  assert.deepEqual(list.stages['hub-build'], ['kit-self-check', 'locai-launcher', 'hub-build-run', 'hub-build-pr']);
  for (const id of ['hub-build-run', 'hub-build-pr']) { assert.equal(list.probes[id].kind, 'module'); assert.match(list.probes[id].title, /Counts and true\/false only/); }
});
