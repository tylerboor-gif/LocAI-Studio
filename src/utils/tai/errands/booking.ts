// ── errands/booking.ts (v6.8.8.6 session 5B, G2) — what she says about a booking, and the card's moments ──
// Host-written from the booking record (scripts/tai-standing/booking.mjs): no model writes a term, a price or a
// confirmation (the reader copies them from the page and the host keeps only what is on it as written). Pure apart from
// the set of bookings whose lot she has already named (said once each).
import { TERM_KEYS, type Booking, type TermKey } from '../standing/client';

export const TERM_WORD: Readonly<Record<TermKey, string>> = Object.freeze({ lot: 'lot', in: 'drop-off', out: 'pick-up', vehicle: 'plate', price: 'price', fees: 'fees', total: 'total', cancelling: 'cancelling' });
/** "Sat, Dec 12, 2026 · 6:00 am" said aloud: "Sat, Dec 12, 2026 at 6:00 am". */
const said = (v: string) => String(v ?? '').replace(/\s·\s/g, ' at ');
/** v6.8.8.6 session 6 (H3): a term the page does not show; never guessed. Mirrors terms-reader.mjs NOT_SHOWN. */
export const NOT_SHOWN = 'not shown';
const shown = (v: string | undefined) => !!v && v !== NOT_SHOWN;
const siteOf = (b: Booking) => b.siteName || 'the practice site';
/** Why she presses, in her words (site-step.mjs PURPOSE_WORDS). */
export const PURPOSE_WORDS: Readonly<Record<string, string>> = Object.freeze({ search: 'to find parking for your dates', 'choose-lot': 'to choose the lot you confirmed', 'choose-time': 'to set the time',
  continue: 'to go on to the next step', details: 'to give the details', reserve: 'to reserve it', guest: 'to go on as a guest, without an account', 'open-list': 'to open a list on the page' });
/** What each value is, said to Ty (site-step.mjs VALUE_WORDS, and booking.mjs needWord). */
export const NEED_WORD: Readonly<Record<string, string>> = Object.freeze({ inTime: 'the time the car goes in', outTime: 'the time the car comes out', lot: 'the lot', plate: 'the licence plate', name: 'your name', email: 'your email', phone: 'your phone number',
  'in-date': 'the day the car goes in', 'out-date': 'the day the car comes out', 'in-time': 'the time the car goes in', 'out-time': 'the time the car comes out' });
const list = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/** H8: the lot she picked, as the page names it, said once per booking. */
const lotSaid = new Set<string>();
export function resetBookingLinesForTests(): void { lotSaid.clear(); }
function lotLine(b: Booking): string {
  if (!b.lotPicked || lotSaid.has(b.id)) return '';
  lotSaid.add(b.id);
  return `I picked ${b.values?.lot ?? 'the lot you confirmed'}, as you confirmed: the page calls it ${b.lotPicked}. `;
}
/** The exact terms in one sentence, then the question (the terms she reads are the terms his spoken yes is for). Terms the
 *  page does not show are named as not shown. */
