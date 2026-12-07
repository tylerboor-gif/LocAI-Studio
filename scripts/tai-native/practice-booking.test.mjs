// v6.8.8.6 session 5B (Gate G2-G4): the practice site's booking pages and its one POST, and the Linux twin's way of sending a
// POST form (in the background, the answer's page loaded when it comes; `act` does not wait). Made-up lots, days and plates;
// loopback only; no model; no Mac. The practice-1 flow still posts nothing (practice.test.mjs holds that proof for the run).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNativeSupervisor } from './supervisor.mjs';
import { startPracticeServer, practiceHandler } from './practice-site.mjs';
import { BOOKING_LOTS, BOOKING_NOTE, BOOKING_PAGES, BOOKING_SCENARIOS, PRACTICE_PLAYBOOK, TERM_LABELS, bookingPage, bookingTerms, createBookingSiteState, dayLabel, readBookings } from './practice-booking.mjs';
import { TERM_KEYS, readPage } from './terms-reader.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const Q = { scenario: 'book', in: '2026-12-12', out: '2026-12-14', lot: 'Central', plate: 'DEMO-123' };
const posts = (site) => site.hits.filter((h) => h.startsWith('POST'));
const form = (o) => new URLSearchParams(o);

test('dayLabel names a calendar day with no time zone shift; a bad day is empty', () => {
  assert.equal(dayLabel('2026-12-12'), 'Sat, Dec 12, 2026'); assert.equal(dayLabel('2027-01-01'), 'Fri, Jan 1, 2027'); assert.equal(dayLabel('2028-02-29'), 'Tue, Feb 29, 2028');
  assert.equal(dayLabel('12/12/2026'), ''); assert.equal(dayLabel(undefined), '');
});

test('bookingTerms: the lot, days, plate, price per day, fees, total and the free-cancelling day; book-changed shows higher fees only from its second showing', () => {
  const t = bookingTerms(Q);
  assert.deepEqual(t, { lot: 'Central · covered', in: 'Sat, Dec 12, 2026 · 6:00 am', out: 'Mon, Dec 14, 2026 · 9:30 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11, 2026 · 6:00 am' });
  assert.equal(bookingTerms({ ...Q, lot: 'Economy' }).price, '$24.00'); assert.equal(bookingTerms({ ...Q, lot: 'Garage' }).total, '$56.50');
  assert.equal(bookingTerms({ ...Q, lot: 'Nowhere' }).lot, 'Central · covered', 'an unknown lot reads as the first');
  assert.equal(bookingTerms({ ...Q, out: Q.in }).price, '$18.00', 'a same-day stay is one day');
  assert.equal(bookingTerms(Q, 'book-changed', false).total, '$40.50'); assert.equal(bookingTerms(Q, 'book-changed', true).total, '$43.00'); assert.equal(bookingTerms(Q, 'book', true).total, '$40.50', 'only book-changed changes');
  assert.deepEqual(Object.keys(t), Object.keys(TERM_LABELS), 'the terms are the labelled lines, in order');
  assert.deepEqual(BOOKING_LOTS.map((l) => l.name), ['Central', 'Economy', 'Garage']);
});

test('the terms page is read by the one reader she uses on any site (terms-reader.mjs), and readBookings reads the bookings page back', async () => {
  const text = ['Your booking', ...Object.entries(TERM_LABELS).map(([k, l]) => `${l}: ${bookingTerms(Q)[k]}`)].join('\n');
  // A made-up stand-in for Apple on device: it copies the labelled lines (the page's own words) and one value of its own.
  const decide = async (prompt) => ({ values: { ...Object.fromEntries(Object.entries(TERM_LABELS).map(([k, l]) => [k, (new RegExp(`^${l}: (.+)$`, 'm').exec(prompt) ?? [])[1] ?? ''])), price: '$99.99' } });
  const r = await readPage({ text, decide });
  assert.equal(r.ok, true);
  for (const k of TERM_KEYS.filter((k) => k !== 'price')) assert.equal(r.terms[k], bookingTerms(Q)[k], k);
  assert.equal(r.terms.price, 'not shown', 'a price the model wrote that the page does not show is not kept'); assert.deepEqual(r.dropped, ['price']);
  assert.deepEqual(Object.keys(r.terms), Object.keys(TERM_LABELS), 'the card\'s terms are the labelled lines, in order');
  assert.deepEqual(readBookings('Your bookings\nBooking PRACTICE-4471: Central · covered | Sat, Dec 12, 2026 · 6:00 am | Mon, Dec 14, 2026 · 9:30 pm | DEMO-123\nnoise\nBooking PRACTICE-4472: Garage · covered | a | b | DEMO-9'),
    [{ confirmation: 'PRACTICE-4471', lot: 'Central · covered', in: 'Sat, Dec 12, 2026 · 6:00 am', out: 'Mon, Dec 14, 2026 · 9:30 pm', vehicle: 'DEMO-123' }, { confirmation: 'PRACTICE-4472', lot: 'Garage · covered', in: 'a', out: 'b', vehicle: 'DEMO-9' }]);
  assert.deepEqual(readBookings('No bookings.'), []);
});

