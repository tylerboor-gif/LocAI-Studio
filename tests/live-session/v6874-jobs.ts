// v6.8.7.4 Gate 4 (D4) — jobs: the queue's rules (one heavy job at a time, a conversation turn comes first, Ty's jobs
// outrank the heartbeat's), "never mind", a question about a running job, no empty promises, delivery, and the handover
// note as the first thing wrapped. The real queue with a fake clock; real wrappers around recording responders.
// $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createJobQueue, JobBusy, JobCancelled, JobReleased, IDLE_AFTER_TURN_MS, LONG_QUIET_MS, MAX_PAUSES, PAUSED_FOR_TURN, type Job, type JobQueue } from '../../src/utils/tai/jobs/queue';
import { withJobs, deliverJob, deliveryLine, startDetachedJob, startJobDelivery, jobStats, resetJobStatsForTests, NEVER_MIND, ASKS_ABOUT_JOB, PROMISE } from '../../src/utils/tai/jobs/conversation';
import { asTurnJob, busyLine } from '../../src/utils/tai/jobs/inTurn';
import { scheduleHandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { setActionState } from '../../src/utils/tai/capabilities/actionState';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const tick = (n = 3) => new Promise<void>(async r => { for (let i = 0; i < n; i++) await Promise.resolve(); setTimeout(r, 0); });
/** A queue on a clock the test moves, with its timers and every persisted row. */
function fixture() {
  let t = 1_000_000; const timers: Array<{ at: number; fn: () => void; id: number }> = []; let seq = 0; const rows: Job[] = [];
  const q = createJobQueue({ now: () => t, set: (fn, ms) => { const id = ++seq; timers.push({ at: t + ms, fn, id }); return id; }, clear: id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); }, persist: j => { rows.push(j); } });
  const advance = (ms: number) => { t += ms; for (const x of timers.filter(x => x.at <= t).sort((a, b) => a.at - b.at)) { timers.splice(timers.indexOf(x), 1); x.fn(); } };
  return { q, advance, rows, now: () => t };
}
/** Work that runs until released, and notes when its signal aborts. */
function work<T>(value: T) { let release!: () => void; const gate = new Promise<void>(r => { release = r; }); const seen = { starts: 0, aborted: [] as string[] };
  const run = (ctl: { signal: AbortSignal }) => { seen.starts++; return new Promise<T>((res, rej) => { ctl.signal.addEventListener('abort', () => { seen.aborted.push(String(ctl.signal.reason)); rej(new DOMException('stopped', 'AbortError')); }, { once: true }); void gate.then(() => res(value)); }); };
  return { run, release, seen }; }
const state = (q: JobQueue, id: string) => q.get(id)!.state;

await provesAsync({ ...C, id: 'v6874.d4.one_heavy_job_at_a_time_light_alongside', sourceRef: 'jobs/queue.createJobQueue submit → pump' }, async () => {
  const { q } = fixture();
  const a = work('a'), b = work('b'), l = work('l');
  const ja = q.submit({ kind: 'k', title: 'First heavy', origin: 'heartbeat', heavy: true }, a.run);
  const jb = q.submit({ kind: 'k', title: 'Second heavy', origin: 'heartbeat', heavy: true }, b.run);
  const jl = q.submit({ kind: 'k', title: 'Light', origin: 'heartbeat', heavy: false }, l.run);
  assert.deepEqual([state(q, ja.job.id), state(q, jb.job.id), state(q, jl.job.id)], ['running', 'queued', 'running'], 'one heavy job runs; the second waits; a light one runs alongside');
  a.release(); assert.equal(await ja.done, 'a'); await tick();
  assert.deepEqual([state(q, ja.job.id), state(q, jb.job.id)], ['done', 'running'], 'the next heavy job starts when the first is done');
  b.release(); l.release(); await jb.done; await jl.done;
  assert.equal(q.jobs().filter(j => j.state === 'done').length, 3);
});

