// v6.8.8.12 Gate Z.0.1: the request-shape proof Claude Opus 5.6 and Claude Sonnet 5.6 share (tests/exact-models/claude-*-5-6-contract.ts).
// Every expected value is the caller's or this file's literal, never read back from the record under test. The request bodies are
// what the real sender puts on the wire, taken at its fetch seam. $0: no provider, no network, fixed dates.
import './setup';
import { strict as assert } from 'node:assert';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { effortFor, thinkingFor, temperatureFor, resolveClaudeToolChoice } from '../../src/utils/modelCapabilities';
import {
  sendClaudeMessage, claudeCost, resetBetweenToolsLock, CLAUDE_PRICING, CLAUDE_EXACT_CACHE_RATES, FALLBACK_CLAUDE_CHAT,
} from '../../src/utils/anthropic';
import { seedIncumbentProfiles, hubIncumbentCatalogs } from '../../src/utils/incumbentProfiles';
import { OPENAI_CHAT_FALLBACK } from '../../src/utils/openai';
import { FALLBACK_CHAT } from '../../src/utils/gemini';
import { FALLBACK_KIMI_CHAT } from '../../src/utils/kimi';
import { integrationGaps } from '../../src/utils/modelIntegration';
import { modelSelectable } from '../../src/utils/hubRoster';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { publishedTextPrices } from '../../src/utils/pricingProvenance';
import { fastModeOf } from '../../src/utils/fastMode';
import { paidModels, paidToolOffers } from '../../src/utils/tai/brains/paidChoice';
import { PRICE_CHANGES, isStandardRow } from '../../src/data/priceChangeLog';
import { INTEGRATION_GRANDFATHER } from '../../src/data/integrationGrandfather';
import { proves, provesAsync } from './evidence';

export interface Claude56 {
  id: string; label: string; slug: string;
  price: { input: number; output: number; cachedInput: number; cacheWrite: number; cacheWrite1h: number };
}

const NOW = Date.parse('2026-12-24T12:00:00Z');
const LEVELS = [['low', 'low'], ['medium', 'medium'], ['high', 'high'], ['extra', 'xhigh'], ['max', 'max']] as const;
const SHOWN = { type: 'adaptive', display: 'summarized' };

/* ── the wire ── */
async function wire(model: string, o: Record<string, unknown>) {
  const old = globalThis.fetch; let body: any; let headers: Record<string, string> = {};
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    body = JSON.parse(String(init.body)); headers = Object.fromEntries(new Headers(init.headers).entries());
    return new Response('{"error":{"message":"stop"}}', { status: 400 });
  }) as typeof fetch;
  try {
    await sendClaudeMessage('k', [{ role: 'user', content: 'hi' }], { model, systemPrompt: '', maxTokens: 8000, temperature: 0.7, ...o } as never, () => {}, () => {}, () => {}, new AbortController().signal).catch(() => {});
  } finally { globalThis.fetch = old; }
  assert.ok(body, `${model}: a request was sent (${JSON.stringify(o)})`);
  return { body, headers };
}

const ev = (type: string, data: Record<string, unknown>) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const start = ev('message_start', { message: { usage: { input_tokens: 10, output_tokens: 0 } } });
const TOOL_ROUND = start
  + ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'SIG-EMPTY' } })
  + ev('content_block_stop', { index: 0 })
  + ev('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'tu1', name: 'lookup', input: {} } })
  + ev('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"q":"x"}' } })
  + ev('content_block_stop', { index: 1 })
  + ev('message_delta', { delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 8 } }) + ev('message_stop', {});
