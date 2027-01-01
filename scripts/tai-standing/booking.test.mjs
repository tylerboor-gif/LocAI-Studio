// v6.8.8.6 session 5B (Gate G3/G4), rewritten for session 6 Gate H (house rule 19): an errand's booking through the one driver
// every site shares, on the real practice site (loopback) and LocAI Browser's Linux twin, with a made-up `decide` standing in for
// Apple on device (it copies "Label: value" lines from the page's own text). Digest-bound yes, one final press, uncertain until a
// later read, one id per errand, the store file, the values he gives, and the standing routes. Made-up trip, plate and lots only.
// No Mac, no model, no network beyond 127.0.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createBookingService, createBookingStore, createPlaybookStore, termsDigest, changedTerms, bookingIdFor, checkValue, BOOKING_STATES, PRESS_WAIT_MS } from './booking.mjs';
import { createStandingService } from './service.mjs';
import { createNativeSupervisor } from '../tai-native/supervisor.mjs';
import { startPracticeServer } from '../tai-native/practice-site.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const TRIP = { in: '2026-12-12', out: '2026-12-14', plate: 'DEMO-123' };
const tmp = () => mkdtempSync(join(tmpdir(), 'locai-booking-'));
/** A made-up reader for Apple on device: it copies "Label: value" lines and "Confirmation X" from the page's own text, and says
 *  the page asks for payment when it shows a card field. It never sees a value of Ty's that the page does not show. */
const LABELS = { lot: 'Lot', in: 'In', out: 'Out', vehicle: 'Vehicle', price: 'Price', fees: 'Fees', total: 'Total', cancelling: 'Cancelling' };
const decide = async (prompt, _instructions, schema) => {
  if (schema.name !== 'BookingPage') return null;
  const values = Object.fromEntries(Object.entries(LABELS).map(([k, l]) => [k, (new RegExp(`^${l}: (.+)$`, 'm').exec(prompt) ?? [])[1] ?? '']));
  return { values: { ...values, confirmation: (/Confirmation (\S+)/.exec(prompt) ?? [])[1] ?? '', asks_for_payment: /Card number/.test(prompt) } };
};
const posts = (site) => site.hits.filter((h) => h.startsWith('POST'));

/** The practice site, a twin browser per booking, and the service. `intercept(op, args, seen)` may answer a call itself. */
async function rig({ slowMs = 1500, intercept = null, dir = tmp(), pressWaitMs = 150, siteOverride = null, reader = decide, now = undefined } = {}) {
  const site = siteOverride ?? await startPracticeServer({ slowMs });
  const sups = [], log = [];
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: true, platform: 'linux', log: () => {} });
    sups.push(sup); await sup.ensure('browser');
    let seen = [];
    const call = async (op, args = {}) => {
      log.push({ op, args, name: op === 'act' ? seen.find((e) => e.ref === args.ref)?.name : undefined });
      const mine = intercept?.(op, args, seen); if (mine) return mine;
      try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); if (op === 'observe') seen = o.result.elements ?? []; return { ok: true, result: o.result }; }
      catch (e) { return { ok: false, code: e?.code ?? 'error' }; }
    };
    return { call, close: async () => { await sup.shutdown().catch(() => {}); } };
  };
  const mk = () => createBookingService({ dir, site: async () => site, browser, decide: reader, pressWaitMs, ...(now ? { now } : {}) });
  const svc = mk();
  return { site, svc, dir, log, mk, sups, close: async () => { await svc.shutdown(); for (const s of sups) await s.shutdown().catch(() => {}); if (!siteOverride) await site.close(); } };
}
const begin = (r, errandId, scenario = 'book', o = {}) => r.svc.start({ errandId, ...TRIP, scenario, ...o });
/** start, then his yes to the step that asks for his plate (Continue): on to the page that shows the terms. */
const toTerms = async (r, errandId, scenario = 'book', o = {}) => {
  const first = await begin(r, errandId, scenario, o);
  assert.equal(first.booking.state, 'step', JSON.stringify(first.booking));
  return { first: first.booking, terms: (await r.svc.yes({ id: first.booking.id, digest: first.booking.digest })).booking };
};
const fileOf = (dir) => JSON.parse(readFileSync(join(dir, 'bookings.json'), 'utf8')).bookings;

/* ── pure ─────────────────────────────────────────────────────────────────────────────────────────────────────── */
const TERMS = { lot: 'Central · covered', in: 'Sat, Dec 12, 2026 · 6:00 am', out: 'Mon, Dec 14, 2026 · 9:30 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11, 2026 · 6:00 am' };
const CTRL = { role: 'button', name: 'Reserve' }, PAGE = 'http://127.0.0.1:4100/practice/terms?in=2026-12-12';

test('termsDigest: changes with any one term, the control\'s name, or the page path; not with the query string or an unrelated key', () => {
  const base = termsDigest(TERMS, CTRL, PAGE);
  assert.match(base, /^[0-9a-f]{32}$/);
  assert.equal(termsDigest({ ...TERMS }, { ...CTRL }, PAGE), base, 'the same terms give the same digest');
  for (const k of Object.keys(TERMS)) assert.notEqual(termsDigest({ ...TERMS, [k]: `${TERMS[k]}!` }, CTRL, PAGE), base, `the digest must change when the term "${k}" changes, or a yes could cover other terms`);
  assert.notEqual(termsDigest(TERMS, { role: 'button', name: 'Pay and reserve' }, PAGE), base, 'the control\'s name');
  assert.notEqual(termsDigest(TERMS, { role: 'link', name: 'Reserve' }, PAGE), base, 'the control\'s role');
  assert.notEqual(termsDigest(TERMS, CTRL, 'http://127.0.0.1:4100/practice/other'), base, 'the page\'s path');
  assert.notEqual(termsDigest(TERMS, CTRL, 'http://127.0.0.1:4200/practice/terms'), base, 'the page\'s origin');
  assert.equal(termsDigest(TERMS, CTRL, 'http://127.0.0.1:4100/practice/terms?in=1999-01-01'), base, 'the query string is not part of the page');
  assert.equal(termsDigest({ ...TERMS, junk: 'x' }, CTRL, PAGE), base, 'a key that is not a term is ignored');
  assert.equal(typeof termsDigest({}, null, 'not a url'), 'string', 'bad input does not throw');
  // H4: the values he saw typed are part of what his yes covers
  const withPlate = termsDigest(TERMS, CTRL, PAGE, [{ label: 'Licence plate', key: 'plate', value: 'DEMO-123' }]);
  assert.notEqual(withPlate, base, 'a step that types a value is another step');
  assert.notEqual(termsDigest(TERMS, CTRL, PAGE, [{ label: 'Licence plate', key: 'plate', value: 'DEMO-124' }]), withPlate, 'a different value is a different yes');
  assert.notEqual(termsDigest(TERMS, { ...CTRL, context: 'Central' }, PAGE), base, 'the control\'s row (which lot\'s button)');
});

test('changedTerms names the terms that differ; bookingIdFor is one id per errand and strips odd characters', () => {
  assert.deepEqual(changedTerms(TERMS, { ...TERMS, fees: '$7.00', total: '$43.00' }), ['fees', 'total']);
  assert.deepEqual(changedTerms(TERMS, TERMS), []);
  assert.deepEqual(changedTerms(null, { lot: 'x' }), ['lot']);
  assert.equal(bookingIdFor('errand-aaaa0001'), 'booking-errand-aaaa0001-practice', 'no site given: the practice site'); assert.equal(bookingIdFor('errand-aaaa0001', 'practice'), bookingIdFor('errand-aaaa0001'));
  assert.equal(bookingIdFor('errand-aaaa0001', 'parkrdu'), 'booking-errand-aaaa0001-parkrdu', 'E1: one id per errand AND site');
  assert.notEqual(bookingIdFor('errand-aaaa0001', 'parkrdu'), bookingIdFor('errand-aaaa0001', 'practice'));
  assert.equal(bookingIdFor('a/b c..d'), 'booking-abcd-practice');
  assert.ok(bookingIdFor('x'.repeat(300)).length <= 'booking-'.length + 60 + '-practice'.length);
  assert.deepEqual([...BOOKING_STATES], ['asking', 'step', 'needs', 'sign-in', 'changed', 'payment', 'uncertain', 'reserved', 'not-reserved', 'stopped', 'failed']);
  assert.equal(PRESS_WAIT_MS, 8000);
});

test('the store: written whole, mode 0600, newest first, and bounded to 30 records', () => {
  let t = 1000; const dir = tmp(), s = createBookingStore({ dir, now: () => t });
  assert.equal(s.exists(), false); assert.deepEqual(s.list(), []); assert.equal(s.get('nope'), null);
  s.put({ id: 'booking-a', state: 'asking' });
  assert.equal(s.exists(), true); assert.equal(statSync(s.file).mode & 0o777, 0o600, 'the booking file holds the trip: owner only');
  for (let i = 0; i < 40; i++) { t += 10; s.put({ id: `booking-n${i}`, state: 'asking' }); }
  assert.equal(s.list().length, 30, 'never more than 30 records kept'); assert.equal(s.list()[0].id, 'booking-n39', 'newest first'); assert.equal(s.get('booking-a'), null, 'the oldest is dropped first');
  writeFileSync(s.file, '{not json'); assert.deepEqual(s.list(), [], 'a damaged file reads as empty, never throws');
});

