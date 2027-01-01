// v6.8.8.6 session 5B, Gate G (the booking joins the errand), the app side that runs in this process.
// G client: standing/client.ts `call` reads a non-string code as http-<status>; the booking calls' paths and bodies; they notify listeners.
// G booking.ts (pure): what she says per state, the card's moments, where each term came from, the steps.
// G errand.ts: the booking wish and plate kept on the errand (through the REAL launcher store, scripts/tai-standing/errands.mjs),
//   ready → plate question / terms read aloud; a yes is for THE DIGEST SHE READ only; no/change press nothing; a 409 on yes →
//   she reads the terms again; the follow is his very next turn only. Booking routes are stubs (nothing is pressed anywhere).
// Made-up data; every `now` is fixed (nothing reads today's date). $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createErrandStore, sanitizeErrand } from '../../scripts/tai-standing/errands.mjs';
import {
  setStandingTransportForTests, errandSave, errandsList, bookingsList, bookingGet, bookingStart, bookingYes, bookingCheck, bookingStop, bookingShow,
  subscribeErrands, TERM_KEYS, type Booking, type Errand,
} from '../../src/utils/tai/standing/client';
import { termsSentence, stepSentence, changedSentence, outcomeLine, momentOf, termSource, bookingSteps, resetBookingLinesForTests, WAITING_MOMENTS, TERM_WORD } from '../../src/utils/tai/errands/booking';
import {
  startErrand, reviseErrand, afterReady, goOn, matchBookingEmail, resetEmailMatchForTests, followsErrand, followsBooking, reviseBooking, errandHooks, plateOf, resetErrandsForTests, readyLine,
  errandQuestionKept, ERRAND_SCHEMA, REVISE_SCHEMA, BOOKING_REPLY_SCHEMA, ERRAND_FOLLOW_MS, type ErrandDeps, type ApprovedSources,
} from '../../src/utils/tai/errands/errand';
import type { TaiResponderContext } from '../../src/utils/tai/responder';
import type { TaiTurnV1 } from '../../src/utils/tai/sessionProtocol';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const NOW = new Date(2026, 11, 6, 12).getTime(), T0 = 1_700_000_000_000;
Date.now = () => NOW;   // the page's clock is fixed (followsBooking and errandHooks.follows read it); nothing depends on today's date
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).toISOString();

/* ── made-up bookings, like the locked mock-up (Central · covered, DEMO-123, $36.00 + $4.50 = $40.50) ── */
const TERMS: Booking['terms'] = { lot: 'Central · covered', in: 'Fri, Dec 11, 2026 · 6:00 am', out: 'Sun, Dec 13, 2026 · 6:00 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11 · 6:00 am' };
const book = (over: Partial<Booking> = {}): Booking => ({ id: 'booking-demo01', errandId: 'errand-demo01', scenario: 'normal', state: 'asking', terms: { ...TERMS }, digest: 'digest-aaaa1111', control: { role: 'button', name: 'Reserve' }, page: 'http://127.0.0.1:1/practice/review', attempts: 1, createdAt: T0, updatedAt: T0, ...over });

/* ── client.ts: a numeric code is http-<status>; the booking calls ── */
type Seen = { method: string; path: string; body: unknown };
function transport(answer: (s: Seen) => { status?: number; body: unknown } | null) {
  const seen: Seen[] = [];
  setStandingTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher/tai/standing/', ''), s: Seen = { method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(String(init.body)) : undefined };
    seen.push(s);
    const a = answer(s) ?? { status: 404, body: {} };
    return { ok: (a.status ?? 200) < 400, status: a.status ?? 200, json: async () => a.body } as Response;
  }) as typeof fetch);
  return seen;
}
const codeOf = async (p: Promise<unknown>) => { try { await p; return 'resolved'; } catch (e) { return (e as { code?: string }).code ?? 'no-code'; } };

