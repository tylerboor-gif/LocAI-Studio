// v6.8.8.6 session 2, Gate B (B1, B2) — ten-minute marks on time, and notifications that are real macOS notifications.
// Each test names the OLD fault in its message: the due-soon check ran only per beat (every 15 minutes), keyed by title and
// start, and a reminder was never offered; a notification was the browser's alone and ignored the speak-up setting and quiet
// hours. Real modules (dueClock, beat, live.speakUp, taiReadiness) with a scripted clock, scripted reads and a fake native
// transport. Every time here is relative to a fixed `NOW`; nothing reads today's date. $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { dueMarks, dueLine, dueNotice, dueKey, createDueClock, notifyId, DUE_MARK_MS, DUE_MARKS_MAX, NATIVE_BACKUP_MS, type DueMark, type DueClockDeps } from '../../src/utils/tai/standing/dueClock';
import { runBeat, type BeatReads, type BeatActs } from '../../src/utils/tai/standing/beat';
import { DUE_SOON_MIN } from '../../src/utils/tai/standing/speakUp';
import { speakUp, nativeNotify, nativeNotifyCancel, notificationsAllowed, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { checkTaiReadiness, type ReadinessDeps } from '../../src/utils/tai/taiReadiness';
import { COUNTERS } from '../../scripts/tai-standing/state.mjs';
import type { CalendarEvent } from '../../src/utils/tai/senses/calendar';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const MIN = 60_000, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
const iso = (t: number) => new Date(t).toISOString();

/* ── B1: dueMarks, dueLine, dueNotice, dueKey (pure) ─────────────────────────────────────────────────────────────── */
proves({ ...C, id: 'v6886.s2b.b1_marks_are_timed_items_ahead_whose_mark_has_not_passed_earliest_first', sourceRef: 'standing/dueClock.dueMarks' }, () => {
  const items = [
    { id: 'e-late', title: 'Standup', at: NOW + 60 * MIN },
    { id: 'e-soon', title: 'Dentist', at: NOW + 30 * MIN },
    { id: 'e-inside', title: 'Call', at: NOW + 5 * MIN },            // its mark (start - 10) is already behind us: the beat offers it at once
    { id: 'e-edge', title: 'Edge', at: NOW + 10 * MIN },             // mark is exactly now: not ahead
    { id: 'e-day', title: 'Holiday', at: NOW + 3 * 60 * MIN, allDay: true },
    { id: 'e-nan', title: 'Broken', at: NaN },
    { id: 'e-past', title: 'Over', at: NOW - 5 * MIN },
  ];
  const m = dueMarks('calendar', items, NOW);
  assert.deepEqual(m.map(x => x.title), ['Dentist', 'Standup'], 'only timed items whose ten-minute mark is still ahead, earliest first (old behaviour: nothing was scheduled, the 15-minute beat saw them whenever it ran)');
  assert.deepEqual(m.map(x => [x.at, x.dueAt]), [[NOW + 20 * MIN, NOW + 30 * MIN], [NOW + 50 * MIN, NOW + 60 * MIN]], 'the mark is ten minutes before the start');
  assert.equal(DUE_MARK_MS, 10 * MIN);
});

proves({ ...C, id: 'v6886.s2b.b1_at_most_twelve_marks_and_ids_are_per_event_and_per_reminder', sourceRef: 'standing/dueClock.dueMarks (DUE_MARKS_MAX, id, key)' }, () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ id: `e${i}`, title: `Event ${i}`, at: NOW + (30 + i) * MIN }));
  const m = dueMarks('calendar', many, NOW);
  assert.equal(m.length, DUE_MARKS_MAX); assert.equal(DUE_MARKS_MAX, 12);
  assert.deepEqual(m.map(x => x.title), many.slice(0, 12).map(x => x.title), 'the twelve earliest');
  assert.equal(new Set(m.map(x => x.id)).size, 12, 'one notification id per event');
  const cal = dueMarks('calendar', [{ id: 'abc 123/x', title: 'T', at: NOW + 30 * MIN }], NOW)[0]!;
  assert.match(cal.id, /^[A-Za-z0-9.:_-]+$/, 'ids are letters, digits, dot, colon, dash, underscore (NotifyModule\'s rule)');
  assert.ok(cal.id.startsWith('cal:'));
  assert.equal(cal.key, dueKey('calendar', { id: 'abc 123/x', title: 'T', at: NOW + 30 * MIN }), 'the key is the one the beat uses');
  // A moved event keeps its id (a replacement), a different event does not share it.
  const moved = dueMarks('calendar', [{ id: 'abc 123/x', title: 'T', at: NOW + 45 * MIN }], NOW)[0]!;
  assert.equal(moved.id, cal.id, 'a moved event keeps its id, so the notification is replaced, not doubled');
  assert.notEqual(moved.key, cal.key, 'but it is a new start, so it is offered again');
  const r1 = dueMarks('reminders', [{ title: 'Pay rent', at: NOW + 30 * MIN }], NOW)[0]!;
  assert.ok(r1.id.startsWith('rem:')); assert.equal(r1.key, `due:reminder:Pay rent:${NOW + 30 * MIN}`);
  assert.equal(notifyId('a b/c').length > 0, true);
  assert.ok(notifyId('x'.repeat(300)).length <= 110);
  assert.equal(dueMarks('calendar', [{ title: 'N'.repeat(200), at: NOW + 30 * MIN }], NOW)[0]!.title.length, 80, 'titles are bounded');
  assert.ok(dueMarks('calendar', [{ title: 'No id', at: NOW + 30 * MIN }], NOW)[0]!.key.includes('No id'), 'an event with no id falls back to its title');
});