test('checkValue: each value he gives is checked by its kind before it is kept (plate, name, email, phone, times, lot)', () => {
  assert.equal(checkValue('plate', ' demo-123 '), 'DEMO-123'); assert.equal(checkValue('plate', '***'), null); assert.equal(checkValue('plate', ''), null);
  assert.equal(checkValue('plate', 'one two three D M O'), '1 2 3 D M O'); assert.equal(checkValue('plate', '123 DMO North Carolina'), '123 DMO');
  assert.equal(checkValue('plate', 'ABCDEFGHI'), null, 'more than eight signs is no plate'); assert.equal(checkValue('plate', '123 456 789'), null, 'and none is ever cut');
  assert.equal(checkValue('name', 'Test Person'), 'Test Person'); assert.equal(checkValue('name', '<script>'), null);
  assert.equal(checkValue('email', 'test@example.com'), 'test@example.com'); assert.equal(checkValue('email', 'test@'), null); assert.equal(checkValue('email', 'a b@example.com'), null);
  assert.equal(checkValue('phone', '555-0100'), '555-0100'); assert.equal(checkValue('phone', 'call me'), null); assert.equal(checkValue('phone', '12'), null);
  assert.equal(checkValue('inTime', '6:00 am'), '06:00'); assert.equal(checkValue('outTime', '9:30 pm'), '21:30'); assert.equal(checkValue('inTime', 'sometime'), null);
  assert.equal(checkValue('lot', 'Central'), 'Central'); assert.equal(checkValue('lot', '<b>'), null); assert.equal(checkValue('password', 'x'), null, 'a password is never a value she keeps');
  assert.equal(checkValue('card', '4111'), null, 'nor a card');
});

/* ── the moments ──────────────────────────────────────────────────────────────────────────────────────────────── */
test('book: start fills the days, picks the lot he confirmed and stops at the plate step; yes types it and asks with the terms; yes presses once, reads the confirmation from the page, and a second yes presses nothing', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-aaaa0001');
    assert.equal(s.ok, true); assert.equal(s.booking.state, 'step', JSON.stringify(s.booking));
    assert.equal(s.booking.id, 'booking-errand-aaaa0001-practice'); assert.equal(s.booking.site, 'practice');
    assert.deepEqual(s.booking.control, { role: 'button', name: 'Continue' });
    assert.deepEqual(s.booking.fills, [{ label: 'Licence plate', key: 'plate', value: 'DEMO-123' }], 'the card shows what she will type before it is typed');
    assert.equal(s.booking.lotPicked, 'Central', 'H8: the lot he confirmed, by its name on the page');
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Licence plate').length, 0, 'the plate is not typed until his yes');
    assert.equal(posts(r.site).length, 0);
    const a = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(a.ok, true); assert.equal(a.booking.state, 'asking', JSON.stringify(a.booking));
    assert.deepEqual(a.booking.terms, TERMS, 'the exact terms are read from the page by the one reader');
    assert.deepEqual(a.booking.control, { role: 'button', name: 'Reserve' });
    assert.equal(a.booking.digest, termsDigest(a.booking.terms, a.booking.control, a.booking.page, []));
    assert.equal(posts(r.site).length, 0, 'asking presses nothing'); assert.equal(a.booking.pressedAt, undefined);
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Licence plate').length, 1, 'the plate was typed once, on his yes');
    const y = await r.svc.yes({ id: s.booking.id, digest: a.booking.digest });
    assert.equal(y.ok, true); assert.equal(y.booking.state, 'reserved', JSON.stringify(y.booking)); assert.equal(y.booking.confirmation, 'PRACTICE-4471'); assert.equal(y.booking.confirmedBy, 'page');
    assert.ok(Number.isFinite(y.booking.pressedAt) && Number.isFinite(y.booking.finalPressAt), 'the press time is kept'); assert.equal(y.booking.approvedDigest, a.booking.digest);
    assert.equal(y.booking.presses.length, 1); assert.deepEqual([y.booking.presses[0].control.name, y.booking.presses[0].final], ['Reserve', true]);
    assert.equal(posts(r.site).length, 1, 'one POST to the site'); assert.equal(r.site.state.bookings.length, 1);
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve').length, 1, 'Reserve pressed once');
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve')[0].args.tier, 'commit', 'LocAI Browser is told this press is a commit step (H2)');
    assert.ok(r.log.filter((c) => c.op === 'act' && c.name !== 'Reserve').every((c) => c.args.tier === 'interact'), 'every other act says interact');
    const again = await r.svc.yes({ id: s.booking.id, digest: a.booking.digest });
    assert.equal(again.booking.state, 'reserved'); assert.equal(posts(r.site).length, 1, 'yes again never presses again');
    const again2 = await begin(r, 'errand-aaaa0001');
    assert.equal(again2.booking.state, 'reserved', 'start on a pressed booking returns it, never restarts'); assert.equal(again2.already, true, 'E2: and says it was already there'); assert.equal(s.already, undefined, 'a fresh start does not'); assert.equal(posts(r.site).length, 1);
    assert.equal(r.svc.get(s.booking.id).confirmation, 'PRACTICE-4471');
    assert.equal(statSync(join(r.dir, 'bookings.json')).mode & 0o777, 0o600);
    assert.deepEqual(r.svc.playbooks.list(), [], 'the practice site\'s playbook is its own: nothing is learned from it');
    // the trail names roles and labels, never a value of his
    assert.ok(!JSON.stringify(y.booking.trail).includes('DEMO-123'), 'the trail holds no value');
    assert.ok(y.booking.trail.some((t) => t.label === 'Licence plate' && t.key === 'plate' && t.action === 'fill'));
  } finally { await r.close(); }
});

