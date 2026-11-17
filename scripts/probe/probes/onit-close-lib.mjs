// v6.8.7.4 the close (`onit-close`) — only what the final corrections touch. Four parts Ty runs alone, each with its own
// receipt; together under 15 minutes of his time:
//   onit-close-speed (thinking turns only: C2) · onit-close-jobs (C1) · onit-close-heartbeat (C3, C4, R1–R3) · onit-close-week
// The parts that passed on 940bfee and that these corrections do not touch are not run again (CORRECTIONS_FINAL.md says
// which and why). Same method as onit-a and onit-b: LocAI's own records are read from the running launcher on loopback, and a
// step returns a status, a code and numbers or true/false only. Never posted: conversation text, the note's text, app names.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { kindStep } from './onit-a-lib.mjs';
import { ownerPart, askOwner, FM_PATHS } from './onit-a-parts-lib.mjs';
import { loadScript, readTurns, scriptTurns } from './onit-lib.mjs';
import { ownerStart, replied, heartbeatMetrics, whyKind } from './onit-b-lib.mjs';
import { median } from '../../tai-store/turn-measures.mjs';

const nowOf = (ctx) => (ctx.now ?? Date.now)();
const sleepOf = (ctx) => ctx.sleep ?? realSleep;
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
/** R2: a bounded wait that says what it is waiting for when it starts and at least every 30 s. */
export async function waitFor(ctx, what, limitMs, check, everyMs = ctx.pollMs ?? 2000) {
  const t0 = nowOf(ctx); let nextSay = 0, last = null;
  for (;;) {
    const waited = nowOf(ctx) - t0;
    last = await check();
    if (last?.ok) return { ...last, waitedMs: waited };
    if (waited >= limitMs) return { ...(last ?? {}), ok: false, waitedMs: waited };
    if (waited >= nextSay) { say(ctx, `Waiting for ${what} (${Math.round(waited / 1000)} s so far, giving up after ${Math.round(limitMs / 1000)} s).`); nextSay += ctx.sayEveryMs ?? 30_000; }
    await sleepOf(ctx)(everyMs);
  }
}

/* ── part: onit-close-speed (C2) ── */
export const ASK_CLOSE_SPEED = 'Thinking turns (about two minutes): in LocAI open Decision Lab → TAI\'s models → Health. On the "Feels fast" card press "Thinking turns only". TAI answers ten fixed questions out loud (five short ones, each followed by a harder one); after each answer begins he stops and goes on by himself. Don\'t talk over him. Wait until the card says "Done".';
/** The speed part's light and thinking sentences, in order (the Health button's "Thinking turns only"). */
export const thinkingScript = (root) => loadScript(root).filter((t) => t.part === 'speed' && (t.kind === 'light' || t.kind === 'thinking'));
export async function closeThinkingStep(ctx) {
  const p = await ownerPart(ctx, 'close-thinking', ctx.askText ?? ASK_CLOSE_SPEED); if (p.out) return p.out;
  const script = ctx.script ?? thinkingScript(ctx.root);
  const r = await kindStep({ ...ctx, script }, 'thinking');
  const read = await readTurns(ctx);
  if (!read.notRun && r.metrics) {
    const found = scriptTurns(read.turns, script, p.since).map((t) => t.record);
    const starts = found.map((x) => x.stages?.turnStart ?? x.at).filter(Number.isFinite), ends = found.map((x) => x.stages?.turnEnd).filter(Number.isFinite);
    if (starts.length && ends.length) r.metrics.checkDurationMs = Math.round(Math.max(...ends) - Math.min(...starts));
    // C2: on Qwen's thinking turns, how the first piece the voice was asked to say was cut, and its size.
    const q = found.filter((x) => x.answeredBy === 'qwen' && x.voiceStart);
    r.metrics.qwenFirstCutBreak = q.filter((x) => x.voiceStart.firstCut === 'break').length;
    r.metrics.qwenFirstCutSentence = q.filter((x) => x.voiceStart.firstCut === 'sentence').length;
    put(r.metrics, 'qwenFirstPieceCharsMedian', median(q.map((x) => x.voiceStart.firstSentenceChars)));
    put(r.metrics, 'qwenWordsToVoiceMedianMs', median(q.map((x) => x.voiceStart.wordsToRequestMs)));
    r.metrics.rereadLastRun = p.reread;
  }
  return r;
}