proves({ ...C, id: 'v6886.s2b.b1_the_spoken_line_counts_minutes_and_the_notice_says_the_clock_time', sourceRef: 'standing/dueClock.dueLine, dueNotice' }, () => {
  const ev = { source: 'calendar' as const, title: 'Dentist', dueAt: NOW + 10 * MIN };
  assert.equal(dueLine(ev, NOW), 'Dentist starts in 10 minutes.');
  assert.equal(dueLine(ev, NOW + 9 * MIN), 'Dentist starts in 1 minute.');
  assert.equal(dueLine(ev, NOW + 9 * MIN + 55_000), 'Dentist starts in 1 minute.', 'never "0 minutes"');
  assert.equal(dueLine({ ...ev, source: 'reminders', title: 'Pay rent' }, NOW), 'Pay rent is due in 10 minutes.');
  const n = dueNotice(ev);
  assert.match(n, /^Dentist starts at \d{1,2}:\d{2}/, 'the native backup says the clock time, so a late banner is still true');
  assert.ok(!/minutes? left|in \d+ minute/.test(n), 'old behaviour risk: "in 10 minutes" on a banner shown late would be false');
  assert.match(dueNotice({ ...ev, source: 'reminders', title: 'Pay rent' }), /^Pay rent is due at \d{1,2}:\d{2}/);
});

