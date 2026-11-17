// ── telemetry/continuity.ts (v6.8.7.4 D3) — numbers about continuity, for the turn record ──
// Keyed by the owner's turn id. The thread decision and the note's size go on a conversation's first turn record; how
// memory was searched goes on every turn. Numbers and flags only, never text. A failure here never reaches the turn.
import type { TaiTurnRecord } from './types';

type Facts = Pick<TaiTurnRecord, 'continuity' | 'recallQuery'>;
const MAX = 40;
const facts = new Map<string, Facts>();
const entry = (turnId: string): Facts => {
  let f = facts.get(turnId);
  if (!f) { f = {}; facts.set(turnId, f); if (facts.size > MAX) facts.delete(facts.keys().next().value!); }
  return f;
};
export function noteTurnContinuity(turnId: string | undefined, c: NonNullable<TaiTurnRecord['continuity']>): void {
  try { if (turnId) entry(turnId).continuity = { ...c }; } catch { /* measuring never breaks a turn */ }
}
export function noteTurnRecallQuery(turnId: string | undefined, r: NonNullable<TaiTurnRecord['recallQuery']>): void {
  try { if (turnId) entry(turnId).recallQuery = { ...r }; } catch { /* measuring never breaks a turn */ }
}
/** The recorder's read. Not removed: a restarted reply to the same turn carries the same facts. */
export const continuityFacts = (turnId: string): Facts | null => { const f = facts.get(turnId); return f ? { ...f } : null; };
export function resetContinuityFactsForTests(): void { facts.clear(); }