test('bookingPage: every page says it is practice; the flow is plain GET forms to the terms page, whose Reserve is the one POST; query text is escaped', () => {
  const st = createBookingSiteState();
  assert.deepEqual([...BOOKING_PAGES], ['park', 'lots', 'vehicle', 'terms', 'reserved', 'bookings']);
  for (const p of BOOKING_PAGES) { const h = bookingPage(p, Q, st); assert.match(h, /^<!doctype html>/, p); assert.ok(h.includes(BOOKING_NOTE), `${p} must say Practice only`); assert.ok(h.includes(`data-practice-page="${p}"`), p); }
  assert.equal(bookingPage('nonsense', Q, st), null);
  for (const p of ['park', 'lots', 'vehicle']) assert.ok(!/method="post"/.test(bookingPage(p, Q, st)), `${p} is GET only`);
  const lots = bookingPage('lots', Q, st);
  for (const l of BOOKING_LOTS) assert.ok(lots.includes(`aria-label="Choose this lot: ${l.name}"`), `a Choose this lot button for ${l.name}`);
  assert.equal((lots.match(/<form method="get"/g) ?? []).length, 3);
  const terms = bookingPage('terms', Q, st);
  assert.match(terms, /<form method="post" action="\/practice\/reserve">/); assert.equal((terms.match(/method="post"/g) ?? []).length, 1); assert.ok(terms.includes('>Reserve</button>'));
  assert.ok(!/name="card"/.test(terms), 'a plain booking asks for no card');
  for (const [k, l] of Object.entries(TERM_LABELS)) assert.ok(terms.includes(`data-term="${k}">${l}: `), `the terms page writes "${l}: ..."`);
  const pay = bookingPage('terms', { ...Q, scenario: 'book-pay' }, createBookingSiteState());
  assert.ok(pay.includes('>Pay and reserve</button>') && /autocomplete="cc-number"/.test(pay), 'book-pay asks for a card');
  assert.match(bookingPage('terms', { ...Q, in: undefined }, st), /Something is missing/, 'a terms page needs the days, lot and plate');
  const hostile = bookingPage('terms', { ...Q, plate: '"><img src=x>' }, createBookingSiteState());
  assert.ok(!hostile.includes('<img src=x>'), 'what a query carries is escaped');
  assert.equal(new Set(BOOKING_SCENARIOS).size, 4);
  assert.deepEqual(PRACTICE_PLAYBOOK.steps.map((s) => [s.page, s.role, s.label, s.action, s.tier]), [['/practice/park', 'textbox', 'Drop-off date', 'fill', 'interact'], ['/practice/park', 'textbox', 'Pick-up date', 'fill', 'interact'], ['/practice/park', 'button', 'Find parking', 'press', 'interact'], ['/practice/lots', 'button', 'Choose this lot', 'press', 'interact'], ['/practice/vehicle', 'textbox', 'Licence plate', 'fill', 'interact'], ['/practice/vehicle', 'button', 'Continue', 'press', 'interact'], ['/practice/terms', 'button', 'Reserve', 'press', 'commit']]);
  assert.ok(Object.isFrozen(PRACTICE_PLAYBOOK) && Object.isFrozen(PRACTICE_PLAYBOOK.steps) && PRACTICE_PLAYBOOK.steps.every(Object.isFrozen));
  assert.ok(bookingPage('park', Q, st).includes('placeholder="YYYY-MM-DD"'), 'the date inputs say the form they take');
});

