// v6.8.8.6 session 5B (Gate G3/G4): an errand's booking on the practice site, through the real booking service, the real
// practice site (loopback) and LocAI Browser's Linux twin. Digest-bound yes, one press, uncertain until a later read, one id per
// errand, the store file, and the standing routes. Made-up trip, plate and lots only. No Mac, no model, no network beyond 127.0.0.1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createBookingService, createBookingStore, termsDigest, changedTerms, bookingIdFor, BOOKING_STATES, PRESS_WAIT_MS } from './booking.mjs';
import { createStandingService } from './service.mjs';
import { createNativeSupervisor } from '../tai-native/supervisor.mjs';
import { startPracticeServer } from '../tai-native/practice-site.mjs';

const ROOT = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
const TRIP = { in: '2026-12-12', out: '2026-12-14', plate: 'DEMO-123' };
const tmp = () => mkdtempSync(join(tmpdir(), 'locai-booking-'));
const posts = (site) => site.hits.filter((h) => h.startsWith('POST'));

/** The practice site, a twin browser per booking, and the service. `intercept(op, args, seen)` may answer a call itself. */
async function rig({ slowMs = 1500, intercept = null, dir = tmp(), pressWaitMs = 150, siteOverride = null } = {}) {
  const site = siteOverride ?? await startPracticeServer({ slowMs });
  const sups = [], log = [];
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} });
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
  const mk = () => createBookingService({ dir, site: async () => site, browser, pressWaitMs });
  const svc = mk();
  return { site, svc, dir, log, mk, sups, close: async () => { await svc.shutdown(); for (const s of sups) await s.shutdown().catch(() => {}); if (!siteOverride) await site.close(); } };
}
const begin = (r, errandId, scenario = 'book', o = {}) => r.svc.start({ errandId, ...TRIP, scenario, ...o });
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
});

test('changedTerms names the terms that differ; bookingIdFor is one id per errand and strips odd characters', () => {
  assert.deepEqual(changedTerms(TERMS, { ...TERMS, fees: '$7.00', total: '$43.00' }), ['fees', 'total']);
  assert.deepEqual(changedTerms(TERMS, TERMS), []);
  assert.deepEqual(changedTerms(null, { lot: 'x' }), ['lot']);
  assert.equal(bookingIdFor('errand-aaaa0001'), 'booking-errand-aaaa0001'); assert.equal(bookingIdFor('errand-aaaa0001'), bookingIdFor('errand-aaaa0001'));
  assert.equal(bookingIdFor('a/b c..d'), 'booking-abcd');
  assert.ok(bookingIdFor('x'.repeat(300)).length <= 'booking-'.length + 60);
  assert.deepEqual([...BOOKING_STATES], ['asking', 'changed', 'payment', 'uncertain', 'reserved', 'not-reserved', 'stopped', 'failed']);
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

/* ── the four moments ─────────────────────────────────────────────────────────────────────────────────────────── */
test('book: start reaches the terms page and asks; yes presses once, reads the confirmation from the page, and a second yes presses nothing', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-aaaa0001');
    assert.equal(s.ok, true); assert.equal(s.booking.state, 'asking', JSON.stringify(s.booking));
    assert.equal(s.booking.id, 'booking-errand-aaaa0001');
    assert.deepEqual(s.booking.terms, TERMS, 'the exact terms are read from the page');
    assert.deepEqual(s.booking.control, { role: 'button', name: 'Reserve' });
    assert.equal(s.booking.digest, termsDigest(s.booking.terms, s.booking.control, s.booking.page));
    assert.equal(posts(r.site).length, 0, 'asking presses nothing');
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve').length, 0, 'start never pressed Reserve');
    assert.equal(s.booking.pressedAt, undefined);
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.ok, true); assert.equal(y.booking.state, 'reserved', JSON.stringify(y.booking)); assert.equal(y.booking.confirmation, 'PRACTICE-4471'); assert.equal(y.booking.confirmedBy, 'page');
    assert.ok(Number.isFinite(y.booking.pressedAt), 'the press time is kept'); assert.equal(y.booking.approvedDigest, s.booking.digest);
    assert.equal(posts(r.site).length, 1, 'one POST to the site');
    assert.equal(r.site.state.bookings.length, 1);
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve').length, 1, 'Reserve pressed once');
    const again = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(again.booking.state, 'reserved'); assert.equal(posts(r.site).length, 1, 'yes again never presses again');
    const again2 = await begin(r, 'errand-aaaa0001');
    assert.equal(again2.booking.state, 'reserved', 'start on a pressed booking returns it, never restarts'); assert.equal(posts(r.site).length, 1);
    assert.equal(r.svc.get(s.booking.id).confirmation, 'PRACTICE-4471');
    assert.equal(statSync(join(r.dir, 'bookings.json')).mode & 0o777, 0o600);
  } finally { await r.close(); }
});

