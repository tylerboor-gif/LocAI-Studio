// v6.8.7 corrective R2 (hands-b receipt 91bf3fd0): owner input by HID polling, window identity by CGWindowID, and
// failure diagnostics as codes plus numbers. Swift rules compile on Linux; the AppKit/AX parts are source-checked.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runHandsRulesSim } from '../../scripts/tai-native/hands-rules-sim.mjs';
import { HANDS_FAILURES, HandsStepError, failureMetrics } from '../../src/utils/tai/hands/diagnostics';
import { NativeCallError } from '../../src/utils/tai/nativeClient';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const C = { claim: undefined as never };
{
  const opts = { ...C, id: 'v687.r2.input_poll_and_window_match_rules', evidence: 'artifact' as const, sourceRef: 'Senses/HandsRules.swift HandsInputPoll / HandsWindowMatch / practice Chrome (scripts/tai-native/hands-rules-sim.mjs)' };
  const sim = runHandsRulesSim();
  if (sim.notRun) notRun(opts, sim.reason);
  else proves({ ...opts, sourceRef: `${opts.sourceRef} compiled with ${sim.compiler}` }, () => {
    assert.equal(sim.ran, true, `compile failed: ${sim.output}`);
    assert.equal(sim.output, 'OK', sim.output);   // includes: an executor step (no HID events) never counts as owner input
  });
}
proves({ ...C, id: 'v687.r2.executor_steps_create_no_owner_input', evidence: 'source-static', sourceRef: 'HandsExecutor.swift AX calls; HandsModule.swift HID-state poller' }, () => {
  const executor = read('scripts/tai-native/Senses/HandsExecutor.swift'), module = read('scripts/tai-native/Senses/HandsModule.swift');
  assert.doesNotMatch(executor, /CGEvent(Post|\.post|\(|Source\()|NSEvent|postEvent|CGWarpMouse/, 'executor steps never inject keyboard or mouse events');
  assert.match(executor, /AXUIElementPerformAction|AXUIElementSetAttributeValue/, 'steps act through Accessibility only');
  assert.match(module, /secondsSinceLastEventType\(\.hidSystemState/, 'owner input is read from the HID system state (hardware only)');
  assert.doesNotMatch(module, /addGlobalMonitorForEvents/, 'no NSEvent monitor (never delivered under dispatchMain)');
  assert.match(module, /repeating: \.milliseconds\(50\)/); assert.match(module, /inputPoller\?\.cancel\(\); inputPoller = nil/, 'stopped where the monitor was removed');
  assert.match(module, /return inputPoller != nil && observedOwnerInput/, 'the supervision guard still needs observed owner input');
  assert.match(module, /AXUIElementSetMessagingTimeout\(axApp, 1\.0\)[\s\S]{0,200}AXUIElementSetMessagingTimeout\(axApp, 0\.1\)/, 'only window enumeration gets 1 s');
  assert.match(module, /"AXManualAccessibility"/); assert.match(module, /let chrome = window\.application\["bundleId"\] as\? String == handsChromeBundle/, 'manual accessibility only for the allowlisted Chrome');
});
proves({ ...C, id: 'v687.r3.owner_input_never_cancels_a_read_and_execution_waits', evidence: 'source-static', sourceRef: 'HandsModule.swift ownerInputSeen / readEpoch; HandsExecutor.swift acquire quiet wait' }, () => {
  const module = read('scripts/tai-native/Senses/HandsModule.swift'), executor = read('scripts/tai-native/Senses/HandsExecutor.swift');
  const seen = module.slice(module.indexOf('private func ownerInputSeen()'), module.indexOf('\n', module.indexOf('private func ownerInputSeen()')));
  assert.match(seen, /epoch \+= 1; snapshots\.removeAll\(\)/, 'input still makes existing observations stale for any later action');
  assert.doesNotMatch(seen, /cancel|readEpoch|invalidate\(\)/, 'input never cancels or invalidates a read in flight');
  assert.match(module, /self\.ownerInputSeen\(\)/); assert.doesNotMatch(module, /observedOwnerInput = true; self\.invalidate\(\)/);
  assert.match(module, /guard !call\.cancelled, capturedRead == self\.readEpoch/, 'an inspection completes unless really invalidated');
  assert.match(module, /"revision": capturedEpoch/, 'a read that saw input is stale for any action');
  assert.match(module, /old\["revision"\] as\? Int == epoch/, 'the action path still re-checks revision (unchanged)');
  const acquire = executor.slice(executor.indexOf('if call.op == "acquire"'), executor.indexOf('let lease = HandsLease('));
  assert.ok(acquire.indexOf('beginSupervision()') < acquire.indexOf('handsQuietEnough') && acquire.indexOf('handsQuietEnough') < acquire.indexOf('leaseEpoch = self.observations.observationRevision'), 'guard first, then wait for quiet, then take the lease revision');
  assert.match(acquire, /15_000[\s\S]{0,80}ownerInputWaitTimeout/);
  assert.match(executor, /tree\.practiceProfile && handsFixtureURL\(document\)/, 'only LocAI\'s practice Chrome is a rehearsal window');
  assert.match(executor, /held\.ownerInputs != self\.observations\.ownerInputCount[\s\S]{0,80}ownerInputPause/, 'input after the lease began pauses it with a code');
  assert.doesNotMatch(read('scripts/tai-native/Senses/ImageSources.swift'), /SCContentFilter\(desktopIndependentWindow/, 'the initializer that aborted Senses is gone');
});
proves({ ...C, id: 'v687.r2.failure_codes_match_and_carry_numbers_only', evidence: 'production-behavior', sourceRef: 'hands/diagnostics.failureMetrics; HandsRules.swift HandsFailure; probe copy' }, () => {
  const swift = [...read('scripts/tai-native/Senses/HandsRules.swift').matchAll(/= "([A-Z_]+)"/g)].map(m => m[1]);
  const probe = [...read('scripts/probe/probes/hands-native-owner.mjs').match(/HANDS_FAILURES = \[([^\]]+)\]/)![1].matchAll(/'([A-Z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(swift, [...HANDS_FAILURES]); assert.deepEqual(probe, [...HANDS_FAILURES]);
  const native = new NativeCallError('refused', 'x', { diagnostics: { failure: 'WINDOW_MATCH', axWindows: 3, idMatches: 0, scTitlePresent: true, minFrameDiffPt: 4.5, title: 'Secret page' } } as never);
  assert.deepEqual(failureMetrics(native), { failure: 1, axWindows: 3, idMatches: 0, scTitlePresent: true, minFrameDiffPt: 4.5 }, 'text never passes');
  assert.deepEqual(failureMetrics(new NativeCallError('stale-observation', 'x', null)), { failure: 6 });
  assert.deepEqual(failureMetrics(new HandsStepError('VERIFY_MISMATCH', 'x', { step: 2 })), { step: 2, failure: 8 });
  assert.deepEqual(failureMetrics(new Error('other')), { failure: HANDS_FAILURES.indexOf('HANDS_STEP_FAILED') + 1 }, 'no uncoded denial (R3)');
  assert.deepEqual(failureMetrics(new NativeCallError('cancelled', 'x', null)), { failure: HANDS_FAILURES.indexOf('OWNER_INPUT_PAUSE') + 1 });
  assert.deepEqual(failureMetrics(null, true), { failure: HANDS_FAILURES.indexOf('OWNER_INPUT_PAUSE') + 1 }, 'an owner Stop is coded');
});
finishEvidenceSuite('v6.8.7 R2 — HID-polled owner input, CGWindowID window match, coded failure diagnostics');