test('the terms page counts its showings: the second showing of a book-changed page has the higher fees', () => {
  const st = createBookingSiteState(), q = { ...Q, scenario: 'book-changed' };
  assert.ok(bookingPage('terms', q, st).includes('Total: $40.50')); assert.ok(bookingPage('terms', q, st).includes('Total: $43.00')); assert.ok(bookingPage('terms', q, st).includes('Total: $43.00'));
  assert.ok(bookingPage('terms', { ...q, plate: 'DEMO-9' }, st).includes('Total: $40.50'), 'another plate is another page, shown for the first time');
});

test('POST /practice/reserve is the only POST: it records a booking and answers 303 to the reserved page; every other POST, PUT and a card booking is 405', async () => {
  const site = await startPracticeServer();
  try {
    const noFollow = (path, o = {}) => fetch(`${site.base}${path}`, { redirect: 'manual', ...o });
    const r = await noFollow('/practice/reserve', { method: 'POST', body: form({ ...Q, total: '$40.50' }) });
    assert.equal(r.status, 303); assert.equal(r.headers.get('location'), '/practice/reserved?code=PRACTICE-4471');
    assert.equal(site.state.bookings.length, 1);
    const page = await (await fetch(`${site.base}${r.headers.get('location')}`)).text();
    assert.ok(page.includes('Confirmation PRACTICE-4471') && page.includes('Central · covered') && page.includes('DEMO-123'));
    assert.ok((await (await fetch(`${site.base}/practice/bookings`)).text()).includes('Booking PRACTICE-4471: Central · covered |'));
    assert.match(await (await fetch(`${site.base}/practice/reserved?code=PRACTICE-9999`)).text(), /No such booking/);
    const second = await noFollow('/practice/reserve', { method: 'POST', body: form(Q) });
    assert.equal(second.headers.get('location'), '/practice/reserved?code=PRACTICE-4472', 'each press is its own booking (the site does not de-duplicate: that is the app\'s job)');
    // refused
    const before = site.state.bookings.length;
    for (const body of [form({ ...Q, scenario: 'book-pay' }), form({ ...Q, in: 'x' }), form({ ...Q, plate: '' }), form({})]) assert.equal((await noFollow('/practice/reserve', { method: 'POST', body })).status, 405, `${body}`);
    for (const path of ['/practice/search', '/practice/review', '/practice/signin', '/practice/park', '/practice/terms', '/practice/bookings']) { const x = await noFollow(path, { method: 'POST', body: 'x=1' }); assert.equal(x.status, 405, path); assert.equal(x.headers.get('allow'), 'GET'); }
    assert.equal((await noFollow('/practice/reserve', { method: 'PUT', body: 'x' })).status, 405); assert.equal((await noFollow('/practice/reserve')).status, 200, 'GET reserve is not a booking: it is an unknown page');
    assert.equal(site.state.bookings.length, before, 'a refused request records nothing');
    assert.equal((await noFollow('/practice/reserve?x=1', { method: 'DELETE' })).status, 405);
  } finally { await site.close(); }
  // with no site state (the bare handler) Reserve is not accepted at all
  const seen = []; const res = { writeHead: (c) => seen.push(c), end() {} };
  assert.equal(practiceHandler({ url: '/practice/reserve', method: 'POST' }, res), true); assert.deepEqual(seen, [405], 'no state, no booking');
});

test('book-slow records the booking at once and answers only after slowMs; the first fetch of the bookings page already lists it', async () => {
  const site = await startPracticeServer({ slowMs: 800 });
  try {
    const t0 = performance.now();
    const pending = fetch(`${site.base}/practice/reserve`, { method: 'POST', body: form({ ...Q, scenario: 'book-slow' }), redirect: 'manual' });
    for (let i = 0; i < 100 && site.state.bookings.length === 0; i++) await new Promise((r) => setTimeout(r, 10));   // the POST has arrived
    const early = await (await fetch(`${site.base}/practice/bookings`)).text();
    const raced = performance.now() - t0;
    assert.ok(early.includes('Booking PRACTICE-4471'), 'the booking is held before the answer comes');
    const r = await pending;
    assert.equal(r.status, 303); assert.ok(performance.now() - t0 >= 700, `the answer must wait for slowMs (800), came after ${Math.round(performance.now() - t0)} ms`);
    assert.ok(raced < 700, `the bookings page is not held back by the slow answer (${Math.round(raced)} ms)`);
  } finally { await site.close(); }
});

