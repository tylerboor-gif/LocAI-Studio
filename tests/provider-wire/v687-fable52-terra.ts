// v6.8.7 — Claude Fable 5.2 (Anthropic) and GPT-6.1 Terra (OpenAI): request shape and settlement on the real senders, scripted wire, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { sendChatMessage } from '../../src/utils/api';
import { exactTextPrice, exactRates, exactCostUsd } from '../../src/utils/exactPricing';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const FABLE = 'claude-fable-5-2';
const SHOWN = { type: 'adaptive', display: 'summarized' };
const TERRA = 'gpt-6.1-terra';
const original = globalThis.fetch;
const enc = new TextEncoder();
const lines = (events: unknown[]) => events.map(e => `data: ${JSON.stringify(e)}\n\n`).join('');

/* ── Anthropic ── */
const claudeBodies: any[] = [];
let claudeUsage: any = { input_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
function claudeWire() {
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => {
    claudeBodies.push(JSON.parse(String(init?.body)));
    const events = [{ type: 'message_start', message: { usage: claudeUsage } },
      { type: 'content_block_start', index: 0, content_block: { type: 'thinking' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'thinking_delta', thinking: 'private' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'signature_delta', signature: 'fixture-sig' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 1, delta: { type: 'text_delta', text: 'Answer.' } },
      { type: 'content_block_stop', index: 1 },
      { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }, { type: 'message_stop' }];
    return new Response(lines(events), { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
}
async function claude(extra: Record<string, unknown> = {}, msgs: any = [{ role: 'user', content: 'Hello.' }]) {
  let result: any; let text = '';
  await sendClaudeMessage('fixture', msgs, { model: FABLE, systemPrompt: 'Be brief.', maxTokens: 4000, temperature: .7, effort: 'high', trace: { surface: 'v687-fable-fixture' }, ...extra } as never, d => text += d, () => {}, r => result = r);
  assert.equal(text, 'Answer.');
  return result;
}

try {
  claudeWire();
  await provesAsync({ claim: 'v687.fable52.wire', id: 'v687.fable52.request_shape', evidence: ['wire-request', 'production-callsite'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
    const r = await claude();
    const b = claudeBodies.at(-1);
    assert.equal(b.model, FABLE);
    for (const f of ['temperature', 'top_p', 'top_k', 'output_config']) assert.equal(f in b, false, `${f} must not be sent at the default effort`);
    assert.deepEqual(b.thinking, SHOWN, 'adaptive, sent for its summary alone (v6.8.8.12)');
    // effort only when not the default 'high'
    for (const effort of ['low', 'medium', 'extra', 'max']) {
      await claude({ effort });
      const e = claudeBodies.at(-1);
      assert.equal(e.output_config?.effort, effort === 'extra' ? 'xhigh' : effort);
      for (const f of ['temperature', 'top_p', 'top_k']) assert.equal(f in e, false, f);
      assert.deepEqual(e.thinking, SHOWN);
    }
    await claude({ effort: 'high' }); assert.equal('output_config' in claudeBodies.at(-1), false);
    // tools: only auto, never forced
    await claude({ clientTools: [{ name: 'fixture_read', description: 'Read', parameters: { type: 'object', properties: {} } }] });
    const t = claudeBodies.at(-1);
    assert.ok(t.tools.some((x: any) => x.name === 'fixture_read'));
    assert.equal(t.tool_choice?.type ?? 'auto', 'auto', 'forced tool_choice is a 400 on this model');
    assert.ok(!JSON.stringify(t).includes('"type":"any"') && !JSON.stringify(t.tool_choice ?? {}).includes('"name"'));
    // history: only text/image parts are sent; no thinking block is replayed from a previous turn
    await claude({}, [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }]);
    assert.ok(!JSON.stringify(claudeBodies.at(-1).messages).includes('thinking'), 'thinking blocks are never replayed across turns');
    assert.ok(r.receipt);
  });

  await provesAsync({ claim: 'v687.fable52.wire', id: 'v687.fable52.settlement_and_cache', evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.claudeCost + contract rates' }, async () => {
    claudeUsage = { input_tokens: 1_000_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const r = await claude();
    // 1M input at $8 + 1000 output at $40/M = 8.04
    assert.ok(Math.abs(r.receipt.usd - 8.04) < 1e-9, `got ${r.receipt.usd}`);
    claudeUsage = { input_tokens: 0, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 0 };
    const c = await claude();
    assert.ok(Math.abs(c.receipt.usd - 0.24) < 1e-9, `cache read $0.20/M + 1000 output; got ${c.receipt.usd}`);
    // v6.8.8.12 s2A: Fable 5.2's fast mode is offered (first-party page read 2026-12-23): sent when asked, billed at $16 / $80.
    claudeUsage = { input_tokens: 1_000_000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const f = await claude({ speed: 'fast' });
    assert.equal(claudeBodies.at(-1).speed, 'fast');
    assert.ok(Math.abs(f.receipt.usd - 16.08) < 1e-9, `fast: got ${f.receipt.usd}`);
    await claude();
    assert.equal('speed' in claudeBodies.at(-1), false, 'and never unasked');
  });
} finally { globalThis.fetch = original; }

/* ── OpenAI Terra ── */
const bodies: any[] = [];
const sse = (events: unknown[]) => { let i = 0; return new ReadableStream<Uint8Array>({ pull(c) { if (i < events.length) c.enqueue(enc.encode(`data: ${JSON.stringify(events[i++])}\n\n`)); else c.close(); } }); };
async function terra(effort: string | undefined, inputTokens = 1000) {
  const done: any[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    bodies.push(JSON.parse(String(init.body)));
    return new Response(sse([{ type: 'response.output_text.delta', delta: 'ok' }, { type: 'response.completed', response: { usage: { input_tokens: inputTokens, output_tokens: 1000 } } }]), { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { await sendChatMessage('k', [{ role: 'user', content: 'hi' }], { model: TERRA, apiBase: '/openai', maxTokens: 4000, temperature: 0.7, reasoningEffort: effort, appTools: [{ type: 'function', name: 'read_fixture', parameters: { type: 'object', properties: {} } }] } as never, () => {}, () => {}, u => done.push(u)); }
  finally { globalThis.fetch = original; }
  return done;
}

await provesAsync({ claim: 'v687.terra.wire', id: 'v687.terra.request_shape', evidence: ['wire-request', 'production-callsite'], sourceRef: 'api.sendChatViaResponses + modelConfiguration' }, async () => {
  for (const effort of ['low', 'medium', 'high', 'extra', 'max']) {
    await terra(effort);
    const b = bodies.at(-1);
    assert.deepEqual(b.reasoning, { effort: effort === 'extra' ? 'xhigh' : effort }, effort);
    for (const f of ['temperature', 'top_p', 'logprobs', 'top_logprobs']) assert.equal(f in b, false, `${effort}: ${f}`);
  }
  await terra('none');
  const n = bodies.at(-1);
  assert.deepEqual(n.reasoning, { effort: 'none' }, 'none is legal for Terra and is stated explicitly (omitting it would fall back to medium)');
  for (const f of ['temperature', 'top_p', 'logprobs', 'top_logprobs']) assert.equal(f in n, false, `none: ${f} (temperature is unconfirmed for this model)`);
  await terra(undefined);
  assert.equal('temperature' in bodies.at(-1), false);
});

await provesAsync({ claim: 'v687.terra.wire', id: 'v687.terra.long_context_boundary_pricing', evidence: ['wire-request', 'production-behavior'], sourceRef: 'exactPricing.exactRates + canonicalTextRates + sendChatMessage settlement' }, async () => {
  const base = exactRates('openai', TERRA, 272_000)!; const long = exactRates('openai', TERRA, 272_001)!;
  assert.ok(base.ok && long.ok); if (!base.ok || !long.ok) return;
  assert.deepEqual([base.rates.input, base.rates.cachedInput, base.rates.cacheWrite, base.rates.output], [1, .05, 1.25, 5]);
  assert.deepEqual([long.rates.input, long.rates.cachedInput, long.rates.cacheWrite, long.rates.output], [2, .10, 2.5, 7.5]);
  const p = exactTextPrice('openai', TERRA, { inputTokens: 272_000 })!; const pl = exactTextPrice('openai', TERRA, { inputTokens: 272_001 })!;
  assert.deepEqual([p.input, p.output, p.cachedInput], [1, 5, .05]);
  assert.deepEqual([pl.input, pl.output, pl.cachedInput], [2, 7.5, .1]);
  // Whole request is re-priced above the threshold.
  assert.equal(exactCostUsd(long.rates, { inputTokens: 272_001, cachedInputTokens: 0, cacheWriteTokens: 0, outputTokens: 1000 }), +(272_001 * 2 / 1e6 + 1000 * 7.5 / 1e6).toFixed(10));
  // Settlement path (provider usage → receipt/cost).
  const [a] = await terra('medium', 272_000); const [b] = await terra('medium', 272_001);
  assert.ok(Math.abs(a.cost - (272_000 * 1 + 1000 * 5) / 1e6) < 1e-9, `at 272,000 the base rate applies; got ${a.cost}`);
  assert.ok(Math.abs(b.cost - (272_001 * 2 + 1000 * 7.5) / 1e6) < 1e-9, `above 272,000 the long rate applies to the whole request; got ${b.cost}`);
});

finishEvidenceSuite('v6.8.7 — Claude Fable 5.2 and GPT-6.1 Terra wire');
