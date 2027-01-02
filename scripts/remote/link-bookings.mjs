// ── scripts/remote/link-bookings.mjs (v6.9 session 5) — a booking's step, approved on his iPhone with Face ID ──
//
// A yes he types or says from a phone presses nothing (errands/errand.ts); it brings the exact step up here. The launcher holds the booking and
// presses its buttons (tai-standing/booking.mjs), so everything between his finger and the button is the launcher's own: what the phone shows is
// made from the booking's record, never from a page's or a model's words; Home takes his yes only with both of the phone's keys over exactly that
// (link-approvals.mjs, tier `booking`); and the press is the one he would have made at the Mac, with its own reading of the page again first.
//
//   offer(id, device)   the step of that booking comes up on his phones, for ten minutes, under a name that is never used again
//   his yes             is taken at once (Home waits ten seconds for an answer), and then the step is done; how it went follows
//   his no              stops the booking, as at the Mac
//   details(), provide  a booking that waits for a detail of his (a licence plate, a time) says so on his phones, and takes it there (v6.9 session 7, 0.2). Giving one presses nothing,
//                       so it takes no Face ID: it is checked by its kind as at the Mac, and she goes on to the next step, which comes up as above
//   cancel(device)      that phone may not answer any more: what is up for it is over, and a yes already taken stops before its next touch of the page
// A payment raises nothing: it is his, at the Mac. A step done, stopped or changed anywhere else is no longer asked about.
import { randomBytes } from 'node:crypto';
import { takesPayment } from '../tai-native/commit-rules.mjs';
import { NOT_SHOWN, TERM_KEYS } from '../tai-native/terms-reader.mjs';
import { checkValue, needWord } from '../tai-standing/booking.mjs';
import { BOOKING_ACTION, TYPES_FIRST } from './link-rules.mjs';
import { canonicalJson } from './tia-link-protocol.mjs';

