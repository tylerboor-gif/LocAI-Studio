// v6.8.8.12 session 2A, Gate A2: fast mode on the request body, per exact model, on all three providers, and billed by what the
// provider says ran. Real sendClaudeMessage, sendChatMessage and runInteractions; the stand-in is `fetch` alone with a scripted
// reply, and what a model is sent is asserted on the body and headers handed to it. Made-up keys, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { sendChatMessage } from '../../src/utils/api';
import { makeClaudeSender } from '../../src/utils/senders';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { paidGenerate, paidModelOf, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests, saveGeminiKeyTier } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { resolveHubRequest } from '../../src/utils/hubModelContract';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);
const lines = (events: unknown[]) => events.map(e => `data: ${JSON.stringify(e)}\n\n`).join('');
type Sent = { url: string; body: any; headers: Record<string, string> };
async function onWire<T>(reply: (n: number, url: string) => Response, run: () => Promise<T>): Promise<{ sent: Sent[]; out: T }> {
  const original = globalThis.fetch; const sent: Sent[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init?.body)), headers: (init?.headers ?? {}) as Record<string, string> });
    return reply(sent.length - 1, String(url));
  }) as typeof fetch;
  try { return { sent, out: await run() }; } finally { globalThis.fetch = original; }
}
const stream = (events: unknown[]) => new Response(lines(events), { headers: { 'content-type': 'text/event-stream' } });

/* ── Anthropic ── */
const BETA = 'fast-mode-2026-02-01';
const betas = (s: Sent) => String(s.headers['anthropic-beta'] ?? '').split(',');
let conversation = 0;
async function claude(model: string, speed: 'fast' | undefined, o: { reported?: string; inputTokens?: number; tool?: boolean } = {}) {
  resetBetweenToolsLock();
  const usage = (n: number) => ({ input_tokens: n, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...(o.reported ? { speed: o.reported } : {}) });
  const reply = (n: number) => stream([{ type: 'message_start', message: { usage: usage(o.inputTokens ?? 1_000_000) } },
    ...(o.tool && n === 0 ? [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu1', name: 'lookup', input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{}' } }]
      : [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'ok' } }]),
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: o.tool && n === 0 ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 1000 } }, { type: 'message_stop' }]);
  const done: any[] = [];
  const { sent } = await onWire(reply, () => sendClaudeMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model, systemPrompt: '', maxTokens: 4000, temperature: 1, conversationKey: `s2a-${++conversation}`, ...(speed ? { speed } : {}),
    ...(o.tool ? { clientTools: [{ name: 'lookup', description: 'Look up.', parameters: { type: 'object', properties: {} } }], onClientTool: async () => '42' } : {}) } as never, () => {}, () => {}, r => done.push(r)));
  return { sent, done: done[0] };
}

