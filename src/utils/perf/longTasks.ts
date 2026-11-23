// ── perf/longTasks.ts (v6.8.8 Gate 0, plan item 17) — screen freezes while a Hub job runs, counted ──
//
// Ty feels a stutter only while a Hub job runs, worst with TAI in use at the same time. The receipts carried launcher
// connections and waits, nothing about the screen itself. This keeps the browser's own Long Tasks (main-thread work over
// 50 ms, PerformanceObserver "longtask"; Long Animation Frames where "longtask" is missing) as start time and duration,
// so a probe row can say how many there were during a job and how long the longest was. Measurement only: it has its
// own observer (stallMonitor's badge is not touched), changes nothing it measures, and is never judged.
//
// v6.8.8 Gate 0b (item 4) — what was running. Ty's hub-tai receipt on 89b2064e: 93 long tasks during one job, the
// longest 4,825 ms, and nothing said what ran. Chrome's Long Animation Frame entries name the scripts that ran in a slow
// frame (PerformanceScriptTiming: sourceURL, sourceFunctionName, invokerType, duration). The same observer keeps those,
// reduced at once to names and numbers: the file's own name (no folder, no query), the function's name, the invoker
// type and the duration. Never `invoker` (it can carry an element's id or a URL), never source text, never arguments.
// For each of the five longest freezes in a window, the frames that overlap it say what ran. Where Chrome gives no
// attribution, the row says exactly what it returned: which entry types it supports, how many frames overlapped, and
// that their script lists were empty.

type Observer = { observe(o: { type: string; buffered?: boolean }): void; disconnect(): void };
type ObserverCtor = (new (cb: (list: { getEntries(): unknown[] }) => void) => Observer) & { supportedEntryTypes?: readonly string[] };
interface TaskEntry { startTime?: number; duration?: number }
interface ScriptEntry { sourceURL?: unknown; sourceFunctionName?: unknown; invokerType?: unknown; duration?: unknown }
interface FrameEntry extends TaskEntry { scripts?: unknown }

/** One script that ran in a slow frame: names and numbers only. */
export interface FreezeScript { file: string; fn: string; invoker: string; ms: number }
/** One of the longest freezes: how long, how many Long Animation Frames overlapped it, and the scripts they named. */
export interface FreezeRow { ms: number; frames: number; scripts: FreezeScript[] }
/** What Chrome gave for the window. `source` is one fixed word:
 *  - LOAF_SCRIPTS: at least one freeze has scripts named;
 *  - LOAF_NO_SCRIPTS: frames overlapped the freezes, and every script list Chrome returned was empty;
 *  - LOAF_NO_FRAMES: Long Animation Frames are observed, and none overlapped the freezes;
 *  - LOAF_UNSUPPORTED: this browser does not offer "long-animation-frame" (entryTypes is what it offers);
 *  - NO_FREEZES: nothing over 50 ms in the window; NOT_MEASURED: no observer ran. */
export type FreezeSource = 'LOAF_SCRIPTS' | 'LOAF_NO_SCRIPTS' | 'LOAF_NO_FRAMES' | 'LOAF_UNSUPPORTED' | 'NO_FREEZES' | 'NOT_MEASURED';
export interface Freezes { source: FreezeSource; entryTypes: string[]; worst: FreezeRow[] }

const tasks: Array<{ at: number; ms: number }> = [];
const frames: Array<{ at: number; ms: number; scripts: FreezeScript[] }> = [];
const TASKS_MAX = 5000, FRAMES_MAX = 2000, WORST = 5, SCRIPTS_PER_FREEZE = 3;
let observer: Observer | null = null;
let entryTypes: string[] = [], loafSupported = false;