export function termsSentence(b: Booking): string {
  const t = b.terms;
  const parts = [shown(t.lot) ? said(t.lot).replace(' at ', ', ') : '', shown(t.in) ? `in ${said(t.in)}` : '', shown(t.out) ? `out ${said(t.out)}` : '', shown(t.vehicle) ? `for ${t.vehicle}` : ''].filter(Boolean);
  const money = shown(t.price) && shown(t.fees) ? `${t.price} plus ${t.fees} fees, ${t.total} in all` : `${t.total} in all`;
  const cancel = shown(t.cancelling) ? `, and ${said(t.cancelling).replace(/^Free/, 'it is free to cancel')}` : '';
  const missing = (['lot', 'in', 'out', 'vehicle', 'cancelling'] as const).filter(k => !shown(t[k])).map(k => TERM_WORD[k] === 'cancelling' ? 'the cancelling terms' : `the ${TERM_WORD[k]}`);
  const gap = missing.length ? ` The page doesn't show ${list(missing)}.` : '';
  return `${lotLine(b)}Here's what ${siteOf(b)} shows: ${parts.length ? `${parts.join(', ')}. ` : ''}${money}${cancel}.${gap} Shall I press ${b.control?.name ?? 'it'}?`;
}
/** H1, H4: an ask-first step: what she is about to press and why, and every value of his she will type first. */
export function stepSentence(b: Booking): string {
  const fills = (b.fills ?? []).map(f => `${f.value} into ${f.label}`);
  const typing = fills.length ? `type ${list(fills)}` : '';
  const press = b.control ? `press ${b.control.name}${b.control.context ? ` (${b.control.context})` : ''} ${PURPOSE_WORDS[b.purpose ?? 'continue'] ?? PURPOSE_WORDS.continue}` : '';
  const what = [typing, press].filter(Boolean).join(', then ');
  return `${lotLine(b)}On ${siteOf(b)}, next I'll ${what || 'go on'}. ${b.control ? 'That button needs your yes. ' : ''}Shall I?`.replace(/\s+/g, ' ').trim();
}
/** A term changed since his yes: what changed, then the terms again. */
export function changedSentence(b: Booking): string {
  const what = (b.changed ?? []).filter(k => k !== 'total').map(k => `the ${TERM_WORD[k]} went from ${b.was?.[k] ?? '?'} to ${b.terms[k]}`);
  const total = b.was?.total && b.was.total !== b.terms.total ? `the total is ${b.terms.total} now, not ${b.was.total}` : '';
  const said2 = [...what, total].filter(Boolean);
  return said2.length ? `Something changed since you said yes: ${said2.join(', and ')}. I didn't press anything. Still go ahead${shown(b.terms.total) ? ` at ${b.terms.total}` : ''}?` : `The page changed since you said yes, so I didn't type or press anything. ${b.fills?.length || b.control ? stepSentence(b) : ''}`.trim();
}
/** v6.8.8.6 session 6B (E2): he asked again for a booking this site already holds (reserved, or pressed and not yet known).
 *  Her words for THAT booking, from its record: what is held, its confirmation and terms. Nothing is pressed. */
export function alreadyLine(b: Booking): string {
  const t = b.terms;
  if (b.state !== 'reserved' && b.state !== 'uncertain') return `I already pressed ${b.control?.name ?? 'it'} once on ${siteOf(b)} for this trip, and it ended ${b.state === 'not-reserved' ? 'with no booking on the page' : `as ${b.state}`}${b.code ? ` (${whyWords(b.code)})` : ''}. I won't press it again; my window shows the page.`;
  if (b.state !== 'reserved') return `I already pressed ${b.control?.name ?? 'it'} once on ${siteOf(b)} for this trip and can't tell yet whether it went through, so I won't press it again. It's the same booking however many times I check.`;
  const what = [shown(t.lot) ? said(t.lot).replace(' at ', ', ') : '', shown(t.in) ? `in ${said(t.in)}` : '', shown(t.out) ? `out ${said(t.out)}` : '', shown(t.vehicle) ? `for ${t.vehicle}` : ''].filter(Boolean);
  const money = shown(t.total) ? `, ${t.total} in all` : '';
  const cancel = shown(t.cancelling) ? ` ${said(t.cancelling).replace(/^Free/, 'It is free to cancel')}.` : '';
  return `That's already reserved on ${siteOf(b)}: ${what.length ? what.join(', ') : 'this trip'}${money}. Confirmation ${b.confirmation ?? 'not read'}, read from the page${b.confirmedBy === 'later-read' ? ' when I checked it again' : ''}.${cancel} I didn't press anything again.`.replace(/\s+/g, ' ').trim();
}
/** v6.8.8.10 s4 (Gate A1): why she stopped, in plain words, from the host's code (booking.mjs, step-runner.mjs,
 *  commit-rules.mjs). The code itself stays on the record for Activity and the tests; he never reads "commit-tier".
 *  A code LocAI does not know reads as a plain stop, never as the code. Pure. */
