/** v6.8.6.1 Gate F — TAI's voice settings (TAI settings › Voice engines), kept locally like voicePrefs. Choices only.
 *   fallbackAppleVoice the Apple voice that speaks a reply when TIA's own voice (Kyutai Pocket TTS) is not ready, is too
 *                      slow to start (more than firstAudioMs) or fails — never a silent gap.
 * v6.8.6.6 Gate 5d: Qwen3-TTS is removed, and with it the Apple / Qwen3-TTS / Both engine choice. A saved Qwen voice is
 * dropped when read, so TIA's voice comes from the resolver (saved Pocket choice, else the manifest default).
 * Storage failures degrade to the defaults and never throw. Fallbacks are recorded (bounded) with their reason. */
import { taiPrefGet, taiPrefSet } from './prefsStore';
const KEY = 'locai:tai:voice-engines:v1';
/** v6.8.6.3 Gate A (§3.2b) adds:
 *   speed               TIA's speaking speed for every engine, 0.75×–1.5× (default 1.0×): Apple voices at their native
 *                       rate, Qwen3-TTS audio time-stretched at playback with the pitch kept. Applies from the next sentence.
 *   warmWaitMs          when TIA's chosen Qwen3-TTS voice is still loading, how long the first sentence of a reply waits for
 *                       it (default 3 s) before the reply stays silent with its text shown.
 *   appleWhileWarming   "Use the Apple voice while warming up" (off by default): only then may an Apple voice stand in, and
 *                       then for the whole reply (a reply never switches voices). */
/** v6.8.6.4 Gate 6 adds:
 *   pocketPreload      when Kyutai Pocket TTS and TIA's Pocket voice load: at LocAI start, or with the first voice session
 *                      (default). Either way they stay warm until the idle unload. */
/** v6.8.6.5 close adds:
 *   keepReady          "Keep TAI ready while LocAI is open" (on by default): TAI's parts are prepared in the background and
 *                      re-prepared after an unload or a mode switch, and the voice's idle-unload timer is paused. Off: the
 *                      behavior of v6.8.6.4 (parts load when first needed; idle unload applies). */
/** v6.8.8.6 session 6B (C5): the quiet stretch that ends listening, in minutes (TIA › Voice); one of QUIET_MINUTES. */
export const QUIET_MINUTES = Object.freeze([1, 2, 5, 10, 30] as const);
export type QuietMinutes = typeof QUIET_MINUTES[number];
export interface TtsPrefs { fallbackAppleVoice: string | null; firstAudioMs: number; idleUnloadMin: number; speed: number; warmWaitMs: number; appleWhileWarming: boolean; pocketPreload: 'start' | 'first-session'; keepReady: boolean; quietMinutes: QuietMinutes }
export const TTS_DEFAULTS: Readonly<TtsPrefs> = Object.freeze({ fallbackAppleVoice: null, firstAudioMs: 1500, idleUnloadMin: 10, speed: 1, warmWaitMs: 3000, appleWhileWarming: false, pocketPreload: 'first-session', keepReady: true, quietMinutes: 5 });
export const SPEED_MIN = 0.75, SPEED_MAX = 1.5;
/** AVSpeechUtterance's default rate is 0.5 (its range is 0–1); TIA's speed scales it. 1.0× sends no rate (unchanged path). */
export const appleRateFor = (speed: number): number | null => speed === 1 ? null : Math.max(0.1, Math.min(1, 0.5 * speed));
const listeners = new Set<() => void>();
let cache: TtsPrefs | null = null, revision = 0;
function normalize(v: Partial<TtsPrefs>): TtsPrefs {
  return {
    fallbackAppleVoice: typeof v.fallbackAppleVoice === 'string' && v.fallbackAppleVoice.length <= 200 && !v.fallbackAppleVoice.startsWith('qwen:') && !v.fallbackAppleVoice.startsWith('pocket:') ? v.fallbackAppleVoice : null,
    firstAudioMs: Number.isInteger(v.firstAudioMs) && (v.firstAudioMs as number) >= 500 && (v.firstAudioMs as number) <= 5000 ? v.firstAudioMs as number : TTS_DEFAULTS.firstAudioMs,
    idleUnloadMin: Number.isInteger(v.idleUnloadMin) && (v.idleUnloadMin as number) >= 1 && (v.idleUnloadMin as number) <= 120 ? v.idleUnloadMin as number : TTS_DEFAULTS.idleUnloadMin,
    speed: typeof v.speed === 'number' && v.speed >= SPEED_MIN && v.speed <= SPEED_MAX ? Math.round(v.speed * 20) / 20 : TTS_DEFAULTS.speed,
    warmWaitMs: Number.isInteger(v.warmWaitMs) && (v.warmWaitMs as number) >= 1000 && (v.warmWaitMs as number) <= 10000 ? v.warmWaitMs as number : TTS_DEFAULTS.warmWaitMs,
    appleWhileWarming: v.appleWhileWarming === true,
    pocketPreload: v.pocketPreload === 'start' ? 'start' : 'first-session',
    keepReady: v.keepReady !== false,
    quietMinutes: (QUIET_MINUTES as readonly unknown[]).includes(v.quietMinutes) ? v.quietMinutes as QuietMinutes : TTS_DEFAULTS.quietMinutes,
  };
}
export function loadTtsPrefs(): TtsPrefs {
  if (cache) return cache;
  let v: Partial<TtsPrefs> = {};
  try { const raw = JSON.parse(taiPrefGet(KEY) ?? '{}'); if (raw && typeof raw === 'object') v = raw; } catch { v = {}; }
  return (cache = normalize(v));
}
export function saveTtsPrefs(patch: Partial<TtsPrefs>): TtsPrefs {
  cache = normalize({ ...loadTtsPrefs(), ...patch });
  try { taiPrefSet(KEY, JSON.stringify(cache)); } catch { /* private mode: this page only */ }
  revision++; for (const f of listeners) f();
  return cache;
}
export const subscribeTtsPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const ttsPrefsRevision = () => revision;
export function resetTtsPrefsForTests() { cache = null; fallbacks.length = 0; try { taiPrefSet(KEY, null); } catch { /* none */ } revision++; }
export const isQwenVoice = (id: string | null | undefined) => typeof id === 'string' && /^qwen:/.test(id);
export const DEFAULT_TAI_VOICE = 'pocket:paul';
/** v6.8.6.6 Gate 5d: a saved Qwen3-TTS voice (removed) is no choice at all, so the resolver decides (saved Pocket choice,
 *  else the Pocket manifest's default). Anything else is kept as it is. */
