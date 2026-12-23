// ── standing/needs.ts (v6.8.8.12 session 1, A3) — TIA's side of "Needs Ty" (utils/needsTy.ts) ──
//
// What a booking or an automation's held action says while it waits for him, in one line, and where it is. Noted by the two
// clients that read them (standing/client.ts, triggers/client.ts), on the read or the answer itself, so a need goes with
// the answer that settles it. An action waiting on its card is noted by the dispatcher (capabilities/dispatch.ts).
import type { Booking, BookingState } from './client';
import type { TriggerPending } from '../triggers/client';
import { clearNeed, emitNeed, syncNeeds, type NeedInput } from '../../needsTy';

/** The states in which a booking waits for him (errands/booking.ts WAITING_MOMENTS, by the launcher's own state). */
const BOOKING_WAITS: Partial<Record<BookingState, string>> = {
  asking: 'is ready for your yes', step: 'needs your yes for its next step', needs: 'needs something from you', 'sign-in': 'needs you to sign in',
  changed: 'changed since you looked: it asks you again', payment: 'is at the payment, which is yours to do',
};
export function bookingNeed(b: Pick<Booking, 'id' | 'state' | 'site' | 'siteName'>): NeedInput | null {
  const waits = BOOKING_WAITS[b.state];
  return waits ? { id: `booking:${b.id}`, kind: 'booking', urgency: 'now', line: `The booking at ${b.siteName || (b.site === 'parkrdu' ? 'ParkRDU' : 'the practice site')} ${waits}.`, target: { space: 'hub', view: 'tai-today', id: b.id } } : null;
}
export function noteBooking(b: Booking | null | undefined): void { if (!b?.id) return; const n = bookingNeed(b); if (n) emitNeed(n); else clearNeed(`booking:${b.id}`); }
export function noteBookings(list: readonly Booking[] | null | undefined): void { if (Array.isArray(list)) syncNeeds('booking:', list.filter(b => b?.id).map(bookingNeed).filter((n): n is NeedInput => !!n)); }

export function triggerNeed(p: Pick<TriggerPending, 'id' | 'name' | 'title' | 'at'>): NeedInput {
  return { id: `trigger:${p.id}`, kind: 'trigger', urgency: 'soon', line: `${p.name}: ${p.title} waits for your approval.`, target: { space: 'hub', view: 'tai-activity', id: p.id }, at: p.at };
}
export function noteTriggerPendings(list: readonly TriggerPending[], now: number): void {
  syncNeeds('trigger:', list.filter(p => p.status === 'waiting' && !(p.expiresAt && p.expiresAt <= now)).map(triggerNeed));
}
export const settleTriggerNeed = (id: string): void => clearNeed(`trigger:${id}`);
