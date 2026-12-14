// v6.8.8.6 session 3, Gate N — timing carries: stale native notifications are reconciled (also after a reload), every
// notification is a TIA Activity row (never a consent), the capability list names reminders, and the calendar's read-back
// is said as the check found it. Real modules (dueClock, notifyActivity, live.speakUp / recordNativeEvent, the real Activity
// store in a temp folder, capabilityList, calendarIntent over the real dispatcher) with a scripted clock, scripted native
// calls and injected seams. Every time is an offset from a fixed NOW; nothing reads today's date. $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createDueClock, dueMarks, dueNotice, staleNative, NATIVE_PREFIX, WITHDRAWN_WHY, NATIVE_BACKUP_MS, type DueClockDeps, type DueMark, type NativeEvent } from '../../src/utils/tai/standing/dueClock';
import { notifyEntry, notifyEntryId, recordNotify, recordWithdrawn, setNotifyActivityForTests, NOTIFY_CAPABILITY, NOTIFY_METHOD } from '../../src/utils/tai/standing/notifyActivity';
import { startStanding, speakUp, recordNativeEvent, DUE_BACKUP_WHY, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { setStandingTransportForTests, notifyClicksPoll } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { Event as LinkedomEvent } from 'linkedom';
import { createActivityStore } from '../../scripts/tai-store/activity.mjs';
import { fullCapabilityFacts, unavailable, PHRASE } from '../../src/utils/tai/capabilities/capabilityList';
import { setDispatchInputsForTests, resetDispatcherForTests, onCapabilityPhase2, registerCapabilityExecutor, type Phase2Record } from '../../src/utils/tai/capabilities/dispatch';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import '../../src/utils/tai/senses/calendar';
import { addEventFromWords } from '../../src/utils/tai/senses/calendarIntent';
import { resetTurnOriginsForTests } from '../../src/utils/tai/origin/turnOrigin';
import { resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const MIN = 60_000, NOW = Date.UTC(2026, 11, 5, 15, 0, 0);
const iso = (t: number) => new Date(t).toISOString();
const cal = (id: string, minsAhead: number, title = id) => dueMarks('calendar', [{ id, title, at: NOW + minsAhead * MIN }], NOW)[0]!;
const rem = (title: string, minsAhead: number) => dueMarks('reminders', [{ id: '', title, at: NOW + minsAhead * MIN }], NOW)[0]!;
const backupAt = (m: DueMark) => m.at + NATIVE_BACKUP_MS;

/* ── the reconcile: what macOS still holds that a read no longer wants ── */
proves({ ...C, id: 'v6886.s3n.stale_native_names_a_sources_backups_a_read_no_longer_wants', sourceRef: 'standing/dueClock.staleNative' }, () => {
  const keep = cal('keep', 30), moved = cal('moved', 40), also = rem('Pay rent', 50);
  const pending = [
    { id: keep.id, at: iso(backupAt(keep)) },                          // still wanted, same time
    { id: moved.id, at: iso(backupAt(moved) - 5 * MIN) },              // wanted, but its time differs
    { id: 'cal:deleted', at: iso(NOW + 25 * MIN) },                    // not wanted, still ahead: gone
    { id: 'cal:overdue', at: iso(NOW + MIN) },                         // not wanted, its ten-minute mark (a minute before) already passed
    { id: also.id, at: iso(backupAt(also)) },                          // the other source's: not this read's business
    { id: 'rem:other-stale', at: iso(NOW + 25 * MIN) },                // the other source's, stale: untouched by a calendar read
    { id: 'speakup-due:cal:e1:1', at: iso(NOW + 25 * MIN) },           // a speak-up line is never touched
    { id: 'calendar-notes', at: iso(NOW + 25 * MIN) },                 // no "cal:" prefix
    { id: 'cal:no-time' },                                              // no time: gone, and its time unknown
  ];
  const out = staleNative('calendar', [keep, moved], pending, NOW);
  assert.deepEqual(out.map(o => [o.id, o.why]), [[moved.id, WITHDRAWN_WHY.moved], ['cal:deleted', WITHDRAWN_WHY.gone], ['cal:overdue', WITHDRAWN_WHY.passed], ['cal:no-time', WITHDRAWN_WHY.gone]], 'only this source, only what is not wanted or at another time');
  assert.equal(out.find(o => o.id === 'cal:no-time')!.showAt, null);
  assert.equal(out.find(o => o.id === 'cal:deleted')!.showAt, NOW + 25 * MIN, 'ISO times are read as times');
  assert.deepEqual(staleNative('reminders', [also], pending, NOW).map(o => o.id), ['rem:other-stale'], 'a reminders read touches only rem: ids');
  assert.deepEqual(staleNative('calendar', [keep], [{ id: keep.id, at: backupAt(keep) + 900 }], NOW), [], 'under a second apart is the same time (Senses sends whole seconds)');
  assert.deepEqual(staleNative('calendar', [keep], [{ id: keep.id, at: backupAt(keep) }], NOW), [], 'a time as a number works too');
  assert.deepEqual([NATIVE_PREFIX.calendar, NATIVE_PREFIX.reminders], ['cal:', 'rem:']);
  assert.ok(keep.id.startsWith('cal:') && also.id.startsWith('rem:'), 'the prefixes are the ones dueMarks gives the ids');
});

type Pend = { id: string; at?: string | number | null };
function world(o: { pending?: Pend[] | null | 'throws'; showOk?: boolean; onNativeThrows?: boolean } = {}) {
  let now = NOW, nextHandle = 1;
  const timers = new Map<number, { f: () => void; at: number }>();
  const offered: DueMark[] = [], shown: Array<{ id: string; at: string }> = [], cancelled: string[] = [], events: NativeEvent[] = [];
  const deps: DueClockDeps = {
    now: () => now,
    setTimer: (f, ms) => { const h = nextHandle++; timers.set(h, { f, at: now + ms }); return h; },
    clearTimer: h => { timers.delete(h as number); },
    offer: async m => { offered.push(m); },
    nativeAllowed: async () => true,
    showNative: async (id, _body, atIso) => { shown.push({ id, at: atIso }); return o.showOk ?? true; },
    cancelNative: async id => { cancelled.push(id); },
    ...(o.pending === undefined ? {} : { listNative: async () => { if (o.pending === 'throws') throw new Error('Senses is not running'); return o.pending; } }),
    onNative: e => { events.push(e); if (o.onNativeThrows) throw new Error('a reporter that breaks'); },
  };
  const clock = createDueClock(deps);
  const advance = async (to: number) => { now = to; for (const [h, t] of [...timers]) if (t.at <= to) { timers.delete(h); t.f(); } await Promise.resolve(); await Promise.resolve(); };
  return { clock, timers, offered, shown, cancelled, events, advance };
}

await provesAsync({ ...C, id: 'v6886.s3n.after_a_reload_a_deleted_events_backup_is_cancelled', sourceRef: 'standing/dueClock.createDueClock.sync (listNative reconcile)' }, async () => {
  // The page reloaded: this clock holds nothing. macOS still holds the backup the old page scheduled for an event Ty then deleted.
  const stale = cal('deleted', 30), live = cal('live', 40);
  const w = world({ pending: [{ id: stale.id, at: iso(backupAt(stale)) }, { id: live.id, at: iso(backupAt(live)) }] });
  await w.clock.sync('calendar', [live]);
  assert.deepEqual(w.cancelled, [stale.id], 'OLD: nothing was cancelled (the clock knew only what it held), so a deleted event still banner-ed ten minutes before it would have started');
  assert.deepEqual(w.events.filter(e => e.kind === 'withdrawn').map(e => [(e as { id: string }).id, (e as { why: string }).why, (e as { showAt: number | null }).showAt]), [[stale.id, WITHDRAWN_WHY.gone, backupAt(stale)]]);
  assert.deepEqual(w.shown.map(s => s.id), [live.id], 'the wanted one was scheduled as normal, and is not withdrawn');
  // A read that answered with nothing: every calendar backup left in macOS goes, and no other source's or speak-up id.
  const w2 = world({ pending: [{ id: stale.id, at: iso(backupAt(stale)) }, { id: 'rem:Pay-rent:1', at: iso(NOW + 30 * MIN) }, { id: 'speakup-due:cal:e1:1', at: iso(NOW + 30 * MIN) }] });
  await w2.clock.sync('calendar', []);
  assert.deepEqual(w2.cancelled, [stale.id], 'only the calendar backup: not rem:, not speakup-');
  await w2.clock.sync('reminders', []);
  assert.deepEqual(w2.cancelled, [stale.id, 'rem:Pay-rent:1'], 'a reminders read withdraws a reminders backup, and still never a speak-up line');
});

await provesAsync({ ...C, id: 'v6886.s3n.a_moved_event_after_a_reload_is_replaced_not_cancelled_and_a_failed_listing_changes_nothing', sourceRef: 'standing/dueClock.createDueClock.sync (moved, listNative null or throws)' }, async () => {
  const moved = cal('m', 50);
  const w = world({ pending: [{ id: moved.id, at: iso(backupAt(moved) - 20 * MIN) }] });   // macOS holds the old time
  await w.clock.sync('calendar', [moved]);
  assert.deepEqual(w.shown.map(s => [s.id, s.at]), [[moved.id, iso(backupAt(moved))]], 'shown again under the same id, which replaces the old banner');
  assert.deepEqual(w.cancelled, [], 'no cancel after the replacement (it would remove the new banner)');
  assert.deepEqual(w.events, [{ kind: 'scheduled', mark: moved, showAt: backupAt(moved), ok: true }]);
  for (const pending of [null, 'throws'] as const) {
    const w2 = world({ pending });
    await w2.clock.sync('calendar', [cal('a', 30)]);
    assert.deepEqual(w2.cancelled, [], `a listing that said nothing (${pending === null ? 'null' : 'threw'}) cancels nothing`);
    assert.equal(w2.timers.size, 1, 'and the clock still works');
  }
  const none = world();   // an older page with no listNative: the same as before
  await none.clock.sync('calendar', [cal('a', 30)]); assert.deepEqual(none.cancelled, []);
});

await provesAsync({ ...C, id: 'v6886.s3n.a_stale_backup_whose_mark_has_passed_is_said_passed', sourceRef: 'standing/dueClock.createDueClock.sync (passed)' }, async () => {
  const w = world({ pending: [{ id: 'cal:ended', at: iso(NOW + 30_000) }] });   // its mark was 30 s ago, within the backup's minute
  await w.clock.sync('calendar', []);
  assert.deepEqual(w.cancelled, ['cal:ended']);
  assert.deepEqual(w.events, [{ kind: 'withdrawn', id: 'cal:ended', showAt: NOW + 30_000, why: WITHDRAWN_WHY.passed }]);
});

await provesAsync({ ...C, id: 'v6886.s3n.on_native_reports_each_backup_scheduled_and_each_withdrawn_with_its_why', sourceRef: 'standing/dueClock.createDueClock (onNative)' }, async () => {
  const w = world();
  const a = cal('a', 30), b = cal('b', 40), c = cal('c', 50), d = cal('d', 60);
  await w.clock.sync('calendar', [a, b, c]);
  assert.deepEqual(w.events.map(e => e.kind), ['scheduled', 'scheduled', 'scheduled']); assert.deepEqual(w.events.map(e => (e as { showAt: number }).showAt), [a, b, c].map(backupAt), 'each with the time macOS shows it');
  w.events.length = 0;
  await w.clock.sync('calendar', [a, b, d]);      // c deleted, d new
  assert.deepEqual(w.events.map(e => e.kind === 'withdrawn' ? [e.id, e.why] : [e.kind, e.mark.id]), [[c.id, WITHDRAWN_WHY.gone], ['scheduled', d.id]]);
  w.events.length = 0;
  const b2 = cal('b', 45);
  await w.clock.sync('calendar', [a, b2, d]);     // b moved
  assert.deepEqual(w.events.map(e => e.kind === 'withdrawn' ? [e.id, e.why, e.showAt] : [e.kind, e.mark.at]), [[b.id, WITHDRAWN_WHY.moved, backupAt(b)], ['scheduled', b2.at]], 'the old row is noted moved, the new time is a new row');
  w.events.length = 0;
  await w.advance(a.at);                           // the page is open at a's mark: it handles it
  assert.deepEqual(w.events, [{ kind: 'withdrawn', id: a.id, showAt: backupAt(a), why: WITHDRAWN_WHY.handled }]);
  assert.deepEqual(w.offered.map(m => m.id), [a.id]); assert.ok(w.cancelled.includes(a.id));
  const off = world({ showOk: false }); await off.clock.sync('calendar', [a]);
  assert.deepEqual(off.events, [], 'a backup macOS did not take is no row');
  const stopped = world(); await stopped.clock.sync('calendar', [a]); stopped.events.length = 0; stopped.clock.stop();
  assert.deepEqual(stopped.events, [], 'stopping the clock (a reload) withdraws nothing in macOS and says nothing: the next page reconciles');
  const breaks = world({ onNativeThrows: true }); await breaks.clock.sync('calendar', [a]);
  assert.equal(breaks.timers.size, 1, 'a reporter that throws never breaks the clock'); await breaks.advance(a.at); assert.equal(breaks.offered.length, 1);
});

/* ── a notification is an Activity row ── */
const act = (o: Partial<Parameters<typeof notifyEntry>[0]> = {}) => notifyEntry({ id: 'speakup-due:cal:e1:1', body: 'Dentist starts in 10 minutes.', why: 'The ten-minute mark.', at: NOW, path: 'native', ok: true, ...o });

proves({ ...C, id: 'v6886.s3n.the_row_is_a_send_by_tia_with_her_why_and_a_deterministic_id', sourceRef: 'standing/notifyActivity.notifyEntry, notifyEntryId' }, () => {
  const e = act();
  assert.deepEqual([e.capabilityId, e.method, e.effect, e.status], [NOTIFY_CAPABILITY, NOTIFY_METHOD, 'send', 'ran']); assert.equal(NOTIFY_CAPABILITY, 'tia.notify');
  assert.equal(e.why.paraphrase, 'The ten-minute mark.', 'why she spoke'); assert.equal(e.why.requestedBy, 'tia'); assert.equal(e.approval, null, 'no approval: a notification is not an approved action');
  assert.equal(e.inputs, 'Dentist starts in 10 minutes.'); assert.equal(e.title, 'A notification'); assert.equal(e.reason, 'Shown.');
  assert.equal(act({ path: 'browser' }).where?.app, 'browser'); assert.equal(e.where?.app, 'LocAI Senses');
  const failed = act({ ok: false }); assert.deepEqual([failed.status, failed.reason], ['failed', 'macOS did not take it.']); assert.equal(act({ ok: false, path: 'browser' }).reason, 'The browser did not show it.');
  const later = act({ id: 'cal:e1', showAt: NOW + 40 * MIN });
  assert.equal(later.status, 'ran'); assert.match(later.title, /^A notification for \d{1,2}:\d{2}/); assert.match(later.reason ?? '', /^Scheduled for /); assert.equal((later.evidence as { showAt: number }).showAt, NOW + 40 * MIN);
  assert.equal(act({ showAt: NOW - MIN }).title, 'A notification', 'a time already past is "shown", not "scheduled"');
  assert.equal(act().id, act().id, 'the same notification and time make the same id');
  assert.notEqual(notifyEntryId('cal:e1', NOW), notifyEntryId('cal:e1', NOW + MIN), 'another time is another row');
  assert.notEqual(notifyEntryId('cal:e1', NOW), notifyEntryId('cal:e2', NOW));
});

proves({ ...C, id: 'v6886.s3n.every_row_id_passes_the_stores_validation', sourceRef: 'standing/notifyActivity.notifyEntryId vs scripts/tai-store/activity.mjs validateEntry (^act-[a-z0-9-]{4,80}$)' }, () => {
  const ids = ['cal:e1', 'rem:Pay rent:1796482800000', 'speakup-due:cal:e1:1', 'cal:' + 'x'.repeat(300), 'CAL:ÄÖ ☃ !!', '::::', '', 'a', 'cal:EventKit-ABC-123/def', 'speakup-' + 'k'.repeat(120)];
  for (const id of ids) for (const at of [NOW, 0, 8_640_000_000_000_000]) {
    const row = notifyEntryId(id, at);
    assert.match(row, /^act-[a-z0-9-]{4,80}$/, `id ${JSON.stringify(id.slice(0, 20))} at ${at} gave ${row}`);
  }
  assert.ok(notifyEntryId('cal:' + 'x'.repeat(300), NOW).endsWith(`-${NOW}`), 'a long id is cut in front of its time, so two long ids at two times stay two rows');
});

await provesAsync({ ...C, id: 'v6886.s3n.the_real_activity_store_takes_the_row_once_and_a_reload_makes_no_second', sourceRef: 'standing/notifyActivity.recordNotify, recordWithdrawn over scripts/tai-store/activity.mjs' }, async () => {
  const store = createActivityStore({ dir: mkdtempSync(join(tmpdir(), 'locai-gaten-act-')), now: () => NOW });
  const fact = { id: 'cal:e1', body: 'Dentist starts at 3:30 PM.', why: DUE_BACKUP_WHY, at: NOW, showAt: NOW + 31 * MIN, path: 'native' as const, ok: true };
  const direct = store.append(notifyEntry(fact));
  assert.equal(direct.status, 'ran'); assert.equal(direct.effect, 'send'); assert.equal(direct.capabilityId, 'tia.notify'); assert.equal(direct.why.paraphrase, DUE_BACKUP_WHY);
  assert.throws(() => store.append(notifyEntry(fact)), /already exists/, 'the store refuses a second entry under the id');
  const shown = notifyEntry({ ...fact, id: 'speakup-k1', showAt: undefined, path: 'browser' }); assert.doesNotThrow(() => store.append(shown), 'a browser row and an immediate row are valid entries too');
  assert.doesNotThrow(() => store.append(notifyEntry({ ...fact, id: 'speakup-k2', ok: false })), 'a failed one too');
  // recordNotify over the same store: the reload case (same notification, same time) is swallowed and the id returned.
  setNotifyActivityForTests({ append: async e => store.append(e), note: async (id, text) => store.event(id, 'note', { text }), verify: async (id, reason) => store.event(id, 'verification', { outcome: 'verified', reason, basis: 'deterministic' }) });
  try {
    const before = store.list({ limit: 100 }).length;
    const id = await recordNotify(fact);
    assert.equal(id, notifyEntryId('cal:e1', fact.showAt), 'the row id comes back'); assert.equal(store.list({ limit: 100 }).length, before, 'a reload that schedules the same backup again makes no second row');
    assert.equal((await recordNotify({ ...fact, id: 'cal:fresh' }), store.list({ limit: 100 }).length), before + 1, 'a new notification is one new row');
    const fresh = await recordNotify({ ...fact, id: 'cal:fresh' });
    assert.deepEqual([store.get(fresh)!.outcome, store.get(fresh)!.outcomeReason], ['verified', 'macOS accepted it.'], 'OLD: a ran row with no verification read "checking" for ever');
    const bad = await recordNotify({ ...fact, id: 'cal:bad', ok: false });
    assert.deepEqual([store.get(bad)!.status, store.get(bad)!.outcome], ['failed', null], 'a failed row gets no verification');
    await recordWithdrawn('cal:e1', fact.showAt, WITHDRAWN_WHY.gone);
    const row = store.get(id)!;
    assert.deepEqual(row.events.filter(e => e.kind === 'note').map(e => (e as { text?: string }).text), [`Withdrawn: ${WITHDRAWN_WHY.gone}`], 'the withdrawn note is on the same row (the id is the notification and its show time)');
    await assert.doesNotReject(recordWithdrawn('cal:never-recorded', NOW, 'x'), 'a withdrawal with no row (scheduled before this build) is quiet');
    setNotifyActivityForTests({ append: async () => { throw new Error('store is not running'); } });
    await assert.doesNotReject(recordNotify(fact), 'a store that is down never fails the notification');
  } finally { setNotifyActivityForTests(null); }
});

/* ── speakUp and the due clock's backups write those rows, and never a consent ── */
const host: StandingHost = { say: async () => 'unavailable', sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined };
function rig(speakUpSetting: 'off' | 'important' | 'chatty', native: (op: string) => { ok: boolean; result?: unknown }) {
  const urls: string[] = [], rows: ReturnType<typeof notifyEntry>[] = [], notes: Array<[string, string]> = [], verified: Array<[string, string]> = [];
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    urls.push(String(url)); const path = String(url).replace('/launcher/tai/standing/', '');
    const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: speakUpSetting, quietHours: null });
    if (path === 'board') return ok({ id: 'n', at: 1, kind: 'notice', text: JSON.parse(String(init!.body)).text });
    if (path === 'idle') return ok({ ok: true, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
    return ok({});
  }) as typeof fetch);
  setNativeTransportForTests((async (url: string, init?: RequestInit) => {
    urls.push(String(url)); const b = JSON.parse(String(init!.body)); const r = native(`${b.module}.${b.op}`);
    return new Response(`${JSON.stringify(r.ok ? { t: 'result', result: r.result, receipt: { callId: 'c' } } : { t: 'error', code: 'failed', message: 'no' })}\n`, { status: 200 });
  }) as typeof fetch);
  setNotifyActivityForTests({ append: async e => { rows.push(e as never); }, note: async (id, text) => { notes.push([id, text]); }, verify: async (id, reason) => { verified.push([id, reason]); } });
  forgetStandingPrefs();
  return { urls, rows, notes, verified };
}
const rigOff = () => { setStandingTransportForTests(null); setNativeTransportForTests(null); setNotifyActivityForTests(null); };
class FakeNotification { static permission = 'granted'; static made: string[] = []; onclick: (() => void) | null = null; constructor(_t: string, o: { body: string }) { FakeNotification.made.push(o.body); } close() { /* test */ } }
const g = globalThis as { Notification?: unknown }; const priorNotification = g.Notification; g.Notification = FakeNotification;

