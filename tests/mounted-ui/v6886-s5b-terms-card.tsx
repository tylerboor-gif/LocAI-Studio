// v6.8.8.6 session 5B, Gate G — the exact-terms card (locked mock-up docs/reference/tia-design/terms-card.dc.html) and the
// errand's booking on Today. The real TaiToday, TaiErrands and TaiTermsCard on a stubbed standing transport whose errand routes
// are the launcher's own store (scripts/tai-standing/errands.mjs on a temp dir) and whose booking routes are a recording stub
// (nothing is pressed anywhere). Made-up terms like the mock-up (Central · covered, DEMO-123, $36.00 + $4.50 = $40.50); the
// page's clock is fixed; nothing depends on today's date. $0, no model, no network.
//   · the five moments by booking state: asking, changed, uncertain, reserved, payment (headline, pill, rows, buttons),
//   · each term's source (from Calendar, confirmed by you when his days are confirmed; from you; from the page),
//   · the yes button sends the card's own booking id and digest (the changed card's NEW digest), a refused yes says so,
//   · TaiTermsCards shows only what waits on him or on the page, plus one reserved in the last 10 minutes,
//   · an errand's row shows its booking's card and steps, and "Go on to the practice site" only when it is ready, wants a booking,
//     has days and a plate, and has no live booking.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { TaiToday } from '../../src/components/TaiToday';
import { TaiTermsCards, TermsCard, cardWords, useBookings, termsShown, LINGER_NO_REPLY_MS } from '../../src/components/TaiTermsCard';
import { setStandingTransportForTests, type Booking, type Errand, type StandingState } from '../../src/utils/tai/standing/client';
import { createJobQueue } from '../../src/utils/tai/jobs/queue';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { createErrandStore } from '../../scripts/tai-standing/errands.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const HOUR = 3_600_000, MIN = 60_000, NOW = new Date(2026, 11, 6, 12).getTime();
Date.now = () => NOW;

const TERMS: Booking['terms'] = { lot: 'Central · covered', in: 'Fri, Dec 11, 2026 · 6:00 am', out: 'Sun, Dec 13, 2026 · 6:00 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11 · 6:00 am' };
const ERRAND_ID = 'errand-book0001';
const book = (over: Partial<Booking> = {}): Booking => ({ id: 'booking-demo01', errandId: ERRAND_ID, scenario: 'normal', state: 'asking', terms: { ...TERMS }, digest: 'digest-aaaa1111', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/practice/review', attempts: 1, createdAt: NOW - HOUR, updatedAt: NOW - MIN, ...over });
const CHANGED = (): Booking => book({ state: 'changed', digest: 'digest-bbbb2222', was: { ...TERMS }, terms: { ...TERMS, fees: '$7.00', total: '$43.00' }, changed: ['fees', 'total'] });

let tick = NOW;
let store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-terms-errands-')), now: () => tick });
let bookings: Booking[] = [];
let yesStatus = 200; const posts: Array<{ path: string; body: any }> = [];
const state: StandingState = { heartbeat: { lastBeatAt: null, lastReason: null, beats: 0 }, mailMarker: null, dismissals: {}, board: [], loops: [], todaySeenAt: NOW - 2 * HOUR };
const stub = (async (url: string, init?: RequestInit) => {
  const [path, qs] = String(url).replace('/launcher/tai/standing/', '').split('?');
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response;
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (init?.method === 'POST' && path!.startsWith('booking')) {
    posts.push({ path: path!, body });
    const b = bookings.find(x => x.id === body.id) ?? bookings[0] ?? book();
    if (path === 'booking/yes' && yesStatus !== 200) return ok({ ok: false, code: yesStatus, error: 'That yes was for other terms.', booking: b }, yesStatus);
    if (path === 'booking/start') { const nb = book({ errandId: body.errandId }); bookings = [nb]; return ok({ ok: true, booking: nb }); }
    return ok({ ok: true, booking: b });
  }
  if (path === 'bookings') return ok({ bookings });
  if (path === 'state') return ok(state);
  if (path === 'errands') return ok({ errands: store.list() });
  if (path === 'errand' && init?.method === 'POST') { const r = store.save(body); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'errand') return ok({ errand: store.get(new URLSearchParams(qs).get('id') ?? '') });
  if (path === 'errand/close') { const r = store.close(body.id, body.outcome, body.by); return ok(r, r.ok ? 200 : r.code); }
  if (path === 'mac') return ok({ at: NOW, ms: 1, seeApps: true, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, availableMemBytes: 1, swapUsedBytes: 0, swapTotalBytes: 0, freeDiskBytes: 1, power: { source: 'ac', batteryPercent: null, charging: null }, appsCounted: 0, topByMemory: [], topByCpu: [] });
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important' });
  if (path === 'idle') return ok({ ok: false, macIdleMs: 0, pressure: 'normal', power: { source: 'ac', batteryPercent: null } });
  return ok({}, 404);
}) as typeof fetch;
setStandingTransportForTests(stub);
globalThis.fetch = (async () => ({ ok: false, status: 404, json: async () => ({}) }) as Response) as typeof fetch;
let mem: string | null = null; setAnalystBackingForTests({ load: async () => mem, save: async t => { mem = t; } });
await loadAnalyst();

const f = (value: string, from: 'ty' | 'calendar', confirmed: boolean, day?: string) => ({ value, ...(day ? { day } : {}), from, confirmed, at: NOW });
const errand = (o: Partial<Errand> = {}): Errand => ({ id: ERRAND_ID, goal: 'Park for the Chicago trip', kind: 'trip', place: 'Chicago', state: 'ready',
  fields: { destination: f('Chicago', 'ty', true), leaves: f('2026-12-11', 'calendar', true, '2026-12-11'), returns: f('2026-12-13', 'calendar', true, '2026-12-13') },
  missing: [], evidence: [], tried: [], revisions: [], createdAt: NOW, updatedAt: NOW, rev: 0, sessionId: 's1', booking: { wanted: true, site: 'practice', vehicle: 'DEMO-123' }, ...o });
const seed = (list: Errand[], bs: Booking[]) => { tick = NOW; store = createErrandStore({ dir: mkdtempSync(join(tmpdir(), 'locai-terms-errands-')), now: () => tick }); for (const e of list) { tick += 1000; store.save({ errand: e }); } tick += 1000; bookings = bs; posts.length = 0; yesStatus = 200; };

const mountToday = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday queue={createJobQueue({ persist: () => undefined })} />); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); } };
};
const mountNode = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(100); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element | Document, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: Element | Document, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await settle(80); }); };
const card = (h: Element) => q(h, '[data-tai-terms-card]')!;
const buttons = (el: Element) => qa(el, 'button').map(b => text(b));
const rowOf = (c: Element, k: string) => q(c, `[data-tai-term="${k}"]`)!;
const stepsOf = (el: Element) => qa(el, '[data-tai-work-steps] li').map(li => `${li.getAttribute('data-step-state')}:${text(li)}`);

