// v6.8.8.6 session 3, Gate T — the rules behind Today's rows (standing/today.ts), the beat's `ahead`, and "Check now" before the
// standing layer runs. Pure, from fixture data: each assertion is one rule of the locked mock-up (docs/reference/tia-design/today.dc.html).
// Every time is an offset from a fixed NOW; nothing reads today's date. $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { needsYou, needCounts, needHint, workingJobs, tiaLoops, doingCounts, nextUp, mailSince, mailWords, sinceSummary, dayLine, closedThisWeek, outcomeCountWord, spokenWhy, clockWord, SAID_PREFIX, WEEK_MS, OUTCOME_ORDER } from '../../src/utils/tai/standing/today';
import { runBeat, type BeatReads, type BeatActs } from '../../src/utils/tai/standing/beat';
import { checkNow, canCheckNow } from '../../src/utils/tai/standing/live';
import { onToday } from '../../src/components/TaiJobs';
import { DUE_MARKS_MAX } from '../../src/utils/tai/standing/dueClock';
import type { BoardNote, OpenLoop } from '../../src/utils/tai/standing/client';
import type { Suggestion } from '../../src/utils/tai/standing/board';
import type { Job } from '../../src/utils/tai/jobs/queue';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
const loop = (o: Partial<OpenLoop> & { id: string; what: string }): OpenLoop => ({ owner: 'ty', due: null, from: 'noticed', ref: null, state: 'open', createdAt: NOW - DAY, ...o });
const job = (o: Partial<Job> & { id: string }): Job => ({ kind: 'k', title: o.id, state: 'running', progress: '', result: null, origin: 'conversation', heavy: false, createdAt: NOW - HOUR, startedAt: NOW - HOUR, endedAt: null, sessionId: null, turnId: null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: false, restricted: false, ...o });
const rerun = (id: string): Suggestion => ({ id: `rerun-job:${id}`, kind: 'rerun-job', text: `Run “${id}” again? A restart interrupted it.`, action: { kind: 'rerun-job', jobId: id } });
const quit: Suggestion = { id: 'quit-app:Photoshopper', kind: 'quit-app', text: 'Quit Photoshopper to free some memory? (4.0 GB)', action: { kind: 'quit-app', app: 'Photoshopper' } };
const idea = (id: string, createdAt = NOW): Finding => ({ id, subject: 'cleanup', kind: 'issue-addressed', code: 'addressed', title: `Idea ${id}`, summary: `About ${id}.`, createdAt, state: 'open', evidence: [{ kind: 'issue', ref: '1' }], actions: ['dismiss'] });
const note = (o: Partial<BoardNote> & { id: string; at: number; text: string }): BoardNote => ({ kind: 'notice', ...o } as BoardNote);
const none = { suggestions: [] as Suggestion[], proposals: [] as Finding[], jobs: [] as Job[], now: NOW };

/* ── needsYou: one list, each item once ── */
proves({ ...C, id: 'v6886.s3t.rules_needs_you_orders_yours_oldest_first_then_suggestions_then_ideas', sourceRef: 'standing/today.needsYou' }, () => {
  const out = needsYou({ ...none, loops: [loop({ id: 'noticed:new', what: 'New one', createdAt: NOW - HOUR }), loop({ id: 'noticed:old', what: 'Old one', createdAt: NOW - 2 * DAY }), loop({ id: 'minutes:1', what: 'Hers', owner: 'tai' }), loop({ id: 'noticed:shut', what: 'Closed', state: 'closed', outcome: 'done', closedAt: NOW - MIN })],
    suggestions: [quit], proposals: [idea('a'), idea('b')] });
  assert.deepEqual(out.map(n => [n.kind, n.id]), [['yours', 'loop:noticed:new'], ['yours', 'loop:noticed:old'], ['suggestion', 'sugg:quit-app:Photoshopper'], ['idea', 'idea:a'], ['idea', 'idea:b']],
    'Yours in the order the loops come (the beat keeps them oldest first), then suggestions, then ideas; TIA’s own and closed loops are never in it');
  assert.deepEqual(needCounts(out), { all: 5, decision: 0, yours: 2, suggestion: 1, idea: 2 });
  assert.equal(needHint(out), '0 decisions · 2 yours · 1 suggestion · 2 ideas'); assert.equal(needHint(out.slice(0, 1)), '0 decisions · 1 yours · 0 suggestions · 0 ideas'); assert.equal(needHint([]), 'Nothing waits on you');
});