await provesAsync({ ...C, id: 'v6886.s3n.a_speak_up_notification_is_a_row_native_or_browser_with_why_and_never_a_consent', sourceRef: 'standing/live.speakUp → notify → recordNotify' }, async () => {
  let w = rig('important', () => ({ ok: true, result: { shown: true } }));
  assert.equal(await speakUp(host, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'due:cal:e1:1' }), 'board');
  await new Promise(r => setTimeout(r, 5));
  assert.equal(w.rows.length, 1, 'one row for one notification');
  const r = w.rows[0]!; assert.deepEqual([r.capabilityId, r.effect, r.status, r.where?.app], ['tia.notify', 'send', 'ran', 'LocAI Senses']); assert.match(r.why.paraphrase, /^.+; it could not be said aloud$/, 'the reason she spoke up is kept, then why it came as a notification'); assert.doesNotMatch(r.why.paraphrase, /^It could not/); assert.equal(r.inputs, 'Dentist starts in 10 minutes.');
  assert.match(r.id, /^act-[a-z0-9-]{4,80}$/); assert.equal((r.evidence as { notificationId: string }).notificationId, 'speakup-due:cal:e1:1');
  assert.deepEqual(w.urls.filter(u => /consent/i.test(u)), [], 'nothing asked or wrote the consent ledger');
  assert.deepEqual(w.verified, [[r.id, 'macOS accepted it.']], 'a shown notification is verified: macOS accepted it');
  rigOff();
  // Native failed: the browser carries it, and the row says browser.
  FakeNotification.made.length = 0; w = rig('important', () => ({ ok: false }));
  await speakUp(host, 'Pay rent is due in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'k2' }); await new Promise(r2 => setTimeout(r2, 5));
  assert.deepEqual(FakeNotification.made, ['Pay rent is due in 10 minutes.']); assert.equal(w.rows.length, 1); assert.deepEqual([w.rows[0]!.where?.app, w.rows[0]!.status], ['browser', 'ran']); assert.deepEqual(w.verified, [[w.rows[0]!.id, 'The browser showed it.']]);
  rigOff();
  // Neither took it (no browser permission): no row, because nothing was shown.
  FakeNotification.permission = 'denied'; FakeNotification.made.length = 0; w = rig('important', () => ({ ok: true, result: { shown: false } }));
  await speakUp(host, 'Again.', 'due-soon', { dueInMin: 9, key: 'k3' }); await new Promise(r2 => setTimeout(r2, 5));
  assert.deepEqual([FakeNotification.made, w.rows], [[], []], 'a notification nobody showed is not recorded as shown'); FakeNotification.permission = 'granted';
  rigOff();
  // Speak-up Off: held, shown nowhere, no row.
  w = rig('off', () => ({ ok: true, result: { shown: true } }));
  await speakUp(host, 'Dentist starts in 10 minutes.', 'due-soon', { dueInMin: 10, key: 'k4' }); await new Promise(r2 => setTimeout(r2, 5));
  assert.deepEqual(w.rows, [], 'held notifications make no row'); rigOff();
  // A Mail line: the row carries the count-only text, never the subject.
  w = rig('important', () => ({ ok: true, result: { shown: true } }));
  await speakUp(host, 'Message from Sam: the secret subject', 'due-soon', { dueInMin: 10, key: 'm1', fromMail: true, mailCount: 3 }); await new Promise(r2 => setTimeout(r2, 5));
  assert.equal(w.rows.length, 1); assert.doesNotMatch(JSON.stringify(w.rows[0]), /secret subject|Sam/, 'a Mail row is a count only'); assert.match(w.rows[0]!.inputs ?? '', /3 new emails/); assert.equal(w.rows[0]!.why.paraphrase, 'Mail is never read out unasked.');
  rigOff();
});

