// v6.8.8.4 Gate A1 — stage `turn-1`: does TIA let Ty finish? Six sentences read from the screen, read back from LocAI's
// own turn records and LocAI Voice's event log (scalars only: the launcher's /tai/speech/voice-log). A record's text is
// compared with the fixed sentences inside this file and never leaves it. Numbers, true/false and codes only.
//
// The six (each waits for TIA to finish, except the sixth):
//   s1, s2  short questions;
//   s3, s4  a question with a two-second pause in the middle;
//   s5      a long question with two pauses;
//   s6      said while she is answering s5 (a barge-in: she stops and answers it once).
// Ty runs it before Gate A's fix (A1 alone) and after it (Checkpoint 1); the planner compares the two receipts.
import { launcher } from './launcher-client.mjs';
import { readTurns } from './onit-lib.mjs';
import { askOwner, readMarkers, saveMarker } from './onit-a-parts-lib.mjs';
import { sentenceWait } from './talk-lib.mjs';

export const TURN_SENTENCES = Object.freeze([
  { id: 's1', parts: ['What is the tallest mountain in Europe'] },
  { id: 's2', parts: ['How many legs does a spider have'] },
  { id: 's3', parts: ['Can you tell me why the sky', 'looks orange at sunset'] },
  { id: 's4', parts: ['I want to bake bread this weekend', 'so which flour should I buy'] },
  { id: 's5', parts: ['I am planning a short trip to the coast', 'and I can only take one small bag', 'so what are the three things I should pack first'] },
  { id: 's6', parts: ['Actually just tell me the very first one'] },
]);
export const OWNER_TIME = 'Expected owner time: about six minutes. No spend; about six private-cloud calls if the private cloud answers.';
const said = (s) => s.parts.map((p) => `"${p}"`).join(', stop for about two seconds, then say ');
export const ASK = [
  'Turn part. Do these in order, out loud. Wait for TIA to finish each answer before the next, except step 8:',
  '1. In LocAI › Hub › Test Lab, choose Qwen + Apple Intelligence and start a new voice conversation.',
  `2. Say: ${said(TURN_SENTENCES[0])}?`,
  `3. Say: ${said(TURN_SENTENCES[1])}?`,
  `4. Say ${said(TURN_SENTENCES[2])}?`,
  `5. Say ${said(TURN_SENTENCES[3])}?`,
  `6. Say ${said(TURN_SENTENCES[4])}?`,
  `7. When she has been answering step 6 for about three seconds, say over her: ${said(TURN_SENTENCES[5])}.`,
  '8. When TIA has answered, stop the conversation and come back here.',
].join('\n');

const words = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/\bi'm\b/g, 'i am').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean);
const textOf = (s) => s.parts.join(' ');
/** Pure: which scripted sentence a record answers (most of its words are that sentence's), and how much of it. */
export function sentenceOf(prompt) {
  const p = words(prompt); if (!p.length) return null;
  let best = null;
  for (const s of TURN_SENTENCES) {
    const w = words(textOf(s)), inS = p.filter((x) => w.includes(x)).length / p.length;
    const cover = w.filter((x) => p.includes(x)).length / w.length;
    if (inS >= 0.7 && (!best || cover > best.cover)) best = { id: s.id, cover };
  }
  return best;
}
const WHOLE = 0.8;
const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
const hostLine = (r) => !!r?.route?.host || ['waiting', 'save'].includes(r?.route?.request);
const lateOf = (r) => r?.outcome?.lateRevision ?? r?.transcriptionReceipt?.voiceTiming?.lateRevision ?? null;
const LATE = Object.freeze({ joined: 'lateJoined', restarted: 'lateRestarted', 'new-turn': 'lateNewTurn', absorbed: 'lateAbsorbed' });

