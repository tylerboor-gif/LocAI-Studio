// ── brains/realtimeSpend.ts (v6.8.8.9 session 9, Gate 0.8) — the realtime voices on the top bar's chip ──
// [Ty, 12-19: "the realtime voices need the top bar's chip"]. While a Grok Realtime or Gemini Live conversation runs, the
// chip shows a running estimate beside the private-cloud count, marked as an estimate (Grok: the published rate times the
// time connected, the session's own meter; GPT Live: its adapter's meter; Gemini Live: the sum of the provider's usage observations LocAI estimated). The
// session's receipt is written when it ends (voiceReceipt.ts) and, when LocAI stopped before it could end (a crash, a
// quit), at the next start from the last snapshot kept here. Numbers and names only; never his words.
import type { TaiSessionV1, TaiSessionMode } from '../sessionProtocol';
import type { LedgerRow } from '../../ledger';
import { paidDayOf } from './paidSpend';   // v6.8.8.10 s5 (0.6): one day key, not one built by hand

export const REALTIME_MODES: readonly TaiSessionMode[] = Object.freeze(['xai-realtime', 'gemini-live-free', 'gemini-live-paid', 'openai-live']);
export const isRealtimeMode = (m: TaiSessionMode | null | undefined): boolean => !!m && REALTIME_MODES.includes(m);
/** v6.8.8.13 s5 (B2). Cause: provider and name were "Grok, else Gemini" in five places, so a third voice would have been billed
 *  and named as Gemini. Each realtime card says its own here, once. `metered`: the session's own meter prices it (else the
 *  provider's usage observations do). */
export type RealtimeProvider = 'xai' | 'gemini' | 'gpt';
const VOICE: Readonly<Partial<Record<TaiSessionMode, { label: string; provider: RealtimeProvider; model: string; metered: boolean }>>> = Object.freeze({
  'xai-realtime': { label: 'Grok Realtime', provider: 'xai', model: 'grok-realtime', metered: true },
  'openai-live': { label: 'GPT Live', provider: 'gpt', model: 'gpt-live-1.2', metered: true },
  'gemini-live-free': { label: 'Gemini Live', provider: 'gemini', model: 'gemini-live', metered: false },
  'gemini-live-paid': { label: 'Gemini Live', provider: 'gemini', model: 'gemini-live', metered: false },
});
const voiceOf = (m: TaiSessionMode) => VOICE[m] ?? VOICE['gemini-live-paid']!;
export interface LiveSpend { sessionId: string; mode: TaiSessionMode; label: string; provider: RealtimeProvider; model: string;
  /** the running estimate in dollars; null when the provider gives no price (Gemini Live's free tier) */ usd: number | null;
  elapsedMs: number; startedAt: number; at: number }
export const REALTIME_OPEN_KEY = 'locai-tai-realtime-open-v1';

/** The live estimate of a realtime session, from its own record (its meter or its usage observations). Pure. */
export function liveSpendOf(s: TaiSessionV1 | null | undefined, now = Date.now()): LiveSpend | null {
  if (!s || !isRealtimeMode(s.mode) || s.state === 'idle' || s.endedAt != null) return null;
  const v = voiceOf(s.mode);
  const usage = (s.providerUsage ?? []).map(u => u.estimatedUsd).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
  const usd = v.metered ? (typeof s.spend?.estimateUsd === 'number' ? s.spend.estimateUsd : null) : usage.length ? Math.round(usage.reduce((a, b) => a + b, 0) * 1e6) / 1e6 : null;
  return { sessionId: s.sessionId, mode: s.mode, label: v.label, provider: v.provider, model: s.model?.resolved ?? s.model?.requested ?? v.model,
    usd, elapsedMs: Math.max(0, s.spend?.elapsedMs ?? (now - s.startedAt)), startedAt: s.startedAt, at: now };
}
/** v6.8.8.10 s5 (0.7): the dollars of a session as the chip reads them (liveSpendOf), else its own meter's; null when neither
 *  gives a price. Mini-TIA's dock reads this, so the two never disagree. Pure. */
