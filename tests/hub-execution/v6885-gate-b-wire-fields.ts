// v6.8.8.5 session 2, Gate B (B5): every parameter a transport can send is an intake fact.
// Cause (Ty, 12-02): "any parameter that can be sent on the transport should be included. That way we don't end up patching it as I notice later, which
// happened with Gemini Hydrogen." The card showed six facts, the brief carried six, and the Hub wrote Hydrogen's default thinking level as unknown.
// src/utils/wireFields.ts WIRES names, per request builder, the parameters it puts on the wire and the intake fact each one needs. Here every row is held
// to its builder: the real builder builds a request (a stubbed fetch captures the body, as tests/provider-wire/opus-fast-mode.ts does) and every `wire`
// parameter a row names is found in the body some reasonable option set produced. A row whose parameter no option set reaches is a wrong row.
// Then: sentFields, parameterRows (an exact-contract model; gemini-4-hydrogen with its default thinking level), readinessMissing and the stage it holds
// back, the brief (all 18 fields), and the New models card mounted (22 rows in 9 groups: the 18 packet fields and the four price modes of session 5; the hand-entry select offers all 22). $0: no provider, no network.
// Rewritten in v6.8.8.5 session 5 (X6, house rule 19): the card gained a "Price modes" group (cache write, long-context tier, Batch, Fast mode), optional and never sent,
// so the group and row counts are 9 and 22; the 18 packet fields, what is sent and what blocks ready are unchanged. The modes' own proofs are tests/exact-models/v6885-s5-price-modes.tsx.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { createElement as h, act } from 'react';
import TestRenderer from 'react-test-renderer';
import { sendChatMessage } from '../../src/utils/api';
import { sendClaudeMessage } from '../../src/utils/anthropic';
import { buildInteractionsBody } from '../../src/utils/geminiInteractionsEngine';
import { buildQwenTextRequest } from '../../src/utils/alibaba';
import { WIRES, WIRES_BY_PROVIDER, sentFields, isSentField, type WireId } from '../../src/utils/wireFields';
import { PACKET_FIELDS, PRICE_MODE_FIELDS, learnAndIntegrate, updatePacketFact, recordRawCatalog, __resetDiscoveriesForTests, type PacketField } from '../../src/utils/modelDiscovery';
import { FIELD_LABEL, FIELD_GROUPS, stageSentence, parameterRows, parameterLines, readinessMissing, essentialsMissing, intakeStage, markReady, integrationBrief, integrationJob, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { Select } from '../../src/components/ui';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const claim = undefined as never;
const ID = (s: string) => `v6885.b5.${s}`;
console.warn = () => {};
const orig = globalThis.fetch;
const FN = [{ type: 'function', name: 'read_file', description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } } }];
const SCHEMA = { name: 'plan', strict: true, schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] } };
const MSG = [{ role: 'user', content: 'hi' }];
const sseDone = () => new Response(`data: ${JSON.stringify({ type: 'response.completed', response: { usage: {} } })}\n\ndata: [DONE]\n\n`, { headers: { 'content-type': 'text/event-stream' } });

/** The body the builder put on the wire (the first request the stubbed fetch saw). The reply is minimal: what matters is the request. */
async function capture(send: () => Promise<unknown>): Promise<Record<string, any>> {
  let got: Record<string, any> | null = null;
  globalThis.fetch = (async (_url: unknown, init: RequestInit) => { got ??= JSON.parse(String(init.body)); return sseDone(); }) as typeof fetch;
  try { await send(); } catch { /* a reply this minimal may not parse; the request is what is read */ } finally { globalThis.fetch = orig; }
  return got ?? assert.fail('the builder made no request');
}
const chat = (opts: Record<string, unknown>) => capture(() => sendChatMessage('fixture', MSG, { systemPrompt: '', temperature: 0.7, maxTokens: 100, webSearch: false, ...opts } as never, () => {}, () => {}, () => {}));
const claude = (opts: Record<string, unknown>) => capture(() => sendClaudeMessage('fixture', MSG, { systemPrompt: '', maxTokens: 4096, temperature: 0.5, ...opts } as never, () => {}, () => {}, () => {}));
const gemini = (req: Record<string, unknown>) => buildInteractionsBody({ key: 'fixture', history: [], ...req } as never, { state: { store: true }, streaming: false } as never, [], 4) as Record<string, any>;
const qwen = (req: Record<string, unknown>, o: Record<string, unknown> = {}) => buildQwenTextRequest({ model: 'qwen3.8-flash', messages: MSG, ...req } as never, o as never) as unknown as Record<string, any>;
const onClientTool = async () => 'ok';

