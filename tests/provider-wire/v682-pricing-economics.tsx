import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { RoundtableEconomicsPills } from '../../src/components/RoundtableEconomicsPills';
// v6.8.2 Lanes E / I / J — endpoint-specific Decisions pricing, one canonical text-price authority for
// Roundtable seats, and Unknown-seat permission separated from hosted-tool authority. Production paths,
// fixture transport only. $0 — no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { canonicalTextRates, canonicalEndpointRates } from '../../src/utils/exactPricing';
import { exactPriceRecords } from '../../src/utils/pricingRegistry';
import { auditionForecast, decisionsUsage, decisionsRates } from '../../src/utils/governor/luna';
import { materializeEvidence, seedCases } from '../../src/utils/governor/evidence';
import { projectEvidenceForCandidate } from '../../src/utils/governor/projection';
import { questionsFor, LUNA } from '../../src/utils/governor/protocol';
import { governorContext } from '../support/governorFixtures';
import { roundtableSeatEconomics, unknownSeatLines } from '../../src/utils/roundtableAdmission';
import { textAdmissionEnvelope } from '../../src/utils/billingEnvelope';
import { inferenceFetch, UnknownPricingBudgetError, hostedToolsPermitted } from '../../src/utils/inferenceBroker';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { V642_PROFILES } from '../../src/utils/providerProfiles';
import type { Speaker, SpeakerTools } from '../../src/utils/roundtable';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'v682.decisions.pricing.service_specific', id: 'v682.decisions.endpoint_authority', evidence: 'production-behavior', sourceRef: 'exactPricing.canonicalEndpointRates(openai, gpt-6-luna, decisions) vs canonicalTextRates' }, () => {
  const d = canonicalEndpointRates('openai', 'gpt-6-luna', 'decisions')!;
  assert.equal(d.endpoint, '/v1/decisions');
  assert.deepEqual([d.rates.input, d.rates.output, d.rates.cachedInput, d.rates.cacheWrite], [0.10, 0, 0, 0]);
  assert.deepEqual([...d.billable], ['input']);
  assert.equal(d.asOf, '2026-10-08'); assert.match(d.source, /Decisions/);
  assert.equal(d.authority, 'exact-contract:endpoint');
  // Normal GPT-6 Luna (Responses/Chat) pricing is unchanged and never sees the endpoint price.
  const generic = canonicalTextRates('openai', 'gpt-6-luna')!;
  assert.deepEqual([generic.rates.input, generic.rates.output], [0.10, 0.50]);
  // Explicit service only: no other model inherits a Decisions price, no family inference.
  assert.equal(canonicalEndpointRates('openai', 'gpt-6-sol', 'decisions'), null);
  assert.equal(canonicalEndpointRates('openai', 'gpt-6-luna-preview', 'decisions'), null);
  // Long-context INPUT multiplier still applies where documented (contract: whole request above 272K).
  const long = canonicalEndpointRates('openai', 'gpt-6-luna', 'decisions', 300_000)!;
  assert.equal(long.rates.input, 0.20); assert.equal(long.longContextInputMultiplier, 2);
  assert.deepEqual([long.rates.output, long.rates.cachedInput, long.rates.cacheWrite], [0, 0, 0], 'long-context never inherits normal Luna output/cache pricing');
  assert.equal(decisionsRates()!.rates.input, 0.10, 'Decision Lab display/forecast/receipt consume this same authority');
});

proves({ claim: 'v682.decisions.pricing.forecast_input_only', id: 'v682.decisions.forecast', evidence: 'production-behavior', sourceRef: 'governor/luna.auditionForecast' }, () => {
  const snapshot = materializeEvidence(seedCases()[0], governorContext);
  const set = questionsFor(snapshot);
  const projection = projectEvidenceForCandidate(snapshot, LUNA, { scope: 'standard', includeOutcomes: true, includeCostLatency: true });
  const f = auditionForecast(projection, set);
  assert.equal(f.outputTokens, 0, 'no fictitious 512-token output exposure');
  assert.ok(f.inputTokens > 0);
  assert.equal(f.usd, (f.inputTokens * 0.10) / 1e6, 'input tokens × $0.10/MTok only');
  assert.doesNotMatch(f.basis, /512/);
  assert.match(f.basis, /not billed/);
});

