// v6.8.8.13 session 1 (A5, D56): one pair of ears. The D56 rows of the voice-input simulation (Voice/InputChoice.swift RemoteEars,
// configurationChangeAction and remoteReturnAction, unchanged, with tests/support/voice-input/scenarios.swift), and the same scripted
// steps replayed over the JS twin (scripts/tai-native/remote-ears.mjs), which the stand-in LocAI Voice and a sender of sound read.
// NOT RUN without a Swift toolchain, which fails the file, so it is in REQUIRES_SWIFT_TESTS. The stand-in through the launcher's
// supervisor and the rules Swift cannot run here: scripts/tai-native/native-operations.test.mjs. Scripted clock, no audio.
// Run: LOCAI_SWIFTC=/path/to/swiftc node scripts/run-suites.mjs --suite live-session v68813-s1-one-pair-of-ears --no-cache
import '../support/setup';
import { strict as assert } from 'node:assert';
import { runVoiceInputSim } from '../../scripts/tai-native/voice-input-sim.mjs';
import * as twin from '../../scripts/tai-native/remote-ears.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

interface Step { op: string; now?: number; reason?: string; was?: string; rate?: number; channels?: number; seq?: number; bytes?: number; running?: boolean; ms?: number; opened?: boolean }
interface Row { scenario: string; correct: boolean; steps?: Step[]; answers?: unknown[]; constants?: Record<string, number>; problems?: Record<string, string> }
const sim = runVoiceInputSim() as { ran: boolean; reason?: string; compiler?: string; rows?: Row[] };
function check(id: string, claim: string, sourceRef: string, fn: () => void) {
  const meta = { claim: undefined as never, id: `v68813.s1.one_pair_of_ears.${id}`, evidence: 'artifact' as const, sourceRef: `voice-input-sim (${sim.ran ? sim.compiler : 'not run'}): ${sourceRef} — ${claim}` };
  if (!sim.ran) notRun(meta, sim.reason ?? 'the simulation did not run');
  else proves(meta, fn);
}
const rows = () => (sim.rows ?? []).filter(r => r.scenario.startsWith('D56-'));

check('the_swift_rules', 'held, resting, released, the 12 s watch, the pieces of sound and the three answers after a release', 'the D56 rows', () => {
  assert.ok(rows().length >= 20, `D56 rows printed: ${rows().length}`);
  assert.deepEqual(rows().filter(r => !r.correct).map(r => r.scenario), []);
});

check('the_twin_answers_as_swift_does', 'the same steps give the same answers, constants and words in remote-ears.mjs', 'the D56-parity row', () => {
  const p = rows().find(r => r.scenario === 'D56-parity')!;
  const ears = twin.createRemoteEars();
  const answer = (s: Step): unknown => {
    const now = s.now ?? 0;
    switch (s.op) {
      case 'hold': ears.hold(s.reason!, s.was!, now); return ears.facts(now);
      case 'macIs': ears.macIs(s.was!); return ears.macWas;
      case 'recognizerStopped': ears.recognizerStopped(); return ears.streaming;
      case 'msUntilRelease': return ears.msUntilRelease(now);
      case 'facts': return ears.facts(now);
      case 'release': return ears.release(s.running!);
      case 'returnAction': return twin.remoteReturnAction(s.ms!, s.opened!);
      case 'startAudio': return ears.startAudio(s.rate!, s.channels!, now);
      case 'chunk': return ears.chunk(s.seq!, s.bytes!, now);
      case 'endAudio': return ears.endAudio(now);
      default: throw new Error(`unknown step ${s.op}`);
    }
  };
  assert.ok(p.steps!.length >= 40, `steps: ${p.steps!.length}`);
  p.steps!.forEach((s, i) => assert.deepEqual(answer(s), p.answers![i], `step ${i} ${JSON.stringify(s)}`));
  assert.deepEqual(Object.fromEntries(Object.keys(p.constants!).map(k => [k, (twin as Record<string, unknown>)[k]])), p.constants);
  assert.equal(Object.keys(p.constants!).length, 7);
  assert.deepEqual({ ...twin.REMOTE_PROBLEMS }, p.problems);
});

finishEvidenceSuite('v6.8.8.13 s1 A5 one pair of ears — Linux simulation of the Swift rules and parity with the JS twin; Core Audio is owner-Mac smoke');
