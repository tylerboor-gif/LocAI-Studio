// ── scripts/tai-standing/service.mjs (v6.8.7.4 Gates 5 and 6) — the launcher's routes for TAI's standing layer ──
//
// Gate 5: the Mac sense (read only), the memory governor, and quitting an app (a Commit, bound to one app).
// Gate 6 adds the heartbeat and its board to this service.
// Preferences live in one small file beside TAI's other preferences (`.locai/tai/preferences/standing.json`), on this Mac.
// Every route is guarded like the launcher's others (guardRequest); nothing here leaves this Mac.
import { createBookingService } from './booking.mjs';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readMacSense, macSenseText } from './macSense.mjs';
import { createGovernor, WORK_KINDS } from './governor.mjs';
import { createQuitApp } from './quitApp.mjs';
import { createStandingState } from './state.mjs';
import { createActionClaims } from './claims.mjs';
import { createErrandStore } from './errands.mjs';
import { createTimerStore } from './timers.mjs';   // v6.8.8.7 s4 (C1)
import { execFile as nodeExecFile } from 'node:child_process';
import { parsePower } from './macSense.mjs';
import { createNotifyClicks } from './notifyClicks.mjs';

export const STANDING_SCHEMA = 'locai-tai-standing/1';
export const SPEAK_UP = Object.freeze(['off', 'important', 'chatty']);
/* v6.8.8.6 session 6 (H5): `keepSignedIn`, the sites (https origins) Ty asked her browser to keep him signed in to. Off
   for every site unless he turns it on; her browser only; he signs in himself, she never sees or types a password. */
/** v6.8.8.7 s4 (D2): quiet hours until he sets his own: 10 pm to 8 am. `quietSet` says he chose (his times, or off). */
export const DEFAULT_QUIET_HOURS = Object.freeze({ start: '22:00', end: '08:00' });
export const DEFAULT_STANDING_PREFS = Object.freeze({ seeApps: true, speakUp: 'important', quietHours: DEFAULT_QUIET_HOURS, quietSet: false, idleWork: true, keepSignedIn: Object.freeze([]) });
const httpsOrigin = (o) => { try { const u = new URL(String(o)); return u.protocol === 'https:' && u.origin === String(o) ? u.origin : null; } catch { return null; } };
const HHMM = /^([01]?\d|2[0-3]):[0-5]\d$/;
/** Gate 6: heavy idle work waits for this much time since Ty last used the keyboard or mouse. */
export const IDLE_MIN_MS = 120_000;
export const BATTERY_MIN_PERCENT = 30;
/** `ioreg -c IOHIDSystem` → HIDIdleTime in ms (nanoseconds in the output), or null. */
export function parseHidIdle(text) { const m = /"HIDIdleTime"\s*=\s*(\d+)/.exec(String(text ?? '')); return m ? Math.round(Number(m[1]) / 1e6) : null; }

/** Only known, well-typed values; anything else falls back to the default. */
export function sanitizeStandingPrefs(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  return {
    seeApps: typeof r.seeApps === 'boolean' ? r.seeApps : DEFAULT_STANDING_PREFS.seeApps,
    speakUp: SPEAK_UP.includes(r.speakUp) ? r.speakUp : DEFAULT_STANDING_PREFS.speakUp,
    idleWork: typeof r.idleWork === 'boolean' ? r.idleWork : DEFAULT_STANDING_PREFS.idleWork,
    keepSignedIn: Array.isArray(r.keepSignedIn) ? [...new Set(r.keepSignedIn.map(httpsOrigin).filter(Boolean))].slice(0, 20) : [],
    quietHours: r.quietHours && typeof r.quietHours === 'object' && HHMM.test(r.quietHours.start) && HHMM.test(r.quietHours.end) && r.quietHours.start !== r.quietHours.end ? { start: r.quietHours.start, end: r.quietHours.end } : r.quietSet === true ? null : { ...DEFAULT_QUIET_HOURS },
    quietSet: r.quietSet === true,
  };
}

