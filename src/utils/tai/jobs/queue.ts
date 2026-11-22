// ── jobs/queue.ts (v6.8.7.4 D4) — the job, and the one queue that runs them ──
//
// Anything slower than TAI's first sound is a named job: a kind, a plain title, a state, a progress line, a result,
// where it came from (Ty in a conversation, the heartbeat, an automation), times, and whether it is heavy.
//
// The rules, held strictly (Owner Checkpoint A: two heavy things at once is very costly on Ty's Mac):
//   1. One heavy job at a time (Qwen, vision, Apple's private cloud). Light jobs run alongside.
//   2. A conversation turn comes first. While a turn is in progress no heavy job starts, and a heavy job that is not
//      part of that turn is stopped at once and put back in the queue (it starts again from the beginning afterwards).
//      Work the turn itself is waiting on (`inTurn`: its look, its lookup) is the turn: it takes the heavy slot.
//   3. Jobs Ty asked for outrank an automation's, which outrank the heartbeat's.
//   4. "Never mind" cancels the current job. Stop cancels every job (house rule 3). Nothing restarts by itself after
//      either, and nothing re-runs silently after a launcher restart: an unfinished job Ty asked for is offered again.
//   5. v6.8.7.4 (C1, the close): a conversation turn never ends a job. Only "never mind" and Stop do. When the turn a
//      job belongs to ends without either (a newer sentence, Ty talking over the reply, the conversation ending), the
//      job leaves that turn: it is held while a turn is in progress (rule 2), resumes afterwards, and its result is
//      delivered like any job Ty asked for (said when the conversation is quiet, else a card). The turn that was waiting
//      on it stops waiting (`JobReleased`).
//   6. v6.8.7.4 (J1, the last corrective): TAI's own heavy work never holds a job Ty asked for. Rule 3 only ordered the
//      queue, so TAI's own note pass, once running, kept the one heavy slot while it waited up to five minutes for the Mac
//      to be idle (never, while a conversation is open), and "Rewrite now" sat in "Waiting" behind it. Now it is stopped
//      and put back, and starts again afterwards. A queued job always says why it waits (`waitReason`, and its progress
//      line on the board): a turn, another heavy job (named), a quiet moment after Ty spoke, or the Mac being idle.
//
// Wrap, don't rewrite: a job is a function the queue calls with a signal and a way to say its progress. What the
// function does inside is unchanged. This module has no model, no network and no UI; persistence, the clock and the
// timers are injected (the launcher's Activity store keeps the rows: jobs/client.ts).

export type JobState = 'queued' | 'running' | 'waiting-on-you' | 'done' | 'failed' | 'cancelled';
export type JobOrigin = 'conversation' | 'heartbeat' | 'automation';
export interface Job {
  id: string; kind: string; title: string; state: JobState; progress: string; result: string | null; origin: JobOrigin; heavy: boolean;
  createdAt: number; startedAt: number | null; endedAt: number | null; sessionId: string | null; turnId: string | null;
  activityIds: string[]; error: string | null;
  /** how the result reached Ty: said in the conversation, or left as a card on the board */
  delivered: 'spoken' | 'board' | null; seen: boolean;
  /** LocAI restarted before it finished: offered again on the board, never re-run silently */
  offeredAgain: boolean;
  /** made from a private source: its result is never spoken into another conversation or sent anywhere */
  restricted: boolean;
  /** Ty's words that started it (for "Run it again"); stays on this Mac */
  input?: string;
  /** part of the turn that asked (the turn itself says the result); false for a job that outlives its turn */
  inTurn?: boolean;
  /** why it was cancelled: `never-mind`, `owner-stop` (C1, the close: a turn ending no longer cancels a job) */
  why?: string;
  /** C1 (the close): how many turns held it: it was stopped and put back for a turn, or a turn kept it from starting */
  held?: number;
  /** C1 (the close): it outlived the turn that started it (that turn ended first); its result is delivered */
  released?: boolean;
  /** C1: its result means something only to the turn that asked (a look): released, it is a card, never said */
  turnOnly?: boolean;
  /** J1: why a queued job is waiting (a fixed code; its progress line says it in words). Absent once it runs. */
  waitReason?: JobWaitReason;
  /** v6.8.8 Gate T (item 7): Ty started it from a settings button ("Rewrite now"). It is shown where it was started and
   *  is never spoken: not by the speak-up path, not into a conversation. It still takes Ty's place in the queue. */
  fromSettings?: boolean;
  /** v6.8.7.5 Gate 8: this row is the TAI view of a Hub job TAI started (the Hub's id). Its work runs in the Hub; the
   *  queue never starts, pauses or re-runs it, and it is not written to the jobs store (the Hub keeps the job). */
  hub?: { jobId: string };
}
/** v6.8.7.5 Gate 8: what a mirrored row shows. Everything comes from the other record; the queue only displays it. */
export interface MirrorRow { id: string; kind: string; title: string; state: JobState; progress: string; result?: string | null; error?: string | null; createdAt: number; sessionId?: string | null; hub: { jobId: string } }
/** J1: why a queued job waits. `turn`: Ty or TAI is talking. `heavy-job`: another heavy job has the one heavy slot.
 *  `quiet`: a moment after Ty last spoke. `idle`: TAI's own work waits for the Mac to be idle (and the governor). */
