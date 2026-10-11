import '../support/setup';
import { strict as assert } from 'node:assert';
import {
  runInteractions, parseInteraction, normalizeUsage, settleUsage, serializeHistory, InteractionStreamAssembler,
  mergeStepDelta, findStepDiscrepancies, SERVER_TOOL_DISCREPANCY_POLICY,
  type InteractionHistoryItem, type ProviderContinuationEnvelope,
} from '../../src/utils/geminiInteractionsEngine';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const SRC = 'utils/geminiInteractionsEngine.runInteractions';
const M = 'gemini-3.8-flash';
type Sent = { url: string; body: Record<string, any> };

/** Install a scripted fetch. Each entry is a JSON body, an SSE string, or a {status} error. */
function script(replies: Array<Record<string, unknown> | string | { status: number; text: string }>) {
  const sent: Sent[] = [];
  const old = globalThis.fetch;
  let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    const r = replies[Math.min(i++, replies.length - 1)];
    if (typeof r === 'string') return new Response(r, { status: 200, headers: { 'content-type': 'text/event-stream' } });
    if ('status' in r && 'text' in r) return new Response((r as { text: string }).text, { status: (r as { status: number }).status });
    return new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const sse = (events: Array<Record<string, unknown>>) => events.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
const user = (text: string): InteractionHistoryItem => ({ role: 'user', content: text });
const done = (steps: unknown[], usage: Record<string, unknown> = { total_input_tokens: 10, total_output_tokens: 5 }, id = 'v1_a') =>
  ({ id, status: 'completed', model: M, object: 'interaction', steps, usage });

/* ── wire shape (§17.2) ───────────────────────────────────────────────────── */
await provesAsync({ claim: ['gemini.transport.interactions_default', 'gemini.transport.api_version'], id: 'v67.engine.wire_shape_text', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: 'hi' }] }])]);
  try {
    const out = await runInteractions({
      key: 'k', model: M, history: [user('hello')], systemInstruction: 'be brief',
      generation: { thinkingLevel: 'medium', maxOutputTokens: 512 },
    });
    assert.equal(out.text, 'hi');
    const { url, body } = s.sent[0];
    assert.equal(url, '/gemini/v1/interactions');
    assert.equal(body.model, M);
    assert.equal(body.store, false, 'local-first default is store:false');
    assert.equal(body.previous_interaction_id, undefined);
    assert.equal(body.system_instruction, 'be brief');
    assert.deepEqual(body.generation_config, { thinking_level: 'medium', max_output_tokens: 512 });
    assert.deepEqual(body.input, [{ type: 'user_input', content: [{ type: 'text', text: 'hello' }] }]);
    assert.equal(body.stream, undefined);
    assert.equal(body.generationConfig, undefined, 'no generateContent field names on the Interactions wire');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.store_false_default', id: 'v67.engine.store_false_on_every_request', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: 'a' }] }])]);
  try {
    await runInteractions({ key: 'k', model: M, history: [user('a')], tools: { googleSearch: true } });
    await runInteractions({ key: 'k', model: M, history: [user('a')], responseFormat: { mimeType: 'application/json', schema: { type: 'object' } } });
    await runInteractions({ key: 'k', model: M, history: [user('a')], tools: { functions: [{ name: 'f', description: 'd', parameters: { type: 'object', properties: {} } }] } });
    assert.ok(s.sent.length === 3 && s.sent.every(x => x.body.store === false), 'every default request carries store:false');
  } finally { s.restore(); }
});

/* ── tools + structured output shapes ─────────────────────────────────────── */
await provesAsync({ claim: 'gemini.interactions.builtin_tools', id: 'v67.engine.builtin_tool_shapes', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: 'x' }] }])]);
  try {
    await runInteractions({ key: 'k', model: M, history: [user('q')], tools: { googleSearch: true, codeExecution: true, urlContext: true, fileSearchStore: 'fileSearchStores/abc' } });
    const tools = s.sent[0].body.tools as Array<Record<string, unknown>>;
    assert.deepEqual([...tools].sort((a,b)=>String(a.type).localeCompare(String(b.type))), [
      { type: 'code_execution' }, { type: 'file_search', file_search_store_names: ['fileSearchStores/abc'] }, { type: 'google_search' }, { type: 'url_context' },
    ]);
    await runInteractions({ key: 'k', model: 'gemini-3.1-flash-image', history: [user('q')], tools: { googleSearch: true, imageSearch: true } });
    assert.deepEqual(s.sent[1].body.tools, [{ type: 'google_search', search_types: ['web_search', 'image_search'] }]);
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.structured_output', id: 'v67.engine.structured_output_shape', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: '{"a":1}' }] }])]);
  try {
    const out = await runInteractions({ key: 'k', model: M, history: [user('json')], responseFormat: { mimeType: 'application/json', schema: { type: 'object', properties: { a: { type: 'integer' } } } } });
    assert.deepEqual(s.sent[0].body.response_format, { type: 'text', mime_type: 'application/json', schema: { type: 'object', properties: { a: { type: 'integer' } } } });
    assert.equal(JSON.parse(out.text).a, 1);
  } finally { s.restore(); }
});