/** For each wire, the option sets that are reasonable for a model on it. Each returns the body the real builder produced. */
const ATTEMPTS: Record<WireId, Array<{ label: string; body: () => Promise<Record<string, any>> | Record<string, any> }>> = {
  responses: [
    { label: 'OpenAI Responses: reasoning effort high, web search, a function tool, a JSON schema', body: () => chat({ model: 'gpt-5.2', apiBase: '/openai', reasoningEffort: 'high', webSearch: true, appTools: FN, planResponseFormat: { type: 'json_schema', json_schema: SCHEMA } }) },
    { label: 'OpenAI Responses: no effort chosen, so temperature goes', body: () => chat({ model: 'gpt-5.2', apiBase: '/openai', webSearch: true, temperature: 0.7 }) },
  ],
  'chat-completions': [
    { label: 'Z.ai chat completions: effort, a client tool, JSON mode', body: () => chat({ model: 'glm-5', apiBase: '/zai', reasoningEffort: 'high', supportsReasoning: true, appTools: FN, onClientTool, maxToolRounds: 3, planResponseFormat: { type: 'json_object' } }) },
    { label: 'Z.ai chat completions: no effort, so temperature goes', body: () => chat({ model: 'glm-5', apiBase: '/zai', temperature: 0.7 }) },
  ],
  'anthropic-messages': [
    { label: 'Claude: thinking budget, web search, a client tool', body: () => claude({ model: 'claude-opus-4-1', thinkingMode: 'budget', thinkingBudget: 2048, webSearch: true, appTools: FN, onClientTool, maxToolRounds: 3 }) },
    { label: 'Claude: effort low, thinking off, temperature', body: () => claude({ model: 'claude-opus-4-1', thinkingMode: 'off', effort: 'low', temperature: 0.5 }) },
    { label: 'Claude Fable 5.2 (adaptive, always on): effort low', body: () => claude({ model: 'claude-fable-5-2', effort: 'low', maxTokens: 64 }) },
  ],
  'gemini-interactions': [
    { label: 'Gemini 3.5 Flash: thinking level, temperature, output cap, functions and Google Search, a JSON schema', body: () => gemini({ model: 'gemini-3.5-flash', generation: { thinkingLevel: 'high', temperature: 0.5, maxOutputTokens: 100 }, tools: { functions: FN, googleSearch: true }, responseFormat: { mimeType: 'application/json', schema: { type: 'object' } } }) },
    { label: 'Gemini 4 Hydrogen (exact contract): its default thinking level and output cap come from the contract', body: () => gemini({ model: 'gemini-4-hydrogen' }) },
  ],
  'qwen-chat': [
    { label: 'Qwen streaming: thinking, effort, temperature, output cap, a tool', body: () => qwen({ temperature: 0.5, max_tokens: 100, enable_thinking: true, reasoning_effort: 'high', tools: FN }, { streaming: true }) },
  ],
};

/** A wire param as the builder writes it: a dotted name is a nested key; `tools` is a non-empty tools array. */
function sent(body: Record<string, any>, wire: string): boolean {
  if (wire === 'tools') return Array.isArray(body.tools) && body.tools.length > 0;
  let at: any = body;
  for (const key of wire.split('.')) { if (at === null || typeof at !== 'object' || !(key in at) || at[key] === undefined) return false; at = at[key]; }
  return true;
}

