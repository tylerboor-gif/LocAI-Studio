// v6.8.8.6 session 2, Gate A (A1-A4) — the standing layer tells the truth about loops and Mail. Each test shows the OLD fault
// (the message states what used to happen) and the fix: a closed loop carries how it ended; a closed loop whose source still
// exists is neither reopened nor dropped; a failed state read patches nothing; two windows cannot reopen a closed loop; Ty's
// close wins; Mail counts per account since its own marker and says "At least" when it could not see everything.
// Real modules with scripted reads, fixed timestamps (nothing here reads today's date). $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { updateLoops, closeLoop, changedLoops, droppedLoops, mailCountOf, mailLine, sinceLooked, loopWhy, DONE_KEEP_MS, LOOP_OUTCOME_WORD, type JobRow } from '../../src/utils/tai/standing/board';
import { runBeat, type BeatReads } from '../../src/utils/tai/standing/beat';
import type { Job } from '../../src/utils/tai/jobs/queue';
import type { OpenLoop, StandingState } from '../../src/utils/tai/standing/client';
import type { MailList } from '../../src/utils/tai/senses/readers';
import { mergeLoops, sanitizeState } from '../../scripts/tai-standing/state.mjs';
import { createConsentLedger } from '../../scripts/tai-native/consent.mjs';
import { createSensesTwins } from '../../scripts/tai-native/fixture-senses.mjs';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const DAY = 86_400_000, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
const job = (p: Partial<Job>): Job => ({ id: 'j', kind: 'web-lookup', title: 'Look up train times', state: 'running', progress: '', result: null, origin: 'conversation', heavy: true, createdAt: NOW - 1000, startedAt: NOW - 1000, endedAt: null, sessionId: 's', turnId: 't', activityIds: [], ...p } as unknown as Job);
const loopsOf = (l: OpenLoop[]) => Object.fromEntries(l.map(x => [x.id, x]));
const openJobLoop = (id: string, over: Partial<OpenLoop> = {}): OpenLoop => ({ id: `job:${id}`, what: 'Look up train times', owner: 'tai', due: null, from: 'job', ref: id, state: 'open', createdAt: NOW - DAY, ...over });

proves({ ...C, id: 'v6886.s2a.a1_failed_and_cancelled_jobs_close_with_their_outcome', sourceRef: 'standing/board.updateLoops' }, () => {
  const prev = [openJobLoop('f'), openJobLoop('c'), openJobLoop('d')];
  const out = loopsOf(updateLoops(prev, NOW, { jobs: [job({ id: 'f', state: 'failed', endedAt: NOW - 500 }), job({ id: 'c', state: 'cancelled', endedAt: NOW - 400 }), job({ id: 'd', state: 'done', endedAt: NOW - 300 })], noticed: [] }));
  assert.equal(out['job:f']!.state, 'closed'); assert.equal(out['job:f']!.outcome, 'failed', 'old behaviour: every job that was no longer open closed as "done", a failed one too');
  assert.equal(out['job:c']!.outcome, 'cancelled', 'old behaviour: a cancelled job read as done');
  assert.equal(out['job:d']!.outcome, 'done');
  assert.deepEqual([out['job:f']!.closedAt, out['job:f']!.closedBy], [NOW - 500, 'tia'], 'closed when the job ended, by TIA');
});

