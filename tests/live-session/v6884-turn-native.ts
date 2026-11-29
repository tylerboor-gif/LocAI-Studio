// v6.8.8.4 Gate A (native half) — turn-taking in LocAI Voice's turn engine (VoiceTurnEngine, BargeIn.swift), N1-N5, driven by the
// scripted simulator (tests/support/voice-bargein/scenarios.swift, group TT1-TT5). The shapes are Ty's two sessions (a first sentence
// closed at 21 of 95 characters while he kept talking; a second closed at 64 of 138 and answered, then its rest taken for a new turn),
// with neutral sentences of similar length (house rule 1). Tuned as on his Mac: partialTurnDelayMs 2200, finalTurnDelayMs 1400.
// Scripted inputs: not acoustic evidence, not owner-Mac acceptance. Needs a Swift toolchain (LOCAI_SWIFTC or swiftc on PATH); without
// one the cases report NOT RUN (a failure, never a pass).
//
// Run: LOCAI_SWIFTC=/opt/swiftdl/swift-6.1.2-RELEASE-ubuntu24.04/usr/bin/swiftc node scripts/run-bundled-test.mjs tests/live-session/v6884-turn-native.ts
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Ev = { type: string; atMs: number; turnId?: string; provisional?: boolean; settledBy?: string; revision?: number; held?: boolean; reason?: string; afterResponse?: boolean; final?: boolean; chars?: number; text?: string };
type Log = { kind: string; at: number; ms?: number; turnId?: string; fallback?: string; outcome?: string; afterResponse?: boolean; reason?: string; voiced?: boolean; provisional?: boolean };
type Row = { turnTakingScenario: string; lastResultAtMs: number; events: Ev[]; log: Log[]; counters: Record<string, number> };

const WHOLE1 = 'so I was wondering if we could move the weekly planning meeting to thursday so everyone can go.';
const WHOLE4 = 'when you get a moment could you look over the draft for the garden plan and tell me if the budget part still makes sense for next spring.';

const sim = runSim();
const row = (id: string): Row => {
  const r = (sim.turnTaking as Row[] | undefined)?.find(x => x.turnTakingScenario.startsWith(id));
  if (!r) throw new Error(`scenario ${id} produced no row`);
  return r;
};
const finals = (r: Row) => r.events.filter(e => e.type === 'final');
const count = (r: Row, key: string) => r.counters[key] ?? 0;
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6884.a.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason);
  else proves(meta(id, claim, sourceRef), fn);
}

check('tt1_a_voiced_input_defers_the_close', 'N1: no close while the input is still voiced', 'TT1 (BargeIn.swift armCloseTimer/closeTurn: voiced input defers; ceiling 6,000 ms)', () => {
  const r = row('TT1');
  const f = finals(r);
  assert.ok(f.length >= 1, 'a final was emitted');
  assert.equal(new Set(f.map(e => e.turnId)).size, 1, `exactly one turn id gets a final: ${JSON.stringify(f.map(e => [e.turnId, e.atMs]))}`);
  const early = f.filter(e => e.atMs < r.lastResultAtMs);
  assert.deepEqual(early.map(e => [e.turnId, e.atMs, e.provisional]), [], `no final before the last result (${r.lastResultAtMs} ms) while the audio stays voiced`);
  assert.equal(f[0].text, WHOLE1, 'the first final is the whole sentence');
  assert.ok(count(r, 'close.deferredVoiced') >= 1, 'counter close.deferredVoiced counts the deferral');
  const close = r.log.filter(l => l.kind === 'close');
  assert.equal(close[0]?.voiced, false, 'the close event says the input was not voiced when it closed');
  assert.deepEqual(r.log.filter(l => l.kind === 'closeWaited'), [], 'the final arrived during the wait: no wait was recorded as a close');
});

check('tt6_a_voiced_input_that_never_pauses_closes_at_the_ceiling', 'N1: the 6,000 ms ceiling', 'TT6 (BargeIn.swift closeWhenQuiet: voicedCloseCeilingMs; close.voicedCeiling; fallback "voiced-ceiling")', () => {
  const r = row('TT6');
  const waited = r.log.filter(l => l.kind === 'closeWaited');
  assert.equal(waited.length, 1, JSON.stringify(r.log.map(l => l.kind)));
  assert.ok(Math.abs((waited[0].ms ?? 0) - 6000) <= 300, `waited to the ceiling: ${waited[0].ms} ms`);
  assert.equal(count(r, 'close.voicedCeiling'), 1, 'counter close.voicedCeiling');
  assert.equal(r.log.find(l => l.kind === 'close')?.fallback, 'voiced-ceiling', 'the close event names the ceiling');
  assert.ok(count(r, 'close.deferredVoiced') >= 1);
});

