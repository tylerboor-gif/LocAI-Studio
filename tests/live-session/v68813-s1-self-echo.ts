// v6.8.8.13 session 1 (A4): her own voice in a long reply never stops her (LocAI Voice's turn engine run in the barge-in
// simulation; Swift; NOT RUN without a toolchain, which fails the file, so it is in REQUIRES_SWIFT_TESTS and the sandbox Mac
// runs it). Rows SE-a to SE-f in tests/support/voice-bargein/scenarios.swift: the words alone are refused when the microphone
// measured nothing in the turn or when they are what she has just said; his words and any voice past the energy gate interrupt
// as before. The parity check holds scripts/tai-native/interruption-words.mjs (the fixture twin) equal to the Swift rule.
// Scripted inputs, not acoustic evidence.
// Run: LOCAI_SWIFTC=/path/to/swiftc node scripts/run-suites.mjs --suite live-session v68813-s1-self-echo --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { RECENT_SPEECH_MS, peakMilli, recentlyHers, soundsLike } from '../../scripts/tai-native/interruption-words.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

interface Row { selfEchoScenario: string; policy: string; bargeIns: number; yields: number; finals: string[]; cutOff: boolean; firstBargeInAtMs: number; sentencesSpoken: number; sentences: number; counters: Record<string, number>; heard: Array<{ atMs: number; text: string; led: string; hersInLastThreeSeconds: boolean }>; correct: boolean }
interface Parity { recentSpeechMs: number; recentlyHers: Array<{ text: string; recent: string[]; hers: boolean }>; soundsLike: Array<{ heard: string; hers: string; alike: boolean }>; peakMilli: Array<{ peak: number; milli: number }> }
const sim = runSim() as { ran: boolean; reason?: string; compiler?: string; selfEcho?: Row[]; selfEchoParity?: Parity };
const rows = (prefix: string, count: number): Row[] => { const r = (sim.selfEcho ?? []).filter(x => x.selfEchoScenario.startsWith(prefix)); assert.equal(r.length, count, `rows ${prefix} were printed`); return r; };
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v68813.s1.self_echo.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason ?? 'the simulation did not run');
  else proves(meta(id, claim, sourceRef), fn);
}
/** Not cut off: no barge-in, no yield, every sentence spoken, nothing sent as his. */
function playedToItsEnd(r: Row, refused: 'silent-microphone' | 'her-recent-words') {
  const at = `${r.selfEchoScenario}: ${JSON.stringify(r)}`;
  assert.deepEqual([r.bargeIns, r.yields, r.cutOff, r.finals.length, r.sentencesSpoken], [0, 0, false, 0, r.sentences], at);
  assert.ok((r.counters[`recognitionLed.refused.${refused}`] ?? 0) > 0, at);
  assert.equal(r.counters['recognitionLed.command'] ?? 0, 0, at); assert.equal(r.counters['recognitionLed.speech'] ?? 0, 0, at);
}
/** His: cut off at the first result, one turn with his words. */
function interruptedAtOnce(r: Row) {
  const at = `${r.selfEchoScenario}: ${JSON.stringify(r)}`;
  assert.deepEqual([r.bargeIns, r.yields, r.cutOff], [1, 0, true], at);
  assert.equal(r.firstBargeInAtMs, r.heard[0].atMs, `at the first result: ${at}`);
  assert.deepEqual(r.finals, [r.heard[0].text], at);
}

check('a_silent_microphone_words_never_stop_her', 'every buffer 0 or 0.0004 RMS; command-shaped and five-word fragments the older rule would pass: her reply plays to its end', 'SE-a (BargeIn.swift ledRefusal: peakMilli 0)', () => {
  for (const r of rows('SE-a-', 2)) {
    playedToItsEnd(r, 'silent-microphone');
    assert.ok(r.heard.every(h => h.led), `the words alone would have carried it: ${JSON.stringify(r.heard)}`);
  }
});

check('b_her_own_words_quietly_never_stop_or_yield', 'her words, cut and misheard, across sentence boundaries at 6 thousandths, immediate and conversational: no barge-in, no yield', 'SE-b (BargeIn.swift recentlyHers)', () => {
  const both = rows('SE-b-', 2);
  assert.deepEqual(both.map(r => r.policy).sort(), ['conversational', 'immediate']);
  for (const r of both) {
    playedToItsEnd(r, 'her-recent-words');
    assert.ok(r.heard.every(h => h.led), `the words alone would have carried it: ${JSON.stringify(r.heard)}`);
    assert.ok(r.heard.some(h => h.led === 'command') && r.heard.some(h => h.led === 'speech'), 'both ways in are covered');
  }
});

check('c_his_quiet_words_still_stop_her', 'wait, stop, stop please, a question after wait, a correction, hold on, TIA, a four-word sentence, and wait with some of her small words: each at the first result', 'SE-c', () => {
  for (const r of rows('SE-c-', 9)) { interruptedAtOnce(r); assert.ok(r.sentencesSpoken < r.sentences, 'the rest of the reply is not spoken'); assert.equal(r.counters['recognitionLed.refused.her-recent-words'] ?? 0, 0, r.selfEchoScenario); }
});

