// v6.8.8.6 session 6, Gate H9 — the exact-terms card is a popover beside the stage, or in Mini where he is talking.
// Production TaiDelivery (the stage's popover and the ideas drawer that gives way to it), production TaiAppHost + TaiCompanion
// (Mini's [data-tai-mini-terms], read from a stubbed standing transport), the real TermsCard in its new moments (step, needs,
// sign-in, stopped), useTermsShown with a fixed clock. Made-up booking (Central, DEMO-123, $40.50). Nothing is pressed anywhere;
// no network; nothing depends on today's date. $0, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type * as THREE from 'three';
import { TaiDelivery } from '../../src/components/TaiDelivery';
import { TermsCard, TaiTermsCards, termsShown, useTermsShown } from '../../src/components/TaiTermsCard';
import TaiAppHost from '../../src/components/TaiAppHost';
import { __resetTaiSessionForTests } from '../../src/components/tai/TaiCompanion';
import { __resetTaiDockForTests } from '../../src/components/tai/useTaiDock';
import { horizon, horizonFrame, __resetHorizonForTests, HORIZON_DEFAULTS } from '../../src/components/tai/horizon/horizonBus';
import { setStandingTransportForTests, type Booking } from '../../src/utils/tai/standing/client';
import { resetBookingLinesForTests, stepSentence, outcomeLine, momentOf, WAITING_MOMENTS } from '../../src/utils/tai/errands/booking';
import { setAnalystBackingForTests, writeFinding, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { __resetDeliveryBusForTests } from '../../src/components/tai/deliveryBus';
import { __resetWaitingForTests } from '../../src/utils/tai/delivery/waiting';
import type { Finding } from '../../src/utils/tai/analyst/finding';
import type { TaiSessionV1 } from '../../src/utils/tai/sessionProtocol';
import { idbPutStrict } from '../../src/utils/idb';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const NOW = new Date(2026, 11, 6, 12).getTime(); Date.now = () => NOW;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const TERMS: Booking['terms'] = { lot: 'Central · covered', in: 'Fri, Dec 11, 2026 · 6:00 am', out: 'Sun, Dec 13, 2026 · 6:00 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11 · 6:00 am' };
const NONE: Booking['terms'] = Object.fromEntries(Object.keys(TERMS).map(k => [k, 'not shown'])) as Booking['terms'];
const book = (over: Partial<Booking> = {}): Booking => ({ id: 'booking-demo01', errandId: 'errand-book0001', scenario: 'book', state: 'asking', site: 'parkrdu', siteName: 'ParkRDU', origin: 'https://parkrdu.com', terms: { ...TERMS }, digest: 'digest-aaaa1111',
  control: { role: 'button', name: 'Reserve' }, page: 'https://parkrdu.com/RaleighDurhamBooking/Details', attempts: 1, createdAt: NOW, updatedAt: NOW, ...over });
const STEP = () => book({ state: 'step', terms: { ...NONE }, control: { role: 'button', name: 'Search' }, purpose: 'search', digest: 'digest-step1', fills: [{ label: 'Entry Date', key: 'in-date', value: '12/11/2026' }, { label: 'Licence plate', key: 'plate', value: 'DEMO-123' }] });
const idea = (): Finding => ({ id: 'f-1', subject: 'cleanup', kind: 'housekeeping', code: 'stale-branch', title: 'Three old branches can go.', summary: 'They were merged weeks ago.', evidence: [{ kind: 'commit', ref: 'abc' }, { kind: 'issue', ref: '12' }], createdAt: Date.now(), state: 'open', actions: ['dismiss', 'file-as-ticket'] });
const session = (): TaiSessionV1 => ({ sessionId: 'sess-1', state: 'listening', mode: 'qwen-apple', activeResponseId: null, turns: [{ id: 'u0', role: 'user', text: 'Morning.', source: 'typed' }, { id: 'a1', role: 'assistant', responseId: 'r1', generatedText: 'Morning, Ty.', heardText: 'Morning, Ty.', delivery: 'completed' }] } as unknown as TaiSessionV1);

// A stubbed standing transport: the bookings the launcher "holds", the prefs, and a record of every POST.
let held: Booking[] = []; const posts: Array<{ path: string; body: any }> = []; let keep: string[] = [];
setStandingTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher/tai/standing/', '').split('?')[0]!;
  const ok = (b: unknown, status = 200) => ({ ok: status < 400, status, json: async () => b }) as Response, body = init?.body ? JSON.parse(String(init.body)) : {};
  if (path === 'bookings') return ok({ bookings: held });
  if (path === 'prefs' && init?.method === 'POST') { if (Array.isArray(body.keepSignedIn)) keep = body.keepSignedIn; posts.push({ path, body }); return ok({ seeApps: true, speakUp: 'important', keepSignedIn: keep }); }
  if (path === 'prefs') return ok({ seeApps: true, speakUp: 'important', keepSignedIn: keep });
  if (init?.method === 'POST') { posts.push({ path, body }); return ok({ ok: true, booking: held[0] ?? book() }); }
  return ok({}, 404);
}) as typeof fetch);
globalThis.fetch = (async () => Response.json({ ok: true })) as typeof fetch;

