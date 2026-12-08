// ── brains/deepSeat.ts (v6.8.8.2 Gate B) — who sits in the hybrid's deep seat ─────────────────────────────────────────────
// Ty, 11-24: "PCC (Apple Private Cloud Compute) becomes her deep brain by default"; AFM keeps the typed decision, routing and
// light answers; Qwen becomes on demand. The hybrid (hybridBrain.ts) hands every non-Apple answer to ONE responder: the
// decision's `qwen` (read "deep"), the thread it holds, web answers, host reads, the head start. This is that responder.
//
// Per turn it picks who answers and says which and why on the route (`deepBrain`, `deepWhy`). The private cloud gets what
// Qwen gets: it is Qwen's own responder on the launcher's private-cloud transport (qwenResponder.ts `transport: 'pcc'`).
// v6.8.8.2 after Gate B (Ty, 11-25; replaces B2's Qwen fallback and B4's start-up):
//   B7 · Qwen stays unloaded unless Ty picks him: the "Deep brain: Qwen" setting, his "Qwen first", or asking for Qwen by
//        name as the typed decision reads it (`routeRequest`; the router's "ask Qwen" rule stays for the obvious case).
//        pcc1-qwen-cold measured 12 s, too long to appear mid-conversation. A deep turn falls back private cloud → Apple
//        on device (already resident; no cold load): Apple's quota approaching or reached (one plain line the first time
//        in a day, naming Apple on device), fm serve down or the private cloud unavailable, the cloud not allowed (zero
//        egress, unreadable settings), a private-cloud error, timeout or abort before any text. When Qwen does load,
//        she says so once ("Loading Qwen."). Qwen still stops after QWEN_IDLE_STOP_MS unused.
//   B6 · a picture turn goes to the private-cloud responder, which shows the picture to Apple's private cloud when it
//        takes pictures (pcc-1's pcc1-image) and may be used, and otherwise to Apple's on-device model (respondImage
//        through LocAI Senses, as senses/deskLook.ts does); to Qwen only when Ty chose Qwen. "Raw pixels never leave the
//        Mac" was a planner suggestion, never Ty's rule.
//   B3 · no speculative private-cloud call: a head start carries `hold`; nothing is sent until the decision names the seat.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { LocalBrainPreference } from '../localBrain';
import { lookFor, lookRequest, lookClarifying } from '../senses/look';

import { loadCloudPrefs, saveCloudPrefs } from '../cloudPrefs';
import { invalidatePccAccount } from './pccAccount';

/** The setting: who holds the deep seat. */
export type DeepBrain = 'pcc' | 'qwen';
/** Who answered a deep turn: the private cloud, Qwen, or Apple's on-device model as the private cloud's fallback (B7). */
export type DeepAnswerer = 'pcc' | 'qwen' | 'apple';
export type DeepWhy = 'private-cloud' | 'setting' | 'cloud-off' | 'image' | 'asked-qwen' | 'qwen-first' | 'quota-approaching' | 'quota-reached' | 'serve-down' | 'pcc-error';
export const DEEP_BRAIN_KEY = 'locai:tai:deep-brain:v1';
export const DEEP_BRAIN_OPTIONS: ReadonlyArray<{ value: DeepBrain; label: string }> = [{ value: 'pcc', label: 'Private cloud' }, { value: 'qwen', label: 'Qwen' }];
/** [default] B4: Qwen is stopped after ten minutes unused while the private cloud holds the deep seat. */
export const QWEN_IDLE_STOP_MS = 10 * 60_000;
/** B7: the once-a-day line names Apple on device, not Qwen. */
export const QUOTA_FALLBACK_LINE = "Apple's private cloud is at its limit for now, so Apple's on-device model is answering.";
/** B7: said once each time Qwen is loaded for a turn. */
export const QWEN_LOADING_LINE = 'Loading Qwen.';
const QUOTA_LINE_DAY_KEY = 'locai:tai:deep-quota-line:v1';
const ASKED_QWEN = /^\s*(ask|use)\s+qwen\b/i;   // the router's own obvious-case rule; the typed decision reads the rest