proves({ ...C, id: 'v6886.s3t.rules_the_ask_rides_on_a_loop_three_days_old_and_only_on_its_row', sourceRef: 'standing/today.needsYou (stillOnYourList)' }, () => {
  const out = needsYou({ ...none, loops: [loop({ id: 'noticed:bank', what: 'Call the bank', createdAt: NOW - 3 * DAY }), loop({ id: 'noticed:fresh', what: 'Send it', createdAt: NOW - 3 * DAY + MIN })] });
  assert.match(out[0]!.from, /Still on your list after three days\. Done with it\?$/); assert.doesNotMatch(out[1]!.from, /Done with it/);
  assert.doesNotMatch(out.map(n => n.from).join(' '), /\.\./, 'no doubled full stop');
  assert.match(out[0]!.from, /^Noticed in what you said, \w+, \w+ \d+/, 'where it came from, and the day');
});

proves({ ...C, id: 'v6886.s3t.rules_one_item_never_twice', sourceRef: 'standing/today.needsYou, workingJobs, tiaLoops' }, () => {
  const w = job({ id: 'j1', title: 'Look up tides', state: 'waiting-on-you', startedAt: null });
  const l = loop({ id: 'job:j1', what: 'Look up tides', from: 'unfinished-job', ref: 'j1' });
  // A restart-interrupted job of hers: its loop, its rerun suggestion and its job are one row, the loop's, with the suggestion on it.
  const out = needsYou({ ...none, loops: [l], suggestions: [rerun('j1'), quit], jobs: [w] });
  assert.deepEqual(out.map(n => n.id), ['loop:job:j1', 'sugg:quit-app:Photoshopper'], 'the rerun suggestion is not a row of its own');
  assert.equal(out[0]!.suggestion!.id, 'rerun-job:j1');
  assert.deepEqual(workingJobs([w, job({ id: 'j2' })], onToday, out).map(j => j.id), ['j2'], 'and the job is not on the board of what she is working on');
  assert.deepEqual(workingJobs([w], onToday, []).map(j => j.id), ['j1'], 'a waiting job with no loop of Ty’s stays on the board');
  // Without its job on the board (page opened on another window), the loop and the suggestion still make one row.
  assert.equal(needsYou({ ...none, loops: [l], suggestions: [rerun('j1')] }).length, 1);
  // A Hub job waiting on Ty: a job row only.
  const hub = job({ id: 'h1', state: 'waiting-on-you', hub: { jobId: 'H' } });
  assert.deepEqual(needsYou({ ...none, loops: [loop({ id: 'job:h1', what: 'Hub job', from: 'job', ref: 'h1' })], jobs: [hub] }), [], 'not a Needs you row');
  assert.deepEqual(workingJobs([hub], onToday, []).map(j => j.id), ['h1'], 'it is a job row');
  // A job of hers that is on the board: her loop is not a row of its own.
  const run = job({ id: 'r1' });
  assert.deepEqual(tiaLoops([loop({ id: 'job:r1', what: 'x', owner: 'tai', from: 'job' }), loop({ id: 'minutes:1', what: 'y', owner: 'tai', from: 'minutes' }), loop({ id: 'minutes:2', what: 'z', owner: 'tai', from: 'minutes', state: 'closed', outcome: 'done', closedAt: NOW })], [run]).map(x => x.id), ['minutes:1'], 'only an open loop of hers that no job on the board stands for');
  // An older page's "Done with it?" suggestion for a loop that is shown: not a second row; for one that is not shown, still offered.
  const legacy: Suggestion = { id: 'loop-done:noticed:a', kind: 'loop-done', text: 'Still on your list: Call the bank. Done with it?', action: { kind: 'loop-done', loopId: 'noticed:a' } };
  assert.deepEqual(needsYou({ ...none, loops: [loop({ id: 'noticed:a', what: 'Call the bank' })], suggestions: [legacy] }).map(n => n.kind), ['yours']);
  assert.deepEqual(needsYou({ ...none, loops: [], suggestions: [legacy] }).map(n => n.kind), ['suggestion'], 'with no row for the loop it is offered as it was');
  // The same suggestion or idea twice is one row.
  assert.equal(needsYou({ ...none, loops: [], suggestions: [quit, quit], proposals: [idea('a'), idea('a')] }).length, 2);
  // Doing: running and queued plus her loops; waiting on Ty apart.
  assert.deepEqual(doingCounts([job({ id: 'a' }), job({ id: 'b', state: 'queued' }), job({ id: 'c', state: 'waiting-on-you' })], [loop({ id: 'minutes:1', what: 'y', owner: 'tai' })]), { total: 4, running: 3, waiting: 1 });
  assert.deepEqual(doingCounts([], []), { total: 0, running: 0, waiting: 0 });
});

