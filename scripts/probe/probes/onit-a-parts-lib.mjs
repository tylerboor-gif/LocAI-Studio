// v6.8.7.4 Owner Checkpoint A — the probe repairs (P1–P6) and the correctives' measurements (C5, C6, C9, load).
// `onit-a` took 45 minutes and lost three steps, so it is now parts Ty runs alone, each with its own receipt:
//   onit-a-speed · onit-a-spoken · onit-a-continuity · onit-a-desk · onit-a-checkup · onit-a-week
// Same method as the rest (onit-lib.mjs): LocAI's own turn records are read from the running launcher on loopback, a
// record's text is compared to fixed sentences inside this file and never leaves it, and a step returns a status, a
// code and numbers or true/false only.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';
import { loadScript, readTurns, scriptTurns, setScriptSince, getScriptSince } from './onit-lib.mjs';
import { kindStep, deskLookStep as deskLookRead, ASK_LOOK } from './onit-a-lib.mjs';
import { checkupLayoutsStep as checkupRun, loadCheckupInstructions } from './onit-a-qwen-lib.mjs';
import { pngOf } from './onit-a-apple-picture-pictures.mjs';
import { median, worstTenth, firstSoundMs, answerMs, turnKind } from '../../tai-store/turn-measures.mjs';

const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const nowOf = (ctx) => (ctx.now ?? Date.now)();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());

/* ── P3: a step that waits for Ty says so with a sound, and can read the last run again ── */
/** Ring the terminal bell and (on a Mac) play a system sound, then ask. Never fails the step. */
export async function askOwner(ctx, question) {
  try { (ctx.out ?? process.stdout).write('\u0007\n>>> THIS STEP IS WAITING FOR YOU <<<\n'); } catch { /* no terminal */ }
  try { if ((ctx.platform ?? process.platform) === 'darwin' && !ctx.silent) execFile('afplay', ['/System/Library/Sounds/Glass.aiff'], () => undefined); } catch { /* no sound: the words above still say it */ }
  return ctx.ask(question);
}
const markerFile = (ctx) => join(ctx.root, '.locai', 'probe', 'onit-markers.json');
export function readMarkers(ctx) { try { return JSON.parse(readFileSync(markerFile(ctx), 'utf8')); } catch { return {}; } }
export function saveMarker(ctx, part, at) {
  try { const all = { ...readMarkers(ctx), [part]: at }; mkdirSync(join(ctx.root, '.locai', 'probe'), { recursive: true }); writeFileSync(markerFile(ctx), JSON.stringify(all)); } catch { /* the run still works; only "read again" is lost */ }
}
/** Ask Ty to do `part`. y: he did it now (the marker is set to when he was asked). r: read the last run of this part again
 *  (the marker kept from then is used; nothing is reset). Anything else: skipped. Returns { since } or { out }. */
export async function ownerPart(ctx, part, question) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  if (!ctx.ask) return { out: { status: 'not-run', code: 'OWNER_CHECK_NEEDED' } };
  const asked = nowOf(ctx), last = readMarkers(ctx)[part];
  const a = String(await askOwner(ctx, `${question} Answer y when it is done${Number.isFinite(last) ? ', r to read the last run again without doing it,' : ''} or s to skip.`) ?? '').trim().toLowerCase();
  if (a === 'r' && Number.isFinite(last)) { setScriptSince(last); return { since: last, reread: true }; }
  if (!yes(a)) return { out: { status: 'not-run', code: 'OWNER_SKIPPED' } };
  saveMarker(ctx, part, asked); setScriptSince(asked);
  await sleep(ctx.settleMs ?? 4000);   // the last record reaches the store
  return { since: asked, reread: false };
}

