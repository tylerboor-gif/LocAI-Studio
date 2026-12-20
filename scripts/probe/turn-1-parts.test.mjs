// v6.8.8.8 session 8 (Gate V4, with V1, V3 and V5) — stage turn-1's two parts of `turn` (scripts/probe/probes/turn-lib.mjs):
//   · turn-start (turnStartMetrics, turnStartStep): the first conversation's start (C6's numbers and V1's restarts after
//     "listening", "listening" at the first audio, macOS's configuration changes), the expected words given per source (V5,
//     vocabularyMetrics: counts only), and the voice-log counts the `turn` row loses past its 64th number;
//   · turn-times (turnTimesMetrics, turnTimesStep): each sentence's turn breakdown (V3), medians and how often each wait was the
//     largest, and for a sentence not found what the unmatched record nearest it holds (V4);
//   · the parts read the run the `turn` step last read (its marker), never ask Ty, carry at most 64 numbers and no sentence text;
//   · probe-list.json: both are parts of `turn`, darwin modules in stage turn-1 after it.
// Made-up records, voice-log rows and times; never today's date. No launcher (a stubbed fetch), no Mac.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { TURN_SENTENCES, turnStartMetrics, turnTimesMetrics, turnStartStep, turnTimesStep, vocabularyMetrics, captureStartMetrics, turnMetrics } from './probes/turn-lib.mjs';
import { saveMarker } from './probes/onit-a-parts-lib.mjs';
import { sanitizeResult } from './receipt.mjs';
import { loadProbeList, KIT_ROOT } from './kit.mjs';

const full = (i) => TURN_SENTENCES[i].parts.join(' ');
let at = 2_000_000;
const rec = (prompt, o = {}) => { at += 20_000; return { turnId: `r${at}`, at, sessionId: 's', text: { prompt, ...(o.response ? { response: o.response } : {}) },
  stages: o.stages ?? { speechEnd: at, firstAudioOut: at + 1800, turnEnd: at + 4000 }, waits: [], outcome: o.outcome ?? { delivery: 'heard' }, route: o.route ?? { tier: 'apple-model' },
  ...(o.breakdown ? { breakdown: o.breakdown } : {}) }; };
const bd = (a, b, c, d, largest) => ({ lastWordToCloseMs: a, closeToFirstTextMs: b, firstTextToPieceMs: c, pieceToSoundMs: d, largest, first: 'text' });

test('turn-times: each sentence\'s breakdown from its whole record, the medians, how often each wait was the largest, commands read on this Mac', () => {
  const rs = TURN_SENTENCES.map((_, i) => rec(`${full(i)}?`, { breakdown: bd(600 + i * 10, 1500 + i * 100, 200, 700, 'closeToFirstTextMs') }));
  rs[5] = { ...rs[5], breakdown: { ...bd(2000, 300, 100, 400, 'lastWordToCloseMs'), first: 'command', commandEarly: true } };
  const m = turnTimesMetrics(rs);
  assert.equal(m.breakdownRecords, 6); assert.equal(m.unfoundSentences, 0); assert.equal(m.unmatchedRecords, 0);
  assert.deepEqual([m.s1LastWordToCloseMs, m.s1CloseToFirstTextMs, m.s1FirstTextToPieceMs, m.s1PieceToSoundMs], [600, 1500, 200, 700]);
  assert.deepEqual([m.s6LastWordToCloseMs, m.s6CloseToFirstTextMs], [2000, 300]);
  assert.equal(m.medianLastWordToCloseMs, 625); assert.equal(m.medianCloseToFirstTextMs, 1650); assert.equal(m.medianFirstTextToPieceMs, 200);
  assert.deepEqual([m.largestCloseToFirstText, m.largestLastWordToClose, m.largestFirstTextToPiece, m.largestPieceToSound], [5, 1, 0, 0]);
  assert.equal(m.commandTurns, 1); assert.equal(m.commandEarly, 1);
  // a sentence answered by a fragment first and then whole: the whole record's breakdown is reported
  const split = [rec(TURN_SENTENCES[2].parts[0], { breakdown: bd(100, 100, 100, 100, 'lastWordToCloseMs') }), rec(`${full(2)}?`, { breakdown: bd(900, 800, 700, 600, 'lastWordToCloseMs') })];
  assert.equal(turnTimesMetrics(split).s3LastWordToCloseMs, 900);
  // records made before V3 carry no breakdown: no numbers, nothing made up
  const old = turnTimesMetrics(TURN_SENTENCES.map((_, i) => rec(`${full(i)}?`)));
  assert.equal(old.breakdownRecords, 0); assert.ok(!('s1LastWordToCloseMs' in old) && !('medianLastWordToCloseMs' in old));
});

