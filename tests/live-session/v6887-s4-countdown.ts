// v6.8.8.7 session 4, Gate C (C1, C2's words, C3, C5): the countdown. Real standing/timers.ts (the page's side), the real launcher
// service and timer store (scripts/tai-standing, in a temp folder) behind a stand-in transport, the real live.ts speakUp and
// startStanding, the real dispatcher with mac/commands.ts, the real command read (toolOutcome, commandOfReading) and deepTools. A stand-in
// LocAI Senses records the notifications it is asked to schedule and withdraw; the speech host is a stand-in. Every time is
// an offset from the moment a test starts or a made-up fixed morning; a timer that rings is planted to end a few tens of
// milliseconds ahead (nothing reads today's date). $0, no Mac, no model.
// Proves: C1 set/cancel/time_left through runMacCommand, the tools and the command read, with LocAI's own lines; the words
// (durationWords, clockLeft, leftLine, doneLine, fractionLeft) and the countdown list (a due mark shows as the same kind of
// countdown until it is due); C3 at zero: a chime once, her line through speakUp kind "timer" once, the timer marked rung,
// the native backup withdrawn (and scheduled for the end when the timer is read, once), a late timer says when it finished,
// stopping withdraws nothing; quiet hours never hold a timer's line or notification and still hold every other kind; the
// standing layer starts the timers; C5 the command read names the three timer commands and refuses what cannot be one.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createStandingService } from '../../scripts/tai-standing/service.mjs';
import { TIMERS_SCHEMA } from '../../scripts/tai-standing/timers.mjs';
import {
  readTimers, setTimer, cancelTimer, startTimers, chime, setTimersTransportForTests, resetTimersForTests, timersNow, countdownsNow, noteDueCountdown, fractionLeft, durationWords, clockLeft,
  doneLine, leftLine, nativeIdOf, subscribeCountdowns, countdownsRevision, TIMERS_MAX, type TaiTimer,
} from '../../src/utils/tai/standing/timers';
import { speakUp, startStanding, forgetStandingPrefs, type StandingHost } from '../../src/utils/tai/standing/live';
import { decideSpeakUp, speaksFor, inQuiet } from '../../src/utils/tai/standing/speakUp';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { setDispatchInputsForTests, resetDispatcherForTests } from '../../src/utils/tai/capabilities/dispatch';
import { DECLARED_CAPABILITIES } from '../../src/utils/tai/capabilities/declared';
import type { ResolverInputs } from '../../src/utils/tai/capabilities/resolve';
import { CLOUD_PREF_DEFAULTS } from '../../src/utils/tai/cloudPrefs';
import { loadShortcutPrefs, resetShortcutPrefsForTests } from '../../src/utils/tai/shortcutPrefs';
import { runMacCommand, commandCall, doneLine as macDoneLine, resetMacCommandsForTests, TIMER_SET_CAPABILITY, TIMER_CANCEL_CAPABILITY, type MacCommand } from '../../src/utils/tai/mac/commands';
import { timerLength, timerLabel, TIMER_MIN_MS, TIMER_MAX_MS } from '../../src/utils/tai/mac/macCommand';
import { READ_KINDS, commandTools, toolOutcome, commandOfReading } from '../../src/utils/tai/router/commandRead';
import { macCommandOf, runDeepTool, type DeepToolCall } from '../../src/utils/tai/turn/deepTools';
// v6.9.1 s1 (rule 19): the timer's three are actions of the one list's reminders_timers tool (turn/tools.ts spineTools).
import { TOOL_ACT, spineTools } from '../../src/utils/tai/turn/tools';
import { offeredActions, operationOf } from '../../src/utils/tai/turn/spine';
import { MAX_TOOLS, MAX_TOOLS_CHARS } from '../../scripts/locai-pcc-service.mjs';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const ID = (s: string) => `v6887.s4.c.${s}`;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const MIN = 60_000;
const T_FIXED = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up fixed morning for the pure words

/* ── a stand-in launcher (the real service and timer store, in a temp folder) and a stand-in LocAI Senses ── */
type Native = { op: string; id: string; body?: string; at?: string };
interface World { dir: string; svc: ReturnType<typeof createStandingService>; native: Native[]; routes: string[]; plant(label: string, endsInMs: number, lengthMs?: number): TaiTimer; stored(): TaiTimer[]; prefs: { speakUp: string; quietHours: { start: string; end: string } | null } }
function world(prefs: { speakUp?: string; quietHours?: { start: string; end: string } | null } = {}): World {
  resetTimersForTests(); resetDispatcherForTests(); resetShortcutPrefsForTests(); resetMacCommandsForTests(); forgetStandingPrefs();
  const dir = mkdtempSync(join(tmpdir(), 'countdown-'));
  const svc = createStandingService({ prefsDir: dir, health: { sample: async () => ({}) } as never, guardRequest: (req: { headers?: Record<string, string> }) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req: { body: unknown }) => ({ body: req.body }), platform: 'darwin' } as never);
  const w = { dir, svc, native: [] as Native[], routes: [] as string[], prefs: { speakUp: prefs.speakUp ?? 'important', quietHours: prefs.quietHours ?? null } } as World;
  setTimersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), method = init?.method ?? 'GET', body = init?.body ? JSON.parse(String(init.body)) : undefined;
    w.routes.push(`${method} ${path}`);
    let out: { code: number; body: unknown } | undefined;
    await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body } as never, (code: number, b: unknown) => { out = { code, body: b }; });
    return { ok: out!.code < 400, status: out!.code, json: async () => out!.body } as Response;
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'prefs') return ok({ seeApps: true, speakUp: w.prefs.speakUp, quietHours: w.prefs.quietHours });
    if (path === 'board') return ok({ id: 'n', at: 1, kind: 'notice', text: JSON.parse(String(init!.body)).text });
    if (path === 'idle') return ok({ ok: true, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
    return ok({});
  }) as typeof fetch);
  setNativeTransportForTests((async (_url: string, init?: RequestInit) => {
    const b = JSON.parse(String(init!.body)); if (b.module === 'notify') w.native.push({ op: b.op, id: b.args.id, body: b.args.body, at: b.args.at });
    return new Response(`${JSON.stringify({ t: 'result', result: b.op === 'show' ? (b.args.at ? { scheduled: true } : { shown: true }) : {}, receipt: { callId: 'c' } })}\n`);
  }) as typeof fetch);
  w.stored = () => (JSON.parse(readFileSync(join(dir, 'timers.json'), 'utf8')) as { timers: TaiTimer[] }).timers;
  w.plant = (label, endsInMs, lengthMs = 60_000) => {
    let list: TaiTimer[] = []; try { list = w.stored(); } catch { /* none yet */ }
    const endsAt = Date.now() + endsInMs, t: TaiTimer = { id: `timer-${Math.random().toString(36).slice(2, 10)}`, label, setAt: endsAt - lengthMs, endsAt };
    writeFileSync(join(dir, 'timers.json'), JSON.stringify({ schema: TIMERS_SCHEMA, timers: [...list, t] })); return t;
  };
  return w;
}
const off = () => { setTimersTransportForTests(null); setStandingTransportForTests(null); setNativeTransportForTests(null); resetTimersForTests(); forgetStandingPrefs(); };
const host = (o: Partial<StandingHost> & { said?: Array<[string, { id: string }]> } = {}): StandingHost & { said: Array<[string, { id: string }]> } => {
  const said: Array<[string, { id: string }]> = o.said ?? [];
  return { said, say: async (t: string, x: { id: string; name: string }) => { said.push([t, x]); return 'spoken' as const; }, sayInConversation: async () => false, conversation: () => ({ live: false, replyActive: false, ownerSpeaking: false }), lastStopAt: () => null, openToday: () => undefined, ...o } as never;
};