await provesAsync({ ...C, id: 'v6886.s3n.the_due_clocks_backups_are_rows_and_a_withdrawal_is_a_note_on_the_same_row', sourceRef: 'standing/live.recordNativeEvent' }, async () => {
  const w = rig('important', () => ({ ok: true, result: { shown: true } }));
  const m = cal('e1', 30, 'Dentist');
  await recordNativeEvent({ kind: 'scheduled', mark: m, showAt: backupAt(m), ok: true }, NOW);
  assert.equal(w.rows.length, 1); const r = w.rows[0]!;
  assert.deepEqual([r.capabilityId, r.status, r.where?.app, r.why.paraphrase, r.inputs], ['tia.notify', 'ran', 'LocAI Senses', DUE_BACKUP_WHY, dueNotice(m).slice(0, 200)]);
  assert.match(r.title, /^A notification for /); assert.equal(r.id, notifyEntryId(m.id, backupAt(m)));
  await recordNativeEvent({ kind: 'withdrawn', id: m.id, showAt: backupAt(m), why: WITHDRAWN_WHY.moved });
  assert.deepEqual(w.notes, [[r.id, `Withdrawn: ${WITHDRAWN_WHY.moved}`]], 'the note goes to the row the schedule made');
  await recordNativeEvent({ kind: 'withdrawn', id: 'cal:from-an-old-page', showAt: null, why: WITHDRAWN_WHY.gone });
  assert.equal(w.notes.length, 1, 'a backup whose time Senses did not give has no row to note: skipped, not guessed');
  assert.deepEqual(w.urls.filter(u => /consent/i.test(u)), []);
  rigOff();
});

