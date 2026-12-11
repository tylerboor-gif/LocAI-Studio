// ── senses/calendar.ts (v6.8.5 M6) — read upcoming events; create one only through a preview the owner confirms ──
// Reading needs the owner to turn on "Read upcoming calendar events" (for today, or until the owner turns it off). Creating
// needs a confirmed preview: the launcher's grant is bound to exactly the previewed fields, so a changed event is
// refused and nothing is written. No edits; the only delete is the undo of an event TIA herself created (v6.8.6.2).
import { nativeConsentGrant, nativeInvoke } from '../nativeClient';
import { dispatchCapability, registerCapabilityExecutor, confirmCapabilityRun } from '../capabilities/dispatch';
import { clampCalendarRange, defaultCalendarRange, DEFAULT_CALENDAR_DAYS } from './calendarRange';
import { replayCalendarEvents, replayCalendarNow } from '../telemetry/replayCalendar';

export interface CalendarEvent { title: string; start: string; end: string; allDay: boolean; calendar: string; location: string; eventId?: string }
export interface CalendarPreview { title: string; start: string; end: string; notes: string; summary: string }

/** macOS's calendar prompt (the first time), from an owner click. */
export async function requestCalendarAccess(): Promise<string> {
  return (await nativeInvoke<{ permission: string }>('senses', 'calendar', 'requestAccess', {}, { deadlineMs: 120000 })).result.permission;
}
/** v6.8.8.7 s4 (H4): the Mac's calendars (id, name, account) for "Read your calendar"'s pills. Names only; no event is read. */
export interface CalendarInfo { id: string; name: string; account: string }
export async function calendarList(): Promise<CalendarInfo[]> {
  return (await nativeInvoke<{ calendars: CalendarInfo[] }>('senses', 'calendar', 'calendars', {}, { deadlineMs: 15000 })).result.calendars ?? [];
}
export async function upcomingEvents(opts: { days?: number; limit?: number; signal?: AbortSignal; start?: Date; end?: Date } = {}): Promise<{ events: CalendarEvent[]; ms: number }> {
  // v6.8.6.2: an optional start/end range (at most 90 days). Without one: the v6.8.5 "next N days from now".
  const range = opts.start && opts.end ? clampCalendarRange(opts.start, opts.end) : null;
  /* v6.8.8.8 s3 (A3): while a replay runs, the made-up calendar held with its script answers; his is never read. */
  if (replayCalendarNow()) {
    const now = new Date(), from = range?.start ?? now, to = range?.end ?? new Date(now.getTime() + (opts.days ?? 7) * 86_400_000);
    return { events: replayCalendarEvents(from, to, now).slice(0, opts.limit ?? 10), ms: 0 };
  }
  const args = range ? { start: range.start.toISOString(), end: range.end.toISOString(), limit: opts.limit ?? 10 } : { days: opts.days ?? 7, limit: opts.limit ?? 10 };
  const { result, receipt } = await nativeInvoke<{ events: CalendarEvent[] }>('senses', 'calendar', 'upcoming', args, { signal: opts.signal, deadlineMs: 15000 });
  return { events: result.events, ms: receipt.ms };
}

// Gate S R2: every date TIA reads carries its year (Round 2: Apple described November 2026 events as February 2025).
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const dayWithYear = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
/** Validate and describe an event before anything is written. */
export function previewEvent(input: { title: string; start: Date | string; end: Date | string; notes?: string }): CalendarPreview {
  const title = input.title.trim(), start = new Date(input.start), end = new Date(input.end);
  if (!title || title.length > 200) throw new Error('An event needs a title of up to 200 characters.');
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) throw new Error('An event needs a start before its end.');
  const notes = (input.notes ?? '').slice(0, 2000);
  const p = { title, start: start.toISOString(), end: end.toISOString(), notes };
  return { ...p, summary: `${title} · ${when(p.start)} – ${when(p.end)}` };
}
/** Write the previewed event. Call only from the owner's confirm button: the confirmation is that click, and the
 *  write runs as capability `sense.calendar.create` through the governed dispatcher (v6.8.6.2), which also checks
 *  for a duplicate and verifies afterwards through an independent calendar read. Gate S R1 (CAL-01): the result carries
 *  the start/end LocAI Senses actually saved, so the caller can compare them with the preview. */