proves({ claim: 'v682.decisions.pricing.settlement', id: 'v682.decisions.settlement', evidence: 'production-behavior', sourceRef: 'governor/luna.decisionsUsage → endpointUsageCostUsd' }, () => {
  const r = decisionsUsage({ usage: { input_tokens: 4000, output_tokens: 0 } });
  assert.equal(r.inputTokens, 4000); assert.equal(r.outputTokens, 0, 'the zero-output receipt is preserved');
  assert.equal(r.usd, 0.0004); assert.equal(r.confidence, 'derived');
  assert.match(r.source ?? '', /endpoint price \(2026-10-08\)/);
  const noOutputField = decisionsUsage({ usage: { input_tokens: 1000 } });
  assert.equal(noOutputField.usd, 0.0001, 'output is not required to price an input-only service');
  const long = decisionsUsage({ usage: { input_tokens: 300_000, output_tokens: 0 } });
  assert.equal(long.usd, 0.06); assert.match(long.source ?? '', /long-context input ×2/);
  assert.equal(decisionsUsage({ usage: {} }).usd, undefined, 'no input usage → Unknown, never $0');
});

proves({ claim: 'v682.pricing.roundtable.canonical_text_rates', id: 'v682.pricing.one_authority', evidence: 'production-behavior', sourceRef: 'canonicalTextRates ↔ roundtableSeatEconomics ↔ textAdmissionEnvelope ↔ exactPriceRecords ↔ provider profile' }, () => {
  const flash = canonicalTextRates('zai', 'glm-5.3-flash')!;
  assert.deepEqual([flash.rates.input, flash.rates.output, flash.rates.cachedInput], [0.15, 0.50, 0.03]);
  // Roundtable preflight sees the same rate.
  const econ = roundtableSeatEconomics([{ speaker: 'zai' as Speaker, model: 'glm-5.3-flash', outputAllowance: 1000 }], 1000);
  assert.equal(econ.seats[0].price, 'known');
  assert.equal(econ.seats[0].knownUsd, (1000 * 0.15 + 1000 * 0.50) / 1e6);
  // Shared broker admission envelope sees the same rate.
  const env = textAdmissionEnvelope('zai', 'glm-5.3-flash', { model: 'glm-5.3-flash', messages: [{ role: 'user', content: 'hi' }], max_tokens: 1000 });
  assert.notEqual(env.kind, 'unknown-base', 'the broker prices GLM-5.3-Flash from the canonical authority');
  // Published Pricing reads the same registry row.
  const row = exactPriceRecords().find(r => r.provider === 'zai' && r.model === 'glm-5.3-flash' && r.unit === 'text-tokens')!;
  assert.deepEqual([row.input, row.output, row.cachedInput], [0.15, 0.50, 0.03]); assert.match(row.sourceTable, /ZAI_TEXT_PRICING/);
  // Every standard selectable text profile that displays a token rate displays the CANONICAL rate (no second table).
  for (const p of V642_PROFILES) {
    if (p.pricing?.basis !== 'tokens' || p.pricing.inputPerMTok == null || p.provider === 'alibaba') continue;
    const c = canonicalTextRates(p.provider, p.id);
    assert.ok(c, `${p.provider}/${p.id} displays a rate that the canonical resolver must also own`);
    assert.equal(c!.rates.input, p.pricing.inputPerMTok, `${p.id}: profile input = canonical input`);
    assert.equal(c!.rates.output, p.pricing.outputPerMTok, `${p.id}: profile output = canonical output`);
  }
});