const LAST_ROUND = start
  + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Done.' } })
  + ev('content_block_stop', { index: 0 })
  + ev('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 3 } }) + ev('message_stop', {});

export async function proveClaude56(m: Claude56) {
  seedIncumbentProfiles(hubIncumbentCatalogs({ gpt: OPENAI_CHAT_FALLBACK, kimi: FALLBACK_KIMI_CHAT, gemini: FALLBACK_CHAT, anthropic: FALLBACK_CLAUDE_CHAT }));
  const claim = 'v68812.z01.claude56' as never;
  const ID = (s: string) => `v68812.z01.${m.slug}.${s}`;
  const P = m.price;

  proves({ claim, id: ID('every_price_table_agrees'), evidence: 'production-behavior', sourceRef: 'anthropic CLAUDE_PRICING, CLAUDE_EXACT_CACHE_RATES, claudeCost; exactPricing; pricingProvenance.publishedTextPrices; data/priceChangeLog' }, () => {
    assert.deepEqual(CLAUDE_PRICING[m.id], [P.input, P.output]);
    const cache = CLAUDE_EXACT_CACHE_RATES[m.id]!;
    assert.deepEqual([cache.cacheWrite, cache.cacheWrite1h, cache.cachedInput], [P.cacheWrite, P.cacheWrite1h, P.cachedInput]);
    const exact = exactTextPrice('anthropic', m.id, { date: '2026-12-24' })!;
    assert.deepEqual([exact.input, exact.output, exact.cachedInput], [P.input, P.output, P.cachedInput]);
    const row = publishedTextPrices([{ provider: 'anthropic', model: m.id }], NOW)[0]!;
    assert.deepEqual([row.status, row.inputPerM, row.outputPerM, row.cachedInputPerM], ['exact', P.input, P.output, P.cachedInput]);
    const logged = PRICE_CHANGES.filter(x => x.model === m.id && isStandardRow(x)).map(x => [x.field, x.from, x.to]).sort();
    assert.deepEqual(logged, [['cached-input', null, P.cachedInput], ['input', null, P.input], ['output', null, P.output]]);
    const M = 1_000_000, near = (got: number, want: number, what: string) => assert.ok(Math.abs(got - want) < 1e-9, `${what}: $${got}, expected $${want}`);
    near(claudeCost(m.id, M, M).cost, P.input + P.output, '1M in, 1M out');
    near(claudeCost(m.id, M, 0, { cacheRead: M }).cost, P.cachedInput, '1M read from cache');
    near(claudeCost(m.id, M, 0, { cacheCreation: M }).cost, P.cacheWrite, '1M written for 5 minutes');
    near(claudeCost(m.id, M, 0, { cacheCreation1h: M }).cost, P.cacheWrite1h, '1M written for 1 hour');
  });

  proves({ claim, id: ID('controls_are_documented'), evidence: 'production-behavior', sourceRef: 'modelCapabilities effortFor, thinkingFor, temperatureFor' }, () => {
    const e = effortFor('anthropic', m.id), t = thinkingFor('anthropic', m.id), temp = temperatureFor('anthropic', m.id);
    assert.deepEqual([e.basis, t.basis, temp.basis], ['documented', 'documented', 'documented']);
    assert.deepEqual(e.levels, ['low', 'medium', 'high', 'extra', 'max']);
    assert.equal(e.fallback, 'medium');
    assert.equal(t.supported, false, 'thinking has no switch');
    assert.equal(temp.supported, false);
    assert.equal(temp.fixed, undefined);
  });

  proves({ claim, id: ID('zero_integration_gaps_and_selectable_everywhere'), evidence: 'production-behavior', sourceRef: 'modelIntegration.integrationGaps, hubRoster.modelSelectable' }, () => {
    assert.deepEqual(integrationGaps('anthropic', m.id, NOW), []);
    assert.equal(INTEGRATION_GRANDFATHER[`anthropic:${m.id}`], undefined, 'not grandfathered');
    for (const surface of ['interact', 'projects', 'roundtable', 'hub', 'squad', 'compare'] as const) assert.equal(modelSelectable('anthropic', m.id, surface), true, surface);
  });

  proves({ claim, id: ID('offered_by_tia_ahead_of_older_claude_models'), evidence: 'production-behavior', sourceRef: 'tai/brains/paidChoice paidModels, paidToolOffers' }, () => {
    const claude = paidModels().filter(x => x.provider === 'anthropic'), at = (id: string) => claude.findIndex(x => x.id === id);
    assert.ok(at(m.id) >= 0, 'offered');
    for (const older of ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2']) assert.ok(at(older) > at(m.id), `ahead of ${older}`);
    const mine = claude[at(m.id)]!;
    assert.deepEqual([mine.label, mine.maxOutput, mine.defaultLevel], [m.label, 128_000, 'medium']);
    assert.deepEqual(paidToolOffers(mine), [{ id: 'webSearch', label: 'Web search' }, { id: 'urlContext', label: 'Read a page' }, { id: 'codeInterpreter', label: 'Run code' }]);
  });

  await provesAsync({ claim, id: ID('wire_is_always_adaptive_summarized_with_the_effort_stated'), evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
    resetBetweenToolsLock();
    for (const thinkingMode of ['adaptive', 'off', 'budget', undefined] as const) for (const [effort, sent] of LEVELS) {
      const at = `thinking ${thinkingMode ?? 'unset'}, effort ${effort}`;
      const { body } = await wire(m.id, { ...(thinkingMode ? { thinkingMode } : {}), ...(thinkingMode === 'budget' ? { thinkingBudget: 4096 } : {}), effort, conversationKey: `${m.slug}-${at}` });
      assert.equal(body.model, m.id);
      assert.deepEqual(body.thinking, SHOWN, at);
      assert.deepEqual(body.output_config, { effort: sent }, `${at}: stated, the default included`);
      for (const k of ['temperature', 'top_p', 'top_k', 'speed']) assert.equal(k in body, false, `${at}: no ${k}`);
      assert.doesNotMatch(JSON.stringify(body), /"disabled"|between_tools|budget_tokens/, at);
    }
  });

  await provesAsync({ claim, id: ID('fast_mode_is_neither_offered_nor_sent'), evidence: ['wire-request', 'production-behavior'], sourceRef: 'fastMode.fastModeOf, anthropic.sendClaudeMessage' }, async () => {
    assert.equal(fastModeOf('anthropic', m.id).offered, false);
    const { body, headers } = await wire(m.id, { speed: 'fast', effort: 'high' });
    assert.equal('speed' in body, false);
    assert.doesNotMatch(headers['anthropic-beta'] ?? '', /fast-mode/);
  });

  await provesAsync({ claim, id: ID('computer_toolset_auto_tool_choice_and_thinking_replay'), evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.sendClaudeMessage tools and tool loop; modelCapabilities.resolveClaudeToolChoice' }, async () => {
    const { body } = await wire(m.id, { computerUse: true });
    assert.deepEqual(body.tools.map((t: { type?: string }) => t.type), ['computer_toolset_20260801']);
    assert.doesNotMatch(JSON.stringify(body), /computer_20251124/);
    assert.deepEqual(resolveClaudeToolChoice(m.id, { type: 'any' }), { choice: { type: 'auto' }, downgradedFrom: 'any' });
    assert.deepEqual(resolveClaudeToolChoice(m.id, { type: 'tool', name: 'lookup' }), { choice: { type: 'auto' }, downgradedFrom: 'tool' });

    const old = globalThis.fetch; const bodies: any[] = []; const rounds = [TOOL_ROUND, LAST_ROUND]; let text = '';
    globalThis.fetch = (async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response(rounds[Math.min(bodies.length - 1, 1)], { status: 200, headers: { 'content-type': 'text/event-stream' } });
    }) as typeof fetch;
    try {
      await sendClaudeMessage('k', [{ role: 'user', content: 'go' }], { model: m.id, systemPrompt: '', maxTokens: 1024, temperature: 0.7, disableParallelToolUse: true,
        clientTools: [{ name: 'lookup', description: 'd', parameters: { type: 'object', properties: { q: { type: 'string' } } } }], onClientTool: async () => 'found' } as never,
      t => { text += t; }, () => {}, () => {}, new AbortController().signal);
    } finally { globalThis.fetch = old; }
    assert.equal(bodies.length, 2, 'the tool round trips once');
    assert.deepEqual(bodies[0].tool_choice, { type: 'auto', disable_parallel_tool_use: true });
    const assistant = bodies[1].messages.at(-2);
    assert.equal(assistant.role, 'assistant');
    assert.deepEqual(assistant.content[0], { type: 'thinking', thinking: '', signature: 'SIG-EMPTY' }, 'the signed, empty thinking block goes back unchanged');
    assert.equal(bodies[1].messages.at(-1).content[0].tool_use_id, 'tu1');
    assert.equal(text, 'Done.');
  });
}

/** Claude Sonnet 5.5 still takes `between_tools` for "Off", which 5.6 refuses. */
export async function proveSonnet55StillSendsBetweenTools() {
  await provesAsync({ claim: 'v68812.z01.claude56' as never, id: 'v68812.z01.sonnet56.sonnet_5_5_still_sends_between_tools', evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
    resetBetweenToolsLock();
    const { body } = await wire('claude-sonnet-5-5', { thinkingMode: 'off', effort: 'medium', conversationKey: 's55-off' });
    assert.deepEqual(body.thinking, { type: 'between_tools' });
  });
}
