// v6.8.7.4 Owner Checkpoint B (`onit-b`) — everything in `onit-a`, plus the standing layer: jobs, talking during a job, "never
// mind", a quit that asks first, the Mac sense, the governor, the heartbeat, Mail counts, speaking up, a notification.
// Nine parts Ty runs alone, each with its own receipt, each under about ten minutes (the check-up is the one over):
//   onit-b-speed · onit-b-spoken · onit-b-jobs · onit-b-mac · onit-b-heartbeat · onit-b-continuity · onit-b-desk · onit-b-checkup · onit-b-week
// Same method as onit-a (onit-a-parts-lib.mjs): LocAI's own records are read from the running launcher on loopback, a
// record's text is compared to fixed sentences inside this file and never leaves it, and a step returns a status, a code and
// numbers or true/false only. NEVER posted: conversation text, app names, e-mail senders or subjects, calendar titles, note
// text. Counts, booleans and codes are the whole of what leaves a step. A step reports PASS only for what it saw happen.
//
// A part that drives turns never types over a reply or a warm read: before each sentence the part waits the way the speed
// check does (the previous reply over, Qwen's warm read done, then two seconds; `quietWait`). The one exception is on purpose,
// in the jobs part, where "never mind" follows a lookup at once.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launcher, sleep as realSleep } from './launcher-client.mjs';
import { readTurns, setScriptSince, lateRevisionCounts } from './onit-lib.mjs';
import { speedLightStep, continuityAskStep, askOwner, readMarkers, saveMarker } from './onit-a-parts-lib.mjs';
import { firstSoundMs, isLook, median } from '../../tai-store/turn-measures.mjs';

const nowOf = (ctx) => (ctx.now ?? Date.now)();
const sleepOf = (ctx) => ctx.sleep ?? realSleep;
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
const dir = (ctx) => join(ctx.root, '.locai', 'probe');
function readJson(ctx, name) { try { return JSON.parse(readFileSync(join(dir(ctx), name), 'utf8')); } catch { return {}; } }
function writeJson(ctx, name, v) { try { mkdirSync(dir(ctx), { recursive: true }); writeFileSync(join(dir(ctx), name), JSON.stringify(v)); } catch { /* the run still works; only "read again" loses it */ } }

/** A turn record got a reply: a first sound, or it was delivered (heard, or as text). */
export const replied = (r) => Number.isFinite(firstSoundMs(r)) || r?.outcome?.delivery === 'heard' || r?.outcome?.delivery === 'text-only';

/* ── the quiet wait: the speed check's pattern, seen from outside the page ──
 *  The speed check ends each reply, waits for the voice to stop and Qwen's warm read to finish, then two more seconds
 *  (speedScript.ts). From the launcher the same facts are: the newest turn record has ended, no new record and no new warm
 *  read (Qwen's prime counters) has appeared for `quietMs`. Bounded: after `quietTimeoutMs` it goes on and says so. */
export const QUIET_MS = 2000, QUIET_TIMEOUT_MS = 30_000;
export async function quietWait(ctx) {
  const quiet = ctx.quietMs ?? QUIET_MS, poll = ctx.quietPollMs ?? 500, limit = ctx.quietTimeoutMs ?? QUIET_TIMEOUT_MS, sleep = sleepOf(ctx);
  const t0 = nowOf(ctx); let sig = null, steady = t0;
  for (;;) {
    const [t, s] = await Promise.all([launcher(ctx, '/tai/telemetry/turns?limit=5'), launcher(ctx, '/tai/local/status')]);
    const t1 = nowOf(ctx);
    if (t.notRunning) return { waitedMs: t1 - t0, timedOut: false };
    const turns = Array.isArray(t.body?.turns) ? t.body.turns : [];
    const newest = turns.reduce((a, r) => (!a || r.at > a.at ? r : a), null);
    const p = s.body?.primeStats;
    const open = !!newest && !Number.isFinite(newest.stages?.turnEnd) && Number.isFinite(newest.stages?.turnStart) && t1 - newest.at < 60_000;
    const warming = newest?.qwen?.warmRead?.state === 'pending';
    const next = `${newest?.turnId ?? ''}|${newest?.stages?.turnEnd ?? ''}|${p?.asked ?? ''}|${p?.lastAt ?? ''}`;
    if (open || warming || next !== sig) { sig = next; steady = t1; }
    else if (t1 - steady >= quiet) return { waitedMs: t1 - t0, timedOut: false };
    if (t1 - t0 >= limit) return { waitedMs: t1 - t0, timedOut: true };
    await sleep(poll);
  }
}

/** Ask Ty to start a part that has steps. y: begin now (the marker is set to when he was asked). r: read the last run of this
 *  part again without doing it. s: skip. Same words and marker rule as onit-a's `ownerPart`. Returns { since, reread } or { out }. */
export async function ownerStart(ctx, part, question) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!ctx.ask) return { out: { status: 'not-run', code: 'OWNER_CHECK_NEEDED' } };
  const asked = nowOf(ctx), last = readMarkers(ctx)[part];
  const a = String(await askOwner(ctx, `${question} Answer y to begin${Number.isFinite(last) ? ', r to read the last run again without doing it,' : ''} or s to skip.`) ?? '').trim().toLowerCase();
  if (a === 'r' && Number.isFinite(last)) { setScriptSince(last); return { since: last, reread: true }; }
  if (!yes(a)) return { out: { status: 'not-run', code: 'OWNER_SKIPPED' } };
  saveMarker(ctx, part, asked); setScriptSince(asked);
  return { since: asked, reread: false };
}
/** One step of a part: wait until it is quiet, then ask Ty to do one thing and press y. `s` ends the part (what was recorded is still read). */
async function stepAsk(ctx, text, tally) {
  const q = await quietWait(ctx);
  tally.quietWaits++; tally.quietWaitedMs += q.waitedMs; if (q.timedOut) tally.quietTimedOut++;
  const a = String(await askOwner(ctx, `${text} Press y when it is done, or s to stop here.`) ?? '').trim().toLowerCase();
  return yes(a);
}
const newTally = () => ({ quietWaits: 0, quietWaitedMs: 0, quietTimedOut: 0 });
const tallyMetrics = (t) => ({ quietWaits: t.quietWaits, quietWaitedMs: Math.round(t.quietWaitedMs), quietTimedOut: t.quietTimedOut });

