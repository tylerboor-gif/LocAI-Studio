import { strict as assert } from 'node:assert';
import { containerCost, serviceCost, servicePrice, xaiToolUsage } from '../../src/utils/servicePricing';
import { executionAllowance } from '../../src/utils/executionAllowance';
import { proves, finishEvidenceSuite } from '../support/evidence';
proves({ claim: 'pricing.canonical_registry', id: 'v672.pricing.runtime_services', evidence: 'production-behavior', sourceRef: 'servicePricing frozen list authority' }, () => {
  assert.equal(containerCost(1, 1), .03); assert.equal(containerCost(64, 21), 3.84);
  assert.equal(containerCost(4, 1, true), .03); assert.equal(containerCost(1, 0, true), .0075);
  assert.equal(serviceCost('gemini.google_search', 2), .028, 'unknown quota reserves paid rates');
  assert.equal(serviceCost('gemini.antigravity', 20), 0); assert.equal(servicePrice('gemini.antigravity')!.preview, true);
  assert.equal(serviceCost('kimi.web_search', 1), null); assert.equal(serviceCost('alibaba.web_search.mcp', 1), null);
  assert.equal(serviceCost('alibaba.web_search.agent', 1), .000573411);
  assert.equal(servicePrice('xai.x_posts')!.effectiveDate, '2026-09-21');
});
proves({ claim: 'pricing.cross_surface', id: 'v672.pricing.x_item_dimensions', evidence: 'production-behavior', sourceRef: 'xaiToolUsage native usage dimensions, no X per-call fee' }, () => {
  const result = xaiToolUsage({ server_side_tool_usage_details: { x_search_calls: 2, x_posts_fetched: 20, x_users_fetched: 3, code_execution_calls: 1, code_interpreter_calls: 1 } });
  assert.ok(Math.abs(result.usd! - .135) < 1e-12); assert.equal(result.units.x_search_calls, 2);
  assert.equal(xaiToolUsage({ server_side_tool_usage_details: { x_search_calls: 1 } }).usd, null);
  assert.equal(executionAllowance({ preset: 'lean' }).maxAgentTokens, 12000);
  assert.throws(() => executionAllowance({ maxToolCalls: Infinity }));
});
finishEvidenceSuite('v6.7.2 shared service pricing');
