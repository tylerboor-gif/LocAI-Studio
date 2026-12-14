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
// v6.8.8.4 A5 (Checkpoint 1, 11-30): it scores what he heard. A sentence is split only when a reply to part of it SOUNDED;
// replies cancelled before any sound, and acknowledgments that sounded on a turn that then reopened, are counted apart. A
// record covering two scripted sentences counts each as found (sentencesMerged). The result gap is measured inside a
// turn only. Each sentence's wait is broken down: last words to close, close to settle, the decision, first sound.
import { launcher } from './launcher-client.mjs';
import { readTurns } from './onit-lib.mjs';
import { askOwner, readMarkers, saveMarker } from './onit-a-parts-lib.mjs';
import { sentenceWait } from './talk-lib.mjs';

export const TURN_SENTENCES = Object.freeze([
  { id: 's1', parts: ['What is the tallest mountain in Europe'] },
  { id: 's2', parts: ['How many legs does a spider have'] },
  { id: 's3', parts: ['Can you tell me why the sky', 'looks orange at sunset'] },
  { id: 's4', parts: ['I want to bake bread this weekend', 'so which flour should I buy'] },
  // v6.8.8.8 s9A (E5): s5 asks for a long answer (a reason for each), so she is still speaking when he says s6 over her.
  { id: 's5', parts: ['I am planning a short trip to the coast', 'and I can only take one small bag', 'so what are the three things I should pack first and why each one'] },
  { id: 's6', parts: ['Actually just tell me the very first one'] },
]);
export const OWNER_TIME = 'Expected owner time: about six minutes. No spend; about six private-cloud calls if the private cloud answers.';
const said = (s) => s.parts.map((p) => `"${p}"`).join(', stop for about two seconds, then say ');
export const ASK = [
  'Turn part. Do these in order, out loud. Wait for TIA to finish each answer before you say the next sentence, except step 7:',
  '1. In LocAI › TIA › Companion, choose Apple + Private Cloud and start a new voice conversation.',
  `2. Say: ${said(TURN_SENTENCES[0])}?`,
  `3. Say: ${said(TURN_SENTENCES[1])}?`,
  `4. Say ${said(TURN_SENTENCES[2])}?`,
  `5. Say ${said(TURN_SENTENCES[3])}?`,
  `6. Say ${said(TURN_SENTENCES[4])}?`,
  `7. Do not wait for her to finish: when she has been answering step 6 for about three seconds, while she is still speaking, say over her: ${said(TURN_SENTENCES[5])}.`,
  '8. When TIA has answered, stop the conversation and come back here.',
].join('\n');

const WHOLE = 0.8;
/* v6.8.8.8 s9A (E5): Ty's turn-1 of 12-13 missed s6 only because the recognizer wrote "1st" for "first". An ordinal written in
   digits is its word ("1st" is "first", "2nd" "second", "3rd" "third" … "10th" "tenth"), on both sides; the threshold stays. */
const ORDINAL_WORDS = Object.freeze(['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth']);
export const ordinalWord = (w) => { const m = /^(\d{1,2})(?:st|nd|rd|th)$/.exec(w); return m && +m[1] >= 1 && +m[1] <= 10 ? ORDINAL_WORDS[+m[1] - 1] : w; };
const words = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/\bi'm\b/g, 'i am').replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean).map(ordinalWord);
const textOf = (s) => s.parts.join(' ');
/** Pure: which scripted sentence a record answers (most of its words are that sentence's), and how much of it. */
/** Pure (A5): the scripted sentences one record holds whole when it holds two or more of them (his sentences merged into
 *  one turn): each covered at least WHOLE, and together most of the record's words. Otherwise null. */
export function sentencesOf(prompt) {
  const p = words(prompt); if (!p.length) return null;
  const whole = TURN_SENTENCES.filter((s) => { const w = words(textOf(s)); return w.filter((x) => p.includes(x)).length / w.length >= WHOLE; });
  if (whole.length < 2) return null;
  const all = new Set(whole.flatMap((s) => words(textOf(s))));
  return p.filter((x) => all.has(x)).length / p.length >= 0.7 ? whole.map((s) => s.id) : null;
}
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

