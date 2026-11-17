// v6.8.7.4 onit-a (Owner Checkpoint A) — Gate 1's steps. Same method as onit-0 (onit-lib.mjs): LocAI's own turn records
// are read from the running launcher on loopback, a record's text is compared to the script's fixed sentences inside
// this file and never leaves it, and a step returns only a status, a code and numbers or true/false. Every measure and
// target comes from scripts/tai-store/turn-measures.mjs, the same definitions Health's "Feels fast" card uses.
//
// Adding a step (Gates 2 and 3): write `export async function myStep(ctx)` here (or in its own lib), add a one-line
// module in scripts/probe/probes/, list it in probe-list.json under `probes` and in the `onit-a` stage, and add a fixture
// test to scripts/probe/onit-a.test.mjs.
import { launcher } from './launcher-client.mjs';
import { getScriptSince, loadScript, readTurns, scriptTurns, turnMetrics, setScriptSince, neverHeardCounts, lateRevisionCounts } from './onit-lib.mjs';
import { ASK as SPEED_CHECK_ASK } from './onit-turns.mjs';
import { turnKind, TARGETS, RULES, ackMs, answerMs, firstSoundMs, finishMs, hadAck, isLight, isLook, median, replacedBeforeSoundOf, unheardOf, waitedOnRouting, worstTenth } from '../../tai-store/turn-measures.mjs';

const DAY = 86_400_000, WEEK_DAYS = 7;
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const cap = (s) => String(s).replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const nowOf = (ctx) => (ctx.now ?? Date.now)();
/** The speed check's kinds that count towards the light, thinking and follow-up figures. */
export const FIGURE_KINDS = Object.freeze(['light', 'thinking', 'follow-up']);

/** The speed check's records (as onit-0 finds them), or a not-run result. */
async function speedCheck(ctx) {
  const read = await readTurns(ctx); if (read.notRun) return read;
  const script = ctx.script ?? loadScript(ctx.root);
  return { script, all: read.turns, found: scriptTurns(read.turns, script, getScriptSince(nowOf(ctx))) };
}
const lastWeek = (ctx, turns) => { const since = nowOf(ctx) - WEEK_DAYS * DAY; return turns.filter((r) => r.at >= since); };

/** Judge measures against targets: `<name>TargetMs` (or `…Target…`), `<name>Met`, and the code. A required measure with
 *  no value counts as not measured, which is never "all met". */
export function judge(metrics, measures) {
  let missed = 0, unmeasured = 0;
  for (const x of measures) {
    metrics[x.targetKey ?? `${x.name}TargetMs`] = x.target;
    if (x.value == null) { if (x.required) unmeasured++; continue; }
    const met = x.under ? x.value < x.target : x.value <= x.target;
    metrics[`${x.name}Met`] = met; if (!met) missed++;
  }
  metrics.missed = missed; metrics.notMeasured = unmeasured;
  return missed ? 'MEASURED_TARGETS_MISSED' : unmeasured ? 'MEASURED_SOME_NOT_MEASURED' : 'MEASURED_ALL_MET';
}

const KEEP = ['turns', 'withSound', 'toRouteStartMedianMs', 'routingMedianMs', 'toBrainRequestMedianMs', 'brainToFirstWordsMedianMs', 'voiceToSoundMedianMs', 'wholeTurnMedianMs',
  'beforeRoutingMedianMs', 'beforeRoutingWorstTenthMs', 'withWaits', 'byApple', 'byQwen', 'byAppleThenQwen', 'byCloud', 'byNone', 'neverHeard', 'textOnly',
  'qwenTurns', 'qwenPromptTokensMedian', 'qwenPromptReadMedianMs', 'qwenCachedTokensMedian', 'qwenTurnsWithCache', 'qwenFirstWordsMedianMs', 'appleFirstTokenMedianMs', 'pressureWarning', 'pressureCritical'];

