// v6.8.8.12 Gate Z.0.1: Claude Opus 5.6 (claude-opus-5-6): the record's facts, every price table, the controls, zero integration gaps,
// the TIA paid picker, and the request body the real sender puts on the wire. $0: no provider, no network, fixed dates.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { proveClaude56 } from '../support/claude56Contract';
import { proves, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'v68812.z01.claude56' as never, id: 'v68812.z01.opus56.record_facts', evidence: 'production-behavior', sourceRef: 'data/exactModelContracts' }, () => {
  const c = exactContractFor('anthropic', 'claude-opus-5-6')!;
  assert.ok(c, 'the record exists');
  assert.deepEqual([c.label, c.released, c.retirement, c.lifecycle], ['Claude Opus 5.6', '2026-12-21', 'not before 2027-12-21', 'active']);
  assert.deepEqual([c.contextWindow, c.maxOutput], [1_000_000, 128_000]);
  assert.deepEqual([...c.efforts], ['low', 'medium', 'high', 'xhigh', 'max']);
  assert.equal(c.defaultEffort, 'medium');
  assert.equal(c.params.temperature, 'unsupported');
  assert.equal(c.toolChoice, 'auto-only');
  assert.equal(c.structuredOutput, 'supported');
  assert.deepEqual(c.hostedTools, ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch', 'computerUse', 'mcp']);
  assert.deepEqual([c.pricing.input, c.pricing.output, c.pricing.cachedInput, c.pricing.cacheWrite, c.pricing.cacheWrite1h], [4, 20, 0.20, 5, 8]);
  assert.deepEqual(c.pricing.batch, { status: 'priced', multiplier: 0.5, appliesTo: ['input', 'output'] });
  assert.equal(c.pricing.fastMode.status, 'unsupported');
  assert.ok((c.pricing.fastMode as { reason?: string }).reason, 'fast mode says why not');
});

await proveClaude56({ id: 'claude-opus-5-6', label: 'Claude Opus 5.6', slug: 'opus56', price: { input: 4, output: 20, cachedInput: 0.20, cacheWrite: 5, cacheWrite1h: 8 } });

finishEvidenceSuite('v6.8.8.12 Gate Z.0.1 — Claude Opus 5.6 exact contract');