g.Notification = priorNotification;
setStandingTransportForTests(null); setNativeTransportForTests(null); setNotifyActivityForTests(null);

/* ── capabilityList: reminders ── */
const entry = (id: string, o: Record<string, unknown> = {}) => ({ id, title: id === 'sense.reminders.read' ? 'Read your reminders' : id === 'sense.reminders.create' ? 'Make a reminder' : id, enabled: true, readiness: 'ready', readinessReason: '', effect: id.endsWith('create') ? 'create' : 'read', approval: { policy: id.endsWith('create') ? 'always-ask' : 'auto', source: 'test' }, ...o });
const snap = (entries: unknown[]) => ({ entries } as never);
proves({ ...C, id: 'v6886.s3n.the_capability_list_says_she_can_read_and_make_reminders_and_the_short_words_when_not', sourceRef: 'capabilities/capabilityList.fullCapabilityFacts, unavailable, PHRASE' }, () => {
  const facts = fullCapabilityFacts(snap([entry('sense.reminders.read'), entry('sense.reminders.create')]));
  const can = facts.find(f => f.id === 'lc.can')!.sentence;
  assert.ok(can.includes(PHRASE['sense.reminders.read']!) && can.includes('read Ty’s open reminders on this Mac: all, overdue, or due today'), 'OLD: reminders were not in the list, so she did not know she could read them');
  assert.ok(can.includes(`${PHRASE['sense.reminders.create']!} (Ty confirms it each time)`) && can.includes('make one reminder in Reminders from a review card Ty confirms'), 'making one is said with its each-time confirmation');
  assert.equal(facts.find(f => f.id === 'lc.unavailable'), undefined, 'both possible, so nothing is "not available"');
  // Switched off: still not in "can", and said short in "not available".
  const off = fullCapabilityFacts(snap([entry('sense.reminders.read', { enabled: false }), entry('sense.reminders.create', { readiness: 'not-set-up' })]));
  assert.doesNotMatch(off.find(f => f.id === 'lc.can')?.sentence ?? '', /reminders/, 'a switched-off capability is not offered');
  assert.match(off.find(f => f.id === 'lc.unavailable')!.sentence, /reading reminders \(switched off\)/);
  assert.deepEqual(unavailable(snap([entry('sense.reminders.read', { enabled: false }), entry('sense.reminders.create', { readiness: 'not-set-up' }), entry('sense.reminders.create2')])).map(u => [u.id, u.what, u.why]),
    [['sense.reminders.read', 'reading reminders', 'switched off'], ['sense.reminders.create', 'making reminders', 'not set up']], 'the short words, not the long titles');
  const ready = unavailable(snap([entry('sense.reminders.read', { enabled: true, readiness: 'not-ready' })])); assert.equal(ready[0]!.what, 'reading reminders'); assert.equal(ready[0]!.why, 'not ready');
});