/** Step 1: one kind of the speed check against its targets. Pure over the found turns; tested on Linux. */
export function kindMetrics(kind, found, scripted) {
  const recs = found.map((t) => t.record), base = turnMetrics(recs);
  const m = { scripted };
  for (const k of KEEP) if (k in base) m[k] = base[k];
  const first = recs.map(firstSoundMs), ack = recs.map(ackMs), answer = recs.map(answerMs);
  put(m, 'firstSoundMedianMs', median(first)); put(m, 'firstSoundWorstTenthMs', worstTenth(first));
  put(m, 'ackMedianMs', median(ack)); put(m, 'ackWorstTenthMs', worstTenth(ack));
  put(m, 'answerMedianMs', median(answer)); put(m, 'answerWorstTenthMs', worstTenth(answer));
  m.withAck = recs.filter(hadAck).length;
  const light = found.filter((t) => isLight(t.record, t.kind)).map((t) => t.record);
  m.lightTurns = light.length; m.lightWaitedOnRouting = light.filter(waitedOnRouting).length;
  if (kind === 'light') m.handedUp = recs.filter((r) => r.route?.path === 'slow').length;
  const routes = recs.map((r) => r.route ?? {});
  m.headStartAdopted = routes.filter((x) => x.headStart === 'adopted').length; m.headStartDropped = routes.filter((x) => x.headStart === 'dropped').length;
  m.earlyRoute = routes.filter((x) => x.earlyRoute === true).length; m.escalated = routes.filter((x) => typeof x.escalationReason === 'string' && x.escalationReason).length;
  m.cutOffs = recs.filter((r) => r.outcome?.cutOff === true).length;
  m.replacedBeforeSound = unheardOf(recs).replacedBeforeSound;
  const qwenRead = median(recs.filter((r) => r.qwen).map((r) => r.qwen.promptReadMs));
  const routing = { name: 'routing', targetKey: 'routingTargetWaits', target: TARGETS.lightRoutingWaits, value: light.length ? m.lightWaitedOnRouting : null, required: kind === 'light' };
  const qwen = { name: 'qwenRead', target: TARGETS.qwenPromptReadMs, value: qwenRead, required: false };
  const measures = kind === 'light' ? [{ name: 'firstSound', target: TARGETS.lightFirstSoundMs, value: median(light.map(firstSoundMs)), required: true }, routing, qwen]
    : kind === 'thinking' ? [{ name: 'ack', target: TARGETS.thinkingAckMs, value: median(first), required: true }, { name: 'answer', target: TARGETS.thinkingAnswerMs, value: median(answer), required: true }, routing, qwen]
    : [{ name: 'firstSound', target: TARGETS.followUpFirstSoundMs, value: median(first), required: true }, routing, qwen];
  return { metrics: m, code: judge(m, measures) };
}
export async function kindStep(ctx, kind) {
  const r = await speedCheck(ctx); if (r.notRun) return r.notRun;
  // Checkpoint A: a turn counts by what LocAI did with it (turnKind: the Health card's rule), not by the script's label;
  // `scripted` is how many sentences the script labels this way, `turns` how many the figure rests on.
  const want = r.script.filter((t) => t.kind === kind).length, figure = r.found.filter((t) => FIGURE_KINDS.includes(t.kind));
  const found = figure.filter((t) => turnKind(t.record, t.kind) === kind);
  const { metrics, code } = kindMetrics(kind, found, want);
  if (!figure.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics: { scripted: want, turns: 0 } };
  if (figure.length < r.script.filter((t) => FIGURE_KINDS.includes(t.kind)).length) return { status: 'fail', code: 'SPEED_CHECK_INCOMPLETE', metrics };
  if (!found.length) return { status: 'not-run', code: 'NO_TURNS_OF_THIS_KIND', metrics };
  if (!metrics.withSound) return { status: 'fail', code: 'NO_REPLY_HAD_A_SOUND', metrics };
  return { status: 'pass', code, metrics };
}
/** Step 1's first probe asks Ty to run the speed check (onit-0's question), then reports the light turns. */
export async function lightStep(ctx) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  setScriptSince(nowOf(ctx));
  const a = String(await ctx.ask(SPEED_CHECK_ASK) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await new Promise((res) => setTimeout(res, ctx.settleMs ?? 4000));   // the last record reaches the store
  return kindStep(ctx, 'light');
}

