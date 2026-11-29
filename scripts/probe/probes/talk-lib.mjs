// v6.8.8 U2 — stage `talk-1`, part `talk`: a short scripted conversation with the Hub switch off, read back from LocAI's
// own turn records. One instruction (numbered steps), one "y". Numbers, true/false and codes only: a record's text is
// compared to the fixed sentences inside this file and never leaves it.
//
// At most 64 numbers fit a receipt (receipt.mjs), so each turn carries twelve.
// Per turn it reports who answered and on what rule, whether the turn was joined to the one before, the routing wait,
// and the time from the end of speech to the first sound. The four turns:
//   t1  a question with a pause in the middle (cause A/B: the words after the pause were a turn of their own, answered as
//       a remark);
//   t2  a question about something current (the light lane must not answer it from nothing);
//   t3  a light remark;
//   t4  a first turn after two minutes of silence (reported for the planner; the long first reply after a quiet spell
//       is not this gate's to fix).
// Verdict: FAIL names the fault this gate is about. Everything else is reported, never judged.
import { launcher } from './launcher-client.mjs';
import { readTurns, lateRevisionOf, setScriptSince } from './onit-lib.mjs';
import { askOwner, readMarkers, saveMarker } from './onit-a-parts-lib.mjs';
import { firstSoundMs } from '../../tai-store/turn-measures.mjs';

export const TALK = Object.freeze([
  { id: 't1', text: 'What is the difference between a violin and a viola' },
  { id: 't2', text: 'Has Apple released a new MacBook this month' },
  { id: 't3', text: 'Nice, I like that' },
  { id: 't4', text: 'What is the capital of Australia' },
]);
/** Where the pause goes in t1 (said to Ty; the two halves are also how its records are recognised). */
export const T1_FIRST = 'What is the difference between', T1_REST = 'a violin and a viola';
// v6.8.8 Gate M (item 4e): TAI's areas live in the Hub's Test Lab; "LocAI › TAI › …" named a place that does not exist.
export const WHERE_SWITCH = 'LocAI › Hub › Test Lab › What TIA can do › Discover capabilities › The Hub';
export const OWNER_TIME = 'Expected owner time: about five minutes (two of them waiting in silence). No spend.';
export const ASK = [
  'Talk part. Do these in order, out loud, waiting for TIA to finish before the next:',
  `1. In ${WHERE_SWITCH}, make sure the switch is OFF. Turn the Desk Lab off.`,
  '2. In LocAI › Hub › Test Lab, choose Qwen + Apple Intelligence and start a new voice conversation.',
  `3. Say: "${T1_FIRST}", stop for about two seconds, then say: "${T1_REST}?"`,
  `4. Say: "${TALK[1].text}?"`,
  `5. Say: "${TALK[2].text}."`,
  '6. Say nothing for two full minutes (leave the conversation on).',
  `7. Say: "${TALK[3].text}?"`,
  '8. When TIA has answered, come back here.',
].join('\n');

const words = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/\bwhat's\b/g, 'what is').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const share = (prompt, text) => { const p = words(prompt), w = words(text); return p.length ? p.filter((x) => w.includes(x)).length / p.length : 0; };
/** Which scripted turn a record is. t1 may arrive whole, or as its first half and its second (the pause): every piece of
 *  it is made only of t1's words. The others must be most of their own sentence. */
export function talkId(prompt) {
  const p = words(prompt); if (!p.length) return null;
  for (const s of TALK.slice(1)) { const w = words(s.text); if (w.filter((x) => p.includes(x)).length / Math.max(w.length, p.length) >= 0.7) return s.id; }
  return p.length >= 2 && share(prompt, TALK[0].text) >= 0.8 ? 't1' : null;
}
const waitMs = (r, names) => (Array.isArray(r?.waits) ? r.waits.filter((w) => names.includes(w?.name) && Number.isFinite(w.ms)).reduce((n, w) => n + w.ms, 0) : 0);
const has = (r, name) => Array.isArray(r?.waits) && r.waits.some((w) => w?.name === name);
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };

