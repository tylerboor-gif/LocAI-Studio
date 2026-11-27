// v6.8.8.3 Gate 0 (G0.3) page side: the failure code of an Activity retry, the `activity-pending` row the probe step
// g0-activity-stuck reads (counts and codes, never a title, id or message), and the cut-off facts of a turn.
// Fixtures and the real modules only: no launcher, no model, $0. (The adapter's late-revision facts are proved in v6874-floor.ts.)
import '../support/setup';
import { strict as assert } from 'node:assert';
import { failureCode, pendingUnrecorded, pendingRecords, recoverPendingActivity, pendingActivityRow, pendingPageIdForTests, resetPendingActivityForTests, ACTIVITY_PENDING_SUITE, type PendingRecord } from '../../src/utils/tai/capabilities/pendingActivity';
import { noteTurnCutOff, turnClose, resetTurnTimingsForTests } from '../../src/utils/tai/telemetry/turnTimings';
import type { ActivityEntryInput } from '../../src/utils/tai/activity/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const entry = (id: string, title = 'Save to Apple Notes'): ActivityEntryInput => ({ id, capabilityId: 'minutes.notes-send', title, status: 'ran' }) as never;
const err = (o: Record<string, unknown>, msg = 'SECRET MESSAGE') => Object.assign(new Error(msg), o);

proves({ ...C, id: 'v6883.g0_3.failure_code_is_read_from_the_errors_structure_never_its_words', sourceRef: 'pendingActivity.failureCode' }, () => {
  assert.equal(failureCode(err({ code: 'http-500' })), 'http-500');
  assert.equal(failureCode(err({ code: 'SQLITE_BUSY' })), 'sqlite_busy', 'the activity client\'s code, lower-cased');
  assert.equal(failureCode(err({ name: 'AbortError' })), 'timeout');
  assert.equal(failureCode(err({ name: 'TimeoutError' })), 'timeout');
  assert.equal(failureCode(new TypeError('Failed to fetch')), 'network');
  assert.equal(failureCode(new Error('http-500 database is locked')), 'unknown', 'a message is never read');
  assert.equal(failureCode(err({ code: 'has spaces and is far too long to be a code at all, really' })), 'unknown');
  assert.equal(failureCode(err({ code: 42 })), 'unknown');
  assert.equal(failureCode(null), 'unknown'); assert.equal(failureCode('boom'), 'unknown'); assert.equal(failureCode(undefined), 'unknown');
});

await provesAsync({ ...C, id: 'v6883.g0_3.unrecorded_and_failed_recovery_store_the_last_code', sourceRef: 'pendingActivity.pendingUnrecorded (4th argument) + recoverPendingActivity' }, async () => {
  resetPendingActivityForTests();
  pendingUnrecorded(entry('act-a'), 'turn-1', 'database is locked', 'http-503');
  pendingUnrecorded(entry('act-b'), null, 'who knows');
  const [a, b] = pendingRecords();
  assert.equal(a!.lastCode, 'http-503'); assert.equal(a!.state, 'unrecorded'); assert.equal(a!.attempts, 3);
  assert.equal(b!.lastCode, 'unknown', 'no code given: unknown');
  // a retry that fails again: the new failure's code, one more attempt, still pending; nothing re-run
  const ids = await recoverPendingActivity(async () => { throw err({ code: 'http-502' }); });
  assert.deepEqual(ids, []);
  assert.deepEqual(pendingRecords().map(r => [r.activityId, r.lastCode, r.attempts]), [['act-a', 'http-502', 4], ['act-b', 'http-502', 4]]);
  await recoverPendingActivity(async (e) => { if (e.id === 'act-a') throw new TypeError('Failed to fetch'); return e as never; });
  assert.deepEqual(pendingRecords().map(r => [r.activityId, r.lastCode, r.attempts]), [['act-a', 'network', 5]], 'act-b is recorded and gone');
  const stale = { activityId: 'act-old', state: 'running', pageId: 'page-earlier', at: Date.now() - 60_000, turnId: null, title: 't', attempts: 0, lastError: null, entry: entry('act-old') } as PendingRecord;
  localStorage.setItem('locai:tai:activity-pending:v1', JSON.stringify([...pendingRecords(), stale]));
  await recoverPendingActivity(async () => { throw err({ name: 'AbortError' }); });
  assert.equal(pendingRecords().find(r => r.activityId === 'act-old')!.lastCode, 'timeout');
  resetPendingActivityForTests();
});

