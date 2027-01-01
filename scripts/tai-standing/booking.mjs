// ── scripts/tai-standing/booking.mjs (v6.8.8.6 session 5B G1–G4; session 6 H1, H3–H8) — an errand's booking on a site ──
//
// The launcher's side of a booking, on the practice site this Mac serves or on a real site (ParkRDU), with the one step
// runner (tai-native/step-runner.mjs). One driver for every site:
//   drive   page by page: the site's playbook, else Apple's pick among the page's controls (site-step.mjs), checked by
//           the host. Dates, times and the lot he confirmed are filled and interact steps pressed as she goes. She stops:
//             `step`     a commit step that is not payment (a date search that posts a form, "Continue", "Reserve"), or a
//                        personal value to type (name, email, phone, plate): the card names that one control on that page
//                        and every value she will type, and she says what she is about to press and why (H1, H4);
//             `asking`   the same on a page that shows the terms: the exact-terms card (terms read by the one reader, H3);
//             `needs`    a value he has not given (a time, the lot, his email): she asks;
//             `sign-in`  the site wants him signed in: he signs in himself in her window (H5); she never sees a password;
//             `payment`  a card or a pay button: always his. She has filled nothing into it and shows him the page.
//   yes     his yes names the digest he was shown (that control, that page, those values, those terms). The page is read
//           again first: anything different is `changed` (nothing typed or pressed). Otherwise she types the values he
//           saw and presses that control once (a commit press is written down first; the site's own origin is allowed for
//           that one press only), then drives on.
//   paid    after his payment, the confirmation read from the page (H6); `email` later records the confirmation email
//           matched by sender, subject and date (the app reads Mail; never a body).
//   check   a later read: the practice site's bookings page, or the page as it is now. It never presses.
// Every step taken is kept as the run's trail (role and label, never a value of his); a run that reached his payment or
// a reservation becomes the site's playbook (H7), in site-playbooks.json. The real site is never visited in sleep.
// Made-up data only in tests and fixtures. Records in .locai/tai/preferences/bookings.json (0600) on the Mac.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createStepRunner } from '../tai-native/step-runner.mjs';
import { classifyStep, nameCut, takesPayment } from '../tai-native/commit-rules.mjs';
import { BOOKING_SCENARIOS, PRACTICE_PLAYBOOK, readBookings } from '../tai-native/practice-booking.mjs';
import { NOT_SHOWN, TERM_KEYS, asWritten, readPage, showsTerms } from '../tai-native/terms-reader.mjs';
import { BOOKING_SITES, MAX_STEPS_PER_PAGE, PERSONAL_KEYS, VALUE_WORDS, nextStep, pageGate, pathOf, playbookFrom, timeOf, trailStep } from '../tai-native/site-step.mjs';

export const BOOKING_STATES = Object.freeze(['asking', 'step', 'needs', 'sign-in', 'changed', 'payment', 'uncertain', 'reserved', 'not-reserved', 'stopped', 'failed']);
/** How long a press waits for the page to answer before it is `uncertain`. */
export const PRESS_WAIT_MS = 8000;
/** The most steps one drive takes before she stops and shows Ty the page. */
export const MAX_DRIVE_STEPS = 40;
const MAX_BOOKINGS = 30;
/** v6.9 s5: why a press did not happen, from the step runner and LocAI Browser, each said before the page is touched. Any other answer to a press leaves
 *  it unknown whether the page took it. */
export const NOTHING_DONE = new Set(['site-changed', 'commit-refused', 'stale-observation', 'origin-changed', 'unknown-observation', 'unknown-ref', 'excluded-field', 'rules-missing', 'commit-tier', 'payment-is-his', 'disabled', 'zero-egress', 'not-open', 'script-missing']);
const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** One booking per errand, across every attempt. */
// v6.8.8.6 session 6B (E1): a booking belongs to its errand AND its site, so a second site on the same trip is a booking of
// its own. Bookings made before session 6B have the id `booking-<errand>` and, before session 6, no `site` at all (the
// practice site was the only one); the store reads those as the practice site's (`withSite`) and `forErrand` finds them.
const ERRAND_ID_PART = (errandId) => String(errandId).replace(/[^A-Za-z0-9-]/g, '').slice(0, 60);
export const bookingIdFor = (errandId, site = 'practice') => `booking-${ERRAND_ID_PART(errandId)}-${String(site).replace(/[^a-z0-9]/g, '').slice(0, 20) || 'practice'}`;
/** A stored record as it reads today: a record from before session 6 (no site) is the practice site's. Pure. */
export const withSite = (b) => (b && typeof b === 'object' && !b.site ? { ...b, site: 'practice', siteName: BOOKING_SITES.practice.name } : b);
const pageKey = (pageUrl) => { try { const u = new URL(pageUrl); return `${u.origin}${u.pathname}`; } catch { return ''; } };
/** The digest his yes is bound to: the terms (when the page shows them), that one control, that page, the values typed. Pure. */
export function termsDigest(terms, control, pageUrl, fills = []) {
  const t = Object.fromEntries(TERM_KEYS.map((k) => [k, String(terms?.[k] ?? '')]));
  const f = (fills ?? []).map((x) => [String(x.label ?? ''), String(x.key ?? ''), String(x.value ?? '')]);
  return createHash('sha256').update(JSON.stringify({ t, control: { role: control?.role ?? '', name: control?.name ?? '', context: control?.context ?? '' }, page: pageKey(pageUrl), f })).digest('hex').slice(0, 32);
}
/** Which terms differ between two readings. Pure. */
export const changedTerms = (a, b) => TERM_KEYS.filter((k) => String(a?.[k] ?? '') !== String(b?.[k] ?? ''));
/** v6.9 s5: nothing that both readings show differs: a page read less well the second time is still the same. Pure. */
const sameTerms = (a, b) => TERM_KEYS.every((k) => [a?.[k], b?.[k]].some((v) => !v || v === NOT_SHOWN) || a[k] === b[k]);
const blankTerms = () => Object.fromEntries(TERM_KEYS.map((k) => [k, NOT_SHOWN]));
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