const store = (): Storage | null => { try { return globalThis.localStorage ?? null; } catch { return null; } };
/** B9 (Ty, 11-25): one control. A saved choice is read as it is; anything else stored reads Qwen (fail closed). With
 *  nothing saved yet, the retired Apple Cloud switch is migrated: Apple Cloud off → Qwen, on → Private cloud; cloud settings
 *  that cannot be read → Qwen (nothing leaves the Mac until Ty chooses), and nothing is saved then. */
export function loadDeepBrain(): DeepBrain {
  const s = store();
  let v: string | null = null;
  try { v = s?.getItem(DEEP_BRAIN_KEY) ?? null; } catch { return 'qwen'; }
  if (v === 'pcc' || v === 'qwen') return v;
  if (v != null) return 'qwen';
  const p = loadCloudPrefs();
  if (p.unreadable) return 'qwen';
  const migrated: DeepBrain = p.appleCloud ? 'pcc' : 'qwen';
  try { s?.setItem(DEEP_BRAIN_KEY, migrated); } catch { /* read again next time */ }
  return migrated;
}
/** Saving the one control also sets the Apple Cloud lane's consent to match (the capability list and MacGPT's settings read
 *  it): Private cloud turns it on, Qwen turns it off. Zero egress is separate and stays the hard off. */
export function saveDeepBrain(v: DeepBrain): void {
  try { store()?.setItem(DEEP_BRAIN_KEY, v); } catch { /* the earlier choice stands */ }
  saveCloudPrefs({ appleCloud: v === 'pcc' });
  deepRevision++; for (const f of [...deepListeners]) f();
}
/* v6.8.8.2 U5: what shows the deep brain (the model card, its facts line) follows the setting as it changes. */
let deepRevision = 0;
const deepListeners = new Set<() => void>();
export const subscribeDeepBrain = (f: () => void) => { deepListeners.add(f); return () => { deepListeners.delete(f); }; };
export const deepBrainRevision = () => deepRevision;

/* v6.8.8.6 session 3 (C6): which brain answers deep turns right now, as the last availability check found it, for the
   model card. Cause: availability() said "ready" whenever nothing was ready (its last line), and the card only named the
   setting ("Apple's private cloud") even when Apple on device or Qwen would answer. */
export interface DeepNow { brain: DeepAnswerer | null; reason: string | null; at: number }
let deepNow: DeepNow | null = null;
const deepNowListeners = new Set<() => void>();
export const lastDeepNow = () => deepNow;
export const subscribeDeepNow = (f: () => void) => { deepNowListeners.add(f); return () => { deepNowListeners.delete(f); }; };
function noteDeepNow(brain: DeepAnswerer | null, reason: string | null): void { deepNow = { brain, reason, at: Date.now() }; for (const f of [...deepNowListeners]) { try { f(); } catch { /* a reader never breaks the check */ } } }

export type QuotaLevel = 'plenty' | 'low' | 'spent' | 'unknown';
/** B7: who answers this deep turn, and why. Pure. */
export function chooseDeep(i: { setting: DeepBrain; text: string; context: Pick<TaiResponderContext, 'routeIntent' | 'routeRequest'>; preference: LocalBrainPreference; quota: QuotaLevel; pccReady: boolean; image?: boolean;
  /** House rule 1: zero egress, or cloud settings that cannot be read, keep every turn on this Mac. */ cloudAllowed?: boolean }): { brain: DeepAnswerer; why: DeepWhy } {
  if (i.setting === 'qwen') return { brain: 'qwen', why: 'setting' };
  if (i.preference === 'qwen-first') return { brain: 'qwen', why: 'qwen-first' };
  if (i.context.routeRequest === 'qwen' || ASKED_QWEN.test(i.text)) return { brain: 'qwen', why: 'asked-qwen' };
  // B6: the private-cloud responder takes every picture turn; it shows the picture to the private cloud or to Apple on device.
  if (i.image || i.context.routeIntent === 'look' || lookFor(i.text) || lookRequest(i.text) || lookClarifying()) return { brain: 'pcc', why: 'image' };
  if (i.cloudAllowed === false) return { brain: 'apple', why: 'cloud-off' };
  if (i.quota === 'spent') return { brain: 'apple', why: 'quota-reached' };
  if (i.quota === 'low') return { brain: 'apple', why: 'quota-approaching' };
  if (!i.pccReady) return { brain: 'apple', why: 'serve-down' };
  return { brain: 'pcc', why: 'private-cloud' };
}
const abortError = () => new DOMException('Deep seat cancelled', 'AbortError');
const today = (t: number) => new Date(t).toDateString();

