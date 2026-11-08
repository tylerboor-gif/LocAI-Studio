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
import { isQwenVoice, isPocketVoice, isGeneratedVoice, loadTtsPrefs } from './ttsPrefs';

/** Gate S round 3 (VOICE-01): `ready` means a real synthesis in this voice succeeded recently with first audio inside the
 *  live limit (the launcher's evidence comes with it). `loaded`: the model is in memory but this voice has not been heard
 *  recently, which is NOT ready. `slow`: its last sentence missed the limit. */
export type VoiceReadinessState = 'ready' | 'loaded' | 'slow' | 'warming' | 'cold' | 'unavailable' | 'apple' | 'unknown';
export interface VoiceEvidence { verifiedAt: number; ageMs: number; ttfaMs: number | null; loadMs: number | null; boundMs: number; withinBound: boolean }
export interface VoiceReadiness { voiceId: string | null; state: VoiceReadinessState; reason?: string; code?: string; at: number; warmMs?: number | null; evidence?: VoiceEvidence }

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
  if (isPocketVoice(voiceId)) return checkPocket(voiceId!);
  if (!isQwenVoice(voiceId)) return { voiceId: voiceId ?? null, state: 'apple', at: Date.now() };
  try {
    const r = await fetchImpl(`/launcher/tai/tts/readiness?voiceId=${encodeURIComponent(voiceId!)}&boundMs=${Math.round(loadTtsPrefs().warmWaitMs)}`, { headers: HEADERS });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return put({ voiceId: voiceId!, state: 'unknown', reason: String(b.error ?? `Voice engine HTTP ${r.status}`).slice(0, 200), at: Date.now() });
    const state: VoiceReadinessState = ['ready', 'loaded', 'slow', 'warming', 'cold', 'unavailable'].includes(b.state) ? b.state : 'unknown';
    const ev = b.evidence && typeof b.evidence.verifiedAt === 'number' ? { verifiedAt: b.evidence.verifiedAt, ageMs: Number(b.evidence.ageMs) || 0, ttfaMs: typeof b.evidence.ttfaMs === 'number' ? b.evidence.ttfaMs : null, loadMs: typeof b.evidence.loadMs === 'number' ? b.evidence.loadMs : null, boundMs: Number(b.evidence.boundMs) || 0, withinBound: b.evidence.withinBound === true } : undefined;
    return put({ voiceId: voiceId!, state, ...(b.reason ? { reason: String(b.reason).slice(0, 200) } : {}), ...(b.code ? { code: String(b.code) } : {}), at: Date.now(), warmMs: typeof b.warmMs === 'number' ? b.warmMs : null, ...(ev ? { evidence: ev } : {}) });
  } catch (e) { return put({ voiceId: voiceId!, state: 'unknown', reason: `LocAI could not reach the voice engine (${String((e as Error)?.message ?? e).slice(0, 120)}).`, at: Date.now() }); }
}

/** Warm the voice if it is not ready (one load; nothing when already loaded or already warming). Never throws.
 *  v6.8.6.3 Gate S round 2 (CORR-02): the ONE warm path. Check Readiness, choosing a voice, session start and each owner
 *  turn all come here; concurrent callers for the same voice share one request instead of racing their own. */