const bodies = {} as Record<WireId, Array<{ label: string; body: Record<string, any> }>>;
/* one at a time: each swaps globalThis.fetch */
for (const id of Object.keys(ATTEMPTS) as WireId[]) { bodies[id] = []; for (const a of ATTEMPTS[id]) bodies[id].push({ label: a.label, body: await a.body() }); }

for (const id of Object.keys(WIRES) as WireId[]) {
  proves({ claim, id: ID(`wire_${id}_every_named_param_is_sent_by_its_builder`), evidence: ['wire-request', 'production-behavior'], sourceRef: `wireFields.WIRES.${id} ↔ ${WIRES[id].builder}` }, () => {
    assert.ok(bodies[id].length, `${id} has option sets`);
    const unreached = WIRES[id].params.filter(p => !bodies[id].some(b => sent(b.body, p.wire)));
    assert.deepEqual(unreached.map(p => `${p.wire} (fact ${p.field})`), [], `WIRES.${id} names parameters that ${WIRES[id].builder} never put on the wire under any of its ${bodies[id].length} option sets (${bodies[id].map(b => b.label).join(' | ')}): that row of WIRES is wrong. Bodies' keys: ${JSON.stringify(bodies[id].map(b => Object.keys(b.body)))}`);
  });
}

proves({ claim, id: ID('every_wire_a_provider_uses_is_in_the_table_and_sentfields_joins_them'), evidence: 'production-behavior', sourceRef: 'wireFields.WIRES_BY_PROVIDER / sentFields / isSentField' }, () => {
  for (const [provider, ids] of Object.entries(WIRES_BY_PROVIDER)) for (const w of ids) assert.ok(WIRES[w], `${provider} names wire ${w}, which WIRES must have`);
  /* OpenAI is called on Responses and on Chat Completions: a field either carries is sent, with both parameter names */
  const openai = sentFields('openai');
  const effort = openai.find(x => x.field === 'reasoning.defaultEffort')!;
  assert.deepEqual(effort.wires, ['reasoning.effort (Responses API)', 'reasoning_effort (Chat Completions)'], 'one field, the parameter name on each wire it travels');
  assert.deepEqual(sentFields('anthropic').find(x => x.field === 'thinking')!.wires, ['thinking (Messages API)']);
  assert.ok(!sentFields('anthropic').some(x => x.field === 'tools.structuredOutput'), 'the Messages builder sends no structured-output parameter, so Claude does not need that fact to be ready');
  assert.ok(isSentField('gemini', 'tools.structuredOutput') && !isSentField('anthropic', 'tools.structuredOutput'));
  assert.deepEqual(sentFields('nobody'), [], 'an unknown provider sends nothing');
  const fields = new Set(Object.values(WIRES).flatMap(w => w.params.map(p => p.field)));
  for (const f of fields) assert.ok((PACKET_FIELDS as readonly string[]).includes(f), `${f} is a field of the packet`);
});

/* ── parameterRows ──────────────────────────────────────────────────────────────────────────────────────────────────────── */
const ALL = FIELD_GROUPS.flatMap(g => [...g.fields]);
const MODES = [...PRICE_MODE_FIELDS] as string[];
/** The 18 packet fields in group order (the price modes, optional and never sent, are counted apart). */
const PACKET_ONLY = ALL.filter(f => !MODES.includes(f));
proves({ claim, id: ID('the_groups_cover_all_18_fields_once_and_every_field_has_a_label'), evidence: 'production-behavior', sourceRef: 'modelIntake.FIELD_GROUPS / FIELD_LABEL ↔ modelDiscovery.PACKET_FIELDS' }, () => {
  assert.equal(PACKET_FIELDS.length, 18, `the packet has 18 fields: ${PACKET_FIELDS.length}`);
  assert.deepEqual([...PACKET_ONLY].sort(), [...PACKET_FIELDS].sort(), 'every field of the packet is in exactly one group');
  assert.deepEqual([...ALL].sort(), [...PACKET_FIELDS, ...PRICE_MODE_FIELDS].sort(), 'the groups hold the packet\'s 18 and the four price modes, nothing else');
  assert.equal(new Set(ALL).size, 22);
  for (const f of PACKET_FIELDS) assert.ok(FIELD_LABEL[f as PacketField], `${f} has a label`);
  assert.deepEqual(FIELD_GROUPS.map(g => g.label), ['Price', 'Price modes', 'Size', 'Thinking', 'Sampling', 'Tools', 'Input and output', 'Calling it', 'Lifecycle']);
});