/* ── the words ── */
proves({ ...C, id: ID('the_words_are_exact_and_pure'), sourceRef: 'standing/timers.ts durationWords, clockLeft, leftLine, doneLine, fractionLeft' }, () => {
  assert.deepEqual([0, 45_000, 60_000, 90_000, 600_000, 3_600_000, 3_660_000, 7_200_000 + 120_000].map(durationWords), ['0 seconds', '45 seconds', '1 minute', '1 minute 30 seconds', '10 minutes', '1 hour', '1 hour 1 minute', '2 hours 2 minutes'], 'seconds are left out once there are hours');
  assert.equal(durationWords(-5000), '0 seconds', 'never negative');
  assert.deepEqual([598_000, 1, 0, 61_000, 3_725_000, -3000].map(clockLeft), ['9:58', '0:01', '0:00', '1:01', '1:02:05', '0:00'], 'the pill rounds up a second so it never shows 0:00 while time is left');
  const t = (label: string, endsAt: number): TaiTimer => ({ id: `timer-${label || 'x'}1234`, label, setAt: T_FIXED, endsAt });
  assert.equal(leftLine([], T_FIXED), 'No timer is running.');
  assert.equal(leftLine([t('tea', T_FIXED + 270_000)], T_FIXED), '4 minutes 30 seconds left on the tea timer.');
  assert.equal(leftLine([t('', T_FIXED + 60_000)], T_FIXED), '1 minute left on the timer.', 'a timer with no label is "the timer"');
  assert.equal(leftLine([t('tea', T_FIXED + 270_000), t('pasta', T_FIXED + 600_000)], T_FIXED), '4 minutes 30 seconds on the tea timer; 10 minutes on the pasta timer.', 'several: each');
  const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  assert.equal(doneLine(t('tea', T_FIXED), T_FIXED + 2000), 'Your tea timer is done.'); assert.equal(doneLine(t('', T_FIXED), T_FIXED), 'Your timer is done.');
  assert.equal(doneLine(t('tea', T_FIXED), T_FIXED + 90_000), 'Your tea timer is done.', 'exactly 90 seconds late is still on time');
  assert.equal(doneLine(t('tea', T_FIXED), T_FIXED + 90_001), `Your tea timer finished at ${clock(T_FIXED)}.`, 'later than that: she says when it finished, not that it just did');
  assert.equal(doneLine(t('', T_FIXED), T_FIXED + 5 * MIN), `Your timer finished at ${clock(T_FIXED)}.`);
  const c = { startedAt: T_FIXED, endsAt: T_FIXED + 10 * MIN };
  assert.deepEqual([T_FIXED - MIN, T_FIXED, T_FIXED + 5 * MIN, T_FIXED + 10 * MIN, T_FIXED + 11 * MIN].map(n => fractionLeft(c, n)), [1, 1, 0.5, 0, 0], 'full at the start, empty at the end, clamped');
  assert.equal(fractionLeft({ startedAt: 5, endsAt: 5 }, 5), 0, 'a zero length is empty, not NaN');
});