/* ── B1: the clock (injected timers and native calls) ────────────────────────────────────────────────────────────── */
function world(o: { allowed?: (at: number) => boolean; showOk?: boolean } = {}) {
  let now = NOW, nextHandle = 1;
  const timers = new Map<number, { f: () => void; at: number }>();
  const log: string[] = [], offered: DueMark[] = [], shown: Array<{ id: string; body: string; at: string }> = [], cancelled: string[] = [];
  const deps: DueClockDeps = {
    now: () => now,
    setTimer: (f, ms) => { const h = nextHandle++; timers.set(h, { f, at: now + ms }); return h; },
    clearTimer: h => { timers.delete(h as number); },
    offer: async m => { offered.push(m); },
    nativeAllowed: async at => (o.allowed ? o.allowed(at) : true),
    showNative: async (id, body, atIso) => { shown.push({ id, body, at: atIso }); log.push(`show:${id}`); return o.showOk ?? true; },
    cancelNative: async id => { cancelled.push(id); log.push(`cancel:${id}`); },
  };
  const clock = createDueClock(deps);
  const advance = async (to: number) => { now = to; for (const [h, t] of [...timers]) if (t.at <= to) { timers.delete(h); t.f(); } await Promise.resolve(); await Promise.resolve(); };
  return { clock, timers, offered, shown, cancelled, log, advance, setNow: (t: number) => { now = t; } };
}
const cal = (id: string, minsAhead: number, title = id) => dueMarks('calendar', [{ id, title, at: NOW + minsAhead * MIN }], NOW)[0]!;

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_new_mark_gets_a_page_timer_at_the_mark_and_a_native_backup_a_minute_later', sourceRef: 'standing/dueClock.createDueClock.sync' }, async () => {
  const w = world();
  const m = cal('e1', 30);
  await w.clock.sync('calendar', [m]);
  assert.equal(w.timers.size, 1); assert.equal([...w.timers.values()][0]!.at, m.at, 'the page timer is set for the mark itself');
  assert.equal(w.shown.length, 1);
  assert.equal(w.shown[0]!.at, iso(m.at + NATIVE_BACKUP_MS), 'the native backup is scheduled one minute after the mark (the page handles the mark first when awake)');
  assert.equal(w.shown[0]!.id, m.id); assert.match(w.shown[0]!.body, /^e1 starts at /);
  assert.deepEqual(w.clock.pending().map(x => x.id), [m.id]);
  await w.clock.sync('calendar', [m]);
  assert.equal(w.shown.length, 1, 'the same mark again changes nothing (no second timer or banner)'); assert.equal(w.timers.size, 1);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_no_native_backup_when_not_allowed_but_the_page_timer_still_runs', sourceRef: 'standing/dueClock.createDueClock (nativeAllowed)' }, async () => {
  const seen: number[] = [];
  const w = world({ allowed: at => { seen.push(at); return false; } });
  const m = cal('e1', 30);
  await w.clock.sync('calendar', [m]);
  assert.equal(w.shown.length, 0, 'speak-up Off or quiet hours at the backup time: no native banner (old behaviour: a notification ignored both)');
  assert.deepEqual(seen, [m.at + NATIVE_BACKUP_MS], 'asked about the time the banner would show, not now');
  assert.equal(w.timers.size, 1, 'the page timer is still set (speakUp decides at the mark)');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_moved_mark_replaces_the_old_one_under_the_same_id', sourceRef: 'standing/dueClock.createDueClock.sync (moved)' }, async () => {
  const w = world();
  const first = cal('e1', 30), moved = cal('e1', 50);
  await w.clock.sync('calendar', [first]);
  const t1 = [...w.timers.keys()][0]!;
  await w.clock.sync('calendar', [moved]);
  assert.ok(!w.timers.has(t1), 'the old timer is cleared');
  assert.equal(w.timers.size, 1); assert.equal([...w.timers.values()][0]!.at, moved.at, 'the new timer is at the new mark');
  assert.equal(w.shown.length, 2); assert.equal(w.shown[1]!.id, first.id, 'shown again under the same id, which replaces the earlier banner');
  assert.equal(w.shown[1]!.at, iso(moved.at + NATIVE_BACKUP_MS));
  assert.deepEqual(w.cancelled, [], 'no separate cancel is needed for a replacement');
  assert.deepEqual(w.clock.pending().map(x => x.dueAt), [moved.dueAt]);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_mark_gone_from_a_read_that_answered_is_cancelled_natively', sourceRef: 'standing/dueClock.createDueClock.sync (removed)' }, async () => {
  const w = world();
  const a = cal('a', 30), b = cal('b', 40);
  await w.clock.sync('calendar', [a, b]);
  await w.clock.sync('calendar', [b]);
  assert.deepEqual(w.cancelled, [a.id], 'a deleted event\'s native backup is withdrawn (old behaviour: nothing was ever scheduled to withdraw, and a stale banner would be a lie)');
  assert.equal(w.timers.size, 1);
  assert.deepEqual(w.clock.pending().map(x => x.id), [b.id]);
  await w.clock.sync('calendar', []);
  assert.deepEqual(w.cancelled, [a.id, b.id]); assert.equal(w.timers.size, 0);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_sources_do_not_touch_each_other', sourceRef: 'standing/dueClock.createDueClock.sync (per source)' }, async () => {
  const w = world();
  const e = cal('e1', 30), r = dueMarks('reminders', [{ title: 'Pay rent', at: NOW + 40 * MIN }], NOW)[0]!;
  await w.clock.sync('calendar', [e]); await w.clock.sync('reminders', [r]);
  await w.clock.sync('calendar', []);
  assert.deepEqual(w.clock.pending().map(x => x.id), [r.id], 'an emptied calendar read leaves the reminders\' marks alone');
  assert.deepEqual(w.cancelled, [e.id]);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_firing_at_the_mark_cancels_the_native_backup_and_offers_once', sourceRef: 'standing/dueClock.createDueClock (fire)' }, async () => {
  const w = world();
  const m = cal('e1', 30);
  await w.clock.sync('calendar', [m]);
  await w.advance(m.at - 1);
  assert.equal(w.offered.length, 0, 'not before the mark');
  await w.advance(m.at);
  assert.deepEqual(w.offered.map(x => x.id), [m.id], 'offered at the mark (old behaviour: only at the next heartbeat, up to 15 minutes late)');
  assert.deepEqual(w.cancelled, [m.id], 'the page handled it, so the native backup is withdrawn: Ty sees one, not two');
  assert.deepEqual(w.clock.pending(), []);
  await w.advance(m.at + 5 * MIN);
  assert.equal(w.offered.length, 1, 'once');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_mark_whose_backup_was_not_shown_withdraws_any_old_banner_and_still_offers', sourceRef: 'standing/dueClock.createDueClock.sync (no backup shown → cancelNative)' }, async () => {
  const w = world({ showOk: false });
  const m = cal('e1', 30);
  await w.clock.sync('calendar', [m]);
  assert.deepEqual(w.cancelled, [m.id], 'no backup was shown, so the id is cancelled natively (old behaviour: nothing, and an earlier banner under this id stayed)');
  assert.equal(w.timers.size, 1, 'the page timer is still set');
  await w.advance(m.at);
  assert.equal(w.offered.length, 1, 'the mark is still offered');
  assert.deepEqual(w.cancelled, [m.id], 'the fire does not cancel again: the entry never held a native backup');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_moved_mark_whose_new_show_fails_never_keeps_its_old_banner', sourceRef: 'standing/dueClock.createDueClock.sync (moved, show fails)' }, async () => {
  let ok = true;
  const w2 = world({ allowed: () => ok });
  const first = cal('e1', 30), moved = cal('e1', 50);
  await w2.clock.sync('calendar', [first]);
  assert.deepEqual(w2.cancelled, [], 'the first show worked');
  ok = false;   // the new time is outside what is allowed (quiet hours), so no replacement banner is shown
  await w2.clock.sync('calendar', [moved]);
  assert.deepEqual(w2.cancelled, [first.id], 'the old banner under the same id is withdrawn (old behaviour: it stayed, at the old time, and was false)');
  assert.equal([...w2.timers.values()][0]!.at, moved.at, 'the page timer moved');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_mark_that_fires_while_its_show_is_in_flight_has_its_backup_cancelled_at_once', sourceRef: 'standing/dueClock.createDueClock.sync (fire during show)' }, async () => {
  const cancelled: string[] = [], offered: string[] = [], timers: Array<() => void> = [];
  let releaseShow: (v: boolean) => void = () => undefined;
  const deps: DueClockDeps = {
    now: () => NOW, setTimer: f => { timers.push(f); return timers.length; }, clearTimer: () => undefined,
    offer: async m => { offered.push(m.id); }, nativeAllowed: async () => true,
    showNative: () => new Promise<boolean>(r => { releaseShow = r; }), cancelNative: async id => { cancelled.push(id); },
  };
  const clock = createDueClock(deps);
  const m = cal('e1', 30);
  const syncing = clock.sync('calendar', [m]);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  timers[0]!();   // the mark fires while the show is still pending
  assert.deepEqual(offered, [m.id], 'offered at the mark');
  assert.deepEqual(cancelled, [], 'nothing to cancel yet: the entry held no backup when it fired');
  releaseShow(true);
  await syncing;
  assert.deepEqual(cancelled, [m.id], 'the show landed after the fire: the backup is withdrawn at once (old behaviour: it stayed and Ty saw a second banner)');
  assert.deepEqual(clock.pending(), []);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_mark_removed_while_its_show_is_in_flight_has_the_late_backup_withdrawn', sourceRef: 'standing/dueClock.createDueClock.sync (removed during show)' }, async () => {
  const cancelled: string[] = [], timers: Array<() => void> = [];
  const releases: Array<(v: boolean) => void> = [];
  const deps: DueClockDeps = {
    now: () => NOW, setTimer: f => { timers.push(f); return timers.length; }, clearTimer: () => undefined,
    offer: async () => undefined, nativeAllowed: async () => true,
    showNative: () => new Promise<boolean>(r => { releases.push(r); }), cancelNative: async id => { cancelled.push(id); },
  };
  const clock = createDueClock(deps);
  const first = cal('e1', 30);
  const s1 = clock.sync('calendar', [first]);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  await clock.sync('calendar', []);   // the event is gone while the first show is in flight
  releases[0]!(true); await s1;
  assert.deepEqual(cancelled, [first.id], 'the entry held no backup at removal, so the late show is what gets withdrawn (once)');
  assert.deepEqual(clock.pending(), []);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_stop_clears_the_page_timers_but_leaves_the_native_backups', sourceRef: 'standing/dueClock.createDueClock.stop' }, async () => {
  const w = world();
  await w.clock.sync('calendar', [cal('a', 30), cal('b', 40)]);
  w.clock.stop();
  assert.equal(w.timers.size, 0); assert.deepEqual(w.clock.pending(), []);
  assert.deepEqual(w.cancelled, [], 'closing the page is exactly when the native backup must still fire');
  assert.equal(w.offered.length, 0);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_failing_native_call_never_breaks_the_page_timer', sourceRef: 'standing/dueClock.createDueClock (native errors)' }, async () => {
  const w = world();
  const m = cal('e1', 30);
  const deps: DueClockDeps = { now: () => NOW, setTimer: (f, ms) => { void f; return ms; }, clearTimer: () => undefined, offer: async () => undefined, nativeAllowed: async () => { throw new Error('prefs down'); }, showNative: async () => { throw new Error('senses down'); }, cancelNative: async () => { throw new Error('senses down'); } };
  const clock = createDueClock(deps);
  await clock.sync('calendar', [m]);
  assert.deepEqual(clock.pending().map(x => x.id), [m.id], 'the mark is still held');
  await clock.sync('calendar', []);
  assert.deepEqual(clock.pending(), []);
  void w;
});