await provesAsync({ ...C, id: 'v6874.d4.a_conversation_turn_comes_first', sourceRef: 'jobs/queue turnBegan → pause; turnEnded → pump after IDLE_AFTER_TURN_MS' }, async () => {
  const { q, advance } = fixture();
  const idle = work('note');
  const j = q.submit({ kind: 'handover-note', title: 'Writing my note', origin: 'heartbeat', heavy: true }, idle.run);
  assert.equal(state(q, j.job.id), 'running');
  q.turnBegan('t1');
  assert.equal(state(q, j.job.id), 'queued', 'a turn began: the idle heavy job is stopped and put back');
  assert.deepEqual(idle.seen.aborted, [PAUSED_FOR_TURN]);
  assert.equal(q.get(j.job.id)!.progress, 'Waiting while you talk.');
  const during = work('x');
  const j2 = q.submit({ kind: 'k', title: 'Another idle job', origin: 'heartbeat', heavy: true }, during.run);
  assert.equal(state(q, j2.job.id), 'queued', 'no heavy job starts while a turn is in progress');
  q.turnEnded('t1');
  assert.equal(state(q, j.job.id), 'queued', 'not at once: Ty may be about to speak again');
  advance(IDLE_AFTER_TURN_MS);
  assert.equal(state(q, j.job.id), 'running', 'it starts again from the beginning once the conversation is quiet');
  assert.equal(idle.seen.starts, 2);
  idle.release(); assert.equal(await j.done, 'note', 'the caller gets the result of the run that finished');
  // Put back MAX_PAUSES times: it then waits for a longer quiet.
  const { q: q2, advance: adv2 } = fixture(); const w = work('y');
  const k = q2.submit({ kind: 'k', title: 'Often interrupted', origin: 'heartbeat', heavy: true }, w.run);
  for (let i = 0; i < MAX_PAUSES; i++) { q2.turnBegan(`t${i}`); q2.turnEnded(`t${i}`); if (i < MAX_PAUSES - 1) adv2(IDLE_AFTER_TURN_MS); }
  adv2(IDLE_AFTER_TURN_MS); assert.equal(state(q2, k.job.id), 'queued', 'after several interruptions a short quiet is not enough');
  adv2(LONG_QUIET_MS); assert.equal(state(q2, k.job.id), 'running');
  w.release(); await k.done;
});

await provesAsync({ ...C, id: 'v6874.d4.the_turns_own_work_takes_the_heavy_slot_and_tys_jobs_outrank', sourceRef: 'jobs/queue submit (inTurn, RANK); jobs/inTurn.asTurnJob' }, async () => {
  const { q, advance } = fixture();
  const idle = work('i'), look = work(true);
  const ji = q.submit({ kind: 'k', title: 'Idle heavy', origin: 'heartbeat', heavy: true }, idle.run);
  q.turnBegan('t'); advance(1);
  const done = asTurnJob({ currentTurnId: 'u1', sessionId: 's1' }, { kind: 'desk-look', title: 'Looking at your desk' }, signal => look.run({ signal }), { queue: q });
  const lookJob = q.jobs().find(j => j.kind === 'desk-look')!;
  assert.deepEqual([lookJob.state, lookJob.origin, lookJob.inTurn, lookJob.turnId, state(q, ji.job.id)], ['running', 'conversation', true, 'u1', 'queued'], 'the look runs now, as the turn’s job; the idle job waits');
  // A step of the turn that asks for another (a lookup that goes up to the private cloud) does not wait on itself.
  const inner = asTurnJob({ currentTurnId: 'u1', sessionId: 's1' }, { kind: 'private-cloud', title: 'Asking Apple’s private cloud' }, async () => 'answer', { queue: q });
  assert.equal(await inner, 'answer', 'the inner step ran while the outer one was still running');
  look.release(); assert.equal(await done, true);
  const finished = q.get(lookJob.id)!;
  assert.deepEqual([finished.state, finished.delivered, finished.seen], ['done', 'spoken', true], 'the turn says its own result: no card to look at, no badge');
  q.turnEnded('t');
  // Order in the queue: Ty's, then an automation's, then the heartbeat's.
  const { q: q3 } = fixture(); const first = work(1);
  // J1 (the last corrective): a running job of TAI's own is now put back for one Ty asked for (v6874-close.ts), so the job
  // already running here is an automation's: the order of the queue is what this checks.
  const head = q3.submit({ kind: 'k', title: 'Running', origin: 'automation', heavy: true }, first.run);
  const hb = q3.submit({ kind: 'k', title: 'Heartbeat', origin: 'heartbeat', heavy: true }, work(1).run);
  const au = q3.submit({ kind: 'k', title: 'Automation', origin: 'automation', heavy: true }, work(1).run);
  const ty = q3.submit({ kind: 'k', title: 'Ty asked', origin: 'conversation', heavy: true }, work(1).run);
  first.release(); await head.done; await tick();
  assert.deepEqual([state(q3, ty.job.id), state(q3, au.job.id), state(q3, hb.job.id)], ['running', 'queued', 'queued'], 'jobs Ty asked for outrank an automation’s and the heartbeat’s');
  // A heavy job Ty asked for is running: the turn's own heavy work is refused, with a true line.
  q3.turnBegan('t2');   // the turn has begun, so Ty's job is waiting; the turn's own heavy work is still refused (the turn stays light)
  await assert.rejects(asTurnJob({ currentTurnId: 'u2', sessionId: 's' }, { kind: 'web-lookup', title: 'Looking up tides' }, async () => 'x', { queue: q3 }), (e: unknown) => e instanceof JobBusy && /I’m still ty asked\. Ask me again/.test(busyLine(e)));
});