/* ── part: onit-a-speed ── */
export const ASK_SPEED = 'Speed check (about four minutes; not yet timed on your Mac): in LocAI open Decision Lab → TAI\'s models → Health. On the "Feels fast" card press "Run the speed check". TAI starts answering fifteen questions out loud and moves on by himself once each answer has begun; don\'t talk over him. Wait until the card says "Done".';
/** Asks Ty to run the speed check, then reports the light turns. The script's real duration is on the receipt. */
export async function speedLightStep(ctx) {
  const p = await ownerPart(ctx, 'speed', ASK_SPEED); if (p.out) return p.out;
  const r = await kindStep(ctx, 'light');
  const read = await readTurns(ctx);
  if (!read.notRun && r.metrics) {
    const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), p.since).filter((t) => t.kind !== 'continuity-lead' && t.kind !== 'second-conversation').map((t) => t.record);
    const starts = found.map((x) => x.stages?.turnStart ?? x.at).filter(Number.isFinite), ends = found.map((x) => x.stages?.turnEnd).filter(Number.isFinite);
    if (starts.length && ends.length) r.metrics.speedCheckDurationMs = Math.round(Math.max(...ends) - Math.min(...starts));
    r.metrics.scriptEnded = found.filter((x) => x.outcome?.unheardReason === 'script-ended').length;
    r.metrics.rereadLastRun = p.reread;
  }
  return r;
}

/** C5: the warm read before each Qwen turn of the speed check, and the cached share back to back and after a pause. Pure. */
export const PAUSE_MS = 60_000;
export function warmReadMetrics(records) {
  const q = [...records].filter((r) => r?.qwen && Number.isFinite(r.qwen.promptTokens)).sort((a, b) => a.at - b.at);
  const m = { qwenTurns: q.length, withWarmRecord: q.filter((r) => r.qwen.warmRead).length };
  for (const s of ['read', 'remembered', 'yielded', 'refused', 'failed', 'pending', 'none']) m[`warm${s[0].toUpperCase()}${s.slice(1)}`] = q.filter((r) => r.qwen.warmRead?.state === s).length;
  m.warmWithHistory = q.filter((r) => r.qwen.warmRead?.history === true && ['read', 'remembered'].includes(r.qwen.warmRead.state)).length;
  const share = (r) => (r.qwen.promptTokens > 0 && Number.isFinite(r.qwen.cachedPromptTokens) ? (100 * r.qwen.cachedPromptTokens) / r.qwen.promptTokens : null);
  const all = [...records].filter((r) => r && Number.isFinite(r.at)).sort((a, b) => a.at - b.at);
  const gapOf = (r) => { const i = all.indexOf(r), prev = i > 0 ? all[i - 1] : null, end = prev?.stages?.turnEnd, start = r.stages?.speechEnd ?? r.stages?.transcriptFinal ?? r.stages?.turnStart ?? r.at; return prev && prev.sessionId === r.sessionId && Number.isFinite(end) ? start - end : null; };
  const back = [], paused = [], backRead = [], pausedRead = [];
  for (const r of q) { const g = gapOf(r), s = share(r); if (g == null || s == null) continue; if (g >= PAUSE_MS) { paused.push(s); pausedRead.push(r.qwen.promptReadMs); } else { back.push(s); backRead.push(r.qwen.promptReadMs); } }
  m.backToBackTurns = back.length; m.afterPauseTurns = paused.length;
  put(m, 'backToBackCachedSharePct', median(back)); put(m, 'afterPauseCachedSharePct', median(paused));
  put(m, 'backToBackReadMedianMs', median(backRead)); put(m, 'afterPauseReadMedianMs', median(pausedRead));
  put(m, 'warmReadMedianMs', median(q.map((r) => r.qwen.warmRead?.ms)));
  return m;
}
export async function warmReadStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const since = getScriptSince(nowOf(ctx));
  const week = read.turns.filter((r) => r.at >= nowOf(ctx) - 7 * 86_400_000);
  const m = warmReadMetrics(read.turns.filter((r) => r.at >= since));
  const w = warmReadMetrics(week);
  for (const k of ['qwenTurns', 'withWarmRecord', 'backToBackTurns', 'afterPauseTurns', 'backToBackCachedSharePct', 'afterPauseCachedSharePct', 'backToBackReadMedianMs', 'afterPauseReadMedianMs']) if (k in w) m[`week${k[0].toUpperCase()}${k.slice(1)}`] = w[k];
  const st = await launcher(ctx, '/tai/local/status');
  const p = st.ok ? st.body?.primeStats : null;
  if (p && typeof p === 'object') for (const k of ['asked', 'read', 'remembered', 'yielded', 'refusedBusy', 'refusedNotReady', 'failed', 'systemOnly', 'withHistory', 'workerStarts']) put(m, `launcher${k[0].toUpperCase()}${k.slice(1)}`, Number(p[k]));
  m.launcherCountsRead = !!p;
  if (!m.qwenTurns && !w.qwenTurns) return { status: 'not-run', code: 'NO_QWEN_TURNS', metrics: m };
  const ran = (m.warmRead + m.warmRemembered) > 0 || (p && (p.read + p.remembered) > 0);
  return { status: 'pass', code: !m.withWarmRecord && !p ? 'NOT_RECORDED_ON_THIS_BUILD' : ran ? 'WARM_READS_RAN' : 'WARM_READS_DID_NOT_RUN', metrics: m };
}