const rec = (activityId: string, o: Partial<PendingRecord>): PendingRecord => ({ activityId, state: 'running', pageId: pendingPageIdForTests(), at: 0, turnId: 'turn-secret', title: 'SECRET TITLE', entry: entry(activityId, 'SECRET TITLE'), attempts: 0, lastError: null, ...o });

proves({ ...C, id: 'v6883.g0_3.pending_row_counts_by_state_age_attempts_and_code', sourceRef: 'pendingActivity.pendingActivityRow (suite activity-pending)' }, () => {
  const now = 10_000_000, page = pendingPageIdForTests(), min = 60_000;
  const list = [
    rec('act-secret-1', { state: 'unrecorded', at: now - 10 * min, attempts: 3, lastError: 'SECRET MESSAGE', lastCode: 'http-500' }),
    rec('act-secret-2', { state: 'running', pageId: 'page-earlier', at: now - 60 * min }),
    rec('act-secret-3', { state: 'running', at: now - 1 * min }),
    rec('act-secret-4', { state: 'ended', pageId: 'page-earlier', at: now - 5 * min, attempts: 1, lastError: 'SECRET MESSAGE' }),
    rec('act-secret-5', { state: 'unrecorded', at: now - 30 * min, attempts: 4, lastError: 'SECRET MESSAGE', lastCode: 'timeout' }),
  ];
  const row = pendingActivityRow(list, page, now);
  assert.equal(row.pending, 5);
  assert.equal(row.shown, 4, 'what the ledger line counts: unrecorded, or from another page; not this page\'s own running record');
  assert.equal(row.unrecorded, 2); assert.equal(row.staleRunning, 1); assert.equal(row.staleEnded, 1); assert.equal(row.runningNow, 1);
  assert.equal(row.oldestMin, 60); assert.equal(row.newestMin, 1);
  assert.equal(row.attemptsMax, 4); assert.equal(row.attemptsTotal, 8); assert.equal(row.neverRetried, 2);
  assert.equal(row.codeHttp500, 1); assert.equal(row.codeTimeout, 1);
  assert.equal(row.codeNone, 2, 'no failure yet'); assert.equal(row.codeUncoded, 1, 'a failure recorded before codes existed');
  assert.equal(row.storageError, false);
  for (const [k, v] of Object.entries(row)) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/, k); assert.ok(typeof v === 'number' || typeof v === 'boolean', k); }
  assert.doesNotMatch(JSON.stringify(row), /SECRET|act-|turn-|Notes/, 'no title, id or message');
  assert.equal(ACTIVITY_PENDING_SUITE, 'activity-pending');
  const none = pendingActivityRow([], page, now);
  assert.equal(none.pending, 0); assert.equal(none.shown, 0); assert.equal(none.oldestMin, -1); assert.equal(none.newestMin, -1); assert.equal(none.attemptsMax, 0);
});

proves({ ...C, id: 'v6883.g0_3.cut_off_facts_the_first_cut_off_counts_and_are_numbers_and_flags', sourceRef: 'turnTimings.noteTurnCutOff(turnId, facts) / turnClose' }, () => {
  resetTurnTimingsForTests();
  noteTurnCutOff('u1');
  assert.equal(turnClose('u1')!.cutOff, true); assert.equal(turnClose('u1')!.cutOffFacts, undefined, 'a cut-off with no facts (an older caller) still counts');
  noteTurnCutOff('u1', { echo: 'trim', playing: true, replyStarted: true, replyChars: 120.4 });
  assert.deepEqual(turnClose('u1')!.cutOffFacts, { echo: 'trim', playing: true, replyStarted: true, replyChars: 120 });
  noteTurnCutOff('u1', { echo: 'drop', playing: false, replyStarted: false, replyChars: 0 });
  assert.deepEqual(turnClose('u1')!.cutOffFacts, { echo: 'trim', playing: true, replyStarted: true, replyChars: 120 }, 'the first cut-off\'s facts are kept');
  noteTurnCutOff('u2', { echo: 'none', playing: false, replyStarted: false, replyChars: -5 });
  assert.equal(turnClose('u2')!.cutOffFacts!.replyChars, 0, 'never negative');
  noteTurnCutOff('u3', { echo: 'none', playing: 'yes' as never, replyStarted: 1 as never, replyChars: NaN });
  assert.deepEqual(turnClose('u3')!.cutOffFacts, { echo: 'none', playing: false, replyStarted: false, replyChars: 0 }, 'flags are true only when true');
  assert.equal(turnClose('nobody'), null);
  resetTurnTimingsForTests();
});

finishEvidenceSuite('v6.8.8.3 Gate 0 (G0.3) page diagnostics: failure codes, the activity-pending row, cut-off facts');
