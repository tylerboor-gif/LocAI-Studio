// v6.8.8.13 session 2, C2/C3 and Gate B: what a Claude CHAT sends and what it is charged, through the three real senders
// (Interact makeClaudeSender, Projects makeClaudeProjectSender, Roundtable makeRunRoundtableSpeaker and the mounted room).
// The only stand-in is `fetch`, with a scripted Messages stream; what a model is sent is asserted on the body handed to it.
// Made-up keys, no network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { makeClaudeSender, makeClaudeProjectSender, makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { CLAUDE_PRICING } from '../../src/utils/anthropic';
import { outputLimitNotice } from '../../src/utils/outputLimit';
import { claudeChatCap, resolveProductionRequest } from '../../src/utils/modelContract';
import { resolveHubRequest } from '../../src/utils/hubModelContract';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { setEconomicsOptimization, getEconomicsOptimization } from '../../src/utils/executionEconomics';
import { makeRunAppTool } from '../../src/utils/runAppTool';
import { getPendingApprovals, settleApproval, subscribeApprovals } from '../../src/utils/toolApproval';
import { paidGenerate, paidModelOf, setPaidChoice, setPaidKeysForTests, resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidBrainAllowed } from '../../src/utils/tai/brains/paidBrainPrefs';
import { RoundtableWorkspace } from '../../src/components/RoundtableWorkspace';
import { newProject, saveProjects, loadProjects } from '../../src/utils/projectChat';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};

const C = { claim: undefined as never, evidence: ['wire-request', 'production-callsite'] as ['wire-request', 'production-callsite'] };
const near = (got: number | null | undefined, want: number, what: string) => assert.ok(got != null && Math.abs(got - want) < 1e-9, `${what}: expected ${want}, got ${got}`);

/* ── the one stand-in ── */
const bodies: any[] = [];
type Reply = (body: any, n: number) => unknown[];
let reply: Reply;
globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
  assert.match(String(url), /\/v1\/messages/, `only Claude's Messages endpoint may be reached, got ${url}`);
  const body = JSON.parse(String(init?.body)); bodies.push(body);
  return new Response(reply(body, bodies.length - 1).map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;
const turnEvents = (o: { text?: string; stop?: string; usage?: Record<string, number>; out?: number } = {}) => [
  { type: 'message_start', message: { usage: o.usage ?? { input_tokens: 100 } } },
  ...(o.text === '' ? [] : [{ type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: o.text ?? 'ok' } }, { type: 'content_block_stop', index: 0 }]),
  { type: 'message_delta', delta: { stop_reason: o.stop ?? 'end_turn' }, usage: { output_tokens: o.out ?? 50 } }, { type: 'message_stop' }];
const say = (o: Parameters<typeof turnEvents>[0] = {}): Reply => () => turnEvents(o);

