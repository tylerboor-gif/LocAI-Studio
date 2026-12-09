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
import type { TaiSessionMode } from './sessionProtocol';

export type TaiBrainAccent = 'apple' | 'qwen' | 'hybrid' | 'xai' | 'gemini' | /** v6.8.8.7 s4 (P2) */ 'claude';
/** Each model card's accent (what `data-provider` on a card says). The paid card's is its provider's (paidAccent). */
export const CARD_ACCENT: Readonly<Record<TaiModelCardId, TaiBrainAccent>> = { 'apple-intelligence': 'apple', qwen: 'qwen', 'qwen-apple': 'hybrid', 'paid-apple': 'gemini', macgpt: 'apple', 'xai-realtime': 'xai', 'gemini-live-free': 'gemini', 'gemini-live-paid': 'gemini' };
/** P2: the paid card's accent: the provider of the model chosen (Gemini by default, before anything is chosen). */
export function paidAccent(model: string | null | undefined = paidChoice()?.model): TaiBrainAccent { return paidModelOf(model)?.provider === 'anthropic' ? 'claude' : 'gemini'; }
/** A card's accent, the paid card's by its provider. */
export const accentOfCard = (card: TaiModelCardId): TaiBrainAccent => (card === 'paid-apple' ? paidAccent() : CARD_ACCENT[card]);
/** The accent of the card that owns `mode` (default: the saved next-session choice); null for Notes only and the fixtures.
 *  P2: the paid card is chosen for this run only, so while it is selected its accent stands whatever was saved. */
export function taiBrainAccent(mode: TaiSessionMode = loadTaiTransportPreference()): TaiBrainAccent | null {
  if (paidChoice()) return paidAccent();
  const card = cardForMode(mode); return card ? accentOfCard(card) : null;
}
/** Called when the saved choice changes, or the paid card is selected or left. */
export const subscribeTaiBrain = (f: () => void) => {
  const a = subscribeTaiPrefs(key => { if (key === TAI_TRANSPORT_PREF_KEY) f(); }), b = subscribePaidChoice(f);
  return () => { a(); b(); };
};
