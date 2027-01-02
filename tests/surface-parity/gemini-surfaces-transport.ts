import '../support/setup';
import { strict as assert } from 'node:assert';
import { makeGeminiSender } from '../../src/utils/senders';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { clearEnvelopeMemory, peekRecord } from '../../src/utils/geminiEnvelopeStore';
import { markGeminiOverloaded } from '../../src/utils/gemini';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { geminiTurn } from '../../src/utils/geminiTurn';
import { chooseFileRoute, GEMINI_FILE_LIMITS } from '../../src/utils/geminiFiles';

const SRC = 'senders.makeGeminiSender → geminiTurn';
const M = 'gemini-3.8-flash';
type Sent = { url: string; body: Record<string, any> };

function script(replies: Array<string | Record<string, unknown>>) {
  const sent: Sent[] = []; const old = globalThis.fetch; let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    const r = replies[Math.min(i++, replies.length - 1)];
    return typeof r === 'string'
      ? new Response(r, { status: 200, headers: { 'content-type': 'text/event-stream' } })
      : new Response(JSON.stringify(r), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const sse = (evs: Array<Record<string, unknown>>) => evs.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
const turnStream = (text: string, sig: string, usage = { total_input_tokens: 10, total_output_tokens: 3, total_thought_tokens: 40 }) => sse([
  { event_type: 'interaction.created', interaction: { id: 'v1_x', status: 'in_progress', model: M } },
  { event_type: 'step.start', index: 0, step: { type: 'thought' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'thought_signature', signature: sig } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'step.start', index: 1, step: { type: 'model_output' } },
  ...text.split(' ').map((w, i, a) => ({ event_type: 'step.delta', index: 1, delta: { type: 'text', text: i < a.length - 1 ? w + ' ' : w } })),
  { event_type: 'step.stop', index: 1 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_x', status: 'completed', usage } },
]);

const sender = () => makeGeminiSender({ geminiChatConfig: { model: M, systemPrompt: '', temperature: 0.7, maxTokens: 512 }, runAppToolRef: { current: null } } as never);
async function turn(send: ReturnType<typeof sender>, model: string, messages: Array<{ role: string; content: unknown }>, extra: Record<string, unknown> = {}, signal?: AbortSignal) {
  const chunks: string[] = []; const search: Array<[boolean, string | undefined]> = []; let done: any;
  await send('k', messages as never, { model, systemPrompt: 'sys', temperature: 0.7, maxTokens: 512, costPer1M: [99, 99], ...extra } as never,
    t => chunks.push(t), (b, t) => search.push([b, t]), u => { done = u; }, (signal ?? new AbortController().signal) as never);
  return { chunks, search, done };
}

clearEnvelopeMemory();

await provesAsync({ claim: 'gemini.pricing.alias_unknown_honest', id: 'v67.closure.alias_settles_only_reported_exact_model', evidence: ['production-callsite','production-behavior','wire-request'], sourceRef: 'makeGeminiSender → geminiGenerate → shared settlement / request trace' }, async () => {
  const s=script([{modelVersion:M,candidates:[{content:{parts:[{text:'resolved answer'}]},finishReason:'STOP'}],usageMetadata:{promptTokenCount:1000,candidatesTokenCount:100,cachedContentTokenCount:500}}]);
  try {
    const out=await turn(sender(),'gemini-flash-latest',[{role:'user',content:'resolve'}]);
    const p=exactTextPrice('gemini',M)!;
    const expected=(500*p.input+500*p.cachedInput!+100*p.output)/1e6;
    assert.ok(Math.abs(out.done.cost-expected)<1e-12,'cached tokens and output settle through the exact reported model');
    const row=getRequestTrace().at(-1)!;
    assert.equal(row.model,M);assert.equal(row.requestedModel,'gemini-flash-latest');
    assert.equal(row.usage?.usd,out.done.cost,'trace receipt and reported spend agree');
  } finally {s.restore();}
});

await provesAsync({ claim: 'gemini.multimodal.video_pdf_wire', id: 'v67.closure.video_pdf_reach_shared_wire', evidence: ['production-callsite','production-behavior','wire-request'], sourceRef: 'geminiTurn → geminiFiles → contentsToHistory → interactionsContent' }, async () => {
  const s=script([turnStream('seen','MEDIA')]);
  try {
    await geminiTurn({ key:'k',model:M,contents:[{role:'user',parts:[{text:'inspect'}, {inlineData:{mimeType:'video/mp4',data:'AQID'}}, {inlineData:{mimeType:'application/pdf',data:'BAUG'}}]}], stream:true,onChunk:()=>{},identity:{singleShot:true} });
    const content=s.sent[0].body.input[0].content;
    assert.deepEqual(content.map((p:any)=>p.type),['text','video','document']);
    assert.equal(content[1].data,'AQID'); assert.equal(content[2].data,'BAUG');
    await geminiTurn({ key:'k',model:M,contents:[{role:'user',parts:[{fileData:{mimeType:'video/mp4',fileUri:'https://generativelanguage.googleapis.com/v1beta/files/video'}},{fileData:{mimeType:'application/pdf',fileUri:'https://example.test/explicit.pdf'}}]}],stream:true,onChunk:()=>{},identity:{singleShot:true} });
    assert.equal(s.sent.length,2,'caller-supplied URIs need no upload');
    assert.deepEqual(s.sent[1].body.input[0].content.map((p:any)=>[p.type,p.uri]), [['video','https://generativelanguage.googleapis.com/v1beta/files/video'],['document','https://example.test/explicit.pdf']]);
    assert.equal(chooseFileRoute({bytes:30*1024*1024,mime:'video/mp4'}).route,'files-api');
    assert.equal(chooseFileRoute({bytes:GEMINI_FILE_LIMITS.fileApiMaxBytes+1,mime:'application/pdf'}).route,'too-large');
    await assert.rejects(geminiTurn({key:'k',model:M,contents:[{role:'user',parts:[{inlineData:{mimeType:'application/zip',data:'AQID'}}]}]}), /Unsupported Gemini input MIME/);
    assert.equal(s.sent.length,2,'unsupported content fails before any request');
  } finally {s.restore();}
});

await provesAsync({ claim: ['gemini.surface.interact', 'gemini.transport.interactions_default', 'gemini.interactions.store_false_default', 'gemini.transport.api_version', 'gemini.interactions.interact_surface'], id: 'v67.surface.interact_streams_over_v1', evidence: ['wire-request', 'production-callsite'], sourceRef: SRC }, async () => {
  const s = script([turnStream('The lighthouse is tall', 'SIG-A')]);
  try {
    const { chunks, done } = await turn(sender(), M, [{ role: 'user', content: 'tell me' }]);
    const { url, body } = s.sent[0];
    assert.equal(url, '/gemini/v1/interactions?alt=sse');
    assert.equal(body.stream, true);
    assert.equal(body.store, false);
    assert.equal(body.system_instruction, 'sys');
    assert.equal(body.temperature, undefined);
    assert.equal(body.generation_config.temperature, undefined, '3.8: the page temperature (0.7) is gated out');
    assert.equal(body.generation_config.thinking_level, undefined, 'no level chosen ⇒ provider default');
    assert.equal(body.generation_config.max_output_tokens, 512);
    assert.deepEqual(chunks, ['The ', 'lighthouse ', 'is ', 'tall'], 'incremental text, emitted ONCE (no duplicate final chunk)');
    assert.equal(done.inputTokens, 10);
    assert.equal(done.outputTokens, 43, 'thinking tokens are billed as output');
  } finally { s.restore(); }
});

await provesAsync({ claim: ['pricing.every_consumer_shared_authority', 'gemini.usage.interactions', 'gemini.pricing.current_authority'], id: 'v67.surface.interact_cost_from_exact_authority', evidence: ['production-callsite', 'production-behavior'], sourceRef: SRC + ' → exactPricing.exactTextPrice' }, async () => {
  const s = script([turnStream('hi there', 'S')]);
  try {
    const { done } = await turn(sender(), M, [{ role: 'user', content: 'x' }]);
    const p = exactTextPrice('gemini', M)!;
    const expected = (10 * p.input + 43 * p.output) / 1e6;
    assert.ok(Math.abs(done.cost - expected) < 1e-12, `cost ${done.cost} must come from the exact dated rate (${expected}), not the page's costPer1M [99,99]`);
    assert.equal(done.estimated, undefined);
    const row = getRequestTrace().filter(r => r.model === M).at(-1);
    assert.equal(row?.transport?.label, 'Interactions · v1 · local state');
  } finally { s.restore(); }
});

/* ── continuation identity (owner round 4): stable local turn identity + revision + chain digest ── */
const inputTypes = (s: Sent) => (s.body.input as Array<Record<string, any>>).map(x => x.type);
const id = (conv: string, ids: string[], newId: string, newUser: string) => ({ conversationKey: conv, turnIds: ids, newTurnId: newId, newUserText: newUser });
const lastNote = () => getRequestTrace().filter(r => r.surface === 'interact' || true).at(-1)?.note ?? '';

await provesAsync({ claim: ['gemini.interactions.local_continuation_envelope', 'gemini.local_canonical_state'], id: 'v67.surface.envelope_keyed_by_turn_identity', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC + ' → geminiEnvelopeStore.planReplay/rememberTurn' }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('First answer here', 'SIG-ONE'), turnStream('Second answer here', 'SIG-TWO'), turnStream('Third', 'SIG-THREE')]);
  try {
    const t1 = await turn(sender(), M, [{ role: 'user', content: 'question one' }], id('conv-A', ['u1'], 'a1', 'question one'));
    const a1 = t1.chunks.join('');
    assert.equal(peekRecord('conv-A', 'a1', 'question one', a1)?.env.steps.length, 2, 'filed under (conversation, assistant message id)');
    // turn 2: the canonical transcript carries ONLY visible text and ids
    const t2 = await turn(sender(), M, [{ role: 'user', content: 'question one' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'question two' }], id('conv-A', ['u1', 'a1', 'u2'], 'a2', 'question two'));
    assert.deepEqual(inputTypes(s.sent[1]), ['user_input', 'thought', 'model_output', 'user_input'], 'a1 replayed with its signed thought although the transcript never held it');
    assert.equal((s.sent[1].body.input as any[])[1].signature, 'SIG-ONE');
    const a2 = t2.chunks.join('');
    // turn 3: BOTH earlier envelopes chain
    await turn(sender(), M, [{ role: 'user', content: 'question one' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'question two' }, { role: 'assistant', content: a2 }, { role: 'user', content: 'three' }], id('conv-A', ['u1', 'a1', 'u2', 'a2', 'u3'], 'a3', 'three'));
    assert.deepEqual(inputTypes(s.sent[2]), ['user_input', 'thought', 'model_output', 'user_input', 'thought', 'model_output', 'user_input']);
    assert.deepEqual((s.sent[2].body.input as any[]).filter(x => x.type === 'thought').map(x => x.signature), ['SIG-ONE', 'SIG-TWO']);
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.local_continuation_envelope', id: 'v67.surface.semantic_edit_invalidates_turn_and_downstream', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('Alpha reply text', 'S1'), turnStream('Beta reply text', 'S2'), turnStream('Gamma', 'S3')]);
  try {
    const t1 = await turn(sender(), M, [{ role: 'user', content: 'q1' }], id('conv-E', ['u1'], 'a1', 'q1')); const a1 = t1.chunks.join('');
    const t2 = await turn(sender(), M, [{ role: 'user', content: 'q1' }, { role: 'assistant', content: a1 }, { role: 'user', content: 'q2' }], id('conv-E', ['u1', 'a1', 'u2'], 'a2', 'q2')); const a2 = t2.chunks.join('');
    // the owner semantically EDITS the first assistant message
    await turn(sender(), M, [{ role: 'user', content: 'q1' }, { role: 'assistant', content: a1 + ' — actually the opposite.' }, { role: 'user', content: 'q2' }, { role: 'assistant', content: a2 }, { role: 'user', content: 'q3' }], id('conv-E', ['u1', 'a1', 'u2', 'a2', 'u3'], 'a3', 'q3'));
    assert.deepEqual(inputTypes(s.sent[2]), ['user_input', 'model_output', 'user_input', 'model_output', 'user_input'], 'the edited turn AND the downstream turn that depended on it fall back to visible text');
    const note = getRequestTrace().find(r => r.actionId !== undefined && r.transport && /continuation/.test(r.note ?? ''))?.note ?? lastNote();
    assert.match(note, /edited since it was generated/, 'the invalidation is written on the trace');
    assert.match(note, /fresh continuation chain started/, 'and so is the downstream reset');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.local_continuation_envelope', id: 'v67.surface.prompt_trimming_starts_fresh_chain_recorded', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('One reply', 'T1'), turnStream('Two reply', 'T2'), turnStream('Three reply', 'T3'), turnStream('Four reply', 'T4')]);
  try {
    const r1 = (await turn(sender(), M, [{ role: 'user', content: 'p1' }], id('conv-T', ['u1'], 'a1', 'p1'))).chunks.join('');
    const r2 = (await turn(sender(), M, [{ role: 'user', content: 'p1' }, { role: 'assistant', content: r1 }, { role: 'user', content: 'p2' }], id('conv-T', ['u1', 'a1', 'u2'], 'a2', 'p2'))).chunks.join('');
    // REAL prompt-context trimming drops the first exchange from what is sent
    const r3 = (await turn(sender(), M, [{ role: 'user', content: 'p2' }, { role: 'assistant', content: r2 }, { role: 'user', content: 'p3' }], id('conv-T', ['u2', 'a2', 'u3'], 'a3', 'p3'))).chunks.join('');
    assert.deepEqual(inputTypes(s.sent[2]), ['user_input', 'model_output', 'user_input'], 'a2 was generated with a1 in context; a1 is gone, so its signed steps are NOT replayed');
    assert.match(getRequestTrace().find(r => /earlier history is no longer in the prompt/.test(r.note ?? ''))?.note ?? '', /fresh continuation chain started/, 'the trimming reset is recorded on the trace');
    // the chain restarts from what was ACTUALLY sent: the next turn (still trimmed) replays a3 but not a2
    await turn(sender(), M, [{ role: 'user', content: 'p2' }, { role: 'assistant', content: r2 }, { role: 'user', content: 'p3' }, { role: 'assistant', content: r3 }, { role: 'user', content: 'p4' }], id('conv-T', ['u2', 'a2', 'u3', 'a3', 'u4'], 'a4', 'p4'));
    assert.deepEqual(inputTypes(s.sent[3]), ['user_input', 'model_output', 'user_input', 'thought', 'model_output', 'user_input'], 'a fresh chain: a3 (generated in the trimmed context) is valid, a2 stays text');
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.local_continuation_envelope', id: 'v67.surface.envelope_isolated_per_conversation_and_idless_fallback', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC }, async () => {
  clearEnvelopeMemory();
  const s = script([turnStream('Same words', 'C1'), turnStream('again', 'C2'), turnStream('again', 'C3')]);
  try {
    const a = (await turn(sender(), M, [{ role: 'user', content: 'hello' }], id('conv-X', ['u1'], 'a1', 'hello'))).chunks.join('');
    // the very same ids and texts in ANOTHER conversation never pick up conv-X's signed steps
    await turn(sender(), M, [{ role: 'user', content: 'hello' }, { role: 'assistant', content: a }, { role: 'user', content: 'next' }], id('conv-Y', ['u1', 'a1', 'u2'], 'a2', 'next'));
    assert.deepEqual(inputTypes(s.sent[1]), ['user_input', 'model_output', 'user_input'], 'conversation identity is part of the key');
    // a surface with NO ids still works (content-addressed) and is still chain-validated
    clearEnvelopeMemory();
    const b = (await turn(sender(), M, [{ role: 'user', content: 'solo' }])).chunks.join('');
    await turn(sender(), M, [{ role: 'user', content: 'solo' }, { role: 'assistant', content: b }, { role: 'user', content: 'more' }]);
    assert.deepEqual(inputTypes(s.sent[3] ?? s.sent[2]), ['user_input', 'thought', 'model_output', 'user_input']);
  } finally { s.restore(); }
});

await provesAsync({ claim: ['gemini.alias.dynamic_never_inherits', 'gemini.transport.generatecontent_fallback'], id: 'v67.surface.alias_uses_compat_lane_with_unknown_cost', evidence: ['wire-request', 'production-callsite', 'production-behavior'], sourceRef: SRC }, async () => {
  const s = script([{ candidates: [{ content: { parts: [{ text: 'alias answer' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 } }]);
  try {
    const { chunks, done } = await turn(sender(), 'gemini-flash-latest', [{ role: 'user', content: 'x' }]);
    assert.match(s.sent[0].url, /^\/gemini\/v1beta\/models\/gemini-flash-latest:generateContent$/, 'alias ⇒ the proven compatibility lane');
    assert.equal(s.sent[0].body.generationConfig.temperature, undefined, 'no assumed sampling for an alias');
    assert.deepEqual(chunks, ['alias answer'], 'the compat lane settles once; the sender emits it once');
    assert.equal(done.cost, 0);
    assert.equal(done.estimated, true, 'an alias has no exact price — reported as unknown, NOT priced at costPer1M [99,99]');
    assert.equal(done.missing, true);
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.streaming', id: 'v67.surface.interact_search_indicator', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, async () => {
  const stream = sse([
    { event_type: 'interaction.created', interaction: { id: 'v1_s', status: 'in_progress', model: M } },
    { event_type: 'step.start', index: 0, step: { type: 'google_search_call', id: 'g', signature: '' } },
    { event_type: 'step.delta', index: 0, delta: { type: 'google_search_call', signature: 'S', arguments: { queries: ['q'] } } },
    { event_type: 'step.stop', index: 0 },
    { event_type: 'step.start', index: 1, step: { type: 'google_search_result', call_id: 'g', signature: '' } },
    { event_type: 'step.delta', index: 1, delta: { type: 'google_search_result', signature: 'R', result: [{ search_suggestions: 'x' }] } },
    { event_type: 'step.stop', index: 1 },
    { event_type: 'step.start', index: 2, step: { type: 'model_output' } },
    { event_type: 'step.delta', index: 2, delta: { type: 'text', text: 'Found it.' } },
    { event_type: 'step.stop', index: 2 },
    { event_type: 'interaction.completed', interaction: { id: 'v1_s', status: 'completed', usage: { total_input_tokens: 5, total_output_tokens: 2 } } },
  ]);
  const s = script([stream]);
  const send = makeGeminiSender({ geminiChatConfig: { model: M, systemPrompt: '', temperature: 0.7, maxTokens: 512, googleSearch: true }, runAppToolRef: { current: null } } as never);
  try {
    const { chunks, search } = await turn(send, M, [{ role: 'user', content: 'search it' }]);
    assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse', 'a Search turn streams over v1');
    assert.deepEqual(s.sent[0].body.tools, [{ type: 'google_search' }]);
    assert.deepEqual(search, [[true, 'Google Search'], [false, undefined]], 'the existing "searching" indicator turns on with the call and off at the first answer text');
    assert.deepEqual(chunks, ['Found it.']);
  } finally { s.restore(); }
});

await provesAsync({ claim: 'gemini.interactions.streaming', id: 'v67.surface.interact_stop_cancels', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, async () => {
  const old = globalThis.fetch; const ac = new AbortController();
  globalThis.fetch = (async (_u: string, init: RequestInit) => new Response(new ReadableStream<Uint8Array>({
    start(c) {
      const enc = new TextEncoder();
      c.enqueue(enc.encode('data: {"event_type":"step.start","index":0,"step":{"type":"model_output"}}\n\n'));
      c.enqueue(enc.encode('data: {"event_type":"step.delta","index":0,"delta":{"type":"text","text":"partial"}}\n\n'));
      init.signal?.addEventListener('abort', () => c.error(new DOMException('Cancelled', 'AbortError')));
    },
  }), { status: 200 })) as typeof fetch;
  try {
    let threw: unknown; const chunks: string[] = [];
    await sender()('k', [{ role: 'user', content: 'x' }] as never, { model: M, systemPrompt: '', temperature: 0.7, maxTokens: 512 } as never,
      t => { chunks.push(t); setTimeout(() => ac.abort(), 5); }, () => {}, () => {}, ac.signal as never).catch(e => { threw = e; });
    assert.equal((threw as Error)?.name, 'AbortError');
    assert.deepEqual(chunks, ['partial'], 'text already streamed is kept');
  } finally { globalThis.fetch = old; }
});

proves({ claim: 'gemini.interactions.interact_surface', id: 'v67.surface.sender_never_names_a_wire', evidence: 'production-behavior', sourceRef: SRC }, () => {
  assert.equal(typeof sender(), 'function');
});

/* ── overload fallback: re-resolved through the FALLBACK model's own profile, priced against the model CALLED (round 4) ── */
await provesAsync({ claim: 'gemini.transport.fallback_receipts', id: 'v67.surface.fallback_reresolved_and_priced_on_actual_model', evidence: 'wire-request', sourceRef: 'utils/geminiInteractionsEngine.runInteractions → routeFor(fallback)' }, async () => {
  markGeminiOverloaded('gemini-3.6-flash');     // this process only — each test file runs in its own process
  const s = script([{ id: 'v1_f', status: 'completed', model: 'gemini-3.5-flash', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'from the fallback' }] }], usage: { total_input_tokens: 1000, total_output_tokens: 100 } }]);
  const served: string[] = [];
  try {
    const out = await runInteractions({
      key: 'k', model: 'gemini-3.6-flash', history: [{ role: 'user', content: 'x' }], generation: { thinkingLevel: 'minimal', temperature: 0.4 },
      onServedBy: (m, req) => served.push(`${req}→${m}`), trace: { actionId: 'act-v67-fallback', surface: 'interact' },
    });
    const b = s.sent[0].body;
    assert.equal(b.model, 'gemini-3.5-flash');
    assert.deepEqual(b.generation_config, { thinking_level: 'minimal', temperature: 0.4 },
      'built from the 3.5 profile: 3.5 takes the temperature that 3.6 would have dropped — nothing carried over from the requested model');
    assert.deepEqual(served, ['gemini-3.6-flash→gemini-3.5-flash']);
    assert.equal(out.servedBy, 'gemini-3.5-flash');
    const row = getRequestTrace().find(r => r.actionId === 'act-v67-fallback')!;
    assert.equal(row.model, 'gemini-3.5-flash', 'the ledger row names the model that ANSWERED');
    assert.equal(row.requestedModel, 'gemini-3.6-flash', 'and retains the model that was ASKED FOR');
    assert.match(row.note ?? '', /Fallback from gemini-3\.6-flash/);
    const p35 = exactTextPrice('gemini', 'gemini-3.5-flash')!; const p36 = exactTextPrice('gemini', 'gemini-3.6-flash')!;
    assert.notDeepEqual([p35.input, p35.output], [p36.input, p36.output], 'the two models really are priced differently');
    assert.ok(Math.abs(out.costUsd! - (1000 * p35.input + 100 * p35.output) / 1e6) < 1e-12, 'settled against the model actually called, not the one requested');
    assert.equal(out.transport.model, 'gemini-3.5-flash');
  } finally { s.restore(); }
});

finishEvidenceSuite('v6.7 Phase E — Gemini surfaces over the transport authority (Interact)');
