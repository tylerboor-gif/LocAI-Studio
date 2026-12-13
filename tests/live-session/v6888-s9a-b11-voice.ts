// v6.8.8.8 session 9A, B11 (LocAI Voice's turn engine run in the barge-in simulation; Swift; NOT RUN without a toolchain, which
// fails the file, so it is in REQUIRES_SWIFT_TESTS and the sandbox Mac runs it).
// B11 (rows B11a and B11b in tests/support/voice-bargein/scenarios.swift, the shape of Ty's 12-13 log u4/u5/u11, neutral words): a turn
// judged hers is remembered; after her playback ended he spoke cleanly but the recognizer gave his turn a stale audio start inside
// that remembered window. With sustained live voice outside her playback (10 or more voiced buffers) the turn is his and whole; with
// no live voice the same results are still dropped her-audio-again (a late echo of hers).
// Run: LOCAI_SWIFTC=/path/to/swiftc node scripts/run-suites.mjs --suite live-session v6888-s9a-b11-voice --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

interface Ev { type: string; atMs: number; turnId?: string; text?: string; reason?: string; afterHerPlayback?: unknown }
interface Note { kind: string; turnId?: string; reason?: string; voicedBuffers?: number; voicedOutsideHer?: number }
interface Row { turnTakingScenario?: string; events: Ev[]; log: Note[]; counters: Record<string, number> }
const sim = runSim() as { ran: boolean; reason?: string; compiler?: string; turnTaking?: Array<Record<string, unknown>> };
const row = (id: string): Row => { const r = (sim.turnTaking ?? []).find(x => x.turnTakingScenario === id); assert.ok(r, `scenario row ${id} was printed`); return r as unknown as Row; };
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6888.s9a.b11.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason ?? 'the simulation did not run');
  else proves(meta(id, claim, sourceRef), fn);
}

check('b11a_live_speech_with_a_stale_audio_start_after_her_end_stays_his', 'a turn of hers is remembered; after her end he speaks about 30 voiced buffers and the audio start is stale inside her window: one final with all six words, no her-audio-again drop', 'B11a (BargeIn.swift fromHer: her-audio-again only when !liveSpeechAfterHer())', () => {
  const r = row('B11a-live-speech-with-a-stale-audio-start-after-her-end-stays-his');
  const finals = r.events.filter(e => e.type === 'final');
  assert.equal(finals.length, 1, `exactly one final: ${JSON.stringify(r.events)}`);
  assert.equal(finals[0].text, 'remind me to water the plants', 'his words whole');
  assert.equal(finals[0].afterHerPlayback, undefined, 'his turn was never marked as heard over her');
  const drops = r.log.filter(l => l.kind === 'suppressed');
  assert.deepEqual(drops.map(l => l.reason), ['playback-turn'], `only her own turn was dropped, remembered as hers: ${JSON.stringify(drops)}`);
  assert.ok(!r.events.some(e => e.reason === 'her-audio-again'), 'his turn was not dropped as her audio again');
  assert.equal(r.counters['herTurnsDropped.her-audio-again'] ?? 0, 0);
});

check('b11b_the_same_stale_audio_start_with_no_live_voice_is_still_her_audio_again', 'the same results with 0 voiced buffers (late echo of hers): dropped her-audio-again, no final, the note shows voicedOutsideHer 0', 'B11b (BargeIn.swift fromHer: no sustained live voice, so her-audio-again stands)', () => {
  const r = row('B11b-the-same-stale-audio-start-with-no-live-voice-is-still-hers');
  assert.equal(r.events.filter(e => e.type === 'final').length, 0, `no final: ${JSON.stringify(r.events)}`);
  const notes = r.log.filter(l => l.kind === 'suppressed' && l.reason === 'her-audio-again');
  assert.equal(notes.length, 1, JSON.stringify(r.log));
  assert.equal(notes[0].voicedBuffers, 0); assert.equal(notes[0].voicedOutsideHer, 0, 'the note carries the new voicedOutsideHer count');
  assert.equal(r.counters['herTurnsDropped.her-audio-again'], 1);
});

finishEvidenceSuite('v6.8.8.8 session 9A B11 (LocAI Voice, simulated): live speech after her end with a stale recognizer audio start stays his; the same start with no live voice is still her audio again');