const median = (xs) => { const v = xs.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? (v.length % 2 ? v[(v.length - 1) / 2] : (v[v.length / 2 - 1] + v[v.length / 2]) / 2) : null; };
const put = (m, k, v) => { if (v != null && Number.isFinite(v)) m[k] = Math.round(v); };
/* A6 (Checkpoint 2, item 8): a host line is LocAI answering the turn itself (the whole reply is LocAI's, or the turn ran a
   host action). A lead LocAI puts in front of her answer (a due reminder, a "checking" status) answers nothing: it rode on
   sentence 1's whole answer and was counted as a host line on a fragment. Leads are counted apart (hostLeads). */
const hostLine = (r) => r?.route?.host?.whole === true || ['waiting', 'save'].includes(r?.route?.request);
const hostLead = (r) => !!r?.route?.host && r.route.host.whole !== true && Number.isFinite(r.route.host.leadChars);
const lateOf = (r) => r?.outcome?.lateRevision ?? r?.transcriptionReceipt?.voiceTiming?.lateRevision ?? null;
const LATE = Object.freeze({ joined: 'lateJoined', restarted: 'lateRestarted', 'new-turn': 'lateNewTurn', absorbed: 'lateAbsorbed' });

/** Pure: the part's numbers from the turn records (any order) and LocAI Voice's events in the same window. */
export function turnMetrics(records, voiceEvents = null) {
  const rs = (Array.isArray(records) ? records : []).filter((r) => r && r.text?.prompt != null).sort((a, b) => a.at - b.at);
  const by = new Map(TURN_SENTENCES.map((s) => [s.id, []]));
  let unmatched = 0, merged = 0, echo = 0, echoRouted = 0;
  const matched = new Set(), prior = [];
  for (const r of rs) {
    const before = prior.slice(); prior.push(r);
    const many = sentencesOf(r.text?.prompt);
    if (many) { merged += many.length; matched.add(r); for (const id of many) by.get(id).push({ r, cover: 1 }); continue; }
    const hit = sentenceOf(r.text?.prompt);
    if (hit) { matched.add(r); by.get(hit.id).push({ r, cover: hit.cover }); continue; }
    unmatched++;
    // A5: her own reply heard back and answered as his turn: most of its words are a recent reply's of hers.
    // A6 (item 4): a turn that is not his reached the router (any decision recorded: a model, a lookup or a host rule).
    if (herWords(r.text?.prompt, before)) { echo++; if (r.route) echoRouted++; }
  }
  const found = TURN_SENTENCES.filter((s) => by.get(s.id).length);
  const m = { sentences: found.length, sentencesMerged: merged, unmatchedRecords: unmatched, echoTurnsAnswered: echo, echoTurnsRouted: echoRouted };
  // A5: split only when a reply to part of the sentence SOUNDED (what he heard); a sentence with no whole record at all is
  // counted apart (it was never answered whole).
  m.sentencesSplit = found.filter((s) => by.get(s.id).some((x) => x.cover < WHOLE && sounded(x.r))).length;
  m.sentencesNeverWhole = found.filter((s) => !by.get(s.id).some((x) => x.cover >= WHOLE)).length;
  // A reply to a piece: a record for less than the whole sentence (whatever then happened to it).
  m.fragmentReplies = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE).length, 0);
  m.fragmentRepliesSounded = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE && sounded(x.r)).length, 0);
  // Acknowledgments that sounded for a piece whose turn then reopened (his sentence went on), without a reply of their own.
  m.acksOnReopenedTurns = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE && Number.isFinite(x.r?.stages?.ackOut) && !sounded(x.r)).length, 0);
  const replies = matched.size;
  m.replies = replies;
  put(m, 'repliesPerSentenceMilli', found.length ? (replies / found.length) * 1000 : null);
  m.hostLineOnFragment = found.reduce((n, s) => n + by.get(s.id).filter((x) => x.cover < WHOLE && hostLine(x.r)).length, 0);
  m.hostLines = rs.filter(hostLine).length;
  m.hostLeads = rs.filter(hostLead).length;
  for (const key of Object.values(LATE)) m[key] = 0;
  for (const r of rs) { const k = LATE[lateOf(r)]; if (k) m[k]++; }
  m.holds = rs.filter((r) => r?.route?.request === 'hold').length;
  m.holdsResumed = rs.filter((r) => r?.route?.resumedHold === true).length;
  // Replies that started and were cancelled before any sound of theirs (an acknowledgment may have sounded).
  m.repliesCancelledBeforeSound = rs.filter((r) => ['cancelled', 'interrupted'].includes(r?.outcome?.delivery) && !sounded(r)).length;
  const waits = [], ev = Array.isArray(voiceEvents) ? voiceEvents.filter((e) => e && typeof e.kind === 'string') : null;
  for (const s of TURN_SENTENCES) {
    const xs = by.get(s.id), w = sentenceWait(xs.map((x) => x.r));
    if (w.waitMs != null) waits.push(w.waitMs);
    // A5: the wait in parts, for the record that answered the whole sentence (else its last record).
    const answer = [...xs].reverse().find((x) => x.cover >= WHOLE)?.r ?? xs.at(-1)?.r;
    const parts = answer ? waitParts(answer, ev) : {};
    put(m, `${s.id}CloseMs`, parts.closeMs); put(m, `${s.id}SettleMs`, parts.settleMs); put(m, `${s.id}DecideMs`, parts.decideMs); put(m, `${s.id}SoundMs`, parts.soundMs);
  }
  put(m, 'speechEndToFirstSoundMedianMs', median(waits));
  if (ev) {
    const closes = ev.filter((e) => e.kind === 'close');
    m.voiceLogEvents = ev.length;
    m.closes = closes.length;
    m.provisionalCloses = closes.filter((e) => e.provisional === true).length;
    m.closesWhileVoiced = closes.filter((e) => e.voiced === true).length;
    m.closesOnQuietFallback = closes.filter((e) => e.fallback === 'quiet-input').length;
    // v6.8.8.6 session 3 (Gate C1): Smart Turn at each close (BargeIn.swift smartFacts): scored or not, held or not, how
    // the hold ended, and why a close was not scored. Counts and milliseconds only.
    m.smartTurnOffCloses = closes.filter((e) => e.smartTurn === 'off').length;
    m.smartTurnScored = closes.filter((e) => e.smartTurn === 'scored').length;
    m.smartTurnHeld = closes.filter((e) => e.held === true).length;
    m.smartTurnHoldEndedBySpeech = closes.filter((e) => e.holdEnded === 'speech').length;
    m.smartTurnHoldEndedByBound = closes.filter((e) => e.holdEnded === 'bound').length;
    m.smartTurnUnscored = closes.filter((e) => e.smartTurn === 'unscored').length;
    for (const [key, test] of [['Timeout', (u) => u === 'timeout'], ['Error', (u) => u.startsWith('error')], ['Unavailable', (u) => u.startsWith('unavailable')], ['PlaybackTurn', (u) => u === 'playback-turn'], ['NotAsked', (u) => u === 'not-asked'], ['NoAudio', (u) => u === 'no-audio']])
      m[`smartTurnUnscored${key}`] = closes.filter((e) => typeof e.unscored === 'string' && test(e.unscored)).length;
    put(m, 'smartTurnScoreMedianMs', median(closes.map((e) => e.scoreMs)));
    m.smartTurnAsks = ev.filter((e) => e.kind === 'smartAsk').length;
    m.closeTimerFires = ev.filter((e) => e.kind === 'timerFired').length;
    m.nativeReopened = ev.filter((e) => e.kind === 'late' && e.outcome === 'reopened').length;
    m.nativeNewTurn = ev.filter((e) => e.kind === 'late' && e.outcome === 'newTurn').length;
    m.nativeAbsorbed = ev.filter((e) => e.kind === 'late' && e.outcome === 'absorbed').length;
    m.suppressedTurns = ev.filter((e) => e.kind === 'suppressed').length;
    m.ackSegments = ev.filter((e) => e.kind === 'segmentStart' && e.ack === true).length;
    m.bargeIns = ev.filter((e) => e.kind === 'bargeIn').length;
    // The longest gap between two recognizer results inside one turn: a stalled recognizer (results stop while he is still
    // talking) reads as a long gap. A5: Checkpoint 1 read 42,155 ms, the silence between two sentences: a result after a
    // close (a late re-report) started the count again. A turn ends at its close, at a late result (LocAI Voice's `late`
    // follows its `result`), at a suppressed turn, at a boundary and while she speaks; the next turn starts at its first result.
    let gap = 0, last = null;
    for (const e of ev) {
      if (e.kind === 'result') { if (last != null) gap = Math.max(gap, e.at - last); last = e.at; }
      if (['close', 'late', 'suppressed', 'boundary', 'segmentStart'].includes(e.kind)) last = null;
    }
    put(m, 'longestResultGapMs', gap);
    Object.assign(m, captureStartMetrics(ev));
  }
  return m;
}