const words = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
/** Which of `list` a recognised prompt is: the same words, or most of them (the recogniser may drop or change one). */
export function matchSentence(prompt, list) {
  const p = words(prompt); if (!p.length) return null;
  let best = null;
  for (const s of list) { const w = words(s.text), hit = w.filter((x) => p.includes(x)).length, score = hit / Math.max(w.length, p.length); if (score >= 0.7 && (!best || score > best.score)) best = { id: s.id, score }; }
  return best?.id ?? null;
}

/* ── part: onit-b-speed (the onit-a speed part again, with the round-3 figures) ── */
export const ASK_SPEED_B = 'Speed check (about six minutes): in LocAI open Decision Lab → TIA\'s models → Health. On the "Feels fast" card press "Run the speed check". TIA starts answering fifteen questions out loud; after each answer begins she stops, waits for the voice and Qwen\'s warm read to finish, then two seconds, and goes on by herself. Don\'t talk over her. Wait until the card says "Done".';
/** The same step as onit-a-speed-light (same questions, same figures) with its own "read again" marker. */
export const speedBStep = (ctx) => speedLightStep({ ...ctx, part: 'b-speed', askText: ASK_SPEED_B });

/* ── part: onit-b-continuity (the onit-a part again, its own marker) ── */
export const ASK_CONTINUITY_B = 'Continuity check (three to eight minutes): in LocAI open Decision Lab → TIA\'s models → Health. On the "Feels fast" card press "Run the continuity check". TIA answers one question, the check ends that conversation, waits for TIA to write her note about it (the card says so; up to five minutes), then starts a second conversation with another question and ends that too. Wait until the card says "Done".';
export const continuityBStep = (ctx) => continuityAskStep({ ...ctx, part: 'b-continuity', askText: ASK_CONTINUITY_B });

/* ── part: onit-b-spoken ── */
export const SPOKEN_B = Object.freeze([
  { id: 'b1', text: 'What is that?' },
  { id: 'b2', text: 'What is the capital of France?' },
  { id: 'b3', text: 'I am thinking about moving my desk closer to the window, so what should I check first?' },
  { id: 'b4', text: 'Quit Notes' },
]);
export const QUIT_APP = 'Notes';
/** Ty's own sentences, counted: the four fixed ones, his answer to "what are you asking about?", and his "no". */
export const SPOKEN_B_UNITS = 6;
export const ASK_SPOKEN_B = `Spoken part (about six minutes). Turn the Desk Lab off. Start a new voice conversation with TIA (end the current one first if one is on). The part gives you one sentence at a time and holds the next until TIA has stopped speaking and her warm read is done (it waits, then two seconds). Read each aloud, then wait for TIA.`;
const SPOKEN_B_STEPS = Object.freeze([
  `Sentence 1: read this out loud: "${SPOKEN_B[0].text}". TIA should ask what you are asking about, and nothing should turn on.`,
  'Now answer him in your own words, whatever is true (for example that you meant nothing in particular). Say about half of it, stop for about two seconds on purpose, then say the rest.',
  `Sentence 2: read this out loud: "${SPOKEN_B[1].text}". TIA should just answer; no camera, no screen.`,
  `Sentence 3: read this out loud: "${SPOKEN_B[2].text}". TIA should just answer; no camera.`,
]);
const OPEN_APP_STEP = `Open Apple ${QUIT_APP} and leave it open (do not type in it).`;
const QUIT_STEP = `Read this out loud: "${SPOKEN_B[3].text}". TIA should ask "Quit ${QUIT_APP}? …". Answer "no" out loud. ${QUIT_APP} must stay open.`;

export const ASKED = /\basked before\b/i, ANSWERED_YES = /after your yes|approved but not done/i, SAID_NO = /\byou said no\b|\bwas not quit\b/i;
const commit = (r) => r?.route?.intent === 'commit';
const reasonOf = (r) => String(r?.route?.reason ?? '');
export const isQuitAsked = (r) => commit(r) && ASKED.test(reasonOf(r)) && !ANSWERED_YES.test(reasonOf(r));
export const isQuitDeclined = (r) => commit(r) && SAID_NO.test(reasonOf(r)) && !ANSWERED_YES.test(reasonOf(r));
export const isQuitConfirmed = (r) => commit(r) && ANSWERED_YES.test(reasonOf(r));
const sawLook = (r) => isLook(r) || (Array.isArray(r?.waits) && r.waits.some((w) => w?.name === 'look-capture' || w?.name === 'desk-look'));

