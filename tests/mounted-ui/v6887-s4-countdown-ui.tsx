// v6.8.8.7 session 4, Gate C (C2, C4), mounted (placement rewritten in session 5, U4: the pills sit inside the horizon at 12 o'clock): the countdown pills and the horizon's rim (TaiCountdowns, in TaiDelivery's portal inside Mini TIA's orb), the due mark as the same kind of pill, and Today's list of running timers. The real components, the real
// Mini TIA's orb), the due mark as the same kind of pill, and Today's list of running timers. The real components, the real
// standing/timers.ts and the real launcher timer store (a temp folder) behind a stand-in transport; the timers are planted to
// end a little ahead of the moment the test runs (nothing reads today's date). $0, no Mac, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createTimerStore, TIMERS_SCHEMA } from '../../scripts/tai-standing/timers.mjs';
import { TaiCountdowns, countdownPlace, countdownWords, COUNTDOWN_MARK_CLEAR } from '../../src/components/tai/TaiCountdowns';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { TaiToday } from '../../src/components/TaiToday';
import { readTimers, resetTimersForTests, setTimersTransportForTests, noteDueCountdown, timersNow, clockLeft } from '../../src/utils/tai/standing/timers';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import { setAnalystBackingForTests } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const MIN = 60_000;

/* ── the launcher's timers: the real store, a temp folder ── */
let dir = '', store: ReturnType<typeof createTimerStore>, calls: string[] = [];
const plant = (label: string, endsInMs: number, lengthMs: number) => { const endsAt = Date.now() + endsInMs, id = `timer-${Math.random().toString(36).slice(2, 10)}`; const cur = store.list(); writeFileSync(join(dir, 'timers.json'), JSON.stringify({ schema: TIMERS_SCHEMA, timers: [...cur, { id, label, setAt: endsAt - lengthMs, endsAt }] })); return id; };
const rig = () => {
  resetTimersForTests(); calls = []; dir = mkdtempSync(join(tmpdir(), 'countdown-ui-')); store = createTimerStore({ dir, now: () => Date.now() });
  setTimersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), body = init?.body ? JSON.parse(String(init.body)) : {}; calls.push(`${init?.method ?? 'GET'} ${path}`);
    const out = path === 'timers' ? { code: 200, body: { timers: store.list(), at: Date.now() } } : path === 'timer/cancel' ? (r => ({ code: r.ok ? 200 : (r as { code: number }).code, body: r }))(store.cancel(body)) : path === 'timer/rung' ? { code: 200, body: store.rung(body.id) } : { code: 404, body: {} };
    return { ok: out.code < 400, status: out.code, json: async () => out.body } as Response;
  }) as typeof fetch);
  setStandingTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === 'state') return ok({ heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [] });
    if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', quietHours: null });
    return ok({});
  }) as typeof fetch);
  globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
};
const off = () => { setTimersTransportForTests(null); setStandingTransportForTests(null); resetTimersForTests(); };
const q = (sel: string, within: ParentNode = document) => within.querySelector(sel) as HTMLElement | null, qa = (sel: string, within: ParentNode = document) => [...within.querySelectorAll(sel)] as HTMLElement[];

/* ── the pure place and words ── */
proves({ ...C, id: 'v6887.s4.c2.countdown_place_and_words_are_pure_and_exact', sourceRef: 'TaiCountdowns.tsx countdownPlace, countdownWords' }, () => {
  const mini = countdownPlace({ mini: true, orb: { left: 100, top: 200, width: 60, height: 60 } });
  // v6.8.8.7 s5 (U4, rule 19): inside the horizon at 12 o'clock, below the recording mark (was: above Mini TIA's orb, stacking upward)
  assert.deepEqual(mini, { pillX: 130, pillY: 230 - 30 + 30 * COUNTDOWN_MARK_CLEAR + 2, cx: 130, cy: 230, r: 35, mini: true }, 'inside Mini TIA\'s orb at 12 o\'clock, a little below its top; the rim just outside the orb');
  const stage = countdownPlace({ mini: false, ring: { cx: 500, cy: 400, rh: 100 } });
  assert.equal(stage.mini, false); assert.equal(stage.cx, 500); assert.equal(stage.cy, 400); assert.ok(Math.abs(stage.r - 104) < 1e-9, 'the rim sits just outside the ring'); assert.ok(Math.abs(stage.pillY - (400 - 100 + 100 * COUNTDOWN_MARK_CLEAR + 6)) < 1e-9, 'the pills start inside the ring at 12 o\'clock, below its recording mark (was: under the ring)');
  assert.ok(stage.pillY < stage.cy && stage.pillY > stage.cy - 100, 'inside the horizon, in its top half');
  const at = 1_000_000;
  assert.equal(countdownWords({ kind: 'timer', label: 'tea', endsAt: at + 252_000 }, at), 'Tea · 4:12', 'the label capitalised, the time left as a clock');
  assert.equal(countdownWords({ kind: 'timer', label: '', endsAt: at + 59_000 }, at), 'Timer · 0:59');
  assert.equal(countdownWords({ kind: 'due', label: 'Mix review', endsAt: at + 8 * MIN }, at), 'Mix review · in 8 min', 'a due mark keeps its title as written'); assert.equal(countdownWords({ kind: 'due', label: 'Pay rent', endsAt: at + 20_000 }, at), 'Pay rent · in 1 min', 'never "in 0 min"');
});

