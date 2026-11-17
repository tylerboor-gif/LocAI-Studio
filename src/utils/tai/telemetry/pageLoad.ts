// ── telemetry/pageLoad.ts (v6.8.7.4 Checkpoint A, C1/C3/C4) — where a slow launcher call spends its time ──
//
// Checkpoint A showed every call through the launcher taking seconds while the Desk Lab ran (a known picture: 4 s
// twice; Apple's session: 14 s; the notices list: 9 s; memory: 7 s), and nothing said where the time went. There are
// three places it can go, and Linux cannot tell which:
//   1. this page: its one thread is busy (drawing the Desk Lab), or the browser is holding the request in its queue
//      (a browser keeps only a few connections to one host, and the Desk Lab holds long-lived streams);
//   2. the launcher: busy relaying the Desk Lab's frames;
//   3. the native app (LocAI Senses, LocAI Voice): busy with the camera.
// This module measures each, per turn, as numbers only:
//   · `lag`: how late this page's own timer fires (its thread is busy);
//   · `stalled`: how long the browser held a launcher request before sending it (Resource Timing, same origin);
//   · per native call: the time the page saw, the launcher's own round trip to the native app, and the native app's own
//     time (the last two are on the call's receipt, written by the launcher).
// It changes nothing: no call is delayed, retried or reordered. The turn recorder reads the window of one turn.

import { openWorst } from '../../launcherPool';

export interface HopSample { at: number; pageMs: number; roundTripMs: number | null; nativeMs: number | null; op?: string; queuedMs?: number | null }
/** Corrective round 3 (K4): one native call of a turn, by name: the page's, the launcher's and the app's time, and how long
 *  the app's main thread kept it waiting before its work began (the rest of the app's time is the work). */
export interface OpSample { op: string; pageMs: number; launcherMs?: number; nativeMs?: number; queuedMs?: number }
/** What one turn's window shows. Absent numbers were not measurable (no native call, no Resource Timing). */
export interface TurnLoad {
  /** native calls that finished in the window, and the slowest as the page saw it, with that call's launcher and native share */
  calls: number; pageWorstMs?: number; launcherWorstMs?: number; nativeWorstMs?: number;
  /** the page's timer lateness, worst in the window */
  lagWorstMs?: number;
  /** launcher requests seen by Resource Timing, the longest the browser held one before sending it, and the longest wait for a first byte */
  fetches?: number; stalledWorstMs?: number; firstByteWorstMs?: number;
  /** Corrective round 2 (R4): the most connections the page held open to the launcher at one moment of the turn, and
   *  what they were (events: LocAI Voice's stream; reply: a model's stream; desk: the Desk Lab's frames; poll: an
   *  always-on poll; warm: Qwen's warm read; call: a short native call). */
  openWorst?: number; openKinds?: Record<string, number>;
  /** R5/R6: the slowest native call by name (module.op), and the browser's longest hold for the requests of a desk
   *  look, of a model decision or reply, and of the stores (memory, notices, the note). */
  slowOp?: string; stalledNativeMs?: number; stalledStoreMs?: number; stalledModelMs?: number;
  /** K4: the slowest call's wait for the app's main thread, and up to twelve of the turn's calls by name (slowest first). */
  slowQueuedMs?: number; ops?: OpSample[];
}

const MAX = 400, LAG_EVERY_MS = 200;
const hops: HopSample[] = [];
const lags: Array<{ at: number; ms: number }> = [];
let timer: ReturnType<typeof setInterval> | null = null, expected = 0;

/** One native call finished (nativeClient.ts). `pageMs`: from the page's request to its result. */
export function noteNativeHop(pageMs: number, receipt: { ms?: number; roundTripMs?: number; queuedMs?: number } | null | undefined, at: number = Date.now(), op?: string): void {
  try {
    if (!Number.isFinite(pageMs) || pageMs < 0) return;
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.round(v) : null);
    hops.push({ at, pageMs: Math.round(pageMs), roundTripMs: n(receipt?.roundTripMs), nativeMs: n(receipt?.ms), ...(op ? { op: op.slice(0, 60) } : {}), ...(n(receipt?.queuedMs) != null ? { queuedMs: n(receipt?.queuedMs) } : {}) });
    if (hops.length > MAX) hops.splice(0, hops.length - MAX);
  } catch { /* measuring never breaks a call */ }
}
/** Start watching how late this page's timer fires. Idempotent; costs one timer five times a second. */
export function startLagMeter(now: () => number = () => Date.now()): void {
  if (timer) return;
  try {
    expected = now() + LAG_EVERY_MS;
    timer = setInterval(() => {
      const t = now(), late = Math.max(0, t - expected);
      expected = t + LAG_EVERY_MS;
      if (late >= 50) { lags.push({ at: t, ms: Math.round(late) }); if (lags.length > MAX) lags.splice(0, lags.length - MAX); }
    }, LAG_EVERY_MS);
    (timer as { unref?: () => void }).unref?.();
  } catch { timer = null; }
}
export function stopLagMeter(): void { if (timer) { clearInterval(timer); timer = null; } }