export type JobWaitReason = 'turn' | 'heavy-job' | 'quiet' | 'idle';
export const JOB_WAIT_REASONS: readonly JobWaitReason[] = ['turn', 'heavy-job', 'quiet', 'idle'];
export const WAIT_LINE = { turn: 'Waiting while you talk.', quiet: 'Waiting for a quiet moment after you spoke.', idle: 'Waiting until the Mac is idle.',
  heavyJob: (title: string) => `Waiting for “${title}” to finish.` } as const;
export interface JobSpec {
  kind: string; title: string; origin: JobOrigin; heavy: boolean;
  sessionId?: string | null; turnId?: string | null; input?: string; restricted?: boolean;
  /** the conversation turn is waiting on this work: it is the turn, so it takes the heavy slot now */
  inTurn?: boolean;
  /** C1: its result means something only to that turn (Job.turnOnly) */
  turnOnly?: boolean;
  /** v6.8.8 Gate T (item 7): started from a settings button (Job.fromSettings) */
  fromSettings?: boolean;
  /** the turn's own signal (Stop, a newer turn). C1 (the close): aborting it releases the job from the turn (it goes on,
   *  and is delivered); only "never mind" and Stop (`cancel`, `stopAll`) cancel it. The work itself must use only the
   *  job's own signal (`JobControl.signal`). */
  signal?: AbortSignal;
}
export interface JobControl { signal: AbortSignal; job: Readonly<Job>; progress(line: string): void; activity(entryId: string): void }
export type JobRun<T> = (ctl: JobControl) => Promise<T>;
export interface JobHandle<T> { job: Readonly<Job>; done: Promise<T> }

/** The job was cancelled ("never mind", Stop, its turn ended) or stopped to let a turn go first. */
export class JobCancelled extends Error { constructor(readonly why: string) { super(`Job cancelled: ${why}`); this.name = 'AbortError'; } }
/** C1 (the close): the turn that was waiting on this job ended first. The job goes on and is delivered; only the wait ends. */
export class JobReleased extends Error { constructor(readonly jobId: string) { super('The turn ended; the job goes on.'); this.name = 'AbortError'; } }
/** A heavy job Ty asked for is running, so the turn's own heavy work cannot start (rule 1). `title` is that job's. */
export class JobBusy extends Error { constructor(readonly title: string, readonly jobId: string) { super(`Still working on ${title}.`); this.name = 'JobBusy'; } }

export const PAUSED_FOR_TURN = 'paused-for-turn';
/** J1: TAI's own heavy work was stopped and put back because a job Ty asked for is waiting. */
export const PUT_BACK_FOR_OWNER = 'put-back-for-your-job';
/** After a turn ends, idle heavy work waits this long before it starts (Ty may be about to speak again). */
export const IDLE_AFTER_TURN_MS = 1500;
/** A job put back for a turn this many times stays queued until the conversation has been quiet for longer. */
export const MAX_PAUSES = 3;
export const LONG_QUIET_MS = 15_000;
/** "Never mind" also names a job that ended this recently because the turn it belonged to was replaced by that very sentence. */
export const NEVER_MIND_WINDOW_MS = 5000;
const KEEP_FINISHED = 60;
const RANK: Record<JobOrigin, number> = { conversation: 0, automation: 1, heartbeat: 2 };

