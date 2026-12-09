// v6.8.8.7 session 4, Gates C1, D2 and D3 (launcher side): his timers (the store and its four routes), quiet hours with their
// default and his own choice (quietSet), and the "Hey TIA" standing consent. Real createTimerStore, createStandingService and
// createConsentLedger in temp folders; every clock is a variable the test moves (nothing reads today's date). $0, no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createTimerStore, sanitizeTimer, timerNamed, TIMERS_MAX, TIMER_MIN_S, TIMER_MAX_S, TIMER_STALE_MS, TIMERS_SCHEMA } from './timers.mjs';
import { createStandingService, sanitizeStandingPrefs, DEFAULT_STANDING_PREFS, DEFAULT_QUIET_HOURS } from './service.mjs';
import { createConsentLedger, CONSENT_CAPABILITIES } from '../tai-native/consent.mjs';

const T0 = Date.UTC(2031, 0, 6, 9, 0, 0);   // a made-up morning
let now = T0;
const clock = (t) => { now = t; };
const store = (dir = mkdtempSync(join(tmpdir(), 'timers-'))) => { now = T0; return { dir, s: createTimerStore({ dir, now: () => now }) }; };

test('C1 set: whole seconds from 5 seconds to 24 hours; a label of at most 40 characters on one line; the timer is kept on this Mac', () => {
  const { dir, s } = store();
  assert.equal(s.set({ seconds: TIMER_MIN_S - 1 }).ok, false, 'under 5 seconds is refused'); assert.equal(s.set({ seconds: TIMER_MIN_S - 1 }).code, 422);
  assert.equal(s.set({ seconds: TIMER_MAX_S + 1 }).ok, false, 'over 24 hours is refused'); assert.equal(s.set({ seconds: 'soon' }).ok, false); assert.equal(s.set({}).ok, false); assert.equal(s.set(null).ok, false);
  assert.equal(s.list().length, 0, 'a refusal keeps nothing');
  const a = s.set({ seconds: 600.4, label: '  Tea \n\t time  ' });
  assert.equal(a.ok, true); assert.equal(a.timer.endsAt - a.timer.setAt, 600_000, 'rounded to whole seconds'); assert.equal(a.timer.setAt, T0); assert.equal(a.timer.label, 'Tea time', 'one line, trimmed');
  assert.match(a.timer.id, /^timer-[a-z0-9]{6,24}$/);
  assert.equal(s.set({ seconds: TIMER_MIN_S }).ok, true, 'exactly 5 seconds is allowed'); assert.equal(s.set({ seconds: TIMER_MAX_S }).ok, true, 'exactly 24 hours is allowed');
  const long = s.set({ seconds: 60, label: 'x'.repeat(100) }); assert.equal(long.timer.label.length, 40, 'a label is cut to 40 characters');
  assert.equal(JSON.parse(readFileSync(join(dir, 'timers.json'), 'utf8')).schema, TIMERS_SCHEMA); assert.equal(JSON.parse(readFileSync(join(dir, 'timers.json'), 'utf8')).timers.length, 4);
  assert.equal(createTimerStore({ dir, now: () => now }).list().length, 4, 'a new store on the same folder (a reload, a restart) reads them');
});

test('C1 limit: at most five run at once; the sixth is refused with the list, and cancelling one makes room', () => {
  const { s } = store();
  for (let i = 0; i < TIMERS_MAX; i++) assert.equal(s.set({ seconds: 60 * (i + 1), label: `t${i}` }).ok, true);
  const sixth = s.set({ seconds: 30, label: 'sixth' });
  assert.equal(sixth.ok, false); assert.equal(sixth.code, 409); assert.match(sixth.error, /Five timers are already running/); assert.equal(sixth.timers.length, 5);
  assert.deepEqual(s.list().map(t => t.label), ['t0', 't1', 't2', 't3', 't4'], 'soonest first');
  assert.equal(s.cancel({ label: 't2' }).ok, true); assert.equal(s.set({ seconds: 30, label: 'sixth' }).ok, true, 'room again');
  assert.deepEqual(s.list().map(t => t.label), ['sixth', 't0', 't1', 't3', 't4']);
});

