// v6.8.7.4 the close — the final corrections, page side: a turn never ends a job (C1); the voice starts at the first
// natural break (C2); a wake after a three-minute sleep is seen, and the beat's state is written before it is counted
// (C3, C4); a spoken yes quits an app only within about 15 s (Ty's answer 2); Ty's own Say is counted (R3).
// Real modules with a fake clock and a scripted launcher. $0, no Mac, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createJobQueue, JobReleased, IDLE_AFTER_TURN_MS, PUT_BACK_FOR_OWNER, WAIT_LINE, type Job } from '../../src/utils/tai/jobs/queue';
import { asTurnJob } from '../../src/utils/tai/jobs/inTurn';
import { deliverJob, startJobDelivery, withJobs, resetJobStatsForTests } from '../../src/utils/tai/jobs/conversation';
import { scheduleHandoverNote } from '../../src/utils/tai/memory/handoverNote';
import { SpeechSegments } from '../../src/utils/tai/speechSegments';
import { FIRST_BREAK_MIN_CHARS } from '../../src/utils/tai/appleSpeechAdapter';
import { createHeartbeat, TICK_MS, WAKE_GAP_MS, BEAT_EVERY_MS, type HeartbeatClock, type HeartbeatState, type BeatReason } from '../../src/utils/tai/standing/heartbeat';
import { withMacSense, resetMacTurnForTests, QUIT_YES_WINDOW_MS } from '../../src/utils/tai/standing/macTurn';
import { setStandingTransportForTests, idleKindOf, governorAllowsIdle, resetStandingClientForTests } from '../../src/utils/tai/standing/client';
import { countSaid } from '../../src/utils/tai/standing/live';
import { speedScriptPart } from '../../src/utils/tai/telemetry/speedScript';
import type { TaiResponder, TaiResponderContext } from '../../src/utils/tai/responder';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: 'production-behavior' as const };
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const tick = () => new Promise<void>(r => setTimeout(r, 0));
function queueFixture() {
  let t = 1_000_000; const timers: Array<{ at: number; fn: () => void; id: number }> = []; let seq = 0;
  const q = createJobQueue({ now: () => t, set: (fn, ms) => { const id = ++seq; timers.push({ at: t + ms, fn, id }); return id; }, clear: id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); } });
  const advance = (ms: number) => { t += ms; for (const x of timers.filter(x => x.at <= t).sort((a, b) => a.at - b.at)) { timers.splice(timers.indexOf(x), 1); x.fn(); } };
  return { q, advance };
}
function work<T>(value: T) { const gates: Array<() => void> = []; const seen = { starts: 0, aborted: [] as string[] };
  const run = (ctl: { signal: AbortSignal }) => { seen.starts++; return new Promise<T>((res, rej) => { ctl.signal.addEventListener('abort', () => { seen.aborted.push(String(ctl.signal.reason)); rej(new DOMException('stopped', 'AbortError')); }, { once: true }); gates.push(() => res(value)); }); };
  return { run, seen, release: () => gates.at(-1)?.() }; }