export interface JobQueueDeps {
  now?: () => number;
  set?: (fn: () => void, ms: number) => unknown; clear?: (id: unknown) => void;
  /** keep the job's row (the launcher's store). Never awaited; a failure never fails a job. */
  persist?: (job: Job) => unknown;
  newId?: () => string;
  /** v6.8.7.4 Gate 5 (the memory governor): may TAI's own heavy work (the heartbeat's) start now? Asked only for that
   *  work: a turn, its own work and anything Ty asked for or set up are never held. Absent: always. */
  mayStartIdle?: (job: Job) => boolean;
}
/** How soon held idle work is looked at again. */
export const IDLE_HELD_RECHECK_MS = 15_000;
interface Entry<T = unknown> { job: Job; spec: JobSpec; run: JobRun<T>; ac: AbortController | null; resolve: (v: T) => void; reject: (e: unknown) => void; result?: (v: T) => string | null; pauses: number; unlink?: () => void; settled: boolean;
  /** C1: the turn that waited on it ended; its waiter has been told (JobReleased) */
  releasedWaiter?: boolean;
  /** C1: the turn (by its number) that last held it, so one turn counts once */
  heldBy?: number }

export interface JobQueue {
  /** Queue a job (or start it now when the rules allow). `result`: the plain text kept as the job's result. */
  submit<T>(spec: JobSpec, run: JobRun<T>, opts?: { result?: (v: T) => string | null }): JobHandle<T>;
  /** A conversation turn began / ended (reply start to the end of its speech). Tokens are counted: several may overlap. */
  turnBegan(token: string): void; turnEnded(token: string): void; readonly turnActive: boolean;
  cancel(id: string, why?: string): boolean;
  /** "Never mind": the running conversation job of this conversation, else its newest queued one. */
  cancelCurrent(sessionId?: string | null): Job | null;
  /** Stop: every queued and running job ends as cancelled. */
  stopAll(why?: string): number;
  jobs(): Job[]; get(id: string): Job | null;
  /** The heavy job Ty asked for that is in progress (running, or put back while he talks) and not part of a turn, if any
   *  (a job released from its turn counts). */
  running(o?: { sessionId?: string | null }): Job | null;
  /** Update a finished or waiting job on the board (seen, delivered, dismissed). */
  mark(id: string, patch: Partial<Pick<Job, 'seen' | 'delivered' | 'state' | 'progress' | 'offeredAgain'>>): Job | null;
  /** Put rows read from the store on the board (after a restart). They are never started from here. */
  adopt(rows: readonly Job[]): void;
  /** v6.8.7.5 Gate 8: show (or update) a job whose work runs elsewhere: a Hub job TAI started. Never started from here.
   *  `standDown` is called by Stop (`stopAll`): TAI stops acting on that job by itself; the other record decides the rest. */
  mirror(row: MirrorRow, standDown?: () => void): Job;
  /** Take a mirrored row off the board (its job no longer exists). */
  unmirror(id: string): void;
  subscribe(fn: () => void): () => void; readonly version: number;
}