/* ── the twin: a POST form's submit ───────────────────────────────────────────────────────────────────────────── */
async function twin(opts) {
  const site = await startPracticeServer(opts), ops = [];
  const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: true, platform: 'linux', log: () => {} });
  const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); ops.push(op); return o.result; } catch (e) { return { error: e?.code ?? String(e) }; } };
  await sup.ensure('browser');
  return { site, call, ops, close: async () => { await sup.shutdown().catch(() => {}); await site.close(); } };
}
const termsUrl = (site, scenario) => `${site.base}/practice/terms?${new URLSearchParams({ ...Q, scenario })}`;
const until = async (call, pred, ms = 4000) => { for (let waited = 0; waited <= ms; waited += 50) { const o = await call('observe'); if (pred(o)) return o; await new Promise((r) => setTimeout(r, 50)); } return call('observe'); };

test('twin: pressing a POST form\'s submit sends the form in the background and loads the page the answer leads to; act returns first', async () => {
  const t = await twin({ slowMs: 1200 });
  try {
    await t.call('open', { url: termsUrl(t.site, 'book-slow'), taskId: 'tw-1' });
    const ob = await t.call('observe'), reserve = ob.elements.find((e) => e.name === 'Reserve');
    assert.ok(reserve?.submit && reserve.form?.method === 'post', 'the twin observes Reserve as a POST submit');
    const a = await t.call('act', { observationId: ob.observationId, ref: reserve.ref, kind: 'press', taskId: 'tw-1', expectedOrigin: t.site.base, tier: 'commit' });
    assert.ok(!a.error, JSON.stringify(a));
    const right = await t.call('observe');
    assert.match(right.url, /\/practice\/terms/, 'act did not wait: the page is still the terms page when it returns (the slow answer has not come)');
    const done = await until(t.call, (o) => /\/practice\/reserved/.test(o.url ?? ''), 6000);
    assert.match(done.url, /\/practice\/reserved\?code=PRACTICE-4471/, `the page the answer leads to is loaded; at ${done.url}`);
    const text = await t.call('extract', {});
    assert.match(text.text, /Confirmation PRACTICE-4471/);
    assert.equal(posts(t.site).length, 1, 'exactly one POST was sent');
  } finally { await t.close(); }
});

test('twin: a GET form still navigates as before and sends no POST; the booking flow from park to terms posts nothing', async () => {
  const t = await twin();
  try {
    await t.call('open', { url: t.site.book('book'), taskId: 'tw-2' });
    let ob = await t.call('observe'); assert.match(ob.url, /\/practice\/park/);
    for (const [name, value] of [['Drop-off date', Q.in]]) { await t.call('act', { observationId: ob.observationId, ref: ob.elements.find((e) => e.name === name).ref, kind: 'type', value, taskId: 'tw-2', expectedOrigin: t.site.base }); }
    ob = await t.call('observe');
    await t.call('act', { observationId: ob.observationId, ref: ob.elements.find((e) => e.name === 'Pick-up date').ref, kind: 'type', value: Q.out, taskId: 'tw-2', expectedOrigin: t.site.base });
    ob = await t.call('observe');
    await t.call('act', { observationId: ob.observationId, ref: ob.elements.find((e) => e.name === 'Find parking').ref, kind: 'press', taskId: 'tw-2', expectedOrigin: t.site.base });
    ob = await until(t.call, (o) => /\/practice\/lots/.test(o.url ?? ''));
    assert.match(ob.url, /\/practice\/lots\?/); assert.equal(ob.elements.filter((e) => /^Choose this lot: /.test(e.name)).length, 3);
    assert.equal(posts(t.site).length, 0, 'plain GET forms post nothing');
  } finally { await t.close(); }
});
