// ── telemetry/replayCalendar.ts (v6.8.8.8 session 3, Gate A, A3) — the replay's made-up calendar ──
// Cause (Ty, 12-10): the replay's calendar and errand cases (j1, k1, n1) read his real calendar; k1 and n1 found his real
// Chicago trip, which ends 12-17, and he is clearing test entries from his calendar now. While a replay runs (its one mark,
// telemetry/replayGate.ts), every calendar read answers from the made-up calendar held with the replay script
// (scripts/probe/replay-script.json `calendar`: an empty today, a trip next week), never from his: senses/calendar.ts
// upcomingEvents (the one read of events, under the `sense.calendar.read` capability and the trip preparation) asks here
// first, and the errand's trip read (errands/errand.ts findTrip) reads no Mail, Shelf or files. Nothing of his is read, so
// nothing of his can be said in a replay's reply or written in its export.
import replayScript from '../../../../scripts/probe/replay-script.json';
import type { CalendarEvent } from '../senses/calendar';
import { replayRunning } from './replayGate';

interface MadeUpEvent { title: string; location?: string; inDays: number; days: number; allDay?: boolean }
const EVENTS: readonly MadeUpEvent[] = ((replayScript as { calendar?: { events?: MadeUpEvent[] } }).calendar?.events ?? []).filter(e => typeof e?.title === 'string' && Number.isFinite(e.inDays) && Number.isFinite(e.days) && e.days > 0);
/** The calendar this Mac's name is shown under for the made-up events. */
export const REPLAY_CALENDAR = 'Replay (made up)';

/** The made-up events that overlap [start, end), their days counted from `now`'s day. Pure over its inputs. */
export function replayCalendarEvents(start: Date, end: Date, now: Date = new Date()): CalendarEvent[] {
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const at = (d: number) => new Date(day0.getFullYear(), day0.getMonth(), day0.getDate() + d);
  return EVENTS.map((e, i) => {
    const s = at(e.inDays), t = at(e.inDays + e.days);   // an all-day event ends at the midnight after its last day
    return { title: e.title, start: s.toISOString(), end: t.toISOString(), allDay: e.allDay !== false, calendar: REPLAY_CALENDAR, location: e.location ?? '', eventId: `replay-${i + 1}` };
  }).filter(e => Date.parse(e.start) < end.getTime() && Date.parse(e.end) > start.getTime());
}
/** Whether calendar and trip reads answer from the made-up calendar now: while a replay runs. */
export const replayCalendarNow = (): boolean => replayRunning();
