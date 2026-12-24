import '../support/setup';
import { strict as assert } from 'node:assert';
import { EXACT_MODEL_CONTRACTS, exactContractFor } from '../../src/data/exactModelContracts';
import { effortFor, thinkingFor, temperatureFor, resolveClaudeToolChoice } from '../../src/utils/modelCapabilities';
import {
  sendClaudeMessage, claudeCost, fetchClaudeCatalog, resetBetweenToolsLock, betweenToolsDecision, CLAUDE_PRICING, FALLBACK_CLAUDE_CHAT,
} from '../../src/utils/anthropic';
import { staticHubRoster } from '../../src/utils/hubRoster';
import { discoveries } from '../../src/utils/modelDiscovery';
import { hubModelContract } from '../../src/utils/hubModelContract';
import { exactTextPrice } from '../../src/utils/exactPricing';
import { PRICE_CHANGES } from '../../src/data/priceChangeLog';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const S55 = 'claude-sonnet-5-5';
const SHOWN = { type: 'adaptive', display: 'summarized' };   // v6.8.8.12: adaptive asks for its summary
const SRC = 'data/exactModelContracts + utils/modelCapabilities + utils/anthropic';

proves({ claim: ['anthropic.sonnet_5_5.profile', 'anthropic.sonnet_5_5.pricing', 'anthropic.sonnet_5_5.exact_contract'], id: 'v67.sonnet55.exact_contract_facts', evidence: ['production-behavior', 'production-callsite'], sourceRef: SRC }, () => {
  const c = exactContractFor('anthropic', S55)!;
  assert.equal(c.contextWindow, 1_000_000);
  assert.equal(c.maxOutput, 128_000);
  assert.deepEqual(c.input, ['text', 'image']);
  assert.equal(c.defaultEffort, 'high');
  assert.equal(c.thinking, 'adaptive-default-between-tools');
  assert.equal(c.lifecycle, 'active');
  assert.deepEqual([c.pricing.input, c.pricing.output, c.pricing.cachedInput, c.pricing.cacheWrite, c.pricing.cacheWrite1h], [2, 10, 0.1, 2.5, 4]);   // v6.8.8 Gate 0 (issue 52): cache read $0.10, Anthropic's pricing table read 2026-11-19
  assert.equal(c.params.temperature, 'unknown', 'not confirmed first-party ⇒ stays unknown, is not inherited');
  assert.ok(c.restrictions.some(r => /disabled.*400/.test(r)) && c.restrictions.some(r => /between_tools/.test(r)));
  assert.ok(c.sources.every(u => u.startsWith('https://platform.claude.com/')));
  // integrated on every surface that offers it: Hub roster, census, pricing authority, source table, static picker, provenance ledger
  assert.ok(staticHubRoster().some(r => r.provider === 'anthropic' && r.model === S55), 'Hub-selectable');
  assert.ok(hubModelContract('anthropic', S55).exact, 'census reads the exact contract');
  const p = exactTextPrice('anthropic', S55)!;
  assert.deepEqual([p.input, p.output, p.cachedInput], [2, 10, 0.1]);   // v6.8.8 Gate 0 (issue 52)
  assert.deepEqual(CLAUDE_PRICING[S55], [c.pricing.input, c.pricing.output], 'source table mirrors the contract');
  assert.equal(FALLBACK_CLAUDE_CHAT.find(m => m.id === S55)?.context, c.contextWindow, 'static roster in parity');
  assert.ok(PRICE_CHANGES.some(x => x.model === S55 && x.field === 'input' && x.from === null && x.to === 2), 'Unknown → published is recorded');
});

