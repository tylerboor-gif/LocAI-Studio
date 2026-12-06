// ── scripts/tai-standing/booking.mjs (v6.8.8.6 session 5B, G1–G4) — an errand's booking on the practice site ──
//
// The launcher's side of Checkpoint 1. An errand that is ready (5A) goes on to the practice site this Mac serves
// (tai-native/practice-site.mjs, practice-booking.mjs) with the one step runner (tai-native/step-runner.mjs):
//   start  the runner fills the steps up to the terms page and stops at its one commit control: the exact terms are read
//          from the page and bound into a digest with that control and that page. State `asking` (or `payment` when the
//          control takes a card: always Ty's to press; she fills nothing in).
//   yes    his yes names the digest he was shown. The page is read again first: a term that changed means `changed`
//          (nothing pressed; she asks again with the changed term marked). Otherwise the press is written down (one
//          booking id across every attempt), then the control is pressed once and the page is waited for: the
//          confirmation read from the page means `reserved`; no answer in time means `uncertain`.
//   check  a later read of the site's bookings page confirms (`reserved`) or denies (`not-reserved`) an uncertain press.
//          It never presses. Nothing ever presses a booking a second time: a written press is final.
// Where she may press: only on the practice site's own origin, only this control, only after his yes. Everywhere else
// the commit rules refuse as before (session 6 opens real pages). Made-up data only in tests and fixtures; the record
// keeps the trip's days, the lot, the plate and the page's numbers, in .locai/tai/preferences/bookings.json (0600).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStepRunner } from '../tai-native/step-runner.mjs';
import { classifyStep, takesPayment } from '../tai-native/commit-rules.mjs';
import { BOOKING_STEPS, BOOKING_SCENARIOS, readTerms, readConfirmation, readBookings, TERM_LABELS } from '../tai-native/practice-booking.mjs';

export const BOOKING_STATES = Object.freeze(['asking', 'changed', 'payment', 'uncertain', 'reserved', 'not-reserved', 'stopped', 'failed']);
/** How long a press waits for the page to answer before it is `uncertain`. */
export const PRESS_WAIT_MS = 8000;
const MAX_BOOKINGS = 30;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** One booking per errand, across every attempt. */
export const bookingIdFor = (errandId) => `booking-${String(errandId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 60)}`;
/** The digest his yes is bound to: the exact terms, that one control and that page. Pure. */
export function termsDigest(terms, control, pageUrl) {
  let path = ''; try { const u = new URL(pageUrl); path = `${u.origin}${u.pathname}`; } catch { path = ''; }
  const t = Object.fromEntries(Object.keys(TERM_LABELS).map((k) => [k, String(terms?.[k] ?? '')]));
  return createHash('sha256').update(JSON.stringify({ t, control: { role: control?.role ?? '', name: control?.name ?? '' }, page: path })).digest('hex').slice(0, 32);
}
/** Which terms differ between two readings. Pure. */
export const changedTerms = (a, b) => Object.keys(TERM_LABELS).filter((k) => String(a?.[k] ?? '') !== String(b?.[k] ?? ''));
const accessible = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** The store: one record per booking id, written whole (tmp + rename), 0600. */
export function createBookingStore({ dir, now = () => Date.now() }) {
  const file = join(dir, 'bookings.json');
  const read = () => { try { const o = JSON.parse(readFileSync(file, 'utf8')); return o && typeof o.bookings === 'object' ? o.bookings : {}; } catch { return {}; } };
  const write = (all) => {
    mkdirSync(dir, { recursive: true });
    const kept = Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_BOOKINGS);
    const tmp = `${file}.tmp`; writeFileSync(tmp, JSON.stringify({ bookings: Object.fromEntries(kept.map((b) => [b.id, b])) }, null, 1), { mode: 0o600 }); renameSync(tmp, file);
  };
  return {
    get: (id) => read()[id] ?? null,
    list: () => Object.values(read()).sort((a, b) => b.updatedAt - a.updatedAt),
    put(b) { const all = read(); all[b.id] = { ...b, updatedAt: now() }; write(all); return all[b.id]; },
    file, exists: () => existsSync(file),
  };
}

/**
 * `site()` → { base, book(scenario) } (the practice server, one for the launcher's life). `browser()` → { call, close } (a
 * LocAI Browser of its own with loopback pages allowed; kept while a booking is open). `scenario`: which booking flow the
 * practice site serves (Checkpoint 1: `book`; the other moments for tests and Ty's own look).
 */