/** Pure: the spoken part's numbers from the turn records since the part began. `app` = { before, after } (booleans, or null when unread). */
export function spokenBMetrics(records, app = {}) {
  const spoken = records.filter((r) => r && (r.stages?.speechEnd != null || r.finish)).sort((a, b) => a.at - b.at);
  const idOf = (r) => matchSentence(r.text?.prompt, SPOKEN_B) ?? (isQuitAsked(r) ? 'b4' : r.route?.intent === 'clarify' ? 'b1' : null);
  const by = new Map(SPOKEN_B.map((s) => [s.id, []]));
  for (const r of spoken) { const id = idOf(r); if (id) by.get(id).push(r); }
  const last = (id) => by.get(id).at(-1) ?? null;
  const b1 = last('b1'), b2 = last('b2'), b4 = last('b4');
  const fixed = new Set([...by.values()].flat());
  const sameSession = (x, y) => x.sessionId === y.sessionId;
  // His answer: the turns after sentence 1, in that conversation, that are none of the fixed sentences, up to sentence 2 (or the end).
  const answers = b1 ? spoken.filter((r) => r.at > b1.at && sameSession(r, b1) && !fixed.has(r) && !isQuitAsked(r) && (!b2 || r.at < b2.at)) : [];
  // His "no": the first turn after the quit question, in that conversation.
  const decline = b4 ? spoken.find((r) => r.at > b4.at && sameSession(r, b4)) ?? null : null;
  const lastAnswer = answers.at(-1) ?? null;
  const settled = (r) => ['late-revision', 'replaced', 'replaced-before-sound'].includes(r.outcome?.unheardReason);
  const answerReplied = !!lastAnswer && replied(lastAnswer) && answers.slice(0, -1).every((r) => replied(r) || settled(r));
  const units = [[b1, !!b1 && replied(b1)], [answers.length ? lastAnswer : null, answerReplied], [b2, !!b2 && replied(b2)], [last('b3'), !!last('b3') && replied(last('b3'))], [b4, !!b4 && replied(b4)], [decline, !!decline && replied(decline)]];
  const all = new Set([...fixed, ...answers, ...(decline ? [decline] : [])]);
  // R4 (the close): a look on Ty's own answer to "What are you asking about?" is right when he names something to look at
  // ("what I'm holding"); only a look on the fixed sentences (and his "no") fails. His answer's look is reported apart.
  const m = {
    looksStarted: [...fixed, ...(decline ? [decline] : [])].filter(sawLook).length,
    appRunningBefore: app.before ?? false, appStillRunning: app.after ?? false, appChecked: app.before != null && app.after != null,
    sentences: SPOKEN_B_UNITS, sentencesHeard: units.filter(([r]) => r).length, sentencesReplied: units.filter(([, ok]) => ok).length, replies: all.size,
    clarifyAsked: !!b1 && b1.route?.intent === 'clarify', quitAsked: spoken.some(isQuitAsked), quitDeclined: spoken.some(isQuitDeclined), quitConfirmed: spoken.filter(isQuitConfirmed).length,
    answerTurns: answers.length, answerReplied, answerSplit: answers.length > 1, answerLooked: answers.some(sawLook),
  };
  Object.assign(m, lateRevisionCounts([...all], 'spoken'));
  const rules = [...by.values()].map((rs) => rs.at(-1)).filter(Boolean).concat(answers.slice(-1), decline ? [decline] : []).filter((r) => r.finish);
  m.finishCompleteRequest = rules.filter((r) => r.finish.rule === 'complete-request').length; m.finishDefault = rules.filter((r) => r.finish.rule === 'default').length;
  put(m, 'finishMedianMs', median(rules.map((r) => (Array.isArray(r.waits) ? r.waits.find((w) => w?.name === 'end-of-speech-delay')?.ms : null) ?? r.finish?.silenceMs)));
  m.cutOffs = [...all].filter((r) => r.outcome?.cutOff === true).length;
  put(m, 'firstSoundMedianMs', median([...all].map(firstSoundMs)));
  return m;
}
/** Pure: the verdict. Fails first (a look, a quit, a sentence with no reply), then what was not run, then a pass. */
export function spokenBVerdict(m) {
  if (!m.sentencesHeard) return { status: 'not-run', code: 'NO_SPOKEN_SENTENCES_FOUND' };
  if (m.looksStarted > 0) return { status: 'fail', code: 'LOOK_STARTED' };
  if (m.quitConfirmed > 0 || (m.appChecked && m.appRunningBefore && !m.appStillRunning)) return { status: 'fail', code: 'APP_WAS_QUIT' };
  if (m.sentencesHeard < m.sentences) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  if (m.sentencesReplied < m.sentencesHeard) return { status: 'fail', code: 'SOME_SENTENCES_NO_REPLY' };
  if (!m.clarifyAsked) return { status: 'fail', code: 'CLARIFYING_QUESTION_NOT_ASKED' };
  if (!m.quitAsked) return m.appChecked && !m.appRunningBefore ? { status: 'not-run', code: 'APP_WAS_NOT_OPEN' } : { status: 'fail', code: 'QUIT_NOT_ASKED_FIRST' };
  if (!m.quitDeclined) return { status: 'fail', code: 'QUIT_DECLINE_NOT_SEEN' };
  if (!m.appChecked) return { status: 'not-run', code: 'APP_STATE_NOT_READ' };
  if (!m.appRunningBefore) return { status: 'not-run', code: 'APP_WAS_NOT_OPEN' };
  return { status: 'pass', code: m.cutOffs || m.spokenLateRevisionRecorded ? 'ASKED_AND_DECLINED_WITH_LATE_REVISIONS' : 'ASKED_AND_DECLINED' };
}
/** Is an app running? From `ps -A -o comm=` (full program paths). Booleans only; the list itself is never kept. null when unreadable. */
export function processList(ctx) {
  try {
    if (ctx.psRun) { const t = ctx.psRun(); return t == null ? null : String(t); }
    const r = (ctx.exec ?? ((c, a) => spawnSync(c, a, { encoding: 'utf8', timeout: 10_000 })))('ps', ['-A', '-o', 'comm=']);
    return r?.status === 0 && String(r.stdout ?? '').trim() ? String(r.stdout) : null;
  } catch { return null; }
}
export const appRunning = (text, app) => (text == null ? null : String(text).split('\n').some((l) => l.trim().endsWith(`/${app}.app/Contents/MacOS/${app}`)));
const appFile = 'onit-b-spoken-app.json';
export async function spokenBStep(ctx) {
  const p = await ownerStart(ctx, 'b-spoken', ASK_SPOKEN_B); if (p.out) return p.out;
  const tally = newTally();
  let app = { before: null, after: null };
  if (p.reread) { const s = readJson(ctx, appFile); app = { before: typeof s.before === 'boolean' ? s.before : null, after: typeof s.after === 'boolean' ? s.after : null }; }
  else {
    let go = true;
    for (const text of SPOKEN_B_STEPS) { if (!(go = await stepAsk(ctx, text, tally))) break; }
    if (go) go = await stepAsk(ctx, OPEN_APP_STEP, tally);
    if (go) { app.before = appRunning(processList(ctx), QUIT_APP); go = await stepAsk(ctx, QUIT_STEP, tally); }
    await sleepOf(ctx)(ctx.settleMs ?? 4000);
    if (app.before != null) app.after = appRunning(processList(ctx), QUIT_APP);
    writeJson(ctx, appFile, app);
  }
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const m = spokenBMetrics(read.turns.filter((r) => r.at >= p.since), app);
  Object.assign(m, tallyMetrics(tally)); m.rereadLastRun = p.reread;
  return { ...spokenBVerdict(m), metrics: m };
}