/* ── the three doors, each exactly as the app calls it ── */
type Ask = { model: string; effort?: string; thinkingMode?: string; maxTokens?: number; messages?: Array<{ role: string; content: string }>; system?: string; key?: string; trace?: unknown; /** Projects names its turn's ceiling this way */ turn?: { actionId: string; turnCeiling: number } };
type Got = { chunks: string; done: any; doneAt: number; chunksAtDone: string };
const got = (): Got & { onChunk: (d: string) => void; onDone: (u: unknown) => void } => {
  const g = { chunks: '', done: undefined as unknown, doneAt: 0, chunksAtDone: '', onChunk: (d: string) => { g.chunks += d; }, onDone: (u: unknown) => { g.done = u; g.doneAt++; g.chunksAtDone = g.chunks; } };
  return g as never;
};
const HELLO = [{ role: 'user', content: 'Hello' }];
let k = 0;
const freshKey = () => `s2chat-${++k}`;
const DOORS = {
  interact: async (a: Ask) => { const g = got();
    await makeClaudeSender({ runAppToolRef: { current: null } } as never)('made-up', (a.messages ?? HELLO) as never, { model: a.model, systemPrompt: a.system ?? '', temperature: 1, reasoningEffort: a.effort, thinkingMode: a.thinkingMode, maxTokens: a.maxTokens, cacheIdentity: a.key ?? freshKey(), trace: a.trace } as never, g.onChunk, () => {}, g.onDone as never);
    return g; },
  projects: async (a: Ask) => { const g = got();
    await makeClaudeProjectSender({ claudeKey: 'made-up', mcpServers: [] })({ model: a.model, system: a.system ?? '', messages: a.messages ?? HELLO, effort: a.effort, thinkingMode: a.thinkingMode, maxTokens: a.maxTokens, temperature: 1, identity: { conversationKey: a.key ?? freshKey() }, onChunk: g.onChunk, onUsage: g.onDone, ...a.turn } as never);
    return g; },
  roundtable: async (a: Ask) => { const g = got();
    await speaker({ speaker: 'anthropic', model: a.model, system: a.system ?? '', messages: a.messages ?? HELLO, effort: a.effort, thinkingMode: a.thinkingMode, maxTokens: a.maxTokens, identity: { conversationKey: a.key ?? freshKey() }, onChunk: g.onChunk, onCost: (_usd: number, r: unknown) => { g.onDone({ receipt: r, cost: _usd }); }, trace: a.trace ?? { surface: 'roundtable', actionId: freshKey() } } as never);
    return g; },
};
const speaker = makeRunRoundtableSpeaker({ claudeKey: 'made-up', apiKey: '', geminiKey: '', kimiKey: '', openaiKey: '', deepseekKey: '', zaiKey: '', alibabaKey: '', alibabaApiBase: '', mcpServers: [], xaiPriceFor: () => null, pendingToolCalls: { current: [] } } as never);
const surfaces = ['interact', 'projects', 'roundtable'] as const;
const sentBy = async (s: keyof typeof DOORS, a: Ask) => { reply = say(); const n = bodies.length; await DOORS[s](a); assert.equal(bodies.length, n + 1, `${s} ${a.model}: exactly one request`); return bodies[n]; };