interface TimingEntry { name: string; startTime: number; requestStart: number; responseStart: number; fetchStart?: number }
/** The window [from, to] (epoch ms). Null when nothing was measured in it. `perf` is injectable for tests. */
export function turnLoad(from: number, to: number, perf: { timeOrigin?: number; getEntriesByType?: (t: string) => unknown[] } | null = typeof performance !== 'undefined' ? performance : null): TurnLoad | null {
  try {
    const inWin = (at: number) => at >= from && at <= to;
    const mine = hops.filter(h => inWin(h.at));
    const out: TurnLoad = { calls: mine.length };
    const worst = mine.reduce<HopSample | null>((a, h) => (!a || h.pageMs > a.pageMs ? h : a), null);
    if (worst) { out.pageWorstMs = worst.pageMs; if (worst.op) out.slowOp = worst.op; if (worst.roundTripMs != null) out.launcherWorstMs = worst.roundTripMs; if (worst.nativeMs != null) out.nativeWorstMs = worst.nativeMs; if (worst.queuedMs != null) out.slowQueuedMs = worst.queuedMs; }
    if (mine.length) out.ops = [...mine].sort((a, b) => b.pageMs - a.pageMs).slice(0, 12).map(h => ({ op: h.op ?? 'unnamed', pageMs: h.pageMs, ...(h.roundTripMs != null ? { launcherMs: h.roundTripMs } : {}), ...(h.nativeMs != null ? { nativeMs: h.nativeMs } : {}), ...(h.queuedMs != null ? { queuedMs: h.queuedMs } : {}) }));
    const lag = lags.filter(l => inWin(l.at));
    if (timer) out.lagWorstMs = lag.reduce((m, l) => Math.max(m, l.ms), 0);
    if (perf?.getEntriesByType && typeof perf.timeOrigin === 'number') {
      const origin = perf.timeOrigin;
      const es = (perf.getEntriesByType('resource') as TimingEntry[]).filter(e => typeof e?.name === 'string' && e.name.includes('/launcher/') && inWin(origin + e.startTime));
      if (es.length) {
        out.fetches = es.length;
        // requestStart is 0 when the browser hides it; those entries say nothing about the queue.
        const sent = es.filter(e => e.requestStart > 0);
        if (sent.length) {
          out.stalledWorstMs = Math.round(sent.reduce((m, e) => Math.max(m, e.requestStart - (e.fetchStart ?? e.startTime)), 0));
          out.firstByteWorstMs = Math.round(sent.filter(e => e.responseStart > 0).reduce((m, e) => Math.max(m, e.responseStart - e.requestStart), 0));
          const held = (re: RegExp) => { const of = sent.filter(e => re.test(e.name)); return of.length ? Math.round(of.reduce((m, e) => Math.max(m, e.requestStart - (e.fetchStart ?? e.startTime)), 0)) : undefined; };
          const native = held(/\/tai\/native\/invoke/), store = held(/\/tai\/(?:memory|triggers|activity|telemetry|insights)\b/), model = held(/\/tai\/local\/|\/tai\/speech\/command/);
          if (native != null) out.stalledNativeMs = native; if (store != null) out.stalledStoreMs = store; if (model != null) out.stalledModelMs = model;
        }
      }
    }
    const most = openWorst(from, to);
    if (most) { out.openWorst = most.total; out.openKinds = { ...most.kinds }; }
    return out.calls || out.lagWorstMs != null || out.fetches || out.openWorst ? out : null;
  } catch { return null; }
}
/** Chrome keeps only 250 Resource Timing entries by default; a Desk Lab run passes that in seconds. */
export function widenResourceTimings(perf: { setResourceTimingBufferSize?: (n: number) => void } | null = typeof performance !== 'undefined' ? performance : null): void {
  try { perf?.setResourceTimingBufferSize?.(2000); } catch { /* not available: `fetches` is simply absent */ }
}
export function resetPageLoadForTests(): void { hops.length = 0; lags.length = 0; stopLagMeter(); }
