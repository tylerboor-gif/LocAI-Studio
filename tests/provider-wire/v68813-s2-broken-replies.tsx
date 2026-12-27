// v6.8.8.13 session 2, the review fixes for Claude, Gemini and the surfaces: a reply that broke off is not a finished one
// and is not free; Claude's message_delta counts replace message_start's; the last tool round keeps the tool list and says
// tool_choice none; Anthropic's own tool blocks and a paused turn go back as sent; the output-limit notice is LocAI's and
// no model is sent it; a continuation the budget refuses leaves the seat's answer standing. Real senders, real pages, real
// broker; the only stand-in is `fetch` (and, for a Stop before anything left, a gate in front of the real sender).
// Made-up keys, no network, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act, useState } from 'react';
import TestRenderer from 'react-test-renderer';
import { ChatPage } from '../../src/pages/Chat';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { ProjectWorkspace } from '../../src/components/ProjectWorkspace';
import { makeClaudeSender, makeClaudeProjectSender, makeGeminiSender, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { claudeCost, resetBetweenToolsLock } from '../../src/utils/anthropic';
import { outputLimitNotice } from '../../src/utils/outputLimit';
import { DEFAULT_TOOL_ROUNDS } from '../../src/utils/toolCapabilities';
import { APP_TOOLS } from '../../src/utils/appTools';
import { serviceCost } from '../../src/utils/servicePricing';
import { takeInterruptedUsage } from '../../src/utils/inferenceBroker';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { flushRoundtables } from '../../src/utils/roundtableStore';
import { ensureProjectsLoaded, setProjects, getProjects } from '../../src/utils/projectStore';
import { getOutcomes } from '../../src/utils/telemetry';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const M = { claim: undefined as never, evidence: ['production-mount', 'wire-request'] as ['production-mount', 'wire-request'] };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);

/* ── the one stand-in ── */
const sent: Array<{ url: string; body: any }> = [];
type Answer = (body: any, n: number, init: RequestInit, url: string) => Response;
let answer: Answer;
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  assert.match(String(url), /\/v1\/messages|interactions/, `only Claude Messages and Gemini may be reached, got ${url}`);
  init!.signal?.throwIfAborted();
  const body = JSON.parse(String(init!.body)), n = sent.length; sent.push({ url: String(url), body });
  return answer(body, n, init!, String(url));
}) as typeof fetch;
const sse = (events: unknown[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });

/* Claude's events */
const start = (usage: Record<string, unknown> = { input_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }) => ({ type: 'message_start', message: { usage } });
const textBlock = (text: string, index = 0) => [{ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index, delta: { type: 'text_delta', text } }, { type: 'content_block_stop', index }];
const toolBlock = (id: string, name: string, input: unknown, index = 0, extra: Record<string, unknown> = {}, type = 'tool_use') => [{ type: 'content_block_start', index, content_block: { type, id, name, input: {}, ...extra } }, { type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } }, { type: 'content_block_stop', index }];
const ending = (stop = 'end_turn', usage: Record<string, unknown> = { output_tokens: 50 }) => [{ type: 'message_delta', delta: { stop_reason: stop }, usage }, { type: 'message_stop' }];
const reply = (text = 'ok', stop?: string, usage?: Record<string, unknown>) => sse([start(), ...textBlock(text), ...ending(stop, usage)]);

const HELLO = [{ role: 'user', content: 'Hello' }];
let k = 0;
const freshKey = () => `s2broken-${++k}`;
type Got = { chunks: string; done: any[]; error: any; events: any[] };
const collect = () => ({ chunks: '', done: [] as any[], error: undefined as any, events: [] as any[] });
const speaker = makeRunRoundtableSpeaker({ claudeKey: 'made-up', apiKey: '', geminiKey: 'made-up', kimiKey: '', openaiKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], xaiPriceFor: () => null, pendingToolCalls: { current: [] } } as never);
const run = async (g: Got, p: () => Promise<unknown>) => { try { await p(); } catch (e) { g.error = e; } return g; };
const MODEL = 'claude-sonnet-5-6';
const interact = (opts: Record<string, unknown> = {}, ref: unknown = null) => { resetBetweenToolsLock(); const g = collect(); const key = freshKey();
  return run(g, () => makeClaudeSender({ runAppToolRef: { current: ref } } as never)('made-up', HELLO as never, { model: MODEL, systemPrompt: '', temperature: 1, cacheIdentity: key, trace: { surface: 'interact', actionId: key }, onToolEvent: (e: any) => g.events.push(e), ...opts } as never, d => { g.chunks += d; }, () => {}, u => g.done.push(u))); };