proves({ ...C, id: 'v6886.s2a.a1_a_job_the_board_lost_is_unknown_only_once_history_was_read', sourceRef: 'standing/board.updateLoops (history)' }, () => {
  const prev = [openJobLoop('gone'), openJobLoop('elsewhere'), openJobLoop('failedelsewhere')];
  const hist: JobRow[] = [{ id: 'elsewhere', state: 'running' }, { id: 'failedelsewhere', state: 'failed', endedAt: NOW - 900 }];
  const out = loopsOf(updateLoops(prev, NOW, { jobs: [], noticed: [], history: hist }));
  assert.equal(out['job:gone']!.outcome, 'unknown', 'history read, no row at all: unknown (old behaviour: marked done)');
  assert.equal(out['job:elsewhere']!.state, 'open', 'a row still open in another window leaves the loop open (old behaviour: closed as done because this page\'s board lacked it)');
  assert.equal(out['job:failedelsewhere']!.outcome, 'failed', 'the row says how it ended');
  const none = loopsOf(updateLoops(prev, NOW, { jobs: [], noticed: [], history: null }));
  assert.ok(Object.values(none).every(l => l.state === 'open'), 'history not read (null): every loop stays open; old behaviour closed them as done at once');
  const omitted = loopsOf(updateLoops(prev, NOW, { jobs: [], noticed: [] }));
  assert.ok(Object.values(omitted).every(l => l.state === 'open'), 'history omitted behaves as not read');
});

proves({ ...C, id: 'v6886.s2a.a2_a_closed_noticed_loop_stays_closed_while_its_memory_exists', sourceRef: 'standing/board.updateLoops (DONE_KEEP_MS)' }, () => {
  assert.equal(DONE_KEEP_MS, 7 * DAY);
  const closed: OpenLoop = { id: 'noticed:m1', what: 'Send Sam the invoice', owner: 'ty', due: null, from: 'noticed', ref: 'm1', state: 'closed', outcome: 'done', createdAt: NOW - 20 * DAY, closedAt: NOW - 8 * DAY, closedBy: 'ty' };
  const memory = [{ id: 'm1', text: 'Send Sam the invoice', createdAt: NOW - 20 * DAY }];
  const kept = updateLoops([closed], NOW, { jobs: [], noticed: memory });
  assert.deepEqual(kept.map(l => [l.id, l.state]), [['noticed:m1', 'closed']], 'old behaviour: dropped after 7 days, then the still-existing memory re-added it OPEN');
  assert.equal(droppedLoops([closed], kept).length, 0, 'not dropped while its memory exists');
  const gone = updateLoops([closed], NOW, { jobs: [], noticed: [] });
  assert.equal(gone.length, 0, 'memory gone and closed more than 7 days ago: dropped');
  assert.deepEqual(droppedLoops([closed], gone), ['noticed:m1'], 'and named so the launcher forgets it too');
  assert.equal(updateLoops([{ ...closed, closedAt: NOW - 2 * DAY }], NOW, { jobs: [], noticed: [] }).length, 1, 'memory gone but closed 2 days ago: still kept');
});

proves({ ...C, id: 'v6886.s2a.a2_noticed_unreadable_adds_nothing_and_drops_nothing', sourceRef: 'standing/board.updateLoops (noticed null)' }, () => {
  const old: OpenLoop = { id: 'noticed:m1', what: 'Call the bank', owner: 'ty', due: null, from: 'noticed', ref: 'm1', state: 'closed', outcome: 'done', createdAt: NOW - 30 * DAY, closedAt: NOW - 20 * DAY, closedBy: 'ty' };
  const out = updateLoops([old], NOW, { jobs: [], noticed: null });
  assert.deepEqual(out.map(l => [l.id, l.state]), [['noticed:m1', 'closed']], 'a failed commitments read drops nothing (old behaviour: [] was read as "none exist")');
  assert.equal(updateLoops([], NOW, { jobs: [], noticed: null }).length, 0, 'and adds nothing');
});

proves({ ...C, id: 'v6886.s2a.a1_ty_closing_a_loop_is_done_by_ty', sourceRef: 'standing/board.closeLoop' }, () => {
  const [l] = closeLoop([openJobLoop('x', { owner: 'ty' })], 'job:x', NOW);
  assert.deepEqual([l!.state, l!.outcome, l!.closedBy, l!.closedAt], ['closed', 'done', 'ty', NOW], 'old behaviour: state "done" with no outcome and no closer');
});