test('turn-times (Y6): how many turns the read asked about, how many had its yes or no in hand at the close, and the wait the others added (median, largest)', () => {
  const asked = (i, inHand, waitMs) => rec(`${full(i)}?`, { breakdown: { ...bd(600, 900, 200, 700, 'closeToFirstTextMs'), readInHand: inHand, ...(waitMs === undefined ? {} : { readWaitMs: waitMs }) } });
  const rs = [asked(0, true, 0), asked(1, false, 400), asked(2, false, 100), asked(3, false, 900), asked(4, false, 250), rec(`${full(5)}?`, { breakdown: bd(600, 900, 200, 700, 'closeToFirstTextMs') })];
  const m = turnTimesMetrics(rs);
  assert.equal(m.breakdownRecords, 6); assert.equal(m.readAsked, 5, 'the turn with no readInHand was not asked about'); assert.equal(m.readInHand, 1);
  assert.equal(m.readWaitedTurns, 4, 'the turn that had it in hand is not a waited turn');
  assert.equal(m.readWaitMedianMs, 250, 'the lower middle of 100, 250, 400, 900'); assert.equal(m.readWaitMaxMs, 900);
  // a wait that is not a number is not counted; every turn in hand: no waits, no median or largest
  const odd = turnTimesMetrics([asked(0, false, undefined), asked(1, false, 'long'), asked(2, false, 70)]);
  assert.equal(odd.readAsked, 3); assert.equal(odd.readWaitedTurns, 1); assert.equal(odd.readWaitMedianMs, 70); assert.equal(odd.readWaitMaxMs, 70);
  const allIn = turnTimesMetrics([asked(0, true, 0), asked(1, true, 0)]);
  assert.equal(allIn.readAsked, 2); assert.equal(allIn.readInHand, 2); assert.equal(allIn.readWaitedTurns, 0); assert.ok(!('readWaitMedianMs' in allIn) && !('readWaitMaxMs' in allIn));
  // records made before Y6 carry no readInHand: zero asked, nothing made up
  const old = turnTimesMetrics(TURN_SENTENCES.map((_, i) => rec(`${full(i)}?`, { breakdown: bd(600, 900, 200, 700, 'closeToFirstTextMs') })));
  assert.equal(old.readAsked, 0); assert.equal(old.readInHand, 0); assert.equal(old.readWaitedTurns, 0); assert.ok(!('readWaitMaxMs' in old));
  for (const v of Object.values(m)) assert.ok(['number', 'boolean'].includes(typeof v));
});

test('turn-times (Y3): plays refused because the name is not in his Music library, or the library was not read, are counted once per record and never named', () => {
  const why = (w, id) => ({ ...rec('a record of nothing scripted at all'), turnId: id, route: { tier: 'apple-model', commandFirst: { why: w } } });
  const rs = [why('"Made Up Band" is not in his Music library', 'a1'), why('"Other Made Up" is not in his Music library', 'a2'), why('his Music library was not read', 'b1'), why('act false: not asked', 'c1'), rec('no command first at all')];
  const m = turnTimesMetrics([...rs, rs[0]]);
  assert.equal(m.playsNotInLibrary, 2, 'two distinct records, the repeated one counted once'); assert.equal(m.playsLibraryNotRead, 1);
  const none = turnTimesMetrics([rec('nothing here')]); assert.equal(none.playsNotInLibrary, 0); assert.equal(none.playsLibraryNotRead, 0);
  assert.ok(!JSON.stringify(m).includes('Made Up'), 'a name never reaches the metrics');
  for (const v of Object.values(m)) assert.ok(['number', 'boolean'].includes(typeof v));
});