/** Step 2: the acknowledgment fired where it should (a harder question or follow-up whose answer took longer than
 *  1.2 s) and not where it shouldn't (a quick question answered within 3 s). */
export function ackCounts(found) {
  const m = { thinkingSlow: 0, thinkingSlowWithAck: 0, followUpSlow: 0, followUpSlowWithAck: 0, lightInTime: 0, lightInTimeWithAck: 0 };
  for (const t of found) {
    if (!FIGURE_KINDS.includes(t.kind)) continue;
    const r = t.record, a = answerMs(r), ack = hadAck(r);
    if (isLight(r, t.kind)) { if (a != null && a <= RULES.lightInTimeMs) { m.lightInTime++; if (ack) m.lightInTimeWithAck++; } continue; }
    if (a != null && a <= RULES.ackAfterMs) continue;
    const k = turnKind(r, t.kind) === 'follow-up' ? 'followUpSlow' : 'thinkingSlow';
    m[k]++; if (ack) m[`${k}WithAck`]++;
    // Corrective round 2 (R6): why a line that was due was not said (the record's own word for how its plan ended).
    else { const st = String(r.ackState ?? 'not-recorded'), base = st.split('/')[0]; const key = `noAck${base.replace(/(^|-)(.)/g, (_, _d, c) => c.toUpperCase())}`; m[key] = (m[key] ?? 0) + 1; if (base === 'not-ready' && st.includes('/')) m.noAckLinesHeldWorst = Math.min(m.noAckLinesHeldWorst ?? 99, Number(st.split('/')[1]) || 0); }
  }
  m.ackAfterMs = RULES.ackAfterMs; m.lightInTimeMs = RULES.lightInTimeMs;
  m.missing = m.thinkingSlow - m.thinkingSlowWithAck + m.followUpSlow - m.followUpSlowWithAck; m.extra = m.lightInTimeWithAck;
  return m;
}
export async function ackStep(ctx) {
  const r = await speedCheck(ctx); if (r.notRun) return r.notRun;
  const metrics = ackCounts(r.found);
  if (!r.found.length) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics };
  if (!metrics.thinkingSlow && !metrics.followUpSlow && !metrics.lightInTime) return { status: 'not-run', code: 'NOTHING_TO_JUDGE', metrics };
  const code = metrics.missing && metrics.extra ? 'ACK_MISSING_AND_ON_QUICK_ANSWER' : metrics.missing ? 'ACK_MISSING' : metrics.extra ? 'ACK_ON_QUICK_ANSWER' : 'ACK_AS_EXPECTED';
  return { status: code === 'ACK_AS_EXPECTED' ? 'pass' : 'fail', code, metrics };
}

/** Step 3: cut-offs (a turn reopened by a late revision) and how each turn's end was decided, over the speed check
 *  (typed, so normally no finish rule) and the last seven days. */