export interface CreatedEvent { created: boolean; calendar: string; eventId?: string; start?: string; end?: string; timeZone?: string }
export async function createConfirmedEvent(preview: CalendarPreview, opts: { turnId?: string; why?: string } = {}): Promise<CreatedEvent & { activityId?: string; duplicate?: { at: number; title: string; stillExists?: boolean | null }; pendingVerification?: Promise<unknown> | null }> {
  const bind = { title: preview.title, start: preview.start, end: preview.end, notes: preview.notes };
  const run = await dispatchCapability<CreatedEvent>({ id: 'sense.calendar.create', args: bind, requestedBy: 'owner-intent', turnId: opts.turnId, why: opts.why ?? `Add “${preview.title}” to the calendar`,
    confirmation: confirmCapabilityRun('sense.calendar.create', bind), readinessCheckedByBinding: true });
  if (run.status === 'duplicate') return { created: false, calendar: '', duplicate: run.duplicate, activityId: run.activityId, pendingVerification: run.pendingVerification };
  if (run.status !== 'ran') throw run.error instanceof Error ? run.error : new Error(run.reason);
  return { ...run.result!.value, activityId: run.activityId, pendingVerification: run.pendingVerification };
}
/** The duplicate guard asked "Do it again?" and the owner said yes: one more run, bound to the same preview. */
export async function createConfirmedEventAgain(preview: CalendarPreview): Promise<CreatedEvent> {
  const bind = { title: preview.title, start: preview.start, end: preview.end, notes: preview.notes };
  const run = await dispatchCapability<CreatedEvent>({ id: 'sense.calendar.create', args: bind, requestedBy: 'owner-intent', why: `Add “${preview.title}” again`,
    confirmation: confirmCapabilityRun('sense.calendar.create', bind), readinessCheckedByBinding: true, duplicateConfirmed: true });
  if (run.status !== 'ran') throw run.error instanceof Error ? run.error : new Error(run.reason);
  return run.result!.value;
}
/** Gate S R1 (CAL-01): whether events TIA created still exist, from LocAI Senses' own record of what it created (kept
 *  across restarts). Reads no other event. `ours: false` means LocAI Senses did not create that id. */
export interface CreatedEventStatus { eventId: string; ours: boolean; exists?: boolean; start?: string; end?: string; savedStart?: string; savedEnd?: string; timeZone?: string }
export async function createdEventStatus(eventIds?: string[], opts: { signal?: AbortSignal; deadlineMs?: number } = {}): Promise<{ events: CreatedEventStatus[]; defaultCalendar: string; timeZone: string }> {
  const { result } = await nativeInvoke<{ events: CreatedEventStatus[]; defaultCalendar: string; timeZone: string }>('senses', 'calendar', 'createdStatus', eventIds ? { eventIds } : {}, { signal: opts.signal, deadlineMs: opts.deadlineMs ?? 8000 });
  return result;
}
export type DeleteOutcome = { deleted: boolean; alreadyGone?: boolean; confirmedGone?: boolean | null; reason?: string; activityId?: string };
/** Delete one event TIA created (its undo). Always asks: the caller passes the owner's confirmation for this event.
 *  Gate S R1 (CAL-01): an event already removed elsewhere is reported as already gone (nothing deleted), and a delete is
 *  confirmed afterwards through createdStatus (`confirmedGone`; null when that check could not run). */
export async function deleteCreatedEvent(eventId: string, confirmation: string, opts: { why?: string } = {}): Promise<DeleteOutcome> {
  const run = await dispatchCapability<{ deleted: boolean; alreadyGone?: boolean }>({ id: 'sense.calendar.delete-created', args: { eventId }, requestedBy: 'owner-intent', confirmation, why: opts.why ?? 'Undo an event TIA added', readinessCheckedByBinding: true });
  if (run.status !== 'ran') return { deleted: false, reason: run.reason, activityId: run.activityId };
  const v = run.result!.value;
  const after = await createdEventStatus([eventId]).then(r => r.events[0], () => null);
  const gone = after ? !(after.ours && after.exists) : null;
  return { deleted: v.deleted, ...(v.alreadyGone ? { alreadyGone: true, reason: 'That event was already gone from your calendar; nothing was deleted.' } : {}), confirmedGone: gone, activityId: run.activityId };
}

/* v6.8.6.2 Gate B — the calendar capabilities' bindings. */
registerCapabilityExecutor('sense.calendar.read', async (args, { signal }) => {
  const now = new Date();
  const start = typeof args.start === 'string' && args.start ? parseDay(args.start, now) : null;
  const end = typeof args.end === 'string' && args.end ? parseDay(args.end, now, true) : null;
  const def = defaultCalendarRange(now);
  const s = start ?? def.start, e = end ?? (start ? new Date(s.getFullYear(), s.getMonth(), s.getDate() + DEFAULT_CALENDAR_DAYS) : def.end);
  const range = clampCalendarRange(s, e);
  const { events: raw, ms } = await upcomingEvents({ start: range.start, end: range.end, limit: 25, signal });
  // v6.8.6.2 Gate S R3 (CORR-04): only events that really overlap [start, end). EventKit's range predicate can include an
  // all-day event that begins exactly at the range's end (the next day's midnight), which put Tuesday's Election Day
  // into a "tomorrow = Monday" answer. Millisecond comparison of the absolute times: correct across DST transitions.
  const events = inRange(raw, range.start, range.end);
  return { value: { events, ms, start: range.start.toISOString(), end: range.end.toISOString() }, evidence: { events: events.map(x => ({ title: x.title, start: x.start, end: x.end, eventId: x.eventId ?? '' })), count: events.length } };
});
registerCapabilityExecutor('sense.calendar.create', async (args) => {
  const bind = { title: String(args.title ?? ''), start: String(args.start ?? ''), end: String(args.end ?? ''), notes: String(args.notes ?? '') };
  const grant = await nativeConsentGrant('calendar-create', { bind });
  const result = (await nativeInvoke<CreatedEvent>('senses', 'calendar', 'create', bind, { consentRef: grant.consentRef, deadlineMs: 15000 })).result;
  return { value: result, evidence: { created: result.created, eventId: result.eventId ?? '', calendar: result.calendar, savedStart: result.start ?? '', savedEnd: result.end ?? '', savedTitle: bind.title.slice(0, 200) } };
});
registerCapabilityExecutor('sense.calendar.delete-created', async (args) => {
  const eventId = String(args.eventId ?? '');
  const grant = await nativeConsentGrant('calendar-delete', { bind: { eventId } });
  const result = (await nativeInvoke<{ deleted: boolean; alreadyGone?: boolean }>('senses', 'calendar', 'deleteCreated', { eventId }, { consentRef: grant.consentRef, deadlineMs: 15000 })).result;
  return { value: result, evidence: { deleted: result.deleted, alreadyGone: !!result.alreadyGone, eventId } };
});
/** Events overlapping the half-open range [start, end): an event ending at or before `start`, or starting at or after
 *  `end`, is outside it. */
