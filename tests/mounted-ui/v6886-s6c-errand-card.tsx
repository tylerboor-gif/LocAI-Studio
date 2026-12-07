// v6.8.8.6 session 6C, Gate K3 — the errand card on Today, after Ty's screenshot of 12-07. The real TaiToday, TaiErrands,
// TaiTermsCard and TaiErrandPill on a stubbed standing transport whose errand routes are the launcher's own store
// (scripts/tai-standing/errands.mjs on a temp dir) and whose booking routes read a list the test sets. Made-up data; the page's
// clock is fixed; nothing depends on today's date. $0, no model, no network.
//   · the Today pill is the design-system button, whole ("Start an errand" is one text node), with no 60% width cap; the
//     stylesheet lets the section head wrap and puts no max-width on its help line,
//   · a row is stacked: title, then the actions in one row, then the card; the actions never sit beside the card,
//   · the badge and line say the booking's state on its site; "she presses nothing yet" only while there is no booking,
//   · no internal id is on screen; the done line is "Pressed once." or "You paid.",
//   · a reserved errand's second action is "Close this errand" (closes it as done, with the line that says the reservation stays).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { CLOSE_RESERVED_LINE } from '../../src/components/TaiErrands';
import { setStandingTransportForTests, type Booking, type Errand, type StandingState } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { armErrand } from '../../src/utils/tai/errands/armed';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, MIN = 60_000, NOW = new Date(2026, 11, 6, 12).getTime();
Date.now = () => NOW;

const TERMS: Booking['terms'] = { lot: 'Central · covered', in: 'Fri, Dec 11, 2026 · 6:00 am', out: 'Sun, Dec 13, 2026 · 6:00 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11 · 6:00 am' };
const ERRAND_ID = 'errand-card0001', SECRET_ID = 'booking-errand-xyz';
const book = (over: Partial<Booking> = {}): Booking => ({ id: SECRET_ID, errandId: ERRAND_ID, scenario: 'normal', state: 'asking', terms: { ...TERMS }, digest: 'digest-aaaa1111', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/practice/review', attempts: 1, createdAt: NOW - HOUR, updatedAt: NOW - MIN, siteName: 'ParkRDU', site: 'parkrdu', ...over });

let tick = NOW;
let store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-card-errands-')), now: () => tick });
let bookings: Booking[] = []; const closes: Array<{ id: string; outcome: string; by: string }> = [];
const state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [], todaySeenAt: NOW - 2 * HOUR };
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const [path, qs] = String(url).replace('/launcher/tai/standing/', '').split('?');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === 'bookings') return ok({ bookings });
  if (path === 'state') return ok(state);
  if (path === 'errands') return ok({ errands: store.list() });
  if (path === 'errand' && init?.method === 'POST') { const r = store.save(body); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'errand') return ok({ errand: store.get(new URLSearchParams(qs).get('id') ?? '') });
  if (path === 'errand/close') { closes.push({ id: body.id, outcome: body.outcome, by: body.by }); const r = store.close(body.id, body.outcome, body.by); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'mac') return ok({ at: NOW, ms: 1, seeApps: true, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, availableMemBytes: 1, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 1, power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 0, topByMemory: [], topByCpu: [] });
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
await loadAnalyst();

const f = (value: string, from: 'ty' | 'calendar', confirmed: boolean, day?: string) => ({ value, ...(day ? { day } : {}), from, confirmed, at: NOW });
const errand = (o: Partial<Errand> = {}): Errand => ({ id: ERRAND_ID, goal: 'park for the Chicago trip', kind: 'trip', place: 'Chicago', state: 'ready',
  fields: { destination: f('Chicago', 'ty', true), leaves: f('2026-12-11', 'calendar', true, '2026-12-11'), returns: f('2026-12-13', 'calendar', true, '2026-12-13') },
  missing: [], evidence: [], tried: [], revisions: [], createdAt: NOW, updatedAt: NOW, rev: 0, sessionId: 's1', booking: { wanted: true, site: 'parkrdu', vehicle: 'DEMO-123' }, ...o });
const seed = (e: Errand, bs: Booking[]) => { tick = NOW; store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-card-errands-')), now: () => tick }); tick += 1000; store.save({ errand: e }); tick += 1000; bookings = bs; closes.length = 0; };

const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday queue={createJobQueue({ persist: () => undefined })} />); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element | Document, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(80); }); };
const rowIn = (h: Element) => q(h, `[data-tai-errand="${ERRAND_ID}"]`)!;

