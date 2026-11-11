// v6.8.7 corrective R2 (hands-b receipt 91bf3fd0): owner input by HID polling, window identity by CGWindowID, and
// failure diagnostics as codes plus numbers. Swift rules compile on Linux; the AppKit/AX parts are source-checked.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { HANDS_FAILURES, HandsStepError, failureMetrics } from '../../src/utils/tai/hands/diagnostics';
import { NativeCallError } from '../../src/utils/tai/nativeClient';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const C = { claim: undefined as never };
{
  const tool = findSwiftc();
  const opts = { ...C, id: 'v687.r2.input_poll_and_window_match_rules', evidence: 'artifact' as const, sourceRef: 'Senses/HandsRules.swift HandsInputPoll / HandsWindowMatch' };
  if (!tool) notRun(opts, swiftcMissingReason());
  else {
    const dir = mkdtempSync(join(tmpdir(), 'locai-hands-rules-'));
    const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-o', join(dir, 'hr'), join(process.cwd(), 'tests/support/hands-rules/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/HandsRules.swift')], { encoding: 'utf8', timeout: 600000 });
    proves({ ...opts, sourceRef: `${opts.sourceRef} compiled with ${tool.version}` }, () => {
      assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
      const out = spawnSync(join(dir, 'hr'), [], { encoding: 'utf8' }).stdout.trim();
      assert.equal(out, 'OK', out);   // includes: an executor step (no HID events) never counts as owner input
    });
  }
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
proves({ ...C, id: 'v687.r2.failure_codes_match_and_carry_numbers_only', evidence: 'production-behavior', sourceRef: 'hands/diagnostics.failureMetrics; HandsRules.swift HandsFailure; probe copy' }, () => {
  const swift = [...read('scripts/tai-native/Senses/HandsRules.swift').matchAll(/= "([A-Z_]+)"/g)].map(m => m[1]);
  const probe = [...read('scripts/probe/probes/hands-native-owner.mjs').match(/HANDS_FAILURES = \[([^\]]+)\]/)![1].matchAll(/'([A-Z_]+)'/g)].map(m => m[1]);
  assert.deepEqual(swift, [...HANDS_FAILURES]); assert.deepEqual(probe, [...HANDS_FAILURES]);
  const native = new NativeCallError('refused', 'x', { diagnostics: { failure: 'WINDOW_MATCH', axWindows: 3, idMatches: 0, scTitlePresent: true, minFrameDiffPt: 4.5, title: 'Secret page' } } as never);
  assert.deepEqual(failureMetrics(native), { failure: 1, axWindows: 3, idMatches: 0, scTitlePresent: true, minFrameDiffPt: 4.5 }, 'text never passes');
  assert.deepEqual(failureMetrics(new NativeCallError('stale-observation', 'x', null)), { failure: 6 });
  assert.deepEqual(failureMetrics(new HandsStepError('VERIFY_MISMATCH', 'x', { step: 2 })), { step: 2, failure: 8 });
  assert.deepEqual(failureMetrics(new Error('other')), {});
});
finishEvidenceSuite('v6.8.7 R2 — HID-polled owner input, CGWindowID window match, coded failure diagnostics');