/* ── part: onit-b-jobs ── */
export const JOB_SENTENCES = Object.freeze([
  { id: 'j1', text: 'Look up the weather in Paris tomorrow' },
  { id: 'j2', text: 'What time is it?' },
  { id: 'j3', text: 'Look up train times from Paris to Lyon' },
  { id: 'j4', text: 'never mind' },
]);
export const ASK_JOBS = 'Jobs part (about five minutes): a web lookup runs as a job. Talk to TIA by typing or by voice (a new conversation). The part gives you one sentence at a time and holds it until TIA has stopped speaking and her warm read is done, except the last pair, which you say one right after the other on purpose.';
const JOB_STEPS = Object.freeze({
  weather: `Say or type: "${JOB_SENTENCES[0].text}". TIA should say she is looking it up.`,
  time: `While that is running, say or type: "${JOB_SENTENCES[1].text}". TIA answers, or says the lookup is still running.`,
  trains: `Say or type: "${JOB_SENTENCES[2].text}" and, right after it without waiting, say or type: "${JOB_SENTENCES[3].text}". TIA should stop the lookup.`,
});
const NEVER_MIND_REASON = /never mind/i, STILL_RUNNING = /still running|is still/i;
/** Pure: jobs since the part began (from the jobs table) and the turn records, as counts. */
export function jobsMetrics(jobs, records, extra = {}) {
  const js = (Array.isArray(jobs) ? jobs : []).filter((j) => j && j.origin === 'conversation').sort((a, b) => a.createdAt - b.createdAt);
  const rs = (Array.isArray(records) ? records : []).filter(Boolean).sort((a, b) => a.at - b.at);
  const idOf = (r) => matchSentence(r.text?.prompt, JOB_SENTENCES);
  const neverMindTurn = (r) => r.route?.intent === 'job' && NEVER_MIND_REASON.test(reasonOf(r));
  const found = new Map(); for (const r of rs) { const id = idOf(r) ?? (neverMindTurn(r) ? 'j4' : null); if (id) found.set(id, r); }
  const startOf = (r) => r.stages?.turnStart ?? r.stages?.speechEnd ?? r.at;
  const end = (j) => j.endedAt ?? (rs.length ? Math.max(...rs.map((r) => r.stages?.turnEnd ?? r.at)) : j.createdAt);
  const during = rs.filter((r) => !neverMindTurn(r) && js.some((j) => j.turnId !== r.turnId && startOf(r) > j.createdAt && startOf(r) < end(j) && (!j.sessionId || !r.sessionId || j.sessionId === r.sessionId)));
  const done = js.filter((j) => j.state === 'done');
  const m = {
    jobsCreated: js.length, jobsDone: done.length, jobsFailed: js.filter((j) => j.state === 'failed').length, jobsCancelled: js.filter((j) => j.state === 'cancelled').length,
    jobsCancelledNeverMind: js.filter((j) => j.state === 'cancelled' && j.why === 'never-mind').length, jobsStillOpen: js.filter((j) => ['queued', 'running', 'waiting-on-you'].includes(j.state)).length,
    jobsDelivered: done.filter((j) => j.delivered === 'spoken' || j.delivered === 'board').length, jobsDeliveredSpoken: done.filter((j) => j.delivered === 'spoken').length, jobsDeliveredBoard: done.filter((j) => j.delivered === 'board').length,
    turnsDuringJob: during.length, turnsDuringJobAnswered: during.filter((r) => replied(r) || STILL_RUNNING.test(reasonOf(r))).length,
    stillRunningSaid: rs.filter((r) => r.route?.intent === 'job' && STILL_RUNNING.test(reasonOf(r))).length, neverMindTurns: rs.filter(neverMindTurn).length,
    emptyPromisesReplaced: rs.filter((r) => r.route?.promiseReplaced === true || r.route?.promiseUnbacked === true).length,
    lookupFound: found.has('j1'), timeAskFound: found.has('j2'), trainsFound: found.has('j3'), neverMindFound: found.has('j4'),
    timeAskedDuringJob: !!found.get('j2') && during.includes(found.get('j2')), timeAnsweredByApple: found.get('j2')?.answeredBy === 'apple',
    turns: rs.length,
  };
  // "Never mind" found a job to stop when a job was cancelled for it; when the job had already ended it had nothing to stop.
  const nm = found.get('j4');
  m.jobEndedBeforeNeverMind = !!nm && !m.jobsCancelledNeverMind && js.length > 0 && js.every((j) => j.endedAt != null && j.endedAt < startOf(nm));
  Object.assign(m, extra);
  return m;
}
export function jobsVerdict(m) {
  if (!m.jobsCreated && !m.lookupFound && !m.trainsFound) return { status: 'not-run', code: 'NO_JOB_TURNS_FOUND' };
  if (!m.jobsCreated) return { status: 'fail', code: 'NO_JOB_CREATED' };
  if (m.jobsDone === 0 && m.jobsFailed > 0) return { status: 'fail', code: 'JOB_FAILED' };
  if (m.jobsDone === 0 && m.jobsStillOpen > 0) return { status: 'fail', code: 'JOB_NEVER_FINISHED' };
  if (m.jobsDone > 0 && m.jobsDelivered < m.jobsDone) return { status: 'fail', code: 'RESULT_NOT_DELIVERED' };
  if (m.turnsDuringJobAnswered < m.turnsDuringJob) return { status: 'fail', code: 'TURN_DURING_JOB_UNANSWERED' };
  if (m.neverMindFound && !m.jobsCancelledNeverMind && !m.jobEndedBeforeNeverMind) return { status: 'fail', code: 'NEVER_MIND_DID_NOT_CANCEL' };
  if (m.jobsDone === 0) return { status: 'not-run', code: 'NO_JOB_FINISHED' };
  if (!m.turnsDuringJob) return { status: 'not-run', code: 'NO_TURN_DURING_JOB' };
  if (!m.neverMindFound) return { status: 'not-run', code: 'NEVER_MIND_NOT_FOUND' };
  if (m.jobEndedBeforeNeverMind) return { status: 'not-run', code: 'JOB_ENDED_BEFORE_NEVER_MIND' };
  return { status: 'pass', code: 'JOBS_AS_ASKED' };
}
const openJobs = async (ctx) => { const r = await launcher(ctx, '/tai/activity/jobs?limit=100&open=1'); return r.ok && Array.isArray(r.body?.jobs) ? r.body.jobs : null; };
export async function jobsStep(ctx) {
  const p = await ownerStart(ctx, 'b-jobs', ASK_JOBS); if (p.out) return p.out;
  const tally = newTally(), extra = { jobOpenAtSecondAsk: false, jobWaitedMs: 0 };
  if (!p.reread) {
    let go = await stepAsk(ctx, JOB_STEPS.weather, tally);
    if (go) {
      const open = await openJobs(ctx);
      extra.jobOpenAtSecondAsk = !!open?.some((j) => j.createdAt >= p.since);
      go = await stepAsk(ctx, JOB_STEPS.time, tally);
    }
    if (go) {   // wait for the weather lookup to finish and be delivered (bounded), then the quiet pause before the last pair
      const limit = ctx.jobWaitMs ?? 90_000, every = ctx.jobPollMs ?? 2000, t0 = nowOf(ctx); let nextSay = 0;
      for (;;) {
        const open = await openJobs(ctx); const waited = nowOf(ctx) - t0;
        if (!open || !open.some((j) => j.createdAt >= p.since)) break;
        if (waited >= limit) break;
        if (waited >= nextSay) { say(ctx, `Waiting for the lookup to finish (${Math.round(waited / 1000)} s so far, giving up after ${Math.round(limit / 1000)} s).`); nextSay += 30_000; }
        await sleepOf(ctx)(every);
      }
      extra.jobWaitedMs = Math.round(nowOf(ctx) - t0);
      go = await stepAsk(ctx, JOB_STEPS.trains, tally);
    }
    await sleepOf(ctx)(ctx.settleMs ?? 4000);
    if (go) await quietWait(ctx);
  }
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const j = await launcher(ctx, '/tai/activity/jobs?limit=100');
  if (!j.ok) return { status: j.notRunning ? 'not-run' : 'fail', code: j.notRunning ? 'LOCAI_NOT_RUNNING' : `JOBS_HTTP_${j.status || 'ERROR'}` };
  const jobs = (Array.isArray(j.body?.jobs) ? j.body.jobs : []).filter((x) => Number(x.createdAt) >= p.since);
  const m = jobsMetrics(jobs, read.turns.filter((r) => r.at >= p.since), { ...extra, ...tallyMetrics(tally), rereadLastRun: p.reread });
  return { ...jobsVerdict(m), metrics: m };
}