try {
  await provesAsync({ ...C, id: 'v6886.s5b.g_the_asking_card_has_the_eight_terms_their_sources_and_one_primary_yes', sourceRef: 'TaiTermsCard.tsx TermsCard (ask), cardWords; errands/booking.ts termSource' }, async () => {
    const m = await mountNode(<TermsCard b={book()} errand={errand()} />);
    try {
      const c = card(m.host); assert.equal(c.getAttribute('data-tai-terms-moment'), 'ask'); assert.equal(c.getAttribute('data-tai-terms-card'), 'booking-demo01');
      assert.equal(text(q(c, '[data-tai-terms-headline]')), 'Reserve this for $40.50?'); assert.equal(text(q(c, '[data-tai-terms-pill]')), 'Waiting on you');
      assert.deepEqual(qa(c, '[data-tai-term]').map(r => r.getAttribute('data-tai-term')), ['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling'], 'all eight terms, in the mock-up\'s order');
      const val = (k: string) => text(q(rowOf(c, k), '.ui-list-title, .ui-terms-total'));
      assert.deepEqual(Object.fromEntries(['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling'].map(k => [k, val(k)])), TERMS, 'each row shows the record\'s exact term, verbatim');
      const src = (k: string) => text(q(rowOf(c, k), '[data-tai-value-source]'));
      assert.equal(src('in'), 'from the page, for the days from Calendar, confirmed by you', 'his days are confirmed on the errand'); assert.equal(src('out'), 'from the page, for the days from Calendar, confirmed by you');
      assert.equal(src('vehicle'), 'from you'); for (const k of ['lot', 'price', 'fees', 'total', 'cancelling']) assert.equal(src(k), 'from the page', k);
      assert.equal(qa(c, '[data-tai-term-changed]').length, 0, 'no row is marked changed on an asking card');
      assert.deepEqual(buttons(c), ['Yes, press Reserve', 'Change something', 'Stop here'], 'one primary yes, then two quiet ones');
      assert.ok(q(c, '[data-tai-terms-yes]')!.className.includes('primary') || /primary/.test(q(c, '[data-tai-terms-yes]')!.outerHTML), 'the yes is the primary pill');
      assert.match(text(c), /Yes lets her press one button, once: Reserve on this page\./); assert.match(text(c), /She never types a card, a password or a code\./);
      assert.equal(q(c, '[data-tai-terms-check]'), null); assert.equal(q(c, '[data-tai-terms-show]'), null);
    } finally { await m.unmount(); }
    // days he has not confirmed are not called confirmed; with no errand given the card says nothing more than "Calendar"
    const unconfirmed = errand({ fields: { destination: f('Chicago', 'ty', true), leaves: f('2026-12-11', 'calendar', true, '2026-12-11'), returns: f('2026-12-13', 'calendar', false, '2026-12-13') } });
    for (const e of [unconfirmed, null]) {
      const m2 = await mountNode(<TermsCard b={book()} errand={e} />);
      try { assert.equal(text(q(rowOf(card(m2.host), 'in'), '[data-tai-value-source]')), 'from the page, for the days from Calendar', `${e ? 'one day not confirmed' : 'no errand'}: only "from Calendar", not "confirmed by you"`); assert.equal(text(q(rowOf(card(m2.host), 'out'), '[data-tai-value-source]')), 'from the page, for the days from Calendar'); } finally { await m2.unmount(); }
    }
    assert.deepEqual(cardWords(book()), { headline: 'Reserve this for $40.50?', sub: 'These are the page’s terms right now. Nothing has been pressed.' });
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_yes_button_sends_the_cards_own_booking_id_and_digest', sourceRef: 'TaiTermsCard.tsx yes → client.bookingYes(b.id, b.digest)' }, async () => {
    seed([errand()], [book()]);
    const m = await mountNode(<TermsCard b={book()} errand={errand()} />);
    try {
      await click(q(card(m.host), '[data-tai-terms-yes]'));
      assert.deepEqual(posts, [{ path: 'booking/yes', body: { id: 'booking-demo01', digest: 'digest-aaaa1111' } }], 'exactly one yes, carrying this card\'s booking id and the digest of the terms on this card');
    } finally { await m.unmount(); }
    // a yes the launcher refuses (the terms moved): the card says so, in words, and nothing else was pressed
    yesStatus = 409; posts.length = 0;
    const m2 = await mountNode(<TermsCard b={book()} errand={errand()} />);
    try {
      await click(q(card(m2.host), '[data-tai-terms-yes]'));
      assert.equal(posts.length, 1, 'one attempt, no automatic second'); assert.equal(text(q(card(m2.host), '[role="status"]')), 'She did not press it: it could not go on.', 'a 409 is said on the card by its code: the client throws http-409 and the card shows it');
    } finally { await m2.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_changed_card_names_the_new_total_marks_the_changed_rows_and_its_yes_is_for_the_new_digest', sourceRef: 'TaiTermsCard.tsx TermsCard (changed), cardWords' }, async () => {
    seed([errand()], [CHANGED()]);
    const m = await mountNode(<TermsCard b={CHANGED()} errand={errand()} />);
    try {
      const c = card(m.host); assert.equal(c.getAttribute('data-tai-terms-moment'), 'changed');
      assert.equal(text(q(c, '[data-tai-terms-headline]')), 'The total is $43.00 now. Still reserve it?', 'the headline names the NEW total');
      assert.match(text(c), /It was \$40\.50 when you said yes\. She stopped before pressing anything\./);
      assert.deepEqual(qa(c, '[data-tai-term-changed]').map(r => r.getAttribute('data-tai-term')), ['fees', 'total'], 'only the changed rows carry data-tai-term-changed');
      assert.equal(text(q(rowOf(c, 'fees'), '[data-tai-value-source]')), 'was $4.50', 'a changed row says what it was'); assert.equal(text(q(rowOf(c, 'total'), '[data-tai-value-source]')), 'was $40.50');
      assert.equal(text(q(rowOf(c, 'fees'), '.ui-list-title')), '$7.00', 'and shows the new value'); assert.equal(text(q(rowOf(c, 'total'), '.ui-terms-total')), '$43.00');
      for (const k of ['lot', 'in', 'out', 'vehicle', 'price', 'cancelling']) { assert.equal(rowOf(c, k).hasAttribute('data-tai-term-changed'), false, `${k} did not change`); assert.ok(!/^was /.test(text(rowOf(c, k).lastElementChild)), `${k} has no "was" badge`); }
      assert.deepEqual(buttons(c), ['Yes, reserve at $43.00', 'Change something', 'Stop here'], 'the primary says the new total');
      await click(q(c, '[data-tai-terms-yes]'));
      assert.deepEqual(posts, [{ path: 'booking/yes', body: { id: 'booking-demo01', digest: 'digest-bbbb2222' } }], 'his yes on this card is for the NEW digest (never the old aaaa1111)');
    } finally { await m.unmount(); }
    // a change that is not the total: the headline does not invent a total
    const lot = book({ state: 'changed', digest: 'd2', was: { ...TERMS }, terms: { ...TERMS, lot: 'Economy · open' }, changed: ['lot'] });
    assert.equal(cardWords(lot).headline, 'A term changed. Still reserve it?', 'total unchanged: a plain headline');
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_uncertain_card_says_once_and_no_booking_id_and_offers_only_a_check', sourceRef: 'TaiTermsCard.tsx TermsCard (unsure)' }, async () => {
    const u = book({ state: 'uncertain', pressedAt: NOW - 2 * MIN, code: 'no-answer' });
    seed([errand()], [u]);
    const m = await mountNode(<TermsCard b={u} errand={errand()} />);
    try {
      const c = card(m.host); assert.equal(c.getAttribute('data-tai-terms-moment'), 'unsure');
      assert.equal(text(q(c, '[data-tai-terms-headline]')), 'She can’t tell yet whether it went through.'); assert.equal(text(q(c, '[data-tai-terms-pill]')), 'Not sure yet');
      assert.deepEqual(buttons(c), ['Check the page again'], 'one button: no yes, no second press');
      const once = text(q(c, '[data-tai-terms-once]')); assert.match(once, /pressed Reserve once/); assert.match(once, /has not pressed again and will not/); assert.ok(!once.includes('booking-demo01'), `the booking id is not shown (K3): ${once}`);
      assert.equal(q(c, '[data-tai-terms-yes]'), null, 'no yes button once she has pressed');
      await click(q(c, '[data-tai-terms-check]'));
      assert.deepEqual(posts, [{ path: 'booking/check', body: { id: 'booking-demo01' } }], 'it reads the page again for THIS booking; it presses nothing');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_reserved_card_shows_the_confirmation_and_no_buttons', sourceRef: 'TaiTermsCard.tsx TermsCard (done)' }, async () => {
    const r = book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', pressedAt: NOW - 5 * MIN });
    const m = await mountNode(<TermsCard b={r} errand={errand()} />);
    try {
      const c = card(m.host); assert.equal(c.getAttribute('data-tai-terms-moment'), 'done');
      assert.equal(text(q(c, '[data-tai-terms-headline]')), 'Reserved for $40.50.'); assert.equal(text(q(c, '[data-tai-terms-pill]')), 'Reserved');
      assert.match(text(q(c, '[data-tai-terms-confirmation]')), /^Confirmation PR-1234, read from the page\. Pressed once\.$/);
      assert.deepEqual(buttons(c), [], 'a reserved card has no button at all');
    } finally { await m.unmount(); }
    const later = book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'later-read' });
    const m2 = await mountNode(<TermsCard b={later} />); try { assert.match(text(q(card(m2.host), '[data-tai-terms-confirmation]')), /when she checked it again/, 'a later read says so'); } finally { await m2.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_payment_card_offers_the_page_and_never_a_yes', sourceRef: 'TaiTermsCard.tsx TermsCard (pay)' }, async () => {
    const p = book({ state: 'payment' }); seed([errand()], [p]);
    const m = await mountNode(<TermsCard b={p} errand={errand()} />);
    try {
      const c = card(m.host); assert.equal(c.getAttribute('data-tai-terms-moment'), 'pay');
      assert.equal(text(q(c, '[data-tai-terms-headline]')), 'Ready for you to pay $40.50.'); assert.equal(text(q(c, '[data-tai-terms-pill]')), 'Yours to do');
      assert.deepEqual(buttons(c), ['Show me the page', 'I\'ve paid', 'Stop here']); assert.equal(q(c, '[data-tai-terms-yes]'), null, 'a payment step has no yes: that button is his to press');
      assert.match(text(c), /she has filled nothing in and will not press it/);
      await click(q(c, '[data-tai-terms-show]')); assert.deepEqual(posts, [{ path: 'booking/show', body: { id: 'booking-demo01' } }], 'it shows him the page; it presses nothing');
      await click(q(c, '[data-tai-terms-paid]')); assert.deepEqual(posts.at(-1), { path: 'booking/paid', body: { id: 'booking-demo01' } }, 'once he has paid himself, she reads the confirmation from the page (H6)');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_change_something_and_stop_here_stop_the_booking_and_press_nothing', sourceRef: 'TaiTermsCard.tsx data-tai-terms-change, data-tai-terms-stop' }, async () => {
    seed([errand()], [book()]);
    const m = await mountNode(<TermsCard b={book()} errand={errand()} />);
    try {
      await click(q(card(m.host), '[data-tai-terms-change]'));
      assert.deepEqual(posts, [{ path: 'booking/stop', body: { id: 'booking-demo01' } }]); assert.equal(text(q(card(m.host), '[role="status"]')), 'Stopped. Tell TIA what to change.');
      await click(q(card(m.host), '[data-tai-terms-stop]')); assert.equal(posts.length, 2); assert.equal(posts[1]!.path, 'booking/stop'); assert.ok(!posts.some(p => p.path === 'booking/yes'), 'nothing here is a yes');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_the_conversations_cards_show_what_waits_and_one_that_just_ended_until_her_reply_ends', sourceRef: 'TaiTermsCard.tsx termsShown, useTermsShown, TaiTermsCards, LINGER_NO_REPLY_MS' }, async () => {
    // v6.8.8.6 session 6 (H9): the host chooses what shows (termsShown / useTermsShown); TaiTermsCards just renders what it is given.
    const mk = (id: string, state: Booking['state'], extra: Partial<Booking> = {}) => book({ id, state, updatedAt: NOW - MIN, errandId: `errand-${id}`, ...(state === 'changed' ? { was: { ...TERMS }, changed: ['total' as const], terms: { ...TERMS, total: '$43.00' } } : {}), ...(state === 'reserved' ? { confirmation: 'PR-1', confirmedBy: 'page' as const } : {}), ...(state === 'step' ? { control: { role: 'button', name: 'Continue' }, fills: [{ label: 'Licence plate', key: 'plate', value: 'DEMO-123' }], purpose: 'continue' } : {}), ...(state === 'needs' ? { needs: ['inTime' as const] } : {}), ...extra });
    const all = [mk('b-asking', 'asking'), mk('b-changed', 'changed'), mk('b-step', 'step'), mk('b-needs', 'needs'), mk('b-signin', 'sign-in', { origin: 'https://parkrdu.com' }), mk('b-pay', 'payment'), mk('b-unsure', 'uncertain'),
      mk('b-reserved', 'reserved'), mk('b-stopped', 'stopped'), mk('b-failed', 'failed', { code: 'label-not-found' }), mk('b-not', 'not-reserved')];
    const none = new Map<string, { sawReply: boolean; since: number }>();
    assert.deepEqual(termsShown(all, none, NOW).map(b => b.id), ['b-asking', 'b-changed', 'b-step', 'b-needs', 'b-signin', 'b-pay', 'b-unsure'], 'what waits on him or on the page; an ended booking is not shown by itself (no age rule any more)');
    assert.deepEqual(termsShown(all, new Map([['b-reserved', { sawReply: true, since: NOW - 60 * MIN }]]), NOW).map(b => b.id).slice(-1), ['b-reserved'], 'one that ended while shown stays while her reply about it is on');
    assert.ok(!termsShown(all, new Map([['b-stopped', { sawReply: false, since: NOW - LINGER_NO_REPLY_MS - 1 }]]), NOW).some(b => b.id === 'b-stopped'), 'one that ended with no reply gives up after a short wait');
    assert.ok(termsShown(all, new Map([['b-stopped', { sawReply: false, since: NOW - LINGER_NO_REPLY_MS + 1 }]]), NOW).some(b => b.id === 'b-stopped'), 'and not before it');
    assert.deepEqual(termsShown(undefined as never, none, NOW), []); assert.deepEqual(termsShown([mk('b-old', 'reserved')], none, NOW), [], 'a booking that had already ended when the page loaded never opens it (no 10-minute memory)');
    const calls: string[] = []; setStandingTransportForTests((async (u: string, i?: RequestInit) => { calls.push(String(u)); return stub(u, i); }) as typeof fetch);
    posts.length = 0;
    const m = await mountNode(<TaiTermsCards bookings={termsShown(all, none, NOW)} />);
    try {
      const shown = qa(m.host, '[data-tai-terms-card]').map(c => `${c.getAttribute('data-tai-terms-card')}:${c.getAttribute('data-tai-terms-moment')}`);
      assert.deepEqual(shown, ['b-asking:ask', 'b-changed:changed', 'b-step:step', 'b-needs:needs', 'b-signin:sign-in', 'b-pay:pay', 'b-unsure:unsure'], 'it shows exactly what it is given, each in its moment');
      await settle(60); assert.equal(calls.filter(c => !c.includes('/prefs')).length, 0, 'TaiTermsCards makes no launcher call of its own (the sign-in card reads the keep-signed-in setting, nothing else)');
    } finally { await m.unmount(); setStandingTransportForTests(stub); }
    const m1 = await mountNode(<TaiTermsCards bookings={[mk('b-stopped', 'stopped'), mk('b-reserved', 'reserved')]} />);
    try { assert.deepEqual(qa(m1.host, '[data-tai-terms-card]').map(c => c.getAttribute('data-tai-terms-moment')), ['stopped', 'done'], 'a booking it is given is shown, whatever its age: the host decided'); } finally { await m1.unmount(); }
    const m2 = await mountNode(<TaiTermsCards bookings={[]} />); try { assert.equal(q(m2.host, '[data-tai-terms-cards]'), null, 'nothing to show: nothing rendered, not an empty box'); } finally { await m2.unmount(); }
    const m3 = await mountNode(<TaiTermsCards bookings={undefined as never} />); try { assert.equal(q(m3.host, '[data-tai-terms-cards]'), null, 'no list passed: no cards, no error'); } finally { await m3.unmount(); }
    // A card's press asks the host to read again (onChanged), and does it once.
    let changed = 0; bookings = [mk('b-asking', 'asking')];
    const m4 = await mountNode(<TaiTermsCards bookings={bookings} onChanged={() => { changed++; }} />);
    try { await click(q(m4.host, '[data-tai-terms-stop]')); assert.equal(changed, 1, 'a change made on a card tells the host to read the bookings again'); } finally { await m4.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_useBookings_shows_no_card_and_does_not_throw_when_the_launcher_answers_empty_or_fails', sourceRef: 'TaiTermsCard.tsx useBookings (missing, failed or malformed bookings read)' }, async () => {
    const Probe = ({ out }: { out: { n: number; seen: string[] } }) => { const { bookings: list } = useBookings(0); out.n = list.length; out.seen = list.map(b => b.id); return <TaiTermsCards bookings={list} />; };
    const answers: Array<[string, () => Response | Promise<Response>]> = [
      ['{} (no bookings list)', () => ({ ok: true, status: 200, json: async () => ({}) }) as Response], ['500', () => ({ ok: false, status: 500, json: async () => ({ ok: false }) }) as Response],
      ['bookings is not a list', () => ({ ok: true, status: 200, json: async () => ({ bookings: 'nope' }) }) as Response], ['a malformed row', () => ({ ok: true, status: 200, json: async () => ({ bookings: [null, {}, { id: 'x' }] }) }) as Response],
      ['the read throws', () => { throw new Error('launcher is down'); }]];
    for (const [label, answer] of answers) {
      setStandingTransportForTests((async () => answer()) as typeof fetch);
      const out = { n: -1, seen: [] as string[] };
      try { const m = await mountNode(<Probe out={out} />); try { await settle(60); assert.equal(out.n, 0, `${label}: no bookings`); assert.equal(q(m.host, '[data-tai-terms-cards]'), null, `${label}: no card, no error`); } finally { await m.unmount(); } }
      finally { setStandingTransportForTests(stub); }
    }
    // And a good answer still shows its card (the hook is not just silent).
    bookings = [book({ id: 'b-good', state: 'asking' })]; const good = { n: -1, seen: [] as string[] };
    const mg = await mountNode(<Probe out={good} />); try { await settle(60); assert.deepEqual(good.seen, ['b-good']); assert.ok(q(mg.host, '[data-tai-terms-card="b-good"]')); } finally { await mg.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_today_shows_the_go_on_button_only_for_a_ready_errand_that_wants_a_booking_has_days_and_a_plate_and_has_no_live_booking', sourceRef: 'TaiErrands.tsx ErrandRow data-tai-errand-book; TaiToday.tsx bookings.find' }, async () => {
    const days = errand().fields;
    const cases: Array<[string, Errand, Booking[], boolean]> = [
      ['ready, wants it, days, plate, no booking', errand(), [], true],
      ['no plate yet: she asks for it on the page, so the button shows (v6.8.8.6 session 6)', errand({ booking: { wanted: true, site: 'practice' } }), [], true],
      ['no site chosen yet: she asks which site first', errand({ booking: { wanted: true, vehicle: 'DEMO-123' } }), [], false],
      ['no wish', errand({ booking: { wanted: false, site: 'practice', vehicle: 'DEMO-123' } }), [], false],
      ['no booking field at all', errand({ booking: undefined }), [], false],
      ['not ready (asking)', errand({ state: 'asking' }), [], false],
      ['no days', errand({ fields: { destination: days.destination! } }), [], false],
      ['a live booking asking', errand(), [book()], false],
      ['a booking waiting on the page (uncertain)', errand(), [book({ state: 'uncertain' })], false],
      ['a reserved booking', errand(), [book({ state: 'reserved', confirmation: 'PR-1' })], false],
      ['a stopped booking: he may try again', errand(), [book({ state: 'stopped' })], true],
      ['a failed booking: he may try again', errand(), [book({ state: 'failed', code: 'label-not-found' })], true],
      ['a booking of ANOTHER errand', errand(), [book({ errandId: 'errand-other001' })], true],
    ];
    for (const [why, e, bs, shown] of cases) {
      seed([e], bs);
      const m = await mountToday();
      try { assert.equal(!!q(m.host, '[data-tai-errand-book]'), shown, `"Go on to the practice site" ${shown ? 'should show' : 'must NOT show'} for: ${why}`); } finally { await m.unmount(); }
    }
    seed([errand()], []);
    const m = await mountToday();
    try {
      const b = q(m.host, '[data-tai-errand-book]')!; assert.equal(text(b), 'Go on to the practice site');
      await click(b);
      assert.deepEqual(posts, [{ path: 'booking/start', body: { errandId: ERRAND_ID, site: 'practice', in: '2026-12-11', out: '2026-12-13', goal: 'Park for the Chicago trip', plate: 'DEMO-123' } }], 'it starts the booking with the errand\'s own site, confirmed days, goal and plate (one call), and presses nothing');
      assert.ok(!posts.some(p => p.path === 'booking/yes'), 'the button is never a yes');
      assert.equal(q(m.host, '[data-tai-errand-book]'), null, 'once the booking exists the button is gone');
      assert.equal(card(m.host).getAttribute('data-tai-terms-moment'), 'ask', 'and its terms card is on the errand\'s row');
    } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_an_errands_row_shows_its_bookings_card_and_steps_for_each_state', sourceRef: 'TaiErrands.tsx ErrandRow (bookingSteps, TermsCard, outcomeLine); errands/booking.ts' }, async () => {
    const STEPS = (n: number) => ['Found the trip', 'Found the lot and price', 'You approve the terms', 'Reserve', 'Confirmation read'].map((l, i) => `${i < n ? 'done' : i === n ? 'now' : 'ahead'}:${l}`);
    const per: Array<[Booking['state'], Booking, number, string | null]> = [
      ['asking', book(), 2, 'ask'], ['changed', CHANGED(), 2, 'changed'], ['uncertain', book({ state: 'uncertain', pressedAt: NOW - MIN }), 3, 'unsure'],
      ['payment', book({ state: 'payment' }), 3, 'pay'], ['reserved', book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page' }), 5, 'done'],
    ];
    for (const [name, b, n, moment] of per) {
      seed([errand()], [b]);
      const m = await mountToday();
      try {
        const r = q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!;
        assert.deepEqual(stepsOf(r), STEPS(n), `${name}: the errand's steps are the booking's`); assert.equal(card(r).getAttribute('data-tai-terms-moment'), moment, `${name}: the card's moment`);
        assert.equal(q(r, '[data-tai-booking-state]'), null, `${name}: a card, so no plain line`); assert.equal(q(r, '[data-tai-errand-book]'), null, `${name}: no second way in`);
        assert.deepEqual(qa(r, '[data-tai-errand-review], [data-tai-errand-cancel]').map(x => text(x)), ['Review', name === 'reserved' ? 'Close this errand' : 'Cancel it'], `${name}: Review and the second action stay (a reserved errand is closed, not cancelled)`);
      } finally { await m.unmount(); }
    }
    // v6.8.8.6 session 6: a stop is a card too (moment `stopped`: her words, why, and for a failed one the page and "look again"); nothing is rendered as a plain line any more
    const STOPS: Array<[string, Booking, string, string, string[], number]> = [
      ['stopped', book({ state: 'stopped' }), 'She stopped here.', 'Nothing more was pressed.', [], 1],
      ['not-reserved', book({ state: 'not-reserved' }), 'The page holds no booking for this.', 'Nothing more was pressed.', [], 3],
      ['failed', book({ state: 'failed', code: 'label-not-found' }), 'She stopped on this page.', 'Why: it could not go on. Nothing more was pressed.', ['Show me the page', 'Look again and go on'], 1]];
    for (const [name, b, headline, sub, btns, at] of STOPS) {
      seed([errand()], [b]);
      const m = await mountToday();
      try {
        const r = q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!, c = q(r, '[data-tai-terms-card]');
        assert.ok(c, `${name}: a card`); assert.equal(c!.getAttribute('data-tai-terms-moment'), 'stopped', `${name}: the stopped moment`);
        assert.equal(text(q(c!, '[data-tai-terms-headline]')), headline, `${name}: her words`); assert.ok(text(c!).includes(sub), `${name}: why, in her words: ${text(c!)}`);
        assert.deepEqual(buttons(c!).filter(x => !['Review', 'Cancel it'].includes(x)), btns, `${name}: its buttons`); assert.equal(q(c!, '[data-tai-terms]'), null, `${name}: no terms rows, nothing to approve`); assert.equal(q(c!, '[data-tai-terms-yes]'), null, `${name}: never a yes`);
        assert.equal(q(r, '[data-tai-booking-state]'), null, `${name}: a card, so no plain line`);
        assert.deepEqual(stepsOf(r), STEPS(at), `${name}: the steps stop where she did (a not-reserved one was pressed once, so it is at Reserve)`);
      } finally { await m.unmount(); }
    }
    // a wish with no booking yet: the booking's steps from the start; no wish: the errand's own three
    seed([errand()], []); let m = await mountToday();
    try { assert.deepEqual(stepsOf(q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!), STEPS(1), 'wants a booking, none yet: found the trip, now the lot and price'); } finally { await m.unmount(); }
    seed([errand({ booking: undefined })], []); m = await mountToday();
    try { assert.deepEqual(stepsOf(q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!), ['done:Found the trip', 'done:Confirm the dates', 'done:Ready to act'], 'no wish: the errand\'s own steps as in 5A'); } finally { await m.unmount(); }
    // a booking of another errand never shows on this one's row
    seed([errand()], [book({ errandId: 'errand-other001' })]); m = await mountToday();
    try { assert.equal(q(m.host, '[data-tai-terms-card]'), null, 'another errand\'s booking does not appear under this one'); } finally { await m.unmount(); }
  });

  await provesAsync({ ...C, id: 'v6886.s5b.g_yes_on_todays_card_sends_the_digest_and_the_card_then_shows_the_new_state', sourceRef: 'TaiToday.tsx useBookings → ErrandRow → TermsCard → client.bookingYes; subscribeErrands' }, async () => {
    seed([errand()], [book()]);
    const m = await mountToday();
    try {
      const old = bookings[0]!;
      const reserved = book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', pressedAt: NOW });
      bookings = [reserved];   // what the launcher holds once the press is read back
      await click(q(card(m.host), '[data-tai-terms-yes]'));
      assert.deepEqual(posts, [{ path: 'booking/yes', body: { id: old.id, digest: old.digest } }], 'one yes with the digest the card showed');
      assert.equal(card(m.host).getAttribute('data-tai-terms-moment'), 'done', 'the listeners were told: Today read the booking again and shows it reserved');
      assert.equal(qa(m.host, '[data-tai-terms-yes]').length, 0, 'no yes left to press twice');
    } finally { await m.unmount(); }
  });
  /* ── session 6B (E1): one errand, one row, a booking per site ── */
  await provesAsync({ ...C, id: 'v6886.s6b.e1_an_errand_with_a_booking_on_two_sites_is_one_row_with_both_sites_the_chosen_one_leading', sourceRef: 'TaiErrands.tsx ErrandRow bookings, bookingsInOrder (data-tai-booking-site); TaiToday.tsx bookings.filter' }, async () => {
    const practice = book({ id: 'booking-book0001-practice', site: 'practice', siteName: 'the practice site', state: 'reserved', confirmation: 'PRACTICE-4471', confirmedBy: 'page', origin: 'http://127.0.0.1:1', updatedAt: NOW - HOUR });
    const parkrdu = book({ id: 'booking-book0001-parkrdu', site: 'parkrdu', siteName: 'ParkRDU', state: 'asking', origin: 'https://www.parkrdu.com', updatedAt: NOW - 2 * MIN });
    // he chose ParkRDU: its card leads; the practice site's booking is a line of its own with the site's name
    seed([errand({ booking: { wanted: true, site: 'parkrdu', vehicle: 'DEMO-123' } })], [practice, parkrdu]);
    let m = await mountToday();
    try {
      assert.equal(qa(m.host, `[data-tai-errand]`).length, 1, 'one row for the one errand');
      const r = q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!;
      assert.equal(card(r).getAttribute('data-tai-terms-card'), 'booking-book0001-parkrdu', 'the card is the chosen site\'s booking');
      const other = qa(r, '[data-tai-booking-site]'); assert.deepEqual(other.map(x => x.getAttribute('data-tai-booking-site')), ['practice'], 'the other site is one line, with its site');
      assert.equal(other[0]!.getAttribute('data-tai-booking-state'), 'reserved'); assert.match(text(other[0]!), /^The practice site: Reserved for \$40\.50\. Confirmation PRACTICE-4471, read from the page\./, 'it names the site and what happened there');
      assert.equal(q(r, '[data-tai-errand-book]'), null, 'ParkRDU already has a live booking: no second way in');
    } finally { await m.unmount(); }
    // he chose the practice site: its (reserved) booking leads as a line, ParkRDU's card is the other
    seed([errand({ booking: { wanted: true, site: 'practice', vehicle: 'DEMO-123' } })], [parkrdu, practice]);
    m = await mountToday();
    try {
      const r = q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!;
      assert.equal(qa(m.host, `[data-tai-errand]`).length, 1, 'still one row'); assert.equal(card(r).getAttribute('data-tai-terms-card'), 'booking-book0001-practice', 'the lead is the practice booking he chose');
      assert.deepEqual(qa(r, '[data-tai-booking-site]').map(x => x.getAttribute('data-tai-booking-site')), ['parkrdu'], 'ParkRDU\'s booking is the one line'); assert.match(text(q(r, '[data-tai-booking-site="parkrdu"]')), /^ParkRDU: /);
    } finally { await m.unmount(); }
    // a trip reserved on the practice site, then wanted on ParkRDU: "Go on to ParkRDU" is offered (the practice booking is not ParkRDU's)
    seed([errand({ booking: { wanted: true, site: 'parkrdu', vehicle: 'DEMO-123' } })], [practice]);
    m = await mountToday();
    try {
      const r = q(m.host, `[data-tai-errand="${ERRAND_ID}"]`)!;
      assert.equal(qa(r, '[data-tai-booking-site]').length, 0, 'one booking only: it leads, no extra line');
      assert.match(text(q(r, '[data-tai-errand-book]')), /^Go on to ParkRDU$/, 'the practice site\'s booking does not hide the button for the site he chose now');
    } finally { await m.unmount(); }
  });

} finally { /* the transport is replaced per test file run */ }

finishEvidenceSuite('v6.8.8.6 session 5B Gate G (app side): the exact-terms card in its five moments, each term\'s source, the yes bound to the card\'s digest, the conversation\'s cards, and the errand\'s booking on Today');