/* ── C1: a turn holds a job and the job resumes; only "never mind" or Stop ends one ── */
await provesAsync({ ...C, id: 'v6874.close.c1_a_turn_ending_releases_the_job_it_is_held_resumes_and_is_delivered', sourceRef: 'jobs/queue submit(signal) → release → pause/pump; jobs/conversation.deliverJob' }, async () => {
  const { q, advance } = queueFixture();
  // Ty's turn asks Apple's private cloud (an in-turn job); then he says something else, which ends that turn.
  const turn = new AbortController(), cloud = work('Paris is the capital.');
  const waiting = asTurnJob({ currentTurnId: 'u1', sessionId: 's1', signal: turn.signal }, { kind: 'private-cloud', title: 'Asking Apple’s private cloud' }, signal => cloud.run({ signal }), { queue: q, result: a => a });
  waiting.catch(() => undefined);
  const id = q.jobs()[0]!.id;
  assert.equal(q.get(id)!.state, 'running');
  q.turnBegan('u2');            // the new sentence's turn
  turn.abort();                 // ...ended the old reply
  await assert.rejects(waiting, (e: unknown) => e instanceof JobReleased, 'the old turn stops waiting');
  let j = q.get(id)!;
  assert.deepEqual([j.state, j.released, j.held, j.inTurn ?? false], ['queued', true, 1, false], 'held by the turn in progress: stopped and put back, never cancelled');
  assert.equal(cloud.seen.aborted[0], 'paused-for-turn');
  assert.equal(q.running({ sessionId: 's1' })?.id, id, 'it is a job Ty asked for, still in progress');
  q.turnEnded('u2'); advance(IDLE_AFTER_TURN_MS);
  assert.deepEqual([q.get(id)!.state, cloud.seen.starts], ['running', 2], 'it resumes after the turn');
  cloud.release(); await tick();
  j = q.get(id)!;
  assert.deepEqual([j.state, j.result, j.delivered], ['done', 'Paris is the capital.', null], 'done, with its answer, not yet delivered');
  const said: string[] = [];
  const how = await deliverJob(j, { queue: q, conversation: () => ({ live: true, sessionId: 's1', replyActive: false, ownerSpeaking: false }), say: async t => { said.push(t); return true; } });
  assert.equal(how, 'spoken'); assert.deepEqual(said, ['About asking Apple’s private cloud: Paris is the capital.']);
  // A look released from its turn means nothing to say later: it is a card, never said.
  const turn2 = new AbortController(), look = work(true);
  const w2 = asTurnJob({ currentTurnId: 'u3', sessionId: 's1', signal: turn2.signal }, { kind: 'desk-look', title: 'Looking at your desk', turnOnly: true }, signal => look.run({ signal }), { queue: q, result: () => 'Looked.' }); w2.catch(() => undefined);
  const lid = q.jobs().find(x => x.kind === 'desk-look')!.id;
  q.turnBegan('u4'); turn2.abort(); await tick();
  assert.deepEqual([q.get(lid)!.state, look.seen.starts], ['running', 1], 'a released look finishes where it is: never a second picture for a replaced question');
  q.turnEnded('u4'); advance(IDLE_AFTER_TURN_MS); look.release(); await tick();
  const lj = q.get(lid)!; assert.equal(lj.state, 'done');
  assert.equal(await deliverJob(lj, { queue: q, conversation: () => ({ live: true, sessionId: 's1', replyActive: false, ownerSpeaking: false }), say: async () => { throw new Error('a look is never said later'); } }), 'board');
});

await provesAsync({ ...C, id: 'v6874.close.c1_only_never_mind_or_stop_end_a_released_job', sourceRef: 'jobs/queue cancelCurrent / stopAll after release; jobs/conversation.withJobs NEVER_MIND' }, async () => {
  const { q, advance } = queueFixture(); resetJobStatsForTests();
  const base = { source: 'qwen-apple', label: 'x', respond: async () => 'ok' } as unknown as TaiResponder;
  const r = withJobs(base, { queue: q, now: () => 0 });
  const ctx = (id: string): TaiResponderContext => ({ turnIndex: 1, currentTurnId: id, sessionId: 's1' });
  const a = new AbortController(), w = work('x');
  asTurnJob({ currentTurnId: 'u1', sessionId: 's1', signal: a.signal }, { kind: 'private-cloud', title: 'Asking Apple’s private cloud' }, s => w.run({ signal: s }), { queue: q }).catch(() => undefined);
  const id = q.jobs()[0]!.id; a.abort(); advance(IDLE_AFTER_TURN_MS);
  assert.equal(await r.respond('What time is it?', ctx('u2')), 'ok', 'an ordinary turn');
  assert.notEqual(q.get(id)!.state, 'cancelled', 'an ordinary turn never ends it');
  assert.equal(await r.respond('never mind', ctx('u3')), 'Okay, I stopped asking Apple’s private cloud.');
  assert.deepEqual([q.get(id)!.state, q.get(id)!.why], ['cancelled', 'never-mind']);
  const b = new AbortController(), w2 = work('y');
  asTurnJob({ currentTurnId: 'u4', sessionId: 's1', signal: b.signal }, { kind: 'private-cloud', title: 'Asking again' }, s => w2.run({ signal: s }), { queue: q }).catch(() => undefined);
  const id2 = q.jobs().find(x => x.title === 'Asking again')!.id; b.abort();
  q.stopAll('owner-stop'); assert.deepEqual([q.get(id2)!.state, q.get(id2)!.why], ['cancelled', 'owner-stop'], 'Stop ends it (house rule 3)');
});