/* ── B1: the beat ────────────────────────────────────────────────────────────────────────────────────────────────── */
const event = (id: string | undefined, title: string, startsInMin: number, allDay = false): CalendarEvent => ({ eventId: id, title, start: iso(NOW + startsInMin * MIN), end: iso(NOW + (startsInMin + 30) * MIN), allDay, calendar: 'Home', location: '' });
type Offer = { text: string; kind: string; key?: string; dueInMin?: number };
function beat(o: { events?: CalendarEvent[] | null; reminders?: { count: number; items: Array<{ title: string; due?: string; allDay?: boolean }> } | null; remindersCount?: number | null; noRemindersToday?: boolean; noSchedule?: boolean; announced?: Set<string> }) {
  const scheduled: Array<{ source: string; marks: DueMark[] }> = [], offers: Offer[] = [];
  const reads = {
    state: async () => ({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, loops: [], dismissals: {}, board: [] }),
    mac: async () => null,
    calendar: async () => (o.events === undefined ? [] : o.events),
    remindersDueToday: async () => (o.remindersCount === undefined ? null : o.remindersCount),
    ...(o.noRemindersToday ? {} : { remindersToday: async () => (o.reminders === undefined ? null : o.reminders) }),
    mailSince: async () => null, jobs: () => [], noticed: async () => [],
  } as unknown as BeatReads;
  const acts = { patch: async () => undefined, note: async () => undefined,
    speakUp: async (text: string, kind: string, k?: { key: string; dueInMin?: number }) => { offers.push({ text, kind, key: k?.key, dueInMin: k?.dueInMin }); },
    ...(o.noSchedule ? {} : { schedule: async (source: string, marks: DueMark[]) => { scheduled.push({ source, marks }); } }) } as unknown as BeatActs;
  const announced = o.announced ?? new Set<string>();
  const run = () => runBeat('timer', NOW - 15 * MIN, NOW, reads, acts, { announced });
  return { run, scheduled, offers, announced };
}