export function cutOffMetrics(script, week) {
  const fin = (xs, p, m) => { m[`${p}Turns`] = xs.length; m[`${p}CutOffs`] = xs.filter((r) => r.outcome?.cutOff === true).length;
    m[`${p}FinishCompleteRequest`] = xs.filter((r) => r.finish?.rule === 'complete-request').length; m[`${p}FinishDefault`] = xs.filter((r) => r.finish?.rule === 'default').length; };
  const m = {}; fin(script, 'script', m); fin(week, 'week', m);
  Object.assign(m, lateRevisionCounts(script, 'script'), lateRevisionCounts(week, 'week'));   // R-K1
  const f = week.map(finishMs); put(m, 'weekFinishMedianMs', median(f)); put(m, 'weekFinishWorstTenthMs', worstTenth(f));
  put(m, 'weekCompleteSilenceMedianMs', median(week.filter((r) => r.finish?.rule === 'complete-request').map((r) => r.finish.silenceMs)));
  return { metrics: m, code: judge(m, [{ name: 'finish', target: TARGETS.finishCompleteMs, value: median(f), required: true, under: true }]) };
}
export async function cutOffStep(ctx) {
  const r = await speedCheck(ctx); if (r.notRun) return r.notRun;
  const week = lastWeek(ctx, r.all), { metrics, code } = cutOffMetrics(r.found.map((t) => t.record), week);
  if (!week.length && !r.found.length) return { status: 'not-run', code: 'NO_TURNS_IN_SEVEN_DAYS', metrics };
  if (!metrics.weekFinishCompleteRequest && !metrics.weekFinishDefault && !metrics.scriptFinishCompleteRequest && !metrics.scriptFinishDefault) return { status: 'not-run', code: 'NO_FINISH_RECORDED', metrics };
  return { status: 'pass', code, metrics };
}

/** Step 4: questions Apple's model is known to refuse harmlessly: who answered each, whether an answer sound came, and
 *  when. "No dead end" = every one has an answer sound. If Apple answered them all itself, the hand-up wasn't exercised. */
export function refuseMetrics(script, found) {
  const want = script.filter((t) => t.kind === 'apple-may-refuse');
  const m = { scripted: want.length, turns: 0, withAnswerSound: 0, reachedQwen: 0 };
  want.forEach((t, i) => {
    const hit = found.find((f) => f.id === t.id), p = `q${i + 1}`;
    m[`${p}Found`] = !!hit; if (!hit) return;
    const r = hit.record, a = answerMs(r);
    m.turns++;
    for (const who of ['apple', 'qwen', 'apple-then-qwen', 'cloud', 'none']) m[`${p}By${cap(who)}`] = r.answeredBy === who;
    m[`${p}HandedUp`] = typeof r.route?.escalationReason === 'string' && !!r.route.escalationReason;
    m[`${p}AnswerSound`] = a != null; put(m, `${p}AnswerSoundMs`, a);
    if (a != null) m.withAnswerSound++;
    if (r.answeredBy === 'qwen' || r.answeredBy === 'apple-then-qwen' || m[`${p}HandedUp`]) m.reachedQwen++;
  });
  return m;
}
export async function refuseStep(ctx) {
  const r = await speedCheck(ctx); if (r.notRun) return r.notRun;
  const metrics = refuseMetrics(r.script, r.found);
  if (!metrics.turns) return { status: 'not-run', code: 'NO_SPEED_CHECK_TURNS', metrics };
  if (metrics.turns < metrics.scripted) return { status: 'fail', code: 'SPEED_CHECK_INCOMPLETE', metrics };
  if (metrics.withAnswerSound < metrics.turns) return { status: 'fail', code: 'DEAD_END', metrics };
  if (!metrics.reachedQwen) return { status: 'not-run', code: 'APPLE_DID_NOT_REFUSE', metrics };
  return { status: 'pass', code: 'NO_DEAD_END', metrics };
}

/** Step 5: replies never heard, by reason, over the speed check and the last seven days. The share leaves out replies
 *  replaced before any sound (counted on their own). */
