// v6.8.8.4 Gate A6 (native) — "did this audio come from her?" asked once, in LocAI Voice (VoiceTurnEngine.fromHer, BargeIn.swift), on the
// recognizer's own audio clock. Fixtures are the NUMBERS of Ty's two Checkpoint 2 voice logs (tai-mx3nawbc-9nm2ox at his own gain,
// tai-mx3mcjlr-trnvwa raised): wall times, audio ranges, her segment windows, the times his voiced buffers fell; the words are neutral
// stand-ins of the same shape (house rule 1). Driven by the scripted simulator (tests/support/voice-bargein/scenarios.swift, group A6);
// the audio clock is the wall clock + 60 ms. The leak cases (a, b, c, d) fail on the A5 engine (2c9cc1e9^ BargeIn.swift: a `final`, his
// turn, with her words); the keeps (e) pass on both. Scripted inputs: not acoustic evidence, not owner-Mac acceptance. Needs a Swift
// toolchain (LOCAI_SWIFTC or swiftc on PATH); without one the cases report NOT RUN (a failure, never a pass).
//
// Run: LOCAI_SWIFTC=/opt/swift/usr/bin/swiftc node scripts/run-suites.mjs tests/live-session/v6884-a6-native.ts
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

type Ev = { type: string; atMs: number; turnId?: string; provisional?: boolean; revision?: number; held?: boolean; from?: string; reason?: string; text?: string };
type Log = { kind: string; at: number; turnId?: string; reason?: string; fallback?: string; chars?: number; voicedBuffers?: number; asrLevelMilli?: number; asrPeakMilli?: number };
type Row = { turnTakingScenario: string; events: Ev[]; log: Log[]; counters: Record<string, number>; ends?: Array<{ heard: string; spoken: string; result: boolean }> };

const sim = runSim();
const rows = (id: string): Row[] => ((sim.turnTaking as Row[] | undefined) ?? []).filter(x => x.turnTakingScenario.startsWith(id));
const row = (id: string): Row => { const r = rows(id)[0]; if (!r) throw new Error(`scenario ${id} produced no row`); return r; };
const finals = (r: Row) => r.events.filter(e => e.type === 'final');
const dropped = (r: Row) => r.log.filter(l => l.kind === 'suppressed' && /^her-/.test(l.reason ?? ''));
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6884.a6.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason);
  else proves(meta(id, claim, sourceRef), fn);
}
/** The turn was held as hers and dropped with `rule`: partials `held` + `from`, never speechStarted, an echoSuppressed with the rule, a suppressed note, no final. */
function assertDroppedAsHers(r: Row, turnId: string, rules: string[]) {
  const mine = r.events.filter(e => e.turnId === turnId);
  assert.ok(mine.length > 0, `turn ${turnId} had events`);
  assert.deepEqual(mine.filter(e => e.type === 'final'), [], `no final for ${turnId}`);
  assert.deepEqual(mine.filter(e => e.type === 'speechStarted'), [], `no speechStarted for ${turnId}`);
  const partials = mine.filter(e => e.type === 'partial');
  assert.ok(partials.length > 0 && partials.every(e => e.held === true && rules.includes(e.from ?? '')), `its partials are held with a from: ${JSON.stringify(partials)}`);
  const sup = mine.filter(e => e.type === 'echoSuppressed');
  assert.equal(sup.length, 1, JSON.stringify(mine)); assert.ok(rules.includes(sup[0].reason ?? ''), `echoSuppressed reason ${sup[0].reason}`);
  const note = r.log.filter(l => l.kind === 'suppressed' && l.turnId === turnId);
  assert.equal(note.length, 1, JSON.stringify(note)); assert.equal(note[0].reason, sup[0].reason, 'the note and the event name the same rule');
}

check('a_u9_her_last_words_recognised_after_her_end_are_dropped_her_sound', 'item 2: her final sentence ended at wall 109519; partials at 111424 (audio [91680,111494]) and a final at 111457 ([108120,109320]); no voiced input', 'A6a (BargeIn.swift fromHer: audio overlaps her sound, turnVoicedBuffers 0 → her-sound; closeTurn drops it)', () => {
  const r = row('A6a');
  assertDroppedAsHers(r, 'apple-u2', ['her-sound']);
  assert.equal(finals(r).filter(e => e.turnId === 'apple-u2').length, 0, 'before: a final (his turn) at the quiet-input close');
  assert.equal(finals(r).length, 1, 'only the genuine u8 sentence before her reply reached the page');
  const n = dropped(r)[0];
  assert.equal(n.voicedBuffers, 0, 'the note counts the voiced buffers (none)');
  assert.equal(typeof n.asrLevelMilli, 'number'); assert.equal(typeof n.asrPeakMilli, 'number');
  assert.equal(r.counters['herTurnsDropped.her-sound'], 1);
  assert.equal(r.counters['partialsHeldAsHers'], 3);
});