/* ── typed parsing: model_output is found BY TYPE, thoughts first ──────────── */
proves({ claim: 'gemini.interactions.step_parser', id: 'v67.engine.parse_by_type_not_position', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.parseInteraction' }, () => {
  const p = parseInteraction({
    id: 'v1_x', status: 'completed', model: M,
    steps: [
      { type: 'thought', signature: 'SIG1', summary: [{ type: 'text', text: 'considering' }] },
      { type: 'google_search_call', id: 's1', signature: 'SIG2', arguments: { queries: ['a', 'b'] } },
      { type: 'google_search_result', call_id: 's1', signature: 'SIG3', result: [{ search_suggestions: '<div>widget</div>' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'Answer.', annotations: [{ type: 'url_citation', url: 'https://x.test', title: 'x' }, { type: 'url_citation', url: 'https://x.test', title: 'dup' }] }] },
      { type: 'brand_new_step_kind', anything: 1 },
    ],
    usage: { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 30, total_cached_tokens: 40 },
  });
  assert.equal(p.text, 'Answer.', 'thought steps before the answer must not hide it');
  assert.deepEqual(p.searchQueries, ['a', 'b']);
  assert.deepEqual(p.searchSuggestions, ['<div>widget</div>']);
  assert.equal(p.grounding.length, 1, 'citations de-duplicated by url');
  assert.deepEqual(p.thoughtSummaries, ['considering']);
  assert.equal(p.steps.length, 5, 'unknown step kinds are preserved for replay, not dropped');
  assert.equal(p.usage.searchQueries, 2);
  assert.equal(p.usage.billedOutputTokens, 50, 'output + thinking is what Google bills as output');
});

/* ── THE ENVELOPE (§5.5 / §6.5 / §17.3) ───────────────────────────────────── */
await provesAsync({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.local_canonical_state'], id: 'v67.engine.envelope_replayed_exactly', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC + ' → serializeHistory' }, async () => {
  const modelSteps = [
    { type: 'thought', signature: 'EvEFCu4FAQw==opaque-1' },
    { type: 'google_search_call', id: 'g1', signature: 'sig-call', arguments: { queries: ['lighthouse'] } },
    { type: 'google_search_result', call_id: 'g1', signature: 'sig-result', result: [{ search_suggestions: '<b>s</b>' }] },
    { type: 'model_output', content: [{ type: 'text', text: 'Turn one answer.' }] },
  ];
  const s = script([done(modelSteps), done([{ type: 'model_output', content: [{ type: 'text', text: 'Turn two answer.' }] }], undefined, 'v1_b')]);
  try {
    const t1 = await runInteractions({ key: 'k', model: M, history: [user('first')], tools: { googleSearch: true } });
    const frozen = JSON.stringify(modelSteps);
    assert.equal(JSON.stringify(t1.envelope.steps), frozen, 'envelope = the exact steps Google returned');
    const history: InteractionHistoryItem[] = [user('first'), { role: 'assistant', text: t1.text, envelope: t1.envelope }, user('second')];
    await runInteractions({ key: 'k', model: M, history, tools: { googleSearch: true } });
    const input = s.sent[1].body.input as Array<Record<string, any>>;
    assert.equal(input.length, 1 + modelSteps.length + 1);
    assert.equal(input[0].type, 'user_input');
    assert.equal(JSON.stringify(input.slice(1, 1 + modelSteps.length)), frozen, 'signed steps replayed byte-for-byte and in order');
    assert.equal(input[1].signature, 'EvEFCu4FAQw==opaque-1');
    assert.equal(input[input.length - 1].type, 'user_input');
    assert.equal(s.sent[1].body.store, false);
    assert.equal(s.sent[1].body.previous_interaction_id, undefined, 'previous_interaction_id is unavailable with store:false');
    // visible transcript text must NOT stand in for the envelope
    assert.equal(input.filter(x => x.type === 'model_output').length, 1);
    assert.equal(input.find(x => x.type === 'model_output')!.content[0].text, 'Turn one answer.');
  } finally { s.restore(); }
});

proves({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.local_canonical_state'], id: 'v67.engine.legacy_history_serializes_visible_text', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.serializeHistory' }, () => {
  const steps = serializeHistory([user('old q'), { role: 'assistant', text: 'old a' }, user('new q')]);
  assert.deepEqual(steps.map(x => x.type), ['user_input', 'model_output', 'user_input']);
  assert.equal((steps[1].content as any[])[0].text, 'old a');
  const env: ProviderContinuationEnvelope = { v: 1, model: M, apiVersion: 'v1', steps: [{ type: 'thought', signature: 'S' }] };
  const withEnv = serializeHistory([{ role: 'assistant', text: 'ignored visible text', envelope: env }]);
  assert.equal(JSON.stringify(withEnv), JSON.stringify(env.steps), 'an envelope always wins over visible text');
});