try {
  await provesAsync({ ...C, id: 'v6886.s6c.k3a_the_today_pill_is_the_design_system_button_and_shows_its_whole_words', sourceRef: 'TaiErrandPill.tsx ErrandPill (today) → ui Button; TaiToday SurfaceHead' }, async () => {
    armErrand(false); seed(errand(), []);
    const m = await mount();
    try {
      const pill = q(m.host, '[data-tai-errand-pill="today"]')!; assert.ok(pill, 'the pill is on Today');
      assert.equal(pill.tagName, 'BUTTON'); assert.ok(pill.classList.contains('ui-button') && pill.classList.contains('ui-button--sm'), `the design-system small button: ${pill.className}`);
      assert.ok(!pill.classList.contains('taui-voice-pill'), 'old fault: the composer\'s pill class (max-width 60% of the pill itself) clipped it to "tart an erran"');
      assert.equal(pill.childNodes.length, 1, 'one child'); assert.equal(pill.childNodes[0]!.nodeType, 3, 'a single text node'); assert.equal(pill.textContent, 'Start an errand', 'whole, not clipped');
      assert.equal(qa(pill, '*').length, 0, 'no element inside it that could be cut');
      assert.equal(q(m.host, '[data-tai-errand-pill="composer"]'), null, 'the composer\'s own pill is not on Today');
    } finally { await m.unmount(); }
  });

  provesStatic({ claim: undefined as never, id: 'v6886.s6c.k3a_the_stylesheet_lets_the_section_head_wrap_and_caps_no_help_line_or_button', sourceRef: 'src/styles/78-ui-blocks.css .ui-surface-head, .ui-surface-help, .ui-button' }, () => {
    const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8');
    const rule = (sel: string) => { const m = css.match(new RegExp(`(?:^|\\n)${sel.replace(/[.>]/g, '\\$&')} \\{([^}]*)\\}`)); assert.ok(m, `${sel} has a rule`); return m![1]!; };
    assert.match(rule('.ui-surface-head'), /display:\s*flex/); assert.match(rule('.ui-surface-head'), /flex-wrap:\s*wrap/, 'the head wraps its action under the title when narrow');
    assert.doesNotMatch(rule('.ui-surface-help'), /max-width/, 'the help line takes the card\'s width');
    assert.doesNotMatch(css.match(/\.ui-button \{[^}]*\}/)![0], /max-width/, 'the button is never capped');
    assert.doesNotMatch(css.match(/\.ui-button--sm \{[^}]*\}/)![0], /max-width/);
  });

  await provesAsync({ ...C, id: 'v6886.s6c.k3c_the_actions_row_sits_under_the_title_and_above_the_card_in_a_stacked_row', sourceRef: 'TaiErrands.tsx ErrandRow (ui-list-row--stacked, ButtonRow data-tai-errand-actions)' }, async () => {
    seed(errand(), [book()]);
    const m = await mount();
    try {
      const r = rowIn(m.host); assert.ok(r.classList.contains('ui-list-row') && r.classList.contains('ui-list-row--stacked'), `stacked: ${r.className}`);
      const title = q(r, '[data-tai-errand-title]')!, actions = q(r, '[data-tai-errand-actions]')!, card = q(r, '[data-tai-terms-card]')!; assert.ok(title && actions && card, 'title, actions and card are there');
      assert.equal(actions.parentElement, r, 'the actions are a direct child of the row, not inside anything beside the card'); assert.equal(card.parentElement, r, 'the card is a direct child of the row too');
      const kids = [...r.children]; assert.ok(kids.indexOf(title) >= 0 && kids.indexOf(title) < kids.indexOf(actions), 'actions follow the title'); assert.ok(kids.indexOf(actions) < kids.indexOf(card), 'the card follows the actions');
      assert.ok(!actions.contains(card) && !card.contains(actions), 'the card is not beside or inside the actions');
      assert.ok(text(title).endsWith('Park for the Chicago trip'), `the goal is capitalized: ${text(title)}`); assert.ok(!text(title).includes('park for'), 'not as he said it in lower case');
      assert.equal(text(qa(actions, 'button')[0]!), 'Review', 'Review leads the actions');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s6c.k3d_the_badge_and_line_say_the_bookings_state_and_she_presses_nothing_yet_only_with_no_booking', sourceRef: 'TaiErrands.tsx ErrandRow (bookingStatus vs errandStatus); errands/booking.ts bookingStatus' }, async () => {
    const check = async (bs: Booking[], word: RegExp, line: RegExp | null, notLine: RegExp | null) => {
      seed(errand(), bs); const m = await mount();
      try { const r = rowIn(m.host); assert.match(text(q(r, '[data-tai-errand-state]')), word); if (line) assert.match(text(q(r, '[data-tai-errand-terms]')), line); if (notLine) assert.doesNotMatch(text(q(r, '[data-tai-errand-terms]')), notLine); return text(r); } finally { await m.unmount(); }
    };
    const res = await check([book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page' })], /^Reserved on ParkRDU$/, /Reserved on ParkRDU|she pressed once/, /she presses nothing yet|ready to act/i);
    assert.ok(!/Ready to act/.test(res), `old fault: a reserved trip read "Ready to act; she presses nothing yet" above "Reserved": ${res}`);
    await check([book({ state: 'asking' })], /^Waiting for your yes$/, /on ParkRDU; nothing pressed yet/, /she presses nothing yet/);
    await check([], /^Ready to act$/, /ready to act; she presses nothing yet/, null);
  });

  await provesAsync({ ...C, id: 'v6886.s6c.k3e_no_internal_id_is_on_screen_and_the_done_line_says_pressed_once_or_you_paid', sourceRef: 'TaiErrands.tsx, TaiTermsCard.tsx (done, unsure), errands/booking.ts outcomeLine' }, async () => {
    for (const [name, b] of [['asking', book()], ['reserved', book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page' })], ['uncertain', book({ state: 'uncertain', pressedAt: NOW - MIN })], ['payment', book({ state: 'payment' })], ['failed', book({ state: 'failed', code: 'label-not-found' })]] as const) {
      seed(errand(), [b]); const m = await mount();
      try {
        const r = rowIn(m.host); assert.ok(r, name);
        assert.ok(!r.textContent!.includes(SECRET_ID) && !r.textContent!.includes('booking-errand'), `${name}: no booking id in the row's text`);
        assert.equal(qa(r, '[title],[aria-label]').some(e => (e.getAttribute('title') ?? '').includes(SECRET_ID) || (e.getAttribute('aria-label') ?? '').includes(SECRET_ID)), false, `${name}: nor in a tooltip or label`);
        if (name === 'reserved') assert.equal(text(q(r, '[data-tai-terms-confirmation]')), 'Confirmation PR-1234, read from the page. Pressed once.');
      } finally { await m.unmount(); }
    }
    seed(errand(), [book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', paidAt: NOW - MIN })]); const m = await mount();
    try { assert.equal(text(q(rowIn(m.host), '[data-tai-terms-confirmation]')), 'Confirmation PR-1234, read from the page. You paid.'); } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s6c.k3h_a_reserved_errand_is_closed_not_cancelled_and_the_line_says_the_reservation_stays', sourceRef: 'TaiErrands.tsx ErrandRow close, CLOSE_RESERVED_LINE' }, async () => {
    seed(errand(), [book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page' })]);
    let m = await mount();
    try {
      const r = rowIn(m.host);
      assert.deepEqual(qa(q(r, '[data-tai-errand-actions]')!, 'button').map(b => text(b)), ['Review', 'Close this errand'], 'Review stays; the second action is not "Cancel it"');
      assert.equal(text(q(r, '[data-tai-errand-cancel]')), 'Close this errand'); assert.equal(text(q(r, '[data-tai-errand-close-line]')), CLOSE_RESERVED_LINE);
      assert.ok(CLOSE_RESERVED_LINE.includes('reservation stays'), 'the line says the reservation stays');
      await click(q(r, '[data-tai-errand-cancel]'));
      assert.deepEqual(closes, [{ id: ERRAND_ID, outcome: 'done', by: 'ty' }], 'closing a reserved errand ends it as done, by Ty');
      assert.equal(q(m.host, `[data-tai-errand="${ERRAND_ID}"]`), null, 'the row leaves the page'); assert.deepEqual([store.get(ERRAND_ID)!.state, store.get(ERRAND_ID)!.outcome], ['closed', 'done']);
    } finally { await m.unmount(); }
    // not reserved: the old words and no line
    seed(errand(), [book()]); m = await mount();
    try { const r = rowIn(m.host); assert.equal(text(q(r, '[data-tai-errand-cancel]')), 'Cancel it'); assert.equal(q(r, '[data-tai-errand-close-line]'), null); await click(q(r, '[data-tai-errand-cancel]')); assert.deepEqual(closes.map(c => c.outcome), ['cancelled']); } finally { await m.unmount(); }
  });
} finally { armErrand(false); setStandingTransportForTests(null); setAnalystBackingForTests(null); }

finishEvidenceSuite('v6.8.8.6 session 6C Gate K3: the errand card on Today (the whole pill, stacked row, booking status, no internal id, close a reserved errand)');