await provesAsync({ ...C, id: 'v6886.s5b.g_client_reads_a_numeric_code_as_http_status_and_keeps_a_string_code', sourceRef: 'standing/client.ts call' }, async () => {
  try {
    const rec = { id: 'errand-demo01' } as Errand;
    transport(() => ({ status: 409, body: { ok: false, code: 409, error: 'The errand changed since it was read.', errand: rec } }));
    assert.equal(await codeOf(errandSave(rec, 1)), 'http-409', 'a 409 whose body code is the NUMBER 409 must read as http-409 (the errand store retry looks for exactly this)');
    transport(() => ({ status: 503, body: { ok: false, code: 'booking-off', error: 'x' } }));
    assert.equal(await codeOf(bookingsList()), 'booking-off', 'a string code from the route is kept as it is');
    transport(() => ({ status: 502, body: {} }));
    assert.equal(await codeOf(errandsList()), 'http-502', 'no code at all: http-<status>');
    setStandingTransportForTests((async () => ({ ok: false, status: 500, json: async () => { throw new Error('not json'); } }) as unknown as Response) as typeof fetch);
    assert.equal(await codeOf(errandsList()), 'http-500', 'a body that is not JSON: http-<status>');
    transport(() => ({ status: 409, body: { ok: false, code: 409, error: 'Stale.', errand: rec } }));
    try { await errandSave(rec, 1); assert.fail('should have thrown'); } catch (e) { assert.deepEqual((e as { body?: unknown }).body, { ok: false, code: 409, error: 'Stale.', errand: rec }, 'the stored record rides on the error body'); assert.equal((e as Error).message, 'Stale.'); }
  } finally { setStandingTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6886.s5b.g_a_409_from_errand_save_leads_to_one_reread_and_one_retried_save', sourceRef: 'standing/client.ts call → errands/errand.ts store (http-409 retry)' }, async () => {
  resetErrandsForTests();
  try {
    let id = '', saves = 0;
    const seen = transport(s => {
      if (s.path === 'errands') return { body: { errands: id ? [{ id, goal: 'Find my Chicago trip', kind: 'trip', place: 'Chicago', state: 'finding', fields: {}, missing: [], evidence: [], tried: [], revisions: [], createdAt: T0, updatedAt: T0, rev: 5, sessionId: 's' }] : [] } };
      if (s.path === 'errand') {
        const e = (s.body as { errand: Errand }).errand; id = e.id; saves++;
        if (saves === 1) return { status: 409, body: { ok: false, code: 409, error: 'The errand changed since it was read.' } };
        return { body: { ok: true, errand: { ...e, rev: 6 } } };
      }
      return null;
    });
    const none: ApprovedSources = { calendar: false, mail: false, spotlight: false, shelf: [] };
    const deps: ErrandDeps = { now: () => NOW, sources: async () => none, decide: async () => ({ goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago' }) };   // list and save are the client's own
    const line = await startErrand('Find my Chicago trip', { turnIndex: 1, sessionId: 's', currentTurnId: 't1', history: [] } as unknown as TaiResponderContext, deps);
    assert.ok(line, 'she answered');
    await errandQuestionKept();   // v6.9 s6 (A3): what she asked is kept with the errand, after the save
    const saveCalls = seen.filter(s => s.path === 'errand'), reads = seen.filter(s => s.path === 'errands');
    assert.equal(saveCalls.length, 2, `a 409 on the first save must lead to exactly ONE retried save (saw ${saveCalls.length}); if it is 1 the client did not read the 409 as http-409, if 3 the retry loops`);
    assert.equal(reads.length, 2, `one read to find an open errand and ONE re-read after the 409 (saw ${reads.length})`);
    assert.deepEqual(seen.map(s => s.path), ['errands', 'errand', 'errands', 'errand', 'errand/question'], 'the order: look, save (409), re-read, save again, then (v6.9 s6) the question');
    assert.equal((saveCalls[1]!.body as { baseRev?: number }).baseRev, 5, 'the retry carries the revision just re-read, not the stale one');
  } finally { setStandingTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v6886.s5b.g_booking_calls_use_their_paths_and_bodies_and_tell_the_listeners', sourceRef: 'standing/client.ts bookingsList, bookingGet, bookingStart, bookingYes, bookingCheck, bookingStop, bookingShow, subscribeErrands' }, async () => {
  const b = book();
  try {
    const seen = transport(s => (s.path === 'bookings' ? { body: { bookings: [b] } } : s.path.startsWith('booking?') ? { body: { booking: b } } : { body: { ok: true, booking: b } }));
    let heard = 0; const off = subscribeErrands(() => { heard++; });
    assert.deepEqual((await bookingsList()).bookings.map(x => x.id), [b.id]);
    assert.equal((await bookingGet('booking demo/01')).booking!.id, b.id);
    assert.deepEqual(seen.map(s => [s.method, s.path, s.body]).slice(0, 2), [['GET', 'bookings', undefined], ['GET', 'booking?id=booking%20demo%2F01', undefined]], 'reads are GET and the id is encoded');
    assert.equal(heard, 0, 'a read tells no listener');
    const args = { errandId: 'errand-demo01', in: '2026-12-11', out: '2026-12-13', plate: 'DEMO-123' };
    await bookingStart(args); await bookingYes(b.id, b.digest); await bookingCheck(b.id); await bookingStop(b.id);
    assert.deepEqual(seen.slice(2).map(s => [s.method, s.path, s.body]), [['POST', 'booking/start', args], ['POST', 'booking/yes', { id: b.id, digest: b.digest }], ['POST', 'booking/check', { id: b.id }], ['POST', 'booking/stop', { id: b.id }]], 'the yes carries the id AND the digest, nothing else');
    assert.equal(heard, 4, 'start, yes, check and stop each tell the pages that show errands');
    await bookingShow(b.id);
    assert.deepEqual([seen.at(-1)!.path, seen.at(-1)!.body], ['booking/show', { id: b.id }]); assert.equal(heard, 4, 'show changes nothing on the record: no listener is told');
    off();
    transport(() => ({ status: 409, body: { ok: false, code: 409, error: 'That yes was for other terms.', booking: b } }));
    let again = 0; const off2 = subscribeErrands(() => { again++; });
    assert.equal(await codeOf(bookingYes(b.id, 'digest-other')), 'http-409', 'a yes for other terms is a 409, read as http-409');
    assert.equal(again, 0, 'a refused yes tells no listener');
    off2();
  } finally { setStandingTransportForTests(null); }
  proves({ ...C, id: 'v6886.s5b.g_term_keys_are_the_eight_in_the_card_order', sourceRef: 'standing/client.ts TERM_KEYS' }, () => {
    assert.deepEqual([...TERM_KEYS], ['lot', 'in', 'out', 'vehicle', 'price', 'fees', 'total', 'cancelling']); assert.ok(Object.isFrozen(TERM_KEYS), 'frozen');
    assert.deepEqual(Object.keys(TERM_WORD), [...TERM_KEYS], 'every term has a word she says');
  });
});

/* ── the launcher's errand record keeps the wish and a clean plate ── */
proves({ ...C, id: 'v6886.s5b.g_the_errand_record_keeps_the_booking_wish_and_only_a_plate_shaped_plate', sourceRef: 'scripts/tai-standing/errands.mjs sanitizeErrand (booking, PLATE)' }, () => {
  const base = { id: 'errand-demo01', goal: 'Find my Chicago trip', kind: 'trip', place: 'Chicago', state: 'ready' };
  const keep = (booking: unknown) => (sanitizeErrand({ ...base, booking }) as { booking?: { wanted: boolean; vehicle?: string } } | null)?.booking;
  assert.deepEqual(keep({ wanted: true, vehicle: 'DEMO-123' }), { wanted: true, vehicle: 'DEMO-123' });
  assert.deepEqual(keep({ wanted: true, vehicle: 'AB 12-CD' }), { wanted: true, vehicle: 'AB 12-CD' }, 'spaces and dashes inside are allowed');
  assert.deepEqual(keep({ wanted: true }), { wanted: true }, 'no plate yet');
  assert.deepEqual(keep({ wanted: 'yes', vehicle: 'DEMO-123' }), { wanted: false, vehicle: 'DEMO-123' }, 'only a real true is a wish');
  for (const bad of ['demo-123', '-ABC', '', 'AB$12', 'A<script>']) assert.deepEqual(keep({ wanted: true, vehicle: bad }), { wanted: true }, `the plate ${JSON.stringify(bad)} is not kept (it must match ^[A-Z0-9][A-Z0-9 -]{0,15}$)`);
  assert.deepEqual(keep({ wanted: true, vehicle: 'A'.repeat(20) }), { wanted: true, vehicle: 'A'.repeat(16) }, 'cut at 16, then kept');
  assert.equal(keep(undefined), undefined, 'an errand with no wish carries no booking'); assert.equal(keep('nope'), undefined);
  const dir = mkdtempSync(join(tmpdir(), 'locai-errand-booking-')); const s1 = createErrandStore({ dir, now: () => T0 });
  const saved = s1.save({ errand: { ...base, booking: { wanted: true, vehicle: 'DEMO-123' } } });
  assert.ok(saved.ok); assert.deepEqual(createErrandStore({ dir, now: () => T0 }).get('errand-demo01')!.booking, { wanted: true, vehicle: 'DEMO-123' }, 'it survives a restart (a new store on the same folder)');
});

/* ── booking.ts, pure ── */
proves({ ...C, id: 'v6886.s5b.g_termsSentence_reads_every_exact_term_then_asks_for_the_one_control', sourceRef: 'errands/booking.ts termsSentence' }, () => {
  const s = termsSentence(book());
  for (const part of ['Central, covered', 'Fri, Dec 11, 2026 at 6:00 am', 'Sun, Dec 13, 2026 at 6:00 pm', 'DEMO-123', '$36.00', '$4.50', '$40.50', 'it is free to cancel until Fri, Dec 11 at 6:00 am']) assert.ok(s.includes(part), `she must say "${part}" aloud; she said: ${s}`);
  assert.ok(s.endsWith('Shall I press Reserve?'), 'it ends with the one control by its name'); assert.ok(!s.includes('·'), 'a middle dot is never read aloud');
  assert.equal(s, termsSentence(book()), 'the same terms, the same words (host-written, no model)');
  assert.ok(termsSentence(book({ terms: { ...TERMS, total: '$43.00' } })).includes('$43.00 in all'), 'the total she says is the record\'s');
  assert.ok(termsSentence(book({ control: { role: 'button', name: 'Confirm booking' } })).endsWith('Shall I press Confirm booking?'), 'the control is the record\'s, not a fixed word');
});
proves({ ...C, id: 'v6886.s5b.g_changedSentence_names_what_changed_the_new_total_and_that_nothing_was_pressed', sourceRef: 'errands/booking.ts changedSentence' }, () => {
  const b = book({ state: 'changed', was: { ...TERMS }, terms: { ...TERMS, fees: '$7.00', total: '$43.00' }, changed: ['fees', 'total'] });
  const s = changedSentence(b);
  assert.ok(s.includes('the fees went from $4.50 to $7.00'), `a changed term is named with before and after; got: ${s}`);
  assert.ok(s.includes('the total is $43.00 now, not $40.50'), `the total says old and new; got: ${s}`); assert.ok(!s.includes('the total went from'), 'the total is said once, in its own words');
  assert.ok(s.includes("I didn't press anything."), 'she says nothing was pressed'); assert.ok(s.endsWith('Still go ahead at $43.00?'), 'and asks again at the NEW total');
  const solo = changedSentence(book({ state: 'changed', was: { ...TERMS }, terms: { ...TERMS, lot: 'Economy · open' }, changed: ['lot'] }));
  assert.ok(solo.includes('the lot went from Central · covered to Economy · open'), `a change that leaves the total alone: ${solo}`); assert.ok(!solo.includes('now, not'), 'no total clause when the total did not move');
});
proves({ ...C, id: 'v6886.s5b.g_outcomeLine_for_each_booking_state', sourceRef: 'errands/booking.ts outcomeLine' }, () => {
  assert.equal(outcomeLine(book({ state: 'asking' })), termsSentence(book()), 'asking: the terms');
  const ch = book({ state: 'changed', was: { ...TERMS }, terms: { ...TERMS, total: '$43.00' }, changed: ['total'] }); assert.equal(outcomeLine(ch), changedSentence(ch), 'changed: what changed');
  const res = outcomeLine(book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page' }));
  assert.ok(res.includes('Reserved for $40.50') && res.includes('Confirmation PR-1234, read from the page.'), res); assert.ok(!res.includes('checked it again'));
  assert.ok(outcomeLine(book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'later-read' })).includes('read from the page when I checked it again'), 'a later read says so');
  const un = outcomeLine(book({ state: 'uncertain' }));
  assert.ok(un.includes('pressed Reserve once') && un.includes("can't tell yet") && un.includes("won't press it again") && un.includes("It's the same booking however many times I check") && !un.includes('booking-demo01'), `uncertain says once, not again, and never speaks the booking id (K3): ${un}`);
  const nr = outcomeLine(book({ state: 'not-reserved' })); assert.ok(nr.includes('holds no booking') && nr.includes("won't press it again"), nr);
  const pay = outcomeLine(book({ state: 'payment' })); assert.ok(pay.includes('$40.50') && pay.includes('takes payment') && pay.includes('that one is yours') && pay.includes("filled nothing in"), pay);
  assert.equal(outcomeLine(book({ state: 'stopped' })), 'Okay, I stopped there. Nothing more was pressed.');
  assert.equal(outcomeLine(book({ state: 'failed', code: 'label-not-found' })), "I stopped on the practice site: it could not go on. I didn't press anything there; my window is open on the page.");
  assert.equal(outcomeLine(book({ state: 'failed' })), "I stopped on the practice site. I didn't press anything there; my window is open on the page.", 'no code: no empty brackets');
  assert.equal(outcomeLine(book({ state: 'failed', siteName: 'ParkRDU' })).startsWith('I stopped on ParkRDU.'), true, 'the site is named as the page calls it');
  const needs = outcomeLine(book({ state: 'needs', needs: ['inTime', 'outTime'] })); assert.ok(needs.includes('I need the time the car goes in and the time the car comes out') && needs.endsWith('What are they?'), needs);
  assert.ok(outcomeLine(book({ state: 'needs', needs: ['lot'] })).endsWith('What is it?'), 'one value: what is it');
  assert.ok(outcomeLine(book({ state: 'needs', needs: ['plate'], code: 'unreadable-plate' })).includes("I couldn't read that one."), 'an unreadable value says so');
  const si = outcomeLine(book({ state: 'sign-in', siteName: 'ParkRDU' })); assert.ok(si.includes('ParkRDU wants you signed in') && si.includes("I won't see or type your password"), si);
});
proves({ ...C, id: 'v6886.s5b.g_momentOf_termSource_and_bookingSteps', sourceRef: 'errands/booking.ts momentOf, termSource, bookingSteps' }, () => {
  const m = (state: Booking['state']) => momentOf(book({ state }));
  assert.deepEqual(['asking', 'changed', 'uncertain', 'reserved', 'payment'].map(s => m(s as Booking['state'])), ['ask', 'changed', 'unsure', 'done', 'pay'], 'the five moments');
  for (const s of ['not-reserved', 'stopped', 'failed'] as const) assert.equal(m(s), 'stopped', `${s} is the one 'stopped' card`);
  assert.deepEqual(['step', 'needs', 'sign-in'].map(s => m(s as Booking['state'])), ['step', 'needs', 'sign-in'], 'the three Gate H moments');
  assert.equal(momentOf(book({ state: 'changed', terms: { ...TERMS, total: 'not shown' } })), 'step', 'a change on a page with no terms is asked again as a step');
  assert.deepEqual([...WAITING_MOMENTS], ['ask', 'changed', 'step', 'needs', 'sign-in', 'pay'], 'the moments that wait on Ty');
  assert.equal(termSource('in', true), 'from the page, for the days from Calendar, confirmed by you'); assert.equal(termSource('out', true), 'from the page, for the days from Calendar, confirmed by you');
  assert.equal(termSource('in', false), 'from the page, for the days from Calendar', 'days he has not confirmed are not said to be confirmed'); assert.equal(termSource('out', false), 'from the page, for the days from Calendar');
  assert.equal(termSource('in', true, 'mail'), 'from the page, for the days from Mail, confirmed by you'); assert.equal(termSource('out', false, 'mail'), 'from the page, for the days from Mail', 'the days\' own source is named');
  assert.equal(termSource('in', true, 'ty'), 'from the page, for the days you gave'); assert.equal(termSource('out', false, 'ty'), 'from the page, for the days you gave', 'days he said himself');
  assert.equal(termSource('vehicle', true), 'from you'); assert.equal(termSource('vehicle', false), 'from you');
  for (const k of ['lot', 'price', 'fees', 'total', 'cancelling'] as const) assert.equal(termSource(k, true), 'from the page', k);
  const st = (b: Booking | null) => bookingSteps(b).map(s => s.state).join(',');
  assert.deepEqual(bookingSteps(null).map(s => s.label), ['Found the trip', 'Found the lot and price', 'You approve the terms', 'Reserve', 'Confirmation read']);
  assert.equal(st(null), 'done,now,ahead,ahead,ahead', 'no booking yet: the lot and price is what she is on');
  assert.equal(st(book({ state: 'asking' })), 'done,done,now,ahead,ahead', 'asking: he is to approve'); assert.equal(st(book({ state: 'changed' })), 'done,done,now,ahead,ahead');
  assert.equal(st(book({ state: 'payment' })), 'done,done,done,now,ahead'); assert.equal(st(book({ state: 'uncertain' })), 'done,done,done,now,ahead', 'uncertain: the press is not yet known');
  assert.equal(st(book({ state: 'reserved' })), 'done,done,done,done,done', 'reserved: every step done'); assert.equal(st(book({ state: 'not-reserved' })), 'done,done,done,now,ahead');
});

/* ── errand.ts: the booking flow, over the real launcher store, booking routes stubbed ── */
const ALL_OFF: ApprovedSources = { calendar: true, mail: false, spotlight: false, shelf: [] };
const TRIP_EVENT = { eventId: 'ev-chicago', title: 'Flight to Chicago', start: at(2026, 12, 11), end: at(2026, 12, 13, 18), allDay: false, calendar: 'Home', location: '' };
const turnCtx = (id: string, history: TaiTurnV1[] = [], routes: Array<Record<string, any>> = []) => ({ turnIndex: history.length + 1, sessionId: 'g-session', currentTurnId: id, history, onRoute: (r: never) => { routes.push(r); } }) as unknown as TaiResponderContext;
const user = (id: string) => ({ id, role: 'user', source: 'typed', recognizedOn: 'none', text: 'x', status: 'final', startedAt: 1, updatedAt: 1, revisions: 0 }) as unknown as TaiTurnV1;
type Reply = Record<string, unknown> | null;
function world(o: { request?: Reply; start?: (a: Parameters<typeof bookingStart>[0]) => Booking | Error; yes?: (id: string, digest: string) => Booking | Error; get?: (id: string) => Booking | null; stop?: (id: string) => Booking | Error; replies?: Partial<Record<string, Reply[]>> } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-errand-g-')), store = createErrandStore({ dir, now: () => T0 });
  const calls = { start: [] as unknown[], yes: [] as Array<[string, string]>, stop: [] as string[], get: [] as string[], decide: [] as string[] };
  const queue: Record<string, Reply[]> = { TaiErrandReply: [...(o.replies?.TaiErrandReply ?? [])], TaiBookingReply: [...(o.replies?.TaiBookingReply ?? [])] };
  const wrap = <T,>(f: () => T | Error): Promise<{ ok: true; booking: T }> => { const r = f(); return r instanceof Error ? Promise.reject(r) : Promise.resolve({ ok: true, booking: r }); };
  const deps: ErrandDeps = {
    now: () => NOW, sources: async () => ALL_OFF, calendar: async () => [TRIP_EVENT] as never, mail: async () => [], shelf: async () => [], spotlight: async () => [],
    decide: async (prompt, _i, schema) => { calls.decide.push(schema.name); if (schema.name === 'TaiErrand') return o.request ?? { goal: 'Find my Chicago trip and park', needs_trip: true, place: 'Chicago', wants_booking: true, plate: '' }; const q = queue[schema.name]; return q && q.length ? q.shift()! : null; },
    list: async () => ({ errands: store.list() as never }),
    save: (async (e: Errand, base?: number) => { const r = store.save({ errand: e, ...(base != null ? { baseRev: base } : {}) }); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    close: (async (id: string, outcome: string, by: string) => { const r = store.close(id, outcome, by); if (!r.ok) throw Object.assign(new Error(r.error), { code: `http-${r.code}` }); return { ok: true, errand: r.errand }; }) as never,
    booking: {
      start: (async (a: Parameters<typeof bookingStart>[0]) => { calls.start.push(a); return wrap(() => (o.start ?? (() => book({ errandId: a.errandId })))(a)); }) as never,
      yes: (async (id: string, digest: string) => { calls.yes.push([id, digest]); return wrap(() => (o.yes ?? (() => book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', pressedAt: NOW })))(id, digest)); }) as never,
      stop: (async (id: string) => { calls.stop.push(id); return wrap(() => (o.stop ?? (() => book({ state: 'stopped' })))(id)); }) as never,
      get: (async (id: string) => { calls.get.push(id); return { booking: (o.get ?? (() => null))(id) }; }) as never,
    },
  };
  return { store, deps, calls, /** v6.9 s7 (0.1): a site counts only when his own words name it */ names: ({ parkrdu: ' on ParkRDU', practice: ' on the practice site' } as Record<string, string>)[String(o.request?.site ?? '')] ?? '' };
}
const stored = (w: ReturnType<typeof world>) => w.store.list()[0] as Errand;
/** The trip found and asked about (days found, not confirmed): Ty's request turn t1. */
async function asked(w: ReturnType<typeof world>, routes: Array<Record<string, any>> = []) { resetErrandsForTests(); return startErrand(`Find my Chicago trip and park there${w.names}`, turnCtx('t1', [], routes), w.deps); }
const CONFIRM: Reply = { about_errand: true, answer: 'confirm', destination: '', leaves: '', returns: '', plate: '' };

await provesAsync({ ...C, id: 'v6886.s5b.g_startErrand_keeps_the_booking_wish_and_plate_on_the_errand', sourceRef: 'errands/errand.ts startErrand (wants_booking, plate), plateOf' }, async () => {
  const w = world({ request: { goal: 'Find my Chicago trip and park', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'demo-123', site: 'parkrdu', lot: 'Central lot', in_time: '6:30 am', out_time: '7 pm' } });
  await asked(w);
  assert.deepEqual(stored(w).booking, { wanted: true, vehicle: 'DEMO-123', site: 'parkrdu', lot: 'Central', inTime: '06:30', outTime: '19:00' }, 'the wish, the plate (upper case), the site, the lot (without "lot") and the times as HH:MM are kept on the launcher\'s errand');
  const w1 = world({ request: { goal: 'g', needs_trip: true, place: 'Chicago', wants_booking: true, plate: '', site: 'none', lot: '', in_time: 'noon-ish', out_time: '' } }); await asked(w1);
  assert.deepEqual(stored(w1).booking, { wanted: true }, 'site "none" and a time that is not a clock reading are not kept');
  const w2 = world({ request: { goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago', wants_booking: false, plate: '' } }); await asked(w2);
  assert.equal(stored(w2).booking, undefined, 'no wish and no plate: the errand carries no booking at all');
  const w3 = world({ request: { goal: 'Find my Chicago trip and park', needs_trip: true, place: 'Chicago', wants_booking: true, plate: '' } }); await asked(w3);
  assert.deepEqual(stored(w3).booking, { wanted: true }, 'a wish without a plate');
  // asking again for the same open trip keeps what the errand already had
  const line = await startErrand('Find my Chicago trip', turnCtx('t2'), { ...w3.deps, decide: async () => ({ goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago', wants_booking: false, plate: 'AB 12' }) });
  assert.ok(line); assert.equal(w3.store.list().length, 1, 'still one errand'); assert.deepEqual(stored(w3).booking, { wanted: true, vehicle: 'AB 12' }, 'the earlier wish is kept, the new plate added');
  proves({ ...C, id: 'v6886.s5b.g_plateOf_is_the_launchers_plate_shape', sourceRef: 'errands/errand.ts plateOf' }, () => {
    assert.equal(plateOf('demo-123'), 'DEMO-123'); assert.equal(plateOf('  ab   12  '), 'AB 12', 'spaces collapse'); assert.equal(plateOf('$ab#12'), 'AB 12', 'characters outside letters, digits, space and dash drop out'); assert.equal(plateOf('-AB'), 'AB', 'it begins with a letter or a digit');
    assert.equal(plateOf('A'.repeat(8)), 'A'.repeat(8)); assert.equal(plateOf('A'.repeat(9)), null, 'more than eight signs is no plate, and none is cut'); assert.equal(plateOf('my plate is $ab#12'), null, 'a sentence is no plate'); for (const none of ['', '   ', '---', null, undefined, 42 as unknown as string]) assert.equal(plateOf(none), none === 42 ? '42' : null, `${JSON.stringify(none)}`);
    assert.match(plateOf('a-b 1')!, /^[A-Z0-9][A-Z0-9 -]{0,15}$/, 'whatever it returns passes the launcher\'s own pattern');
  });
  assert.deepEqual(ERRAND_SCHEMA.fields.map(f => f.name), ['goal', 'needs_trip', 'leaves', 'returns', 'place', 'wants_booking', 'plate', 'site', 'lot', 'in_time', 'out_time']);
  assert.deepEqual(REVISE_SCHEMA.fields.map(f => f.name), ['about_errand', 'answer', 'destination', 'leaves', 'returns', 'plate', 'site', 'lot']);
  assert.deepEqual((ERRAND_SCHEMA.fields.find(f => f.name === 'site') as { choices: string[] }).choices, ['none', 'parkrdu', 'practice'], 'none first (v6.9 s7, 0.1)');
  assert.deepEqual(BOOKING_REPLY_SCHEMA.fields.map(f => f.name), ['about_booking', 'answer']); assert.deepEqual((BOOKING_REPLY_SCHEMA.fields[1] as { choices: string[] }).choices, ['yes', 'no', 'change', 'none']);
});

await provesAsync({ ...C, id: 'v6886.s5b.g_a_ready_errand_with_no_wish_says_ready_and_never_opens_the_practice_site', sourceRef: 'errands/errand.ts afterReady → readyLine' }, async () => {
  const w = world({ request: { goal: 'Find my Chicago trip', needs_trip: true, place: 'Chicago', wants_booking: false, plate: '' }, replies: { TaiErrandReply: [CONFIRM] } });
  await asked(w);
  const line = await reviseErrand('Yes that is right', turnCtx('t2', [user('t1')]), w.deps);
  assert.equal(stored(w).state, 'ready'); assert.equal(line, readyLine(stored(w), NOW), 'no wish: the ready line as in 5A');
  assert.deepEqual([w.calls.start.length, w.calls.yes.length, w.calls.stop.length], [0, 0, 0], 'the booking routes were never touched');
  assert.equal(followsBooking(turnCtx('t3', [user('t2')])), false, 'nothing was read aloud, so no terms to answer');
});

await provesAsync({ ...C, id: 'v6886.s6.h_a_ready_errand_with_a_wish_and_no_site_asks_which_site_then_goes_on_with_it', sourceRef: 'errands/errand.ts afterReady, reviseErrand (site), goOn' }, async () => {
  const w = world({ replies: { TaiErrandReply: [CONFIRM, { about_errand: true, answer: 'none', destination: '', leaves: '', returns: '', plate: '', site: 'practice', lot: '' }] } });
  const routes: Array<Record<string, any>> = [];
  await asked(w, routes);
  const q = await reviseErrand('Yes that is right', turnCtx('t2', [user('t1')], routes), w.deps);
  assert.equal(stored(w).state, 'ready', 'the days are confirmed'); assert.match(q!, /Where should I book it: ParkRDU, or the practice site on this Mac\?$/, 'the site question');
  assert.equal(w.calls.start.length, 0, 'she opens nothing until she knows which site');
  assert.equal(followsErrand(turnCtx('t3', [user('t2')])), true, 'his next turn is the answer to her site question');
  const line = await reviseErrand('The practice one', turnCtx('t3', [user('t2')], routes), w.deps);
  assert.deepEqual(stored(w).booking, { wanted: true, site: 'practice' }, 'the site he said is stored on the errand');
  assert.deepEqual(w.calls.start, [{ errandId: stored(w).id, site: 'practice', in: '2026-12-11', out: '2026-12-13', goal: 'Find my Chicago trip and park' }], 'bookingStart gets the site and the errand\'s own confirmed days (one call); no plate he never gave');
  assert.equal(line, termsSentence(book({ errandId: stored(w).id })), 'her line is the exact terms, host-written'); assert.equal(w.calls.yes.length, 0, 'reading the terms presses nothing');
  assert.ok(routes.some(r => r.booking?.state === 'asking'), 'the turn record names the booking and its state');
  assert.equal(followsBooking(turnCtx('t4', [user('t3')])), true, 'his very next turn is the answer to the terms');
});

await provesAsync({ ...C, id: 'v6886.s5b.g_a_site_given_up_front_goes_straight_to_the_site_when_confirmed', sourceRef: 'errands/errand.ts afterReady → goOn' }, async () => {
  const w = world({ request: { goal: 'Find my Chicago trip and park', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'DEMO-123', site: 'parkrdu', lot: 'Central', in_time: '6:30 am', out_time: '18:00' }, replies: { TaiErrandReply: [CONFIRM] }, start: a => book({ errandId: a.errandId, site: 'parkrdu', siteName: 'ParkRDU' }) });
  await asked(w);
  const line = await reviseErrand('Yes', turnCtx('t2', [user('t1')]), w.deps);
  assert.deepEqual(w.calls.start, [{ errandId: stored(w).id, site: 'parkrdu', in: '2026-12-11', out: '2026-12-13', goal: 'Find my Chicago trip and park', plate: 'DEMO-123', lot: 'Central', inTime: '06:30', outTime: '18:00' }], 'one start carrying the site, lot, plate and both times (the wish as stored)');
  assert.ok(line!.startsWith("Here's what ParkRDU shows:"), line!); assert.ok(line!.endsWith('Shall I press Reserve?'));
  // the site cannot be opened: the ready line plus an honest sentence, nothing booked
  const bad = world({ request: { goal: 'g', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'DEMO-123', site: 'practice' }, replies: { TaiErrandReply: [CONFIRM] }, start: () => Object.assign(new Error('x'), { code: 'booking-off' }) });
  await asked(bad); const l2 = await reviseErrand('Yes', turnCtx('t2', [user('t1')]), bad.deps);
  assert.ok(l2!.endsWith("I couldn't open the practice site, so nothing was booked."), l2!); assert.ok(l2!.startsWith('Got it:'), 'the ready line first');
  assert.equal(followsBooking(turnCtx('t3', [user('t2')])), false, 'no terms were read, so no yes can be taken');
  // goOn without days or a site is the ready line (nothing opened)
  const g = world(); const e0 = { ...stored(await (async () => { await asked(g); return g; })()), booking: { wanted: true } } as Errand;
  assert.equal(await goOn(e0, turnCtx('t5'), g.deps), readyLine(e0, NOW), 'no site: nothing opened'); assert.equal(g.calls.start.length, 0);
});

/** Terms read aloud on t2 (digest as given); the stubs for what yes/stop/get do. */
async function reading(o: Parameters<typeof world>[0] = {}, digest = 'digest-aaaa1111') {
  const w = world({ request: { goal: 'g', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'DEMO-123', site: 'practice' }, ...o, start: o.start ?? (a => book({ errandId: a.errandId, digest })) });
  await asked(w); const line = await reviseErrand('Yes', turnCtx('t2', [user('t1')]), { ...w.deps, decide: async (p, i, s, sig) => (s.name === 'TaiErrandReply' ? CONFIRM : w.deps.decide!(p, i, s, sig)) });
  assert.ok(line!.endsWith('Shall I press Reserve?'), `the premise: she read the terms (${line})`);
  return w;
}
const say = (w: ReturnType<typeof world>, reply: Reply) => ({ ...w.deps, decide: async () => reply });
const turn4 = () => turnCtx('t3', [user('t2')]);

await provesAsync({ ...C, id: 'v6886.s5b.g_his_yes_is_sent_with_the_digest_she_read_and_never_another', sourceRef: 'errands/errand.ts reviseBooking (routes.yes(r.bookingId, r.digest))' }, async () => {
  const w = await reading({ get: () => book({ digest: 'digest-OTHER9999' }) });   // the page now holds other terms; her yes must still name the ones she READ
  assert.equal(followsBooking(turn4()), true);
  const routes: Array<Record<string, any>> = [];
  const out = await reviseBooking('Yes, go ahead', turnCtx('t3', [user('t2')], routes), say(w, { about_booking: true, answer: 'yes' }));
  assert.deepEqual(w.calls.yes, [['booking-demo01', 'digest-aaaa1111']], 'yes is called ONCE with the booking id and the digest of the terms she read (not the page\'s current digest, not the card\'s)');
  assert.deepEqual([w.calls.stop.length, w.calls.get.length], [0, 0], 'nothing was stopped or re-read');
  assert.ok(out!.includes('Reserved for $40.50') && out!.includes('PR-1234'), `her line is the outcome from the record: ${out}`);
  assert.deepEqual(routes.find(r => r.booking)?.booking, { id: 'booking-demo01', state: 'reserved' });
  assert.ok(routes.some(r => r.errandTurn === 'answered'), 'v6.8.8.8 s1 B2: his yes to the terms is recorded as an errand turn answered');
  assert.equal(followsBooking(turnCtx('t4', [user('t3')])), false, 'a reserved booking opens no further reply');
  assert.equal(await reviseBooking('Yes', turnCtx('t4', [user('t3')]), say(w, { about_booking: true, answer: 'yes' })), null, 'a second yes has nothing to answer: null, and no second call'); assert.equal(w.calls.yes.length, 1, 'never a second press from her side');
});

await provesAsync({ ...C, id: 'v6886.s5b.g_no_and_change_stop_the_booking_and_press_nothing', sourceRef: 'errands/errand.ts reviseBooking (stop)' }, async () => {
  for (const [answer, said] of [['no', 'Okay, I stopped there. Nothing more was pressed.'], ['change', 'Okay, I stopped before pressing anything. Tell me what to change.']] as const) {
    const w = await reading();
    const out = await reviseBooking('whatever', turn4(), say(w, { about_booking: true, answer }));
    assert.equal(out, said, `${answer}: her words`); assert.deepEqual(w.calls.stop, ['booking-demo01'], `${answer}: the booking is stopped`); assert.equal(w.calls.yes.length, 0, `${answer}: yes is NEVER called`);
  }
  const w = await reading({ stop: () => new Error('launcher down') });
  const out = await reviseBooking('no', turn4(), say(w, { about_booking: true, answer: 'no' })); assert.equal(out, 'Okay, I stopped there. Nothing more was pressed.', 'a stop that fails still says nothing more was pressed (and presses nothing)'); assert.equal(w.calls.yes.length, 0);
});

await provesAsync({ ...C, id: 'v6886.s5b.g_anything_else_is_not_a_yes_and_the_terms_keep_waiting_in_their_conversation', sourceRef: 'errands/errand.ts reviseBooking, followsBooking, ERRAND_FOLLOW_MS' }, async () => {
  for (const reply of [null, { about_booking: false, answer: 'yes' }, { about_booking: true, answer: 'none' }, { about_booking: true, answer: 'maybe' }, { answer: 'yes' }] as Reply[]) {
    const w = await reading();
    assert.equal(await reviseBooking('hmm', turn4(), say(w, reply)), null, `${JSON.stringify(reply)} is not a yes: the turn goes on as any turn`);
    assert.deepEqual([w.calls.yes.length, w.calls.stop.length], [0, 0], `${JSON.stringify(reply)}: nothing pressed, nothing stopped`);
    // Rewritten in v6.8.8.7 s5 (F4, rule 19): the terms were closed after one turn; they keep waiting in their conversation until a turn's reading says it answers them (or ten minutes pass), so a reading that cannot use a turn leaves them open.
    assert.equal(followsBooking(turn4()), true, 'the terms she read keep waiting: a turn that is not a yes does not close them');
  }
  const w = await reading();
  assert.equal(followsBooking(turnCtx('t3', [user('t2')]), NOW + ERRAND_FOLLOW_MS), true, 'at the limit it is still open'); assert.equal(followsBooking(turnCtx('t3', [user('t2')]), NOW + ERRAND_FOLLOW_MS + 1), false, 'a moment past ten minutes it is closed');
  assert.equal(followsBooking(turnCtx('t4', [user('t2'), user('t3')])), true, 'two turns later: still waiting (F4: not only his very next turn)');
  assert.equal(followsBooking(turnCtx('t2', [])), false, 'not on the very turn she read them on'); assert.equal(followsBooking({ ...turnCtx('t3', [user('t2')]), sessionId: 'another-conversation' } as TaiResponderContext), false, 'another conversation does not see them'); assert.equal(followsBooking({ ...turn4(), sessionId: undefined } as TaiResponderContext), false, 'nor a turn with no conversation');
  assert.equal(await reviseBooking('yes', turn4(), say(w, { about_booking: true, answer: 'yes' })).then(x => !!x), true, 'the same open terms still take a yes');
  // with nothing read at all
  resetErrandsForTests(); assert.equal(await reviseBooking('yes', turn4(), say(w, { about_booking: true, answer: 'yes' })), null, 'nothing was read: nothing to say yes to'); assert.equal(w.calls.yes.length, 1, 'and no extra yes');
});

await provesAsync({ ...C, id: 'v6886.s5b.g_a_409_on_yes_makes_her_read_the_current_terms_and_a_later_yes_is_for_those', sourceRef: 'errands/errand.ts reviseBooking (catch → routes.get → bookingLine)' }, async () => {
  const moved = book({ state: 'changed', digest: 'digest-bbbb2222', was: { ...TERMS }, terms: { ...TERMS, fees: '$7.00', total: '$43.00' }, changed: ['fees', 'total'] });
  let yesCalls = 0;
  const w = await reading({ yes: (_id, d) => { yesCalls++; return d === 'digest-aaaa1111' ? Object.assign(new Error('That yes was for other terms.'), { code: 'http-409' }) : book({ state: 'reserved', confirmation: 'PR-9', confirmedBy: 'page' }); }, get: () => moved });
  const out = await reviseBooking('yes', turn4(), say(w, { about_booking: true, answer: 'yes' }));
  assert.deepEqual(w.calls.yes, [['booking-demo01', 'digest-aaaa1111']], 'the first yes named the digest she read'); assert.deepEqual(w.calls.get, ['booking-demo01'], 'then she read the booking again');
  assert.equal(out, changedSentence(moved), 'her line is what changed, with the new total');
  assert.ok(out!.includes('$43.00') && out!.includes("I didn't press anything"), out!);
  assert.equal(followsBooking(turnCtx('t4', [user('t3')])), true, 'his next turn answers THESE terms');
  const again = await reviseBooking('yes', turnCtx('t4', [user('t3')]), say(w, { about_booking: true, answer: 'yes' }));
  assert.deepEqual(w.calls.yes[1], ['booking-demo01', 'digest-bbbb2222'], 'the second yes names the NEW digest, never the old one'); assert.ok(again!.includes('PR-9'), again!); assert.equal(yesCalls, 2);
  // the booking is gone or past asking: no new terms are read, nothing pressed
  const w2 = await reading({ yes: () => Object.assign(new Error('The booking is stopped.'), { code: 'http-409' }), get: () => book({ state: 'stopped' }) });
  assert.equal(await reviseBooking('yes', turn4(), say(w2, { about_booking: true, answer: 'yes' })), "I couldn't go on (http-409). Nothing more was pressed.", 'a 409 that is not new terms: she says nothing was pressed');
  assert.equal(followsBooking(turn4()), false);
  const w3 = await reading({ yes: () => new Error('boom'), get: () => null });
  assert.equal(await reviseBooking('yes', turn4(), say(w3, { about_booking: true, answer: 'yes' })), "I couldn't go on (error). Nothing more was pressed.", 'no code at all: the word "error"');
});

await provesAsync({ ...C, id: 'v6886.s5b.g_a_yes_the_page_did_not_answer_reads_uncertain_and_opens_no_second_yes', sourceRef: 'errands/errand.ts reviseBooking → outcomeLine (uncertain)' }, async () => {
  const w = await reading({ yes: () => book({ state: 'uncertain', pressedAt: NOW, code: 'no-answer' }) });
  const out = await reviseBooking('yes', turn4(), say(w, { about_booking: true, answer: 'yes' }));
  assert.equal(out, outcomeLine(book({ state: 'uncertain' }))); assert.ok(out!.includes("I won't press it again"));
  assert.equal(followsBooking(turnCtx('t4', [user('t3')])), false, 'uncertain is not terms to say yes to: his next "yes" presses nothing'); assert.equal(w.calls.yes.length, 1);
});

await provesAsync({ ...C, id: 'v6886.s5b.g_the_hooks_route_a_booking_reply_before_an_errand_reply', sourceRef: 'errands/errand.ts errandHooks.follows, followsBooking, followsErrand' }, async () => {
  const w = await reading();
  assert.equal(errandHooks.follows(turn4()), true, 'follows: the terms she read are open'); assert.equal(followsBooking(turn4()), true); assert.equal(followsErrand(turn4()), false, 'the errand question is not what is open');
  assert.equal(errandHooks.follows({ ...turnCtx('t9', [user('t8')]), sessionId: 'another-conversation' } as TaiResponderContext), false, 'a turn in another conversation follows nothing'); assert.equal(errandHooks.question!({ ...turnCtx('t9', [user('t8')]), sessionId: 'another-conversation' } as TaiResponderContext), null);
  assert.match(errandHooks.question!(turn4())!, /\S/, 'the terms she read are the question that waits (F4)');
  await reviseBooking('hmm', turn4(), say(w, null));
  assert.equal(errandHooks.follows(turn4()), true, 'a turn the reading could not use leaves them waiting (was: closed after one turn)');
  await reviseBooking('no', turn4(), say(w, { about_booking: true, answer: 'no' }));
  assert.equal(errandHooks.follows(turn4()), false, 'closed once a turn answers them');
  // the site question is an errand question; with it open the hook follows through followsErrand
  const p = world(); await asked(p); await reviseErrand('Yes', turnCtx('t2', [user('t1')]), say(p, CONFIRM));
  assert.equal(followsBooking(turn4()), false); assert.equal(followsErrand(turn4()), true); assert.equal(errandHooks.follows(turn4()), true, 'a site question is followed too');
  assert.equal(await afterReady({ ...stored(p), booking: { wanted: false } }, turnCtx('t5'), p.deps), readyLine({ ...stored(p), booking: { wanted: false } }, NOW), 'afterReady with no wish is the ready line');
});

/* ── v6.8.8.6 session 6 (Gate H): the site, lot and times on the record; values, sign-in and payment replies; the confirmation email ── */
proves({ ...C, id: 'v6886.s6.h_the_errand_record_keeps_a_known_site_a_clean_lot_and_clock_times_only', sourceRef: 'scripts/tai-standing/errands.mjs sanitizeErrand (booking.site, lot, inTime, outTime)' }, () => {
  const keep = (booking: unknown) => (sanitizeErrand({ id: 'errand-demo01', goal: 'Find my Chicago trip', kind: 'trip', place: 'Chicago', state: 'ready', booking }) as { booking?: Record<string, unknown> } | null)?.booking;
  assert.deepEqual(keep({ wanted: true, site: 'parkrdu', lot: 'Central', inTime: '06:30', outTime: '18:00' }), { wanted: true, site: 'parkrdu', lot: 'Central', inTime: '06:30', outTime: '18:00' });
  assert.deepEqual(keep({ wanted: true, site: 'example.com', lot: '<b>x</b>', inTime: '6:30 am', outTime: 'noon' }), { wanted: true }, 'an unknown site, a lot with markup and times that are not HH:MM are not kept');
});
const reserved = (over: Partial<Booking> = {}) => book({ state: 'reserved', confirmation: 'PR-1234', confirmedBy: 'page', site: 'parkrdu', siteName: 'ParkRDU', origin: 'https://www.parkrdu.com/book', finalPressAt: NOW, ...over });
const mail = (m: Partial<{ from: string; subject: string; date: string }>) => ({ from: 'Desk <desk@parkrdu.com>', subject: 'Your ParkRDU booking', date: new Date(NOW).toISOString(), ...m }) as never;
await provesAsync({ ...C, id: 'v6886.s6.h_the_confirmation_email_is_matched_by_sender_subject_and_date_never_the_body', sourceRef: 'errands/errand.ts matchBookingEmail' }, async () => {
  const on = async () => ({ calendar: false, mail: true, spotlight: false, shelf: [] }) as ApprovedSources;
  const run = async (b: Booking, found: unknown[], sources = on) => {
    resetEmailMatchForTests(); const searches: string[] = [], sent: unknown[] = [];
    const out = await matchBookingEmail(b, { sources, search: (async (subject: string) => { searches.push(subject); return found; }) as never, email: (async (id: string, m: unknown) => { sent.push([id, m]); return { ok: true, booking: { ...b, email: { ...(m as object), matchedAt: NOW } } }; }) as never });
    return { out, searches, sent };
  };
  const a = await run(reserved(), [mail({ subject: 'Receipt PR-1234' })]);
  assert.deepEqual(a.searches, ['PR-1234'], 'searched first by the confirmation as the page wrote it'); assert.ok(a.out?.email, 'matched');
  assert.deepEqual(Object.keys((a.sent[0] as [string, object])[1]).sort(), ['date', 'from', 'subject'], 'only sender, subject and date are kept: never a body');
  const b = await run(reserved(), [mail({ subject: 'Your ParkRDU booking' })]);
  assert.deepEqual(b.searches, ['PR-1234', 'ParkRDU'], 'then by the site\'s name'); assert.ok(b.out?.email, 'a message from the site\'s own domain matches');
  assert.equal((await run(reserved(), [mail({ from: 'x@elsewhere.test' })])).out, null, 'a sender from another domain does not match by the name');
  assert.equal((await run(reserved(), [mail({ from: 'x@parkrdu.com.evil.test' })])).out, null, 'a look-alike domain does not match');
  assert.equal((await run(reserved(), [mail({ subject: 'Receipt PR-1234', date: new Date(NOW - 2 * 3_600_000).toISOString() })])).out, null, 'a message from before the booking does not match');
  const off = await run(reserved(), [mail({ subject: 'PR-1234' })], async () => ({ calendar: true, mail: false, spotlight: false, shelf: [] }) as ApprovedSources);
  assert.deepEqual([off.out, off.searches], [null, []], 'Mail he did not approve is never searched');
  for (const b2 of [reserved({ site: 'practice' }), reserved({ state: 'payment' }), reserved({ confirmation: undefined }), reserved({ email: { from: 'a', subject: 'b', date: 'c', matchedAt: 1 } })]) { const r = await run(b2, [mail({ subject: 'PR-1234' })]); assert.deepEqual([r.out, r.searches], [null, []], `nothing to match for ${b2.site} ${b2.state}`); }
  resetEmailMatchForTests(); let n = 0; const once = { sources: on, search: (async () => { n++; return []; }) as never };
  await matchBookingEmail(reserved(), once); await matchBookingEmail(reserved(), once); assert.equal(n, 2, 'two searches the first time (confirmation, then name) and none the second: once per booking');
});

await provesAsync({ ...C, id: 'v6886.s6.h_values_signin_and_payment_replies_go_to_their_own_routes_and_press_nothing_else', sourceRef: 'errands/errand.ts reviseBooking (needs, sign-in, payment)' }, async () => {
  const seen: Array<[string, ...unknown[]]> = [];
  const next = (b: Booking) => Promise.resolve({ ok: true, booking: b });
  const rig = async (state: Booking['state'], over: Partial<Booking> = {}) => {
    resetErrandsForTests(); const b = book({ state, ...over }); seen.length = 0;
    const w = world({ start: () => b }); w.deps.booking = { ...w.deps.booking!, provide: (async (id: string, v: unknown) => { seen.push(['provide', id, v]); return next(book({ state: 'asking' })); }) as never,
      goOn: (async (id: string) => { seen.push(['goOn', id]); return next(book({ state: 'asking' })); }) as never, paid: (async (id: string) => { seen.push(['paid', id]); return next(reserved()); }) as never };
    await goOn({ ...(await (async () => { await asked(w); return stored(w); })()), booking: { wanted: true, site: 'parkrdu' } } as Errand, turnCtx('t2', [user('t1')]), w.deps);
    return w;
  };
  const w1 = await rig('needs', { needs: ['inTime', 'outTime'] });
  const o1 = await reviseBooking('in at 6:30 am, out at 6 pm', turnCtx('t3', [user('t2')]), say(w1, { about_booking: true, stop: false, inTime: '6:30 am', outTime: ' 6 pm ', name: 'ignored' }));
  assert.deepEqual(seen, [['provide', 'booking-demo01', { inTime: '6:30 am', outTime: '6 pm' }]], 'only the values she asked for, trimmed; nothing else he said'); assert.equal(o1, termsSentence(book({ state: 'asking' })));
  const w2 = await rig('needs', { needs: ['plate'] });
  assert.equal(await reviseBooking('hmm', turnCtx('t3', [user('t2')]), say(w2, { about_booking: true, stop: false, plate: '' })), null, 'no value given: not an answer'); assert.deepEqual(seen, []);
  const w3 = await rig('needs', { needs: ['plate'] });
  assert.equal(await reviseBooking('stop', turnCtx('t3', [user('t2')]), say(w3, { about_booking: true, stop: true })), 'Okay, I stopped there. Nothing more was pressed.'); assert.deepEqual([seen, w3.calls.stop], [[], ['booking-demo01']]);
  const w4 = await rig('sign-in', { siteName: 'ParkRDU' });
  await reviseBooking('go on', turnCtx('t3', [user('t2')]), say(w4, { about_booking: true, answer: 'yes' })); assert.deepEqual(seen, [['goOn', 'booking-demo01']], 'after his sign-in she goes on (no digest, no yes route)'); assert.equal(w4.calls.yes.length, 0);
  const w5 = await rig('payment');
  const o5 = await reviseBooking('done', turnCtx('t3', [user('t2')]), say(w5, { about_booking: true, answer: 'yes' })); assert.deepEqual(seen, [['paid', 'booking-demo01']], 'after his payment she reads the page'); assert.ok(o5!.includes('Confirmation PR-1234'), o5!); assert.equal(w5.calls.yes.length, 0);
});

/* ── session 6B (E2): asking again for a booking the site already holds ── */
await provesAsync({ ...C, id: 'v6886.s6b.e2_start_answering_already_says_already_reserved_with_the_confirmation_and_total_and_nothing_follows', sourceRef: 'errands/errand.ts goOn (already) → errands/booking.ts alreadyLine' }, async () => {
  const held = reserved({ id: 'booking-demo01-parkrdu', terms: { ...TERMS, lot: 'Central · covered' } });
  const w = world({ request: { goal: 'Find my Chicago trip and park', needs_trip: true, place: 'Chicago', wants_booking: true, plate: 'DEMO-123', site: 'parkrdu' }, replies: { TaiErrandReply: [CONFIRM] } });
  await asked(w);
  const e = stored(w);
  // a turn before this one read terms aloud, so his next turn would have been a yes (the follow is open)
  const open = world({ start: a => book({ errandId: a.errandId, site: 'parkrdu', siteName: 'ParkRDU' }) });
  const first = await goOn({ ...e, booking: { wanted: true, site: 'parkrdu', vehicle: 'DEMO-123' } } as Errand, turnCtx('t2', [user('t1')]), open.deps);
  assert.match(first, /Shall I press Reserve\?$/); assert.equal(followsBooking(turnCtx('t3', [user('t2')])), true, 'before: his next turn would be a yes to those terms');
  // now the site answers that it already holds the booking
  const routes: Array<Record<string, any>> = [], starts: unknown[] = [];
  const deps: ErrandDeps = { ...w.deps, booking: { ...w.deps.booking!, start: (async (a: unknown) => { starts.push(a); return { ok: true, booking: held, already: true }; }) as never } };
  const line = await goOn({ ...e, booking: { wanted: true, site: 'parkrdu', vehicle: 'DEMO-123' } } as Errand, turnCtx('t4', [user('t3')], routes), deps);
  assert.ok(line.startsWith("That's already reserved on ParkRDU"), `the line says already reserved: ${line}`);
  assert.ok(line.includes('Confirmation PR-1234, read from the page'), `the confirmation she read: ${line}`); assert.ok(line.includes('$40.50 in all'), `the total: ${line}`);
  assert.ok(line.endsWith("I didn't press anything again."), line); assert.ok(!/Shall I press|Reserved\b/.test(line), 'never a new "Reserved" or a question to press');
  assert.equal(starts.length, 1, 'one start call'); assert.deepEqual(w.calls.yes, [], 'her yes route was never called'); assert.deepEqual(open.calls.yes, [], 'and no yes at all');
  assert.ok(routes.some(r => /already holds/.test(String(r.reason))), `the turn record says it was already held: ${JSON.stringify(routes)}`);
  assert.equal(followsBooking(turnCtx('t5', [user('t4')])), false, 'nothing is open for his next turn: a "yes" there is not read as a yes to a booking');
  // a pressed booking that may have reserved says so, once, and presses nothing
  const unsure = reserved({ state: 'uncertain', confirmation: undefined });
  const l2 = await goOn({ ...e, booking: { wanted: true, site: 'parkrdu' } } as Errand, turnCtx('t6', [user('t5')]), { ...w.deps, booking: { ...w.deps.booking!, start: (async () => ({ ok: true, booking: unsure, already: true })) as never } });
  assert.match(l2, /^I already pressed Reserve once on ParkRDU for this trip and can't tell yet whether it went through, so I won't press it again\./); assert.equal(followsBooking(turnCtx('t7', [user('t6')])), false);
  // an ordinary answer (no `already`) still reads as before
  const norm = await goOn({ ...e, booking: { wanted: true, site: 'parkrdu' } } as Errand, turnCtx('t8', [user('t7')]), { ...w.deps, booking: { ...w.deps.booking!, start: (async () => ({ ok: true, booking: book({ site: 'parkrdu', siteName: 'ParkRDU' }) })) as never } });
  assert.ok(!norm.startsWith("That's already"), norm);
});

/* ── session 6B (E3): no Mail search without a real address ── */
await provesAsync({ ...C, id: 'v6886.s6b.e3_matchBookingEmail_searches_only_a_booking_with_an_https_origin', sourceRef: 'errands/errand.ts matchBookingEmail (origin https, not practice)' }, async () => {
  const on = async () => ({ calendar: false, mail: true, spotlight: false, shelf: [] }) as ApprovedSources;
  const run = async (b: Booking) => { resetEmailMatchForTests(); const searches: string[] = []; const out = await matchBookingEmail(b, { sources: on, search: (async (subject: string) => { searches.push(subject); return [mail({ subject: 'Receipt PR-1234' })]; }) as never, email: (async (id: string, m: unknown) => ({ ok: true, booking: { ...b, email: { ...(m as object), matchedAt: NOW } } })) as never }); return { out, searches }; };
  const legacy = reserved(); delete (legacy as Partial<Booking>).site; delete (legacy as Partial<Booking>).siteName; delete (legacy as Partial<Booking>).origin;
  const a = await run(legacy); assert.deepEqual([a.out, a.searches], [null, []], 'a record from before session 6 (no site, no origin) never searches Mail');
  const b = await run(reserved({ site: 'practice', siteName: 'the practice site', origin: 'http://127.0.0.1:4100' })); assert.deepEqual([b.out, b.searches], [null, []], 'the practice site on a loopback http origin never searches Mail');
  const noOrigin = reserved(); delete (noOrigin as Partial<Booking>).origin; const c = await run(noOrigin); assert.deepEqual([c.out, c.searches], [null, []], 'a site with no origin recorded never searches');
  const d = await run(reserved({ origin: 'http://www.parkrdu.com/book' })); assert.deepEqual([d.out, d.searches], [null, []], 'http (not https) is not a real address');
  const e = await run(reserved()); assert.deepEqual(e.searches, ['PR-1234'], 'parkrdu on an https origin does search, by the confirmation first'); assert.ok(e.out?.email, 'and matches');
});

finishEvidenceSuite('v6.8.8.6 session 5B Gate G (app side): 409 read as http-409, the booking calls, what she says per state, a yes only for the digest she read, no and change press nothing, a 409 on yes reads the terms again');
