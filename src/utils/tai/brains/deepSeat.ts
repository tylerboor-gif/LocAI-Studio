// ── brains/deepSeat.ts (v6.8.8.2 Gate B) — who sits in the hybrid's deep seat ─────────────────────────────────────────────
// Ty, 11-24: "PCC (Apple Private Cloud Compute) becomes her deep brain by default"; AFM keeps the typed decision, routing and
// light answers; Qwen becomes on demand. The hybrid (hybridBrain.ts) hands every non-Apple answer to ONE responder: the
// decision's `qwen` (read "deep"), the thread it holds, web answers, host reads, the head start. This is that responder.
//
// Per turn it picks the private cloud or Qwen, and says which and why on the route (`deepBrain`, `deepWhy`). PCC gets what
// Qwen gets: it is Qwen's own responder on the launcher's private-cloud transport (qwenResponder.ts `transport: 'pcc'`).
//   B2 · falls back to Qwen on: the setting; an image turn (pixels never leave the Mac); "Qwen first" or asking for Qwen by
//        name; Apple's quota approaching or reached (one plain line, the first time in a day); fm serve down or the private
//        cloud unavailable; a PCC error, timeout or abort before any text. Never silent.
//   B3 · no speculative PCC: a head start carries `hold`; nothing is sent to the private cloud until the decision names it.
//   B4 · Qwen on demand: prepared on first use, stopped after QWEN_IDLE_STOP_MS unused while PCC holds the seat.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { LocalBrainPreference } from '../localBrain';
import { lookFor, lookRequest, lookClarifying } from '../senses/look';

export type DeepBrain = 'pcc' | 'qwen';
export type DeepWhy = 'private-cloud' | 'setting' | 'cloud-off' | 'image' | 'asked-qwen' | 'qwen-first' | 'quota-approaching' | 'quota-reached' | 'serve-down' | 'pcc-error';
export const DEEP_BRAIN_KEY = 'locai:tai:deep-brain:v1';
export const DEEP_BRAIN_OPTIONS: ReadonlyArray<{ value: DeepBrain; label: string }> = [{ value: 'pcc', label: 'Private cloud' }, { value: 'qwen', label: 'Qwen' }];
/** [default] B4: Qwen is stopped after ten minutes unused while the private cloud holds the deep seat. */
export const QWEN_IDLE_STOP_MS = 10 * 60_000;
export const QUOTA_FALLBACK_LINE = "Apple's private cloud is getting low, so I'm answering from this Mac for now.";
const QUOTA_LINE_DAY_KEY = 'locai:tai:deep-quota-line:v1';
const ASKED_QWEN = /^\s*(ask|use)\s+qwen\b/i;

const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export function loadDeepBrain(): DeepBrain { const v = store()?.getItem(DEEP_BRAIN_KEY); return v === 'qwen' ? 'qwen' : 'pcc'; }
export function saveDeepBrain(v: DeepBrain): void { try { store()?.setItem(DEEP_BRAIN_KEY, v); } catch { /* the default stands */ } }

export type QuotaLevel = 'plenty' | 'low' | 'spent' | 'unknown';
/** B2: which brain answers this deep turn, and why. Pure. */
export function chooseDeep(i: { setting: DeepBrain; text: string; context: Pick<TaiResponderContext, 'routeIntent'>; preference: LocalBrainPreference; quota: QuotaLevel; pccReady: boolean; image?: boolean;
  /** House rule 1: Apple Cloud switched off, or zero egress on, keeps every turn on this Mac. */ cloudAllowed?: boolean }): { brain: DeepBrain; why: DeepWhy } {
  if (i.setting === 'qwen') return { brain: 'qwen', why: 'setting' };
  if (i.cloudAllowed === false) return { brain: 'qwen', why: 'cloud-off' };
  if (i.image || i.context.routeIntent === 'look' || lookFor(i.text) || lookRequest(i.text) || lookClarifying()) return { brain: 'qwen', why: 'image' };
  if (i.preference === 'qwen-first') return { brain: 'qwen', why: 'qwen-first' };
  if (ASKED_QWEN.test(i.text)) return { brain: 'qwen', why: 'asked-qwen' };
  if (i.quota === 'spent') return { brain: 'qwen', why: 'quota-reached' };
  if (i.quota === 'low') return { brain: 'qwen', why: 'quota-approaching' };
  if (!i.pccReady) return { brain: 'qwen', why: 'serve-down' };
  return { brain: 'pcc', why: 'private-cloud' };
}
const abortError = () => new DOMException('Deep seat cancelled', 'AbortError');
const today = (t: number) => new Date(t).toDateString();

