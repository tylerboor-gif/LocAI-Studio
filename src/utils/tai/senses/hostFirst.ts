// ── senses/hostFirst.ts (v6.8.6.3 Gate B, §4.2) — host-first reads ─────────────────────────────────────────────────
//
// When LocAI deterministically recognizes a read request (today: a calendar question, `calendarReadRequest`), the HOST
// performs the governed read through the dispatcher before any model runs, for exactly the days the owner named, and
// hands the brain a compact result (`context.hostRead`). The brain then answers from data it already has, so its reply
// streams (v6.8.6.2's held Apple calendar answer, D-19, no longer applies to these turns), and every sentence of the reply
// passes the date guard (A05) before it is shown or spoken. Receipts say `read: host-first`.
//   - Calendar reading off or unavailable: LocAI's own sentence answers (no model, no memory, no history), as in
//     v6.8.6.2 CORR-03, for every brain.
//   - The read failed: the brain is told it could not read and must not guess (as before).
//   - A request to add, move or delete an event is not a read and never comes here.
// Requests LocAI does not recognize keep the model's own tool path (Apple tool calling proved in v6.8.6.2 check 4).
import { dispatchCapability } from '../capabilities/dispatch';
import { calendarRange, calendarReadRequest, calendarChangeRequest, type CalendarRange } from './calendarRange';
import { calendarRangeText, type CalendarEvent } from './calendar';
import { createCalendarReplyGuard, type CalendarRead } from './calendarReplyGuard';
import type { HybridSenses } from './senseContext';
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { TaiTurnRoute } from '../sessionProtocol';

export interface HostCalendarRead { range: CalendarRange; events: CalendarEvent[]; text: string; ms: number }
export type HostReadResult = { kind: 'read'; read: HostCalendarRead } | { kind: 'blocked'; sentence: string } | { kind: 'failed'; reason: string } | { kind: 'none' };

/** Is this turn a calendar read LocAI recognizes (and not a change request)? */
export const hostFirstCalendarTurn = (text: string) => calendarReadRequest(text) && !calendarChangeRequest(text);

/** The governed read, before the model. */
export async function hostReadCalendar(text: string, senses: HybridSenses | undefined, signal?: AbortSignal, now = new Date()): Promise<HostReadResult> {
  if (!hostFirstCalendarTurn(text)) return { kind: 'none' };
  const blocked = senses?.calendarBlocked ? await senses.calendarBlocked().catch(() => null) : null;
  if (blocked) return { kind: 'blocked', sentence: blocked };
  const range = calendarRange(text, now);
  const run = await dispatchCapability<{ events: CalendarEvent[]; ms: number }>({ id: 'sense.calendar.read', requestedBy: 'system', signal,
    args: { start: range.start.toISOString(), end: range.end.toISOString() }, why: `Calendar for ${range.label} (host-first)` });
  if (run.status !== 'ran') {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    return { kind: 'failed', reason: run.reason };
  }
  const { events, ms } = run.result!.value;
  return { kind: 'read', read: { range, events, ms, text: calendarRangeText(events, range.start, range.end, range.isDefault) } };
}

/** v6.8.8.7 s2 (Gate T2): the same governed read for the days a model's `read_calendar(from, to)` named (YYYY-MM-DD,
 *  his calendar's own days; at most 31 days; a day that does not parse reads the next 7 days from today). Pure range, then
 *  the dispatcher as above. */
export function rangeOfDays(from: string, to: string, now = new Date()): CalendarRange {
  const day = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v ?? '').trim()); if (!m) return null; const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? null : d; };
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()), a = day(from), b0 = day(to) ?? a;
  if (!a) return { start: today, end: new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7), label: 'the next 7 days', isDefault: true };
  const b = b0 && b0 >= a ? b0 : a, last = new Date(Math.min(b.getTime(), new Date(a.getFullYear(), a.getMonth(), a.getDate() + 30).getTime()));
  const fmt = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return { start: a, end: new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1), label: last.getTime() === a.getTime() ? fmt(a) : `${fmt(a)} to ${fmt(last)}`, isDefault: false };
}
export async function hostReadCalendarDays(range: CalendarRange, senses: HybridSenses | undefined, signal?: AbortSignal): Promise<HostReadResult> {
  const blocked = senses?.calendarBlocked ? await senses.calendarBlocked().catch(() => null) : null;
  if (blocked) return { kind: 'blocked', sentence: blocked };
  const run = await dispatchCapability<{ events: CalendarEvent[]; ms: number }>({ id: 'sense.calendar.read', requestedBy: 'system', signal,
    args: { start: range.start.toISOString(), end: range.end.toISOString() }, why: `Calendar for ${range.label} (the deep brain asked)` });
  if (run.status !== 'ran') {
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    return { kind: 'failed', reason: run.reason };
  }
  const { events, ms } = run.result!.value;
  return { kind: 'read', read: { range, events, ms, text: calendarRangeText(events, range.start, range.end, range.isDefault) } };
}