await provesAsync({ ...C, id: 'v6874.d4.never_mind_and_stop', sourceRef: 'jobs/queue cancelCurrent / stopAll; jobs/conversation.withJobs NEVER_MIND' }, async () => {
  for (const s of ['never mind', 'Never mind.', 'oh, nevermind', 'forget it', 'Cancel that, TAI', 'stop looking', 'actually, never mind thanks']) assert.ok(NEVER_MIND.test(s), s);
  for (const s of ['never mind the weather, what about tides', 'I never mind rain', 'forget what I said about Tuesday and add it', 'stop the timer at five']) assert.ok(!NEVER_MIND.test(s), s);
  const { q, advance } = fixture(); resetJobStatsForTests();
  const lookup = work('found it');
  const h = q.submit({ kind: 'web-lookup', title: 'Looking up ferry times', origin: 'conversation', heavy: true, sessionId: 's1', input: 'look up ferry times' }, lookup.run);
  advance(IDLE_AFTER_TURN_MS);
  const asked: string[] = [], said: string[] = [];
  const base: TaiResponder = { source: 'qwen-apple', label: 'x', respond: async (text, c) => { asked.push(text); c.onText?.('ok'); return 'ok'; } } as TaiResponder;
  const r = withJobs(base, { queue: q, now: () => 0 });
  const ctx = (id: string): TaiResponderContext => ({ turnIndex: 1, currentTurnId: id, sessionId: 's1', onText: d => { said.push(d); } });
  assert.equal(state(q, h.job.id), 'running');
  const out = await r.respond('never mind', ctx('u1'));
  assert.equal(out, 'Okay, I stopped looking up ferry times.');
  assert.deepEqual([state(q, h.job.id), q.get(h.job.id)!.why, lookup.seen.aborted.length >= 1, asked.length, jobStats.neverMind], ['cancelled', 'never-mind', true, 0, 1], 'the job is cancelled, its work is told to stop, and no model answered');
  await assert.rejects(h.done, (e: unknown) => e instanceof JobCancelled);
  assert.equal(await r.respond('never mind', ctx('u2')), 'ok', 'with no job it is an ordinary remark for the model');
  // The turn's own job: "never mind" is a new turn, which has already ended the reply it replaced. C1 (the close, Ty's
  // rule): that ending released the job from its turn (it goes on); only "never mind" ends it.
  const ac = new AbortController(), look = work(true);
  const inTurn = asTurnJob({ currentTurnId: 'u3', sessionId: 's1', signal: ac.signal }, { kind: 'desk-look', title: 'Looking at your desk' }, signal => look.run({ signal }), { queue: q });
  inTurn.catch(() => undefined);
  const lookId = q.jobs().find(j => j.kind === 'desk-look' && j.turnId === 'u3')!.id;
  ac.abort();
  await assert.rejects(inTurn, (e: unknown) => e instanceof JobReleased, 'the turn stops waiting');
  assert.notEqual(state(q, lookId), 'cancelled', 'a turn ending never cancels a job');
  assert.equal(await r.respond('never mind', ctx('u4')), 'Okay, I stopped looking at your desk.', 'the job that sentence stops is the one Ty means');
  assert.deepEqual([state(q, lookId), q.get(lookId)!.why], ['cancelled', 'never-mind']);
  // Stop: everything, queued and running, and nothing restarts.
  const a = work(1), b = work(1);
  const ha = q.submit({ kind: 'k', title: 'A', origin: 'conversation', heavy: true }, a.run), hb = q.submit({ kind: 'k', title: 'B', origin: 'heartbeat', heavy: true }, b.run);
  advance(LONG_QUIET_MS);
  assert.equal(q.stopAll('owner-stop'), 2);
  assert.deepEqual([state(q, ha.job.id), state(q, hb.job.id), q.get(ha.job.id)!.progress], ['cancelled', 'cancelled', 'Stopped.']);
  advance(LONG_QUIET_MS * 2); await tick();
  assert.equal(q.jobs().filter(j => j.state === 'running' || j.state === 'queued').length, 0, 'Stop stops everything; nothing comes back by itself (house rule 3)');
});

