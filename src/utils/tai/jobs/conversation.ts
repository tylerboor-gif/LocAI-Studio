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
export const NO_PROMISE_LINE = 'I can’t do that by myself later: nothing is set up to run it. Ask me to set a reminder or an automation and I will, or ask again when you want it.';

const OPENERS = ["i'll", 'i’ll', 'i will', "i'm going to", 'i’m going to', 'i am going to', 'let me'];
/** Could this unfinished sentence still turn out to be a promise? (It opens, or may be about to open, the way one does.) */
export function mayOpenPromise(sentenceSoFar: string): boolean {
  const t = sentenceSoFar.trimStart().toLowerCase();
  if (!t) return true;
  return OPENERS.some(o => t.startsWith(o) || o.startsWith(t));
}
const lowerFirst = (s: string) => (s ? s[0]!.toLowerCase() + s.slice(1) : s);
const sentences = (s: string) => s.match(/[^.!?\n]+[.!?]*\s*/g) ?? [s];
/** The reply with every promising sentence removed and the true line in its place (once). Pure. */
export function replacePromise(reply: string): { text: string; caught: boolean } {
  if (!PROMISE.test(reply)) return { text: reply, caught: false };
  const kept = sentences(reply).filter(s => !PROMISE.test(s)).join('').trim();
  return { text: kept ? `${kept} ${NO_PROMISE_LINE}` : NO_PROMISE_LINE, caught: true };
}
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
      // The reply streams as it is written, and a promise can only be judged as a whole sentence. So a sentence that opens
      // the way a promise does ("I'll…", "Let me…") is held until it is complete; a complete promising sentence, and
      // everything after it, is held until the reply ends and LocAI knows whether the turn made a job or an action.
      const pass = context.onText;
      let passed = '', cur = '', curPassed = false, held = '', holding = false;
      const feed = (d: string) => {
        if (holding) { held += d; return; }
        cur += d;
        for (;;) {
          const end = /[.!?](?=\s)|\n/.exec(cur);
          if (!end) break;
          const s = cur.slice(0, end.index + 1); cur = cur.slice(end.index + 1);
          if (!curPassed && PROMISE.test(s)) { held = s + cur; cur = ''; holding = true; return; }
          const rest = curPassed ? s.slice(passedOfCur) : s;
          if (rest) { passed += rest; pass?.(rest); }
          curPassed = false; passedOfCur = 0;
        }
        if (!cur || curPassed && cur.length === passedOfCur) return;
        if (!curPassed && mayOpenPromise(cur)) return;                 // wait for the sentence to finish
        const rest = cur.slice(passedOfCur);
        if (rest) { passed += rest; pass?.(rest); curPassed = true; passedOfCur = cur.length; }
      };
      let passedOfCur = 0;
      const out = await responder.respond(text, { ...context, ...(running ? { heavyBusy: { title: running.title, jobId: running.id } } : {}), ...(pass ? { onText: feed } : {}) });
      const tail = holding ? held : cur.slice(passedOfCur);          // what has not been passed along yet
      if (context.signal?.aborted) return out;
      const promised = PROMISE.test(out);
      if (!promised || turnMadeSomething(context.currentTurnId, t0, queue)) {
        if (promised) jobStats.promisesBacked++;
        if (tail) pass?.(tail);
        return out;
      }
      jobStats.promisesCaught++;
      context.onRoute?.({ promiseReplaced: true } as Parameters<NonNullable<TaiResponderContext['onRoute']>>[0]);
      if (!pass) return replacePromise(out).text;
      const rest = replacePromise(tail).text, fixedTail = PROMISE.test(tail) ? rest : `${tail} ${NO_PROMISE_LINE}`.trim();
      const glue = passed && !/\s$/.test(passed) && fixedTail && !/^\s/.test(fixedTail) ? ' ' : '';
      pass(glue + fixedTail);
      return passed + glue + fixedTail;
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
  // v6.8.8 Gate T (item 7): a job Ty started from a settings button is shown there; it is never said, and it is not news.
  if (job.fromSettings) { jobStats.deliveredBoard++; queue.mark(job.id, { delivered: 'board', seen: true }); return 'board'; }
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
