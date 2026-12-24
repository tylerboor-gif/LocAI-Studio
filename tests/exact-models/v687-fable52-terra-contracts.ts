// v6.8.7 — Claude Fable 5.2 and GPT-6.1 Terra: exact contracts through the shared authorities only.
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { modelSelectable, staticHubRoster } from '../../src/utils/hubRoster';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { effortFor, thinkingFor, temperatureFor } from '../../src/utils/modelCapabilities';
import { exactTextPrice, canonicalTextRates } from '../../src/utils/exactPricing';
import { recordRawCatalog, reconcileRawId } from '../../src/utils/modelDiscovery';
import { claudeCacheReadMultiplier, CLAUDE_PRICING, FALLBACK_CLAUDE_CHAT } from '../../src/utils/anthropic';
import { OPENAI_CACHED_INPUT_PRICING, OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { defaultTextModel } from '../../src/utils/modelDefaults';
import { toolsFor } from '../../src/utils/toolCapabilities';
import { proves, finishEvidenceSuite } from '../support/evidence';

const SURFACES = ['interact', 'projects', 'roundtable', 'hub', 'squad'] as const;

proves({ claim: 'v687.fable52.contract', id: 'v687.fable52.contract_and_admission', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'exactModelContracts → capabilities, pricing, discovery, Hub, Squad' }, () => {
  const m = 'claude-fable-5-2';
  const c = exactContractFor('anthropic', m)!;
  assert.equal(c.label, 'Claude Fable 5.2'); assert.equal(c.lifecycle, 'active');
  assert.deepEqual([c.contextWindow, c.maxOutput], [1_000_000, 128_000]);
  assert.deepEqual(c.outputLimit, { kind: 'tokens', value: 128_000 });
  assert.deepEqual(c.input, ['text', 'image']); assert.deepEqual(c.output, ['text']);
  assert.equal(c.thinking, 'adaptive-always-on'); assert.equal(c.toolChoice, 'auto-only');
  assert.deepEqual(c.efforts, ['low', 'medium', 'high', 'xhigh', 'max']); assert.equal(c.defaultEffort, 'high');
  assert.equal(c.params.temperature, 'unsupported');
  assert.deepEqual([c.pricing.input, c.pricing.output, c.pricing.cachedInput, c.pricing.cacheWrite, c.pricing.cacheWrite1h], [8, 40, .2, 10, 16]);
  assert.equal(c.pricing.batch.status, 'unknown');
  // v6.8.8.12 s2A: offered since Anthropic's fast-mode page (read 2026-12-23) lists this id: speed:"fast", no beta header, cache multiples on top.
  assert.deepEqual(c.pricing.fastMode, { status: 'priced', input: 16, output: 80, access: 'general', request: { body: { speed: 'fast' } }, stacksWith: ['prompt-cache'] });
  assert.ok(c.restrictions.some(r => /30-day data retention/.test(r)));
  assert.equal(c.verifiedOn, '2026-11-12');
  // shared authorities
  assert.deepEqual(effortFor('anthropic', m).levels, ['low', 'medium', 'high', 'extra', 'max']); assert.equal(effortFor('anthropic', m).fallback, 'high');
  assert.equal(thinkingFor('anthropic', m).supported, false); assert.equal(thinkingFor('anthropic', m).canDisable, false);
  assert.equal(temperatureFor('anthropic', m).supported, false);
  assert.equal(hubModelContract('anthropic', m).controls.thinking.state, 'always-on');
  assert.equal(claudeCacheReadMultiplier(m), 0.025);
  assert.equal(claudeCacheReadMultiplier('claude-fable-5-1'), 0.025); assert.equal(claudeCacheReadMultiplier('claude-fable-5'), 0.1);
  assert.equal(claudeCacheReadMultiplier('claude-opus-5-5'), 0.05); assert.equal(claudeCacheReadMultiplier('claude-sonnet-5-5'), 0.05);   // v6.8.8 Gate 0 (issue 52): $0.10 on $2, Anthropic's pricing table read 2026-11-19
  assert.deepEqual(CLAUDE_PRICING[m], [8, 40]);
  const p = exactTextPrice('anthropic', m)!; assert.deepEqual([p.input, p.output, p.cachedInput], [8, 40, .2]);
  const row = FALLBACK_CLAUDE_CHAT.find(x => x.id === m)!;
  assert.match(row.blurb, /Thinking always on/); assert.match(row.blurb, /Anthropic requires 30-day data retention for this model/);
  assert.ok(FALLBACK_CLAUDE_CHAT.findIndex(x => x.id === m) < FALLBACK_CLAUDE_CHAT.findIndex(x => x.id === 'claude-fable-5-1'), 'listed above 5.1');
  for (const s of SURFACES) assert.equal(modelSelectable('anthropic', m, s), true, s);
  assert.ok(staticHubRoster().some(r => r.provider === 'anthropic' && r.model === m));
  recordRawCatalog('anthropic', [m]); assert.equal(reconcileRawId('anthropic', m).lifecycle, 'supported');
  assert.equal(reconcileRawId('anthropic', 'claude-fable-5-3').lifecycle, 'new'); assert.equal(modelSelectable('anthropic', 'claude-fable-5-3', 'hub'), false);
  assert.notEqual(defaultTextModel('claude', [{ id: m }, { id: 'claude-sonnet-5' }]), m, 'defaults do not change');
  for (const f of ['input', 'output', 'cached-input'] as const) assert.ok(PRICE_CHANGES.some(x => x.model === m && x.field === f && x.from === null && x.changedOn === '2026-11-12'), f);
});

proves({ claim: 'v687.terra.contract', id: 'v687.terra.contract_and_admission', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'exactModelContracts → capabilities, pricing, discovery, Hub, Squad' }, () => {
  const m = 'gpt-6.1-terra';
  const c = exactContractFor('openai', m)!;
  assert.equal(c.label, 'GPT-6.1 Terra'); assert.equal(c.lifecycle, 'active');
  assert.deepEqual([c.contextWindow, c.maxOutput], [1_050_000, 128_000]);
  assert.deepEqual(c.input, ['text', 'image']); assert.deepEqual(c.output, ['text']);
  assert.equal(c.thinking, 'reasoning-effort');
  assert.deepEqual(c.efforts, ['none', 'low', 'medium', 'high', 'xhigh', 'max']); assert.equal(c.defaultEffort, 'medium');
  assert.equal(c.params.temperature, 'unknown');
  assert.deepEqual([c.pricing.input, c.pricing.output, c.pricing.cachedInput, c.pricing.cacheWrite], [1, 5, .05, 1.25]);
  assert.deepEqual(c.pricing.longContext, { aboveInputTokens: 272_000, input: 2, output: 7.5, cachedInput: .1, cacheWrite: 2.5 });
  assert.equal(c.pricing.batch.status, 'unknown'); assert.equal(c.pricing.fastMode.status, 'unknown');
  assert.ok(c.restrictions.some(r => /922,000/.test(r)) && c.restrictions.some(r => /12-hour/.test(r)) && c.restrictions.some(r => /Responses API/.test(r)));
  assert.deepEqual(effortFor('openai', m).levels, ['none', 'low', 'medium', 'high', 'extra', 'max']); assert.equal(effortFor('openai', m).fallback, 'medium');
  assert.equal(temperatureFor('openai', m).supported, false, 'no caller temperature is offered while unconfirmed');
  assert.equal(OPENAI_CACHED_INPUT_PRICING[m], .05);
  assert.ok(OPENAI_CHAT_FALLBACK.some(x => x.id === m));
  const p = canonicalTextRates('openai', m)!; assert.ok(p);
  for (const s of SURFACES) assert.equal(modelSelectable('openai', m, s), true, s);
  recordRawCatalog('openai', [m]); assert.equal(reconcileRawId('openai', m).lifecycle, 'supported');
  assert.equal(reconcileRawId('openai', 'gpt-6.1-terra-next').lifecycle, 'new'); assert.equal(modelSelectable('openai', 'gpt-6.1-terra-next', 'hub'), false);
  assert.equal(defaultTextModel('gpt', [{ id: m }, { id: 'gpt-6.1-sol' }]), 'gpt-6.1-sol', 'defaults do not change');
  for (const f of ['input', 'output', 'cached-input'] as const) assert.ok(PRICE_CHANGES.some(x => x.model === m && x.field === f && x.from === null && x.changedOn === '2026-11-12'), f);
  const base = exactTextPrice('openai', m, { inputTokens: 272_000 })!, long = exactTextPrice('openai', m, { inputTokens: 272_001 })!;
  assert.deepEqual([base.input, base.output], [1, 5]); assert.deepEqual([long.input, long.output], [2, 7.5]);
});

proves({ claim: 'v6872.models.tools_on_every_model', id: 'v6872.fable52.offers_opus55_server_tools', evidence: 'production-behavior', sourceRef: 'exactModelContracts.hostedTools → toolCapabilities.toolsFor' }, () => {
  // Ty, 2026-11-13: Fable 5.2 showed no tools on the rail. It takes the same server tools as Opus 5.5.
  const ids = (m: string) => toolsFor('anthropic', m).map(t => t.id).sort();
  assert.deepEqual(ids('claude-fable-5-2'), ids('claude-opus-5-5'));
  for (const t of ['webSearch', 'urlContext', 'codeInterpreter', 'toolSearch']) assert.ok(ids('claude-fable-5-2').includes(t as never), t);
});

finishEvidenceSuite('v6.8.7 — Claude Fable 5.2 and GPT-6.1 Terra exact contracts');