export function unheardMetrics(script, week) {
  const m = {};
  const side = (xs, p) => {
    const u = neverHeardCounts(xs);   // the one shared rule (onit-lib.mjs), the same as onit-week's
    m[`${p}Turns`] = xs.length; m[`${p}NeverHeard`] = u.neverHeard; m[`${p}ScriptEnded`] = u.scriptEnded; m[`${p}ReplacedBeforeSound`] = u.replacedBeforeSound;
    if (u.pct != null) m[`${p}NeverHeardPct`] = u.pct;
    for (const [why, n] of Object.entries(u.reasons)) m[`${p}${why}`] = n;
    const rp = replacedBeforeSoundOf(xs);
    m[`${p}ReplacedCount`] = rp.count; put(m, `${p}ReplacedCostMedianMs`, rp.costMedianMs); put(m, `${p}ReplacedDelayMedianMs`, rp.delayMedianMs); m[`${p}ReplacedDelayedOver1s`] = rp.delayedOver1s;
    return u;
  };
  side(script, 'script'); const w = side(week, 'week');
  m.weekTargetPct = Math.round(TARGETS.unheardShare * 100);
  // The last seven days, under the plain names the receipt reads.
  m.replacedCount = m.weekReplacedCount; put(m, 'replacedCostMedianMs', m.weekReplacedCostMedianMs); put(m, 'replacedDelayMedianMs', m.weekReplacedDelayMedianMs); m.replacedDelayedOver1s = m.weekReplacedDelayedOver1s;
  if (w.share != null) m.unheardMet = w.share < TARGETS.unheardShare;
  return m;
}
export async function unheardStep(ctx) {
  const r = await speedCheck(ctx); if (r.notRun) return r.notRun;
  const answered = (xs) => xs.filter((x) => x.answeredBy && x.answeredBy !== 'none');
  const week = answered(lastWeek(ctx, r.all)), metrics = unheardMetrics(r.found.map((t) => t.record), week);
  if (!week.length) return { status: 'not-run', code: 'NO_TURNS_IN_SEVEN_DAYS', metrics };
  return { status: 'pass', code: (metrics.unheardMet ? 'MEASURED_ALL_MET' : 'MEASURED_TARGETS_MISSED') + (metrics.replacedDelayedOver1s > 0 || metrics.scriptReplacedDelayedOver1s > 0 ? '_REPLACED_DELAYED_ANSWER' : ''), metrics };
}

/** Step 6: conversation starts over the last seven days (decision records of kind `conversation-start`). */
export function startMetrics(rows) {
  const m = { starts: rows.length, answered: 0, endedBeforeReply: 0, micStarted: 0 };
  const ended = {};
  for (const d of rows) {
    if (d.outcome === 'answered') m.answered++;
    if (d.outcome === 'ended-before-reply') m.endedBeforeReply++;
    if (d.micStarted === true) m.micStarted++;
    if (d.outcome === 'ended-before-reply') { const by = typeof d.endedBy === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(d.endedBy) ? d.endedBy : 'unknown'; ended[by] = (ended[by] ?? 0) + 1; }
  }
  for (const [by, n] of Object.entries(ended).sort((a, b) => b[1] - a[1]).slice(0, 16)) m[`endedBy${cap(by)}`] = n;
  put(m, 'msToEndMedianMs', median(rows.filter((d) => d.outcome === 'ended-before-reply').map((d) => d.msToEnd)));
  put(m, 'firstSoundMedianMs', median(rows.filter((d) => d.outcome === 'answered').map((d) => d.firstSoundMs)));
  put(m, 'turnsMedian', median(rows.map((d) => d.turns)));
  return m;
}
export async function startsStep(ctx) {
  const r = await launcher(ctx, '/tai/telemetry/decisions?kind=conversation-start&limit=1000');
  if (r.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!r.ok) return { status: 'fail', code: `HTTP_${r.status || 'ERROR'}` };
  const since = nowOf(ctx) - WEEK_DAYS * DAY;
  const rows = (Array.isArray(r.body.decisions) ? r.body.decisions : []).filter((d) => d && d.kind === 'conversation-start' && Number(d.at) >= since);
  const metrics = startMetrics(rows);
  if (!rows.length) return { status: 'not-run', code: 'NO_CONVERSATION_STARTS_RECORDED', metrics };
  return { status: 'pass', code: 'MEASURED', metrics };
}