/* ── values he gives: each checked by its kind before it is kept (H4) ── */
/** A value Ty gave for one key, checked; null when it is not one. Pure. */
export function checkValue(key, said) {
  const v = squash(said);
  if (!v) return null;
  if (key === 'plate') { const p = v.toUpperCase().replace(/[^A-Z0-9 -]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16); return /^[A-Z0-9]/.test(p) ? p : null; }
  if (key === 'name') return /^[\p{L}][\p{L} .'-]{0,59}$/u.test(v) ? v : null;
  if (key === 'email') return /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,}$/i.test(v) ? v : null;
  if (key === 'phone') { const d = v.replace(/[^\d+]/g, ''); return /^\+?\d{7,15}$/.test(d) ? v.slice(0, 24) : null; }
  if (key === 'inTime' || key === 'outTime') return timeOf(v);
  if (key === 'lot') return /^[\p{L}\p{N}][\p{L}\p{N} '&-]{0,39}$/u.test(v) ? v : null;
  return null;
}
export const NEED_KEYS = Object.freeze(['inTime', 'outTime', 'lot', ...PERSONAL_KEYS]);
const needWord = (k) => (k === 'inTime' ? VALUE_WORDS['in-time'] : k === 'outTime' ? VALUE_WORDS['out-time'] : VALUE_WORDS[k] ?? k);
export { needWord };

/** The stores: one record per booking id, and one playbook per site origin; each written whole (tmp + rename), 0600. */
function jsonFile(dir, name, key, keep) {
  const file = join(dir, name);
  const read = () => { try { const o = JSON.parse(readFileSync(file, 'utf8')); return o && typeof o[key] === 'object' ? o[key] : {}; } catch { return {}; } };
  const write = (all) => { mkdirSync(dir, { recursive: true }); const tmp = `${file}.tmp`; writeFileSync(tmp, JSON.stringify({ [key]: keep(all) }, null, 1), { mode: 0o600 }); renameSync(tmp, file); };
  return { file, read, write };
}
export function createBookingStore({ dir, now = () => Date.now() }) {
  const f = jsonFile(dir, 'bookings.json', 'bookings', (all) => Object.fromEntries(Object.values(all).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, MAX_BOOKINGS).map((b) => [b.id, b])));
  return {
    get: (id) => withSite(f.read()[id] ?? null),
    list: () => Object.values(f.read()).map(withSite).sort((a, b) => b.updatedAt - a.updatedAt),
    /** E1: the errand's booking on that site, under today's id or the id it was made with. */
    forErrand(errandId, site) {
      const all = f.read(), id = bookingIdFor(errandId, site);
      if (all[id]) return withSite(all[id]);
      return Object.values(all).map(withSite).filter((b) => b.errandId === errandId && b.site === site).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null;
    },
    put(b) { const all = f.read(); all[b.id] = { ...b, updatedAt: now() }; f.write(all); return all[b.id]; },
    file: f.file, exists: () => existsSync(f.file),
  };
}
/** H7: a site's playbook, learned from the run Ty watched. Keyed by origin; the practice site's is its own (fixed). */
export function createPlaybookStore({ dir }) {
  const f = jsonFile(dir, 'site-playbooks.json', 'playbooks', (all) => all);
  return { get: (origin) => f.read()[origin] ?? null, put(pb) { const all = f.read(); all[pb.origin] = pb; f.write(all); return pb; }, list: () => Object.values(f.read()), file: f.file };
}

/**
 * `site()` → { base, book(scenario) } (the practice server). `browser({ site, origin, keepSignedIn })` → { call, close }
 * (a LocAI Browser of her own; for a site Ty asked her to keep signed in, its own kept data store). `decide(prompt,
 * instructions, schema, signal)` is Apple on device (the reader and the picker). `keepSignedIn(origin)` is his per-site
 * choice (off unless he turned it on). `egress()`: why nothing may leave this Mac now (Zero-egress), or null. `scenario` picks the practice site's flow (tests and Ty's own look).
 */
