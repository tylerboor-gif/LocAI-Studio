// ── errands/booking.ts (v6.8.8.6 session 5B, G2) — what she says about a booking, and the card's moments ──
// Host-written from the booking record (scripts/tai-standing/booking.mjs): no model writes a term, a price or a
// confirmation. Pure.
import { TERM_KEYS, type Booking, type TermKey } from '../standing/client';

export const TERM_WORD: Readonly<Record<TermKey, string>> = Object.freeze({ lot: 'lot', in: 'drop-off', out: 'pick-up', vehicle: 'plate', price: 'price', fees: 'fees', total: 'total', cancelling: 'cancelling' });
/** "Sat, Dec 12, 2026 · 6:00 am" said aloud: "Sat, Dec 12, 2026 at 6:00 am". */
const said = (v: string) => String(v ?? '').replace(/\s·\s/g, ' at ');
/** The exact terms in one sentence, then the question (the terms she reads are the terms his spoken yes is for). */
export function termsSentence(b: Booking): string {
  const t = b.terms;
  return `Here's what the practice site shows: ${said(t.lot).replace(' at ', ', ')}, in ${said(t.in)}, out ${said(t.out)}, for ${t.vehicle}. ${t.price} plus ${t.fees} fees, ${t.total} in all, and ${said(t.cancelling).replace(/^Free/, 'it is free to cancel')}. Shall I press ${b.control.name}?`;
}
/** A term changed since his yes: what changed, then the terms again. */
export function changedSentence(b: Booking): string {
  const what = (b.changed ?? []).filter(k => k !== 'total').map(k => `the ${TERM_WORD[k]} went from ${b.was?.[k] ?? '?'} to ${b.terms[k]}`);
  const total = b.was?.total && b.was.total !== b.terms.total ? `the total is ${b.terms.total} now, not ${b.was.total}` : '';
  return `Something changed since you said yes: ${[...what, total].filter(Boolean).join(', and ')}. I didn't press anything. Still reserve it at ${b.terms.total}?`;
}
/** What she says after a press, a later read, a stop or a payment step. */
export function outcomeLine(b: Booking): string {
  switch (b.state) {
    case 'reserved': return `Reserved for ${b.terms.total}. Confirmation ${b.confirmation}, read from the page${b.confirmedBy === 'later-read' ? ' when I checked it again' : ''}.`;
    case 'uncertain': return `I pressed ${b.control.name} once and the page didn't answer in time, so I can't tell yet whether it went through. I won't press it again. Booking ${b.id} is the same one however many times I check.`;
    case 'not-reserved': return `I checked the page: it holds no booking for this. I pressed ${b.control.name} once and I won't press it again.`;
    case 'payment': return `Everything up to payment is done and matches: ${b.terms.total}. The next button takes payment, so that one is yours. I've filled nothing in; my browser is open on the page for you.`;
    case 'changed': return changedSentence(b);
    case 'asking': return termsSentence(b);
    case 'stopped': return 'Okay, I stopped there. Nothing was pressed.';
    default: return `I couldn't get the practice site to the terms${b.code ? ` (${b.code})` : ''}. Nothing was pressed.`;
  }
}
/** The card's five moments, from the state. */
export type CardMoment = 'ask' | 'changed' | 'unsure' | 'done' | 'pay';
export function momentOf(b: Booking): CardMoment | null {
  return b.state === 'asking' ? 'ask' : b.state === 'changed' ? 'changed' : b.state === 'uncertain' ? 'unsure' : b.state === 'reserved' ? 'done' : b.state === 'payment' ? 'pay' : null;
}
/** Where each term came from: the page, Calendar and confirmed, or he told her. */
export function termSource(k: TermKey, confirmedDays: boolean): string {
  return k === 'in' || k === 'out' ? (confirmedDays ? 'Calendar · you confirmed' : 'Calendar') : k === 'vehicle' ? 'you told her' : 'from the page';
}
/** The errand's steps once a booking exists (Today and the card's aside): found the trip; found the lot and price; his
 *  approval of the terms; the press; the confirmation read. */
export function bookingSteps(b: Booking | null): Array<{ label: string; state: 'done' | 'now' | 'ahead' }> {
  const labels = ['Found the trip', 'Found the lot and price', 'You approve the terms', 'Reserve', 'Confirmation read'];
  const at = !b ? 1 : b.state === 'asking' || b.state === 'changed' ? 2 : b.state === 'payment' ? 3 : b.state === 'uncertain' ? 3 : b.state === 'reserved' ? 5 : b.state === 'not-reserved' ? 3 : 2;
  return labels.map((label, i) => ({ label, state: i < at ? 'done' : i === at ? 'now' : 'ahead' }));
}
export { TERM_KEYS };
