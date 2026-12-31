// ── jobs/conversation.ts (v6.8.7.4 D4) — jobs in a conversation ──
//
// What a conversation turn owes the queue (queue.ts), as LocAI's own rules; no model decides any of it:
//   · A turn comes first: the queue is told when a turn begins and ends, so idle heavy work waits and a heavy job that is
//     not part of the turn is put back.
//   · "Never mind" cancels the current job (the running one Ty asked for, else his newest queued one). With no job it is
//     an ordinary remark and goes to the model as before.
//   · A question that depends on a running job is told it is still running. Any other turn goes on; while a heavy job Ty
//     asked for runs, the turn is marked `heavyBusy`, and the brain keeps it light (Apple answers) or says so.
//   · No empty promises: a reply that says TAI will do something later must have made a job or an action in that turn.
//     If it didn't, the promise is replaced with a true line, and the catch is counted (jobStats.promisesCaught).
//   · A finished job's result is delivered: said in the conversation when it is still on and neither is speaking;
//     otherwise it stays a card on the board, with a badge on Mini TAI.
// Stop is not here: the host's Stop calls `stopAll` (house rule 3).
import type { TaiResponder, TaiResponderContext } from '../responder';
import { actionStatesFor } from '../capabilities/actionState';
import { earlyKey } from '../floor/earlyStart';
import { loadOpenJobs, taiJobs } from './client';
import type { Job, JobQueue } from './queue';
import { taiPrefGet, taiPrefSet } from '../prefsStore';

export const jobStats = { neverMind: 0, stillRunning: 0, promisesCaught: 0, promisesBacked: 0, deliveredSpoken: 0, deliveredBoard: 0, busyTurns: 0 };
export function resetJobStatsForTests(): void { for (const k of Object.keys(jobStats) as Array<keyof typeof jobStats>) jobStats[k] = 0; }