/* ── Next up, Mail, Since ── */
proves({ ...C, id: 'v6886.s3t.rules_next_up_is_the_next_timed_item_with_her_ten_minute_mark', sourceRef: 'standing/today.nextUp' }, () => {
  const a = (title: string, mins: number) => ({ source: 'calendar' as const, title, at: NOW + mins * MIN, tellAt: NOW + (mins - 10) * MIN });
  assert.equal(nextUp(undefined, NOW), null); assert.equal(nextUp([], NOW), null);
  const n = nextUp([a('Later', 120), a('Dentist', 45), a('Gone', -5)], NOW)!;
  assert.equal(n.item.title, 'Dentist', 'the earliest one still ahead, whatever the order given'); assert.equal(n.line, `She’ll tell you at ${clockWord(NOW + 35 * MIN)}`);
  assert.equal(nextUp([a('Soon', 6)], NOW)!.line, 'Due within ten minutes', 'her mark has passed');
  assert.equal(nextUp([{ ...a('Pay rent', 30), source: 'reminders' }], NOW)!.item.source, 'reminders');
  assert.match(clockWord(NOW), /^\d{1,2}:\d{2} (am|pm)$/);
});

proves({ ...C, id: 'v6886.s3t.rules_mail_is_a_count_and_says_at_least_when_it_was', sourceRef: 'standing/today.mailSince, mailWords, sinceSummary' }, () => {
  const since = NOW - 3 * HOUR;
  const notes = [note({ id: 'm1', at: NOW - 2 * HOUR, kind: 'mail', text: '3 new emails since 9:00 am.' }), note({ id: 'm2', at: NOW - HOUR, kind: 'mail', text: 'At least 12 new emails since 10:00 am.' }), note({ id: 'm0', at: since - HOUR, kind: 'mail', text: '99 new emails since 6:00 am.' }),
    note({ id: 'm3', at: NOW - MIN, kind: 'mail', text: 'Mail could not be read.' }), note({ id: 'x', at: NOW - MIN, kind: 'notice', text: '5 new emails since noon.' })];
  assert.deepEqual(mailSince(notes, since), { count: 15, atLeast: true }, 'the notes since he looked add up; any "at least" makes the sum one; an older note, a Mail line that is not a count and a non-Mail note are not counted');
  assert.equal(mailWords({ count: 15, atLeast: true }), 'at least 15 new emails'); assert.equal(mailWords({ count: 1, atLeast: false }), '1 new email');
  assert.equal(mailSince([], since), null);
  const s = sinceSummary([loop({ id: 'job:f', what: 'f', owner: 'tai', from: 'job', state: 'closed', outcome: 'failed', closedAt: NOW - HOUR }), loop({ id: 'noticed:fact', what: 'fact', state: 'closed', outcome: 'not-owed', closedAt: NOW - HOUR, createdAt: NOW - HOUR }), loop({ id: 'noticed:new', what: 'new', createdAt: NOW - 30 * MIN })], notes, since);
  assert.deepEqual([s.changes, s.failed, s.hint], [4, 1, '1 failed · at least 15 new emails'], 'a loop that failed, a new loop, one board line that is not Mail, and the Mail count as one change; a fact closed as not-owed is not news');
  assert.equal(sinceSummary([], [], since).hint, 'Nothing new');
  assert.equal(sinceSummary([loop({ id: 'job:d', what: 'd', owner: 'tai', from: 'job', state: 'closed', outcome: 'done', closedAt: NOW - HOUR })], [], since).hint, 'Nothing failed');
});