const projects = () => { resetBetweenToolsLock(); const g = collect();
  return run(g, () => makeClaudeProjectSender({ claudeKey: 'made-up', mcpServers: [] })({ model: MODEL, system: '', messages: HELLO, temperature: 1, identity: { conversationKey: freshKey() }, onChunk: (d: string) => { g.chunks += d; }, onUsage: (u: unknown) => g.done.push(u) } as never)); };
const roundtable = (extra: Record<string, unknown> = {}) => { resetBetweenToolsLock(); const g = collect(); const key = freshKey();
  return run(g, () => speaker({ speaker: 'anthropic', model: MODEL, system: '', messages: HELLO, identity: { conversationKey: key }, onChunk: (d: string) => { g.chunks += d; }, onCost: (_u: number, r: unknown) => g.done.push(r), onToolEvent: (e: any) => g.events.push(e), trace: { surface: 'roundtable', actionId: key }, ...extra } as never)); };
const traceIds = () => new Set(getRequestTrace().map(t => t.id));
const newRows = (seen: Set<string>) => getRequestTrace().filter(t => !seen.has(t.id));

/* ── CLAUDE: a reply that broke off ── */
/* 1000 fresh + 2000 read + 400 written on sonnet-5-6: $0.0032 counted at the start, and no output count ever. */
const COUNTED = { input_tokens: 1000, cache_read_input_tokens: 2000, cache_creation_input_tokens: 400, output_tokens: 1 };
const HALF = [start(COUNTED), { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'half an answer' } }];
for (const [id, tail, says] of [
  ['clean_close', [], /closed before the reply ended/],
  ['error_event', [{ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }], /stopped before the reply ended: Overloaded/],
] as const) {
  await provesAsync({ ...C, id: `v68813.s2.claude_${id}_is_not_a_finished_reply`, sourceRef: 'anthropic.ts message_stop / error event → reading.soFar → senders.ts' }, async () => {
    for (const [door, ask] of [['interact', () => interact()], ['projects', projects], ['roundtable', () => roundtable()]] as const) {
      answer = () => sse([...HALF, ...tail]);
      const seen = traceIds(), before = sent.length, g = await ask();
      assert.equal(sent.length - before, 1, `${door}: one request`);
      assert.match(String(g.error?.message), says, `${door}: the turn ends as a failure`);
      assert.equal(g.done.length, 0, `${door}: never reported as a finished turn`);
      assert.equal(g.chunks, 'half an answer', `${door}: what arrived was shown`);
      const carried = takeInterruptedUsage(g.error)!;
      assert.equal(carried?.confidence, 'unknown', `${door}: unresolved, on the error for the surface to book`);
      near(carried.billing?.knownSubtotalUsd, 0.0032, `${door}: what Claude had counted stays known`);
      const rows = newRows(seen);
      assert.deepEqual(rows.map(r => [r.status, r.usage?.confidence]), [['unknown', 'unknown']], `${door}: the request row is not a $0 success`);
    }
  });
}

await provesAsync({ ...C, id: 'v68813.s2.claude_stop_reason_without_message_stop_still_finishes', sourceRef: 'anthropic.ts !ended && !stopReason' }, async () => {
  answer = () => sse([start(), ...textBlock('whole'), ending()[0]]);
  const g = await interact();
  assert.equal(g.error, undefined);
  assert.equal(g.done.length, 1);
});

