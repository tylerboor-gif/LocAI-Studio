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
/** Checkpoint A (C2): `completeRequest` needs five words, so "What's this?" (Ty's desk question, two words) never closed
 *  early and waited his full 2.2 s. A short question that points at something and lacks nothing is complete too:
 *  "what's this", "what is that", "who is that", "what are these", "where does this go". Two to six words, opens with a
 *  question word, names its subject with this/that/these/those/it. */
export function shortPointingQuestion(text: string): boolean {
  const t = text.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const n = t ? t.split(' ').length : 0;
  if (n < 2 || n > 6) return false;
  return /^(what|what's|whats|who|who's|whos|which|where|where's|wheres)\b/.test(t) && /\b(this|that|these|those|it)\b/.test(t);
}
/** The words so far lack nothing: LocAI may close the turn after the short silence. */
export const closesEarly = (text: string): boolean => completeRequest(text) || shortPointingQuestion(text);

export function finishSilenceMs(text: string, tuned: CloseDelays = DEFAULT_CLOSE_DELAYS): number | null {
  if (!closesEarly(text)) return null;
  const caps = [tuned.partialTurnDelayMs, tuned.finalTurnDelayMs].filter(n => Number.isFinite(n) && n > 0);
  return Math.min(COMPLETE_REQUEST_SILENCE_MS, ...caps);
}
