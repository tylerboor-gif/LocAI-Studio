// ── scripts/tai-voice-preview-rules.mjs (v6.8.8.11 session 2, Gate B; Ty 12-22, locked) — cloud voice previews: the shared rules ──
// One copy of what the launcher (tai-voice-preview.mjs) and the page (src/utils/tai/voicePreviews.ts) must agree on: which
// voices each provider has, how a sample text is cleaned, what makes two clips the same clip, and what a clip costs. No Node
// import: the browser build reads it.
import { GEMINI_LIVE_VOICES } from './gemini-live-wire.mjs';

/** Grok Realtime's voices: xAI's 28 built-in ones, which its speech-to-speech and its text-to-speech both take by these ids
 *  (xAI's docs, 2026-12-22; Ty, 12-22: all of them). The adapter, the voice picker and the preview read this one list. */
export const XAI_VOICE_ROSTER = Object.freeze([
  { id: 'ara', label: 'Ara · Warm & friendly' },
  { id: 'eve', label: 'Eve · Energetic & upbeat, British' },
  { id: 'leo', label: 'Leo · Authoritative & strong, British' },
  { id: 'rex', label: 'Rex · Confident & clear' },
  { id: 'sal', label: 'Sal · Smooth & balanced' },
  { id: 'carina', label: 'Carina · Soft & soothing' },
  { id: 'zagan', label: 'Zagan · Powerful & dramatic' },
  { id: 'helix', label: 'Helix · Bold & dynamic' },
  { id: 'orion', label: 'Orion · Rich & cinematic' },
  { id: 'luna', label: 'Luna · Gentle & nurturing' },
  { id: 'iris', label: 'Iris · Friendly & upbeat' },
  { id: 'altair', label: 'Altair · Elegant & refined' },
  { id: 'zenith', label: 'Zenith · Sharp & focused' },
  { id: 'perseus', label: 'Perseus · Strong & confident' },
  { id: 'helios', label: 'Helios · Upbeat & versatile' },
  { id: 'lux', label: 'Lux · Grounded & calm' },
  { id: 'kepler', label: 'Kepler · Inventive & charismatic' },
  { id: 'rigel', label: 'Rigel · Precise & professional, Australian' },
  { id: 'cosmo', label: 'Cosmo · Bright & curious' },
  { id: 'celeste', label: 'Celeste · Compassionate & reassuring' },
  { id: 'ursa', label: 'Ursa · Friendly & warm' },
  { id: 'sirius', label: 'Sirius · Quick-witted & playful' },
  { id: 'lumen', label: 'Lumen · Warm & articulate' },
  { id: 'castor', label: 'Castor · Charismatic & easygoing' },
  { id: 'naksh', label: 'Naksh · Warm & thoughtful, Indian' },
  { id: 'atlas', label: 'Atlas · Confident & commanding' },
  { id: 'aurora', label: 'Aurora · Serene & steady' },
  { id: 'liora', label: 'Liora · Calm & grounded' },
].map(v => Object.freeze(v)));
export const XAI_REALTIME_VOICES = Object.freeze(XAI_VOICE_ROSTER.map(v => v.id));
export const PREVIEW_PROVIDERS = Object.freeze(['gemini', 'xai']);
export const PREVIEW_TEXT_MAX = 240;
export const PREVIEW_TEXT_DEFAULT = 'Hey boss, ready whenever you are.';
export const PREVIEW_MODEL = Object.freeze({ gemini: 'gemini-3.8-flash-lite-tts', xai: 'xai-tts' });

/** A sample text as it is sent and kept: one line, its ends trimmed. Null when it is empty, too long or not text. Pure. */
export function previewText(text) {
  if (typeof text !== 'string') return null;
  const t = text.normalize('NFC').replace(/\s+/g, ' ').trim();
  return t && t.length <= PREVIEW_TEXT_MAX ? t : null;
}
/** The provider's own spelling of a voice (Gemini's names are matched exactly), or null when it has no such voice. Pure. */
export function previewVoice(provider, voiceId) {
  const ids = provider === 'gemini' ? GEMINI_LIVE_VOICES.map(v => v.id) : provider === 'xai' ? XAI_REALTIME_VOICES : [], want = typeof voiceId === 'string' ? voiceId.trim().toLowerCase() : '';
  return ids.find(id => id.toLowerCase() === want) ?? null;
}
/** What makes a clip the same clip; the launcher names its file by this text's SHA-256. Pure. */
export const previewIdentity = (provider, voiceId, text) => `${provider}|${String(voiceId).toLowerCase()}|${text}`;

/* Prices. xAI: $15 per million characters (docs, 2026-12-22). Gemini 3.8 Flash-Lite TTS, paid tier (Google's model page,
   2026-12-22): text in and audio out per million tokens, 25 audio tokens a second, both doubling on 2027-01-01; the free tier
   costs nothing and Google may use what is sent to improve its products. */
export const XAI_TTS_USD_PER_CHAR = 15 / 1_000_000;
export const GEMINI_TTS_PRICE_CHANGE_AT = Date.UTC(2027, 0, 1, 8);   // midnight of 2027-01-01, Pacific
export const GEMINI_AUDIO_TOKENS_PER_SECOND = 25;
/** Dollars per token at a time. Pure. */
export const geminiTtsRate = (at) => (at < GEMINI_TTS_PRICE_CHANGE_AT ? { textIn: 0.5 / 1e6, audioOut: 6 / 1e6 } : { textIn: 1 / 1e6, audioOut: 12 / 1e6 });
/** About how many characters she says in a second, for an estimate before there is any audio. */
const CHARS_PER_SECOND = 14;
const real = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
/** What a clip costs, in dollars: from the provider's own token counts when it gave them, else from the clip's length in
 *  seconds, else from the text. Pure. */
export function previewUsd({ provider, tier = 'paid', text, at, usage = null, seconds = null }) {
  if (provider === 'xai') return text.length * XAI_TTS_USD_PER_CHAR;
  if (tier === 'free') return 0;
  const r = geminiTtsRate(at), out = real(usage?.candidatesTokenCount) && usage.candidatesTokenCount > 0 ? usage.candidatesTokenCount : (real(seconds) && seconds > 0 ? seconds : Math.max(1, text.length / CHARS_PER_SECOND)) * GEMINI_AUDIO_TOKENS_PER_SECOND;
  return (real(usage?.promptTokenCount) && usage.promptTokenCount > 0 ? usage.promptTokenCount : Math.ceil(text.length / 4)) * r.textIn + out * r.audioOut;
}
