// v6.8.8.4 A1 — stage turn-1, part `turn` (scripts/probe/probes/turn-lib.mjs) against scripted turn records and voice-log
// events: sentence matching, the metrics, each verdict code, the receipt rules, the stage list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TURN_SENTENCES, sentenceOf, sentencesOf, waitParts, turnMetrics, turnVerdict, turnStep, captureStartMetrics } from './probes/turn-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const full = (i) => TURN_SENTENCES[i].parts.join(' ');
let at = 1_000_000;
const rec = (prompt, o = {}) => { at += 20_000; return { turnId: `u${at}`, at, sessionId: 's', text: { prompt, ...(o.response ? { response: o.response } : {}) },
  stages: o.stages ?? { speechEnd: at, firstAudioOut: at + 1800, turnEnd: at + 4000 }, waits: [], outcome: o.outcome ?? { delivery: 'heard' }, route: o.route ?? { tier: 'apple-model', path: 'slow' } }; };
const clean = () => TURN_SENTENCES.map((_, i) => rec(`${full(i)}?`));

test('sentenceOf: whole sentences and pieces match, unrelated text does not', () => {
  TURN_SENTENCES.forEach((s, i) => { const h = sentenceOf(`${full(i)}?`); assert.equal(h.id, s.id); assert.ok(h.cover >= 0.8, s.id); });
  const half = sentenceOf(TURN_SENTENCES[4].parts[0]); assert.equal(half.id, 's5'); assert.ok(half.cover < 0.8);
  assert.equal(sentenceOf('please open the garage door and play some jazz'), null);
  assert.equal(sentenceOf(''), null); assert.equal(sentenceOf(null), null);
});

test('a clean run of six whole sentences passes', () => {
  const m = turnMetrics(clean());
  assert.deepEqual([m.sentences, m.sentencesSplit, m.hostLineOnFragment, m.repliesPerSentenceMilli, m.holds], [6, 0, 0, 1000, 0]);
  assert.deepEqual(turnVerdict(m), { status: 'pass', code: 'LETS_HIM_FINISH' });
});

test("Ty's failure shape: a fragment with a host line, then the rest as its own record", () => {
  const rs = clean();
  rs[2] = rec(TURN_SENTENCES[2].parts[0], { route: { tier: 'apple-model', path: 'slow', host: { kind: 'status', whole: true } } });
  const rest = rec(TURN_SENTENCES[2].parts[1]); rest.at = rs[2].at + 1; rs.push(rest);
  const m = turnMetrics(rs);
  assert.deepEqual([m.sentencesSplit, m.hostLineOnFragment, m.fragmentReplies, m.replies, m.repliesPerSentenceMilli], [1, 1, 2, 7, Math.round(7 / 6 * 1000)]);
  assert.equal(turnVerdict(m).code, 'SENTENCES_SPLIT');
});

test('late revisions by outcome, and holds', () => {
  const o = (lateRevision) => ({ outcome: { delivery: 'heard', lateRevision } });
  const rs = [rec(`${full(0)}?`, o('joined')), rec(`${full(1)}?`, o('new-turn')), rec(`${full(2)}?`, o('absorbed')), rec(`${full(3)}?`, o('restarted')), rec(`${full(4)}?`, o('joined')),
    rec(`${full(5)}?`, { route: { request: 'hold' } })];
  const m = turnMetrics(rs);
  assert.deepEqual([m.lateJoined, m.lateNewTurn, m.lateAbsorbed, m.lateRestarted, m.holds], [2, 1, 1, 1, 1]);
});