/** Pocket failures a retry cannot fix: the owner's manifest or install, not the worker. */
const PERMANENT_POCKET_CODES: ReadonlySet<string> = new Set(['no-manifest', 'bad-manifest', 'voice-unknown', 'voice-missing', 'not-installed', 'runtime']);
const coldChecks = new Set<string>();
const inFlight = new Map<string, Promise<VoiceReadiness>>();
export function ensureVoiceWarm(voiceId: string | null | undefined): Promise<VoiceReadiness> {
  if (!isGeneratedVoice(voiceId)) return checkVoiceReadiness(voiceId);
  if (coldChecks.has(voiceId!)) return Promise.resolve({ voiceId: voiceId!, state: 'cold', reason: 'Explicit cold-start check; prewarming held until the live sentence.', at: Date.now() });
  const pending = inFlight.get(voiceId!);
  if (pending) return pending;
  const p = warmOnce(voiceId).finally(() => { inFlight.delete(voiceId!); });
  inFlight.set(voiceId!, p);
  return p;
}
/** v6.8.6.4 Gate 6 — Kyutai Pocket TTS: the worker's REAL state for this voice (ready = model and voice loaded now). */
async function checkPocket(voiceId: string): Promise<VoiceReadiness> {
  try {
    const r = await fetchImpl(`/launcher/tai/pocket/readiness?voiceId=${encodeURIComponent(voiceId)}`, { headers: HEADERS });
    const b = await r.json().catch(() => ({}));
    if (!r.ok) return put({ voiceId, state: 'unknown', reason: String(b.error ?? `Pocket HTTP ${r.status}`).slice(0, 200), at: Date.now() });
    const state: VoiceReadinessState = ['ready', 'warming', 'cold', 'unavailable'].includes(b.state) ? b.state : 'unknown';
    return put({ voiceId, state, ...(b.reason ? { reason: String(b.reason).slice(0, 200) } : {}), ...(b.code ? { code: String(b.code) } : {}), at: Date.now(), warmMs: null });
  } catch (e) { return put({ voiceId, state: 'unknown', reason: `LocAI could not reach Kyutai Pocket TTS (${String((e as Error)?.message ?? e).slice(0, 120)}).`, at: Date.now() }); }
}
async function warmOnce(voiceId: string | null | undefined): Promise<VoiceReadiness> {
  const now = await checkVoiceReadiness(voiceId);
  if (isPocketVoice(voiceId)) {
    // v6.8.6.5 Checkpoint B: only a COLD voice used to be warmed, so one failed load (or a worker crash) left readiness
    // "unavailable" for good and nothing ever retried it. A failure that can pass on a second try is warmed again; a
    // permanent one (no manifest, voice not installed or not in the manifest) is reported, never retried.
    const retryable = now.state === 'unavailable' && !PERMANENT_POCKET_CODES.has(String(now.code ?? ''));
    if (now.state !== 'cold' && !retryable) return now;
    try {
      const r = await fetchImpl('/launcher/tai/pocket/warm', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId, keepWarm: loadTtsPrefs().keepReady }) });   // v6.8.6.5 close: the launcher learns "Keep TAI ready" with the load, before any idle timer can start
      const b = await r.json().catch(() => ({}));
      if (!r.ok || b.ok === false) return put({ voiceId: voiceId!, state: 'unavailable', reason: String(b.reason ?? b.error ?? `Pocket HTTP ${r.status}`).slice(0, 200), ...(b.code ? { code: String(b.code) } : {}), at: Date.now() });
      return checkPocket(voiceId!);
    } catch (e) { return put({ voiceId: voiceId!, state: 'unknown', reason: String((e as Error)?.message ?? e).slice(0, 160), at: Date.now() }); }
  }
  if (now.state !== 'cold' && now.state !== 'loaded') return now;   // loaded but unheard: one short real synthesis proves it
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
    case 'ready': return r.evidence ? `Ready · heard ${Math.max(0, Math.round(r.evidence.ageMs / 1000))} s ago, first audio ${Math.round(r.evidence.ttfaMs ?? 0)} ms` : 'Ready';
    case 'loaded': return 'Loaded, not yet heard · TAI checks it before he speaks';
    case 'slow': return `Slow · ${r.reason ?? 'its last sentence missed the time limit'}`;
    case 'warming': return 'Warming up…';
    case 'cold': return isPocketVoice(r.voiceId) ? 'Not loaded yet · the Apple voice speaks until it is' : 'Not loaded yet · loads before TAI speaks';
    case 'unavailable': return `Unavailable · ${r.reason ?? 'unknown reason'}`;
    default: return `Unknown · ${r.reason ?? 'not checked'}`;
  }
}

/* ── v6.8.6.3 Gate S round 2 (CORR-01): bounded voice diagnostics. The Mac-specific reason Qwen synthesis missed its
   deadline (A2.3, `slow-first-audio`) is still unknown, so each reply records what happened instead of guessing: warming,
   a held sentence with its reason and the launcher's detail, a synthesis failure, a fallback, and how the reply ended.
   Labels and short launcher details only; never the reply's words or audio. The newest 40 are kept in memory. ── */
export type VoiceDiagnosticKind = 'warming' | 'held' | 'synthesis-failed' | 'fallback' | 'reply-ended' | 'readiness';
export interface VoiceDiagnostic { at: number; kind: VoiceDiagnosticKind; voiceId: string | null; responseId?: string; reason?: string; detail?: string; ms?: number }
const diagnostics: VoiceDiagnostic[] = [];
export function noteVoiceDiagnostic(d: VoiceDiagnostic): void {
  diagnostics.push({ ...d, ...(d.reason ? { reason: d.reason.slice(0, 80) } : {}), ...(d.detail ? { detail: d.detail.slice(0, 200) } : {}) });
  while (diagnostics.length > 40) diagnostics.shift();
}
export const voiceDiagnostics = (since = 0): VoiceDiagnostic[] => diagnostics.filter(d => d.at >= since).map(d => ({ ...d }));

export function resetVoiceReadinessForTests(): void { latest.clear(); inFlight.clear(); coldChecks.clear(); diagnostics.length = 0; changed(); }

/** Explicit owner smoke only. The launcher refuses while work is active; no race against automatic prewarming. */
export async function prepareColdVoiceCheck(voiceId: string): Promise<{ state: 'cold'; at: number; release: () => Promise<void> }> {
  if (coldChecks.size) throw new Error('Another cold-start check is already running.');
  coldChecks.add(voiceId);
  const release = async () => { coldChecks.delete(voiceId); await fetchImpl('/launcher/tai/tts/qualification/end', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => undefined); };
  try {
    await Promise.allSettled([...inFlight.values()]);
    const end = Date.now() + 20000;
    for (;;) {
      const r = await fetchImpl('/launcher/tai/tts/qualification/cold', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId }) });
      const b = await r.json();
      if (r.ok && b.state === 'cold') return { state: 'cold', at: Number(b.at), release };
      if (b.code !== 'busy' || Date.now() >= end) throw new Error(String(b.error ?? 'Cold state was not confirmed.'));
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  } catch (e) { await release(); throw e; }
}