export interface DeepSeatDeps {
  pcc: TaiResponder; qwen: TaiResponder;
  /** B7: Apple's on-device model, the private cloud's fallback (resident; no cold load). Without it, Qwen is the fallback. */
  apple?: TaiResponder;
  setting?: () => DeepBrain; preference?: () => LocalBrainPreference;
  /** House rule 1: may anything leave this Mac for Apple's private cloud now (no zero egress, settings readable)? */
  cloudAllowed?: () => boolean;
  /** v6.8.8.7 s2 (A2): the private cloud's level from LocAI's own account (pccAccount.ts): `spent` while it is limited.
   *  Apple's gauge (pccQuota.ts) does not count fm serve, so it no longer decides who answers. */
  quota?: () => Promise<QuotaLevel>;
  now?: () => number; idleStopMs?: number;
}
export function createDeepSeat(d: DeepSeatDeps): TaiResponder & { readonly lastBrain: DeepAnswerer | null; readonly qwenPrepared: boolean } {
  const now = d.now ?? (() => Date.now()), setting = d.setting ?? loadDeepBrain, preference = d.preference ?? (() => 'automatic' as LocalBrainPreference);
  let pccPrepared = false, qwenPrepared = false, qwenPreparing: Promise<void> | null = null, applePrepared = false, lastBrain: DeepAnswerer | null = null, idle: ReturnType<typeof setTimeout> | null = null, closed = false;
  const stopQwenLater = () => {
    if (idle) clearTimeout(idle);
    if (setting() !== 'pcc') return;   // with Qwen in the seat it stays as today
    idle = setTimeout(() => { idle = null; if (qwenPrepared && !closed && setting() === 'pcc') { qwenPrepared = false; void d.qwen.close?.(); } }, d.idleStopMs ?? QWEN_IDLE_STOP_MS);
    (idle as { unref?: () => void }).unref?.();
  };
  /** Prepares Qwen; true when this call loaded him (he was not loaded before). */
  const ensureQwen = async (signal: AbortSignal): Promise<boolean> => {
    if (qwenPrepared) return false;
    const mine = !qwenPreparing;
    qwenPreparing ??= Promise.resolve(d.qwen.prepare?.(signal)).then(() => { qwenPrepared = true; }).finally(() => { qwenPreparing = null; });
    await qwenPreparing;
    return mine;
  };
  const ensurePcc = async (signal: AbortSignal) => { if (pccPrepared) return true; try { await d.pcc.prepare?.(signal); pccPrepared = true; return true; } catch { return false; } };
  const ensureApple = async (signal: AbortSignal) => { if (applePrepared || !d.apple) return; await d.apple.prepare?.(signal); applePrepared = true; };
  const quotaLevel = async (): Promise<QuotaLevel> => { try { return (await d.quota?.()) ?? 'unknown'; } catch { return 'unknown'; } };
  const quotaLineDue = () => { try { const s = store(); if (s?.getItem(QUOTA_LINE_DAY_KEY) === today(now())) return false; s?.setItem(QUOTA_LINE_DAY_KEY, today(now())); return true; } catch { return true; } };
  /** LocAI's own words before her answer (C2's host mark: never given back to a model as hers or his). */
  const say = (context: TaiResponderContext, line: string) => {
    const lead = `${line} `;
    context.onRoute?.({ answeredBy: 'qwen', host: { kind: 'status', leadChars: lead.length } });
    context.onText?.(lead);
    return lead;
  };

  async function askQwen(text: string, context: TaiResponderContext, why: DeepWhy, extra: Record<string, unknown> = {}): Promise<string> {
    const signal = context.signal ?? new AbortController().signal;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'qwen', deepWhy: why, ...extra });
    let lead = '';
    // B7: when Qwen loads, she says so once (a cold load is about 12 s on Ty's Mac). Not when Qwen holds the seat by setting.
    if (!qwenPrepared && setting() === 'pcc') { lead = say(context, QWEN_LOADING_LINE); context.onRoute?.({ answeredBy: 'qwen', qwenLoaded: true }); }
    await ensureQwen(signal);
    if (signal.aborted) throw abortError();
    lastBrain = 'qwen';
    try { return lead + await d.qwen.respond(text, context); } finally { stopQwenLater(); }
  }
  /** B7: the private cloud's fallback. Apple's on-device model (resident), or Qwen when no Apple responder was given. */
  async function askApple(text: string, context: TaiResponderContext, why: DeepWhy, extra: Record<string, unknown> = {}): Promise<string> {
    if (!d.apple) return askQwen(text, context, why, extra);
    const signal = context.signal ?? new AbortController().signal;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'apple', deepWhy: why, ...extra });
    let lead = '';
    // Never silent (B2): one plain line the first time in a day that the quota moves her off the private cloud.
    if ((why === 'quota-approaching' || why === 'quota-reached') && quotaLineDue()) lead = say(context, QUOTA_FALLBACK_LINE);
    await ensureApple(signal);
    if (signal.aborted) throw abortError();
    lastBrain = 'apple';
    return lead + await d.apple.respond(text, { ...context, hold: undefined });
  }

  return {
    source: 'qwen-local', streaming: true,
    get label() { return lastBrain === 'qwen' ? d.qwen.label : lastBrain === 'apple' && d.apple ? d.apple.label : d.pcc.label; },
    get model() { return lastBrain === 'qwen' ? d.qwen.model : lastBrain === 'apple' && d.apple ? d.apple.model : d.pcc.model; },
    get lastBrain() { return lastBrain; },
    get qwenPrepared() { return qwenPrepared; },
    /* C6: the truth, in the order respond() would choose: the private cloud (when the cloud is allowed), then Apple on
       device, then Qwen (the fallback only when no Apple responder was given). Not ready when none of them is; the last
       answer is kept for the model card (lastDeepNow). A brain without an availability check is taken as ready. */
    async availability() {
      type Avail = { available: boolean; reason?: string; state?: import('../sessionProtocol').TaiReadiness };
      const check = async (r: TaiResponder | undefined): Promise<Avail> => (r?.availability ? await r.availability().catch((e: unknown): Avail => ({ available: false, reason: String((e as Error)?.message ?? e).slice(0, 160) })) : { available: !!r });
      if (setting() === 'pcc') {
        let why: string | null = d.cloudAllowed?.() === false ? 'Nothing may leave this Mac now (zero egress, or the cloud settings cannot be read).' : null;
        if (!why) { const a = await check(d.pcc); if (a.available) { noteDeepNow('pcc', null); return { available: true, state: 'ready' as const }; } why = a.reason ?? 'The private cloud is not reachable.'; }
        const fallback = d.apple ? 'apple' as const : 'qwen' as const, b = await check(d.apple ?? d.qwen);
        if (b.available) { noteDeepNow(fallback, why); return { available: true, state: 'ready' as const, reason: why }; }
        const reason = `No deep brain is ready. ${why} ${b.reason ?? ''}`.trim();
        noteDeepNow(null, reason);
        return { available: false, state: b.state ?? 'unavailable' as const, reason };
      }
      const q = await check(d.qwen);
      noteDeepNow(q.available ? 'qwen' : null, q.available ? null : q.reason ?? 'Qwen is not ready.');
      return q.available ? { available: true, state: q.state ?? 'ready' as const } : { available: false, state: q.state ?? 'unavailable' as const, reason: q.reason ?? 'Qwen is not ready.' };
    },
    async prepare(signal) {
      closed = false;
      // B7: with the private cloud in the seat, only it is made ready; Qwen waits for Ty to pick him. If the private
      // cloud cannot be reached, Apple on device answers deep turns (it is resident), so Qwen is still not loaded.
      if (setting() === 'pcc') {
        if (d.cloudAllowed?.() !== false && await ensurePcc(signal)) return;
        if (d.apple) { await ensureApple(signal).catch(() => undefined); return; }
      }
      await ensureQwen(signal);
    },
    async close() {
      closed = true; if (idle) { clearTimeout(idle); idle = null; }
      const jobs: Array<Promise<void>> = [];
      if (pccPrepared) { pccPrepared = false; jobs.push(Promise.resolve(d.pcc.close?.())); }
      if (qwenPrepared) { qwenPrepared = false; jobs.push(Promise.resolve(d.qwen.close?.())); }
      if (applePrepared) { applePrepared = false; jobs.push(Promise.resolve(d.apple?.close?.())); }
      await Promise.allSettled(jobs);
    },
    async respond(text, context) {
      const signal = context.signal ?? new AbortController().signal;
      const s = setting(), cloudAllowed = d.cloudAllowed?.() !== false;
      /* v6.8.8.6 session 3 (C7): Qwen by setting, by preference or by Ty's asking is decided before anything is awaited.
         Cause: the quota read and ensurePcc (the private cloud's start, seconds when fm serve is cold) ran first for every
         turn, so "ask Qwen" waited on a cloud it was never going to use. chooseDeep's Qwen rules read none of them. */
      const early = chooseDeep({ setting: s, text, context, preference: preference(), quota: 'unknown', pccReady: false, cloudAllowed });
      if (early.brain === 'qwen') return askQwen(text, context, early.why);
      const quota = s === 'pcc' && cloudAllowed ? await quotaLevel() : 'unknown';
      // C8: a quota already low or spent sends the turn to Apple on device (chooseDeep reads the quota first), so the
      // private cloud's start is not waited on for it.
      const pccReady = s === 'pcc' && cloudAllowed && quota !== 'low' && quota !== 'spent' && await ensurePcc(signal);
      const pick = chooseDeep({ setting: s, text, context, preference: preference(), quota, pccReady, cloudAllowed });
      if (pick.brain === 'qwen') return askQwen(text, context, pick.why);
      if (pick.brain === 'apple') return askApple(text, context, pick.why);
      // B3: a head start waits here, before anything is sent, until the decision names the deep seat (or drops it).
      if (context.hold) {
        await Promise.race([context.hold, new Promise<never>((_, reject) => { if (signal.aborted) reject(abortError()); signal.addEventListener('abort', () => reject(abortError()), { once: true }); })]);
        if (signal.aborted) throw abortError();
      }
      let spoke = false;
      // B6: a picture turn's own responder says on the route who looked (the private cloud or Apple on device).
      context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: pick.why });
      lastBrain = 'pcc';
      try {
        return await d.pcc.respond(text, { ...context, hold: undefined, onText: t => { if (t) spoke = true; context.onText?.(t); } });
      } catch (e) {
        invalidatePccAccount();   // v6.8.8.7 s2 (A2): a failed call may have been Apple's refusal for the limit; the chip and the next turn read it fresh
        if (signal.aborted || (e as Error)?.name === 'AbortError' || spoke || pick.why === 'image') throw e;   // Ty stopped it, words were out, or a look (its own refusal)
        return askApple(text, context, 'pcc-error', { deepError: String((e as Error)?.message ?? e).slice(0, 160) });
      }
    },
  };
}