await provesAsync({ ...C, id: 'v68812.s2a.anthropic_speed_goes_only_to_the_models_that_have_it', sourceRef: 'anthropic.ts sendClaudeMessage ← fastMode.fastModeRequest; data/fastModeRecords' }, async () => {
  for (const [model, header] of [['claude-opus-5-5', true], ['claude-opus-5', true], ['claude-fable-5-2', false], ['claude-mythos-5-2', false]] as const) {
    const [fast] = (await claude(model, 'fast')).sent;
    assert.equal(fast!.body.speed, 'fast', model); assert.equal(betas(fast!).includes(BETA), header, `${model}: beta header`);
    const [std] = (await claude(model, undefined)).sent;
    assert.equal('speed' in std!.body, false, `${model}: never unasked`); assert.equal(betas(std!).includes(BETA), false);
  }
  // Opus 5.5 on, Opus 5.6 off: nothing is taken from the neighbour.
  for (const model of ['claude-opus-5-6', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-sonnet-5']) {
    const [s] = (await claude(model, 'fast')).sent;
    assert.equal('speed' in s!.body, false, model); assert.equal(betas(s!).includes(BETA), false, model);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.anthropic_tool_continuation_keeps_fast', sourceRef: 'anthropic.ts sendClaudeMessage tool loop' }, async () => {
  const { sent } = await claude('claude-opus-5-5', 'fast', { tool: true, inputTokens: 1000, reported: 'fast' });
  assert.equal(sent.length, 2);
  for (const s of sent) { assert.equal(s.body.speed, 'fast'); assert.ok(betas(s).includes(BETA)); }
});

await provesAsync({ ...C, id: 'v68812.s2a.anthropic_bill_follows_usage_speed', sourceRef: 'anthropic.ts ranFast → claudeCost and receipt.serviceTier' }, async () => {
  // [model, standard USD, fast USD] for 1M input + 1000 output.
  for (const [model, std, fast] of [['claude-opus-5-5', 4.02, 8.04], ['claude-fable-5-2', 8.04, 16.08], ['claude-opus-5', 5.025, 10.05]] as const) {
    for (const reported of ['fast', undefined]) {
      const r = (await claude(model, 'fast', { reported })).done;
      near(r.cost, fast, `${model} ran ${reported ?? 'unsaid'}`); near(r.receipt.usd, fast, `${model} receipt`);
    }
    const down = (await claude(model, 'fast', { reported: 'standard' })).done;
    near(down.cost, std, `${model} downgraded`); near(down.receipt.usd, std, `${model} downgraded receipt`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.interact_claude_sender_carries_speed', sourceRef: 'senders.ts makeClaudeSender → admittedSpeed' }, async () => {
  for (const [model, want] of [['claude-opus-5-5', 'fast'], ['claude-opus-5-6', undefined]] as const) {
    const { sent } = await onWire(() => stream([{ type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]),
      () => makeClaudeSender({ runAppToolRef: { current: null } } as never)('made-up-key', [{ role: 'user', content: 'hi' }], { model, maxTokens: 500, systemPrompt: '', temperature: .7, speed: 'fast' }, () => {}, () => {}, () => {}));
    assert.equal(sent[0]!.body.speed, want, model);
  }
});

/* ── OpenAI ── */
async function openai(model: string, o: { speed?: 'fast'; tier?: string; inputTokens?: number; apiBase?: string; extra?: Record<string, unknown> } = {}) {
  const done: any[] = [];
  const reply = (_n: number, url: string) => stream(url.includes('responses')
    ? [{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { ...(o.tier ? { service_tier: o.tier } : {}), usage: { input_tokens: o.inputTokens ?? 1000, output_tokens: 1000 } } }]
    : [{ choices: [{ delta: { content: 'ok' } }] }, { choices: [{ delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 2 } }]);
  const { sent } = await onWire(reply, () => sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model, apiBase: o.apiBase ?? '/openai', maxTokens: 4000, temperature: 0.7, ...(o.speed ? { speed: o.speed } : {}), ...o.extra } as never, () => {}, () => {}, u => done.push(u)));
  assert.equal(sent.length, 1);
  return { url: sent[0]!.url, body: sent[0]!.body, done: done[0] };
}

await provesAsync({ ...C, id: 'v68812.s2a.openai_fast_goes_to_responses_even_with_no_tools', sourceRef: 'api.ts sendChatMessage resolver → sendChatViaResponses service_tier' }, async () => {
  for (const model of ['gpt-6.3-astra', 'gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-sol', 'gpt-6-luna']) {
    const f = await openai(model, { speed: 'fast' });
    assert.match(f.url, /responses/, model); assert.equal(f.body.service_tier, 'fast', model); assert.equal(f.body.tools?.length ?? 0, 0, 'no tool was needed to get it there');
    const s = await openai(model);
    assert.equal('service_tier' in s.body, false, `${model}: never unasked`);
  }
  for (const model of ['gpt-6.1-terra', 'gpt-6.9-astra']) assert.equal('service_tier' in (await openai(model, { speed: 'fast' })).body, false, model);
  // Nobody else is sent a tier (Grok 4.7's own Priority is in v68812-s2b-speed-tiers).
  for (const [model, apiBase] of [['grok-4.20', '/xai'], ['kimi-k3', '/kimi'], ['deepseek-v4-pro', '/deepseek']] as const) {
    const b = (await openai(model, { speed: 'fast', apiBase })).body;
    assert.equal('service_tier' in b, false, `${model} ${b.service_tier}`); assert.equal('speed' in b, false, `${model} speed`);
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.openai_tool_continuation_keeps_fast', sourceRef: 'api.ts sendChatViaResponses with previousResponseId + toolResults' }, async () => {
  const c = await openai('gpt-6.1-sol', { speed: 'fast', extra: { previousResponseId: 'resp_1', toolResults: [{ callId: 'c1', output: '42' }], appTools: [{ type: 'function', name: 'lookup', parameters: { type: 'object', properties: {} } }] } });
  assert.equal(c.body.previous_response_id, 'resp_1'); assert.equal(c.body.service_tier, 'fast');
});

await provesAsync({ ...C, id: 'v68812.s2a.openai_bill_follows_the_reply_service_tier', sourceRef: 'api.ts usage.service_tier → frontierBilling.processingMode' }, async () => {
  for (const [tier, usd] of [['fast', .024], ['priority', .024], [undefined, .024], ['default', .012]] as const) {
    const r = await openai('gpt-6.1-sol', { speed: 'fast', tier });
    near(r.done.receipt?.usd ?? r.done.cost, usd, `reply tier ${tier ?? 'unsaid'}`);
  }
  // Long context: 2x the long-context rates ($4 / $15) over 272K input.
  const long = await openai('gpt-6.1-sol', { speed: 'fast', tier: 'fast', inputTokens: 300_000 });
  near(long.done.receipt?.usd ?? long.done.cost, (300_000 * 8 + 1000 * 30) / 1e6, 'fast long context');
});

/* ── Gemini ── */
const interaction = (o: { tier?: string; steps?: unknown[]; status?: string } = {}) => new Response(JSON.stringify({ id: 'v1_fixture', status: o.status ?? 'completed', steps: o.steps ?? [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }],
  ...(o.tier ? { service_tier: o.tier } : {}), usage: { total_input_tokens: 1000, total_output_tokens: 1000 } }), { headers: { 'content-type': 'application/json' } });
async function gemini(model: string, speed: 'fast' | undefined, tier?: string) {
  const activity: any[] = [];
  const { sent, out } = await onWire(() => interaction({ tier }), () => runInteractions({ key: 'made-up-key', model, credentialTier: 'paid', history: [{ role: 'user', content: 'hi' }], ...(speed ? { speed } : {}), onActivity: a => activity.push(a) }));
  return { body: sent[0]!.body, receipt: out.usageReceipt!, costUsd: out.costUsd, activity };
}

await provesAsync({ ...C, id: 'v68812.s2a.gemini_priority_goes_only_to_listed_models', sourceRef: 'geminiInteractionsEngine.buildInteractionsBody → fastModeRequest' }, async () => {
  for (const model of ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen']) {
    assert.equal((await gemini(model, 'fast', 'priority')).body.service_tier, 'priority', model);
    assert.equal('service_tier' in (await gemini(model, undefined)).body, false, `${model}: never unasked`);
  }
  const argon = await gemini('gemini-4-argon', 'fast');
  assert.equal('service_tier' in argon.body, false); assert.equal('speed' in argon.body, false);
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini_tool_continuation_keeps_priority', sourceRef: 'geminiInteractionsEngine.runInteractions function-call rounds' }, async () => {
  const { sent } = await onWire(n => n === 0 ? interaction({ tier: 'priority', status: 'requires_action', steps: [{ type: 'function_call', id: 'f1', name: 'lookup', arguments: {} }] }) : interaction({ tier: 'priority' }),
    () => runInteractions({ key: 'made-up-key', model: 'gemini-4-neon', credentialTier: 'paid', speed: 'fast', history: [{ role: 'user', content: 'hi' }], tools: { functions: [{ name: 'lookup', description: 'x', parameters: { type: 'object', properties: {} } }] }, onFunctionCall: async () => '42' }));
  assert.equal(sent.length, 2);
  for (const s of sent) assert.equal(s.body.service_tier, 'priority');
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini_bill_follows_the_reply_and_says_a_downgrade', sourceRef: 'geminiInteractionsEngine askedTier → geminiSettlement' }, async () => {
  for (const model of ['gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen']) {
    // Gemini rates are dated: the standard figure comes from the same resolver the settlement reads.
    const p = exactTextPrice('gemini', model, { inputTokens: 1000 })!, std = (p.input + p.output) / 1000;
    const ran = await gemini(model, 'fast', 'priority');
    near(ran.receipt.usd, std * 1.8, `${model} priority`); assert.equal(ran.receipt.confidence, 'derived'); assert.equal(ran.activity.filter(a => a.name === 'Priority was full').length, 0);
    const down = await gemini(model, 'fast', 'standard');
    near(down.receipt.usd, std, `${model} downgraded`);
    assert.equal(down.activity.filter(a => a.name === 'Priority was full').length, 1, 'the downgrade is said');
    const unsaid = await gemini(model, 'fast');
    near(unsaid.costUsd, std * 1.8, `${model} unsaid`);
    const plain = await gemini(model, undefined);
    near(plain.receipt.usd, std, `${model} standard`); assert.equal(plain.receipt.confidence, 'derived');
  }
});

await provesAsync({ ...C, id: 'v68812.s2a.gemini_unsaid_tier_is_priced_as_asked', sourceRef: 'geminiInteractionsEngine askedTier → InteractionsResult.usageReceipt' }, async () => {
  const p = exactTextPrice('gemini', 'gemini-4-neon', { inputTokens: 1000 })!;
  const unsaid = await gemini('gemini-4-neon', 'fast');
  assert.equal(unsaid.receipt.confidence, 'derived');
  near(unsaid.receipt.usd, (p.input + p.output) / 1000 * 1.8, 'the receipt carries the price asked for, never the cheaper tier');
});

await provesAsync({ ...C, id: 'v68812.s2a.tias_paid_fast_reaches_both_engines', sourceRef: 'brains/paidBrain.ts paidGenerate → sendClaudeMessage and geminiTurn' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true); saveGeminiKeyTier('paid');
  try {
    for (const [model, field, value] of [['claude-opus-5-5', 'speed', 'fast'], ['gemini-4-hydrogen', 'service_tier', 'priority']] as const) for (const fast of [true, false]) {
      setPaidChoice({ model, level: paidModelOf(model)!.defaultLevel, maxOutput: 1024, fast });
      const reply = () => model.startsWith('claude') ? stream([{ type: 'message_start', message: { usage: { input_tokens: 10, output_tokens: 0 } } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 2 } }, { type: 'message_stop' }]) : interaction();
      const { sent } = await onWire(reply, async () => { await (await paidGenerate({ requestId: `req-${model}-${fast}`, messages: [{ role: 'user', content: 'Why is my mix muddy?' }] })).text(); });
      assert.equal(sent.length, 1, model);
      assert.equal(sent[0]!.body[field], fast ? value : undefined, `${model} fast ${fast}`);
    }
  } finally { resetPaidBrainForTests(); setPaidBrainAllowed(false); }
});

await provesAsync({ ...C, evidence: 'production-behavior', id: 'v68812.s2a.hub_admits_speed_per_model_with_a_reason_when_dropped', sourceRef: 'hubModelContract.resolveHubRequest → fastModeOf' }, async () => {
  for (const [p, m] of [['anthropic', 'claude-opus-5-5'], ['openai', 'gpt-6.1-sol'], ['openai', 'gpt-6.2-sol'], ['gemini', 'gemini-4-carbon'], ['xai', 'grok-4.7']] as const) assert.equal(resolveHubRequest(p, m, { speed: 'fast' }).admitted.speed, 'fast', m);
  for (const [p, m] of [['anthropic', 'claude-opus-5-6'], ['openai', 'gpt-6.1-terra'], ['gemini', 'gemini-4-argon'], ['xai', 'grok-4.20']] as const) {
    const r = resolveHubRequest(p, m, { speed: 'fast' });
    assert.equal(r.admitted.speed, undefined, m); assert.ok(r.dropped.find(d => d.field === 'speed')!.reason.length > 0, `${m} says why`);
  }
});

finishEvidenceSuite('v6.8.8.12 s2A Gate A2: fast mode on the wire and the bill');