proves({ claim: 'v682.pricing.unknown_semantics', id: 'v682.pricing.unknown_is_genuine', evidence: 'production-behavior', sourceRef: 'canonicalTextRates exact identity; GLM-5.3 profile' }, () => {
  assert.equal(canonicalTextRates('zai', 'glm-5.3'), null, 'GLM-5.3 lacks a dated first-party rate: genuinely Unknown');
  assert.equal(V642_PROFILES.find(p => p.id === 'glm-5.3')!.pricing?.inputPerMTok, undefined, 'and no display surface shows an unqualified rate for it');
  assert.equal(canonicalTextRates('zai', 'glm-5.3-flash-0930'), null, 'no neighbour/family inference');
  const econ = roundtableSeatEconomics([{ speaker: 'zai' as Speaker, model: 'glm-5.3', outputAllowance: 100 }, { speaker: 'zai' as Speaker, model: 'glm-5.3-flash', outputAllowance: 100 }], 10);
  assert.deepEqual(econ.unknownSeats.map(s => s.model), ['glm-5.3']);
  assert.deepEqual(unknownSeatLines(econ, () => 'GLM'), ['GLM · glm-5.3 — canonical text rate unresolved']);
});

// ── Unknown BASE permission is not hosted-tool authority (real speaker → real broker; fixture transport) ──
const original = globalThis.fetch;
const deps = { apiKey: 'fixture', deepseekKey: '', zaiKey: 'fixture', alibabaKey: '', alibabaApiBase: '', claudeKey: '', geminiKey: 'fixture', kimiKey: 'fixture', mcpServers: [], openaiKey: 'fixture', pendingToolCalls: { current: [] }, xaiPriceFor: () => null };
async function wireFor(budget: { id: string; ceilingUsd: number; allowUnknownPricing?: boolean; allowUnresolvedHostedTools?: boolean }) {
  const wires: string[] = [];
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => { if (/responses/.test(String(input))) wires.push(String(init?.body ?? '')); return new Response(JSON.stringify({ error: { type: 'fixture', message: 'fixture' } }), { status: 400, headers: { 'content-type': 'application/json' } }); }) as typeof fetch;
  let refused = false;
  try { await makeRunRoundtableSpeaker(deps as never)({ speaker: 'gpt', model: 'gpt-6.1-sol', tools: { webSearch: true } as SpeakerTools, system: 's', messages: [{ role: 'user', content: 'hi' }], onChunk: () => {}, onCost: () => {}, signal: new AbortController().signal, maxTokens: 400, trace: { actionId: budget.id, surface: 'roundtable', budget } } as never); }
  catch (e) { if (e instanceof UnknownPricingBudgetError) refused = true; }
  finally { globalThis.fetch = original; }
  return { refused, wire: wires.at(-1) ?? '' };
}
await provesAsync({ claim: 'v682.roundtable.policy.unknown_price_not_tool_authority', id: 'v682.roundtable.tool_permission_separate', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker → inferenceFetch hostedToolsPermitted' }, async () => {
  // The Roundtable pill ON (Unknown base allowed), tool permission OFF: the hosted tool is withheld.
  const seatsOnly = await wireFor({ id: 'v682-seats-only', ceilingUsd: 1, allowUnknownPricing: true, allowUnresolvedHostedTools: false });
  assert.ok(!seatsOnly.refused && seatsOnly.wire, 'the known base turn runs');
  assert.doesNotMatch(seatsOnly.wire, /web_search/, 'Allow Unknown Price Seats does not authorize unresolved hosted tools');
  assert.match(getRequestTrace().filter(r => r.actionId === 'v682-seats-only').at(-1)?.note ?? '', /hosted tools withheld/);
  // The separate tool permission ON under a strict ceiling: the tool is sent; known base still admitted under the hard ceiling.
  const tools = await wireFor({ id: 'v682-tools', ceilingUsd: 1, allowUnknownPricing: false, allowUnresolvedHostedTools: true });
  assert.ok(!tools.refused, 'tool-only exposure with tool permission is admitted'); assert.match(tools.wire, /web_search/);
  // Unset tool field keeps the pre-6.8.2 meaning for other surfaces (Hub / execution allowUnknownCost).
  assert.equal(hostedToolsPermitted({ id: 'x', ceilingUsd: 1, allowUnknownPricing: true }), true);
  assert.equal(hostedToolsPermitted({ id: 'x', ceilingUsd: 1, allowUnknownPricing: true, allowUnresolvedHostedTools: false }), false);
});
await provesAsync({ claim: 'v682.roundtable.policy.unknown_price_not_tool_authority', id: 'v682.roundtable.unknown_base_still_needs_permission', evidence: ['production-behavior'], sourceRef: 'inferenceFetch unknown-base admission with tool permission only' }, async () => {
  globalThis.fetch = (async () => new Response('{}', { status: 400 })) as typeof fetch;
  let refused: unknown;
  try {
    await inferenceFetch({ actionId: 'v682-unknown-base', surface: 'roundtable', provider: 'zai', model: 'glm-5.3', kind: 'chat', budget: { id: 'v682-ub', ceilingUsd: 1, allowUnresolvedHostedTools: true }, estimatedCostUsd: null } as never,
      '/zai/api/paas/v4/chat/completions', { method: 'POST', body: JSON.stringify({ model: 'glm-5.3', messages: [{ role: 'user', content: 'hi' }] }) });
  } catch (e) { refused = e; } finally { globalThis.fetch = original; }
  assert.ok(refused instanceof UnknownPricingBudgetError, 'tool permission never admits an Unknown BASE price');
});
await provesAsync({claim:['v682.roundtable.composer.economics_compact','v682.roundtable.composer.unknown_price_pill'],id:'v682.roundtable.mounted_economics',evidence:'production-mount',sourceRef:'RoundtableEconomicsPills mounted known/unknown seats and separate owner permissions'},async()=>{
 const known={speaker:'gpt' as Speaker,model:'gpt-6.1-sol',outputAllowance:100};const unknown={speaker:'zai' as Speaker,model:'glm-5.3',outputAllowance:100};let allow=false,tools=false,r!:TestRenderer.ReactTestRenderer;
 const mount=async(seats:typeof known[])=>{const econ=roundtableSeatEconomics(seats,100);await act(async()=>{r=TestRenderer.create(<RoundtableEconomicsPills econ={econ} ceilingUsd={1} allowUnknown={allow} allowTools={tools} onAllowUnknown={v=>{allow=v;}} onAllowTools={v=>{tools=v;}} detail="Verbose detail belongs inside disclosure" seatLines={unknownSeatLines(econ,s=>s)}/>);});};
 await mount([known]);assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-allow-unknown-seats']).length,0);assert.ok(!JSON.stringify(r.toJSON()).includes('Verbose detail belongs'));
 await act(async()=>r.unmount());await mount([known,unknown]);const pill=r.root.findByProps({'data-allow-unknown-seats':true});assert.equal(pill.props.className,'locai-pill');await act(async()=>pill.props.onFocus());const list=r.root.findByProps({'data-unknown-seat-list':true});assert.equal(list.props.hidden,false);assert.ok(list.findAll(n=>n.type==='strong'&&n.children.includes('Unknown-price seats')).length);assert.match(JSON.stringify(r.toJSON()),/glm-5.3/);
 await act(async()=>pill.props.onClick());assert.equal(allow,true);assert.equal(tools,false,'Unknown-seat pill never grants tool authority');await act(async()=>r.unmount());
});

finishEvidenceSuite('v6.8.2 · Decisions endpoint pricing, canonical Roundtable text rates, Unknown-seat vs hosted-tool permission · $0');