test('turn-times (V4): a sentence not found is described by the unmatched record nearest it: how much of it, how many other words, and how many of those are her replies\' words', () => {
  const herReply = 'The first three things to pack are a light jacket, sunscreen and a charger.';
  // s6 said over her answer, heard with her words glued in front of his: fewer than 70% of the record is s6's, and fewer than 70% hers
  const glued = [...TURN_SENTENCES.slice(0, 5).map((_, i) => rec(`${full(i)}?`, i === 4 ? { response: herReply } : {})), rec(`sunscreen and a charger ${full(5)}`)];
  const g = turnTimesMetrics(glued);
  assert.equal(g.unfoundSentences, 1); assert.equal(g.unmatchedRecords, 1);
  assert.equal(g.s6CoverMilli, 1000, 'the whole of s6 is in it'); assert.equal(g.s6RecordWords, 12); assert.equal(g.s6OtherWords, 4); assert.equal(g.s6OtherHerMilli, 1000, 'every other word is hers: her words glued to his turn');
  assert.equal(g.s6RecordSounded, true); assert.equal(g.s6RecordLate, false);
  // s6 cut short and mixed with words that are not hers: less of it, and the others not hers
  const cut = [...TURN_SENTENCES.slice(0, 5).map((_, i) => rec(`${full(i)}?`, i === 4 ? { response: herReply } : {})), rec('okay um so the very first one then', { outcome: { delivery: 'interrupted', lateRevision: 'joined' }, stages: { speechEnd: 1 } })];
  const c = turnTimesMetrics(cut);
  assert.ok(c.s6CoverMilli < 800, `part of s6 (${c.s6CoverMilli})`); assert.equal(c.s6OtherHerMilli, 0); assert.equal(c.s6RecordSounded, false); assert.equal(c.s6RecordLate, true);
  // no unmatched record at all: said so, nothing else
  const none = turnTimesMetrics(TURN_SENTENCES.slice(0, 5).map((_, i) => rec(`${full(i)}?`)));
  assert.equal(none.unfoundSentences, 1); assert.equal(none.s6NoRecord, true); assert.ok(!('s6CoverMilli' in none));
});