await provesAsync({ ...C, id: 'v6886.s2b.b1_the_beat_schedules_calendar_marks_only_from_a_read_that_answered', sourceRef: 'standing/beat.runBeat (acts.schedule)' }, async () => {
  const ok = beat({ events: [event('e1', 'Dentist', 45), event('e2', 'Gym', 90)], reminders: null });
  await ok.run();
  assert.deepEqual(ok.scheduled.map(s => s.source), ['calendar'], 'the reminders read did not answer: its marks are neither scheduled nor cancelled');
  assert.deepEqual(ok.scheduled[0]!.marks.map(m => m.title), ['Dentist', 'Gym']);
  const off = beat({ events: null, reminders: { count: 0, items: [] } });
  await off.run();
  assert.deepEqual(off.scheduled.map(s => s.source), ['reminders'], 'a failed calendar read schedules nothing and so cancels nothing (old fault risk: [] would cancel every banner)');
  const empty = beat({ events: [], reminders: null });
  await empty.run();
  assert.deepEqual(empty.scheduled.map(s => [s.source, s.marks.length]), [['calendar', 0]], 'an answered empty calendar replaces the marks with none');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_reminders_are_scheduled_only_when_the_reminders_read_answered', sourceRef: 'standing/beat.runBeat (remindersToday)' }, async () => {
  const r = beat({ events: null, reminders: { count: 2, items: [{ title: 'Pay rent', due: iso(NOW + 40 * MIN) }, { title: 'Someday', allDay: true, due: iso(NOW + 40 * MIN) }, { title: 'No time' }] } });
  await r.run();
  assert.deepEqual(r.scheduled.map(s => s.source), ['reminders']);
  assert.deepEqual(r.scheduled[0]!.marks.map(m => m.title), ['Pay rent'], 'timed reminders only: an all-day or undated one has no ten-minute mark');
  const legacy = beat({ events: null, noRemindersToday: true, remindersCount: 3 });
  await legacy.run();
  assert.deepEqual(legacy.scheduled, [], 'a reads object with only the count (no remindersToday) never schedules reminders');
  const none = beat({ events: [], reminders: null, noSchedule: true });
  const summary = await none.run();
  assert.equal(summary.events, 0, 'a beat whose acts have no schedule still runs');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_the_reminders_count_comes_from_the_same_read', sourceRef: 'standing/beat.runBeat (remindersDue)' }, async () => {
  const b = beat({ events: [], reminders: { count: 4, items: [] }, remindersCount: 99 });
  const s = await b.run();
  assert.equal(s.remindersDue, 4, 'one read serves both: the count is remindersToday\'s, not a second read\'s');
  const c = beat({ events: [], noRemindersToday: true, remindersCount: 3 });
  assert.equal((await c.run()).remindersDue, 3, 'without remindersToday the count read still works');
  const d = beat({ events: [], noRemindersToday: true, remindersCount: null });
  assert.equal((await d.run()).remindersDue, null);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_due_now_is_offered_once_per_event_id_and_start', sourceRef: 'standing/beat.runBeat (dueKey)' }, async () => {
  const evs = [event('e1', 'Sync', 4), event('e2', 'Sync', 4), event('e3', 'Later', 40)];
  const b = beat({ events: evs, reminders: null });
  await b.run();
  assert.equal(b.offers.length, 2, 'two different events with the same title and start are two offers (old behaviour: keyed by title+start, the second was swallowed)');
  assert.deepEqual(b.offers.map(o => o.key), [dueKey('calendar', { id: 'e1', title: 'Sync', at: NOW + 4 * MIN }), dueKey('calendar', { id: 'e2', title: 'Sync', at: NOW + 4 * MIN })]);
  assert.ok(b.offers.every(o => o.kind === 'due-soon' && o.text === 'Sync starts in 4 minutes.'));
  await b.run();
  assert.equal(b.offers.length, 2, 'the next beat does not offer them again');
  // A moved event (same id, new start) is a new offer.
  const moved = beat({ events: [event('e1', 'Sync', 6)], reminders: null, announced: b.announced });
  await moved.run();
  assert.equal(moved.offers.length, 1, 'a new start is a new key');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_key_the_clock_offered_is_not_offered_again_by_the_beat', sourceRef: 'standing/beat.runBeat (announced shared with the clock key)' }, async () => {
  const key = dueKey('calendar', { id: 'e1', title: 'Dentist', at: NOW + 4 * MIN });
  const b = beat({ events: [event('e1', 'Dentist', 4)], reminders: null, announced: new Set([key]) });
  await b.run();
  assert.deepEqual(b.offers, [], 'the page timer already offered it at the mark: the beat must not say it twice');
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_timed_reminder_inside_ten_minutes_is_offered_like_an_event', sourceRef: 'standing/beat.runBeat (reminders due-now)' }, async () => {
  const b = beat({ events: [event('e1', 'Standup', 8)], reminders: { count: 3, items: [{ title: 'Take the pills', due: iso(NOW + 3 * MIN) }, { title: 'Far', due: iso(NOW + 60 * MIN) }, { title: 'Past', due: iso(NOW - 5 * MIN) }, { title: 'All day', allDay: true, due: iso(NOW + 2 * MIN) }] } });
  await b.run();
  assert.deepEqual(b.offers.map(o => o.text), ['Take the pills is due in 3 minutes.', 'Standup starts in 8 minutes.'], 'old behaviour: a reminder was never offered; events and reminders interleave by time');
  assert.equal(b.offers[0]!.key, `due:reminder:Take the pills:${NOW + 3 * MIN}`);
  assert.ok(Math.abs(b.offers[0]!.dueInMin! - 3) < 1e-9);
  const again = beat({ events: [], reminders: { count: 1, items: [{ title: 'Take the pills', due: iso(NOW + 3 * MIN) }] }, announced: b.announced });
  await again.run();
  assert.deepEqual(again.offers, [], 'once');
  const eleven = beat({ events: [event('e9', 'Edge', 10.5)], reminders: null });
  await eleven.run();
  assert.deepEqual(eleven.offers, [], 'more than ten minutes ahead is the clock\'s, not the beat\'s');
});

