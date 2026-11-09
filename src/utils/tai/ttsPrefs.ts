/** v6.8.6.1 Gate F — TAI's voice engines (TAI settings › Voice engines), kept locally like voicePrefs. Choices only.
 *
 *   engines            which voices the composer's voice menu offers: Apple · Qwen3-TTS · Both. Until the owner chooses,
 *                      it is Both once a Qwen3-TTS voice is saved, Apple before that. Apple voices never disappear unless
 *                      the owner picks Qwen3-TTS only.
 *   fallbackAppleVoice the Apple voice that speaks a sentence when Qwen3-TTS is not ready, is too slow to start (more than
 *                      firstAudioMs) or fails — never a silent gap.
 * Storage failures degrade to the defaults and never throw. Fallbacks are recorded (bounded) with their reason. */
export type VoiceEngines = 'apple' | 'qwen' | 'both';
const KEY = 'locai:tai:voice-engines:v1';
/** v6.8.6.3 Gate A (§3.2b) adds:
 *   speed               TAI's speaking speed for every engine, 0.75×–1.5× (default 1.0×): Apple voices at their native
 *                       rate, Qwen3-TTS audio time-stretched at playback with the pitch kept. Applies from the next sentence.
 *   warmWaitMs          when TAI's chosen Qwen3-TTS voice is still loading, how long the first sentence of a reply waits for
 *                       it (default 3 s) before the reply stays silent with its text shown.
 *   appleWhileWarming   "Use the Apple voice while warming up" (off by default): only then may an Apple voice stand in, and
 *                       then for the whole reply (a reply never switches voices). */
/** v6.8.6.4 Gate 6 adds:
 *   pocketPreload      when Kyutai Pocket TTS and TAI's Pocket voice load: at LocAI start, or with the first voice session
 *                      (default). Either way they stay warm until the idle unload. */
/** v6.8.6.5 close adds:
 *   keepReady          "Keep TAI ready while LocAI is open" (on by default): TAI's parts are prepared in the background and
 *                      re-prepared after an unload or a mode switch, and the voice's idle-unload timer is paused. Off: the
 *                      behavior of v6.8.6.4 (parts load when first needed; idle unload applies). */