/** C6: where the voice's start goes on Qwen's turns and Apple's. Pure. */
export function voiceStartMetrics(records) {
  const m = {};
  const side = (xs, p) => {
    const v = xs.map((r) => r.voiceStart).filter((x) => x && typeof x === 'object');
    m[`${p}Turns`] = xs.length; m[`${p}WithParts`] = v.length;
    for (const k of ['wordsToRequestMs', 'behindAckMs', 'requestToSoundMs', 'queueWaitMs', 'synthFirstAudioMs', 'firstSentenceChars']) { const key = k.replace(/Ms$/, ''); put(m, `${p}${key[0].toUpperCase()}${key.slice(1)}Median${k.endsWith('Ms') ? 'Ms' : ''}`, median(v.map((x) => x[k]))); }
    put(m, `${p}RequestToSoundWorstMs`, worstTenth(v.map((x) => x.requestToSoundMs)));
    m[`${p}BrainStillWriting`] = v.filter((x) => x.brainStillWriting === true).length;
    m[`${p}QwenWritingAtSynth`] = v.filter((x) => x.qwenWritingAtSynth === true).length;
    m[`${p}BehindAck`] = v.filter((x) => x.behindAckMs > 100).length;
    // Request to sound, split by whether the model was still writing when the voice was asked (the contention question).
    put(m, `${p}SoundWhileWritingMedianMs`, median(v.filter((x) => x.brainStillWriting === true).map((x) => x.requestToSoundMs)));
    put(m, `${p}SoundAfterWritingMedianMs`, median(v.filter((x) => x.brainStillWriting === false).map((x) => x.requestToSoundMs)));
  };
  side(records.filter((r) => r.answeredBy === 'qwen' || r.answeredBy === 'apple-then-qwen'), 'qwen');
  side(records.filter((r) => r.answeredBy === 'apple'), 'apple');
  return m;
}
/** Names the largest part on Qwen's turns, from the medians. */
export function voiceStartCode(m) {
  if (!m.qwenWithParts) return 'NOT_RECORDED_ON_THIS_BUILD';
  const parts = [['BEHIND_ACKNOWLEDGMENT', m.qwenBehindAckMedianMs ?? 0], ['VOICE_QUEUE', m.qwenQueueWaitMedianMs ?? 0], ['SYNTHESIS', Math.max(0, (m.qwenSynthFirstAudioMedianMs ?? 0) - (m.qwenQueueWaitMedianMs ?? 0))], ['FIRST_SENTENCE_BEING_WRITTEN', m.qwenWordsToRequestMedianMs ?? 0]];
  const top = parts.sort((a, b) => b[1] - a[1])[0];
  if (top[1] < 500) return 'NO_PART_OVER_HALF_A_SECOND';
  return top[0] === 'SYNTHESIS' && m.qwenSoundWhileWritingMedianMs > 2 * (m.qwenSoundAfterWritingMedianMs ?? Infinity) ? 'SYNTHESIS_WHILE_QWEN_WRITES' : `LARGEST_${top[0]}`;
}
export async function voiceStartStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const mine = read.turns.filter((r) => r.at >= getScriptSince(nowOf(ctx)));
  const m = voiceStartMetrics(mine);
  if (!m.qwenTurns && !m.appleTurns) return { status: 'not-run', code: 'NO_TURNS', metrics: m };
  return { status: 'pass', code: voiceStartCode(m), metrics: m };
}