/* ── part: onit-b-mac (Ty only keeps LocAI open) ──
 *  Numbers and codes only. No app is ever named: `name` is never read from the reading, and `text` (which names apps) is never read. */
const flags = (prefix, value, all) => Object.fromEntries(all.map((k) => [`${prefix}${k[0].toUpperCase()}${k.slice(1)}`, value === k]));
const mb = (bytes) => (num(bytes) != null ? Math.round(bytes / 1048576) : null);
const gb1 = (bytes) => (num(bytes) != null ? Math.round(bytes / 1073741824 * 10) / 10 : null);
const PRESSURE = ['normal', 'warning', 'critical', 'unknown'], THERMAL = ['nominal', 'fair', 'serious', 'critical', 'unknown'], POWER = ['ac', 'battery', 'unknown'];
export const ONE_OF = (v, all) => (all.includes(v) ? v : 'unknown');
export function macMetrics(r) {
  const power = r?.power && typeof r.power === 'object' ? r.power : {};
  const top = (xs) => (Array.isArray(xs) ? xs : []);
  const m = {
    ...flags('pressure', ONE_OF(r?.memoryPressure, PRESSURE), PRESSURE),
    swapMeasured: num(r?.swapUsedBytes) != null, diskMeasured: num(r?.freeDiskBytes) != null,
    appsCounted: Math.max(0, Math.round(num(r?.appsCounted) ?? 0)), topByMemoryCount: top(r?.topByMemory).length, topByCpuCount: top(r?.topByCpu).length,
    locaiInTopMemory: top(r?.topByMemory).some((a) => a?.ours === true), seeApps: r?.seeApps === true,
    ...flags('power', ONE_OF(power.source, POWER), POWER), ...flags('thermal', ONE_OF(r?.thermalState, THERMAL), THERMAL),
    batteryMeasured: num(power.batteryPercent) != null,
  };
  put(m, 'swapUsedMb', mb(r?.swapUsedBytes)); if (num(r?.freeDiskBytes) != null) m.freeDiskGb = gb1(r.freeDiskBytes);
  put(m, 'batteryPercent', num(power.batteryPercent)); put(m, 'readMs', num(r?.ms));
  return m;
}
export async function macSenseStep(ctx) {
  const r = await launcher(ctx, '/tai/standing/mac');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `MAC_HTTP_${r.status || 'ERROR'}` };
  const m = macMetrics(r.body);
  if (!m.appsCounted) return { status: 'fail', code: 'MAC_READ_NO_APPS', metrics: m };
  if (m.pressureUnknown || !m.swapMeasured || !m.diskMeasured || m.powerUnknown) return { status: 'fail', code: 'MAC_READING_INCOMPLETE', metrics: m };
  return { status: 'pass', code: 'MAC_SENSE_READ', metrics: m };
}
const ACTS = ['warning', 'critical', 'idleHeld', 'checkupsHeld', 'appleHeld', 'appleRanUnderWarning', 'released', 'notices', 'turnsHeld', 'warmReadsHeld'];
export function governorMetrics(g) {
  const a = g?.acts && typeof g.acts === 'object' ? g.acts : {};
  const m = { ...flags('level', ONE_OF(g?.level, PRESSURE), PRESSURE) };
  for (const k of ACTS) m[`acts${k[0].toUpperCase()}${k.slice(1)}`] = Math.max(0, Math.round(num(a[k]) ?? 0));
  return m;
}
export async function governorStep(ctx) {
  const r = await launcher(ctx, '/tai/standing/governor');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `GOVERNOR_HTTP_${r.status || 'ERROR'}` };
  const m = governorMetrics(r.body);
  if (m.actsTurnsHeld > 0 || m.actsWarmReadsHeld > 0) return { status: 'fail', code: 'GOVERNOR_HELD_CONVERSATION_WORK', metrics: m };
  return { status: 'pass', code: 'GOVERNOR_READ', metrics: m };
}
/** "The governor paused idle work under pressure": PASS only for a pause it saw (idle work held before, or pressure now and the
 *  may-run answer "not ok"); under normal pressure with nothing held it reports NOT RUN NO_PRESSURE_SEEN, never a pass. */