await provesAsync({ ...C, id: 'v6874.close.c1_rewrite_now_is_a_job_ty_asked_for_a_turn_holds_it_and_it_is_delivered', sourceRef: 'memory/handoverNote.scheduleHandoverNote({ asked }) → jobs/queue; jobs/conversation.startJobDelivery' }, async () => {
  const { q, advance } = queueFixture();
  // The note's insides are unchanged; its idle check stands in for "the work takes a while" (a gate the test opens).
  let release: (() => void) | null = null; let runs = 0;
  const deps = { jobs: q, asked: true, list: async () => [], get: async () => null, put: async (n: unknown) => n, decide: null,
    idle: (signal?: AbortSignal) => { runs++; return new Promise<boolean>((res, rej) => { release = () => res(true); signal?.addEventListener('abort', () => rej(new DOMException('x', 'AbortError')), { once: true }); }); } };
  const asked = scheduleHandoverNote(deps as never); asked.catch(() => undefined);
  const job = (): Job => q.jobs().find(x => x.kind === 'handover-note')!;
  assert.deepEqual([job().origin, job().state], ['conversation', 'running'], '"Rewrite now" is a job Ty asked for: it starts at once (no idle wait, no governor)');
  q.turnBegan('t1'); await tick();
  assert.deepEqual([job().state, job().held], ['queued', 1], 'his "What time is it?" holds it');
  q.turnEnded('t1'); advance(IDLE_AFTER_TURN_MS); await tick();
  assert.equal(job().state, 'running', 'it resumes after the turn');
  assert.equal(runs, 2, 'it started again from the beginning'); release!(); await asked.catch(() => null); await tick(); await sleep(5);
  const done = job();
  assert.deepEqual([done.state, done.result], ['done', 'Note written (template).']);
  const said: string[] = [];
  const stop = startJobDelivery({ queue: q, conversation: () => ({ live: true, sessionId: 's1', replyActive: false, ownerSpeaking: false }), say: async t => { said.push(t); return true; } });
  await sleep(5); stop();
  // v6.8.8 Gate A2 (A2-7): the job's title is "My note for next time" (it named the writing while it only waited).
  assert.deepEqual(said, ['About my note for next time: Note written (template).'], 'delivered like any job Ty asked for');
});