const timing = (o) => ({ kind: 'captureTiming', askedAt: 1000, restartsFirst10s: 0, askToFirstFrameMs: 2395, askToSettledMs: 2480, stagesMs: { helper: 5, permission: 20, analyzer: 1900, engine: 2290 }, firstWordBeforeLastRestart: null, ...o });
test('turn-start: C6\'s start with V1\'s numbers, the expected words given per source (V5, counts only), and the voice-log counts the turn row loses', () => {
  const ev = [{ kind: 'result', at: 10, chars: 4 }, { kind: 'close', at: 20 }, { kind: 'bargeIn', at: 30 }, { kind: 'suppressed', at: 40 }, timing({ restartsAfterListening: 0, listeningAtFirstAudio: true, configChanges: 0 }),
    { kind: 'vocabulary', at: 50, names: 74, given: 74, shortcuts: 6, apps: 48, playlists: 0, artists: 0, albums: 0, compiled: true, musicAsked: false, musicCompiled: true }];
  const m = turnStartMetrics([], ev);
  assert.equal(m.askToFirstFrameMs, 2395); assert.equal(m.askToListeningMs, 2480); assert.equal(m.askToAnalyzerMs, 1900); assert.equal(m.askToEngineMs, 2290);
  assert.equal(m.restartsAfterListening, 0); assert.equal(m.listeningAtFirstAudio, 1); assert.equal(m.captureConfigChanges, 0);
  assert.deepEqual([m.vocabularyNames, m.vocabularyGiven, m.vocabularyShortcuts, m.vocabularyApps, m.vocabularyArtists], [74, 74, 6, 48, 0]);
  assert.equal(m.vocabularyCompiled, true); assert.equal(m.vocabularyMusicAsked, false);
  assert.deepEqual([m.bargeIns, m.suppressedTurns], [1, 1]); assert.equal(m.voiceLogRead, true);
  // older LocAI Voice rows: no V1 or V5 numbers, nothing made up (C6's own unchanged)
  const old = captureStartMetrics([timing({})]); for (const k of ['restartsAfterListening', 'listeningAtFirstAudio', 'captureConfigChanges']) assert.ok(!(k in old), k);
  assert.deepEqual(vocabularyMetrics([]), { vocabularyRows: 0 });
  const failed = vocabularyMetrics([{ kind: 'vocabulary', names: 10, given: 0, compiled: false, error: 'not-compiled', musicAsked: true, musicError: 'library-unreadable' }]);
  assert.equal(failed.vocabularySetFailed, false, 'not compiled is not a refusal'); assert.equal(failed.vocabularyMusicUnreadable, true); assert.equal(failed.vocabularyGiven, 0);
  assert.equal(vocabularyMetrics([{ kind: 'vocabulary', given: 0, error: 'set-context-failed' }]).vocabularySetFailed, true);
  // Y4: 0 shortcuts given says which: none approved (his preferences had loaded), or read before they had
  const none = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 0, shortcutsLoaded: true }]); assert.equal(none.vocabularyShortcutsLoaded, true); assert.equal(none.vocabularyShortcutsNoneApproved, true);
  const early = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 0, shortcutsLoaded: false }]); assert.equal(early.vocabularyShortcutsLoaded, false); assert.equal(early.vocabularyShortcutsNoneApproved, false, 'read before the preferences loaded: not "none approved"');
  const some = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 4, shortcutsLoaded: true }]); assert.equal(some.vocabularyShortcutsLoaded, true); assert.ok(!('vocabularyShortcutsNoneApproved' in some), 'shortcuts were given');
  const older = vocabularyMetrics([{ kind: 'vocabulary', shortcuts: 0 }]); assert.ok(!('vocabularyShortcutsLoaded' in older) && !('vocabularyShortcutsNoneApproved' in older), 'older rows: nothing made up');
  for (const v of Object.values(m)) assert.ok(['number', 'boolean'].includes(typeof v));
});