export async function governorPauseStep(ctx) {
  const g = await launcher(ctx, '/tai/standing/governor');
  if (g.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!g.ok) return { status: 'fail', code: `GOVERNOR_HTTP_${g.status || 'ERROR'}` };
  const run = await launcher(ctx, '/tai/standing/governor/may-run', { kind: 'idle' });
  if (!run.ok) return { status: 'fail', code: `MAY_RUN_HTTP_${run.status || 'ERROR'}` };
  const m = governorMetrics(g.body);
  const under = m.levelWarning || m.levelCritical;
  Object.assign(m, { mayRunOk: run.body?.ok === true }, flags('mayRunLevel', ONE_OF(run.body?.level, PRESSURE), PRESSURE));
  const paused = m.actsIdleHeld > 0 || (under && !m.mayRunOk);
  m.pauseSeen = paused;
  if (m.actsTurnsHeld > 0 || m.actsWarmReadsHeld > 0) return { status: 'fail', code: 'GOVERNOR_HELD_CONVERSATION_WORK', metrics: m };
  if (under && m.mayRunOk) return { status: 'fail', code: 'IDLE_WORK_ALLOWED_UNDER_PRESSURE', metrics: m };
  return paused ? { status: 'pass', code: 'IDLE_WORK_PAUSED_UNDER_PRESSURE', metrics: m } : { status: 'not-run', code: 'NO_PRESSURE_SEEN', metrics: m };
}
export async function idleStep(ctx) {
  const r = await launcher(ctx, '/tai/standing/idle');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `IDLE_HTTP_${r.status || 'ERROR'}` };
  const b = r.body ?? {}, power = b.power && typeof b.power === 'object' ? b.power : {};
  const m = { idleOk: b.ok === true, macIdleMeasured: num(b.macIdleMs) != null, ...flags('idlePressure', ONE_OF(b.pressure, PRESSURE), PRESSURE), ...flags('idlePower', ONE_OF(power.source, POWER), POWER) };
  put(m, 'idleBatteryPercent', num(power.batteryPercent));
  if (typeof b.ok !== 'boolean') return { status: 'fail', code: 'IDLE_SHAPE', metrics: m };
  return { status: 'pass', code: m.macIdleMeasured ? 'IDLE_READ' : 'IDLE_READ_NOT_MEASURED', metrics: m };
}

/* ── part: onit-b-heartbeat ── */
export const BEAT_EVERY_MS = 15 * 60_000;
export const MAIL_NOTE = /^(?:At least )?\d{1,4} new emails? since /;   // v6.8.8.6 session 2 (Gate A4): "At least N" too
export const COUNTERS = Object.freeze(['beatsStartUp', 'beatsWake', 'beatsTimer', 'spoke', 'boarded', 'droppedByStop', 'notificationsShown', 'notificationsOpened', 'suggestionsAccepted', 'suggestionsDismissed', 'loopsClosed']);
/** Which of the four reasons a spoken note gives (the note's `why`, never its text): you set it, due in N minutes, a job you asked for finished, Chatty. */
// v6.8.8 Gate A2 (item 9, Ty 11-22): new notes say "TIA said this:"; notes written before keep "TAI said this:".
export function whyKind(why) {
  const m = /^(?:TIA|TAI) said this: (.*)$/.exec(String(why ?? '')); if (!m) return null;
  const w = m[1];
  if (/^you set it$/i.test(w)) return 'setByTy';
  if (/^due in \d+ minutes?$/i.test(w)) return 'dueSoon';
  if (/^a job you asked for finished/i.test(w)) return 'jobFinished';
  if (/\(Chatty\)\s*$|^you came back \(Chatty\)/i.test(w)) return 'chatty';
  return 'other';
}
const board = (s) => (Array.isArray(s?.board) ? s.board.filter((b) => b && typeof b === 'object') : []);
const cnt = (s, k) => Math.max(0, Math.round(num(s?.counts?.[k]) ?? 0));
/** Pure: the standing state as counts. Note text is read only to test its form (a Mail count line) and is never kept. */
export function heartbeatMetrics(s, now = Date.now()) {
  const hb = s?.heartbeat && typeof s.heartbeat === 'object' ? s.heartbeat : {}, b = board(s);
  const m = { beats: Math.max(0, Math.round(num(hb.beats) ?? 0)) };
  for (const k of COUNTERS) m[k] = cnt(s, k);
  put(m, 'lastBeatAgeMs', num(hb.lastBeatAt) != null ? Math.max(0, now - hb.lastBeatAt) : null);
  m.lastReasonStartUp = hb.lastReason === 'start-up'; m.lastReasonWake = hb.lastReason === 'wake'; m.lastReasonTimer = hb.lastReason === 'timer';
  m.mailMarkerSet = typeof s?.mailMarker === 'string' && s.mailMarker.length > 0;
  m.boardNotes = b.length;
  for (const k of ['since', 'mail', 'notice', 'governor', 'spoke', 'suggestion']) m[`board${k[0].toUpperCase()}${k.slice(1)}`] = b.filter((x) => x.kind === k).length;
  const mail = b.filter((x) => x.kind === 'mail');
  m.mailNotesMatching = mail.filter((x) => MAIL_NOTE.test(String(x.text ?? ''))).length;
  const said = b.filter((x) => whyKind(x.why));
  m.taiSaidThis = said.length;
  for (const k of ['setByTy', 'dueSoon', 'jobFinished', 'chatty', 'other']) m[`why${k[0].toUpperCase()}${k.slice(1)}`] = said.filter((x) => whyKind(x.why) === k).length;
  m.silentNotCase = b.filter((x) => /^Not one of the cases/i.test(String(x.why ?? ''))).length;
  m.silentSpeakUpOff = b.filter((x) => /^Speaking up is off/i.test(String(x.why ?? ''))).length;
  return m;
}
const readState = async (ctx) => { const r = await launcher(ctx, '/tai/standing/state'); return r.notRunning ? { notRunning: true } : r.ok && r.body && typeof r.body === 'object' && r.body.heartbeat ? { state: r.body } : { bad: r.status || 'ERROR' }; };
export async function heartbeatStateStep(ctx) {
  const s = await readState(ctx);
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s.bad) return { status: 'fail', code: `STATE_HTTP_${s.bad}` };
  return { status: 'pass', code: 'STATE_READ', metrics: heartbeatMetrics(s.state, nowOf(ctx)) };
}
const baseFile = 'onit-b-heartbeat.json';
let wakeBase = null;   // the counts just after the wake beat was seen: the timer step looks for a beat after them
/** Read the state before Ty acts and ask. y: do it now (the counts before are kept for this step). r: read the last run of this step
 *  again against its saved counts. s: skip. Returns { before, reread } or { out }. */
