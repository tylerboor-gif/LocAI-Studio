// v6.8.5.1 #62 — "No tool call found for function call output with call_id=…" on a GPT Roundtable seat. Mechanism
// reproduced at the wire: Interact, Projects and every Roundtable/Hub seat shared ONE pendingToolCalls ref. The Roundtable
// loop keeps file tools attached on its last continuation, so a seat that asked again at the ceiling left its call ids
// in the shared ref; the next Responses seat collected them as its own and answered them under its own
// previous_response_id — exactly the call_id the provider has never seen. Fixed by giving each turn its own call list;
// the leftover call is shown as unavailable at the ceiling. Whether this is what happened in the owner's sprint needs
// that run's export or trace. The provider edge is replayed, emulating the documented validation; $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { classifyFinishReason, shouldRecoverSeat } from '../../src/utils/hubRecovery';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

type Wire = { url: string; body: Record<string, any> };
const wires: Wire[] = [];
const issued = new Map<string, string[]>(); // response id → call ids that response asked for
let script: Array<(w: Wire) => { id: string; calls?: string[]; text?: string; incomplete?: string }> = [];
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  const w = { url: String(url), body: JSON.parse(String(init?.body ?? '{}')) }; wires.push(w);
  assert.match(w.url, /\/responses$/, 'every seat here is on the Responses path (file tools with a reasoning effort; Qwen3.8-Max by contract)');
  // The provider's documented check: an output must answer a call that the chained response actually issued.
  for (const item of Array.isArray(w.body.input) ? w.body.input : []) {
    if (item?.type === 'function_call_output' && w.body.previous_response_id && !(issued.get(w.body.previous_response_id) ?? []).includes(item.call_id))
      return new Response(JSON.stringify({ error: { message: `No tool call found for function call output with call_id ${item.call_id}.`, type: 'invalid_request_error' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  }
  const next = script.shift(); assert.ok(next, `unscripted provider call: ${JSON.stringify(w.body).slice(0, 300)}`);
  const r = next!(w); issued.set(r.id, r.calls ?? []);
  return sse([
    { type: 'response.created', response: { id: r.id } },
    ...(r.calls ?? []).map(c => ({ type: 'response.output_item.done', item: { type: 'function_call', call_id: c, name: 'read_file', arguments: '{"name":"brief.md"}' } })),
    ...(r.text ? [{ type: 'response.output_text.delta', delta: r.text }] : []),
    r.incomplete
      ? { type: 'response.incomplete', response: { id: r.id, status: 'incomplete', incomplete_details: { reason: r.incomplete }, usage: { input_tokens: 500, output_tokens: 768 } } }
      : { type: 'response.completed', response: { id: r.id, status: 'completed', usage: { input_tokens: 500, output_tokens: 40 } } },
  ]);
}) as typeof fetch;

// One shared ref, as App.tsx hands to Interact, Projects and the Roundtable/Hub speaker.
const pendingToolCalls = { current: [] as Array<{ callId: string; name: string; argsJson: string }> };
const speaker = makeRunRoundtableSpeaker({ apiKey: 'fixture', deepseekKey: 'fixture', zaiKey: 'fixture', alibabaKey: 'fixture', alibabaApiBase: '/alibaba', claudeKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', openaiKey: 'fixture', mcpServers: [], pendingToolCalls, xaiPriceFor: () => null } as never);
const fileTools = [{ name: 'read_file', description: 'Read a project file', parameters: { type: 'object', properties: { name: { type: 'string' } } } }];
async function seat(name: 'xai' | 'gpt' | 'alibaba', model: string, maxToolRounds: number) {
  let text = ''; const events: Array<{ title: string; status?: string }> = []; const reads: string[] = []; const finish: string[] = [];
  try {
    await speaker({
      speaker: name, model, effort: 'high', system: 'You are one Roundtable seat.', messages: [{ role: 'user', content: 'Design sprint for Hub #3' }],
      onChunk: d => { text += d; }, onCost: () => {}, signal: new AbortController().signal, onToolEvent: e => events.push(e), onFinishReason: (r: string) => finish.push(r),
      trace: { actionId: `rt-${name}`, surface: 'roundtable', budget: { id: `rt-iso-${name}`, ceilingUsd: 1, allowUnknownPricing: true } },
      fileTools, onFileTool: async (n: string) => { reads.push(n); return 'brief contents'; }, maxToolRounds,
    } as never);
    return { text, events, reads, finish, error: null as string | null };
  } catch (e) { return { text, events, reads, finish, error: (e as Error).message }; }
}

await provesAsync({ claim: ['v6851.tool_call_isolation'], id: 'v6851.e.a_seat_never_answers_another_seats_tool_call', evidence: ['production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker file-tool loop (turn-local call list) → sendChatMessage → /v1/responses previous_response_id + function_call_output' }, async () => {
  // Seat 1 (Grok) reads once, then asks again on its last allowed continuation.
  script = [() => ({ id: 'resp_grok_1', calls: ['grok-call-1'] }), () => ({ id: 'resp_grok_2', calls: ['grok-call-2'], text: 'Reading one more file…' })];
  const grok = await seat('xai', 'grok-4.7', 1);
  assert.equal(grok.error, null); assert.deepEqual(grok.reads, ['read_file']);
  assert.ok(grok.events.some(e => /unavailable \(tool ceiling\)/.test(e.title) && e.status === 'unavailable'), 'the call made past the ceiling is shown, not silently kept');
  assert.equal(pendingToolCalls.current.length, 0, 'nothing is left behind for the next seat');
  // Seat 2 (GPT-6.1 Sol) answers without tools.
  const before = wires.length;
  script = [() => ({ id: 'resp_gpt_1', text: 'Plan from GPT' })];
  const gpt = await seat('gpt', 'gpt-6.1-sol', 6);
  assert.equal(gpt.error, null, `GPT seat failed: ${gpt.error}`);
  assert.equal(gpt.text, 'Plan from GPT');
  const sent = wires.slice(before);
  assert.equal(sent.length, 1, 'one request: GPT did not continue a turn it never started');
  assert.ok(!JSON.stringify(sent).includes('grok-call-2'), "Grok's call id never reaches GPT's request");
});

await provesAsync({ claim: ['v6851.tool_call_isolation'], id: 'v6851.e.a_seats_own_tool_turn_still_continues_correctly', evidence: ['wire-request', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker: the seat answers exactly the calls its own response issued, chained to that response' }, async () => {
  const before = wires.length;
  script = [() => ({ id: 'resp_gpt_2', calls: ['gpt-call-1', 'gpt-call-2'] }), () => ({ id: 'resp_gpt_3', text: 'Plan after reading both' })];
  const gpt = await seat('gpt', 'gpt-6.1-sol', 6);
  assert.equal(gpt.error, null, String(gpt.error)); assert.equal(gpt.text, 'Plan after reading both');
  const [first, cont] = wires.slice(before);
  assert.equal(first.body.previous_response_id, undefined);
  assert.equal(cont.body.previous_response_id, 'resp_gpt_2');
  assert.deepEqual(cont.body.input.map((i: { call_id: string }) => i.call_id), ['gpt-call-1', 'gpt-call-2'], 'every call it was asked, and only those');
  assert.equal(pendingToolCalls.current.length, 0);
});

await provesAsync({ claim: ['v6851.tool_call_isolation'], id: 'v6851.e.a_continuation_cut_off_at_its_cap_is_reported_truncated', evidence: ['wire-request', 'production-behavior'], sourceRef: 'makeRunRoundtableSpeaker tool continuation → sendChatMessage onFinishReason (response.incomplete) → RoundtableWorkspace shouldRecoverSeat → classifyFinishReason' }, async () => {
  // A Qwen3.8-Max seat reads a file, then its continuation stops at the output cap mid-thought.
  script = [() => ({ id: 'resp_qwen_1', calls: ['qwen-call-1'] }), () => ({ id: 'resp_qwen_2', text: 'Given the brief, the first thing we should', incomplete: 'max_output_tokens' })];
  const qwen = await seat('alibaba', 'qwen3.8-max', 6);
  assert.equal(qwen.error, null, String(qwen.error));
  assert.equal(qwen.finish.at(-1), 'max_output_tokens', 'the stop reason of the hop that produced the answer reaches the seat (before: only the first hop reported one)');
  assert.equal(classifyFinishReason(qwen.finish.at(-1)), 'truncated', 'so the Roundtable marks the seat truncated instead of completed');
  assert.equal(shouldRecoverSeat(qwen.text, 1, qwen.finish.at(-1)).failureClass, 'truncated');
});

finishEvidenceSuite('v6.8.5.1 #62 — Roundtable tool calls stay with the seat that made them (Responses edge replayed; $0)');