test('book: the press is written to the store BEFORE it happens (a crash after the press cannot press twice)', async () => {
  let atPress = null;
  const r = await rig({ intercept: (op, args, seen) => {
    if (op === 'act' && seen.find((e) => e.ref === args.ref)?.name === 'Reserve') atPress = fileOf(r.dir)['booking-errand-aaaa0002'];
    return null;
  } });
  try {
    const s = await begin(r, 'errand-aaaa0002');
    await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.ok(atPress, 'the Reserve press was reached');
    assert.ok(Number.isFinite(atPress.pressedAt) && atPress.state === 'uncertain', `at the moment of the press the file must already say pressed and uncertain; it said ${JSON.stringify({ pressedAt: atPress?.pressedAt, state: atPress?.state })}`);
    // a launcher that restarts after the press sees a pressed booking and presses nothing
    const svc2 = r.mk();
    const again = await svc2.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(posts(r.site).length, 1, 'a second service on the same store presses nothing'); assert.equal(again.booking.pressedAt, atPress.pressedAt);
    assert.equal((await svc2.start({ errandId: 'errand-aaaa0002', ...TRIP })).booking.state, 'reserved');
    assert.equal(posts(r.site).length, 1);
    await svc2.shutdown();
  } finally { await r.close(); }
});

test('book-changed: the re-read differs, so yes says changed (was and changed keys), presses nothing, and only a yes to the new digest presses', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-bbbb0001', 'book-changed');
    assert.equal(s.booking.state, 'asking'); assert.equal(s.booking.terms.total, '$40.50');
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.ok, true); assert.equal(y.booking.state, 'changed', JSON.stringify(y.booking));
    assert.deepEqual(y.booking.changed, ['fees', 'total'], 'the changed terms are named');
    assert.deepEqual(y.booking.was, s.booking.terms, 'the terms he said yes to are kept as `was`');
    assert.equal(y.booking.terms.total, '$43.00'); assert.equal(y.booking.terms.fees, '$7.00');
    assert.notEqual(y.booking.digest, s.booking.digest); assert.equal(y.booking.pressedAt, undefined);
    assert.equal(posts(r.site).length, 0, 'a changed term presses nothing');
    assert.equal(r.log.filter((c) => c.op === 'act' && c.name === 'Reserve').length, 0);
    const old = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(old.code, 409, 'his old yes does not cover the new terms'); assert.equal(posts(r.site).length, 0);
    const ok = await r.svc.yes({ id: s.booking.id, digest: y.booking.digest });
    assert.equal(ok.booking.state, 'reserved', JSON.stringify(ok.booking)); assert.equal(ok.booking.confirmation, 'PRACTICE-4471'); assert.equal(posts(r.site).length, 1);
    assert.match(r.site.state.bookings[0].total, /\$43\.00/, 'the booking is for the changed total he then approved');
  } finally { await r.close(); }
});