const WHY_WORDS: Readonly<Record<string, string>> = Object.freeze({
  'commit-tier': 'the next button is a final action, so it needs your yes', 'commit-refused': 'that final action needs your yes on its own card',
  'payment-is-his': 'the next step takes payment, so it is yours', payment: 'the next step takes payment, so it is yours',
  'excluded-field': 'that field takes a password, a card or a code, so it is yours', 'sign-in': 'the site wants you signed in',
  'site-changed': 'the page went to another site', 'stale-observation': 'the page changed while I was reading it', 'page-closed': 'my browser window was closed',
  'too-many-steps': 'it took more steps than I allow myself', 'stuck-on-page': 'the page did not move on', 'no-such-site': 'I have no address for that site',
  'control-gone': 'the button I meant is no longer on the page', 'control-ambiguous': 'more than one button matched and I would not guess', 'field-gone': 'a field I meant is no longer on the page',
  'navigate-failed': 'the page would not open', 'extract-failed': 'I could not read the page', 'observe-failed': 'I could not read the page', 'check-failed': 'I could not check the page',
  'no-answer': 'the page did not answer', broke: 'something went wrong on this Mac in the middle of it', 'name-cut': 'the next button\'s name is too long for me to read whole, so it is yours to press; then tell me to go on', 'origin-changed': 'the page went to another site', 'no-confirmation-on-page': 'the page shows no confirmation',
});
export function whyWords(code: string | null | undefined): string {
  const c = String(code ?? '').toLowerCase().trim();
  if (!c) return 'it could not go on';
  if (WHY_WORDS[c]) return WHY_WORDS[c];
  const m = /^(press|fill|open|browser)-(.+)$/.exec(c);   // booking.mjs prefixes the step that failed
  if (m && WHY_WORDS[m[2]]) return WHY_WORDS[m[2]];
  return m?.[1] === 'open' || m?.[1] === 'browser' ? 'my browser could not open the page' : m?.[1] === 'fill' ? 'a value would not go into its field' : m?.[1] === 'press' ? 'the button would not press' : 'it could not go on';
}
/** What she says after a press, a later read, a stop, a step, a value she needs, a sign-in or a payment step. */
export function outcomeLine(b: Booking): string {
  switch (b.state) {
    case 'reserved': return `${shown(b.terms.total) ? `Reserved for ${b.terms.total}` : 'Reserved'}. Confirmation ${b.confirmation}, read from the page${b.confirmedBy === 'later-read' ? ' when I checked it again' : ''}.`;
    case 'uncertain': return `I pressed ${b.control?.name ?? 'it'} once ${b.code === 'same-page' ? 'and the page still shows that step' : b.code === 'stopped' ? 'before it was stopped' : 'and the page didn\'t answer in time'}, so I can't tell yet whether it went through. I won't press it again. It's the same booking however many times I check.`;
    case 'not-reserved': return `I checked the page: it holds no booking for this. I pressed ${b.control?.name ?? 'it'} once and I won't press it again.`;
    case 'payment': return b.code === 'no-confirmation-yet'
      ? 'I don\'t see a confirmation on the page yet. Tell me when the page shows one and I\'ll read it.'
      : `${lotLine(b)}Everything up to payment is done${shown(b.terms.total) ? `: ${b.terms.total}` : ''}. The next step takes payment, so that one is yours. I've filled nothing in; my browser is open on the page for you. Tell me when you've paid and I'll read the confirmation.`;
    case 'changed': return changedSentence(b);
    case 'asking': return termsSentence(b);
    case 'step': return stepSentence(b);
    case 'needs': return `To go on with ${siteOf(b)} I need ${list((b.needs ?? []).map(k => NEED_WORD[k] ?? k))}. ${(b.needs ?? []).length > 1 ? 'What are they?' : 'What is it?'}${b.code?.startsWith('unreadable') ? ' I couldn\'t read that one.' : ''}`;
    case 'sign-in': return `${siteOf(b)} wants you signed in. Sign in yourself in my window; I won't see or type your password. Then tell me to go on.`;
    case 'stopped': return 'Okay, I stopped there. Nothing more was pressed.';
    default:
      // v6.9 s5: never "I didn't press anything" of a press the page may have taken, nor an open window that is closed.
      if (b.code === 'page-closed') return `My window with that booking on ${siteOf(b)} has closed, so I pressed nothing there. Ask me to book it again and I'll open it.`;
      if (b.unsure) return `I tried ${b.unsure} on ${siteOf(b)}, and I can't tell whether the page took it. My window is open on the page.`;
      return `I stopped on ${siteOf(b)}${b.code ? `: ${whyWords(b.code)}` : ''}. ${b.finalPressAt ? `I pressed ${b.control?.name ?? 'the button'} once before that, so look at the page: it may have gone through.` : b.code === 'stuck-on-page' ? 'My window is open on the page.' : "I didn't press anything there; my window is open on the page."}`;
  }
}
/** The card's five moments, from the state. */
export type CardMoment = 'ask' | 'changed' | 'unsure' | 'done' | 'pay' | 'step' | 'needs' | 'sign-in' | 'stopped';
export function momentOf(b: Booking): CardMoment | null {
  // A step that changed before his yes, on a page without terms, is asked again as a step.
  return b.state === 'asking' ? 'ask' : b.state === 'changed' ? (shown(b.terms?.total) ? 'changed' : 'step') : b.state === 'uncertain' ? 'unsure' : b.state === 'reserved' ? 'done' : b.state === 'payment' ? 'pay'
    : b.state === 'step' ? 'step' : b.state === 'needs' ? 'needs' : b.state === 'sign-in' ? 'sign-in' : b.state === 'failed' || b.state === 'stopped' || b.state === 'not-reserved' ? 'stopped' : null;
}
/** The moments that wait on Ty (the popover opens by itself for these and stays until he answers). */
export const WAITING_MOMENTS: readonly CardMoment[] = Object.freeze(['ask', 'changed', 'step', 'needs', 'sign-in', 'pay']);
/** Where each term came from, in one voice (6C, K3g), one short line. v6.8.8.10 s4 (Gate A1): every term on the card is
 *  read from the page (terms-reader.mjs copies it as written), so it says so; what it was matched to follows: the lot he
 *  confirmed (the page's own name for it, `lotPicked`, when she chose it), and the days the errand typed in (from Calendar
 *  or wherever `daysFrom` says, confirmed by him, or given by him). The plate is his. Pure. */