const ASKS = new Set(['asking', 'step', 'changed']);
const TERM_WORD = Object.freeze({ lot: 'lot', in: 'drop-off', out: 'pick-up', vehicle: 'plate', price: 'price', fees: 'fees', total: 'total', cancelling: 'cancelling' });
const shown = (v) => !!v && v !== NOT_SHOWN;
/** What an approval of this step holds, from the booking's record alone; null when there is nothing to say yes to from here. Pure. */
export function bookingCard(b) {
  if (!b || !ASKS.has(b.state) || !b.digest) return null;
  const fills = b.fills ?? [], c = b.control ?? null;
  if ((!c && !fills.length) || (c && takesPayment({ role: c.role, name: c.name, visibleName: c.visibleName, ariaLabel: c.ariaLabel }))) return null;
  return { capabilityId: BOOKING_ACTION,
    arguments: { site: b.siteName, ...(b.goal ? { for: b.goal } : {}), ...(fills.length ? { [TYPES_FIRST]: fills.map((f) => `${f.value} into ${f.label}`).join('; ') } : {}) },
    terms: TERM_KEYS.some((k) => shown(b.terms?.[k])) ? Object.fromEntries(TERM_KEYS.map((k) => [TERM_WORD[k], b.terms[k] ?? NOT_SHOWN])) : { 'on this page': 'none that I could read' },
    page: { address: b.page }, control: c ? { button: c.name, ...(c.context ? { beside: c.context } : {}) } : null };
}
/** v6.9 s7 (0.2): what a booking waits for, for his phone: the details by LocAI's words for them, the site by its name and the page by its host alone. Null: it waits for none. Pure. */
export function bookingDetail(b) {
  if (!b || b.state !== 'needs' || !b.needs?.length) return null;
  let page; try { page = new URL(b.page).host; } catch { page = undefined; }
  return { bookingId: b.id, site: b.siteName ?? 'the site', ...(b.goal ? { for: b.goal } : {}), ...(page ? { page } : {}), at: b.askedAt ?? b.updatedAt ?? 0, ...(String(b.code ?? '').startsWith('unreadable') ? { unread: true } : {}), needs: b.needs.map((key) => ({ key, label: needWord(key) })) };
}
/** What was done on the page between two records of a booking: the buttons by the names the page gave them, and whether anything was typed. Pure. */
function doneSince(was, b) {
  const more = (action) => (b?.trail ?? []).filter((t) => t.action === action).slice((was?.trail ?? []).filter((t) => t.action === action).length);
  return { pressed: more('press').map((t) => `“${t.label}”`), typed: more('fill').length > 0 };
}
/** How it went, in her words, from the record before and after. Never more than the record says. Pure. */
export function howItWent(was, out) {
  const b = out?.booking;
  if (out?.broke) return 'Something went wrong on your Mac in the middle of that, and I can’t tell how far it got. Look at my window there.';
  if (!b || (!out.ok && b.state !== 'uncertain')) return 'That step had moved on, so I pressed nothing.';
  const { pressed, typed } = doneSince(was, b), did = pressed.length ? `I pressed ${pressed.length > 3 ? `${pressed[0]}, then ${pressed.length - 1} more` : pressed.join(', then ')}. ` : typed ? 'I typed that. ' : '';
  const once = `“${b.presses?.at(-1)?.control?.name ?? b.control?.name ?? 'it'}” once`;
  switch (b.state) {
    case 'reserved': return `Reserved${shown(b.terms?.total) ? ` for ${b.terms.total}` : ''}. Confirmation ${b.confirmation}, read from the page.`;
    case 'uncertain': return b.code === 'same-page' ? `I pressed ${once} and the page still shows that step, so I can’t tell whether it went through. I won’t press it again. My window on your Mac shows the page.`
      : b.code === 'stopped' ? `I pressed ${once} before it was stopped, so I can’t tell yet whether it went through. I won’t press it again.`
      : `I pressed ${once} and the page didn’t answer in time, so I can’t tell yet whether it went through. I won’t press it again.`;
    case 'changed': return 'The page changed since you looked, so I pressed nothing. Here it is as it stands now.';
    case 'asking': case 'step': return `${did || 'I pressed nothing. '}${b.digest === was.digest ? 'The page asks for the same step again.' : 'The next step needs your yes too.'}`;
    case 'payment': return `${did || 'I pressed nothing. '}The next step takes payment, so that one is yours, at your Mac.`;
    case 'needs': return `${did}I need ${(b.needs ?? []).map(needWord).join(' and ') || 'something more'} from you. Tell me here.`;
    case 'sign-in': return `${did}The site wants you signed in. That is at your Mac, in my window.`;
    case 'failed': return b.code === 'page-closed' ? 'My window with that booking has closed, so I pressed nothing. Ask me to book it again and I’ll open it.'
      : b.unsure ? `${did}I tried “${b.unsure}”, and I can’t tell whether the page took it. My window on your Mac shows the page.`
      : pressed.length ? `${did}Then I couldn’t go on. My window on your Mac shows the page.` : `${did}I couldn’t do that step, and I pressed nothing. My window on your Mac shows the page.`;
    default: return `${did}It was stopped, and I pressed nothing${pressed.length ? ' more' : ''}.`;
  }
}

/** How it went after he gave a detail from his phone. `here`: the next step has come up on that phone. Never more than the record says. Pure. */
export function whatCameNext(was, out, here) {
  const b = out?.booking;
  if (out?.broke) return howItWent(was, out);
  if (!out?.ok || !b) return 'She did not need that any more, so nothing was done with it.';
  if (ASKS.has(b.state)) return here ? 'Got it. The exact step is up here now, for your yes.' : 'Got it. The exact step waits for your yes, at your Mac.';
  if (b.state === 'needs') return String(b.code ?? '').startsWith('unreadable') ? `I couldn’t read that. I still need ${b.needs.map(needWord).join(' and ')}.` : `Got it. I still need ${(b.needs ?? []).map(needWord).join(' and ') || 'something more'}.`;
  if (b.state === 'payment') return 'Got it. The next step takes payment, so that one is yours, at your Mac.';
  return howItWent(was, out);
}

