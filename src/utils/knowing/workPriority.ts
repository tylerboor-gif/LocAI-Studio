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
//   · v6.8.6.6 Gate 1e — background work YIELDS MID-RUN. When interactive work is queued on the lane, or the owner speaks
//     or types (`noteOwnerActivity`), every RUNNING background job on that lane receives a preempt signal. It stops at its
//     next safe point (its own atomic step is never cut: the job decides where that is) and rejects; the layer then puts it
//     back at the head of the background queue with its original wait time, so it resumes after the interaction (fairness
//     still applies) and a job that already finished is never re-run. A job preempted MAX_PREEMPTIONS times is not
//     preempted again, so it always finishes. The time from the preempt signal to the job letting go of the worker is
//     measured (`yieldP50Ms`/`yieldP95Ms`): a bounded, measured yield, never "instant".
export type WorkPriority = 'interactive' | 'background';
export const FAIRNESS_GRANTS = 4;
export const FAIRNESS_MS = 4000;
export const MAX_PREEMPTIONS = 5;
/** The reason a preempted background job's signal carries. */
export const PREEMPTED = 'preempted-by-owner';
export const isPreempted = (signal?: AbortSignal | null) => !!signal?.aborted && signal.reason === PREEMPTED;

interface Job { priority: WorkPriority; queuedAt: number; start: () => void; signal?: AbortSignal; onAbort?: () => void; preempt?: AbortController; preempts: number; preemptAt?: number }
interface Lane { running: number; concurrency: number; queue: Job[]; active: Set<Job>; interactiveStreak: number; waits: Record<WorkPriority, number[]>; cancels: number[]; yields: number[]; preemptions: number }
const lanes = new Map<string, Lane>();
const lane = (resource: string): Lane => {
  let l = lanes.get(resource);
  if (!l) { l = { running: 0, concurrency: 1, queue: [], active: new Set(), interactiveStreak: 0, waits: { interactive: [], background: [] }, cancels: [], yields: [], preemptions: 0 }; lanes.set(resource, l); }
  return l;
};
/** Ask every running background job on this lane to yield at its next safe point. */
function preemptBackground(l: Lane): number {
  let n = 0;
  for (const j of l.active) if (j.priority === 'background' && j.preempt && !j.preempt.signal.aborted && j.preempts < MAX_PREEMPTIONS) { j.preemptAt = now(); j.preempt.abort(PREEMPTED); n++; }
  l.preemptions += n;
  return n;
}
/** How long after the owner's last word or keystroke background work keeps yielding. */
export const OWNER_QUIET_MS = 1500;
let lastOwnerActivity = -Infinity;
const gateYields: number[] = [];
/** The owner spoke or typed: background work on every shared worker yields now (resumes after, fairly). */
export function noteOwnerActivity(): number { lastOwnerActivity = now(); let n = 0; for (const l of lanes.values()) n += preemptBackground(l); return n; }
/** Is the owner interacting now (recent words or keystrokes, or interactive work queued or running on any worker)? */
export function ownerActive(): boolean {
  if (now() - lastOwnerActivity < OWNER_QUIET_MS) return true;
  for (const l of lanes.values()) { if (l.queue.some(j => j.priority === 'interactive')) return true; for (const j of l.active) if (j.priority === 'interactive') return true; }
  return false;
}
/**
 * A background loop's safe point (between two files of a Shelf index, between two batches): while the owner is interacting
 * it waits here, then carries on where it was (nothing done is redone). Returns how long it waited. The time from the
 * owner's activity to this safe point is recorded as the loop's yield latency.
 */
export async function yieldToOwner(signal?: AbortSignal, maxWaitMs = 60_000): Promise<number> {
  const t0 = now();
  if (!ownerActive()) { await new Promise(r => setTimeout(r, 0)); return 0; }
  if (Number.isFinite(lastOwnerActivity)) push(gateYields, t0 - lastOwnerActivity);
  while (ownerActive() && !signal?.aborted && now() - t0 < maxWaitMs) await new Promise(r => setTimeout(r, 100));
  return now() - t0;
}
/** Background loops' yield latency (owner activity → the loop's next safe point), for the ready-a probe. */
export const ownerYieldStats = () => ({ yieldP50Ms: pct(gateYields, 0.5), yieldP95Ms: pct(gateYields, 0.95), samples: gateYields.length });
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
/** Run `fn` on `resource` at `priority`. Resolves or rejects with `fn`'s outcome; rejects AbortError if cancelled while queued.
 *  A background `fn` must pass the signal it is given to its worker: that signal also carries a preemption (see above). */
export function withPriority<T>(resource: string, priority: WorkPriority, fn: (signal?: AbortSignal) => Promise<T>, opts: { signal?: AbortSignal } = {}): Promise<T> {
  const l = lane(resource);
  if (opts.signal?.aborted) return Promise.reject(abortError());
  return new Promise<T>((resolve, reject) => {
    const queuedAt = now();
    const job: Job = { priority, queuedAt, signal: opts.signal, preempts: 0, start: () => {
      if (job.onAbort) opts.signal?.removeEventListener('abort', job.onAbort);
      push(l.waits[priority], now() - queuedAt);
      let signal = opts.signal;
      if (priority === 'background') {
        job.preempt = new AbortController();
        signal = opts.signal ? AbortSignal.any([opts.signal, job.preempt.signal]) : job.preempt.signal;
      }
      l.active.add(job);
      let p: Promise<T>;
      try { p = fn(signal); } catch (e) { p = Promise.reject(e); }
      p.then(resolve, e => {
        // Preempted (not cancelled by its owner): back to the head of the background queue, original wait kept.
        if (job.preempt?.signal.aborted && !opts.signal?.aborted) {
          if (job.preemptAt !== undefined) push(l.yields, now() - job.preemptAt);
          job.preempts++; job.preemptAt = undefined;
          if (job.onAbort) opts.signal?.addEventListener('abort', job.onAbort, { once: true });
          l.queue.unshift(job);
          return;
        }
        reject(e);
      }).finally(() => { l.active.delete(job); l.running--; pump(resource); });
    } };
    job.onAbort = () => {
      const i = l.queue.indexOf(job);
      if (i >= 0) { const t = now(); l.queue.splice(i, 1); push(l.cancels, now() - t); reject(abortError()); }
    };
    opts.signal?.addEventListener('abort', job.onAbort, { once: true });
    l.queue.push(job);
    if (priority === 'interactive') preemptBackground(l);
    pump(resource);
  });
}

const pct = (xs: number[], q: number) => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y); return Math.round(a[Math.min(a.length - 1, Math.floor(q * a.length))]); };
export function priorityStats(resource: string) {
  const l = lane(resource);
  return { queued: l.queue.length, running: l.running,
    interactiveWaitP50Ms: pct(l.waits.interactive, 0.5), interactiveWaitP95Ms: pct(l.waits.interactive, 0.95),
    backgroundWaitP50Ms: pct(l.waits.background, 0.5), backgroundWaitP95Ms: pct(l.waits.background, 0.95),
    cancelP95Ms: pct(l.cancels, 0.95), yieldP50Ms: pct(l.yields, 0.5), yieldP95Ms: pct(l.yields, 0.95), preemptions: l.preemptions };
}
export function resetPriorityForTests(): void { lanes.clear(); lastOwnerActivity = -Infinity; gateYields.length = 0; }

/** Resources with a shared worker. */
export const RESOURCES = Object.freeze({ browserEmbedder: 'browser-embedder', appleModel: 'apple-model' });
