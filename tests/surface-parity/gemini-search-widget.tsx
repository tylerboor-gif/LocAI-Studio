import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { QuickAsk } from '../../src/components/QuickAsk';
import { ToolDisclosure } from '../../src/components/ToolDisclosure';
import { FALLBACK_CHAT, geminiGenerate } from '../../src/utils/gemini';
import { makeGeminiSender } from '../../src/utils/senders';
import { settleGeminiTokens } from '../../src/utils/geminiSettlement';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const textOf = (n: TestRenderer.ReactTestInstance | string): string => {
  if (typeof n === 'string') return n;
  const html = (n.props as { dangerouslySetInnerHTML?: { __html?: string } })?.dangerouslySetInnerHTML?.__html;
  return (html ? html.replace(/<[^>]+>/g, '') : '') + n.children.map(textOf).join('');   // MessageContent renders markdown as HTML
};
const WIDGET = '<div class="container"><a class="chip" href="https://www.google.com/search?q=wasm">WebAssembly</a></div>';
const interaction = (model: string) => ({
  id: 'v1_q', status: 'completed', model,
  steps: [
    { type: 'thought', signature: 'S0' },
    { type: 'google_search_call', id: 'g1', signature: 'S1', arguments: { queries: ['what is wasm', 'webassembly overview'] } },
    { type: 'google_search_result', call_id: 'g1', signature: 'S2', result: [{ search_suggestions: WIDGET }] },
    { type: 'model_output', content: [{ type: 'text', text: 'WASM stands for WebAssembly.', annotations: [
      { type: 'url_citation', url: 'https://mozilla.org/wasm', title: 'mozilla.org', start_index: 0, end_index: 4 },
      { type: 'url_citation', url: 'https://webassembly.org', title: 'webassembly.org', start_index: 5, end_index: 9 },
    ] }] },
  ],
  usage: { total_input_tokens: 100, total_output_tokens: 20, total_thought_tokens: 30 },
});
function script(reply: unknown) {
  const sent: Array<{ url: string; body: any }> = []; const old = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return typeof reply === 'string' ? new Response(reply, { status: 200 }) : new Response(JSON.stringify(reply), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
/** A complete interaction, replayed as the SSE events Google streams (steps by index; annotations as their own delta). */
function toSse(it: any, opts: { annotations?: boolean } = { annotations: true }): string {
  const evs: any[] = [{ event_type: 'interaction.created', interaction: { id: it.id, status: 'in_progress', model: it.model } }];
  it.steps.forEach((st: any, index: number) => {
    const { type, id, call_id } = st;
    evs.push({ event_type: 'step.start', index, step: { type, ...(id ? { id } : {}), ...(call_id ? { call_id } : {}), ...(type === 'thought' || type === 'model_output' ? {} : { signature: '' }) } });
    if (type === 'thought') evs.push({ event_type: 'step.delta', index, delta: { type: 'thought_signature', signature: st.signature } });
    else if (type === 'model_output') for (const b of st.content) {
      evs.push({ event_type: 'step.delta', index, delta: { type: 'text', text: b.text } });
      if (opts.annotations && b.annotations) evs.push({ event_type: 'step.delta', index, delta: { type: 'text_annotation', annotations: b.annotations } });
    } else evs.push({ event_type: 'step.delta', index, delta: { type, signature: st.signature, ...(st.arguments ? { arguments: st.arguments } : {}), ...(st.result ? { result: st.result } : {}) } });
    evs.push({ event_type: 'step.stop', index });
  });
  evs.push({ event_type: 'interaction.completed', interaction: { id: it.id, status: 'completed', usage: it.usage } });
  return evs.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
}
const tick = () => new Promise(r => setTimeout(r, 30));

await provesAsync({ claim: 'search.widget.regression', id: 'v67.search.quickask_widget_renders_interactions_grounding', evidence: 'production-mount', sourceRef: 'components/QuickAsk ← geminiTurn (Interactions google_search)' }, async () => {
  const s = script(interaction('gemini-3.5-flash-lite'));
  const spend: number[] = [];
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<QuickAsk geminiKey="k" models={FALLBACK_CHAT} onSpend={(n: number) => spend.push(n)} />); });
    const input = r.root.findByProps({ className: 'quickask-input' });
    await act(async () => { input.props.onFocus(); input.props.onChange({ target: { value: 'What is WASM' } }); });
    await act(async () => { r.root.findByProps({ className: 'quickask-pill' }).props.onSubmit({ preventDefault() {} }); await tick(); });

    // the request went out on the stable Interactions route with the google_search tool, pinned model, store:false
    assert.equal(s.sent[0].url, '/gemini/v1/interactions');
    assert.deepEqual(s.sent[0].body.tools, [{ type: 'google_search' }]);
    assert.equal(s.sent[0].body.store, false);
    assert.equal(s.sent[0].body.model, 'gemini-3.5-flash-lite', 'a pinned Lite, not the -latest alias');

    const text = textOf(r.root);
    // EXISTING presentation, unchanged: label · answer · bare-domain source links
    assert.match(text, /Grounded — 2 sources · gemini-3\.5-flash-lite/, 'the existing "Grounded — N sources · model" label');
    assert.match(text, /WASM stands for WebAssembly\./);
    const links = r.root.findAll(n => n.type === 'a').map(a => [a.props.href, textOf(a)]);
    assert.deepEqual(links, [['https://mozilla.org/wasm', 'mozilla.org'], ['https://webassembly.org', 'webassembly.org']]);
    // the EXISTING privacy / tier disclosure survives verbatim
    assert.match(text, /Runs on your Gemini key\. Paid-tier traffic is not used for training; if this\s*key's project is unbilled, free-tier traffic may be used to improve Google's products\./);
    // PROVIDER-REQUIRED suggestions are displayed (sandboxed, like the Image page), not dropped
    const frame = r.root.findByProps({ 'data-search-suggestions': true });
    assert.equal(frame.props.srcDoc, WIDGET);
    assert.equal(frame.props.sandbox, 'allow-popups allow-popups-to-escape-sandbox');
    assert.equal(frame.props.title, 'Google Search suggestions');
    // the search surcharge is stated as quota-dependent, never as zero or as a certainty
    assert.match(text, /5,000 requests a month are free across Gemini 3\.x on a paid key, then \$14 per 1,000/);
    assert.match(text, /can't see your remaining allowance, so this ask may have added up to \$0\.028/);
    assert.equal(spend.length, 1, 'token spend is reported once');
    assert.ok(spend[0] > 0 && spend[0] < 0.001, 'onSpend carries TOKEN cost only — the search fee is not folded in as if certain');
    await act(async () => r.unmount());
  } finally { s.restore(); }
});

