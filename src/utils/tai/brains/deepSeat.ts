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
// v6.8.8.7 session 2 (Gate D, the depth chart; replaces B7's fallback to Apple on device):
//   D2 · when the private cloud cannot answer (at its limit in LocAI's own account, fm serve down, cloud not allowed, or an
//        error before any word), Cloud Pro answers if it can (brains/cloudPro.ts); if not, she tells him and he chooses:
//        try again, or Qwen (brains/deepChoice.ts: the pills beside the composer; a standing choice in Abilities). She
//        says once, in LocAI's own marked line, when the answering brain changes.
//   D3 · Apple on device no longer takes deep turns: its separate `deep` session kept its own transcript, out of reach of
//        the hybrid's clean-up, with what LocAI read written into its prompt; on 12-07 it said one line to four unrelated
//        questions. Apple still answers what the routing decision calls light (hybridBrain.ts).
//   D4 · whether the private cloud is ready is read at the start of every deep turn (the launcher's status), and forgotten
//        when a call fails, so a closed Terminal window is known before the next turn sends anything.
import type { TaiResponder, TaiResponderContext } from '../responder';
import type { LocalBrainPreference } from '../localBrain';
import { lookFor, lookRequest, lookClarifying } from '../senses/look';

import { loadCloudPrefs, saveCloudPrefs } from '../cloudPrefs';
import { invalidatePccAccount, setMeanwhileWords } from './pccAccount';
import { loadDeepFallback, offerDeepChoice, type DeepFallback } from './deepChoice';
import { deepToolsOn } from '../router/intents';
import { TURN_TOOLS, TURN_TOOLS_RULE } from '../turn/tools';
import { runDeepTool, type DeepToolCall, type DeepToolDeps } from '../turn/deepTools';
import { setQueryWriterChain, type QueryWriterId } from '../browser/queryWriter';

/** The setting: who holds the deep seat. */
export type DeepBrain = 'pcc' | 'qwen';
/** Who answered a deep turn: the private cloud, Cloud Pro (D1, when the private cloud cannot), or Qwen. */
export type DeepAnswerer = 'pcc' | 'qwen' | 'cloud-pro';
/** Why. `limited`: the private cloud is at its limit in LocAI's account (A2); `chosen-qwen`: he pressed Ask Qwen (D2). */
export type DeepWhy = 'private-cloud' | 'setting' | 'cloud-off' | 'image' | 'asked-qwen' | 'qwen-first' | 'chosen-qwen' | 'limited' | 'serve-down' | 'pcc-error' | /** v6.8.8.7 s3 (F5): its Terminal window is not open */ 'window-closed';
export const DEEP_BRAIN_KEY = 'locai:tai:deep-brain:v1';
export const DEEP_BRAIN_OPTIONS: ReadonlyArray<{ value: DeepBrain; label: string }> = [{ value: 'pcc', label: 'Private cloud' }, { value: 'qwen', label: 'Qwen' }];
/** [default] B4: Qwen is stopped after ten minutes unused while the private cloud holds the deep seat. */
export const QWEN_IDLE_STOP_MS = 10 * 60_000;
/** B7: said once each time Qwen is loaded for a turn. */
export const QWEN_LOADING_LINE = 'Loading Qwen.';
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

/** Who answers this deep turn, and why; `none`: the private cloud cannot, and the depth chart decides (D2). Pure. */
export function chooseDeep(i: { setting: DeepBrain; text: string; context: Pick<TaiResponderContext, 'routeIntent' | 'routeRequest' | 'deepPick'>; preference: LocalBrainPreference; limited: boolean; pccReady: boolean; image?: boolean;
  /** House rule 1: zero egress, or cloud settings that cannot be read, keep every turn on this Mac. */ cloudAllowed?: boolean }): { brain: 'pcc' | 'qwen' | 'none'; why: DeepWhy } {
  if (i.setting === 'qwen') return { brain: 'qwen', why: 'setting' };
  if (i.preference === 'qwen-first') return { brain: 'qwen', why: 'qwen-first' };
  if (i.context.deepPick === 'qwen') return { brain: 'qwen', why: 'chosen-qwen' };
  if (i.context.routeRequest === 'qwen' || ASKED_QWEN.test(i.text)) return { brain: 'qwen', why: 'asked-qwen' };
  // B6: the private-cloud responder takes every picture turn; it shows the picture to the private cloud or to Apple on device.
  if (i.image || i.context.routeIntent === 'look' || lookFor(i.text) || lookRequest(i.text) || lookClarifying()) return { brain: 'pcc', why: 'image' };
  if (i.cloudAllowed === false) return { brain: 'none', why: 'cloud-off' };
  if (i.limited) return { brain: 'none', why: 'limited' };
  if (!i.pccReady) return { brain: 'none', why: 'serve-down' };
  return { brain: 'pcc', why: 'private-cloud' };
}
const abortError = () => new DOMException('Deep seat cancelled', 'AbortError');