/* ── part: onit-close-jobs (C1) ──
 *  The job: TAI's note for next time, which Ty asks for with "Rewrite now" (a job he asked for: heavy, Apple's on-device
 *  model, long enough to talk over). No web lookup (Ty's decision: a quick lookup is never a job). The rule under test: a
 *  turn holds the job (it stops, or waits to start) and the job resumes afterwards and is delivered; only "never mind" and
 *  Stop end one. Counts from the jobs table and the turn records only; the note's text is never read. */
export const ASK_CLOSE_JOBS = 'Jobs (about two minutes). Turn the Desk Lab off and start a voice conversation with TAI. Open TAI\'s Memory, find "TAI\'s note for next time" and press "Rewrite now", and straight away say out loud: "What time is it?". TAI answers the time; the note waits while you talk and carries on afterwards. Then wait, without talking: TAI says when the note is written ("About writing my note for next time: …"), or it appears as a card in Today.';
export const NOTE_KIND = 'handover-note';
const TIME_ASK = /\bwhat time is it\b/i;
/** Pure: the jobs part's numbers. `jobs`: rows created since the part began; `records`: turn records since then. */
export function closeJobsMetrics(jobs, records) {
  const js = (Array.isArray(jobs) ? jobs : []).filter((j) => j && j.kind === NOTE_KIND && j.origin === 'conversation').sort((a, b) => a.createdAt - b.createdAt);
  const job = js.at(-1) ?? null;
  const rs = (Array.isArray(records) ? records : []).filter(Boolean).sort((a, b) => a.at - b.at);
  const startOf = (r) => r.stages?.turnStart ?? r.stages?.speechEnd ?? r.at, endOf = (r) => r.stages?.turnEnd ?? startOf(r);
  const during = job ? rs.filter((r) => startOf(r) <= (job.endedAt ?? Infinity) && endOf(r) >= job.createdAt) : [];
  const m = {
    jobsAsked: js.length, jobFound: !!job,
    jobDone: job?.state === 'done', jobFailed: job?.state === 'failed', jobCancelled: job?.state === 'cancelled', jobStillOpen: !!job && ['queued', 'running', 'waiting-on-you'].includes(job.state),
    jobHeld: Math.max(0, Math.round(num(job?.held) ?? 0)), jobDelivered: !!job && (job.delivered === 'spoken' || job.delivered === 'board'),
    jobDeliveredSpoken: job?.delivered === 'spoken', jobDeliveredBoard: job?.delivered === 'board',
    jobCancelledNeverMind: job?.state === 'cancelled' && job.why === 'never-mind', jobCancelledByStop: job?.state === 'cancelled' && job.why === 'owner-stop',
    turnsDuringJob: during.length, turnsDuringJobAnswered: during.filter(replied).length,
    timeAskFound: rs.some((r) => TIME_ASK.test(String(r.text?.prompt ?? ''))), timeAskDuringJob: during.some((r) => TIME_ASK.test(String(r.text?.prompt ?? ''))),
    turns: rs.length,
  };
  put(m, 'jobMs', job?.endedAt != null && job.createdAt != null ? job.endedAt - job.createdAt : null);
  put(m, 'jobRanMs', job?.endedAt != null && job.startedAt != null ? job.endedAt - job.startedAt : null);
  return m;
}
export function closeJobsVerdict(m) {
  if (!m.jobFound) return { status: 'not-run', code: m.timeAskFound ? 'NO_NOTE_JOB_FOUND' : 'NO_JOB_TURNS_FOUND' };
  if (m.jobCancelled && !m.jobCancelledNeverMind && !m.jobCancelledByStop) return { status: 'fail', code: 'A_TURN_ENDED_THE_JOB' };
  if (m.jobCancelled) return { status: 'not-run', code: m.jobCancelledByStop ? 'STOPPED_BY_TY' : 'CANCELLED_BY_NEVER_MIND' };
  if (m.jobFailed) return { status: 'fail', code: 'JOB_FAILED' };
  if (m.jobStillOpen) return { status: 'fail', code: m.jobHeld ? 'HELD_AND_NEVER_RESUMED' : 'JOB_NEVER_FINISHED' };
  if (!m.jobDelivered) return { status: 'fail', code: 'RESULT_NOT_DELIVERED' };
  if (m.turnsDuringJobAnswered < m.turnsDuringJob) return { status: 'fail', code: 'TURN_DURING_JOB_UNANSWERED' };
  if (!m.turnsDuringJob || !m.jobHeld) return { status: 'not-run', code: 'JOB_ENDED_BEFORE_A_TURN' };
  return { status: 'pass', code: m.jobDeliveredSpoken ? 'HELD_RESUMED_AND_SAID' : 'HELD_RESUMED_AND_ON_THE_BOARD' };
}
const jobsSince = async (ctx, since, open = false) => { const r = await launcher(ctx, `/tai/activity/jobs?limit=100${open ? '&open=1' : ''}`); return r.ok && Array.isArray(r.body?.jobs) ? r.body.jobs.filter((j) => Number(j.createdAt) >= since) : r.notRunning ? null : []; };
export async function closeJobsStep(ctx) {
  const p = await ownerStart(ctx, 'close-jobs', ASK_CLOSE_JOBS); if (p.out) return p.out;
  const extra = { waitedForJobMs: 0, waitedForDeliveryMs: 0, rereadLastRun: p.reread };
  if (!p.reread) {
    // R2: the job's end (bounded), then its delivery (TAI waits for a quiet moment to say it; bounded).
    const end = await waitFor(ctx, 'TAI\'s note to be written', ctx.jobWaitMs ?? 180_000, async () => {
      const js = await jobsSince(ctx, p.since); if (js == null) return { ok: true, gone: true };
      const notes = js.filter((j) => j.kind === NOTE_KIND && j.origin === 'conversation');
      return { ok: notes.length > 0 && notes.every((j) => !['queued', 'running', 'waiting-on-you'].includes(j.state)) };
    });
    extra.waitedForJobMs = Math.round(end.waitedMs);
    const said = await waitFor(ctx, 'TAI to say the note is written (or put it on Today)', ctx.deliveryWaitMs ?? 75_000, async () => {
      const js = await jobsSince(ctx, p.since); if (js == null) return { ok: true };
      const done = js.filter((j) => j.kind === NOTE_KIND && j.origin === 'conversation' && j.state === 'done');
      return { ok: !done.length || done.every((j) => j.delivered === 'spoken' || j.delivered === 'board') };
    });
    extra.waitedForDeliveryMs = Math.round(said.waitedMs);
  }
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const jobs = await jobsSince(ctx, p.since);
  if (jobs == null) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  const m = { ...closeJobsMetrics(jobs, read.turns.filter((r) => r.at >= p.since)), ...extra };
  return { ...closeJobsVerdict(m), metrics: m };
}