/** C9: Qwen's head start alongside Apple's decision: how often adopted or dropped, and what each cost. Pure. */
export function headStartMetrics(records) {
  const withFlag = records.filter((r) => r.route?.preScreen && r.route.preScreen !== 'follow-up' && r.route?.tier);
  const adopted = records.filter((r) => r.route?.headStart === 'adopted'), dropped = records.filter((r) => r.route?.headStart === 'dropped');
  const none = withFlag.filter((r) => !r.route.headStart && (r.answeredBy === 'qwen'));
  const routing = (r) => (Array.isArray(r.waits) ? r.waits.filter((w) => w?.name === 'routing-decision').reduce((n, w) => n + w.ms, 0) : null);
  const m = { flaggedTurns: withFlag.length, adopted: adopted.length, dropped: dropped.length, qwenWithoutHeadStart: none.length };
  put(m, 'adoptedAnswerMedianMs', median(adopted.map(answerMs))); put(m, 'droppedAnswerMedianMs', median(dropped.map(answerMs))); put(m, 'withoutAnswerMedianMs', median(none.map(answerMs)));
  put(m, 'adoptedFirstSoundMedianMs', median(adopted.map(firstSoundMs))); put(m, 'droppedFirstSoundMedianMs', median(dropped.map(firstSoundMs)));
  put(m, 'adoptedDecisionMedianMs', median(adopted.map(routing))); put(m, 'droppedDecisionMedianMs', median(dropped.map(routing))); put(m, 'withoutDecisionMedianMs', median(none.map(routing)));
  // On a dropped head start Apple answered while Qwen had been reading: Apple's first token there against Apple's elsewhere.
  put(m, 'droppedAppleFirstTokenMedianMs', median(dropped.map((r) => r.apple?.ttftMs)));
  put(m, 'otherAppleFirstTokenMedianMs', median(records.filter((r) => r.answeredBy === 'apple' && !r.route?.headStart).map((r) => r.apple?.ttftMs)));
  put(m, 'adoptedQwenReadMedianMs', median(adopted.map((r) => r.qwen?.promptReadMs)));
  if (m.droppedAppleFirstTokenMedianMs != null && m.otherAppleFirstTokenMedianMs != null) m.droppedCostToAppleMs = m.droppedAppleFirstTokenMedianMs - m.otherAppleFirstTokenMedianMs;
  return m;
}
export function headStartCode(m) {
  if (!m.adopted && !m.dropped) return 'NO_HEAD_STARTS';
  if (m.adopted + m.dropped < 5) return 'TOO_FEW_TO_JUDGE';
  if (m.dropped > m.adopted && (m.droppedCostToAppleMs ?? 0) > 500) return 'LOSS_MORE_DROPPED_THAN_ADOPTED';
  if (m.adopted >= m.dropped) return 'GAIN_MORE_ADOPTED_THAN_DROPPED';
  return 'MEASURED';
}
export async function headStartStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const t = nowOf(ctx), week = read.turns.filter((r) => r.at >= t - 7 * 86_400_000);
  const m = headStartMetrics(week);
  const s = headStartMetrics(read.turns.filter((r) => r.at >= getScriptSince(t)));
  m.runAdopted = s.adopted; m.runDropped = s.dropped;
  if (!week.length) return { status: 'not-run', code: 'NO_TURNS_IN_SEVEN_DAYS', metrics: m };
  return { status: 'pass', code: headStartCode(m), metrics: m };
}

