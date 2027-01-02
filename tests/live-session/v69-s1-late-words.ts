// v6.9 session 1, Gate A (A1): the recognizer's words may come 3.5 s after his sound (2,731 ms on Ty's Mac), and he still counts
// as speaking for only 1.5 s after his last words. Real here: the R2-POLICY block of Voice/VoiceModule.swift and of
// tai-speech/TaiSpeechHelper.swift, compiled and run with tests/support/apple-interruption-policy.swift, and the scripted barge-in
// simulation (bargein-sim.mjs, scenarios L1 to L3). Scripted inputs only: not acoustic evidence. NOT RUN without swiftc. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { findSwiftc, swiftcMissingReason, runSim } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, provesAsync, notRun, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never };
const VOICE = 'scripts/tai-native/Voice/VoiceModule.swift', HELPER = 'scripts/tai-speech/TaiSpeechHelper.swift';
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const block = (p: string) => /\/\/ R2-POLICY-BEGIN[\s\S]*?\/\/ R2-POLICY-END/.exec(read(p))?.[0] ?? '';

proves({ ...C, id: 'v69.s1.a1.the_policy_block_is_one_in_both_files_with_the_two_windows', evidence: 'artifact', sourceRef: `R2-POLICY block of ${VOICE} and ${HELPER}` }, () => {
  assert.ok(block(VOICE).length > 0);
  assert.equal(block(VOICE), block(HELPER));
  assert.match(block(VOICE), /let interruptionRecognitionWindowMs: Double = 3500\n/);
  assert.match(block(VOICE), /let recentRecognitionMs: Double = 1500\n/);
});

const policyRun = { ...C, id: 'v69.s1.a1.the_compiled_policy_takes_words_up_to_3500_ms_and_no_later', evidence: 'artifact' as const, sourceRef: 'interruptionDecision from both Swift files (tests/support/apple-interruption-policy.swift)' };
const simRun = { ...C, id: 'v69.s1.a1.late_words_interrupt_and_a_cough_or_her_echo_does_not', evidence: 'artifact' as const, sourceRef: 'bargein-sim scenarios L1 (2,731 and 3,700 ms), L2, L3; BargeIn.swift energy, speechInProgress' };
const tool = findSwiftc();
if (!tool) { notRun(policyRun, swiftcMissingReason()); notRun(simRun, swiftcMissingReason()); }
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-late-words-'));
  const run = promisify(execFile);
  try {
    // the two compiles go on while the simulation (which blocks) compiles and runs
    const policies = [VOICE, HELPER].map(async (file, i) => {
      const src = join(dir, `policy${i}.swift`), exe = join(dir, `policy${i}`);
      writeFileSync(src, ['import Foundation', block(file), read('tests/support/apple-interruption-policy.swift')].join('\n'));
      await run(tool.swiftc, ['-swift-version', '5', '-o', exe, src], { timeout: 600000 });
      return (await run(exe, [], { timeout: 60000 })).stdout;
    });
    const both = Promise.all(policies);
    both.catch(() => {});   // read below
    const sim = runSim();
    await provesAsync({ ...policyRun, sourceRef: `${policyRun.sourceRef} compiled with ${tool.version}` }, async () => {
      for (const out of await both) assert.match(out, /interruption policy assertions passed/);
    });
    proves(simRun, () => {
      assert.ok(sim.ran, `${sim.reason} ${'output' in sim ? sim.output : ''}`);
      const rows = sim.rows as Array<{ scenario: string; listener: string; correct: boolean; bargeIns: number }>;
      const row = (scenario: string, listener = 'voice-turn-engine') => { const r = rows.find(x => x.scenario === scenario && x.listener === listener); assert.ok(r, `${scenario} ${listener}`); return r!; };
      const IN_TIME = 'L1-words-2731-ms-after-his-sound', TOO_LATE = 'L1-words-3700-ms-after-his-sound';
      for (const id of [IN_TIME, TOO_LATE, 'L2-cough-two-seconds-after-quiet-words', 'L3-her-echo-two-seconds-after-his-last-words']) assert.equal(row(id).correct, true, id);
      assert.equal(row(IN_TIME).bargeIns, 1);
      assert.equal(row(TOO_LATE).bargeIns, 0);
      // The legacy helper drops his sound when her next sentence starts, so late words reach it only within one sentence:
      // its 2,731 ms row is not claimed here.
      assert.equal(row(TOO_LATE, 'legacy-v6.8.3-listener').bargeIns, 0);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
finishEvidenceSuite('v6.9 s1 A1 — late words still interrupt her');