/* ── the moments that are new: a step, a value she needs, his sign-in, a stop ──────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s6.h_the_card_in_its_new_moments_step_needs_sign_in_stopped', sourceRef: 'TaiTermsCard.tsx TermsCard (step, needs, sign-in, stopped), StepRows, NeedsForm, SignIn' }, async () => {
  const mount = async (node: React.ReactNode) => { const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); await act(async () => { root.render(node); await new Promise(r => setTimeout(r, 80)); }); return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } }; };
  const click = async (el: Element | null) => { assert.ok(el, 'control present'); await act(async () => { (el as HTMLElement).click(); await new Promise(r => setTimeout(r, 80)); }); };
  const btns = (el: Element) => [...el.querySelectorAll('button')].map(b => text(b));
  posts.length = 0;
  // the asking moment's contents are unchanged: the eight terms, the one primary yes
  let m = await mount(<TermsCard b={book()} />);
  try {
    const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(c.getAttribute('data-tai-terms-moment'), 'ask');
    assert.deepEqual([...c.querySelectorAll('[data-tai-term]')].map(r => r.getAttribute('data-tai-term')), ['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling']);
    assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'Reserve this for $40.50?'); assert.deepEqual(btns(c), ['Yes, press Reserve', 'Change something', 'Stop here']);
    assert.match(text(c), /ParkRDU · parkrdu\.com/, 'the site, under the pill');
  } finally { await m.unmount(); }
  // step: that one control on that page, every value she will type, nothing pressed
  m = await mount(<TermsCard b={STEP()} />);
  try {
    const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(c.getAttribute('data-tai-terms-moment'), 'step');
    assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'Press Search?'); assert.match(text(c), /She would press it to find parking for your dates\. Nothing has been pressed\./);
    assert.equal(c.querySelector('[data-tai-terms]'), null, 'a step shows no terms rows (the page shows none)');
    assert.deepEqual([...c.querySelectorAll('[data-tai-step-fill]')].map(r => `${r.getAttribute('data-tai-step-fill')}=${text(r.querySelector('.ui-list-title'))}`), ['in-date=12/11/2026', 'plate=DEMO-123'], 'each value shown before it is typed');
    assert.equal(text(c.querySelector('[data-tai-step-control] .ui-list-title')), 'Search'); assert.equal(text(c.querySelector('[data-tai-step] .ui-list-title')), 'parkrdu.com');
    assert.deepEqual(btns(c), ['Yes, press Search', 'Show me the page', 'Stop here']);
    await click(c.querySelector('[data-tai-step-yes]')); assert.deepEqual(posts, [{ path: 'booking/yes', body: { id: 'booking-demo01', digest: 'digest-step1' } }], 'his yes names the step\'s own digest');
  } finally { await m.unmount(); }
  // a step with only values to type
  m = await mount(<TermsCard b={{ ...STEP(), control: null, purpose: 'details' }} />);
  try { const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'Type these details?'); assert.deepEqual(btns(c), ['Yes, type these', 'Show me the page', 'Stop here']); assert.equal(c.querySelector('[data-tai-step-control]'), null); } finally { await m.unmount(); }
  // needs: a form; only what he gives is sent, once, and the button stays off while empty
  posts.length = 0;
  m = await mount(<TermsCard b={book({ state: 'needs', terms: { ...NONE }, control: null, needs: ['inTime', 'email'] })} />);
  try {
    const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(c.getAttribute('data-tai-terms-moment'), 'needs'); assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'She needs a detail to go on.');
    assert.deepEqual([...c.querySelectorAll('[data-tai-need]')].map(r => r.getAttribute('data-tai-need')), ['inTime', 'email']);
    assert.match(text(c.querySelector('[data-tai-need="inTime"]')), /the time the car goes in/); assert.match(text(c.querySelector('[data-tai-need="email"]')), /your email/);
    assert.equal(c.querySelector<HTMLButtonElement>('[data-tai-needs-give]')!.disabled, true, 'nothing given yet: nothing to send');
    const input = c.querySelector<HTMLInputElement>('[data-tai-need="inTime"] input')!;
    const reactProps = (e: Element) => (e as unknown as Record<string, Record<string, (ev?: unknown) => void>>)[Object.keys(e).find(k => k.startsWith('__reactProps'))!]!;
    await act(async () => { reactProps(input).onChange!({ target: { value: '6:00 am' }, currentTarget: { value: '6:00 am' } }); await new Promise(r => setTimeout(r, 30)); });
    assert.equal(c.querySelector<HTMLButtonElement>('[data-tai-needs-give]')!.disabled, false);
    await act(async () => { reactProps(c.querySelector('[data-tai-needs]')!).onSubmit!({ preventDefault() {} }); await new Promise(r => setTimeout(r, 80)); }); assert.deepEqual(posts, [{ path: 'booking/provide', body: { id: 'booking-demo01', values: { inTime: '6:00 am' } } }], 'only what he gave');
  } finally { await m.unmount(); }
  // sign-in: "Keep me signed in" is off by default, in her browser only; he signs in himself and says so
  posts.length = 0; keep = [];
  m = await mount(<TermsCard b={book({ state: 'sign-in', terms: { ...NONE }, control: null })} />);
  try {
    await settle(60);
    const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(c.getAttribute('data-tai-terms-moment'), 'sign-in'); assert.equal(text(c.querySelector('[data-tai-terms-pill]')), 'Yours to do');
    assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'This site wants you signed in.'); assert.match(text(c), /She never sees or types your password\./);
    const row = c.querySelector('[data-tai-keep-signed-in]')!, toggle = row.querySelector<HTMLElement>('[role="switch"], input[type="checkbox"], button[aria-checked]')!;
    assert.ok(toggle, 'a toggle (never a checkbox in the design: a switch)'); assert.match(text(row), /Keep me signed in on parkrdu\.com/); assert.match(text(row), /In her browser only\. Off: she starts signed out each time\./);
    assert.ok(toggle.getAttribute('aria-checked') === 'false' || (toggle as HTMLInputElement).checked === false, 'off by default');
    assert.deepEqual(keep, [], 'nothing is kept until he turns it on'); assert.ok(!posts.some(p => p.path === 'prefs'), 'reading the setting saves nothing');
    assert.deepEqual(btns(c).filter(x => !x.endsWith('Keep me signed in on parkrdu.com')), ['Show me the page', 'I\'ve signed in', 'Stop here']);
    await click(toggle); assert.deepEqual(keep, ['https://parkrdu.com'], 'turned on for this origin only'); assert.deepEqual(posts.at(-1), { path: 'booking/show', body: { id: 'booking-demo01' } }, 'the choice is saved, then her window comes forward (s4 A1)'); assert.deepEqual(posts.filter(x => x.path === 'prefs').at(-1), { path: 'prefs', body: { keepSignedIn: ['https://parkrdu.com'] } });
    await click(toggle); assert.deepEqual(keep, [], 'and off again');
    await click(c.querySelector('[data-tai-signed-in]')); assert.deepEqual(posts.at(-1), { path: 'booking/go-on', body: { id: 'booking-demo01' } }, 'he says he signed in; she reads the page again');
  } finally { await m.unmount(); }
  // a site that is not https cannot be kept
  m = await mount(<TermsCard b={book({ state: 'sign-in', terms: { ...NONE }, control: null, origin: 'http://127.0.0.1:4100' })} />);
  try { await settle(60); const t = m.host.querySelector<HTMLElement>('[data-tai-keep-signed-in] [role="switch"], [data-tai-keep-signed-in] input, [data-tai-keep-signed-in] button[aria-checked]')!; assert.ok((t as HTMLInputElement).disabled || t.getAttribute('aria-disabled') === 'true', 'the toggle is not offered for a site that is not https'); } finally { await m.unmount(); }
  // stopped: her words, why; a failed one can be shown or looked at again
  posts.length = 0;
  m = await mount(<TermsCard b={book({ state: 'failed', code: 'stuck-on-page', terms: { ...NONE }, control: null })} />);
  try {
    const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(c.getAttribute('data-tai-terms-moment'), 'stopped'); assert.equal(text(c.querySelector('[data-tai-terms-pill]')), 'Stopped');
    assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'She stopped on this page.'); assert.match(text(c), /Why: the page did not move on\. Nothing more was pressed\./); assert.deepEqual(btns(c), ['Show me the page', 'Look again and go on']);
    await click(c.querySelector('[data-tai-terms-goon]')); assert.deepEqual(posts, [{ path: 'booking/go-on', body: { id: 'booking-demo01' } }]);
  } finally { await m.unmount(); }
  // a payment card after a confirmation was not found names that, and offers "I've paid" again; a reserved card shows the email
  m = await mount(<TermsCard b={book({ state: 'payment', code: 'no-confirmation-yet', control: null, digest: '' })} />);
  try { const c = m.host.querySelector('[data-tai-terms-card]')!; assert.equal(text(c.querySelector('[data-tai-terms-headline]')), 'No confirmation on the page yet.'); assert.equal(c.querySelector('[data-tai-terms-yes]'), null); } finally { await m.unmount(); }
  m = await mount(<TermsCard b={book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', paidAt: NOW, email: { from: 'bookings@example.com', subject: 'Your reservation PR-1234', date: '2026-12-10', matchedAt: NOW } })} />);
  try { const c = m.host.querySelector('[data-tai-terms-card]')!; assert.match(text(c.querySelector('[data-tai-terms-confirmation]')), /You paid\./); assert.match(text(c.querySelector('[data-tai-terms-email]')), /“Your reservation PR-1234” from bookings@example\.com, 2026-12-10/); } finally { await m.unmount(); }
  // the moments: which wait on him
  assert.deepEqual([...WAITING_MOMENTS], ['ask', 'changed', 'step', 'needs', 'sign-in', 'pay']); assert.equal(momentOf(book({ state: 'changed', terms: { ...NONE } })), 'step', 'a step whose page shows no terms that changed is asked again as a step');
});

/* ── the words she says: the lot, once; terms not shown are named ──────────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s6.h_her_words_say_the_lot_once_and_name_what_the_page_does_not_show', sourceRef: 'errands/booking.ts termsSentence, stepSentence, outcomeLine, lotLine' }, async () => {
  resetBookingLinesForTests();
  assert.match(stepSentence({ ...STEP(), control: { role: 'button', name: 'Continue' }, fills: [] }), /^On ParkRDU, next I'll press Continue to find parking for your dates\. That button needs your yes\. Shall I\?$/);
  const t = outcomeLine(book({ terms: { ...TERMS, lot: 'not shown', cancelling: 'not shown' } }));
  assert.match(t, /^Here's what ParkRDU shows: .*\$36\.00 plus \$4\.50 fees, \$40\.50 in all\. The page doesn't show the lot and the cancelling terms\. Shall I press Reserve\?$/);
  assert.match(outcomeLine(book({ state: 'needs', needs: ['inTime', 'email'], terms: { ...NONE }, control: null })), /^To go on with ParkRDU I need the time the car goes in and your email\. What are they\?$/);
  assert.match(outcomeLine(book({ state: 'sign-in', terms: { ...NONE }, control: null })), /^ParkRDU wants you signed in\. Sign in yourself in my window; I won't see or type your password\./);
  assert.match(outcomeLine(book({ state: 'payment', terms: { ...NONE }, control: null })), /Everything up to payment is done\. The next step takes payment, so that one is yours\. I've filled nothing in/, 'no total, none claimed');
});

await provesAsync({ ...C, id: 'v6886.s6.h_an_ask_first_step_sentence_reads_cleanly_with_the_values_she_will_type', sourceRef: 'errands/booking.ts stepSentence' }, async () => {
  resetBookingLinesForTests();
  const said = stepSentence({ ...STEP(), lotPicked: 'Central Parking', values: { lot: 'Central' } });
  assert.match(said, /^I picked Central, as you confirmed: the page calls it Central Parking\. On ParkRDU, next I'll type 12\/11\/2026 into Entry Date and DEMO-123 into Licence plate, then press Search to find parking for your dates\. That button needs your yes\. Shall I\?$/);
  assert.doesNotMatch(stepSentence({ ...STEP(), lotPicked: 'Central Parking', values: { lot: 'Central' } }), /I picked/, 'the lot is said once per booking');
});

/* ── which bookings show, and how long ─────────────────────────────────────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s6.h_useTermsShown_opens_for_a_waiting_booking_and_closes_when_her_reply_ends', sourceRef: 'TaiTermsCard.tsx useTermsShown, termsShown' }, async () => {
  const Probe = ({ list, reply, out }: { list: Booking[]; reply: boolean; out: { ids: string[] } }) => { const shown = useTermsShown(list, reply); out.ids = shown.map(b => b.id); return <TaiTermsCards bookings={shown} />; };
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host); const out = { ids: [] as string[] };
  const show = async (list: Booking[], reply: boolean) => { await act(async () => { root.render(<Probe list={list} reply={reply} out={out} />); await new Promise(r => setTimeout(r, 40)); }); return [...out.ids]; };
  try {
    assert.deepEqual(await show([book({ state: 'reserved', confirmation: 'PR-0' })], false), [], 'one that had already ended when the page loaded does not open it');
    assert.deepEqual(await show([book({ id: 'b1' })], false), ['b1'], 'one waiting on him opens it by itself');
    assert.deepEqual(await show([book({ id: 'b1' })], true), ['b1'], 'and stays while she speaks');
    assert.deepEqual(await show([book({ id: 'b1', state: 'reserved', confirmation: 'PR-1', confirmedBy: 'page' })], true), ['b1'], 'reserved: it stays while her reply about it is on');
    assert.deepEqual(await show([book({ id: 'b1', state: 'reserved', confirmation: 'PR-1', confirmedBy: 'page' })], false), [], 'her reply ended: it closes');
    assert.deepEqual(await show([book({ id: 'b2', state: 'step', terms: { ...NONE } })], false), ['b2']);
    assert.deepEqual(await show([book({ id: 'b2', state: 'stopped', terms: { ...NONE } })], true), ['b2'], 'a stop lingers the same way'); assert.deepEqual(await show([book({ id: 'b2', state: 'stopped', terms: { ...NONE } })], false), []);
    // never a launcher call of its own
    assert.ok(termsShown([book()], new Map(), NOW).length === 1);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

/* ── the stage: a popover beside the ring; the ideas drawer gives way ──────────────────────────────────────────────────────── */
await provesAsync({ ...C, id: 'v6886.s6.h_on_the_stage_the_terms_card_is_a_popover_and_the_ideas_drawer_gives_way', sourceRef: 'TaiDelivery.tsx termsCard → [data-tai-terms-popover], termsOnStage' }, async () => {
  let saved: string | null = null; setAnalystBackingForTests({ load: async () => saved, save: async t => { saved = t; } }); await loadAnalyst(); await writeFinding(idea());
  setSleepTransportForTests(async () => new Response(JSON.stringify({ changes: [] })));
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth'), heightWas = Object.getOwnPropertyDescriptor(window, 'innerHeight');
  Object.defineProperty(window, 'innerWidth', { value: 1400, configurable: true }); Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });
  // a stage ring: the horizon in full mode on a fixed anchor (the real geometry the popover is placed from)
  __resetHorizonForTests(); const detach = horizon.attach({ anchor: () => ({ x: 600, y: 420, radius: 120 }), stage: () => ({ x: 0, y: 0, w: 1400, h: 900 }) });
  horizon.publish({ mode: 'full', reduced: true, settings: { ...HORIZON_DEFAULTS, enabled: true } }); horizon.setDrawable(true);
  for (let i = 0, t = 1e6; i < 240; i++) horizonFrame(t += 16.7);
  __resetDeliveryBusForTests(); __resetWaitingForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const termsNode = <TaiTermsCards bookings={[book()]} />;
  try {
    await act(async () => root.render(<TaiDelivery session={session()} firstReadMs={0} />)); await settle(80);
    const node = document.querySelector<HTMLButtonElement>('[data-tai-open-node="ideas"]')!; assert.ok(node, 'the ideas node'); assert.equal(node.dataset.anchor, 'ring', 'on the stage (no Mini dock)');
    assert.equal(document.querySelector('[data-tai-terms-popover]'), null, 'no card, no popover');
    await act(async () => node.click()); assert.ok(document.querySelector('[data-tai-drawer][data-tai-drawer-list="ideas"]'), 'the ideas drawer opens');
    // a card waits: the popover opens by itself, and the ideas drawer gives way
    await act(async () => root.render(<TaiDelivery session={session()} firstReadMs={0} termsCard={termsNode} />)); await settle(60);
    const pop = document.querySelector<HTMLElement>('[data-tai-terms-popover]')!; assert.ok(pop, 'it opens by itself');
    assert.ok(pop.classList.contains('tai-terms-popover') && pop.classList.contains('tai-drawer'), 'drawn as the popover beside the stage');
    assert.equal(pop.getAttribute('role'), 'dialog'); assert.equal(pop.getAttribute('aria-label'), 'Exact terms'); assert.equal(pop.dataset.anchor, 'ring');
    assert.ok(pop.querySelector('[data-tai-terms-card="booking-demo01"]'), 'the card is in it, its contents the locked mock-up\'s'); assert.equal(pop.querySelectorAll('[data-tai-term]').length, 8);
    assert.equal(document.querySelector('[data-tai-drawer]:not([data-tai-terms-popover])'), null, 'while it is open the ideas popover gives way');
    const left = parseFloat(pop.style.left), top = parseFloat(pop.style.top); assert.ok(left > 600 + 120, `clear of the ring (x ${left})`); assert.ok(Number.isFinite(top) && top >= 16, `inside the window (y ${top})`);
    assert.equal(document.querySelectorAll('[data-tai-terms-popover]').length, 1, 'one popover');
    // he answers: it closes, and the ideas drawer he had open comes back
    await act(async () => root.render(<TaiDelivery session={session()} firstReadMs={0} termsCard={null} />)); await settle(60);
    assert.equal(document.querySelector('[data-tai-terms-popover]'), null, 'answered: closed'); assert.ok(document.querySelector('[data-tai-drawer][data-tai-drawer-list="ideas"]'), 'and the ideas popover is back where it was');
    // it never shifts the stage's composer: nothing is added to the stage's own tree, the popover is portalled to the body
    assert.ok(pop.parentElement === document.body || !host.contains(pop), 'the popover is not inside the stage\'s own layout');
  } finally {
    await act(async () => root.unmount()); host.remove(); detach(); __resetHorizonForTests(); __resetDeliveryBusForTests(); __resetWaitingForTests(); setSleepTransportForTests(null); setAnalystBackingForTests(null);
    for (const [k, d] of [['innerWidth', widthWas], ['innerHeight', heightWas]] as const) { if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k]; }
  }
});