proves({ claim: 'anthropic.family_rules.exact_precedence', id: 'v67.sonnet55.family_rules_never_override_an_exact_contract', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'modelCapabilities exact-first' }, () => {
  for (const c of EXACT_MODEL_CONTRACTS.filter(x => x.provider === 'anthropic')) {
    const e = effortFor('anthropic', c.model);
    assert.deepEqual(e.levels, c.efforts.map(x => (x === 'xhigh' ? 'extra' : x)), `${c.model}: effort ladder is the contract's`);
    assert.equal(e.fallback, c.defaultEffort === 'xhigh' ? 'extra' : c.defaultEffort, `${c.model}: default effort is the contract's, not the family's`);
    const t = thinkingFor('anthropic', c.model);
    if (c.thinking === 'adaptive-always-on') assert.equal(t.supported, false, `${c.model}: no thinking field`);
    else if (c.thinking === 'adaptive-default-between-tools') { assert.equal(t.canDisable, false, `${c.model}: must never emit disabled`); assert.equal(t.lowest, 'between_tools'); }
    const temp = temperatureFor('anthropic', c.model);
    assert.equal(temp.supported, c.params.temperature === 'supported', `${c.model}: temperature follows the contract`);
    assert.equal(temp.fixed, undefined);
  }
  // the contract-specific answers a family rule got wrong or could have
  assert.equal(effortFor('anthropic', S55).fallback, 'high');
  assert.equal(effortFor('anthropic', 'claude-opus-5-5').fallback, 'medium');
  assert.match(temperatureFor('anthropic', S55).reason ?? '', /not confirmed/);
  // EARLIER models keep their own answers (no exact contract ⇒ the family rules still serve them, unchanged)
  assert.equal(exactContractFor('anthropic', 'claude-sonnet-5'), undefined);
  assert.deepEqual([thinkingFor('anthropic', 'claude-sonnet-5').canDisable, thinkingFor('anthropic', 'claude-sonnet-5').supported], [true, true], 'Sonnet 5 may still send disabled');
  assert.equal(thinkingFor('anthropic', 'claude-sonnet-5').lowest, undefined);
  assert.equal(thinkingFor('anthropic', 'claude-fable-5-1').supported, false);
  assert.equal(effortFor('anthropic', 'claude-sonnet-5').fallback, 'high');
  assert.equal(thinkingFor('anthropic', 'claude-haiku-4-5-20251001').style, 'budget');
});

proves({ claim: ['anthropic.sonnet_5_5.pricing', 'pricing.every_consumer_shared_authority', 'anthropic.sonnet_5_5.exact_contract'], id: 'v67.sonnet55.no_borrowed_prices', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'anthropic.claudeCost' }, () => {
  assert.equal(claudeCost(S55, 1_000_000, 1_000_000).cost, 12);
  assert.equal(claudeCost(S55, 1_000_000, 0, { cacheRead: 1_000_000 }).cost, 0.1, 'cache read at the contract rate');   // v6.8.8 Gate 0 (issue 52)
  const unknown = claudeCost('claude-sonnet-9-9', 1_000_000, 1_000_000);
  assert.equal(unknown.unknown, true, 'an unlisted Claude id is UNKNOWN…');
  assert.equal(unknown.cost, 0);
  assert.notEqual(unknown.cost, 12, '…and is NOT billed at Sonnet 5’s rate any more');
});

/* ── the wire ─────────────────────────────────────────────────────────────── */
const CONT = [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'hello' }, { role: 'user', content: 'and now?' }];
async function wire(model: string, o: Record<string, unknown>, messages: Array<{ role: string; content: string }> = [{ role: 'user', content: 'hi' }]) {
  const old = globalThis.fetch; let body: any; const chunks: string[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response('{"error":{"message":"stop"}}', { status: 400 }); }) as typeof fetch;
  try {
    await sendClaudeMessage('k', messages, { model, systemPrompt: '', maxTokens: 1024, temperature: 0.7, ...o } as never, t => chunks.push(t), () => {}, () => {}, new AbortController().signal).catch(() => {});
  } finally { globalThis.fetch = old; }
  return { body, notice: chunks.join('') };
}

await provesAsync({ claim: ['anthropic.sonnet_5_5.thinking_contract', 'anthropic.sonnet_5_5.effort_lock'], id: 'v67.sonnet55.off_is_between_tools_never_disabled', evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
  resetBetweenToolsLock();
  const off = await wire(S55, { thinkingMode: 'off', effort: 'medium', conversationKey: 'c1' });
  assert.deepEqual(off.body.thinking, { type: 'between_tools' }, '"Off" is the lowest setting, not `disabled` (a 400 on 5.5)');
  assert.equal(JSON.stringify(off.body).includes('"disabled"'), false);
  for (const k of ['display', 'budget_tokens', 'block_binding']) assert.equal(JSON.stringify(off.body.thinking).includes(k), false, `${k} never accompanies between_tools`);
  assert.equal(off.body.temperature, undefined, 'temperature is unconfirmed ⇒ never sent');
  assert.equal(off.body.output_config?.effort, 'medium');
  assert.equal(off.notice, '', 'no notice when nothing changed');
  // default (adaptive) turn on the same model
  const adaptive = await wire(S55, { thinkingMode: 'adaptive', effort: 'high', conversationKey: 'c-adaptive' });
  assert.deepEqual(adaptive.body.thinking, SHOWN);
  // xhigh / max cannot pair with between_tools ⇒ adaptive, stated
  const big = await wire(S55, { thinkingMode: 'off', effort: 'extra', conversationKey: 'c-big' });
  assert.deepEqual(big.body.thinking, SHOWN);
  assert.equal(big.body.output_config.effort, 'xhigh', 'the effort the owner chose is honoured');
  assert.match(big.notice, /stays adaptive: .*not available at xhigh or max/);
});