/* ── Your day ── */
proves({ ...C, id: 'v6886.s3t.rules_your_day_is_one_time_line', sourceRef: 'standing/today.dayLine, spokenWhy' }, () => {
  const since = NOW - 3 * HOUR;
  assert.equal(spokenWhy({ why: `${SAID_PREFIX}due in 10 minutes` }), 'due in 10 minutes'); assert.equal(spokenWhy({ why: 'could not be spoken' }), null); assert.equal(spokenWhy({}), null);
  const ahead = [{ source: 'calendar' as const, title: 'Dentist', at: NOW + 45 * MIN, tellAt: NOW + 35 * MIN }, { source: 'reminders' as const, title: 'Pay rent', at: NOW + 5 * MIN, tellAt: NOW - 5 * MIN }, { source: 'calendar' as const, title: 'Over', at: NOW - MIN, tellAt: NOW - 11 * MIN }];
  const rows = dayLine({ since, now: NOW, ahead,
    loops: [loop({ id: 'job:a', what: 'A', owner: 'tai', from: 'job', state: 'closed', outcome: 'done', closedAt: NOW - 2 * HOUR, closedBy: 'ty' }), loop({ id: 'job:b', what: 'B', owner: 'tai', from: 'job', state: 'closed', outcome: 'failed', closedAt: NOW - HOUR }),
      loop({ id: 'job:c', what: 'C', owner: 'tai', from: 'job', state: 'closed', outcome: 'unknown', closedAt: NOW - 30 * MIN }), loop({ id: 'noticed:f', what: 'F', state: 'closed', outcome: 'not-owed', closedAt: NOW - HOUR }), loop({ id: 'job:old', what: 'Old', owner: 'tai', from: 'job', state: 'closed', outcome: 'done', closedAt: since - HOUR })],
    notes: [note({ id: 'm', at: NOW - 100 * MIN, kind: 'mail', text: '4 new emails since 9:00 am.' }), note({ id: 's', at: NOW - 80 * MIN, text: 'Dentist starts in 10 minutes.', why: `${SAID_PREFIX}due in 10 minutes` }), note({ id: 'q', at: NOW - 70 * MIN, text: 'Disk is full.', why: 'could not be spoken' }),
      note({ id: 'sl', at: NOW - 50 * MIN, kind: 'since', text: 'While you were away.' }), note({ id: 'sg', at: NOW - 40 * MIN, kind: 'suggestion', text: 'Quit it?' }), note({ id: 'o', at: since - MIN, text: 'Before.' })] });
  assert.deepEqual(rows.map(r => r.kind), ['looked', 'closed', 'mail', 'said', 'noted', 'closed', 'closed', 'now', 'reminder', 'mark', 'event'], 'you last looked; then in time order what closed and what she said; Now; then ahead in time (a reminder whose mark has passed has no mark row; a past event is gone; a "since" and a suggestion note are not on the line)');
  const by = (k: string) => rows.filter(r => r.kind === k);
  assert.deepEqual(by('closed').map(r => [r.text, r.badge, r.note ?? null]), [['Closed: A', 'Done', 'You closed it'], ['Closed: B', 'Failed', null], ['Closed: C', 'Ended, outcome not recorded', null]]);
  assert.deepEqual([by('closed')[1]!.badgeTone, by('closed')[2]!.badgeTone, by('closed')[0]!.badgeTone], ['bad', 'warn', 'neutral']);
  assert.deepEqual([by('mail')[0]!.text, by('mail')[0]!.note], ['4 new emails since 9:00 am', 'Counts only']);
  assert.deepEqual([by('said')[0]!.text, by('said')[0]!.note], ['TIA said: Dentist starts in 10 minutes.', 'Why she spoke: due in 10 minutes']);
  assert.deepEqual([by('noted')[0]!.text, by('noted')[0]!.note], ['Not said aloud: Disk is full.', 'Why: could not be spoken']);
  assert.deepEqual(by('mark').map(r => [r.text, r.at]), [['She’ll tell you about Dentist', NOW + 35 * MIN]]);
  assert.deepEqual(by('event').map(r => [r.text, r.badge]), [['Dentist', 'Calendar']]); assert.deepEqual(by('reminder').map(r => [r.text, r.badge, r.at]), [['Pay rent', 'Reminder', NOW + 5 * MIN]]);
  assert.deepEqual(rows.slice(0, 7).map(r => r.at), rows.slice(0, 7).map(r => r.at).slice().sort((a, b) => a - b), 'the past is in time order');
  assert.deepEqual(rows.filter(r => r.ahead).map(r => r.at), rows.filter(r => r.ahead).map(r => r.at).slice().sort((a, b) => a - b), 'and so is what is ahead');
  // No "looked" mark when he never opened Today: the line starts at the start of the day; before the first beat nothing is ahead.
  const first = dayLine({ since: null, now: NOW, ahead: undefined, loops: [], notes: [] });
  assert.deepEqual(first.map(r => r.kind), ['now']);
});