const NAME = /[^A-Za-z0-9._$<>-]+/g;
/** The file's own name: no scheme, host, folder, query or fragment. */
export function fileNameOf(url: unknown): string {
  const s = typeof url === 'string' ? url : '';
  if (!s) return '';
  const path = s.split(/[?#]/)[0];
  const base = path.replace(/\/+$/, '').split('/').pop() ?? '';
  return (/^[a-z][a-z0-9+.-]*:$/i.test(base) ? base.slice(0, -1) : base).replace(NAME, '_').slice(0, 80);
}
const fnNameOf = (v: unknown) => (typeof v === 'string' ? v.replace(NAME, '_').slice(0, 80) : '');
const invokerOf = (v: unknown) => (typeof v === 'string' && /^[a-z-]{1,32}$/.test(v) ? v : 'unknown');

/** One entry, from the observer (or a test). Only work over 50 ms is a long task. */
export function noteLongTask(e: TaskEntry, timeOrigin: number): void {
  try {
    const ms = Math.round(Number(e?.duration));
    if (!Number.isFinite(ms) || ms <= 50) return;
    tasks.push({ at: Math.round(timeOrigin + Number(e.startTime ?? 0)), ms });
    if (tasks.length > TASKS_MAX) tasks.splice(0, tasks.length - TASKS_MAX);
  } catch { /* measuring never breaks the page */ }
}

/** One Long Animation Frame, from the observer (or a test): kept as its time, length and named scripts, nothing else. */
export function noteLongFrame(e: FrameEntry, timeOrigin: number): void {
  try {
    const ms = Math.round(Number(e?.duration));
    if (!Number.isFinite(ms) || ms <= 50) return;
    const scripts = (Array.isArray(e.scripts) ? e.scripts as ScriptEntry[] : [])
      .map(s => ({ file: fileNameOf(s?.sourceURL), fn: fnNameOf(s?.sourceFunctionName), invoker: invokerOf(s?.invokerType), ms: Math.max(0, Math.round(Number(s?.duration) || 0)) }))
      .sort((a, b) => b.ms - a.ms).slice(0, SCRIPTS_PER_FREEZE);
    frames.push({ at: Math.round(timeOrigin + Number(e.startTime ?? 0)), ms, scripts });
    if (frames.length > FRAMES_MAX) frames.splice(0, frames.length - FRAMES_MAX);
  } catch { /* measuring never breaks the page */ }
}

/** Start watching, once. Safe where PerformanceObserver or these entry types are missing (nothing is measured). */
export function watchLongTasks(env: { PerformanceObserver?: unknown; performance?: { timeOrigin?: number } } = typeof window !== 'undefined' ? window as never : {}): void {
  if (observer) return;
  try {
    const Ctor = env.PerformanceObserver as ObserverCtor | undefined, origin = env.performance?.timeOrigin;
    if (typeof Ctor !== 'function' || typeof origin !== 'number') return;
    const types = Ctor.supportedEntryTypes ?? ['longtask'];
    entryTypes = types.filter(t => typeof t === 'string').map(t => t.replace(/[^a-z-]/g, '').slice(0, 40)).filter(Boolean).slice(0, 24);
    loafSupported = types.includes('long-animation-frame');
    const type = types.includes('longtask') ? 'longtask' : loafSupported ? 'long-animation-frame' : null;
    if (!type) return;
    /* One observer. It counts Long Tasks as before; where Chrome also offers Long Animation Frames, the same observer
       takes those too (by their entryType) for what was running. Where Long Tasks are missing, the frames are counted. */
    observer = new Ctor(list => {
      for (const e of list.getEntries()) {
        const frame = (e as { entryType?: unknown }).entryType === 'long-animation-frame';
        if (frame) noteLongFrame(e as FrameEntry, origin);
        if (!frame || type === 'long-animation-frame') noteLongTask(e as TaskEntry, origin);
      }
    });
    observer.observe({ type, buffered: true });
    if (type === 'longtask' && loafSupported) observer.observe({ type: 'long-animation-frame', buffered: true });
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

/** The five longest freezes that started in [from, to], each with what the overlapping frames say ran. */
export function freezesBetween(from: number, to: number): Freezes {
  try {
    if (!observer && !tasks.length) return { source: 'NOT_MEASURED', entryTypes: [...entryTypes], worst: [] };
    const longest = tasks.filter(t => t.at >= from && t.at <= to).sort((a, b) => b.ms - a.ms || a.at - b.at).slice(0, WORST);
    if (!longest.length) return { source: 'NO_FREEZES', entryTypes: [...entryTypes], worst: [] };
    const worst: FreezeRow[] = longest.map(t => {
      const over = frames.filter(f => f.at < t.at + t.ms && f.at + f.ms > t.at);
      const scripts = over.flatMap(f => f.scripts).sort((a, b) => b.ms - a.ms).slice(0, SCRIPTS_PER_FREEZE);
      return { ms: t.ms, frames: over.length, scripts };
    });
    const source: FreezeSource = !loafSupported && !frames.length ? 'LOAF_UNSUPPORTED'
      : worst.some(w => w.scripts.length) ? 'LOAF_SCRIPTS' : worst.some(w => w.frames) ? 'LOAF_NO_SCRIPTS' : 'LOAF_NO_FRAMES';
    return { source, entryTypes: [...entryTypes], worst };
  } catch { return { source: 'NOT_MEASURED', entryTypes: [], worst: [] }; }
}

export function resetLongTasksForTests(): void {
  tasks.length = 0; frames.length = 0; entryTypes = []; loafSupported = false;
  try { observer?.disconnect(); } catch { /* gone */ }
  observer = null;
}