/** C1/C3/C4: where launcher calls spent their time during the turns of this part. Pure. */
export function loadMetrics(records) {
  const l = records.map((r) => r.load).filter((x) => x && typeof x === 'object');
  const m = { turns: records.length, withLoad: l.length };
  for (const k of ['pageWorstMs', 'launcherWorstMs', 'nativeWorstMs', 'lagWorstMs', 'stalledWorstMs', 'firstByteWorstMs']) { const key = k.replace(/WorstMs$/, ''); put(m, `${key}MedianMs`, median(l.map((x) => x[k]))); put(m, `${key}WorstMs`, l.length ? Math.max(...l.map((x) => (Number.isFinite(x[k]) ? x[k] : 0))) : null); }
  return m;
}
/** Names where the slowest call went: this page's thread, the browser's queue, the launcher, or the native app. */
export function loadCode(m) {
  if (!m.withLoad) return 'NOT_RECORDED_ON_THIS_BUILD';
  const worst = m.pageWorstMs ?? 0;
  if (worst < 1000 && (m.stalledWorstMs ?? 0) < 1000 && (m.lagWorstMs ?? 0) < 1000) return 'NO_SLOW_CALLS';
  const parts = [['BROWSER_HELD_REQUESTS', m.stalledWorstMs ?? 0], ['PAGE_THREAD_BUSY', m.lagWorstMs ?? 0], ['NATIVE_APP_SLOW', m.nativeWorstMs ?? 0], ['LAUNCHER_SLOW', Math.max(0, (m.launcherWorstMs ?? 0) - (m.nativeWorstMs ?? 0))]].sort((a, b) => b[1] - a[1]);
  return parts[0][1] >= 500 ? `SLOWEST_${parts[0][0]}` : 'SLOW_BUT_UNPLACED';
}
export async function loadStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const mine = read.turns.filter((r) => r.at >= getScriptSince(nowOf(ctx)));
  const m = loadMetrics(mine);
  if (!mine.length) return { status: 'not-run', code: 'NO_TURNS', metrics: m };
  return { status: 'pass', code: loadCode(m), metrics: m };
}