test('voice-log events give the native counts and the longest result gap', () => {
  const ev = [
    { kind: 'result', at: 1000 }, { kind: 'result', at: 1300 }, { kind: 'result', at: 3300 },
    { kind: 'close', at: 3400, voiced: true, provisional: true }, { kind: 'close', at: 3500, voiced: false, fallback: 'quiet-input' },
    { kind: 'result', at: 9000 }, { kind: 'result', at: 9100 },
    { kind: 'late', at: 9200, outcome: 'reopened' }, { kind: 'late', at: 9300, outcome: 'newTurn' }, { kind: 'late', at: 9400, outcome: 'absorbed' },
    { kind: 'segmentStart', at: 9500, ack: true }, { kind: 'segmentStart', at: 9600 }, { kind: 'bargeIn', at: 9700 }, { kind: 'timerFired', at: 9800 }, { kind: 'suppressed', at: 9900 },
  ];
  const m = turnMetrics(clean(), ev);
  assert.deepEqual([m.voiceLogEvents, m.closes, m.provisionalCloses, m.closesWhileVoiced, m.closesOnQuietFallback], [15, 2, 1, 1, 1]);
  assert.deepEqual([m.nativeReopened, m.nativeNewTurn, m.nativeAbsorbed, m.ackSegments, m.bargeIns, m.closeTimerFires, m.suppressedTurns], [1, 1, 1, 1, 1, 1, 1]);
  assert.equal(m.longestResultGapMs, 2000, 'the gap across a close is not counted');
  assert.equal('closes' in turnMetrics(clean()), false, 'no log read: no native counts');
});

test("Checkpoint 1's sentence 5: an ack and a cancelled reply on the first part, then one whole heard reply, is not split", () => {
  const rs = clean();
  // The first part: an acknowledgment sounded (ackOut), the reply was cancelled before any sound of its own (no firstAudioOut).
  const part = rec(TURN_SENTENCES[4].parts[0], { outcome: { delivery: 'cancelled' }, stages: { speechEnd: at + 1, ackOut: at + 900 } });
  part.at = rs[4].at - 1;   // before the whole sentence's record
  rs.push(part);
  const m = turnMetrics(rs);
  assert.deepEqual([m.sentencesSplit, m.sentencesNeverWhole, m.acksOnReopenedTurns, m.repliesCancelledBeforeSound, m.fragmentReplies, m.fragmentRepliesSounded], [0, 0, 1, 1, 1, 0]);
  assert.equal(m.hostLineOnFragment, 0);
  assert.notEqual(turnVerdict(m).code, 'SENTENCES_SPLIT', 'what he heard was one answer to the whole sentence');
  // The same part with a reply that SOUNDED is a split.
  const heard = clean(); const sounded = rec(TURN_SENTENCES[4].parts[0]); sounded.at = heard[4].at - 1; heard.push(sounded);
  const h = turnMetrics(heard);
  assert.deepEqual([h.sentencesSplit, h.fragmentRepliesSounded, h.acksOnReopenedTurns, h.repliesCancelledBeforeSound, h.sentencesNeverWhole], [1, 1, 0, 0, 0]);
  assert.equal(turnVerdict(h).code, 'SENTENCES_SPLIT');
  // A sentence answered only in pieces is never whole, and split only when a piece sounded.
  const only = (stages) => { const r = clean(); r[2] = rec(TURN_SENTENCES[2].parts[0], stages ? { stages } : {}); return turnMetrics(r); };
  assert.deepEqual([only().sentencesSplit, only().sentencesNeverWhole], [1, 1]);
  assert.deepEqual([only({ speechEnd: at }).sentencesSplit, only({ speechEnd: at }).sentencesNeverWhole], [0, 1]);
});

test('two scripted sentences in one record each count as found (sentencesMerged)', () => {
  const prompt = `${full(4)}. ${full(5)}.`;
  assert.deepEqual(sentencesOf(prompt), ['s5', 's6']);
  assert.equal(sentencesOf(`${full(4)}?`), null, 'one sentence is not a merge'); assert.equal(sentencesOf(''), null);
  assert.equal(sentencesOf(`${full(4)} ${full(5)} and then a great deal of other words that are not either of those two sentences at all but go on and on about something quite different such as the weather in the mountains last winter and the price of bread in the market near the river`), null, 'mostly other words');
  const rs = [...clean().slice(0, 4), rec(prompt)];
  const m = turnMetrics(rs);
  assert.deepEqual([m.sentences, m.sentencesMerged, m.unmatchedRecords, m.sentencesSplit, m.replies, m.repliesPerSentenceMilli], [6, 2, 0, 0, 5, Math.round(5 / 6 * 1000)]);
  assert.notEqual(turnVerdict(m).code, 'SOME_SENTENCES_NOT_FOUND');
});