/* ── B2: native notifications ────────────────────────────────────────────────────────────────────────────────────── */
type Sent = { op: string; args: Record<string, unknown> };
function nativeWorld(reply: (s: Sent) => { ok: boolean; result?: unknown; error?: string }) {
  const sent: Sent[] = [];
  setNativeTransportForTests((async (_url: string, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)); const s: Sent = { op: `${b.module}.${b.op}`, args: b.args }; sent.push(s);
    const r = reply(s);
    const frame = r.ok ? { t: 'result', result: r.result, receipt: { callId: 'c' } } : { t: 'error', code: 'failed', message: r.error ?? 'no' };
    return new Response(`${JSON.stringify(frame)}\n`, { status: 200 });
  }) as typeof fetch);
  return sent;
}

await provesAsync({ ...C, id: 'v6886.s2b.b2_native_show_and_cancel_send_notify_ops_with_a_clean_id_and_a_bounded_body', sourceRef: 'standing/live.nativeNotify, nativeNotifyCancel' }, async () => {
  const sent = nativeWorld(s => ({ ok: true, result: s.op === 'notify.show' ? (s.args.at ? { scheduled: true } : { shown: true }) : { cancelled: true } }));
  assert.equal(await nativeNotify('cal:e 1/x', 'B'.repeat(500)), true);
  assert.equal(sent[0]!.op, 'notify.show'); assert.equal(sent[0]!.args.id, 'cal:e-1-x', 'the id obeys NotifyModule\'s rule'); assert.equal(String(sent[0]!.args.body).length, 200); assert.ok(!('at' in sent[0]!.args));
  assert.equal(await nativeNotify('x', 'later', iso(NOW)), true, 'a scheduled one counts as accepted'); assert.equal(sent[1]!.args.at, iso(NOW));
  await nativeNotifyCancel('cal:e 1/x');
  assert.deepEqual([sent[2]!.op, sent[2]!.args.id], ['notify.cancel', 'cal:e-1-x']);
  nativeWorld(() => ({ ok: true, result: { shown: false } }));
  assert.equal(await nativeNotify('x', 'y'), false, 'macOS refused (permission denied): not accepted');
  setNativeTransportForTests(null);
});

proves({ ...C, id: 'v6886.s2b.b2_notifications_are_allowed_unless_speak_up_is_off_or_it_is_quiet_hours', sourceRef: 'standing/live.notificationsAllowed' }, () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 5, h, m);
  assert.equal(notificationsAllowed({ speakUp: 'important', quietHours: null }, at(12)), true);
  assert.equal(notificationsAllowed({ speakUp: 'chatty' }, at(12)), true);
  assert.equal(notificationsAllowed({ speakUp: 'off', quietHours: null }, at(12)), false, 'old behaviour: a notification was shown with speak-up Off');
  const q = { start: '22:00', end: '07:00' };
  assert.equal(notificationsAllowed({ speakUp: 'important', quietHours: q }, at(23)), false, 'quiet hours (across midnight)');
  assert.equal(notificationsAllowed({ speakUp: 'important', quietHours: q }, at(6, 59)), false);
  assert.equal(notificationsAllowed({ speakUp: 'important', quietHours: q }, at(7)), true);
  assert.equal(notificationsAllowed({ speakUp: 'important', quietHours: q }, at(21, 59)), true);
});

proves({ ...C, id: 'v6886.s2b.b2_the_new_counters_are_in_the_probe_list', sourceRef: 'scripts/tai-standing/state.mjs COUNTERS' }, () => {
  assert.ok(COUNTERS.includes('notificationsHeld'), 'notificationsHeld is counted (and so reaches the onit-b probe)');
  assert.ok(COUNTERS.includes('dueMarksOffered'));
  assert.equal(new Set(COUNTERS).size, COUNTERS.length, 'no name twice');
});