/* ── C2: the voice starts at the first natural break ── */
proves({ ...C, id: 'v6874.close.c2_the_first_piece_ends_at_the_first_natural_break', sourceRef: 'speechSegments.SpeechSegments(firstBreakMinChars) via appleSpeechAdapter FIRST_BREAK_MIN_CHARS' }, () => {
  const long = 'A minor chord sounds sadder because its middle note is lower, which narrows the gap to the root; our ears hear that as tension. A major chord has the wider gap.';
  const b = new SpeechSegments(400, { firstBreakMinChars: FIRST_BREAK_MIN_CHARS });
  const pieces: string[] = []; for (const ch of long.match(/.{1,7}/gs)!) pieces.push(...b.push(ch)); pieces.push(...b.finish());
  assert.equal(pieces.join(''), long, 'nothing lost or doubled');
  assert.equal(pieces[0], 'A minor chord sounds sadder because its middle note is lower,');
  assert.equal(b.firstCut, 'break');
  assert.equal(pieces[1], ' which narrows the gap to the root; our ears hear that as tension. ', 'only the first piece is cut early; later pieces are whole sentences');
  // Too early a break ("Well,") and a time ("3:30") are not breaks; a short first sentence still ends at its full stop.
  const c = new SpeechSegments(400, { firstBreakMinChars: FIRST_BREAK_MIN_CHARS });
  assert.deepEqual([...c.push('Well, it opens at 3:30 pm on weekdays, and later on Fridays. More.'), ...c.finish()][0], 'Well, it opens at 3:30 pm on weekdays,');
  const d = new SpeechSegments(400, { firstBreakMinChars: FIRST_BREAK_MIN_CHARS });
  assert.deepEqual(d.push('Fifty-six. '), ['Fifty-six. ']); assert.equal(d.firstCut, 'sentence');
  // Without the option nothing changes (the bound mode older tests rely on).
  const e = new SpeechSegments(400); assert.deepEqual([...e.push(long), ...e.finish()].length, 2);
  // The thinking-only check is the light and thinking sentences, each thinking one after a light one.
  const part = speedScriptPart('thinking'); assert.equal(part.length, 10); part.forEach((t, i) => assert.equal(t.kind, i % 2 ? 'thinking' : 'light'));
});