const baseState = (loops: OpenLoop[]): StandingState => ({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, loops, dismissals: {}, board: [] });
const quietActs = (patches: Array<Record<string, unknown>>, notes: Array<{ kind: string; text: string }> = []) => ({ patch: async (p: Record<string, unknown>) => { patches.push(p); return undefined; }, note: async (n: { kind: string; text: string }) => { notes.push(n); }, speakUp: async () => undefined });
const beatReads = (o: Partial<BeatReads>): BeatReads => ({ state: async () => baseState([]), mac: async () => null, noticed: async () => [], jobs: () => [], calendar: async () => [], remindersDueToday: async () => 0, mailSince: async () => null, ...o });

await provesAsync({ ...C, id: 'v6886.s2a.a3_a_failed_state_read_patches_no_loops', sourceRef: 'standing/beat.runBeat' }, async () => {
  const patches: Array<Record<string, unknown>> = [];
  await runBeat('timer', NOW - 900_000, NOW, beatReads({ state: async () => { throw new Error('launcher unreachable'); }, jobs: () => [job({ id: 'k' })] }), quietActs(patches));
  assert.equal(patches.length, 1, 'the beat still patched (the marker), just without loops');
  for (const p of patches) { assert.ok(!('loops' in p), 'old behaviour: the loops were built from [] and patched, wiping the whole list'); assert.ok(!('dropLoops' in p), 'and nothing is dropped'); }
  // With the state read, the patch carries only what changed.
  const kept = [openJobLoop('a'), openJobLoop('b')], p2: Array<Record<string, unknown>> = [];
  await runBeat('timer', NOW - 900_000, NOW, beatReads({ state: async () => baseState(kept), jobs: () => [job({ id: 'a', state: 'failed', endedAt: NOW - 10 }), job({ id: 'b' })] }), quietActs(p2));
  const sent = p2[0]!.loops as OpenLoop[];
  assert.deepEqual(sent.map(l => [l.id, l.outcome]), [['job:a', 'failed']], 'only the changed loop is sent (old behaviour: the whole list)');
});

await provesAsync({ ...C, id: 'v6886.s2a.a3_the_beat_reads_the_job_history_and_says_failed_jobs', sourceRef: 'standing/beat.runBeat (jobHistory, since-last-time)' }, async () => {
  const patches: Array<Record<string, unknown>> = [], notes: Array<{ kind: string; text: string }> = [];
  const jobs = [job({ id: 'f', state: 'failed', endedAt: NOW - 100 }), job({ id: 'c', state: 'cancelled', endedAt: NOW - 100 }), job({ id: 'n', state: 'cancelled', endedAt: NOW - 100, why: 'never-mind' } as Partial<Job>)];
  const s = await runBeat('wake', NOW - 900_000, NOW, beatReads({ state: async () => baseState([openJobLoop('lost')]), jobs: () => jobs, jobHistory: async () => [] }), quietActs(patches, notes));
  assert.ok(s.since_.includes('1 job failed.'), 'a failed job is said as failed (old behaviour: folded into nothing or "finished")');
  assert.ok(s.since_.includes('1 job was cancelled.'), 'a cancelled job is said, but not one Ty cancelled himself with never-mind');
  const sent = patches[0]!.loops as OpenLoop[];
  assert.equal(sent.find(l => l.id === 'job:lost')!.outcome, 'unknown', 'the lost job closed unknown through the history read');
  const p2: Array<Record<string, unknown>> = [];
  await runBeat('wake', NOW - 900_000, NOW, beatReads({ state: async () => baseState([openJobLoop('lost')]), jobs: () => [], jobHistory: async () => { throw new Error('store down'); } }), quietActs(p2));
  assert.deepEqual(p2[0]!.loops, [], 'a failed history read closes nothing');
});

proves({ ...C, id: 'v6886.s2a.a3_two_windows_cannot_reopen_a_closed_loop', sourceRef: 'scripts/tai-standing/state.mergeLoops' }, () => {
  const open = openJobLoop('w'), closed = { ...open, state: 'closed' as const, outcome: 'failed' as const, closedAt: NOW, closedBy: 'tia' as const };
  const a = mergeLoops(mergeLoops([open], [closed]), [open]), b = mergeLoops(mergeLoops([open], [open]), [closed]);
  for (const out of [a, b]) { assert.equal(out.length, 1); assert.equal(out[0].state, 'closed', 'old behaviour: the patch swapped the list, so whichever window wrote last decided'); assert.equal(out[0].outcome, 'failed'); }
  // a patch that names one loop keeps the rest
  assert.deepEqual(mergeLoops([open, openJobLoop('z')], [closed]).map((l: OpenLoop) => l.id).sort(), ['job:w', 'job:z']);
});

