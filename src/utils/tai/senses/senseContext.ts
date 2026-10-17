// ── senses/senseContext.ts (v6.8.5 M6) — what the hybrid brain may read from native senses for one turn ──
// Only where a real path exists: Calendar read, when the owner armed it and macOS granted access. The persona fact is
// given only then (so TAI never claims an ability it lacks), and the events are attached only on calendar turns.
// The turn's route record keeps counts only.
import { nativeCapabilities, nativeConsent } from '../nativeClient';
import { CAPABILITY_SENTENCES, type CapabilityFact } from '../contracts';
import { calendarContextText, upcomingEvents } from './calendar';

export interface SenseTurn { facts: CapabilityFact[]; context?: { kind: 'calendar'; text: string; count: number; ms: number } }
export interface HybridSenses { forTurn(intent: string | undefined, signal?: AbortSignal): Promise<SenseTurn> }

const CALENDAR_DAYS = 7;
export function createSenseContext(): HybridSenses {
  return {
    async forTurn(intent, signal) {
      const [consent, caps] = await Promise.all([nativeConsent().catch(() => null), nativeCapabilities(false).catch(() => null)]);
      const armed = consent?.capabilities.find(c => c.id === 'calendar-read')?.armed === true;
      const cal = caps?.apps.senses?.modules?.find(m => m.id === 'calendar');
      const granted = caps?.apps.senses?.state === 'ready' && (cal?.permission as { calendar?: string } | undefined)?.calendar === 'granted';
      if (!armed || !granted) return { facts: [] };
      const facts = [{ id: 'calendar-read', sentence: CAPABILITY_SENTENCES['calendar-read'] }];
      if (intent !== 'calendar') return { facts };
      try {
        const { events, ms } = await upcomingEvents({ days: CALENDAR_DAYS, limit: 10, signal });
        return { facts, context: { kind: 'calendar', text: calendarContextText(events, CALENDAR_DAYS), count: events.length, ms } };
      } catch (e) {
        if (signal?.aborted) throw e;
        return { facts: [] };   // could not read: no fact this turn, so TAI does not claim it read anything
      }
    },
  };
}