proves({ ...C, id: 'v6886.s3t.rules_closed_this_week_counts_and_lists_by_outcome_newest_first', sourceRef: 'standing/today.closedThisWeek, outcomeCountWord' }, () => {
  const l = (id: string, outcome: OpenLoop['outcome'], ago: number) => loop({ id, what: id, owner: 'tai', from: 'job', state: 'closed', outcome, closedAt: NOW - ago });
  const w = closedThisWeek([l('a', 'done', DAY), l('b', 'done', 2 * DAY), l('c', 'failed', 3 * DAY), l('d', undefined, 4 * DAY), l('e', 'not-owed', 6 * DAY), l('old', 'done', WEEK_MS), loop({ id: 'open', what: 'open' })], NOW);
  assert.deepEqual(w.list.map(x => x.id), ['a', 'b', 'c', 'd', 'e'], 'exactly seven days ago is not this week; an open loop is not closed');
  assert.deepEqual(w.counts, { done: 2, failed: 1, unknown: 1, 'not-owed': 1 }, 'a closed loop with no outcome counts as unknown');
  assert.deepEqual(OUTCOME_ORDER, ['done', 'failed', 'cancelled', 'unknown', 'not-owed']);
  assert.deepEqual(OUTCOME_ORDER.map(k => outcomeCountWord(k, 2)), ['2 done', '2 failed', '2 cancelled', '2 ended, outcome not recorded', '2 not something to do']);
});