/** What the brain is told with a host read: the read itself, its exact days, and how to use it. */
export function hostReadInstruction(read: HostCalendarRead): string {
  return `${read.text}\nThis is exactly the days Ty asked about${read.range.isDefault ? ' (no day was named, so the next 7 days)' : ` (${read.range.label})`}. Answer only from this read, in plain spoken sentences. Name days and dates exactly as they appear above; do not add events, days or dates that are not listed.`;
}
export const HOST_READ_FAILED = 'The calendar read just failed. Say you could not read the calendar this time; do not guess events or list them from memory.';

/** Run a brain on a host read: the date guard checks every sentence; the route records host-first and the guard. */
export async function answerFromHostRead(brain: TaiResponder, text: string, context: TaiResponderContext, read: HostCalendarRead, extraRoute: Partial<TaiTurnRoute> = {}): Promise<string> {
  const guardRead: CalendarRead = { start: read.range.start, end: read.range.end, events: read.events, label: read.range.label };
  const guard = createCalendarReplyGuard(guardRead, t => context.onText?.(t));
  const route = (r: TaiTurnRoute) => context.onRoute?.({ ...r, read: 'host-first' });
  // v6.8.8.7 s3 (L2.1): this turn carries the calendar (the paid deep brain may not see it unless Ty lets it).
  await brain.respond(text, { ...context, hostRead: hostReadInstruction(read), readFrom: [...new Set([...(context.readFrom ?? []), 'calendar' as const])], onText: guard.onText, onRoute: route, cloudAuto: undefined });
  const shown = guard.finish();
  const dateGuard: NonNullable<TaiTurnRoute['dateGuard']> = { sentences: guard.sentencesChecked, interval: { start: read.range.start.toISOString(), end: read.range.end.toISOString() },
    ...(guard.mismatch ? { mismatch: guard.mismatch.problem, sentence: guard.mismatch.sentence, action: 'corrected' as const } : {}) };
  context.onRoute?.({ answeredBy: extraRoute.answeredBy ?? 'none', ...extraRoute, read: 'host-first', senses: [{ kind: 'calendar', count: read.events.length, ms: read.ms }], dateGuard });
  return shown;
}

/**
 * Wrap a single brain (Apple Intelligence alone, Qwen alone) with host-first calendar reads. The hybrid brain does the
 * same inside its own routing. A brain that streams gets checked sentences; a whole answer is checked the same way.
 */
export function withHostFirstReads<T extends TaiResponder>(brain: T, senses: HybridSenses | undefined, answeredBy: TaiTurnRoute['answeredBy']): T {
  const wrapped = Object.create(brain) as T;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const r = await hostReadCalendar(text, senses, context.signal).catch(e => { if (context.signal?.aborted) throw e; return { kind: 'failed', reason: String((e as Error)?.message ?? e) } as HostReadResult; });
    if (r.kind === 'none') return brain.respond(text, context);
    if (r.kind === 'blocked') {
      context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'calendar', reason: 'A calendar question while calendar reading is unavailable: LocAI answered; no model, no memory, no history.' });
      context.onText?.(r.sentence); return r.sentence;
    }
    if (r.kind === 'failed') return brain.respond(text, { ...context, hostRead: HOST_READ_FAILED });
    return answerFromHostRead(brain, text, context, r.read, { answeredBy, tier: 'rules', intent: 'calendar', reason: 'A calendar question: LocAI read the calendar first (host-first); the brain answered from that read.' });
  };
  return wrapped;
}
