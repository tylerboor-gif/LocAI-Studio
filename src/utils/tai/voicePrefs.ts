/** v6.8.3 — per-transport TAI voice choice, kept locally. Voice ids only; never credentials. Apple and xAI voices
 *  are separate namespaces and independent of Siri. Storage failures degrade to defaults, never throw. */
import { taiPrefGet, taiPrefSet } from './prefsStore';
import type { TaiSessionMode } from './sessionProtocol';
import { usableVoiceId } from './ttsPrefs';
const KEY = 'locai:tai:voices:v1';
export type VoicePrefs = Partial<Record<TaiSessionMode, string>>;
export function loadVoicePrefs(): VoicePrefs {
  try { const v = JSON.parse(taiPrefGet(KEY) ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k, x]) => ['apple-local', 'qwen-local', 'apple-intelligence', 'qwen-apple', 'macgpt', 'xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live'].includes(k) && typeof x === 'string' && x.length <= 200).map(([k, x]) => [k, usableVoiceId(x as string)]).filter(([, x]) => !!x)) as VoicePrefs : {}; }   // v6.8.6.6 Gate 5d: a saved Qwen voice is dropped: the resolver's default speaks
  catch { return {}; }
}
export function saveVoicePrefs(p: VoicePrefs) { try { taiPrefSet(KEY, JSON.stringify(p)); } catch { /* private mode: keep in memory */ } }

const MODE_KEY = 'locai:tai:preferred-transport:v1';
/** v6.8.8 D2: the key of the saved next-session choice (brainAccent.ts listens for it). */
export const TAI_TRANSPORT_PREF_KEY = MODE_KEY;
/* v6.8.5.3 Gate E — the rehearsal (fixture) transports leave TAI's settings rail. They stay as deterministic fixtures for
   tests and owner diagnostics: TAI Tuning › Diagnostics can show them again ("Deterministic fixture sessions", off by
   default). A saved preference for one is honoured only while that switch is on; otherwise it reads as Notes only. */
export const FIXTURE_TRANSPORTS: ReadonlySet<TaiSessionMode> = new Set(['fixture', 'apple-local']);
const FIXTURE_KEY = 'locai.tai.fixtureTransports';
const fixtureListeners = new Set<() => void>();
export const fixtureTransportsEnabled = (): boolean => { try { return taiPrefGet(FIXTURE_KEY) === '1'; } catch { return false; } };
export function setFixtureTransports(on: boolean) { try { if (on) taiPrefSet(FIXTURE_KEY, '1'); else taiPrefSet(FIXTURE_KEY, null); } catch { /* a convenience */ } for (const f of fixtureListeners) f(); }
export const subscribeFixtureTransports = (f: () => void) => { fixtureListeners.add(f); return () => { fixtureListeners.delete(f); }; };
export function loadTaiTransportPreference(): TaiSessionMode {
  try { const mode = taiPrefGet(MODE_KEY); if (FIXTURE_TRANSPORTS.has(mode as TaiSessionMode) && !fixtureTransportsEnabled()) return 'text'; return ['text','fixture','apple-local','qwen-local','qwen-text','xai-realtime','gemini-live-free','gemini-live-paid','openai-live','apple-intelligence','qwen-apple','macgpt'].includes(mode ?? '') ? mode as TaiSessionMode : 'text'; }
  catch { return 'text'; }
}
/** An inert next-session preference. Never a persisted session or approval. */
export function saveTaiTransportPreference(mode: TaiSessionMode): void { try { taiPrefSet(MODE_KEY, mode); } catch { /* private mode */ } }