test('C1 cancel: by id, by its label (case ignored, a part of it is enough when one matches), or the only one; with several and nothing to tell them apart it asks which', () => {
  const { s } = store();
  assert.deepEqual([s.cancel({}).ok, s.cancel({}).code, s.cancel({}).error], [false, 404, 'No timer is running.'], 'nothing running');
  const tea = s.set({ seconds: 300, label: 'Tea' }).timer, pasta = s.set({ seconds: 900, label: 'Pasta water' }).timer;
  const ask = s.cancel({}); assert.equal(ask.ok, false); assert.equal(ask.code, 409); assert.equal(ask.error, 'Which timer?'); assert.deepEqual(ask.timers.map(t => t.id), [tea.id, pasta.id], 'the list comes back so she can ask');
  assert.equal(s.cancel({ label: 'nothing like it' }).ok, false, 'a label that matches none is not guessed');
  assert.equal(s.list().length, 2, 'a refusal cancels nothing');
  const byLabel = s.cancel({ label: 'PASTA' }); assert.equal(byLabel.ok, true); assert.equal(byLabel.cancelled.id, pasta.id); assert.deepEqual(s.list().map(t => t.id), [tea.id]);
  const only = s.cancel({}); assert.equal(only.ok, true); assert.equal(only.cancelled.id, tea.id, 'the only one needs no name'); assert.equal(s.list().length, 0);
  const a = s.set({ seconds: 100, label: 'a' }).timer; s.set({ seconds: 200, label: 'ab' });
  assert.equal(s.cancel({ label: 'a' }).ok, false, 'two labels contain "a" and it is not one of them exactly: asks'); assert.equal(s.cancel({ id: a.id }).ok, true, 'by id is exact'); assert.equal(s.cancel({ id: 'timer-nosuchtimer' }).ok, false);
  assert.equal(timerNamed([{ id: 'timer-aaaaaa', label: 'tea' }], { label: 'tea' }).id, 'timer-aaaaaa');
});

test('C1 rung: the page marks a timer rung and it is gone; one that ended while no page was open is kept to ring late, then dropped after 12 hours', () => {
  const { s } = store();
  const a = s.set({ seconds: 60, label: 'late' }).timer, b = s.set({ seconds: 3600, label: 'later' }).timer;
  clock(T0 + 90_000);   // a ended 30 s ago and no page read it
  assert.deepEqual(s.list().map(t => t.id), [a.id, b.id], 'kept until a page reads it, so it rings late, once');
  assert.deepEqual(s.rung(a.id).timers.map(t => t.id), [b.id], 'rung: gone from the list');
  assert.deepEqual(s.rung(a.id).timers.map(t => t.id), [b.id], 'marking it twice changes nothing'); assert.equal(s.rung('timer-nosuchone').ok, true);
  clock(T0 + 3600_000 + TIMER_STALE_MS - 1); assert.deepEqual(s.list().map(t => t.id), [b.id], 'just under 12 hours after its end: still kept');
  clock(T0 + 3600_000 + TIMER_STALE_MS); assert.deepEqual(s.list().map(t => t.id), [], 'twelve hours after its end it is dropped: no ring days later');
});

test('C1 sanitize: a damaged file turns nothing on; a timer with a bad id or times is dropped', () => {
  const dir = mkdtempSync(join(tmpdir(), 'timers-bad-')); now = T0;
  const s = createTimerStore({ dir, now: () => now });
  assert.deepEqual(s.list(), [], 'no file'); assert.equal(s.exists(), false);
  writeFileSync(join(dir, 'timers.json'), '{ not json'); assert.deepEqual(s.list(), [], 'damaged');
  writeFileSync(join(dir, 'timers.json'), JSON.stringify({ schema: 'something/else', timers: [{ id: 'timer-abcdef', setAt: T0, endsAt: T0 + 5000 }] })); assert.deepEqual(s.list(), [], 'another schema');
  assert.equal(sanitizeTimer({ id: '../x', setAt: T0, endsAt: T0 + 5000 }), null); assert.equal(sanitizeTimer({ id: 'timer-abcdef', setAt: T0, endsAt: T0 }), null, 'ends before it starts');
  assert.equal(sanitizeTimer({ id: 'timer-abcdef', setAt: T0, endsAt: T0 + 25 * 3600_000 }), null, 'longer than 24 hours'); assert.equal(sanitizeTimer({ id: 'timer-abcdef', setAt: 'x', endsAt: 1 }), null);
  assert.deepEqual(sanitizeTimer({ id: 'timer-abcdef', setAt: T0, endsAt: T0 + 5000, label: 'a\nb', extra: 1 }), { id: 'timer-abcdef', label: 'a b', setAt: T0, endsAt: T0 + 5000 }, 'only its four fields');
});