/* ── part: onit-close-heartbeat (C3, C4, R1–R3) ──
 *  Step 1 asks once for two things, so their waits overlap: a Say automation three minutes ahead, then a restart of LocAI.
 *  The start-up beat must follow (C4: and be the last beat), then the Say must be spoken and counted (R3). Step 3 is the
 *  sleep (C3). Mail is left out: it needs Mail switched on for the brief (R5), which this close does not test. */
export const ASK_CLOSE_START = 'Heartbeat, step 1 (about three minutes). First, in LocAI open Automations and make a "Say" automation (any short words) for THREE minutes from now, once, and turn it on. Then quit LocAI completely and start it again (open the app and its window). Answer y when LocAI\'s window is back. Then leave LocAI open and don\'t talk to TAI: a start-up beat comes about 30 seconds after LocAI opens, and TAI says your words when they are due.';
export const ASK_CLOSE_WAKE = 'Heartbeat, step 2 (about three and a half minutes): put the Mac to sleep from the Apple menu and leave it asleep for about TWO AND A HALF minutes (LocAI sees a wake when its clock has not ticked for more than 100 seconds). Wake it, log in, then answer y here. This probe sleeps too, which is fine.';
const STATE = '/tai/standing/state';
const readState = async (ctx) => { const r = await launcher(ctx, STATE); return r.notRunning ? { notRunning: true } : r.ok && r.body && typeof r.body === 'object' && r.body.heartbeat ? { state: r.body } : { bad: r.status || 'ERROR' }; };
const cnt = (s, k) => Math.max(0, Math.round(num(s?.counts?.[k]) ?? 0));
const rise = (now, before, k) => cnt(now, k) - cnt(before, k);
let closeBase = null;   // the state before step 1 (the speak step's baseline and the notification step's)
export const resetCloseForTests = () => { closeBase = null; };
async function ownerAsk(ctx, question) {
  const s = await readState(ctx);
  if (s.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (s.bad) return { out: { status: 'fail', code: `STATE_HTTP_${s.bad}` } };
  if (!ctx.ask) return { out: { status: 'not-run', code: 'OWNER_CHECK_NEEDED' } };
  const a = String(await askOwner(ctx, `${question} Answer y when it is done, or s to skip.`) ?? '').trim().toLowerCase();
  if (!yes(a)) return { out: { status: 'not-run', code: 'OWNER_SKIPPED' } };
  return { before: s.state, askedAt: nowOf(ctx) };
}
const stateCheck = (ctx, until) => async () => { const s = await readState(ctx); return s.state ? { ok: until(s.state), state: s.state } : { ok: false }; };
/** C4: the start-up beat, counted and recorded as the last beat (the state is now written before the count). */
export async function closeStartStep(ctx) {
  const a = await ownerAsk(ctx, ASK_CLOSE_START); if (a.out) return a.out;
  closeBase = { state: a.before, askedAt: a.askedAt };
  const back = await waitFor(ctx, 'LocAI to come back', ctx.restartWaitMs ?? 120_000, stateCheck(ctx, () => true));
  if (!back.ok) return { status: 'not-run', code: 'LOCAI_NOT_BACK', metrics: { comeBackWaitedMs: Math.round(back.waitedMs) } };
  const r = await waitFor(ctx, 'the start-up beat', ctx.beatWaitMs ?? 90_000, stateCheck(ctx, (s) => rise(s, a.before, 'beatsStartUp') > 0));
  const m = { ...heartbeatMetrics(r.state, nowOf(ctx)), startUpBeatsRose: r.state ? rise(r.state, a.before, 'beatsStartUp') : 0, beatWaitedMs: Math.round(r.waitedMs) };
  if (!r.ok) return { status: 'fail', code: 'START_UP_BEAT_NOT_SEEN', metrics: m };
  return m.lastReasonStartUp ? { status: 'pass', code: 'START_UP_BEAT_SEEN', metrics: m } : { status: 'fail', code: 'LAST_BEAT_REASON_NOT_START_UP', metrics: m };
}
/** R3: Ty's own Say automation is spoken and counted ("spoke", and a board note "TAI said this: you set it"). No question. */
export async function closeSpeakStep(ctx) {
  if (!closeBase) return { status: 'not-run', code: 'STEP_1_NOT_RUN' };
  const limit = Math.max(30_000, (ctx.speakByMs ?? 300_000) - (nowOf(ctx) - closeBase.askedAt));   // about five minutes after step 1 was asked
  const before = closeBase.state, wasSetByTy = heartbeatMetrics(before).whySetByTy;
  const r = await waitFor(ctx, 'TAI to say your Say automation', limit, stateCheck(ctx, (s) => rise(s, before, 'spoke') > 0 && heartbeatMetrics(s).whySetByTy > wasSetByTy));
  const cur = r.state ?? before, now = heartbeatMetrics(cur, nowOf(ctx));
  const m = { spokeRose: rise(cur, before, 'spoke'), boardedRose: rise(cur, before, 'boarded'), droppedByStopRose: rise(cur, before, 'droppedByStop'), setByTyRose: now.whySetByTy - wasSetByTy, waitedMs: Math.round(r.waitedMs), spoke: now.spoke, whySetByTy: now.whySetByTy };
  if (r.ok) return { status: 'pass', code: 'SAY_AUTOMATION_SPOKEN_AND_COUNTED', metrics: m };
  if (m.droppedByStopRose > 0) return { status: 'not-run', code: 'STOPPED_BY_TY', metrics: m };
  return { status: 'fail', code: m.spokeRose > 0 ? 'SPOKEN_WITHOUT_YOU_SET_IT' : 'SAY_AUTOMATION_NOT_COUNTED', metrics: m };
}
/** C3: a wake beat after a sleep from the Apple menu, with the gap that made it. */
export async function closeWakeStep(ctx) {
  const a = await ownerAsk(ctx, ASK_CLOSE_WAKE); if (a.out) return a.out;
  const r = await waitFor(ctx, 'the wake beat', ctx.wakeWaitMs ?? 120_000, stateCheck(ctx, (s) => rise(s, a.before, 'beatsWake') > 0));
  const cur = r.state ?? a.before;
  const m = { ...heartbeatMetrics(cur, nowOf(ctx)), wakeBeatsRose: rise(cur, a.before, 'beatsWake'), anyBeatRose: ['beatsWake', 'beatsTimer', 'beatsStartUp'].some((k) => rise(cur, a.before, k) > 0), beatWaitedMs: Math.round(r.waitedMs) };
  put(m, 'wakeGapMs', num(cur?.heartbeat?.gapMs));
  return r.ok ? { status: 'pass', code: m.lastReasonWake ? 'WAKE_BEAT_SEEN' : 'WAKE_BEAT_SEEN_NOT_LAST', metrics: m } : { status: 'fail', code: 'WAKE_BEAT_NOT_SEEN', metrics: m };
}
export const ASK_CLOSE_NOTIFICATION = 'Heartbeat, step 3 (under a minute): if a TAI notification appeared during this part (the banner, or in Notification Centre), click it so LocAI opens Today, then answer y. If none appeared, answer n.';
export async function closeNotificationStep(ctx) {
  const s0 = await readState(ctx);
  if (s0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s0.bad) return { status: 'fail', code: `STATE_HTTP_${s0.bad}` };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const baseline = closeBase?.state ?? s0.state;
  const a = String(await askOwner(ctx, `${ASK_CLOSE_NOTIFICATION} (y, n, or s to skip)`) ?? '').trim().toLowerCase();
  const shown = rise(s0.state, baseline, 'notificationsShown');
  const m = { notificationsShownThisRun: Math.max(0, shown), notificationsShown: cnt(s0.state, 'notificationsShown'), notificationsOpened: cnt(s0.state, 'notificationsOpened'), notificationsOpenedRose: 0 };
  if (!yes(a)) return { status: 'not-run', code: a === 'n' || a === 'no' ? 'NO_NOTIFICATION_SHOWN' : 'OWNER_SKIPPED', metrics: m };
  if (shown <= 0) return { status: 'not-run', code: 'NO_NOTIFICATION_SHOWN', metrics: m };
  const open0 = cnt(s0.state, 'notificationsOpened');
  const r = await waitFor(ctx, 'LocAI to count the click', ctx.openWaitMs ?? 15_000, stateCheck(ctx, (x) => cnt(x, 'notificationsOpened') > open0));
  m.notificationsOpenedRose = r.state ? Math.max(0, cnt(r.state, 'notificationsOpened') - open0) : 0;
  return r.ok ? { status: 'pass', code: 'NOTIFICATION_OPENED_TODAY', metrics: m } : { status: 'fail', code: 'NOTIFICATION_CLICK_NOT_COUNTED', metrics: m };
}
export { whyKind };

/* ── part: onit-close-week (C6): one on-device `fm respond` call, report only ──
 *  Apple refuses its private cloud to `fm` unless the Terminal app runs it ("Private Cloud Compute is not available in
 *  this context. Please use the Terminal app."), so the shortcut stays the route and this step no longer asks for it. One
 *  call to the on-device model with LocAI's own fixed sentence; never Ty's words. */
export const FM_SENTENCE = 'In one short sentence, what colour is a clear daytime sky?';
const firstLine = (x) => String(x ?? '').split('\n').map((l) => l.trim()).find(Boolean)?.slice(0, 160) ?? '';
const runOnce = (cmd, args, ms) => new Promise((resolve) => {
  const t0 = Date.now(); let out = '', err = '', done = false, child;
  const end = (code, extra = {}) => { if (done) return; done = true; clearTimeout(timer); resolve({ ms: Date.now() - t0, code, chars: out.trim().length, stderrFirst: firstLine(err), ...extra }); };
  const timer = setTimeout(() => { try { child?.kill('SIGKILL'); } catch { /* gone */ } end('TIMEOUT'); }, ms);
  try {
    child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { if (out.length < 1 << 20) out += d; }); child.stderr.on('data', (d) => { if (err.length < 1 << 16) err += d; });
    child.on('error', (e) => end(e?.code === 'ENOENT' ? 'ENOENT' : 'SPAWN_FAILED', { errno: String(e?.code ?? 'unknown') }));
    child.on('close', (code, signal) => end(Number.isInteger(code) ? code : 'KILLED', signal ? { signal: String(signal) } : {}));
  } catch (e) { end('SPAWN_FAILED', { errno: String(e?.code ?? 'unknown') }); }
});
export async function fmOnDeviceStep(ctx) {
  if ((ctx.platform ?? process.platform) !== 'darwin' && !ctx.fmRun) return { status: 'not-run', code: 'PLATFORM' };
  const fm = ctx.fmRun ? 'fm' : FM_PATHS.find((x) => existsSync(x)) ?? 'fm';
  const r = await (ctx.fmRun ?? runOnce)(fm, ['respond', FM_SENTENCE], ctx.fmTimeoutMs ?? 60_000);
  const m = { calls: 1, answered: r.code === 0 && r.chars > 0, exit: typeof r.code === 'number' ? r.code : -1, timedOut: r.code === 'TIMEOUT', fmAtUsrBin: fm === '/usr/bin/fm' };
  put(m, 'ms', r.ms); put(m, 'answerChars', r.chars);
  const detail = { end: typeof r.code === 'number' ? `exit ${r.code}` : String(r.code), ...(r.errno ? { errno: r.errno } : {}), ...(r.signal ? { signal: r.signal } : {}), ...(r.stderrFirst ? { stderr: r.stderrFirst } : {}) };
  if (r.code === 'ENOENT') return { status: 'not-run', code: 'FM_NOT_FOUND', metrics: m, detail };
  return m.answered ? { status: 'pass', code: 'ON_DEVICE_ANSWERED', metrics: m } : { status: 'not-run', code: 'FM_DID_NOT_ANSWER', metrics: m, detail };
}