/** Pure (v6.8.8.6 session 6B, C6): the first conversation's start in LocAI Voice's own numbers (its `captureTiming` voice-log
 *  rows, InputChoice.swift CaptureDiag.timing; the last row of the first capture is the fullest): capture restarts in the
 *  first 10 s, ms from the session being asked for to the first audio reaching the recognizer and to "listening", each start
 *  stage, and whether his first recognised word began before the last restart ended (1/0). Numbers only. */
export function captureStartMetrics(ev) {
  const rows = (Array.isArray(ev) ? ev : []).filter((e) => e?.kind === 'captureTiming');
  const out = { captureTimingRows: rows.length };
  if (!rows.length) return out;
  const first = rows[0], t = rows.filter((e) => e.askedAt === first.askedAt).at(-1);
  if (Number.isFinite(t.restartsFirst10s)) out.captureRestartsFirst10s = t.restartsFirst10s;
  put(out, 'askToFirstFrameMs', t.askToFirstFrameMs);
  put(out, 'askToListeningMs', t.askToSettledMs);
  for (const [stage, ms] of Object.entries(t.stagesMs ?? {})) if (/^[a-z]{1,20}$/.test(stage)) put(out, `askTo${stage[0].toUpperCase()}${stage.slice(1)}Ms`, ms);
  if (typeof t.firstWordBeforeLastRestart === 'boolean') out.firstWordBeforeLastRestart = t.firstWordBeforeLastRestart ? 1 : 0;
  // v6.8.8.8 s8 (Gate V1): restarts after "listening" was shown, whether it came at the first audio, and macOS's changes.
  put(out, 'restartsAfterListening', t.restartsAfterListening);
  if (typeof t.listeningAtFirstAudio === 'boolean') out.listeningAtFirstAudio = t.listeningAtFirstAudio ? 1 : 0;
  put(out, 'captureConfigChanges', t.configChanges);
  return out;
}

