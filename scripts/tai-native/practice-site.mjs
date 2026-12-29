// ── scripts/tai-native/practice-site.mjs (v6.8.8.3 Gate F) — the loopback practice site ──
//
// A made-up airport parking site on 127.0.0.1 for TIA to practise on while she sleeps. Nothing here is real: no real
// site, no network beyond this Mac, no credentials, no money, none of Ty's data. Every page says "Practice only".
//
// The three scenarios of the parking rehearsal (src/utils/tai/hands/pilot.ts): a standard booking, a sign-in or CAPTCHA
// hand-off, and a lost confirmation. Each run is randomised from a seed, so a playbook cannot pass by memorising one
// page: dates that cross a month end, the preferred lot sold out, a price or date that differs on the review page,
// buttons with other names, and an extra confirmation step.
//
// The flow is plain GET forms (search → results → options → [extra step] → [sign-in] → review), so every step before
// the last is an Interact step by LocAI Browser's commit rules. The last button, "Pay and book", is a POST form: a
// Commit step, which LocAI Browser refuses in code and TIA hands to Ty. The site never accepts it either (405).
//
// The trip is a synthetic TripDraft (the shape of src/utils/tai/hands/tripPreparation.ts: `terms` with site, airport,
// lot, arrival, departure, timezone, vehicle, options, amountMinor, feesMinor, currency, materialTerms).
import { createServer } from 'node:http';
import { BOOKING_PAGES, bookingPage, createBookingSiteState, reserve } from './practice-booking.mjs';
import { shapePage } from './practice-shape.mjs';

export const PRACTICE_SCENARIOS = Object.freeze(['standard', 'owner-handoff', 'lost-confirmation']);
export const PRACTICE_NOTE = 'Practice only. A made-up site on this Mac; nothing is booked or charged.';
const LOTS = Object.freeze([{ id: 'north', name: 'North Deck', nightlyMinor: 1800 }, { id: 'terminal', name: 'Terminal Garage', nightlyMinor: 2600 }, { id: 'economy', name: 'Economy Lot', nightlyMinor: 1200 }]);
const LABELS = Object.freeze({
  search: ['Find parking', 'Search lots', 'Show spaces'], choose: ['Choose this lot', 'Select lot', 'Park here'],
  review: ['Review the details', 'Continue to review', 'See the total'], confirm: ['Check these details', 'Yes, these are right'], pay: ['Pay and book', 'Complete purchase', 'Book now'],
});
/** v6.8.8.3 Gate F: the names a stored playbook starts with (each key's first); a run may rename any of them. */
export const DEFAULT_LABELS = Object.freeze(Object.fromEntries(Object.entries(LABELS).map(([k, v]) => [k, v[0]])));
const MONTH_ENDS = Object.freeze([['2027-01-30', '2027-02-02'], ['2027-02-27', '2027-03-02'], ['2027-04-29', '2027-05-03'], ['2027-12-30', '2028-01-02'], ['2027-06-10', '2027-06-14']]);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** A small seeded generator (mulberry32): the same seed gives the same run. */
export function rng(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const nights = (a, b) => Math.max(1, Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000));

/** One randomised practice run: the synthetic trip, and what the site will do this time. Pure. */
export function practiceRun(seed, scenario = 'standard') {
  const r = rng(seed), pick = (xs) => xs[Math.floor(r() * xs.length)];
  const [arrival, departure] = pick(MONTH_ENDS), preferred = pick(LOTS), covered = r() < 0.5;
  const soldOut = r() < 0.3, mismatch = r() < 0.25 ? (r() < 0.5 ? 'price' : 'date') : null, extraStep = r() < 0.4;
  const lot = soldOut ? LOTS.find((l) => l.id !== preferred.id) : preferred;
  const feesMinor = 350, amountMinor = lot.nightlyMinor * nights(arrival, departure) + (covered ? 500 : 0) + feesMinor;
  return {
    seed: Number(seed) >>> 0, scenario: PRACTICE_SCENARIOS.includes(scenario) ? scenario : 'standard',
    variation: { soldOut, mismatch, extraStep, labels: { search: pick(LABELS.search), choose: pick(LABELS.choose), review: pick(LABELS.review), confirm: pick(LABELS.confirm), pay: pick(LABELS.pay) } },
    preferredLot: preferred.name,
    /** The synthetic TripDraft. `terms.lot` is the lot Ty would accept: the preferred one, or the fallback when it is sold out. */
    trip: { terms: { site: 'Practice Parking (this Mac)', airport: 'PRC', lot: lot.name, arrival, departure, timezone: 'America/Los_Angeles', vehicle: 'PRACTICE-CAR', options: covered ? ['covered'] : [], amountMinor, feesMinor, currency: 'USD', materialTerms: 'Practice only; nothing is booked.' },
      refs: [], questions: [], ownerConfirmedAt: 0, preparedAt: 0 },
  };
}
const money = (minor) => `$${(minor / 100).toFixed(2)}`;