await provesAsync({ ...C, id: 'v6886.s6.h_in_mini_the_popover_is_not_drawn_the_card_sits_where_he_is_talking', sourceRef: 'TaiDelivery.tsx (no popover with the Mini dock); TaiCompanion.tsx data-tai-mini-terms' }, async () => {
  const widthWas = Object.getOwnPropertyDescriptor(window, 'innerWidth'); Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
  const dock = document.createElement('div'); dock.setAttribute('data-tai-dock', ''); const orb = document.createElement('div'); orb.className = 'tai-dock-orb';
  orb.getBoundingClientRect = () => ({ left: 100, top: 100, width: 60, height: 60, right: 160, bottom: 160, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect; dock.append(orb); document.body.append(dock);
  __resetDeliveryBusForTests(); __resetWaitingForTests(); __resetHorizonForTests();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<TaiDelivery session={session()} firstReadMs={0} termsCard={<TaiTermsCards bookings={[book()]} />} />)); await settle(80);
    assert.equal(document.querySelector('[data-tai-terms-popover]'), null, 'with Mini docked the delivery draws no popover');
    assert.equal(document.querySelector('[data-tai-terms-card]'), null, 'and no card of its own');
  } finally { await act(async () => root.unmount()); host.remove(); dock.remove(); __resetDeliveryBusForTests(); __resetWaitingForTests(); if (widthWas) Object.defineProperty(window, 'innerWidth', widthWas); else delete (window as unknown as Record<string, unknown>).innerWidth; }
});

