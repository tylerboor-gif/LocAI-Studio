// v6.8.8.8 session 8, Gate V (Track 2), LocAI Voice's turn engine run in the barge-in simulation (Swift; NOT RUN without a
// toolchain, which fails the file, so it is in REQUIRES_SWIFT_TESTS and the sandbox Mac runs it).
// V6 cause 1 (row V6a in tests/support/voice-bargein/scenarios.swift, the shape of Ty's 12-12 apple-u17 with neutral words): a
// turn opened on her reply heard back, her reply ended, and 6 s later his clean words: one final with all his words in a turn of
// its own (before: his first word was dropped as the part heard over her). V6 cause 3: the close says whether the turn's start
// could be her sound (startInHerSound: false for V6a, true for K3g and K3h, which began over her playback); cause 2: the close
// note names why her check called the turn his (herCheck).
// Run: LOCAI_SWIFTC=/path/to/swiftc node scripts/run-suites.mjs --suite live-session v6888-s8-gate-v-voice --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

interface Ev { type: string; atMs: number; turnId?: string; text?: string; reason?: string; held?: boolean; afterHerPlayback?: { droppedWords?: number } }
interface Note { kind: string; turnId?: string; reason?: string; chars?: number; herCheck?: string; startInHerSound?: boolean; at?: number }
interface Row { turnTakingScenario?: string; events: Ev[]; log: Note[]; counters: Record<string, number> }
const sim = runSim() as { ran: boolean; reason?: string; compiler?: string; turnTaking?: Array<Record<string, unknown>> };
const row = (id: string): Row => { const r = (sim.turnTaking ?? []).find(x => x.turnTakingScenario === id); assert.ok(r, `scenario row ${id} was printed`); return r as unknown as Row; };
const meta = (id: string, claim: string, sourceRef: string) => ({ claim: undefined as never, id: `v6888.s8.v6.native.${id}`, evidence: 'artifact' as const, sourceRef: `bargein-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` });
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  if (!sim.ran) notRun(meta(id, claim, sourceRef), sim.reason ?? 'the simulation did not run');
  else proves(meta(id, claim, sourceRef), fn);
}

check('v6a_an_echo_only_turn_ends_when_his_words_begin_after_her_sound_and_his_words_are_whole', 'her word heard back while r9 plays, r9 ends at 8000, he speaks from 14000: one final with all six words, the echo-only turn ended as stale, no playback-part note', 'V6a (BargeIn.swift result: echoTurnStale → newTurn; closeTurn)', () => {
  const r = row('V6a-an-echo-only-turn-ends-and-his-words-later-are-whole');
  const finals = r.events.filter(e => e.type === 'final');
  assert.equal(finals.length, 1, `exactly one final: ${JSON.stringify(r.events)}`);
  assert.equal(finals[0].text, 'remind me to water the plants', 'his first word is kept');
  assert.equal(finals[0].afterHerPlayback, undefined, 'his turn was never marked as heard over her');
  const notes = r.log.filter(l => l.kind === 'suppressed');
  assert.deepEqual(notes.map(n => n.reason), ['echo', 'stale-echo-turn'], `her word heard back, then the stale turn ended: ${JSON.stringify(notes)}`);
  assert.notEqual(notes[1].turnId, finals[0].turnId, 'his words are a turn of their own');
  assert.equal(r.counters['staleEchoTurnsEnded'], 1);
  assert.ok(!r.log.some(l => l.reason === 'playback-part'), 'nothing of his dropped as hers');
  const close = r.log.filter(l => l.kind === 'close');
  assert.equal(close.length, 1); assert.equal(close[0].herCheck, 'after-her-sound', 'cause 2\'s diagnostic: it began after her sound'); assert.equal(close[0].startInHerSound, false, 'cause 3: its start could not be her sound');
  assert.ok(!r.events.some(e => e.type === 'partial' && e.held === true), 'none of his words were held as speech over her');
});

check('v6c_a_turn_that_began_over_her_playback_says_its_start_could_be_her_sound', 'K3g and K3h (a turn that began over her last half second): the close note says startInHerSound true and herCheck heard-over-her; their finals unchanged', 'K3g, K3h (BargeIn.swift startInHerSound, herCheck)', () => {
  for (const id of ['K3g-his-how-over-her-last-half-second-stays-his', 'K3h-her-own-last-words-over-her-playback-are-dropped']) {
    const close = row(id).log.filter(l => l.kind === 'close');
    assert.equal(close.length, 1, id); assert.equal(close[0].startInHerSound, true, id); assert.equal(close[0].herCheck, 'heard-over-her', id);
    assert.equal(row(id).counters['staleEchoTurnsEnded'] ?? 0, 0, `${id}: never ended as stale (its later results' audio begins inside her sound, or it heard his words)`);
  }
  assert.equal(row('K3g-his-how-over-her-last-half-second-stays-his').events.filter(e => e.type === 'final')[0]?.text, 'how many legs does a spider have');
  assert.equal(row('K3h-her-own-last-words-over-her-playback-are-dropped').events.filter(e => e.type === 'final')[0]?.text, 'which one costs less');
});

finishEvidenceSuite('v6.8.8.8 session 8 Gate V (LocAI Voice, simulated): an echo-only turn ends when his words begin after her sound (V6 cause 1); the close says whether its start could be her sound and why her check called it his (V6 causes 3 and 2)');