// speakUp -> board path -> notify. The host cannot say aloud, so the line goes to the board and a notification.
const host: StandingHost = { say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined };
function standingWorld(speakUpSetting: 'off' | 'important' | 'chatty') {
  const counts: string[] = [], notes: string[] = [];
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', '');
    const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: speakUpSetting, quietHours: null });
    if (path === 'count') { counts.push(JSON.parse(String(init!.body)).name); return ok({}); }
    if (path === 'board') { notes.push(JSON.parse(String(init!.body)).text); return ok({ id: 'n', at: 1, kind: 'notice', text: '' }); }
    if (path === 'idle') return ok({ ok: true, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
    return ok({});
  }) as typeof fetch);
  forgetStandingPrefs();
  return { counts, notes };
}
class FakeNotification { static permission = 'granted'; static made: Array<{ title: string; body: string }> = []; onclick: (() => void) | null = null; constructor(title: string, o: { body: string }) { FakeNotification.made.push({ title, body: o.body }); } close() { /* test */ } }
const g = globalThis as { Notification?: unknown };
const priorNotification = g.Notification;
g.Notification = FakeNotification;

await provesAsync({ ...C, id: 'v6886.s2b.b2_a_line_that_could_not_be_spoken_is_a_native_notification_not_a_browser_one', sourceRef: 'standing/live.speakUp → notify → nativeNotify' }, async () => {
  const w = standingWorld('important'); FakeNotification.made.length = 0;
  let done = false;
  const sent = nativeWorld(s => { assert.equal(s.op, 'notify.show'); return { ok: true, result: { shown: true } }; });
  const out = await speakUp(host, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'due:cal:e1:1' }).then(r => { done = true; return r; });
  assert.equal(out, 'board'); assert.ok(done);
  assert.equal(sent.length, 1, 'speakUp awaited the native call before resolving (old behaviour: a fire-and-forget browser Notification)');
  assert.equal(sent[0]!.args.body, 'Dentist starts in 10 minutes.'); assert.equal(sent[0]!.args.id, 'speakup-due:cal:e1:1');
  assert.deepEqual(FakeNotification.made, [], 'no browser notification when the native one was shown');
  assert.ok(w.counts.includes('notificationsShown') && w.counts.includes('boarded'));
  assert.ok(!w.counts.includes('notificationsHeld'));
  setNativeTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6886.s2b.b2_the_browser_notification_is_only_the_fallback_when_native_fails', sourceRef: 'standing/live.notify (fallback)' }, async () => {
  const w = standingWorld('important'); FakeNotification.made.length = 0;
  nativeWorld(() => ({ ok: false, error: 'LocAI Senses is not running' }));
  assert.equal(await speakUp(host, 'Pay rent is due in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'k2' }), 'board');
  assert.deepEqual(FakeNotification.made, [{ title: 'TIA', body: 'Pay rent is due in 10 minutes.' }], 'native failed: the browser one carries it');
  assert.ok(w.counts.includes('notificationsShown'));
  nativeWorld(() => ({ ok: true, result: { shown: false } })); FakeNotification.made.length = 0;
  await speakUp(host, 'Again.', 'due-soon', { dueInMin: 9, key: 'k3' });
  assert.equal(FakeNotification.made.length, 1, 'macOS declining (permission) is also a failure of the native route');
  setNativeTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6886.s2b.b2_speak_up_off_shows_nothing_and_counts_it_held', sourceRef: 'standing/live.notify (notificationsHeld)' }, async () => {
  const w = standingWorld('off'); FakeNotification.made.length = 0;
  const sent = nativeWorld(() => ({ ok: true, result: { shown: true } }));
  assert.equal(await speakUp(host, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'k4' }), 'board', 'still on the board');
  assert.equal(sent.length, 0, 'no native notification with speak-up Off (old behaviour: the browser showed one regardless)');
  assert.deepEqual(FakeNotification.made, [], 'and no browser fallback either: Off means Off');
  assert.ok(w.counts.includes('notificationsHeld'), 'counted as held, for the probe');
  assert.ok(!w.counts.includes('notificationsShown'));
  assert.ok(w.notes.includes('Dentist starts in 10 minutes.'), 'the board still has it');
  setNativeTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6886.s2b.b1_a_due_mark_a_hair_early_is_spoken_when_clamped_to_the_mark_and_boarded_when_not', sourceRef: 'standing/live.startStanding clock.offer (dueInMin clamp) → speakUp → speaksFor' }, async () => {
  // The clock's offer lives inside startStanding (not reachable without a full beat), so this proves the contract it relies on:
  // speakUp speaks a due line at exactly DUE_SOON_MIN and boards one at DUE_SOON_MIN + a hair, which is why the offer clamps.
  standingWorld('important'); setNativeTransportForTests(null);
  const spoken: string[] = [];
  const talkHost: StandingHost = { ...host, say: async t => { spoken.push(t); return 'spoken'; } };
  const hair = (NOW + 10 * MIN + 400 - NOW) / MIN;   // a timer that fired 400 ms early: 10.0067 minutes left
  assert.ok(hair > DUE_SOON_MIN);
  assert.equal(await speakUp(talkHost, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: Math.min(DUE_SOON_MIN, hair), key: 'clamp1' }), 'spoken', 'clamped to the mark: spoken');
  assert.equal(await speakUp(talkHost, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: hair, key: 'clamp2' }), 'board', 'unclamped: a timer a hair early would only reach the board');
  assert.deepEqual(spoken, ['Dentist starts in 10 minutes.']);
  setNativeTransportForTests(null);
});