/* ── calendarIntent: the read-back decides the tail ── */
const mod = (id: string, extra: Record<string, unknown> = {}) => ({ id, version: '1', operations: [] as string[], readiness: 'ready', readinessReason: '', permission: 'not-required', ...extra });
const inputs = (): ResolverInputs => ({ asOf: Date.now(), native: { apps: { senses: { state: 'ready', modules: [mod('calendar', { operations: ['upcoming', 'create', 'deleteCreated'], permission: { calendar: 'granted' } })] } } } as never,
  consent: { capabilities: [{ id: 'calendar-read', kind: 'standing', armed: true }] as never[] }, shortcuts: loadShortcutPrefs(), cloud: loadCloudPrefs(), reserved: {}, navigator: true });
const CAL_NOW = new Date(2026, 10, 4, 10, 0);
const brain: TaiResponder = { source: 'qwen-local', model: { requested: 'stand-in', resolved: 'stand-in' }, streaming: false, availability: async () => ({ available: true }), respond: async (text: string) => `brain: ${text}` } as unknown as TaiResponder;
const D5 = 'Please add a five-minute test event on November 5, 2026 at 2 PM.';
const calCtx = (turnId: string): TaiResponderContext => ({ turnIndex: 1, origin: 'typed', currentTurnId: turnId, sessionId: 's1' } as TaiResponderContext);

