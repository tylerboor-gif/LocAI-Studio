// ── perf/longTasks.ts (v6.8.8 Gate 0, plan item 17) — screen freezes while a Hub job runs, counted ──
//
// Ty feels a stutter only while a Hub job runs, worst with TAI in use at the same time. The receipts carried launcher
// connections and waits, nothing about the screen itself. This keeps the browser's own Long Tasks (main-thread work over
// 50 ms, PerformanceObserver "longtask"; Long Animation Frames where "longtask" is missing) as start time and duration,
// so a probe row can say how many there were during a job and how long the longest was. Measurement only: it has its
// own observer (stallMonitor's badge is not touched), changes nothing it measures, and is never judged.

type Observer = { observe(o: { type: string; buffered?: boolean }): void; disconnect(): void };
type ObserverCtor = (new (cb: (list: { getEntries(): unknown[] }) => void) => Observer) & { supportedEntryTypes?: readonly string[] };
interface TaskEntry { startTime?: number; duration?: number }

const tasks: Array<{ at: number; ms: number }> = [];
const TASKS_MAX = 5000;
let observer: Observer | null = null;

/** One entry, from the observer (or a test). Only work over 50 ms is a long task. */
export function noteLongTask(e: TaskEntry, timeOrigin: number): void {
  try {
    const ms = Math.round(Number(e?.duration));
    if (!Number.isFinite(ms) || ms <= 50) return;
    tasks.push({ at: Math.round(timeOrigin + Number(e.startTime ?? 0)), ms });
    if (tasks.length > TASKS_MAX) tasks.splice(0, tasks.length - TASKS_MAX);
  } catch { /* measuring never breaks the page */ }
}

/** Start watching, once. Safe where PerformanceObserver or these entry types are missing (nothing is measured). */
export function watchLongTasks(env: { PerformanceObserver?: unknown; performance?: { timeOrigin?: number } } = typeof window !== 'undefined' ? window as never : {}): void {
  if (observer) return;
  try {
    const Ctor = env.PerformanceObserver as ObserverCtor | undefined, origin = env.performance?.timeOrigin;
    if (typeof Ctor !== 'function' || typeof origin !== 'number') return;
    const types = Ctor.supportedEntryTypes ?? ['longtask'];
    const type = types.includes('longtask') ? 'longtask' : types.includes('long-animation-frame') ? 'long-animation-frame' : null;
    if (!type) return;
    observer = new Ctor(list => { for (const e of list.getEntries()) noteLongTask(e as TaskEntry, origin); });
    observer.observe({ type, buffered: true });
  } catch { observer = null; }
}

/** Long tasks that started in [from, to] (epoch ms): how many, and the longest (ms). Null when nothing was measured. */
export function longTasksBetween(from: number, to: number): { count: number; worstMs: number } | null {
  try {
    if (!observer && !tasks.length) return null;
    let count = 0, worstMs = 0;
    for (const t of tasks) if (t.at >= from && t.at <= to) { count++; if (t.ms > worstMs) worstMs = t.ms; }
    return { count, worstMs };
  } catch { return null; }
}

export function resetLongTasksForTests(): void { tasks.length = 0; try { observer?.disconnect(); } catch { /* gone */ } observer = null; }