check('tt2_a_quiet_input_closes_on_the_timer_and_says_so', 'N2: the quiet-microphone fallback', 'TT2 (BargeIn.swift: no buffer above 2 x floor → today\'s timer; close.quietInputFallback)', () => {
  const r = row('TT2');
  const f = finals(r);
  assert.ok(f.length >= 1);
  // the last partial before the stall is at 3,000 ms; partialTurnDelayMs 2,200 → the close at 5,200 ms, as today
  assert.ok(Math.abs(f[0].atMs - 5200) <= 100, `closes on the timer (about 5,200 ms), at ${f[0].atMs}`);
  assert.equal(f[0].provisional, true);
  assert.ok(count(r, 'close.quietInputFallback') >= 1, 'counter close.quietInputFallback');
  assert.equal(count(r, 'close.deferredVoiced'), 0, 'never deferred: nothing was voiced');
  const firstClose = r.log.find(l => l.kind === 'close');
  assert.equal(firstClose?.fallback, 'quiet-input', `the close event carries fallback "quiet-input": ${JSON.stringify(firstClose)}`);
});

check('tt3_his_words_over_her_acknowledgment_are_his_turn', 'N3: an acknowledgment is not a reply', 'TT3 (BargeIn.swift segmentStarted/isAck: no responseStarted, no playback window for "<replyId>-ack")', () => {
  const r = row('TT3-');
  assert.deepEqual(r.events.filter(e => e.type === 'partial' && e.held === true).map(e => [e.turnId, e.atMs]), [], 'no partial of his is held');
  assert.equal(count(r, 'partialsHeldDuringPlayback'), 0, 'counter partialsHeldDuringPlayback stays 0');
  const suppressed = r.events.filter(e => e.type === 'echoSuppressed' && e.reason === 'playback-turn-without-confirmed-interruption');
  assert.deepEqual(suppressed.map(e => [e.turnId, e.atMs]), [], 'his turn is not suppressed at its close');
  assert.equal(count(r, 'ackSegments'), 1, 'the ack segment is counted as an ack, not as a reply');
  assert.equal(count(r, 'segments'), 0, 'no reply segment: responseStarted stays false');
  const second = finals(r).filter(e => e.turnId !== 'apple-u1' && e.provisional !== true);
  assert.equal(second.length, 1, `his continuation reaches a final: ${JSON.stringify(finals(r).map(e => [e.turnId, e.atMs, e.provisional]))}`);
  assert.equal(second[0].text, 'and also tomorrow');
});

check('tt3b_her_acknowledgment_heard_back_is_still_dropped_as_echo', 'N3: the ack line heard back is echo', 'TT3b (the ack line stays the echo reference)', () => {
  const r = row('TT3b');
  assert.ok(r.events.some(e => e.type === 'echoSuppressed' && e.turnId !== 'apple-u1'), 'the words that are her ack line are dropped as echo');
  assert.deepEqual(finals(r).map(e => e.turnId), ['apple-u1'], 'no turn of his from them');
  assert.deepEqual(r.events.filter(e => e.type === 'partial' && e.turnId !== 'apple-u1').map(e => e.turnId), [], 'not shown as partials either');
});

check('tt4_words_after_her_reply_started_reopen_the_same_turn', 'N4: a result from inside the closed audio is that turn continued', 'TT4 (BargeIn.swift absorbLateResult: start < closed end - 50 ms → turnReopened afterResponse, revised final)', () => {
  const r = row('TT4');
  const reopened = r.events.filter(e => e.type === 'turnReopened');
  assert.ok(reopened.length >= 1 && reopened.every(e => e.turnId === 'apple-u1'), `turnReopened for the same turn id: ${JSON.stringify(reopened)}`);
  const after = reopened.some(e => e.afterResponse === true) || r.log.some(l => l.kind === 'late' && l.outcome === 'reopened' && l.afterResponse === true);
  assert.ok(after, 'the reopen says afterResponse true');
  const f = finals(r);
  assert.deepEqual([...new Set(f.map(e => e.turnId))], ['apple-u1'], `no final under a new turn id: ${JSON.stringify(f.map(e => [e.turnId, e.atMs]))}`);
  const last = f[f.length - 1];
  assert.ok((last.revision ?? 0) >= 1, `the last final is a revision (revision ${last.revision})`);
  assert.equal(last.text, WHOLE4, 'the whole sentence');
  assert.equal(count(r, 'answeredWordsDropped'), 0, 'no answered words carried and dropped');
  assert.deepEqual(r.events.filter(e => e.type === 'partial' && e.held === true).map(e => e.atMs), [], 'its partials are not held as playback speech');
});

check('tt5_a_provisional_close_settles_after_1400_ms_of_silence', 'N5: LocAI Voice settles a provisional close itself', 'TT5 (BargeIn.swift provisionalSettleMs 1,400 → settledBy silence; the window is only the ceiling)', () => {
  const r = row('TT5');
  const f = finals(r);
  const closed = f.find(e => e.provisional === true);
  assert.ok(closed, 'closed provisionally');
  const settled = f.find(e => e.provisional === false);
  assert.ok(settled, `settled: ${JSON.stringify(f.map(e => [e.atMs, e.provisional, e.settledBy]))}`);
  assert.equal(settled.settledBy, 'silence', `settled by silence, not by the window (${settled.settledBy})`);
  const after = settled.atMs - closed.atMs;
  assert.ok(Math.abs(after - 1400) <= 150, `about 1,400 ms after the close (not 4,000): ${after} ms`);
});

finishEvidenceSuite('v6.8.8.4 Gate A (native) — turn-taking in LocAI Voice\'s turn engine (scripted; not acoustic evidence)');