await provesAsync({ ...C, id: 'v6874.d4.a_question_about_a_running_job_and_keeping_the_turn_light', sourceRef: 'jobs/conversation.withJobs ASKS_ABOUT_JOB, heavyBusy' }, async () => {
  for (const s of ['is it done yet?', 'what did you find', 'any luck?', "how's it going", 'are you still looking']) assert.ok(ASKS_ABOUT_JOB.test(s), s);
  const { q, advance } = fixture(); resetJobStatsForTests();
  const w = work('x');
  q.submit({ kind: 'web-lookup', title: 'Looking up ferry times', origin: 'conversation', heavy: true, sessionId: 's1', input: 'Look up ferry times.' }, ctl => { ctl.progress('Reading the second page.'); return w.run(ctl); });
  advance(IDLE_AFTER_TURN_MS);
  const seen: TaiResponderContext[] = [];
  const r = withJobs({ source: 'qwen-apple', label: 'x', respond: async (_t, c) => { seen.push(c); return 'A short answer.'; } } as TaiResponder, { queue: q });
  const ctx = (id: string): TaiResponderContext => ({ turnIndex: 1, currentTurnId: id, sessionId: 's1' });
  assert.equal(await r.respond('is it done yet?', ctx('u1')), 'I’m still looking up ferry times (waiting while you talk). I’ll tell you when it’s done.', 'true to the moment: his turn came first, so the job is waiting');
  assert.match(await r.respond('look up ferry times', ctx('u2')), /^I’m still looking up ferry times/, 'the same request again is told it is still running');
  assert.equal(seen.length, 0, 'LocAI answered both; no model');
  assert.equal(await r.respond('what time is it', ctx('u3')), 'A short answer.');
  assert.deepEqual(seen[0]!.heavyBusy?.title, 'Looking up ferry times', 'any other turn goes on, marked: a heavy job Ty asked for is running');
  assert.deepEqual([jobStats.stillRunning, jobStats.busyTurns], [2, 1]);
  w.release();
});