/* ── function calling on the Interactions lane: `call_id` (§5.5 / Addendum B.2) ── */
await provesAsync({ claim: 'gemini.interactions.function_ids', id: 'v67.engine.function_loop_call_id', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const call = { type: 'function_call', id: 'call_abc123', name: 'get_weather', arguments: { location: 'London' } };
  const s = script([
    { id: 'v1_1', status: 'requires_action', model: M, steps: [{ type: 'thought', signature: 'T1' }, call], usage: { total_input_tokens: 20, total_output_tokens: 4 } },
    done([{ type: 'model_output', content: [{ type: 'text', text: '22C in London.' }] }], { total_input_tokens: 40, total_output_tokens: 8 }, 'v1_2'),
  ]);
  const seen: Array<[string, unknown, string]> = [];
  try {
    const decl = { name: 'get_weather', description: 'weather', parameters: { type: 'object', properties: { location: { type: 'string' } }, required: ['location'], additionalProperties: false } };
    const out = await runInteractions({
      key: 'k', model: M, history: [user('weather?')], tools: { functions: [decl] },
      onFunctionCall: async (name, args, id) => { seen.push([name, args, id]); return '{"temp":"22"}'; },
    });
    assert.deepEqual(seen, [['get_weather', { location: 'London' }, 'call_abc123']], 'real tool authority invoked once, with the provider call id');
    const r2 = s.sent[1].body.input as Array<Record<string, any>>;
    assert.deepEqual(r2.map(x => x.type), ['user_input', 'thought', 'function_call', 'function_result']);
    const fr = r2[3];
    assert.equal(fr.call_id, 'call_abc123', 'Interactions results associate by call_id');
    assert.equal(fr.name, 'get_weather');
    assert.equal(fr.id, undefined, '`id` is the LEGACY generateContent field — never sent on Interactions');
    assert.deepEqual(fr.result, [{ type: 'text', text: '{"temp":"22"}' }]);
    assert.equal(JSON.stringify(r2[2]), JSON.stringify(call), 'the function_call step is replayed exactly');
    assert.ok(s.sent[1].body.tools?.length, 'interaction-scoped tools are resent on the continuation');
    assert.equal(out.text, '22C in London.');
    assert.deepEqual(out.envelope.steps.map((x: any) => x.type), ['thought', 'function_call', 'function_result', 'model_output']);
    assert.equal(out.usage!.inputTokens, 60, 'every hop is a real request and is summed');
    assert.equal(s.sent[0].body.tools[0].parameters.additionalProperties, undefined, 'Google-dialect schema sanitised in the transport');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.function_ids', id: 'v67.engine.tool_error_reported_not_thrown', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([
    { id: 'v1_1', status: 'requires_action', model: M, steps: [{ type: 'function_call', id: 'c1', name: 'boom', arguments: {} }], usage: {} },
    done([{ type: 'model_output', content: [{ type: 'text', text: 'It failed.' }] }]),
  ]);
  try {
    const out = await runInteractions({ key: 'k', model: M, history: [user('go')], tools: { functions: [{ name: 'boom', description: 'd', parameters: { type: 'object', properties: {} } }] }, onFunctionCall: async () => { throw new Error('disk full'); } });
    assert.equal(out.text, 'It failed.');
    assert.equal((s.sent[1].body.input as any[]).at(-1).result[0].text, 'disk full', 'the model is told what went wrong');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.function_ids', id: 'v67.engine.round_limit_withholds_functions', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const fc = { id: 'v1_1', status: 'requires_action', model: M, steps: [{ type: 'function_call', id: 'c1', name: 'f', arguments: {} }], usage: {} };
  const s = script([fc, done([{ type: 'model_output', content: [{ type: 'text', text: 'prose' }] }])]);
  try {
    const decl = { name: 'f', description: 'd', parameters: { type: 'object', properties: {} } };
    const out = await runInteractions({ key: 'k', model: M, history: [user('go')], tools: { functions: [decl], googleSearch: true, codeExecution: true }, maxToolRounds: 1, onFunctionCall: async () => 'ok' });
    assert.ok(s.sent[0].body.tools?.length, 'round 1 offers the function');
    assert.equal(s.sent[1].body.tools, undefined, 'the last hop withholds functions, forcing prose');
    assert.equal(out.text, 'prose');
  } finally { s.restore(); }
});

/* ── streaming (§5.3 / §17.4) ─────────────────────────────────────────────── */
const STREAM_TEXT = sse([
  { event_type: 'interaction.created', interaction: { id: 'v1_s', status: 'in_progress', model: M } },
  { event_type: 'interaction.status_update', interaction_id: 'v1_s', status: 'in_progress' },
  { event_type: 'step.start', index: 0, step: { type: 'thought' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'thought_signature', signature: 'STREAMSIG' } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'step.start', index: 1, step: { type: 'model_output' } },
  { event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'Hel' } },
  { event_type: 'a_future_event_type', whatever: true },
  { event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'lo ' } },
  { event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'world' } },
  { event_type: 'step.stop', index: 1 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_s', status: 'completed', usage: { total_input_tokens: 11, total_output_tokens: 3, total_thought_tokens: 245 } } },
]);