test("her own voice answered as his turn is counted and fails the stage (HER_OWN_VOICE_ANSWERED)", () => {
  const REPLY = 'A spider has eight legs, four on each side of its body, and all of them are jointed.';
  const rs = clean(); rs[5] = rec(`${full(5)}?`, { response: REPLY });   // her latest reply
  const echo = rec('eight legs four on each side of its body and all of them are');
  const m = turnMetrics([...rs, echo]);
  assert.deepEqual([m.unmatchedRecords, m.echoTurnsAnswered, m.sentences], [1, 1, 6]);
  assert.equal(turnVerdict(m).code, 'HER_OWN_VOICE_ANSWERED');
  // An unmatched turn that is not her words (or comes before any reply of hers) is only unmatched.
  const other = turnMetrics([...rs, rec('please open the garage door and play some jazz')]);
  assert.deepEqual([other.unmatchedRecords, other.echoTurnsAnswered], [1, 0]);
  assert.notEqual(turnVerdict(other).code, 'HER_OWN_VOICE_ANSWERED');
  const first = rec('eight legs four on each side of its body and all of them are');
  const later = clean(); later[5] = rec(`${full(5)}?`, { response: REPLY });
  assert.equal(turnMetrics([first, ...later]).echoTurnsAnswered, 0, 'a reply must come before it');
});

test("a reminder LocAI put in front of her whole answer to sentence 1 is a host lead, never a host line on a fragment (Checkpoint 2, item 8)", () => {
  // apple-r1: "Boss, you set this reminder: ... " rode in front of her answer; the sentence was whole, the record is host {kind:'reminder', leadChars}.
  const rs = clean();
  rs[0] = rec(`${full(0)}?`, { route: { tier: 'apple-model', path: 'slow', host: { kind: 'reminder', leadChars: 63 } } });
  const m = turnMetrics(rs);
  assert.deepEqual([m.hostLeads, m.hostLines, m.hostLineOnFragment], [1, 0, 0], 'a lead is counted apart');
  assert.deepEqual(turnVerdict(m), { status: 'pass', code: 'LETS_HIM_FINISH' });
  // The same lead on a FRAGMENT is still not a host line: it answers nothing. (Before: host truthy -> hostLines 1.)
  const frag = clean(); frag[2] = rec(TURN_SENTENCES[2].parts[0], { route: { tier: 'apple-model', path: 'slow', host: { kind: 'status', leadChars: 20 } } });
  const rest = rec(TURN_SENTENCES[2].parts[1]); rest.at = frag[2].at + 1; frag.push(rest);
  const f = turnMetrics(frag);
  assert.deepEqual([f.hostLeads, f.hostLines, f.hostLineOnFragment], [1, 0, 0]);
  // A reply that is LocAI's whole (host.whole) and the request kinds waiting and save are host lines; a whole reply on a fragment fails the stage.
  const whole = clean(); whole[4] = rec(TURN_SENTENCES[4].parts[0], { route: { host: { kind: 'brief', whole: true } } });
  const w = turnMetrics(whole);
  assert.deepEqual([w.hostLines, w.hostLeads], [1, 0]);
  const saved = turnMetrics([...clean(), rec('save that please', { route: { request: 'save' } })]);
  assert.deepEqual([saved.hostLines, saved.hostLeads], [1, 0]);
  const waiting = turnMetrics([...clean(), rec('hold on', { route: { request: 'waiting' } })]);
  assert.equal(waiting.hostLines, 1);
  // A lead without a number (a record that predates leadChars) is not counted as a lead either.
  assert.equal(turnMetrics([...clean(), rec('x', { route: { host: { kind: 'reminder' } } })]).hostLeads, 0);
});