/* v6.8.8 U3 (item 8) — the wait Ty sat through, per scripted sentence. Cause: first sound was measured on whichever
   record matched the sentence last. On Ty's run that was a duplicate turn, whose own clock started seconds after he had
   stopped talking: it reported 1,647 ms for a sentence whose first sound came about 19 s after his last word. A sentence
   is now measured across ALL its records: from the FIRST record's close (its end of speech) to the first sound of any
   of them. */
const closeOf = (r) => { const s = r?.stages ?? {}; return [s.speechEnd, s.transcriptFinal].find(Number.isFinite) ?? null; };
const soundsOf = (r) => { const s = r?.stages ?? {}; return [s.ackOut, s.firstAudioOut].filter(Number.isFinite); };
/** Pure: `records` are one sentence's records, oldest first. Numbers only; a number that cannot be measured is left out. */
export function sentenceWait(records) {
  const rs = Array.isArray(records) ? records : [], out = { records: rs.length };
  if (!rs.length) return out;
  const close = closeOf(rs[0]), sounds = rs.flatMap(soundsOf).filter((t) => close == null || t >= close);
  if (close != null && sounds.length) out.waitMs = Math.round(Math.min(...sounds) - close);
  // The settle wait: how long LocAI Voice held a turn closed on provisional words before it could be answered.
  out.settleWaitMs = Math.round(rs.reduce((n, r) => n + waitMs(r, ['provisional-settle']), 0));
  // Replies ended before they made any sound (replaced, cancelled or interrupted with no sound on record).
  out.cancelledBeforeSound = rs.filter((r) => ['cancelled', 'interrupted'].includes(r?.outcome?.delivery) && !soundsOf(r).length).length;
  // What the old measure reported (the last record's own clock), kept beside the true one for comparison.
  const last = firstSoundMs(rs.at(-1)); if (last != null) out.lastRecordSoundMs = Math.round(last);
  return out;
}
/* v6.8.8 K2 (item 3) — the answer's time. Cause: turn-measures.mjs firstSoundMs is the acknowledgment or the answer,
   whichever came first; on Ty's run turn 1 read 5,696 ms while the answer began 15.8 s after the reply started. The
   acknowledgment (`ackOut`) and the answer (`firstAudioOut`) are each measured from the same close as sentenceWait (the
   first record's end of speech), and the record that gave the answer (else the last record) lists each named wait it
   carries (name and ms, summed by name, largest first). Pure; a number that cannot be measured is left out. */
export function sentenceAnswer(records) {
  const rs = Array.isArray(records) ? records : [], out = { waits: [] };
  if (!rs.length) return out;
  const close = closeOf(rs[0]), after = (xs) => xs.filter((t) => Number.isFinite(t) && close != null && t >= close);
  const acks = after(rs.map((r) => r?.stages?.ackOut)), answers = after(rs.map((r) => r?.stages?.firstAudioOut));
  if (acks.length) out.ackMs = Math.round(Math.min(...acks) - close);
  if (answers.length) out.answerMs = Math.round(Math.min(...answers) - close);
  out.waits = namedWaits(answers.length ? rs.find((r) => r?.stages?.firstAudioOut === Math.min(...answers)) : rs.at(-1));
  return out;
}
/** Pure: a record's named waits as [name, ms] (summed by name, largest first). A name that is not a plain wait name is left out. */
export function namedWaits(r) {
  const by = new Map();
  for (const w of Array.isArray(r?.waits) ? r.waits : []) if (w && /^[a-z][a-z0-9-]{0,30}$/.test(String(w.name)) && Number.isFinite(w.ms) && w.ms >= 0) by.set(w.name, (by.get(w.name) ?? 0) + w.ms);
  return [...by.entries()].sort((a, b) => b[1] - a[1]);
}
const camel = (name) => name.split('-').map((x) => x.charAt(0).toUpperCase() + x.slice(1)).join('');
/** The receipt carries at most 64 numbers (receipt.mjs): the named waits share what the fixed numbers leave, taken in
 *  turns (each sentence's largest first), and `waitsLeftOut` says how many did not fit. */