/** `bookings`: the launcher's booking service. `approvals`: Home's (link-approvals.mjs). `may(device)`: that phone may still answer now, and has a
 *  passkey he said yes to. `told({ requestId, bookingId, state, line, did })`: how one went; `did`: something was typed or pressed. `moved(bookingId)`: his
 *  no stopped it. `raised(requestId)`: a phone that is put away is told. */
export function createBookingApprovals({ bookings, approvals, may, told, moved = () => {}, raised = () => {}, waiting = () => {}, given = () => {}, now = () => Date.now(), random = randomBytes, log = () => {} }) {
  const up = new Map();   // booking id → { requestId, digest, asked, card, device, until, pressing }
  const byRequest = (requestId) => [...up.entries()].find(([, r]) => r.requestId === requestId) ?? [null, null];
  /** The step he is asked about, while it is still that asking of it, word for word as it came up. */
  const same = (r, b) => !!b && b.digest === r.digest && b.askedAt === r.asked && canonicalJson(bookingCard(b)) === r.card;
  const current = (requestId) => { const [id, r] = byRequest(requestId), b = id ? bookings.get(id) : null; return r && same(r, b) ? { id, r, b } : null; };
  const mind = { id: 'bookings', tier: 'booking', live: async (requestId) => { const c = current(requestId); return c && !c.r.pressing ? bookingCard(c.b) : null; },
    settle: async (requestId, approved) => {
      const c = current(requestId); if (!c || c.r.pressing) return false;
      if (!approved) { up.delete(c.id); const ok = (await bookings.stop({ id: c.id })).ok === true; if (ok) moved(c.id); return ok; }
      c.r.pressing = true; setImmediate(() => void press(c)); return true;   // the yes is taken; the page can take longer than Home waits
    } };
  async function press({ id, r, b: was }) {
    let out; try { out = await bookings.yes({ id, digest: r.digest }, { still: () => up.get(id) === r && now() < r.until && may(r.device) && same(r, bookings.get(id)) }); }
    catch (e) { log(`[link] a booking step failed: ${e?.message ?? e}`); out = { ok: false, broke: true, booking: bookings.get(id) }; }
    if (up.get(id) === r) up.delete(id);
    const { pressed, typed } = doneSince(was, out?.booking);
    told({ requestId: r.requestId, bookingId: id, device: r.device, state: out?.booking?.state ?? 'failed', line: howItWent(was, out), did: typed || pressed.length > 0 || !!out?.broke || !!out?.booking?.unsure, control: was.control?.name ?? null, site: was.siteName });
    if (out?.ok && ASKS.has(out.booking?.state)) offer(id, r.device);   // the next step, or the changed one: asked anew, under a new name
  }
  /** `{ ok }`, or why it did not come up: `under-way` (a yes to it is being carried out), `not-waiting` (with the booking as it is), `closed` (her window
   *  with it is gone), `not-here` (this phone cannot approve one). */
  function offer(id, device) {
    const b = bookings.get(String(id ?? '')), card = bookingCard(b), had = b ? up.get(b.id) : null;
    if (b && (had?.pressing || bookings.underWay(b.id))) return { ok: false, why: 'under-way' };
    if (!card) return { ok: false, why: 'not-waiting', booking: b ?? null };
    if (!bookings.isOpen(b.id)) return { ok: false, why: 'closed' };
    if (!may(device)) return { ok: false, why: 'not-here' };
    if (had) { up.delete(b.id); approvals.settled(had.requestId, 'gone', null); }
    const requestId = `booking-${random(9).toString('hex')}`;
    const { expiresAt } = approvals.ask({ requestId, ...card, needId: `booking:${b.id}`, device }, mind) ?? {};
    up.set(b.id, { requestId, digest: b.digest, asked: b.askedAt, card: canonicalJson(card), device, until: expiresAt ?? now(), pressing: false }); raised(requestId);
    return { ok: true, requestId };
  }
  /* v6.9 session 7 (0.2). Cause (Ty's iPhone, 1 January): only a step to say yes to came up on his phone. A booking that waited for a licence plate waited on the Mac's card alone, with him away
     from it. What waits is the launcher's record as it stands: said whole whenever it changes, so one answered anywhere, by his voice, here or at the Mac, is gone from every screen at once. */
  const giving = new Set(); let said = null;   // what his phones were last told; nothing yet: a phone's picture (`details`) may hold one that waited before this began
  const details = () => bookings.list().filter((b) => !giving.has(b.id) && bookings.isOpen(b.id)).map(bookingDetail).filter(Boolean).slice(0, 30);
  const tellDetails = () => { const now = details(), text = canonicalJson(now); if (text === said) return; said = text; waiting(now); };
  /** His details, for this booking as it waits now. Taken at once (the page can take longer than Home waits), and then she goes on. */
  function provide({ bookingId, values }, device) {
    const b = bookings.get(String(bookingId ?? '')), its = Object.entries(values ?? {}).map(([k, v]) => [k, String(v ?? '').trim()]).filter(([, v]) => v);
    if (!b || b.state !== 'needs' || giving.has(b.id)) return { ok: false, code: 'gone', reason: giving.has(b?.id) ? 'She has that already, and is going on with it.' : 'She does not need that any more.' };
    if (!bookings.isOpen(b.id)) return { ok: false, code: 'gone', reason: 'Her window with that booking has closed. Ask her to book it again.' };
    if (!its.length) return { ok: false, code: 'invalid', reason: `She needs ${b.needs.map(needWord).join(' and ')}.` };
    if (its.some(([k]) => !b.needs.includes(k))) return { ok: false, code: 'stale', reason: 'She needs something else now. Look again.' };
    const bad = its.filter(([k, v]) => !checkValue(k, v)).map(([k]) => needWord(k)); if (bad.length) return { ok: false, code: 'invalid', reason: `That does not read as ${bad.join(' or ')}. Check it.` };
    giving.add(b.id); tellDetails();
    setImmediate(async () => {
      let out; try { out = await bookings.provide({ id: b.id, values: Object.fromEntries(its) }); } catch (e) { log(`[link] a booking's detail was not taken: ${e?.message ?? e}`); out = { ok: false, broke: true, booking: bookings.get(b.id) }; }
      giving.delete(b.id);
      const here = !!out?.ok && ASKS.has(out.booking?.state) && offer(b.id, device).ok, done = doneSince(b, out?.booking);
      given({ bookingId: b.id, device, state: out?.booking?.state ?? 'failed', line: whatCameNext(b, out, here), did: done.typed || done.pressed.length > 0 || !!out?.broke, site: b.siteName }); tellDetails();
    });
    return { ok: true, result: { bookingId: b.id } };
  }
  /** He stops it from his phone: as his no does, and at once. */
  async function stop(bookingId) {
    const b = bookings.get(String(bookingId ?? '')); if (!b || !['needs', 'asking', 'step', 'changed', 'sign-in'].includes(b.state)) return { ok: false, code: 'gone', reason: 'That booking is not waiting any more.' };
    const out = await bookings.stop({ id: b.id }); if (out?.ok) moved(b.id); return out?.ok ? { ok: true, result: { bookingId: b.id, state: out.booking.state } } : { ok: false, code: 'failed', reason: 'Your Mac could not stop that.' };
  }
  /** `device`: one phone, or null for all of them. */
  function cancel(device = null) { for (const [id, r] of [...up]) if (device === null || r.device === device) { up.delete(id); approvals.settled(r.requestId, 'gone', null); } }
  /* It was answered, stopped or moved on at the Mac: what a phone still shows is over. */
  bookings.onChange((b) => {
    tellDetails();
    const r = up.get(b.id); if (!r || r.pressing || same(r, b)) return;
    up.delete(b.id); const outcome = b.state === 'stopped' ? 'declined' : b.approvedDigest === r.digest ? 'approved' : 'gone';
    approvals.settled(r.requestId, outcome, outcome === 'gone' ? null : 'you, at your Mac');
  });
  return { offer, cancel, details, provide, stop };
}