proves({ ...C, id: 'v6886.s2a.a3_tys_close_wins_over_a_later_tia_close_or_open', sourceRef: 'scripts/tai-standing/state.mergeLoops' }, () => {
  const base = openJobLoop('t', { owner: 'ty' });
  const byTy = { ...base, state: 'closed' as const, outcome: 'done' as const, closedAt: NOW, closedBy: 'ty' as const };
  const byTia = { ...base, state: 'closed' as const, outcome: 'failed' as const, closedAt: NOW + 5, closedBy: 'tia' as const };
  assert.equal(mergeLoops([byTy], [byTia])[0].closedBy, 'ty', 'a later close by TIA does not replace Ty\'s');
  assert.equal(mergeLoops([byTy], [base])[0].state, 'closed', 'nor does a stale open copy');
  assert.equal(mergeLoops([byTia], [byTy])[0].closedBy, 'ty', 'Ty closing after TIA did takes over');
  const unknown = { ...byTia, outcome: 'unknown' as const };
  assert.equal(mergeLoops([unknown], [byTia])[0].outcome, 'failed', 'a recorded outcome replaces unknown');
  assert.equal(sanitizeState({ loops: [{ id: 'job:old', what: 'x', state: 'done', closedAt: 5 }] }, NOW).loops[0].outcome, 'unknown', 'a loop stored as "done" before this build reads as closed, outcome unknown');
});

const row = (id: string, o: Record<string, unknown> = {}) => ({ accountId: `acct:${id}`, kind: 'icloud', name: id, status: 'ok', ...o });
const msgs = (n: number, at: string) => Array.from({ length: n }, (_, i) => ({ ref: `a/${i}`, account: 'icloud', subject: 's', from: 'f', date: at, unread: true }));
const SINCE = '2026-12-05T10:00:00.000Z', NEWEST = '2026-12-05T14:30:00.000Z';
const mailList = (p: Partial<MailList>): MailList => ({ messages: [], mode: 'recent', unread: 0, matched: 0, accounts: [], ...p });

proves({ ...C, id: 'v6886.s2a.a4_twelve_in_range_counts_twelve_not_the_ten_returned', sourceRef: 'standing/board.mailCountOf' }, () => {
  const m = mailList({ messages: msgs(10, NEWEST), coverage: 'complete', accountResults: [row('a', { inRange: 12, returned: 10, newest: NEWEST })] });
  const r = mailCountOf(m, SINCE, {});
  assert.equal(r.count, 12, 'old behaviour: the count was the messages returned, capped at ten');
  assert.equal(r.atLeast, false); assert.equal(r.markers['acct:a'], NEWEST, 'the account\'s marker moves to its newest'); assert.equal(r.newest, NEWEST);
});

proves({ ...C, id: 'v6886.s2a.a4_a_failed_account_keeps_its_marker_and_makes_it_at_least', sourceRef: 'standing/board.mailCountOf' }, () => {
  const m = mailList({ messages: msgs(2, NEWEST), coverage: 'partial', failures: ['mail-error'], accountResults: [row('ok', { inRange: 2, newest: NEWEST }), row('bad', { status: 'mail-error', stage: 'fetch' })] });
  const old = { 'acct:ok': '2026-12-05T09:00:00.000Z', 'acct:bad': '2026-12-05T08:00:00.000Z' };
  const r = mailCountOf(m, SINCE, old);
  assert.equal(r.atLeast, true, 'old behaviour: a failed account was silently left out of an exact-looking count');
  assert.equal(r.markers['acct:bad'], old['acct:bad'], 'its marker is unchanged, so its mail is counted when it answers');
  assert.equal(r.markers['acct:ok'], NEWEST, 'the account that answered moves to its newest');
  assert.equal(r.count, 2);
  assert.equal(old['acct:ok'], '2026-12-05T09:00:00.000Z', 'the markers passed in are not changed in place');
});