test("a turn that is not his and reached the router is counted (echoTurnsRouted) and fails the stage even with no answer to it", () => {
  const REPLY = 'A spider has eight legs, four on each side of its body, and all of them are jointed.';
  const rs = clean(); rs[5] = rec(`${full(5)}?`, { response: REPLY });
  const routed = rec('eight legs four on each side of its body and all of them are', { route: { tier: 'rules', path: 'fast' } });
  const m = turnMetrics([...rs, routed]);
  assert.deepEqual([m.echoTurnsAnswered, m.echoTurnsRouted], [1, 1]);
  // A record with no route decision was never routed: counted as answered (a record exists) but not routed.
  const bare = rec('eight legs four on each side of its body and all of them are'); delete bare.route;
  const b = turnMetrics([...rs, bare]);
  assert.deepEqual([b.echoTurnsAnswered, b.echoTurnsRouted], [1, 0]);
  // The verdict reads echoTurnsRouted on its own (a metric set from a receipt may carry it with answered 0).
  assert.equal(turnVerdict({ ...turnMetrics(clean()), echoTurnsAnswered: 0, echoTurnsRouted: 1 }).code, 'HER_OWN_VOICE_ANSWERED');
  assert.equal(turnVerdict({ ...turnMetrics(clean()), echoTurnsAnswered: 0, echoTurnsRouted: 0 }).code, 'LETS_HIM_FINISH');
  assert.ok(Object.keys(m).length <= 64, `${Object.keys(m).length} metrics`);
  assert.ok(Object.keys(turnMetrics(clean(), [])).length <= 64);
});

test("the result gap is measured inside a turn: Checkpoint 1's 42,155 ms between sentences is not counted", () => {
  const gap = (ev) => turnMetrics(clean(), ev).longestResultGapMs;
  // A late re-report after a close, then the silence before his next sentence: the late result ends the turn.
  assert.equal(gap([{ kind: 'result', at: 1000 }, { kind: 'close', at: 1100 }, { kind: 'result', at: 1200 }, { kind: 'late', at: 1250, outcome: 'absorbed' }, { kind: 'result', at: 43_405 }]), 0);
  assert.equal(gap([{ kind: 'result', at: 1200 }, { kind: 'result', at: 43_405 }]), 42_205, 'without the late event ending the turn, that is the gap Checkpoint 1 read');
  // Each other event that ends a turn.
  for (const kind of ['close', 'suppressed', 'boundary', 'segmentStart']) assert.equal(gap([{ kind: 'result', at: 1000 }, { kind, at: 1500 }, { kind: 'result', at: 43_000 }]), 0, kind);
  // A recognizer that stalls inside a turn still reads long.
  assert.equal(gap([{ kind: 'result', at: 1000 }, { kind: 'result', at: 1300 }, { kind: 'result', at: 7300 }]), 6000);
});