const DAYS_FROM: Readonly<Record<string, string>> = Object.freeze({ calendar: 'Calendar', mail: 'Mail', shelf: 'the Shelf', spotlight: 'your files' });
export function termSource(k: TermKey, confirmedDays: boolean, daysFrom = 'calendar', b?: Pick<Booking, 'lotPicked' | 'values'> | null): string {
  if (k === 'vehicle') return 'from you';
  if (k === 'lot') return b?.lotPicked && b.values?.lot ? 'from the page, matched to your lot' : 'from the page';
  if (k !== 'in' && k !== 'out') return 'from the page';
  if (daysFrom === 'ty') return 'from the page, for the days you gave';
  return `from the page, for the days from ${DAYS_FROM[daysFrom] ?? 'Calendar'}${confirmedDays ? ', confirmed by you' : ''}`;
}
/** v6.8.8.6 session 6C (K3d): an errand's badge and line once it has a booking on the site he chose: that booking's state
 *  there. (The errand's own state says "ready to act" whatever its booking did, so a reserved trip read "Ready to act;
 *  she presses nothing yet" above "Reserved; pressed once".) Pure. */
export function bookingStatus(b: Booking): { word: string; tone: 'neutral' | 'warn' | 'good' | 'bad'; line: string } {
  const on = siteOf(b);
  switch (b.state) {
    case 'reserved': return { word: `Reserved on ${on}`, tone: 'good', line: b.paidAt ? 'you paid' : 'she pressed once' };
    case 'asking': case 'changed': case 'step': return { word: 'Waiting for your yes', tone: 'warn', line: `on ${on}; nothing pressed yet` };
    case 'needs': return { word: 'Waiting for a detail', tone: 'warn', line: `on ${on}; she needs ${list((b.needs ?? []).map(k => NEED_WORD[k] ?? k)) || 'a detail'}` };
    case 'sign-in': return { word: 'Waiting for you to sign in', tone: 'warn', line: `on ${on}, in her window` };
    case 'payment': return { word: 'Stopped at payment', tone: 'warn', line: `on ${on}; payment is yours` };
    case 'uncertain': return { word: 'Not sure it went through', tone: 'neutral', line: `on ${on}; she pressed once and won't press again` };
    case 'not-reserved': return { word: `Not reserved on ${on}`, tone: 'neutral', line: 'the page holds no booking for this' };
    case 'failed': return { word: `Stopped on ${on}`, tone: 'bad', line: 'it did not finish; nothing more was pressed' };
    default: return { word: `Stopped on ${on}`, tone: 'neutral', line: 'nothing more was pressed' };
  }
}
/** The errand's steps once a booking exists (Today and the card's aside): found the trip; found the lot and price; his
 *  approval of the terms; the press; the confirmation read. */
export function bookingSteps(b: Booking | null, /** v6.9 s6: he gave the days himself, so no trip was looked for */ gave = false): Array<{ label: string; state: 'done' | 'now' | 'ahead' }> {
  const labels = [gave ? 'You gave the dates' : 'Found the trip', 'Found the lot and price', 'You approve the terms', 'Reserve', 'Confirmation read'];
  const at = !b ? 1 : b.state === 'asking' || b.state === 'changed' ? 2 : b.state === 'payment' ? 3 : b.state === 'uncertain' ? 3 : b.state === 'reserved' ? 5 : b.state === 'not-reserved' ? 3 : 1;
  return labels.map((label, i) => ({ label, state: i < at ? 'done' : i === at ? 'now' : 'ahead' }));
}
export { TERM_KEYS };