await provesAsync({ ...C, id: 'v6886.s3n.the_calendar_says_not_found_when_the_check_looked_and_did_not_find_it', sourceRef: 'calendarIntent.addEventFromWords deps.entry: unverified "Not found…" → not-found; verified → verified; else not-yet' }, async () => {
  const phase2: Phase2Record[] = [];
  resetDispatcherForTests(); setDispatchInputsForTests(inputs); resetTurnOriginsForTests(); resetActionStatesForTests();
  let hold = false;
  onCapabilityPhase2(async r => { phase2.push(r); if (hold) await new Promise(res => setTimeout(res, 250)); });
  registerCapabilityExecutor('sense.calendar.create', async (args) => ({ value: { created: true, calendar: 'Home', eventId: `ev-${String(args.title)}` }, evidence: { created: true } }));
  const review = (async (q: { args: Record<string, unknown> }) => ({ approved: true, args: q.args })) as never;
  const seen: string[] = [], reasons: string[] = [];
  const say = async (entryOf: ((id: string) => Promise<{ outcome?: string; outcomeReason?: string }>) | null, turnId: string, o: { verifyWaitMs?: number } = {}) => {
    // v6.8.8.8 s7B Gate L: the event is added by the path the on-device read and the deep brain's add_event tool both take.
    const r = await addEventFromWords(D5, calCtx(turnId), { now: () => CAL_NOW, verifyWaitMs: o.verifyWaitMs ?? 2000, review, ...(entryOf ? { entry: async (id: string) => { seen.push(id); return entryOf(id); } } : {}) });
    reasons.push(r.reason); await new Promise(res => setTimeout(res, 20)); return r.text;
  };
  const notFound = await say(async () => ({ outcome: 'unverified', outcomeReason: 'Not found on the calendar when read back.' }), 'cal-nf');
  assert.match(notFound, /^Added “Test event” in Home/); assert.match(notFound, /But when I checked, I couldn’t find it on your calendar; please look\. It’s in TIA Activity\.$/, 'OLD: an unverified check with a "Not found" reason said "I haven’t confirmed it yet"');
  assert.doesNotMatch(notFound, /I checked: it’s on your calendar/);
  assert.ok(seen.length === 1 && /^act-/.test(seen[0]!), 'the entry read is the one this create made');
  assert.match(reasons.at(-1)!, /\(read back: not-found\)\.$/);
  const other = await say(async () => ({ outcome: 'unverified', outcomeReason: 'The check could not run.' }), 'cal-other');
  assert.match(other, /I haven’t confirmed it’s on your calendar yet; TIA Activity will show the check\.$/, 'an unverified entry for another reason is not-yet: never a claim it is missing'); assert.doesNotMatch(other, /couldn’t find it/);
  assert.match(reasons.at(-1)!, /\(read back: not-yet\)\.$/);
  const verified = await say(async () => ({ outcome: 'verified' }), 'cal-ok'); assert.match(verified, / I checked: it’s on your calendar\.$/); assert.match(reasons.at(-1)!, /\(read back: verified\)\.$/);
  const none = await say(async () => { throw new Error('no entry'); }, 'cal-none'); assert.match(none, /haven’t confirmed it’s on your calendar yet/, 'an entry that cannot be read is not-yet'); assert.match(reasons.at(-1)!, /not-yet/);
  const checking = await say(async () => ({ outcome: 'checking' }), 'cal-chk'); assert.match(checking, /haven’t confirmed/);
  const reads = seen.length;
  hold = true;   // the check is still running when the wait ends
  const slow = await say(async () => ({ outcome: 'unverified', outcomeReason: 'Not found.' }), 'cal-slow', { verifyWaitMs: 5 });
  assert.match(slow, /^Added “Test event”/); assert.doesNotMatch(slow, /I checked: it’s on your calendar|couldn’t find it/, 'a check that has not finished within the wait claims nothing (the entry is not read at all if it did not finish)');
  assert.equal(seen.length, reads, 'the entry is read only after the check finished within the wait'); assert.match(reasons.at(-1)!, /\(read back: not-yet\)\.$/);
  await new Promise(res => setTimeout(res, 300));
  assert.ok(phase2.some(p => p.capability.id === 'sense.calendar.create' && p.status === 'ran'), 'each create ran through the governed dispatcher');
  resetDispatcherForTests();
});