proves({ claim, id: ID('an_exact_contract_model_shows_every_field_known_with_its_source_and_what_is_sent'), evidence: 'production-behavior', sourceRef: 'modelIntake.parameterRows (exactContractFor claude-fable-5-2) ← wireFields.sentFields' }, () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  const m = { provider: 'anthropic', model: 'claude-fable-5-2' } as const;
  const rows = parameterRows(m);
  assert.deepEqual(rows.map(r => r.field), ALL, '22 rows (18 packet fields and the four price modes), in group order');
  const row = (f: PacketField) => rows.find(r => r.field === f)!;
  assert.deepEqual([row('pricing.input').state, row('pricing.input').value], ['known', '$8'], 'the price is from the contract');
  assert.match(row('pricing.input').source ?? '', /Anthropic/, 'with its source named');
  assert.equal(row('limits.maxOutput').value, '128,000 tokens'); assert.deepEqual(row('limits.maxOutput').sent, ['max_tokens (Messages API)']);
  assert.equal(row('reasoning.defaultEffort').value, 'high'); assert.deepEqual(row('reasoning.defaultEffort').sent, ['output_config.effort (Messages API)']);
  assert.equal(row('reasoning.effortLevels').value, 'low, medium, high, xhigh, max');
  assert.deepEqual([row('temperature').state, row('temperature').value], ['known', 'not accepted'], '"not accepted" is a known answer, not a gap');
  assert.equal(row('tools.hosted').state, 'known');
  /* a field the Messages builder does not send is still shown, and not marked sent */
  assert.deepEqual(row('tools.structuredOutput').sent, []); assert.equal(row('pricing.input').sent.length, 0);
  assert.deepEqual(rows.filter(r => r.sent.length).map(r => r.field).sort(), sentFields('anthropic').map(x => x.field).sort(), 'the rows marked sent are exactly sentFields(provider)');
  assert.deepEqual(rows.filter(r => !MODES.includes(r.field) && r.state !== 'known').map(r => [r.field, r.state]), [['pricing.tools', 'not-yet'], ['tools.structuredOutput', 'not-yet']], 'sixteen of the 18 fields are known from the contract; the two nobody has looked at are shown, not hidden');
  assert.deepEqual(rows.filter(r => MODES.includes(r.field) && r.state !== 'known').map(r => [r.field, r.state]), [['pricing.longContext', 'not-yet'], ['pricing.batch', 'not-yet']], 'the price modes the record has are known (cache write, Fast mode); the ones it has not are empty, never invented');
  assert.deepEqual(readinessMissing(m), [], 'every field its transport sends is known, so nothing blocks it');
});