function service(dir, o = {}) {
  now = T0;
  const svc = createStandingService({ prefsDir: dir, now: () => now, health: { sample: async () => ({}) }, guardRequest: (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' }), readBoundedJson: async (req) => ({ body: req.body }), platform: 'darwin', ...o });
  const call = async (method, path, body, headers = { 'x-locai-client': 'locai-app' }) => { let out; await svc.handle(new URL(`http://x/tai/standing/${path}`), { method, headers, body }, (code, b) => { out = { code, body: b }; }); return out; };
  return { svc, call };
}

test('C1 routes: GET timers, POST timer, POST timer/cancel, POST timer/rung, behind the app header; refusals carry their code', async () => {
  const { call } = service(mkdtempSync(join(tmpdir(), 'timers-svc-')));
  assert.equal((await call('GET', 'timers', undefined, {})).code, 403, 'guarded: the app header is needed'); assert.equal((await call('POST', 'timer', { seconds: 60 }, {})).code, 403);
  assert.deepEqual((await call('GET', 'timers')).body, { timers: [], at: T0 }, 'the launcher says what time it is, so the page can show the same end');
  const set = await call('POST', 'timer', { seconds: 600, label: 'tea' }); assert.equal(set.code, 200); assert.equal(set.body.timer.label, 'tea');
  assert.equal((await call('POST', 'timer', { seconds: 1 })).code, 422);
  assert.deepEqual((await call('GET', 'timers')).body.timers.map(t => t.id), [set.body.timer.id]);
  await call('POST', 'timer', { seconds: 700, label: 'bread' });
  assert.equal((await call('POST', 'timer/cancel', {})).code, 409, 'two running and no name: which one?'); assert.equal((await call('POST', 'timer/cancel', {})).body.timers.length, 2);
  const cancelled = await call('POST', 'timer/cancel', { label: 'bread' }); assert.equal(cancelled.code, 200); assert.equal(cancelled.body.cancelled.label, 'bread');
  const rung = await call('POST', 'timer/rung', { id: set.body.timer.id }); assert.equal(rung.code, 200); assert.deepEqual(rung.body.timers, []);
  assert.equal((await call('POST', 'timer/cancel', {})).code, 404, 'none left');
  for (let i = 0; i < 5; i++) await call('POST', 'timer', { seconds: 100 + i }); assert.equal((await call('POST', 'timer', { seconds: 50 })).code, 409, 'the sixth');
});

test('D2 quiet hours: 10 pm to 8 am until he sets his own; his times are kept as his; turned off with no times stays off; a bad pair is the default, not off', () => {
  assert.deepEqual(DEFAULT_QUIET_HOURS, { start: '22:00', end: '08:00' }); assert.equal(DEFAULT_STANDING_PREFS.quietSet, false); assert.deepEqual(DEFAULT_STANDING_PREFS.quietHours, DEFAULT_QUIET_HOURS);
  assert.deepEqual(sanitizeStandingPrefs({}).quietHours, DEFAULT_QUIET_HOURS, 'nothing set: the default'); assert.equal(sanitizeStandingPrefs({}).quietSet, false);
  assert.deepEqual(sanitizeStandingPrefs(null).quietHours, DEFAULT_QUIET_HOURS);
  assert.deepEqual(sanitizeStandingPrefs({ quietHours: { start: '23:30', end: '06:45' }, quietSet: true }), { ...DEFAULT_STANDING_PREFS, quietHours: { start: '23:30', end: '06:45' }, quietSet: true });
  const off = sanitizeStandingPrefs({ quietHours: null, quietSet: true }); assert.equal(off.quietHours, null, 'he turned it off: off'); assert.equal(off.quietSet, true);
  assert.deepEqual(sanitizeStandingPrefs({ quietHours: null }).quietHours, DEFAULT_QUIET_HOURS, 'null without his say (an old file) is the default, not off');
  for (const bad of [{ start: '25:00', end: '06:00' }, { start: '22:00', end: '22:00' }, { start: 'x', end: 'y' }, 'night']) assert.deepEqual(sanitizeStandingPrefs({ quietHours: bad }).quietHours, DEFAULT_QUIET_HOURS, `${JSON.stringify(bad)}: not his times, so the default`);
  assert.equal(sanitizeStandingPrefs({ quietSet: 'yes' }).quietSet, false, 'only true is his say');
  assert.ok(Object.isFrozen(DEFAULT_QUIET_HOURS) && DEFAULT_QUIET_HOURS !== sanitizeStandingPrefs({}).quietHours, 'a fresh copy each time: no one edits the shared default');
});

test('D2 routes: a fresh Mac reads the default; setting his times and turning it off are kept across a restart', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'quiet-svc-')); const a = service(dir);
  assert.deepEqual((await a.call('GET', 'prefs')).body.quietHours, DEFAULT_QUIET_HOURS); assert.equal((await a.call('GET', 'prefs')).body.quietSet, false);
  assert.deepEqual((await a.call('POST', 'prefs', { seeApps: false })).body.quietHours, DEFAULT_QUIET_HOURS, 'another setting leaves it the default');
  const own = await a.call('POST', 'prefs', { quietHours: { start: '23:00', end: '07:00' }, quietSet: true }); assert.deepEqual(own.body.quietHours, { start: '23:00', end: '07:00' }); assert.equal(own.body.quietSet, true);
  assert.deepEqual((await service(dir).call('GET', 'prefs')).body.quietHours, { start: '23:00', end: '07:00' }, 'kept on this Mac');
  const off = await a.call('POST', 'prefs', { quietHours: null, quietSet: true }); assert.equal(off.body.quietHours, null);
  assert.equal((await service(dir).call('GET', 'prefs')).body.quietHours, null, 'off stays off after a restart');
});