/* ── the pills and the rim ── */
await provesAsync({ ...C, id: 'v6887.s4.c2.pills_rim_and_cancel', sourceRef: 'TaiCountdowns (data-tai-countdown, data-tai-countdown-rim, data-left, data-tai-countdown-cancel) ← standing/timers.ts' }, async () => {
  rig(); const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const anchor = { mini: false as const, ring: { cx: 400, cy: 300, rh: 120 } };
  try {
    await act(async () => root.render(<TaiCountdowns anchor={anchor} />)); await settle(30);
    assert.equal(host.innerHTML, '', 'nothing counting down: nothing drawn');
    const tea = plant('tea', 90_000, 100_000); const pasta = plant('', 30 * MIN, 30 * MIN);
    await act(async () => { await readTimers(); }); await settle(30);
    const rim = q('[data-tai-countdown-rim]', host)!; assert.ok(rim, 'the rim is drawn'); assert.equal(rim.getAttribute('data-tai-countdown-rim'), tea, 'the rim drains for the soonest');
    const pills = qa('[data-tai-countdown]', host); assert.deepEqual(pills.map(p => p.getAttribute('data-tai-countdown-id')), [tea, pasta], 'one pill each, soonest first'); assert.deepEqual(pills.map(p => p.getAttribute('data-tai-countdown')), ['timer', 'timer']);
    assert.match(pills[0]!.textContent!, /^Tea · 1:\d\d×$/, 'its label and the time left'); assert.match(pills[1]!.textContent!, /^Timer · (30:0[01]|29:5\d)×$/, `no label: "Timer" (${pills[1]!.textContent})`);
    assert.equal(q('[data-tai-countdowns]', host)!.getAttribute('data-tai-countdowns'), 'stage'); assert.equal(q('[data-tai-countdowns]', host)!.getAttribute('role'), 'timer');
    const left0 = Number(rim.getAttribute('data-left')); assert.ok(left0 > 0.8 && left0 < 1, `nearly full at the start of its length: ${left0}`);
    const arc = () => q('.tai-countdown-rim-left', host)!.getAttribute('stroke-dasharray')!.split(' ').map(Number);
    const a0 = arc(), circ = 2 * Math.PI * (120 * 1.04); assert.ok(Math.abs(a0[1]! - circ) < 0.01, 'the arc is drawn on the ring\'s circumference'); assert.ok(Math.abs(a0[0]! - circ * left0) < 0.5, 'its drawn length is the fraction left');
    await act(async () => { await new Promise(r => setTimeout(r, 1250)); });
    const left1 = Number(q('[data-tai-countdown-rim]', host)!.getAttribute('data-left')); assert.ok(left1 < left0, `the rim drains: ${left0} → ${left1}`); assert.ok(arc()[0]! < a0[0]!, 'and the drawn arc is shorter');
    assert.equal(qa('[data-tai-countdown-cancel]', host).length, 2, 'a cancel on each timer');
    // a due mark is the same pill, with no cancel
    noteDueCountdown({ key: 'due:cal:e1:1', title: 'Mix review', at: Date.now() - 5 * MIN, dueAt: Date.now() + 8 * MIN + 500 }); await settle(30);
    const due = q('[data-tai-countdown="due"]', host)!; assert.ok(due, 'the ten-minute mark shows'); assert.match(due.textContent!, /^Mix review · in [78] min$/, 'words as a pill, with no ×'); assert.equal(q('[data-tai-countdown-cancel]', due), null, 'nothing to cancel: it is not a timer he set');
    assert.deepEqual(qa('[data-tai-countdown]', host).map(p => p.getAttribute('data-tai-countdown')), ['timer', 'due', 'timer'], 'sorted by when each ends');
    // cancel: the launcher is told, the pill and the rim go to the next one
    await act(async () => { q('[data-tai-countdown-cancel]', pills[0]!)!.click(); await new Promise(r => setTimeout(r, 60)); });
    assert.ok(calls.includes('POST timer/cancel')); assert.deepEqual(store.list().map(t => t.id), [pasta], 'cancelled at the launcher');
    assert.equal(q(`[data-tai-countdown-id="${tea}"]`, host), null, 'its pill is gone'); assert.equal(q('[data-tai-countdown-rim]', host)!.getAttribute('data-tai-countdown-rim'), 'due:cal:e1:1', 'the rim follows the next soonest, which is the due mark: one visual for anything counting down');
    assert.equal(q('[data-tai-countdown-cancel]', host)!.getAttribute('aria-label'), 'Cancel the timer', 'a label-less timer: no double space');
  } finally { await act(async () => root.unmount()); host.remove(); off(); }
});