/* ── a click on one of her notifications opens Today (the page's half) ── */
await provesAsync({ ...C, id: 'v6886.s3n.the_page_asks_for_clicks_when_it_starts_and_when_it_is_looked_at_and_opens_today_for_each_batch', sourceRef: 'standing/live.startStanding pollClicks → host.openToday; standing/client.notifyClicksPoll' }, async () => {
  const asked: string[] = [], waiting: Array<{ id: string; at: number }> = [];
  setStandingTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher/tai/standing/', ''); asked.push(path);
    const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path.startsWith('notify/clicks')) return ok({ clicks: waiting.splice(0) });
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: null });
    return ok({});
  }) as typeof fetch);
  let opened = 0; const settle = () => new Promise(r => setTimeout(r, 20));
  const stop = startStanding({ ...host, openToday: () => { opened++; } }, { startDelayMs: 600_000 });
  try {
    await settle();
    assert.equal(asked.filter(p => p.startsWith('notify/clicks')).length, 1, 'it asks at once when the standing layer starts (this also tells the launcher the page is open)');
    assert.equal(opened, 0, 'no click waiting: Today is not opened');
    waiting.push({ id: 'cal:e1', at: NOW });
    (globalThis as unknown as EventTarget).dispatchEvent(new Event('focus')); await settle();
    assert.equal(opened, 1, 'a click came back when the page got focus: Today opens');
    (globalThis as unknown as EventTarget).dispatchEvent(new Event('focus')); await settle();
    assert.equal(opened, 1, 'each click once: nothing more waiting, nothing more opened');
    waiting.push({ id: 'cal:e2', at: NOW }, { id: 'cal:e3', at: NOW });
    (document as unknown as EventTarget).dispatchEvent(new LinkedomEvent('visibilitychange') as unknown as Event); await settle();
    assert.equal(opened, 2, 'two clicks together open Today once (it is a page turn, not a count)');
    assert.deepEqual((await notifyClicksPoll(['Safari', 'Google Chrome'])).clicks, [], 'the poll names the browser(s) the page runs in');
    assert.ok(asked.some(p => /^notify\/clicks\?host=Safari&host=Google%20Chrome$/.test(p)), 'one host= per browser, encoded');
  } finally { stop(); setStandingTransportForTests(null); }
  const after = asked.length; (globalThis as unknown as EventTarget).dispatchEvent(new Event('focus')); await settle();
  assert.equal(asked.length, after, 'stopped: no listener is left asking');
});