test('book-slow: no answer in time is uncertain (pressed once); yes again and start never press again; check reads the bookings page and confirms by a later read', async () => {
  const r = await rig({ slowMs: 2500 });
  try {
    const s = await begin(r, 'errand-cccc0001', 'book-slow');
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.booking.state, 'uncertain', JSON.stringify(y.booking)); assert.equal(y.booking.code, 'no-answer'); assert.ok(y.booking.pressedAt);
    assert.equal(y.booking.confirmation, undefined, 'no confirmation is invented');
    assert.equal(posts(r.site).length, 1);
    assert.equal((await r.svc.yes({ id: s.booking.id, digest: s.booking.digest })).booking.state, 'uncertain');
    assert.equal((await begin(r, 'errand-cccc0001', 'book-slow')).booking.state, 'uncertain', 'start does not restart a pressed booking');
    assert.equal(posts(r.site).length, 1, 'still one POST');
    const before = r.log.filter((c) => c.op === 'act').length;
    const c = await r.svc.check({ id: s.booking.id });
    assert.equal(c.booking.state, 'reserved', JSON.stringify(c.booking)); assert.equal(c.booking.confirmation, 'PRACTICE-4471'); assert.equal(c.booking.confirmedBy, 'later-read');
    assert.equal(r.log.filter((x) => x.op === 'act').length, before, 'check never acts on the page (never presses)');
    assert.equal(posts(r.site).length, 1);
    assert.ok(r.log.some((x) => x.op === 'navigate' && x.args.url.endsWith('/practice/bookings')), 'it read the site\'s bookings page');
  } finally { await r.close(); }
});

test('book-pay: the terms step takes a card, so the state is payment, yes is refused 409 and nothing is pressed or typed; the site refuses its POST', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-dddd0001', 'book-pay');
    assert.equal(s.booking.state, 'payment', JSON.stringify(s.booking)); assert.equal(s.booking.control.name, 'Pay and reserve');
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.ok, false); assert.equal(y.code, 409); assert.match(y.error, /payment|yours/i);
    assert.equal(posts(r.site).length, 0); assert.equal(r.log.filter((c) => c.op === 'act' && ['Card number', 'Expiry', 'Pay and reserve'].includes(c.name)).length, 0, 'she fills in and presses nothing on a payment step');
    assert.equal(r.svc.get(s.booking.id).pressedAt, undefined);
    const direct = await fetch(`${r.site.base}/practice/reserve`, { method: 'POST', body: new URLSearchParams({ scenario: 'book-pay', ...TRIP, lot: 'Central' }) });
    assert.equal(direct.status, 405, 'the site itself never accepts a pay booking');
  } finally { await r.close(); }
});

/* ── yes: the checks ──────────────────────────────────────────────────────────────────────────────────────────── */
test('yes: a wrong digest is 409 and presses nothing; an unknown id is 404; a stopped booking cannot be pressed', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-eeee0001');
    const bad = await r.svc.yes({ id: s.booking.id, digest: 'f'.repeat(32) });
    assert.equal(bad.code, 409); assert.equal(bad.ok, false); assert.equal(bad.booking.state, 'asking');
    assert.equal((await r.svc.yes({ id: s.booking.id })).code, 409, 'no digest is no yes');
    assert.equal((await r.svc.yes({ id: 'booking-nope', digest: 'x' })).code, 404);
    assert.equal(posts(r.site).length, 0);
    const st = await r.svc.stop({ id: s.booking.id }); assert.equal(st.booking.state, 'stopped');
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.code, 409, 'a stopped booking is not pressed'); assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('two yes at once press once (the service runs one thing at a time)', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-ffff0001');
    const both = await Promise.all([r.svc.yes({ id: s.booking.id, digest: s.booking.digest }), r.svc.yes({ id: s.booking.id, digest: s.booking.digest })]);
    assert.deepEqual(both.map((x) => x.booking.state), ['reserved', 'reserved']);
    assert.equal(posts(r.site).length, 1, 'two simultaneous yes made two POSTs: the one-press rule is broken');
  } finally { await r.close(); }
});

test('an uncertain press whose answer never shows on the bookings page is not-reserved, and check never presses', async () => {
  // The press runs but the site never gets it: the browser answers `act` on Reserve with ok and sends nothing.
  const r = await rig({ intercept: (op, args, seen) => (op === 'act' && seen.find((e) => e.ref === args.ref)?.name === 'Reserve' ? { ok: true, result: {} } : null) });
  try {
    const s = await begin(r, 'errand-gggg0001');
    const y = await r.svc.yes({ id: s.booking.id, digest: s.booking.digest });
    assert.equal(y.booking.state, 'uncertain'); assert.equal(posts(r.site).length, 0);
    const c = await r.svc.check({ id: s.booking.id });
    assert.equal(c.booking.state, 'not-reserved', JSON.stringify(c.booking)); assert.equal(c.booking.confirmation, undefined);
    assert.equal(posts(r.site).length, 0, 'check pressed nothing');
    assert.equal((await r.svc.yes({ id: s.booking.id, digest: s.booking.digest })).booking.state, 'not-reserved', 'and yes cannot press it afterwards either');
    assert.equal(posts(r.site).length, 0);
    assert.equal((await r.svc.check({ id: s.booking.id })).booking.state, 'not-reserved', 'check on a settled booking returns it');
    assert.equal((await r.svc.check({ id: 'booking-none' })).code, 404);
  } finally { await r.close(); }
});