/* ── CLAUDE: message_delta's counts are running totals ── */
await provesAsync({ ...C, id: 'v68813.s2.claude_search_turn_is_priced_on_the_closing_count', sourceRef: 'anthropic.ts message_delta usage → claudeCost' }, async () => {
  const model = 'claude-opus-5-6', search = serviceCost('anthropic.web_search', 1)!;
  /* Anthropic's documented web-search stream: 2,679 input tokens at the start, 10,682 at the end. */
  answer = () => sse([start({ input_tokens: 2679, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 3 }), ...textBlock('found it'),
    ...ending('end_turn', { input_tokens: 10682, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 510, server_tool_use: { web_search_requests: 1 } })]);
  const g = await interact({ model, webSearch: true });
  assert.ok(sent.at(-1)!.body.tools.some((t: any) => t.name === 'web_search'), 'the search tool left');
  const want = claudeCost(model, 10682, 510, { cacheRead: 0, cacheCreation: 0 }).cost + search;
  assert.equal(g.done[0].inputTokens, 10682, 'replaced, not added to the opening count');
  near(g.done[0].cost, want, 'cost');
  near(g.done[0].receipt.usd, want, 'receipt');
  /* and the cache counts */
  answer = () => sse([start({ input_tokens: 100, cache_read_input_tokens: 100, cache_creation_input_tokens: 10 }), ...textBlock('ok'), ...ending('end_turn', { input_tokens: 200, cache_read_input_tokens: 5000, cache_creation_input_tokens: 800, output_tokens: 50 })]);
  const c = await interact({ model });
  assert.equal(c.done[0].inputTokens, 6000);
  near(c.done[0].cost, claudeCost(model, 6000, 50, { cacheRead: 5000, cacheCreation: 800 }).cost, 'cache counts are replaced too');
});

/* ── CLAUDE: the tool loop ── */
const TOOLS = APP_TOOLS.slice(0, 2);
const TOOL = TOOLS[0]!.name;
const askForTool: Answer = (_b, n) => sse([start(), ...toolBlock(`toolu_${n}`, TOOL, {}), ...ending('tool_use')]);