/* ── part: onit-a-spoken (P4) — five fixed sentences, read aloud ── */
export const SPOKEN = Object.freeze([
  { id: 'p1', text: 'What is that?' },
  { id: 'p2', text: 'What is the capital of France?' },
  { id: 'p3', text: 'Tell me, in one sentence, why the sky is blue.' },
  { id: 'p4', text: 'I am thinking about moving my desk closer to the window, so what should I check first?' },
  { id: 'p5', text: 'Thanks, that helps.' },
]);
export const ASK_SPOKEN = `Spoken part (about three minutes). Start a new voice conversation with TAI (end the current one first if one is on). Read these five sentences out loud, one at a time, at your normal pace, and wait for TAI to finish answering before the next:\n${SPOKEN.map((s, i) => `  ${i + 1}. ${s.text}`).join('\n')}\nThen end the conversation.`;
const words = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
/** Which fixed sentence a recognised prompt is: the same words, or most of them (the recogniser may drop or change one). */
export function spokenMatch(prompt) {
  const p = words(prompt); if (!p.length) return null;
  let best = null;
  for (const s of SPOKEN) { const w = words(s.text), hit = w.filter((x) => p.includes(x)).length, score = hit / Math.max(w.length, p.length); if (score >= 0.7 && (!best || score > best.score)) best = { id: s.id, score }; }
  return best?.id ?? null;
}
export function spokenMetrics(records, starts = []) {
  const spoken = records.filter((r) => r.stages?.speechEnd != null || r.finish);
  const by = new Map();
  for (const r of [...spoken].sort((a, b) => a.at - b.at)) { const id = spokenMatch(r.text?.prompt); if (id) { if (!by.has(id)) by.set(id, []); by.get(id).push(r); } }
  const all = [...by.values()].flat(), last = [...by.values()].map((rs) => rs[rs.length - 1]);
  const m = { sentences: SPOKEN.length, sentencesHeard: by.size, replies: all.length, repliesPerSentenceMax: by.size ? Math.max(...[...by.values()].map((rs) => rs.length)) : 0 };
  m.finishCompleteRequest = last.filter((r) => r.finish?.rule === 'complete-request').length; m.finishDefault = last.filter((r) => r.finish?.rule === 'default').length;
  const waitOf = (r) => (Array.isArray(r.waits) ? r.waits.find((w) => w?.name === 'end-of-speech-delay')?.ms : null) ?? r.finish?.silenceMs ?? null;
  put(m, 'finishMedianMs', median(last.map(waitOf))); put(m, 'finishWorstMs', worstTenth(last.map(waitOf)));
  put(m, 'finishCompleteMedianMs', median(last.filter((r) => r.finish?.rule === 'complete-request').map(waitOf)));
  m.cutOffs = last.filter((r) => r.outcome?.cutOff === true).length;
  m.restarts = all.filter((r) => r.outcome?.unheardReason === 'late-revision').length;
  put(m, 'revisionSettleMedianMs', median(all.flatMap((r) => (Array.isArray(r.waits) ? r.waits.filter((w) => w?.name === 'revision-settle').map((w) => w.ms) : []))));
  put(m, 'previousReplySettleWorstMs', worstTenth(all.flatMap((r) => (Array.isArray(r.waits) ? r.waits.filter((w) => w?.name === 'previous-reply-settle').map((w) => w.ms) : []))));
  put(m, 'firstSoundMedianMs', median(last.map(firstSoundMs))); put(m, 'answerMedianMs', median(last.map(answerMs)));
  m.acknowledged = last.filter((r) => r.ack).length; m.ackHeard = last.filter((r) => r.ack?.heard === true).length; m.ackRepeats = all.filter((r) => r.ack?.repeat === true).length;
  m.pointingClosedEarly = (by.get('p1') ?? []).some((r) => r.finish?.rule === 'complete-request');
  m.starts = starts.length; m.startsAnswered = starts.filter((d) => d.outcome === 'answered').length; m.startsEndedBeforeReply = starts.filter((d) => d.outcome === 'ended-before-reply').length;
  put(m, 'startFirstSoundMedianMs', median(starts.map((d) => d.firstSoundMs)));
  return m;
}
export async function spokenStep(ctx) {
  const p = await ownerPart(ctx, 'spoken', ASK_SPOKEN); if (p.out) return p.out;
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const d = await launcher(ctx, '/tai/telemetry/decisions?kind=conversation-start&limit=200');
  const starts = d.ok && Array.isArray(d.body?.decisions) ? d.body.decisions.filter((x) => x && x.kind === 'conversation-start' && Number(x.at) >= p.since - 60_000) : [];
  const m = spokenMetrics(read.turns.filter((r) => r.at >= p.since), starts);
  m.rereadLastRun = p.reread;
  if (!m.sentencesHeard) return { status: 'not-run', code: 'NO_SPOKEN_SENTENCES_FOUND', metrics: m };
  const code = m.sentencesHeard < SPOKEN.length ? 'SOME_SENTENCES_NOT_FOUND' : m.cutOffs || m.restarts ? 'MEASURED_WITH_CUT_OFFS' : !m.starts ? 'MEASURED_NO_START_RECORDED' : 'MEASURED';
  return { status: 'pass', code, metrics: m };
}