test("each sentence's wait in parts from the voice log; the old per-sentence names are gone", () => {
  const ev = [{ kind: 'result', at: 10_000, turnId: 'a1', chars: 38 }, { kind: 'close', at: 10_900, turnId: 'a1', provisional: true }, { kind: 'settle', at: 12_300, turnId: 'a1' }];
  const rs = clean();
  rs[0] = { ...rs[0], at: 12_300, stages: { speechEnd: 10_900, turnStart: 12_300, routeEnd: 12_800, firstAudioOut: 13_400, turnEnd: 15_000 } };
  assert.deepEqual(waitParts(rs[0], ev), { closeMs: 900, settleMs: 1400, decideMs: 500, soundMs: 600 });
  const m = turnMetrics(rs.sort((a, b) => a.at - b.at), ev);
  assert.deepEqual([m.s1CloseMs, m.s1SettleMs, m.s1DecideMs, m.s1SoundMs], [900, 1400, 500, 600]);
  assert.ok(!('s2CloseMs' in m) && !('s2SoundMs' in m), 'no moment on record: left out');
  for (const old of ['s1Replies', 's1FirstSoundMs', 's5Replies', 'cancelledBeforeSound']) assert.ok(!(old in m), old);
  // A close that was not provisional settles at once; without a voice log there are no parts.
  assert.equal(waitParts(rs[0], [{ kind: 'result', at: 10_000, turnId: 'a1', chars: 3 }, { kind: 'close', at: 12_250, turnId: 'a1' }]).settleMs, 0);
  assert.deepEqual(waitParts(rs[0], null), {}); assert.ok(!('s1CloseMs' in turnMetrics(rs)));
  assert.ok(Object.keys(m).length <= 64, String(Object.keys(m).length));
});

test('each fault has its own verdict code', () => {
  assert.deepEqual(turnVerdict(turnMetrics([])), { status: 'not-run', code: 'NO_SCRIPTED_TURNS_FOUND' });
  assert.equal(turnVerdict(turnMetrics(clean().slice(0, 5))).code, 'SOME_SENTENCES_NOT_FOUND');
  const split = clean(); split[3] = rec(TURN_SENTENCES[3].parts[0]); assert.equal(turnVerdict(turnMetrics(split)).code, 'SENTENCES_SPLIT');
  // (A5, rule 19: a split now needs a reply to the part that SOUNDED; the fragment that carries the host line here never sounded.)
  const host = [...clean(), rec(TURN_SENTENCES[3].parts[0], { route: { host: { kind: 'status', whole: true } }, stages: { speechEnd: at } })];
  assert.equal(turnVerdict(turnMetrics(host)).code, 'HOST_LINE_ON_FRAGMENT');
  assert.equal(turnVerdict(turnMetrics([...clean(), rec(`${full(1)}?`)])).code, 'MORE_THAN_ONE_REPLY_PER_SENTENCE');
});

function ctxFor(records, events, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'turn1-'));
  const urls = [];
  const fetchImpl = async (url) => { const u = new URL(url); urls.push(u.pathname);
    if (u.pathname === '/tai/telemetry/turns') return Response.json({ turns: records });
    if (u.pathname === '/tai/speech/voice-log') return Response.json({ events });
    return Response.json({ days: 30 }); };
  return { root, urls, ctx: { root, fetchImpl, silent: true, out: { write() {} }, now: () => 1_000_000, ask: async () => 'y', ...extra } };
}