function ctxFor(records, events, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'turn1-parts-')), urls = [];
  const fetchImpl = async (url) => { const u = new URL(url); urls.push(`${u.pathname}${u.search}`);
    if (u.pathname === '/tai/telemetry/turns') return Response.json({ turns: records });
    if (u.pathname === '/tai/speech/voice-log') return Response.json({ events });
    return Response.json({ days: 30 }); };
  return { root, urls, ctx: { root, fetchImpl, silent: true, out: { write() {} }, now: () => 9_000_000, ask: async () => { throw new Error('a part never asks Ty'); }, ...extra } };
}
test('the parts read the run the turn step last read (its marker), never ask, fit a receipt row and carry no sentence text', async () => {
  const records = [...TURN_SENTENCES.slice(0, 5).map((_, i) => rec(`${full(i)}?`, { breakdown: bd(600, 1500, 200, 700, 'closeToFirstTextMs') })), rec(`sunscreen and a charger ${full(5)}`, { breakdown: bd(900, 1200, 300, 800, 'closeToFirstTextMs') })];
  const before = rec('an earlier run\'s sentence'); before.at = 1_000;
  const events = [timing({ restartsAfterListening: 1, listeningAtFirstAudio: true, configChanges: 1 }), { kind: 'vocabulary', names: 3, given: 3, apps: 3, compiled: true }];
  // no marker yet: nothing to read
  const empty = ctxFor(records, events);
  try { assert.deepEqual(await turnStartStep(empty.ctx), { status: 'not-run', code: 'NO_TURN_RUN' }); assert.deepEqual(await turnTimesStep(empty.ctx), { status: 'not-run', code: 'NO_TURN_RUN' }); }
  finally { rmSync(empty.root, { recursive: true, force: true }); }
  const { root, urls, ctx } = ctxFor([before, ...records], events);
  try {
    saveMarker(ctx, 'turn', 2_000_000);
    const start = await turnStartStep(ctx), times = await turnTimesStep(ctx);
    assert.deepEqual([start.status, start.code, times.status, times.code], ['pass', 'MEASURED', 'pass', 'MEASURED']);
    assert.ok(urls.some((u) => u.startsWith('/tai/speech/voice-log?from=2000000&to=9000000')), 'the voice log from the marker to now');
    assert.equal(start.metrics.restartsAfterListening, 1); assert.equal(start.metrics.vocabularyGiven, 3);
    assert.equal(times.metrics.unfoundSentences, 1, 'the earlier run\'s record is not read'); assert.equal(times.metrics.s6CoverMilli, 1000);
    for (const [id, out] of [['turn-start', start], ['turn-times', times]]) {
      const sane = sanitizeResult(id, { ...out, durationMs: 1 });
      assert.deepEqual(Object.keys(sane.metrics), Object.keys(out.metrics), `${id}: nothing dropped`); assert.ok(Object.keys(out.metrics).length <= 64, `${id}: ${Object.keys(out.metrics).length}`);
      const text = JSON.stringify(sane).toLowerCase(); for (const s of TURN_SENTENCES) for (const p of s.parts) assert.ok(!text.includes(p.toLowerCase()), p);
      assert.ok(!text.includes('sunscreen'));
    }
    // the most a full run can give: six sentences with breakdowns, one unfound: still within one row
    const most = turnTimesMetrics([...records, rec('a record of nothing scripted at all')]); assert.ok(Object.keys(most).length <= 64, String(Object.keys(most).length));
    // without the voice log the start part says so; the times part does not need it
    const noLog = ctxFor(records, null); saveMarker(noLog.ctx, 'turn', 2_000_000);
    const fetchNoLog = async (url) => (new URL(url).pathname === '/tai/speech/voice-log' ? new Response('no', { status: 503 }) : noLog.ctx.fetchImpl(url));
    try { assert.deepEqual(await turnStartStep({ ...noLog.ctx, fetchImpl: fetchNoLog }), { status: 'not-run', code: 'VOICE_LOG_NOT_READ', metrics: { voiceLogRead: false } }); }
    finally { rmSync(noLog.root, { recursive: true, force: true }); }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the voice-log counts the turn row loses past its 64th number are what turn-start reports', () => {
  const ev = [{ kind: 'result', at: 1 }, { kind: 'close', at: 2 }, { kind: 'bargeIn', at: 3 }, { kind: 'late', at: 4, outcome: 'newTurn' }, timing({})];
  const turn = turnMetrics([], ev), start = turnStartMetrics([], ev);
  for (const k of ['nativeNewTurn', 'nativeAbsorbed', 'suppressedTurns', 'ackSegments', 'bargeIns', 'longestResultGapMs']) assert.equal(start[k], turn[k], k);
  const keys = Object.keys(turn); assert.ok(keys.indexOf('bargeIns') > keys.indexOf('nativeReopened'), 'they come after nativeReopened, the last number the 12-07 receipt kept');
});

test('probe-list: turn-start and turn-times are darwin parts of turn, in stage turn-1 right after it', () => {
  const { list } = loadProbeList(KIT_ROOT);
  const stage = list.stages['turn-1'], i = stage.indexOf('turn');
  assert.deepEqual(stage.slice(i, i + 3), ['turn', 'turn-start', 'turn-times']);   // v6.8.8.9 s9 (0.9): `hear-me` may follow
  for (const id of ['turn-start', 'turn-times']) {
    const d = list.probes[id];
    assert.equal(d.partOf, 'turn'); assert.equal(d.kind, 'module'); assert.equal(d.platform, 'darwin'); assert.equal(d.module, `scripts/probe/probes/${id}.mjs`);
    assert.ok(!d.withCalls, 'no model and no private cloud');
  }
});
