// ── memory/observer.ts (v6.8.5 M7) — feeds the learner from live local TAI sessions only ──
// Owner's finished turns in a model-backed local mode. Rehearsals (invented dialogue), notes (no model) and remote
// voices are not learned from, matching the telemetry recorder's rule. Learning is queued off the event path.
import type { TaiSessionEvent, TaiSessionMode, TaiSessionV1 } from '../sessionProtocol';
import { learnFromTurn } from './learner';

export const LEARNING_MODES: ReadonlySet<TaiSessionMode> = new Set(['qwen-apple', 'apple-intelligence', 'qwen-local', 'qwen-text', 'macgpt']);

export function createMemoryObserver(learn: typeof learnFromTurn = learnFromTurn) {
  const seen = new Set<string>();
  return {
    observe(e: TaiSessionEvent, s: TaiSessionV1): void {
      if (e.type !== 'user.final' || !LEARNING_MODES.has(s.mode) || seen.has(e.turnId)) return;
      seen.add(e.turnId); if (seen.size > 500) seen.delete(seen.values().next().value!);
      const text = e.text;
      setTimeout(() => { void learn(e.turnId, text).catch(() => undefined); }, 0);   // never on the event path; a failure loses only that lesson
    },
  };
}