/* ── C3 and C4: the heartbeat ── */
function fakeClock(start = 1_000_000_000_000) {
  let t = start, seq = 0; const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: HeartbeatClock = { now: () => t, set: (fn, ms) => { const id = ++seq; timers.set(id, { at: t + ms, fn }); return id; }, clear: id => { timers.delete(id as number); } };
  const advance = async (ms: number) => { const end = t + ms; for (;;) { const next = [...timers.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; t = Math.max(t, next[1].at); timers.delete(next[0]); next[1].fn(); await new Promise(r => setImmediate(r)); } t = end; };
  return { clock, advance, sleep: (ms: number) => { t += ms; }, now: () => t };
}
await provesAsync({ ...C, id: 'v6874.close.c3_a_three_minute_sleep_is_a_wake_beat', sourceRef: 'standing/heartbeat.createHeartbeat look() (gap since the last look), nudge()' }, async () => {
  const f = fakeClock(); let saved: HeartbeatState | null = null; const beats: Array<{ reason: BeatReason; at: number }> = [];
  const hb = createHeartbeat({ clock: f.clock, load: async () => saved, save: s => { saved = s; }, beat: reason => { beats.push({ reason, at: f.now() }); } });
  await hb.start(); await f.advance(5 * 60_000);
  // Ty's run: the Mac slept about three minutes from the Apple menu, just after a tick; the overdue tick fires at wake.
  // The old rule (a 60 s tick more than two minutes late) saw 180 − 60 = 120 s: not a wake, and no timer was due.
  const n = beats.length; f.sleep(3 * 60_000); await f.advance(1);
  await f.advance(TICK_MS);
  assert.equal(beats.length, n + 1); assert.equal(beats.at(-1)!.reason, 'wake');
  assert.ok(saved!.gapMs! > WAKE_GAP_MS && saved!.gapMs! >= 3 * 60_000 - TICK_MS, 'the gap that made it is kept');
  // A hidden page whose timers run once a minute is never a wake.
  const m = beats.length; for (let i = 0; i < 4; i++) { f.sleep(60_000 - TICK_MS); await f.advance(TICK_MS); }
  assert.equal(beats.length, m, 'a once-a-minute page is not asleep');
  // Coming back into view looks at once, without waiting for the next tick.
  f.sleep(150_000); hb.nudge(); await tick();
  assert.equal(beats.at(-1)!.reason, 'wake'); assert.ok(f.now() - beats.at(-1)!.at < TICK_MS);
  await f.advance(BEAT_EVERY_MS); assert.equal(beats.at(-1)!.reason, 'timer', 'the timer still beats every 15 minutes');
  hb.stop();
});
await provesAsync({ ...C, id: 'v6874.close.c4_the_beat_is_saved_before_its_reads_so_a_counted_beat_is_the_last_beat', sourceRef: 'standing/heartbeat beat(): save → d.beat' }, async () => {
  const f = fakeClock(); const order: string[] = []; let saved: HeartbeatState | null = { lastBeatAt: f.now() - 60_000, lastReason: 'timer', beats: 9 };
  let reads!: () => void;
  const hb = createHeartbeat({ clock: f.clock, load: async () => saved, save: s => { order.push(`save:${s.lastReason}`); saved = s; },
    beat: reason => { order.push(`beat:${reason}`); return new Promise<void>(r => { reads = r; }); } });
  const started = hb.start(); await tick();
  assert.deepEqual(order, ['save:start-up', 'beat:start-up'], 'saved first: whoever sees the beat counted sees it as the last beat');
  assert.deepEqual([saved!.lastReason, saved!.beats], ['start-up', 10], 'while the slow reads still run');
  reads(); await started; hb.stop();
});

/* ── Ty's answer 2: a spoken yes quits only within about 15 s ── */
await provesAsync({ ...C, id: 'v6874.close.answer2_a_yes_quits_only_within_about_15_seconds', sourceRef: 'standing/macTurn.withMacSense QUIT_YES_WINDOW_MS; scripts/tai-standing/quitApp QUIT_APPROVAL_MS' }, async () => {
  let t = 5_000_000; const calls: string[] = [];
  setStandingTransportForTests((async (input: RequestInfo | URL) => { const p = String(input).replace('/launcher/tai/standing/', ''); calls.push(p);
    const v = p === 'quit/ask' ? { ok: true, approvalId: 'quit-1', app: 'Notes', expiresAt: t + 15_000 } : p === 'quit/confirm' ? { ok: true, app: 'Notes', quit: true } : { ok: true };
    return Response.json(v); }) as typeof fetch);
  resetMacTurnForTests();
  const inner = { source: 'qwen-apple', label: 'x', respond: async (s: string) => `model: ${s}` } as unknown as TaiResponder;
  const r = withMacSense(inner, { now: () => t });
  const ctx = (): TaiResponderContext => ({ turnIndex: 1, currentTurnId: `t${Math.random()}`, sessionId: 's1' });
  assert.equal(QUIT_YES_WINDOW_MS, 15_000);
  await r.respond('Quit Notes', ctx()); t += 16_000;
  assert.match(await r.respond('yes', ctx()), /^That yes came too late for me to quit Notes\./);
  assert.ok(!calls.includes('quit/confirm'), 'nothing is quit'); await sleep(5); assert.ok(calls.includes('quit/decline'));
  await r.respond('Quit Notes', ctx()); t += 20_000;
  assert.equal(await r.respond('no', ctx()), "Okay, I'll leave Notes open.", 'a no needs no window');
  await r.respond('Quit Notes', ctx()); t += 8_000;
  assert.equal(await r.respond('yes', ctx()), 'Notes has quit.', 'within the window: quit');
  setStandingTransportForTests(null);
});

/* ── Ty's answer 5: the note runs under "warning" and waits only under "critical"; Qwen's work keeps waiting ── */
await provesAsync({ ...C, id: 'v6874.close.answer5_the_note_waits_only_under_critical', sourceRef: 'standing/client.governorAllowsIdle(kind) / idleKindOf' }, async () => {
  let level = 'warning';
  setStandingTransportForTests((async () => Response.json({ level, since: 0, readAt: 0, acts: {} })) as typeof fetch);
  resetStandingClientForTests();
  assert.equal(idleKindOf('handover-note'), 'apple'); assert.equal(idleKindOf('web-lookup'), 'idle');
  governorAllowsIdle(); await sleep(5);
  assert.equal(governorAllowsIdle(Date.now(), 'apple'), true, 'warning: the note runs'); assert.equal(governorAllowsIdle(Date.now(), 'idle'), false, 'warning: Qwen’s work waits');
  level = 'critical'; resetStandingClientForTests(); governorAllowsIdle(); await sleep(5);
  assert.equal(governorAllowsIdle(Date.now(), 'apple'), false, 'critical: the note waits too');
  setStandingTransportForTests(null); resetStandingClientForTests();
});

/* ── R3: Ty's own Say is counted like every line TAI speaks up with ── */
await provesAsync({ ...C, id: 'v6874.close.r3_a_say_automation_is_counted_as_you_set_it', sourceRef: 'standing/live.countSaid ← TaiAppHost trigger runner say' }, async () => {
  const counts: string[] = [], notes: Array<{ why: string }> = [];
  await countSaid('Stretch your legs', 'spoken', { count: n => counts.push(n), note: async n => { notes.push(n); } });
  // Ty's 11-22 ruling (v6.8.8 decision 6): what she shows or says reads TIA.
  assert.deepEqual(counts, ['spoke']); assert.equal(notes[0]!.why, 'TIA said this: you set it', 'the probe reads this reason (onit-b whyKind setByTy)');
  await countSaid('Stretch', 'stopped', { count: n => counts.push(n), note: async n => { notes.push(n); } });
  await countSaid('Stretch', 'unavailable', { count: n => counts.push(n), note: async n => { notes.push(n); } });
  assert.deepEqual(counts, ['spoke', 'droppedByStop']); assert.equal(notes.length, 1, 'only a line really spoken is noted as said');
});

/* ── J1 (the last corrective): "Rewrite now" never waits behind TAI's own note pass; a waiting job says why ── */
await provesAsync({ ...C, id: 'v6874.close.j1_rewrite_now_is_never_held_by_tais_own_note_pass', sourceRef: 'jobs/queue pump (rule 6: putBackFor) ← memory/handoverNote.scheduleHandoverNote (TAI’s own pass, then { asked })' }, async () => {
  const { q } = queueFixture();
  // TAI's own pass after a conversation: it holds the heavy slot while it waits for the noticer to be idle. With a voice
  // conversation open the noticer is "active", so that wait (noticerIdle) runs its full five minutes: here, until aborted.
  const ownSeen: string[] = [];
  const own = scheduleHandoverNote({ jobs: q, list: async () => [], get: async () => null, put: async (n: unknown) => n, decide: null,
    idle: (signal?: AbortSignal) => new Promise<boolean>(res => { signal?.addEventListener('abort', () => { ownSeen.push(String(signal.reason)); res(false); }, { once: true }); }) } as never);
  own.catch(() => undefined);
  const byOrigin = (o: Job['origin']) => q.jobs().find(x => x.kind === 'handover-note' && x.origin === o);
  // v6.8.8 Gate A2 (A2-7): it says what it waits for (was "Waiting until the Mac is idle." under "Writing my note for next time").
  assert.deepEqual([byOrigin('heartbeat')!.state, byOrigin('heartbeat')!.title, byOrigin('heartbeat')!.progress], ['running', 'My note for next time', "Waiting for the last conversation's summary to be saved."], 'TAI’s own pass is running, and only waiting, and says what for');
  // Ty presses "Rewrite now" (TaiHandoverNote: no idle wait). Before J1 it sat "Waiting" with no reason for up to five minutes.
  const asked = scheduleHandoverNote({ jobs: q, asked: true, list: async () => [], get: async () => null, put: async (n: unknown) => n, decide: null, idle: async () => undefined } as never);
  const mine = byOrigin('conversation')!;
  assert.equal(mine.state === 'running' || mine.state === 'done', true, `Ty’s job starts at once (was: ${mine.state} · ${mine.progress || 'no reason'})`);
  const theirs = byOrigin('heartbeat')!;
  assert.deepEqual([theirs.state, theirs.waitReason, theirs.progress, ownSeen], ['queued', 'heavy-job', WAIT_LINE.heavyJob('My note for next time'), [PUT_BACK_FOR_OWNER]], 'TAI’s own pass is stopped and put back, and says why it waits');
  assert.equal((await asked)?.by, 'template', 'Ty’s note is written');
  await tick(); assert.equal(byOrigin('conversation')!.state, 'done');
});

await provesAsync({ ...C, id: 'v6874.close.j1_a_waiting_job_says_why_it_waits_and_the_store_keeps_it', sourceRef: 'jobs/queue waiting() → Job.waitReason + progress → persist; TaiJobs line = state word · progress' }, async () => {
  let t = 1_000_000; const timers: Array<{ at: number; fn: () => void; id: number }> = []; let seq = 0, idleOk = false; const rows: Job[] = [];
  const q = createJobQueue({ now: () => t, set: (fn, ms) => { const id = ++seq; timers.push({ at: t + ms, fn, id }); return id; }, clear: id => { const i = timers.findIndex(x => x.id === id); if (i >= 0) timers.splice(i, 1); },
    persist: j => { rows.push(j); }, mayStartIdle: () => idleOk });
  const advance = (ms: number) => { t += ms; for (const x of timers.filter(x => x.at <= t).sort((a, b) => a.at - b.at)) { timers.splice(timers.indexOf(x), 1); x.fn(); } };
  const why = (id: string) => { const j = q.get(id)!; return [j.state, j.waitReason ?? null, j.progress]; };
  const a = work('a'), b = work('b'), h = work('h');
  const ja = q.submit({ kind: 'k', title: 'Looking up ferry times', origin: 'conversation', heavy: true }, a.run);
  const jb = q.submit({ kind: 'k', title: 'Second', origin: 'conversation', heavy: true }, b.run);
  assert.deepEqual(why(jb.job.id), ['queued', 'heavy-job', 'Waiting for “Looking up ferry times” to finish.'], 'behind another heavy job, named');
  q.turnBegan('t1');
  assert.deepEqual([why(ja.job.id), why(jb.job.id)], [['queued', 'turn', WAIT_LINE.turn], ['queued', 'turn', WAIT_LINE.turn]], 'while Ty or TAI talks (the running one is put back too)');
  q.turnEnded('t1');
  assert.deepEqual(why(jb.job.id), ['queued', 'quiet', WAIT_LINE.quiet], 'a moment after Ty spoke');
  advance(IDLE_AFTER_TURN_MS);
  assert.deepEqual([why(ja.job.id), why(jb.job.id)], [['running', null, ''], ['queued', 'heavy-job', 'Waiting for “Looking up ferry times” to finish.']], 'running: its reason is gone; the other names it again');
  a.release(); await ja.done; await tick();
  assert.deepEqual(why(jb.job.id), ['running', null, '']);
  b.release(); await jb.done;
  const jh = q.submit({ kind: 'handover-note', title: 'Writing my note for next time', origin: 'heartbeat', heavy: true }, h.run);
  assert.deepEqual(why(jh.job.id), ['queued', 'idle', WAIT_LINE.idle], 'TAI’s own work waits for the Mac to be idle');
  idleOk = true; advance(15_000);
  assert.equal(q.get(jh.job.id)!.state, 'running'); h.release(); await jh.done;
  assert.ok(rows.some(r => r.id === jb.job.id && r.waitReason === 'quiet'), 'every reason reaches the row the launcher keeps (the probe reads it)');
});

finishEvidenceSuite('v6.8.7.4 the close — C1 jobs, C2 voice start, C3/C4 heartbeat, answers 2 and 5, R3, J1');