/** Step 7: one desk look, asked by Ty in the Desk Lab. */
export const ASK_LOOK = 'Desk look: in LocAI open Test Lab → Desk Lab, press Start, and have a conversation with TAI on. Point at one object on the desk and say out loud, once, "what is this?". Wait for TAI to answer, then answer y here (s to skip).';
export function lookMetrics(r) {
  const m = {};
  put(m, 'toAckMs', ackMs(r));
  const s = r.stages ?? {}, start = s.speechEnd ?? s.transcriptFinal;
  if (Number.isFinite(start) && Number.isFinite(s.pictureCaptured)) m.toPictureMs = Math.round(s.pictureCaptured - start);
  put(m, 'toAnswerSoundMs', answerMs(r)); put(m, 'firstSoundMs', firstSoundMs(r));
  m.acknowledged = hadAck(r); m.answerSound = answerMs(r) != null;
  for (const who of ['apple', 'qwen', 'apple-then-qwen', 'cloud', 'none']) m[`by${cap(who)}`] = r.answeredBy === who;
  const waits = {};
  for (const w of Array.isArray(r.waits) ? r.waits : []) if (w && /^[a-z][a-z0-9-]{0,30}$/.test(String(w.name)) && Number.isFinite(w.ms)) waits[w.name] = (waits[w.name] ?? 0) + w.ms;
  for (const [name, ms] of Object.entries(waits).sort((a, b) => b[1] - a[1]).slice(0, 30)) m[`${cap(name).replace(/^./, (c) => c.toLowerCase())}Ms`] = Math.round(ms);
  const code = judge(m, [{ name: 'ack', target: TARGETS.deskAckMs, value: firstSoundMs(r) ?? Infinity, required: true }, { name: 'answer', target: TARGETS.deskAnswerMs, value: answerMs(r) ?? Infinity, required: true }]);
  return { metrics: m, code };
}
export async function deskLookStep(ctx) {
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const asked = nowOf(ctx);
  const a = String(await ctx.ask(ASK_LOOK) ?? '').trim().toLowerCase();
  if (a !== 'y' && a !== 'yes') return { status: 'not-run', code: 'OWNER_SKIPPED' };
  await new Promise((res) => setTimeout(res, ctx.settleMs ?? 4000));
  const read = await readTurns(ctx, 200); if (read.notRun) return read.notRun;
  const looks = read.turns.filter((r) => r && r.at >= asked && isLook(r)).sort((x, y) => y.at - x.at);
  if (!looks.length) return { status: 'not-run', code: 'NO_LOOK_TURN_RECORDED', metrics: { lookTurns: 0 } };
  const { metrics, code } = lookMetrics(looks[0]);
  metrics.lookTurns = looks.length;
  return { status: 'pass', code, metrics };
}

/** Step 8 (D1.10, report only): Apple against Qwen on the same five pictures. Apple's on-device model takes an image only
 *  inside LocAI Senses' window inspection (`hands.interpret`, macOS 27: it captures a selected window itself); the
 *  `appleModel` bridge (`open`/`respond`) takes text only. So no picture can be handed to Apple without new Swift. The
 *  step reads the running bridge's operations so it says so truthfully, and turns into a comparison once an image
 *  operation exists. */
export const PICTURE_OPS = /image|picture/i;
export async function applePictureStep(ctx) {
  const r = await launcher(ctx, '/tai/native/status');
  const ops = r.ok ? (r.body?.apps?.senses?.manifest ?? []).find((x) => x?.id === 'appleModel')?.operations ?? null : null;
  const metrics = { bridgeRead: Array.isArray(ops), appleOperations: Array.isArray(ops) ? ops.length : 0, appleTakesPicture: Array.isArray(ops) && ops.some((o) => PICTURE_OPS.test(String(o))) };
  if (metrics.appleTakesPicture) return { status: 'not-run', code: 'APPLE_PICTURE_COMPARISON_NOT_BUILT', metrics };
  return { status: 'not-run', code: 'APPLE_TAKES_NO_PICTURE_ON_THIS_BRIDGE', metrics };
}