await provesAsync({ ...C, id: 'v6874.d4.no_empty_promises', sourceRef: 'jobs/conversation.withJobs → PROMISE, turnMadeSomething (v6.8.8.2 C7: record only)' }, async () => {
  for (const s of ["I'll get back to you on that.", 'I will let you know when it changes.', "I'll remind you tomorrow.", 'Let me keep an eye on it.', 'I’ll tell you when it’s ready.']) assert.ok(PROMISE.test(s), s);
  for (const s of ["I'll explain.", 'Let me think about that.', 'I will say it plainly: no.', "I'll start with the chords."]) assert.ok(!PROMISE.test(s), s);
  const { q } = fixture(); resetJobStatsForTests();
  const reply = (deltas: string[]): TaiResponder => ({ source: 'qwen-apple', label: 'x', streaming: true, respond: async (_t, c) => { for (const d of deltas) c.onText?.(d); return deltas.join(''); } }) as TaiResponder;
  const run = async (deltas: string[], id: string) => { const shown: string[] = [], routes: Array<Record<string, unknown>> = [];
    const out = await withJobs(reply(deltas), { queue: q }).respond('q', { turnIndex: 1, currentTurnId: id, sessionId: 's', onText: d => { shown.push(d); }, onRoute: (r: never) => routes.push(r) } as TaiResponderContext);
    return { out, shown: shown.join(''), routes }; };
  // A promise with nothing behind it: her words stand as written, shown and spoken too; the route records it.
  const words = "The ferry leaves at nine. I'll let you know if that changes.";
  const a = await run(['The ferry ', 'leaves at nine. ', "I'll ", 'let you know ', 'if that changes.'], 'p1');
  assert.equal(a.out, words); assert.equal(a.shown, words, 'shown and spoken unchanged');
  assert.ok(a.routes.some(r => r.promiseUnbacked === true), 'recorded on the route');
  assert.ok(!a.routes.some(r => r.promiseReplaced), 'nothing says it was replaced');
  // The same words when the turn made an action: they stand, and nothing is recorded.
  setActionState({ turnId: 'p2', capabilityId: 'trigger.create', title: 'Add an automation', state: 'unknown', activityId: 'act-x1234', detail: 'checking' });
  const b = await run(['The ferry leaves at nine. ', "I'll let you know if that changes."], 'p2');
  assert.equal(b.out, words); assert.equal(b.shown, words);
  assert.ok(!b.routes.some(r => r.promiseUnbacked), 'a backed promise is not recorded as unbacked');
  // An ordinary sentence that opens like a promise is passed along whole.
  const c = await run(["I'll ", 'explain it ', 'simply. ', 'Boats float.'], 'p3');
  assert.deepEqual([c.out, c.shown], ["I'll explain it simply. Boats float.", "I'll explain it simply. Boats float."]);
  assert.deepEqual([jobStats.promisesCaught, jobStats.promisesBacked], [1, 1], 'counted for the receipt');
});

await provesAsync({ ...C, id: 'v6874.d4.a_finished_job_is_said_or_left_on_the_board', sourceRef: 'jobs/conversation.startDetachedJob → startJobDelivery → deliverJob' }, async () => {
  assert.equal(deliveryLine({ title: 'Looking up ferry times', result: 'The first ferry is at 7:10.', state: 'done', error: null }), 'About looking up ferry times: The first ferry is at 7:10.');
  const { q, advance } = fixture(); resetJobStatsForTests();
  const said: string[] = []; let talk = { live: true, sessionId: 's1' as string | null, replyActive: false, ownerSpeaking: false };
  const stop = startJobDelivery({ queue: q, conversation: () => talk, say: async t => { said.push(t); return true; }, set: () => 0, clear: () => undefined });
  const w = work('The first ferry is at 7:10.');
  const line = startDetachedJob({ currentTurnId: 'u1', sessionId: 's1' }, { kind: 'web-lookup', title: 'Looking up ferry times', input: 'look up ferry times' }, signal => w.run({ signal }), q);
  assert.equal(line, 'I’m looking up ferry times. Keep talking if you like; I’ll tell you when it’s done.');
  const job = q.jobs()[0]!;
  assert.deepEqual([job.state, job.inTurn, job.origin], ['running', undefined, 'conversation'], 'a job of its own: it outlives the turn');
  q.turnBegan('next'); assert.equal(q.get(job.id)!.state, 'queued', 'Ty keeps talking: his turn comes first, the job waits');
  q.turnEnded('next'); advance(IDLE_AFTER_TURN_MS);
  w.release(); await tick(8);
  assert.deepEqual(said, ['About looking up ferry times: The first ferry is at 7:10.'], 'the conversation is on and neither is speaking: TAI says it');
  assert.deepEqual([q.get(job.id)!.delivered, q.get(job.id)!.seen], ['spoken', true]);
  // No conversation: a card on the board, counted for the badge.
  talk = { live: false, sessionId: null, replyActive: false, ownerSpeaking: false };
  const w2 = work('Done.');
  startDetachedJob({ currentTurnId: 'u2', sessionId: 's1' }, { kind: 'web-lookup', title: 'Looking up tides' }, signal => w2.run({ signal }), q);
  advance(IDLE_AFTER_TURN_MS); w2.release(); await tick(8);
  const second = q.jobs().find(j => j.title === 'Looking up tides')!;
  assert.deepEqual([second.delivered, second.seen, said.length], ['board', false, 1], 'not spoken: it waits on the board');
  // A restricted result is never spoken into a different conversation.
  assert.equal(await deliverJob({ ...second, restricted: true, sessionId: null, delivered: null }, { queue: q, conversation: () => ({ live: true, sessionId: 'other', replyActive: false, ownerSpeaking: false }), say: async () => { throw new Error('must not be said'); } }), 'board');
  assert.deepEqual([jobStats.deliveredSpoken, jobStats.deliveredBoard], [1, 2]);
  stop();
});