await provesAsync({ claim: 'gemini.interactions.streaming', id: 'v67.engine.sse_text_assembly', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC + ' → InteractionStreamAssembler' }, async () => {
  const s = script([STREAM_TEXT]);
  try {
    const chunks: string[] = [];
    const out = await runInteractions({ key: 'k', model: M, history: [user('hi')], stream: true, onChunk: t => chunks.push(t) });
    assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse');
    assert.equal(s.sent[0].body.stream, true);
    assert.deepEqual(chunks, ['Hel', 'lo ', 'world'], 'incremental text reaches the existing chunk surface');
    assert.equal(out.text, 'Hello world');
    assert.deepEqual(out.envelope.steps, [
      { type: 'thought', signature: 'STREAMSIG' },
      { type: 'model_output', content: [{ type: 'text', text: 'Hello world' }] },
    ], 'a streamed turn still yields the exact signed envelope; unknown events were skipped');
    assert.equal(out.usage!.outputTokens, 248, 'streamed usage includes thinking tokens');
    assert.equal(out.interactionId, 'v1_s');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.streaming', id: 'v67.engine.sse_function_call_arguments', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC + ' → InteractionStreamAssembler' }, async () => {
  const fc = sse([
    { event_type: 'interaction.created', interaction: { id: 'v1_f', status: 'in_progress', model: M } },
    { event_type: 'step.start', index: 0, step: { type: 'function_call', id: 'call_9', name: 'get_weather', arguments: {} } },
    { event_type: 'step.delta', index: 0, delta: { type: 'arguments_delta', arguments: '{"locat' } },
    { event_type: 'step.delta', index: 0, delta: { type: 'arguments_delta', arguments: 'ion":"Paris"}' } },
    { event_type: 'step.stop', index: 0 },
    { event_type: 'interaction.completed', interaction: { id: 'v1_f', status: 'requires_action', usage: { total_input_tokens: 5, total_output_tokens: 2 } } },
  ]);
  const s = script([fc, STREAM_TEXT]);
  const acts: string[] = [];
  try {
    let got: unknown;
    const out = await runInteractions({
      key: 'k', model: M, history: [user('weather')], stream: true, tools: { functions: [{ name: 'get_weather', description: 'd', parameters: { type: 'object', properties: {} } }] },
      onFunctionCall: async (_n, a, id) => { got = [a, id]; return 'sunny'; }, onActivity: a => acts.push(a.kind),
    });
    assert.deepEqual(got, [{ location: 'Paris' }, 'call_9'], 'argument deltas are accumulated and parsed at step.stop');
    assert.ok(acts.includes('function-call'), 'tool activity surfaces through the activity hook');
    assert.equal((s.sent[1].body.input as any[]).at(-1).call_id, 'call_9');
    assert.equal(out.text, 'Hello world');
  } finally { s.restore(); }
});

proves({ claim: 'gemini.interactions.streaming', id: 'v67.engine.sse_assembler_never_pollutes_steps', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.InteractionStreamAssembler' }, () => {
  const asm = new InteractionStreamAssembler();
  asm.push({ event_type: 'step.start', index: 0, step: { type: 'function_call', id: 'c', name: 'f', arguments: {} } });
  asm.push({ event_type: 'step.delta', index: 0, delta: { type: 'arguments_delta', arguments: '{not json' } });
  asm.push({ event_type: 'step.stop', index: 0 });
  assert.deepEqual(asm.argumentParseErrors, [0]);
  const step = asm.toInteraction().steps[0];
  assert.deepEqual(Object.keys(step).sort(), ['arguments', 'id', 'name', 'type'], 'no private keys leak into a step that will be replayed');
  asm.push({ event_type: 'step.start', index: 1, step: { type: 'google_search_result', call_id: 'c' } });
  asm.push({ event_type: 'step.delta', index: 1, delta: { type: 'google_search_result', signature: 'SS', is_error: false } });
  const tool = asm.toInteraction().steps[1];
  assert.equal(tool.signature, 'SS');
  assert.equal(tool.call_id, 'c');
  assert.equal(tool.is_error, false, 'server-tool delta fields are kept, not dropped');
});

/* ── streamed SERVER-SIDE TOOLS (owner round 3): each of the four tools streams, and the assembled step
      equals what a non-streaming response returns — including its result — and replays unchanged. ── */
type Evt = Record<string, unknown>;
const stepStream = (steps: Array<{ start: Evt; deltas: Evt[] }>, tail: Evt[] = []) => {
  const evs: Evt[] = [{ event_type: 'interaction.created', interaction: { id: 'v1_t', status: 'in_progress', model: M } }];
  steps.forEach((st, index) => {
    evs.push({ event_type: 'step.start', index, step: st.start });
    for (const d of st.deltas) evs.push({ event_type: 'step.delta', index, delta: d });
    evs.push({ event_type: 'step.stop', index });
  });
  evs.push(...tail, { event_type: 'interaction.completed', interaction: { id: 'v1_t', status: 'completed', usage: { total_input_tokens: 30, total_output_tokens: 6 } } });
  return sse(evs);
};
const answerStep = (text: string) => ({ start: { type: 'model_output' }, deltas: [{ type: 'text', text }] });
const answerJson = (text: string) => ({ type: 'model_output', content: [{ type: 'text', text }] });

const SERVER_TOOL_CASES: Array<{ tool: string; tools: Record<string, unknown>; streamed: Array<{ start: Evt; deltas: Evt[] }>; expected: Evt[]; activity: string[] }> = [
  { tool: 'google_search', tools: { googleSearch: true },
    streamed: [
      { start: { type: 'google_search_call', id: 's1', signature: '' }, deltas: [{ type: 'google_search_call', signature: 'SC', arguments: { queries: ['lighthouse history'] } }] },
      { start: { type: 'google_search_result', call_id: 's1', signature: '' }, deltas: [{ type: 'google_search_result', signature: 'SR', is_error: false, result: [{ search_suggestions: '<div>widget</div>' }] }] },
      answerStep('Search answer.'),
    ],
    expected: [
      { type: 'google_search_call', id: 's1', signature: 'SC', arguments: { queries: ['lighthouse history'] } },
      { type: 'google_search_result', call_id: 's1', signature: 'SR', is_error: false, result: [{ search_suggestions: '<div>widget</div>' }] },
      answerJson('Search answer.'),
    ], activity: ['search', 'tool-result'] },
  { tool: 'code_execution', tools: { codeExecution: true },
    streamed: [
      { start: { type: 'code_execution_call', id: 'c1', signature: '' }, deltas: [{ type: 'code_execution_call', signature: 'CC', arguments: { code: 'print(6*7)', language: 'python' } }] },
      // the result string arrives in two deltas → concatenated, as a streamed string field
      { start: { type: 'code_execution_result', call_id: 'c1', signature: '' }, deltas: [{ type: 'code_execution_result', result: '4' }, { type: 'code_execution_result', result: '2\n', signature: 'CR', is_error: false }] },
      answerStep('It is 42.'),
    ],
    expected: [
      { type: 'code_execution_call', id: 'c1', signature: 'CC', arguments: { code: 'print(6*7)', language: 'python' } },
      { type: 'code_execution_result', call_id: 'c1', signature: 'CR', is_error: false, result: '42\n' },
      answerJson('It is 42.'),
    ], activity: ['tool-call', 'tool-result'] },
  { tool: 'url_context', tools: { urlContext: true },
    streamed: [
      { start: { type: 'url_context_call', id: 'u1', signature: '' }, deltas: [{ type: 'url_context_call', signature: 'UC', arguments: { urls: ['https://example.com/a'] } }] },
      { start: { type: 'url_context_result', call_id: 'u1', signature: '' }, deltas: [{ type: 'url_context_result', signature: 'UR', is_error: false, result: [{ url: 'https://example.com/a', status: 'success' }] }] },
      answerStep('Page says hi.'),
    ],
    expected: [
      { type: 'url_context_call', id: 'u1', signature: 'UC', arguments: { urls: ['https://example.com/a'] } },
      { type: 'url_context_result', call_id: 'u1', signature: 'UR', is_error: false, result: [{ url: 'https://example.com/a', status: 'success' }] },
      answerJson('Page says hi.'),
    ], activity: ['tool-call', 'tool-result'] },
  { tool: 'file_search', tools: { fileSearchStore: 'fileSearchStores/kb' },
    streamed: [
      { start: { type: 'file_search_call', id: 'f1', signature: '' }, deltas: [{ type: 'file_search_call', signature: 'FC' }] },
      // two deltas each carrying part of the result array → appended, not overwritten
      { start: { type: 'file_search_result', call_id: 'f1', signature: '' }, deltas: [{ type: 'file_search_result', result: [{ file_name: 'a.txt', source: 'chunk-1' }] }, { type: 'file_search_result', signature: 'FR', result: [{ file_name: 'b.txt', source: 'chunk-2' }] }] },
      answerStep('Found it.'),
    ],
    expected: [
      { type: 'file_search_call', id: 'f1', signature: 'FC' },
      { type: 'file_search_result', call_id: 'f1', signature: 'FR', result: [{ file_name: 'a.txt', source: 'chunk-1' }, { file_name: 'b.txt', source: 'chunk-2' }] },
      answerJson('Found it.'),
    ], activity: ['tool-call', 'tool-result'] },
];

for (const c of SERVER_TOOL_CASES) {
  await provesAsync({ claim: ['gemini.interactions.builtin_tools', 'gemini.interactions.server_tool_streaming'], id: `v67.engine.stream_server_tool_${c.tool}`, evidence: ['wire-request', 'production-callsite'], sourceRef: SRC + ' → InteractionStreamAssembler' }, async () => {
    const s = script([stepStream(c.streamed), done([answerJson('second')], undefined, 'v1_2')]);
    const acts: string[] = [];
    try {
      const out = await runInteractions({ key: 'k', model: M, history: [user('go')], stream: true, tools: c.tools, onActivity: a => acts.push(a.kind) });
      // 1) streaming is NOT disabled for this tool class
      assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse', `${c.tool} streams over the stable v1 route`);
      assert.equal(s.sent[0].body.stream, true);
      // 2) the assembled steps ARE the exact provider steps (result included, signature replaced not left empty)
      assert.deepEqual(out.envelope.steps, c.expected, `${c.tool}: assembled envelope must equal the full provider steps (same fields and values)`);
      assert.equal(out.discrepancies, undefined, 'a schema-complete stream records nothing');
      for (const k of c.activity) assert.ok(acts.includes(k as never), `${c.tool} surfaces ${k} activity`);
      // 3) and the next turn replays them unchanged
      await runInteractions({ key: 'k', model: M, history: [user('go'), { role: 'assistant', text: out.text, envelope: out.envelope }, user('more')], tools: c.tools });
      const replayed = (s.sent[1].body.input as Evt[]).slice(1, 1 + c.expected.length);
      assert.equal(JSON.stringify(replayed), JSON.stringify(out.envelope.steps), `${c.tool}: the stored envelope replays byte-for-byte`);
      assert.deepEqual(replayed, c.expected);
    } finally { s.restore(); }
  });
}

await provesAsync({ claim: ['gemini.interactions.builtin_tools', 'gemini.interactions.function_ids', 'gemini.interactions.server_tool_streaming'], id: 'v67.engine.stream_search_plus_function_mixed', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const mixed = stepStream([
    { start: { type: 'google_search_call', id: 's1', signature: '' }, deltas: [{ type: 'google_search_call', signature: 'SC', arguments: { queries: ['q'] } }] },
    { start: { type: 'google_search_result', call_id: 's1', signature: '' }, deltas: [{ type: 'google_search_result', signature: 'SR', result: [{ search_suggestions: 'x' }] }] },
    { start: { type: 'function_call', id: 'fc1', name: 'get_weather', arguments: {} }, deltas: [{ type: 'arguments_delta', arguments: '{"location":"Elbrus"}' }] },
  ]).replace('"status":"completed"', '"status":"requires_action"');
  const s = script([mixed, STREAM_TEXT]);
  try {
    const out = await runInteractions({
      key: 'k', model: M, history: [user('search then weather')], stream: true, tools: { googleSearch: true, functions: [{ name: 'get_weather', description: 'd', parameters: { type: 'object', properties: {} } }] },
      onFunctionCall: async () => 'cold',
    });
    const r2 = s.sent[1].body.input as Array<Record<string, any>>;
    assert.deepEqual(r2.map(x => x.type), ['user_input', 'google_search_call', 'google_search_result', 'function_call', 'function_result'], 'server-tool steps precede our function_result, in provider order');
    assert.equal(r2[2].signature, 'SR');
    assert.equal(r2[4].call_id, 'fc1');
    assert.equal(out.text, 'Hello world');
  } finally { s.restore(); }
});

/* ── provider discrepancies: recorded honestly, never a reason to switch streaming off ── */
await provesAsync({ claim: 'gemini.interactions.provider_discrepancy', id: 'v67.engine.omitted_result_is_recorded_not_hidden', evidence: 'production-behavior', sourceRef: SRC + ' → findStepDiscrepancies' }, async () => {
  // exactly the shape Google's own streaming example shows for google_search_result: no `result` delivered
  const bare = stepStream([
    { start: { type: 'google_search_call', id: 's1', signature: '' }, deltas: [{ type: 'google_search_call', signature: 'SC', arguments: { queries: ['q'] } }] },
    { start: { type: 'google_search_result', call_id: 's1', signature: '' }, deltas: [{ type: 'google_search_result', signature: 'SR', is_error: false }] },
    answerStep('ok'),
  ]);
  const s = script([bare, done([answerJson('two')], undefined, 'v1_2')]);
  const warn = console.warn; const warned: string[] = []; console.warn = (...a: unknown[]) => { warned.push(a.join(' ')); };
  try {
    const out = await runInteractions({ key: 'k', model: M, history: [user('q')], stream: true, tools: { googleSearch: true }, trace: { actionId: 'act-v67-disc', surface: 'interact' } });
    assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse', 'still streamed — the class is not disabled');
    assert.deepEqual(out.discrepancies, [{ stepType: 'google_search_result', index: 1, missing: ['result'] }]);
    assert.deepEqual(out.envelope.discrepancies, out.discrepancies);
    assert.ok(warned.some(w => /google_search_result omitted documented-required result/.test(w)), 'console record');
    assert.match(getRequestTrace().find(r => r.actionId === 'act-v67-disc')?.note ?? '', /⚠ provider omitted google_search_result\.result/, 'durable record on the trace row');
    // default per-tool policy: replay EXACTLY what Google returned
    await runInteractions({ key: 'k', model: M, history: [user('q'), { role: 'assistant', text: out.text, envelope: out.envelope }, user('again')], tools: { googleSearch: true } });
    assert.equal((s.sent[1].body.input as Array<Record<string, any>>)[2].type, 'google_search_result');
    assert.equal((s.sent[1].body.input as Array<Record<string, any>>)[2].result, undefined, 'replayed as received, nothing invented');
  } finally { console.warn = warn; s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.provider_discrepancy', id: 'v67.engine.discrepancy_policy_is_per_tool_data', evidence: 'production-behavior', sourceRef: 'utils/geminiInteractionsEngine.SERVER_TOOL_DISCREPANCY_POLICY → serializeHistory' }, async () => {
  const env: ProviderContinuationEnvelope = {
    v: 1, model: M, apiVersion: 'v1',
    steps: [{ type: 'thought', signature: 'T' }, { type: 'url_context_result', call_id: 'u', signature: 'x' }, { type: 'model_output', content: [{ type: 'text', text: 'visible' }] }],
    discrepancies: [{ stepType: 'url_context_result', index: 1, missing: ['result'] }],
  };
  const hist: InteractionHistoryItem[] = [{ role: 'assistant', text: 'visible', envelope: env }];
  assert.equal(serializeHistory(hist).length, 3, 'default: replay as received');
  const before = SERVER_TOOL_DISCREPANCY_POLICY.url_context_result;
  try {
    // an owner smoke that PROVES url_context omits a required field flips ONLY that tool
    SERVER_TOOL_DISCREPANCY_POLICY.url_context_result = 'degrade-to-visible-text';
    const degraded = serializeHistory(hist);
    assert.deepEqual(degraded.map(x => x.type), ['model_output'], 'the affected turn falls back to visible text');
    const other: InteractionHistoryItem[] = [{ role: 'assistant', text: 'v', envelope: { ...env, discrepancies: [{ stepType: 'google_search_result', index: 1, missing: ['result'] }] } }];
    assert.equal(serializeHistory(other).length, 3, 'other tools are untouched — the class is never disabled wholesale');
  } finally { SERVER_TOOL_DISCREPANCY_POLICY.url_context_result = before; }
});

proves({ claim: ['gemini.interactions.streaming', 'gemini.interactions.server_tool_streaming'], id: 'v67.engine.merge_semantics', evidence: 'production-behavior', sourceRef: 'utils/geminiInteractionsEngine.mergeStepDelta' }, () => {
  const step: Record<string, any> = { type: 'google_search_result', call_id: 'c', signature: '' };
  mergeStepDelta('google_search_result', step, { signature: 'REAL', result: [{ a: 1 }] });
  mergeStepDelta('google_search_result', step, { result: [{ b: 2 }], is_error: false });
  assert.equal(step.signature, 'REAL', 'a start-time empty signature is replaced, never concatenated');
  assert.deepEqual(step.result, [{ a: 1 }, { b: 2 }], 'result arrays append');
  assert.equal(step.is_error, false);
  const call: Record<string, any> = { type: 'google_search_call', arguments: { queries: ['a'] } };
  mergeStepDelta('google_search_call', call, { arguments: { queries: ['b'], extra: 1 } });
  assert.deepEqual(call.arguments, { queries: ['a', 'b'], extra: 1 }, 'objects merge, arrays inside append');
  assert.deepEqual(findStepDiscrepancies([{ type: 'code_execution_result', call_id: 'x' }, { type: 'model_output' }]), [{ stepType: 'code_execution_result', index: 0, missing: ['result'] }]);
});

/* ── cancellation (§5.4) ──────────────────────────────────────────────────── */
await provesAsync({ claim: 'gemini.interactions.streaming', id: 'v67.engine.stop_cancels_open_stream', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, async () => {
  const old = globalThis.fetch;
  const ac = new AbortController();
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    const enc = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode('data: {"event_type":"step.start","index":0,"step":{"type":"model_output"}}\n\n'));
        c.enqueue(enc.encode('data: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"partial"}}\n\n'));
        init.signal?.addEventListener('abort', () => c.error(new DOMException('Cancelled', 'AbortError')));
      },
    });
    return new Response(stream, { status: 200 });
  }) as typeof fetch;
  try {
    let threw: unknown;
    const p = runInteractions({ key: 'k', model: M, history: [user('x')], stream: true, signal: ac.signal, onChunk: () => { setTimeout(() => ac.abort(), 5); } }).catch(e => { threw = e; });
    await p;
    assert.equal((threw as Error)?.name, 'AbortError', 'Stop reaches the open body — the outer signal stays attached after headers');
  } finally { globalThis.fetch = old; }
});