test('check: the newest matching booking that no other record holds; another errand\'s confirmation is never taken', async () => {
  const r = await rig({ slowMs: 2500 });
  try {
    const a = await begin(r, 'errand-hhhh0001');   // reserved at once: PRACTICE-4471 for the same days, lot and plate
    assert.equal((await r.svc.yes({ id: a.booking.id, digest: a.booking.digest })).booking.confirmation, 'PRACTICE-4471');
    const b = await begin(r, 'errand-hhhh0002', 'book-slow');   // same terms, uncertain: the site holds 4471 (hers) and 4472
    const y = await r.svc.yes({ id: b.booking.id, digest: b.booking.digest });
    assert.equal(y.booking.state, 'uncertain');
    const c = await r.svc.check({ id: b.booking.id });
    assert.equal(c.booking.confirmation, 'PRACTICE-4472', `the second errand must get its own booking, not the first one's PRACTICE-4471 (got ${c.booking.confirmation})`);
    assert.equal(posts(r.site).length, 2);
    assert.deepEqual(r.svc.list().map((x) => x.id).sort(), ['booking-errand-hhhh0001', 'booking-errand-hhhh0002']);
  } finally { await r.close(); }
});

/* ── start: failures, stop, show ──────────────────────────────────────────────────────────────────────────────── */
test('start: a booking needs the errand, both days and the plate (422); a failure is failed with a code and never presses; a failed one can be started again', async () => {
  const r = await rig();
  try {
    for (const bad of [{}, { errandId: 'errand-x', in: '2026-12-12', out: '2026-12-14' }, { errandId: 'errand-x', in: 'tomorrow', out: '2026-12-14', plate: 'DEMO-1' }, { errandId: '', ...TRIP }]) assert.equal((await r.svc.start(bad)).code, 422, JSON.stringify(bad));
    assert.deepEqual(r.svc.list(), [], 'nothing is kept for a refused start');
    let broken = true;
    const r2 = await rig({ siteOverride: r.site, intercept: (op) => (op === 'open' && broken ? { ok: false, code: 'not-allowed' } : null) });
    const f = await begin(r2, 'errand-iiii0001');
    assert.equal(f.booking.state, 'failed'); assert.equal(f.booking.code, 'open-not-allowed'); assert.equal(f.booking.attempts, 1);
    broken = false;
    const g = await begin(r2, 'errand-iiii0001');
    assert.equal(g.booking.state, 'asking', 'a failed booking starts again under the same id'); assert.equal(g.booking.id, f.booking.id); assert.equal(g.booking.attempts, 2);
    assert.equal(r2.svc.list().length, 1, 'one booking per errand');
    await r2.close();
    assert.equal(posts(r.site).length, 0);
  } finally { await r.close(); }
});

test('start: a page without exactly one commit control, or without every term, is failed with its code (nothing pressed)', async () => {
    const r = await rig();
  try {
    const noCtl = await rig({ siteOverride: r.site });
    const wrapped = createWrapped(noCtl, (res, op) => { if (op === 'observe' && res.ok && /\/terms/.test(res.result.url)) res.result.elements = res.result.elements.filter((e) => e.name !== 'Reserve'); return res; });
    const f = await wrapped.start({ errandId: 'errand-jjjj0001', ...TRIP });   // the terms page, observed with its Reserve control missing
    assert.deepEqual([f.booking.state, f.booking.code], ['failed', 'no-commit-control'], JSON.stringify(f.booking));
    const noTerms = createWrapped(noCtl, (res, op) => (op === 'extract' && res.ok ? { ok: true, result: { text: 'Lot: Central' } } : res));
    const g = await noTerms.start({ errandId: 'errand-jjjj0002', ...TRIP });
    assert.deepEqual([g.booking.state, g.booking.code], ['failed', 'terms-incomplete'], JSON.stringify(g.booking));
    await noTerms.shutdown();
    assert.equal(posts(r.site).length, 0);
    await wrapped.shutdown(); await noCtl.close();
  } finally { await r.close(); }
});
function createWrapped(rg, post) {
  // a second service on the rig's site whose browser post-processes every answer
  const sups = [];
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} }); sups.push(sup); await sup.ensure('browser');
    const call = async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return post({ ok: true, result: o.result }, op); } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } };
    return { call, close: async () => { await sup.shutdown().catch(() => {}); } };
  };
  const svc = createBookingService({ dir: tmp(), site: async () => rg.site, browser, pressWaitMs: 150 });
  return { start: svc.start, shutdown: async () => { await svc.shutdown(); for (const s of sups) await s.shutdown().catch(() => {}); } };
}