proves({ ...C, id: 'v6886.s2a.a4_window_exhausted_and_older_reads_say_at_least', sourceRef: 'standing/board.mailCountOf / mailLine' }, () => {
  const w = mailCountOf(mailList({ messages: msgs(10, NEWEST), coverage: 'partial', accountResults: [row('a', { inRange: 10, windowExhausted: true, newest: NEWEST })] }), SINCE, {});
  assert.equal(w.atLeast, true, 'windowExhausted on a row: more than the read looked at');
  const older = mailCountOf(mailList({ messages: msgs(10, NEWEST), coverage: 'complete', accountResults: [row('a')] }), SINCE, {});
  assert.deepEqual([older.count, older.atLeast], [10, true], 'a read without inRange (older native app): the returned messages, "at least" when ten came back');
  const few = mailCountOf(mailList({ messages: msgs(3, NEWEST), coverage: 'complete' }), SINCE, {});
  assert.deepEqual([few.count, few.atLeast], [3, false], 'three returned on a complete read is exact');
  const partialOld = mailCountOf(mailList({ messages: msgs(3, NEWEST), coverage: 'partial' }), SINCE, {});
  assert.equal(partialOld.atLeast, true); assert.equal(partialOld.newest, null, 'an incomplete older read moves no marker');
  assert.equal(mailLine(12, true, '2:14 pm'), 'At least 12 new emails since 2:14 pm.');
  assert.equal(mailLine(1, false, '2:14 pm'), '1 new email since 2:14 pm.');
  assert.equal(mailLine(3, false, '9:05 am'), '3 new emails since 9:05 am.');
});

await provesAsync({ ...C, id: 'v6886.s2a.a4_the_beat_sends_markers_and_writes_the_at_least_note', sourceRef: 'standing/beat.runBeat (mailMarkers, mailLine)' }, async () => {
  const patches: Array<Record<string, unknown>> = [], notes: Array<{ kind: string; text: string }> = [], asked: Array<{ since: string; markers: unknown }> = [];
  const stored = { ...baseState([]), mailMarker: SINCE, mailMarkers: { 'acct:a': '2026-12-05T09:00:00.000Z' } };
  await runBeat('timer', NOW - 900_000, NOW, beatReads({ state: async () => stored, mailSince: async (since, markers) => { asked.push({ since, markers }); return { count: 11, atLeast: true, markers: { 'acct:a': NEWEST }, newest: NEWEST }; } }), quietActs(patches, notes));
  assert.deepEqual(asked[0], { since: SINCE, markers: { 'acct:a': '2026-12-05T09:00:00.000Z' } }, 'the beat hands the stored per-account markers to the read');
  assert.deepEqual(patches[0]!.mailMarkers, { 'acct:a': NEWEST }); assert.equal(patches[0]!.mailMarker, NEWEST);
  assert.match(notes.find(n => n.kind === 'mail')!.text, /^At least 11 new emails since \d{1,2}:\d{2}/, 'the board line says "At least"');
});