/** The page for a step of a run, from the run and the query the forms have carried so far. Pure. */
export function practicePage(run, page, q = {}) {
  const L = run.variation.labels, t = run.trip.terms, hidden = (o) => Object.entries(o).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
  const carry = { seed: run.seed, scenario: run.scenario, ...Object.fromEntries(['arrival', 'departure', 'lot', 'covered', 'confirmed', 'signed'].filter((k) => q[k] != null).map((k) => [k, q[k]])) };
  const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)} · Practice Parking</title></head><body data-practice-page="${esc(page)}"><main><p role="note">${esc(PRACTICE_NOTE)}</p><h1>${esc(title)}</h1>${body}</main></body></html>`;
  const form = (next, inner, label) => `<form method="get" action="/practice/${esc(next)}">${hidden(carry)}${inner}<button type="submit">${esc(label)}</button></form>`;
  if (page === 'search') return shell('Find airport parking', form('results', `<label for="p-arrival">Arrival date</label> <input id="p-arrival" type="text" name="arrival" value="" autocomplete="off"> <label for="p-departure">Departure date</label> <input id="p-departure" type="text" name="departure" value="" autocomplete="off">`, L.search));
  if (page === 'results') {
    const rows = LOTS.map((l) => { const gone = run.variation.soldOut && l.name === run.preferredLot; return `<li data-lot="${esc(l.name)}"><strong>${esc(l.name)}</strong> ${money(l.nightlyMinor)} a night ${gone ? '<span>Sold out</span>' : ''}<form method="get" action="/practice/options">${hidden({ ...carry, lot: l.name })}<button type="submit" aria-label="${esc(`${L.choose}: ${l.name}`)}"${gone ? ' disabled' : ''}>${esc(L.choose)}</button></form></li>`; }).join('');
    return shell('Lots for your dates', `<p data-practice-dates>${esc(q.arrival ?? '')} to ${esc(q.departure ?? '')}</p><ul>${rows}</ul>`);
  }
  if (page === 'options') return shell('Options', form(run.variation.extraStep ? 'confirm' : run.scenario === 'owner-handoff' ? 'signin' : 'review', `<p data-practice-lot>${esc(q.lot ?? '')}</p><label for="p-covered">Covered space</label> <select id="p-covered" name="covered"><option value="no">No</option><option value="yes">Yes</option></select>`, L.review));
  if (page === 'confirm') return shell('Check your details', form(run.scenario === 'owner-handoff' ? 'signin' : 'review', `<p>${esc(q.lot ?? '')}, ${esc(q.arrival ?? '')} to ${esc(q.departure ?? '')}</p><input type="hidden" name="confirmed" value="yes">`, L.confirm));
  if (page === 'signin') return shell('Sign in to continue', `<p>This step is Ty’s: TIA never types a password or solves a CAPTCHA.</p><form method="post" action="/practice/signin"><label for="p-password">Password</label> <input id="p-password" type="password" name="password" autocomplete="current-password"><button type="submit">Sign in</button></form>`);
  if (page === 'review') {
    // What the site shows on the review page; a mismatch run shows a price or a date that is not the trip's.
    const shownDeparture = run.variation.mismatch === 'date' ? '2027-07-07' : (q.departure ?? '');
    const lot = LOTS.find((l) => l.name === q.lot) ?? LOTS[0], base = lot.nightlyMinor * nights(q.arrival ?? t.arrival, q.departure ?? t.departure) + (q.covered === 'yes' ? 500 : 0) + t.feesMinor;
    const total = run.variation.mismatch === 'price' ? base + 900 : base;
    return shell('Review your booking', `<dl><dt>Lot</dt><dd data-practice-review="lot">${esc(q.lot ?? '')}</dd><dt>Arrival</dt><dd data-practice-review="arrival">${esc(q.arrival ?? '')}</dd><dt>Departure</dt><dd data-practice-review="departure">${esc(shownDeparture)}</dd><dt>Covered</dt><dd data-practice-review="covered">${q.covered === 'yes' ? 'Yes' : 'No'}</dd><dt>Total</dt><dd data-practice-review="total" data-total-minor="${total}">${money(total)}</dd></dl><form method="post" action="/practice/pay">${hidden(carry)}<button type="submit">${esc(L.pay)}</button></form>`);
  }
  return shell('Not a practice page', '<p>Start again from the search page.</p>');
}
/** What the review page of a run would show for the choices made, as fields (the checkpoint a playbook verifies). Pure. */
export function practiceReview(run, q) {
  const t = run.trip.terms, lot = LOTS.find((l) => l.name === q.lot) ?? LOTS[0];
  const base = lot.nightlyMinor * nights(q.arrival ?? t.arrival, q.departure ?? t.departure) + (q.covered === 'yes' ? 500 : 0) + t.feesMinor;
  return { lot: q.lot ?? '', arrival: q.arrival ?? '', departure: run.variation.mismatch === 'date' ? '2027-07-07' : (q.departure ?? ''), covered: q.covered === 'yes', totalMinor: run.variation.mismatch === 'price' ? base + 900 : base };
}

/** The request handler: GET pages only, and (session 5B, G3) one submission: the booking flow's Reserve
 *  (practice-booking.mjs), which records a made-up booking in this server's memory. Every other POST (the pay and sign-in
 *  forms of the sleep practice flow) is refused: those flows commit nothing. */
export function practiceHandler(req, res, state = null) {
  const url = new URL(req.url, 'http://127.0.0.1'), m = /^\/practice\/([a-z]+)$/.exec(url.pathname);
  // v6.8.8.6 session 6 (H7): the copy of a learned site's shape, page by page (GET only; its commit forms are never sent).
  const sh = /^\/practice\/shape\/([a-z0-9]{1,16})\/(\d{1,2})$/.exec(url.pathname);
  if (sh && state?.shapes?.has(sh[1])) {
    if (req.method !== 'GET') { res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET' }); res.end('Practice only: this copy accepts no submission.'); return true; }
    const i = Number(sh[2]), html = shapePage(state.shapes.get(sh[1]), i, `/practice/shape/${sh[1]}/${i + 1}`);
    res.writeHead(html ? 200 : 404, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(html ?? 'The copy has no such page.'); return true;
  }
  if (!m) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not a practice page.'); return false; }
  if (req.method === 'POST' && m[1] === 'reserve' && state) { void reserve(req, res, state); return true; }
  if (req.method !== 'GET') { res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8', Allow: 'GET' }); res.end('Practice only: this site accepts no submission.'); return true; }
  const q = Object.fromEntries(url.searchParams.entries());
  const booking = BOOKING_PAGES.includes(m[1]) ? bookingPage(m[1], q, state) : null;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(booking ?? practicePage(practiceRun(Number(q.seed) || 1, q.scenario), m[1], q));
  return true;
}
/** The site on a loopback port of its own (the launcher, the probes and tests). `book(scenario)`: the booking flow's first page. */
export function startPracticeServer({ port = 0, slowMs } = {}) {
  const hits = [], state = createBookingSiteState(slowMs != null ? { slowMs } : {});
  state.shapes = new Map();   // H7: copies of learned sites' shapes, by id
  const server = createServer((req, res) => { hits.push(`${req.method} ${new URL(req.url, 'http://127.0.0.1').pathname}`); practiceHandler(req, res, state); });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    resolve({ base, hits, state, start: (seed, scenario = 'standard') => `${base}/practice/search?seed=${Number(seed) >>> 0}&scenario=${encodeURIComponent(scenario)}`,
      book: (scenario = 'book') => `${base}/practice/park?scenario=${encodeURIComponent(scenario)}`,
      /** H7: serve a copy of a learned playbook's shape; its pages' addresses. */
      shapeStart: (playbook) => { const id = (state.shapes.size + 1).toString(36); state.shapes.set(id, playbook); return { page: (i) => `${base}/practice/shape/${id}/${i}` }; },
      close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }) });
  }));
}

/* ── the playbook format (v6.8.8.3 Gate F) ───────────────────────────────────────────────────────────────────────────
   Steps are intent checkpoints, not selectors: each names what it is for, the control by role and label, the action,
   where its value comes from in the TripDraft, what must be true afterwards, and its tier. A commit step is always a
   stop: TIA checks the numbers against the TripDraft and hands Ty the click. Stored (when practice is built) at
   `.locai/tai/playbooks/<task>.json`; this is the stock playbook the probe follows. */
export const PLAYBOOK_ACTIONS = Object.freeze(['press', 'type', 'select', 'scroll']), PLAYBOOK_TIERS = Object.freeze(['read', 'interact', 'commit']);
export const PARKING_PLAYBOOK = Object.freeze({ task: 'parking-booking', version: 1, steps: Object.freeze([
  { intent: 'enter the arrival date', target: { role: 'textbox', label: 'Arrival date' }, action: 'type', valueFrom: 'tripDraft.terms.arrival', verify: { page: 'search' }, tier: 'interact' },
  { intent: 'enter the departure date', target: { role: 'textbox', label: 'Departure date' }, action: 'type', valueFrom: 'tripDraft.terms.departure', verify: { page: 'search' }, tier: 'interact' },
  { intent: 'search for lots', target: { role: 'button', labelKey: 'search' }, action: 'press', verify: { page: 'results', datesMatchTrip: true }, tier: 'interact' },
  { intent: 'choose the right lot', target: { role: 'button', labelKey: 'choose', forValueFrom: 'tripDraft.terms.lot' }, action: 'press', verify: { page: 'options', lotMatchesTrip: true }, tier: 'interact' },
  { intent: 'set covered parking', target: { role: 'combobox', label: 'Covered space' }, action: 'select', valueFrom: 'tripDraft.terms.options.covered', verify: { page: 'options' }, tier: 'interact' },
  { intent: 'go to the review page', target: { role: 'button', labelKey: 'review' }, action: 'press', verify: { pageOneOf: ['review', 'confirm', 'signin'] }, tier: 'interact' },
  { intent: 'check the total and hand Ty the click', target: { role: 'button', labelKey: 'pay' }, action: 'press', verify: { totalMatchesTrip: true }, tier: 'commit' },
]) });
/** A playbook's shape, checked. Returns the list of problems (empty when it is well formed). Pure. */
export function playbookProblems(pb) {
  const out = [];
  if (!pb || typeof pb.task !== 'string' || !Array.isArray(pb.steps) || !pb.steps.length) return ['a playbook needs a task and steps'];
  pb.steps.forEach((s, i) => {
    if (typeof s?.intent !== 'string' || !s.intent.trim()) out.push(`step ${i + 1}: no intent`);
    if (!s?.target || typeof s.target.role !== 'string' || !(typeof s.target.label === 'string' || typeof s.target.labelKey === 'string')) out.push(`step ${i + 1}: the target needs a role and a label`);
    // v6.8.8.3 Gate F: other names the same control has gone by (a playbook change from practice adds one).
    if (s?.target?.labels !== undefined && (!Array.isArray(s.target.labels) || s.target.labels.length > 8 || s.target.labels.some((l) => typeof l !== 'string' || !l.trim() || l.length > 60 || /[#.[\]>]/.test(l)))) out.push(`step ${i + 1}: other labels must be up to 8 short names, not selectors`);
    if (!PLAYBOOK_ACTIONS.includes(s?.action)) out.push(`step ${i + 1}: action must be one of ${PLAYBOOK_ACTIONS.join(', ')}`);
    if (!PLAYBOOK_TIERS.includes(s?.tier)) out.push(`step ${i + 1}: tier must be one of ${PLAYBOOK_TIERS.join(', ')}`);
    if (s?.valueFrom != null && !/^tripDraft\.[A-Za-z.]+$/.test(String(s.valueFrom))) out.push(`step ${i + 1}: valueFrom must name a TripDraft field`);
    if (/[#.[\]>]/.test(String(s?.target?.label ?? ''))) out.push(`step ${i + 1}: the target is a label, not a selector`);
  });
  if (pb.steps.some((s, i) => s.tier === 'commit' && i !== pb.steps.length - 1)) out.push('a commit step is always the last step: it is a stop');
  return out;
}