/* ── v6.8.8.8 s8 (Gate V4): the parts of turn-1 that its own receipt row lost. ─────────────────────────────────────────────
   Cause, from the probe's own receipts (issue #101): a receipt row keeps the first 64 numbers of a step (receipt.mjs
   MAX_METRICS) and `turn` writes more than 64 once LocAI Voice's log is read, so every row since 12-06 stops at
   `nativeReopened`: the barge-ins, suppressed turns, the result gap and C6's start numbers (session 6B) never reached a
   receipt. And the sentence not found is the same one in every SOME_SENTENCES_NOT_FOUND receipt (ten of them, 11-29 to
   12-07): s6, the one said over her answer (s1 to s5 each have their wait parts; s6 never does), with an unmatched record
   beside it: a record fewer than 70% of whose words are s6's and fewer than 70% of whose words are her replies' (so neither
   sentenceOf nor the echo count takes it). These parts read the same run (the `turn` step's marker) and report what was
   lost, the turn breakdown (V3), and what the record nearest each unfound sentence holds: how much of the sentence, how
   many other words, and how many of those are her last replies' words. Numbers and booleans only. */

/** Pure (V5): the expected words the first capture's recognizer was given, per source (LocAI Voice's `vocabulary` row). */
export function vocabularyMetrics(ev) {
  const rows = (Array.isArray(ev) ? ev : []).filter((e) => e?.kind === 'vocabulary');
  const out = { vocabularyRows: rows.length };
  if (!rows.length) return out;
  const v = rows[0];
  for (const [k, name] of [['names', 'vocabularyNames'], ['given', 'vocabularyGiven'], ['shortcuts', 'vocabularyShortcuts'], ['apps', 'vocabularyApps'], ['playlists', 'vocabularyPlaylists'], ['artists', 'vocabularyArtists'], ['albums', 'vocabularyAlbums']]) put(out, name, v[k]);
  for (const [k, name] of [['compiled', 'vocabularyCompiled'], ['musicAsked', 'vocabularyMusicAsked'], ['musicCompiled', 'vocabularyMusicCompiled']]) if (typeof v[k] === 'boolean') out[name] = v[k];
  if (typeof v.error === 'string') out.vocabularySetFailed = v.error === 'set-context-failed';
  if (typeof v.musicError === 'string') out.vocabularyMusicUnreadable = v.musicError === 'library-unreadable';
  /* v6.8.8.8 s9 (Y4): 0 shortcuts given says which: none of his approved shortcuts qualify ("none approved": the page had
     his Mac-side preferences when it read them), or they were read before those had loaded. */
  /* v6.8.8.8 s9A (E4): how many of his shortcuts each filter of shortcutsForTools left out (LocAI Voice reports the start's
     counts as `shortcutsLeftOut`), so 0 names given says which filter took them. */
  const left = v.shortcutsLeftOut && typeof v.shortcutsLeftOut === 'object' ? v.shortcutsLeftOut : null;
  if (left) for (const [k, name] of [['listed', 'shortcutsListed'], ['noApproval', 'shortcutsNoApproval'], ['missing', 'shortcutsMissing'], ['off', 'shortcutsOff'], ['reserved', 'shortcutsReserved'], ['takesFile', 'shortcutsTakeFile'], ['offered', 'shortcutsOffered']]) put(out, name, left[k]);
  if (typeof v.shortcutsLoaded === 'boolean') { out.vocabularyShortcutsLoaded = v.shortcutsLoaded; if (v.shortcuts === 0) out.vocabularyShortcutsNoneApproved = v.shortcutsLoaded; }
  return out;
}

