// ── stallMonitor.ts (v6.8.5 M1) — main-thread stalls announce themselves ──
//
// Earlier this month a Gemini fan-out froze the browser's main thread. This watches for that class of bug with
// PerformanceObserver: Long Tasks and Long Animation Frames (LoAF, which names the scripts responsible).
//   · every stall over 50 ms is recorded (bounded ring, newest last);
//   · a stall over 250 ms raises the Test Lab badge until the owner clears it.
// Observer callbacks only append to the ring; listeners are notified once per macrotask, never synchronously
// inside the observer, so the monitor cannot itself add work to the frame it is measuring.
// Browsers without these entry types report `supported: false` instead of pretending nothing stalls.

export const STALL_RECORD_MS = 50;
export const STALL_BADGE_MS = 250;
const RING = 200;

export interface Stall {
  at: number;                 // epoch ms when the stall started
  durationMs: number;
  blockingMs: number | null;  // LoAF blockingDuration when the browser reports it
  kind: 'long-task' | 'long-animation-frame' | 'synthetic-measured';
  attribution: string;        // the responsible script, or what the browser says it knows
}
export interface StallSnapshot {
  supported: { longTask: boolean; longAnimationFrame: boolean };
  running: boolean;
  stalls: readonly Stall[];
  badge: Stall | null;        // the latest stall ≥ 250 ms not yet cleared
  overBadgeCount: number;     // stalls ≥ 250 ms since the badge was last cleared
  worstMs: number;
}

interface ScriptTiming { invoker?: string; sourceURL?: string; sourceFunctionName?: string; duration?: number }
interface EntryLike { entryType: string; startTime: number; duration: number; blockingDuration?: number; scripts?: ScriptTiming[]; attribution?: Array<{ containerType?: string; containerName?: string; containerSrc?: string; name?: string }>; name?: string }

let stalls: Stall[] = [];
let badge: Stall | null = null;
let overBadge = 0;
let observers: PerformanceObserver[] = [];
let supported = { longTask: false, longAnimationFrame: false };
let snapshot: StallSnapshot = build();
const listeners = new Set<() => void>();
let notifyQueued = false;

function build(): StallSnapshot {
  return { supported, running: observers.length > 0, stalls, badge, overBadgeCount: overBadge, worstMs: stalls.reduce((m, s) => Math.max(m, s.durationMs), 0) };
}
function notify(): void {
  snapshot = build();
  if (notifyQueued) return;
  notifyQueued = true;
  setTimeout(() => { notifyQueued = false; for (const fn of [...listeners]) { try { fn(); } catch { /* listener */ } } }, 0);
}

const short = (url?: string) => (url ? url.replace(/[?#].*$/, '').split('/').pop() || url : '');
/** The responsible script for one entry: the longest LoAF script, else long-task container attribution. */
export function attributionFor(e: EntryLike): string {
  if (e.scripts?.length) {
    const top = [...e.scripts].sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))[0];
    const where = [top.sourceFunctionName, short(top.sourceURL)].filter(Boolean).join(' @ ');
    return [top.invoker, where].filter(Boolean).join(' → ') || 'script (unnamed)';
  }
  const a = e.attribution?.[0];
  if (a && (a.containerName || a.containerSrc || a.containerType)) return `${a.containerType ?? 'container'} ${a.containerName || short(a.containerSrc)}`.trim();
  return e.entryType === 'longtask' ? 'long task (browser gave no script attribution)' : 'frame (no script attribution)';
}

/** Feed performance entries (from the observer, or synthetic ones in tests). Returns how many were recorded. */
export function ingestStallEntries(entries: readonly EntryLike[], origin = typeof performance !== 'undefined' ? performance.timeOrigin : 0): number {
  let added = 0;
  for (const e of entries) {
    if (!(e.duration > STALL_RECORD_MS)) continue;
    const kind: Stall['kind'] = e.entryType === 'long-animation-frame' ? 'long-animation-frame' : e.entryType === 'synthetic' ? 'synthetic-measured' : 'long-task';
    const stall: Stall = { at: Math.round(origin + e.startTime), durationMs: Math.round(e.duration), blockingMs: typeof e.blockingDuration === 'number' ? Math.round(e.blockingDuration) : null, kind, attribution: attributionFor(e) };
    stalls = [...stalls, stall].slice(-RING);
    if (stall.durationMs >= STALL_BADGE_MS) { badge = stall; overBadge++; }
    added++;
  }
  if (added) notify();
  return added;
}

/** Start observing (idempotent). Safe to call where PerformanceObserver is missing. */
export function startStallMonitor(): StallSnapshot {
  if (observers.length || typeof PerformanceObserver === 'undefined') return snapshot;
  const types = (PerformanceObserver as unknown as { supportedEntryTypes?: readonly string[] }).supportedEntryTypes ?? [];
  supported = { longTask: types.includes('longtask'), longAnimationFrame: types.includes('long-animation-frame') };
  // Prefer LoAF (it carries script attribution); also take long tasks where LoAF is missing.
  const wanted = supported.longAnimationFrame ? ['long-animation-frame'] : supported.longTask ? ['longtask'] : [];
  for (const type of wanted) {
    try {
      const o = new PerformanceObserver((list) => { ingestStallEntries(list.getEntries() as unknown as EntryLike[]); });
      o.observe({ type, buffered: true });
      observers.push(o);
    } catch { /* unsupported in this browser */ }
  }
  notify();
  return snapshot;
}
export function stopStallMonitor(): void { for (const o of observers) o.disconnect(); observers = []; notify(); }
export function clearStallBadge(): void { badge = null; overBadge = 0; notify(); }
export function resetStallsForTests(): void { stopStallMonitor(); stalls = []; badge = null; overBadge = 0; supported = { longTask: false, longAnimationFrame: false }; snapshot = build(); }
export function getStallSnapshot(): StallSnapshot { return snapshot; }
export function subscribeStalls(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn); }; }

/**
 * Acceptance smoke: block the main thread for `ms` on purpose (default 300 ms), then wait for the browser's own
 * entry. If the browser reports none within 2 s, record the measured block itself, labelled synthetic-measured.
 */
export async function runSyntheticStall(ms = 300): Promise<{ observedBy: Stall['kind']; stall: Stall }> {
  const before = stalls.length;
  const t0 = performance.now();
  while (performance.now() - t0 < ms) { /* deliberate block: this IS the test */ }
  const blocked = performance.now() - t0;
  const until = Date.now() + 2000;
  while (Date.now() < until) {
    await new Promise(r => setTimeout(r, 50));
    const found = stalls.slice(before).find(s => s.durationMs >= ms * 0.8);
    if (found) return { observedBy: found.kind, stall: found };
  }
  ingestStallEntries([{ entryType: 'synthetic', startTime: t0, duration: blocked, name: 'synthetic', scripts: [{ invoker: 'Acceptance smoke', sourceFunctionName: 'runSyntheticStall', duration: blocked }] }]);
  return { observedBy: 'synthetic-measured', stall: stalls[stalls.length - 1] };
}
