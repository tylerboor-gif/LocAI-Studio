// v6.8.7.3 D7 — the replicator's cut-out plan, compiled and run with Swift on fixture stills (label grids): the object
// touching a hand is chosen, the hand is trimmed away, an empty hand or an out-of-reach object lifts nothing. Vision's
// own mask and the camera run only on the Mac (probe pickup-b). NOT RUN without a Swift toolchain.
import '../support/setup';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findSwiftc, swiftcMissingReason } from '../../scripts/tai-native/bargein-sim.mjs';
import { proves, notRun, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, id: 'v6873.d7.cutout_plan_on_fixture_stills', evidence: 'artifact' as const, sourceRef: 'Senses/ObjectCutout.swift planCutout/cutoutBrush' };
const tool = findSwiftc();
if (!tool) notRun(C, swiftcMissingReason());
else {
  const dir = mkdtempSync(join(tmpdir(), 'locai-object-cutout-'));
  const c = spawnSync(tool.swiftc, ['-swift-version', '5', '-O', '-o', join(dir, 'oc'), join(process.cwd(), 'tests/support/object-cutout/main.swift'), join(process.cwd(), 'scripts/tai-native/Senses/ObjectCutout.swift')], { encoding: 'utf8', timeout: 600000 });
  proves({ ...C, sourceRef: `${C.sourceRef} compiled with ${tool.version}` }, () => {
    assert.equal(c.status, 0, `${c.stdout}${c.stderr}`);
    const out = spawnSync(join(dir, 'oc'), [], { encoding: 'utf8' });
    assert.match(out.stdout.trim(), /^OK 5 cases$/, `${out.stdout}${out.stderr}`);
  });
}
finishEvidenceSuite('v6.8.7.3 D7 — cut-out plan on fixture stills (Swift)');
