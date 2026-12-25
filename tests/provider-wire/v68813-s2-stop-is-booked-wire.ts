// v6.8.8.13 session 2, Gate C2 (wire): a turn stopped after its request left carries what it cost, once, on the error that
// ended it, and its trace row says so. Real sendClaudeMessage, sendChatMessage, runInteractions and the DeepSeek sender; the
// stand-in is `fetch` alone, whose streamed body breaks on abort the way a real one does. Made-up keys, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendClaudeMessage, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { sendChatMessage } from '../../src/utils/api';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { makeDeepSeekSender } from '../../src/utils/senders';
import { takeInterruptedUsage } from '../../src/utils/inferenceBroker';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);
const enc = new TextEncoder();
const frame = (e: unknown) => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`;
const aborted = () => new DOMException('This operation was aborted', 'AbortError');

/** A reply that delivers `chunks` and then stays open; once the reader has taken them all, `stop` is pressed. */
function hanging(chunks: string[], signal: AbortSignal, stop: () => void, type = 'text/event-stream'): Response {
  let i = 0;
  return new Response(new ReadableStream<Uint8Array>({
    start(c) { signal.addEventListener('abort', () => c.error(aborted())); },
    pull(c) { if (i < chunks.length) c.enqueue(enc.encode(chunks[i++]!)); else setTimeout(stop, 0); },
  }, { highWaterMark: 0 }), { headers: { 'content-type': type } });
}
const whole = (events: unknown[]) => new Response(events.map(frame).join(''), { headers: { 'content-type': 'text/event-stream' } });

type Ran = { error: unknown; receipt: UsageReceipt | undefined; second: UsageReceipt | undefined; statuses: string[]; sent: number; done: number; text: string };
async function ran(reply: (n: number, signal: AbortSignal, stop: () => void) => Response | Promise<Response>, run: (signal: AbortSignal, chunk: (t: string) => void, done: () => void) => Promise<unknown>, before?: (ac: AbortController) => void): Promise<Ran> {
  const original = globalThis.fetch, ac = new AbortController(), seen = new Set(getRequestTrace().map(r => r.id));
  let sent = 0, done = 0, text = '';
  globalThis.fetch = (async (_u: unknown, init?: RequestInit) => reply(sent++, init!.signal!, () => ac.abort())) as typeof fetch;
  let error: unknown;
  try { before?.(ac); await run(ac.signal, t => { text += t; }, () => { done += 1; }); }
  catch (e) { error = e; }
  finally { globalThis.fetch = original; }
  assert.ok(error, `the stopped turn must end in an error, not finish quietly (onDone ran ${done} time(s), said ${JSON.stringify(text)})`);
  const receipt = takeInterruptedUsage(error), second = takeInterruptedUsage(error);
  return { error, receipt, second, statuses: getRequestTrace().filter(r => !seen.has(r.id)).map(r => r.status), sent, done, text };
}
function carriesOne(r: Ran, statuses: string[], what: string) {
  assert.ok(r.receipt, `${what}: the error carries the receipt of the request that left`);
  assert.equal(r.second, undefined, `${what}: taking it removes it, so a turn is booked once`);
  assert.equal(r.done, 0, `${what}: a stopped turn must not also report as finished`);
  assert.deepEqual([...r.statuses].sort(), [...statuses].sort(), `${what}: every trace row is settled; the stopped one is 'aborted', never pending or ok`);
}

/* ── Claude: claude-sonnet-5-6 is $2 in, $10 out, cache read 0.05x, 5-minute write 1.25x ── */
let conversation = 0;
const claude = (tool = false) => (signal: AbortSignal, chunk: (t: string) => void, done: () => void) => {
  resetBetweenToolsLock();
  return sendClaudeMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: 'claude-sonnet-5-6', systemPrompt: '', maxTokens: 4000, temperature: 1, conversationKey: `c2-${++conversation}`,
    ...(tool ? { clientTools: [{ name: 'lookup', description: 'Look up.', parameters: { type: 'object', properties: {} } }], onClientTool: async () => '42' } : {}) } as never, chunk, () => {}, done, signal);
};
const started = (u: Record<string, number>) => ({ type: 'message_start', message: { usage: u } });
const words = (t: string) => [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } }];
const CACHED = { input_tokens: 100_000, cache_read_input_tokens: 200_000, cache_creation_input_tokens: 40_000, output_tokens: 1 };
const CACHED_USD = (100_000 * 2 + 200_000 * 0.1 + 40_000 * 2.5) / 1e6;

await provesAsync({ ...C, id: 'v68813.s2.claude_stop_prices_what_was_counted', sourceRef: 'anthropic.ts sendClaudeMessage catch -> carryInterruptedUsage' }, async () => {
  const r = await ran((_n, signal, stop) => hanging([started(CACHED), ...words('Half an ans')].map(frame), signal, stop), claude());
  carriesOne(r, ['aborted'], 'Claude');
  assert.equal(r.text, 'Half an ans');
  assert.equal(r.receipt!.confidence, 'unknown', 'output was never reported, so the total is not known');
  assert.equal(r.receipt!.usd, undefined, 'no total may be claimed');
  near(r.receipt!.billing?.knownSubtotalUsd, CACHED_USD, 'fresh input, cache read and cache write are priced');
  assert.equal(r.receipt!.inputTokens, 340_000);
});

await provesAsync({ ...C, id: 'v68813.s2.claude_stop_after_usage_is_a_full_price', sourceRef: 'anthropic.ts reading.now.soFar (message_delta seen)' }, async () => {
  const events = [started(CACHED), ...words('All of it'), { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }];
  const r = await ran((_n, signal, stop) => hanging(events.map(frame), signal, stop), claude());
  carriesOne(r, ['aborted'], 'Claude after message_delta');
  assert.equal(r.receipt!.confidence, 'derived', 'Claude had counted input and output');
  near(r.receipt!.usd, CACHED_USD + 1000 * 10 / 1e6, 'the whole price');
});

await provesAsync({ ...C, id: 'v68813.s2.claude_stop_in_round_two_keeps_round_one', sourceRef: 'anthropic.ts tool loop receipts + the interrupted one' }, async () => {
  const round1 = [started({ input_tokens: 1000, output_tokens: 1 }), { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'tu1', name: 'lookup', input: {} } }, { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{}' } },
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 500 } }, { type: 'message_stop' }];
  const r = await ran((n, signal, stop) => n === 0 ? whole(round1) : hanging([started({ input_tokens: 2000, output_tokens: 1 }), ...words('so far')].map(frame), signal, stop), claude(true));
  assert.equal(r.sent, 2);
  carriesOne(r, ['ok', 'aborted'], 'Claude round 2');
  near(r.receipt!.billing?.knownSubtotalUsd, (1000 * 2 + 500 * 10 + 2000 * 2) / 1e6, 'round 1 whole plus round 2 input');
  assert.equal(r.receipt!.confidence, 'unknown');
  assert.equal(r.receipt!.economicRequestIds?.length, 2, 'both requests are on the receipt');
});

/* ── chat completions (Kimi) ── */
const kimi = (signal: AbortSignal, chunk: (t: string) => void, done: () => void) =>
  sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: 'kimi-k3', apiBase: '/kimi', systemPrompt: '', temperature: 1, maxTokens: 500 } as never, chunk, () => {}, done, signal);

await provesAsync({ ...C, id: 'v68813.s2.chat_completions_stop_is_unresolved', sourceRef: 'api.ts sendChatMessage stream catch' }, async () => {
  const r = await ran((_n, signal, stop) => hanging([frame({ choices: [{ delta: { content: 'Part of' } }] })], signal, stop), kimi);
  carriesOne(r, ['aborted'], 'Kimi');
  assert.equal(r.text, 'Part of');
  assert.equal(r.receipt!.confidence, 'unknown');
  assert.equal(r.receipt!.usd, undefined, 'nothing was counted, so no price, and not $0');
  assert.equal(r.receipt!.billing?.knownSubtotalUsd, undefined);
});

await provesAsync({ ...C, id: 'v68813.s2.chat_completions_stop_prices_reported_usage', sourceRef: 'api.ts sendChatMessage stream catch, usage already seen' }, async () => {
  const r = await ran((_n, signal, stop) => hanging([frame({ choices: [{ delta: { content: 'x' } }] }), frame({ choices: [], usage: { prompt_tokens: 100_000, completion_tokens: 2000 } })], signal, stop), kimi);
  carriesOne(r, ['aborted'], 'Kimi with usage');
  assert.ok((r.receipt!.billing?.knownSubtotalUsd ?? 0) > 0, 'what the provider counted is priced');
  assert.equal(r.receipt!.confidence, 'unknown');
  assert.equal(r.receipt!.inputTokens, 100_000);
});

/* ── Gemini Interactions ── */
const gemini = (tool = false) => (signal: AbortSignal, chunk: (t: string) => void, done: () => void) =>
  runInteractions({ key: 'made-up-key', model: 'gemini-3.5-flash', credentialTier: 'paid', history: [{ role: 'user', content: 'hi' }], signal, stream: true, onChunk: chunk,
    ...(tool ? { tools: { functions: [{ name: 'lookup', description: 'x', parameters: { type: 'object', properties: {} } }] }, onFunctionCall: async () => '42' } : {}) } as never).then(done);
const geminiStart = [{ event_type: 'interaction.created', interaction: { id: 'int-1', model: 'gemini-3.5-flash', status: 'in_progress' } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'Gem part' } }];

await provesAsync({ ...C, id: 'v68813.s2.gemini_stop_is_unresolved', sourceRef: 'geminiInteractionsEngine.ts runInteractions read catch' }, async () => {
  const r = await ran((_n, signal, stop) => hanging(geminiStart.map(frame), signal, stop), gemini());
  carriesOne(r, ['aborted'], 'Gemini');
  assert.equal(r.text, 'Gem part');
  assert.equal(r.receipt!.confidence, 'unknown');
  assert.equal(r.receipt!.usd, undefined);
});

await provesAsync({ ...C, id: 'v68813.s2.gemini_stop_in_round_two_keeps_round_one', sourceRef: 'geminiInteractionsEngine.ts outer carryInterruptedUsage' }, async () => {
  const call = { id: 'int-1', status: 'requires_action', steps: [{ type: 'function_call', id: 'f1', name: 'lookup', arguments: {} }], usage: { total_input_tokens: 1000, total_output_tokens: 1000 } };
  const round1 = [{ event_type: 'interaction.created', interaction: { id: 'int-1', model: 'gemini-3.5-flash', status: 'in_progress' } }, { event_type: 'step.start', index: 0, step: call.steps[0] }, { event_type: 'step.stop', index: 0 }, { event_type: 'interaction.completed', interaction: call }];
  const r = await ran((n, signal, stop) => n === 0 ? whole(round1) : hanging(geminiStart.map(frame), signal, stop), gemini(true));
  assert.equal(r.sent, 2);
  carriesOne(r, ['ok', 'aborted'], 'Gemini round 2');
  assert.ok((r.receipt!.billing?.knownSubtotalUsd ?? 0) > 0, 'round 1 was counted and stays priced');
  assert.equal(r.receipt!.confidence, 'unknown');
});

/* ── DeepSeek (one-shot rounds: the body is what is being read when Stop lands) ── */
const deepseek = (tool = false) => (signal: AbortSignal, chunk: (t: string) => void, done: () => void) =>
  makeDeepSeekSender()('made-up-key', [{ role: 'user', content: 'hi' }], { model: 'deepseek-v4-pro', systemPrompt: '', temperature: 1, maxTokens: 500,
    ...(tool ? { appTools: [{ type: 'function', name: 'lookup', parameters: { type: 'object', properties: {} } }], onClientTool: async () => '42' } : {}) } as never, chunk, () => {}, done, signal);

await provesAsync({ ...C, id: 'v68813.s2.deepseek_stop_while_reading_is_unresolved', sourceRef: 'senders.ts makeDeepSeekSender round read' }, async () => {
  const r = await ran((_n, signal, stop) => hanging(['{"id":"r1",'], signal, stop, 'application/json'), deepseek());
  carriesOne(r, ['aborted'], 'DeepSeek');
  assert.equal(r.receipt!.confidence, 'unknown');
  assert.equal(r.receipt!.usd, undefined);
});

await provesAsync({ ...C, id: 'v68813.s2.deepseek_stop_in_round_two_keeps_round_one', sourceRef: 'senders.ts makeDeepSeekSender carryInterruptedUsage(roundReceipts)' }, async () => {
  const round1 = () => new Response(JSON.stringify({ id: 'r1', status: 'completed', output: [{ type: 'function_call', call_id: 'c1', name: 'lookup', arguments: '{}' }], usage: { input_tokens: 1000, output_tokens: 1000 } }), { headers: { 'content-type': 'application/json' } });
  const r = await ran((n, signal, stop) => n === 0 ? round1() : hanging(['{"id":"r2",'], signal, stop, 'application/json'), deepseek(true));
  assert.equal(r.sent, 2);
  carriesOne(r, ['ok', 'aborted'], 'DeepSeek round 2');
  assert.ok((r.receipt!.billing?.knownSubtotalUsd ?? 0) > 0, 'round 1 was counted and stays priced');
  assert.equal(r.receipt!.confidence, 'unknown');
});

/* ── before any reply, and before the request left ── */
const ROUTES = [['Claude', claude()], ['Kimi', kimi], ['Gemini', gemini()], ['DeepSeek', deepseek()]] as const;

await provesAsync({ ...C, id: 'v68813.s2.stop_before_any_response_is_unresolved', sourceRef: 'inferenceBroker.ts inferenceFetch network catch' }, async () => {
  for (const [name, run] of ROUTES) {
    const r = await ran((_n, signal, stop) => new Promise<Response>((_ok, fail) => { signal.addEventListener('abort', () => fail(aborted())); setTimeout(stop, 0); }), run);
    assert.equal(r.sent, 1, `${name}: the request left`);
    carriesOne(r, ['aborted'], `${name} before a response`);
    assert.equal(r.receipt!.confidence, 'unknown', name);
    assert.equal(r.receipt!.usd, undefined, name);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.nothing_sent_nothing_owed', sourceRef: 'inferenceFetch pre-dispatch exits' }, async () => {
  for (const [name, run] of ROUTES) {
    const r = await ran(() => { throw new Error('the request must not leave'); }, run, ac => ac.abort());
    assert.equal(r.sent, 0, `${name}: stopped before dispatch`);
    assert.equal(r.receipt, undefined, `${name}: nothing left, so there is nothing to book`);
    assert.ok(!r.statuses.includes('ok') && !r.statuses.includes('pending'), `${name}: ${r.statuses}`);
  }
  const refused = await ran(() => { throw new Error('the request must not leave'); }, (signal, chunk, done) =>
    sendChatMessage('made-up-key', [{ role: 'user', content: 'hi' }], { model: 'kimi-k3', apiBase: '/kimi', systemPrompt: '', temperature: 1, maxTokens: 500, trace: { budget: { id: 'c2-tiny', ceilingUsd: 0.000001 } } } as never, chunk, () => {}, done, signal));
  assert.equal(refused.sent, 0, 'the ceiling refused it');
  assert.equal(refused.receipt, undefined, 'a refused request carries no cost');
});

finishEvidenceSuite('v6.8.8.13 s2 Gate C2: a stopped turn is booked (wire)');
