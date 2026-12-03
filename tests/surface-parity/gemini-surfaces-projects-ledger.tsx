import '../support/setup';
import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { makeGeminiProjectSender } from '../../src/utils/senders';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { beginRequestTrace, finishRequestTrace } from '../../src/utils/requestTrace';
import { RequestTracePanel } from '../../src/components/RequestTracePanel';
import { ChatPage } from '../../src/pages/Chat';
import { rateOrNull } from '../../src/utils/pricing';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const M = 'gemini-3.8-flash';

await provesAsync({ claim: ['gemini.pricing.exact_visible','gemini.pricing.alias_unknown_honest'], id: 'v67.closure.actual_composer_exact_or_explicit_unknown', evidence: ['production-mount','production-behavior'], sourceRef: 'App priceFor → ChatPage composer estimate' }, async () => {
  const props={sessionKey:'closure-gemini-chat',apiKey:'fixture',provider:'gemini',apiBase:'/gemini',config:{model:M,systemPrompt:'',temperature:0.7,maxTokens:8192},messages:[],setMessages:()=>{},onSpend:()=>{},input:'Explain this project',setInput:()=>{},onRunAppTool:undefined};
  let r!: TestRenderer.ReactTestRenderer;
  const text=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
  try {
    await act(async()=>{r=TestRenderer.create(<ChatPage {...props as never} costPer1M={rateOrNull('gemini',M)} />);});
    assert.match(text(r.root), /~\$\d+\.\d{4}/,'the composer shows its exact-rate estimate');
    assert.doesNotMatch(text(r.root),/rate unknown/);
    await act(async()=>{r.update(<ChatPage {...props as never} config={{...props.config,model:'gemini-flash-latest'} as never} costPer1M={null} />);});
    assert.match(text(r.root), /Dynamic alias · exact price unknown until the served model is known/);
  } finally {await act(async()=>r?.unmount());}
});
const sse = (evs: Array<Record<string, unknown>>) => evs.map(e => `event: ${e.event_type}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
const stream = sse([
  { event_type: 'interaction.created', interaction: { id: 'v1_p', status: 'in_progress', model: M } },
  { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'Project ' } },
  { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'answer' } },
  { event_type: 'step.stop', index: 0 },
  { event_type: 'interaction.completed', interaction: { id: 'v1_p', status: 'completed', usage: { total_input_tokens: 20, total_output_tokens: 5, total_thought_tokens: 10 } } },
]);
const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');

await provesAsync({ claim: ['gemini.surface.projects', 'gemini.usage.interactions'], id: 'v67.surface.projects_sender_streams_and_prices_exactly', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'senders.makeGeminiProjectSender → geminiTurn' }, async () => {
  const sent: Array<{ url: string; body: any }> = []; const old = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => { sent.push({ url: String(url), body: JSON.parse(String(init.body)) }); return new Response(stream, { status: 200 }); }) as typeof fetch;
  try {
    const chunks: string[] = []; let usage: any;
    await makeGeminiProjectSender({ geminiKey: 'k' } as never)({
      model: M, messages: [{ role: 'user', content: 'hello project' }], system: 'be brief', signal: new AbortController().signal,
      temperature: 0.7, maxTokens: 300, reasoningEffort: 'high', onChunk: (t: string) => chunks.push(t), onUsage: (u: unknown) => { usage = u; },
    } as never);
    assert.equal(sent[0].url, '/gemini/v1/interactions?alt=sse');
    assert.equal(sent[0].body.store, false);
    assert.deepEqual(sent[0].body.generation_config, { thinking_level: 'high', max_output_tokens: 300 }, 'the seat’s level is kept (valid for 3.8); the temperature is gated out');
    assert.deepEqual(chunks, ['Project ', 'answer'], 'streamed once, not re-emitted');
    const p = exactTextPrice('gemini', M)!;
    assert.ok(Math.abs(usage.cost - (20 * p.input + 15 * p.output) / 1e6) < 1e-12, 'spend is the exact dated rate, thinking billed as output');
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'gemini.receipt.transport_truth', id: 'v67.surface.ledger_shows_transport_and_fallback', evidence: ['production-mount', 'production-behavior'], sourceRef: 'components/RequestTracePanel' }, async () => {
  const row = beginRequestTrace({
    actionId: 'act-ledger-1', surface: 'interact', provider: 'gemini', model: 'gemini-3.6-flash', requestedModel: 'gemini-3.8-flash', kind: 'fallback', attempt: 1,
    transport: { family: 'interactions', apiVersion: 'v1', stateMode: 'local-stateless', store: false, streaming: true, needs: ['text'], label: 'Interactions · v1 · local state' },
  } as never);
  finishRequestTrace(row.id, 'ok', { inputTokens: 5, outputTokens: 2, usd: 0.00002, confidence: 'derived' } as never, { note: 'Fallback from gemini-3.8-flash' });
  const alias = beginRequestTrace({
    actionId: 'act-ledger-2', surface: 'interact', provider: 'gemini', model: 'gemini-flash-latest', kind: 'initial', attempt: 1,
    transport: { family: 'generate-content', apiVersion: 'v1beta', stateMode: 'local-stateless', store: false, streaming: false, needs: ['text'], dynamicAlias: true, compatReason: '"gemini-flash-latest" is a dynamic alias Google re-points', label: 'generateContent · v1beta · alias' },
  } as never);
  finishRequestTrace(alias.id, 'ok', { confidence: 'unknown' } as never, {});
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<RequestTracePanel />); });
  const text = textOf(r.root);
  assert.match(text, /Interactions · v1 · local state/, 'the wire is visible on the row');
  assert.match(text, /store:false/);
  assert.match(text, /asked for gemini-3\.8-flash/, 'requested vs actual model is visible');
  assert.match(text, /answered and priced as gemini-3\.6-flash/);
  assert.match(text, /dynamic alias Google re-points/, 'an alias says it is a compat lane and why');
  await act(async () => r.unmount());
});

provesStatic({ claim: 'gemini.authority.every_surface', id: 'v67.surface.no_direct_geminiGenerate_callers', sourceRef: 'src/**/* call-site scan' }, () => {
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const f of readdirSync(dir)) {
      const p = join(dir, f);
      if (statSync(p).isDirectory()) { walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(f)) continue;
      const path = p.replace(/\\/g, '/');
      if (path === 'src/utils/gemini.ts' || path === 'src/utils/geminiTurn.ts') continue;
      /* Speed (v6.8.8.5 session 3): the evidence harness wraps RegExp.test and checks every line of 120+ characters against every source
         file read so far, so testing each line of 1,047 files took 94 s. A plain indexOf (not wrapped) skips files and lines that
         cannot match; the lines that can match are tested by the same two expressions as before. */
      const text = readFileSync(p, 'utf8');
      if (text.indexOf('geminiGenerate') < 0) continue;
      text.split('\n').forEach((l, i) => { if (l.indexOf('geminiGenerate') >= 0 && /\bgeminiGenerate\s*\(/.test(l) && !/^\s*(\*|\/\/)/.test(l)) offenders.push(`${path}:${i + 1}`); });
    }
  };
  walk('src');
  assert.deepEqual(offenders, [], 'every Gemini surface goes through the transport authority (geminiTurn); none picks a wire itself');
});

finishEvidenceSuite('v6.7 Phase E — Projects sender, ledger receipt, call-site guard');
