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
/** `warmed` (Pocket): the voice's first silent generation succeeded. `state: 'ready'` only means model and voice state are loaded; `warmed: false` is loaded-but-not-warmed (`warmupFailure`: a short sanitized reason), which a prepare retries. */
export interface VoiceReadiness { voiceId: string | null; state: VoiceReadinessState; reason?: string; code?: string; at: number; warmMs?: number | null; warmed?: boolean; warmupFailure?: string; evidence?: VoiceEvidence }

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
  // v6.8.6.6 Gate 5d: Qwen3-TTS is removed. A Qwen id (an old caller) is never loaded; it says so.
  if (isQwenVoice(voiceId)) return put({ voiceId: voiceId!, state: 'unavailable', code: 'qwen-retired', reason: 'Qwen3-TTS is removed; TAI speaks with Kyutai Pocket TTS.', at: Date.now() });
  return { voiceId: voiceId ?? null, state: 'apple', at: Date.now() };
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
    return put({ voiceId, state, ...(b.reason ? { reason: String(b.reason).slice(0, 200) } : {}), ...(b.code ? { code: String(b.code) } : {}), ...(typeof b.warmed === 'boolean' ? { warmed: b.warmed } : {}), ...(typeof b.warmupFailure === 'string' && b.warmupFailure ? { warmupFailure: b.warmupFailure.slice(0, 160) } : {}), at: Date.now(), warmMs: null });
  } catch (e) { return put({ voiceId, state: 'unknown', reason: `LocAI could not reach Kyutai Pocket TTS (${String((e as Error)?.message ?? e).slice(0, 120)}).`, at: Date.now() }); }
}
async function warmOnce(voiceId: string | null | undefined): Promise<VoiceReadiness> {
  const now = await checkVoiceReadiness(voiceId);
  if (isPocketVoice(voiceId)) {
    // v6.8.6.5 Checkpoint B: only a COLD voice used to be warmed, so one failed load (or a worker crash) left readiness
    // "unavailable" for good and nothing ever retried it. A failure that can pass on a second try is warmed again; a
    // permanent one (no manifest, voice not installed or not in the manifest) is reported, never retried.
    const retryable = now.state === 'unavailable' && !PERMANENT_POCKET_CODES.has(String(now.code ?? ''));
    // v6.8.6.6 final corrective: loaded is not warmed. A voice whose first silent generation did not succeed is prepared again (the worker retries only that generation; it never reloads).
    const unwarmed = now.state === 'ready' && now.warmed === false;
    if (now.state !== 'cold' && !retryable && !unwarmed) return now;
    try {
      const r = await fetchImpl('/launcher/tai/pocket/warm', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ voiceId, keepWarm: loadTtsPrefs().keepReady, preload: loadTtsPrefs().pocketPreload }) });   // v6.8.6.5 close: the launcher learns "Keep TAI ready" with the load, before any idle timer can start
      const b = await r.json().catch(() => ({}));
      if (!r.ok || b.ok === false) return put({ voiceId: voiceId!, state: 'unavailable', reason: String(b.reason ?? b.error ?? `Pocket HTTP ${r.status}`).slice(0, 200), ...(b.code ? { code: String(b.code) } : {}), at: Date.now() });
      return checkPocket(voiceId!);
    } catch (e) { return put({ voiceId: voiceId!, state: 'unknown', reason: String((e as Error)?.message ?? e).slice(0, 160), at: Date.now() }); }
  }
  return now;   // v6.8.6.6 Gate 5d: only Pocket voices are warmed (above); nothing else loads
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
export interface VoiceDiagnostic { at: number; kind: VoiceDiagnosticKind; voiceId: string | null; responseId?: string; reason?: string; detail?: string; ms?: number; /** A replayed or earlier event: shown as history, never as this reply's voice. */ historical?: boolean }
const diagnostics: VoiceDiagnostic[] = [];
export function noteVoiceDiagnostic(d: VoiceDiagnostic): void {
  diagnostics.push({ ...d, ...(d.reason ? { reason: d.reason.slice(0, 80) } : {}), ...(d.detail ? { detail: d.detail.slice(0, 200) } : {}) });
  while (diagnostics.length > 40) diagnostics.shift();
}
export const voiceDiagnostics = (since = 0): VoiceDiagnostic[] => diagnostics.filter(d => d.at >= since).map(d => ({ ...d }));

export function resetVoiceReadinessForTests(): void { latest.clear(); inFlight.clear(); coldChecks.clear(); diagnostics.length = 0; changed(); }


/** v6.8.6.6 third corrective: tell the launcher the owner's "When Kyutai Pocket TTS loads" choice (it never received it). Never throws. */
export async function sendPocketPreload(): Promise<void> {
  try { const t = loadTtsPrefs(); await fetchImpl('/launcher/tai/pocket/settings', { method: 'POST', headers: { ...HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ preload: t.pocketPreload, keepWarm: t.keepReady }) }); } catch { /* the launcher keeps its default */ }
}