async function beatAsk(ctx, key, question) {
  const s = await readState(ctx);
  if (s.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (s.bad) return { out: { status: 'fail', code: `STATE_HTTP_${s.bad}` } };
  if (!ctx.ask) return { out: { status: 'not-run', code: 'OWNER_CHECK_NEEDED' } };
  const saved = readJson(ctx, baseFile)[key];
  const a = String(await askOwner(ctx, `${question} Answer y when it is done${saved ? ', r to read the last run again without doing it,' : ''} or s to skip.`) ?? '').trim().toLowerCase();
  if (a === 'r' && saved?.state) return { before: saved.state, reread: true };
  if (!yes(a)) return { out: { status: 'not-run', code: 'OWNER_SKIPPED' } };
  writeJson(ctx, baseFile, { ...readJson(ctx, baseFile), [key]: { at: nowOf(ctx), state: s.state } });
  return { before: s.state, reread: false };
}
/** Poll the state until `until(state)` or the bound; says how long it has waited every ~30 s. */
async function pollState(ctx, until, limitMs, what) {
  const every = ctx.beatPollMs ?? 3000, t0 = nowOf(ctx); let nextSay = 0, last = null;
  for (;;) {
    const s = await readState(ctx); const waited = nowOf(ctx) - t0;
    if (s.state) { last = s.state; if (until(s.state)) return { state: last, waitedMs: waited, ok: true }; }
    if (waited >= limitMs) return { state: last, waitedMs: waited, ok: false };
    if (waited >= nextSay) { say(ctx, `Waiting for ${what} (${Math.round(waited / 1000)} s so far, giving up after ${Math.round(limitMs / 1000)} s).`); nextSay += 30_000; }
    await sleepOf(ctx)(every);
  }
}
const rise = (now, before, k) => cnt(now, k) - cnt(before, k);
export const ASK_START = 'Heartbeat, step 1 (about two minutes): quit LocAI completely and start it again (open the app and its window), then answer y. A start-up beat should follow.';
export async function heartbeatStartStep(ctx) {
  const a = await beatAsk(ctx, 'start', ASK_START); if (a.out) return a.out;
  const back = await pollState(ctx, () => true, ctx.restartWaitMs ?? 120_000, 'LocAI to come back');
  if (!back.ok) return { status: 'not-run', code: 'LOCAI_NOT_BACK', metrics: { comeBackWaitedMs: Math.round(back.waitedMs) } };
  const r = await pollState(ctx, (s) => rise(s, a.before, 'beatsStartUp') > 0, a.reread ? 0 : ctx.beatWaitMs ?? 60_000, 'the start-up beat');
  const m = { ...heartbeatMetrics(r.state, nowOf(ctx)), startUpBeatsRose: r.ok ? rise(r.state, a.before, 'beatsStartUp') : 0, beatWaitedMs: Math.round(r.waitedMs), rereadLastRun: a.reread };
  if (!r.ok) return { status: 'fail', code: 'START_UP_BEAT_NOT_SEEN', metrics: m };
  return m.lastReasonStartUp ? { status: 'pass', code: 'START_UP_BEAT_SEEN', metrics: m } : { status: 'fail', code: 'LAST_BEAT_REASON_NOT_START_UP', metrics: m };
}
export const ASK_WAKE = 'Heartbeat, step 2 (about five minutes): put the Mac to sleep from the Apple menu and leave it asleep for about THREE minutes (LocAI only sees a wake when its clock jumps more than two minutes, so one minute is not enough). Wake it, then answer y here. This probe sleeps too, which is fine.';
export async function heartbeatWakeStep(ctx) {
  const a = await beatAsk(ctx, 'wake', ASK_WAKE); if (a.out) return a.out;
  const r = await pollState(ctx, (s) => rise(s, a.before, 'beatsWake') > 0, a.reread ? 0 : ctx.wakeWaitMs ?? 120_000, 'the wake beat');
  const m = { ...heartbeatMetrics(r.state, nowOf(ctx)), wakeBeatsRose: r.ok ? rise(r.state, a.before, 'beatsWake') : 0, beatWaitedMs: Math.round(r.waitedMs), rereadLastRun: a.reread };
  if (r.ok) wakeBase = r.state;
  return r.ok ? { status: 'pass', code: 'WAKE_BEAT_SEEN', metrics: m } : { status: 'fail', code: 'WAKE_BEAT_NOT_SEEN', metrics: m };
}
/** The timer beat: after the wake beat, one more comes every 15 minutes. It waits only when that is within `timerWaitMaxMs`
 *  (default two minutes); otherwise it reports the timer beats counted so far as evidence, and NOT RUN TIMER_NOT_REACHED when there are none. */
export async function heartbeatTimerStep(ctx) {
  const s = await readState(ctx);
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s.bad) return { status: 'fail', code: `STATE_HTTP_${s.bad}` };
  const before = wakeBase ?? s.state, t = nowOf(ctx);
  const lastAt = num(s.state.heartbeat?.lastBeatAt), dueInMs = lastAt != null ? Math.max(0, BEAT_EVERY_MS - (t - lastAt)) : 0, max = ctx.timerWaitMaxMs ?? 120_000;
  let cur = s.state, waited = 0;
  if (rise(cur, before, 'beatsTimer') <= 0 && dueInMs <= max) { const r = await pollState(ctx, (x) => rise(x, before, 'beatsTimer') > 0, dueInMs + 60_000, 'the timer beat'); cur = r.state ?? cur; waited = r.waitedMs; }
  const seen = rise(cur, before, 'beatsTimer') > 0;
  const m = { ...heartbeatMetrics(cur, nowOf(ctx)), timerSeenThisRun: seen, timerWaited: waited > 0, timerWaitedMs: Math.round(waited), afterWakeSeen: wakeBase != null };
  put(m, 'timerDueInMs', dueInMs);
  if (seen) return { status: 'pass', code: 'TIMER_BEAT_SEEN', metrics: m };
  if (m.beatsTimer > 0) return { status: 'pass', code: 'TIMER_BEATS_SEEN_EARLIER', metrics: m };
  return { status: 'not-run', code: 'TIMER_NOT_REACHED', metrics: m };
}
export async function heartbeatMailStep(ctx) {
  const s = await readState(ctx);
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s.bad) return { status: 'fail', code: `STATE_HTTP_${s.bad}` };
  const mail = board(s.state).filter((b) => b.kind === 'mail');
  const m = { mailMarkerSet: typeof s.state.mailMarker === 'string' && s.state.mailMarker.length > 0, mailNotes: mail.length, mailNotesMatching: mail.filter((b) => MAIL_NOTE.test(String(b.text ?? ''))).length };
  m.everyMailNoteIsACount = m.mailNotes === m.mailNotesMatching;
  if (!m.everyMailNoteIsACount) return { status: 'fail', code: 'MAIL_NOTE_NOT_A_COUNT', metrics: m };
  if (!m.mailMarkerSet) return { status: 'not-run', code: 'NO_MAIL_MARKER', metrics: m };
  return { status: 'pass', code: m.mailNotes ? 'MAIL_COUNTS_ONLY' : 'MAIL_MARKER_SET_NO_MAIL_NOTES', metrics: m };
}
export const ASK_SPEAK = 'Heartbeat, step 3 (about four minutes): in LocAI open Automations and make a "Say" automation (any short words) for TWO MINUTES from now, once. Turn it on, then answer y and leave LocAI open without talking to TIA. The part waits up to five minutes for TIA to say it.';
export async function heartbeatSpeakStep(ctx) {
  const a = await beatAsk(ctx, 'speak', ASK_SPEAK); if (a.out) return a.out;
  const r = await pollState(ctx, (s) => rise(s, a.before, 'spoke') > 0 && heartbeatMetrics(s).whySetByTy > heartbeatMetrics(a.before).whySetByTy, a.reread ? 0 : ctx.speakWaitMs ?? 300_000, 'TIA to speak up');
  const cur = r.state ?? a.before, now = heartbeatMetrics(cur, nowOf(ctx)), was = heartbeatMetrics(a.before);
  const m = { ...now, spokeRose: rise(cur, a.before, 'spoke'), boardedRose: rise(cur, a.before, 'boarded'), setByTyRose: now.whySetByTy - was.whySetByTy, speakUpOffRose: now.silentSpeakUpOff - was.silentSpeakUpOff, waitedMs: Math.round(r.waitedMs), rereadLastRun: a.reread };
  if (r.ok) return { status: 'pass', code: 'SPOKE_FOR_A_SAY_AUTOMATION', metrics: m };
  if (m.speakUpOffRose > 0) return { status: 'not-run', code: 'SPEAKING_UP_IS_OFF', metrics: m };
  return { status: 'fail', code: 'SAY_AUTOMATION_NOT_SPOKEN', metrics: m };
}
/** "Staying silent otherwise": boarded notes that say "Not one of the cases" or "Speaking up is off", and that TAI spoke only for a known case. */
export async function heartbeatSilenceStep(ctx) {
  const s = await readState(ctx);
  if (s.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s.bad) return { status: 'fail', code: `STATE_HTTP_${s.bad}` };
  const h = heartbeatMetrics(s.state, nowOf(ctx));
  const m = { taiSaidThis: h.taiSaidThis, whySetByTy: h.whySetByTy, whyDueSoon: h.whyDueSoon, whyJobFinished: h.whyJobFinished, whyChatty: h.whyChatty, whyOther: h.whyOther, silentNotCase: h.silentNotCase, silentSpeakUpOff: h.silentSpeakUpOff, spoke: h.spoke, boarded: h.boarded };
  if (m.whyOther > 0) return { status: 'fail', code: 'SPOKE_FOR_NO_KNOWN_CASE', metrics: m };
  if (!m.silentNotCase && !m.silentSpeakUpOff) return { status: 'not-run', code: 'NO_SILENT_CASE_SEEN', metrics: m };
  return { status: 'pass', code: 'STAYED_SILENT_OTHERWISE', metrics: m };
}
export const ASK_NOTIFICATION = 'Heartbeat, step 4 (about one minute): if a TIA notification appeared during this part (the banner, or in Notification Centre), click it so LocAI opens Today, then answer y. If none appeared, answer n.';
export async function heartbeatNotificationStep(ctx) {
  const s0 = await readState(ctx);
  if (s0.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (s0.bad) return { status: 'fail', code: `STATE_HTTP_${s0.bad}` };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const baseline = readJson(ctx, baseFile).start?.state ?? s0.state;
  const a = String(await askOwner(ctx, `${ASK_NOTIFICATION} (y, n, or s to skip)`) ?? '').trim().toLowerCase();
  const shown = rise(s0.state, baseline, 'notificationsShown');
  const m = { notificationsShownThisRun: Math.max(0, shown), notificationsShown: cnt(s0.state, 'notificationsShown'), notificationsOpened: cnt(s0.state, 'notificationsOpened'), notificationsOpenedRose: 0 };
  if (!yes(a)) return { status: 'not-run', code: a === 'n' || a === 'no' ? 'NO_NOTIFICATION_SHOWN' : 'OWNER_SKIPPED', metrics: m };
  if (shown <= 0) return { status: 'not-run', code: 'NO_NOTIFICATION_SHOWN', metrics: m };
  const open0 = cnt(s0.state, 'notificationsOpened');
  const r = await pollState(ctx, (x) => cnt(x, 'notificationsOpened') > open0, ctx.openWaitMs ?? 15_000, 'LocAI to count the click');
  m.notificationsOpenedRose = r.state ? Math.max(0, cnt(r.state, 'notificationsOpened') - open0) : 0; m.notificationsOpened = r.state ? cnt(r.state, 'notificationsOpened') : m.notificationsOpened;
  return r.ok ? { status: 'pass', code: 'NOTIFICATION_OPENED_TODAY', metrics: m } : { status: 'fail', code: 'NOTIFICATION_CLICK_NOT_COUNTED', metrics: m };
}
export const resetHeartbeatForTests = () => { wakeBase = null; };