check('d_a_voice_past_the_gate_and_a_live_stop_are_untouched', 'loud words that are mostly hers interrupt at once; "stop" stops her at a quiet and a loud level while her sentences carry it', 'SE-d (the energy path; isStopCommand)', () => {
  const all = rows('SE-d-', 3);
  for (const r of all) interruptedAtOnce(r);
  const loud = all.find(r => r.selfEchoScenario === 'SE-d-loud-words-partly-hers')!;
  assert.ok(loud.heard[0].hersInLastThreeSeconds, 'these words would be refused if the words alone had to carry them');
});

check('e_only_her_last_three_seconds_count', 'the words she said about ten seconds ago do not make his quiet sentence hers; the same words just after she said them are hers', 'SE-e (BargeIn.swift wordsSpoken, recentSpeechMs)', () => {
  const all = rows('SE-e-', 4);
  for (const r of all.filter(x => x.selfEchoScenario.endsWith('ten-seconds-ago'))) interruptedAtOnce(r);
  for (const r of all.filter(x => x.selfEchoScenario.endsWith('just-said'))) playedToItsEnd(r, 'her-recent-words');
});

check('f_a_turn_that_keeps_growing_stays_refused', 'one turn of her echo growing for over six seconds is compared from three seconds before its first words', 'SE-f (BargeIn.swift recentWords: turnFirstResultAt)', () => {
  const [r] = rows('SE-f-', 1);
  playedToItsEnd(r, 'her-recent-words');
  assert.ok(r.heard.at(-1)!.atMs - r.heard[0].atMs >= 6000, 'the turn grew for six seconds or more');
  assert.ok(r.heard.some(h => h.led && !h.hersInLastThreeSeconds), 'against the last three seconds alone, some of it would have stopped her');
});

check('g_quiet_stop_counts_only_her_last_three_seconds_and_her_misheard_fragment_is_refused', '"stop" about ten seconds after she said it stops her; within three seconds it does not; "no the kettle" while she says kettles is hers', 'SE-g (BargeIn.swift maybeBargeIn: the bare Stop; recentlyHers: a soft opening)', () => {
  const [late] = rows('SE-g-quiet-stop-said-ten-seconds-ago', 1); interruptedAtOnce(late);
  const [soon] = rows('SE-g-quiet-stop-just-said', 1);
  assert.deepEqual([soon.bargeIns, soon.cutOff, soon.finals.length, soon.sentencesSpoken], [0, false, 0, soon.sentences], JSON.stringify(soon));
  playedToItsEnd(rows('SE-g-no-the-kettle', 1)[0], 'her-recent-words');
});

check('g_commands_about_her_words_stop_her', '"stop" then "stop the kettle", "wait" then "wait a quiet room", quietly while she says those words: she stops at the first result', 'SE-g (BargeIn.swift: a strong opening she did not say; the whole phrase at once is refused by recognitionLed)', () => {
  for (const id of ['SE-g-stop-the-kettle', 'SE-g-wait-a-quiet-room']) {
    const [r] = rows(id, 1), at = `${id}: ${JSON.stringify(r)}`;
    assert.deepEqual([r.bargeIns, r.cutOff, r.finals], [1, true, [r.heard[1].text]], at);
    assert.equal(r.firstBargeInAtMs, r.heard[0].atMs, `before the longer result: ${at}`);
    assert.equal(r.heard[1].led, '', 'the whole phrase at once would not have been led');
  }
});

check('the_fixture_twin_is_the_swift_rule', 'recentlyHers, soundsLike, peakMilli and the window length give the same answers in interruption-words.mjs', 'the simulation\'s selfEchoParity line', () => {
  const p = sim.selfEchoParity!;
  assert.ok(p.recentlyHers.length >= 25 && p.soundsLike.length >= 15 && p.peakMilli.length >= 5);
  assert.equal(RECENT_SPEECH_MS, p.recentSpeechMs);
  assert.deepEqual(p.recentlyHers.map(x => ({ text: x.text, hers: recentlyHers(x.text, x.recent) })), p.recentlyHers.map(x => ({ text: x.text, hers: x.hers })));
  assert.deepEqual(p.soundsLike.map(x => ({ ...x, alike: soundsLike(x.heard, x.hers) })), p.soundsLike);
  assert.deepEqual(p.peakMilli.map(x => peakMilli(Math.fround(x.peak))), p.peakMilli.map(x => x.milli));
  for (const t of ['stop the kettle', 'TIA quiet room']) assert.equal(p.recentlyHers.filter(x => x.text === t).at(-1)!.hers, false, `a strong opening she did not say: ${t}`);
  for (const t of ['no the kettle', 'wait widt from the microphon', 'wait a quiet room', 'hold on a quiet room']) assert.equal(p.recentlyHers.filter(x => x.text === t).at(-1)!.hers, true, t);
  assert.equal(p.recentlyHers.filter(x => x.text === 'wait the microphone').at(-1)!.hers, false, 'fewer than three words after a strong opening');
  assert.ok(p.recentlyHers.some(x => x.hers) && p.recentlyHers.some(x => !x.hers), 'both answers occur');
});

finishEvidenceSuite('v6.8.8.13 session 1 A4 (LocAI Voice, simulated): a silent microphone or her own recent words never stop her; his words and a voice past the gate still do; the fixture twin answers as Swift does');