await provesAsync({ claim: 'search.widget.regression', id: 'v67.search.ungrounded_ask_has_no_search_ui', evidence: 'production-mount', sourceRef: 'components/QuickAsk' }, async () => {
  const s = script({ id: 'v1_n', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'From memory.' }] }], usage: { total_input_tokens: 5, total_output_tokens: 3 } });
  try {
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<QuickAsk geminiKey="k" models={FALLBACK_CHAT} onSpend={() => {}} />); });
    await act(async () => { r.root.findByProps({ className: 'quickask-input' }).props.onFocus(); });
    await act(async () => { r.root.findAll(n => n.type === 'input' && n.props.type === 'checkbox')[0].props.onChange({ target: { checked: false } }); });
    await act(async () => { r.root.findByProps({ className: 'quickask-input' }).props.onChange({ target: { value: 'hi' } }); });
    await act(async () => { r.root.findByProps({ className: 'quickask-pill' }).props.onSubmit({ preventDefault() {} }); await tick(); });
    assert.equal(s.sent[0].body.tools, undefined);
    const text = textOf(r.root);
    assert.match(text, /From the model, not the web · gemini-3\.5-flash-lite/);
    assert.equal(r.root.findAll(n => n.props?.['data-search-suggestions']).length, 0);
    assert.doesNotMatch(text, /may have added up to/, 'no search fee sentence when no search ran');
    await act(async () => r.unmount());
  } finally { s.restore(); }
});