/** "Never mind", "forget it", "cancel that", "stop looking": the whole sentence, nothing else in it. */
export const NEVER_MIND = /^\s*(?:(?:oh|ok(?:ay)?|actually)[\s,]+)?(?:never\s*mind|forget (?:it|that|about (?:it|that))|cancel (?:that|it)|stop (?:looking|that|doing that|working on (?:it|that))|don['’]?t bother|leave it)(?:[\s,]+(?:tai|thanks|thank you|please))*[\s.!]*$/i;
/** A question about the job that is running: is it done, what did you find, any luck. */
export const ASKS_ABOUT_JOB = /\b(?:is (?:it|that) (?:done|finished|ready)(?: yet)?|are you (?:done|finished|still (?:looking|working|on (?:it|that)))|(?:what|anything) did you find|did you find (?:it|anything|out)|have you (?:found|finished|got)|any (?:luck|news|update|progress)|how(?:['’]s| is) (?:it|that) (?:going|coming(?: along)?)|(?:are you )?still (?:looking|working on (?:it|that)))\b/i;
/** A reply that says TAI will do something later ("I'll get back to you", "I'll let you know when…", "I'll remind you"). */
export const PROMISE = /\b(?:I['’]ll|I will|I['’]m going to|I am going to|let me)\s+(?:get back to you|let you know|remind you|ping you|notify you|tell you (?:when|once|as soon as|later)|check (?:back|again|on (?:it|that)) (?:later|in|and|tomorrow|tonight)|follow up|keep (?:an eye|watch|track|looking|checking)|look into (?:it|that|this) (?:and|later|for you and)|have (?:it|that) (?:ready|for you) (?:later|soon|shortly|by)|work on (?:it|that|this) (?:in the background|and get back|later))\b/i;

const lowerFirst = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s);
/** v6.9 s6 (C1): was a job made on this turn? */
export const jobOfTurn = (turnId: string | undefined, queue: Pick<JobQueue, 'jobs'> = taiJobs): boolean => !!turnId && queue.jobs().some(j => j.turnId === turnId);
/** Did this turn make something that will really happen later: a job, or an action the dispatcher ran or is asking about? */
export function turnMadeSomething(turnId: string | undefined, since: number, queue: Pick<JobQueue, 'jobs'> = taiJobs): boolean {
  if (turnId && actionStatesFor(turnId).length) return true;
  return queue.jobs().some(j => (turnId && j.turnId === turnId) || (j.origin !== 'heartbeat' && j.createdAt >= since && (j.state === 'queued' || j.state === 'running')));
}

export interface JobsDeps { queue?: JobQueue; now?: () => number; /** is this a turn Ty made here? (default: every turn with a session) */ mine?: (context: TaiResponderContext) => boolean }
export function withJobs<T extends TaiResponder>(responder: T, deps: JobsDeps = {}): T {
  const wrapped = Object.create(responder) as T;
  const queue = deps.queue ?? taiJobs, now = deps.now ?? (() => Date.now());
  let n = 0;
  wrapped.respond = async (text: string, context: TaiResponderContext) => {
    const token = `turn-${context.currentTurnId ?? 'x'}-${++n}`, sid = context.sessionId ?? null, t0 = now();
    const say = (line: string, reason: string) => { context.onRoute?.({ answeredBy: 'none', tier: 'rules', intent: 'job', reason }); context.onText?.(line); return line; };
    queue.turnBegan(token);
    if (queue === taiJobs) void loadOpenJobs();   // once: the jobs a restart interrupted come back to the board
    try {
      if (NEVER_MIND.test(text)) {
        const j = queue.cancelCurrent(sid);
        if (j) { jobStats.neverMind++; return say(`Okay, I stopped ${lowerFirst(j.title)}.`, '“Never mind” with a job running: LocAI cancelled it; no model.'); }
      }
      const running = queue.running({ sessionId: sid });
      if (running && (ASKS_ABOUT_JOB.test(text) || (!!running.input && earlyKey(running.input) === earlyKey(text)))) {
        jobStats.stillRunning++;
        return say(`I’m still ${lowerFirst(running.title)}${running.progress ? ` (${lowerFirst(running.progress).replace(/[.]$/, '')})` : ''}. I’ll tell you when it’s done.`, 'A question about a job that is still running: LocAI said so; no model.');
      }
      if (running) jobStats.busyTurns++;
      /* v6.8.8.2 Gate C (C7): record only. v6.8.7.4 D4 held a promising sentence ("I'll get back to you…") until the reply
         ended and, when the turn made no job or action, replaced it with NO_PROMISE_LINE. That rewrote her words from a
         pattern match, against Ty's rule (11-24: never rewrite her words from a pattern; recording is fine), as v6.8.8.1
         B5 was. Her reply now streams as written, unchanged; a promise the turn did not back is recorded on the route
         (`promiseUnbacked`) and counted, as before, so the sleep pass and the labs can see it. */
      const out = await responder.respond(text, { ...context, ...(running ? { heavyBusy: { title: running.title, jobId: running.id } } : {}) });
      if (context.signal?.aborted) return out;
      if (PROMISE.test(out)) {
        if (turnMadeSomething(context.currentTurnId, t0, queue)) jobStats.promisesBacked++;
        else { jobStats.promisesCaught++; context.onRoute?.({ promiseUnbacked: true } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]); }
      }
      return out;
    } finally { queue.turnEnded(token); }
  };
  return wrapped;
}

/* ── delivering a finished job ── */
export interface DeliveryDeps {
  /** is a conversation on, and is either of them speaking right now? */
  conversation: () => { live: boolean; sessionId: string | null; replyActive: boolean; ownerSpeaking: boolean };
  /** say one host line in the live conversation (scribe/scribeSession.ts sayHostLine); false when it could not */
  say: (text: string) => Promise<boolean>;
  queue?: JobQueue;
}
/** "About that label: …": the words TAI says for a finished job. Pure. */
export function deliveryLine(job: Pick<Job, 'title' | 'result' | 'state' | 'error'>): string {
  const about = lowerFirst(job.title).replace(/[.]$/, '');
  if (job.state === 'failed') return `About ${about}: I couldn’t finish it.`;
  return `About ${about}: ${String(job.result ?? 'done.').trim()}`;
}
/** Deliver one finished job Ty asked for. Spoken only in the conversation it came from (or any, when it had none), while
 *  that conversation is on and neither is speaking; a restricted result is never spoken into a different conversation.
 *  Otherwise it is a card on the board. Returns how it was delivered. */
export async function deliverJob(job: Job, deps: DeliveryDeps): Promise<'spoken' | 'board'> {
  const queue = deps.queue ?? taiJobs, c = deps.conversation();
  const sameTalk = c.live && (job.sessionId == null ? !job.restricted : job.sessionId === c.sessionId);
  // C1 (the close): a job released from its turn whose result meant something only to that turn (a look) is a card.
  const sayable = !(job.turnOnly && job.state === 'done');
  if (sameTalk && sayable && !c.replyActive && !c.ownerSpeaking) {
    const said = await deps.say(deliveryLine(job)).catch(() => false);
    if (said) { jobStats.deliveredSpoken++; queue.mark(job.id, { delivered: 'spoken', seen: true }); return 'spoken'; }
  }
  jobStats.deliveredBoard++; queue.mark(job.id, { delivered: 'board' });
  return 'board';
}

/* ── a slow answer becomes a job by itself ── */
const DETACH_KEY = 'locai:tai:jobs:detach-lookups:v1';
/** Ty's setting: a web lookup he asks for runs as a job of its own, and he can keep talking. Off by default in this
 *  build: on his Mac two heavy things at once are very costly (Owner Checkpoint A), so the job waits whenever a turn is
 *  in progress, and whether that feels better than waiting for the answer is his to judge at Checkpoint B. */
export function detachLookups(): boolean { try { return taiPrefGet(DETACH_KEY) === 'on'; } catch { return false; } }
export function setDetachLookups(on: boolean): void { taiPrefSet(DETACH_KEY, on ? 'on' : 'off'); }
/** Start `work` as a job that outlives this turn. Returns the true line for the turn to say now; the result is delivered
 *  when the job finishes (startJobDelivery). `work` gets the job's own signal, never the turn's. */
export function startDetachedJob(context: Pick<TaiResponderContext, 'currentTurnId' | 'sessionId'>, spec: { kind: string; title: string; input?: string; restricted?: boolean; heavy?: boolean },
  work: (signal: AbortSignal, progress: (line: string) => void) => Promise<string>, queue: JobQueue = taiJobs): string {
  queue.submit<string>({ kind: spec.kind, title: spec.title, origin: 'conversation', heavy: spec.heavy !== false, sessionId: context.sessionId ?? null, turnId: context.currentTurnId ?? null,
    ...(spec.input ? { input: spec.input } : {}), ...(spec.restricted ? { restricted: true } : {}) }, ctl => work(ctl.signal, ctl.progress), { result: v => String(v ?? '').slice(0, 4000) || null });
  return `I’m ${lowerFirst(spec.title)}. Keep talking if you like; I’ll tell you when it’s done.`;
}
/** Watch the queue and deliver each finished job Ty asked for that outlived its turn. While the conversation is busy the
 *  delivery waits (checked every `retryMs`, at most `tries` times), then it stays on the board. Returns the stop function. */
export function startJobDelivery(deps: DeliveryDeps & { retryMs?: number; tries?: number; set?: (fn: () => void, ms: number) => unknown; clear?: (id: unknown) => void }): () => void {
  const queue = deps.queue ?? taiJobs, pending = new Map<string, { tries: number; timer: unknown }>();
  const set = deps.set ?? ((fn, ms) => setTimeout(fn, ms)), clear = deps.clear ?? (id => clearTimeout(id as ReturnType<typeof setTimeout>));
  const attempt = (id: string) => {
    const job = queue.get(id), p = pending.get(id);
    if (!job || !p || job.delivered) { pending.delete(id); return; }
    const c = deps.conversation(), busy = c.live && (c.replyActive || c.ownerSpeaking);
    if (busy && ++p.tries < (deps.tries ?? 40)) { p.timer = set(() => attempt(id), deps.retryMs ?? 1500); return; }
    pending.delete(id);
    void deliverJob(job, deps);
  };
  const scan = () => { for (const j of queue.jobs()) if (j.origin === 'conversation' && !j.inTurn && !j.delivered && !j.offeredAgain && (j.state === 'done' || j.state === 'failed') && !pending.has(j.id)) { pending.set(j.id, { tries: 0, timer: null }); attempt(j.id); } };
  const off = queue.subscribe(scan);
  scan();
  return () => { off(); for (const p of pending.values()) if (p.timer != null) clear(p.timer); pending.clear(); };
}