export interface DeepSeatDeps {
  pcc: TaiResponder; qwen: TaiResponder;
  setting?: () => DeepBrain; preference?: () => LocalBrainPreference;
  /** House rule 1: may anything leave this Mac for Apple's private cloud now (cloudPrefs: Apple Cloud on, no zero egress)? */
  cloudAllowed?: () => boolean;
  /** Apple's quota level now (pccQuota.ts readPccQuota). */
  quota?: () => Promise<QuotaLevel>;
  now?: () => number; idleStopMs?: number;
}
export function createDeepSeat(d: DeepSeatDeps): TaiResponder & { readonly lastBrain: DeepBrain | null; readonly qwenPrepared: boolean } {
  const now = d.now ?? (() => Date.now()), setting = d.setting ?? loadDeepBrain, preference = d.preference ?? (() => 'automatic' as LocalBrainPreference);
  let pccPrepared = false, qwenPrepared = false, qwenPreparing: Promise<void> | null = null, lastBrain: DeepBrain | null = null, idle: ReturnType<typeof setTimeout> | null = null, closed = false;
  const stopQwenLater = () => {
    if (idle) clearTimeout(idle);
    if (setting() !== 'pcc') return;   // with Qwen in the seat it stays as today
    idle = setTimeout(() => { idle = null; if (qwenPrepared && !closed && setting() === 'pcc') { qwenPrepared = false; void d.qwen.close?.(); } }, d.idleStopMs ?? QWEN_IDLE_STOP_MS);
    (idle as { unref?: () => void }).unref?.();
  };
  const ensureQwen = async (signal: AbortSignal) => {
    if (qwenPrepared) return;
    qwenPreparing ??= Promise.resolve(d.qwen.prepare?.(signal)).then(() => { qwenPrepared = true; }).finally(() => { qwenPreparing = null; });
    await qwenPreparing;
  };
  const ensurePcc = async (signal: AbortSignal) => { if (pccPrepared) return true; try { await d.pcc.prepare?.(signal); pccPrepared = true; return true; } catch { return false; } };
  const quotaLevel = async (): Promise<QuotaLevel> => { try { return (await d.quota?.()) ?? 'unknown'; } catch { return 'unknown'; } };
  const quotaLineDue = () => { try { const s = store(); if (s?.getItem(QUOTA_LINE_DAY_KEY) === today(now())) return false; s?.setItem(QUOTA_LINE_DAY_KEY, today(now())); return true; } catch { return true; } };

  async function askQwen(text: string, context: TaiResponderContext, why: DeepWhy, extra: Record<string, unknown> = {}): Promise<string> {
    const signal = context.signal ?? new AbortController().signal;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'qwen', deepWhy: why, ...extra });
    let lead = '';
    if ((why === 'quota-approaching' || why === 'quota-reached') && quotaLineDue()) {
      // Never silent (B2): one plain line the first time in a day. It is LocAI's own words (C2's host mark).
      lead = `${QUOTA_FALLBACK_LINE} `;
      context.onRoute?.({ answeredBy: 'qwen', host: { kind: 'status', leadChars: lead.length } });
      context.onText?.(lead);
    }
    await ensureQwen(signal);
    if (signal.aborted) throw abortError();
    lastBrain = 'qwen';
    try { return lead + await d.qwen.respond(text, context); } finally { stopQwenLater(); }
  }

  return {
    source: 'qwen-local', streaming: true,
    get label() { return lastBrain === 'qwen' ? d.qwen.label : d.pcc.label; },
    get model() { return lastBrain === 'qwen' ? d.qwen.model : d.pcc.model; },
    get lastBrain() { return lastBrain; },
    get qwenPrepared() { return qwenPrepared; },
    async availability() {
      if (setting() === 'pcc' && d.pcc.availability) { const a = await d.pcc.availability(); if (a.available) return a; }
      return d.qwen.availability ? d.qwen.availability() : { available: true, state: 'ready' as const };
    },
    async prepare(signal) {
      closed = false;
      // B4: with the private cloud in the seat, only it is made ready; Qwen waits for a turn that needs it. If the private
      // cloud cannot be reached, Qwen is prepared so the session still answers.
      if (setting() === 'pcc' && d.cloudAllowed?.() !== false && await ensurePcc(signal)) return;
      await ensureQwen(signal);
    },
    async close() {
      closed = true; if (idle) { clearTimeout(idle); idle = null; }
      const jobs: Array<Promise<void>> = [];
      if (pccPrepared) { pccPrepared = false; jobs.push(Promise.resolve(d.pcc.close?.())); }
      if (qwenPrepared) { qwenPrepared = false; jobs.push(Promise.resolve(d.qwen.close?.())); }
      await Promise.allSettled(jobs);
    },
    async respond(text, context) {
      const signal = context.signal ?? new AbortController().signal;
      const s = setting(), cloudAllowed = d.cloudAllowed?.() !== false;
      const quota = s === 'pcc' && cloudAllowed ? await quotaLevel() : 'unknown';
      const pccReady = s === 'pcc' && cloudAllowed && await ensurePcc(signal);
      const pick = chooseDeep({ setting: s, text, context, preference: preference(), quota, pccReady, cloudAllowed });
      if (pick.brain === 'qwen') return askQwen(text, context, pick.why);
      // B3: a head start waits here, before anything is sent, until the decision names the deep seat (or drops it).
      if (context.hold) {
        await Promise.race([context.hold, new Promise<never>((_, reject) => { if (signal.aborted) reject(abortError()); signal.addEventListener('abort', () => reject(abortError()), { once: true }); })]);
        if (signal.aborted) throw abortError();
      }
      let spoke = false;
      context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: 'private-cloud' });
      lastBrain = 'pcc';
      try {
        return await d.pcc.respond(text, { ...context, hold: undefined, onText: t => { if (t) spoke = true; context.onText?.(t); } });
      } catch (e) {
        if (signal.aborted || (e as Error)?.name === 'AbortError' || spoke) throw e;   // Ty stopped it, or words were already out
        return askQwen(text, context, 'pcc-error', { deepError: String((e as Error)?.message ?? e).slice(0, 160) });
      }
    },
  };
}