export function createStandingPrefs({ dir }) {
  const file = join(dir, 'standing.json');
  let cache = null;
  function load() {
    if (cache) return cache;
    try { const doc = JSON.parse(readFileSync(file, 'utf8')); cache = sanitizeStandingPrefs(doc?.schema === STANDING_SCHEMA ? doc.prefs : null); }
    catch { cache = { ...DEFAULT_STANDING_PREFS }; }
    return cache;
  }
  function save(patch) {
    const next = sanitizeStandingPrefs({ ...load(), ...(patch && typeof patch === 'object' ? patch : {}) });
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    const tmp = `${file}.tmp-${process.pid}`;
    writeFileSync(tmp, JSON.stringify({ schema: STANDING_SCHEMA, prefs: next }, null, 2));
    renameSync(tmp, file);
    cache = next;
    return next;
  }
  return { load, save };
}

export function createStandingService({ prefsDir, booking = null, health = null, pocket = null, guardRequest, readBoundedJson, ownPids = () => [], execFile, statfs, platform = process.platform, now = () => Date.now(), onBoard = () => {}, pageUrl, log = () => {} } = {}) {
  const prefs = createStandingPrefs({ dir: prefsDir });
  const state = createStandingState({ dir: prefsDir, now });
  const claims = createActionClaims({ dir: prefsDir, now });
  const errands = createErrandStore({ dir: prefsDir, now });   // v6.8.8.6 session 5A (F1)
  const timers = createTimerStore({ dir: prefsDir, now });   // v6.8.8.7 s4 (C1): his timers, kept across a reload
  // v6.8.8.6 session 5B (G1–G4): an errand's booking on the practice site (null: not offered here, e.g. the Linux launcher).
  // v6.8.8.6 session 6: on any booking site she knows (H1), with his per-site "keep me signed in" (H5).
  const bookings = booking ? createBookingService({ dir: prefsDir, now, keepSignedIn: (origin) => prefs.load().keepSignedIn.includes(origin), ...booking }) : null;
  const exec = execFile ?? nodeExecFile;
  const run = (cmd, args) => new Promise((resolve) => { try { exec(cmd, args, { timeout: 3000, maxBuffer: 1 << 20 }, (err, out) => resolve(err ? '' : String(out ?? ''))); } catch { resolve(''); } });
  /** Gate 6: may heavy idle work run now (the launcher's half: the Mac idle two minutes, memory normal, on power or above
   *  30% battery)? The page adds the other half: no conversation. */
  async function idleCheck(kind = 'idle') {
    const [hid, batt, level] = await Promise.all([platform === 'darwin' ? run('ioreg', ['-c', 'IOHIDSystem', '-d', '4']) : Promise.resolve(''), platform === 'darwin' ? run('pmset', ['-g', 'batt']) : Promise.resolve(''), governor.refresh()]);
    const macIdleMs = parseHidIdle(hid), power = parsePower(batt);
    const why = [];
    if (macIdleMs == null) why.push('how long the Mac has been idle is not measured'); else if (macIdleMs < IDLE_MIN_MS) why.push('you used the Mac in the last two minutes');
    if (governor.heldNow(kind)) why.push(`memory pressure is ${level}`);   // `apple` work waits only under critical (Ty's answer 5)
    if (power.source === 'battery' && (power.batteryPercent ?? 0) <= BATTERY_MIN_PERCENT) why.push(`the battery is at ${power.batteryPercent ?? '?'}%`);
    return { ok: why.length === 0, macIdleMs, pressure: level, power, ...(why.length ? { why: `Waiting: ${why.join('; ')}.` } : {}) };
  }
  const sense = (seeApps = prefs.load().seeApps, hostApps = []) => readMacSense({ seeApps, health, ownPids: ownPids(), hostApps, ...(execFile ? { execFile } : {}), ...(statfs ? { statfs } : {}), platform, now });
  const governor = createGovernor({
    now,
    readPressure: async () => (health?.sample ? (await health.sample())?.memoryPressure : 'unknown'),
    release: async () => (pocket?.releaseIdle ? pocket.releaseIdle() : []),
    largestApps: async () => { const p = prefs.load(); if (!p.seeApps) return []; const r = await sense(true); return r.topByMemory.filter((a) => !a.ours).map((a) => a.name); },
    notify: (n) => { state.note({ kind: 'governor', at: n.at, text: `Memory is very tight, so TIA let go of her own idle parts${n.released?.length ? ` (${n.released.join(', ')})` : ''}.${n.apps?.length ? ` Using the most memory: ${n.apps.join(', ')}.` : ''}`, why: 'memory pressure critical' }); onBoard({ kind: 'governor', ...n }); },
  });
  const quit = createQuitApp({ ...(execFile ? { execFile } : {}), now });
  // v6.8.8.6 session 3 (Gate N): a click on one of TIA's notifications opens Today (notifyClicks.mjs says how it travels).
  const notifyClicks = createNotifyClicks({ now, platform, log, ...(pageUrl ? { pageUrl } : {}), ...(execFile ? { execFile } : {}) });

  let onPhone = null;
  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/standing/')) return false;
    const mutating = req.method === 'POST';
    const g = guardRequest(req, mutating ? { mutating: true } : undefined); if (!g.ok) { json(g.code, { error: g.error }); return true; }
    const p = url.pathname.slice('/tai/standing/'.length);
    const body = mutating ? (await readBoundedJson(req, p === 'errand' ? 32768 : 8192)).body ?? {} : {};   // an errand record is larger
    try {
      if (p === 'prefs') { json(200, mutating ? prefs.save(body) : prefs.load()); return true; }
      if (p === 'mac' && !mutating) { const r = await sense(undefined, url.searchParams.getAll('host')); json(200, { ...r, text: macSenseText(r) }); return true; }   // 2B: the page's own browser
      if (p === 'governor' && !mutating) { await governor.refresh(url.searchParams.get('fresh') === '1'); json(200, governor.state()); return true; }
      if (p === 'governor/may-run' && mutating) { json(200, await governor.mayRunHeavyIdle(WORK_KINDS.includes(body.kind) ? body.kind : 'idle')); return true; }
      if (p === 'quit/ask' && mutating) {
        if (!prefs.load().seeApps) { json(409, { ok: false, code: 'apps-hidden', error: 'Let TIA see which apps are running is off.' }); return true; }
        json(200, await quit.ask(String(body.app ?? '').slice(0, 80))); return true;
      }
      if (p === 'state') { json(200, mutating ? state.patch(body) : state.load()); return true; }
      // v6.8.8.6 session 2 (Gate A5): one claim per action that changes something, across windows and restarts.
      if (p === 'claim' && mutating) { const r = claims.claim(body); json(r.ok || r.existing ? 200 : 422, r); return true; }
      if (p === 'claim/finish' && mutating) { const r = claims.finish(body); json(r.ok ? 200 : 422, r); return true; }
      if (p === 'claim' && !mutating) { json(200, { claim: claims.read(url.searchParams.get('id') ?? '') }); return true; }
      // v6.8.8.6 session 5A (F1): errands. GET errands: every record, newest first; GET errand?id=; POST errand {errand,
      // baseRev?}: save one (replaced by id); POST errand/close {id, outcome}: closed stays closed.
      if (p === 'errands' && !mutating) { json(200, { errands: errands.list() }); return true; }
      if (p === 'errand' && !mutating) { json(200, { errand: errands.get(url.searchParams.get('id') ?? '') }); return true; }
      if (p === 'errand' && mutating) { const r = errands.save(body); json(r.ok ? 200 : r.code, r); return true; }
      // v6.8.8.7 s4 (C1): timers. GET timers: every one not yet rung, soonest first; POST timer {seconds, label?} (at most
      // five); POST timer/cancel {id? | label?}; POST timer/rung {id} (the page rang it).
      if (p === 'timers' && !mutating) { json(200, { timers: timers.list(), at: now() }); return true; }
      if (p === 'timer' && mutating) { const r = timers.set(body); json(r.ok ? 200 : r.code, r); return true; }
      if (p === 'timer/cancel' && mutating) { const r = timers.cancel(body); json(r.ok ? 200 : r.code, r); return true; }
      if (p === 'timer/rung' && mutating) { json(200, timers.rung(String(body?.id ?? ''))); return true; }
      // v6.9 session 6 (A3): POST errand/question {id, question|null}: what she asked him about it, kept with it until it is answered.
      if (p === 'errand/question' && mutating) { const r = errands.ask(body.id, body.question ?? null); json(r.ok ? 200 : r.code, r); return true; }
      if (p === 'errand/close' && mutating) { const r = errands.close(body.id, body.outcome, body.by); json(r.ok ? 200 : r.code, r); return true; }
      // v6.8.8.6 session 5B (G1–G4), session 6 (H1–H8): the booking. POST booking/start {errandId, site?, in, out, inTime?,
      // outTime?, lot?, plate?, goal?, scenario?}; POST booking/yes {id, digest}; booking/provide {id, values}; booking/go-on
      // {id}; booking/paid {id}; booking/email {id, email}; booking/check, booking/stop, booking/show {id}; GET booking?id=;
      // GET bookings. A commit press happens only in booking/yes, once, for the step he was shown (digest), on that site.
      if (p.startsWith('booking')) {
        if (!bookings) { json(503, { ok: false, code: 'booking-off', error: 'Bookings run on a Mac launcher only.' }); return true; }
        if (p === 'bookings' && !mutating) { json(200, { bookings: bookings.list() }); return true; }
        // v6.9 s5: his yes came from a paired phone. It presses nothing; the step comes up there for Face ID (remote/link-bookings.mjs, given by the launcher).
        if (p === 'booking/phone' && mutating) { json(200, onPhone ? await onPhone(String(body.id ?? ''), String(body.device ?? '')) : { ok: false, why: 'not-here' }); return true; }
        if (p === 'booking' && !mutating) { json(200, { booking: bookings.get(url.searchParams.get('id') ?? '') }); return true; }
        const op = { 'booking/start': bookings.start, 'booking/yes': bookings.yes, 'booking/provide': bookings.provide, 'booking/go-on': bookings.goOn, 'booking/paid': bookings.paid, 'booking/email': bookings.email,
          'booking/check': bookings.check, 'booking/stop': bookings.stop, 'booking/show': bookings.show }[p];
        if (op && mutating) { const r = await op(body); json(r.ok ? 200 : r.code ?? 500, r); return true; }
      }
      if (p === 'board' && mutating) { const b = state.note(body); json(b ? 200 : 422, b ?? { error: 'Not kept: a board note needs text, and a Mail note is a count only.' }); return true; }
      if (p === 'count' && mutating) { const c = state.count(String(body.name ?? '')); json(c ? 200 : 422, c ?? { error: 'Unknown counter.' }); return true; }
      if (p === 'notify/clicks' && !mutating) { json(200, notifyClicks.poll(url.searchParams.getAll('host'))); return true; }
      if (p === 'idle' && !mutating) { json(200, await idleCheck(url.searchParams.get('kind') === 'apple' ? 'apple' : 'idle')); return true; }
      if (p === 'quit/confirm' && mutating) { json(200, await quit.confirm(String(body.approvalId ?? ''), typeof body.app === 'string' ? body.app : undefined)); return true; }
      if (p === 'quit/decline' && mutating) { json(200, { ok: true, declined: quit.decline(String(body.approvalId ?? '')) }); return true; }
      json(404, { error: 'Unknown standing route.' }); return true;
    } catch (e) { json(500, { error: String(e?.message ?? e).slice(0, 160) }); return true; }
  }
  return { handle, /** (id, device) → what came of bringing a booking's step up on that phone */ bookingsOnPhone: (f) => { onPhone = f; }, prefs, sense, governor, quit, state, claims, errands, timers, bookings, idleCheck, notifyClicks };
}