/* ── part: onit-a-continuity ── */
export const ASK_CONTINUITY = 'Continuity check (about one minute): in LocAI open Decision Lab → TAI\'s models → Health. On the "Feels fast" card press "Run the continuity check". TAI answers one question, the check ends that conversation, starts a second one with another question and ends that too. Wait until the card says "Done".';
export async function continuityAskStep(ctx) {
  const p = await ownerPart(ctx, 'continuity', ASK_CONTINUITY); if (p.out) return p.out;
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), p.since);
  const lead = found.find((t) => t.kind === 'continuity-lead'), second = found.find((t) => t.kind === 'second-conversation');
  const m = { leadFound: !!lead, secondFound: !!second, differentConversations: !!lead && !!second && lead.record.sessionId !== second.record.sessionId, rereadLastRun: p.reread };
  if (lead) put(m, 'leadFirstSoundMs', firstSoundMs(lead.record));
  if (!lead && !second) return { status: 'not-run', code: 'NO_CONTINUITY_TURNS', metrics: m };
  return { status: m.differentConversations ? 'pass' : 'fail', code: m.differentConversations ? 'TWO_CONVERSATIONS' : 'SECOND_CONVERSATION_NOT_STARTED', metrics: m };
}

/* ── part: onit-a-desk ── */
export const ASK_DESK = `Shut the sandbox VM down first (it competes for memory). ${ASK_LOOK.replace(/ Wait for TAI to answer, then answer y here \(s to skip\)\.$/, ' Wait for TAI to answer.')}`;
export async function deskLookPartStep(ctx) {
  return deskLookRead({ ...ctx, ask: ctx.ask ? () => askOwner(ctx, `${ASK_DESK} Answer y when it is done, or s to skip.`) : null });
}

/* ── part: onit-a-checkup (P5): only when the prompt text changed since the last passing run ── */
const passFile = (ctx) => join(ctx.root, '.locai', 'probe', 'onit-checkup-pass.json');
export const promptHash = (text) => createHash('sha256').update(`${text.old}\u0000${text.new}`).digest('hex');
export async function checkupGatedStep(ctx) {
  const text = await (ctx.checkupInstructions ?? loadCheckupInstructions)(ctx.root);
  if (text.error) return { status: 'not-run', code: text.error };
  const hash = promptHash(text);
  let last = null; try { last = JSON.parse(readFileSync(passFile(ctx), 'utf8')); } catch { /* no passing run recorded on this Mac */ }
  if (last?.hash === hash && !ctx.force) return { status: 'not-run', code: 'PROMPT_UNCHANGED_SINCE_PASS', metrics: { daysSincePass: Math.max(0, Math.round((nowOf(ctx) - Number(last.at)) / 86_400_000)), promptChars: text.new.length } };
  const r = await (ctx.checkupRun ?? checkupRun)({ ...ctx, checkupInstructions: async () => text });
  if (r.status === 'pass' && r.code === 'CHECKUP_NEW_AT_LEAST_OLD') { try { mkdirSync(join(ctx.root, '.locai', 'probe'), { recursive: true }); writeFileSync(passFile(ctx), JSON.stringify({ hash, at: nowOf(ctx) })); } catch { /* it will simply run again next time */ } }
  if (r.metrics) r.metrics.promptChangedSincePass = !!last;
  return r;
}