await provesAsync({ claim: 'search.widget.regression', id: 'v67.search.interact_tool_event_carries_suggestions', evidence: 'production-mount', sourceRef: 'senders.makeGeminiSender → ChatToolEvent → components/ToolDisclosure' }, async () => {
  const s = script(toSse(interaction('gemini-3.8-flash')));
  try {
    const events: any[] = [];
    const send = makeGeminiSender({ geminiChatConfig: { model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 512, googleSearch: true }, runAppToolRef: { current: null } } as never);
    await send('k', [{ role: 'user', content: 'What is WASM' }] as never,
      { model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 512, onToolEvent: (e: unknown) => events.push(e) } as never,
      () => {}, () => {}, () => {}, new AbortController().signal as never);
    const ev = events.find(e => e.tool === 'web_search');
    assert.match(ev.title, /^Google Search — 2 sources$/, 'the existing event title is unchanged');
    assert.deepEqual(ev.links, ['https://mozilla.org/wasm', 'https://webassembly.org']);
    assert.deepEqual(ev.suggestionsHtml, [WIDGET]);
    assert.equal(s.sent[0].url, '/gemini/v1/interactions?alt=sse', 'Interact streams a Search turn');
    let r!: TestRenderer.ReactTestRenderer;
    await act(async () => { r = TestRenderer.create(<ToolDisclosure events={[ev]} />); });
    const frame = r.root.findByProps({ 'data-search-suggestions': true });
    assert.equal(frame.props.srcDoc, WIDGET, 'displayed in the always-visible part of the row, not inside the collapsed body');
    await act(async () => r.unmount());
  } finally { s.restore(); }
});

await provesAsync({ claim: 'search.widget.regression', id: 'v67.search.streamed_turn_without_citations_degrades_honestly', evidence: 'production-behavior', sourceRef: 'senders.makeGeminiSender' }, async () => {
  const s = script(toSse(interaction('gemini-3.8-flash'), { annotations: false }));
  try {
    const events: any[] = [];
    const send = makeGeminiSender({ geminiChatConfig: { model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 512, googleSearch: true }, runAppToolRef: { current: null } } as never);
    await send('k', [{ role: 'user', content: 'q' }] as never, { model: 'gemini-3.8-flash', systemPrompt: '', temperature: 0.7, maxTokens: 512, onToolEvent: (e: unknown) => events.push(e) } as never,
      () => {}, () => {}, () => {}, new AbortController().signal as never);
    const ev = events.find(e => e.tool === 'web_search');
    assert.ok(ev, 'a search that RAN is still shown');
    assert.match(ev.title, /Search executed · no citations returned/, 'and says plainly that no citations came back');
    assert.deepEqual(ev.suggestionsHtml, [WIDGET], 'the provider-required suggestions still display');
  } finally { s.restore(); }
});

await provesAsync({ claim: ['gemini.pricing.current_authority', 'gemini.usage.interactions', 'pricing.every_consumer_shared_authority'], id: 'v67.pricing.legacy_trace_equals_exact_settlement', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'utils/gemini.geminiGenerate → geminiSettlement.settleGeminiTokens' }, async () => {
  const usageMetadata = { promptTokenCount: 1000, cachedContentTokenCount: 200, candidatesTokenCount: 100, thoughtsTokenCount: 50 };
  const reply = { candidates: [{ content: { parts: [{ text: 'ok' }] }, groundingMetadata: { webSearchQueries: ['a', 'b'] } }], usageMetadata };
  const s = script(reply);
  try {
    const result = await geminiGenerate({ key: 'k', model: 'gemini-3.5-flash', contents: [{ role: 'user', parts: [{ text: 'x' }] }], googleSearch: true, trace: { actionId: 'act-legacy-exact', surface: 'compare-chat' } } as never);
    const row = getRequestTrace().find(r => r.actionId === 'act-legacy-exact')!;
    assert.equal(result.costUsd, null);assert.equal(result.usageReceipt?.confidence, 'unknown', 'compatibility surface keeps the actual incomplete receipt');
    const expected = settleGeminiTokens('gemini-3.5-flash', { inputTokens: 1000, cachedInputTokens: 200, billedOutputTokens: 150, thoughtTokens: 50, searchQueries: 2 });
    assert.equal(row.usage?.billing?.modelUsd, expected.billing?.modelUsd, 'the model subtotal IS the exact-resolver receipt (no family lookup)');
    assert.equal(row.usage?.usd, undefined, 'quota-dependent Search cannot be a complete settled total');
    assert.equal(row.usage?.confidence, 'unknown');
    assert.equal(row.usage?.billing?.pricingConfidence, 'unknown');
    assert.equal(row.usage?.billing?.releasedReservationUsd, 0);
    assert.equal(row.usage?.cachedInputTokens, 200, 'cached tokens are priced at the cache rate');
    assert.ok(Math.abs((row.usage?.possibleAdditionalUsd ?? 0) - 0.028) < 1e-12, 'search fee is possibleAdditional (quota-dependent), per query');
    assert.match(row.usage?.source ?? '', /quota-dependent|5,000 free/i);
    // an alias has no exact rate: UNKNOWN on the row, never a neighbour's price
    await geminiGenerate({ key: 'k', model: 'gemini-flash-latest', contents: [{ role: 'user', parts: [{ text: 'x' }] }], trace: { actionId: 'act-legacy-alias', surface: 'compare-chat' } } as never);
    const alias = getRequestTrace().find(r => r.actionId === 'act-legacy-alias')!;
    assert.equal(alias.usage?.usd, undefined);
    assert.equal(alias.usage?.confidence, 'unknown');
  } finally { s.restore(); }
});