export interface TtsPrefs { engines: VoiceEngines | null; fallbackAppleVoice: string | null; firstAudioMs: number; idleUnloadMin: number; speed: number; warmWaitMs: number; appleWhileWarming: boolean; pocketPreload: 'start' | 'first-session'; keepReady: boolean }
export const TTS_DEFAULTS: Readonly<TtsPrefs> = Object.freeze({ engines: null, fallbackAppleVoice: null, firstAudioMs: 1500, idleUnloadMin: 10, speed: 1, warmWaitMs: 3000, appleWhileWarming: false, pocketPreload: 'first-session', keepReady: true });
export const SPEED_MIN = 0.75, SPEED_MAX = 1.5;
/** AVSpeechUtterance's default rate is 0.5 (its range is 0–1); TAI's speed scales it. 1.0× sends no rate (unchanged path). */
export const appleRateFor = (speed: number): number | null => speed === 1 ? null : Math.max(0.1, Math.min(1, 0.5 * speed));
const listeners = new Set<() => void>();
let cache: TtsPrefs | null = null, revision = 0;
function normalize(v: Partial<TtsPrefs>): TtsPrefs {
  return {
    engines: v.engines === 'apple' || v.engines === 'qwen' || v.engines === 'both' ? v.engines : null,
    fallbackAppleVoice: typeof v.fallbackAppleVoice === 'string' && v.fallbackAppleVoice.length <= 200 && !v.fallbackAppleVoice.startsWith('qwen:') && !v.fallbackAppleVoice.startsWith('pocket:') ? v.fallbackAppleVoice : null,
    firstAudioMs: Number.isInteger(v.firstAudioMs) && (v.firstAudioMs as number) >= 500 && (v.firstAudioMs as number) <= 5000 ? v.firstAudioMs as number : TTS_DEFAULTS.firstAudioMs,
    idleUnloadMin: Number.isInteger(v.idleUnloadMin) && (v.idleUnloadMin as number) >= 1 && (v.idleUnloadMin as number) <= 120 ? v.idleUnloadMin as number : TTS_DEFAULTS.idleUnloadMin,
    speed: typeof v.speed === 'number' && v.speed >= SPEED_MIN && v.speed <= SPEED_MAX ? Math.round(v.speed * 20) / 20 : TTS_DEFAULTS.speed,
    warmWaitMs: Number.isInteger(v.warmWaitMs) && (v.warmWaitMs as number) >= 1000 && (v.warmWaitMs as number) <= 10000 ? v.warmWaitMs as number : TTS_DEFAULTS.warmWaitMs,
    appleWhileWarming: v.appleWhileWarming === true,
    pocketPreload: v.pocketPreload === 'start' ? 'start' : 'first-session',
    keepReady: v.keepReady !== false,
  };
}
export function loadTtsPrefs(): TtsPrefs {
  if (cache) return cache;
  let v: Partial<TtsPrefs> = {};
  try { const raw = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}'); if (raw && typeof raw === 'object') v = raw; } catch { v = {}; }
  return (cache = normalize(v));
}
export function saveTtsPrefs(patch: Partial<TtsPrefs>): TtsPrefs {
  cache = normalize({ ...loadTtsPrefs(), ...patch });
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(cache)); } catch { /* private mode: this page only */ }
  revision++; for (const f of listeners) f();
  return cache;
}
export const subscribeTtsPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const ttsPrefsRevision = () => revision;
export function resetTtsPrefsForTests() { cache = null; savedVoiceCount = 0; fallbacks.length = 0; try { globalThis.localStorage?.removeItem(KEY); globalThis.localStorage?.removeItem(COUNT_KEY); } catch { /* none */ } revision++; }
/** The engines in force: the owner's choice, else Both once a Qwen3-TTS voice is saved, else Apple. */
const COUNT_KEY = 'locai:tai:saved-voice-count:v1';
let savedVoiceCount = (() => { try { const n = Number(globalThis.localStorage?.getItem(COUNT_KEY) ?? 0); return Number.isInteger(n) && n >= 0 && n <= 50 ? n : 0; } catch { return 0; } })();
export function noteSavedVoiceCount(n: number) { if (savedVoiceCount !== n) { savedVoiceCount = n; try { globalThis.localStorage?.setItem(COUNT_KEY, String(n)); } catch { /* page only */ } revision++; for (const f of listeners) f(); } }
export const effectiveEngines = (savedQwenVoices = savedVoiceCount): VoiceEngines => { const e = loadTtsPrefs().engines ?? (savedQwenVoices > 0 ? 'both' : 'apple'); return qwenRetired() && e === 'qwen' ? 'both' : e; };
export const isQwenVoice = (id: string | null | undefined) => typeof id === 'string' && /^qwen:/.test(id);
/** v6.8.6.4 Owner Stop B (2026-11-07): Qwen3-TTS is retired. Its voices stay LISTED but unavailable (never selectable, never
 *  synthesized: the launcher hands any Qwen request to Apple at once, reason 'qwen-retired'); its modules leave in a later
 *  build. A saved Qwen choice reads as TAI's default voice, Kyutai Pocket TTS "paul" (the owner's pick by ear). The owner's
 *  own model files are never touched by LocAI (house rule 5): removing them is the setup script's `cleanup` step. */