/** Pure: the part's numbers from the turn records (any order) and LocAI Voice's events in the same window. */
export function turnMetrics(records, voiceEvents = null) {
  const rs = (Array.isArray(records) ? records : []).filter((r) => r && r.text?.prompt != null).sort((a, b) => a.at - b.at);
  const by = new Map(TURN_SENTENCES.map((s) => [s.id, []]));
  let unmatched = 0;
  for (const r of rs) { const hit = sentenceOf(r.text?.prompt); if (hit) by.get(hit.id).push({ r, cover: hit.cover }); else unmatched++; }
  const found = TURN_SENTENCES.filter((s) => by.get(s.id).length);
  const m = { sentences: found.length, unmatchedRecords: unmatched };
  m.sentencesSplit = found.filter((s) => !by.get(s.id).some((x) => x.cover >= WHOLE)).length;
  // A reply to a piece: a record for less than the whole sentence (whatever then happened to it).
  m.fragmentReplies = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE).length, 0);
  const replies = found.reduce((n, s) => n + by.get(s.id).length, 0);
  m.replies = replies;
  put(m, 'repliesPerSentenceMilli', found.length ? (replies / found.length) * 1000 : null);
  m.hostLineOnFragment = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE && hostLine(x.r)).length, 0);
  m.hostLines = rs.filter(hostLine).length;
  for (const key of Object.values(LATE)) m[key] = 0;
  for (const r of rs) { const k = LATE[lateOf(r)]; if (k) m[k]++; }
  m.holds = rs.filter((r) => r?.route?.request === 'hold').length;
  m.holdsResumed = rs.filter((r) => r?.route?.resumedHold === true).length;
  m.cancelledBeforeSound = 0;
  const waits = [];
  for (const s of TURN_SENTENCES) {
    const w = sentenceWait(by.get(s.id).map((x) => x.r));
    m[`${s.id}Replies`] = w.records;
    put(m, `${s.id}FirstSoundMs`, w.waitMs);
    if (w.waitMs != null) waits.push(w.waitMs);
    m.cancelledBeforeSound += w.cancelledBeforeSound ?? 0;
  }
  put(m, 'speechEndToFirstSoundMedianMs', median(waits));
  if (Array.isArray(voiceEvents)) {
    const ev = voiceEvents.filter((e) => e && typeof e.kind === 'string');
    const closes = ev.filter((e) => e.kind === 'close');
    m.voiceLogEvents = ev.length;
    m.closes = closes.length;
    m.provisionalCloses = closes.filter((e) => e.provisional === true).length;
    m.closesWhileVoiced = closes.filter((e) => e.voiced === true).length;
    m.closesOnQuietFallback = closes.filter((e) => e.fallback === 'quiet-input').length;
    m.closeTimerFires = ev.filter((e) => e.kind === 'timerFired').length;
    m.nativeReopened = ev.filter((e) => e.kind === 'late' && e.outcome === 'reopened').length;
    m.nativeNewTurn = ev.filter((e) => e.kind === 'late' && e.outcome === 'newTurn').length;
    m.nativeAbsorbed = ev.filter((e) => e.kind === 'late' && e.outcome === 'absorbed').length;
    m.suppressedTurns = ev.filter((e) => e.kind === 'suppressed').length;
    m.ackSegments = ev.filter((e) => e.kind === 'segmentStart' && e.ack === true).length;
    m.bargeIns = ev.filter((e) => e.kind === 'bargeIn').length;
    // The longest gap between two recognizer results inside one turn, and how often it came while the input was voiced:
    // a stalled recognizer (results stop while he is still talking) reads as a long gap that ends voiced.
    let gap = 0, last = null;
    for (const e of ev) {
      if (e.kind === 'result') { if (last != null) gap = Math.max(gap, e.at - last); last = e.at; }
      if (e.kind === 'close') last = null;
    }
    put(m, 'longestResultGapMs', gap);
  }
  return m;
}

/** Pure: the verdict. FAIL names the fault Gate A is about; the rest is reported, never judged. */
export function turnVerdict(m) {
  if (!m.sentences) return { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' };
  if (m.sentences < TURN_SENTENCES.length) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  if (m.sentencesSplit > 0) return { status: 'fail', code: 'SENTENCES_SPLIT' };
  if (m.hostLineOnFragment > 0) return { status: 'fail', code: 'HOST_LINE_ON_FRAGMENT' };
  if ((m.repliesPerSentenceMilli ?? 0) > 1000) return { status: 'fail', code: 'MORE_THAN_ONE_REPLY_PER_SENTENCE' };
  return { status: 'pass', code: 'LETS_HIM_FINISH' };
}

const nowOf = (ctx) => (ctx.now ?? Date.now)();
const yes = (a) => ['y', 'yes'].includes(a);
export async function turnStep(ctx) {
  (ctx.out ?? process.stdout).write(`${OWNER_TIME}\n`);
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { status: 'not-run', code: 'LOCAI_NOT_RUNNING' };
  if (!ctx.ask) return { status: 'not-run', code: 'OWNER_CHECK_NEEDED' };
  const last = readMarkers(ctx).turn, asked = nowOf(ctx);
  const a = String(await askOwner(ctx, `${ASK}\nAnswer y when all eight are done${Number.isFinite(last) ? ', r to read the last run again without doing it,' : ''} or s to skip.`) ?? '').trim().toLowerCase();
  let since = asked, reread = false;
  if (a === 'r' && Number.isFinite(last)) { since = last; reread = true; }
  else if (!yes(a)) return { status: 'not-run', code: 'OWNER_SKIPPED' };
  else saveMarker(ctx, 'turn', asked);
  const read = await readTurns(ctx, 300); if (read.notRun) return read.notRun;
  const log = await launcher(ctx, `/tai/speech/voice-log?from=${Math.floor(since)}&to=${Math.ceil(nowOf(ctx))}`);
  const events = log.ok && Array.isArray(log.body?.events) ? log.body.events : null;
  const m = turnMetrics(read.turns.filter((r) => r.at >= since), events);
  m.voiceLogRead = events != null;
  m.rereadLastRun = reread;
  return { ...turnVerdict(m), metrics: m };
}