export function createJobQueue(deps: JobQueueDeps = {}): JobQueue {
  const now = deps.now ?? (() => Date.now());
  const set = deps.set ?? ((fn, ms) => setTimeout(fn, ms)), clear = deps.clear ?? (id => clearTimeout(id as ReturnType<typeof setTimeout>));
  let seq = 0;
  const newId = deps.newId ?? (() => `job-${now().toString(36)}-${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`);
  const entries = new Map<string, Entry>();          // queued and running
  const board = new Map<string, Job>();              // every job known, newest last
  const turns = new Set<string>();
  const listeners = new Set<() => void>();
  const mirrors = new Map<string, (() => void) | undefined>();   // Gate 8: rows whose work runs elsewhere
  let version = 0, lastTurnEnd = -Infinity, wake: unknown = null, turnSeq = 0;
  /** C1: a turn holds this job (once per turn). Returns whether it was newly held. */
  const holdMark = (e: Entry) => { if (e.heldBy === turnSeq) return false; e.heldBy = turnSeq; e.job.held = (e.job.held ?? 0) + 1; return true; };
  /** J1: a queued job says why it waits (written only when the reason or its line changes). */
  const waiting = (e: Entry, why: JobWaitReason, line: string) => { if (e.job.waitReason === why && e.job.progress === line) return; e.job.waitReason = why; e.job.progress = line; changed(e.job); };

  const changed = (job: Job) => {
    board.set(job.id, job);
    if (board.size > KEEP_FINISHED + entries.size) for (const [id, j] of board) { if (board.size <= KEEP_FINISHED + entries.size) break; if (!entries.has(id) && j.state !== 'waiting-on-you') board.delete(id); }
    version++;
    if (!mirrors.has(job.id)) { try { void deps.persist?.({ ...job, activityIds: [...job.activityIds] }); } catch { /* a row that could not be kept never fails a job */ } }   // a mirrored row is a view: the Hub keeps the job
    for (const fn of [...listeners]) { try { fn(); } catch { /* a reader never breaks a job */ } }
  };
  const heavyRunning = () => [...entries.values()].filter(e => e.job.state === 'running' && e.job.heavy);
  /** A heavy job Ty asked for that outlives its turn and is not finished: running, or put back while he talks. */
  const ownerInProgress = (sessionId?: string | null) => [...entries.values()].filter(e => e.job.heavy && e.job.origin === 'conversation' && !e.spec.inTurn
    && (sessionId == null || e.job.sessionId == null || e.job.sessionId === sessionId)).sort((a, b) => Number(b.job.state === 'running') - Number(a.job.state === 'running') || a.job.createdAt - b.job.createdAt);

  function finish<T>(e: Entry<T>, state: 'done' | 'failed' | 'cancelled', o: { value?: T; error?: unknown; why?: string } = {}) {
    if (e.settled) return;
    e.settled = true; entries.delete(e.job.id); e.unlink?.();
    e.job.state = state; e.job.endedAt = now();
    if (e.spec.inTurn) { e.job.delivered = state === 'cancelled' ? null : 'spoken'; e.job.seen = true; }   // the turn says its own result
    if (state === 'done') { try { e.job.result = e.result ? e.result(o.value as T) : null; } catch { e.job.result = null; } e.job.progress = ''; }
    else if (state === 'failed') { e.job.error = String((o.error as Error)?.message ?? o.error ?? 'failed').slice(0, 300); e.job.progress = ''; }
    else { e.job.why = o.why ?? 'cancelled'; e.job.progress = o.why === 'owner-stop' ? 'Stopped.' : o.why === 'never-mind' ? 'Cancelled.' : ''; }
    changed(e.job);
    // C1: a released job's waiter was already told (JobReleased); these calls are then no-ops and the result stays on the job.
    if (state === 'done') e.resolve(o.value as T); else e.reject(state === 'cancelled' ? new JobCancelled(o.why ?? 'cancelled') : o.error);
    pump();
  }
  function start<T>(e: Entry<T>) {
    const ac = e.ac = new AbortController();
    e.job.state = 'running'; e.job.startedAt = now();
    if (e.job.waitReason) { delete e.job.waitReason; e.job.progress = ''; } else e.job.progress ||= '';   // J1: why it waited is over
    changed(e.job);
    const ctl: JobControl = { signal: ac.signal, job: e.job,
      progress: line => { if (e.ac === ac && !e.settled) { e.job.progress = String(line).slice(0, 200); changed(e.job); } },
      activity: id => { if (!e.job.activityIds.includes(id) && e.job.activityIds.length < 20) { e.job.activityIds.push(id); changed(e.job); } } };
    let p: Promise<T>;
    try { p = e.run(ctl); } catch (err) { p = Promise.reject(err); }
    p.then(v => { if (e.ac === ac) finish(e, 'done', { value: v }); }, err => {
      if (e.ac !== ac || e.settled) return;                         // this run was stopped for a turn and put back
      if (ac.signal.aborted) finish(e, 'cancelled', { why: String(ac.signal.reason ?? 'cancelled') });
      else finish(e, 'failed', { error: err });
    });
  }
  /** C1 (the close): the job's turn ended without "never mind" or Stop. The job leaves the turn and goes on: held while a
   *  turn is in progress (rule 2: stopped and put back), resumed afterwards, delivered when done. */
  function release(e: Entry) {
    if (e.settled || e.releasedWaiter) return;
    e.releasedWaiter = true; e.unlink?.(); e.unlink = undefined;
    e.spec = { ...e.spec, inTurn: false, signal: undefined };
    delete e.job.inTurn; e.job.released = true; e.job.delivered = null; e.job.seen = false;
    try { e.reject(new JobReleased(e.job.id)); } catch { /* the waiter is gone */ }
    // Rule 2: a turn is in progress. A turn-only job (a look) is not started again for a question Ty has replaced: it
    // finishes where it is (a picture takes about a second and a half) and goes to the board.
    if (e.job.state === 'running' && e.job.heavy && turns.size && !e.job.turnOnly) pause(e);
    else changed(e.job);
    pump();
  }
  /** Stop a running job that is not part of the turn and put it back in the queue. */
  function pause(e: Entry) {
    const ac = e.ac; e.ac = null; e.pauses++;
    e.job.state = 'queued'; e.job.startedAt = null; e.job.progress = WAIT_LINE.turn; e.job.waitReason = 'turn'; holdMark(e);
    changed(e.job);
    try { ac?.abort(PAUSED_FOR_TURN); } catch { /* the run tidies itself */ }
  }
  /** J1: stop TAI's own running heavy job and put it back, because a job Ty asked for is waiting for the slot. */
  function putBackFor(e: Entry, owner: Entry) {
    const ac = e.ac; e.ac = null;
    e.job.state = 'queued'; e.job.startedAt = null; e.job.progress = WAIT_LINE.heavyJob(owner.job.title); e.job.waitReason = 'heavy-job';
    changed(e.job);
    try { ac?.abort(PUT_BACK_FOR_OWNER); } catch { /* the run tidies itself */ }
  }
  function pump() {
    if (wake != null) { clear(wake); wake = null; }
    // Light jobs start at once.
    for (const e of entries.values()) if (e.job.state === 'queued' && !e.job.heavy) start(e);
    // The turn's own work never waits on itself: a lookup that asks for a look, or goes up to the private cloud, is one
    // turn doing one thing after another (the outer step is waiting on the inner one), so each starts when it is asked for.
    for (const e of [...entries.values()]) if (e.job.state === 'queued' && e.job.heavy && e.spec.inTurn) start(e);
    const queued = [...entries.values()].filter(e => e.job.state === 'queued' && e.job.heavy)
      .sort((a, b) => Number(!!b.spec.inTurn) - Number(!!a.spec.inTurn) || RANK[a.job.origin] - RANK[b.job.origin] || a.job.createdAt - b.job.createdAt);
    if (!queued.length) return;
    // Rule 6 (J1): TAI's own heavy work never holds a job Ty asked for.
    const owner = queued.find(q => !q.spec.inTurn && q.job.origin === 'conversation');
    if (owner) for (const r of heavyRunning()) if (!r.spec.inTurn && r.job.origin === 'heartbeat') putBackFor(r, owner);
    const busy = heavyRunning()[0];
    if (busy) { for (const q of queued) if (turns.size) waiting(q, 'turn', WAIT_LINE.turn); else waiting(q, 'heavy-job', WAIT_LINE.heavyJob(busy.job.title)); return; }
    for (const e of queued) {
      if (e.spec.inTurn) { start(e); return; }                      // the turn's own work
      if (turns.size) {                                             // rule 2: a turn is in progress
        for (const q of queued) if (!q.spec.inTurn) { holdMark(q); waiting(q, 'turn', WAIT_LINE.turn); }
        return;
      }
      const quiet = now() - lastTurnEnd, need = e.pauses >= MAX_PAUSES ? LONG_QUIET_MS : IDLE_AFTER_TURN_MS;
      if (quiet < need) { for (const q of queued) waiting(q, 'quiet', WAIT_LINE.quiet); wake = set(() => { wake = null; pump(); }, need - quiet); return; }
      if (e.job.origin === 'heartbeat' && deps.mayStartIdle && !deps.mayStartIdle(e.job)) { for (const q of queued) waiting(q, 'idle', WAIT_LINE.idle); wake = set(() => { wake = null; pump(); }, IDLE_HELD_RECHECK_MS); return; }
      start(e);
      for (const q of queued) if (q !== e) waiting(q, 'heavy-job', WAIT_LINE.heavyJob(e.job.title));
      return;
    }
  }

  const queue: JobQueue = {
    submit<T>(spec: JobSpec, run: JobRun<T>, opts: { result?: (v: T) => string | null } = {}): JobHandle<T> {
      const job: Job = { id: newId(), kind: spec.kind, title: spec.title.slice(0, 200), state: 'queued', progress: '', result: null, origin: spec.origin, heavy: spec.heavy,
        createdAt: now(), startedAt: null, endedAt: null, sessionId: spec.sessionId ?? null, turnId: spec.turnId ?? null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: false,
        restricted: spec.restricted === true, ...(spec.input ? { input: spec.input.slice(0, 400) } : {}), ...(spec.inTurn ? { inTurn: true } : {}), ...(spec.turnOnly ? { turnOnly: true } : {}), ...(spec.fromSettings ? { fromSettings: true } : {}) };
      let resolve!: (v: T) => void, reject!: (e: unknown) => void;
      const done = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
      done.catch(() => undefined);   // a job nobody awaits never becomes an unhandled rejection
      const e: Entry<T> = { job, spec, run, ac: null, resolve, reject, result: opts.result, pauses: 0, settled: false };
      // Rule 1, for the turn's own heavy work: a heavy job Ty asked for is already running. The turn is told so.
      if (spec.heavy && spec.inTurn) {
        const busy = ownerInProgress()[0];
        if (busy) { job.state = 'cancelled'; job.endedAt = now(); job.progress = ''; job.error = `Still working on ${busy.job.title}.`; changed(job); reject(new JobBusy(busy.job.title, busy.job.id)); return { job, done }; }
      }
      entries.set(job.id, e as Entry);
      changed(job);
      if (spec.signal) {
        // C1 (the close): the turn ending releases the job; it never cancels it. A turn already over before the job was
        // asked for (an aborted signal) asks for nothing: the job is not started.
        const onAbort = () => release(e as Entry);
        if (spec.signal.aborted) { queue.cancel(job.id, 'turn-ended'); return { job, done }; }
        spec.signal.addEventListener('abort', onAbort, { once: true });
        e.unlink = () => spec.signal!.removeEventListener('abort', onAbort);
      }
      // Rule 2: the turn's heavy work takes the slot from anything that is not part of a turn.
      if (spec.heavy && spec.inTurn) for (const r of heavyRunning()) if (!r.spec.inTurn) pause(r);
      pump();
      return { job, done };
    },
    turnBegan(token) {
      if (!turns.size) turnSeq++;                                     // a new spell of talking (overlapping turns are one)
      turns.add(token);
      for (const r of heavyRunning()) if (!r.spec.inTurn && !r.job.turnOnly) pause(r);   // rule 2 (a released look finishes)
      for (const q of entries.values()) if (q.job.state === 'queued' && q.job.heavy && !q.spec.inTurn) { holdMark(q); waiting(q, 'turn', WAIT_LINE.turn); }
    },
    turnEnded(token) { if (turns.delete(token)) { lastTurnEnd = now(); if (!turns.size) pump(); } },
    get turnActive() { return turns.size > 0; },
    cancel(id, why = 'cancelled') {
      const e = entries.get(id);
      if (!e) return false;
      const ac = e.ac; e.ac = null;
      finish(e, 'cancelled', { why });
      try { ac?.abort(why); } catch { /* the run tidies itself */ }
      return true;
    },
    cancelCurrent(sessionId) {
      const mine = [...entries.values()].filter(e => e.job.origin === 'conversation' && (sessionId == null || e.job.sessionId == null || e.job.sessionId === sessionId));
      const pick = mine.find(e => e.job.state === 'running') ?? mine.sort((a, b) => b.job.createdAt - a.job.createdAt)[0];
      if (pick) { queue.cancel(pick.job.id, 'never-mind'); return pick.job; }
      // "Never mind" is itself a new turn, and a new turn has already stopped the reply it replaced, with that reply's
      // own job. That job is the one Ty means: it is marked as cancelled by him.
      const just = [...board.values()].filter(j => j.origin === 'conversation' && j.state === 'cancelled' && j.why === 'turn-ended' && j.endedAt != null && now() - j.endedAt <= NEVER_MIND_WINDOW_MS
        && (sessionId == null || j.sessionId == null || j.sessionId === sessionId)).sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0))[0];
      if (!just) return null;
      just.why = 'never-mind'; just.progress = 'Cancelled.'; changed(just);
      return { ...just };
    },
    stopAll(why = 'owner-stop') {
      const ids = [...entries.keys()]; for (const id of ids) queue.cancel(id, why);
      // Gate 8: Stop also ends what TAI does by itself on a mirrored job (pressing Go, answering for you). Nothing resumes it.
      for (const [id, standDown] of mirrors) { const j = board.get(id); if (j && (j.state === 'running' || j.state === 'waiting-on-you' || j.state === 'queued')) { try { standDown?.(); } catch { /* the other record reports its own failures */ } } }
      return ids.length;
    },
    jobs: () => [...board.values()].map(j => ({ ...j, activityIds: [...j.activityIds] })),
    get: id => { const j = board.get(id); return j ? { ...j, activityIds: [...j.activityIds] } : null; },
    running(o = {}) {
      const e = ownerInProgress(o.sessionId)[0];
      return e ? { ...e.job } : null;
    },
    mark(id, patch) {
      const j = board.get(id);
      if (!j || (entries.has(id) || mirrors.has(id)) && patch.state) return null;       // a live job's state is the queue's; a mirrored row's is the Hub's
      Object.assign(j, patch);
      if (patch.state && ['done', 'failed', 'cancelled'].includes(patch.state)) j.endedAt ??= now();
      changed(j);
      return { ...j };
    },
    adopt(rows) { for (const r of rows) if (!board.has(r.id)) { board.set(r.id, { ...r, activityIds: [...(r.activityIds ?? [])] }); } version++; for (const fn of [...listeners]) { try { fn(); } catch { /* a reader never breaks a job */ } } },
    mirror(row, standDown) {
      mirrors.set(row.id, standDown);
      const prev = board.get(row.id), ended = row.state === 'done' || row.state === 'failed' || row.state === 'cancelled';
      const next: Job = { ...(prev ?? { activityIds: [], startedAt: row.createdAt, endedAt: null, turnId: null, delivered: 'board' as const, seen: false, offeredAgain: false, restricted: false }),
        id: row.id, kind: row.kind, title: row.title.slice(0, 200), state: row.state, progress: row.progress.slice(0, 200), result: row.result ?? null, error: row.error ?? null,
        origin: 'conversation', heavy: false, createdAt: row.createdAt, sessionId: row.sessionId ?? prev?.sessionId ?? null, hub: { jobId: row.hub.jobId } } as Job;
      next.endedAt = ended ? (prev?.endedAt ?? now()) : null;
      // A new thing to look at (it now waits on Ty, or it ended) is unseen again; anything else keeps what he has seen.
      if (prev && prev.state !== next.state && (next.state === 'waiting-on-you' || ended)) next.seen = false;
      /* v6.8.8 Gate 0 (issue 71) — a mirrored Hub row is 'done' only when Ty accepted the result in the Hub (TAI never
         accepts: controls/taiHub.ts). The line above made that acceptance a new unseen thing, so Mini TAI's badge counted
         "1 finished job to look at" for work he had just accepted himself. His own acceptance is seen. */
      if (next.state === 'done') next.seen = true;
      const same = prev && prev.state === next.state && prev.progress === next.progress && prev.title === next.title && prev.result === next.result && prev.error === next.error;
      if (!same) changed(next);
      return { ...next, activityIds: [...next.activityIds] };
    },
    unmirror(id) { if (!mirrors.delete(id)) return; if (board.delete(id)) { version++; for (const fn of [...listeners]) { try { fn(); } catch { /* a reader never breaks a job */ } } } },
    subscribe(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    get version() { return version; },
  };
  return queue;
}
