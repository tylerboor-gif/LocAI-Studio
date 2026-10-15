/** v6.8.3 — per-transport TAI voice choice, kept locally. Voice ids only; never credentials. Apple and xAI voices
 *  are separate namespaces and independent of Siri. Storage failures degrade to defaults, never throw. */
import type { TaiSessionMode } from './sessionProtocol';
const KEY = 'locai:tai:voices:v1';
export type VoicePrefs = Partial<Record<TaiSessionMode, string>>;
export function loadVoicePrefs(): VoicePrefs {
  try { const v = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => ['apple-local', 'qwen-local', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid'].includes(k) && typeof x === 'string' && x.length <= 200)) as VoicePrefs : {}; }
  catch { return {}; }
}
export function saveVoicePrefs(p: VoicePrefs) { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(p)); } catch { /* private mode: keep in memory */ } }