export const qwenRetired = (): boolean => (globalThis as { __locaiQwenRollback?: boolean }).__locaiQwenRollback !== true;
/** Tests of the Qwen rollback path (kept until its modules leave) switch the retirement off for their own run. */
export function setQwenRollbackForTests(on: boolean) { (globalThis as { __locaiQwenRollback?: boolean }).__locaiQwenRollback = on; revision++; }
export const DEFAULT_TAI_VOICE = 'pocket:paul';
export const QWEN_RETIRED_NOTE = 'Unavailable: Qwen3-TTS is retired. TAI speaks with Kyutai Pocket TTS.';
/** The voice TAI actually uses for a saved choice: a retired Qwen voice becomes the default Pocket voice. */
export const usableVoiceId = <T extends string | null | undefined>(id: T): T | string => qwenRetired() && isQwenVoice(id) ? DEFAULT_TAI_VOICE : id;
/** v6.8.6.4 Gate 6: a Kyutai Pocket TTS voice (pocket:<voice>), and any voice LocAI synthesizes (Pocket or Qwen). */
export const isPocketVoice = (id: string | null | undefined) => typeof id === 'string' && /^pocket:[a-z][a-z0-9_-]{0,39}$/.test(id);
export const isGeneratedVoice = (id: string | null | undefined) => isQwenVoice(id) || isPocketVoice(id);
/** Which engine a voice id belongs to. */
export const engineOfVoice = (id: string | null | undefined): 'pocket' | 'qwen' | 'apple' => isPocketVoice(id) ? 'pocket' : isQwenVoice(id) ? 'qwen' : 'apple';

/** The voice menu for one mode: Apple voices and/or Qwen3-TTS voices, by the engine selection. Order: Qwen first when on. */
/** v6.8.6.4 Gate 6: installed Kyutai Pocket TTS voices lead the menu whatever the Apple/Qwen choice (TAI's new voice);
 *  Apple voices stay (fallback), and Qwen stays selectable as a rollback until the owner runs the setup script's cleanup. */
export function voicesForEngines<T extends { id: string; engine?: 'apple' | 'qwen' | 'pocket' }>(apple: readonly T[], qwen: readonly T[], engines: VoiceEngines, pocket: readonly T[] = []): T[] {
  // Owner Stop B: retired Qwen voices go last, after the Apple voices (listed as unavailable by the caller).
  if (qwenRetired()) return [...pocket, ...apple, ...(engines === 'apple' ? [] : qwen)];
  return [...pocket, ...(engines === 'apple' ? [...apple] : engines === 'qwen' ? [...qwen] : [...qwen, ...apple])];
}

/* ── fallback receipts (bounded; reasons only, never text) ── */
export interface TtsFallback { at: number; utteranceId: string; voiceId: string; reason: string; fallbackVoiceId: string | null; partial?: boolean }
const fallbacks: TtsFallback[] = [];
export function noteTtsFallback(f: TtsFallback) { fallbacks.unshift(f); fallbacks.length = Math.min(fallbacks.length, 50); revision++; for (const l of listeners) l(); }
export const ttsFallbacks = (): readonly TtsFallback[] => fallbacks;
export const FALLBACK_COPY: Readonly<Record<string, string>> = Object.freeze({
  'slow-first-audio': 'Qwen3-TTS took too long to start, so Apple spoke this sentence',
  'not-downloaded': 'The Qwen3-TTS model is not downloaded, so Apple spoke',
  'no-voice': 'That saved voice is gone, so Apple spoke',
  'synthesis': 'Qwen3-TTS failed, so Apple spoke this sentence',
  'synthesis-failed': 'Qwen3-TTS failed, so Apple spoke this sentence',
  'failed-mid-sentence': 'Qwen3-TTS stopped mid-sentence; Apple repeated the sentence',
  'no-audio': 'Qwen3-TTS produced no audio, so Apple spoke',
  'worker-crash': 'The Pocket voice engine crashed, so Apple spoke the rest of this reply',
  'pocket-not-ready': 'Kyutai Pocket TTS was not loaded yet, so Apple spoke this whole reply',
  'voice-missing': 'That Pocket voice is not installed, so Apple spoke this whole reply',
  'voice-unknown': 'That Pocket voice is not in your voice manifest, so Apple spoke this whole reply',
  'qwen-retired': 'Qwen3-TTS is retired, so Apple spoke this whole reply',
});