export function sessionSpendUsd(s: TaiSessionV1 | null | undefined, now = Date.now()): number | null {
  const l = liveSpendOf(s, now);
  if (l && l.usd != null) return l.usd;
  return typeof s?.spend?.estimateUsd === 'number' && Number.isFinite(s.spend.estimateUsd) ? s.spend.estimateUsd : null;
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
  return { economicRequestId: `tai-voice-${l.sessionId}`, runId: l.sessionId, space: 'test-lab', provider: l.provider, model: l.model,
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
  addRealtimeToday(saved.mode, saved.usd, { now: saved.at, store });   // s5 (0.6): its card's total for the day it ran
  return saved;
}

/* ── v6.8.8.10 s5 (0.6): the chip stays while a paid realtime card is selected ──
   Cause (Ty's 12-21 image_0a9240): the chip read the running session only, so it went the moment a conversation ended. A
   paid realtime card (Gemini Live · Paid, Grok Realtime) selected keeps its chip: today's total for that card (each ended
   conversation's receipt adds to it, the same figure the Global Ledger row carries), and while a conversation runs, that
   conversation's running estimate on top of what today already spent. Kept locally per day (numbers only). */
export const PAID_REALTIME_MODES: readonly TaiSessionMode[] = Object.freeze(['xai-realtime', 'gemini-live-paid', 'openai-live']);
export const REALTIME_TODAY_KEY = 'locai-tai-realtime-today-v1';
const labelOfMode = (m: TaiSessionMode) => voiceOf(m).label;
/** The local day a total belongs to: the same stored key the paid brain's day uses (paidSpend.ts paidDayOf), never words. */
const dayOf = (t: number) => paidDayOf(t);
type DayTotals = { day: string; byMode: Partial<Record<TaiSessionMode, number>> };
const readDay = (store: Store, now: number): DayTotals => {
  try { const raw = store?.getItem(REALTIME_TODAY_KEY); const v = raw ? JSON.parse(raw) as DayTotals : null; if (v && v.day === dayOf(now) && v.byMode && typeof v.byMode === 'object') return v; } catch { /* damaged: a new day */ }
  return { day: dayOf(now), byMode: {} };
};
/** A realtime conversation's receipt was written: its dollars join today's total for its card (the day it ended). */
export function addRealtimeToday(mode: TaiSessionMode, usd: number | null | undefined, o: { now?: number; store?: Store } = {}): void {
  if (!isRealtimeMode(mode) || typeof usd !== 'number' || !Number.isFinite(usd) || usd <= 0) return;
  const now = o.now ?? Date.now(), store = o.store === undefined ? storage() : o.store, d = readDay(store, now);
  d.byMode[mode] = Math.round(((d.byMode[mode] ?? 0) + usd) * 1e6) / 1e6;
  try { store?.setItem(REALTIME_TODAY_KEY, JSON.stringify(d)); } catch { /* quota: the ledger still has the row */ }
  emit();
}
/** Today's total for a card (0 when nothing ran today). */
export const realtimeToday = (mode: TaiSessionMode, o: { now?: number; store?: Store } = {}): number => { const now = o.now ?? Date.now(); return readDay(o.store === undefined ? storage() : o.store, now).byMode[mode] ?? 0; };
let selected: TaiSessionMode | null = null;
/** The card his composer is on (TaiAppHost); a paid realtime card keeps the chip. */
export function noteRealtimeSelected(mode: TaiSessionMode | null | undefined): void {
  const next = mode && PAID_REALTIME_MODES.includes(mode) ? mode : null;
  if (next !== selected) { selected = next; emit(); }
}
export const realtimeSelected = () => selected;
export interface RealtimeChip { provider: RealtimeProvider; label: string; words: string; mode: TaiSessionMode; live: boolean }
/** What the chip shows: the running conversation (its estimate on top of today's earlier total), else the selected paid
 *  realtime card's total today; null when neither. Pure over its inputs. */
export function realtimeChipOf(l: LiveSpend | null, sel: TaiSessionMode | null, todayOf: (m: TaiSessionMode) => number): RealtimeChip | null {
  const money = (usd: number) => `$${usd < 0.01 && usd > 0 ? usd.toFixed(3) : usd.toFixed(2)}`;
  if (l) {
    const before = PAID_REALTIME_MODES.includes(l.mode) ? todayOf(l.mode) : 0;
    return { provider: l.provider, label: l.label, mode: l.mode, live: true, words: l.usd == null ? liveSpendWords(l) : `${l.label} ≈ ${money(l.usd)} est.${before > 0 ? ` · ${money(before + l.usd)} today` : ''}` };
  }
  if (!sel) return null;
  return { provider: voiceOf(sel).provider, label: labelOfMode(sel), mode: sel, live: false, words: `${labelOfMode(sel)} ≈ ${money(todayOf(sel))} today` };
}
/** Tests only. */
export function resetRealtimeSpendForTests(): void { live = null; selected = null; lastKept = 0; rev++; }
