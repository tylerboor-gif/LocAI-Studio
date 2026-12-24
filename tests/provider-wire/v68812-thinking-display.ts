// v6.8.8.12 session 1, Gate 0 (0.1): adaptive thinking asks for its summary, and effort is left out only when it is the
// model's own default. Real sendClaudeMessage and real paidGenerate; the stand-in is `fetch` alone, with a scripted SSE
// stream, and every assertion about a request is on the body handed to it. Made-up key and words, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { exactContractFor } from '../../src/data/exactModelContracts';
import { paidGenerate, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const SHOWN = { type: 'adaptive', display: 'summarized' };
const ev = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const start = ev('message_start', { message: { usage: { input_tokens: 10, output_tokens: 0 } } });
const block = (index: number, content_block: unknown, ...deltas: unknown[]) =>
  ev('content_block_start', { index, content_block }) + deltas.map(delta => ev('content_block_delta', { index, delta })).join('') + ev('content_block_stop', { index });
const end = (stop: string) => ev('message_delta', { delta: { stop_reason: stop }, usage: { output_tokens: 8 } }) + ev('message_stop');
const thinkingBlock = block(0, { type: 'thinking', thinking: '', signature: '' },
  { type: 'thinking_delta', thinking: 'Weighing the low mids. ' }, { type: 'thinking_delta', thinking: 'Then the bass.' }, { type: 'signature_delta', signature: 'SIG-SUMMARY' });
const answer = start + block(0, { type: 'text', text: '' }, { type: 'text_delta', text: 'Done.' }) + end('end_turn');

async function onWire<T>(rounds: string[], run: () => Promise<T>): Promise<{ bodies: any[]; out: T }> {
  const original = globalThis.fetch; const bodies: any[] = []; let i = 0;
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)));
    return new Response(rounds[Math.min(i++, rounds.length - 1)], { headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try { return { bodies, out: await run() }; } finally { globalThis.fetch = original; }
}
let conversation = 0;
async function body(model: string, opts: Record<string, unknown> = {}, messages: Array<{ role: string; content: string }> = [{ role: 'user', content: 'Hello.' }]) {
  const { bodies } = await onWire([answer], () => sendClaudeMessage('made-up-key', messages, { model, systemPrompt: 'Be brief.', maxTokens: 4000, temperature: 0.7, conversationKey: `v68812-${++conversation}`, ...opts } as never, () => {}, () => {}, () => {}));
  assert.equal(bodies.length, 1);
  return bodies[0];
}

await provesAsync({ ...C, id: 'v68812.g0.every_adaptive_request_asks_for_the_summary', sourceRef: 'anthropic.ts ADAPTIVE_THINKING, sendClaudeMessage' }, async () => {
  resetBetweenToolsLock();
  // Models that always think used to get no field at all.
  for (const model of ['claude-opus-5-5', 'claude-fable-5-2', 'claude-fable-5-1', 'claude-fable-5']) {
    for (const thinkingMode of [undefined, 'off', 'adaptive', 'budget']) {
      assert.deepEqual((await body(model, thinkingMode ? { thinkingMode } : {})).thinking, SHOWN, `${model}, mode ${thinkingMode ?? 'unset'}`);
    }
  }
  for (const model of ['claude-sonnet-5-5', 'claude-sonnet-5', 'claude-opus-5', 'claude-haiku-5-5', 'claude-opus-4-8']) {
    assert.deepEqual((await body(model, { thinkingMode: 'adaptive' })).thinking, SHOWN, model);
  }
  assert.deepEqual((await body('claude-opus-4-8', { thinkingMode: 'budget', thinkingBudget: 2048 })).thinking, SHOWN, 'a budget asked of a model without one becomes adaptive');
  // Sonnet 5.5 off at xhigh, and after an effort change in a locked conversation: both fall to adaptive.
  assert.deepEqual((await body('claude-sonnet-5-5', { thinkingMode: 'off', effort: 'extra' })).thinking, SHOWN);
  const later = [{ role: 'user', content: 'a' }, { role: 'assistant', content: 'b' }, { role: 'user', content: 'c' }];
  await body('claude-sonnet-5-5', { thinkingMode: 'off', effort: 'low', conversationKey: 'v68812-lock' });
  assert.deepEqual((await body('claude-sonnet-5-5', { thinkingMode: 'off', effort: 'high', conversationKey: 'v68812-lock' }, later)).thinking, SHOWN);
});

await provesAsync({ ...C, id: 'v68812.g0.between_tools_disabled_and_a_fixed_budget_carry_no_display', sourceRef: 'anthropic.ts sendClaudeMessage' }, async () => {
  resetBetweenToolsLock();
  assert.deepEqual((await body('claude-sonnet-5-5', { thinkingMode: 'off', effort: 'medium' })).thinking, { type: 'between_tools' });
  assert.deepEqual((await body('claude-sonnet-5', { thinkingMode: 'off', effort: 'medium' })).thinking, { type: 'disabled' });
  assert.deepEqual((await body('claude-haiku-4-5-20251001', { thinkingMode: 'budget', thinkingBudget: 2048 })).thinking, { type: 'enabled', budget_tokens: 2048 });
});

await provesAsync({ ...C, id: 'v68812.g0.effort_is_left_out_only_when_it_is_the_models_own_default', sourceRef: 'anthropic.ts sendClaudeMessage output_config; data/exactModelContracts defaultEffort' }, async () => {
  const DEFAULTS: Record<string, string> = { 'claude-opus-5-5': 'medium', 'claude-haiku-5-5': 'medium', 'claude-sonnet-5-5': 'high', 'claude-fable-5-2': 'high', 'claude-sonnet-5': 'high' };
  for (const [model, own] of Object.entries(DEFAULTS)) {
    assert.equal(exactContractFor('anthropic', model)?.defaultEffort ?? 'high', own, `${model}: the default this proof assumes`);
    for (const effort of ['low', 'medium', 'high', 'max']) {
      const b = await body(model, { thinkingMode: 'adaptive', effort });
      assert.deepEqual(b.output_config, effort === own ? undefined : { effort }, `${model} at ${effort}`);
    }
  }
});

await provesAsync({ ...C, id: 'v68812.g0.tias_paid_opus_turn_at_high_asks_high_and_streams_thought_frames', sourceRef: 'brains/paidBrain.ts paidGenerate → anthropic.ts sendClaudeMessage → thought frames' }, async () => {
  resetPaidBrainForTests(); setPaidKeysForTests(p => (p === 'anthropic' ? 'made-up-claude-key' : ''));
  setPaidBrainAllowed(true); setPaidChoice({ model: 'claude-opus-5-5', level: 'high', maxOutput: 4096 });
  try {
    const stream = start + thinkingBlock + block(1, { type: 'text', text: '' }, { type: 'text_delta', text: 'Cut around 300 Hz.' }) + end('end_turn');
    const { bodies, out } = await onWire([stream], async () => {
      const res = await paidGenerate({ requestId: 'req-thought', messages: [{ role: 'system', content: 'You are TIA.' }, { role: 'user', content: 'Why does my mix sound muddy?' }] });
      assert.equal(res.status, 200);
      return (await res.text()).split('\n').filter(Boolean).map(l => JSON.parse(l));
    });
    assert.equal(bodies.length, 1);
    assert.equal(bodies[0].model, 'claude-opus-5-5');
    assert.deepEqual(bodies[0].thinking, SHOWN);
    assert.deepEqual(bodies[0].output_config, { effort: 'high' });
    assert.deepEqual(out.filter(l => l.type === 'thought').map(l => l.text), ['Weighing the low mids. ', 'Then the bass.']);
    assert.equal(out.filter(l => l.type === 'text').map(l => l.text).join(''), 'Cut around 300 Hz.', 'thought is never part of the answer');
    assert.equal(out.at(-1).type, 'completed');
  } finally { resetPaidBrainForTests(); setPaidBrainAllowed(false); }
});

await provesAsync({ ...C, id: 'v68812.g0.a_signed_thinking_block_with_summary_text_is_replayed_unchanged', sourceRef: 'anthropic.ts sendClaudeMessage closeBlock → tool loop' }, async () => {
  const toolRound = start + thinkingBlock + block(1, { type: 'tool_use', id: 'tu1', name: 'lookup', input: {} }, { type: 'input_json_delta', partial_json: '{"q":"x"}' }) + end('tool_use');
  const thoughts: string[] = [];
  const { bodies } = await onWire([toolRound, answer], () => sendClaudeMessage('made-up-key', [{ role: 'user', content: 'Look it up.' }], {
    model: 'claude-opus-5-5', systemPrompt: '', maxTokens: 4000, temperature: 0.7, onThinking: (t: string) => thoughts.push(t),
    clientTools: [{ name: 'lookup', description: 'Look a fact up.', parameters: { type: 'object', properties: { q: { type: 'string' } } } }], onClientTool: async () => 'fact: 42',
  } as never, () => {}, () => {}, () => {}));
  assert.equal(bodies.length, 2);
  for (const b of bodies) assert.deepEqual(b.thinking, SHOWN);
  const echoed = bodies[1].messages.find((m: any) => m.role === 'assistant').content;
  assert.deepEqual(echoed[0], { type: 'thinking', thinking: 'Weighing the low mids. Then the bass.', signature: 'SIG-SUMMARY' });
  assert.equal(thoughts.join(''), echoed[0].thinking);
});

finishEvidenceSuite('v6.8.8.12 s1 Gate 0: the thinking summary is asked for, and effort is left out only at the model\'s own default');