test('book: a start needs no plate (she asks for it); an unreadable one is asked again; a good one goes on to the step that shows it', async () => {
  const r = await rig();
  try {
    const s = await r.svc.start({ errandId: 'errand-nnnn0001', in: TRIP.in, out: TRIP.out });
    assert.equal(s.booking.state, 'needs', JSON.stringify(s.booking)); assert.deepEqual(s.booking.needs, ['plate']);
    assert.equal(s.booking.id, 'booking-errand-nnnn0001-practice');
    assert.equal((await r.svc.provide({ id: 'booking-none', values: { plate: 'DEMO-123' } })).code, 404);
    const bad = await r.svc.provide({ id: s.booking.id, values: { plate: '***' } });
    assert.equal(bad.booking.state, 'needs'); assert.deepEqual(bad.booking.needs, ['plate']); assert.equal(bad.booking.code, 'unreadable:plate');
    const ok = await r.svc.provide({ id: s.booking.id, values: { plate: 'demo-123', password: 'hunter2', card: '4111' } });
    assert.equal(ok.booking.state, 'step', JSON.stringify(ok.booking)); assert.deepEqual(ok.booking.fills, [{ label: 'Licence plate', key: 'plate', value: 'DEMO-123' }]);
    assert.ok(!JSON.stringify(r.svc.get(s.booking.id)).includes('hunter2') && !JSON.stringify(r.svc.get(s.booking.id)).includes('4111'), 'a password or a card is never kept');
    assert.equal((await r.svc.provide({ id: s.booking.id, values: { plate: 'DEMO-9' } })).code, 409, 'provide only answers a stop that asked');
    assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('v6.9 s7 book: a detail that cannot be read twice running is asked anew each time, by a newer askedAt', async () => {
  let clock = 5_000; const r = await rig({ now: () => clock });
  try {
    const s = await r.svc.start({ errandId: 'errand-nnnn0002', in: TRIP.in, out: TRIP.out });
    assert.equal(s.booking.state, 'needs', JSON.stringify(s.booking)); const asked = [s.booking.askedAt];
    for (let i = 0; i < 2; i++) {
      clock += 1_000; const bad = await r.svc.provide({ id: s.booking.id, values: { plate: '***' } });
      assert.equal(bad.booking.code, 'unreadable:plate'); asked.push(bad.booking.askedAt);
    }
    assert.deepEqual(asked, [5_000, 6_000, 7_000]);
    assert.equal(r.svc.get(s.booking.id).askedAt, 7_000, 'and it is what is stored');
  } finally { await r.close(); }
});
test('book: the final press is written to the store BEFORE it happens (a crash after the press cannot press twice)', async () => {
  let atPress = null;
  const r = await rig({ intercept: (op, args, seen) => {
    if (op === 'act' && seen.find((e) => e.ref === args.ref)?.name === 'Reserve') atPress = fileOf(r.dir)['booking-errand-aaaa0002-practice'];
    return null;
  } });
  try {
    const { terms } = await toTerms(r, 'errand-aaaa0002');
    await r.svc.yes({ id: terms.id, digest: terms.digest });
    assert.ok(atPress, 'the Reserve press was reached');
    assert.ok(Number.isFinite(atPress.pressedAt) && Number.isFinite(atPress.finalPressAt) && atPress.state === 'uncertain', `at the moment of the press the file must already say pressed and uncertain; it said ${JSON.stringify({ pressedAt: atPress?.pressedAt, state: atPress?.state })}`);
    assert.equal(atPress.presses.length, 1);
    // a launcher that restarts after the press sees a pressed booking and presses nothing
    const svc2 = r.mk();
    const again = await svc2.yes({ id: terms.id, digest: terms.digest });
    assert.equal(posts(r.site).length, 1, 'a second service on the same store presses nothing'); assert.equal(again.booking.pressedAt, atPress.pressedAt);
    assert.equal((await svc2.start({ errandId: 'errand-aaaa0002', ...TRIP })).booking.state, 'reserved');
    assert.equal(posts(r.site).length, 1);
    await svc2.shutdown();
  } finally { await r.close(); }
});

test('book-changed: the re-read differs, so yes says changed (was and changed keys), presses nothing, and only a yes to the new digest presses', async () => {
  const r = await rig();
  try {
    const { terms: a } = await toTerms(r, 'errand-bbbb0001', 'book-changed');
    assert.equal(a.state, 'asking'); assert.equal(a.terms.total, '$40.50');
    const y = await r.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(y.ok, true); assert.equal(y.booking.state, 'changed', JSON.stringify(y.booking));
    assert.deepEqual(y.booking.changed, ['fees', 'total'], 'the changed terms are named');
    assert.deepEqual(y.booking.was, a.terms, 'the terms he said yes to are kept as `was`');
    assert.equal(y.booking.terms.total, '$43.00'); assert.equal(y.booking.terms.fees, '$7.00');
    assert.notEqual(y.booking.digest, a.digest); assert.equal(y.booking.pressedAt, undefined);
    assert.equal(posts(r.site).length, 0, 'a changed term presses nothing');
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve').length, 0);
    const old = await r.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(old.code, 409, 'his old yes does not cover the new terms'); assert.equal(posts(r.site).length, 0);
    const ok = await r.svc.yes({ id: a.id, digest: y.booking.digest });
    assert.equal(ok.booking.state, 'reserved', JSON.stringify(ok.booking)); assert.equal(ok.booking.confirmation, 'PRACTICE-4471'); assert.equal(posts(r.site).length, 1);
    assert.equal(ok.booking.presses.length, 1, 'one commit press in all, never a second final press');
    assert.match(r.site.state.bookings[0].total, /\$43\.00/, 'the booking is for the changed total he then approved');
  } finally { await r.close(); }
});

test('book-slow: no answer in time is uncertain (pressed once); yes again and start never press again; check reads the bookings page and confirms by a later read', async () => {
  const r = await rig({ slowMs: 2500 });
  try {
    const { terms: a } = await toTerms(r, 'errand-cccc0001', 'book-slow');
    const y = await r.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(y.booking.state, 'uncertain', JSON.stringify(y.booking)); assert.equal(y.booking.code, 'no-answer'); assert.ok(y.booking.pressedAt);
    assert.equal(y.booking.confirmation, undefined, 'no confirmation is invented');
    assert.equal(posts(r.site).length, 1);
    assert.equal((await r.svc.yes({ id: a.id, digest: a.digest })).booking.state, 'uncertain');
    assert.equal((await begin(r, 'errand-cccc0001', 'book-slow')).booking.state, 'uncertain', 'start does not restart a pressed booking');
    assert.equal(posts(r.site).length, 1, 'still one POST');
    const before = r.log.filter((c) => c.op === 'act').length;
    const c = await r.svc.check({ id: a.id });
    assert.equal(c.booking.state, 'reserved', JSON.stringify(c.booking)); assert.equal(c.booking.confirmation, 'PRACTICE-4471'); assert.equal(c.booking.confirmedBy, 'later-read');
    assert.equal(r.log.filter((x) => x.op === 'act').length, before, 'check never acts on the page (never presses)');
    assert.equal(posts(r.site).length, 1);
    assert.ok(r.log.some((x) => x.op === 'navigate' && x.args.url.endsWith('/practice/bookings')), 'it read the site\'s bookings page');
  } finally { await r.close(); }
});

test('book-pay: the last step takes a card, so the state is payment: she typed no card, pressed no pay control, shows him the page, yes is refused 409; the site refuses its POST', async () => {
  const r = await rig();
  try {
    const { terms: p } = await toTerms(r, 'errand-dddd0001', 'book-pay');
    assert.equal(p.state, 'payment', JSON.stringify(p)); assert.equal(p.control, null, 'payment names no control: it is his');
    assert.deepEqual(p.fills, []); assert.equal(p.digest, '');
    assert.equal(p.terms.total, '$40.50', 'the terms the page shows are kept for the card');
    const y = await r.svc.yes({ id: p.id, digest: p.digest });
    assert.equal(y.ok, false); assert.equal(y.code, 409); assert.match(y.error, /payment|yours/i);
    assert.equal(posts(r.site).length, 0); assert.equal(r.log.filter((c) => c.op === 'act' && ['Card number', 'Expiry', 'Pay and reserve'].includes(c.name)).length, 0, 'she fills in and presses nothing on a payment step');
    assert.ok(r.log.some((c) => c.op === 'show'), 'her window is brought forward on the page');
    assert.equal(r.svc.get(p.id).pressedAt, undefined);
    // he has not paid: the page shows no confirmation, so nothing is recorded as reserved
    const early = await r.svc.paid({ id: p.id });
    assert.equal(early.booking.state, 'payment'); assert.equal(early.booking.code, 'no-confirmation-yet');
    const direct = await fetch(`${r.site.base}/practice/reserve`, { method: 'POST', body: new URLSearchParams({ scenario: 'book-pay', ...TRIP, lot: 'Central' }) });
    assert.equal(direct.status, 405, 'the site itself never accepts a pay booking');
    assert.equal((await r.svc.paid({ id: 'booking-none' })).code, 404);
  } finally { await r.close(); }
});

test('paid: after his own payment the confirmation is read from the page and kept; the terms are the page\'s; she presses nothing', async () => {
  // The practice site cannot take a payment, so the page after "his payment" is the reserved page of an earlier booking.
  const r = await rig();
  try {
    const { terms: p } = await toTerms(r, 'errand-pppp0001', 'book-pay');
    assert.equal(p.state, 'payment');
    r.site.state.bookings.push({ confirmation: 'PRACTICE-4471', lot: 'Central · covered', in: 'Sat, Dec 12, 2026 · 6:00 am', out: 'Mon, Dec 14, 2026 · 9:30 pm', vehicle: 'DEMO-123', total: '$40.50' });
    // he "pays" in her window: the page now shows the confirmation
    const open = [...r.sups][0], h = await open.invoke('browser', 'browser', 'navigate', { url: `${r.site.base}/practice/reserved?code=PRACTICE-4471` }, { deadlineMs: 20000 });
    assert.ok(h.result?.url?.includes('/practice/reserved'));
    const done = await r.svc.paid({ id: p.id });
    assert.equal(done.booking.state, 'reserved', JSON.stringify(done.booking)); assert.equal(done.booking.confirmation, 'PRACTICE-4471'); assert.deepEqual([done.booking.confirmedBy, done.booking.paidBy], ['page', 'ty']);
    assert.ok(Number.isFinite(done.booking.paidAt)); assert.equal(done.booking.pressedAt, undefined, 'she pressed nothing');
    assert.equal(posts(r.site).length, 0);
    assert.equal((await r.svc.paid({ id: p.id })).booking.state, 'reserved', 'paid on a reserved booking returns it');
  } finally { await r.close(); }
});

test('email: the confirmation email the app matched is kept as sender, subject and date only (no body); only on a reserved booking', async () => {
  const r = await rig();
  try {
    const { terms: a } = await toTerms(r, 'errand-eeee0009');
    assert.equal((await r.svc.email({ id: a.id, email: { from: 'bookings@example.com', subject: 'Your reservation', date: '2026-12-10' } })).code, 409, 'nothing to match before it is reserved');
    const y = await r.svc.yes({ id: a.id, digest: a.digest }); assert.equal(y.booking.state, 'reserved');
    assert.equal((await r.svc.email({ id: 'booking-none', email: {} })).code, 404);
    assert.equal((await r.svc.email({ id: a.id, email: { from: '', subject: '' } })).code, 409);
    const m = await r.svc.email({ id: a.id, email: { from: 'bookings@example.com', subject: 'Your reservation PRACTICE-4471', date: '2026-12-10', body: 'a long private body', snippet: 'private' } });
    assert.equal(m.ok, true); assert.deepEqual(Object.keys(m.booking.email).sort(), ['date', 'from', 'matchedAt', 'subject']);
    assert.ok(!JSON.stringify(r.svc.get(a.id)).includes('private'), 'no body or snippet is kept');
  } finally { await r.close(); }
});

/* ── yes: the checks ──────────────────────────────────────────────────────────────────────────────────────────── */
test('yes: a wrong digest is 409 and presses nothing; an unknown id is 404; a stopped booking cannot be pressed', async () => {
  const r = await rig();
  try {
    const { first, terms: a } = await toTerms(r, 'errand-eeee0001');
    const bad = await r.svc.yes({ id: a.id, digest: 'f'.repeat(32) });
    assert.equal(bad.code, 409); assert.equal(bad.ok, false); assert.equal(bad.booking.state, 'asking');
    assert.equal((await r.svc.yes({ id: a.id })).code, 409, 'no digest is no yes');
    assert.equal((await r.svc.yes({ id: a.id, digest: first.digest })).code, 409, 'his yes to the plate step does not cover the Reserve step');
    assert.equal((await r.svc.yes({ id: 'booking-nope', digest: 'x' })).code, 404);
    assert.equal(posts(r.site).length, 0);
    const st = await r.svc.stop({ id: a.id }); assert.equal(st.booking.state, 'stopped');
    const y = await r.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(y.code, 409, 'a stopped booking is not pressed'); assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('v6.9 s7: stop by errand and site stops a start that is still driving, before its next step, and stores stopped', async () => {
  let r, stopping = null;
  r = await rig({ intercept: (op) => { if (op === 'observe' && !stopping) stopping = r.svc.stop({ errandId: 'errand-abab0001', site: 'practice' }); return null; } });
  try {
    const first = await begin(r, 'errand-abab0001');
    assert.ok(stopping, 'the stop came while she was on her way');
    assert.equal(first.booking.state, 'stopped', JSON.stringify(first.booking));
    const st = await stopping;
    assert.equal(st.ok, true); assert.equal(st.booking.state, 'stopped'); assert.equal(st.booking.id, first.booking.id);
    assert.equal(acts(r), 0, 'nothing typed, chosen or pressed'); assert.equal(posts(r.site).length, 0);
    assert.deepEqual(Object.values(fileOf(r.dir)).map((b) => b.state), ['stopped']);
  } finally { await r.close(); }
});

test('two yes at once press once (the service runs one thing at a time)', async () => {
  const r = await rig();
  try {
    const { terms: a } = await toTerms(r, 'errand-ffff0001');
    const both = await Promise.all([r.svc.yes({ id: a.id, digest: a.digest }), r.svc.yes({ id: a.id, digest: a.digest })]);
    assert.deepEqual(both.map((x) => x.booking.state), ['reserved', 'reserved']);
    assert.equal(both.filter((x) => x.ok).length, 1, 'the second yes finds it already reserved and presses nothing');
    assert.equal(posts(r.site).length, 1, 'two simultaneous yes made two POSTs: the one-press rule is broken');
  } finally { await r.close(); }
});

test('an uncertain press whose answer never shows on the bookings page is not-reserved, and check never presses', async () => {
  // The press runs but the site never gets it: the browser answers `act` on Reserve with ok and sends nothing.
  const r = await rig({ intercept: (op, args, seen) => (op === 'act' && seen.find((e) => e.ref === args.ref)?.name === 'Reserve' ? { ok: true, result: {} } : null) });
  try {
    const { terms: a } = await toTerms(r, 'errand-gggg0001');
    const y = await r.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(y.booking.state, 'uncertain'); assert.equal(posts(r.site).length, 0);
    const c = await r.svc.check({ id: a.id });
    assert.equal(c.booking.state, 'not-reserved', JSON.stringify(c.booking)); assert.equal(c.booking.confirmation, undefined);
    assert.equal(posts(r.site).length, 0, 'check pressed nothing');
    assert.equal((await r.svc.yes({ id: a.id, digest: a.digest })).booking.state, 'not-reserved', 'and yes cannot press it afterwards either');
    assert.equal(posts(r.site).length, 0);
    assert.equal((await r.svc.check({ id: a.id })).booking.state, 'not-reserved', 'check on a settled booking returns it');
    assert.equal((await r.svc.check({ id: 'booking-none' })).code, 404);
  } finally { await r.close(); }
});

test('check: the newest matching booking that no other record holds; another errand\'s confirmation is never taken', async () => {
  const r = await rig({ slowMs: 2500 });
  try {
    const { terms: a } = await toTerms(r, 'errand-hhhh0001');   // reserved at once: PRACTICE-4471 for the same days, lot and plate
    assert.equal((await r.svc.yes({ id: a.id, digest: a.digest })).booking.confirmation, 'PRACTICE-4471');
    const { terms: b } = await toTerms(r, 'errand-hhhh0002', 'book-slow');   // same terms, uncertain: the site holds 4471 (hers) and 4472
    const y = await r.svc.yes({ id: b.id, digest: b.digest });
    assert.equal(y.booking.state, 'uncertain');
    const c = await r.svc.check({ id: b.id });
    assert.equal(c.booking.confirmation, 'PRACTICE-4472', `the second errand must get its own booking, not the first one's PRACTICE-4471 (got ${c.booking.confirmation})`);
    assert.equal(posts(r.site).length, 2);
    assert.deepEqual(r.svc.list().map((x) => x.id).sort(), ['booking-errand-hhhh0001-practice', 'booking-errand-hhhh0002-practice']);
  } finally { await r.close(); }
});

/* ── start: failures, the reader, stop, show ──────────────────────────────────────────────────────────────────── */
test('start: a booking needs the errand and both days (422); a failure is failed with a code and never presses; a failed one can be started again; an unknown site is failed', async () => {
  const r = await rig();
  try {
    for (const bad of [{}, { errandId: 'errand-x' }, { errandId: 'errand-x', in: 'tomorrow', out: '2026-12-14' }, { errandId: '', ...TRIP }]) assert.equal((await r.svc.start(bad)).code, 422, JSON.stringify(bad));
    assert.deepEqual(r.svc.list(), [], 'nothing is kept for a refused start');
    let broken = true;
    const r2 = await rig({ siteOverride: r.site, intercept: (op) => (op === 'open' && broken ? { ok: false, code: 'not-allowed' } : null) });
    const f = await begin(r2, 'errand-iiii0001');
    assert.equal(f.booking.state, 'failed'); assert.equal(f.booking.code, 'open-not-allowed'); assert.equal(f.booking.attempts, 1);
    broken = false;
    const g = await begin(r2, 'errand-iiii0001');
    assert.equal(g.booking.state, 'step', 'a failed booking starts again under the same id'); assert.equal(g.booking.id, f.booking.id); assert.equal(g.booking.attempts, 2);
    assert.equal(r2.svc.list().length, 1, 'one booking per errand');
    await r2.close();
    assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('the reader: a page whose terms the reader cannot give is a step with every term "not shown" (never a card with guessed terms); one that writes terms the page does not show has them dropped', async () => {
  const none = await rig({ reader: null });
  try {
    const { terms: a } = await toTerms(none, 'errand-jjjj0001');
    assert.equal(a.state, 'step', 'with no reader the terms are not shown, so there is no exact-terms card'); assert.equal(a.control.name, 'Reserve');
    assert.ok(Object.values(a.terms).every((v) => v === 'not shown'), JSON.stringify(a.terms));
    assert.equal(posts(none.site).length, 0);
  } finally { await none.close(); }
  const liar = await rig({ reader: async (prompt, i, schema) => { const o = await decide(prompt, i, schema); return o && { values: { ...o.values, total: '$1.00', fees: '$0.00' } }; } });
  try {
    const { terms: a } = await toTerms(liar, 'errand-jjjj0002');
    assert.equal(a.state, 'step', 'a total the page does not show is dropped, so the page shows no total'); assert.equal(a.terms.total, 'not shown'); assert.equal(a.terms.fees, 'not shown');
    assert.equal(a.terms.price, '$36.00', 'the terms the page does show are kept');
    // his yes to this step is not a final press: no finalPressAt, and the next page is driven from there
    const y = await liar.svc.yes({ id: a.id, digest: a.digest });
    assert.equal(y.booking.finalPressAt, undefined, 'a press with no terms shown is never the final press');
    assert.equal(y.booking.presses.length, 1);
  } finally { await liar.close(); }
});

test('start: a terms page whose commit control is not on it stops as failed with no-next-step; nothing is pressed', async () => {
  const r = await rig();
  try {
    const wrapped = createWrapped(r, (res, op) => { if (op === 'observe' && res.ok && /\/terms/.test(res.result.url)) res.result.elements = res.result.elements.filter((e) => e.name !== 'Reserve'); return res; });
    const f = await wrapped.start({ errandId: 'errand-jjjj0003', ...TRIP });
    assert.equal(f.booking.state, 'step');
    const y = await wrapped.yes({ id: f.booking.id, digest: f.booking.digest });
    assert.equal(y.booking.state, 'failed', JSON.stringify(y.booking)); assert.match(y.booking.code, /^no-next-step/);
    assert.equal(posts(r.site).length, 0);
    await wrapped.shutdown();
  } finally { await r.close(); }
});
function createWrapped(rg, post) {
  // a second service on the rig's site whose browser post-processes every answer
  const sups = [];
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: true, platform: 'linux', log: () => {} }); sups.push(sup); await sup.ensure('browser');
    const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return post({ ok: true, result: o.result }, op); } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
    return { call, close: async () => { await sup.shutdown().catch(() => {}); } };
  };
  const svc = createBookingService({ dir: tmp(), site: async () => rg.site, browser, decide, pressWaitMs: 150 });
  return { start: svc.start, yes: svc.yes, shutdown: async () => { await svc.shutdown(); for (const s of sups) await s.shutdown().catch(() => {}); } };
}

test('goOn: only a sign-in or failed stop that no press has reserved can go on; nothing else is driven', async () => {
  const r = await rig();
  try {
    assert.equal((await r.svc.goOn({ id: 'booking-none' })).code, 404);
    const { first } = await toTerms(r, 'errand-oooo0001');
    const g = await r.svc.goOn({ id: first.id });
    assert.equal(g.code, 409, 'a booking that is asking is not a sign-in stop'); assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('stop: nothing pressed stays stopped; a pressed booking keeps its state; show is 404 without her browser and brings it forward with it', async () => {
  const r = await rig();
  try {
    assert.equal((await r.svc.show({ id: 'booking-none' })).code, 404);
    assert.equal((await r.svc.stop({ id: 'booking-none' })).code, 404);
    const s = await begin(r, 'errand-kkkk0001');
    const sh = await r.svc.show({ id: s.booking.id }); assert.equal(sh.ok, true); assert.ok(r.log.some((c) => c.op === 'show'));
    const st = await r.svc.stop({ id: s.booking.id }); assert.equal(st.booking.state, 'stopped'); assert.equal(r.svc.get(s.booking.id).state, 'stopped');
    assert.equal((await r.svc.show({ id: s.booking.id })).code, 404, 'her browser is closed after stop');
    const { terms: p } = await toTerms(r, 'errand-kkkk0002');
    await r.svc.yes({ id: p.id, digest: p.digest });
    assert.equal((await r.svc.stop({ id: p.id })).booking.state, 'reserved', 'stop does not undo or hide a press');
    assert.equal(posts(r.site).length, 1);
  } finally { await r.close(); }
});

test('the record keeps the trip, the terms and the page\'s numbers, and nothing else: no card, no password, no cookie, no page text', async () => {
  const r = await rig();
  try {
    const { terms: s } = await toTerms(r, 'errand-llll0001', 'book-pay');
    const raw = readFileSync(join(r.dir, 'bookings.json'), 'utf8');
    for (const word of ['cc-number', 'password', 'cookie', '<html', 'Practice only', 'Card number']) assert.ok(!raw.includes(word), `the store must not hold "${word}"`);
    assert.deepEqual(Object.keys(fileOf(r.dir)), [s.id]);
  } finally { await r.close(); }
});

test('the playbook store: written whole per origin, mode 0600; a damaged file reads as empty', () => {
  const dir = tmp(), pb = createPlaybookStore({ dir });
  assert.equal(pb.get('https://parkrdu.com'), null); assert.deepEqual(pb.list(), []);
  pb.put({ origin: 'https://parkrdu.com', learnedAt: 5, steps: [{ page: '/RaleighDurhamBooking/', action: 'press', role: 'button', label: 'Search', tier: 'commit' }] });
  assert.equal(pb.get('https://parkrdu.com').steps.length, 1); assert.equal(statSync(pb.file).mode & 0o777, 0o600);
  writeFileSync(pb.file, '{nope'); assert.deepEqual(pb.list(), []);
});

/* ── the routes ───────────────────────────────────────────────────────────────────────────────────────────────── */
test('standing routes: booking/start, yes, provide, go-on, paid, email, check, stop, show, GET booking, GET bookings; 409 and 404 pass through; guarded; 503 with no booking deps', async () => {
  const site = await startPracticeServer({ slowMs: 1500 }), sups = [], dir = tmp();
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, browserCommit: true, platform: 'linux', log: () => {} }); sups.push(sup); await sup.ensure('browser');
    return { call: async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } }, close: async () => { await sup.shutdown().catch(() => {}); } };
  };
  const guard = (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' });
  const limits = [];
  const mkSvc = (booking, d = dir) => createStandingService({ prefsDir: d, platform: 'linux', now: () => 1_700_000_000_000, guardRequest: guard, readBoundedJson: async (req, limit) => { limits.push(limit); return { body: req.body }; }, ...(booking ? { booking } : {}) });
  const svc = mkSvc({ site: async () => site, browser, decide, pressWaitMs: 150 });
  const call = async (s, method, path, body) => { let out; await s.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  try {
    let guarded; await svc.handle(new URL('http://x/tai/standing/booking/start'), { method: 'POST', headers: {}, body: {} }, (code) => { guarded = code; });
    assert.equal(guarded, 403, 'booking routes are guarded like the others');
    assert.deepEqual((await call(svc, 'GET', 'bookings')).body, { bookings: [] });
    assert.equal((await call(svc, 'GET', 'booking?id=booking-none')).body.booking, null);
    assert.equal((await call(svc, 'POST', 'booking/start', { errandId: 'errand-x' })).code, 422, 'a start without days is 422');
    const n = await call(svc, 'POST', 'booking/start', { errandId: 'errand-mmmm0000', in: TRIP.in, out: TRIP.out });
    assert.equal(n.body.booking.state, 'needs'); assert.deepEqual(n.body.booking.needs, ['plate']);
    assert.equal((await call(svc, 'POST', 'booking/provide', { id: n.body.booking.id, values: { plate: 'DEMO-123' } })).body.booking.state, 'step', 'booking/provide');
    assert.equal((await call(svc, 'POST', 'booking/provide', { id: n.body.booking.id, values: { plate: 'DEMO-123' } })).code, 409);
    assert.equal((await call(svc, 'POST', 'booking/go-on', { id: n.body.booking.id })).code, 409, 'booking/go-on answers only a sign-in stop');
    assert.equal((await call(svc, 'POST', 'booking/go-on', { id: 'booking-none' })).code, 404);
    const s = await call(svc, 'POST', 'booking/start', { errandId: 'errand-mmmm0001', ...TRIP });
    assert.equal(s.code, 200); assert.equal(s.body.booking.state, 'step');
    assert.ok(limits.every((l) => l <= 32768) && limits.at(-1) === 8192, 'a booking body is read up to 8192 bytes');
    const id = s.body.booking.id;
    assert.equal((await call(svc, 'GET', `booking?id=${id}`)).body.booking.digest, s.body.booking.digest);
    assert.equal((await call(svc, 'GET', 'bookings')).body.bookings.length, 2);
    const wrong = await call(svc, 'POST', 'booking/yes', { id, digest: 'bad' });
    assert.equal(wrong.code, 409); assert.equal(wrong.body.booking.state, 'step', 'a 409 carries the booking');
    assert.equal(posts(site).length, 0);
    assert.equal((await call(svc, 'POST', 'booking/show', { id })).code, 200);
    const a = await call(svc, 'POST', 'booking/yes', { id, digest: s.body.booking.digest });
    assert.equal(a.code, 200); assert.equal(a.body.booking.state, 'asking');
    const y = await call(svc, 'POST', 'booking/yes', { id, digest: a.body.booking.digest });
    assert.equal(y.code, 200); assert.equal(y.body.booking.state, 'reserved'); assert.equal(y.body.booking.confirmation, 'PRACTICE-4471');
    assert.equal((await call(svc, 'POST', 'booking/yes', { id, digest: a.body.booking.digest })).body.booking.state, 'reserved'); assert.equal(posts(site).length, 1);
    assert.equal((await call(svc, 'POST', 'booking/paid', { id })).body.booking.state, 'reserved', 'booking/paid on a reserved booking returns it');
    const em = await call(svc, 'POST', 'booking/email', { id, email: { from: 'bookings@example.com', subject: 'Reservation PRACTICE-4471', date: '2026-12-10' } });
    assert.equal(em.code, 200); assert.equal(em.body.booking.email.from, 'bookings@example.com');
    assert.equal((await call(svc, 'POST', 'booking/email', { id: 'booking-none', email: {} })).code, 404);
    assert.equal((await call(svc, 'POST', 'booking/check', { id })).body.booking.state, 'reserved');
    assert.equal((await call(svc, 'POST', 'booking/stop', { id })).body.booking.state, 'reserved');
    assert.equal((await call(svc, 'POST', 'booking/yes', { id: 'booking-none', digest: 'x' })).code, 404);
    assert.equal((await call(svc, 'POST', 'booking/show', { id })).code, 404, 'her browser is not open on a finished booking');
    assert.equal((await call(svc, 'GET', 'booking/yes')).code, 404, 'yes is POST only: a GET presses nothing');
    assert.equal((await call(svc, 'POST', 'booking/nonsense', {})).code, 404);
    assert.equal(posts(site).length, 1);
    // a restarted launcher on the same folder still knows the booking and presses nothing
    const svc2 = mkSvc({ site: async () => site, browser, decide, pressWaitMs: 150 });
    assert.equal((await call(svc2, 'GET', `booking?id=${id}`)).body.booking.state, 'reserved');
    assert.equal((await call(svc2, 'POST', 'booking/yes', { id, digest: a.body.booking.digest })).body.booking.state, 'reserved'); assert.equal(posts(site).length, 1);
    // no booking deps (the Linux launcher): 503 on every booking route
    const off = mkSvc(null, tmp());
    for (const [m, p] of [['POST', 'booking/start'], ['POST', 'booking/yes'], ['POST', 'booking/provide'], ['POST', 'booking/go-on'], ['POST', 'booking/paid'], ['POST', 'booking/email'], ['POST', 'booking/check'], ['POST', 'booking/stop'], ['POST', 'booking/show'], ['GET', 'booking?id=x'], ['GET', 'bookings']]) {
      const o = await call(off, m, p, { errandId: 'errand-x', ...TRIP });
      assert.equal(o.code, 503, `${m} ${p} with no booking deps must be 503, not ${o.code}`); assert.equal(o.body.code, 'booking-off');
    }
    assert.equal(off.bookings, null);
    // H5: the per-site choice reaches the booking service
    await call(svc, 'POST', 'prefs', { keepSignedIn: ['https://parkrdu.com'] });
    assert.deepEqual(svc.prefs.load().keepSignedIn, ['https://parkrdu.com']);
    await svc.bookings.shutdown(); await svc2.bookings.shutdown();
  } finally { for (const x of sups) await x.shutdown().catch(() => {}); await site.close(); }
});

test('keepSignedIn: her browser is opened with the site\'s kept data store only for a site he turned it on for, never the practice site', async () => {
  const site = await startPracticeServer(), dir = tmp(), asked = [];
  const browser = async (o) => { asked.push(o); return { call: async (op) => (op === 'open' ? { ok: false, code: 'stop-here' } : { ok: true, result: {} }), close: async () => {} }; };
  const svc = createBookingService({ dir, site: async () => site, browser, decide, keepSignedIn: (origin) => origin === 'https://parkrdu.com', pressWaitMs: 150 });
  try {
    await svc.start({ errandId: 'errand-qqqq0001', site: 'parkrdu', in: TRIP.in, out: TRIP.out });
    await svc.start({ errandId: 'errand-qqqq0002', in: TRIP.in, out: TRIP.out });
    assert.deepEqual(asked.map((o) => [o.site, o.origin, o.keepSignedIn]), [['parkrdu', 'https://parkrdu.com', true], ['practice', new URL(site.base).origin, false]]);
    assert.equal(svc.get('booking-errand-qqqq0001-parkrdu').site, 'parkrdu'); assert.equal(svc.get('booking-errand-qqqq0001-parkrdu').code, 'open-stop-here', 'no network is used here: the open is stopped');
  } finally { await svc.shutdown(); await site.close(); }
});

/* ── session 6B (E1, E2): one booking per errand AND site ─────────────────────────────────────────────────────────── */
/** A stand-in for ParkRDU's browser: it opens, shows one page with a Find link and a Reserve button, and records every call. It presses nothing. */
function parkrduBrowser(calls) {
  const PAGE = 'https://parkrdu.com/RaleighDurhamBooking/';
  return async ({ site: siteId, origin }) => {
    const call = async (op, args = {}) => {
      calls.push({ site: siteId, origin, op, args });
      if (op === 'open') return { ok: true, result: { url: args.url ?? PAGE } };
      if (op === 'observe') return { ok: true, result: { url: PAGE, origin: 'https://parkrdu.com', observationId: 'ob-1', elements: [{ ref: 'e1', role: 'link', name: 'Find parking', enabled: true }] } };
      if (op === 'extract') return { ok: true, result: { text: 'ParkRDU booking' } };
      return { ok: true, result: {} };
    };
    return { call, close: async () => {} };
  };
}

test('E1: a reserved practice booking, then start on the same errand with ParkRDU, is a booking of its own: id ending -parkrdu, from the site\'s first page, the practice booking untouched', async () => {
  const r = await rig(), calls = [];
  try {
    const { first, terms } = await toTerms(r, 'errand-eeee0001');
    const done = (await r.svc.yes({ id: first.id, digest: terms.digest })).booking;
    assert.equal(done.state, 'reserved'); assert.equal(done.id, 'booking-errand-eeee0001-practice'); const before = JSON.stringify(r.svc.get(done.id));
    const park = createBookingService({ dir: r.dir, site: async () => r.site, browser: parkrduBrowser(calls), decide, pressWaitMs: 150 });
    try {
      const p = await park.start({ errandId: 'errand-eeee0001', ...TRIP, site: 'parkrdu' });
      assert.equal(p.ok, true); assert.equal(p.already, undefined, 'a different site is not "already"'); assert.equal(p.booking.id, 'booking-errand-eeee0001-parkrdu'); assert.match(p.booking.id, /-parkrdu$/);
      assert.equal(p.booking.site, 'parkrdu'); assert.equal(p.booking.errandId, 'errand-eeee0001'); assert.notEqual(p.booking.state, 'reserved', 'the practice reservation is not ParkRDU\'s'); assert.equal(p.booking.confirmation, undefined); assert.equal(p.booking.finalPressAt, undefined);
      assert.equal(p.booking.attempts, 1, 'a first attempt, not a continuation of the practice booking'); assert.deepEqual(p.booking.presses, [], 'nothing pressed on ParkRDU');
      const opens = calls.filter((c) => c.op === 'open'); assert.equal(opens.length, 1); assert.equal(opens[0].args.url, 'https://parkrdu.com/RaleighDurhamBooking/', 'it began at the site\'s first page, not where the practice booking ended');
      assert.equal(posts(r.site).length, 1, 'the practice site was pressed once (before) and not again');
      assert.equal(JSON.stringify(r.svc.get(done.id)), before, 'the practice booking is exactly as it was');
      assert.deepEqual(park.list().map((b) => [b.id, b.site]).sort(), [['booking-errand-eeee0001-parkrdu', 'parkrdu'], ['booking-errand-eeee0001-practice', 'practice']], 'two bookings, one per site');
      const store = createBookingStore({ dir: r.dir });
      assert.equal(store.forErrand('errand-eeee0001', 'practice').id, 'booking-errand-eeee0001-practice'); assert.equal(store.forErrand('errand-eeee0001', 'parkrdu').id, 'booking-errand-eeee0001-parkrdu'); assert.equal(store.forErrand('errand-eeee0001', 'nowhere'), null); assert.equal(store.forErrand('errand-other', 'practice'), null);
      // the same trip on ParkRDU again is the same booking, not a third
      const again = await park.start({ errandId: 'errand-eeee0001', ...TRIP, site: 'parkrdu' });
      assert.equal(again.booking.id, 'booking-errand-eeee0001-parkrdu'); assert.equal(park.list().length, 2, 'the same trip stays one booking per site');
      // and the practice site still says "already" for its own
      const pr = await r.svc.start({ errandId: 'errand-eeee0001', ...TRIP }); assert.equal(pr.already, true); assert.equal(pr.booking.id, done.id); assert.equal(posts(r.site).length, 1);
    } finally { await park.shutdown(); }
  } finally { await r.close(); }
});

test('E1/E2: a booking stored under the old id `booking-<errand>` with no site is the practice site\'s: listed as practice, found by forErrand, and a start on it comes back already, pressing nothing', async () => {
  const r = await rig({ dir: tmp() });
  try {
    const OLD = { id: 'booking-errand-oooo0009', errandId: 'errand-oooo0009', scenario: 'book', goal: '', values: { in: TRIP.in, out: TRIP.out }, personal: { plate: 'DEMO-123' }, trail: [], presses: [{ final: true }], state: 'reserved', terms: TERMS_STORED(), digest: 'd', control: { role: 'button', name: 'Reserve' }, fills: [],
      confirmation: 'PRACTICE-4471', confirmedBy: 'page', pressedAt: 5, finalPressAt: 5, attempts: 1, createdAt: 1, updatedAt: 9 };
    assert.equal('site' in OLD, false, 'made before session 6: no site field');
    writeFileSync(join(r.dir, 'bookings.json'), JSON.stringify({ bookings: { [OLD.id]: OLD } }));
    const store = createBookingStore({ dir: r.dir });
    assert.equal(store.list()[0].site, 'practice'); assert.equal(store.list()[0].siteName, 'the practice site'); assert.equal(store.get(OLD.id).site, 'practice');
    assert.equal(store.forErrand('errand-oooo0009', 'practice').id, 'booking-errand-oooo0009', 'found under the id it was made with'); assert.equal(store.forErrand('errand-oooo0009', 'parkrdu'), null, 'it is not ParkRDU\'s');
    assert.notEqual(bookingIdFor('errand-oooo0009', 'practice'), OLD.id, 'today\'s id for it differs');
    assert.deepEqual(r.svc.list().map((b) => [b.id, b.site]), [[OLD.id, 'practice']]);
    const s = await r.svc.start({ errandId: 'errand-oooo0009', ...TRIP });
    assert.equal(s.ok, true); assert.equal(s.already, true, 'already reserved'); assert.equal(s.booking.id, OLD.id, 'the same record, no second booking under the new id'); assert.equal(s.booking.state, 'reserved'); assert.equal(s.booking.confirmation, 'PRACTICE-4471');
    assert.equal(posts(r.site).length, 0, 'nothing was pressed'); assert.equal(r.log.filter((c) => c.op === 'open').length, 0, 'and no browser was even opened');
    assert.equal(r.svc.list().length, 1);
  } finally { await r.close(); }
});
function TERMS_STORED() { return { lot: 'Central · covered', in: 'Sat, Dec 12, 2026 · 6:00 am', out: 'Mon, Dec 14, 2026 · 9:30 pm', vehicle: 'DEMO-123', price: '$36.00', fees: '$4.50', total: '$40.50', cancelling: 'Free until Fri, Dec 11, 2026 · 6:00 am' }; }

test('E2: start answers already for a booking that is uncertain or has a final press, and for none that is merely asking or stopped', async () => {
  const dir = tmp(), store = createBookingStore({ dir, now: () => 1000 });
  const mkb = (n, over) => ({ id: bookingIdFor(`errand-ssss000${n}`, 'practice'), errandId: `errand-ssss000${n}`, site: 'practice', siteName: 'the practice site', scenario: 'book', values: { in: TRIP.in, out: TRIP.out }, personal: {}, trail: [], presses: [], terms: TERMS_STORED(), digest: 'd', control: null, fills: [], attempts: 1, createdAt: 1, ...over });
  store.put(mkb(1, { state: 'uncertain', finalPressAt: 5, pressedAt: 5 })); store.put(mkb(2, { state: 'failed', finalPressAt: 5, pressedAt: 5, code: 'x' })); store.put(mkb(3, { state: 'reserved', confirmation: 'PRACTICE-1' }));
  const r = await rig({ dir });
  try {
    for (const n of [1, 2, 3]) { const a = await r.svc.start({ errandId: `errand-ssss000${n}`, ...TRIP }); assert.equal(a.already, true, `booking ${n}: ${a.booking.state}`); assert.equal(a.booking.id, bookingIdFor(`errand-ssss000${n}`, 'practice')); }
    assert.equal(posts(r.site).length, 0, 'nothing pressed by any of them'); assert.equal(r.log.length, 0, 'no browser call at all');
  } finally { await r.close(); }
});

/* ── v6.8.8.10 session 4 (Gate A1): a sign-in stop reopens her window when his Keep me signed in changed ──────────── */
/** ParkRDU's sign-in page as a stand-in browser: one password field, so the driver stops at a sign-in. Records every call per window. */
function signInBrowser(windows) {
  const PAGE = 'https://parkrdu.com/RaleighDurhamBooking/login';
  return async ({ site: siteId, origin, keepSignedIn }) => {
    const mine = { site: siteId, origin, keepSignedIn, calls: [], closed: false }; windows.push(mine);
    const call = async (op, args = {}) => {
      mine.calls.push({ op, args });
      if (op === 'open') return { ok: true, result: { url: args.url ?? PAGE } };
      if (op === 'observe') return { ok: true, result: { url: PAGE, origin: 'https://parkrdu.com', observationId: 'ob-1', elements: [{ ref: 'e1', role: 'textbox', name: 'Password', inputType: 'password', enabled: true }] } };
      if (op === 'extract') return { ok: true, result: { text: 'Sign in' } };
      return { ok: true, result: {} };
    };
    return { call, close: async () => { mine.closed = true; } };
  };
}
test('A1: a ParkRDU sign-in stop: show reopens her window on the same page when his Keep me signed in changed, and not when it did not', async () => {
  const site = await startPracticeServer(), windows = []; let kept = false;
  const svc = createBookingService({ dir: tmp(), site: async () => site, browser: signInBrowser(windows), decide, keepSignedIn: (o) => (o === 'https://parkrdu.com' ? kept : false), pressWaitMs: 150 });
  try {
    const s = await svc.start({ errandId: 'errand-kkkk0001', site: 'parkrdu', in: TRIP.in, out: TRIP.out });
    const id = 'booking-errand-kkkk0001-parkrdu';
    assert.equal(s.booking.id, id); assert.equal(s.booking.state, 'sign-in', JSON.stringify(s.booking));
    assert.equal(windows.length, 1); assert.equal(windows[0].keepSignedIn, false, 'opened before he could flip it: the forgotten store');
    // no change: show only brings the window forward
    const shown0 = windows[0].calls.filter((c) => c.op === 'show').length;
    assert.equal((await svc.show({ id })).ok, true);
    assert.equal(windows.length, 1, 'no change, no second window'); assert.equal(windows[0].closed, false);
    assert.equal(windows[0].calls.filter((c) => c.op === 'show').length, shown0 + 1);
    // he flips the switch: show opens the window again with the kept store, on the same page, then shows
    kept = true;
    assert.equal((await svc.show({ id })).ok, true);
    assert.equal(windows.length, 2, 'the browser factory was called a second time'); assert.equal(windows[1].keepSignedIn, true); assert.equal(windows[1].origin, 'https://parkrdu.com');
    assert.equal(windows[0].closed, true, 'the first window was released');
    const ops = windows[1].calls.map((c) => c.op), oi = ops.indexOf('open'), si = ops.indexOf('show');
    assert.ok(oi >= 0 && si > oi, `open then show: ${ops.join(',')}`);
    assert.equal(windows[1].calls[oi].args.url, svc.get(id).page, 'opened on the booking\'s own page');
    assert.equal(new URL(windows[1].calls[oi].args.url).origin, 'https://parkrdu.com');
    // shown again with the same choice: no third window
    assert.equal((await svc.show({ id })).ok, true); assert.equal(windows.length, 2);
  } finally { await svc.shutdown(); await site.close(); }
});

/** ParkRDU's details page as a stand-in: a plate field (it keeps what is typed) and a plain "Continue to payment" button, no form. */
function detailsBrowser(acts) {
  const PAGE = 'https://parkrdu.com/RaleighDurhamBooking/details';
  let plate = '';
  return async () => {
    const call = async (op, args = {}) => {
      if (op === 'open') return { ok: true, result: { url: args.url ?? PAGE } };
      if (op === 'observe') return { ok: true, result: { url: PAGE, origin: 'https://parkrdu.com', observationId: 'ob-1', elements: [
        { ref: 'e1', tag: 'input', role: 'textbox', name: 'Licence plate', inputType: 'text', value: plate, enabled: true },
        { ref: 'e2', tag: 'button', role: 'button', name: 'Continue to payment', enabled: true, submit: false, form: null }] } };
      if (op === 'extract') return { ok: true, result: { text: 'Your details' } };
      if (op === 'act') { acts.push(args); if (args.kind === 'type') plate = args.value; }
      return { ok: true, result: {} };
    };
    return { call, close: async () => {} };
  };
}

/** Apple's picker as a stand-in for that page: the plate while the field is empty, then the button. The page reader is `decide`. */
const detailsPicker = async (prompt, i, schema) => (schema.name !== 'BookingStep' ? decide(prompt, i, schema) : { values: /"Licence plate" \(textbox\)/.test(prompt)
  ? { action: 'fill', control: 'Licence plate', value: 'plate', purpose: 'details' } : { action: 'press', control: 'Continue to payment', value: 'none', purpose: 'continue' } });

test('v6.9 s5: a details page whose only button is payment: she shows his plate and asks, types it on his yes, then stops at payment with nothing pressed', async () => {
  const acts = [];
  const svc = createBookingService({ dir: tmp(), site: async () => null, browser: detailsBrowser(acts), decide: detailsPicker, pressWaitMs: 150 });
  try {
    const s = await svc.start({ errandId: 'errand-pppp0001', site: 'parkrdu', ...TRIP });
    assert.equal(s.booking.state, 'step', JSON.stringify(s.booking));
    assert.deepEqual(s.booking.fills.map((f) => [f.key, f.value]), [['plate', 'DEMO-123']]); assert.equal(s.booking.control, null);
    assert.equal(acts.length, 0, 'nothing typed before his yes');
    const y = await svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.booking.state, 'payment', JSON.stringify(y.booking));
    assert.deepEqual(acts.map((a) => [a.kind, a.ref, a.value]), [['type', 'e1', 'DEMO-123']], 'the plate is typed, nothing is pressed');
  } finally { await svc.shutdown(); }
});

/* ── v6.9 s5: `still`, asked by the launcher's own caller, and the route a phone's yes takes ── */
/** `still` true until its k-th asking: 1 as the yes begins, 2 before anything is typed, 3 just before the press. */
const until = (k) => { let n = 0; return () => ++n < k; };
const acts = (r) => r.log.filter((c) => c.op === 'act').length;
test('v6.9 s5 still: false as the yes begins, before typing or just before the press stops it there, and the step waits as it was', async () => {
  const r = await rig();
  try {
    const b = (await begin(r, 'errand-stil0001')).booking, at = acts(r);
    for (const [k, typed, what] of [[1, 0, 'at the start'], [2, 0, 'before typing'], [3, 1, 'just before the press']]) {
      const before = acts(r), y = await r.svc.yes({ id: b.id, digest: b.digest }, { still: until(k) });
      assert.deepEqual([y.ok, y.code, y.booking.state, y.booking.digest], [false, 409, 'step', b.digest], what);
      assert.equal(acts(r) - before, typed, `${what}: acts on the page`);
      assert.equal(r.log.slice(at).filter((c) => c.op === 'act' && c.name === 'Continue').length, 0, what);
    }
    const t = (await r.svc.yes({ id: b.id, digest: b.digest })).booking;
    assert.equal(t.state, 'asking', 'the same yes still counts afterwards');
    for (const k of [1, 2]) {   // nothing to type there: as it begins, and just before the press
      const before = acts(r), y = await r.svc.yes({ id: t.id, digest: t.digest }, { still: until(k) });
      assert.deepEqual([y.ok, y.booking.state, y.booking.digest, y.booking.pressedAt], [false, 'asking', t.digest, undefined], `Reserve, asking ${k}`);
      assert.equal(acts(r), before, 'nothing pressed');
    }
    assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('v6.9 s5 booking/yes: the route cannot pass `still`', async () => {
  const r = await rig();
  const svc = createStandingService({ prefsDir: r.dir, platform: 'linux', now: () => 1_700_000_000_000, guardRequest: () => ({ ok: true }), readBoundedJson: async (req) => ({ body: req.body }), booking: { site: async () => r.site, browser: async () => { throw new Error('not used'); }, decide, pressWaitMs: 150 } });
  try {
    const got = [], real = svc.bookings.yes;
    svc.bookings.yes = (...args) => { got.push(args); return real(...args); };
    await svc.handle(new URL('http://x/tai/standing/booking/yes'), { method: 'POST', headers: {}, body: { id: 'booking-none', digest: 'x', still: false } }, () => {});
    assert.deepEqual(got.map((a) => a.length), [1], 'the body is the only argument: there is no second one for `still`');
  } finally { await svc.bookings.shutdown(); await r.close(); }
});

test('v6.9 s5 booking/phone: not here without a handler; with one it gets the booking and the phone', async () => {
  const dir = tmp(), asked = [];
  const svc = createStandingService({ prefsDir: dir, platform: 'linux', now: () => 1_700_000_000_000, guardRequest: () => ({ ok: true }), readBoundedJson: async (req) => ({ body: req.body }), booking: { site: async () => null, browser: async () => { throw new Error('not used'); }, decide } });
  const call = async (method) => { let out; await svc.handle(new URL('http://x/tai/standing/booking/phone'), { method, headers: {}, body: { id: 'booking-made-up', device: 'dev-made-up' } }, (code, b) => { out = { code, body: b }; }); return out; };
  try {
    assert.deepEqual(await call('POST'), { code: 200, body: { ok: false, why: 'not-here' } });
    svc.bookingsOnPhone((id, device) => { asked.push([id, device]); return { ok: true, requestId: 'booking-made-up-ask' }; });
    assert.deepEqual(await call('POST'), { code: 200, body: { ok: true, requestId: 'booking-made-up-ask' } });
    assert.deepEqual(asked, [['booking-made-up', 'dev-made-up']]);
    assert.equal((await call('GET')).code, 404, 'POST only');
  } finally { await svc.bookings.shutdown(); }
});

/* ── v6.9 s5, after the security review: a browser made of paper, for what the practice site cannot do ── */
const soon = { role: 'button', submit: true, form: { method: 'post', sensitive: false, onlyTextInputs: false } };
const TERMS_TEXT = 'Lot: Central\nTotal: $40';
/** `pages`: name → { text, elements, to } (`to`: where a press leads). `act(args, element)` may answer a press itself; a typed value stays in its field.
 *  `pick(prompt)` is Apple's choice on a page: { action, control, value, purpose }. */
function paperSite({ pages, pick, act = () => null, dir = tmp(), slowReadMs = 0 }) {
  let clock = 1_000_000;   // a look is good for ten seconds by this clock, which only a slow reading moves
  const acts = [], typed = {}; let at = Object.keys(pages)[0], rev = 0, seen = [];
  const call = async (op, args = {}) => {
    const p = pages[at];
    if (op === 'observe') { seen = p.elements.map((e, i) => ({ ref: `e${i}`, enabled: true, tag: e.role === 'button' ? 'button' : 'input', value: typed[e.name], ...e }));
      return { ok: true, result: { url: `https://parkrdu.com/${at}`, observationId: `o${rev}`, domRevision: rev, textHash: String(rev), elements: seen, ...(slowReadMs ? { expiresAt: clock + 10_000 } : {}) } }; }
    if (op === 'extract') return { ok: true, result: { text: p.text ?? '' } };
    if (op === 'act') {
      const e = seen.find((x) => x.ref === args.ref), said = await act(args, e); if (said) return said;
      acts.push([args.kind, e.name]);
      if (args.kind === 'type') typed[e.name] = args.value; else { rev++; if (p.to) at = p.to; }
    }
    return { ok: true, result: {} };
  };
  const reader = async (prompt, i, schema) => { if (schema.name === 'BookingStep') return { values: pick(prompt) }; clock += slowReadMs; return decide(prompt, i, schema); };
  const svc = createBookingService({ dir, site: async () => null, browser: async () => ({ call, close: async () => {} }), decide: reader, pressWaitMs: 100, ...(slowReadMs ? { now: () => clock } : {}) });
  return { svc, acts, presses: () => acts.filter((a) => a[0] === 'press').length, start: async () => (await svc.start({ errandId: 'errand-made0001', site: 'parkrdu', ...TRIP })).booking };
}
const press = (control, purpose = 'reserve') => () => ({ action: 'press', control, value: 'none', purpose });
const yesTo = async (p, b) => p.svc.yes({ id: b.id, digest: b.digest });
const reserve = (more = {}) => ({ text: TERMS_TEXT, elements: [{ ...soon, name: 'Reserve' }], ...more });

test('v6.9 s5 one yes is for one asking: the same step asked again is not answered by a second yes sent with the first', async () => {
  const p = paperSite({ pages: { find: { text: 'Find parking', elements: [{ ...soon, name: 'Search' }] } }, pick: press('Search') });
  try {
    const b = await p.start();
    const both = await Promise.all([yesTo(p, b), yesTo(p, b)]);
    assert.deepEqual(both.map((x) => x.ok), [true, false]); assert.equal(both[1].code, 409);
    assert.equal(p.presses(), 1);
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 same-page: after a final press the same button on the same page is uncertain and never asked about again', async () => {
  const p = paperSite({ pages: { terms: reserve() }, pick: press('Reserve') });
  try {
    const b = await p.start(); assert.equal(b.state, 'asking', JSON.stringify(b));
    const y = (await yesTo(p, b)).booking;
    assert.deepEqual([y.state, y.code, !!y.finalPressAt], ['uncertain', 'same-page', true], JSON.stringify(y));
    assert.equal((await yesTo(p, y)).code, 409); assert.equal(p.presses(), 1);
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 a press refused before the page was touched is not kept as pressed; payment-is-his is his; any other leaves the button unsure', async () => {
  const run = async (code, name = 'Reserve') => {
    const soft = name !== 'Reserve';
    const p = paperSite({ pages: { terms: soft ? { text: 'Choose', elements: [{ role: 'button', name, submit: false }, { role: 'textbox', name: 'Licence plate', inputType: 'text' }] } : reserve() },
      pick: soft ? (prompt) => (/goes in "/.test(prompt) ? { action: 'press', control: name, value: 'none', purpose: 'continue' } : { action: 'fill', control: 'Licence plate', value: 'plate', purpose: 'details' }) : press(name),
      act: (args) => (args.kind === 'press' ? { ok: false, code } : null) });
    try { const b = await p.start(); return (await yesTo(p, b)).booking; } finally { await p.svc.shutdown(); }
  };
  const refused = await run('stale-observation');
  assert.deepEqual([refused.state, refused.code, refused.presses.length, refused.finalPressAt, refused.pressedAt, refused.unsure], ['failed', 'press-stale-observation', 0, undefined, undefined, null], JSON.stringify(refused));
  const pay = await run('payment-is-his');
  assert.deepEqual([pay.state, pay.presses.length, pay.finalPressAt], ['payment', 0, undefined], JSON.stringify(pay));
  const lost = await run('lost', 'Next');
  assert.deepEqual([lost.state, lost.code, lost.unsure], ['failed', 'press-lost', 'Next'], JSON.stringify(lost));
});

test('v6.9 s5 a browser that throws: after a commit press it stays uncertain, before any press it is failed and broke', async () => {
  let pressed = false, broken = false;
  const after = paperSite({ pages: { terms: reserve() }, pick: press('Reserve'), act: () => { pressed = true; throw new Error('made-up'); } });
  const before = paperSite({ pages: { terms: { get text() { if (broken) throw new Error('made-up'); return TERMS_TEXT; }, elements: reserve().elements } }, pick: press('Reserve') });
  try {
    const a = (await yesTo(after, await after.start())).booking;
    assert.deepEqual([pressed, a.state, !!a.finalPressAt], [true, 'uncertain', true], JSON.stringify(a));
    const b = await before.start(); broken = true;
    const x = (await yesTo(before, b)).booking;
    assert.deepEqual([x.state, x.code, x.unsure, before.presses()], ['failed', 'broke', null, 0], JSON.stringify(x));
  } finally { await after.svc.shutdown(); await before.svc.shutdown(); }
});

test('v6.9 s5 stop counts at once: a yes ahead of it presses nothing; after a final press the run ends uncertain and stopped', async () => {
  const first = paperSite({ pages: { terms: reserve() }, pick: press('Reserve') });
  let stopping = null, id = null;
  const later = paperSite({ pages: { terms: reserve({ to: 'more' }), more: { text: 'One more', elements: [{ ...soon, name: 'Confirm' }] } }, pick: (prompt) => press(/"Confirm"/.test(prompt) ? 'Confirm' : 'Reserve')(),
    act: () => { stopping = later.svc.stop({ id }); return null; } });
  try {
    const a = await first.start();
    const [y, s] = await Promise.all([yesTo(first, a), first.svc.stop({ id: a.id })]);
    assert.deepEqual([y.ok, s.booking.state, first.presses()], [false, 'stopped', 0]);
    const b = await later.start(); id = b.id;
    const z = (await yesTo(later, b)).booking;
    assert.deepEqual([z.state, z.code, later.presses()], ['uncertain', 'stopped', 1], JSON.stringify(z));
    assert.equal((await stopping).booking.state, 'uncertain');
  } finally { await first.svc.shutdown(); await later.svc.shutdown(); }
});

test('v6.9 s5 details typed on his yes and still in their field are not asked about again', async () => {
  const p = paperSite({ pages: { details: { text: 'Your details', elements: [{ role: 'textbox', name: 'Licence plate', inputType: 'text' }, { role: 'button', name: 'Continue to payment', submit: false }] } },
    pick: (prompt) => (/goes in "|is in "/.test(prompt) ? { action: 'press', control: 'Continue to payment', value: 'none', purpose: 'continue' } : { action: 'fill', control: 'Licence plate', value: 'plate', purpose: 'details' }) });
  try {
    const b = await p.start(); assert.equal(b.state, 'step', JSON.stringify(b));
    const y = (await yesTo(p, b)).booking;
    assert.equal(y.state, 'payment', JSON.stringify(y));
    assert.deepEqual(p.acts, [['type', 'Licence plate']]);
  } finally { await p.svc.shutdown(); }
});

/* ── v6.9 s5, after the second review ── */
test('v6.9 s5 the button that reserves is asked about whatever it is called, and its press keeps the terms and what it was', async () => {
  const p = paperSite({ pages: { terms: { text: TERMS_TEXT, elements: [{ role: 'button', name: 'Finish', submit: false, context: 'Central' }], to: 'done' }, done: { text: 'Confirmation ABC1', elements: [] } }, pick: press('Finish') });
  try {
    const b = await p.start(); assert.equal(b.state, 'asking', JSON.stringify(b)); assert.equal(p.presses(), 0);
    const y = (await yesTo(p, b)).booking, kept = y.presses[0];
    assert.equal(y.state, 'reserved', JSON.stringify(y));
    assert.deepEqual([kept.reserves, kept.context, kept.terms.total], [true, 'Central', '$40']);
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 same-page: a reserving button back with the same terms is uncertain at any address; “Continue” only at its own; a new total is asked again', async () => {
  const run = async (name, second, sameAddress = false) => {
    const step = (text, to) => ({ text, elements: [{ ...soon, name }], ...(to ? { to } : {}) });
    const first = second.first ?? TERMS_TEXT;
    const p = paperSite({ pages: sameAddress ? { a: step(first) } : { a: step(first, 'b'), b: step(second.text ?? first) }, pick: press(name, name === 'Reserve' ? 'reserve' : 'continue') });
    try { const y = (await yesTo(p, await p.start())).booking; return [y.state, y.code ?? null, p.presses()]; } finally { await p.svc.shutdown(); }
  };
  assert.deepEqual(await run('Reserve', {}), ['uncertain', 'same-page', 1]);
  assert.deepEqual(await run('Reserve', { first: 'Lot: Central' }), ['uncertain', 'same-page', 1], 'no total on the page');
  assert.deepEqual(await run('Reserve', { text: 'Lot: Central\nTotal: $44' }), ['asking', null, 1], 'a new total');
  assert.deepEqual(await run('Continue', {}), ['asking', null, 1], 'another page may have its own Continue');
  assert.deepEqual(await run('Continue', {}, true), ['uncertain', 'same-page', 1]);
});

test('v6.9 s5 his details typed and an ordinary button pressed, and the same step is back: stuck, not pressed again', async () => {
  const p = paperSite({ pages: { details: { text: 'Your details', elements: [{ role: 'textbox', name: 'Licence plate', inputType: 'text' }, { role: 'button', name: 'Next', submit: false }] } },
    pick: (prompt) => (/goes in "|is in "/.test(prompt) ? { action: 'press', control: 'Next', value: 'none', purpose: 'continue' } : { action: 'fill', control: 'Licence plate', value: 'plate', purpose: 'details' }) });
  try {
    const y = (await yesTo(p, await p.start())).booking;
    assert.deepEqual([y.state, y.code, p.presses()], ['failed', 'stuck-on-page', 1], JSON.stringify(y));
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 a button whose name was cut off stops her with nothing pressed, and she can be told to go on', async () => {
  const p = paperSite({ pages: { lots: { text: 'Choose a lot', elements: [{ role: 'button', submit: false, name: 'Central covered parking, a short walk from the made-up terminal, $12.00 per day, select'.slice(0, 80) }] } },
    pick: (prompt) => ({ action: 'press', control: /"(Central[^"]*)"/.exec(prompt)[1], value: 'none', purpose: 'continue' }) });
  try {
    const b = await p.start();
    assert.deepEqual([b.state, b.code, p.presses()], ['failed', 'name-cut', 0], JSON.stringify(b));
    assert.equal((await p.svc.goOn({ id: b.id })).ok, true); assert.equal(p.presses(), 0);
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 after an unsure press, go on asks him before that button is pressed again', async () => {
  let tries = 0;
  const p = paperSite({ pages: { a: { text: 'Choose', elements: [{ role: 'button', name: 'Next', submit: false }] } }, pick: press('Next', 'continue'),
    act: (args) => (args.kind === 'press' && ++tries ? { ok: false, code: 'lost' } : null) });
  try {
    const b = await p.start(); assert.deepEqual([b.state, b.unsure], ['failed', 'Next'], JSON.stringify(b));
    const y = (await p.svc.goOn({ id: b.id })).booking;
    assert.deepEqual([y.state, y.control?.name, tries], ['step', 'Next', 1], JSON.stringify(y));
  } finally { await p.svc.shutdown(); }
});

test('v6.9 s5 terms gone from the page just before the press give changed; a slow terms reading still presses', async () => {
  let armed = false, reads = 0;
  const moving = paperSite({ pages: { terms: { get text() { return armed && ++reads > 1 ? 'Lot: Central\nTotal: $55' : TERMS_TEXT; }, elements: reserve().elements } }, pick: press('Reserve') });
  const slow = paperSite({ pages: { terms: reserve({ to: 'done' }), done: { text: 'Confirmation ABC1', elements: [] } }, pick: press('Reserve'), slowReadMs: 11_000 });
  try {
    const b = await moving.start(); armed = true;
    const y = (await yesTo(moving, b)).booking;
    assert.deepEqual([y.state, y.terms.total, moving.presses()], ['changed', '$55', 0], JSON.stringify(y));
    const s = (await yesTo(slow, await slow.start())).booking;
    assert.deepEqual([s.state, slow.presses()], ['reserved', 1], JSON.stringify(s));
  } finally { await moving.svc.shutdown(); await slow.svc.shutdown(); }
});

test('v6.9 s5 something failing after the booking was saved as reserved leaves it reserved', async () => {
  const dir = tmp(), p = paperSite({ dir, pages: { terms: reserve({ to: 'done' }), done: { text: 'Confirmation ABC1', elements: [] } }, pick: press('Reserve') });
  try {
    const b = await p.start(); mkdirSync(join(dir, 'site-playbooks.json'));   // the lesson of this run cannot be written
    const y = (await yesTo(p, b)).booking;
    assert.deepEqual([y.state, y.confirmation, p.svc.get(b.id).state], ['reserved', 'ABC1', 'reserved'], JSON.stringify(y));
  } finally { await p.svc.shutdown(); }
});
