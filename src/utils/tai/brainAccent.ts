// ── tai/brainAccent.ts (v6.8.8 D2) — the colour of the brain TIA will use, for her panels ──
// Ty, 2026-11-20: a switch's "on" colour on TAI's panels follows the selected model card, the way each provider space
// wears its own accent. The mechanism is the provider spaces' own: an attribute on the app shell (`data-space` there,
// `data-tai-brain` here) that the stylesheet maps to the colour (70-v6852-tai-models.css, the same values as the model
// cards' --card-accent). This module only says which card is selected; it holds no colour.
import { subscribeTaiPrefs } from './prefsStore';
import { cardForMode, type TaiModelCardId } from './modelConfig';
import { loadTaiTransportPreference, TAI_TRANSPORT_PREF_KEY } from './voicePrefs';
import type { TaiSessionMode } from './sessionProtocol';

export type TaiBrainAccent = 'apple' | 'qwen' | 'hybrid' | 'xai' | 'gemini';
/** Each model card's accent (what `data-provider` on a card says). */
export const CARD_ACCENT: Readonly<Record<TaiModelCardId, TaiBrainAccent>> = { 'apple-intelligence': 'apple', qwen: 'qwen', 'qwen-apple': 'hybrid', macgpt: 'apple', 'xai-realtime': 'xai', 'gemini-live-free': 'gemini', 'gemini-live-paid': 'gemini' };
/** The accent of the card that owns `mode` (default: the saved next-session choice); null for Notes only and the fixtures. */
export function taiBrainAccent(mode: TaiSessionMode = loadTaiTransportPreference()): TaiBrainAccent | null { const card = cardForMode(mode); return card ? CARD_ACCENT[card] ?? null : null; }
/** Called when the saved choice changes. */
export const subscribeTaiBrain = (f: () => void) => subscribeTaiPrefs(key => { if (key === TAI_TRANSPORT_PREF_KEY) f(); });
