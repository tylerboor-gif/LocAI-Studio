// ── realtimeVoices.ts (v6.8.8.10 session 5, Gate 0.8) — a realtime card's voice, known the moment the card is chosen ──
// Cause (Ty's 12-21 image_0a3748): choosing Gemini Live or Grok Realtime left the composer's pill on "Voice · Loading…" and the
// microphone would not start until he opened the menu and picked a voice. The effective voice of every card was read from
// her Pocket roster (effectiveVoice.ts), so a realtime card with no saved choice got a Pocket voice id its provider refuses,
// and its own roster (static, published, no request) was only read when the menu opened. A realtime card's voice is now its
// last saved choice from its own roster (voicePrefs.ts keeps one per card), else the roster's default (Despina for Gemini
// Live, Eve for Grok), and its roster is there at once. Ids only; nothing is fetched.
import type { TaiSessionMode } from './sessionProtocol';
import type { TaiVoice } from './voiceAdapter';
import { GEMINI_LIVE_VOICES } from './geminiLiveProtocol';
import { OPENAI_LIVE_VOICES, OPENAI_LIVE_VOICE_DEFAULT } from '../../../scripts/openai-live-wire.mjs';   // v6.8.8.13 s5 (B2)
import { XAI_VOICE_ROSTER } from '../../../scripts/tai-voice-preview-rules.mjs';

export const REALTIME_VOICE_MODES: readonly TaiSessionMode[] = Object.freeze(['xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live']);
export const isRealtimeVoiceMode = (m: TaiSessionMode | null | undefined): boolean => !!m && REALTIME_VOICE_MODES.includes(m);
/** The roster's own default for each realtime card. */
export const REALTIME_VOICE_DEFAULT: Readonly<Partial<Record<TaiSessionMode, string>>> = Object.freeze({
  'xai-realtime': 'eve', 'gemini-live-free': GEMINI_LIVE_VOICES.some(v => v.id === 'Despina') ? 'Despina' : GEMINI_LIVE_VOICES[0]!.id, 'gemini-live-paid': GEMINI_LIVE_VOICES.some(v => v.id === 'Despina') ? 'Despina' : GEMINI_LIVE_VOICES[0]!.id,
  'openai-live': OPENAI_LIVE_VOICE_DEFAULT,
});
/** A realtime card's published roster, synchronously (the adapters' own `voices()` read the same lists). Pure. */
export function realtimeVoiceRoster(mode: TaiSessionMode): TaiVoice[] {
  if (mode === 'xai-realtime') return XAI_VOICE_ROSTER.map(v => ({ ...v, locale: 'multi' }));   // v6.8.8.11 s3: all 28, by name and tone, as Gemini Live's
  if (mode === 'gemini-live-free' || mode === 'gemini-live-paid') return GEMINI_LIVE_VOICES.map(v => ({ ...v }));
  if (mode === 'openai-live') return OPENAI_LIVE_VOICES.map(v => ({ ...v, locale: 'multi' }));
  return [];
}
/** The voice a realtime card speaks with: his saved choice when its roster has it, else the roster's default. Pure. */
export function realtimeVoiceFor(mode: TaiSessionMode, saved: string | null | undefined): string | null {
  const roster = realtimeVoiceRoster(mode);
  if (!roster.length) return null;
  const hit = saved ? roster.find(v => v.id.toLowerCase() === saved.toLowerCase()) : undefined;
  return hit?.id ?? REALTIME_VOICE_DEFAULT[mode] ?? roster[0]!.id;
}
