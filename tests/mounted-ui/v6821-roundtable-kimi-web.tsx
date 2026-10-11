// c3: retained owner-failure regression now exercises canonical standalone search, cache-write accounting and later-seat continuation.
// v6.8.2.1 corrective-2 — REPLAY of the owner's live failure (Oct 8, 09:42 PM): Grok and GPT answered, then Kimi K3 with
// Web enabled (withheld under the strict ceiling) returned a receipt with 10,752 cache-write tokens, and GLM and Claude were
// refused 'unbounded, unauthorized billing'. Derived from:
// v6.8.2.1 Lane A — Scenario R1: a bounded mixed-provider Roundtable CONVERSATION, not admission only.
// Mounted RoundtableWorkspace → the production speaker App uses (makeRunRoundtableSpeaker) → the real shared broker and
// durable budget → each provider's NATIVE wire. Only the network edge is replaced, and it answers like the provider:
// streamed, substantive replies with usage. $0 — no provider, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { canonicalTextRates } from '../../src/utils/exactPricing';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { classifyHubFailure } from '../../src/utils/hubFailure';
import { setRepoTransport } from '../../src/utils/repoIntel';
import { structuredConversationFailure } from '../../src/components/ConversationFailure';
console.warn = () => {};
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const sse = (events: unknown[], named = false) => new Response(events.map(e => (named ? `event: ${(e as { type: string }).type}\n` : '') + `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const chatSse = (text: string, usage: { prompt_tokens: number; completion_tokens: number }) =>
  sse([...text.match(/.{1,24}/gs)!.map(t => ({ choices: [{ delta: { content: t } }] })), { choices: [{ delta: {}, finish_reason: 'stop' }], usage }, '[DONE]']);
const REPLY: Record<string, string> = {
  gpt: 'GPT view: ship the Hub closeout fix before any new surface; it unblocks both owner workflows.',
  xai: 'Grok view: agree on closeout first, but budget a small Test Lab pass so the radial does not regress.',
  anthropic: 'Claude view: sequence it as verify-then-accept; GPT and Grok are right that closeout is the bottleneck.',
  gemini: 'Gemini view: add the canary regression as the acceptance gate so we know closeout really works.',
  kimi: 'Kimi view: ground the pick in the Judgment shape first; the local-worker evidence path is what Grok and GPT referenced.',
  zai: 'GLM view: agreed — Hub closeout, then the canary gate.',
};
const USAGE = { prompt_tokens: 1200, completion_tokens: 60 };
type Call = { url: string; body: any };
/* Variant 2 isolates the broker fix: Kimi returns NO usage at all, so its charge is genuinely unreported. Withheld tools
   leave a plain request whose documented cap bounds it — later seats must still run (bounded, not unbounded exposure). */
let kimiNoUsage = false;
/* AUDIT (corrective-2): the live Kimi seat shows a preamble plus its OWN "Not sent" refusal — a second Kimi request was
   attempted and refused. Variant `loop` reproduces that shape: hop 1 ends in a $web_search call although Web was withheld. */
let kimiLoop = false, kimiHop = 0;
setRepoTransport({ status: async () => ({ snapshot: 'current', files: 1, indexedAt: 1, readOnly: true, operations: ['search', 'list', 'read'] }),
  search: async (q: string) => ({ snapshot: 'current', indexedAt: 1, query: q, files: 1, lines: 1, readOnly: true, hits: [{ path: 'src/utils/governor/protocol.ts', hash: 'h1', startLine: 1, endLine: 1, text: 'export interface Judgment {}', reason: 'symbol' }] }),
  list: async () => ({ snapshot: 'current', paths: ['src/utils/governor/protocol.ts'] }), read: async () => ({ snapshot: 'current', path: 'src/utils/governor/protocol.ts', text: 'export interface Judgment {}' }) } as never);
const calls: Call[] = [];
globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
  const url = String(input), body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
  calls.push({ url, body });
  if (/\/openai\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.gpt, USAGE);
  if (/^\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.xai, USAGE);
  if(/\/kimi\/v1\/tools\/search$/.test(url))return Response.json(kimiNoUsage?{billing_content_unobservable:true}:{search_results:[{title:'Governor evidence',url:'https://example.com/governor',snippet:'Closeout first, with a canary gate.'}]});
  /* Kimi K3: the exact live receipt shape — 155 fresh + 10,752 cache-write input, 3,487 output of which 3,359 reasoning. */
  if (/\/kimi\/v1\/chat\/completions/.test(url) && kimiLoop && kimiHop++ === 0) return sse([
    ...'I\'ll ground my pick in the actual governor protocol before nominating.'.match(/.{1,24}/gs)!.map(t => ({ choices: [{ delta: { content: t } }] })),
    { choices: [{ delta: { tool_calls: [{ index: 0, id: 'call-src-1', type: 'function', function: { name: body.tools?.find((t:any)=>t.function?.name==='moonshot_search') ? 'moonshot_search' : '$web_search', arguments: JSON.stringify({ text_query: 'Governor evidence closeout' }) } }] } }] },
    { choices: [{ delta: {}, finish_reason: 'tool_calls' }], ...(kimiNoUsage ? {} : { usage: { prompt_tokens: 10907, completion_tokens: 3487, cache_write_tokens: 10752, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 3359 } } }) }, '[DONE]']);
  if (/\/kimi\/v1\/chat\/completions/.test(url)) return sse([...REPLY.kimi.match(/.{1,24}/gs)!.map(t => ({ choices: [{ delta: { content: t } }] })), { choices: [{ delta: {}, finish_reason: 'stop' }], ...(kimiNoUsage ? {} : { usage: { prompt_tokens: 10907, completion_tokens: 3487, cache_write_tokens: 10752, prompt_tokens_details: { cached_tokens: 0 }, completion_tokens_details: { reasoning_tokens: 3359 } } }) }, '[DONE]']);
  if (/\/zai\//.test(url)) return chatSse(REPLY.zai, USAGE);
  if (/\/anthropic\/v1\/messages/.test(url)) return sse([
    { type: 'message_start', message: { usage: { input_tokens: 1200 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    ...REPLY.anthropic.match(/.{1,24}/gs)!.map(t => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })),
    { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 60 } }, { type: 'message_stop' }], true);
  if (/\/gemini\/v1\/interactions/.test(url)) return sse([
    { event_type: 'interaction.created', interaction: { id: 'int-r1', model: 'gemini-3.5-flash', status: 'in_progress' } },
    { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
    ...REPLY.gemini.match(/.{1,24}/gs)!.map(t => ({ event_type: 'step.delta', index: 0, delta: { type: 'text', text: t } })),
    { event_type: 'step.stop', index: 0 },
    { event_type: 'interaction.completed', interaction: { id: 'int-r1', model: 'gemini-3.5-flash', status: 'completed', usage: { total_input_tokens: 1200, total_output_tokens: 60, total_cached_tokens: 0 } } }]);
  throw new Error(`Unexpected network call ${url}`);
}) as typeof fetch;

for (const [noUsage, loop] of [[false, false], [true, false], [false, true], [true, true]] as const) await provesAsync({ claim: ['v6821.roundtable.unknown_spend_separation', 'v6821.roundtable.multi_seat_execution_recovery', 'v6821.roundtable.end_to_end_bench'], id: `v6821c2.kimi_web_withheld_${loop ? 'two_hop_source_loop' : 'single_hop'}_${noUsage ? 'unreported_usage' : 'cache_write_receipt'}`, evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'RoundtableWorkspace → makeRunRoundtableSpeaker → canonical standalone service adapter → inferenceFetch (per-call holds + bounded classification) → Kimi K3 cache-write receipts → later seats' }, async () => {
  kimiNoUsage = noUsage; kimiLoop = loop; kimiHop = 0; calls.length = 0;
  const deps = { apiKey: 'fixture', claudeKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', mcpServers: [], openaiKey: 'fixture', pendingToolCalls: { current: [] }, xaiPriceFor: () => null, deepseekKey: '', zaiKey: 'fixture', alibabaKey: '', alibabaApiBase: '' };
  const participants = ['xai', 'gpt', 'kimi', 'zai', 'anthropic'] as const;
  const models = { xai: 'grok-4.7', gpt: 'gpt-6.1-sol', kimi: 'kimi-k3', zai: 'glm-5.3-flash', anthropic: 'claude-sonnet-5-5' };
  const p = newProject(`Kimi web replay ${noUsage} ${loop}`);
  /* Owner configuration from the screenshot: $1.00 ceiling, Kimi's Web ON, Unknown spend NOT allowed, unpriced tools NOT allowed. */
  p.roundtable = { participants: [...participants], models, rounds: 1, spendCeiling: 1, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 1, origin: 'user-selection', confirmedAt: 1 }, locaiSource: loop ? 'auto' : 'off', transcriptMode: 'full', tools: { kimi: { webSearch: true } } } as never;
  await saveProjects('compare', [p]);
  const charges: any[] = [];
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<RoundtableWorkspace connections={[]} available={[...participants] as never} models={Object.fromEntries(participants.map(s => [s, [{ id: models[s], label: models[s] }]])) as never} onSeatSpend={c => { charges.push(c); }} runSpeaker={makeRunRoundtableSpeaker(deps as never)} />); });
  await settle();
  const input = root.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0];
  await act(async () => input.props.onChange({ target: { value: 'Nominate the next build target.' } }));
  await act(async () => root.root.findAll(n => n.type === 'button' && n.children.includes('Ask the room'))[0].props.onClick());
  for (let i = 0; i < 100 && calls.filter(c => /anthropic/.test(c.url)).length === 0; i++) await settle(25);
  await settle(150);
  const turn = (await loadProjects('compare')).find((x: any) => x.id === p.id)!.chats[0].messages.filter((m: any) => m.role === 'assistant');
  const by = (s: string) => turn.find((m: any) => m.speaker === s)!;
  // Kimi's Web tool was WITHHELD (owner never allowed unpriced tools): the transmitted request is plain text.
  const kimiWire = calls.find(c => /kimi/.test(c.url))!.body;
  console.log('OWNER SEQUENCE', JSON.stringify(turn.map((m:any)=>({speaker:m.speaker,status:m.participation?.status,text:m.content}))), 'SERVICE REQUESTS',calls.filter(c=>/\/tools\//.test(c.url)).length);
  assert.match(JSON.stringify(kimiWire.tools??[]),/moonshot_search/,'known-priced standalone Web authorized under the strict ceiling');
  assert.doesNotMatch(JSON.stringify(kimiWire.tools??[]),/\$web_search/,'legacy tool never advertised');
  assert.equal(by('kimi').participation.status, 'completed');
  // Kimi's receipt is PRICED from first-party K3 rates, including the 5-minute cache write — no longer "model Unknown".
  if (loop) {
    /* Kimi emitted a $web_search call although the broker had WITHHELD Web from its wire (live-run shape). The sender must not
       echo a search the request never carried, nor bill a search fee for it. */
    const kimiCalls = calls.filter(c => /kimi/.test(c.url));
    assert.equal(kimiCalls.filter(c=>/chat\/completions/.test(c.url)).length,2,'search result continuation');
    assert.equal(kimiCalls.filter(c=>/tools\/search/.test(c.url)).length,1,'one standalone Search Basic invocation');
    assert.equal(by('kimi').content.includes(REPLY.kimi),true,'substantive answer after search');
    const serviceTrace=getRequestTrace().filter(r=>r.provider==='kimi'&&/tools\/search/.test(r.endpoint??'')).at(-1)!;
    assert.equal(serviceTrace.usage?.usd,noUsage?undefined:.002,'actual documented search charge or bounded unresolved exposure');
  }
  if (!noUsage) { const kimi = charges.find(c => c.speaker === 'kimi')!;
    const expected = ((155 * 3 + 10752 * 3 + 3487 * 15) / 1e6)*(loop?2:1)+(loop?.002:0);
    assert.ok(Math.abs(kimi.usd - expected) < 1e-9, `Kimi K3 receipt ${kimi.usd} (expected ${expected}: every hop priced, incl. 5-min cache writes)`); }
  else { const row = getRequestTrace().filter(r => r.provider === 'kimi').at(-1)!; assert.ok(row, 'Kimi dispatched'); }
  // The seats AFTER Kimi run — the exact owner failure.
  for (const s of ['zai', 'anthropic']) {
    assert.equal(by(s).content, REPLY[s === 'zai' ? 'zai' : 'anthropic'], `${s} answered after Kimi`);
    assert.equal(by(s).participation.status, 'completed');
  }
  for (const s of ['xai', 'gpt']) assert.equal(by(s).participation.status, 'completed');
  assert.doesNotMatch(JSON.stringify(turn), /cannot guarantee|credential-required|Check this provider/, 'no budget refusal and no false key advice');
  await act(async () => root.unmount());
});
await provesAsync({ claim: 'v6821.roundtable.unknown_spend_separation', id: 'v6821c2.refusal_classification', evidence: ['production-behavior'], sourceRef: 'hubFailure.classifyHubFailure → ConversationFailure' }, async () => {
  const msg = 'LocAI cannot guarantee the $1.00 ceiling because earlier unreported billing on this budget is unbounded. Request not sent. 1 earlier request has unreported, unauthorized billing.';
  assert.equal(classifyHubFailure(msg), 'cost-uncertainty', 'a budget refusal is not an auth failure');
  assert.equal(classifyHubFailure('HTTP 401 Unauthorized: invalid api key'), 'credential-required', 'real auth failures still classify');
  const f = structuredConversationFailure(new Error(msg), { sentToProvider: false });
  assert.doesNotMatch(f.action ?? '', /key in Accounts/); assert.match(f.action ?? '', /Not a key problem/);
});
finishEvidenceSuite('v6.8.2.1 corrective-2 · Kimi standalone Web + cache-write owner-sequence replay · $0');