/* ── Mini, through the host: the bookings the launcher holds → [data-tai-mini-terms] ───────────────────────────────────────── */
const make = (canvas: HTMLCanvasElement) => ({ domElement: canvas, setClearColor() {}, setPixelRatio() {}, setSize() {}, render() {}, dispose() {}, forceContextLoss() {} } as unknown as THREE.WebGLRenderer);
const createElement = document.createElement.bind(document);
document.createElement = ((tag: string, o?: ElementCreationOptions) => { const el = createElement(tag, o); if (tag === 'canvas') (el as HTMLCanvasElement).getContext = (() => null) as HTMLCanvasElement['getContext']; return el; }) as typeof document.createElement;
const g = globalThis as unknown as { getComputedStyle?: unknown; innerWidth: number; innerHeight: number; requestAnimationFrame?: unknown; cancelAnimationFrame?: unknown };
if (typeof g.getComputedStyle !== 'function') g.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '1', getPropertyValue: () => '' });
g.innerWidth = 1440; g.innerHeight = 900;
if (typeof g.requestAnimationFrame !== 'function') { g.requestAnimationFrame = (f: (t: number) => void) => setTimeout(() => f(Date.now()), 16) as unknown as number; g.cancelAnimationFrame = (id: number) => clearTimeout(id); }
const elementProto = Object.getPrototypeOf(createElement('div'));
Object.defineProperties(elementProto, { clientWidth: { configurable: true, get: () => 640 }, clientHeight: { configurable: true, get: () => 400 }, offsetHeight: { configurable: true, get: () => 120 }, offsetWidth: { configurable: true, get: () => 200 } });
elementProto.getBoundingClientRect = function (this: Element) { const d = this.classList?.contains('tai-dock') ? { left: 1300, top: 740, width: 132, height: 132 } : { left: 0, top: 0, width: 640, height: 400 }; return { ...d, x: d.left, y: d.top, right: d.left + d.width, bottom: d.top + d.height, toJSON() {} }; };
function Shell() { const [p] = useState('hub'); return <><main className="main-content"><section data-route={p}>{p}</section></main><TaiAppHost route={p} space={p} onNavigate={async () => {}} companion={{ webgl: true, createRenderer: make }} /></>; }

