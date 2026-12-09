// v6.8.8.7 session 5, Gate U4, mounted: the countdown pills inside the event horizon at 12 o'clock, and the rim's once-a-second
// white pulse. The real TaiCountdowns on the real standing/timers.ts and the real launcher timer store (a temp folder) behind a
// stand-in transport, the real horizonBus (horizon.publish reduced is what Calm motion and the system's reduced-motion setting
// publish; TaiDelivery reads horizonStill and hands the pills a `still` prop), and the stylesheet read as text. Made-up labels; timers are planted a few minutes ahead of the moment the test
// runs (nothing reads today's date). $0, no Mac, no model, no network.
// Proves: on the stage the pills sit inside the ring (data-tai-countdowns-at 12, is-inside, never is-up or is-mini), their top
// between the ring's top and its centre, never below the ring and never in the composer (the pills are not inside one); on Mini
// TIA the same place at her size (is-mini); horizonStill follows reduced and TaiDelivery passes it (the pills do not import the bus); the rim is
// ticking (class is-ticking, data-ticking on) only while a timer runs and still is false: still={true} turns it off, back on at false, a due mark
// alone does not tick, a timer and a due mark does; the stylesheet has the inside and mini rules, the one-second animation of
// the rim's arc, and no animation under prefers-reduced-motion.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { createTimerStore, TIMERS_SCHEMA } from '../../scripts/tai-standing/timers.mjs';
import { TaiCountdowns, countdownPlace, COUNTDOWN_MARK_CLEAR } from '../../src/components/tai/TaiCountdowns';
import { horizon, horizonStill, __resetHorizonForTests } from '../../src/components/tai/horizon/horizonBus';
import { readTimers, resetTimersForTests, setTimersTransportForTests, noteDueCountdown } from '../../src/utils/tai/standing/timers';
import { setStandingTransportForTests } from '../../src/utils/tai/standing/client';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const ID = (s: string) => `v6887.s5.u4.${s}`;
const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const MIN = 60_000;
const q = (sel: string, within: ParentNode = document) => within.querySelector(sel) as HTMLElement | null;