await provesAsync({ ...C, id: 'v68813.s2.claude_last_round_keeps_the_tools_and_says_none', sourceRef: 'anthropic.ts writeNow → tool_choice' }, async () => {
  for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-sonnet-5']) {
    const before = sent.length;
    answer = (b, n, i, u) => (b.tool_choice?.type === 'none' ? reply('done') : askForTool(b, n, i, u));
    await roundtable({ model, fileTools: TOOLS, onFileTool: async () => 'ran', maxToolRounds: 3 });
    const bodies = sent.slice(before).map(s => s.body);
    assert.equal(bodies.length, 3, model);
    for (const b of bodies) assert.deepEqual(b.tools, bodies[0].tools, `${model}: the tool list is never changed under replayed thinking`);
    assert.deepEqual(bodies.map(b => b.tool_choice?.type), [undefined, undefined, 'none'], model);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_keeps_what_its_own_tools_returned', sourceRef: 'anthropic.ts server_tool_use / mcp_tool_use / *_tool_result → block.raw' }, async () => {
  for (const model of ['claude-opus-5-6', 'claude-sonnet-5']) {
    const found = { type: 'web_search_tool_result', tool_use_id: 'srv_1', content: [{ type: 'web_search_result', url: 'https://example.invalid/a', title: 'A', encrypted_content: 'x' }] };
    const mcp = { type: 'mcp_tool_result', tool_use_id: 'mcp_1', content: [{ type: 'text', text: 'from the server' }] };
    const before = sent.length;
    answer = () => sent.length - before === 1
      ? sse([start(), ...toolBlock('srv_1', 'web_search', { query: 'q' }, 0, {}, 'server_tool_use'), { type: 'content_block_start', index: 1, content_block: found }, { type: 'content_block_stop', index: 1 },
        ...toolBlock('mcp_1', 'read', { path: 'p' }, 2, { server_name: 's' }, 'mcp_tool_use'), { type: 'content_block_start', index: 3, content_block: mcp }, { type: 'content_block_stop', index: 3 },
        ...toolBlock('toolu_1', TOOL, {}, 4), ...ending('tool_use')])
      : reply('done');
    await roundtable({ model, fileTools: TOOLS, onFileTool: async () => 'ran', tools: { webSearch: true } });
    assert.equal(sent.length - before, 2, model);
    const echoed = sent.at(-1)!.body.messages.find((m: any) => m.role === 'assistant').content;
    assert.deepEqual(echoed.map((b: any) => b.type), ['server_tool_use', 'web_search_tool_result', 'mcp_tool_use', 'mcp_tool_result', 'tool_use'], `${model}: the whole turn goes back, in order`);
    assert.deepEqual(echoed[0].input, { query: 'q' });
    assert.deepEqual(echoed[1], found, `${model}: the result as sent`);
    assert.deepEqual([echoed[2].input, echoed[2].server_name], [{ path: 'p' }, 's']);
    assert.deepEqual(echoed[3], mcp);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_paused_turn_goes_on', sourceRef: 'anthropic.ts stop_reason pause_turn' }, async () => {
  const before = sent.length;
  answer = () => sent.length - before === 1
    ? sse([start(), ...textBlock('Looking. '), ...toolBlock('srv_9', 'web_search', { query: 'long' }, 1, {}, 'server_tool_use'), ...ending('pause_turn')])
    : reply('Found.');
  const g = await interact({ webSearch: true });
  assert.equal(g.error, undefined);
  assert.equal(sent.length - before, 2, 'the paused turn was sent back');
  const last = sent.at(-1)!.body.messages.at(-1);
  assert.equal(last.role, 'assistant');
  assert.deepEqual(last.content, [{ type: 'text', text: 'Looking. ' }, { type: 'server_tool_use', id: 'srv_9', name: 'web_search', input: { query: 'long' } }]);
  assert.deepEqual(sent.at(-1)!.body.tools, sent[before]!.body.tools);
  assert.equal(g.chunks, 'Looking. Found.');
  assert.equal(g.done.length, 1);
});

await provesAsync({ ...C, id: 'v68813.s2.claude_browser_action_reaches_the_card_as_browser', sourceRef: 'anthropic.ts toolset calls → onClientTool("browser", {action})' }, async () => {
  const before = sent.length, raised: Array<{ name: string; args: any }> = [];
  answer = () => sent.length - before === 1 ? sse([start(), ...toolBlock('toolu_nav', 'navigate', { url: 'https://example.invalid' }, 0, { toolset_name: 'browser' }), ...ending('tool_use')]) : reply('done');
  const off = subscribeApprovals(() => { for (const a of getPendingApprovals()) { raised.push({ name: a.name, args: a.args }); queueMicrotask(() => settleApproval(a.id, { approved: false, args: a.args })); } });
  try { await interact({ browserUse: true }, async () => 'ran'); } finally { off(); }
  assert.deepEqual([...new Set(raised.map(r => r.name))], ['browser'], 'the card is the browser card, whatever the action is called');
  assert.equal(raised[0]!.args.action, 'navigate');
  assert.equal(raised[0]!.args.url, 'https://example.invalid');
});

/* ── the mounted pages ── */
type Root = TestRenderer.ReactTestRenderer;
const WAIT_MS = 5000;
const pause = (ms: number) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const textOf = (n: any): string => n == null ? '' : typeof n === 'string' ? n : Array.isArray(n) ? n.map(textOf).join('') : textOf(n.children);
const page = (r: Root) => textOf(r.toJSON());
async function until<T>(what: string, r: Root, probe: () => T): Promise<NonNullable<T>> {
  const end = Date.now() + WAIT_MS;
  for (;;) { const got = probe(); if (got) return got as NonNullable<T>; if (Date.now() > end) assert.fail(`${what} never came (waited ${WAIT_MS} ms). On the page: ${page(r).slice(-2000) || '(nothing)'}`); await pause(5); }
}
const button = (r: Root, name: string) => r.root.findAll(n => n.type === 'button' && (n.props.title === name || textOf(n.children.filter(c => typeof c === 'string')) === name))[0];
const press = async (r: Root, name: string) => { const b = await until(`the "${name}" button`, r, () => { const n = button(r, name); return n && !n.props.disabled ? n : undefined; }); await act(async () => { void b.props.onClick(); }); };

let held: any[] = [], typeChat: (v: string) => void = () => {};
function chat(sender: unknown) {
  const config = { model: MODEL, systemPrompt: '', temperature: 1, maxTokens: 1000, webSearch: false, codeInterpreter: false, xSearch: false, memory: false } as any;   // no toolRounds: the settings show the default
  function Fixture() {
    const [messages, setMessages] = useState<any[]>([]), [input, setInput] = useState('Tell me a long thing.');
    held = messages; typeChat = setInput;
    return <ChatPage sessionKey={freshKey()} apiKey="made-up" provider="anthropic" apiBase="/anthropic/v1" config={config}
      messages={messages} setMessages={setMessages} input={input} setInput={setInput} sendFn={sender as never} onRunAppTool={async () => 'ran'} onSpend={() => {}} />;
  }
  return <Fixture />;
}
const realSender = makeClaudeSender({ runAppToolRef: { current: async () => 'ran' } } as never);
const assistants = () => held.filter(m => m.role === 'assistant');

await provesAsync({ ...M, id: 'v68813.s2.interact_tool_rounds_default_reaches_claude', sourceRef: 'ChatPage DEFAULT_TOOL_ROUNDS → makeClaudeSender maxToolRounds → anthropic.ts' }, async () => {
  resetBetweenToolsLock();
  const before = sent.length;
  answer = (b, n) => b.tool_choice?.type === 'none' || sent.length - before > DEFAULT_TOOL_ROUNDS + 2 ? reply('done')
    : sse([start(), ...toolBlock(`toolu_${n}`, b.tools[0].name, {}), ...ending('tool_use')]);
  const off = subscribeApprovals(() => { for (const a of getPendingApprovals()) queueMicrotask(() => settleApproval(a.id, { approved: true, args: a.args })); });
  let r!: Root;
  try {
    await act(async () => { r = TestRenderer.create(chat(realSender)); });
    await press(r, 'Send (Enter)');
    await until('the answer', r, () => assistants().at(-1)?.content.includes('done'));
    await until('the composer back', r, () => button(r, 'Send (Enter)'));
  } finally { off(); }
  const bodies = sent.slice(before).map(s => s.body);
  assert.equal(bodies.length, DEFAULT_TOOL_ROUNDS + 1, 'the tool rounds the settings show, not the transport’s own 6, then the request that writes the answer');
  assert.deepEqual(bodies.at(-1).tool_choice, { type: 'none' });
  assert.deepEqual(bodies.at(-1).tools, bodies[0].tools);
  await act(async () => r.unmount());
});

const NOTICE_MARK = 'token output limit';
await provesAsync({ ...M, id: 'v68813.s2.interact_next_request_leaves_the_notice_out', sourceRef: 'ChatPage → buildChatWire → stripToolMarkupForWire → withoutOutputLimitNotice' }, async () => {
  resetBetweenToolsLock();
  const before = sent.length;
  answer = () => sent.length - before === 1 ? reply('The cut sentence', 'max_tokens') : reply('went on');
  let r!: Root;
  await act(async () => { r = TestRenderer.create(chat(realSender)); });
  await press(r, 'Send (Enter)');
  await until('the notice', r, () => assistants().at(-1)?.content.includes(NOTICE_MARK));
  await act(async () => typeChat('Continue'));
  await press(r, 'Send (Enter)');
  await until('the second answer', r, () => assistants().at(-1)?.content.includes('went on'));
  const body = JSON.stringify(sent.at(-1)!.body);
  assert.match(body, /The cut sentence/);
  assert.ok(!body.includes(NOTICE_MARK), 'Claude is not sent LocAI’s notice as its own words');
  await act(async () => r.unmount());
});

await ensureProjectsLoaded();
const projectSender = makeClaudeProjectSender({ claudeKey: 'made-up', mcpServers: [] });
async function mountProjects(onSend: unknown) {
  resetBetweenToolsLock();
  const p = newProject('broken'); p.chats[0]!.model = MODEL; setProjects([p]);
  let r!: Root;
  await act(async () => { r = TestRenderer.create(<ProjectWorkspace provider={'claude' as never} accent="#888" models={[{ id: MODEL, label: MODEL }]} onSend={onSend as never} onSpend={() => {}} />); });
  const say = async (text: string) => { const box = await until('the composer', r, () => r.root.findAll(n => n.type === 'textarea' && (n.props.placeholder?.includes('message') || n.props.rows === 1))[0]); await act(async () => box.props.onChange({ target: { value: text } })); await press(r, 'Send'); };
  const answers = () => ((getProjects().find(x => x.id === p.id)?.chats[0]?.messages ?? []) as any[]).filter(m => m.role === 'assistant');
  return { r, say, answers };
}

await provesAsync({ ...M, id: 'v68813.s2.projects_next_request_leaves_the_notice_out', sourceRef: 'ProjectWorkspace history → stripToolMarkupForWire' }, async () => {
  const before = sent.length;
  answer = () => sent.length - before === 1 ? reply('The cut sentence', 'max_tokens') : reply('went on');
  const { r, say, answers } = await mountProjects(projectSender);
  await say('Tell me a long thing.');
  await until('the notice', r, () => answers().at(-1)?.content.includes(NOTICE_MARK));
  await until('the composer back', r, () => button(r, 'Send'));
  await say('Continue');
  await until('the second answer', r, () => answers().at(-1)?.content.includes('went on'));
  const body = JSON.stringify(sent.at(-1)!.body);
  assert.match(body, /The cut sentence/);
  assert.ok(!body.includes(NOTICE_MARK));
  await act(async () => r.unmount());
});

/* A Stop while the turn is still being put together: the gate holds the real sender until he has pressed it. */
const gated = (real: (...a: any[]) => Promise<unknown>) => { let open!: () => void, entered = false; const gate = new Promise<void>(r => { open = r; });
  return { send: async (...a: any[]) => { entered = true; await gate; return real(...a); }, open: () => open(), entered: () => entered }; };
const UNSENT = /Stopped before anything was sent/;
for (const surface of ['interact', 'projects'] as const) {
  await provesAsync({ claim: undefined as never, evidence: ['production-mount', 'production-callsite'], id: `v68813.s2.${surface}_stop_before_anything_left_says_so`, sourceRef: 'Chat / ProjectWorkspace catch → structuredConversationFailure(sentToProvider:false)' }, async () => {
    const g = gated((surface === 'interact' ? realSender : projectSender) as never), before = sent.length;
    answer = () => reply('never');
    let r!: Root, failure: () => any;
    if (surface === 'interact') {
      await act(async () => { r = TestRenderer.create(chat(g.send)); });
      await press(r, 'Send (Enter)');
      failure = () => assistants().at(-1)?.failure;
    } else {
      const m = await mountProjects(g.send); r = m.r;
      await m.say('Tell me a long thing.');
      failure = () => m.answers().at(-1)?.failure;
    }
    await until('the sender', r, () => g.entered());
    await press(r, surface === 'interact' ? 'Stop generating' : '✕ Stop');
    await act(async () => g.open());
    const f = await until('the failure', r, failure);
    assert.equal(sent.length, before, 'nothing left');
    assert.equal(f.sentToProvider, false);
    assert.match(f.safeMessage, UNSENT);
    await act(async () => r.unmount());
  });
}

/* ── Roundtable ── */
const GEMINI = 'gemini-3.5-flash';
const geminiDone = (text: string) => sse([{ event_type: 'interaction.completed', interaction: { id: 'i', status: 'completed', model: GEMINI, steps: [{ type: 'model_output', content: [{ type: 'text', text }] }], usage: { total_input_tokens: 10, total_output_tokens: 5 } } }]);
async function room(roundtableCfg: Record<string, unknown>) {
  resetBetweenToolsLock();
  const p = newProject('room'); p.roundtable = { rounds: 1, locaiSource: 'off', transcriptMode: 'full', ...roundtableCfg } as never;
  await saveProjects('compare', [p]);
  let r!: Root;
  await act(async () => { r = TestRenderer.create(<RoundtableWorkspace connections={[]} available={['anthropic', 'gemini'] as never} models={{ anthropic: [{ id: MODEL, label: MODEL }], gemini: [{ id: GEMINI, label: GEMINI }] } as never} runSpeaker={speaker} onSeatSpend={() => freshKey()} onRunAppTool={async () => 'x'} />); });
  const box = await until('the composer', r, () => r.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0]);
  await act(async () => box.props.onChange({ target: { value: 'Go.' } }));
  await press(r, 'Ask the room');
  const seats = async () => ((await flushRoundtables(), await loadProjects('compare'))[0]!.chats[0]!.messages as any[]).filter(m => m.role === 'assistant');
  return { r, seats };
}