/** Pure: the step `turn-start` (C6's start, V1, V5, and the voice-log counts the `turn` row loses past its 64th number). */
export function turnStartMetrics(records, ev) {
  const all = turnMetrics(records, ev), out = { voiceLogRead: Array.isArray(ev) };
  for (const k of ['nativeNewTurn', 'nativeAbsorbed', 'suppressedTurns', 'ackSegments', 'bargeIns', 'longestResultGapMs']) if (k in all) out[k] = all[k];
  return { ...out, ...captureStartMetrics(ev), ...vocabularyMetrics(ev) };
}

/** Which scripted sentences the records answer (as turnMetrics reads them), and the records answering none, each with the
 *  records before it. Pure. */
function matchSentences(records) {
  const rs = (Array.isArray(records) ? records : []).filter((r) => r && r.text?.prompt != null).sort((a, b) => a.at - b.at);
  const by = new Map(TURN_SENTENCES.map((s) => [s.id, []])), unmatched = [], prior = [];
  for (const r of rs) {
    const before = prior.slice(); prior.push(r);
    const many = sentencesOf(r.text?.prompt);
    if (many) { for (const id of many) by.get(id).push({ r, cover: 1 }); continue; }
    const hit = sentenceOf(r.text?.prompt);
    if (hit) { by.get(hit.id).push({ r, cover: hit.cover }); continue; }
    unmatched.push({ r, before });
  }
  return { by, unmatched };
}