/* ── stateful is explicit (§6.2) ──────────────────────────────────────────── */
await provesAsync({ claim: ['gemini.interactions.stateful_optin', 'gemini.omni.state_policy'], id: 'v67.engine.stateful_body', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: 'edited' }] }], undefined, 'v1_next')]);
  try {
    const out = await runInteractions({
      key: 'k', model: M, history: [user('earlier'), { role: 'assistant', text: 'x' }, user('now do this')], providerState: { previousInteractionId: 'v1_prev' },
      tools: { googleSearch: true },
    });
    const b = s.sent[0].body;
    assert.equal(b.store, true);
    assert.equal(b.previous_interaction_id, 'v1_prev');
    assert.deepEqual(b.input, [{ type: 'user_input', content: [{ type: 'text', text: 'now do this' }] }], 'provider holds history; only the new turn is sent');
    assert.ok(b.tools?.length, 'interaction-scoped config is resent even with previous_interaction_id');
    assert.equal(out.interactionId, 'v1_next');
    assert.equal(out.transport.providerStored, true);
    assert.equal(s.sent[0].url, '/gemini/v1/interactions', 'provider-state and google_search are both core');
  } finally { s.restore(); }
});

/* ── settlement through the shared pricing authority (§14) ────────────────── */
proves({ claim: 'gemini.usage.interactions', id: 'v67.engine.usage_normalization', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.normalizeUsage' }, () => {
  const u = normalizeUsage({
    total_input_tokens: 138, total_output_tokens: 20, total_thought_tokens: 141, total_cached_tokens: 0, total_tool_use_tokens: 7, total_tokens: 306,
    input_tokens_by_modality: [{ modality: 'text', tokens: 100 }, { modality: 'IMAGE', tokens: 38 }],
  });
  assert.equal(u.billedOutputTokens, 161);
  assert.deepEqual(u.inputByModality, { text: 100, image: 38 });
  assert.equal(u.inputTokens + u.billedOutputTokens + u.toolUseTokens > 0, true);
  assert.equal(u.inputTokens, 138, 'input is NOT re-added from modality splits (no double count)');
});