/* ── the beat's `ahead` ── */
const iso = (t: number) => new Date(t).toISOString();
const event = (id: string, title: string, mins: number, allDay = false): CalendarEvent => ({ eventId: id, title, start: iso(NOW + mins * MIN), end: iso(NOW + (mins + 30) * MIN), allDay, calendar: 'Home', location: '' });
const beatWith = (o: { events?: CalendarEvent[] | null; reminders?: { count: number; items: Array<{ title: string; due?: string; allDay?: boolean }> } | null; noRemindersToday?: boolean }) => {
  const reads = { state: async () => ({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, loops: [], dismissals: {}, board: [] }), mac: async () => null, calendar: async () => (o.events === undefined ? [] : o.events),
    remindersDueToday: async () => null, ...(o.noRemindersToday ? {} : { remindersToday: async () => (o.reminders === undefined ? null : o.reminders) }), mailSince: async () => null, jobs: () => [], noticed: async () => [] } as unknown as BeatReads;
  const acts = { patch: async () => undefined, note: async () => undefined, speakUp: async () => undefined, schedule: async () => undefined } as unknown as BeatActs;
  return runBeat('timer', NOW - 15 * MIN, NOW, reads, acts, { announced: new Set<string>() });
};

await provesAsync({ ...C, id: 'v6886.s3t.rules_the_beat_lists_what_is_timed_ahead_with_her_ten_minute_mark', sourceRef: 'standing/beat.runBeat (ahead, aheadRead)' }, async () => {
  const s = await beatWith({ events: [event('e2', 'Gym', 90), event('e1', 'Dentist', 45), event('e0', 'Gone', -20), event('ed', 'Holiday', 300, true), event('e9', 'N'.repeat(200), 120)],
    reminders: { count: 3, items: [{ title: 'Pay rent', due: iso(NOW + 60 * MIN) }, { title: 'Someday', allDay: true, due: iso(NOW + 30 * MIN) }, { title: 'No time' }, { title: 'Past', due: iso(NOW - 5 * MIN) }] } });
  assert.deepEqual(s.ahead!.map(a => [a.source, a.title.slice(0, 8), a.at - NOW]), [['calendar', 'Dentist', 45 * MIN], ['reminders', 'Pay rent', 60 * MIN], ['calendar', 'Gym', 90 * MIN], ['calendar', 'NNNNNNNN', 120 * MIN]],
    'earliest first, timed only (no all-day event, no past event, no undated or all-day reminder)');
  assert.ok(s.ahead!.every(a => a.tellAt === a.at - 10 * MIN), 'each with her ten-minute mark');
  assert.equal(s.ahead!.find(a => a.title.startsWith('NNN'))!.title.length, 80, 'titles are bounded');
  assert.deepEqual(s.aheadRead, { calendar: true, reminders: true });
  const many = await beatWith({ events: Array.from({ length: 20 }, (_, i) => event(`e${i}`, `Event ${i}`, 30 + i)), reminders: null });
  assert.equal(many.ahead!.length, DUE_MARKS_MAX, 'at most twelve, the earliest');
  assert.deepEqual(many.aheadRead, { calendar: true, reminders: false }, 'a reminders read that did not answer is said, not read as "none"');
  const cal = await beatWith({ events: null, reminders: { count: 0, items: [] } });
  assert.deepEqual([cal.ahead, cal.aheadRead], [[], { calendar: false, reminders: true }], 'a calendar read that failed: nothing listed and it says it did not read');
  const legacy = await beatWith({ events: [], noRemindersToday: true });
  assert.deepEqual(legacy.aheadRead, { calendar: true, reminders: false }, 'reads with only a count never claim the reminders were read');
});

/* ── Check now before the standing layer is running ── */
await provesAsync({ ...C, id: 'v6886.s3t.rules_check_now_before_the_standing_layer_starts_checks_nothing', sourceRef: 'standing/live.checkNow, canCheckNow' }, async () => {
  assert.equal(canCheckNow(), false);
  assert.equal(await checkNow(), false, 'nothing was checked, and the page says so (TIA starts checking about half a minute after LocAI opens)');
});

finishEvidenceSuite('v6.8.8.6 session 3 Gate T — the rules behind Today');