await provesAsync({claim: 'search.widget.regression', id:'v6854.reissue.suggestion_only_compact_inspectable',evidence:'production-mount',sourceRef:'Real ToolDisclosure, original suggestion HTML visible independently of optional evidence'},async()=>{
 let root!:TestRenderer.ReactTestRenderer;
 await act(async()=>{root=TestRenderer.create(<ToolDisclosure events={[{id:'only',tool:'web_search',title:'Search executed',suggestionsHtml:[WIDGET]}]}/>);});
 const head=root.root.findByProps({className:'tool-disclosure-head'});assert.equal(head.props.disabled,false);assert.equal(head.props['aria-expanded'],false);
 const frame=root.root.findByType('iframe');assert.equal(frame.props.srcDoc,WIDGET);assert.ok(frame.props.sandbox.includes('allow-same-origin'));assert.ok(!frame.props.sandbox.includes('allow-scripts'));assert.equal(frame.props.style.height,64);
 await act(async()=>head.props.onClick());assert.match(textOf(root.root),/no structured citation URLs returned/);assert.equal(root.root.findAllByType('iframe').length,1);await act(async()=>root.unmount());
});
await provesAsync({claim:'search.widget.regression',id:'v6854.ii.search.multiple_fragments_one_visible_group',evidence:'production-mount',sourceRef:'Real shared ToolDisclosure retains five independent original fragments, source count and collapsed optional details'},async()=>{
 const fragments=Array.from({length:5},(_,i)=>`<a href="https://www.google.com/search?q=${i}" style="display:inline-block;width:${100+i*45}px">Search ${i}</a>`);let r!:TestRenderer.ReactTestRenderer;
 await act(async()=>{r=TestRenderer.create(<ToolDisclosure events={[{id:'multi',tool:'web_search',title:'Google Search',suggestionsHtml:fragments,status:'completed',links:['https://example.com/structured']} ]}/>);});
 try{assert.equal(r.root.findAllByProps({className:'tool-search-suggestions'}).length,1);assert.deepEqual(r.root.findAllByType('iframe').map(f=>f.props.srcDoc),fragments);assert.ok(r.root.findAllByType('iframe').every(f=>f.props.style.width!=='100%'&&!f.props.sandbox.includes('allow-scripts')));assert.equal(r.root.findByProps({className:'tool-disclosure-head'}).props['aria-expanded'],false);assert.match(textOf(r.root),/1 structured sources/);await act(async()=>r.root.findByProps({className:'tool-disclosure-head'}).props.onClick());assert.deepEqual(r.root.findAllByType('a').map(n=>n.props.href),['https://example.com/structured']);assert.equal(r.root.findAllByType('iframe').length,5);}finally{await act(async()=>r.unmount());}
});

finishEvidenceSuite('v6.7 Phase E — Search widget preserved on Interactions; trace = settlement');