export function createBookingService({ dir, site, browser, decide = null, keepSignedIn = () => false, egress = () => null, now = () => Date.now(), pressWaitMs = PRESS_WAIT_MS, wait } = {}) {
  const store = createBookingStore({ dir, now }), playbooks = createPlaybookStore({ dir });
  const open = new Map();   // booking id → { runner, b, call, armed }
  let busy = Promise.resolve();
  const serial = (f) => { const r = busy.then(f, f); busy = r.catch(() => undefined); return r; };
  /** v6.9 s5: his stop counts from the moment he says it, not from its turn in the queue: a yes or a run ahead of it ends before its next step. */
  const halted = new Set();
  /** v6.9 s5: the bookings a yes is being carried out for (or waits its turn). */
  const doing = new Set();
  /** v6.9 s5: which asking of his a yes answers. The same button on the same page can be asked about twice; one yes is for one of them. */
  const stampOf = (b) => (b ? `${b.state}|${b.digest}|${b.askedAt ?? 0}|${(b.trail ?? []).length}|${(b.presses ?? []).length}` : '');
  /** v6.9 s5: a press that was refused or lost: what is known of it. `unsure` names the button when the page may have taken it. */
  const notPressed = (b, control, code) => save({ ...b, state: 'failed', code: `press-${code ?? 'failed'}`, unsure: NOTHING_DONE.has(code) ? null : squash(control.name).slice(0, 80) });
  /** v6.9 s5: whoever shows a booking's step elsewhere (remote/link-bookings.mjs) hears when it moves on. */
  const watchers = new Set();
  const save = (b) => { const x = store.put(b); for (const f of watchers) { try { f(x); } catch { /* one that shows it never stops it */ } } return x; };

  async function startUrlFor(b) {
    if (b.site === 'practice') return (await site()).book(BOOKING_SCENARIOS.includes(b.scenario) ? b.scenario : 'book');
    return BOOKING_SITES[b.site]?.url ?? null;
  }
  async function runnerFor(b, url) {
    const held = open.get(b.id);
    if (held) return held;
    const origin = new URL(url).origin;
    const kept = b.site !== 'practice' && keepSignedIn(origin) === true;
    const br = await browser({ site: b.site, origin, keepSignedIn: kept });
    /* v6.8.8.13 s1 (Gate 0.3): on a real site, no step is taken while Zero-egress keeps everything on this Mac, one already under
       way included. Her window stays as it is: at his payment it is his. The practice site is this Mac's own. */
    const call = b.site === 'practice' ? br.call : async (op, a) => (op !== 'show' && op !== 'close' && egress() ? { ok: false, code: 'zero-egress' } : br.call(op, a));
    const h = { b: br, call, armed: null, kept };   // v6.8.8.10 s4 (A1): which store this window was opened with
    // The runner may press a commit step only while his yes to that control on that page is being carried out.
    h.runner = createStepRunner({ call, startUrl: url, taskId: b.id, now, ...(wait ? { wait } : {}), navWaitMs: pressWaitMs, allowPress: (o) => h.armed === o });
    open.set(b.id, h); return h;
  }
  async function release(id) { const h = open.get(id); open.delete(id); await h?.b.close?.().catch?.(() => {}); }
  const playbookFor = (b, origin) => (b.site === 'practice' ? PRACTICE_PLAYBOOK : playbooks.get(origin));
  const valuesOf = (b) => ({ ...(b.values ?? {}), personal: b.personal ?? {} });
  const pageText = async (h) => { const t = await h.runner.extract(); return t.ok ? String(t.result?.text ?? '') : null; };
  const termsOf = async (h) => { const text = await pageText(h); return text == null ? { ok: false, code: 'extract-failed' } : readPage({ text, decide }); };
  /** Where she stops and he takes over: her window comes forward on the page. */
  const showPage = async (h) => { try { await h.call('show', {}); } catch { /* shown or not, the state says it is his */ } };

  /** A run that reached his payment or a reservation teaches the site's playbook (H7). Never the practice site's. */
  function learn(b) {
    if (b.site === 'practice' || !b.origin || !(b.trail ?? []).length) return;
    playbooks.put(playbookFrom(b.origin, b.trail, now()));
  }
  const ended = (b, state, extra = {}) => { const x = save({ ...b, ...extra, state }); if (state === 'payment' || state === 'reserved') learn(x); return x; };

  /** Drive page by page until a stop. `b` is the record; returns the saved record at its stop. `just` (v6.9 s5): what his yes had done a moment ago, on
   *  which page: the fields typed and the button pressed. Those details, still in their fields, are not asked about again, and that button is not pressed
   *  again by herself: a site that came back to the same step asked for the same yes without end. */
  async function drive(h, b0, just = null) {
    const doubted = b0.unsure ?? null;   // a press that may have been taken: she does not press that button again by herself
    let b = { ...b0, trail: [...(b0.trail ?? [])], unsure: null }, back = false;
    const halt = () => save({ ...b, control: b.finalPressAt ? b.control : null, state: b.finalPressAt ? 'uncertain' : 'stopped', code: b.finalPressAt ? 'stopped' : null });
    const typedNow = (c, pick, path) => just?.path === path && !!squash(c.value) && just.fields.some((f) => f.key === pick.key && f.value === pick.value && f.label === squash(c.name).slice(0, 60));
    let lastPath = null, onPage = 0, skip = new Set(), done = [], fills = [];
    for (let n = 0; n < MAX_DRIVE_STEPS; n++) {
      if (halted.has(b.id)) return halt();
      const ob = await h.runner.observe();
      if (!ob.ok) return ended(b, 'failed', { code: ob.code ?? 'observe-failed' });
      const path = pathOf(ob.result.url);
      if (path !== lastPath || ob.result.url !== b.page) { if (path !== lastPath) { onPage = 0; skip = new Set(); done = []; fills = []; } lastPath = path; b = { ...b, page: ob.result.url }; }
      if (++onPage > MAX_STEPS_PER_PAGE) { await showPage(h); return ended(b, 'failed', { code: 'stuck-on-page' }); }
      const gate = pageGate(ob.result.elements);
      if (gate === 'payment') return atPayment(h, b, ob);
      const values = valuesOf(b);
      let pick = await nextStep({ ob, origin: b.origin, values, goal: b.goal, done, skip, playbook: playbookFor(b, b.origin), decide });
      if (halted.has(b.id)) return halt();   // choosing takes a while
      if (gate === 'sign-in' && !(pick.kind === 'press' && pick.purpose === 'guest')) {
        await showPage(h);
        return ended(b, 'sign-in', { control: null, fills: [], code: null, askedAt: now() });
      }
      if (pick.kind === 'needs') return ended(b, 'needs', { needs: [...new Set(pick.keys)].filter((k) => NEED_KEYS.includes(k)), askedAt: now() });
      if (pick.kind === 'none') {
        if (fills.length) return askStep(h, b, ob, null, fills, 'details');   // his values, with nothing to press after them
        await showPage(h);
        return ended(b, 'failed', { code: `no-next-step:${pick.why}` });
      }
      const c = pick.control;
      if (pick.kind === 'fill') {
        skip.add(c.ref);
        if (PERSONAL_KEYS.includes(pick.key) && typedNow(c, pick, path)) { back = true; done.push(`${VALUE_WORDS[pick.key]} is in "${c.name}"`); continue; }
        if (PERSONAL_KEYS.includes(pick.key)) { fills.push({ ref: c.ref, label: squash(c.name).slice(0, 60), key: pick.key, value: pick.value, select: !!pick.select }); done.push(`${VALUE_WORDS[pick.key]} goes in "${c.name}" (shown to Ty first)`); continue; }
        const a = await h.runner.act(ob, c, pick.select ? 'select' : 'type', pick.value);
        if (!a.ok) { await showPage(h); return ended(b, 'failed', { code: `fill-${a.code ?? 'failed'}` }); }
        b.trail.push(trailStep(path, 'fill', c, pick.key, null, 'interact'));
        done.push(`typed ${VALUE_WORDS[pick.key]} in "${c.name}"`);
        continue;
      }
      // A press. Commit tier: payment is his; anything else she asks first. Personal values waiting: she asks first.
      if (back && just.control && just.control.role === c.role && just.control.name === squash(c.name)) { await showPage(h); return ended(b, 'failed', { code: 'stuck-on-page' }); }
      // A button whose whole name she cannot read is his: it is not pressed, and it is not called a payment either.
      if (nameCut(c) && !fills.length) { await showPage(h); return ended(b, 'failed', { code: 'name-cut' }); }
      const tier = classifyStep(c, 'press').tier;
      // v6.9 s5: his details are shown and typed on his yes first. A button on their page that is his ("Continue to payment") took the whole
      // page for his, and what he had given was dropped without a word.
      if (tier === 'commit' && takesPayment(c)) return fills.length ? askStep(h, b, ob, null, fills, 'details') : atPayment(h, b, ob);
      // v6.9 s5: the button that reserves is asked about whatever it is called ("Finish"), and so is one whose last press may have been taken.
      if (tier === 'commit' || fills.length || pick.purpose === 'reserve' || squash(c.name).slice(0, 80) === doubted) return askStep(h, b, ob, c, fills, pick.purpose, pick.key);
      const a = await h.runner.act(ob, c, 'press');
      if (!a.ok) { await showPage(h); return notPressed(b, c, a.code); }
      b.trail.push(trailStep(path, 'press', c, pick.key ?? null, pick.purpose, 'interact'));
      if (pick.purpose === 'choose-lot') b.lotPicked = squash(c.context || c.name).slice(0, 60);   // H8: the lot as the page names it
      skip.add(c.ref); done.push(`pressed "${c.name}"`);
    }
    await showPage(h);
    return ended(b, 'failed', { code: 'too-many-steps' });
  }
  /** Stop and ask: that one control (or none), the values he will see typed, and the terms when the page shows them. */
  async function askStep(h, b, ob, control, fills, purpose, key = null) {
    const r = await termsOf(h);
    if (r.ok && r.asksForPayment) return atPayment(h, b, ob, r);   // the safer reading: a page that asks for payment is his
    const terms = r.ok ? r.terms : blankTerms(), withTerms = r.ok && showsTerms(r) && !!control;
    const ctl = control ? { role: control.role, name: squash(control.name).slice(0, 80), ...(control.context ? { context: squash(control.context).slice(0, 60) } : {}), ...(control.visibleName ? { visibleName: control.visibleName, ariaLabel: control.ariaLabel } : {}) } : null;   // v6.9 s6: both names, for whoever judges it again (link-bookings.mjs)
    const shown = fills.map(({ label, key: k, value, select }) => ({ label, key: k, value, ...(select ? { select: true } : {}) }));
    /* v6.9 s5: the button that may have reserved is back, for the same terms. Whether it went through is not known, so it is never asked about a second
       time. One that says it reserves counts wherever it comes back (a form is often shown again at the address it was sent to); a plain "Continue" only on
       its own page, since a site may have one on every step. */
    if (ctl && (b.presses ?? []).some((p) => (p.reserves || (p.final && p.page === pageKey(ob.result.url))) && p.control.role === ctl.role && p.control.name === ctl.name && (p.context ?? '') === (ctl.context ?? '') && sameTerms(p.terms, terms))) {
      await showPage(h); return save({ ...b, control: ctl, state: 'uncertain', code: 'same-page' });
    }
    return save({ ...b, state: withTerms ? 'asking' : 'step', terms, digest: termsDigest(terms, ctl, ob.result.url, shown), control: ctl, purpose: purpose ?? 'continue', ...(key ? { stepKey: key } : {}), fills: shown,
      page: ob.result.url, needs: [], code: null, askedAt: now() });
  }
  /** His payment: she stops, fills nothing in, shows him the page, and keeps the terms it shows. */
  async function atPayment(h, b, ob, read = null) {
    const r = read ?? await termsOf(h);
    await showPage(h);
    return ended(b, 'payment', { terms: r.ok ? r.terms : blankTerms(), control: null, fills: [], page: ob.result.url, digest: '', askedAt: now() });
  }

  /** start {errandId, site?, in, out, inTime?, outTime?, lot?, plate?, goal?, scenario?}: drive to the first stop. One
   *  booking per errand and site (E1). A booking with a press that may have reserved is never started over: it comes back
   *  as it is, with `already` (E2). */
  const start = (args = {}) => serial(async () => {
    const errandId = String(args.errandId ?? '').slice(0, 80), siteId = BOOKING_SITES[args.site] ? args.site : 'practice';
    if (!errandId || !ISO.test(String(args.in)) || !ISO.test(String(args.out))) return { ok: false, code: 422, error: 'A booking needs the errand and both days.' };
    const prev = store.forErrand(errandId, siteId), id = prev?.id ?? bookingIdFor(errandId, siteId);
    // E2: a booking on this site that may have reserved is never started over; the answer says it was already there, so
    // her line is "already reserved", never a new "Reserved".
    if (prev && (prev.finalPressAt || ['uncertain', 'reserved'].includes(prev.state))) return { ok: true, booking: prev, already: true };
    const stays = siteId === 'practice' ? null : egress(); if (stays) return { ok: false, code: 403, error: stays };
    const scenario = BOOKING_SCENARIOS.includes(args.scenario) ? args.scenario : 'book';
    const personal = { ...(prev?.personal ?? {}) };
    const plate = checkValue('plate', args.plate); if (plate) personal.plate = plate;
    const values = { in: args.in, out: args.out, ...(checkValue('inTime', args.inTime) ? { inTime: checkValue('inTime', args.inTime) } : prev?.values?.inTime ? { inTime: prev.values.inTime } : {}),
      ...(checkValue('outTime', args.outTime) ? { outTime: checkValue('outTime', args.outTime) } : prev?.values?.outTime ? { outTime: prev.values.outTime } : {}),
      ...(checkValue('lot', args.lot ?? (siteId === 'practice' ? 'Central' : '')) ? { lot: checkValue('lot', args.lot ?? (siteId === 'practice' ? 'Central' : '')) } : prev?.values?.lot ? { lot: prev.values.lot } : {}) };
    let b = { id, errandId, site: siteId, siteName: BOOKING_SITES[siteId].name, scenario, goal: squash(args.goal).slice(0, 120), values, personal, trail: [], presses: [], state: 'stopped',
      terms: blankTerms(), digest: '', control: null, fills: [], attempts: (prev?.attempts ?? 0) + 1, createdAt: prev?.createdAt ?? now() };
    await release(id);
    const url = await startUrlFor(b);
    if (!url) return { ok: true, booking: save({ ...b, state: 'failed', code: 'no-such-site' }) };
    b = { ...b, origin: new URL(url).origin, page: url };
    let h;
    try { h = await runnerFor(b, url); } catch (e) { return { ok: true, booking: save({ ...b, state: 'failed', code: `browser-${String(e?.code ?? 'failed')}` }) }; }
    const opened = await h.runner.open();
    if (!opened.ok) return { ok: true, booking: save({ ...b, state: 'failed', code: `open-${opened.code ?? 'failed'}` }) };
    return { ok: true, booking: await drive(h, b) };
  });

  /** The step he said yes to, found on the page as it is now: its control, its fields, its terms, and their digest. */
  async function stepNow(h, b) {
    // A page whose address carries its form (a GET result) is loaded again, so a price the site changed since he looked is
    // seen. A page reached by a post is read as it stands: loading it again could send the form a second time.
    let reloaded = false; try { reloaded = !!new URL(b.page).search; } catch { reloaded = false; }
    if (reloaded) { const back = await h.call('navigate', { url: b.page }); if (!back.ok) return { ok: false, code: 'navigate-failed' }; }
    const ob = await h.runner.observe();
    if (!ob.ok) return { ok: false, code: ob.code ?? 'observe-failed' };
    const els = ob.result.elements ?? [];
    const control = b.control ? els.filter((e) => e.role === b.control.role && squash(e.name).slice(0, 80) === b.control.name && (!b.control.context || squash(e.context).slice(0, 60) === b.control.context)) : [];
    if (b.control && control.length !== 1) return { ok: false, code: control.length ? 'control-ambiguous' : 'control-gone', ob };
    const fields = [];
    for (const f of b.fills ?? []) {
      const m = els.filter((e) => !e.excluded && squash(e.name).slice(0, 60) === f.label && ['textbox', 'searchbox', 'combobox'].includes(e.role));
      if (m.length !== 1) return { ok: false, code: 'field-gone', ob };
      fields.push({ ...f, control: m[0] });
    }
    const r = await termsOf(h);
    if (r.ok && r.asksForPayment) return { ok: false, code: 'payment', ob, read: r };
    const terms = r.ok ? r.terms : blankTerms();
    const ctl = b.control ? { role: control[0].role, name: squash(control[0].name).slice(0, 80), ...(control[0].context ? { context: squash(control[0].context).slice(0, 60) } : {}) } : null;
    return { ok: true, ob, control: control[0] ?? null, fields, terms, digest: termsDigest(terms, ctl, ob.result.url, b.fills ?? []) };
  }

  /** yes {id, digest}: his yes to the step with that digest, as it is asked now. Reads the page again; types what he saw, presses once. `still`
   *  (v6.9 s5; the launcher's own caller only, never the route's body): asked as it begins, before anything is typed and before the press. False, or a
   *  stop of his meanwhile: his yes no longer counts, and the step waits as it did. */
  const yes = (args = {}, { still = () => true } = {}) => {
    const id = String(args.id ?? ''), asked = stampOf(store.get(id)); doing.add(id);
    return serial(() => carryOut(args, asked, () => still() && !halted.has(id))).finally(() => doing.delete(id));
  };
  async function carryOut(args, asked, on) {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.state === 'payment') return { ok: false, code: 409, error: 'This step takes payment: it is yours to press.', booking: b };
    if (!['asking', 'step', 'changed'].includes(b.state)) return { ok: false, code: 409, error: `The booking is ${b.state}.`, booking: b };
    if (String(args.digest ?? '') !== b.digest || stampOf(b) !== asked) return { ok: false, code: 409, error: 'That yes was for another step.', booking: b };
    const over = () => ({ ok: false, code: 409, error: 'That yes no longer counts.', booking: store.get(b.id) ?? b });
    if (!on()) return over();
    const h = open.get(b.id);
    if (!h) return { ok: true, booking: save({ ...b, state: 'failed', code: 'page-closed' }) };   // her window closed: start again
    let touching = null;   // the button being pressed, from the moment the page may have taken it
    try {
      const s = await stepNow(h, b);
      if (!s.ok && s.code === 'payment') return { ok: true, booking: await atPayment(h, b, s.ob, s.read) };
      if (!s.ok) { await showPage(h); return { ok: true, booking: save({ ...b, state: 'failed', code: s.code }) }; }
      // Something on the step changed since he saw it: nothing more is typed or pressed; she asks again with it marked.
      const changed = (terms, digest, page, trail = b.trail) => ({ ok: true, booking: save({ ...b, trail, state: 'changed', was: b.terms, changed: changedTerms(b.terms, terms), terms, digest, page, askedAt: now() }) });
      if (s.digest !== b.digest) return changed(s.terms, s.digest, s.ob.result.url);
      const path = pathOf(s.ob.result.url);
      let ob = s.ob;
      const trail = [...(b.trail ?? [])], said = { ...b, approvedDigest: b.digest };   // the step he said yes to, whatever it takes
      for (const f of s.fields) {
        if (!on()) return over();
        const a = await h.runner.act(ob, f.control, f.select ? 'select' : 'type', f.value);
        if (!a.ok) { await showPage(h); return { ok: true, booking: save({ ...b, trail, state: 'failed', code: `fill-${a.code ?? 'failed'}` }) }; }
        trail.push(trailStep(path, 'fill', f.control, f.key, null, 'interact'));
      }
      const just = { path, fields: s.fields, control: s.control ? { role: s.control.role, name: squash(s.control.name) } : null };
      if (!s.control) return { ok: true, booking: await drive(h, { ...said, trail, fills: [] }, just) };
      /* v6.9 s5: looked at again right before the press, always. Cause: a look is good for ten seconds, and where reading the terms took longer every
         press was refused as stale. What she read must still stand on the page, word for word; where it does not, it is read anew. */
      const text = await pageText(h);
      if (text == null || TERM_KEYS.some((k) => s.terms[k] !== NOT_SHOWN && !asWritten(s.terms[k], text))) {
        const r = await termsOf(h), terms = r.ok ? r.terms : blankTerms(), digest = termsDigest(terms, b.control, ob.result.url, b.fills ?? []);
        if (r.ok && r.asksForPayment) return { ok: true, booking: await atPayment(h, { ...b, trail }, ob, r) };
        if (digest !== b.digest) return changed(terms, digest, ob.result.url, trail);
      }
      { const again = await h.runner.observe(); if (!again.ok) return { ok: true, booking: save({ ...b, trail, state: 'failed', code: again.code ?? 'observe-failed' }) }; ob = again; }
      const control = (ob.result.elements ?? []).find((e) => e.role === s.control.role && squash(e.name) === squash(s.control.name) && squash(e.context) === squash(s.control.context)) ?? null;
      if (!control) return { ok: true, booking: save({ ...b, state: 'failed', code: 'control-gone' }) };
      if (!on()) return over();
      // A press on a page that shows the terms (the exact-terms card) is the one that may reserve: a final press.
      const rules = classifyStep(control, 'press'), commit = rules.tier === 'commit' || b.purpose === 'reserve', final = b.state === 'asking' || (b.state === 'changed' && !!b.terms?.total && b.terms.total !== NOT_SHOWN);
      const pressed = trailStep(path, 'press', control, b.stepKey ?? null, b.purpose, commit ? 'commit' : 'interact');
      if (!commit) {
        touching = control;
        const a = await h.runner.act(ob, control, 'press');
        if (!a.ok) { await showPage(h); return { ok: true, booking: notPressed({ ...b, trail }, control, a.code) }; }
        trail.push(pressed);
        return { ok: true, booking: await drive(h, { ...said, trail, fills: [] }, just) };
      }
      // A commit press, once: written down before it happens. If anything goes wrong after this, it is uncertain, never retried.
      trail.push(pressed);
      const at = now(), presses = [...(b.presses ?? []), { at, control: { role: control.role, name: squash(control.name).slice(0, 80) }, context: b.control.context ?? '', page: pageKey(ob.result.url), digest: b.digest, terms: b.terms, final,
        reserves: b.purpose === 'reserve' || (final && rules.rules.some((x) => x.startsWith('name-word:'))) }];
      const pressing = save({ ...b, trail, presses, state: 'uncertain', code: null, pressedAt: at, approvedDigest: b.digest, ...(final ? { finalPressAt: at } : {}) });
      h.armed = b.origin;
      let p;
      try { p = await h.runner.pressApproved(ob, control, { waitMs: pressWaitMs }); } finally { h.armed = null; }
      // v6.9 s5: refused before the page was touched: it was not pressed, and the booking says so. Cause: it was kept as a press that may have reserved,
      // so nothing could go on and she said she had pressed it.
      if (!p.ok && p.code === 'payment-is-his') return { ok: true, booking: await atPayment(h, { ...b, trail: trail.slice(0, -1) }, ob) };
      if (!p.ok && NOTHING_DONE.has(p.code)) { await showPage(h); return { ok: true, booking: notPressed({ ...b, trail: trail.slice(0, -1) }, control, p.code) }; }
      if (!p.ok) return { ok: true, booking: save({ ...pressing, code: p.code ?? 'press-failed' }) };
      if (p.changed === 'none') return { ok: true, booking: save({ ...pressing, state: 'uncertain', code: 'no-answer' }) };
      if (final) {
        const r = await termsOf(h);
        if (r.ok && r.confirmation) { await release(b.id); return { ok: true, booking: ended(pressing, 'reserved', { confirmation: r.confirmation, confirmedBy: 'page', code: null }) }; }
      }
      return { ok: true, booking: await drive(h, { ...pressing, state: 'step', fills: [], code: null }, just) };
    } catch {   // her browser or this Mac failed under it: what is written down stands, and a press that was begun is not called anything else
      const x = store.get(b.id) ?? b;
      return { ok: true, booking: stampOf(x) !== asked ? x : save({ ...x, state: 'failed', code: 'broke', unsure: touching ? squash(touching.name).slice(0, 80) : null }) };
    }
  }

  /** provide {id, values}: values he gave for a `needs` stop (times, the lot, his details), each checked; then on. */
  const provide = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.state !== 'needs') return { ok: false, code: 409, error: `The booking is ${b.state}.`, booking: b };
    const given = args.values && typeof args.values === 'object' ? args.values : {};
    const values = { ...(b.values ?? {}) }, personal = { ...(b.personal ?? {}) }, bad = [];
    for (const k of NEED_KEYS) {
      if (given[k] == null || given[k] === '') continue;
      const v = checkValue(k, given[k]);
      if (!v) { bad.push(k); continue; }
      if (PERSONAL_KEYS.includes(k)) personal[k] = v; else values[k] = v;
    }
    const next = { ...b, values, personal };
    const still = (b.needs ?? []).filter((k) => !(PERSONAL_KEYS.includes(k) ? personal[k] : values[k]));
    if (still.length || bad.length) return { ok: true, booking: save({ ...next, needs: [...new Set([...still, ...bad])], askedAt: now(), code: bad.length ? `unreadable:${bad.join(',')}` : null }) };
    const h = open.get(b.id);
    if (!h) return { ok: true, booking: save({ ...next, state: 'failed', code: 'page-closed' }) };
    return { ok: true, booking: await drive(h, { ...next, needs: [], code: null }) };
  });

  /** goOn {id}: after he signed in himself in her window (or looked at a stop), she reads the page again and goes on. */
  const goOn = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (!['sign-in', 'failed'].includes(b.state) || b.finalPressAt) return { ok: false, code: 409, error: `The booking is ${b.state}.`, booking: b };
    const h = open.get(b.id);
    if (!h) return { ok: false, code: 409, error: 'Her browser is not open on that booking.', booking: b };
    return { ok: true, booking: await drive(h, { ...b, code: null }) };
  });

  /** paid {id}: he paid himself in her window. She reads the confirmation from the page (H6); never presses. */
  const paid = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.state !== 'payment') return { ok: true, booking: b };
    const h = open.get(b.id);
    if (!h) return { ok: true, booking: save({ ...b, code: 'page-closed' }) };
    const r = await termsOf(h);
    if (!r.ok || !r.confirmation) return { ok: true, booking: save({ ...b, paidAt: b.paidAt ?? now(), code: 'no-confirmation-yet' }) };
    await release(b.id);
    const terms = Object.fromEntries(TERM_KEYS.map((k) => [k, r.terms[k] !== NOT_SHOWN ? r.terms[k] : b.terms?.[k] ?? NOT_SHOWN]));
    return { ok: true, booking: ended(b, 'reserved', { paidAt: b.paidAt ?? now(), terms, confirmation: r.confirmation, confirmedBy: 'page', paidBy: 'ty', code: null }) };
  });

  /** email {id, email: {from, subject, date}}: the confirmation email the app matched (sender, subject, date; no body). */
  const email = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    const e = args.email ?? {};
    if (b.state !== 'reserved' || !squash(e.subject) || !squash(e.from)) return { ok: false, code: 409, error: 'No reserved booking to match.', booking: b };
    return { ok: true, booking: save({ ...b, email: { from: squash(e.from).slice(0, 120), subject: squash(e.subject).slice(0, 200), date: squash(e.date).slice(0, 40), matchedAt: now() } }) };
  });

  /** check {id}: a later read. The practice site's bookings page, or the page as it is now. Never presses. */
  const check = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? ''));
    if (!b) return { ok: false, code: 404, error: 'No such booking.' };
    if (b.state !== 'uncertain') return { ok: true, booking: b };
    if (b.site === 'practice') {
      const s = await site(), h = open.get(b.id) ?? await runnerFor(b, `${s.base}/practice/bookings`);
      const went = await h.call('navigate', { url: `${s.base}/practice/bookings` });
      const text = went.ok ? await pageText(h) : null;
      if (text == null) return { ok: true, booking: save({ ...b, checkedAt: now(), code: 'check-failed' }) };
      // The newest booking on the page with these exact terms that no other booking of hers already holds.
      const held = new Set(store.list().filter((x) => x.id !== b.id && x.confirmation).map((x) => x.confirmation));
      const hit = readBookings(text).reverse().find((x) => !held.has(x.confirmation) && x.lot === b.terms.lot && x.in === b.terms.in && x.out === b.terms.out && x.vehicle === b.terms.vehicle);
      await release(b.id);
      return { ok: true, booking: hit ? ended(b, 'reserved', { confirmation: hit.confirmation, confirmedBy: 'later-read', checkedAt: now() }) : save({ ...b, state: 'not-reserved', checkedAt: now() }) };
    }
    const h = open.get(b.id);
    if (!h) return { ok: true, booking: save({ ...b, checkedAt: now(), code: 'page-closed' }) };
    const r = await termsOf(h);
    if (r.ok && r.confirmation) { await release(b.id); return { ok: true, booking: ended(b, 'reserved', { confirmation: r.confirmation, confirmedBy: 'later-read', checkedAt: now() }) }; }
    await showPage(h);
    return { ok: true, booking: save({ ...b, checkedAt: now(), code: 'no-confirmation-on-page' }) };
  });

  /** stop {id}: she stops here (nothing more is typed or pressed). A booking with a press that may have reserved is never called stopped: it is kept as
   *  it is, or, where she was asking about a step after that press (v6.9 s5), as one nobody can tell yet. */
  const stop = (args = {}) => {
    /* v6.9 s7: by its errand and site too (`errandId`, `site`): one that is being opened has told nobody its name, and it has to end before he is asked anything else. */
    const site = BOOKING_SITES[args.site] ? args.site : 'practice', id = String(args.id ?? (args.errandId ? store.forErrand(String(args.errandId), site)?.id ?? bookingIdFor(args.errandId, site) : '')); halted.add(id);
    return serial(async () => {
      halted.delete(id);
      const b = store.get(id);
      if (!b) return { ok: false, code: 404, error: 'No such booking.' };
      await release(b.id);
      if (b.finalPressAt && ['asking', 'step', 'changed', 'needs', 'sign-in'].includes(b.state)) return { ok: true, booking: save({ ...b, state: 'uncertain', code: 'stopped' }) };
      return { ok: true, booking: b.finalPressAt || ['uncertain', 'reserved'].includes(b.state) ? b : save({ ...b, state: 'stopped' }) };
    });
  };
  /** show {id}: bring her browser forward on the page (a payment, a sign-in, a stop).
   *  v6.8.8.10 s4 (A1): at a sign-in, the window must hold the store his "Keep me signed in" asks for NOW. The window was
   *  opened before he could flip it (the card offers it at this moment), so a sign-in made there went into the fresh,
   *  forgotten store and he was signed out again next time. If his choice for this site differs from the window's, the
   *  window is opened again on the same page with the right store before it comes forward (nothing is typed or pressed:
   *  opening a page is a read). Never the practice site, never past a sign-in. */
  const show = (args = {}) => serial(async () => {
    const b = store.get(String(args.id ?? '')); let h = b ? open.get(b.id) : null;
    if (!b || !h) return { ok: false, code: 404, error: 'Her browser is not open on that booking.' };
    if (b.state === 'sign-in' && b.site !== 'practice' && b.origin && h.kept !== (keepSignedIn(b.origin) === true)) {
      let page = b.page; try { if (new URL(page).origin !== b.origin) page = null; } catch { page = null; }
      await release(b.id);
      try { h = await runnerFor({ ...b, page }, page ?? `${b.origin}/`); } catch { return { ok: false, code: 502, error: 'Her browser could not be opened again.' }; }
      const opened = await h.runner.open();
      if (!opened.ok) return { ok: false, code: 502, error: 'Her browser could not open the page again.' };
    }
    const r = await h.call('show', {});
    return r.ok ? { ok: true, booking: b } : { ok: false, code: 502, error: 'Her browser could not be shown.' };
  });
  async function shutdown() { for (const id of [...open.keys()]) await release(id); }
  /** A step on a real site is refused by name while nothing may leave this Mac; the booking stays as it stands. */
  const onSite = (op) => (args = {}, more) => { const b = store.get(String(args.id ?? '')), stays = b && b.site !== 'practice' ? egress() : null; return stays ? Promise.resolve({ ok: false, code: 403, error: stays, booking: b }) : op(args, more); };
  return { start, onChange: (f) => { watchers.add(f); return () => watchers.delete(f); }, yes: onSite(yes), provide: onSite(provide), goOn: onSite(goOn), paid: onSite(paid), email, check: onSite(check), stop, show, /** v6.9 s5: is her window still open on that booking; is a yes to it being carried out now */ isOpen: (id) => open.has(id), underWay: (id) => doing.has(id), get: (id) => store.get(id), list: () => store.list(), playbooks, shutdown, store };
}