let dir = '', store: ReturnType<typeof createTimerStore>;
const plant = (label: string, endsInMs: number, lengthMs: number) => { const endsAt = Date.now() + endsInMs, id = `timer-${Math.random().toString(36).slice(2, 10)}`; writeFileSync(join(dir, 'timers.json'), JSON.stringify({ schema: TIMERS_SCHEMA, timers: [...store.list(), { id, label, setAt: endsAt - lengthMs, endsAt }] })); return id; };
const rig = () => {
  resetTimersForTests(); __resetHorizonForTests(); dir = mkdtempSync(join(tmpdir(), 'countdown-inside-')); store = createTimerStore({ dir, now: () => Date.now() });
  setTimersTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), body = init?.body ? JSON.parse(String(init.body)) : {};
    const out = path === 'timers' ? { code: 200, body: { timers: store.list(), at: Date.now() } } : path === 'timer/cancel' ? (r => ({ code: r.ok ? 200 : (r as { code: number }).code, body: r }))(store.cancel(body)) : { code: 404, body: {} };
    return { ok: out.code < 400, status: out.code, json: async () => out.body } as Response;
  }) as typeof fetch);
  setStandingTransportForTests((async () => ({ ok: true, status: 200, json: async () => ({}) }) as Response) as typeof fetch);
};
const off = () => { setTimersTransportForTests(null); setStandingTransportForTests(null); resetTimersForTests(); __resetHorizonForTests(); };
const mount = async (anchor: Parameters<typeof TaiCountdowns>[0]['anchor'], still = false) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const render = async (st: boolean) => { await act(async () => root.render(<TaiCountdowns anchor={anchor} still={st} />)); };
  await render(still); await settle(30);
  return { host, render, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

proves({ ...C, id: ID('the_place_is_inside_the_ring_at_12_o_clock_never_below_it'), sourceRef: 'TaiCountdowns.tsx countdownPlace, COUNTDOWN_MARK_CLEAR' }, () => {
  for (const rh of [60, 100, 240]) {
    const p = countdownPlace({ mini: false, ring: { cx: 500, cy: 400, rh } });
    assert.ok(p.pillY > 400 - rh && p.pillY < 400, `rh ${rh}: the pills start between the ring's top and its centre (${p.pillY})`);
    assert.ok(Math.abs(p.pillY - (400 - rh + rh * COUNTDOWN_MARK_CLEAR + 6)) < 1e-9); assert.equal(p.pillX, 500, 'on the 12 o\'clock line'); assert.equal(p.mini, false);
  }
  const m = countdownPlace({ mini: true, orb: { left: 10, top: 20, width: 80, height: 60 } });
  assert.equal(m.mini, true); assert.equal(m.cx, 50); assert.equal(m.cy, 50); assert.ok(Math.abs(m.pillY - (50 - 30 + 30 * COUNTDOWN_MARK_CLEAR + 2)) < 1e-9, 'Mini TIA: her smaller side is her orb, the same place at her size');
  assert.ok(m.pillY > 20 && m.pillY < 50, 'inside her orb'); assert.equal(m.r, 35, 'the rim just outside it');
  assert.ok(COUNTDOWN_MARK_CLEAR > 0 && COUNTDOWN_MARK_CLEAR < 0.5, 'a little below the recording mark, nowhere near the middle');
  assert.equal('up' in m, false, 'no "up" any more: nothing stacks above her');
});

await provesAsync({ ...C, id: ID('on_the_stage_the_pills_are_inside_the_horizon_and_not_in_the_composer'), sourceRef: 'TaiCountdowns (is-inside, data-tai-countdowns-at, top/left from countdownPlace)' }, async () => {
  rig(); const anchor = { mini: false as const, ring: { cx: 400, cy: 300, rh: 120 } };
  const composer = document.createElement('div'); composer.setAttribute('data-tai-composer', ''); document.body.append(composer);
  const m = await mount(anchor);
  try {
    plant('tea', 4 * MIN, 5 * MIN); await act(async () => { await readTimers(); }); await settle(30);
    const el = q('[data-tai-countdowns]', m.host)!; assert.ok(el, 'the pills are there');
    assert.equal(el.getAttribute('data-tai-countdowns'), 'stage'); assert.equal(el.getAttribute('data-tai-countdowns-at'), '12');
    assert.ok(el.classList.contains('is-inside') && !el.classList.contains('is-mini') && !el.classList.contains('is-up'), `classes: ${el.className}`);
    assert.equal(parseFloat(el.style.left), 400, 'centred on the ring\'s 12 o\'clock line');
    const top = parseFloat(el.style.top); assert.ok(top > 300 - 120 && top < 300, `inside the ring, above its centre (${top})`); assert.ok(Math.abs(top - (300 - 120 + 120 * COUNTDOWN_MARK_CLEAR + 6)) < 0.01);
    assert.ok(top < 300 + 120 * 1.04, 'never below the ring'); assert.equal(composer.contains(el), false, 'never in the composer'); assert.equal(el.closest('[data-tai-composer]'), null);
    assert.match(q('[data-tai-countdown="timer"]', m.host)!.textContent!, /^Tea · [34]:\d\d×$/, 'the same pills as before');
  } finally { await m.unmount(); composer.remove(); off(); }
});

await provesAsync({ ...C, id: ID('on_mini_tia_the_pills_are_inside_her_orb_at_her_size'), sourceRef: 'TaiCountdowns (mini anchor: is-mini)' }, async () => {
  rig(); const m = await mount({ mini: true, orb: { left: 100, top: 400, width: 60, height: 60 } });
  try {
    plant('tea', 4 * MIN, 5 * MIN); await act(async () => { await readTimers(); }); await settle(30);
    const el = q('[data-tai-countdowns="mini"]', m.host)!; assert.ok(el);
    assert.ok(el.classList.contains('is-inside') && el.classList.contains('is-mini') && !el.classList.contains('is-up')); assert.equal(el.getAttribute('data-tai-countdowns-at'), '12');
    assert.equal(parseFloat(el.style.left), 130); const top = parseFloat(el.style.top); assert.ok(top > 400 && top < 430, `inside her orb, above its centre (${top})`);
  } finally { await m.unmount(); off(); }
});

await provesAsync({ ...C, id: ID('the_rim_ticks_only_while_a_timer_runs_and_motion_is_not_still'), sourceRef: 'TaiCountdowns (still prop: ticking = !still && a timer)' }, async () => {
  rig(); const m = await mount({ mini: false, ring: { cx: 400, cy: 300, rh: 120 } }, false);
  const rim = () => q('[data-tai-countdown-rim]', m.host)!;
  try {
    // a due mark alone does not tick
    noteDueCountdown({ key: 'due:cal:e1:1', title: 'Mix review', at: Date.now() - 5 * MIN, dueAt: Date.now() + 8 * MIN + 500 }); await settle(30);
    assert.ok(rim(), 'a due mark draws the rim'); assert.equal(rim().getAttribute('data-ticking'), 'off', 'but a due mark alone does not tick'); assert.equal(rim().classList.contains('is-ticking'), false);
    // a timer, still={false}: it ticks
    const id = plant('tea', 4 * MIN, 5 * MIN); await act(async () => { await readTimers(); }); await settle(30);
    assert.equal(rim().getAttribute('data-ticking'), 'on', 'a running timer, not still: ticking'); assert.ok(rim().classList.contains('is-ticking'), 'class and data say the same');
    // still={true}: the rim is still, and still drains
    await m.render(true); await settle(30);
    assert.equal(rim().getAttribute('data-ticking'), 'off', 'still: the rim is not ticking'); assert.equal(rim().classList.contains('is-ticking'), false);
    assert.ok(rim(), 'the rim still drains: only the pulse stops'); assert.ok(Number(rim().getAttribute('data-left')) > 0);
    await m.render(false); await settle(30);
    assert.equal(rim().getAttribute('data-ticking'), 'on', 'not still again: ticking again');
    // the timer cancelled: the due mark alone is left, and does not tick
    await act(async () => { q('[data-tai-countdown-cancel]', m.host)!.click(); await new Promise(r => setTimeout(r, 60)); });
    assert.equal(q(`[data-tai-countdown-id="${id}"]`, m.host), null); assert.equal(rim().getAttribute('data-ticking'), 'off', 'no timer running: not ticking');
  } finally { await m.unmount(); off(); }
});

await provesAsync({ ...C, id: ID('the_host_reads_horizon_still_and_passes_it_the_pills_stay_a_pure_view'), sourceRef: 'horizonBus.ts horizonStill; TaiDelivery.tsx still={still}; TaiCountdowns.tsx imports' }, async () => {
  rig();
  try {
    assert.equal(horizonStill(), false, 'motion is on to begin with');
    await act(async () => { horizon.publish({ reduced: true }); }); assert.equal(horizonStill(), true, 'Calm motion or reduced motion: still follows the published reduced');
    await act(async () => { horizon.publish({ reduced: false }); }); assert.equal(horizonStill(), false, 'motion back');
    const delivery = readFileSync('src/components/TaiDelivery.tsx', 'utf8');
    assert.match(delivery, /horizonStill/, 'TaiDelivery reads horizonStill'); assert.ok(delivery.includes('still={still}'), 'and passes it to the pills');
    const pills = readFileSync('src/components/tai/TaiCountdowns.tsx', 'utf8');
    assert.doesNotMatch(pills, /^\s*import\b[^\n]*horizonBus/m, 'the pills do not import the horizon bus');
  } finally { off(); }
});

proves({ ...C, id: ID('the_stylesheet_has_the_inside_rules_the_one_second_pulse_and_none_under_reduced_motion'), sourceRef: 'styles/78-ui-blocks.css .tai-countdowns.is-inside, .is-mini, .tai-countdown-rim.is-ticking, @keyframes tai-countdown-tick' }, () => {
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
  assert.match(css, /\.tai-countdowns\.is-inside\s*\{[^}]*translateX\(-50%\)[^}]*flex-direction:\s*column/, 'inside: centred on 12 o\'clock, stacking down');
  assert.doesNotMatch(css, /\.tai-countdowns\.is-up/, 'the old "stack upward" rule is gone');
  assert.match(css, /\.tai-countdowns\.is-mini\s*\{[^}]*gap/); assert.match(css, /\.tai-countdowns\.is-mini \.tai-countdown-pill\s*\{[^}]*font-size:\s*10px/, 'smaller on Mini TIA');
  assert.match(css, /\.tai-countdown-rim\.is-ticking \.tai-countdown-rim-left\s*\{[^}]*animation:\s*tai-countdown-tick 1s ease-in-out infinite/, 'once a second');
  assert.match(css, /@keyframes tai-countdown-tick[\s\S]*?#fff/, 'toward white, subtly');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.tai-countdown-rim\.is-ticking \.tai-countdown-rim-left\s*\{\s*animation:\s*none/, 'no animation under reduced motion even if the class were set');
});

finishEvidenceSuite('v6887-s5-countdown-inside');