await provesAsync({ claim: 'anthropic.sonnet_5_5.effort_lock', id: 'v67.sonnet55.effort_change_moves_conversation_to_adaptive_visibly', evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.betweenToolsDecision' }, async () => {
  resetBetweenToolsLock();
  const t1 = await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: 'lock-1' });
  assert.deepEqual(t1.body.thinking, { type: 'between_tools' });
  const t2 = await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: 'lock-1' }, CONT);
  assert.deepEqual(t2.body.thinking, { type: 'between_tools' }, 'same effort ⇒ stays locked in');
  const t3 = await wire(S55, { thinkingMode: 'off', effort: 'high', conversationKey: 'lock-1' }, CONT);
  assert.deepEqual(t3.body.thinking, SHOWN, 'a changed effort never produces an invalid between_tools request');
  assert.match(t3.notice, /Effort changed mid-conversation \(low → high\).*now uses adaptive thinking/, 'and the change is stated in the reply, not made silently');
  const t4 = await wire(S55, { thinkingMode: 'off', effort: 'high', conversationKey: 'lock-1' }, CONT);
  assert.deepEqual(t4.body.thinking, SHOWN);
  assert.equal(t4.notice, '', 'told once, not on every later turn');
  // another conversation is independent
  assert.deepEqual((await wire(S55, { thinkingMode: 'off', effort: 'high', conversationKey: 'lock-2' })).body.thinking, { type: 'between_tools' });
  assert.equal(betweenToolsDecision(undefined, 'medium').mode, 'between_tools', 'no identity ⇒ nothing to conflict with');
});