/* ── beside Mini TIA's orb, through TaiDelivery's portal ── */
await provesAsync({ ...C, id: 'v6887.s4.c2.mini_tia_shows_the_pills_inside_her_orb_through_the_delivery_layer', sourceRef: 'TaiDelivery.tsx <TaiCountdowns anchor> (portal)' }, async () => {
  rig(); setAnalystBackingForTests({ load: async () => null, save: async () => undefined }); setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth'), heightWas = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 400, width: 60, height: 60, right: 160, bottom: 460, x: 100, y: 400, toJSON: () => ({}) }) as DOMRect; dock.append(orb); document.body.append(dock);
  __resetDeliveryBusForTests(); __resetWaitingForTests();
  const session = { sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null, turns: [] } as unknown as TaiSessionV1;
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiDelivery session={session} firstReadMs={0} />)); await settle(80);
    assert.equal(q('[data-tai-countdowns]'), null, 'nothing running: nothing beside her');
    plant('tea', 4 * MIN, 5 * MIN); await act(async () => { await readTimers(); }); await settle(40);
    const pills = q('[data-tai-countdowns="mini"]'); assert.ok(pills, 'beside Mini TIA'); assert.ok(pills!.classList.contains('is-inside') && pills!.classList.contains('is-mini') && !pills!.classList.contains('is-up'), 'inside her orb, at her size, stacking down (U4)'); assert.equal(pills!.getAttribute('data-tai-countdowns-at'), '12');
    assert.equal(pills!.style.left, '130px'); assert.ok(Math.abs(parseFloat(pills!.style.top) - (430 - 30 + 30 * COUNTDOWN_MARK_CLEAR + 2)) < 0.01, `inside the orb at 12 o'clock, below its top (${pills!.style.top})`); assert.ok(host.querySelector('[data-tai-countdowns]') === null, 'drawn in the delivery layer\'s portal, not inside the page');
    assert.match(q('[data-tai-countdown="timer"]')!.textContent!, /^Tea · [34]:\d\d×$/);
    const rim = q('[data-tai-countdown-rim]')!; assert.ok(Number(rim.getAttribute('data-left')) > 0.7); assert.equal(rim.style.left, `${130 - 35 - 4}px`, 'the rim is centred on the orb, just outside it');
  } finally {
    await act(async () => root.unmount()); host.remove(); dock.remove(); __resetDeliveryBusForTests(); __resetWaitingForTests(); setAnalystBackingForTests(null); setSleepTransportForTests(null);
    for (const [k, d] of [['innerWidth', widthWas], ['innerHeight', heightWas]] as const) { if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k]; }
    off();
  }
});

/* ── Today ── */
await provesAsync({ ...C, id: 'v6887.s4.c4.today_lists_running_timers_with_time_left_and_cancel', sourceRef: 'TaiToday.tsx (data-tai-today-timer, data-tai-today-timer-cancel) ← readTimers on open' }, async () => {
  rig(); const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => { root.render(<TaiToday />); await new Promise(r => setTimeout(r, 80)); });
    assert.ok(q('[data-tai-today-working-empty]', host), 'no timers: "Nothing right now"'); assert.equal(qa('[data-tai-today-timer]', host).length, 0); assert.ok(calls.includes('GET timers'), 'Today asks the launcher when it opens');
    await act(async () => root.unmount());
    const tea = plant('tea', 4 * MIN + 30_000, 5 * MIN), bare = plant('', 20 * MIN, 20 * MIN);
    const root2 = createRoot(host);
    await act(async () => { root2.render(<TaiToday />); await new Promise(r => setTimeout(r, 120)); });
    const rows = qa('[data-tai-today-timer]', host); assert.deepEqual(rows.map(r => r.getAttribute('data-tai-today-timer')), [tea, bare], 'one row each, soonest first');
    assert.equal(q('[data-tai-today-working-empty]', host), null, 'a running timer is something she is holding: not "Nothing right now"');
    assert.match(rows[0]!.textContent!, /^Timer\s*Tea4:[23]\d left · ends \d{1,2}:\d\d/, 'the label and the time left, and the time it ends'); assert.match(rows[1]!.textContent!, /^Timer\s*A timer(19|20):\d\d left/, 'no label: "A timer"');
    const before = rows[0]!.textContent; await act(async () => { await new Promise(r => setTimeout(r, 1250)); }); assert.notEqual(qa('[data-tai-today-timer]', host)[0]!.textContent, before, 'it counts down while Today is open');
    assert.ok(timersNow().length === 2 && clockLeft(timersNow()[0]!.endsAt - Date.now()).length > 0);
    await act(async () => { q('[data-tai-today-timer-cancel]', rows[0]!)!.click(); await new Promise(r => setTimeout(r, 60)); });
    assert.deepEqual(qa('[data-tai-today-timer]', host).map(r => r.getAttribute('data-tai-today-timer')), [bare], 'cancelled: the row goes'); assert.deepEqual(store.list().map(t => t.id), [bare], 'and the launcher dropped it');
    await act(async () => root2.unmount());
  } finally { host.remove(); off(); }
});

finishEvidenceSuite('v6887-s4-countdown-ui');
