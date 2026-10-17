/** v6.8.3 — per-transport TAI voice choice, kept locally. Voice ids only; never credentials. Apple and xAI voices
 *  are separate namespaces and independent of Siri. Storage failures degrade to defaults, never throw. */
import type { TaiSessionMode } from './sessionProtocol';
const KEY = 'locai:tai:voices:v1';
export type VoicePrefs = Partial<Record<TaiSessionMode, string>>;
export function loadVoicePrefs(): VoicePrefs {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid'].includes(k) && typeof x === 'string' && x.length <= 200)) as VoicePrefs : {}; }
  catch { return {}; }
}
export function saveVoicePrefs(p: VoicePrefs) { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: keep in memory */ } }

const MODE_KEY = 'locai:tai:preferred-transport:v1';
export function loadTaiTransportPreference(): TaiSessionMode {
  /* v6.8.5 M3: the fixture-dialogue option left the selector; a stored choice of it opens as Rehearsal (still no audio model). */
  try { const stored = globalThis.localStorage?.getItem(MODE_KEY); const mode = stored === 'apple-local' ? 'fixture' : stored; return ['text','fixture','apple-local','qwen-local','qwen-text','xai-realtime','gemini-live-free','gemini-live-paid','apple-intelligence','qwen-apple'].includes(mode ?? '') ? mode as TaiSessionMode : 'text'; }
  catch { return 'text'; }
}
/** An inert next-session preference. Never a persisted session or approval. */
export function saveTaiTransportPreference(mode: TaiSessionMode): void { try { globalThis.localStorage?.setItem(MODE_KEY, mode); } catch { /* private mode */ } }