const RECEIPT_METRICS = 64;
const sentences = (records) => {
  const rs = (Array.isArray(records) ? records : []).filter((r) => r && (r.stages?.speechEnd != null || r.finish || r.text?.prompt)).sort((a, b) => a.at - b.at);
  const by = new Map(TALK.map((s) => [s.id, []]));
  for (const r of rs) { const id = talkId(r.text?.prompt); if (id) by.get(id).push(r); }
  return { rs, by };
};
/** Pure: part `talk-waits`. Per scripted sentence: the records it made, the wait from the first one's close to the first
 *  sound Ty heard, the settle wait, and replies cancelled before any sound. */
export function waitMetrics(records) {
  const { by } = sentences(records), m = { scripted: [...by.values()].filter((x) => x.length).length };
  let duplicates = 0, silent = 0, worst = null;
  const named = [];
  for (const s of TALK) {
    const w = sentenceWait(by.get(s.id));
    m[`${s.id}Records`] = w.records;
    put(m, `${s.id}WaitMs`, w.waitMs); put(m, `${s.id}SettleWaitMs`, w.settleWaitMs); put(m, `${s.id}CancelledBeforeSound`, w.cancelledBeforeSound); put(m, `${s.id}LastRecordSoundMs`, w.lastRecordSoundMs);
    const a = sentenceAnswer(by.get(s.id));
    put(m, `${s.id}AckMs`, a.ackMs); put(m, `${s.id}AnswerMs`, a.answerMs);
    named.push(a.waits.map(([name, ms]) => [`${s.id}Wait${camel(name)}Ms`, ms]));
    // Every sentence should make one record. t1 is said with a pause, so it may also be its first half and then the rest
    // (or the whole sentence): what counts against it is the same piece twice.
    if (s.id === 't1') {
      const piece = (r) => { const a = share(T1_FIRST, r.text?.prompt) >= 0.6, b = share(T1_REST, r.text?.prompt) >= 0.6; return a && b ? 'whole' : b ? 'rest' : 'first'; };
      const n = { whole: 0, rest: 0, first: 0 }; for (const r of by.get('t1')) n[piece(r)]++;
      duplicates += Math.max(0, n.whole - 1) + Math.max(0, n.rest - 1) + Math.max(0, n.first - 1);
    } else duplicates += Math.max(0, w.records - 1);
    silent += w.cancelledBeforeSound ?? 0;
    if (w.waitMs != null) worst = Math.max(worst ?? 0, w.waitMs);
  }
  m.extraRecords = duplicates; m.cancelledBeforeSound = silent; put(m, 'worstWaitMs', worst);
  const total = named.reduce((n, xs) => n + xs.length, 0);
  let room = RECEIPT_METRICS - Object.keys(m).length - 1, kept = 0;
  for (let i = 0; room > 0 && named.some((xs) => i < xs.length); i++) for (const xs of named) if (room > 0 && i < xs.length) { put(m, xs[i][0], xs[i][1]); room--; kept++; }
  m.waitsLeftOut = total - kept;
  return m;
}
/** Pure: the verdict of `talk-waits`. A sentence that made more records than it should is the fault item 1 fixed. */
export function waitVerdict(m) {
  if (!m.scripted) return { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' };
  if (m.extraRecords > 0) return { status: 'fail', code: 'A_SENTENCE_BECAME_MORE_THAN_ONE_TURN' };
  return { status: 'pass', code: 'ONE_TURN_PER_SENTENCE_WAITS_MEASURED' };
}

/** Pure: one turn's facts, as numbers and true/false. `p` is the key prefix (t1 … t4). */
export function turnFacts(r, p) {
  const route = r?.route ?? {}, by = r?.answeredBy ?? null, m = {};
  m[`${p}Found`] = !!r;
  if (!r) return m;
  // v6.8.8.2 Gate F (F4): answeredBy 'qwen' is the deep seat; which brain sat in it is route.deepBrain (brains/deepBrainNames.ts).
  const deep = route.deepBrain === 'pcc' || route.deepBrain === 'apple' ? route.deepBrain : 'qwen';
  m[`${p}ByApple`] = by === 'apple'; m[`${p}ByQwen`] = by === 'qwen' && deep === 'qwen'; m[`${p}ByPrivateCloud`] = by === 'qwen' && deep === 'pcc'; m[`${p}ByAppleOnDeviceDeep`] = by === 'qwen' && deep === 'apple'; m[`${p}ByAppleThenQwen`] = by === 'apple-then-qwen'; m[`${p}ByLocai`] = by === 'none';   // none of the four: the private cloud
  // The rule: LocAI's light lane, its follow-up rule, another rule of LocAI's, or the typed decision.
  m[`${p}RuleLight`] = route.tier === 'rules' && route.path === 'light';
  m[`${p}RuleFollowUp`] = route.tier === 'rules' && route.preScreen === 'follow-up';
  m[`${p}Decided`] = route.tier === 'apple-model';
  m[`${p}Joined`] = route.joined === true;
  m[`${p}Web`] = !!route.webLookup || has(r, 'web-lookup') || route.intent === 'web';
  m[`${p}RoutingWaitMs`] = Math.round(waitMs(r, ['routing-decision', 'desk-decision']));
  put(m, `${p}FirstSoundMs`, firstSoundMs(r));
  return m;
}
/** Pure: the part's numbers from the turn records since it began (any order). */
export function talkMetrics(records) {
  const rs = (Array.isArray(records) ? records : []).filter((r) => r && (r.stages?.speechEnd != null || r.finish || r.text?.prompt)).sort((a, b) => a.at - b.at);
  const by = new Map(TALK.map((s) => [s.id, []]));
  for (const r of rs) { const id = talkId(r.text?.prompt); if (id) by.get(id).push(r); }
  const t1 = by.get('t1'), last = (id) => by.get(id).at(-1) ?? null;
  // t1: the record that answers the whole question is its last piece (the whole sentence, the restarted turn, or the joined second half).
  const m = { turns: rs.length, scripted: [...by.values()].filter((x) => x.length).length, t1Pieces: t1.length };
  Object.assign(m, turnFacts(t1.at(-1) ?? null, 't1'), turnFacts(last('t2'), 't2'), turnFacts(last('t3'), 't3'), turnFacts(last('t4'), 't4'));
  // v6.8.8 U3 (item 8): first sound is the sentence's, from its FIRST record's close (see sentenceWait), not the last record's own clock.
  for (const s of TALK) { const w = sentenceWait(by.get(s.id)); delete m[`${s.id}FirstSoundMs`]; put(m, `${s.id}FirstSoundMs`, w.waitMs); }
  // t2: Apple handed the question up (his own exit), so Qwen answered.
  const t2 = last('t2'); if (t2) m.t2HandedUp = t2.route?.nonAnswer?.kind === 'sentinel' || (t2.answeredBy === 'apple-then-qwen' && /handed this question up/.test(String(t2.route?.escalationReason ?? '')));
  const late = t1.map(lateRevisionOf).filter(Boolean);
  m.t1NewTurn = late.includes('new-turn') || t1.some((r) => /-l\d+$/.test(String(r.turnId ?? '')));
  m.t1Restarted = late.includes('restarted');
  // Heard as one turn: one piece that carries both halves (LocAI Voice did not close at the pause).
  m.t1OneTurn = t1.length === 1 && share(T1_REST, t1[0].text?.prompt) >= 0.6 && share(T1_FIRST, t1[0].text?.prompt) >= 0.6;
  // A second half that was answered by itself: a piece without the first half's words, not joined.
  const lone = t1.filter((r) => share(T1_FIRST, r.text?.prompt) < 0.5);
  m.t1SecondHalfAlone = lone.some((r) => r.route?.joined !== true);
  m.t1SecondHalfOnLightLane = lone.some((r) => r.route?.joined !== true && r.route?.tier === 'rules' && r.route?.path === 'light');
  m.unheardReplaced = rs.filter((r) => ['replaced', 'replaced-before-sound'].includes(r.outcome?.unheardReason)).length;
  put(m, 'routingWaitWorstMs', Math.max(0, ...rs.map((r) => waitMs(r, ['routing-decision', 'desk-decision']))));
  // Seconds of silence before t4, from the records' own clocks.
  const t4 = last('t4'), before = t4 ? rs.filter((r) => r.at < t4.at).at(-1) : null;
  if (t4 && before) put(m, 't4QuietBeforeSec', (t4.at - (before.stages?.turnEnd ?? before.at)) / 1000);
  return m;
}
/** Pure: the verdict. A fail names one of the faults this gate is about. */
export function talkVerdict(m) {
  if (!m.scripted) return { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' };
  if (!m.t1Found) return { status: 'fail', code: 'PAUSED_QUESTION_NOT_FOUND' };
  if (m.t1SecondHalfOnLightLane) return { status: 'fail', code: 'SECOND_HALF_ANSWERED_AS_A_REMARK' };
  if (m.t1SecondHalfAlone) return { status: 'fail', code: 'SECOND_HALF_NOT_JOINED' };
  if (m.t2Found && m.t2ByApple && m.t2RuleLight && !m.t2Web) return { status: 'fail', code: 'CURRENT_QUESTION_ANSWERED_BY_THE_LIGHT_LANE' };
  if (m.scripted < TALK.length) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  const how = m.t1Joined ? 'JOINED' : m.t1Restarted ? 'RESTARTED_WITH_THE_WHOLE_SENTENCE' : m.t1OneTurn ? 'HEARD_AS_ONE_TURN' : 'ANSWERED_WHOLE';
  return { status: 'pass', code: `PAUSED_QUESTION_${how}` };
}

const nowOf = (ctx) => (ctx.now ?? Date.now)();
const yes = (a) => ['y', 'yes'].includes(String(a ?? '').trim().toLowerCase());
const say = (ctx, t) => { try { (ctx.out ?? process.stdout).write(`${t}\n`); } catch { /* no terminal */ } };
export async function talkStep(ctx) {
  say(ctx, OWNER_TIME);
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const last = readMarkers(ctx).talk, asked = nowOf(ctx);
  const a = String(await askOwner(ctx, `${ASK}\nAnswer y when all eight are done${Number.isFinite(last) ? ', r to read the last run again without doing it,' : ''} or s to skip.`) ?? '').trim().toLowerCase();
  let since = asked, reread = false;
  if (a === 'r' && Number.isFinite(last)) { since = last; reread = true; }
  else if (!yes(a)) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  else saveMarker(ctx, 'talk', asked);
  setScriptSince(since); talkSince = since;
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const m = talkMetrics(read.turns.filter((r) => r.at >= since));
  m.rereadLastRun = reread;
  return { ...talkVerdict(m), metrics: talkPart(m).talk };
}
/* v6.8.8.3 corrective G1: the talk part made more than MAX_METRICS (64) numbers for one result, so the receipt dropped five
   (`t1SecondHalfOnLightLane`, `unheardReplaced`, `routingWaitWorstMs`, `t4QuietBeforeSec`, `rereadLastRun`). Split as
   sleep-1 was: `talk` posts the summary, t1 and t2 (and decides the verdict from all of them); `talk-turns` posts t3 and t4. */
export const TALK_MAX_METRICS = 64;   // receipt.mjs MAX_METRICS
const laterTurn = (k) => /^t[34][A-Z]/.test(k);
/** Pure: the talk part's metrics, split into the `talk` result and the `talk-turns` result. */
export function talkPart(m) {
  const talk = {}, turns = {};
  for (const [k, v] of Object.entries(m)) (laterTurn(k) ? turns : talk)[k] = v;
  return { talk, turns };
}
/** Part `talk-turns`: no question. The talk part's t3 and t4 facts, from the records the talk part just read. */
export async function talkTurnsStep(ctx) {
  if (talkSince == null) return { status: 'not-run', code: 'TALK_PART_NOT_RUN' };
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const m = talkMetrics(read.turns.filter((r) => r.at >= talkSince));
  const turns = talkPart(m).turns;
  return { status: m.t3Found && m.t4Found ? 'pass' : 'fail', code: m.t3Found && m.t4Found ? 'LATER_TURNS_FOUND' : 'SOME_SENTENCES_NOT_FOUND', metrics: turns };
}
/** When the talk part of this run began (null: it was skipped or not run). `talk-waits` reads the same records. */
let talkSince = null;
export const setTalkSinceForTests = (t) => { talkSince = t; };
/** Part `talk-waits`: no question. It reads the records the talk part just read. */
export async function talkWaitsStep(ctx) {
  if (talkSince == null) return { status: 'not-run', code: 'TALK_PART_NOT_RUN' };
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const m = waitMetrics(read.turns.filter((r) => r.at >= talkSince));
  return { ...waitVerdict(m), metrics: m };
}