export function createBookingService({ dir, site, browser, now = () => Date.now(), pressWaitMs = PRESS_WAIT_MS, wait } = {}) {
  const store = createBookingStore({ dir, now });
  const open = new Map();   // booking id → { runner, b: browser }
  let busy = Promise.resolve();
  const serial = (f) => { const r = busy.then(f, f); busy = r.catch(() => undefined); return r; };
  const save = (b) => store.put(b);

  async function runnerFor(id, url, s) {
    const held = open.get(id);
    if (held) return held;
    const b = await browser();
    const runner = createStepRunner({ call: b.call, startUrl: url, taskId: id, now, ...(wait ? { wait } : {}), navWaitMs: pressWaitMs, allowPress: (origin) => origin === new URL(s.base).origin });
    const h = { runner, b, call: b.call }; open.set(id, h); return h;
  }
  async function release(id) { const h = open.get(id); open.delete(id); await h?.b.close?.().catch?.(() => {}); }
  /** The page's one commit control: exactly one control the rules put in Commit that submits a form. */
  const commitControl = (ob) => { const c = (ob.result.elements ?? []).filter((e) => e.submit && e.enabled && classifyStep(e, 'press').tier === 'commit'); return c.length === 1 ? c[0] : null; };
  /** Read the terms page as it is now: its terms, its one commit control, and the digest of the three. */
  async function readTermsPage(h) {
    const ob = await h.runner.observe();
    if (!ob.ok) return { ok: false, code: ob.code ?? 'observe-failed' };
    const control = commitControl(ob);
    if (!control) return { ok: false, code: 'no-commit-control' };
    const text = await h.runner.extract();
    if (!text.ok) return { ok: false, code: 'extract-failed' };
    const terms = readTerms(text.result?.text ?? '');
    if (Object.keys(TERM_LABELS).some((k) => !terms[k])) return { ok: false, code: 'terms-incomplete' };
    return { ok: true, ob, control, terms, digest: termsDigest(terms, control, ob.result.url) };
  }

  /** start {errandId, in, out, plate, lot?, scenario?}: to the terms page and its stop. A booking already pressed is never restarted. */
  const start = (args = {}) => serial(async () => {
    const errandId = String(args.errandId ?? '').slice(0, 80);
    if (!errandId || !ISO.test(String(args.in)) || !ISO.test(String(args.out)) || !String(args.plate ?? '').trim()) return { ok: false, code: 422, error: 'A booking needs the errand, both days and the plate.' };
    const id = bookingIdFor(errandId), prev = store.get(id);
    if (prev?.pressedAt) return { ok: true, booking: prev };   // one booking id: a press is never started over
    const s = await site(), scenario = BOOKING_SCENARIOS.includes(args.scenario) ? args.scenario : 'book';
    await release(id);
    const h = await runnerFor(id, s.book(scenario), s);
    const fail = (code) => { const b = save({ ...(prev ?? {}), id, errandId, scenario, state: 'failed', code, attempts: (prev?.attempts ?? 0) + 1, createdAt: prev?.createdAt ?? now() }); return { ok: true, booking: b }; };
    const opened = await h.runner.open();
    if (!opened.ok) return fail(`open-${opened.code ?? 'failed'}`);
    const values = { in: args.in, out: args.out, plate: String(args.plate).trim().slice(0, 16), lot: String(args.lot ?? 'Central').slice(0, 40) };
    for (const step of BOOKING_STEPS) {
      const ob = await h.runner.observe();
      if (!ob.ok) return fail(ob.code ?? 'observe-failed');
      const want = accessible(step.forValue ? `${step.label}: ${values[step.forValue]}` : step.label);
      const found = (ob.result.elements ?? []).filter((e) => e.role === step.role && accessible(e.name) === want);
      if (found.length !== 1) return fail(found.length ? 'label-ambiguous' : 'label-not-found');
      const a = await h.runner.act(ob, found[0], step.action, step.value ? values[step.value] : undefined);
      if (!a.ok) return fail(a.code ?? 'act-failed');
    }
    const r = await readTermsPage(h);
    if (!r.ok) return fail(r.code);
    const payment = takesPayment(r.control);
    return { ok: true, booking: save({ id, errandId, scenario, state: payment ? 'payment' : 'asking', terms: r.terms, digest: r.digest, control: { role: r.control.role, name: r.control.name }, page: r.ob.result.url,
      attempts: (prev?.attempts ?? 0) + 1, createdAt: prev?.createdAt ?? now(), askedAt: now() }) };
  });

  /** yes {id, digest}: his yes to the terms with that digest. Reads the page again; presses once, or says what changed. */
  const yes = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.pressedAt) return { ok: true, booking: b };   // never a second press
    if (b.state === 'payment') return { ok: false, code: 409, error: 'This step takes payment: it is yours to press.', booking: b };
    if (!['asking', 'changed'].includes(b.state)) return { ok: false, code: 409, error: `The booking is ${b.state}.`, booking: b };
    if (String(args.digest ?? '') !== b.digest) return { ok: false, code: 409, error: 'That yes was for other terms.', booking: b };
    const s = await site(), h = open.get(b.id) ?? await runnerFor(b.id, b.page, s);
    const back = await h.call('navigate', { url: b.page });   // the page again, as it is now (not the copy he saw)
    if (!back.ok) return { ok: true, booking: save({ ...b, state: 'failed', code: 'navigate-failed' }) };
    const r = await readTermsPage(h);
    if (!r.ok) return { ok: true, booking: save({ ...b, state: 'failed', code: r.code }) };
    if (r.digest !== b.digest) {
      // A term (or the control, or the page) changed since his yes: nothing is pressed; she asks again with it marked.
      return { ok: true, booking: save({ ...b, state: 'changed', was: b.terms, changed: changedTerms(b.terms, r.terms), terms: r.terms, digest: r.digest, control: { role: r.control.role, name: r.control.name }, askedAt: now() }) };
    }
    // The press is written down before it happens: if anything goes wrong after this, the booking is uncertain, not retried.
    const pressing = save({ ...b, state: 'uncertain', pressedAt: now(), approvedDigest: b.digest });
    const p = await h.runner.pressApproved(r.ob, r.control, { waitMs: pressWaitMs });
    if (!p.ok) return { ok: true, booking: save({ ...pressing, code: p.code ?? 'press-failed' }) };
    const text = p.after ? await h.runner.extract() : { ok: false };
    const confirmation = text.ok ? readConfirmation(text.result?.text ?? '') : null;
    if (confirmation) { await release(b.id); return { ok: true, booking: save({ ...pressing, state: 'reserved', confirmation, confirmedBy: 'page' }) }; }
    return { ok: true, booking: save({ ...pressing, state: 'uncertain', code: 'no-answer' }) };
  });

  /** check {id}: a later read of the site's bookings page. Confirms or denies; never presses. */
  const check = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.state !== 'uncertain') return { ok: true, booking: b };
    const s = await site(), h = open.get(b.id) ?? await runnerFor(b.id, `${s.base}/practice/bookings`, s);
    const went = await h.call('navigate', { url: `${s.base}/practice/bookings` });
    if (!went.ok) return { ok: true, booking: save({ ...b, checkedAt: now(), code: 'check-failed' }) };
    const text = await h.runner.extract();
    if (!text.ok) return { ok: true, booking: save({ ...b, checkedAt: now(), code: 'check-failed' }) };
    // The newest booking on the page with these exact terms that no other booking of hers already holds.
    const held = new Set(store.list().filter((x) => x.id !== b.id && x.confirmation).map((x) => x.confirmation));
    const hit = readBookings(text.result?.text ?? '').reverse().find((x) => !held.has(x.confirmation) && x.lot === b.terms.lot && x.in === b.terms.in && x.out === b.terms.out && x.vehicle === b.terms.vehicle);
    await release(b.id);
    return { ok: true, booking: save(hit ? { ...b, state: 'reserved', confirmation: hit.confirmation, confirmedBy: 'later-read', checkedAt: now() } : { ...b, state: 'not-reserved', checkedAt: now() }) };
  });

  /** stop {id}: she stops here (nothing pressed); a pressed booking keeps its state. */
  const stop = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    await release(b.id);
    return { ok: true, booking: b.pressedAt ? b : save({ ...b, state: 'stopped' }) };
  });
  /** show {id}: bring her browser forward on the page (the payment step is his). */
  const show = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? '')), h = b ? open.get(b.id) : null;
    if (!b || !h) return { ok: false, code: 404, error: 'Her browser is not open on that booking.' };
    const r = await h.call('show', {});
    return r.ok ? { ok: true, booking: b } : { ok: false, code: 502, error: 'Her browser could not be shown.' };
  });
  async function shutdown() { for (const id of [...open.keys()]) await release(id); }
  return { start, yes, check, stop, show, get: (id) => store.get(id), list: () => store.list(), shutdown, store };
}
