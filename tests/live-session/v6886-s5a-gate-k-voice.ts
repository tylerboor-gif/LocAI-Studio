// v6.8.8.6 session 5A Gate K3 (native) — "his words after her reply ended" asked once, in LocAI Voice (VoiceTurnEngine.closeTurn,
// BargeIn.swift). Ty's tai-mxc402og-ylqwq6 apple-u8: a turn began with an 8-character result while her reply r7 played, r7's last
// segment ended, about 2.2 s later he spoke about 5.2 s at 10 to 50 milli, the results grew to 79 characters, and at the close the
// whole turn was dropped as "playback-turn". Now the part heard while she played is dropped and his words after it are his turn,
// when live voice at his level lasted the energy hold time (200 ms) after her playback ended, the turn was not yielded to, and the
// words after the playback part are not hers again. Fixtures are the timings of that log; the words are neutral stand-ins (house
// rule 1: none of his words, none of her recorded words). Driven by the scripted simulator (tests/support/voice-bargein/scenarios.swift,
// group K3); the audio clock is the wall clock + 60 ms. Scripted inputs: not acoustic evidence, not owner-Mac acceptance. Needs a Swift
// toolchain (LOCAI_SWIFTC or swiftc on PATH); without one the cases report NOT RUN (a failure, never a pass).
//
// Run: LOCAI_SWIFTC=/opt/swift/usr/bin/swiftc node scripts/run-suites.mjs --suite live-session tests/live-session/v6886-s5a-gate-k-voice.ts
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Ev = { type: string; atMs: number; turnId?: string; held?: boolean; reason?: string; text?: string; chars?: number; provisional?: boolean; afterHerPlayback?: { droppedWords: number; voicedAfterMs: number } };
type Log = { kind: string; at: number; turnId?: string; reason?: string; chars?: number; voicedAfterMs?: number };
type Row = { turnTakingScenario: string; events: Ev[]; log: Log[]; counters: Record<string, number> };

const sim = runSim();
const row = (id: string): Row => { const r = ((sim.turnTaking as Row[] | undefined) ?? []).find(x => x.turnTakingScenario === id); if (!r) throw new Error(`scenario ${id} produced no row`); return r; };
const finals = (r: Row) => r.events.filter(e => e.type === 'final');
const suppressedEvents = (r: Row) => r.events.filter(e => e.type === 'echoSuppressed');
const notes = (r: Row) => r.log.filter(l => l.kind === 'suppressed');
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6886.s5a.k3.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason);
  else proves(meta(id, claim, sourceRef), fn);
}
/** The turn was dropped whole, as it was before K3: echoSuppressed with the playback-turn rule, a 'suppressed' note with it, no final, the suppressed counter and not the kept one. */
function assertDroppedWhole(r: Row, why: string) {
  assert.deepEqual(finals(r), [], `${why}: no final reached the page`);
  const sup = suppressedEvents(r); assert.equal(sup.length, 1, `${why}: one echoSuppressed: ${JSON.stringify(r.events)}`);
  assert.equal(sup[0].reason, 'playback-turn-without-confirmed-interruption', `${why}: the rule is the one it was`);
  assert.equal(notes(r).length, 1); assert.equal(notes(r)[0].reason, 'playback-turn', `${why}: the note names the same rule`);
  assert.equal(r.counters['playbackTurnsSuppressed'], 1, `${why}: counted as suppressed`);
  assert.equal(r.counters['playbackTurnsKeptAfterHerEnd'] ?? 0, 0, `${why}: not counted as kept`);
}

check('k3a_his_words_after_her_end_are_his_turn_without_the_playback_words', 'her reply r7 (s1 2000-8000, s2 8020-14238); "so which" at 8000 and re-reported to 15000; his voice 16451-21652 at 0.03; the turn grows to 79 characters; a final at 21800', 'K3a (BargeIn.swift hisPartAfterPlayback: voiced after her end >= energyHoldMs → the playback part dropped, a final of his later words)', () => {
  const r = row('K3a-his-words-after-her-end');
  const f = finals(r); assert.equal(f.length, 1, `exactly one final for the turn: ${JSON.stringify(r.events)}`);
  assert.equal(f[0].text, 'I plan to repaint the garden shed before the autumn rain comes back in', 'the final is his words only');
  assert.ok(!/^so which/i.test(f[0].text ?? ''), 'it does not start with the playback words');
  assert.equal(f[0].text!.length + 'so which '.length, 79, 'the turn had reached 79 characters');
  assert.equal(f[0].turnId, 'apple-u1'); assert.equal(f[0].provisional, false);
  assert.equal(f[0].afterHerPlayback?.droppedWords, 2, 'the two playback words were dropped');
  assert.ok((f[0].afterHerPlayback?.voicedAfterMs ?? 0) >= 5000 && (f[0].afterHerPlayback?.voicedAfterMs ?? 0) <= 5300, `the final carries the voice measured after her end (${f[0].afterHerPlayback?.voicedAfterMs} ms, his burst was 5.2 s)`);
  assert.deepEqual(suppressedEvents(r), [], 'no echoSuppressed for the turn');
  const n = notes(r); assert.equal(n.length, 1, JSON.stringify(n)); assert.equal(n[0].reason, 'playback-part', 'the log says the playback part was dropped');
  assert.equal(n[0].chars, 'so which'.length + 1, 'its length is the dropped playback part, the words and the space before his');
  assert.equal(n[0].voicedAfterMs, f[0].afterHerPlayback?.voicedAfterMs, 'the note and the final carry the same measurement');
  assert.equal(r.counters['playbackTurnsKeptAfterHerEnd'], 1); assert.equal(r.counters['playbackTurnsSuppressed'] ?? 0, 0, 'not counted as suppressed');
  // Her playback words were never shown as his: every partial of the turn stayed held, and none shows a non-held "so which".
  const partials = r.events.filter(e => e.type === 'partial'); assert.ok(partials.length >= 10, 'the turn had its partials');
  assert.deepEqual(partials.filter(e => e.held !== true), [], 'every partial stayed held back from the conversation');
  assert.ok(f[0].atMs >= 21_800, `the turn closed after its final (${f[0].atMs})`);
});