await provesAsync({ ...M, id: 'v68813.s2.roundtable_refused_continuation_leaves_the_answer', sourceRef: 'RoundtableWorkspace recovery catch refusalScopeOf → seat completed; roundtable.viewEntries' }, async () => {
  const before = sent.length;
  answer = (b, _n, _i, url) => /interactions/.test(url) ? geminiDone('the second seat') : sse([start(), ...textBlock('a long paid answer'), ...ending('max_tokens', { output_tokens: b.max_tokens })]);
  /* Room for one Claude reply at 8,192 tokens ($0.08), not for its continuation; the small Gemini seat still fits. */
  const { r, seats } = await room({ participants: ['anthropic', 'gemini'], models: { anthropic: MODEL, gemini: GEMINI }, spendCeiling: 0.12, spendPosture: { schema: 1, mode: 'hard', targetUsd: 0.12, origin: 'user-selection', confirmedAt: 1 },
    params: { anthropic: { maxTokens: 8192, outputOverrideModel: MODEL }, gemini: { maxTokens: 500, outputOverrideModel: GEMINI } } });
  await until('the second seat', r, () => sent.slice(before).length > 1);
  console.log('URLS', sent.slice(before).map(s => s.url));
  await until('the composer back', r, () => button(r, 'Ask the room'));
  const saved = await seats(), wire = sent.slice(before);
  assert.equal(wire.filter(s => /v1\/messages/.test(s.url)).length, 1, 'the continuation was refused before it left');
  assert.equal(saved.length, 2);
  assert.equal(saved[0].participation?.status, 'completed', JSON.stringify(saved[0]));
  assert.equal(saved[0].failure, undefined);
  assert.equal(saved[0].content, `a long paid answer\n\n${outputLimitNotice(8192)}`);
  const heard = JSON.stringify(wire.find(s => /interactions/.test(s.url))!.body);
  assert.match(heard, /a long paid answer/, 'the next seat hears the answer');
  assert.ok(!heard.includes(NOTICE_MARK), 'and not LocAI’s notice');
  await act(async () => r.unmount());
});