proves({ claim: ['gemini.usage.interactions', 'gemini.pricing.current_authority'], id: 'v67.engine.settle_exact_dated_rate', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.settleUsage → exactPricing.exactTextPrice' }, () => {
  const u = normalizeUsage({ total_input_tokens: 1000, total_cached_tokens: 400, total_output_tokens: 100, total_thought_tokens: 400 });
  const r = settleUsage(M, u, { date: '2026-10-01' });
  // fresh 600 × 0.75 + cached 400 × 0.075 + billed output 500 × 3.75  (per 1M)
  assert.ok(Math.abs(r.usd! - (600 * 0.75 + 400 * 0.075 + 500 * 3.75) / 1e6) < 1e-12);
  assert.equal(r.confidence, 'derived');
  const after = settleUsage(M, u, { date: '2027-01-02' });
  assert.ok(Math.abs(after.usd! - (600 * 1.5 + 400 * 0.15 + 500 * 7.5) / 1e6) < 1e-12, 'the introductory rate is not applied forever');
  const alias = settleUsage('gemini-flash-latest', u, { date: '2026-10-01' });
  assert.equal(alias.usd, undefined, 'a rolling alias is never priced from a neighbouring model');
  assert.equal(alias.confidence, 'unknown');
  const search = settleUsage(M, normalizeUsage({ total_input_tokens: 10, total_output_tokens: 10 }, [{ type: 'google_search_call', arguments: { queries: ['a', 'b', 'c'] } }]), { date: '2026-10-01' });
  assert.equal(search.serviceUnits!.google_search_queries, 3, 'search is counted per QUERY performed, not per request');
  assert.ok(Math.abs(search.possibleAdditionalUsd! - 0.042) < 1e-12);
});

