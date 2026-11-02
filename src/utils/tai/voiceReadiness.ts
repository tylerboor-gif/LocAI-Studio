// ── voiceReadiness.ts (v6.8.6.3 Gate A, §3.2/§3.2b) — is TAI's chosen voice ready to speak? ─────────────────────────
//
// A Qwen3-TTS voice needs its model loaded before its first sentence. Before this build it loaded lazily on the first
// sentence, so every sentence until the load finished was spoken by the Apple system default (the owner heard "TAI's
// voice reset to the Apple default" and "Apple, then Qwen halfway through a reply"). Now:
//   - choosing a voice ("Use as TAI's voice", the voice menu), LocAI starting with one selected, a session starting and
//     each owner turn warm it (a load happens only when it is not already loaded);
//   - readiness is shown in TAI Voice and Diagnostics: ready · warming · cold (loads before TAI speaks) · unavailable
//     (with the exact reason, e.g. the Base model is not downloaded or the saved voice was deleted).
// Owner-invoked launcher calls only; no work on import.
import { isQwenVoice } from './ttsPrefs';

export type VoiceReadinessState = 'ready' | 'warming' | 'cold' | 'unavailable' | 'apple' | 'unknown';
export interface VoiceReadiness { voiceId: string | null; state: VoiceReadinessState; reason?: string; code?: string; at: number; warmMs?: number | null }

type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
export function setVoiceReadinessTransportForTests(f: Fetch | null): void { fetchImpl = f ?? ((...a) => fetch(...a)); }
const HEADERS = { 'X-LocAI-Client': 'locai-app' };

const latest = new Map<string, VoiceReadiness>();
const listeners = new Set<() => void>();
let revision = 0;
const changed = () => { revision++; for (const f of [...listeners]) { try { f(); } catch { /* never breaks readiness */ } } };
export const subscribeVoiceReadiness = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const voiceReadinessRevision = () => revision;
export const lastVoiceReadiness = (voiceId: string | null | undefined): VoiceReadiness | null => voiceId ? latest.get(voiceId) ?? null : null;
const put = (r: VoiceReadiness) => { latest.set(r.voiceId ?? '', r); changed(); return r; };

/** Ask the launcher. An Apple voice (or none) is always ready: Apple speech needs no load. */
export async function checkVoiceReadiness(voiceId: string | null | undefined): Promise<VoiceReadiness> {
  if (!isQwenVoice(voiceId)) return { voiceId: voiceId ?? null, state: 'apple', at: Date.now() };
  try {
    const r = await fetchImpl(`/launcher/tai/tts/readiness?voiceId=${encodeURIComponent(voiceId!)}`, { headers: HEADERS });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return put({ voiceId: voiceId!, state: 'unknown', reason: String(b.error ?? `Voice engine HTTP ${r.status}`).slice(0, 200), at: Date.now() });
    const state: VoiceReadinessState = ['ready', 'warming', 'cold', 'unavailable'].includes(b.state) ? b.state : 'unknown';
    return put({ voiceId: voiceId!, state, ...(b.reason ? { reason: String(b.reason).slice(0, 200) } : {}), ...(b.code ? { code: String(b.code) } : {}), at: Date.now(), warmMs: typeof b.warmMs === 'number' ? b.warmMs : null });
  } catch (e) { return put({ voiceId: voiceId!, state: 'unknown', reason: `LocAI could not reach the voice engine (${String((e as Error)?.message ?? e).slice(0, 120)}).`, at: Date.now() }); }
}

/** Warm the voice if it is not ready (one load; nothing when already loaded or already warming). Never throws. */
export async function ensureVoiceWarm(voiceId: string | null | undefined): Promise<VoiceReadiness> {
  const now = await checkVoiceReadiness(voiceId);
  if (now.state !== 'cold') return now;
  try {
    const r = await fetchImpl('/launcher/tai/tts/warm', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId }) });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return put({ voiceId: voiceId!, state: 'unavailable', reason: String(b.error ?? `Voice engine HTTP ${r.status}`).slice(0, 200), ...(b.code ? { code: String(b.code) } : {}), at: Date.now() });
    return put({ voiceId: voiceId!, state: 'warming', at: Date.now() });
  } catch (e) { return put({ voiceId: voiceId!, state: 'unknown', reason: String((e as Error)?.message ?? e).slice(0, 160), at: Date.now() }); }
}

/** Plain words for the owner (TAI Voice, Diagnostics). */
export function voiceReadinessLabel(r: VoiceReadiness | null): string {
  if (!r) return 'Not checked yet';
  switch (r.state) {
    case 'apple': return 'Ready (Apple voice)';
    case 'ready': return 'Ready';
    case 'warming': return 'Warming up…';
    case 'cold': return 'Not loaded yet · loads before TAI speaks';
    case 'unavailable': return `Unavailable · ${r.reason ?? 'unknown reason'}`;
    default: return `Unknown · ${r.reason ?? 'not checked'}`;
  }
}

export function resetVoiceReadinessForTests(): void { latest.clear(); changed(); }