test('stop: nothing pressed stays stopped; a pressed booking keeps its state; show is 404 without her browser and brings it forward with it', async () => {
  const r = await rig();
  try {
    assert.equal((await r.svc.show({ id: 'booking-none' })).code, 404);
    assert.equal((await r.svc.stop({ id: 'booking-none' })).code, 404);
    const s = await begin(r, 'errand-kkkk0001');
    const sh = await r.svc.show({ id: s.booking.id }); assert.equal(sh.ok, true); assert.ok(r.log.some((c) => c.op === 'show'));
    const st = await r.svc.stop({ id: s.booking.id }); assert.equal(st.booking.state, 'stopped'); assert.equal(r.svc.get(s.booking.id).state, 'stopped');
    assert.equal((await r.svc.show({ id: s.booking.id })).code, 404, 'her browser is closed after stop');
    const p = await begin(r, 'errand-kkkk0002');
    await r.svc.yes({ id: p.booking.id, digest: p.booking.digest });
    assert.equal((await r.svc.stop({ id: p.booking.id })).booking.state, 'reserved', 'stop does not undo or hide a press');
    assert.equal(posts(r.site).length, 1);
  } finally { await r.close(); }
});

test('the record keeps the trip, the terms and the page\'s numbers, and nothing else: no card, no cookie, no page text', async () => {
  const r = await rig();
  try {
    const s = await begin(r, 'errand-llll0001', 'book-pay');
    const raw = readFileSync(join(r.dir, 'bookings.json'), 'utf8');
    for (const word of ['cc-number', 'password', 'cookie', '<html', 'Practice only']) assert.ok(!raw.includes(word), `the store must not hold "${word}"`);
    assert.deepEqual(Object.keys(fileOf(r.dir)), [s.booking.id]);
  } finally { await r.close(); }
});