await provesAsync({ ...C, id: 'v6886.s2b.b2_a_mail_line_is_a_count_in_the_native_notification', sourceRef: 'standing/live.speakUp (notificationText)' }, async () => {
  standingWorld('important');
  const sent = nativeWorld(() => ({ ok: true, result: { shown: true } }));
  await speakUp(host, 'Message from Sam: the secret subject', 'due-soon', { key: 'm1', fromMail: true, mailCount: 3 });
  assert.equal(sent.length, 1); assert.ok(!String(sent[0]!.args.body).includes('Sam') && !String(sent[0]!.args.body).includes('secret'), 'Mail text never reaches a notification');
  assert.match(String(sent[0]!.args.body), /^3 new emails\./);
  setNativeTransportForTests(null);
});
g.Notification = priorNotification;

/* ── B2: readiness item ──────────────────────────────────────────────────────────────────────────────────────────── */
const readyDeps = (over: Partial<ReadinessDeps> = {}): Partial<ReadinessDeps> => ({
  deepIsPcc: () => false,
  nativeStatus: async () => ({ mode: 'native', apps: { senses: { state: 'ready' }, voice: { state: 'ready' } } }) as never,
  nativeEnsure: async () => ({ state: 'ready', lastError: null }) as never,
  nativeConsent: async () => ({ capabilities: [{ id: 'calendar-read', armed: true, standing: false } as never] }),
  qwenStatus: async () => ({ state: 'ready', configured: { pythonExists: true, modelExists: true } }),
  qwenLaunch: async () => undefined,
  appleAvailability: async () => ({ available: true }),
  warmVoice: async v => ({ voiceId: v, state: 'ready', at: NOW }),
  checkVoice: async v => ({ voiceId: v, state: 'ready', at: NOW }),
  sleep: () => Promise.resolve(), ...over });
const readiness = async (perm: ReadinessDeps['notifyPermission'] | undefined, over: Partial<ReadinessDeps> = {}) => {
  const r = await checkTaiReadiness({ mode: 'qwen-text', voiceId: null, deps: { ...readyDeps(over), ...(perm ? { notifyPermission: perm } : {}) } });
  return { r, item: r.items.find(i => i.id === 'notifications')! };
};

await provesAsync({ ...C, id: 'v6886.s2b.b2_readiness_notifications_item_by_permission', sourceRef: 'taiReadiness.checkTaiReadiness (notifications)' }, async () => {
  for (const p of ['granted', 'provisional', 'ephemeral']) assert.equal((await readiness(async () => p)).item.state, 'ready', `${p} is allowed`);
  const nd = (await readiness(async () => 'not-determined')).item;
  assert.equal(nd.state, 'degraded'); assert.match(String(nd.reason), /Not asked yet/);
  const denied = (await readiness(async () => 'denied')).item;
  assert.equal(denied.state, 'degraded'); assert.match(String(denied.reason), /Turned off for LocAI Senses/); assert.match(String(denied.action), /System Settings/, 'says where to turn it on');
  const odd = (await readiness(async () => 'weird')).item;
  assert.equal(odd.state, 'unknown'); assert.match(String(odd.reason), /weird/);
  const err = (await readiness(async () => { throw new Error('senses hiccup'); })).item;
  assert.equal(err.state, 'unknown', 'a failed read is unknown, never ready');
  const slow = (await checkTaiReadiness({ mode: 'qwen-text', voiceId: null, deadlines: { consentMs: 30 }, deps: { ...readyDeps(), notifyPermission: () => new Promise(() => {}) } })).items.find(i => i.id === 'notifications')!;
  assert.equal(slow.state, 'unknown'); assert.match(String(slow.reason), /did not answer in time/);
});

await provesAsync({ ...C, id: 'v6886.s2b.b2_notifications_never_change_the_overall_answer', sourceRef: 'taiReadiness.checkTaiReadiness (overall excludes notifications)' }, async () => {
  const granted = await readiness(async () => 'granted');
  for (const p of ['denied', 'not-determined', 'weird']) {
    const x = await readiness(async () => p);
    assert.equal(x.r.overall, granted.r.overall, `${p}: overall stays ${granted.r.overall} (old fault risk: a notification setting must not turn "ready" into "partial")`);
  }
  assert.equal(granted.r.overall, 'ready');
  const noSenses = await readiness(async () => 'granted', { nativeStatus: async () => ({ mode: 'native', apps: { senses: { state: 'stopped' }, voice: { state: 'ready' } } }) as never, nativeEnsure: async () => { throw new Error('cannot start'); } });
  assert.equal(noSenses.item.state, 'unknown', 'LocAI Senses not running: unknown with words, the permission is not read');
  assert.match(String(noSenses.item.reason), /LocAI Senses is not running/);
  const denied = await readiness(async () => 'denied');
  assert.equal(denied.r.overall, 'ready');
});

setStandingTransportForTests(null); setNativeTransportForTests(null);
finishEvidenceSuite('v6.8.8.6 session 2 Gate B (B1, B2) — ten-minute marks on time, native notifications, the readiness item · scripted clock, reads and native transport · $0');