proves({ claim, id: ID('gemini_hydrogen_default_thinking_level_is_high_and_known_the_gap_ty_found_on_12_02'), evidence: 'production-behavior', sourceRef: 'modelIntake.parameterRows (geminiExact gemini-4-hydrogen) ← geminiInteractionsEngine.buildInteractionsBody' }, () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  const m = { provider: 'gemini', model: 'gemini-4-hydrogen' } as const;
  const row = (f: PacketField) => parameterRows(m).find(r => r.field === f)!;
  assert.deepEqual([row('reasoning.defaultEffort').state, row('reasoning.defaultEffort').value], ['known', 'high'], 'the default thinking level is "high" (it was written as unknown)');
  assert.deepEqual(row('reasoning.defaultEffort').sent, ['generation_config.thinking_level (Interactions API)'], 'and is sent as thinking_level');
  assert.match(row('reasoning.effortLevels').value!, /low, medium, high, xhigh/); assert.match(row('thinking').value!, /thinking_level/);
  assert.match(row('temperature').value!, /not accepted/, 'temperature is known: never sent for this id');
  /* the same fact is what the real builder sends: the body's thinking_level is the row's default */
  const body = gemini({ model: 'gemini-4-hydrogen' });
  assert.equal(body.generation_config.thinking_level, row('reasoning.defaultEffort').value, 'the card says what the wire sends');
  assert.equal(body.generation_config.max_output_tokens, 64000, 'the output cap is the contract\'s synchronous output'); assert.match(row('limits.maxOutput').value!, /64,000/);
  assert.deepEqual(['pricing.input', 'pricing.output'].map(f => row(f as PacketField).value), ['$1.5', '$7.5']);
  /* an unknown field is "not known yet", and says so in the lines the brief carries */
  assert.equal(row('lifecycle.deprecation').state, 'not-yet');
  assert.ok(parameterLines(m).some(l => /^- Default thinking level: high · Google, .* · sent as generation_config\.thinking_level \(Interactions API\)$/.test(l)), `the brief's line for it: ${parameterLines(m).filter(l => /Default thinking/.test(l))}`);
  assert.ok(parameterLines(m).some(l => /^- Retirement date: NOT KNOWN YET$/.test(l)));
});

/* ── ready means every sent field is known ─────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('a_sent_field_that_is_not_known_blocks_ready_and_stage_3_until_it_is_filled_in'), evidence: 'production-behavior', sourceRef: 'modelIntake.readinessMissing / intakeStage / stageSentence ← updatePacketFact' }, () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  /* v6.8.8.5 session 4 (Gate M): Hydrogen is wired in now (zero gaps), so a model that is not wired in stands in: a Gemini id with no record
     whose packet records every fact but structured output (Interactions sends response_format). */
  const m = { provider: 'gemini', model: 'gemini-4-unwired-ready-fixture' } as const;
  const NUMBERS: Partial<Record<string, number>> = { 'pricing.input': 1, 'pricing.output': 5, 'pricing.cachedInput': 0.1, 'limits.context': 1_000_000, 'limits.maxOutput': 64_000 };
  const fill = (id: string) => { for (const f of PACKET_FIELDS) if (f !== 'tools.structuredOutput') updatePacketFact(id, f, { value: NUMBERS[f] ?? true, status: 'known', by: 'ty', source: 'ai.google.dev, 3 Dec' } as never); };
  const packet = learnAndIntegrate({ provider: 'gemini', model: m.model, firstSeenAt: 1 } as never);
  fill(packet.id);
  assert.deepEqual(essentialsMissing(m), [], 'the essentials are all known');
  assert.deepEqual(readinessMissing(m), ['Structured output'], 'a sent field that is not known is named');
  assert.ok(isSentField('gemini', 'tools.structuredOutput'));
  markReady(m);
  assert.notEqual(intakeStage(m), 3, 'marked ready, but not at stage 3 while a sent field is unknown');
  assert.equal(intakeStage(m), 2);
  assert.match(stageSentence(m), /Still not known: structured output\./, 'stage 2 says which');
  /* once it is recorded, the stage moves */
  updatePacketFact(packet.id, 'tools.structuredOutput', { value: true, status: 'known', by: 'ty', source: 'ai.google.dev, 3 Dec' } as never);
  assert.deepEqual(readinessMissing(m), []); assert.equal(intakeStage(m), 3, 'every sent field known and marked ready: Ready to wire in');
  assert.equal(parameterRows(m).find(r => r.field === 'tools.structuredOutput')!.state, 'known');
  /* "looked, not published" also counts as accounted for (someone looked) */
  __resetDiscoveriesForTests(); __resetIntakeForTests(); markReady(m);
  const p2 = learnAndIntegrate({ provider: 'gemini', model: m.model, firstSeenAt: 1 } as never);
  fill(p2.id);
  updatePacketFact(p2.id, 'tools.structuredOutput', { value: null, status: 'unknown', source: 'looked, not published, 3 Dec' } as never);
  const row = parameterRows(m).find(r => r.field === 'tools.structuredOutput')!;
  assert.equal(row.state, 'unknown'); assert.match(row.reason ?? '', /not published/);
  assert.deepEqual(readinessMissing(m), ['Structured output'], 'an unknown answer is shown, but a sent field still has to be known before ready');
  /* a model nobody has looked at: every sent field is missing, nothing is hidden */
  const bare = { provider: 'gemini', model: 'gemini-4-unlisted-fixture' } as const;
  for (const f of sentFields('gemini').map(x => FIELD_LABEL[x.field])) assert.ok(readinessMissing(bare).includes(f), `${f} blocks ready for a model nobody has looked at`);
});

