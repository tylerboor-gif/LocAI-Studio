// ── brains/realtimeSpend.ts (v6.8.8.9 session 9, Gate 0.8) — the realtime voices on the top bar's chip ──
// [Ty, 12-19: "the realtime voices need the top bar's chip"]. While a Grok Realtime or Gemini Live conversation runs, the
// chip shows a running estimate beside the private-cloud count, marked as an estimate (Grok: the published rate times the
// time connected, the session's own meter; Gemini Live: the sum of the provider's usage observations LocAI estimated). The
// session's receipt is written when it ends (voiceReceipt.ts) and, when LocAI stopped before it could end (a crash, a
// quit), at the next start from the last snapshot kept here. Numbers and names only; never his words.
import type { TaiSessionV1, TaiSessionMode } from '../sessionProtocol';
import type { LedgerRow } from '../../ledger';

export const REALTIME_MODES: readonly TaiSessionMode[] = Object.freeze(['xai-realtime', 'gemini-live-free', 'gemini-live-paid']);
export const isRealtimeMode = (m: TaiSessionMode | null | undefined): boolean => !!m && REALTIME_MODES.includes(m);
export interface LiveSpend { sessionId: string; mode: TaiSessionMode; label: string; provider: 'xai' | 'gemini'; model: string;
  /** the running estimate in dollars; null when the provider gives no price (Gemini Live's free tier) */ usd: number | null;
  elapsedMs: number; startedAt: number; at: number }
export const REALTIME_OPEN_KEY = 'locai-tai-realtime-open-v1';

/** The live estimate of a realtime session, from its own record (its meter or its usage observations). Pure. */
export function liveSpendOf(s: TaiSessionV1 | null | undefined, now = Date.now()): LiveSpend | null {
  if (!s || !isRealtimeMode(s.mode) || s.state === 'idle' || s.endedAt != null) return null;
  const xai = s.mode === 'xai-realtime';
  const usage = (s.providerUsage ?? []).map(u => u.estimatedUsd).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  const usd = xai ? (typeof s.spend?.estimateUsd === 'number' ? s.spend.estimateUsd : null) : usage.length ? Math.round(usage.reduce((a, b) => a + b, 0) * 1e6) / 1e6 : null;
  return { sessionId: s.sessionId, mode: s.mode, label: xai ? 'Grok Realtime' : 'Gemini Live', provider: xai ? 'xai' : 'gemini', model: s.model?.resolved ?? s.model?.requested ?? (xai ? 'grok-realtime' : 'gemini-live'),
    usd, elapsedMs: Math.max(0, s.spend?.elapsedMs ?? (now - s.startedAt)), startedAt: s.startedAt, at: now };
}
/** The chip's words: "Grok Realtime ≈ $0.12 est.", or "price not given" when there is no price. Pure. */
export const liveSpendWords = (l: LiveSpend): string => `${l.label} ${l.usd == null ? 'price not given' : `≈ $${l.usd < 0.01 && l.usd > 0 ? l.usd.toFixed(3) : l.usd.toFixed(2)}`} est.`;

let live: LiveSpend | null = null, rev = 0, lastKept = 0;
const listeners = new Set<() => void>();
const emit = () => { rev++; for (const f of [...listeners]) { try { f(); } catch { /* one listener never stops the rest */ } } };
export const subscribeLiveSpend = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const liveSpendRevision = () => rev;
export const liveSpendNow = () => live;
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
const storage = (): Store => { try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; } };

/** Each change of the session: the live estimate is kept (and saved every few seconds, for the receipt after a crash). */
export function noteRealtimeSession(s: TaiSessionV1 | null, o: { now?: number; store?: Store; keepEveryMs?: number } = {}): void {
  const now = o.now ?? Date.now(), next = liveSpendOf(s, now), store = o.store === undefined ? storage() : o.store;
  const changed = JSON.stringify(next && { ...next, at: 0 }) !== JSON.stringify(live && { ...live, at: 0 });
  live = next;
  if (next && store && (changed || now - lastKept >= (o.keepEveryMs ?? 5000))) { try { store.setItem(REALTIME_OPEN_KEY, JSON.stringify(next)); lastKept = now; } catch { /* quota */ } }
  if (changed) emit();
}
/** The session ended and its receipt was written: nothing is left open. */
export function closeRealtimeSession(o: { store?: Store } = {}): void {
  const store = o.store === undefined ? storage() : o.store;
  try { store?.removeItem(REALTIME_OPEN_KEY); } catch { /* nothing to clear */ }
  if (live) { live = null; emit(); }
}
/** A receipt row from a snapshot (the session's end or the snapshot left by a crash). Derived, never a settled invoice. Pure. */
export function liveSpendReceipt(l: LiveSpend, after: 'ended' | 'next-start'): Omit<LedgerRow, 'id' | 'at'> {
  return { economicRequestId: `tai-voice-${l.sessionId}`, runId: l.sessionId, space: 'test-lab', provider: l.provider === 'xai' ? 'xai' : 'gemini', model: l.model,
    operation: 'voice-session', usd: l.usd ?? 0, spendClassification: 'derived', wallMs: l.elapsedMs,
    note: after === 'next-start' ? 'Derived estimate written at the next start: LocAI stopped before this realtime conversation ended. Not settled provider usage or invoice.' : 'Derived estimate; not settled provider usage or invoice.' } as Omit<LedgerRow, 'id' | 'at'>;
}
/** At start: a realtime session left open by a crash has its receipt written now, from its last snapshot, once. */
export function recoverRealtimeReceipt(record: (row: Omit<LedgerRow, 'id' | 'at'>) => unknown, o: { store?: Store } = {}): LiveSpend | null {
  const store = o.store === undefined ? storage() : o.store;
  let saved: LiveSpend | null = null;
  try { const raw = store?.getItem(REALTIME_OPEN_KEY); saved = raw ? JSON.parse(raw) as LiveSpend : null; } catch { saved = null; }
  try { store?.removeItem(REALTIME_OPEN_KEY); } catch { /* nothing to clear */ }
  if (!saved || typeof saved.sessionId !== 'string' || !isRealtimeMode(saved.mode)) return null;
  try { record(liveSpendReceipt(saved, 'next-start')); } catch { /* the ledger keeps its own errors */ }
  return saved;
}