test('the step reads turns and the voice log; the receipt keeps every metric and no sentence text', async () => {
  const { root, urls, ctx } = ctxFor(clean().map((r) => ({ ...r, at: r.at + 10_000_000 })), [{ kind: 'close', at: 5, voiced: true }]);
  try {
    const out = await turnStep({ ...ctx, now: () => 1_000_000 });
    // The step only counts records after the moment it asked (now = 1,000,000): all of the above are later.
    assert.deepEqual([out.status, out.code], ['pass', 'LETS_HIM_FINISH']);
    assert.ok(urls.includes('/tai/speech/voice-log')); assert.equal(out.metrics.voiceLogRead, true); assert.equal(out.metrics.closesWhileVoiced, 1);
    const sane = sanitizeResult('turn', { ...out, durationMs: 1 });
    assert.deepEqual(Object.keys(sane.metrics), Object.keys(out.metrics), 'nothing dropped');
    const keys = Object.keys(out.metrics); assert.ok(keys.length <= 64, String(keys.length));
    for (const k of keys) { assert.match(k, /^[a-z][a-zA-Z0-9_]{0,47}$/); assert.ok(['number', 'boolean'].includes(typeof out.metrics[k]), k); }
    const text = JSON.stringify(sane).toLowerCase();
    for (const s of TURN_SENTENCES) for (const p of s.parts) assert.ok(!text.includes(p.toLowerCase()), p);
    assert.deepEqual(await turnStep({ ...ctx, ask: async () => 's' }), { status: 'not-run', code: 'OWNER_SKIPPED' });
    assert.deepEqual(await turnStep({ ...ctx, ask: null }), { status: 'not-run', code: 'OWNER_CHECK_NEEDED' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the stage list', () => {
  const { list } = loadProbeList(KIT_ROOT);
  // v6.8.8.8 s8 (Gate V4, rule 19): the two parts of `turn` (turn-start, turn-times) follow it; turn-1-parts.test.mjs tests them.
  // v6.8.8.9 s9 (0.9): `hear-me` follows them, a step run only when named (hear-me.test.mjs tests it).
  assert.deepEqual(list.stages['turn-1'], ['kit-self-check', 'locai-launcher', 'native-apps-build', 'turn', 'turn-start', 'turn-times', 'hear-me']);
  assert.equal(list.probes.turn.module, 'scripts/probe/probes/turn.mjs'); assert.equal(list.probes.turn.platform, 'darwin');
});

test('v6.8.8.6 s3 C1: Smart Turn at each close is counted from the close notes (made-up notes)', () => {
  const ev = [
    { kind: 'close', at: 1000, smartTurn: 'off' },
    { kind: 'close', at: 2000, smartTurn: 'scored', score: 0.9, scoreMs: 40, held: false, holdEnded: undefined },
    { kind: 'close', at: 3000, smartTurn: 'scored', score: 0.2, scoreMs: 50, held: true, holdEnded: 'speech' },
    { kind: 'close', at: 4000, smartTurn: 'scored', score: 0.3, scoreMs: 60, held: true, holdEnded: 'bound' },
    { kind: 'close', at: 5000, smartTurn: 'unscored', unscored: 'timeout', held: false },
    { kind: 'close', at: 6000, smartTurn: 'unscored', unscored: 'error:score-failed', held: false },
    { kind: 'close', at: 7000, smartTurn: 'unscored', unscored: 'unavailable:not-installed', held: false },
    { kind: 'close', at: 8000, smartTurn: 'unscored', unscored: 'playback-turn', held: false },
    { kind: 'close', at: 9000, smartTurn: 'unscored', unscored: 'not-asked', held: false },
    { kind: 'close', at: 10000, smartTurn: 'unscored', unscored: 'no-audio', held: false },
    { kind: 'smartAsk', at: 1990 }, { kind: 'smartAsk', at: 2990 }, { kind: 'smartAsk', at: 3990 },
  ];
  const m = turnMetrics(clean(), ev);
  assert.equal(m.closes, 10);
  assert.deepEqual([m.smartTurnOffCloses, m.smartTurnScored, m.smartTurnHeld, m.smartTurnHoldEndedBySpeech, m.smartTurnHoldEndedByBound], [1, 3, 2, 1, 1]);
  assert.equal(m.smartTurnUnscored, 6);
  assert.deepEqual([m.smartTurnUnscoredTimeout, m.smartTurnUnscoredError, m.smartTurnUnscoredUnavailable, m.smartTurnUnscoredPlaybackTurn, m.smartTurnUnscoredNotAsked, m.smartTurnUnscoredNoAudio], [1, 1, 1, 1, 1, 1]);
  assert.equal(m.smartTurnScoreMedianMs, 50);
  assert.equal(m.smartTurnAsks, 3);
  const none = turnMetrics(clean(), [{ kind: 'close', at: 1 }]);
  assert.deepEqual([none.smartTurnScored, none.smartTurnUnscored, none.smartTurnAsks], [0, 0, 0], 'a close note from before this build counts as nothing');
  assert.equal('smartTurnScoreMedianMs' in none, false, 'no score time, no median');
});

/* ── v6.8.8.6 session 6B (C6): the first conversation's start, from LocAI Voice's own captureTiming rows ── */
const timing = (o) => ({ kind: 'captureTiming', askedAt: 1000, restartsFirst10s: 0, askToFirstFrameMs: 300, askToSettledMs: null, stagesMs: { helper: 5, permission: 20 }, firstWordBeforeLastRestart: null, ...o });

test('captureStartMetrics: no rows gives only the count of rows; the first session\'s last row gives the numbers; booleans are 1 or 0', () => {
  assert.deepEqual(captureStartMetrics([]), { captureTimingRows: 0 }); assert.deepEqual(captureStartMetrics(undefined), { captureTimingRows: 0 }); assert.deepEqual(captureStartMetrics([{ kind: 'turn' }]), { captureTimingRows: 0 }, 'other rows are not timing rows');
  // the first capture reports three times as it goes (first frame, settled, first word); the last of them is the fullest
  const rows = [timing({}), timing({ askToSettledMs: 900, restartsFirst10s: 2, stagesMs: { helper: 5, permission: 20, engine: 410 } }), timing({ askToSettledMs: 900, restartsFirst10s: 2, stagesMs: { helper: 5, permission: 20, engine: 410 }, firstWordBeforeLastRestart: true })];
  assert.deepEqual(captureStartMetrics(rows), { captureTimingRows: 3, captureRestartsFirst10s: 2, askToFirstFrameMs: 300, askToListeningMs: 900, askToHelperMs: 5, askToPermissionMs: 20, askToEngineMs: 410, firstWordBeforeLastRestart: 1 });
  assert.equal(captureStartMetrics([timing({ firstWordBeforeLastRestart: false })]).firstWordBeforeLastRestart, 0, 'false is 0'); assert.ok(!('firstWordBeforeLastRestart' in captureStartMetrics([timing({})])), 'no word yet: no number');
  // a second capture (another askedAt) is not the first session\'s
  const two = [timing({ askToSettledMs: 700 }), timing({ askedAt: 5000, askToSettledMs: 111, restartsFirst10s: 3 })]; const m = captureStartMetrics(two); assert.equal(m.askToListeningMs, 700); assert.equal(m.captureRestartsFirst10s, 0); assert.equal(m.captureTimingRows, 2);
  // numbers only: a stage with a bad name or a non-number is dropped; nothing text comes out
  const odd = captureStartMetrics([timing({ stagesMs: { engine: 12, 'bad name': 3, Upper: 4, longer_than_twenty_chars_stage: 5, word: 'text' }, askToFirstFrameMs: 'soon', restartsFirst10s: 'many' })]);
  assert.deepEqual(odd, { captureTimingRows: 1, askToEngineMs: 12 }); for (const v of Object.values(odd)) assert.equal(typeof v, 'number');
  assert.equal(captureStartMetrics([timing({ askToFirstFrameMs: 12.6 })]).askToFirstFrameMs, 13, 'rounded');
});

test('turnMetrics carries the start numbers beside the turn\'s own when the voice log has timing rows, and none when it has none', () => {
  const ev = [{ kind: 'result', at: 1 }, { kind: 'close', at: 2 }, timing({ askToSettledMs: 800, restartsFirst10s: 1, firstWordBeforeLastRestart: false })];
  const m = turnMetrics(clean(), ev);
  assert.deepEqual([m.captureTimingRows, m.captureRestartsFirst10s, m.askToFirstFrameMs, m.askToListeningMs, m.firstWordBeforeLastRestart], [1, 1, 300, 800, 0], 'the first conversation\'s start');
  assert.ok('closeTimerFires' in m, 'beside the turn numbers');
  const bare = turnMetrics(clean(), [{ kind: 'result', at: 1 }, { kind: 'close', at: 2 }]); assert.equal(bare.captureTimingRows, 0); assert.ok(!('askToListeningMs' in bare), 'no timing row: no start numbers');
  assert.ok(!('captureTimingRows' in turnMetrics(clean())), 'no voice log at all: none of the voice-log numbers');
});