/* ── the brief ───────────────────────────────────────────────────────────────────────────────────────────────────────────── */
proves({ claim, id: ID('the_brief_carries_every_field_grouped_the_18_and_the_price_modes_and_marks_what_is_sent'), evidence: 'production-behavior', sourceRef: 'modelIntake.integrationBrief ("## Every parameter, by group") / integrationJob file' }, () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  for (const m of [{ provider: 'gemini', model: 'gemini-4-hydrogen' }, { provider: 'anthropic', model: 'claude-fable-5-2' }, { provider: 'gemini', model: 'gemini-4-unlisted-fixture' }] as const) {
    const brief = integrationBrief(m);
    const section = /## Every parameter, by group\n([\s\S]*?)(?:\n## |$)/.exec(brief)?.[1] ?? assert.fail(`the brief for ${m.model} has the section "Every parameter, by group"`);
    for (const g of FIELD_GROUPS) assert.ok(section.includes(`### ${g.label}`), `${m.model}: group ${g.label}`);
    for (const f of ALL) assert.ok(section.includes(`- ${FIELD_LABEL[f]}: `), `${m.model}: the brief has a line for ${f} ("${FIELD_LABEL[f]}")`);
    assert.equal(section.split('\n').filter(l => l.startsWith('- ')).length, 22, `${m.model}: 22 lines, one a field (the 18 and the four price modes)`);
    assert.equal(section.split('\n').filter(l => l.startsWith('### ')).length, 9, 'in 9 groups');
    assert.equal(section.split('\n').filter(l => / · sent as /.test(l)).length, sentFields(m.provider).length, `${m.model}: a line says "sent as" for each field its transport sends`);
  }
  const hyd = integrationBrief({ provider: 'gemini', model: 'gemini-4-hydrogen' });
  assert.match(hyd, /- Default thinking level: high · /, 'Hydrogen\'s default thinking level is in the brief as high, not unknown');
  assert.match(hyd, /- Structured output: NOT KNOWN YET · sent as response_format \(Interactions API\)/);
  /* a job for two models carries both models' sections in the one file */
  const job = integrationJob([{ provider: 'gemini', model: 'gemini-4-hydrogen' }, { provider: 'anthropic', model: 'claude-fable-5-2' }]);
  const text = job.files![0].text;
  assert.equal((text.match(/Every parameter, by group/g) ?? []).length, 2, 'one parameter section per model');
  assert.equal((text.match(/^- Default thinking level: /gm) ?? []).length, 2);
});