/* ── D2: her words when the private cloud cannot answer (LocAI's own lines, host-marked; never given to a model) ── */
const clock = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
type CannotWhy = 'limited' | 'serve-down' | 'pcc-error' | 'cloud-off' | 'window-closed';
/* v6.8.8.7 s3 (F5): on 12-08 every deep turn got fm's "not available in this context" (the private cloud's Terminal
   window was not open) in about 10 ms and she said "Apple's private cloud didn't answer that" each time. That is the
   private cloud down, not a failed answer: the launcher starts its route choice again (the window) and she says so. */
const cannot = (why: CannotWhy, until: number | null) => why === 'limited' ? `Apple's private cloud is at its limit${until ? ` until about ${clock(until)}` : ''}`
  : why === 'window-closed' ? "Apple's private cloud needs its own Terminal window, which isn't open; LocAI is reopening it"
  : why === 'serve-down' ? "Apple's private cloud isn't running right now" : why === 'cloud-off' ? 'Nothing may leave this Mac right now' : "Apple's private cloud didn't answer that";
/** The one line when the answering brain changes. Pure. */
export function switchLine(to: DeepAnswerer, why: CannotWhy | null, until: number | null): string {
  if (to === 'pcc' || !why) return "Apple's private cloud is answering again.";
  return `${cannot(why, until)}, so ${to === 'cloud-pro' ? 'Cloud Pro is answering' : 'Qwen is answering on this Mac'}.`;
}
/** What she says when no brain of the chart could answer and he chooses (the pills are beside the message box). Pure. */
export function askLine(why: CannotWhy, until: number | null, o: { cloudProTried: boolean; retry: boolean }): string {
  const head = `${cannot(why, until)}${o.cloudProTried ? ", and Cloud Pro couldn't answer either" : ''}.`;
  return o.retry ? `${head} You can try again, or have Qwen answer on this Mac: the choice is beside the message box.`
    : `${head} You can have Qwen answer on this Mac (the choice is beside the message box)${until ? `, or ask again after about ${clock(until)}` : ''}.`;
}
const CANNOT = new Set<DeepWhy>(['limited', 'serve-down', 'pcc-error', 'cloud-off', 'window-closed']);

