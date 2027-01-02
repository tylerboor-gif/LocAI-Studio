// ── standing/needs.ts (v6.8.8.12 session 1, A3) — TIA's side of "Needs Ty" (utils/needsTy.ts) ──
//
// What a booking or an automation's held action says while it waits for him, in one line, and where it is. Noted by the two
// clients that read them (standing/client.ts, triggers/client.ts), on the read or the answer itself, so a need goes with
// the answer that settles it. An action waiting on its card is noted by the dispatcher (capabilities/dispatch.ts).
import type { Booking, BookingSite, BookingState, Errand } from './client';
import type { TriggerPending } from '../triggers/client';
import { clearNeed, emitNeed, syncNeeds, type NeedInput } from '../../needsTy';

/** The states in which a booking waits for him (errands/booking.ts WAITING_MOMENTS, by the launcher's own state). */
const BOOKING_WAITS: Partial<Record<BookingState, string>> = {
  asking: 'is ready for your yes', step: 'needs your yes for its next step', needs: 'needs something from you', 'sign-in': 'needs you to sign in',
  changed: 'changed since you looked: it asks you again', payment: 'is at the payment, which is yours to do',
};
export function bookingNeed(b: Pick<Booking, 'id' | 'state' | 'site' | 'siteName'> & { errandId?: string }): NeedInput | null {
  const waits = BOOKING_WAITS[b.state];
  return waits ? { id: `booking:${b.id}`, kind: 'booking', urgency: 'now', line: `The booking at ${b.siteName || (b.site === 'parkrdu' ? 'ParkRDU' : 'the practice site')} ${waits}.`, target: { space: 'hub', view: 'tai-today', id: b.id }, ...(b.errandId ? { about: `errand:${b.errandId}` } : {}) } : null;
}
/** v6.9 s6 (C1): the bookings known here to be made, each with its site, so that what she says of one is not called untrue in a conversation it was not made in. */
const made = new Map<string, BookingSite>(), noteMade = (b: Booking) => { if (b.state === 'reserved') made.set(b.id, b.site ?? 'practice'); else made.delete(b.id); };
/** Is one of his bookings known to be made, on this site when one is named? */
export const bookingMadeKnown = (site?: BookingSite | null): boolean => (site ? [...made.values()].includes(site) : made.size > 0);
/** The site of one booking known to be made. */
export const madeSite = (id: string): BookingSite | null => made.get(id) ?? null;
export function noteBooking(b: Booking | null | undefined): void { if (!b?.id) return; noteMade(b); const n = bookingNeed(b); if (n) emitNeed(n); else clearNeed(`booking:${b.id}`); underWay.set(b.id, goesOn(b)); sayErrands(); }
export function noteBookings(list: readonly Booking[] | null | undefined): void { if (!Array.isArray(list)) return; const of = list.filter(b => b?.id); made.clear(); of.forEach(noteMade); syncNeeds('booking:', of.map(bookingNeed).filter((n): n is NeedInput => !!n)); underWay.clear(); for (const b of of) underWay.set(b.id, goesOn(b)); sayErrands(); }

/* v6.9 S1 (Gate B): an open errand that asks him something, or is ready and waits for his word. Cause: Today counted it under what she is doing, and nothing
   else knew of it. One whose booking has begun waits only when that booking does (its own need, about the same errand). It is `soon`: it was asked in
   its conversation, so no notice comes of it. Noted by the client's own reads, as a booking is. */
const underWay = new Map<string, string | null>(), goesOn = (b: Booking) => (b.state === 'stopped' || b.state === 'failed' ? null : b.errandId);   // booking id → the errand it is for, while it goes on or is done
let open: readonly Errand[] = [];
export function errandNeed(e: Pick<Errand, 'id' | 'state' | 'goal' | 'createdAt'>): NeedInput | null {
  const says = e.state === 'asking' ? 'waits for your answer' : e.state === 'ready' ? 'is ready and waits for your word' : null;
  return says ? { id: `errand:${e.id}`, kind: 'errand', urgency: 'soon', line: `The errand “${e.goal.slice(0, 160)}” ${says}.`, says, target: { space: 'hub', view: 'tai-today', id: e.id }, at: e.createdAt, about: `errand:${e.id}` } : null;
}
function sayErrands(): void { const begun = new Set(underWay.values()); syncNeeds('errand:', open.filter(e => !begun.has(e.id)).map(errandNeed).filter((n): n is NeedInput => !!n)); }
export function noteErrands(list: readonly Errand[] | null | undefined): void { if (!Array.isArray(list)) return; open = list.filter(e => e?.id && e.state !== 'closed'); sayErrands(); }
export function noteErrand(e: Errand | null | undefined): void { if (e?.id) noteErrands([...open.filter(x => x.id !== e.id), e]); }

export function triggerNeed(p: Pick<TriggerPending, 'id' | 'name' | 'title' | 'at'>): NeedInput {
  return { id: `trigger:${p.id}`, kind: 'trigger', urgency: 'soon', line: `${p.name}: ${p.title} waits for your approval.`, target: { space: 'hub', view: 'tai-activity', id: p.id }, at: p.at };
}
export function noteTriggerPendings(list: readonly TriggerPending[], now: number): void {
  syncNeeds('trigger:', list.filter(p => p.status === 'waiting' && !(p.expiresAt && p.expiresAt <= now)).map(triggerNeed));
}
export const settleTriggerNeed = (id: string): void => clearNeed(`trigger:${id}`);