await provesAsync({ claim: 'anthropic.family_rules.exact_precedence', id: 'v67.sonnet55.earlier_models_wire_unchanged', evidence: ['wire-request', 'production-callsite'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
  resetBetweenToolsLock();
  const s5 = await wire('claude-sonnet-5', { thinkingMode: 'off', effort: 'medium', conversationKey: 'x' });
  assert.deepEqual(s5.body.thinking, { type: 'disabled' }, 'Sonnet 5 keeps its own contract');
  const o55 = await wire('claude-opus-5-5', { thinkingMode: 'off', effort: 'medium', conversationKey: 'x' });
  assert.deepEqual(o55.body.thinking, SHOWN, 'Opus 5.5: adaptive always on — never `disabled`; adaptive is sent for its summary alone');
  const f = await wire('claude-fable-5-1', { thinkingMode: 'off', effort: 'medium', conversationKey: 'x' });
  assert.deepEqual(f.body.thinking, SHOWN);
});

await provesAsync({ claim: 'anthropic.family_rules.exact_precedence', id: 'v67.sonnet55.catalog_prefix_match_removed', evidence: ['production-behavior', 'production-callsite'], sourceRef: 'anthropic.fetchClaudeCatalog' }, async () => {
  const old = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ data: [{ id: S55, display_name: 'Claude Sonnet 5.5' }, { id: 'claude-fable-5-1' }, { id: 'claude-sonnet-5-20260601', display_name: 'Claude Sonnet 5' }] }), { status: 200 })) as typeof fetch;
  try {
    const { models } = await fetchClaudeCatalog('k');
    const m55 = models.find(m => m.id === S55)!;
    assert.match(m55.blurb, /between tools/, 'Sonnet 5.5 got ITS OWN roster row, not Sonnet 5’s');
    const f51 = models.find(m => m.id === 'claude-fable-5-1')!;
    assert.notEqual(f51.blurb, models.find(m => m.id === 'claude-fable-5')?.blurb ?? '', 'fable-5-1 does not collapse into fable-5');
    assert.equal(models.find(m => m.id === 'claude-sonnet-5-20260601'), undefined, 'an unqualified dated snapshot is not selectable through a prefix match');
    const snap = discoveries().find(m => m.provider === 'anthropic' && m.model === 'claude-sonnet-5-20260601')!;
    assert.equal(snap.lifecycle, 'alias', 'raw discovery preserves the dated snapshot');
    assert.equal(snap.aliasOf, 'claude-sonnet-5', 'its canonical base remains Sonnet 5, never Sonnet 5.5');
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'anthropic.sonnet_5_5.effort_lock', id: 'v67.sonnet55.lock_follows_preserved_history_not_surface_names', evidence: ['wire-request', 'production-behavior'], sourceRef: 'anthropic.sendClaudeMessage' }, async () => {
  resetBetweenToolsLock();
  // A Hub worker continuing a truncated task replays its prior output as an ASSISTANT message: that is a preserved conversation.
  const HUB_KEY = 'hub:job1:roleA:task9';
  const first = await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: HUB_KEY });
  assert.deepEqual(first.body.thinking, { type: 'between_tools' });
  const cont = [{ role: 'user', content: 'task brief' }, { role: 'assistant', content: 'partial output …' }, { role: 'user', content: 'Continue from the cutoff without repeating or restarting.' }];
  const sameEffort = await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: HUB_KEY }, cont);
  assert.deepEqual(sameEffort.body.thinking, { type: 'between_tools' }, 'the continuation keeps the lock');
  // the owner edits the role's effort between the truncated request and its continuation
  const edited = await wire(S55, { thinkingMode: 'off', effort: 'high', conversationKey: HUB_KEY }, cont);
  assert.deepEqual(edited.body.thinking, SHOWN, 'a continuation with a changed effort never sends an invalid between_tools request');
  assert.match(edited.notice, /Effort changed mid-conversation \(low → high\)/);
  // …but a FRESH request (no assistant history) starts a new conversation: the stale lock for that key is cleared
  const fresh = await wire(S55, { thinkingMode: 'off', effort: 'high', conversationKey: HUB_KEY });
  assert.deepEqual(fresh.body.thinking, { type: 'between_tools' }, 'history-derived: no preserved history ⇒ a new conversation, lock re-established at the new effort');
  // the lock is per MODEL as well: another Claude model in the same chat is not the same Anthropic conversation
  resetBetweenToolsLock();
  await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: 'chat-x' });
  const other = await wire('claude-sonnet-5', { thinkingMode: 'off', effort: 'high', conversationKey: 'chat-x' }, CONT);
  assert.deepEqual(other.body.thinking, { type: 'disabled' }, 'Sonnet 5 in the same chat is unaffected by 5.5’s lock');
  // a Hub worker's notice goes to its log channel, NOT into the worker output text
  resetBetweenToolsLock();
  await wire(S55, { thinkingMode: 'off', effort: 'low', conversationKey: 'hub:j:r:t' }, CONT);
  const notices: string[] = []; const old = globalThis.fetch; let body: any;
  globalThis.fetch = (async (_u: string, init: RequestInit) => { body = JSON.parse(String(init.body)); return new Response('{"error":{"message":"stop"}}', { status: 400 }); }) as typeof fetch;
  const chunks: string[] = [];
  try { await sendClaudeMessage('k', CONT, { model: S55, systemPrompt: '', maxTokens: 512, temperature: 0.7, thinkingMode: 'off', effort: 'high', conversationKey: 'hub:j:r:t', onNotice: (n: string) => notices.push(n) } as never, t => chunks.push(t), () => {}, () => {}, new AbortController().signal).catch(() => {}); } finally { globalThis.fetch = old; }
  assert.equal(chunks.join(''), '', 'the worker output text is untouched');
  assert.match(notices.join(''), /now uses adaptive thinking/, 'the notice went to the job log channel');
  assert.deepEqual(body.thinking, SHOWN);
});

/* ── §13.6 tool contract: forced tool_choice, signed thinking blocks in a tool loop, new stop reasons ─────────────── */
const ev = (type: string, data: Record<string, unknown>) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const start = ev('message_start', { message: { usage: { input_tokens: 10, output_tokens: 0 } } });
const ROUND1 = start
  + ev('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '', signature: '' } })          // display "omitted": EMPTY text …
  + ev('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'SIG-OMITTED' } })              // … plus a signature
  + ev('content_block_stop', { index: 0 })
  + ev('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'tu1', name: 'lookup', input: {} } })
  + ev('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"q":"x"}' } })
  + ev('content_block_stop', { index: 1 })
  + ev('message_delta', { delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 8 } }) + ev('message_stop', {});
const textRound = (text: string, stop: string) => start
  + ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
  + ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
  + ev('content_block_stop', { index: 0 })
  + ev('message_delta', { delta: { stop_reason: stop }, usage: { output_tokens: 3 } }) + ev('message_stop', {});