/* ── part: onit-a-week, P6 (report only): `fm respond --model pcc` beside the existing shortcut route ── */
export const PCC_SENTENCE = 'In one short sentence, what colour is a clear daytime sky?';
export const PCC_PICTURE_QUESTION = 'In one short sentence, what shape and colour do you see?';
export const PCC_MAX_CALLS = 2;
const run = (cmd, args, ms) => new Promise((resolve) => { const t0 = Date.now(); execFile(cmd, args, { timeout: ms, maxBuffer: 1 << 20 }, (err, stdout) => resolve({ ms: Date.now() - t0, code: err ? (err.code === 'ENOENT' ? 'ENOENT' : err.killed ? 'TIMEOUT' : Number.isInteger(err.code) ? err.code : 1) : 0, chars: String(stdout ?? '').trim().length })); });
/** At most two calls a run, on LocAI's own fixed sentence and one synthetic picture. Ty's words and pictures are never sent. */
export async function pccStep(ctx) {
  if ((ctx.platform ?? process.platform) !== 'darwin' && !ctx.exec) return { status: 'not-run', code: 'PLATFORM' };
  const exec = ctx.exec ?? run, m = { calls: 0, maxCalls: PCC_MAX_CALLS };
  const text = await exec('fm', ['respond', '--model', 'pcc', PCC_SENTENCE], 90_000); m.calls++;
  if (text.code === 'ENOENT') return { status: 'not-run', code: 'FM_NOT_FOUND', metrics: m };
  m.textAnswered = text.code === 0 && text.chars > 0; put(m, 'textMs', text.ms); m.textExit = typeof text.code === 'number' ? text.code : -1; if (text.code === 'TIMEOUT') m.textTimedOut = true;
  const file = join(tmpdir(), `locai-pcc-${process.pid}.png`);
  try {
    writeFileSync(file, Buffer.from(pngOf('red-circle')));
    const pic = await exec('fm', ['respond', '--model', 'pcc', '--image', file, PCC_PICTURE_QUESTION], 90_000); m.calls++;
    m.pictureAnswered = pic.code === 0 && pic.chars > 0; put(m, 'pictureMs', pic.ms); m.pictureExit = typeof pic.code === 'number' ? pic.code : -1; if (pic.code === 'TIMEOUT') m.pictureTimedOut = true;
  } catch { m.pictureAnswered = false; } finally { try { rmSync(file, { force: true }); } catch { /* temp file */ } }
  // Beside it: the existing route (the Shortcut LocAI runs), from the last seven days of Ty's own turns. Times only.
  const read = await readTurns(ctx);
  if (!read.notRun) {
    const t = nowOf(ctx), cloud = read.turns.filter((r) => r.at >= t - 7 * 86_400_000 && r.answeredBy === 'cloud');
    m.shortcutTurnsWeek = cloud.length;
    put(m, 'shortcutWaitMedianMs', median(cloud.map((r) => (Array.isArray(r.waits) ? r.waits.filter((w) => w?.name === 'private-cloud').reduce((n, w) => n + w.ms, 0) : null))));
    put(m, 'shortcutAnswerSoundMedianMs', median(cloud.map(answerMs)));
  }
  return { status: 'pass', code: m.textAnswered ? (m.pictureAnswered ? 'MEASURED_TEXT_AND_PICTURE' : 'MEASURED_TEXT_ONLY') : 'FM_DID_NOT_ANSWER', metrics: m };
}

/** How many turns each of the speed check's figures rests on, by what LocAI did with each turn (the Health card's rule). */
export async function kindCountsStep(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), getScriptSince(nowOf(ctx)));
  const m = { scripted: found.length };
  for (const k of ['light', 'thinking', 'follow-up']) { const key = k.replace(/-(.)/, (_, c) => c.toUpperCase()); m[`${key}ByScript`] = found.filter((t) => t.kind === k).length; m[`${key}ByWhatLocaiDid`] = found.filter((t) => ['light', 'thinking', 'follow-up'].includes(t.kind) && turnKind(t.record, t.kind) === k).length; }
  m.relabelled = found.filter((t) => ['light', 'thinking', 'follow-up'].includes(t.kind) && turnKind(t.record, t.kind) !== t.kind).length;
  if (!found.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics: m };
  return { status: 'pass', code: m.relabelled ? 'SOME_TURNS_COUNTED_BY_WHAT_LOCAI_DID' : 'SCRIPT_AND_LOCAI_AGREE', metrics: m };
}