check('b_u11_words_after_her_end_over_audio_already_dropped_and_the_late_final_are_her_audio_again', 'item 1: u10 suppressed in playback (122928, audio [109320,122996]); u11 after her end (126733, [109320,126799]) with no voice; a late final at 130682 ([120540,130080]) after one voiced buffer', 'A6b (rememberHerAudio on the playback-turn drop; a result beginning inside it is her-audio-again, voiced or not)', () => {
  const r = row('A6b');
  assert.equal(r.log.filter(l => l.kind === 'suppressed' && l.reason === 'playback-turn').length, 1, 'u10 is suppressed as a playback turn, as today');
  assert.equal(finals(r).length, 0, `no turn reached the page: ${JSON.stringify(finals(r))}`);
  assertDroppedAsHers(r, 'apple-u2', ['her-audio-again']);
  assertDroppedAsHers(r, 'apple-u3', ['her-audio-again']);
  const late = dropped(r).find(l => l.turnId === 'apple-u3')!;
  assert.equal(late.voicedBuffers, 1, 'the late final saw one voiced buffer and was still her audio again');
  assert.equal(r.counters['herTurnsDropped.her-audio-again'], 2);
});

for (const gain of ['his-gain', 'raised-gain']) {
  check(`c_trnvwa_u9_her_sentence_is_dropped_then_his_speech_is_a_clean_turn_${gain.replace('-', '_')}`, `item 1/2 (${gain}): her sentence (ended wall 99023) recognised late with no voice, dropped at the close; then voiced buffers from 108503 and results audio [99060..109920] with words that are not hers`, 'A6c (her-sound/her-audio-again drop; his turn gets a final with none of her words)', () => {
    const r = row(`A6c-her-sentence-then-his-own-speech-${gain}`);
    assertDroppedAsHers(r, 'apple-u2', ['her-sound', 'her-audio-again']);
    assert.equal(dropped(r)[0].voicedBuffers, 0);
    const f = finals(r);
    assert.equal(f.length, 1, `exactly one turn of his: ${JSON.stringify(f)}`);
    assert.equal(f[0].text, 'I want to bake bread this weekend', `his words, clean (before: her words in front): ${JSON.stringify(f)}`);
    assert.ok(!/greenhouse|tomatoes/.test(f[0].text ?? ''), 'none of her words');
    assert.equal(r.log.filter(l => l.kind === 'suppressed' && /^her-/.test(l.reason ?? '')).length, 1, 'only her turn was dropped');
    const close = r.log.find(l => l.kind === 'close')!;
    assert.equal(typeof close.asrLevelMilli, 'number', 'the close note carries the per-turn recognizer level');
    assert.ok((close.asrPeakMilli ?? 0) >= (gain === 'his-gain' ? 6 : 17), `peak ${close.asrPeakMilli}`);
  });
}

check('d1_trnvwa_u18_short_echo_after_her_end_is_dropped', 'item 1 (d): u18 15-16 characters, audio [150360,172899], after her last sentence ended at 170155; no voice', 'A6d1 (her-audio-again over the u17 playback drop, or her-sound)', () => {
  const r = row('A6d1');
  assert.equal(finals(r).length, 0, JSON.stringify(finals(r)));
  assertDroppedAsHers(r, 'apple-u3', ['her-sound', 'her-audio-again']);
});
check('d2_trnvwa_u19_three_characters_after_her_end_is_dropped', 'item 4 (d): u19 3 characters, audio [170040,184392], after her sentence ended at 182471; no voice', 'A6d2 (her-sound)', () => {
  const r = row('A6d2');
  assert.equal(finals(r).length, 0, JSON.stringify(finals(r)));
  assertDroppedAsHers(r, 'apple-u1', ['her-sound']);
});

