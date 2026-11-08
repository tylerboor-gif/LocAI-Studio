// ── knowing/workPriority.ts (v6.8.6.5 Gate 5) — live conversation beats background work, per shared worker ────────────
//
// A small priority layer around the workers interactive and background work actually share (the in-tab local embedder,
// Apple's on-device model). One queue PER RESOURCE: unrelated providers are never serialized, and the UI is never behind
// an app-wide queue.
//   · Interactive work (an owner-facing answer) is granted before background work (indexing, summarizing).
//   · Fairness: background still gets a turn after FAIRNESS_GRANTS interactive grants in a row, or once it has waited
//     FAIRNESS_MS, so it finishes.
//   · Cancellation: a queued job whose signal aborts leaves the queue at once; a running job receives the signal (the
//     worker stops where it can). A job is never cut off inside its own atomic step; stale results are the caller's to
//     discard (ownership tokens stay where they are).
//   · Measured: queue wait per priority and cancel latency, for the knowing-a responsiveness probe.
export type WorkPriority = 'interactive' | 'background';
export const FAIRNESS_GRANTS = 4;
export const FAIRNESS_MS = 4000;

interface Job { priority: WorkPriority; queuedAt: number; start: () => void; signal?: AbortSignal; onAbort?: () => void }
interface Lane { running: number; concurrency: number; queue: Job[]; interactiveStreak: number; waits: Record<WorkPriority, number[]>; cancels: number[] }
const lanes = new Map<string, Lane>();
const lane = (resource: string): Lane => {
  let l = lanes.get(resource);
  if (!l) { l = { running: 0, concurrency: 1, queue: [], interactiveStreak: 0, waits: { interactive: [], background: [] }, cancels: [] }; lanes.set(resource, l); }
  return l;
};
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const push = (xs: number[], v: number) => { xs.push(v); if (xs.length > 200) xs.shift(); };
const abortError = () => Object.assign(new Error('Cancelled before it started.'), { name: 'AbortError' });

function pick(l: Lane): Job | undefined {
  const firstBg = l.queue.findIndex(j => j.priority === 'background');
  const firstIa = l.queue.findIndex(j => j.priority === 'interactive');
  if (firstIa < 0) return firstBg >= 0 ? l.queue.splice(firstBg, 1)[0] : undefined;
  const bg = firstBg >= 0 ? l.queue[firstBg] : undefined;
  const starving = bg && (l.interactiveStreak >= FAIRNESS_GRANTS || now() - bg.queuedAt >= FAIRNESS_MS);
  return starving ? l.queue.splice(firstBg, 1)[0] : l.queue.splice(firstIa, 1)[0];
}
function pump(resource: string): void {
  const l = lane(resource);
  while (l.running < l.concurrency && l.queue.length) {
    const j = pick(l)!;
    l.interactiveStreak = j.priority === 'interactive' ? l.interactiveStreak + 1 : 0;
    l.running++;
    j.start();
  }
}

/** Run `fn` on `resource` at `priority`. Resolves or rejects with `fn`'s outcome; rejects AbortError if cancelled while queued. */
export function withPriority<T>(resource: string, priority: WorkPriority, fn: (signal?: AbortSignal) => Promise<T>, opts: { signal?: AbortSignal } = {}): Promise<T> {
  const l = lane(resource);
  if (opts.signal?.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const queuedAt = now();
    const job: Job = { priority, queuedAt, signal: opts.signal, start: () => {
      if (job.onAbort) opts.signal?.removeEventListener('abort', job.onAbort);
      push(l.waits[priority], now() - queuedAt);
      let p: Promise<T>;
      try { p = fn(opts.signal); } catch (e) { p = Promise.reject(e); }
      p.then(resolve, reject).finally(() => { l.running--; pump(resource); });
    } };
    job.onAbort = () => {
      const i = l.queue.indexOf(job);
      if (i >= 0) { const t = now(); l.queue.splice(i, 1); push(l.cancels, now() - t); reject(abortError()); }
    };
    opts.signal?.addEventListener('abort', job.onAbort, { once: true });
    l.queue.push(job);
    pump(resource);
  });
}

const pct = (xs: number[], q: number) => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(q * a.length))]); };
export function priorityStats(resource: string) {
  const l = lane(resource);
  return { queued: l.queue.length, running: l.running,
    interactiveWaitP50Ms: pct(l.waits.interactive, 0.5), interactiveWaitP95Ms: pct(l.waits.interactive, 0.95),
    backgroundWaitP50Ms: pct(l.waits.background, 0.5), backgroundWaitP95Ms: pct(l.waits.background, 0.95),
    cancelP95Ms: pct(l.cancels, 0.95) };
}
export function resetPriorityForTests(): void { lanes.clear(); }

/** Resources with a shared worker. */
export const RESOURCES = Object.freeze({ browserEmbedder: 'browser-embedder', appleModel: 'apple-model' });
