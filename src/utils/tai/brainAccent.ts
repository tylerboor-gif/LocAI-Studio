// ── tai/brainAccent.ts (v6.8.8 D2) — the colour of the brain TIA will use, for her panels ──
// Ty, 2026-11-20: a switch's "on" colour on TAI's panels follows the selected model card, the way each provider space
// wears its own accent. The mechanism is the provider spaces' own: an attribute on the app shell (`data-space` there,
// `data-tai-brain` here) that the stylesheet maps to the colour (70-v6852-tai-models.css, the same values as the model
// cards' --card-accent). This module only says which card is selected; it holds no colour.
// v6.8.8.7 s4 (P2): while "Apple + Paid Cloud" is selected, the accent is its provider's (Gemini cobalt, Claude clay), so
// the whole side rail and the chip on TIA's tab take it; another card selected, they return.
import { subscribeTaiPrefs } from './prefsStore';
import { cardForMode, type TaiModelCardId } from './modelConfig';
import { loadTaiTransportPreference, TAI_TRANSPORT_PREF_KEY } from './voicePrefs';
import { paidChoice, paidModelOf, subscribePaidChoice } from './brains/paidChoice';
import { loadDeepBrain, subscribeDeepBrain } from './brains/deepSeat';   // v6.8.8.9 s2 (E4)
import { seatedLocalModel } from './localModels';   // v6.8.8.9 s4 (S3)
import type { TaiSessionMode } from './sessionProtocol';

export type TaiBrainAccent = 'apple' | 'qwen' | 'hybrid' | 'xai' | 'gemini' | /** v6.8.8.13 s5 (B2) */ 'openai' | /** v6.8.8.7 s4 (P2) */ 'claude' | /** v6.8.8.9 s4 (S3): a local model's own tint */ 'gemma';
/** Each model card's accent (what `data-provider` on a card says). The paid card's is its provider's (paidAccent). */
export const CARD_ACCENT: Readonly<Record<TaiModelCardId, TaiBrainAccent>> = { 'apple-intelligence': 'apple', 'qwen-apple': 'hybrid', 'paid-apple': 'gemini', macgpt: 'apple', 'xai-realtime': 'xai', 'gemini-live-free': 'gemini', 'gemini-live-paid': 'gemini', 'openai-live': 'openai' };
/** P2: the paid card's accent: the provider of the model chosen (Gemini by default, before anything is chosen). */
export function paidAccent(model: string | null | undefined = paidChoice()?.model): TaiBrainAccent { return paidModelOf(model)?.provider === 'anthropic' ? 'claude' : 'gemini'; }
/* v6.8.8.9 s2 (E4, Ty 12-14: "Give the seat Qwen's tint"). Cause: the accent switched only for the paid card's provider, so
   the Apple + deep brain card wore the hybrid's colour whoever held the seat. Now, with Deep brain set to the model on this
   Mac, that card, the side rail and the chip take the `qwen` accent, as they take Claude's or Gemini's for the paid card. */
/** A card's accent: the paid card's by its provider; the Apple + deep brain card's by the brain in the deep seat. */
/* v6.8.8.9 s4 (S3): with a model on this Mac in the seat, the accent is that model's tint (its profile's `tint`). */
export const localAccent = (): TaiBrainAccent => { const t = seatedLocalModel().tint; return (LOCAL_TINTS as readonly string[]).includes(t) ? t as TaiBrainAccent : 'qwen'; };
/** The tints a local model's profile may name (each has its colour in 70-v6852-tai-models.css). */
export const LOCAL_TINTS = Object.freeze(['qwen', 'gemma'] as const);
export const accentOfCard = (card: TaiModelCardId): TaiBrainAccent => (card === 'paid-apple' ? paidAccent() : card === 'qwen-apple' && loadDeepBrain() === 'qwen' ? localAccent() : CARD_ACCENT[card]);
/** The accent of the card that owns `mode` (default: the saved next-session choice); null for Notes only and the fixtures.
 *  P2: the paid card is chosen for this run only, so while it is selected its accent stands whatever was saved. */
export function taiBrainAccent(mode: TaiSessionMode = loadTaiTransportPreference()): TaiBrainAccent | null {
  if (paidChoice()) return paidAccent();
  const card = cardForMode(mode); return card ? accentOfCard(card) : null;
}
/** Called when the saved choice changes, or the paid card is selected or left. */
export const subscribeTaiBrain = (f: () => void) => {
  const a = subscribeTaiPrefs(key => { if (key === TAI_TRANSPORT_PREF_KEY) f(); }), b = subscribePaidChoice(f), c = subscribeDeepBrain(f);   // E4: and the Deep brain
  return () => { a(); b(); c(); };
};