for (const gain of ['his-gain', 'raised-gain']) {
  check(`e1_9nm2ox_u12_shape_his_voiced_turn_whose_range_reaches_into_her_old_sound_is_his_${gain.replace('-', '_')}`, `keep (${gain}): her r8 sound 130755..146475, his voiced buffers 162097..170305, results audio [132000,169096] not her words`, 'A6e1 (fromHer: voiced buffers, words are not the end of hers → nil)', () => {
    const r = row(`A6e1-u12-shape-his-voiced-turn-over-her-old-audio-${gain}`);
    const f = finals(r);
    assert.equal(f.length, 1, JSON.stringify(f)); assert.equal(f[0].text, 'can you show me the cheaper ones first');
    assert.deepEqual(dropped(r), [], 'nothing dropped as hers');
    assert.deepEqual(r.events.filter(e => e.held === true), [], 'nothing held');
  });
  check(`g_the_voice_log_carries_the_recognizer_input_level_per_turn_${gain.replace('-', '_')}`, `item 6 (${gain}): the close note and the suppressed note carry asrLevelMilli and asrPeakMilli (numbers only), the baseline for a recogniser trial`, 'A6e1 close note, A6a suppressed note (BargeIn.swift asrLevelFields)', () => {
    const close = row(`A6e1-u12-shape-his-voiced-turn-over-her-old-audio-${gain}`).log.find(l => l.kind === 'close')!;
    assert.equal(close.asrPeakMilli, gain === 'his-gain' ? 6 : 17, 'the peak level of the audio handed to the recognizer in the turn');
    assert.ok((close.asrLevelMilli ?? -1) >= 0 && (close.asrLevelMilli ?? 99) <= (close.asrPeakMilli ?? 0), 'mean no higher than the peak');
    const sup = row('A6a').log.find(l => l.kind === 'suppressed' && l.reason === 'her-sound')!;
    assert.equal(typeof sup.asrLevelMilli, 'number'); assert.equal(typeof sup.asrPeakMilli, 'number');
    assert.equal(Object.keys(close).filter(k => typeof (close as Record<string, unknown>)[k] === 'string' && /text|words/i.test(k)).length, 0, 'no words in the note');
  });
  check(`e2_a_short_genuine_answer_just_after_she_stops_is_his_${gain.replace('-', '_')}`, `keep (${gain}): his answer begins inside her tail with voiced buffers; its words are not the end of hers`, 'A6e2 (voiced buffers and endsHerSpeech false → his)', () => {
    const r = row(`A6e2-short-answer-just-after-she-stops-${gain}`);
    const f = finals(r);
    assert.equal(f.length, 1, JSON.stringify(f)); assert.equal(f[0].text, 'the list please');
    assert.deepEqual(dropped(r), []);
  });
}
check('e3_a_confirmed_barge_in_turn_is_his', 'keep: talking over her with a level above the gate and recognised words is a bargeIn, then his final', 'A6e3 (fromHer: turnBargeConfirmed → nil)', () => {
  const r = row('A6e3');
  assert.equal(r.events.filter(e => e.type === 'bargeIn').length, 1);
  const f = finals(r);
  assert.equal(f.length, 1, JSON.stringify(r.events)); assert.equal(f[0].text, 'how about reverb');
  assert.deepEqual(dropped(r), []);
});
check('e4_a_reopened_turn_of_his_stays_his', 'keep: a closed turn answered, her reply sounding, a later result from the same audio start with the whole sentence revises the same turn', 'A6e4 (fromHer: turnRevision > 0 → nil)', () => {
  const r = row('A6e4');
  const f = finals(r);
  assert.equal(f.length, 2); assert.equal(new Set(f.map(e => e.turnId)).size, 1, 'one turn id');
  assert.equal(f[1].revision, 1); assert.match(f[1].text ?? '', /still makes sense for next spring\.$/);
  assert.deepEqual(dropped(r), []);
});

check('f_ends_her_speech_is_whole_words_in_her_order_and_her_ending', 'the pure rule: every heard word among her last words in order, his last word one of her last two', 'A6f (VoiceTurnEngine.endsHerSpeech)', () => {
  const t = row('A6f').ends!;
  const at = (heard: string, spoken: string) => t.find(c => c.heard === heard && c.spoken === spoken)!.result;
  const BRAND = 'Do you have a favorite brand in mind', CLOUD = 'Do you want the cloud one or something else';
  assert.equal(at('favorite mind', BRAND), true, 'the recognizer tore it: "favorite mind" is the end of "...a favorite brand in mind"');
  assert.equal(at('favorite brand in mind', BRAND), true);
  assert.equal(at('the on-device model', 'Which would you like, the first one or something else'), false, 'a sentence of his that is not the end of hers');
  assert.equal(at('the on-device model', CLOUD), false);
  assert.equal(at('something else', CLOUD), true);
  assert.equal(at('banana', BRAND), false, 'a word not hers');
  assert.equal(at('mind favorite', BRAND), false, 'her order');
  assert.equal(at('', BRAND), false); assert.equal(at('brand in mind', ''), false);
});

finishEvidenceSuite('v6.8.8.4 Gate A6 (native) — one rule for her audio in LocAI Voice\'s turn engine (scripted; not acoustic evidence)');
