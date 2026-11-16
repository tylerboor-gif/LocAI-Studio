// ── floor/finishRule.ts (v6.8.7.4 D1.3) — knowing when Ty has finished ──
//
// LocAI Voice closes a spoken turn after its own silence (Ty's tuned partial- and final-turn delays, 1.6 s and 0.9 s by
// default; scripts/tai-native/Voice/BargeIn.swift `result` → `closeTurn`). When the words so far already make a complete
// request (`completeRequest`, router/conversation.ts), LocAI closes the turn itself after a short silence instead. Ty's
// tuned values are the maximum: the short silence is never longer than either of his delays, and when his value is
// already shorter it is kept. Anything else keeps LocAI Voice's own close, unchanged.
import { completeRequest } from '../router/conversation';

/** The short silence after a complete request. */
export const COMPLETE_REQUEST_SILENCE_MS = 350;
/** LocAI Voice's defaults (VoiceTurnEngine.Tuning), used until the voice reports Ty's values. */
export const DEFAULT_CLOSE_DELAYS = { partialTurnDelayMs: 1600, finalTurnDelayMs: 900 } as const;
export interface CloseDelays { partialTurnDelayMs: number; finalTurnDelayMs: number }

/** The silence after which LocAI closes a turn whose words so far are `text`; null when the default close applies. */
export function finishSilenceMs(text: string, tuned: CloseDelays = DEFAULT_CLOSE_DELAYS): number | null {
  if (!completeRequest(text)) return null;
  const caps = [tuned.partialTurnDelayMs, tuned.finalTurnDelayMs].filter(n => Number.isFinite(n) && n > 0);
  return Math.min(COMPLETE_REQUEST_SILENCE_MS, ...caps);
}