test('D3 consent: "hey-tia" is a standing consent that can be kept, is off until he says yes, and ends when he turns it off', () => {
  const cap = CONSENT_CAPABILITIES['hey-tia']; assert.ok(cap, 'declared'); assert.equal(cap.kind, 'standing'); assert.ok(!cap.defaultArmed, 'never on by default');
  const root = mkdtempSync(join(tmpdir(), 'heytia-')); const ledger = createConsentLedger({ selfRoot: root });
  const row = (l) => l.state().find(c => c.id === 'hey-tia');
  assert.equal(row(ledger).armed, false, 'off until he says yes');
  assert.equal(ledger.arm('hey-tia', { standing: true }).ok, true); assert.equal(row(ledger).armed, true); assert.equal(row(ledger).standing, true, 'kept, not for 30 minutes');
  assert.equal(row(ledger).expiresAt, null, 'it does not end at the end of the day: the ledger only holds his choice');
  assert.equal(row(createConsentLedger({ selfRoot: root })).armed, true, 'kept across a restart of the launcher'); assert.ok(existsSync(join(root, '.locai', 'tai', 'consent', 'standing.json')));
  assert.equal(ledger.arm('ambient-listening', { standing: true }).error?.length > 0, true, 'only reading senses and his own yes can be kept: ambient listening itself still cannot');
  assert.equal(ledger.disarm('hey-tia').ok, true); assert.equal(row(ledger).armed, false); assert.equal(row(createConsentLedger({ selfRoot: root })).armed, false, 'turned off: off after a restart too');
});