/* ── the countdowns the page knows ── */
await provesAsync({ ...C, id: ID('timers_and_a_due_mark_are_one_list_soonest_first_and_a_due_mark_goes_when_it_is_due'), sourceRef: 'standing/timers.ts countdownsNow, noteDueCountdown, readTimers, subscribeCountdowns' }, async () => {
  const w = world(); const revs: number[] = []; const un = subscribeCountdowns(() => revs.push(countdownsRevision()));
  try {
    assert.deepEqual(countdownsNow(), [], 'nothing counting down');
    const tea = w.plant('tea', 5 * MIN, 5 * MIN); w.plant('pasta', 12 * MIN, 12 * MIN);
    await readTimers(); assert.deepEqual(timersNow().map(t => t.label), ['tea', 'pasta']);
    const base = Date.now();
    noteDueCountdown({ key: 'due:cal:e1:1', title: 'Mix review', at: base - 5 * MIN, dueAt: base + 8 * MIN });
    assert.deepEqual(countdownsNow(base).map(c => [c.kind, c.label]), [['timer', 'tea'], ['due', 'Mix review'], ['timer', 'pasta']], 'one list, soonest first, kind says which it is');
    const due = countdownsNow(base).find(c => c.kind === 'due')!; assert.deepEqual([due.id, due.startedAt, due.endsAt], ['due:cal:e1:1', base - 5 * MIN, base + 8 * MIN]);
    assert.equal(fractionLeft(due, base - 5 * MIN), 1, 'full at the ten-minute mark'); assert.ok(Math.abs(fractionLeft(due, base) - 8 / 13) < 1e-9, 'and drains over its own length');
    assert.equal(countdownsNow(base + 8 * MIN).some(c => c.kind === 'due'), false, 'a due mark is gone once it is due (the event or reminder is no longer coming)');
    assert.deepEqual(countdownsNow(base + 8 * MIN).map(c => c.kind), ['timer', 'timer']);
    assert.ok(revs.length >= 2, 'a reader hears about a read and a mark'); assert.equal(tea.label, 'tea');
  } finally { un(); off(); }
});

/* ── C1: set, cancel, how long is left: the page's side ── */
await provesAsync({ ...C, id: ID('setTimer_and_cancelTimer_go_through_the_launcher_and_keep_the_list_in_step'), sourceRef: 'standing/timers.ts setTimer, cancelTimer (routes timer, timer/cancel)' }, async () => {
  const w = world();
  try {
    const bad = await setTimer(2, 'x'); assert.equal(bad.ok, false); assert.match((bad as { error: string }).error, /5 seconds to 24 hours/, 'the launcher\'s words are kept'); assert.deepEqual(timersNow(), []);
    const a = await setTimer(600, 'tea'); assert.equal(a.ok, true); if (!a.ok) return;
    assert.equal(a.timer.label, 'tea'); assert.equal(a.timer.endsAt - a.timer.setAt, 600_000); assert.deepEqual(timersNow().map(t => t.id), [a.timer.id], 'the page list follows the launcher');
    assert.deepEqual(w.stored().map(t => t.id), [a.timer.id], 'kept on this Mac, so a reload keeps it');
    const backup = w.native.filter(n => n.op === 'show'); assert.equal(backup.length, 1, 'the native notification is scheduled for the end when it is set');
    assert.equal(backup[0]!.id, nativeIdOf(a.timer)); assert.equal(backup[0]!.at, new Date(a.timer.endsAt).toISOString()); assert.equal(backup[0]!.body, 'Your tea timer is done.', 'its words are true whenever it is seen');
    await readTimers(); await readTimers(); assert.equal(w.native.filter(n => n.op === 'show').length, 1, 'reading again never schedules a second backup');
    for (let i = 1; i < TIMERS_MAX; i++) assert.equal((await setTimer(100 + i)).ok, true); const sixth = await setTimer(50); assert.equal(sixth.ok, false); assert.match((sixth as { error: string }).error, /Five timers/); assert.equal(timersNow().length, 5);
    const ask = await cancelTimer({ label: 'nothing' }); assert.equal(ask.ok, false); assert.equal((ask as { timers: TaiTimer[] }).timers.length, 5, 'the list comes back, so she can ask which');
    const gone = await cancelTimer({ id: a.timer.id }); assert.equal(gone.ok, true); assert.equal(timersNow().length, 4);
    await sleep(20); const cancels = w.native.filter(n => n.op === 'cancel'); assert.deepEqual(cancels.map(n => n.id), [nativeIdOf(a.timer)], 'cancelling withdraws its native backup, and only its');
  } finally { off(); }
});

/* ── C3: at zero ── */
await provesAsync({ ...C, id: ID('at_zero_one_chime_one_line_marked_rung_and_the_native_backup_withdrawn_and_nothing_twice'), sourceRef: 'standing/timers.ts startTimers, ring, schedule; /standing/timer/rung' }, async () => {
  const w = world(); const chimes: number[] = [], spoken: Array<[string, string]> = [];
  const stop = startTimers({ chime: () => chimes.push(Date.now()), speak: async (text, key) => { spoken.push([text, key]); return 'spoken'; } });
  try {
    await sleep(15);   // the launcher read at start: none
    const t = w.plant('tea', 120); await readTimers(); await readTimers();
    const shows = w.native.filter(n => n.op === 'show'); assert.equal(shows.length, 1, 'scheduled once for its end, however often the page reads'); assert.equal(shows[0]!.at, new Date(t.endsAt).toISOString());
    assert.equal(spoken.length, 0, 'nothing before zero'); assert.deepEqual(timersNow().map(x => x.id), [t.id]);
    await sleep(300);
    assert.equal(chimes.length, 1, 'a short sound, once'); assert.deepEqual(spoken, [['Your tea timer is done.', `timer:${t.id}`]], 'her line once, keyed to the timer');
    assert.ok(chimes[0]! >= t.endsAt - 5, 'not before its end');
    assert.deepEqual(timersNow(), [], 'gone from the page'); assert.deepEqual(w.stored(), [], 'marked rung at the launcher: gone there too'); assert.ok(w.routes.includes('POST timer/rung'));
    assert.deepEqual(w.native.filter(n => n.op === 'cancel').map(n => n.id), [nativeIdOf(t)], 'the page rang it itself, so the backup is withdrawn');
    assert.deepEqual(countdownsNow(), [], 'and it is no longer a countdown');
    await readTimers(); await sleep(60); assert.equal(chimes.length, 1); assert.equal(spoken.length, 1, 'a later read does not ring it again');
  } finally { stop(); off(); }
});