await provesAsync({ ...C, id: 'v6886.s3n.a_clicks_body_with_no_clicks_neither_throws_nor_opens_today', sourceRef: 'standing/live.startStanding pollClicks (r?.clicks?.length, catch)' }, async () => {
  const unhandled: unknown[] = []; const onUnhandled = (e: unknown) => { unhandled.push(e); }; process.on('unhandledRejection', onUnhandled);
  const bodies: unknown[] = [{ state: 'stopped' }, null, {}, { clicks: null }]; let next = 0;
  setStandingTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher/tai/standing/', '');
    const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path.startsWith('notify/clicks')) return ok(bodies[Math.min(next++, bodies.length - 1)]);
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: null });
    return ok({});
  }) as typeof fetch);
  let opened = 0; const settle = () => new Promise(r => setTimeout(r, 20));
  const stop = startStanding({ ...host, openToday: () => { opened++; } }, { startDelayMs: 600_000 });
  try {
    await settle();
    for (let i = 0; i < 3; i++) { (globalThis as unknown as EventTarget).dispatchEvent(new Event('focus')); await settle(); }
    assert.ok(next >= 4, 'each shape of body was polled');
    assert.equal(opened, 0, 'a body with no clicks opens nothing');
    assert.deepEqual(unhandled, [], 'and rejects nothing');
  } finally { stop(); setStandingTransportForTests(null); process.off('unhandledRejection', onUnhandled); }
});

finishEvidenceSuite('v6.8.8.6 session 3 Gate N — timing carries: reconcile, Activity rows, capability list, calendar read-back');