export const usableVoiceId = <T extends string | null | undefined>(id: T): T | null => isQwenVoice(id) ? null : id;
/** v6.8.6.4 Gate 6: a Kyutai Pocket TTS voice (pocket:<voice>), and any voice LocAI synthesizes (Pocket or Qwen). */
export const isPocketVoice = (id: string | null | undefined) => typeof id === 'string' && /^pocket:[a-z][a-z0-9_-]{0,39}$/.test(id);
export const isGeneratedVoice = (id: string | null | undefined) => isQwenVoice(id) || isPocketVoice(id);
/** Which engine a voice id belongs to. */
export const engineOfVoice = (id: string | null | undefined): 'pocket' | 'qwen' | 'apple' => isPocketVoice(id) ? 'pocket' : isQwenVoice(id) ? 'qwen' : 'apple';

/** The voice menu: installed Kyutai Pocket TTS voices first (TIA's voice), then the Apple voices (the fallback). */
export function voiceMenu<T extends { id: string; engine?: string }>(apple: readonly T[], pocket: readonly T[] = []): T[] { return [...pocket, ...apple]; }

/* ── fallback receipts (bounded; reasons only, never text) ── */
export interface TtsFallback { at: number; utteranceId: string; voiceId: string; reason: string; fallbackVoiceId: string | null; partial?: boolean; /** The reply it belongs to, when LocAI Voice named one. */ replyId?: string; /** A buffered or earlier event, not this session's reply. */ historical?: boolean }
const fallbacks: TtsFallback[] = [];
export function noteTtsFallback(f: TtsFallback) { fallbacks.unshift(f); fallbacks.length = Math.min(fallbacks.length, 50); revision++; for (const l of listeners) l(); }
export const ttsFallbacks = (): readonly TtsFallback[] => fallbacks;
export const FALLBACK_COPY: Readonly<Record<string, string>> = Object.freeze({
  'slow-first-audio': 'TIA’s voice took too long to start, so Apple spoke this reply',
    'no-voice': 'That voice is gone, so Apple spoke',
  'synthesis': 'TIA’s voice failed, so Apple spoke this reply',
  'synthesis-failed': 'TIA’s voice failed, so Apple spoke this reply',
  'failed-mid-sentence': 'TIA’s voice stopped mid-sentence; Apple repeated the sentence',
  'no-audio': 'TIA’s voice produced no audio, so Apple spoke',
  'worker-crash': 'The Pocket voice engine crashed, so Apple spoke the rest of this reply',
  'pocket-not-ready': 'Kyutai Pocket TTS was not loaded yet, so Apple spoke this whole reply',
  'voice-missing': 'That Pocket voice is not installed, so Apple spoke this whole reply',
  'voice-unknown': 'That Pocket voice is not in your voice manifest, so Apple spoke this whole reply',
  'qwen-retired': 'That was a Qwen3-TTS voice, which is removed, so Apple spoke this whole reply',
});