/* ── the routes ───────────────────────────────────────────────────────────────────────────────────────────────── */
test('standing routes: booking/start, yes, check, stop, show, GET booking, GET bookings; 409 and 404 pass through; guarded; 503 with no booking deps', async () => {
  const site = await startPracticeServer({ slowMs: 1500 }), sups = [], dir = tmp();
  const browser = async () => {
    const sup = createNativeSupervisor({ selfRoot: ROOT, mode: 'fixture', browserLoopback: true, platform: 'linux', log: () => {} }); sups.push(sup); await sup.ensure('browser');
    return { call: async (op, args = {}) => { try { const o = await sup.invoke('browser', 'browser', op, args, { deadlineMs: 20000 }); return { ok: true, result: o.result }; } catch (e) { return { ok: false, code: e?.code ?? 'error' }; } }, close: async () => { await sup.shutdown().catch(() => {}); } };
  };
  const guard = (req) => (req.headers?.['x-locai-client'] === 'locai-app' ? { ok: true } : { ok: false, code: 403, error: 'no' });
  const limits = [];
  const mkSvc = (booking, d = dir) => createStandingService({ prefsDir: d, platform: 'linux', now: () => 1_700_000_000_000, guardRequest: guard, readBoundedJson: async (req, limit) => { limits.push(limit); return { body: req.body }; }, ...(booking ? { booking } : {}) });
  const svc = mkSvc({ site: async () => site, browser, pressWaitMs: 150 });
  const call = async (s, method, path, body) => { let out; await s.handle(new URL(`http://x/tai/standing/${path}`), { method, headers: { 'x-locai-client': 'locai-app' }, body }, (code, b) => { out = { code, body: b }; }); return out; };
  try {
    let guarded; await svc.handle(new URL('http://x/tai/standing/booking/start'), { method: 'POST', headers: {}, body: {} }, (code) => { guarded = code; });
    assert.equal(guarded, 403, 'booking routes are guarded like the others');
    assert.deepEqual((await call(svc, 'GET', 'bookings')).body, { bookings: [] });
    assert.equal((await call(svc, 'GET', 'booking?id=booking-none')).body.booking, null);
    assert.equal((await call(svc, 'POST', 'booking/start', { errandId: 'errand-x' })).code, 422, 'a start without days is 422');
    const s = await call(svc, 'POST', 'booking/start', { errandId: 'errand-mmmm0001', ...TRIP });
    assert.equal(s.code, 200); assert.equal(s.body.booking.state, 'asking');
    assert.ok(limits.every((l) => l <= 32768) && limits.at(-1) === 8192, 'a booking body is read up to 8192 bytes');
    const id = s.body.booking.id;
    assert.equal((await call(svc, 'GET', `booking?id=${id}`)).body.booking.digest, s.body.booking.digest);
    assert.equal((await call(svc, 'GET', 'bookings')).body.bookings.length, 1);
    const wrong = await call(svc, 'POST', 'booking/yes', { id, digest: 'bad' });
    assert.equal(wrong.code, 409); assert.equal(wrong.body.booking.state, 'asking', 'a 409 carries the booking');
    assert.equal(posts(site).length, 0);
    assert.equal((await call(svc, 'POST', 'booking/show', { id })).code, 200);
    const y = await call(svc, 'POST', 'booking/yes', { id, digest: s.body.booking.digest });
    assert.equal(y.code, 200); assert.equal(y.body.booking.state, 'reserved'); assert.equal(y.body.booking.confirmation, 'PRACTICE-4471');
    assert.equal((await call(svc, 'POST', 'booking/yes', { id, digest: s.body.booking.digest })).body.booking.state, 'reserved'); assert.equal(posts(site).length, 1);
    assert.equal((await call(svc, 'POST', 'booking/check', { id })).body.booking.state, 'reserved');
    assert.equal((await call(svc, 'POST', 'booking/stop', { id })).body.booking.state, 'reserved');
    assert.equal((await call(svc, 'POST', 'booking/yes', { id: 'booking-none', digest: 'x' })).code, 404);
    assert.equal((await call(svc, 'POST', 'booking/show', { id })).code, 404, 'her browser is not open on a finished booking');
    assert.equal((await call(svc, 'GET', 'booking/yes')).code, 404, 'yes is POST only: a GET presses nothing');
    assert.equal((await call(svc, 'POST', 'booking/nonsense', {})).code, 404);
    assert.equal(posts(site).length, 1);
    // a restarted launcher on the same folder still knows the booking and presses nothing
    const svc2 = mkSvc({ site: async () => site, browser, pressWaitMs: 150 });
    assert.equal((await call(svc2, 'GET', `booking?id=${id}`)).body.booking.state, 'reserved');
    assert.equal((await call(svc2, 'POST', 'booking/yes', { id, digest: s.body.booking.digest })).body.booking.state, 'reserved'); assert.equal(posts(site).length, 1);
    // no booking deps (the Linux launcher): 503 on every booking route
    const off = mkSvc(null, tmp());
    for (const [m, p] of [['POST', 'booking/start'], ['POST', 'booking/yes'], ['POST', 'booking/check'], ['POST', 'booking/stop'], ['POST', 'booking/show'], ['GET', 'booking?id=x'], ['GET', 'bookings']]) {
      const o = await call(off, m, p, { errandId: 'errand-x', ...TRIP });
      assert.equal(o.code, 503, `${m} ${p} with no booking deps must be 503, not ${o.code}`); assert.equal(o.body.code, 'booking-off');
    }
    assert.equal(off.bookings, null);
    await svc.bookings.shutdown(); await svc2.bookings.shutdown();
  } finally { for (const x of sups) await x.shutdown().catch(() => {}); await site.close(); }
});
