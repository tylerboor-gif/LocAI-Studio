// ── senses/calendar.ts (v6.8.5 M6) — read upcoming events; create one only through a preview the owner confirms ──
// Reading needs the owner to turn on "Read upcoming calendar events" (it turns off at the end of the day). Creating
// needs a confirmed preview: the launcher's grant is bound to exactly the previewed fields, so a changed event is
// refused and nothing is written. No edits, no deletes.
import { nativeConsentGrant, nativeInvoke } from '../nativeClient';

export interface CalendarEvent { title: string; start: string; end: string; allDay: boolean; calendar: string; location: string }
export interface CalendarPreview { title: string; start: string; end: string; notes: string; summary: string }

/** macOS's calendar prompt (the first time), from an owner click. */
export async function requestCalendarAccess(): Promise<string> {
  return (await nativeInvoke<{ permission: string }>('senses', 'calendar', 'requestAccess', {}, { deadlineMs: 120000 })).result.permission;
}
export async function upcomingEvents(opts: { days?: number; limit?: number; signal?: AbortSignal } = {}): Promise<{ events: CalendarEvent[]; ms: number }> {
  const { result, receipt } = await nativeInvoke<{ events: CalendarEvent[] }>('senses', 'calendar', 'upcoming', { days: opts.days ?? 7, limit: opts.limit ?? 10 }, { signal: opts.signal, deadlineMs: 15000 });
  return { events: result.events, ms: receipt.ms };
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** Validate and describe an event before anything is written. */
export function previewEvent(input: { title: string; start: Date | string; end: Date | string; notes?: string }): CalendarPreview {
  const title = input.title.trim(), start = new Date(input.start), end = new Date(input.end);
  if (!title || title.length > 200) throw new Error('An event needs a title of up to 200 characters.');
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) throw new Error('An event needs a start before its end.');
  const notes = (input.notes ?? '').slice(0, 2000);
  const p = { title, start: start.toISOString(), end: end.toISOString(), notes };
  return { ...p, summary: `${title} · ${when(p.start)} – ${when(p.end)}` };
}
/** Write the previewed event. Call only from the owner's confirm button. */
export async function createConfirmedEvent(preview: CalendarPreview): Promise<{ created: boolean; calendar: string }> {
  const bind = { title: preview.title, start: preview.start, end: preview.end, notes: preview.notes };
  const grant = await nativeConsentGrant('calendar-create', { bind });
  return (await nativeInvoke<{ created: boolean; calendar: string }>('senses', 'calendar', 'create', bind, { consentRef: grant.consentRef, deadlineMs: 15000 })).result;
}

/** Calendar context for a brain: what TAI may read, as plain lines, local time. */
export function calendarContextText(events: readonly CalendarEvent[], days: number): string {
  if (!events.length) return `The owner's calendar, read on this Mac just now: no events in the next ${days} days.`;
  return [`The owner's calendar, read on this Mac just now (next ${days} days, ${events.length} event${events.length === 1 ? '' : 's'}):`,
    ...events.map(e => `- ${e.allDay ? `${new Date(e.start).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })} (all day)` : `${when(e.start)} – ${new Date(e.end).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}: ${e.title}${e.location ? ` (${e.location})` : ''}`)].join('\n');
}
