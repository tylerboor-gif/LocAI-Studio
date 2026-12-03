// v6.8.8.5 session 2, Gate R (R5): a job whose publishing grant ended says so, before anything is paid.
// The job is the real one from Ty's Mac (job_mx6nj1lw_072l, "Integrate gemini-4-neon", Go on 12-02 at 15:00): a repository job on the CI lane,
// five planned tasks (four done), the writer's task in review with its checks red on one TS6133 line, repair 1/2 finished ($0.24), repair 2/2
// stopped at "Repair ceiling reached (2/2)" ($0.21), repair 3/3 queued and never started, an approval that no longer matches (Repairs was
// raised after Go), and a 24-hour publishing grant (Go + 24 h - 1 min) with three pushed, red CI receipts. The publisher refuses a push
// without a live grant (NO_GRANT) and refuses a new grant while the job's branch is on GitHub (JOB_BRANCH_EXISTS): until the grant is renewed (session 3, Gate 0.5) this job cannot push.
// The fixture (tests/hub-execution/fixtures/job_mx6nj1lw_072l.json) is written to the job store as a saved job is and loaded the way a
// saved job loads (hub.ensureJobsLoaded → hubJobStore.loadStoredJobs → its normalisation). Unit level, $0: no provider, no network.
// No clock: `now` is passed to publishingEnded; for the callers that read the clock themselves (verificationDecision, stopOf, continueProblem,
// repairAgain) Date.now is pinned to a fixed instant for the length of one case and put back.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureJobsLoaded, setJobs, getJobs, __reloadJobsForTests, continueProblem, canContinueJob, type HubJob } from '../../src/utils/hub';
import { INDEX_KEY, recordKey, resetJobStoreForTests } from '../../src/utils/hubJobStore';
import { idbPutStrict } from '../../src/utils/idb';
import { publishingEnded, isCiLaneJob } from '../../src/utils/hubCiLane';
import { verificationDecision, decisionTask } from '../../src/utils/hubNextStep';
import { stopOf } from '../../src/utils/hubStops';
import { classifyBlocker } from '../../src/utils/hubJobActions';
import { hubCommands } from '../../src/utils/hubCommands';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.r5.${s}`;
const JOB_ID = 'job_mx6nj1lw_072l';
const GO = Date.UTC(2026, 11, 2, 15, 0);
const EXPIRES = GO + 24 * 3_600_000 - 60_000;
const AFTER = EXPIRES + 20 * 3_600_000;          // the morning after (12-03, 09:59 UTC): the owner opens the job again
const BEFORE = GO + 5 * 3_600_000;               // the afternoon of the Go, while the grant is live
/* v6.8.8.5 session 3 (Gate 0.5): the grant can be renewed, so the sentence says so (it used to say "This job cannot finish ... Start a fresh job."). */
const ENDED = /^Its publishing grant ended at .+, so nothing more can be pushed to locai\/job-job_mx6nj1lw_072l until it is renewed\. Renew it \(the macOS dialog asks you; the same terms, a new end\) and the job continues\.$/;

/** The fixture, written to the store as a saved job is (one record and the index), then loaded as a saved job loads. */
const SAVED = JSON.parse(readFileSync(resolve('tests/hub-execution/fixtures/job_mx6nj1lw_072l.json'), 'utf8')) as HubJob;
await ensureJobsLoaded(); setJobs([]);
await idbPutStrict(recordKey(JOB_ID), JSON.stringify(SAVED));
await idbPutStrict(INDEX_KEY, JSON.stringify({ v: 1, ids: [JOB_ID] }));
resetJobStoreForTests();
let loadError: unknown = null;
try { await __reloadJobsForTests(); } catch (e) { loadError = e; }
const loaded = () => getJobs().find(j => j.id === JOB_ID) as HubJob;
/** Run `fn` with the clock at `at` (the callers below read Date.now themselves), and put the clock back. */
function at<T>(when: number, fn: () => T): T { const real = Date.now; Date.now = () => when; try { return fn(); } finally { Date.now = real; } }

await provesAsync({ claim, id: ID('the_saved_job_loads_without_throwing_and_is_what_it_was'), evidence: 'production-behavior', sourceRef: 'hub.ensureJobsLoaded ← hubJobStore.loadStoredJobs (normalisation)' }, async () => {
  assert.equal(loadError, null, `loading the saved job threw: ${loadError}`);
  const j = loaded(); assert.ok(j, 'the job is in the loaded list');
  assert.equal(j.name, 'Integrate gemini-4-neon'); assert.equal(j.status, 'stopped'); assert.equal(isCiLaneJob(j), true, 'it is on the CI lane');
  assert.equal(j.totalUsd, 1.4);
  assert.equal(j.tasks.filter(t => !t.repairOfTaskId).length, 5, 'five planned tasks'); assert.equal(j.tasks.filter(t => !t.repairOfTaskId && t.status === 'done').length, 4, 'four done');
  const w = j.tasks.find(t => t.id === 'T2')!; assert.deepEqual([w.status, w.verification], ['review', 'failed'], 'the writer\'s task is in review with failed checks');
  const r = (n: number) => j.tasks.find(t => t.id === `T2-r${n}`)!;
  assert.deepEqual([r(1).status, r(1).spendUsd, !!r(1).finishedAt], ['done', 0.24, true]);
  assert.deepEqual([r(2).status, r(2).note, r(2).spendUsd, !!r(2).finishedAt], ['blocked', 'Repair ceiling reached (2/2)', 0.21, true]);
  assert.deepEqual([r(3).status, r(3).startedAt, r(3).attempts], ['todo', undefined, undefined], 'repair 3/3 never started');
  assert.equal(j.settings.maxRepairs, 3);
  assert.notEqual(j.approvedPlanFingerprint, undefined); assert.equal(j.build!.grant!.branch, 'locai/job-job_mx6nj1lw_072l'); assert.equal(j.build!.grant!.expiresAt, EXPIRES);
  assert.equal(j.build!.receipts.length, 3); assert.ok(j.build!.receipts.every(x => x.publication === 'pushed' && x.ci?.state === 'red' && x.ci.checks?.length === 14));
  assert.ok(j.build!.receipts.every(x => x.ci!.checks![0].detail?.error1?.includes('TS6133') && x.ci!.checks!.filter(c => c.result === 'not run').length === 13), 'each receipt keeps the TS6133 line and the 13 checks that did not run');
});

await provesAsync({ claim, id: ID('publishing_ended_is_true_only_for_a_job_that_pushed_after_its_grant_ended'), evidence: 'production-behavior', sourceRef: 'hubCiLane.publishingEnded' }, async () => {
  const j = loaded();
  assert.match(publishingEnded(j, AFTER) ?? '', ENDED, 'a pushed job, grant ended');
  assert.equal(publishingEnded(j, BEFORE), null, 'the grant is live');
  assert.equal(publishingEnded(j, EXPIRES - 1), null, 'one millisecond before it ends'); assert.ok(publishingEnded(j, EXPIRES), 'at the instant it ends');
  const never = { ...j, build: { ...j.build!, receipts: [] } };
  assert.equal(publishingEnded(never, AFTER), null, 'a job that never pushed has not lost anything: a new grant can still be given');
  const draftOnly = { ...j, build: { ...j.build!, receipts: j.build!.receipts.map(r => ({ ...r, publication: 'none' })) } };
  assert.equal(publishingEnded(draftOnly, AFTER), null, 'receipts that were not pushed do not count');
  assert.equal(publishingEnded({ ...j, build: { ...j.build!, grant: undefined } }, AFTER), null, 'no grant on record: nothing ended');
  assert.equal(publishingEnded({ ...j, build: undefined }, AFTER), null, 'a job with no build record');
});

await provesAsync({ claim, id: ID('after_the_grant_ended_the_decision_says_repair_3_cannot_run_and_offers_nothing'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision (publishingEnded)' }, async () => {
  const d = at(AFTER, () => verificationDecision(loaded()))!;
  assert.equal(d.taskId, 'T2'); assert.equal(d.queued, 1); assert.equal(d.repairs, 2, 'repair 3 is queued, not used');
  assert.equal(d.repair.enabled, false);
  assert.match(d.repair.reason!, /^Repair 3 of 3 is queued and cannot run\. /, `it says repair 3 is queued and cannot run: ${d.repair.reason}`);
  assert.ok(d.repair.reason!.includes('Its publishing grant ended'), `and why: ${d.repair.reason}`);
  assert.match(d.repair.reason!.replace(/^Repair 3 of 3 is queued and cannot run\. /, ''), ENDED, 'the ended sentence in full, the branch named');
  assert.equal(d.allowMore, undefined, 'no "allow one more repair": it would be paid for and refused');
  assert.doesNotMatch(d.repair.reason!, /has not run yet/, 'it is not "will run when the job continues"');
  /* with no repair queued the decision still says the grant ended and must be renewed, and offers no way to pay for one */
  const noQueue = loaded(), without = { ...noQueue, tasks: noQueue.tasks.filter(t => t.id !== 'T2-r3') };
  const e = at(AFTER, () => verificationDecision(without))!;
  assert.equal(e.repair.enabled, false); assert.match(e.repair.reason!, ENDED, 'only the ended sentence when nothing is queued'); assert.equal(e.allowMore, undefined, 'at 2 of 3 under the limit, still nothing offered');
});

await provesAsync({ claim, id: ID('before_the_grant_ends_the_same_job_says_the_repair_is_queued_and_has_not_run_yet'), evidence: 'production-behavior', sourceRef: 'hubNextStep.verificationDecision' }, async () => {
  const d = at(BEFORE, () => verificationDecision(loaded()))!;
  assert.equal(d.queued, 1); assert.equal(d.repair.enabled, false);
  assert.equal(d.repair.reason, 'Repair 3 of 3 is queued and has not run yet; it runs when the job continues.');
  assert.doesNotMatch(d.repair.reason!, /publishing grant ended|cannot run/, 'while the grant is live nothing says it cannot run');
  assert.equal(d.allowMore, undefined);
  assert.equal(d.repair.estimate.endsWith('(earlier repairs)'), true, `the estimate is from the two earlier repairs ($0.24 and $0.21), not the whole task: ${d.repair.estimate}`);
  assert.equal(at(BEFORE, () => decisionTask(loaded(), true)), undefined, 'and while the job runs, a queued repair is the Hub\'s, not the owner\'s');
});

await provesAsync({ claim, id: ID('the_blocked_repair_2_of_2_is_a_stop_with_no_more_repairs_once_the_grant_ended'), evidence: 'production-behavior', sourceRef: 'hubStops.stopOf (Repair ceiling reached, publishingEnded)' }, async () => {
  const j = loaded(), blocked = j.tasks.find(t => t.id === 'T2-r2')!;
  const after = at(AFTER, () => stopOf(j, blocked))!;
  assert.deepEqual(after.choices.map(c => c.id), ['renew-grant', 'stop-job'], 'renew the grant or stop: no more repairs');
  assert.ok(after.text.includes('Repair 3 is queued and cannot run.'), after.text); assert.ok(after.text.includes('Its publishing grant ended'), after.text);
  const before = at(BEFORE, () => stopOf(j, blocked))!;
  assert.deepEqual(before.choices.map(c => c.id), ['stop-job'], 'with repair 3 queued there is no second one to allow, even with a live grant');
  assert.match(before.text, /Repair 3 is queued and has not run yet; it runs when the job continues\./);
  assert.ok(!before.text.includes('publishing grant ended'));
  const without = { ...j, tasks: j.tasks.filter(t => t.id !== 'T2-r3') };
  assert.deepEqual(at(BEFORE, () => stopOf(without, blocked))!.choices.map(c => c.id), ['more-repairs', 'stop-job'], 'control: with a live grant and nothing queued the stop does offer one more repair');
  assert.deepEqual(at(AFTER, () => stopOf(without, blocked))!.choices.map(c => c.id), ['renew-grant', 'stop-job'], 'and after the grant ended the first choice is to renew it, not another repair');
});

await provesAsync({ claim, id: ID('commands_refuse_with_the_ended_sentence_and_continue_says_why'), evidence: 'production-behavior', sourceRef: 'hubCommands.repairAgain / allowOneMoreRepair, hub.continueProblem' }, async () => {
  const commands = hubCommands({} as never);
  const again = at(AFTER, () => commands.repairAgain(JOB_ID, 'T2'));
  assert.equal(again.ok, false); assert.ok(again.reason?.includes('Its publishing grant ended'), `Repair again is refused with the sentence: ${again.reason}`);
  const more = at(AFTER, () => commands.allowOneMoreRepair(JOB_ID, 'T2'));
  assert.equal(more.ok, false, 'Allow one more repair is not available'); assert.match(more.reason ?? '', /Nothing is waiting at the repair limit\./);
  assert.equal(getJobs().find(j => j.id === JOB_ID)!.tasks.length, SAVED.tasks.length, 'nothing was queued: no task was added');
  assert.equal(at(AFTER, () => canContinueJob(JOB_ID)), false, 'the job cannot continue');
  /* continueProblem puts the ended grant before the approval drift: approving the job again would not let it push */
  assert.match(at(AFTER, () => continueProblem(JOB_ID)) ?? '', ENDED, 'after the grant ended continueProblem must be the ended sentence even though this saved job\'s approval no longer matches; if the approval-drift check came first it would name the approval, and approving again would not let the job push');
  assert.match(at(BEFORE, () => continueProblem(JOB_ID)) ?? '', /^The plan or its settings changed after approval/, 'while the grant is live the ended sentence does not apply, so continueProblem must name the approval drift of this saved job; if it did not, the drift check would be unreachable');
  assert.doesNotMatch(at(BEFORE, () => continueProblem(JOB_ID)) ?? '', ENDED, 'the ended sentence must not appear while the grant is live, or a job that can still push would be told it cannot');
  setJobs(prev => prev.map(j => j.id === JOB_ID ? { ...j, approvedPlanFingerprint: undefined } : j));
  const cleared = at(BEFORE, () => continueProblem(JOB_ID));
  assert.ok(cleared === null || !ENDED.test(cleared), `with the approval cleared and the grant live continueProblem must be null or not the ended sentence, or a live grant would be reported as ended: ${cleared}`);
});

await provesAsync({ claim, id: ID('the_blocked_popover_still_carries_cis_words_for_the_old_job'), evidence: 'production-behavior', sourceRef: 'hubJobActions.classifyBlocker (ciSaid) on the saved job' }, async () => {
  const j = loaded(), info = classifyBlocker(j.tasks.find(t => t.id === 'T2-r2')!, j);
  assert.equal(info.blockerClass, 'verification');
  assert.ok(info.ciSaid?.includes("src/data/exactModelContracts.ts(1,1): error TS6133: 'GEMINI_NEON' is declared but its value is never read."), `the saved job's popover says what CI said: ${info.ciSaid}`);
  assert.match(info.ciSaid!, /Did not run, because ci-typecheck failed first: kit-self-check, ci-build/);
  setJobs([]);
});

finishEvidenceSuite('v6885-gate-r-old-job');
