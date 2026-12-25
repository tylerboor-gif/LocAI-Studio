import '../support/setup';
import { strict as assert } from 'node:assert';
import { geminiGenerate } from '../../src/utils/gemini';
import { recoverPlanJson } from '../../src/utils/hubPlanContract';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { sendChatMessage } from '../../src/utils/api';
import { xaiPlanResponseFormat } from '../../src/utils/hubPlanContract';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: 'planning.native_json_wire', id: 'v6667.plan.gemini_json_wire', evidence: 'wire-request', sourceRef: 'senders.makeRunRoundtableSpeaker → geminiGenerate generationConfig.responseMimeType' }, async () => {
  let sent: Record<string, unknown> | undefined;
  const old = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"tasks":[{"title":"Do","detail":"A","role":"lead","dependsOn":[]}]}' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 10 } }), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const result = await geminiGenerate({ key: 'fixture', model: 'gemini-3.5-flash', contents: [{ role: 'user', parts: [{ text: 'plan' }] }], responseMimeType: 'application/json', responseJsonSchema: { type: 'object', properties: { tasks: { type: 'array' } } } });
    assert.equal((sent?.generationConfig as { responseMimeType?: string }).responseMimeType, 'application/json');
    assert.equal(((sent?.generationConfig as { responseJsonSchema?: { properties: unknown } }).responseJsonSchema?.properties as { tasks?: unknown }).tasks !== undefined, true);
    assert.equal(recoverPlanJson(result.text).ok, true);
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'planning.native_json_wire', id: 'v6667.plan.sender_exact_gate', evidence: 'wire-request', sourceRef: 'hub.runHubWorkerTurn planningJson → senders.makeRunRoundtableSpeaker → geminiGenerate' }, async () => {
  const bodies: Array<Record<string, unknown>> = [];
  const old = globalThis.fetch;
  const urls: string[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    urls.push(String(url));
    bodies.push(JSON.parse(String(init.body)));
    // v6.7 — the sender picks the wire: Interactions for a pinned model, generateContent for a dynamic alias.
    const reply = String(url).includes('/interactions')
      ? { id: 'v1_p', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"tasks":[]}' }] }], usage: { total_input_tokens: 3, total_output_tokens: 2 } }
      : { candidates: [{ content: { parts: [{ text: '{"tasks":[]}' }] } }] };
    // The Interactions wire streams: events with an ending (v6.8.8.13 s2: a stream without one is a dropped reply).
    if (String(url).includes('/interactions')) return new Response(`data: ${JSON.stringify({ event_type: 'interaction.completed', interaction: reply })}\n\n`, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  try {
    const sender = makeRunRoundtableSpeaker({ geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never);
    for (const [model, kind] of [['gemini-3.5-flash', 'planning'], ['gemini-3.5-flash', 'worker'], ['gemini-flash-latest', 'planning']] as const) {
      await sender({ speaker: 'gemini', model, planningJson: true, system: 'plan', messages: [{ role: 'user', content: 'plan' }], signal: new AbortController().signal, onChunk: () => {}, onCost: () => {}, trace: { actionId: 'fixture', surface: 'hub', kind } });
    }
    // planning turn on a pinned model → Interactions `response_format` (native JSON) over v1
    assert.match(urls[0], /\/gemini\/v1\/interactions/);
    const rf = bodies[0].response_format as { type?: string; mime_type?: string; schema?: { properties?: unknown } };
    assert.equal(rf.mime_type, 'application/json');
    assert.ok(rf.schema?.properties, 'the plan schema travels as response_format.schema');
    // a worker turn asks for no JSON mode
    assert.equal(bodies[1].response_format, undefined);
    // a dynamic alias never gets native-JSON assumptions and stays on the compatibility lane
    assert.match(urls[2], /:generateContent$/);
    assert.equal((bodies[2].generationConfig as { responseMimeType?: string }).responseMimeType, undefined);
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'planning.native_json_wire', id: 'v6667.plan.xai_native_wire', evidence: 'wire-request', sourceRef: 'senders.makeRunRoundtableSpeaker → api.sendChatMessage response_format' }, async () => {
  const options: Array<Record<string, unknown>> = [];
  const sender = makeRunRoundtableSpeaker({ apiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null,
    sendCompatible: async (_key: string, _messages: unknown, opts: Record<string, unknown>) => { options.push(opts); },
  } as never);
  for (const [model, kind] of [['grok-4.7', 'planning'], ['grok-4.7', 'worker'], ['grok-unknown', 'planning']] as const) {
    await sender({ speaker: 'xai', model, planningJson: true, system: 'plan', messages: [{ role: 'user', content: 'plan' }], signal: new AbortController().signal, onChunk: () => {}, onCost: () => {}, trace: { actionId: 'fixture', surface: 'hub', kind } });
  }
  const native = options[0].planResponseFormat as { type: string; json_schema: { strict: boolean; schema: { properties: { tasks: { items: { properties: Record<string, unknown> } } } } } };
  assert.equal(native.type, 'json_schema');
  assert.equal(native.json_schema.strict, true);
  assert.ok(native.json_schema.schema.properties.tasks, 'the production planning sender carries a tasks schema');
  for (const field of ['ticketIds', 'claims', 'verify', 'tools', 'structuredOutput']) assert.ok(native.json_schema.schema.properties.tasks.items.properties[field], `${field} survives native schema`);
  assert.equal(options[1].planResponseFormat, undefined, 'normal worker turns do not receive planner structure');
  assert.equal(options[2].planResponseFormat, undefined, 'unqualified ids do not inherit a native contract');
  const continuations: Array<Record<string, unknown>> = [];
  const withFile = makeRunRoundtableSpeaker({ apiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null,
    sendCompatible: async (_key: string, _messages: unknown, opts: Record<string, unknown>) => {
      continuations.push(opts);
      if (continuations.length === 1) {
        (opts.onToolCall as (c: unknown) => void)({ callId: 'call-1', name: 'read_file', argsJson: '{}' });
        (opts.onResponseId as (id: string) => void)('response-1');
      }
    },
  } as never);
  await withFile({ speaker: 'xai', model: 'grok-4.7', planningJson: true, system: 'plan', messages: [{ role: 'user', content: 'plan' }], fileTools: [{ type: 'function', name: 'read_file' }], onFileTool: async () => 'source', signal: new AbortController().signal, onChunk: () => {}, onCost: () => {}, trace: { actionId: 'fixture', surface: 'hub', kind: 'planning' } } as never);
  assert.equal(continuations.length, 2, 'the planner file read continues under the same native request contract');
  assert.deepEqual(continuations[1].planResponseFormat, continuations[0].planResponseFormat);
});

await provesAsync({ claim: 'planning.native_json_wire', id: 'v6667.reissue.xai_http_body', evidence: 'wire-request', sourceRef: 'api.sendChatMessage → /v1/chat/completions response_format' }, async () => {
  const old = globalThis.fetch;
  let sent: Record<string, unknown> | undefined;
  globalThis.fetch = (async (_url: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response('data: {"choices":[{"delta":{"content":"{\\"tasks\\":[]}"}}]}\n\ndata: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof fetch;
  try {
    await sendChatMessage('fixture', [{ role: 'user', content: 'plan' }], { model: 'grok-4.7', systemPrompt: 'plan', temperature: 1, webSearch: false, planResponseFormat: xaiPlanResponseFormat('grok-4.7') }, () => {}, () => {}, () => {});
    const f = sent?.response_format as { type?: string; json_schema?: { schema?: { required?: string[] } } };
    assert.equal(f?.type, 'json_schema');
    assert.ok(f.json_schema?.schema?.required?.includes('tasks'));
  } finally { globalThis.fetch = old; }
});

finishEvidenceSuite('v6.6.6.7 Gemini planning native JSON wire');