await provesAsync({ ...C, id: 'v6874.d4.handover_note_runs_as_a_job', sourceRef: 'memory/handoverNote.scheduleHandoverNote → jobs/queue.submit (kind handover-note, heavy, heartbeat)' }, async () => {
  const { q, advance } = fixture();
  let writes = 0; const idleCalls: boolean[] = [];
  const deps = { jobs: q, idle: async (signal?: AbortSignal) => { idleCalls.push(!!signal?.aborted); return true; },
    memories: async () => [], save: async (n: unknown) => { writes++; return n as never; }, write: async () => { throw new Error('no model here'); } } as unknown as Parameters<typeof scheduleHandoverNote>[0];
  q.turnBegan('t');                                        // a conversation turn is in progress
  const p = scheduleHandoverNote(deps);
  const job = q.jobs().find(j => j.kind === 'handover-note')!;
  // v6.8.8 Gate A2 (A2-7): the job is named for the note, not the writing (it showed "Writing…" for minutes while it only waited).
  assert.deepEqual([job.state, job.heavy, job.origin, job.title], ['queued', true, 'heartbeat', 'My note for next time'], 'the note is a heavy job of TAI’s own: it does not start during a turn');
  assert.equal(idleCalls.length, 0, 'nothing of it ran');
  q.turnEnded('t'); advance(IDLE_AFTER_TURN_MS);
  await p;
  const done = q.get(job.id)!;
  assert.equal(done.state, 'done');
  assert.ok(idleCalls.length >= 1, 'its insides ran unchanged once the conversation was quiet');
  assert.match(done.result ?? '', /Note written|Nothing to write yet/);
  void writes;
});

proves({ ...C, id: 'v6874.d4.board_rows_are_kept_and_adopted', sourceRef: 'jobs/queue persist, adopt, mark' }, () => {
  const { q, rows } = fixture();
  const h = q.submit({ kind: 'k', title: 'Kept', origin: 'conversation', heavy: false }, async () => 'v', { result: v => v });
  assert.ok(rows.some(r => r.id === h.job.id && r.state === 'running'), 'every change of a job is written to its row');
  q.adopt([{ id: 'job-old-1234', kind: 'web-lookup', title: 'Looking up ferry times', state: 'waiting-on-you', progress: 'LocAI restarted before this finished. Run it again?', result: null, origin: 'conversation', heavy: true, createdAt: 1, startedAt: null, endedAt: null, sessionId: null, turnId: null, activityIds: [], error: null, delivered: null, seen: false, offeredAgain: true, restricted: false, input: 'look up ferry times' }]);
  const offered = q.get('job-old-1234')!;
  assert.deepEqual([offered.state, offered.offeredAgain], ['waiting-on-you', true], 'a job a restart interrupted is on the board, offered; nothing started it');
  assert.equal(q.mark('job-old-1234', { state: 'cancelled', progress: 'Dismissed.', seen: true })!.state, 'cancelled');
});

finishEvidenceSuite('v6.8.7.4 Gate 4 — jobs: one heavy job at a time, a turn comes first, never mind, no empty promises, delivery');