/* ── retry stays on the same wire; failure is honest (§4.6) ───────────────── */
await provesAsync({ claim: 'gemini.transport.interactions_default', id: 'v67.engine.retry_same_wire_no_silent_switch', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([{ status: 503, text: '{"error":{"message":"busy"}}' }, done([{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }])]);
  try {
    const out = await runInteractions({ key: 'k', model: 'gemini-3.5-flash', history: [user('x')] });
    assert.equal(out.text, 'ok');
    assert.equal(s.sent.length, 2);
    assert.ok(s.sent.every(x => x.url === '/gemini/v1/interactions'), 'a retry never re-sends the paid turn over generateContent');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.transport.interactions_default', id: 'v67.engine.bad_request_is_honest_failure', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([{ status: 400, text: '{"error":{"message":"Unknown field: foo"}}' }]);
  try {
    await assert.rejects(runInteractions({ key: 'k', model: M, history: [user('x')] }), /Unknown field: foo/);
    assert.equal(s.sent.length, 1, 'a malformed request is one honest failure, not a hidden second paid request');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.transport.resolver', id: 'v67.engine.refuses_when_resolver_routes_elsewhere', evidence: 'production-callsite', sourceRef: SRC + ' → resolveGeminiTransport' }, async () => {
  const s = script([done([])]);
  try {
    await assert.rejects(runInteractions({ key: 'k', model: 'gemini-flash-latest', history: [user('x')] }), /dynamic alias/);
    assert.equal(s.sent.length, 0, 'nothing is sent on a wire the resolver did not choose');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.receipt.transport_truth', id: 'v67.engine.receipt_on_trace_row', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC + ' → inferenceBroker.beginRequestTrace' }, async () => {
  const s = script([done([{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }])]);
  try {
    await runInteractions({ key: 'k', model: M, history: [user('x')], trace: { actionId: 'act-v67-receipt', surface: 'interact' } });
    const row = getRequestTrace().find(r => r.actionId === 'act-v67-receipt');
    assert.ok(row?.transport, 'the trace row carries the receipt');
    assert.equal(row!.transport!.label, 'Interactions · v1 · local state');
    assert.equal(row!.transport!.store, false);
    assert.equal(row!.status, 'ok');
    assert.equal(row!.usage?.confidence, 'derived');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.step_parser', id: 'v67.engine.incomplete_and_failed_are_honest', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, async () => {
  const inc = script([{ id: 'v1_i', status: 'incomplete', model: M, steps: [{ type: 'thought', signature: 's' }], usage: { total_input_tokens: 4, total_output_tokens: 0, total_thought_tokens: 900 } }]);
  try {
    const out = await runInteractions({ key: 'k', model: M, history: [user('x')], generation: { maxOutputTokens: 256 } });
    assert.equal(out.finishReason, 'incomplete', 'max_output_tokens spent on thinking is reported, not hidden');
    assert.equal(out.text, '');
  } finally { inc.restore(); }
  const bad = script([{ id: 'v1_f', status: 'failed', error: { message: 'model refused' }, steps: [] }]);
  try { await assert.rejects(runInteractions({ key: 'k', model: M, history: [user('x')] }), /model refused/); } finally { bad.restore(); }
});

finishEvidenceSuite('v6.7 Phase C — Interactions engine');
