// ── senses/senseContext.ts (v6.8.5 M6; v6.8.6.2 Gate B) — what the hybrid brain's Qwen path may read for one turn ──
// v6.8.6.2: the hard-wired 7-day prefetch is gone. A calendar turn reads through capability `sense.calendar.read` (the
// governed dispatcher), for the days the owner's words name ("Thursday", "the 14th", "next week"; default today and the
// next 6 days, the v6.8.5 window). The capability is usable only when the owner armed it and macOS granted access, and
// its switch is on; only then does the persona get the fact, so TAI never claims an ability he lacks. The Apple model
// reads the calendar through the same capability as a tool (Gate D). The turn's route record keeps counts only.
import { CAPABILITY_SENTENCES, type CapabilityFact } from '../contracts';
import { currentCapabilitySnapshot, dispatchCapability, dispatchSnapshot, refreshCapabilityInputs } from '../capabilities/dispatch';
import { calendarRange, calendarReadRequest } from './calendarRange';
import { consentOffReason } from '../capabilities/resolve';
import { calendarRangeText, type CalendarEvent } from './calendar';

export interface SenseTurn { facts: CapabilityFact[]; context?: { kind: 'calendar'; text: string; count: number; ms: number } }
export interface HybridSenses { forTurn(intent: string | undefined, signal?: AbortSignal, text?: string): Promise<SenseTurn>;
  /** Gate S R3 (CORR-03): when calendar reading is unavailable, the host's sentence for a calendar question (no model
   *  answers it, so nothing can be listed from memory or history); null when the calendar can be read. */
  calendarBlocked?(): Promise<string | null> }

/** Is the calendar read capability usable now (ready, consent in place, switched on)? */
export async function calendarReadUsable(): Promise<boolean> {
  const c = (await dispatchSnapshot('sense.calendar.read')).entries.find(e => e.id === 'sense.calendar.read');
  return !!c && c.enabled && c.readiness === 'ready' && c.approval.policy === 'auto';
}

/** Gate S R1 (CAL-02, SWITCH-01): what TAI is told when the owner asks about the calendar and no read happened. */
export const CALENDAR_NOT_READ = Object.freeze({
  off: 'Calendar reading is switched off in What TAI can do. You cannot see the owner’s calendar right now: say so plainly, do not guess events, do not list events from memory (they may have changed or been deleted), and do not offer to check it.',
  consent: (why: string) => `You cannot see the owner’s calendar right now. Why: ${why} Say so plainly, do not guess events, do not list events from memory (they may have changed or been deleted), and do not offer to check it yourself.`,
  failed: 'The calendar read just failed. Say you could not read the calendar this time; do not guess events or list them from memory.',
});

export function createSenseContext(): HybridSenses {
  return {
    async calendarBlocked() {
      const c = (await dispatchSnapshot('sense.calendar.read').catch(() => null))?.entries.find(e => e.id === 'sense.calendar.read') ?? null;
      if (c && c.enabled && c.readiness === 'ready' && c.approval.policy === 'auto') return null;
      const why = !c ? 'LocAI could not check whether calendar reading is available.' : !c.enabled ? 'Calendar reading is switched off in What TAI can do.' : consentOffReason(c) ?? `Calendar reading is ${c.readiness}${c.readinessReason ? `: ${c.readinessReason}` : '.'}`;
      return `I can’t check your calendar right now, so I can’t tell you what’s on it. ${why}`;
    },
    async forTurn(intent, signal, text) {
      const asked = intent === 'calendar' || calendarReadRequest(text ?? '');
      // Checkpoint A (C4): this ran a fresh launcher read on every Qwen turn to decide one sentence of the prompt ("senses":
      // 1.2 s median, up to 9.4 s on Ty's speed check). Only a calendar turn needs the fresh answer (it reads the
      // calendar next). Any other turn takes the kept snapshot and refreshes it behind the turn, for the next one.
      let c;
      if (asked) c = (await dispatchSnapshot('sense.calendar.read').catch(() => null))?.entries.find(e => e.id === 'sense.calendar.read') ?? null;
      else {
        c = (() => { try { return currentCapabilitySnapshot().entries.find(e => e.id === 'sense.calendar.read') ?? null; } catch { return null; } })();
        void refreshCapabilityInputs().catch(() => undefined);
      }
      const usable = !!c && c.enabled && c.readiness === 'ready' && c.approval.policy === 'auto';
      if (!usable) {
        if (!asked) return { facts: [] };
        const why = !c ? 'LocAI could not check its calendar permission' : !c.enabled ? null : consentOffReason(c) ?? c.readinessReason ?? `calendar reading is ${c.readiness}`;
        return { facts: [{ id: 'calendar-not-read', sentence: why == null ? CALENDAR_NOT_READ.off : CALENDAR_NOT_READ.consent(why) }] };
      }
      const facts = [{ id: 'calendar-read', sentence: CAPABILITY_SENTENCES['calendar-read'] }];
      if (!asked) return { facts };
      const range = calendarRange(text ?? '');
      const run = await dispatchCapability<{ events: CalendarEvent[]; ms: number }>({ id: 'sense.calendar.read', requestedBy: 'system', signal,
        args: { start: range.start.toISOString(), end: range.end.toISOString() }, why: `Calendar for ${range.label}` });
      if (run.status !== 'ran') {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        return { facts: [{ id: 'calendar-not-read', sentence: CALENDAR_NOT_READ.failed }] };   // TAI does not claim it read anything
      }
      const { events, ms } = run.result!.value;
      return { facts, context: { kind: 'calendar', text: calendarRangeText(events, range.start, range.end, range.isDefault), count: events.length, ms } };
    },
  };
}