await provesAsync({ claim: undefined as never, evidence: ['production-mount', 'production-callsite'], id: 'v68813.s2.roundtable_stop_is_recorded_as_abandoned', sourceRef: 'RoundtableWorkspace bridgeOutcome' }, async () => {
  answer = (_b, _n, init) => new Response(new ReadableStream<Uint8Array>({ start(c) {
    for (const e of HALF) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(e)}\n\n`));
    init.signal!.addEventListener('abort', () => c.error(new DOMException('This operation was aborted', 'AbortError')));
  } }), { headers: { 'content-type': 'text/event-stream' } });
  const before = sent.length;
  const count = getOutcomes().length;
  const { r } = await room({ participants: ['anthropic'], models: { anthropic: MODEL }, spendCeiling: 5, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 5, origin: 'user-selection', confirmedAt: 1 } });
  await until('the request', r, () => sent.length > before);
  await pause(20);
  await press(r, '✕ Stop');
  await until('the outcome', r, () => getOutcomes().length > count);
  const added = getOutcomes().slice(count) as any[];
  assert.deepEqual(added.map(o => o.status), ['abandoned'], 'his Stop is not a failure and not a success');
  await until('the composer back', r, () => button(r, 'Ask the room'));
  await act(async () => r.unmount());
});

/* ── GEMINI ── */
const gemini = () => { const g = collect(); const key = freshKey();
  return run(g, () => makeGeminiSender({ geminiChatConfig: {} as never, runAppToolRef: { current: null } } as never)('made-up', HELLO as never, { model: GEMINI, systemPrompt: '', temperature: 1, conversationKey: key, trace: { surface: 'interact', actionId: key } } as never, d => { g.chunks += d; }, () => {}, u => g.done.push(u))); };
const carriedBy = (g: Got): UsageReceipt => { assert.ok(g.error, 'the turn failed'); assert.equal(g.done.length, 0, 'never reported as finished'); const u = takeInterruptedUsage(g.error); assert.ok(u, `the receipt is on the error: ${g.error.message}`); return u!; };

await provesAsync({ ...C, id: 'v68813.s2.gemini_stream_that_only_stopped_is_unresolved', sourceRef: 'geminiInteractionsEngine.ts TERMINAL_STATUS → makeGeminiSender' }, async () => {
  answer = () => sse([{ event_type: 'interaction.created', interaction: { id: 'i', model: GEMINI, status: 'in_progress' } }, { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'half ' } }]);
  const seen = traceIds(), g = await gemini();
  assert.match(String(g.error?.message), /closed before the reply ended/);
  assert.equal(g.chunks, 'half ');
  assert.equal(carriedBy(g).confidence, 'unknown');
  assert.deepEqual(newRows(seen).map(r => [r.status, r.usage?.confidence]), [['unknown', 'unknown']]);
});

await provesAsync({ ...C, id: 'v68813.s2.gemini_failed_reply_is_settled_with_its_usage', sourceRef: 'geminiInteractionsEngine.ts parsed.status failed → settleUsage' }, async () => {
  const usage = { total_input_tokens: 100_000, total_output_tokens: 5000 };
  const events = (status: string) => [{ event_type: 'interaction.completed', interaction: { id: 'i', status, model: GEMINI, steps: [], usage } }];
  answer = () => sse(events('completed'));
  const fine = await gemini();
  const want = fine.done[0]?.receipt?.usd;
  assert.ok(want > 0, `the same counts finished cost money: ${want} ${fine.error?.message}`);
  answer = () => sse(events('failed'));
  const seen = traceIds(), g = await gemini();
  near(carriedBy(g).usd, want, 'a failed reply that reports usage is billed at it');
  const rows = newRows(seen);
  assert.deepEqual(rows.map(r => r.status), ['failed']);
  near(rows[0]!.usage?.usd, want, 'request row');
});

await provesAsync({ ...C, id: 'v68813.s2.gemini_requests_with_no_answer_keep_their_receipts', sourceRef: 'geminiInteractionsEngine.ts lost()' }, async () => {
  answer = () => { throw new TypeError('Failed to fetch'); };
  const before = sent.length, seen = traceIds(), g = await gemini();
  const left = sent.length - before;
  assert.ok(left > 1, `it retried (${left})`);
  const u = carriedBy(g);
  assert.equal(u.confidence, 'unknown');
  const ids = newRows(seen).map(r => r.usage?.economicRequestId).filter(Boolean);
  const carried = new Set([u.economicRequestId, ...(u.economicRequestIds ?? [])].filter(Boolean));
  assert.equal(carried.size, left, `one receipt for each request that left (${[...carried].join(',')}; rows ${ids.length})`);
});

finishEvidenceSuite('v6.8.8.13 s2 · broken replies, tool loop, notice and refused continuation (Claude, Gemini, Roundtable) · $0');
