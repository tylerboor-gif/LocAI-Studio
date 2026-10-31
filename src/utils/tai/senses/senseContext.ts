// ── senses/senseContext.ts (v6.8.5 M6; v6.8.6.2 Gate B) — what the hybrid brain's Qwen path may read for one turn ──
// v6.8.6.2: the hard-wired 7-day prefetch is gone. A calendar turn reads through capability `sense.calendar.read` (the
// governed dispatcher), for the days the owner's words name ("Thursday", "the 14th", "next week"; default today and the
// next 6 days, the v6.8.5 window). The capability is usable only when the owner armed it and macOS granted access, and
// its switch is on; only then does the persona get the fact, so TAI never claims an ability he lacks. The Apple model
// reads the calendar through the same capability as a tool (Gate D). The turn's route record keeps counts only.
import { CAPABILITY_SENTENCES, type CapabilityFact } from '../contracts';
import { dispatchCapability, dispatchSnapshot } from '../capabilities/dispatch';
import { calendarRange } from './calendarRange';
import { calendarRangeText, type CalendarEvent } from './calendar';

export interface SenseTurn { facts: CapabilityFact[]; context?: { kind: 'calendar'; text: string; count: number; ms: number } }
export interface HybridSenses { forTurn(intent: string | undefined, signal?: AbortSignal, text?: string): Promise<SenseTurn> }

/** Is the calendar read capability usable now (ready, consent in place, switched on)? */
export async function calendarReadUsable(): Promise<boolean> {
  const c = (await dispatchSnapshot('sense.calendar.read')).entries.find(e => e.id === 'sense.calendar.read');
  return !!c && c.enabled && c.readiness === 'ready' && c.approval.policy === 'auto';
}

export function createSenseContext(): HybridSenses {
  return {
    async forTurn(intent, signal, text) {
      if (!(await calendarReadUsable().catch(() => false))) return { facts: [] };
      const facts = [{ id: 'calendar-read', sentence: CAPABILITY_SENTENCES['calendar-read'] }];
      if (intent !== 'calendar') return { facts };
      const range = calendarRange(text ?? '');
      const run = await dispatchCapability<{ events: CalendarEvent[]; ms: number }>({ id: 'sense.calendar.read', requestedBy: 'system', signal,
        args: { start: range.start.toISOString(), end: range.end.toISOString() }, why: `Calendar for ${range.label}` });
      if (run.status !== 'ran') {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        return { facts: [] };   // could not read: no fact this turn, so TAI does not claim it read anything
      }
      const { events, ms } = run.result!.value;
      return { facts, context: { kind: 'calendar', text: calendarRangeText(events, range.start, range.end, range.isDefault), count: events.length, ms } };
    },
  };
}