await provesAsync({ ...C, id: ID('a_timer_that_ended_while_no_page_was_open_rings_once_late_and_says_when_it_finished'), sourceRef: 'standing/timers.ts doneLine (late), startTimers → readTimers; timers.mjs keeps an unread timer' }, async () => {
  const w = world(); const late = w.plant('tea', -6 * MIN, 10 * MIN); const spoken: string[] = [];
  const stop = startTimers({ chime: () => undefined, speak: async text => { spoken.push(text); return 'spoken'; } });
  try {
    await sleep(120);
    assert.deepEqual(spoken, [`Your tea timer finished at ${new Date(late.endsAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`], 'once, late, with when it finished');
    assert.equal(w.native.filter(n => n.op === 'show').length, 0, 'an end already past schedules no backup'); assert.deepEqual(w.stored(), [], 'rung');
  } finally { stop(); off(); }
});

await provesAsync({ ...C, id: ID('stopping_rings_nothing_and_withdraws_nothing_and_a_cancelled_timer_never_rings'), sourceRef: 'standing/timers.ts startTimers (returned stop), cancelTimer' }, async () => {
  const w = world(); const spoken: string[] = [];
  const cancelled = w.plant('toast', 120), kept = w.plant('tea', 120);
  const stop = startTimers({ chime: () => undefined, speak: async text => { spoken.push(text); return 'spoken'; } });
  try {
    await sleep(30); assert.equal(timersNow().length, 2);
    assert.equal((await cancelTimer({ id: cancelled.id })).ok, true); stop();
    await sleep(300);
    assert.deepEqual(spoken, [], 'the cancelled one never rang, and the one the page stopped watching is the native backup\'s now');
    assert.deepEqual(w.native.filter(n => n.op === 'cancel').map(n => n.id), [nativeIdOf(cancelled)], 'stopping withdraws nothing: the backup still stands for the timer that is left');
    assert.deepEqual(w.stored().map(t => t.id), [kept.id], 'and the launcher still holds it, to ring late when a page opens');
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('with_no_page_ringing_a_read_still_schedules_the_backup_and_rings_nothing'), sourceRef: 'standing/timers.ts schedule (backup before ringer), ring (no ringer)' }, async () => {
  const w = world(); const t = w.plant('tea', 80);
  try {
    await readTimers(); await sleep(250);   // Today reads timers without the standing layer ringing them
    assert.equal(w.native.filter(n => n.op === 'show').length, 1, 'the notification stands for its end'); assert.deepEqual(w.stored().map(x => x.id), [t.id], 'nothing marked it rung: the page did not ring it');
  } finally { off(); }
});

proves({ ...C, id: ID('the_chime_is_two_soft_tones_and_never_throws_where_there_is_no_audio'), sourceRef: 'standing/timers.ts chime' }, () => {
  const g = globalThis as { AudioContext?: unknown }, prior = g.AudioContext; const started: number[] = []; let closed = 0, built = 0;
  try {
    g.AudioContext = undefined; assert.doesNotThrow(() => chime(), 'no audio here');
    g.AudioContext = class { currentTime = 0; destination = {}; constructor() { built++; } createOscillator() { const o = { type: '', frequency: { value: 0 }, connect: (x: unknown) => x, start: (t: number) => { started.push(t); }, stop: () => undefined }; return o; }
      createGain() { const gn = { gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: (x: unknown) => x }; return gn; } close() { closed++; return Promise.resolve(); } };
    chime(); assert.equal(built, 1); assert.equal(started.length, 2, 'two tones'); assert.ok(started[1]! > started[0]!, 'one after the other');
    g.AudioContext = class { constructor() { throw new Error('audio is blocked'); } }; assert.doesNotThrow(() => chime(), 'a blocked context never stops her line');
  } finally { g.AudioContext = prior; } void closed;
});

/* ── C3: quiet hours never hold a timer; they still hold everything else ── */
const QUIET = { start: '22:00', end: '08:00' };
const atClock = (h: number, m = 0) => new Date(2031, 0, 6, h, m);   // a made-up local night or day
proves({ ...C, id: ID('the_speak_up_decision_never_holds_a_timer_for_quiet_hours_and_holds_every_other_kind'), sourceRef: 'standing/speakUp.ts decideSpeakUp, speaksFor, inQuiet' }, () => {
  const night = atClock(23, 30), day = atClock(12);
  assert.equal(inQuiet(QUIET, night), true); assert.equal(inQuiet(QUIET, day), false);
  const base = { setting: 'important' as const, quiet: QUIET, scribing: false, replyActive: false, ownerSpeaking: false, atMac: true };
  assert.deepEqual(decideSpeakUp({ ...base, kind: 'timer', at: night }), { act: 'speak', why: 'you set a timer' }, 'a timer he set rings at night');
  for (const kind of ['set-by-ty', 'due-soon', 'suggestion', 'since-last-time', 'other', 'new-model', 'job-finished'] as const) {
    const d = decideSpeakUp({ ...base, kind, at: night, dueInMin: 5 }); assert.notEqual(d.act, 'speak', `${kind} is not spoken at night`);
    if (speaksFor({ setting: 'important', kind, atMac: true, dueInMin: 5 })) assert.deepEqual(d, { act: 'board', why: 'Quiet hours.' }, `${kind} would speak by day and waits for him in Today at night`);
  }
  assert.equal(decideSpeakUp({ ...base, kind: 'due-soon', at: day, dueInMin: 5 }).act, 'speak', 'by day the same kind is spoken: it is the hour that held it');
  assert.equal(decideSpeakUp({ ...base, kind: 'timer', at: day }).act, 'speak');
  assert.equal(decideSpeakUp({ ...base, kind: 'timer', at: night, replyActive: true }).act, 'wait', 'it waits for her to finish, as a Say does'); assert.equal(decideSpeakUp({ ...base, kind: 'timer', at: night, ownerSpeaking: true }).act, 'wait', 'and for him');
  assert.equal(decideSpeakUp({ ...base, kind: 'timer', at: night, scribing: true }).act, 'board', 'taking minutes: not spoken over');
  assert.equal(decideSpeakUp({ ...base, kind: 'timer', at: day, setting: 'off' }).act, 'board', 'with speaking up off she says nothing aloud');
  assert.equal(speaksFor({ setting: 'chatty', kind: 'timer', atMac: false }), 'you set a timer', 'whether he is at the Mac or not');
});

await provesAsync({ ...C, id: ID('speakUp_says_a_timer_at_night_and_holds_a_due_mark_and_the_timers_notification_is_never_held'), sourceRef: 'standing/live.ts speakUp → notify(kind timer)' }, async () => {
  const RealDate = Date, FIXED = atClock(23, 30).getTime();
  const fixed = () => { (globalThis as { Date: unknown }).Date = class extends RealDate { constructor(...a: unknown[]) { if (a.length) super(...(a as [number])); else super(FIXED); } static now() { return FIXED; } }; };
  const real = () => { (globalThis as { Date: unknown }).Date = RealDate; };
  const shows = (w: World) => w.native.filter(n => n.op === 'show');
  try {
    // spoken at night
    let w = world({ quietHours: QUIET }); let h = host(); fixed();
    assert.equal(await speakUp(h, 'Your tea timer is done.', 'timer', { key: 'timer:a' }), 'spoken'); assert.deepEqual(h.said.map(s => [s[0], s[1].id]), [['Your tea timer is done.', 'speakup-timer:a']]); real(); await sleep(10); assert.deepEqual(shows(w), [], 'said aloud, so no notification');
    // a due mark in the same quiet hours is held: not said, no notification
    w = world({ quietHours: QUIET }); h = host(); fixed();
    assert.equal(await speakUp(h, 'Mix review starts in 5 minutes.', 'due-soon', { key: 'due:a', dueInMin: 5 }), 'board'); real(); await sleep(10);
    assert.deepEqual(h.said, [], 'quiet hours hold it'); assert.deepEqual(shows(w), [], 'and hold its notification: it waits in Today');
    // a timer whose line cannot be said aloud at night is still shown as a notification (quiet hours never hold it)
    w = world({ quietHours: QUIET }); h = host({ say: async () => 'unavailable' }); fixed();
    assert.equal(await speakUp(h, 'Your tea timer is done.', 'timer', { key: 'timer:b' }), 'board'); real(); await sleep(10);
    assert.deepEqual(shows(w).map(n => n.body), ['Your tea timer is done.'], 'the notification is shown at night');
    // with speaking up off (she says nothing aloud) the notification of a timer he set still shows, as he asked for the timer
    w = world({ quietHours: QUIET, speakUp: 'off' }); h = host(); fixed();
    assert.equal(await speakUp(h, 'Your timer is done.', 'timer', { key: 'timer:c' }), 'board'); real(); await sleep(10);
    assert.deepEqual(h.said, []); assert.deepEqual(shows(w).map(n => n.body), ['Your timer is done.']);
    // and a due mark's notification with speaking up off and quiet hours stays held
    w = world({ quietHours: QUIET, speakUp: 'off' }); h = host(); fixed(); await speakUp(h, 'Mix review starts in 5 minutes.', 'due-soon', { key: 'due:b', dueInMin: 5 }); real(); await sleep(10); assert.deepEqual(shows(w), []);
  } finally { real(); off(); }
});

/* ── the standing layer starts the timers (chime and speakUp 'timer') ── */
await provesAsync({ ...C, id: ID('the_standing_layer_rings_his_timers_with_a_chime_and_her_line_and_stops_with_it'), sourceRef: 'standing/live.ts startStanding → startTimers({ chime, speak: speakUp kind timer })' }, async () => {
  const w = world(); const g = globalThis as { AudioContext?: unknown }, prior = g.AudioContext; let built = 0;
  g.AudioContext = class { currentTime = 0; destination = {}; constructor() { built++; } createOscillator() { return { type: '', frequency: { value: 0 }, connect: (x: unknown) => x, start: () => undefined, stop: () => undefined }; } createGain() { return { gain: { setValueAtTime: () => undefined, exponentialRampToValueAtTime: () => undefined }, connect: (x: unknown) => x }; } close() { return Promise.resolve(); } };
  const h = host(); const t = w.plant('tea', 150);
  const stop = startStanding(h, { startDelayMs: 3_600_000, briefDelayMs: 3_600_000 });
  try {
    await sleep(60); assert.equal(timersNow().length, 1, 'read at start'); assert.equal(h.said.length, 0);
    await sleep(350);
    assert.deepEqual(h.said.map(s => [s[0], s[1].id]), [['Your tea timer is done.', `speakup-timer:${t.id}`.slice(0, 80)]], 'her line once, through speakUp as a timer'); assert.equal(built, 1, 'one chime');
    assert.deepEqual(w.stored(), [], 'rung');
    stop(); const after = w.plant('late', 100); await sleep(300);
    assert.equal(h.said.length, 1, 'after stop the standing layer rings nothing more'); assert.ok(w.stored().some(x => x.id === after.id), 'the launcher keeps it for the next page');
  } finally { stop(); g.AudioContext = prior; off(); }
});

/* ── C1: the commands (the on-device read and the deep brain's tools, one runner) ── */
const inputs = (): ResolverInputs => ({ asOf: T_FIXED, native: { apps: { senses: { state: 'ready', modules: [] } } } as never, consent: { capabilities: [] } as never, shortcuts: loadShortcutPrefs(), cloud: { ...CLOUD_PREF_DEFAULTS }, reserved: {}, navigator: true });
const ctx = (sessionId = 's-1') => { const routes: Array<Record<string, any>> = [], said: string[] = []; const c = { turnIndex: 1, currentTurnId: 't-1', sessionId, onRoute: (r: Record<string, any>) => { routes.push(r); }, onText: (t: string) => { said.push(t); } } as unknown as TaiResponderContext; return { c, routes, said }; };
const SET = (minutes: number, label: string | null = null): MacCommand => ({ kind: 'set_timer', ms: Math.round(minutes * 60_000), amount: minutes, unit: 'minutes', label });   // v6.8.8.8 s3 (C1): one length, in the unit he said

proves({ ...C, id: ID('two_declared_abilities_for_the_timer_are_free_to_run_and_change_nothing_outside_locai'), sourceRef: 'capabilities/declared.ts timer.set, timer.cancel' }, () => {
  for (const id of [TIMER_SET_CAPABILITY, TIMER_CANCEL_CAPABILITY]) {
    const d = DECLARED_CAPABILITIES.find(x => x.id === id)!; assert.ok(d, `${id} is declared`);
    assert.equal(d.effect, 'configure', 'LocAI\'s own: nothing outside it changes'); assert.equal(d.egress, null); assert.equal(d.residency, 'this-mac'); assert.deepEqual(d.cost, { basis: 'free' }); assert.equal(d.modelCallable, false); assert.deepEqual(d.consentFrom, { kind: 'none-needed' }); assert.deepEqual(d.readinessFrom, { kind: 'always' });
  }
  const set = DECLARED_CAPABILITIES.find(x => x.id === TIMER_SET_CAPABILITY)!;
  assert.deepEqual((set.inputs as { fields: Array<{ name: string; required: boolean }> }).fields.map(f => [f.name, f.required]), [['seconds', true], ['label', false]], 'v6.8.8.8 s3 (C1): the executor takes seconds (was minutes)');
});

await provesAsync({ ...C, id: ID('set_timer_runs_through_the_dispatcher_and_says_locais_own_line_and_the_timer_is_kept'), sourceRef: 'mac/commands.ts runMacCommand (timer.set executor), commandCall, doneLine' }, async () => {
  const w = world(); setDispatchInputsForTests(inputs);
  try {
    const a = ctx(), line = await runMacCommand(SET(10, 'tea'), a.c, 'owner-intent');
    assert.equal(line, 'Tea timer set for 10 minutes.'); assert.deepEqual(a.said, [line], 'LocAI says it, once'); assert.deepEqual(a.routes.map(r => bare(r.macCommand)), [{ kind: 'set_timer', outcome: 'done', by: 'command-read' }]); assert.equal(a.routes[0]!.answeredBy, 'none');
    assert.equal(w.stored().length, 1); assert.equal(w.stored()[0]!.label, 'tea'); assert.equal(w.stored()[0]!.endsAt - w.stored()[0]!.setAt, 600_000); assert.deepEqual(timersNow().map(t => t.label), ['tea']);
    assert.equal(await runMacCommand(SET(1.5), ctx().c, 'conductor'), 'Timer set for 1.5 minutes.', 'no label: "Timer"; said in the unit he used (v6.8.8.8 s3 C1; was "1 minute 30 seconds")');
    assert.deepEqual(w.stored().map(t => t.endsAt - t.setAt).sort((x, y) => x - y), [90_000, 600_000]);
    for (let i = 0; i < 3; i++) await runMacCommand(SET(20 + i), ctx().c); const full = ctx(); const refused = await runMacCommand(SET(30, 'sixth'), full.c);
    assert.match(refused, /^Set a sixth timer for 30 minutes didn't happen: .*Five timers are already running/, 'a refusal is said, never claimed as done'); assert.equal(w.stored().length, 5); assert.equal(full.routes[0]!.macCommand.outcome, 'failed');
    assert.deepEqual(commandCall(SET(10, 'tea')), { id: TIMER_SET_CAPABILITY, args: { seconds: 600, label: 'tea' }, asked: 'Set a tea timer for 10 minutes?', what: 'Set a tea timer for 10 minutes' });
    assert.deepEqual(commandCall(SET(0.5)).args, { seconds: 30 }, 'no label: no label argument');
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('cancel_timer_by_label_or_the_only_one_asks_which_when_it_cannot_tell_and_says_none_when_none'), sourceRef: 'mac/commands.ts runMacCommand (timer.cancel executor), doneLine' }, async () => {
  const w = world(); setDispatchInputsForTests(inputs); const cancel = (label: string | null = null): MacCommand => ({ kind: 'cancel_timer', label });
  try {
    assert.equal(await runMacCommand(cancel(), ctx().c), 'No timer is running.');
    await runMacCommand(SET(10, 'tea'), ctx().c); assert.equal(await runMacCommand(cancel(), ctx().c), 'Cancelled the tea timer.', 'the only one needs no name'); assert.deepEqual(w.stored(), []); await sleep(10);
    await runMacCommand(SET(10, 'tea'), ctx().c); await runMacCommand(SET(20, 'pasta'), ctx().c);
    assert.equal(await runMacCommand(cancel(), ctx().c), 'Which one: tea, or pasta?', 'two and no name: she asks, and cancels nothing'); assert.equal(w.stored().length, 2);
    assert.equal(await runMacCommand(cancel('toast'), ctx().c), 'Which one: tea, or pasta?', 'a name that matches none is not guessed');
    assert.equal(await runMacCommand(cancel('pasta'), ctx().c), 'Cancelled the pasta timer.'); assert.deepEqual(w.stored().map(t => t.label), ['tea']);
    await runMacCommand(SET(5), ctx().c); assert.equal(await runMacCommand(cancel(), ctx().c), 'Which one: the one without a name, or tea?', 'soonest first');
    assert.deepEqual(commandCall(cancel('tea')), { id: TIMER_CANCEL_CAPABILITY, args: { label: 'tea' }, asked: 'Cancel the tea timer?', what: 'Cancel the tea timer' });
    assert.equal(macDoneLine(cancel(), { ok: true, timer: {} }), 'Cancelled the timer.');
  } finally { off(); }
});

await provesAsync({ ...C, id: ID('time_left_is_read_from_the_launcher_and_said_at_once_as_a_read'), sourceRef: 'mac/commands.ts runMacCommand (time_left) → readTimers, leftLine' }, async () => {
  const w = world(); setDispatchInputsForTests(inputs);
  try {
    assert.equal(await runMacCommand({ kind: 'time_left' }, ctx().c), 'No timer is running.');
    const t = w.plant('tea', 270_000, 600_000); const a = ctx(); const now = t.endsAt - 270_000;
    assert.equal(await runMacCommand({ kind: 'time_left' }, a.c, 'owner-intent', { now: () => now }), '4 minutes 30 seconds left on the tea timer.', 'the timer is read from the launcher, not remembered');
    assert.deepEqual(a.routes.map(r => bare(r.macCommand)), [{ kind: 'time_left', outcome: 'done', by: 'command-read' }]); assert.ok(w.routes.includes('GET timers'));
    const { dispatchLog } = await import('../../src/utils/tai/capabilities/dispatch'); assert.equal(dispatchLog().filter(e => /timer/.test(e.id)).length, 0, 'a read of LocAI\'s own list goes through no capability and asks no one');
  } finally { off(); }
});

proves({ ...C, id: ID('the_command_read_names_the_three_timer_commands_and_refuses_what_cannot_be_one'), sourceRef: 'router/commandRead.ts READ_KINDS, commandTools (timer), toolOutcome, commandOfReading (v6.8.8.8 s7: the timer tool); mac/macCommand.ts timerLength, timerLabel' }, () => {
  assert.ok((READ_KINDS as readonly string[]).includes('timer'), 'timer is a kind the read can name');
  const q = commandTools({}).find(t => t.name === 'timer')!, by = (n: string) => q.fields.find(x => x.name === n)! as { kind: string; description: string; choices?: string[] };
  assert.equal(q.fields.length, 4, 'a timer\'s tool has four fields'); assert.deepEqual(by('action').choices, ['set', 'cancel', 'time_left']); assert.deepEqual(by('unit').choices, ['seconds', 'minutes', 'hours']);
  assert.equal(by('amount').kind, 'string', 'asked as a string: Senses takes no number field (v6.8.8.7 s5 F2; was a number)'); assert.equal(by('label').kind, 'string'); assert.match(by('amount').description, /a minute and a half is 1\.5/);
  const cmd = (v: Record<string, unknown>) => { const r = toolOutcome('timer', v, {}).reading; return r ? commandOfReading(r) : null; };
  assert.deepEqual(cmd({ action: 'set', amount: '10', unit: 'minutes', label: 'tea' }), { kind: 'set_timer', ms: 600_000, amount: 10, unit: 'minutes', label: 'tea' });
  assert.deepEqual(cmd({ action: 'set', amount: '1.5', unit: 'minutes', label: '' }), { kind: 'set_timer', ms: 90_000, amount: 1.5, unit: 'minutes', label: null }, 'no label is null');
  assert.deepEqual(cmd({ action: 'set', amount: '25', unit: 'minutes', label: 'Pasta Timer' }), { kind: 'set_timer', ms: 1_500_000, amount: 25, unit: 'minutes', label: 'Pasta' }, 'a number as text works; the word "timer" is not part of the label');
  assert.deepEqual(cmd({ action: 'set', amount: '30', unit: 'seconds' }), { kind: 'set_timer', ms: 30_000, amount: 30, unit: 'seconds', label: null }, 'v6.8.8.8 R2/C1: the unit he said is kept: 30 seconds, not 30 minutes');
  assert.deepEqual(cmd({ action: 'set', amount: '2', unit: 'hours' }), { kind: 'set_timer', ms: 7_200_000, amount: 2, unit: 'hours', label: null }); assert.deepEqual(cmd({ action: 'set', amount: '5' }), { kind: 'set_timer', ms: 300_000, amount: 5, unit: 'minutes', label: null }, 'no unit: minutes');
  for (const amount of [0, -5, 'soon', null, undefined, 1441, Infinity, NaN, 0.05, '']) assert.equal(cmd({ action: 'set', amount, unit: 'minutes' }), null, `${String(amount)} minutes is no timer`);
  assert.equal(cmd({ action: 'set', amount: '2', unit: 'seconds' }), null, 'two seconds is under the least'); assert.equal(cmd({ action: 'set', amount: '25', unit: 'hours' }), null, 'over a day');
  assert.deepEqual(cmd({ action: 'cancel', label: 'tea' }), { kind: 'cancel_timer', label: 'tea' }); assert.deepEqual(cmd({ action: 'cancel' }), { kind: 'cancel_timer', label: null }); assert.deepEqual(cmd({ action: 'time_left' }), { kind: 'time_left' });
  assert.equal(timerLength(TIMER_MIN_MS / 1000, 'seconds')?.ms, 5000, 'five seconds is the least'); assert.equal(timerLength(TIMER_MIN_MS / 1000 - 0.001, 'seconds'), null); assert.equal(timerLength(TIMER_MAX_MS / 60_000, 'minutes')?.ms, 86_400_000, 'a day is the most'); assert.equal(timerLength(TIMER_MAX_MS / 60_000 + 1, 'minutes'), null);
  // v6.8.8.7 s5 (F2): the first decimal number of the text is the minutes ("1.5", "10 minutes", ".5"); no number, none.
  for (const [said, want] of [['1.5', 1.5], ['10 minutes', 10], [' 25 ', 25], ['.5', 0.5], ['0.25', 0.25], ['5 to 10 minutes', 5], ['12min', 12], ['1440', 1440]] as const) assert.equal(timerLength(said, 'minutes')?.amount, want, `"${said}" is ${want} minutes`);
  for (const said of ['', '  ', 'soon', 'a few', '-5', '0', '0.01', '1441', '1441 minutes', 'minutes 10', '...']) assert.equal(timerLength(said, 'minutes'), null, `"${said}" is no timer`);
  assert.deepEqual(cmd({ action: 'set', amount: '10 minutes', unit: 'minutes', label: 'tea' }), { kind: 'set_timer', ms: 600_000, amount: 10, unit: 'minutes', label: 'tea' }, 'the read\'s own string, parsed by LocAI');
  assert.equal(timerLabel('x'.repeat(60))!.length, 40); assert.equal(timerLabel('   '), null); assert.equal(timerLabel(7), null); assert.equal(timerLabel('  Tea\n timer '), 'Tea');
});

proves({ ...C, id: ID('the_deep_brains_timer_tools_are_a_shortcut_list_inside_the_launchers_bound_and_each_is_a_command'), sourceRef: 'turn/tools.ts spineTools (reminders_timers), TOOL_ACT; turn/deepTools.ts macCommandOf' }, () => {
  const list = spineTools({ shortcuts: [{ name: 'Morning Mode' }] }), json = JSON.stringify(list);
  assert.deepEqual([...offeredActions(list, 'reminders_timers')].slice(0, 3), ['set_timer', 'cancel_timer', 'time_left']);
  const tool = list.find(t => t.function.name === 'reminders_timers')!;
  assert.deepEqual([...tool.function.parameters.required], ['action'], 'only the action is required by the schema; a label is only when he said, and macCommandOf (below) refuses a timer with no length');
  assert.deepEqual([...(tool.function.parameters.properties as Record<string, { enum?: string[] }>).unit!.enum!], ['seconds', 'minutes', 'hours']);
  assert.ok(list.length <= MAX_TOOLS, 'no more than the launcher passes on'); assert.ok(json.length <= MAX_TOOLS_CHARS, `${json.length} characters`);
  assert.deepEqual(operationOf('reminders_timers', { action: 'set_timer', amount: 10, unit: 'minutes' }), { operation: 'set_timer', args: { amount: 10, unit: 'minutes' }, tool: 'reminders_timers' });
  for (const t of ['set_timer', 'cancel_timer', 'time_left']) assert.equal(TOOL_ACT[t], 'command');
  assert.deepEqual(macCommandOf('set_timer', { amount: 10, unit: 'minutes', label: 'tea timer' }), SET(10, 'tea')); assert.deepEqual(macCommandOf('set_timer', { amount: '5' }), SET(5), 'no unit: minutes');
  assert.deepEqual(macCommandOf('set_timer', { amount: 2, unit: 'Hours' }), { kind: 'set_timer', ms: 7_200_000, amount: 2, unit: 'hours', label: null }, 'the unit as he said it');
  for (const bad of [{}, { minutes: 10 }, { amount: 0 }, { amount: 3000 }, { amount: 'a while' }, { amount: 4, unit: 'seconds' }]) assert.equal(macCommandOf('set_timer', bad), null, JSON.stringify(bad));
  assert.deepEqual(macCommandOf('cancel_timer', {}), { kind: 'cancel_timer', label: null }); assert.deepEqual(macCommandOf('cancel_timer', { label: 'pasta' }), { kind: 'cancel_timer', label: 'pasta' }); assert.deepEqual(macCommandOf('time_left', {}), { kind: 'time_left' });
});

await provesAsync({ ...C, id: ID('a_deep_tool_call_for_a_timer_runs_through_the_one_runner_and_says_locais_line'), sourceRef: 'turn/deepTools.ts runDeepTool (set_timer, cancel_timer, time_left → runMacCommand by conductor)' }, async () => {
  const ran: Array<[MacCommand, string]> = []; const seatSaid: string[] = [];
  const seat = { respond: async (t: string) => { seatSaid.push(t); return 'seat says'; } } as unknown as TaiResponder;
  const context = { sessionId: 's-1', currentTurnId: 't-1', onRoute: () => undefined, onText: () => undefined } as unknown as TaiResponderContext;
  const mac = (async (cmds: readonly MacCommand[], _c: TaiResponderContext, by: string) => { for (const cmd of cmds) ran.push([cmd, by]); return `Ran ${cmds.map(c => c.kind).join(' then ')}.`; }) as never;   // v6.8.8.7 s5 (F6): the runner takes a list
  const call = (name: string, args: Record<string, unknown> = {}): DeepToolCall => ({ name, arguments: JSON.stringify(args) } as DeepToolCall);
  const run = (calls: DeepToolCall[], words = '') => runDeepTool({ text: 'His sentence.', words, calls, context, seat, deps: { mac } });
  assert.equal(await run([call('set_timer', { amount: 10, unit: 'minutes', label: 'tea' })]), 'Ran set_timer.'); assert.equal(await run([call('cancel_timer', { label: 'tea' })], 'Sure.'), 'Sure. Ran cancel_timer.'); assert.equal(await run([call('time_left')]), 'Ran time_left.');
  assert.deepEqual(ran, [[SET(10, 'tea'), 'conductor'], [{ kind: 'cancel_timer', label: 'tea' }, 'conductor'], [{ kind: 'time_left' }, 'conductor']]); assert.deepEqual(seatSaid, [], 'the seat is not asked again');
  ran.length = 0;
  // v6.9.1 s1: the same by the one list's tool.
  assert.equal(await run([call('reminders_timers', { action: 'set_timer', amount: 10, unit: 'minutes', label: 'tea' })]), 'Ran set_timer.'); assert.deepEqual(ran, [[SET(10, 'tea'), 'conductor']]);
  ran.length = 0; assert.equal(await run([call('set_timer', { amount: 0, unit: 'minutes' })]), 'seat says', 'a timer she cannot read is no command: the seat answers as any turn'); assert.deepEqual(ran, []);
});

finishEvidenceSuite('v6887-s4-countdown');

// v6.8.8.8 s4 (X1): the turn record now also carries `steps`; these older proofs compare the fields they always did.
function bare(m: unknown) { const { steps: _steps, ms: _ms, ...rest } = m as Record<string, unknown>; return rest; }   // v6.8.8.9 s6 (H6): the turn's time (ms) is a number, not a promise
