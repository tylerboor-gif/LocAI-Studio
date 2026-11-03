import test from 'node:test';
import assert from 'node:assert/strict';
import { planQualification, MAX_AUTOMATIC_TEST_FILES } from './qualification-policy.mjs';
const yes = () => true;

test('unchanged older files do not force a 375-test grid on docs-only PRs', () => {
  const p = planQualification(['docs/engineering/QUALIFICATION_POLICY.md'], { fileExists: yes });
  assert.deepEqual(p.tests, []);
  assert.equal(p.docsOrMetadataOnly, true);
  assert.equal(p.evidence.releaseQualified, false);
  assert.equal(p.fullGrid, 'NOT_AUTHORIZED');
});
test('selects touched tests first and bounded representative canaries only', () => {
  const p = planQualification(['tests/live-session/owner-case.ts', 'src/utils/tai/sessionController.ts', 'src/components/TaiAppHost.tsx', 'src/utils/pricingRegistry.ts'], { fileExists: yes });
  assert.equal(p.tests.length, MAX_AUTOMATIC_TEST_FILES);
  assert.equal(p.tests[0].path, 'tests/live-session/owner-case.ts');
  assert.ok(p.deferred.length >= 1);
  assert.ok(p.deferred.every(x => x.reason.includes('not run')));
  assert.equal(p.evidence.unselected, 'NOT_RUN_NOT_CLAIMED');
});
test('unmapped code is a visible qualification gap, not a silent pass', () => {
  const p = planQualification(['src/utils/unmappedModule.ts'], { fileExists: yes });
  assert.equal(p.tests.length, 0);
  assert.equal(p.uncovered.length, 1);
  assert.match(p.scopeWarning, /gaps/);
});
test('cannot expand the auto-budget or select a test that does not exist', () => {
  assert.throws(() => planQualification([], { maxFiles: 375 }), /BUDGET/);
  const p = planQualification(['src/utils/tai/foo.ts'], { fileExists: () => false });
  assert.equal(p.tests.length, 0);
  assert.equal(p.uncovered.length, 1);
});
test('unknown or unsafe changed paths fail closed', () => {
  assert.throws(() => planQualification(['../tmp/secret'], { fileExists: yes }), /INVALID_CHANGED/);
  assert.throws(() => planQualification(null), /INVALID_CHANGED/);
});
