// v6.8.2.2 Lane D — FAITHFUL REPLAY of owner Roundtable Session 3 (2026-10-09 ~10:27, v6.8.2.1 c3-final).
// Kimi K3 FIRST of EIGHT seats, $1.00 ceiling, Unknown spend NOT authorized, Search Basic ON for Kimi, memory tool live.
// Kimi's documented stream shapes (platform.kimi.ai/docs/api/chat.md, retrieved 2026-10-09): reasoning_content deltas,
// a finish chunk that may carry per-choice `usage` (no cache breakdown), and — with stream_options.include_usage — a
// SEPARATE final chunk whose `choices` is an EMPTY array and whose top-level `usage` carries the cache breakdown.
// Mounted RoundtableWorkspace → production makeRunRoundtableSpeaker → real broker + durable budget → native wires.
// Only the network edge is replaced. $0 — no provider, no network.
import './setup';
import { strict as assert } from 'node:assert';
import { writeFileSync, mkdirSync } from 'node:fs';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { economicSnapshot } from '../../src/utils/durableBudget';
import { setAlibabaPricingScope } from '../../src/data/alibabaContracts';
setAlibabaPricingScope('ap-northeast-1');
console.warn = () => {};
const settle = (ms = 60) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const sseText = (events: unknown[]) => events.map(e => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('');
const sse = (events: unknown[], named = false) => new Response(events.map(e => (named ? `event: ${(e as { type: string }).type}\n` : '') + `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
const chunks = (t: string) => t.match(/.{1,24}/gs)!;
const chatSse = (text: string) => sse([...chunks(text).map(t => ({ choices: [{ index: 0, delta: { content: t } }] })), { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 40 } }, '[DONE]']);
export const SEATS = ['kimi', 'zai', 'anthropic', 'deepseek', 'alibaba', 'xai', 'gpt', 'gemini'] as const;
export const MODELS: Record<string, string> = { kimi: 'kimi-k3', zai: 'glm-5.3-flash', anthropic: 'claude-sonnet-5-5', deepseek: 'deepseek-flash', alibaba: 'qwen3.8-flash', xai: 'grok-4.7', gpt: 'gpt-6.1-sol', gemini: 'gemini-3.5-flash' };
const REPLY: Record<string, string> = {
  kimi: 'Verifiable web evidence lets a decision be checked, not trusted. Per https://platform.kimi.ai/docs/api/overview the Kimi API is OpenAI-compatible (see also https://platform.kimi.ai/docs/models).',
  zai: 'GLM: building on Kimi — citations make disagreement productive.', anthropic: 'Claude: and provenance lets us audit which claim moved the decision.',
  deepseek: 'DeepSeek: verifiable sources also bound hallucination risk.', alibaba: 'Qwen: currency matters — a dated source beats a remembered one.',
  xai: 'Grok: evidence turns opinions into checkable bets.', gpt: 'GPT: and it keeps the table honest about what was actually searched.', gemini: 'Gemini: so the receipt and the citation should travel together.',
};
const OWNER_PROMPT = "Alright nerds round off: Give one short observation about why verifiable web evidence matters in AI decision-making. Kimi specifically: use your Web Search Basic tool to find a current factual source about Moonshot's Kimi API, cite its URL, and incorporate the finding into your answer. Subsequent models should build briefly on the preceding answers.";
/** Kimi usage-frame variants, all documented or documented-adjacent shapes. */
export type UsageShape = 'documented-both' | 'empty-choices-only' | 'choice-only' | 'absent';
export type HopPlan = 'sequential' | 'batched';
type KimiUsage = { prompt_tokens: number; completion_tokens: number; total_tokens: number; cached_tokens?: number; prompt_tokens_details?: { cached_tokens: number; cache_write_tokens: number } };
function kimiFrames(opts: { text?: string; reasoning: string; toolCalls?: Array<{ id: string; name: string; args: Record<string, unknown> }>; usage: KimiUsage; shape: UsageShape; finish: string }): unknown[] {
  const head = { id: 'cmpl-fixture', object: 'chat.completion.chunk', created: 1, model: 'kimi-k3' };
  const out: unknown[] = [{ ...head, choices: [{ index: 0, delta: { role: 'assistant', content: '' }, finish_reason: null }] }];
  for (const r of chunks(opts.reasoning)) out.push({ ...head, choices: [{ index: 0, delta: { reasoning_content: r }, finish_reason: null }] });
  for (const t of opts.text ? chunks(opts.text) : []) out.push({ ...head, choices: [{ index: 0, delta: { content: t }, finish_reason: null }] });
  for (const [i, c] of (opts.toolCalls ?? []).entries()) {
    const a = JSON.stringify(c.args);
    out.push({ ...head, choices: [{ index: 0, delta: { tool_calls: [{ index: i, id: c.id, type: 'function', function: { name: c.name, arguments: '' } }] }, finish_reason: null }] });
    out.push({ ...head, choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: a.slice(0, 9) } }] }, finish_reason: null }] });
    out.push({ ...head, choices: [{ index: 0, delta: { tool_calls: [{ index: i, function: { arguments: a.slice(9) } }] }, finish_reason: null }] });
  }
  const choiceUsage = { prompt_tokens: opts.usage.prompt_tokens, completion_tokens: opts.usage.completion_tokens, total_tokens: opts.usage.total_tokens };
  const withChoiceUsage = opts.shape === 'documented-both' || opts.shape === 'choice-only';
  out.push({ ...head, choices: [{ index: 0, delta: {}, finish_reason: opts.finish, ...(withChoiceUsage ? { usage: choiceUsage } : {}) }] });
  if (opts.shape === 'documented-both' || opts.shape === 'empty-choices-only') out.push({ ...head, choices: [], usage: opts.usage });
  out.push('[DONE]');
  return out;
}
export interface ReplayCall { url: string; body: any; at: number }
export interface ReplayResult { turn: any[]; calls: ReplayCall[]; requests: any[]; traces: any[]; charges: any[]; errorBanner: string; projectId: string; spendNotice: string; spendLine: string; inherited: boolean }
/** Runs the owner sequence through the mounted production Roundtable and returns the durable/trace evidence. */
export async function replaySession3(variant: { shape: UsageShape; hops: HopPlan; spend?: Record<string, unknown>; glmNoUsage?: boolean; order?: readonly string[]; claudeOutputTokens?: number; kimiSearch?: boolean }, afterRun?: (root:TestRenderer.ReactTestRenderer,result:ReplayResult)=>Promise<void>): Promise<ReplayResult> {
  const calls: ReplayCall[] = [];
  let kimiHop = 0;
  // Owner's visible Kimi receipt: 385 fresh + 2,560 cached input, 887 output across the seat.
  const usageFor = (hop: number): KimiUsage => hop === 0
    ? { prompt_tokens: 1600, completion_tokens: 300, total_tokens: 1900, cached_tokens: 1280, prompt_tokens_details: { cached_tokens: 1280, cache_write_tokens: 0 } }
    : hop === 1 ? { prompt_tokens: 1345, completion_tokens: 287, total_tokens: 1632, cached_tokens: 1280, prompt_tokens_details: { cached_tokens: 1280, cache_write_tokens: 0 } }
    : { prompt_tokens: 1700, completion_tokens: 300, total_tokens: 2000, cached_tokens: 0, prompt_tokens_details: { cached_tokens: 0, cache_write_tokens: 0 } };
  globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
    const url = String(input), body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ url, body, at: Date.now() });
    if (/\/kimi\/v1\/tools\/search$/.test(url)) return Response.json({ search_results: [{ title: 'Kimi API overview', url: 'https://platform.kimi.ai/docs/api/overview', snippet: 'OpenAI-compatible Chat Completions.' }, { title: 'Model list', url: 'https://platform.kimi.ai/docs/models', snippet: 'K3, K2.7 Code, K2.6.' }] });
    if (/\/kimi\/v1\/chat\/completions/.test(url)) {
      const hop = kimiHop++;
      const hasMemory = (body.tools ?? []).some((t: any) => t.function?.name === 'memory');
      const hasSearch = (body.tools ?? []).some((t: any) => t.function?.name === 'moonshot_search');
      const mem = { id: 'call_mem_1', name: 'memory', args: { command: 'manifest', path: '/memories' } };
      const search = { id: 'call_search_1', name: 'moonshot_search', args: { text_query: 'Moonshot Kimi API documentation' } };
      let plan: { text?: string; toolCalls?: typeof mem[]; finish: string };
      if (variant.hops === 'batched') plan = hop === 0 ? { text: 'Checking memory and searching.', toolCalls: [...(hasMemory ? [mem] : []), ...(hasSearch ? [search] : [])], finish: 'tool_calls' } : { text: REPLY.kimi, finish: 'stop' };
      else plan = hop === 0 && hasMemory ? { toolCalls: [mem], finish: 'tool_calls' } : hop <= 1 && hasSearch && !(body.messages ?? []).some((m: any) => m.tool_call_id === 'call_search_1') ? { toolCalls: [search], finish: 'tool_calls' } : { text: REPLY.kimi, finish: 'stop' };
      if (!plan.toolCalls?.length) plan = { text: REPLY.kimi, finish: 'stop' };
      return new Response(sseText(kimiFrames({ ...plan, reasoning: `Reasoning hop ${hop}: plan the answer.`, usage: usageFor(hop), shape: variant.shape })), { headers: { 'content-type': 'text/event-stream', 'x-request-id': `kimi-req-${hop}` } });
    }
    if (/\/zai\//.test(url)) return variant.glmNoUsage ? sse([...chunks(REPLY.zai).map(t => ({ choices: [{ index: 0, delta: { content: t } }] })), { choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }, '[DONE]']) : chatSse(REPLY.zai);
    if (/\/openai\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.gpt);
    if (/^\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.xai);
    if (/\/openai\/v1\/responses/.test(url)) return new Response(sseText([{ type: 'response.output_text.delta', delta: REPLY.gpt }, { type: 'response.completed', response: { id: 'gpt-fixture', output: [], usage: { input_tokens: 900, output_tokens: 40 } } }, '[DONE]']), { headers: { 'content-type': 'text/event-stream' } });
    if (/^\/v1\/responses/.test(url)) return new Response(sseText([{ type: 'response.output_text.delta', delta: REPLY.xai }, { type: 'response.completed', response: { id: 'xai-fixture', output: [], usage: { input_tokens: 900, output_tokens: 40 } } }, '[DONE]']), { headers: { 'content-type': 'text/event-stream' } });
    if (/\/alibaba[^/]*\/.*chat\/completions/.test(url)) return chatSse(REPLY.alibaba);
    if (/\/alibaba[^/]*\/.*\/responses/.test(url)) return new Response(sseText([{ type: 'response.output_text.delta', delta: REPLY.alibaba }, { type: 'response.completed', response: { id: 'qwen-fixture', output: [], usage: { input_tokens: 900, output_tokens: 40 } } }, '[DONE]']), { headers: { 'content-type': 'text/event-stream' } });
    if (/\/deepseek\/v1\/responses/.test(url)) return Response.json({ id: 'ds-fixture', output: [{ type: 'message', content: [{ type: 'output_text', text: REPLY.deepseek }] }], output_text: REPLY.deepseek, usage: { input_tokens: 900, output_tokens: 40, input_tokens_details: { cached_tokens: 0 } } });
    if (/\/anthropic\/v1\/messages/.test(url)) return sse([
      { type: 'message_start', message: { usage: { input_tokens: 900 } } }, { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      ...chunks(REPLY.anthropic).map(t => ({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: t } })),
      { type: 'content_block_stop', index: 0 }, { type: 'message_delta', delta: { stop_reason: 'end_turn' }, usage: { output_tokens: variant.claudeOutputTokens ?? 40 } }, { type: 'message_stop' }], true);
    if (/\/gemini\/v1\/interactions/.test(url)) return sse([
      { event_type: 'interaction.created', interaction: { id: 'int-s3', model: 'gemini-3.5-flash', status: 'in_progress' } }, { event_type: 'step.start', index: 0, step: { type: 'model_output' } },
      ...chunks(REPLY.gemini).map(t => ({ event_type: 'step.delta', index: 0, delta: { type: 'text', text: t } })), { event_type: 'step.stop', index: 0 },
      { event_type: 'interaction.completed', interaction: { id: 'int-s3', model: 'gemini-3.5-flash', status: 'completed', usage: { total_input_tokens: 900, total_output_tokens: 40, total_cached_tokens: 0 } } }]);
    throw new Error(`Unexpected network call ${url}`);
  }) as typeof fetch;
  const deps = { apiKey: 'fixture', claudeKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', mcpServers: [], openaiKey: 'fixture', pendingToolCalls: { current: [] }, xaiPriceFor: () => null, deepseekKey: 'fixture', zaiKey: 'fixture', alibabaKey: 'fixture', alibabaApiBase: '/alibaba-api/ap-northeast-1/llm-fixture/compatible-mode' };
  const p = newProject(`Session 3 replay ${variant.shape} ${variant.hops}`);
  p.roundtable = { participants: [...(variant.order ?? SEATS)], models: MODELS, rounds: 1, spendCeiling: 1, locaiSource: 'off', transcriptMode: 'full', tools: { kimi: { webSearch: variant.kimiSearch ?? true } }, ...(variant.spend ?? {}) } as never;
  await saveProjects('compare', [p]);
  const charges: any[] = [];
  const memoryRuns: string[] = [];
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<RoundtableWorkspace connections={[]} available={[...SEATS] as never}
    models={Object.fromEntries(SEATS.map(s => [s, [{ id: MODELS[s], label: MODELS[s] }]])) as never}
    onSeatSpend={c => { charges.push(c); return undefined; }} runSpeaker={makeRunRoundtableSpeaker(deps as never)}
    onRunAppTool={async (name, args) => { memoryRuns.push(`${name}:${String((args as { command?: string }).command)}`); return 'Manifest: /memories/Shared_Memories.md — (empty)'; }} />); });
  await settle();
  const input = root.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0];
  await act(async () => input.props.onChange({ target: { value: OWNER_PROMPT } }));
  await act(async () => root.root.findAll(n => n.type === 'button' && n.children.includes('Ask the room'))[0].props.onClick());
  for (let i = 0; i < 160; i++) {
    const proj = (await loadProjects('compare')).find((x: any) => x.id === p.id);
    const done = proj?.chats[0].messages.filter((m: any) => m.role === 'assistant' && m.participation).length ?? 0;
    if (done >= (variant.order ?? SEATS).length) break;
    await settle(25);
  }
  await settle(200);
  const turn = (await loadProjects('compare')).find((x: any) => x.id === p.id)!.chats[0].messages.filter((m: any) => m.role === 'assistant');
  const traces = getRequestTrace().filter(r => r.actionId?.includes(p.id));
  const budgetId = traces.find(r => r.budgetId)?.budgetId;
  const requests = budgetId ? economicSnapshot({ id: budgetId, ceilingUsd: 1 }).requests : [];
  const textOf = (n: any): string => typeof n === 'string' ? n : (n?.children ?? []).map(textOf).join('');
  const errorBanner = root.root.findAll(n => typeof n.props?.className === 'string' && /error|banner/.test(n.props.className)).map(n => textOf(n).slice(0, 600)).join(' | ');
  const spendNotice = root.root.findAll(n => n.props?.['data-spend-notice'] !== undefined && typeof n.type === 'string').map(textOf).join(' | ');
  const spendLine = root.root.findAll(n => n.props?.['data-spend-live'] !== undefined && typeof n.type === 'string').map(textOf).join(' | ');
  const inherited = root.root.findAll(n => n.props?.['data-spend-inherited'] !== undefined && typeof n.type === 'string').length > 0;
  const result={ turn, calls, requests, traces, charges: [...charges, { memoryRuns }], errorBanner, projectId: p.id, spendNotice, spendLine, inherited };
  if(afterRun)await afterRun(root,result);
  await act(async () => root.unmount());
  return result;
}
/** Redacted per-request evidence table (no keys, no bodies, no search content). */
export function evidenceTable(r: ReplayResult) {
  return r.requests.map(q => {
    const trace = r.traces.find(t => t.economicRequestId === q.id);
    const matching = trace ? r.calls.filter(c => c.url === trace.endpoint || trace.endpoint?.endsWith(c.url)) : [];
    const ordinal = trace ? r.traces.filter(t=>t.endpoint===trace.endpoint).findIndex(t=>t.economicRequestId===q.id) : -1;
    const wire = matching[ordinal];
    return { economicRequestId: q.id.slice(0, 8), actionId: q.actionId.slice(-24), provider: q.provider, model: q.model, stage: q.stage, kind: trace?.kind, endpoint: trace?.endpoint,
      state: q.state, reservedUsdAtAdmission: trace?.reservedUsd, knownUsd: q.knownUsd, confidence: q.confidence, unknownAuthorized: q.unknownAuthorized ?? null,
      wireFingerprint: q.wireFingerprint, providerRequestId: q.providerRequestId, exposure: q.exposure ? { classification: q.exposure.classification, amountUsd: q.exposure.amountUsd, basis: q.exposure.basis } : null,
      traceNote: trace?.note?.slice(0, 160), usageConfidence: trace?.usage?.confidence, usageSource: trace?.usage?.source?.slice(0, 120), usagePricing: trace?.usage?.billing?.pricingConfidence,
      sentCap: wire?.body ? { max_tokens: wire.body.max_tokens, max_completion_tokens: wire.body.max_completion_tokens } : undefined,
      sentTools: wire?.body?.tools?.map((t: any) => t.function?.name ?? t.type) };
  });
}
const OUT = 'docs/qualification/v6.8.2.2/replay';
if (process.env.LOCAI_REPLAY_BASELINE === '1') {
  mkdirSync(OUT, { recursive: true });
  for (const [label, v] of [['faithful-session3', { shape: 'documented-both', hops: 'sequential' }], ['glm-first-unreported-usage', { shape: 'documented-both', hops: 'sequential', glmNoUsage: true, order: ['zai', 'kimi', 'anthropic', 'deepseek', 'alibaba', 'xai', 'gpt', 'gemini'] }]] as const) {
    const r = await replaySession3(v as never);
    const out = { label, summary: r.turn.map((m: any) => `${m.speaker}:${m.participation?.status}`).join(' '), refusals: r.turn.filter((m: any) => m.participation?.status === 'skipped').map((m: any) => `${m.speaker}: ${m.participation?.reason}`), table: evidenceTable(r) };
    writeFileSync(`${OUT}/${process.env.LOCAI_REPLAY_TAG ?? 'run'}-${label}.json`, JSON.stringify(out, null, 1));
    console.log(`REPLAY ${label}: ${out.summary}`); for (const x of out.refusals) console.log('   REFUSED', x.slice(0, 220));
  }
}
if (process.env.LOCAI_REPLAY_EXPLORE === '1') {
  mkdirSync(OUT, { recursive: true });
  for (const shape of ['documented-both', 'empty-choices-only', 'choice-only', 'absent'] as UsageShape[]) for (const hops of ['sequential', 'batched'] as HopPlan[]) {
    const r = await replaySession3({ shape, hops });
    const summary = r.turn.map((m: any) => `${m.speaker}:${m.participation?.status}`).join(' ');
    const table = evidenceTable(r);
    writeFileSync(`${OUT}/explore-${shape}-${hops}.json`, JSON.stringify({ shape, hops, summary, kimiCalls: r.calls.filter(c => /kimi/.test(c.url)).map(c => c.url), memory: r.charges.at(-1), table, firstRefusal: r.turn.find((m: any) => m.participation?.status === 'skipped')?.participation?.reason }, null, 1));
    console.log(`EXPLORE ${shape}/${hops}: ${summary}`);
    for (const row of table.filter(t => t.exposure)) console.log('   ', row.provider, row.stage, row.kind, row.endpoint, row.state, JSON.stringify(row.exposure), row.usageSource, JSON.stringify(row.sentCap));
  }
}
void assert;