export interface DeepSeatDeps {
  pcc: TaiResponder; qwen: TaiResponder;
  /** D1: Cloud Pro, the private cloud's understudy (the "TAI Cloud Pro" shortcut). Without it the chart goes on to ask or Qwen. */
  cloudPro?: TaiResponder;
  setting?: () => DeepBrain; preference?: () => LocalBrainPreference;
  /** House rule 1: may anything leave this Mac for Apple's cloud now (no zero egress, settings readable)? */
  cloudAllowed?: () => boolean;
  /** A2: until when the private cloud is limited in LocAI's own account (pccAccount.ts), or null. Apple's gauge does not
   *  count fm serve, so it never decides who answers. */
  limit?: () => Promise<number | null>;
  /** D2: the standing choice (deepChoice.ts) and the offer to him. */
  fallback?: () => DeepFallback; offer?: typeof offerDeepChoice;
  /** T2: whether the private cloud gets the deep brain's tools this turn (default router/intents.ts deepToolsOn: off until
   *  Ty's replay is read), and what runs them (turn/deepTools.ts). */
  tools?: () => boolean; toolDeps?: DeepToolDeps; runTool?: typeof runDeepTool;
  now?: () => number; idleStopMs?: number;
}
export function createDeepSeat(d: DeepSeatDeps): TaiResponder & { readonly lastBrain: DeepAnswerer | null; readonly qwenPrepared: boolean } {
  const setting = d.setting ?? loadDeepBrain, preference = d.preference ?? (() => 'automatic' as LocalBrainPreference), fallback = d.fallback ?? loadDeepFallback;
  let pccPrepared = false, qwenPrepared = false, qwenPreparing: Promise<void> | null = null, lastBrain: DeepAnswerer | null = null, idle: ReturnType<typeof setTimeout> | null = null, closed = false;
  /** Who answered the last deep turn, for the one line when that changes; `qwen-chosen` (his setting or his asking) never says one. */
  let lastDeep: DeepAnswerer | 'qwen-chosen' | null = null, cloudProKnown: boolean | null = null;
  // A3: the chip's "who answers meanwhile", from the chart as it stands.
  setMeanwhileWords(() => {
    const f = fallback(), pro = f !== 'ask' && cloudProKnown !== false && !!d.cloudPro;
    return pro ? 'Cloud Pro answers deep questions meanwhile.' : f === 'cloud-pro-qwen' ? 'Qwen answers deep questions meanwhile, on this Mac.' : 'She asks you meanwhile: try again later, or Qwen on this Mac.';
  });
  /* v6.8.8.7 s3 (F6): the query writer is asked of the chart's brains that can answer now, in the chart's order (the
     private cloud when it is not limited and its launcher says it is up; Cloud Pro when the standing choice allows it and
     its shortcut is ready); Apple's typed writer is asked after them (queryWriter.ts). Qwen never writes queries. */
  setQueryWriterChain(async () => {
    const out: QueryWriterId[] = [];
    if (setting() !== 'pcc' || d.cloudAllowed?.() === false) return out;
    if (!(await limitNow())) { const a = await (d.pcc.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false })); if (a.available) out.push('pcc'); }
    if (fallback() !== 'ask' && d.cloudPro) { const a = await (d.cloudPro.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false })); if (a.available) out.push('cloud-pro'); }
    return out;
  });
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
  /* D4: the launcher's status is read at the start of every deep turn (a loopback read), so fm serve that stopped, or a
     Terminal window that was closed, is known before anything is sent; a failed call forgets it too. */
  const ensurePcc = async (signal: AbortSignal) => { try { await d.pcc.prepare?.(signal); pccPrepared = true; return true; } catch { pccPrepared = false; return false; } };
  const limitNow = async (): Promise<number | null> => { try { return (await d.limit?.()) ?? null; } catch { return null; } };
  /** LocAI's own words before her answer (C2's host mark: never given back to a model as hers or his). */
  const say = (context: TaiResponderContext, line: string) => {
    const lead = `${line} `;
    context.onRoute?.({ answeredBy: 'qwen', host: { kind: 'status', leadChars: lead.length } });
    context.onText?.(lead);
    return lead;
  };
  /** B3: a head start sends nothing until the decision names the deep seat (or drops it). */
  const waitHold = async (context: TaiResponderContext, signal: AbortSignal) => {
    if (!context.hold) return;
    await Promise.race([context.hold, new Promise<never>((_, reject) => { if (signal.aborted) reject(abortError()); signal.addEventListener('abort', () => reject(abortError()), { once: true }); })]);
    if (signal.aborted) throw abortError();
  };

  async function askQwen(text: string, context: TaiResponderContext, why: DeepWhy, extra: Record<string, unknown> = {}, lead0 = ''): Promise<string> {
    const signal = context.signal ?? new AbortController().signal;
    context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'qwen', deepWhy: why, ...extra });
    let lead = lead0 ? say(context, lead0) : '';
    // B7: when Qwen loads, she says so once (a cold load is about 12 s on Ty's Mac). Not when Qwen holds the seat by setting.
    if (!qwenPrepared && setting() === 'pcc') { lead += say(context, QWEN_LOADING_LINE); context.onRoute?.({ answeredBy: 'qwen', qwenLoaded: true }); }
    await ensureQwen(signal);
    if (signal.aborted) throw abortError();
    lastBrain = 'qwen'; lastDeep = CANNOT.has(why) ? 'qwen' : 'qwen-chosen';
    try { return lead + await d.qwen.respond(text, context); } finally { stopQwenLater(); }
  }
  /** D2: the private cloud cannot answer this turn: Cloud Pro if the chart allows it and it can, then Qwen or his choice. */
  async function whenPccCannot(text: string, context: TaiResponderContext, why: CannotWhy, until: number | null, extra: Record<string, unknown> = {}): Promise<string> {
    const signal = context.signal ?? new AbortController().signal, f = fallback(), cloudAllowed = d.cloudAllowed?.() !== false;
    await waitHold(context, signal);
    let proTried = false;
    if (f !== 'ask' && cloudAllowed && d.cloudPro) {
      const a = await (d.cloudPro.availability?.() ?? Promise.resolve({ available: true })).catch(() => ({ available: false }));
      cloudProKnown = a.available;
      if (a.available) {
        proTried = true;
        // The line goes with Cloud Pro's first words, so it is never said for a Cloud Pro that then failed.
        const change = lastDeep !== 'cloud-pro' ? switchLine('cloud-pro', why, until) : '';
        let lead = '';
        context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'cloud-pro', deepWhy: why, ...extra });
        try {
          const out = await d.cloudPro.respond(text, { ...context, hold: undefined, onText: t => { if (change && !lead) lead = say(context, change); context.onText?.(t); } });
          lastBrain = 'cloud-pro'; lastDeep = 'cloud-pro';
          return lead + out;
        } catch (e) {
          if (signal.aborted || (e as Error)?.name === 'AbortError' || lead) throw e;
          extra = { ...extra, cloudProError: String((e as Error)?.message ?? e).slice(0, 160) };
        }
      }
    }
    if (f === 'cloud-pro-qwen') return askQwen(text, context, why, extra, lastDeep !== 'qwen' ? switchLine('qwen', why, until) : '');
    // D2: she tells him and he chooses. Trying again is a real choice only when the private cloud is not at its limit
    // (LocAI sends it nothing until its wait has passed) and the cloud may be used at all.
    const retry = why !== 'limited' && why !== 'cloud-off', line = askLine(why, until, { cloudProTried: proTried, retry });
    context.onRoute?.({ answeredBy: 'none', deepWhy: why, deepAsked: true, host: { kind: 'status', whole: true }, ...extra });
    context.onText?.(line);
    (d.offer ?? offerDeepChoice)({ text, retry, until });
    lastBrain = null; lastDeep = null;
    return line;
  }

  return {
    source: 'qwen-local', streaming: true,
    get label() { return lastBrain === 'qwen' ? d.qwen.label : lastBrain === 'cloud-pro' && d.cloudPro ? d.cloudPro.label : d.pcc.label; },
    get model() { return lastBrain === 'qwen' ? d.qwen.model : lastBrain === 'cloud-pro' && d.cloudPro ? d.cloudPro.model : d.pcc.model; },
    get lastBrain() { return lastBrain; },
    get qwenPrepared() { return qwenPrepared; },
    /* C6: the truth, in the order respond() would choose: the private cloud (when the cloud is allowed), then the chart:
       Cloud Pro, then Qwen when the chart says so. With "ask", she can still answer every turn (she asks him), so the seat
       is ready and the reason says why. The last answer is kept for the model card (lastDeepNow). */
    async availability() {
      type Avail = { available: boolean; reason?: string; state?: import('../sessionProtocol').TaiReadiness };
      const check = async (r: TaiResponder | undefined): Promise<Avail> => (r?.availability ? await r.availability().catch((e: unknown): Avail => ({ available: false, reason: String((e as Error)?.message ?? e).slice(0, 160) })) : { available: !!r });
      if (setting() === 'pcc') {
        const cloudAllowed = d.cloudAllowed?.() !== false;
        let why: string | null = !cloudAllowed ? 'Nothing may leave this Mac now (zero egress, or the cloud settings cannot be read).' : null;
        const until = cloudAllowed ? await limitNow() : null;
        if (!why && until) why = `Apple's private cloud is at its limit until about ${clock(until)}.`;
        if (!why) { const a = await check(d.pcc); pccPrepared = a.available; if (a.available) { noteDeepNow('pcc', null); return { available: true, state: 'ready' as const }; } why = a.reason ?? 'The private cloud is not reachable.'; }
        const f = fallback();
        if (f !== 'ask' && cloudAllowed && d.cloudPro) { const p = await check(d.cloudPro); cloudProKnown = p.available; if (p.available) { noteDeepNow('cloud-pro', why); return { available: true, state: 'ready' as const, reason: why }; } }
        if (f === 'cloud-pro-qwen') { const q = await check(d.qwen); if (q.available) { noteDeepNow('qwen', why); return { available: true, state: 'ready' as const, reason: why }; } }
        const reason = `${why} She will ask you who answers: try again, or Qwen.`;
        noteDeepNow(null, reason);
        return { available: true, state: 'ready' as const, reason };
      }
      const q = await check(d.qwen);
      noteDeepNow(q.available ? 'qwen' : null, q.available ? null : q.reason ?? 'Qwen is not ready.');
      return q.available ? { available: true, state: q.state ?? 'ready' as const } : { available: false, state: q.state ?? 'unavailable' as const, reason: q.reason ?? 'Qwen is not ready.' };
    },
    async prepare(signal) {
      closed = false;
      // B7: with the private cloud in the seat, only it is made ready; Qwen waits for Ty to pick him (or the chart to).
      if (setting() === 'pcc') { if (d.cloudAllowed?.() !== false) await ensurePcc(signal); return; }
      await ensureQwen(signal);
    },
    async close() {
      closed = true; if (idle) { clearTimeout(idle); idle = null; }
      const jobs: Array<Promise<void>> = [];
      if (pccPrepared) { pccPrepared = false; jobs.push(Promise.resolve(d.pcc.close?.())); }
      if (qwenPrepared) { qwenPrepared = false; jobs.push(Promise.resolve(d.qwen.close?.())); }
      if (d.cloudPro) jobs.push(Promise.resolve(d.cloudPro.close?.()));
      await Promise.allSettled(jobs);
    },
    async respond(text, context) {
      const signal = context.signal ?? new AbortController().signal;
      const s = setting(), cloudAllowed = d.cloudAllowed?.() !== false;
      /* v6.8.8.6 session 3 (C7): Qwen by setting, by preference, by his pick or by his asking is decided before anything
         is awaited (the account read and the private cloud's status are not waited on for a turn that will not use them). */
      const early = chooseDeep({ setting: s, text, context, preference: preference(), limited: false, pccReady: true, cloudAllowed: true });
      if (early.brain === 'qwen') return askQwen(text, context, early.why);
      const until = s === 'pcc' && cloudAllowed ? await limitNow() : null;
      const pccReady = s === 'pcc' && cloudAllowed && !until && await ensurePcc(signal);
      const pick = chooseDeep({ setting: s, text, context, preference: preference(), limited: !!until, pccReady, cloudAllowed });
      if (pick.brain === 'qwen') return askQwen(text, context, pick.why);
      if (pick.brain === 'none') return whenPccCannot(text, context, pick.why as CannotWhy, until);
      await waitHold(context, signal);
      // D2: back on the private cloud after another brain answered: one line, with its first words.
      const back = lastDeep === 'cloud-pro' || lastDeep === 'qwen' ? switchLine('pcc', null, null) : '';
      let spoke = false, lead = '';
      // B6: a picture turn's own responder says on the route who looked (the private cloud or Apple on device).
      context.onRoute?.({ answeredBy: 'qwen', deepBrain: 'pcc', deepWhy: pick.why });
      lastBrain = 'pcc';
      /* T2 (built, not live): with the deep brain's tools on, the private cloud may call one of turn/tools.ts's five, and
         LocAI runs it through what exists (turn/deepTools.ts). Not on a picture, and not on a turn LocAI already read
         something for (it answers from that). */
      const withTools = pick.why !== 'image' && !context.hostRead && !context.hostData && (d.tools ?? deepToolsOn)();
      const calls: DeepToolCall[] = [];
      const onText = (t: string) => { if (t) { if (!spoke && back && pick.why !== 'image') lead = say(context, back); spoke = true; } context.onText?.(t); };
      let out: string;
      try {
        out = await d.pcc.respond(text, { ...context, hold: undefined, onText, ...(withTools ? { turnTools: { tools: TURN_TOOLS, rule: TURN_TOOLS_RULE, onCall: c => { calls.push(c); } } } : {}) });
        if (pick.why !== 'image') lastDeep = 'pcc';
      } catch (e) {
        pccPrepared = false;   // D4: a failed call forgets "ready"; the next turn reads the launcher's status again
        invalidatePccAccount();   // A2: a failed call may have been Apple's refusal for the limit; the chip and the next turn read it fresh
        if (signal.aborted || (e as Error)?.name === 'AbortError' || spoke || pick.why === 'image') throw e;   // Ty stopped it, words were out, or a look (its own refusal)
        const limited = await limitNow(), windowClosed = (e as { code?: unknown })?.code === 'not-in-this-context';
        return whenPccCannot(text, context, limited ? 'limited' : windowClosed ? 'window-closed' : 'pcc-error', limited, { deepError: String((e as Error)?.message ?? e).slice(0, 160) });
      }
      if (!calls.length) return lead + out;
      try { return lead + await (d.runTool ?? runDeepTool)({ text, words: out, calls, context: { ...context, hold: undefined, onText }, seat: d.pcc, ...(d.toolDeps ? { deps: d.toolDeps } : {}) }); }
      catch (e) {
        if (signal.aborted || (e as Error)?.name === 'AbortError') throw e;
        // The tool could not run: her words stand, or the private cloud answers the turn without tools.
        context.onRoute?.({ answeredBy: 'qwen', deepTool: { called: calls.map(c => c.name.slice(0, 40)).slice(0, 4), ran: null, outcome: 'failed' } });
        return lead + (out.trim() ? out : await d.pcc.respond(text, { ...context, hold: undefined, onText }));
      }
    },
  };
}
