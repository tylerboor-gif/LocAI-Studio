// v6.8.3.2 — bounded condition-based assertion waits in host acceptance scripts (HX-502 root cause: fixed sleep).
import '../support/setup';
import { strict as assert } from 'node:assert';
import { validateAcceptanceScript } from '../../src/utils/artifactAcceptance';
import { proves, finishEvidenceSuite } from '../support/evidence';
proves({ claim: 'artifact.acceptance.bounded_condition_wait', id: 'v6832.acceptance.within_ms_bounds', evidence: 'production-behavior', sourceRef: 'artifactAcceptance.validateAcceptanceScript' }, () => {
  const ok = validateAcceptanceScript([{ op: 'click', selector: '#ask' }, { op: 'assert', selector: '#answer', property: 'text', expected: 'Ready.', withinMs: 1500 }], 'AC');
  assert.equal((ok[1] as { withinMs?: number }).withinMs, 1500);
  assert.throws(() => validateAcceptanceScript([{ op: 'assert', selector: '#a', property: 'text', expected: 'x', withinMs: 1501 }], 'AC'), /assertion wait exceeds its bound/);
  assert.throws(() => validateAcceptanceScript([{ op: 'assert', selector: '#a', property: 'text', expected: 'x', withinMs: -1 }], 'AC'), /bound/);
  assert.throws(() => validateAcceptanceScript([{ op: 'assert', selector: '#a', property: 'text', expected: 'x', withinMs: '50' }], 'AC'), /bound/);
  const many = Array.from({ length: 4 }, () => ({ op: 'assert', selector: '#a', property: 'text', expected: 'x', withinMs: 1500 }));
  assert.throws(() => validateAcceptanceScript(many, 'AC'), /finite wait/, 'condition waits count toward the script wait budget (5000 ms)');
  assert.equal((validateAcceptanceScript([{ op: 'assert', selector: '#a', property: 'text', expected: 'x' }], 'AC')[0] as { withinMs?: number }).withinMs, undefined, 'default stays a single immediate observation');
});
finishEvidenceSuite('v6.8.3.2 acceptance — bounded condition waits · $0');