const BREAKDOWN = Object.freeze([['lastWordToCloseMs', 'LastWordToCloseMs'], ['closeToFirstTextMs', 'CloseToFirstTextMs'], ['firstTextToPieceMs', 'FirstTextToPieceMs'], ['pieceToSoundMs', 'PieceToSoundMs']]);
/** Pure: the step `turn-times`: each sentence's turn breakdown (V3: the record's own `breakdown`, telemetry/turnRecorder.ts
 *  turnBreakdown), each wait's median over every record that has one, how often each wait was a turn's largest, and for
 *  each sentence not found (V4) what the unmatched record nearest it holds. */
export function turnTimesMetrics(records) {
  const { by, unmatched } = matchSentences(records), out = {};
  const withBreakdown = [...by.values()].flat().map((x) => x.r).filter((r) => r?.breakdown && typeof r.breakdown === 'object');
  out.breakdownRecords = new Set(withBreakdown).size;
  for (const s of TURN_SENTENCES) {
    const xs = by.get(s.id), answer = [...xs].reverse().find((x) => x.cover >= WHOLE)?.r ?? xs.at(-1)?.r;
    const b = answer?.breakdown;
    if (b && typeof b === 'object') for (const [k, suffix] of BREAKDOWN) put(out, `${s.id}${suffix}`, b[k]);
  }
  const uniq = [...new Set(withBreakdown)];
  for (const [k, suffix] of BREAKDOWN) {
    put(out, `median${suffix}`, median(uniq.map((r) => r.breakdown[k])));
    out[`largest${suffix.replace(/Ms$/, '')}`] = uniq.filter((r) => r.breakdown.largest === k).length;
  }
  out.commandTurns = uniq.filter((r) => r.breakdown.first === 'command').length;
  out.commandEarly = uniq.filter((r) => r.breakdown.commandEarly === true).length;
  /* v6.8.8.8 s9 (Y3): plays the read on this Mac refused because the name is not in his Music library (or the library was not
     read), from every record of the run (a count; never the name). */
  out.playsNotInLibrary = new Set((Array.isArray(records) ? records : []).filter((r) => /not in his Music library/.test(String(r?.route?.commandFirst?.why ?? ''))).map((r) => r.turnId ?? r)).size;
  out.playsLibraryNotRead = new Set((Array.isArray(records) ? records : []).filter((r) => /Music library was not read/.test(String(r?.route?.commandFirst?.why ?? ''))).map((r) => r.turnId ?? r)).size;
  /* v6.8.8.8 s9 (Y6): of the turns the read asked about, how many had its yes or no in hand at the close, and the wait it
     added when it was not (median and largest, ms). */
  const asked = uniq.filter((r) => typeof r.breakdown.readInHand === 'boolean');
  out.readAsked = asked.length; out.readInHand = asked.filter((r) => r.breakdown.readInHand === true).length;
  const waits = asked.filter((r) => r.breakdown.readInHand !== true && Number.isFinite(r.breakdown.readWaitMs)).map((r) => r.breakdown.readWaitMs).sort((a, b) => a - b);
  out.readWaitedTurns = waits.length;
  if (waits.length) { out.readWaitMedianMs = Math.round(waits[(waits.length - 1) >> 1]); out.readWaitMaxMs = Math.round(waits.at(-1)); }
  /* v6.8.8.8 s9A (C4): the early yes or no that was taken and gave nothing, by its own code: `not-asked` (the brain did not ask
     it for that turn), else the early question's failure. */
  const misses = (Array.isArray(records) ? records : []).filter((r) => r?.route?.commandFirst?.earlyMiss === 'failed');
  out.readEarlyFailed = misses.length; out.readEarlyNotAsked = misses.filter((r) => r.route.commandFirst.earlyMissCode === 'not-asked').length;
  /* v6.8.8.8 s9A (C6): turns where the read's yes or no said yes and one of LocAI's checks then refused the command (the turn
     went on to the deep brain), and what the read cost before the deep brain was asked (count, median, largest, ms). */
  const refused = [...new Set((Array.isArray(records) ? records : []).filter((r) => String(r?.route?.commandFirst?.why ?? '').startsWith('check:')))];
  const refusedMs = refused.map((r) => r.route.commandFirst.ms).filter(Number.isFinite).sort((a, b) => a - b);
  out.checkRefusedTurns = refused.length;
  if (refusedMs.length) { out.checkRefusedMedianMs = Math.round(median(refusedMs)); out.checkRefusedMaxMs = Math.round(refusedMs.at(-1)); }
  /* v6.8.8.8 s9A (D1): the plain questions (s1 to s5) answered with a web look-up (a sentence counts once). */
  out.plainLookUps = TURN_SENTENCES.filter((s) => s.id !== 's6' && by.get(s.id).some((x) => !!x.r?.route?.lookup)).length;
  const unfound = TURN_SENTENCES.filter((s) => !by.get(s.id).length);
  out.unfoundSentences = unfound.length; out.unmatchedRecords = unmatched.length;
  for (const s of unfound) {
    const w = words(textOf(s));
    let best = null;
    for (const u of unmatched) {
      const p = words(u.r.text?.prompt); if (!p.length) continue;
      const cover = w.filter((x) => p.includes(x)).length / w.length;
      if (!best || cover > best.cover) best = { ...u, p, cover };
    }
    if (!best) { out[`${s.id}NoRecord`] = true; continue; }
    const other = best.p.filter((x) => !w.includes(x));
    const hers = new Set(best.before.slice(-3).flatMap((r) => words(r?.text?.response)));
    put(out, `${s.id}CoverMilli`, best.cover * 1000);
    out[`${s.id}RecordWords`] = best.p.length; out[`${s.id}OtherWords`] = other.length;
    put(out, `${s.id}OtherHerMilli`, other.length ? (other.filter((x) => hers.has(x)).length / other.length) * 1000 : 0);
    out[`${s.id}RecordSounded`] = sounded(best.r);
    out[`${s.id}RecordLate`] = lateOf(best.r) != null;
  }
  return out;
}