await provesAsync({ ...C, id: 'v6886.s2a.a4_fixture_twin_mail_list_counts_per_account_since_its_marker', sourceRef: 'scripts/tai-native/fixture-senses mail list (sinceByAccount, mail-window-<kind>) → board.mailCountOf' }, async () => {
  const ICLOUD = 'A1C10UD0-0000-4000-8000-000000000001', GOOGLE = 'G00G1E00-0000-4000-8000-000000000003';
  const ledger = createConsentLedger({ selfRoot: mkdtempSync(join(tmpdir(), 'locai-s2a-')), write: false }); ledger.arm('mail-read', { standing: true, accounts: [`acct:${ICLOUD}`, `acct:${GOOGLE}`] });
  type Twin = { mail: { invoke(c: { op: string; args: Record<string, unknown>; finish(v: unknown): void; fail(code: string, m: string, c: string): void }): void } };
  const list = (behave: string[], args: Record<string, unknown>) => new Promise<MailList>((resolve, reject) => {
    const twins = createSensesTwins({ behave: new Set(['mail-gmail', ...behave]), now: () => NOW }) as unknown as Twin;
    const a = ledger.authorize('mail', 'list', { mode: 'recent', limit: 10, ...args }, null, {}); if (!a.ok) return reject(new Error(String(a.error)));
    twins.mail.invoke({ op: 'list', args: a.args, finish: v => resolve(v as MailList), fail: (code, m) => reject(new Error(`${code}: ${m}`)) });
  });
  const H = 3600_000, iso = (t: number) => new Date(t).toISOString();
  // The twin's inboxes: iCloud 2 h and 26 h old, Google 5 h old. Markers: iCloud 30 h ago (2 messages), Google 3 h ago (none since).
  const markers = { [`acct:${ICLOUD}`]: iso(NOW - 30 * H), [`acct:${GOOGLE}`]: iso(NOW - 3 * H) };
  const sinceByAccount = Object.entries(markers).map(([k, v]) => `${k}@${v}`).join(',');
  const m = await list([], { since: iso(NOW - 30 * H), sinceByAccount });
  const r = mailCountOf(m, iso(NOW - 30 * H), markers);
  assert.equal(r.count, 2, 'the Google account is counted since ITS marker (nothing), iCloud since its own (two); one shared marker would have said three');
  assert.equal(r.atLeast, false); assert.equal(r.markers[`acct:${ICLOUD}`], iso(NOW - 2 * H), 'iCloud\'s marker moves to its newest');
  assert.equal(r.markers[`acct:${GOOGLE}`], markers[`acct:${GOOGLE}`], 'Google had nothing newer: its marker stays');
  const exhausted = mailCountOf(await list(['mail-window-icloud'], { since: iso(NOW - 30 * H), sinceByAccount }), iso(NOW - 30 * H), markers);
  assert.equal(exhausted.atLeast, true, 'the twin\'s mail-window-icloud (window ran out) makes it "at least"');
  const failed = mailCountOf(await list(['mail-fail-gmail'], { since: iso(NOW - 30 * H), sinceByAccount }), iso(NOW - 30 * H), markers);
  assert.equal(failed.atLeast, true); assert.equal(failed.markers[`acct:${GOOGLE}`], markers[`acct:${GOOGLE}`], 'the failed account keeps its marker');
});

proves({ ...C, id: 'v6886.s2a.a8_loop_why_and_since_looked_lines', sourceRef: 'standing/board.loopWhy / sinceLooked / LOOP_OUTCOME_WORD' }, () => {
  const failed: OpenLoop = { ...openJobLoop('f'), state: 'closed', outcome: 'failed', closedAt: NOW - 1000, closedBy: 'tia' };
  assert.match(loopWhy(failed), /You asked TIA for this in a conversation on .*Closed .* by TIA: failed\.$/);
  assert.match(loopWhy({ ...failed, outcome: 'unknown' }), /the job is gone and nobody recorded how it ended\.$/);
  assert.match(loopWhy({ ...failed, closedBy: 'ty', outcome: 'done' }), /by you: done\.$/);
  assert.equal(LOOP_OUTCOME_WORD.failed, 'Failed');
  const before: OpenLoop = { ...openJobLoop('b'), state: 'closed', outcome: 'done', closedAt: NOW - 5000, closedBy: 'tia' };
  const items = sinceLooked([failed, before], [], NOW - 2000);
  assert.deepEqual(items.map(i => [i.kind, i.id, i.outcome]), [['closed', 'closed:job:f', 'failed']], 'a loop closed after the time shows, one closed before does not');
});

finishEvidenceSuite('v6.8.8.6 session 2 Gate A — standing loops and Mail tell the truth');
