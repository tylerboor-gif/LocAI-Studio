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
import { claudeChatCap } from '../../src/utils/modelContract';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { getRequestTrace } from '../../src/utils/requestTrace';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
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
};
const USAGE = { prompt_tokens: 1200, completion_tokens: 60 };
type Call = { url: string; body: any };
const calls: Call[] = [];
globalThis.fetch = (async (input: unknown, init?: RequestInit) => {
  const url = String(input), body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
  calls.push({ url, body });
  if (/\/openai\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.gpt, USAGE);
  if (/^\/v1\/chat\/completions/.test(url)) return chatSse(REPLY.xai, USAGE);
  if (/\/kimi\/v1\/chat\/completions/.test(url)) return new Response(JSON.stringify({ error: { message: 'Invalid request: fixture provider rejection', type: 'invalid_request_error' } }), { status: 400, headers: { 'content-type': 'application/json' } });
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

await provesAsync({ claim: ['v6821.roundtable.end_to_end_bench', 'v6821.roundtable.multi_seat_execution_recovery', 'v6821.roundtable.semantic_admission_parity', 'v6821.roundtable.output_allowance_real_wire', 'v6821.roundtable.unknown_spend_separation', 'v6821.roundtable.estimate_reservation_coherence'], id: 'v6821.r1.six_provider_conversation', evidence: ['production-mount', 'production-callsite', 'wire-request', 'production-behavior'], sourceRef: 'RoundtableWorkspace → makeRunRoundtableSpeaker → inferenceFetch/durable budget → native GPT/Grok/Kimi/GLM/Claude/Gemini wires (network edge replayed with streamed replies)' }, async () => {
  const deps = { apiKey: 'fixture', claudeKey: 'fixture', geminiKey: 'fixture', kimiKey: 'fixture', mcpServers: [], openaiKey: 'fixture', pendingToolCalls: { current: [] }, xaiPriceFor: () => null, deepseekKey: '', zaiKey: 'fixture', alibabaKey: '', alibabaApiBase: '' };
  /* Seat order is deliberate: the BLOCKED Unknown-price seat (GLM-5.3) speaks FIRST and the FAILING seat (Kimi) third,
     so every later seat proves it was not poisoned by either. Owner defaults: no seat max-tokens override, $1.00 ceiling. */
  const participants = ['zai', 'gpt', 'kimi', 'xai', 'anthropic', 'gemini'] as const;
  const models = { zai: 'glm-5.3', gpt: 'gpt-6.1-sol', kimi: 'kimi-k3', xai: 'grok-4.7', anthropic: 'claude-sonnet-5-5', gemini: 'gemini-3.5-flash' };
  const p = newProject('R1 mixed table');
  p.roundtable = { participants: [...participants], models, rounds: 1, spendCeiling: 1, spendPosture: { schema: 1, mode: 'advisory', targetUsd: 1, origin: 'user-selection', confirmedAt: 1 }, locaiSource: 'off', transcriptMode: 'full' } as never;
  await saveProjects('compare', [p]);
  const charges: any[] = [];
  let root!: TestRenderer.ReactTestRenderer;
  await act(async () => { root = TestRenderer.create(<RoundtableWorkspace connections={[]} available={[...participants] as never} models={Object.fromEntries(participants.map(s => [s, [{ id: models[s], label: models[s] }]])) as never} onSeatSpend={c => { charges.push(c); }} runSpeaker={makeRunRoundtableSpeaker(deps as never)} />); });
  await settle();
  const input = root.root.findAll(n => n.type === 'textarea' && n.props.placeholder?.startsWith('Put a question'))[0];
  await act(async () => input.props.onChange({ target: { value: 'What should LocAI fix first, and why?' } }));
  await act(async () => root.root.findAll(n => n.type === 'button' && n.children.includes('Ask the room'))[0].props.onClick());
  for (let i = 0; i < 80 && calls.filter(c => /gemini/.test(c.url)).length === 0; i++) await settle(25);
  await settle(120);

  const saved = (await loadProjects('compare'))[0];
  const turn = saved.chats[0].messages.filter((m: any) => m.role === 'assistant');
  const by = (s: string) => turn.find((m: any) => m.speaker === s)!;
  // 1. Substantive, attributed, independent contributions from every eligible seat.
  for (const s of ['gpt', 'xai', 'anthropic', 'gemini']) {
    assert.equal(by(s).content, REPLY[s], `${s}: its own substantive reply is the committed turn`);
    assert.equal(by(s).participation.status, 'completed', `${s}: completed`);
    assert.equal(by(s).model, models[s as keyof typeof models]);
  }
  // 2. Blocked seat: Unknown price, nothing sent, attributed, and it did not stop later seats.
  assert.equal(by('zai').participation.status, 'skipped');
  assert.equal(calls.filter(c => /zai/.test(c.url)).length, 0, 'the Unknown-price seat never reached the wire');
  // 3. Failed seat: sent once, provider rejection attributed to Kimi only, never auto-retried.
  assert.equal(by('kimi').participation.status, 'failed');
  assert.equal(calls.filter(c => /kimi/.test(c.url)).length, 1, 'no automatic retry of a seat whose request was rejected');
  // 4. Transcript continuity: later seats hear earlier useful contributions — never the failure placeholders.
  const claude = calls.find(c => /anthropic/.test(c.url))!.body, gem = calls.find(c => /gemini/.test(c.url))!.body;
  for (const wire of [JSON.stringify(claude), JSON.stringify(gem)]) {
    assert.ok(wire.includes(REPLY.gpt) && wire.includes(REPLY.xai), 'later seats receive GPT and Grok contributions');
    assert.doesNotMatch(wire, /could not answer|fixture provider rejection|Unknown-price|cannot guarantee/, 'failure placeholders are never broadcast');
  }
  assert.ok(JSON.stringify(gem).includes(REPLY.anthropic), 'Gemini also hears Claude');
  // 5. Real output caps on every sent wire, in each provider's own field; reservation = bound of the TRANSMITTED body.
  const capOf = (c: Call) => c.body.max_completion_tokens ?? c.body.max_tokens ?? c.body.max_output_tokens ?? c.body.generation_config?.max_output_tokens;
  /* v6.8.8.13 s2 (C3): the Claude seat's unchosen cap follows its effort (high here: 32,768), since thinking counts toward it. */
  const claudeCap = claudeChatCap(models.anthropic, 'high');
  assert.equal(claudeCap, 32_768, 'Claude at high effort');
  for (const c of calls) assert.equal(capOf(c), /anthropic/.test(c.url) ? claudeCap : 8192, `${c.url}: provider-valid cap transmitted`);
  assert.ok('max_completion_tokens' in calls.find(c => /openai/.test(c.url))!.body && 'max_completion_tokens' in calls.find(c => /kimi/.test(c.url))!.body, 'contract field names per provider');
  const trace = getRequestTrace();
  for (const [s, re, prov] of [['gpt', /openai/, 'openai'], ['xai', /^\/v1\//, 'xai'], ['anthropic', /anthropic/, 'anthropic'], ['gemini', /gemini/, 'gemini']] as const) {
    const sent = calls.find(c => re.test(c.url))!.body;
    const row = trace.filter(r => r.provider === prov && r.model === models[s]).at(-1)!;
    assert.ok(Math.abs((row.reservedUsd ?? -1) - boundedTextRequestUsd(prov, models[s], sent)!) < 1e-9, `${s}: reserved against the transmitted body and cap`);
    /* The Claude seat's larger cap is held at its output rate; the rest of the hold is as credible as every other seat's. */
    const largerCapUsd = s === 'anthropic' ? (claudeCap - 8192) * canonicalTextRates(prov, models[s])!.rates.output / 1e6 : 0;
    assert.ok(row.reservedUsd! < 0.25 + largerCapUsd, `${s}: a credible reservation, not a $1+ false positive (${row.reservedUsd})`);
  }
  // 6. Accurate receipts: one charge per completed seat, canonical rate × reported usage; none for blocked/failed seats.
  assert.deepEqual(charges.map(c => c.speaker).sort(), ['anthropic', 'gemini', 'gpt', 'xai']);
  for (const c of charges.filter(c => ['gpt', 'xai'].includes(c.speaker))) {
    const r = canonicalTextRates(c.speaker === 'gpt' ? 'openai' : 'xai', models[c.speaker as 'gpt' | 'xai'])!.rates;
    assert.ok(Math.abs(c.usd - (1200 * r.input + 60 * r.output) / 1e6) < 1e-9, `${c.speaker}: receipt = canonical rate × reported usage`);
  }
  for (const c of charges) assert.ok(c.usd > 0 && c.usd < 0.05, `${c.speaker}: settled spend ${c.usd}`);
  await act(async () => root.unmount());
});
finishEvidenceSuite('v6.8.2.1 · R1 six-provider Roundtable conversation · $0');