check('k3b_no_voice_after_her_end_the_turn_is_dropped_as_before', 'the same results with no voiced buffers at all after her end (ambient only): the log\'s u12-u15 shape', 'K3b (turnVoicedAfterPlaybackMs 0 → hisPartAfterPlayback nil → playbackTurnsSuppressed)', () => {
  const r = row('K3b-no-voice-after-her-end-dropped-as-before');
  assertDroppedWhole(r, 'K3b'); assert.equal(notes(r)[0].voicedAfterMs, 0, 'the note records that no voice was measured after her end');
  assert.equal(suppressedEvents(r)[0].chars, 79, 'the whole turn was dropped, all 79 characters');
  const only = row('K3b2-only-the-playback-words-again-no-voice');
  assertDroppedWhole(only, 'K3b2'); assert.equal(suppressedEvents(only)[0].chars, 8);
});

check('k3c_voice_after_her_end_but_her_own_last_words_again_is_dropped_as_before', 'voice 16451-21652 after her end, but the words after the two playback words are the end of her sentence again', 'K3c (hisPartAfterPlayback: looksLikeEcho(rest, spoken: turnPlaybackText) → nil)', () => {
  const r = row('K3c-her-last-words-again-with-voice-dropped-as-before');
  assertDroppedWhole(r, 'K3c');
  assert.ok((notes(r)[0].voicedAfterMs ?? 0) >= 5000, `the voice was measured (${notes(r)[0].voicedAfterMs} ms): it is the words that are hers, not the missing voice`);
});

check('k3d_a_short_voiced_blip_under_the_hold_is_dropped_as_before', 'two voiced buffers (171 ms) after her end, under the 200 ms hold, and his-sounding words after', 'K3d (turnVoicedAfterPlaybackMs < energyHoldMs → dropped)', () => {
  const r = row('K3d-short-voiced-blip-after-her-end-dropped-as-before');
  assertDroppedWhole(r, 'K3d');
  const ms = notes(r)[0].voicedAfterMs ?? -1; assert.ok(ms > 0 && ms < 200, `the blip was measured and was under 200 ms (${ms} ms)`);
});

check('k3e_input_at_the_rooms_own_level_after_her_end_is_not_his_voice', 'input at 0.0015 for 5.2 s after her end: below the level live voice must pass', 'K3e (hisLevelAfterPlayback: max(2 × floor, absolute minimum, half his own level))', () => {
  const r = row('K3e-voice-at-the-room-floor-after-her-end-dropped-as-before');
  assertDroppedWhole(r, 'K3e'); assert.equal(notes(r)[0].voicedAfterMs, 0, 'no buffer counted as his');
});

check('k3f_a_confirmed_barge_in_over_her_is_still_his_whole_turn', 'he talks over her sentence at 0.08: bargeIn, then his final with no afterHerPlayback', 'K3f (turnBargeConfirmed skips the playback drop and the new part)', () => {
  const r = row('K3f-a-confirmed-barge-in-is-still-his');
  const f = finals(r); assert.equal(f.length, 1); assert.equal(f[0].text, 'how about reverb', 'the whole turn, nothing dropped');
  assert.equal(f[0].afterHerPlayback, undefined, 'no afterHerPlayback: nothing was dropped as hers');
  assert.equal(r.events.filter(e => e.type === 'bargeIn').length, 1); assert.deepEqual(suppressedEvents(r), []);
  assert.equal(r.counters['playbackTurnsKeptAfterHerEnd'] ?? 0, 0); assert.equal(r.counters['playbackTurnsSuppressed'] ?? 0, 0);
});

finishEvidenceSuite('v6.8.8.6 session 5A Gate K3 (native): his words after her reply ended are his turn; no voice, a short blip, room-level input, her own words again and a confirmed barge-in are as before');