/* ── (a) max_tokens ── */
await provesAsync({ ...C, id: 'v68813.s2.claude_chat_cap_follows_effort', sourceRef: 'modelContract.claudeChatCap → senders.ts (three Claude doors) → anthropic.ts body.max_tokens' }, async () => {
  for (const s of surfaces) for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
    for (const [effort, want] of [['low', 16_384], ['medium', 16_384], ['high', 32_768], ['extra', 64_000], ['max', 64_000]] as const) {
      assert.equal((await sentBy(s, { model, effort })).max_tokens, want, `${s} ${model} at ${effort}: thinking counts toward the cap, so it grows with effort`);
    }
  }
  for (const s of surfaces) {
    const off = await sentBy(s, { model: 'claude-opus-5', effort: 'high', thinkingMode: 'off' });
    assert.deepEqual(off.thinking, { type: 'disabled' }, `${s}: this model allows thinking off`);
    assert.equal(off.max_tokens, 16_384, `${s}: nothing is spent on thinking, so the standard cap`);
    assert.equal((await sentBy(s, { model: 'claude-opus-5-6', effort: 'max', maxTokens: 5_000 })).max_tokens, 5_000, `${s}: a cap he chose is sent as chosen`);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_chat_cap_within_each_record_and_hub_unchanged', sourceRef: 'claudeChatCap clamp; resolveProductionRequest(hub) → resolveHubRequest → speaker' }, async () => {
  const records = EXACT_MODEL_CONTRACTS.filter(c => c.provider === 'anthropic');
  assert.ok(records.length >= 4, 'the records come from the real table');
  for (const c of records) for (const effort of c.efforts) for (const surface of surfaces) {
    const cap = resolveProductionRequest('anthropic', c.model, { effort: effort === 'xhigh' ? 'extra' : effort as never }, surface).maxTokens!;
    assert.ok(cap <= c.maxOutput! && cap === claudeChatCap(c.model, effort === 'xhigh' ? 'extra' : effort as never), `${surface} ${c.model} ${effort}: ${cap} must be the chat cap and within the model's ${c.maxOutput}`);
  }
  for (const model of ['claude-opus-5-6', 'claude-sonnet-5-6']) {
    for (const effort of ['low', 'high', 'max'] as const) assert.equal(resolveProductionRequest('anthropic', model, { effort }, 'hub').maxTokens, 8_192, `${model}: the Hub's cap is not the chat's`);
    const hub = resolveHubRequest('anthropic', model, { effort: 'max' });
    const body = await sentBy('roundtable', { model, ...hub.production, trace: { surface: 'hub', actionId: freshKey() } } as never);
    assert.equal(body.max_tokens, hub.production.maxTokens, `${model}: a Hub role sends what the Hub resolved`);
    assert.equal(body.max_tokens, 8_192, `${model}: unchanged`);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_hard_stop_holds_the_sent_cap', sourceRef: 'anthropic.ts fittedCap; inferenceFetch admission of the transmitted body (billingEnvelope)' }, async () => {
  const model = 'claude-sonnet-5-6';
  for (const s of ['interact', 'projects'] as const) {
    /* One ceiling for one turn, given the way each surface gives it. */
    const ask = (ceilingUsd: number, extra: Partial<Ask> = {}) => { const id = freshKey();
      return { id, a: { model, effort: 'max', key: id, ...extra,
        ...(s === 'interact' ? { trace: { surface: 'interact', actionId: id, budget: { id, ceilingUsd, mode: 'hard' } } } : { turn: { actionId: id, turnCeiling: ceilingUsd } }) } as Ask }; };
    const send = async (ceilingUsd: number, extra: Partial<Ask> = {}, o: Parameters<typeof turnEvents>[0] = {}) => {
      const { id, a } = ask(ceilingUsd, extra); reply = say(o); const n = bodies.length;
      const g = await DOORS[s](a);
      assert.equal(bodies.length, n + 1);
      const row = getRequestTrace().filter(r => r.budgetId === id).at(-1)!;
      near(row.reservedUsd, boundedTextRequestUsd('anthropic', model, bodies[n])!, `${s}: held is the bound of the body that left (max_tokens ${bodies[n].max_tokens})`);
      return { body: bodies[n], held: row.reservedUsd!, g };
    };
    const refused = async (ceilingUsd: number, extra: Partial<Ask>, what: string) => {
      const n = bodies.length; reply = say();
      await assert.rejects(() => DOORS[s](ask(ceilingUsd, extra).a), `${s}: ${what}`);
      assert.equal(bodies.length, n, `${s}: refused before anything left`);
    };
    const wide = await send(100);
    assert.equal(wide.body.max_tokens, 64_000);
    assert.ok(wide.held >= 64_000 * 10 / 1e6, `${s}: the hold covers 64,000 output tokens at $10/M, got ${wide.held}`);
    await refused(wide.held - 0.01, { maxTokens: 64_000 }, 'a cap he chose is not shrunk, so a ceiling just under its bound refuses');
    /* A default cap grows past 8,192 only while the request holds at most a quarter of what the budget has left. */
    assert.equal((await send(wide.held * 4 + 0.01)).body.max_tokens, 64_000, `${s}: four times the bound is left, so the whole cap`);
    const under = await send(wide.held * 4 - 0.04);
    assert.ok(under.body.max_tokens < 64_000 && under.held <= (wide.held * 4 - 0.04) / 4 + 1e-9, `${s}: held ${under.held} must be within a quarter, sent ${under.body.max_tokens}`);
    const fitted = await send(wide.held - 0.01, {}, { stop: 'max_tokens', text: 'half' });
    assert.ok(fitted.body.max_tokens < 64_000 && fitted.body.max_tokens > 8_192, `${s}: a cap nobody chose gives way to the budget, sent ${fitted.body.max_tokens}`);
    assert.ok(fitted.held <= (wide.held - 0.01) / 4 + 1e-9, `${s}: and what is held leaves three quarters of the ceiling for what comes after, got ${fitted.held}`);
    assert.ok(fitted.g.chunks.endsWith(outputLimitNotice(fitted.body.max_tokens)), `${s}: the notice names the fitted cap that was sent`);
    const least = boundedTextRequestUsd('anthropic', model, { ...wide.body, max_tokens: 8_192 })!;
    assert.equal((await send(least + 0.0005)).body.max_tokens <= 8_300, true, `${s}: a budget with room for little more than 8,192 still sends`);
    await refused(least - 0.01, {}, 'the cap never goes under 8,192: below that the money refuses the request');
  }
});

/* ── (b) prompt cache ── */
const LONG = 'You are the LocAI implementation lead. Follow the repository conventions exactly. '.repeat(90);
const markers = (v: unknown) => (JSON.stringify(v).match(/"cache_control"/g) ?? []).length;
const lastMarked = (b: any) => Array.isArray(b.messages.at(-1).content) && !!b.messages.at(-1).content.at(-1).cache_control;
const systemMarked = (b: any) => Array.isArray(b.system) && !!b.system[0].cache_control;
const u = (content: string) => ({ role: 'user', content }), as = (content: string) => ({ role: 'assistant', content });
const MODEL = 'claude-sonnet-5-6';

await provesAsync({ ...C, id: 'v68813.s2.claude_chat_cache_on_by_default', sourceRef: 'anthropic.ts cacheConversation → cacheWire.planAnthropicCache' }, async () => {
  assert.equal(getEconomicsOptimization(), 'advisory', 'the optimizer is at its default');
  for (const s of surfaces) {
    const key = freshKey();
    const one = await sentBy(s, { model: MODEL, system: LONG, key, messages: [u('First question.')] });
    const two = await sentBy(s, { model: MODEL, system: LONG, key, messages: [u('First question.'), as('ok'), u('Second.')] });
    for (const [turn, b] of [[1, one], [2, two]] as const) {
      assert.ok(systemMarked(b), `${s} turn ${turn}: the long system prompt is marked`);
      assert.ok(lastMarked(b), `${s} turn ${turn}: the newest message is marked`);
      assert.ok(markers(b) <= 4, `${s} turn ${turn}: at most four markers, got ${markers(b)}`);
    }
    const short = freshKey(), history = 'A long pasted document. '.repeat(400);
    const b = await sentBy(s, { model: MODEL, system: 'Be brief.', key: short, messages: [u(history)] });
    assert.ok(lastMarked(b) && !systemMarked(b), `${s}: a short system prompt under a long chat: only the history is marked`);
  }
  setEconomicsOptimization('off');
  try {
    for (const s of surfaces) assert.equal(markers(await sentBy(s, { model: MODEL, system: LONG, messages: [u('q'), as('a'), u('q2')] })), 0, `${s}: optimizer Off means no markers`);
  } finally { setEconomicsOptimization('advisory'); }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_chat_cache_marks_only_what_repeats', sourceRef: 'anthropic.ts startsTheSame' }, async () => {
  for (const s of surfaces) {
    const sliding = freshKey();
    const first = await sentBy(s, { model: MODEL, system: LONG, key: sliding, messages: [u('turn 1'), as('a'), u('turn 2')] });
    assert.ok(lastMarked(first), `${s}: a first request is marked`);
    for (const n of [2, 3]) {
      const b = await sentBy(s, { model: MODEL, system: LONG, key: sliding, messages: [u(`turn ${n}`), as('a'), u(`turn ${n + 1}`)] });
      assert.ok(!lastMarked(b), `${s}: the window dropped the oldest turn, so this history is never read again and is not written`);
      assert.ok(systemMarked(b), `${s}: the system prompt still repeats and stays marked`);
    }
    const changing = freshKey();
    await sentBy(s, { model: MODEL, system: `${LONG} minute 1`, key: changing });
    for (const n of [2, 3]) assert.equal(markers(await sentBy(s, { model: MODEL, system: `${LONG} minute ${n}`, key: changing })), 0, `${s}: a system prompt that changes each time is not written to the cache`);
  }
});

await provesAsync({ ...C, id: 'v68813.s2.hub_and_tia_cache_as_before', sourceRef: 'senders.ts cacheConversation=false on a hub trace; brains/paidBrain.ts paidGenerate' }, async () => {
  const hub = await sentBy('roundtable', { model: MODEL, system: LONG, maxTokens: 8192, trace: { surface: 'hub', actionId: freshKey() } });
  assert.equal(markers(hub), 0, 'a one-request Hub turn without tools is not marked');
  resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidBrainAllowed(true);
  try {
    setPaidChoice({ model: MODEL, level: paidModelOf(MODEL)!.defaultLevel, maxOutput: 1024, fast: false });
    reply = say(); const n = bodies.length;
    await (await paidGenerate({ requestId: 's2-tia', messages: [{ role: 'user', content: `Why is my mix muddy? ${LONG}` }] })).text();
    assert.equal(bodies.length, n + 1);
    assert.equal(markers(bodies[n]), 0, 'a TIA call that names no conversation is one request and is not marked');
    assert.equal(bodies[n].max_tokens, 1024, 'the cap chosen for TIA is what is sent');
  } finally { resetPaidBrainForTests(); setPaidBrainAllowed(false); }
});

await provesAsync({ ...C, id: 'v68813.s2.claude_chat_cache_marks_before_text_that_will_not_come_again', sourceRef: 'ChatConfig lastMessageChanges → senders.ts → cacheWire history before-newest' }, async () => {
  const marked = (m: any) => Array.isArray(m.content) && !!m.content.at(-1).cache_control;
  const talk = [u('turn 1 '.repeat(800)), as('a'), u('[attached file, this turn only] turn 2')];
  for (const lastMessageChanges of [false, true]) {
    reply = say(); const n = bodies.length, g = got();
    await makeClaudeSender({ runAppToolRef: { current: null } } as never)('made-up', talk as never, { model: MODEL, systemPrompt: 'Be brief.', temperature: 1, cacheIdentity: freshKey(), lastMessageChanges } as never, g.onChunk, () => {}, g.onDone as never);
    assert.deepEqual(bodies[n].messages.map(marked), lastMessageChanges ? [false, true, false] : [false, false, true],
      lastMessageChanges ? 'the next request will not hold the file, so the history is marked before it' : 'a plain message is marked itself');
  }
});

/* ── (c) money ── */
await provesAsync({ ...C, id: 'v68813.s2.claude_cached_turn_is_priced_on_the_whole_prompt', sourceRef: 'anthropic.ts totalPromptTokens → claudeCost' }, async () => {
  const record = (m: string) => EXACT_MODEL_CONTRACTS.find(c => c.provider === 'anthropic' && c.model === m)!.pricing;
  const s5 = CLAUDE_PRICING['claude-sonnet-5']!;
  const rates = { 'claude-opus-5-6': record('claude-opus-5-6'), 'claude-sonnet-5-6': record('claude-sonnet-5-6'),
    'claude-sonnet-5': { input: s5[0], output: s5[1], cachedInput: s5[0] * 0.1, cacheWrite: s5[0] * 1.25 } };
  const usage = { input_tokens: 100, cache_read_input_tokens: 10_000, cache_creation_input_tokens: 500 };
  for (const [model, r] of Object.entries(rates)) for (const s of surfaces) {
    reply = say({ usage, out: 200 });
    const g = await DOORS[s]({ model });
    const want = (100 * r.input + 10_000 * r.cachedInput! + 500 * r.cacheWrite! + 200 * r.output) / 1e6;
    near(g.done.receipt.usd ?? g.done.receipt.estimatedUsd, want, `${s} ${model} receipt`);
    near(g.done.cost, want, `${s} ${model} cost handed to the surface`);
  }
});

/* ── (d) the output cap is said ── */
await provesAsync({ ...C, id: 'v68813.s2.claude_output_limit_is_said', sourceRef: 'anthropic.ts announceOutputLimit' }, async () => {
  for (const s of ['interact', 'projects'] as const) for (const text of ['half a sent', '']) {
    reply = say({ stop: 'max_tokens', text });
    const g = await DOORS[s]({ model: MODEL, effort: 'high' });
    assert.equal(g.chunks, `${text ? `${text}\n\n` : ''}${outputLimitNotice(32_768)}`, `${s} with ${text ? 'partial' : 'no'} text: the notice, with the cap that was sent`);
    assert.equal(g.doneAt, 1);
    assert.equal(g.chunksAtDone, g.chunks, `${s}: the notice is in the reply before the turn is reported done`);
    reply = say({ stop: 'max_tokens', text });
    const chosen = await DOORS[s]({ model: MODEL, maxTokens: 700 });
    assert.ok(chosen.chunks.endsWith(outputLimitNotice(700)), `${s}: a chosen cap is named as itself`);
  }
  reply = say({ stop: 'max_tokens', text: 'half' });
  const hub = await DOORS.roundtable({ model: MODEL, maxTokens: 8192, trace: { surface: 'hub', actionId: freshKey() } });
  assert.equal(hub.chunks, 'half', 'the Hub continues a cut reply itself: no notice in its output');
});

const settle = (ms = 40) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
await provesAsync({ ...C, evidence: ['production-mount', 'wire-request'], id: 'v68813.s2.roundtable_says_the_limit_once_after_its_continuation', sourceRef: 'RoundtableWorkspace recovery → makeRunRoundtableSpeaker' }, async () => {
  const p = newProject('cut seat');
  p.roundtable = { participants: ['anthropic'], models: { anthropic: MODEL }, rounds: 1, spendCeiling: 5, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 5, origin: 'user-selection', confirmedAt: 1 }, locaiSource: 'off', transcriptMode: 'full', params: { anthropic: { effort: 'high' } } } as never;
  await saveProjects('compare', [p]);
  reply = (_b, n) => turnEvents({ stop: 'max_tokens', text: `part ${n} ` });
  const start = bodies.length;
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(React.createElement(RoundtableWorkspace, { connections: [], available: ['anthropic'], models: { anthropic: [{ id: MODEL, label: MODEL }] }, runSpeaker: speaker } as never)); });
  await settle();
  const input = root.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0]!;
  await act(async () => input.props.onChange({ target: { value: 'Go.' } }));
  await act(async () => root.root.findAll(n => n.type === 'button' && n.children.includes('Ask the room'))[0]!.props.onClick());
  let answer: any;
  for (let i = 0; i < 200 && !answer; i++) { await settle(25); answer = (await loadProjects('compare'))[0]?.chats[0]?.messages.find((m: any) => m.role === 'assistant'); }
  assert.ok(answer, 'the seat committed its turn');
  assert.equal(bodies.length - start, 2, 'the cut reply was continued once, automatically, and no more');
  for (const b of bodies.slice(start)) assert.equal(b.max_tokens, 32_768);
  const notice = outputLimitNotice(32_768);
  assert.equal(answer.content.split(notice).length - 1, 1, `the notice appears once, naming the cap that was sent; saved: ${answer.content}`);
  assert.ok(answer.content.endsWith(notice) && answer.content.includes('part '), 'after the text that did arrive');
  await act(async () => root.unmount());
});