/** The run the `turn` step last read (its marker), read again for a part: the records since, and LocAI Voice's log. */
async function lastTurnRun(ctx) {
  const since = readMarkers(ctx).turn;
  if (!Number.isFinite(since)) return { out: { status: 'not-run', code: 'NO_TURN_RUN' } };
  const ping = await launcher(ctx, '/tai/telemetry/retention');
  if (ping.notRunning) return { out: { status: 'not-run', code: 'LOCAI_NOT_RUNNING' } };
  const read = await readTurns(ctx, 300); if (read.notRun) return { out: read.notRun };
  const log = await launcher(ctx, `/tai/speech/voice-log?from=${Math.floor(since)}&to=${Math.ceil(nowOf(ctx))}`);
  return { records: read.turns.filter((r) => r.at >= since), events: log.ok && Array.isArray(log.body?.events) ? log.body.events : null };
}
/** Step `turn-start` (a part of `turn`). Reported, never judged. */
export async function turnStartStep(ctx) {
  const run = await lastTurnRun(ctx); if (run.out) return run.out;
  if (!run.events) return { status: 'not-run', code: 'VOICE_LOG_NOT_READ', metrics: { voiceLogRead: false } };
  return { status: 'pass', code: 'MEASURED', metrics: turnStartMetrics(run.records, run.events) };
}
/** Step `turn-times` (a part of `turn`). Reported, never judged: the verdict is the `turn` step's. */
export async function turnTimesStep(ctx) {
  const run = await lastTurnRun(ctx); if (run.out) return run.out;
  const m = turnTimesMetrics(run.records);
  return m.unfoundSentences < TURN_SENTENCES.length ? { status: 'pass', code: 'MEASURED', metrics: m } : { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND', metrics: m };
}

const sounded = (r) => Number.isFinite(r?.stages?.firstAudioOut);
/** Pure (A5): are most of this turn's words her words in one of the replies just before it? */
function herWords(prompt, earlier) {
  const p = words(prompt); if (p.length < 3) return false;
  return earlier.slice(-3).some((r) => { const w = words(r?.text?.response); return w.length > 0 && p.filter((x) => w.includes(x)).length / p.length >= 0.7; });
}
/** Pure (A5): one answered sentence's wait in parts, on LocAI Voice's clock and the record's: his last words to the close
 *  (`closeMs`, the last result with words before the turn's first close), the close to the settle (`settleMs`, 0 when the
 *  close was not provisional), the settle to the decision's end (`decideMs`, the record's routeEnd), and the decision's end
 *  to her reply's first sound (`soundMs`). Absent when a moment is not on record. */
export function waitParts(r, ev) {
  const st = r?.stages ?? {}, out = {}, start = [st.turnStart, st.transcriptFinal, st.routeStart].find(Number.isFinite);
  if (!Array.isArray(ev) || !Number.isFinite(start)) return out;
  const lastClose = [...ev].reverse().find((e) => e.kind === 'close' && e.at <= start + 50);
  if (!lastClose) return out;
  const id = lastClose.turnId, closes = ev.filter((e) => e.kind === 'close' && e.turnId === id);
  const first = closes[0] ?? lastClose;
  const words = [...ev].reverse().find((e) => e.kind === 'result' && (e.chars ?? 0) > 0 && e.at <= first.at);
  const settle = [...ev].reverse().find((e) => e.kind === 'settle' && e.turnId === id && e.at <= start + 50);
  const ready = settle?.at ?? lastClose.at;
  if (words) out.closeMs = first.at - words.at;
  out.settleMs = Math.max(0, ready - first.at);
  if (Number.isFinite(st.routeEnd)) out.decideMs = Math.max(0, st.routeEnd - ready);
  if (Number.isFinite(st.firstAudioOut) && Number.isFinite(st.routeEnd)) out.soundMs = Math.max(0, st.firstAudioOut - st.routeEnd);
  return out;
}
/** Pure: the verdict. FAIL names the fault Gate A is about; the rest is reported, never judged. */
export function turnVerdict(m) {
  if (!m.sentences) return { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' };
  if (m.sentences < TURN_SENTENCES.length) return { status: 'fail', code: 'SOME_SENTENCES_NOT_FOUND' };
  if (m.sentencesSplit > 0) return { status: 'fail', code: 'SENTENCES_SPLIT' };
  if (m.hostLineOnFragment > 0) return { status: 'fail', code: 'HOST_LINE_ON_FRAGMENT' };
  if (m.echoTurnsAnswered > 0 || m.echoTurnsRouted > 0) return { status: 'fail', code: 'HER_OWN_VOICE_ANSWERED' };   // A5; A6: routed at all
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
  // Gate C1: the scorer's own numbers (its memory rise at load and its warm-up), as the launcher reports them.
  const st = await launcher(ctx, '/tai/speech/smart-turn');
  if (st.ok && st.body) { m.smartTurnEnabled = st.body.enabled === true ? 1 : 0; m.smartTurnAvailable = st.body.available === true ? 1 : 0; put(m, 'smartTurnLoadRssMb', st.body.loadRssMb); put(m, 'smartTurnWarmMs', st.body.warmMs); }
  return { ...turnVerdict(m), metrics: m };
}
