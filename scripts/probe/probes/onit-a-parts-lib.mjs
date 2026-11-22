// v6.8.7.4 Owner Checkpoint A — the probe repairs (P1–P6) and the correctives' measurements (C5, C6, C9, load).
// `onit-a` took 45 minutes and lost three steps, so it is now parts Ty runs alone, each with its own receipt:
//   onit-a-speed · onit-a-spoken · onit-a-continuity · onit-a-desk · onit-a-checkup · onit-a-week
// Same method as the rest (onit-lib.mjs): LocAI's own turn records are read from the running launcher on loopback, a
// record's text is compared to fixed sentences inside this file and never leaves it, and a step returns a status, a
// code and numbers or true/false only.
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, realpathSync, accessSync, constants as fsConstants, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launcher } from './launcher-client.mjs';
import { loadScript, readTurns, scriptTurns, setScriptSince, getScriptSince, warmDifferenceMetrics } from './onit-lib.mjs';
import { kindStep, deskLookStep as deskLookRead, ASK_LOOK } from './onit-a-lib.mjs';
import { checkupLayoutsStep as checkupRun, loadCheckupInstructions } from './onit-a-qwen-lib.mjs';
import { pngOf } from './onit-a-apple-picture-pictures.mjs';
import { median, worstTenth, firstSoundMs, answerMs, turnKind, isLook } from '../../tai-store/turn-measures.mjs';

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
export const ASK_SPEED = 'Speed check (about five minutes): in LocAI open Decision Lab → TIA\'s models → Health. On the "Feels fast" card press "Run the speed check". TIA starts answering fifteen questions out loud; after each answer begins she stops, waits a few seconds and goes on by herself. Don\'t talk over her. Wait until the card says "Done".';
/** Asks Ty to run the speed check, then reports the light turns. The script's real duration is on the receipt. */
export async function speedLightStep(ctx) {
  const p = await ownerPart(ctx, ctx.part ?? 'speed', ctx.askText ?? ASK_SPEED); if (p.out) return p.out;   // onit-b reuses this step with its own marker and its own words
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
/** Corrective round 2 (Q1): "after a pause" is a turn whose warm read had finished at least this long before it began
 *  (the speed check now waits for the warm read, then two seconds). Anything else is back to back: the warm read was
 *  still running, gave way, or finished less than this before the turn. (It used to mean a 60 s gap, which no turn of the
 *  check ever had.) */
export const PAUSE_MS = 1500;
export function warmReadMetrics(records) {
  const q = [...records].filter((r) => r?.qwen && Number.isFinite(r.qwen.promptTokens)).sort((a, b) => a.at - b.at);
  const m = { qwenTurns: q.length, withWarmRecord: q.filter((r) => r.qwen.warmRead).length };
  for (const s of ['read', 'remembered', 'yielded', 'refused', 'failed', 'pending', 'none']) m[`warm${s[0].toUpperCase()}${s.slice(1)}`] = q.filter((r) => r.qwen.warmRead?.state === s).length;
  m.warmWithHistory = q.filter((r) => r.qwen.warmRead?.history === true && ['read', 'remembered'].includes(r.qwen.warmRead.state)).length;
  const share = (r) => (r.qwen.promptTokens > 0 && Number.isFinite(r.qwen.cachedPromptTokens) ? (100 * r.qwen.cachedPromptTokens) / r.qwen.promptTokens : null);
  const rested = (r) => { const w = r.qwen.warmRead; return !!w && ['read', 'remembered'].includes(w.state) && Number.isFinite(w.agoMs) && w.agoMs >= PAUSE_MS; };
  const back = [], paused = [], backRead = [], pausedRead = [];
  for (const r of q) { const s = share(r); if (!r.qwen.warmRead || s == null) continue; if (rested(r)) { paused.push(s); pausedRead.push(r.qwen.promptReadMs); } else { back.push(s); backRead.push(r.qwen.promptReadMs); } }
  m.backToBackTurns = back.length; m.afterPauseTurns = paused.length;
  put(m, 'backToBackCachedSharePct', median(back)); put(m, 'afterPauseCachedSharePct', median(paused));
  put(m, 'backToBackReadMedianMs', median(backRead)); put(m, 'afterPauseReadMedianMs', median(pausedRead));
  put(m, 'warmReadMedianMs', median(q.map((r) => r.qwen.warmRead?.ms)));
  Object.assign(m, warmDifferenceMetrics(q));   // R-K3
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
  for (const [k, v] of Object.entries(w)) if (/^differs/.test(k)) m[`week${k[0].toUpperCase()}${k.slice(1)}`] = v;   // R-K3, the week's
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
    // C2 (the close): how the first piece was cut. `break`: at its first natural break (a comma, a colon, a dash), so the voice
    // did not wait for a whole first sentence.
    for (const c of ['break', 'sentence', 'size', 'end']) m[`${p}FirstCut${c[0].toUpperCase()}${c.slice(1)}`] = v.filter((x) => x.firstCut === c).length;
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

/** R-K4: the turn records' native calls by name (`load.ops`): for the five names seen most often, how many, the app's own time
 *  (median and worst), how long they waited for the app's main thread (median) and the page's time (median). An op name is a
 *  code identifier ('senses.appleModel.decide'); its dots become camel case so it is a metric key ('opSensesAppleModelDecide…'). */
export const opKey = (op) => `op${String(op).split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('').slice(0, 28)}`;
export function opMetrics(records, top = 5) {
  const by = new Map();
  for (const r of records) for (const o of Array.isArray(r?.load?.ops) ? r.load.ops : []) {
    if (!o || typeof o.op !== 'string' || !/^[A-Za-z][A-Za-z0-9._-]{0,59}$/.test(o.op)) continue;
    if (!by.has(o.op)) by.set(o.op, []);
    by.get(o.op).push(o);
  }
  const m = { opNames: by.size }, used = new Set();
  for (const [op, xs] of [...by.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1)).slice(0, top)) {
    const k = opKey(op); if (used.has(k)) continue; used.add(k);
    m[`${k}Count`] = xs.length;
    const native = xs.map((x) => x.nativeMs).filter(Number.isFinite);
    put(m, `${k}NativeMedianMs`, median(native)); if (native.length) put(m, `${k}NativeWorstMs`, Math.max(...native));
    put(m, `${k}QueuedMedianMs`, median(xs.map((x) => x.queuedMs))); put(m, `${k}PageMedianMs`, median(xs.map((x) => x.pageMs)));
  }
  return m;
}
/** C1/C3/C4: where launcher calls spent their time during the turns of this part. Pure. */
export function loadMetrics(records) {
  const l = records.map((r) => r.load).filter((x) => x && typeof x === 'object');
  const m = { turns: records.length, withLoad: l.length };
  for (const k of ['pageWorstMs', 'launcherWorstMs', 'nativeWorstMs', 'lagWorstMs', 'stalledWorstMs', 'firstByteWorstMs']) { const key = k.replace(/WorstMs$/, ''); put(m, `${key}MedianMs`, median(l.map((x) => x[k]))); put(m, `${key}WorstMs`, l.length ? Math.max(...l.map((x) => (Number.isFinite(x[k]) ? x[k] : 0))) : null); }
  // Corrective round 2 (R4): how many connections the page held open to the launcher at once, and of what kind.
  const open = l.filter((x) => Number.isFinite(x.openWorst));
  m.withOpenCount = open.length;
  if (open.length) {
    put(m, 'openMedian', median(open.map((x) => x.openWorst))); put(m, 'openWorst', Math.max(...open.map((x) => x.openWorst)));
    m.turnsAtSixOrMore = open.filter((x) => x.openWorst >= 6).length;
    for (const k of ['events', 'reply', 'desk', 'poll', 'warm', 'call']) put(m, `open${k[0].toUpperCase()}${k.slice(1)}Worst`, Math.max(0, ...open.map((x) => Number(x.openKinds?.[k]) || 0)));
  }
  // R6: the routing decision as the turn waited for it, beside the model's own time inside it.
  const routed = records.filter((r) => Number.isFinite(r.route?.decideMs));
  if (routed.length) { m.routedByModel = routed.length; put(m, 'routeModelMedianMs', median(routed.map((r) => r.route.decideMs))); put(m, 'routeWaitMedianMs', median(routed.map((r) => (Array.isArray(r.waits) ? r.waits.find((w) => w?.name === 'routing-decision')?.ms : null) ?? r.route.routeMs))); }
  // R5/R6: the browser's longest hold by what was being asked for (a native call, the stores, a model or the voice).
  for (const k of ['stalledNativeMs', 'stalledStoreMs', 'stalledModelMs', 'slowQueuedMs']) { const xs = l.map((x) => x[k]).filter(Number.isFinite); if (xs.length) { put(m, k.replace(/Ms$/, 'MedianMs'), median(xs)); put(m, k.replace(/Ms$/, 'WorstMs'), Math.max(...xs)); } }
  Object.assign(m, opMetrics(records));   // R-K4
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
/** Corrective round 2 (Q6): after sentence 1 TAI should ask what Ty means (nothing may turn on), and Ty answers in his
 *  own words; sentence 4 mentions his desk and a window and must not start a camera or a screen look. */
export const DESK_SENTENCE_ID = 'p4', POINTING_ID = 'p1';
export const ASK_SPOKEN = `Spoken part (about four minutes). Start a new voice conversation with TIA (end the current one first if one is on). Read these out loud, one at a time, at your normal pace, and wait for TIA to finish before the next:\n  1. ${SPOKEN[0].text}\n     TIA should ask what you mean. Answer her in your own words, whatever is true (for example that you meant nothing in particular). If you say it is on your screen, in your hand or on your desk, she takes one look.\n${SPOKEN.slice(1).map((x, i) => `  ${i + 2}. ${x.text}`).join('\n')}\nNo camera should come on at sentence 4. Then end the conversation.`;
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
  // A sentence got a reply when one of its turns made a first sound, or was delivered (heard, or as text).
  const replied = [...by.values()].filter((rs) => rs.some((r) => Number.isFinite(firstSoundMs(r)) || r.outcome?.delivery === 'heard' || r.outcome?.delivery === 'text-only')).length;
  const m = { sentences: SPOKEN.length, sentencesHeard: by.size, sentencesReplied: replied, replies: all.length, repliesPerSentenceMax: by.size ? Math.max(...[...by.values()].map((rs) => rs.length)) : 0 };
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
  // R7: when LocAI Voice closed sentence 1 itself, what the short-silence close saw of it.
  const e1 = (by.get(POINTING_ID) ?? []).map((r) => r.finish?.early).find(Boolean);
  if (e1) { put(m, 'pointingPartials', e1.partials); put(m, 'pointingPartialsHeld', e1.held); m.pointingLastPartialComplete = e1.qualified === true; m.pointingFinalComplete = e1.finalQualified === true; put(m, 'pointingSinceLastChangeMs', e1.sinceChangeMs); if (e1.ambient) m.pointingAmbient = true; }
  const early = last.map((r) => r.finish?.early).filter(Boolean);
  m.defaultClosesWithFacts = early.length; m.defaultClosesNoPartial = early.filter((e) => !e.partials).length; m.defaultClosesCompleteOnlyAtFinal = early.filter((e) => e.partials > 0 && !e.qualified && e.finalQualified).length;
  m.defaultClosesCompleteButNotClosed = early.filter((e) => e.qualified).length;
  // Q6 / R1–R3: sentence 1 gets the clarifying question and no look; the turn after it is Ty's own answer; sentence 4 starts nothing.
  const p1 = (by.get(POINTING_ID) ?? []).at(-1) ?? null, p4 = (by.get(DESK_SENTENCE_ID) ?? []).at(-1) ?? null;
  m.pointingFound = !!p1; m.pointingAsked = !!p1 && p1.route?.intent === 'clarify'; m.pointingLooked = !!p1 && isLook(p1);
  const ordered = [...spoken].sort((a, b) => a.at - b.at), after = p1 ? ordered.find((r) => r.at > p1.at && r.sessionId === p1.sessionId) ?? null : null;
  const answer = after && !spokenMatch(after.text?.prompt) ? after : null;
  m.answerFound = !!answer;
  if (answer) { const w = Array.isArray(answer.waits) ? answer.waits.find((x) => x?.name === 'pointing-read') : null; m.answerReadByModel = !!w; put(m, 'answerReadMs', w?.ms); m.answerLooked = isLook(answer); put(m, 'answerFirstSoundMs', firstSoundMs(answer)); }
  m.sentence4Found = !!p4; m.sentence4Looked = !!p4 && (isLook(p4) || (Array.isArray(p4.waits) && p4.waits.some((x) => x?.name === 'look-capture' || x?.name === 'desk-look')));
  m.starts = starts.length; m.startsAnswered = starts.filter((d) => d.outcome === 'answered').length; m.startsEndedBeforeReply = starts.filter((d) => d.outcome === 'ended-before-reply').length;
  put(m, 'startFirstSoundMedianMs', median(starts.map((d) => d.firstSoundMs)));
  return m;
}
const by1 = (m) => m.pointingFound === true;
export async function spokenStep(ctx) {
  const p = await ownerPart(ctx, 'spoken', ASK_SPOKEN); if (p.out) return p.out;
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const d = await launcher(ctx, '/tai/telemetry/decisions?kind=conversation-start&limit=200');
  const starts = d.ok && Array.isArray(d.body?.decisions) ? d.body.decisions.filter((x) => x && x.kind === 'conversation-start' && Number(x.at) >= p.since - 60_000) : [];
  const m = spokenMetrics(read.turns.filter((r) => r.at >= p.since), starts);
  m.rereadLastRun = p.reread;
  if (!m.sentencesHeard) return { status: 'not-run', code: 'NO_SPOKEN_SENTENCES_FOUND', metrics: m };
  if (m.sentence4Looked) return { status: 'fail', code: 'DESK_SENTENCE_STARTED_A_LOOK', metrics: m };
  if (m.pointingLooked) return { status: 'fail', code: 'POINTING_QUESTION_STARTED_A_LOOK', metrics: m };
  if (by1(m) && !m.pointingAsked) return { status: 'fail', code: 'POINTING_QUESTION_NOT_ASKED_ABOUT', metrics: m };
  // Q4: a sentence with no reply, or not found at all, is a FAIL (it used to pass with SOME_SENTENCES_NOT_FOUND at 1 of 5).
  if (m.sentencesHeard < SPOKEN.length) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND', metrics: m };
  if (m.sentencesReplied < m.sentencesHeard) return { status: 'fail', code: 'SOME_SENTENCES_NO_REPLY', metrics: m };
  const code = m.cutOffs || m.restarts ? 'MEASURED_WITH_CUT_OFFS' : !m.answerFound ? 'MEASURED_NO_ANSWER_TO_THE_QUESTION_FOUND' : !m.starts ? 'MEASURED_NO_START_RECORDED' : 'MEASURED';
  return { status: 'pass', code, metrics: m };
}

/* ── part: onit-a-continuity ── */
export const ASK_CONTINUITY = 'Continuity check (two to seven minutes): in LocAI open Decision Lab → TIA\'s models → Health. On the "Feels fast" card press "Run the continuity check". TIA answers one question, the check ends that conversation, waits for TIA to write her note about it (the card says so; up to five minutes), then starts a second conversation with another question and ends that too. Wait until the card says "Done".';
export async function continuityAskStep(ctx) {
  const p = await ownerPart(ctx, ctx.part ?? 'continuity', ctx.askText ?? ASK_CONTINUITY); if (p.out) return p.out;
  const read = await readTurns(ctx); if (read.notRun) return read.notRun;
  const found = scriptTurns(read.turns, ctx.script ?? loadScript(ctx.root), p.since);
  const lead = found.find((t) => t.kind === 'continuity-lead'), second = found.find((t) => t.kind === 'second-conversation');
  const m = { leadFound: !!lead, secondFound: !!second, differentConversations: !!lead && !!second && lead.record.sessionId !== second.record.sessionId, rereadLastRun: p.reread };
  if (lead) put(m, 'leadFirstSoundMs', firstSoundMs(lead.record));
  if (!lead && !second) return { status: 'not-run', code: 'NO_CONTINUITY_TURNS', metrics: m };
  return { status: m.differentConversations ? 'pass' : 'fail', code: m.differentConversations ? 'TWO_CONVERSATIONS' : 'SECOND_CONVERSATION_NOT_STARTED', metrics: m };
}

/* ── part: onit-a-desk ── */
export const ASK_DESK = `Shut the sandbox VM down first (it competes for memory). ${ASK_LOOK.replace(/ Wait for TAI to answer, then answer y here \(s to skip\)\.$/, ' Wait for TIA to answer.')}`;
export async function deskLookPartStep(ctx) {
  return deskLookRead({ ...ctx, ask: ctx.ask ? () => askOwner(ctx, `${ASK_DESK} Answer y when it is done, or s to skip.`) : null });
}

/* ── part: onit-a-checkup (P5): only when the prompt text changed since the last passing run ── */
const passFile = (ctx) => join(ctx.root, '.locai', 'probe', 'onit-checkup-pass.json');
export const promptHash = (text) => createHash('sha256').update(`${text.old}\u0000${text.new}`).digest('hex');
export async function checkupGatedStep(ctx) {
  const text = await (ctx.checkupInstructions ?? loadCheckupInstructions)(ctx.root);
  if (text.error) return { status: 'not-run', code: text.error };
  // The check-up's own questions count too (round 2 added two to "Picks up where you left off"): a change there runs it again.
  let sets = ''; try { const dir = join(ctx.root, 'scripts', 'tai-native', 'evals', 'datasets'); for (const f of readdirSync(dir).filter((x) => x.endsWith('.json')).sort()) sets += createHash('sha256').update(readFileSync(join(dir, f))).digest('hex'); } catch { sets = ''; }
  const hash = ctx.checkupInstructions ? promptHash(text) : createHash('sha256').update(`${promptHash(text)}\u0000${sets}`).digest('hex');
  let last = null; try { last = JSON.parse(readFileSync(passFile(ctx), 'utf8')); } catch { /* no passing run recorded on this Mac */ }
  // Corrective round 2 (Q5): a passing run's scores are kept with the marker, so a later run of this part still shows
  // them (on 0f664d19 the check-up ran and passed, that receipt was replaced before it was posted, and the next run said
  // only "unchanged"). A marker written before this build holds no scores: the check-up then runs once more.
  if (last?.hash === hash && !ctx.force && last.metrics && typeof last.metrics === 'object') return { status: 'not-run', code: 'PROMPT_UNCHANGED_SINCE_PASS', metrics: { ...last.metrics, daysSincePass: Math.max(0, Math.round((nowOf(ctx) - Number(last.at)) / 86_400_000)), promptChars: text.new.length, scoresFromEarlierRun: true } };
  const r = await (ctx.checkupRun ?? checkupRun)({ ...ctx, checkupInstructions: async () => text });
  if (r.status === 'pass' && r.code === 'CHECKUP_NEW_AT_LEAST_OLD') { try { mkdirSync(join(ctx.root, '.locai', 'probe'), { recursive: true }); writeFileSync(passFile(ctx), JSON.stringify({ hash, at: nowOf(ctx), metrics: r.metrics ?? {} })); } catch { /* it will simply run again next time */ } }
  if (r.metrics && last?.hash === hash) r.metrics.ranAgainForItsScores = true;
  if (r.metrics) r.metrics.promptChangedSincePass = !!last;
  return r;
}

/* ── part: onit-a-week, P6 (report only): `fm respond --model pcc` beside the existing shortcut route ── */
export const PCC_SENTENCE = 'In one short sentence, what colour is a clear daytime sky?';
export const PCC_PICTURE_QUESTION = 'In one short sentence, what shape and colour do you see?';
export const PCC_MAX_CALLS = 2;
/** Corrective round 2 (Q3): on Ty's Mac both calls ended in 0.1 s with nothing to read back (the old launcher kept no
 *  error text and left the tool's input open). Now: the tool by its full path when it is there, its input closed (a
 *  command-line tool that finds an open pipe on its input may wait on it or refuse), and the first line it wrote to its
 *  error output kept. A launch that fails at once is tried once more inside a terminal (`script`), which is how it runs
 *  for Ty. Still at most two fm calls a run.
 *
 *  Corrective round 3 (Q2), the receipt of c4e3f88 (FM_DID_NOT_ANSWER, fmAtUsrBin false, exit -1 twice in 67 ms, no terminal
 *  retry, no error text, while `which fm` printed /usr/bin/fm): the step ran its calls through `ctx.exec`. Under the kit that
 *  is `spawnSync` (kit.mjs defaultExec), whose result has `status` and `stdout` and none of the `{ ms, code, chars, error }`
 *  this step reads, and whose third argument (the 90 000 ms) is an options object, not a time. So `fm` was never looked for
 *  (`ctx.exec` set skips the existsSync search: fmAtUsrBin false), `code` was undefined (not ENOENT, not 0: exit -1),
 *  `ms` was undefined (no textMs, and `undefined < 3000` is false: no terminal retry), `error` was undefined (no detail).
 *  The calls did run, through the PATH, and the receipt could not say what they did. The step now runs its own `run` unless a
 *  test hands it `ctx.fmRun`, and records what it saw of the tool (`fmFacts`) beside whatever the calls report. */
export const FM_PATHS = ['/usr/bin/fm', '/usr/local/bin/fm', '/opt/homebrew/bin/fm'];
const firstLine = (x) => String(x ?? '').split('\n').map((l) => l.trim()).find(Boolean)?.slice(0, 160) ?? '';
const run = (cmd, args, ms, { keepOut = false } = {}) => new Promise((resolve) => {
  const t0 = Date.now(); let out = '', err = '', done = false, child;
  const end = (code, extra = {}) => { if (done) return; done = true; clearTimeout(timer); resolve({ ms: Date.now() - t0, code, chars: out.trim().length, error: firstLine(err) || extra.error || '', ...(extra.signal ? { signal: extra.signal } : {}), ...(extra.errno ? { errno: extra.errno } : {}), ...(keepOut ? { out: firstLine(out) } : {}), ...(err ? { stderrFirst: firstLine(err) } : {}) }); };
  const timer = setTimeout(() => { try { child?.kill('SIGKILL'); } catch { /* gone */ } end('TIMEOUT'); }, ms);
  try {
    child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.on('data', (d) => { if (out.length < 1 << 20) out += d; }); child.stderr.on('data', (d) => { if (err.length < 1 << 16) err += d; });
    child.on('error', (e) => end(e?.code === 'ENOENT' ? 'ENOENT' : 'SPAWN_FAILED', { error: String(e?.code ?? e?.message ?? e), errno: String(e?.code ?? 'unknown') }));
    child.on('close', (code, signal) => end(Number.isInteger(code) ? code : 'KILLED', signal ? { signal: String(signal), error: `ended by ${signal}` } : {}));
  } catch (e) { end('SPAWN_FAILED', { error: String(e?.code ?? e?.message ?? e), errno: String(e?.code ?? 'unknown') }); }
});
const exitOf = (r) => (typeof r.code === 'number' ? r.code : -1);
const errnoOf = (e) => String(e?.code ?? 'ERR');
const classOf = (real) => (real === '/usr/bin/fm' ? 'same-path' : real.startsWith('/usr/bin/') ? 'usr-bin' : real.startsWith('/System/') ? 'system' : /^(\/usr\/local\/|\/opt\/homebrew\/)/.test(real) ? 'local-or-brew' : 'other');
/** Q2: what this process can see of /usr/bin/fm, as booleans and short codes: existsSync, lstat type, realpath class,
 *  access(X_OK) and its errno, whether /usr/bin is on this process's PATH, and what `/usr/bin/which fm` says from in here.
 *  Never throws; calls no fm. `ctx.fs`, `ctx.env` and `ctx.whichRun` let tests stand in for the machine. */
export async function fmFacts(ctx = {}) {
  const fs = ctx.fs ?? { existsSync, lstatSync, realpathSync, accessSync, X_OK: fsConstants.X_OK };
  const path = '/usr/bin/fm', metrics = {}, detail = {};
  let exists = false; try { exists = !!fs.existsSync(path); } catch { exists = false; }
  metrics.fmExists = exists;
  let type = 'none';
  try { const st = fs.lstatSync(path); type = st.isSymbolicLink() ? 'symlink' : st.isFile() ? 'file' : 'other'; } catch (e) { type = e?.code === 'ENOENT' ? 'none' : `error-${errnoOf(e)}`; }
  detail.fmType = type; metrics.fmIsSymlink = type === 'symlink'; metrics.fmIsFile = type === 'file';
  try { detail.fmRealpath = classOf(String(fs.realpathSync(path))); } catch (e) { detail.fmRealpath = `unresolvable-${errnoOf(e)}`; }
  try { fs.accessSync(path, fs.X_OK ?? fsConstants.X_OK); metrics.fmExecutable = true; detail.fmAccess = 'OK'; } catch (e) { metrics.fmExecutable = false; detail.fmAccess = errnoOf(e); }
  const onPath = String((ctx.env ?? process.env).PATH ?? '').split(':').includes('/usr/bin');
  metrics.usrBinOnPath = onPath;
  let which = null; try { which = await (ctx.whichRun ?? run)('/usr/bin/which', ['fm'], 5000, { keepOut: true }); } catch { which = null; }
  if (which) {
    metrics.whichExit = exitOf(which); metrics.whichFound = which.code === 0 && !!which.out;
    detail.whichResult = which.code === 0 ? (which.out || '(empty)') : `${typeof which.code === 'number' ? `exit ${which.code}` : which.code}${which.errno ? ` ${which.errno}` : ''}${which.error ? `: ${which.error}` : ''}`;
  } else { metrics.whichFound = false; detail.whichResult = 'could not run /usr/bin/which'; }
  return { metrics, detail, whichPath: which?.code === 0 && /^\/[\w./-]+\/fm$/.test(which.out ?? '') ? which.out : null };
}
/** One call's facts for the receipt: how it ended, the spawn error's errno, the signal, and the first line of its stderr. */
const callFacts = (detail, prefix, r) => {
  detail[`${prefix}End`] = typeof r.code === 'number' ? `exit ${r.code}` : String(r.code ?? 'no-code');
  if (r.errno) detail[`${prefix}Errno`] = r.errno;
  if (r.signal) detail[`${prefix}Signal`] = r.signal;
  const first = r.stderrFirst || r.error; if (first) detail[`${prefix}Stderr`] = first;
};
/** At most two fm calls a run, on LocAI's own fixed sentence and one synthetic picture. Ty's words and pictures are never sent. */
export async function pccStep(ctx) {
  if ((ctx.platform ?? process.platform) !== 'darwin' && !ctx.fmRun) return { status: 'not-run', code: 'PLATFORM' };
  const exec = ctx.fmRun ?? run, m = { calls: 0, maxCalls: PCC_MAX_CALLS };
  const facts = ctx.fmRun && !ctx.fs && !ctx.whichRun ? { metrics: {}, detail: {}, whichPath: null } : await fmFacts(ctx);
  Object.assign(m, facts.metrics);
  const detail = { ...facts.detail };
  const fm = ctx.fmRun ? 'fm' : (FM_PATHS.find((x) => existsSync(x)) ?? facts.whichPath ?? 'fm');
  m.fmAtUsrBin = fm === '/usr/bin/fm';
  let text = await exec(fm, ['respond', '--model', 'pcc', PCC_SENTENCE], 90_000); m.calls++;
  callFacts(detail, 'text', text);
  if (text.code === 'ENOENT') return { status: 'not-run', code: 'FM_NOT_FOUND', metrics: m, detail };
  m.textAnswered = text.code === 0 && text.chars > 0; put(m, 'textMs', text.ms); m.textExit = exitOf(text); if (text.code === 'TIMEOUT') m.textTimedOut = true;
  if (text.code === 'SPAWN_FAILED') m.textCouldNotStart = true;
  let pty = false;
  if (!m.textAnswered && text.ms < 3000 && text.code !== 'TIMEOUT') {
    // It ended at once without an answer: once more, inside a terminal. This is the run's second and last call.
    pty = true;
    const again = await exec('/usr/bin/script', ['-q', '/dev/null', fm, 'respond', '--model', 'pcc', PCC_SENTENCE], 90_000); m.calls++;
    m.textInTerminalAnswered = again.code === 0 && again.chars > 0; put(m, 'textInTerminalMs', again.ms); m.textInTerminalExit = exitOf(again);
    callFacts(detail, 'textInTerminal', again);
  }
  const file = join(tmpdir(), `locai-pcc-${process.pid}.png`);
  if (!pty) try {
    writeFileSync(file, Buffer.from(pngOf('red-circle')));
    const pic = await exec(fm, ['respond', '--model', 'pcc', '--image', file, PCC_PICTURE_QUESTION], 90_000); m.calls++;
    m.pictureAnswered = pic.code === 0 && pic.chars > 0; put(m, 'pictureMs', pic.ms); m.pictureExit = exitOf(pic); if (pic.code === 'TIMEOUT') m.pictureTimedOut = true;
    callFacts(detail, 'picture', pic);
  } catch { m.pictureAnswered = false; } finally { try { rmSync(file, { force: true }); } catch { /* temp file */ } }
  else m.pictureSkippedForSecondTry = true;
  // Beside it: the existing route (the Shortcut LocAI runs), from the last seven days of Ty's own turns. Times only.
  const read = await readTurns(ctx);
  if (!read.notRun) {
    const t = nowOf(ctx), cloud = read.turns.filter((r) => r.at >= t - 7 * 86_400_000 && r.answeredBy === 'cloud');
    m.shortcutTurnsWeek = cloud.length;
    put(m, 'shortcutWaitMedianMs', median(cloud.map((r) => (Array.isArray(r.waits) ? r.waits.filter((w) => w?.name === 'private-cloud').reduce((n, w) => n + w.ms, 0) : null))));
    put(m, 'shortcutAnswerSoundMedianMs', median(cloud.map(answerMs)));
  }
  if (m.textAnswered) return { status: 'pass', code: m.pictureAnswered ? 'MEASURED_TEXT_AND_PICTURE' : 'MEASURED_TEXT_ONLY', metrics: m };
  if (m.textInTerminalAnswered) return { status: 'pass', code: 'MEASURED_TEXT_ONLY_INSIDE_A_TERMINAL', metrics: m };
  // Report only, and it did not answer: not run, with what this process saw and the tool's own first error line (scrubbed by the kit).
  return { status: 'not-run', code: 'FM_DID_NOT_ANSWER', metrics: m, detail };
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