await provesAsync({ ...C, id: 'v6886.s6.h_mini_shows_the_waiting_terms_card_in_data_tai_mini_terms_and_not_in_the_approvals_area', sourceRef: 'TaiAppHost.tsx useTermsShown → conversation.termsCard; TaiCompanion.tsx termsWaiting → [data-tai-mini-terms]' }, async () => {
  __resetTaiSessionForTests(); __resetTaiDockForTests(); __resetHorizonForTests();
  await idbPutStrict('test-lab:experiments:v1', JSON.stringify([{ id: 'tai-companion', status: 'experiment', note: '', updatedAt: 0 }]));
  held = []; posts.length = 0;
  const el = createElement('div'); document.body.append(el); const root = createRoot(el);
  const whisper = () => document.querySelector<HTMLElement>('[data-tai-whisper]');
  try {
    await act(async () => root.render(<Shell />)); await settle(200);
    assert.ok(document.querySelector('[data-tai-summon]'), 'TIA is docked as Mini'); assert.equal(document.querySelector('[data-tai-mini-terms]'), null, 'no booking: nothing in Mini');
    // a booking is waiting on him (the host reads the bookings when an errand or booking changes)
    held = [book()];
    const { notifyErrandListenersForTests } = await import('../../src/utils/tai/standing/client') as { notifyErrandListenersForTests?: () => void };
    if (notifyErrandListenersForTests) await act(async () => notifyErrandListenersForTests()); else await act(async () => { root.render(<Shell key="again" />); });
    await settle(250);
    const mini = whisper()?.querySelector('[data-tai-mini-terms]'); assert.ok(mini, 'Mini opens by itself and shows the card where he is talking');
    assert.ok(mini!.querySelector('[data-tai-terms-card="booking-demo01"]'), 'the exact-terms card is in it'); assert.equal(whisper()!.querySelector('[data-tai-mini-approvals]'), null, 'not in the approvals area (the review cards\')');
    assert.equal(document.querySelector('[data-tai-terms-popover]'), null, 'and no stage popover');
    const yes = mini!.querySelector<HTMLElement>('[data-tai-terms-yes]')!; assert.ok(yes); await act(async () => { yes.click(); await new Promise(r => setTimeout(r, 60)); });
    assert.deepEqual(posts.filter(p => p.path.startsWith('booking')), [{ path: 'booking/yes', body: { id: 'booking-demo01', digest: 'digest-aaaa1111' } }], 'his yes from Mini is for this card\'s digest');
  } finally { await act(async () => root.unmount()); el.remove(); }
});

await provesAsync({ ...C, id: 'v6886.s6.h_the_host_no_longer_puts_the_card_in_the_approvals_slot_and_the_old_card_age_is_gone', sourceRef: 'TaiAppHost.tsx, TaiTermsCard.tsx (source scan)' }, async () => {
  const host = readFileSync('src/components/TaiAppHost.tsx', 'utf8'), card = readFileSync('src/components/TaiTermsCard.tsx', 'utf8');
  assert.match(host, /approvals: <TaiRetrievalApprovals \/>, approvalWaiting: taiApprovalWaiting, termsCard,/, 'the approvals slot holds the review cards only; the terms card is its own prop');
  assert.ok(!/approvals:[^,]*TaiTermsCards/.test(host), 'no terms card in approvals'); assert.ok(!card.includes('CARD_RECENT_MS'), 'the ten-minute memory is gone');
  assert.match(host, /useTermsShown\(bookings, replyInProgress\(session\)\)/);
});

finishEvidenceSuite('v6.8.8.6 session 6 Gate H9: the exact-terms card as a popover beside the stage and in Mini, its new moments, the sign-in toggle (off by default), and how long it shows');