async function streamed(model: string, rounds: string[], o: Record<string, unknown> = {}) {
  const old = globalThis.fetch; const bodies: any[] = []; let i = 0; const chunks: string[] = [];
  globalThis.fetch = (async (_u: string, init: RequestInit) => { bodies.push(JSON.parse(String(init.body))); return new Response(rounds[Math.min(i++, rounds.length - 1)], { status: 200, headers: { 'content-type': 'text/event-stream' } }); }) as typeof fetch;
  try {
    await sendClaudeMessage('k', [{ role: 'user', content: 'go' }], { model, systemPrompt: '', maxTokens: 1024, temperature: 0.7, thinkingMode: 'adaptive', conversationKey: 'tc', ...o } as never,
      t => chunks.push(t), () => {}, () => {}, new AbortController().signal);
  } finally { globalThis.fetch = old; }
  return { bodies, text: chunks.join('') };
}
const LOOKUP = { clientTools: [{ name: 'lookup', description: 'd', parameters: { type: 'object', properties: { q: { type: 'string' } } } }], onClientTool: async () => 'found' };

await provesAsync({ claim: 'anthropic.sonnet_5_5.tool_contract', id: 'v67.sonnet55.tool_loop_replays_signed_thinking_and_never_forces_a_tool', evidence: ['production-behavior', 'wire-request'], sourceRef: 'anthropic.sendClaudeMessage tool loop + modelCapabilities.resolveClaudeToolChoice' }, async () => {
  // (4) a forced tool_choice is never sent to a model whose contract says auto-only …
  assert.deepEqual(resolveClaudeToolChoice(S55, { type: 'any' }), { choice: { type: 'auto' }, downgradedFrom: 'any' });
  assert.deepEqual(resolveClaudeToolChoice(S55, { type: 'tool', name: 'lookup', disable_parallel_tool_use: true }), { choice: { type: 'auto', disable_parallel_tool_use: true }, downgradedFrom: 'tool' });
  assert.deepEqual(resolveClaudeToolChoice(S55, { type: 'auto' }), { choice: { type: 'auto' } });
  assert.deepEqual(resolveClaudeToolChoice('claude-sonnet-5', { type: 'any' }), { choice: { type: 'any' } }, 'earlier models keep their own contract');
  assert.equal(exactContractFor('anthropic', S55)!.toolChoice, 'auto-only');
  // … and on the WIRE a tool round carries only `auto` (+ the parallel flag)
  const run = await streamed(S55, [ROUND1, textRound('Done.', 'end_turn')], { ...LOOKUP, disableParallelToolUse: true });
  assert.equal(run.bodies.length, 2, 'the tool round trips once');
  assert.deepEqual(run.bodies[0].tool_choice, { type: 'auto', disable_parallel_tool_use: true });
  assert.notEqual(run.bodies[0].tool_choice.type, 'any');
  // (5)+(6) content is read by TYPE, and the signed thinking block is replayed UNCHANGED — empty text and all
  const replay = run.bodies[1].messages;
  const assistant = replay[replay.length - 2]; const toolResult = replay[replay.length - 1];
  assert.equal(assistant.role, 'assistant');
  assert.deepEqual(assistant.content[0], { type: 'thinking', thinking: '', signature: 'SIG-OMITTED' }, 'thinking block (display omitted) is passed back exactly as received');
  assert.deepEqual([assistant.content[1].type, assistant.content[1].name, assistant.content[1].input], ['tool_use', 'lookup', { q: 'x' }]);
  assert.equal(toolResult.content[0].type, 'tool_result'); assert.equal(toolResult.content[0].tool_use_id, 'tu1');
  assert.equal(run.text, 'Done.');
});

await provesAsync({ claim: 'anthropic.sonnet_5_5.tool_contract', id: 'v67.sonnet55.new_stop_reasons_are_stated', evidence: ['production-behavior', 'wire-request'], sourceRef: 'anthropic.sendClaudeMessage stop-reason handling' }, async () => {
  const refused = await streamed(S55, [textRound('', 'refusal')]);
  assert.match(refused.text, /Claude declined this request \(stop reason: refusal\)/);
  const full = await streamed(S55, [textRound('partial', 'model_context_window_exceeded')]);
  assert.match(full.text, /no longer fits the model’s context window \(stop reason: model_context_window_exceeded\)/);
  assert.match(full.text, /^partial/, 'text produced before the stop is kept');
  const normal = await streamed(S55, [textRound('fine', 'end_turn')]);
  assert.equal(normal.text, 'fine', 'a normal stop adds nothing');
});

finishEvidenceSuite('v6.7 Phase G — Claude Sonnet 5.5 exact contract');