/* ── the card, mounted ───────────────────────────────────────────────────────────────────────────────────────────────────── */
type N = TestRenderer.ReactTestInstance;
const host = (r: TestRenderer.ReactTestRenderer | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const attr = (r: TestRenderer.ReactTestRenderer | N, a: string, v?: string) => host(r, n => n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
await provesAsync({ claim, id: ID('the_new_models_card_shows_all_22_rows_grouped_and_the_hand_entry_select_offers_all_22'), evidence: ['production-mount', 'production-behavior'], sourceRef: 'NewModelsSpace ModelEntry (data-nm-params / data-param-group / data-param; FACT_FIELDS in "Which fact")' }, async () => {
  __resetDiscoveriesForTests(); __resetIntakeForTests();
  recordRawCatalog('gemini', ['gemini-4-hydrogen', 'gemini-4-unlisted-fixture']);
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(h(NewModelsSpace, { connections: [], catalogs: {} } as never)); }); await settle();
  const cards = attr(r, 'data-discovery').filter(n => n.type === 'article');
  const card = cards.find(c => c.props['data-discovery'] === 'gemini:gemini-4-unlisted-fixture') ?? assert.fail(`the unlisted model's card is mounted: ${cards.map(c => c.props['data-discovery'])}`);
  /* v6.8.8.12 s2B (0.3, rule 19): a model nobody has looked at yet keeps its parameters in one closed line, mounted when he opens it. */
  assert.equal(attr(card, 'data-nm-params').length, 0, 'closed: nothing mounted');
  const fold = attr(card, 'data-nm-params-fold')[0] ?? assert.fail('the card has its Parameters fold');
  const opener = host(fold, n => n.type === 'button' && n.props['aria-expanded'] !== undefined)[0]!;
  assert.equal(opener.props['aria-expanded'], false); assert.match(textOf(opener), /^Parameters \(22\)$/);
  await act(async () => { opener.props.onClick(); }); await settle();
  const params = attr(card, 'data-nm-params'); assert.equal(params.length, 1, 'one params block in the card');
  const groups = attr(params[0], 'data-param-group').map(n => n.props['data-param-group']);
  assert.deepEqual(groups, FIELD_GROUPS.map(g => g.id), 'nine groups, in order, none behind a caret of its own');
  const rows = attr(params[0], 'data-param'); assert.equal(rows.length, 22, `22 parameter rows: ${rows.length}`);
  assert.deepEqual(rows.map(n => n.props['data-param']), ALL, 'every field, each in its group');
  for (const g of FIELD_GROUPS) assert.deepEqual(attr(attr(params[0], 'data-param-group', g.id)[0], 'data-param').map(n => n.props['data-param']), [...g.fields], `group ${g.label} holds its fields`);
  assert.ok(rows.every(n => ['known', 'unknown', 'not-yet'].includes(n.props['data-state'])), 'each row says its state');
  const sentRows = rows.filter(n => n.props['data-sent'] === 'yes').map(n => n.props['data-param']).sort();
  assert.deepEqual(sentRows, sentFields('gemini').map(x => x.field).sort(), 'the rows the Interactions builder sends are marked');
  /* the hand-entry select offers all 22 */
  const sel = r.root.findAllByType(Select).find(s => s.props.label === 'Which fact') ?? assert.fail('the "Which fact" select is mounted');
  assert.deepEqual((sel.props.options as Array<{ value: string }>).map(o => o.value), ALL, 'the select offers all 22 fields');
  assert.ok((sel.props.options as Array<{ label: string }>).every(o => /^[A-Z][A-Za-z ]+ · /.test(o.label)), 'each option names its group first');
  /* the card of a model whose contract knows a field shows its value */
  const hyd = cards.find(c => c.props['data-discovery'] === 'gemini:gemini-4-hydrogen')!;
  if (!attr(hyd, 'data-nm-params').length) await act(async () => { host(attr(hyd, 'data-nm-params-fold')[0]!, n => n.type === 'button')[0]!.props.onClick(); });
  const def = attr(hyd, 'data-param', 'reasoning.defaultEffort')[0];
  assert.equal(def.props['data-state'], 'known'); assert.match(textOf(def), /Default thinking level: high · Google/);
  /* Mark ready is disabled while a sent field is not known */
  const ready = attr(card, 'data-primary').find(n => n.props['data-primary'] === 'ready');
  if (ready) assert.equal(ready.props.disabled, true, 'Mark ready is disabled while sent fields are unknown');
  await act(async () => { r.unmount(); });
});

finishEvidenceSuite('v6885-gate-b-wire-fields');