/* ── (e) a computer action in a chat is a card ── */
await provesAsync({ ...C, id: 'v68813.s2.claude_computer_action_reaches_the_card', sourceRef: 'anthropic.ts toolset calls → senders.ts onClientTool → toolBridge → runAppTool' }, async () => {
  const PNG = 'iVBORw0KGgo=';
  reply = (_b, n) => n === start ? [
    { type: 'message_start', message: { usage: { input_tokens: 100 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_shot', name: 'screenshot', toolset_name: 'computer', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{}' } }, { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 10 } }, { type: 'message_stop' }] : turnEvents({ text: 'I see it.' });
  const start = bodies.length;
  const raised: string[] = [], seen: Array<Record<string, unknown>> = [];
  /* The card is his: he attaches a screenshot to it and sends it. */
  const off = subscribeApprovals(() => { for (const a of getPendingApprovals()) { raised.push(a.name); seen.push(a.args); queueMicrotask(() => settleApproval(a.id, { approved: true, args: { ...a.args, screenshot: `data:image/png;base64,${PNG}` } })); } });
  const run = makeRunAppTool({ activeSpace: 'claude' } as never);
  const g = got();
  try {
    await makeClaudeSender({ runAppToolRef: { current: run } } as never)('made-up', HELLO as never, { model: MODEL, systemPrompt: '', temperature: 1, computerUse: true } as never, g.onChunk, () => {}, g.onDone as never);
  } finally { off(); }
  assert.deepEqual([...new Set(raised)], ['computer'], 'the action raised the ordinary computer card');
  assert.equal(seen[0]?.action, 'screenshot', 'with the action Claude asked for inside');
  assert.equal(bodies.length - start, 2, 'the turn went on with the result');
  assert.ok(bodies[start].tools.some((t: any) => t.type === 'computer_toolset_20260801'), 'the switch offered the toolset');
  const [result] = bodies[start + 1].messages.at(-1).content;
  assert.equal(result.tool_use_id, 'toolu_shot');
  assert.equal(result.toolset_name, 'computer', 'toolset_name is echoed: Anthropic rejects the request without it');
  assert.ok(!result.is_error, `not an error: ${JSON.stringify(result.content)}`);
  assert.deepEqual(result.content, [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: PNG } }], 'the screenshot goes back as an image block, not as text');
  assert.equal(g.chunks, 'I see it.');
});

finishEvidenceSuite('v6.8.8.13 s2 · Claude chats: cap, cache, price, output limit, computer card · $0');