export function inRange<T extends { start: string; end: string }>(events: readonly T[], start: Date, end: Date): T[] {
  const s = start.getTime(), e = end.getTime();
  return events.filter(x => { const a = Date.parse(x.start), b = Date.parse(x.end); return Number.isFinite(a) && Number.isFinite(b) ? a < e && (b > s || a >= s) : true; });   // a zero-length event at the start counts
}
/** "2026-11-14" (a local day) or a full ISO time. */
function parseDay(v: string, now: Date, endOfDay = false): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (m) { const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return endOfDay ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : d; }
  const t = Date.parse(v);
  return Number.isFinite(t) ? new Date(t) : (void now, null);
}

/** v6.8.8.2 F6 (Ty's tai-mwwidp2i-yyrqc2: "Thanksgiving Day on Thursday … and Thanksgiving again on Thursday"). A holiday
 *  shown by two of his calendars is one occasion: two all-day events on the same day, from different calendars, where
 *  every word of one title is in the other ("Thanksgiving" and "Thanksgiving Day"). The longer title is kept, once, in
 *  its place. Timed events and different occasions are never merged. Structural; no word list. Pure. */
export function mergeSameOccasion<T extends Pick<CalendarEvent, 'title' | 'start' | 'allDay' | 'calendar'>>(events: readonly T[]): T[] {
  const words = (t: string) => t.toLowerCase().replace(/[‘’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const dayOf = (e: T) => new Date(e.start).toDateString();
  const within = (a: string[], b: string[]) => a.length > 0 && a.every(w => b.includes(w));
  const out: T[] = [];
  for (const e of events) {
    const i = e.allDay ? out.findIndex(o => o.allDay && o.calendar !== e.calendar && dayOf(o) === dayOf(e) && (within(words(o.title), words(e.title)) || within(words(e.title), words(o.title)))) : -1;
    if (i < 0) { out.push(e); continue; }
    if (words(e.title).length > words(out[i]!.title).length) out[i] = e;
  }
  return out;
}

/** Calendar context for a brain: what TIA may read, as plain lines, local time. */
export function calendarContextText(events0: readonly CalendarEvent[], days: number): string {
  const events = mergeSameOccasion(events0);
  if (!events.length) return `Ty's calendar, read on this Mac just now: no events in the next ${days} days.`;
  return [`Ty's calendar, read on this Mac just now (next ${days} days, ${events.length} event${events.length === 1 ? '' : 's'}):`,
    ...events.map(e => `- ${e.allDay ? `${dayWithYear(new Date(e.start))} (all day)` : `${when(e.start)} – ${new Date(e.end).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}: ${e.title}${e.location ? ` (${e.location})` : ''}`)].join('\n');
}

/** Calendar context for any range: what TIA may read, as plain lines, local time. The default range keeps the v6.8.5 text. */
export function calendarRangeText(events0: readonly CalendarEvent[], start: Date, end: Date, isDefault = false, limit = 1500): string {
  if (isDefault) return calendarContextText(events0, DEFAULT_CALENDAR_DAYS).slice(0, limit);
  const events = mergeSameOccasion(events0);
  const day = dayWithYear;
  const last = new Date(end.getTime() - 1);
  const span = day(start) === day(last) ? day(start) : `${day(start)} – ${day(last)}`;
  if (!events.length) return `Ty's calendar, read on this Mac just now: no events on ${span}.`;
  const lines = [`Ty's calendar, read on this Mac just now (${span}, ${events.length} event${events.length === 1 ? '' : 's'}):`,
    ...events.map(e => `- ${e.allDay ? `${dayWithYear(new Date(e.start))} (all day)` : `${when(e.start)} – ${new Date(e.end).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`}: ${e.title}${e.location ? ` (${e.location})` : ''}`)];
  let out = '';
  for (const l of lines) { if ((out + l).length + 1 > limit) { out += '- …more events not shown'; break; } out += (out ? '\n' : '') + l; }
  return out;
}
