import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  effortFor, temperatureFor, resolveGeminiGeneration, isGeminiAlias, GEMINI_THINKING_MATRIX, EFFORT_COPY,
} from '../../src/utils/modelCapabilities';
import { supportsTools } from '../../src/utils/appTools';
import { outputCapFor } from '../../src/utils/modelContract';
import { geminiGenerate, markGeminiOverloaded } from '../../src/utils/gemini';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { GeminiChatConfigPanel, type GeminiChatConfig } from '../../src/components/GeminiChatConfigPanel';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/** Google's official matrix, transcribed independently of the code under test
 *  (ai.google.dev/gemini-api/docs/thinking, "Controlling thinking", updated 2026-09-25). */
const OFFICIAL: Array<[string, string, string[]]> = [
  // Gemini 4 Argon has its own reviewed exact contract and pricing evidence (2026-10-15).
  ['gemini-4-argon', 'medium', ['low', 'medium', 'high']],
  // Owner reference verified 2026-11-12 (ai.google.dev model pages). Hydrogen's xhigh is documented but its request
  // syntax for LocAI's transport is unconfirmed, so it is not offered yet.
  ['gemini-4-carbon', 'medium', ['low', 'medium', 'high']],
  ['gemini-4-hydrogen', 'high', ['low', 'medium', 'high', 'extra']],   // Google's "xhigh"; a policy speaks LocAI's 'extra' (v6.8.7.5)
  // Gemini 4 Neon — Google's guide (3 Dec 2026, wire-in-gemini-4-neon.md): always thinks; low, medium, high (default), xhigh.
  ['gemini-4-neon', 'high', ['low', 'medium', 'high', 'extra']],
  // gemini-live-1 (v6.8.8.10 s3 Gate A: Rule 19, the matrix gained the Live model; its ladder is the wire's GEMINI_LIVE_THINKING)
  ['gemini-live-1', 'minimal', ['minimal', 'low', 'medium', 'high']],
  ['gemini-3.8-flash', 'medium', ['low', 'medium', 'high']],
  ['gemini-3.7-flash', 'medium', ['low', 'medium', 'high']],
  ['gemini-3.6-flash', 'medium', ['minimal', 'low', 'medium', 'high']],
  ['gemini-3.5-flash-lite', 'minimal', ['minimal', 'low', 'medium', 'high']],
  ['gemini-3.1-pro-preview', 'high', ['low', 'medium', 'high']],
  ['gemini-3.1-flash-lite-image', 'minimal', ['minimal', 'high']],
  ['gemini-3-flash-preview', 'high', ['minimal', 'low', 'medium', 'high']],
  ['gemini-3-pro-preview', 'high', ['low', 'high']],
  ['gemini-3.5-flash', 'medium', ['minimal', 'low', 'medium', 'high']],
  ['gemini-2.5-pro', 'medium', ['low', 'medium', 'high']],     // "On" — provider default, not a stated level
  ['gemini-2.5-flash', 'medium', ['low', 'medium', 'high']],   // "On"
  ['gemini-2.5-flash-lite', 'off', ['low', 'medium', 'high']],  // default OFF
];
const SRC = 'utils/modelCapabilities.effortFor / resolveGeminiGeneration';

proves({ claim: ['gemini.model.3_8_profile', 'gemini.model.thinking_level', 'gemini.authority.every_surface'], id: 'v67.authority.matrix_matches_official_table', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const [id, def, levels] of OFFICIAL) {
    const p = effortFor('gemini', id);
    assert.deepEqual(p.levels, levels, `${id} ladder`);
    if (def === 'off') assert.equal(p.providerDefault, 'off', `${id} is OFF by default — never silently turned on`);
    else if (!id.startsWith('gemini-2.5')) assert.equal(p.providerDefault, def, `${id} default`);
    assert.equal(p.basis, 'documented');
  }
  const officialIds = OFFICIAL.map(([id]) => id);
  assert.equal(new Set(officialIds).size, officialIds.length, 'the independent official table has no duplicate ids');
  assert.deepEqual(Object.keys(GEMINI_THINKING_MATRIX).sort(), [...officialIds].sort(), 'every modeled Gemini thinking ladder has an independently listed official model; no undocumented model is admitted');
});

proves({ claim: ['gemini.authority.every_surface', 'gemini.alias.dynamic_never_inherits'], id: 'v67.authority.unknown_and_alias_get_no_control', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const id of ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.1-flash-image', 'gemini-3-pro-image', 'gemini-omni-1.1-flash', 'gemini-9.9-imaginary']) {
    const p = effortFor('gemini', id);
    assert.deepEqual(p.levels, [], `${id}: no inferred ladder`);
    assert.ok(p.reason && p.reason.length > 20, `${id}: says why`);
  }
  assert.equal(effortFor('gemini', 'gemini-flash-latest').basis, 'transport', 'an alias is a transport fact, not a model claim');
  assert.equal(isGeminiAlias('gemini-flash-latest'), true);
  assert.equal(isGeminiAlias('gemini-3.1-flash-lite'), false);
});

proves({ claim: 'gemini.alias.dynamic_never_inherits', id: 'v67.authority.alias_never_inherits_neighbour_rules', evidence: 'production-behavior', sourceRef: SRC }, () => {
  const g = resolveGeminiGeneration('gemini-flash-latest', { effort: 'high', temperature: 0.7, topP: 0.9 });
  assert.equal(g.thinkingLevel, undefined);
  assert.equal(g.temperature, undefined);
  assert.equal(g.topP, undefined);
  assert.deepEqual(g.omitted.map(o => o.field).sort(), ['temperature', 'thinkingLevel', 'topP']);
  assert.equal(temperatureFor('gemini', 'gemini-flash-latest').supported, false);
  assert.match(temperatureFor('gemini', 'gemini-flash-latest').reason ?? '', /alias/i);
});

proves({ claim: ['gemini.model.sampling_guard', 'gemini.authority.every_surface'], id: 'v67.authority.sampling_removed_36_plus_kept_before', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const id of ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash']) {
    const g = resolveGeminiGeneration(id, { temperature: 0.7, topP: 0.95 });
    assert.equal(g.temperature, undefined, `${id} takes no temperature`);
    assert.equal(g.topP, undefined, `${id} takes no top_p`);
    assert.ok(g.omitted.every(o => o.reason.length > 10));
  }
  for (const id of ['gemini-3.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-pro-preview', 'gemini-2.5-flash']) {
    assert.equal(resolveGeminiGeneration(id, { temperature: 0.4 }).temperature, 0.4, `${id} still takes temperature (no removal documented)`);
  }
  assert.equal(temperatureFor('gemini', 'gemini-3.8-flash').basis, 'documented');
});

proves({ claim: ['gemini.model.thinking_level', 'gemini.authority.every_surface'], id: 'v67.authority.levels_are_per_model_and_explicit_only', evidence: 'production-behavior', sourceRef: SRC }, () => {
  assert.equal(resolveGeminiGeneration('gemini-3.6-flash', { effort: 'minimal' }).thinkingLevel, 'minimal');
  const bad = resolveGeminiGeneration('gemini-3.8-flash', { effort: 'minimal' });
  assert.equal(bad.thinkingLevel, undefined, '"minimal" is not a 3.8 level');
  assert.match(bad.omitted[0].reason, /low, medium, high/);
  assert.equal(resolveGeminiGeneration('gemini-3-pro-preview', { effort: 'medium' }).thinkingLevel, undefined, '3 Pro Preview is low/high only');
  assert.equal(resolveGeminiGeneration('gemini-3.8-flash', { effort: 'none' }).thinkingLevel, undefined, '"none" is not a Gemini level');
  // the owner's legacy temperature must never be reinterpreted as a thinking level
  const legacy = resolveGeminiGeneration('gemini-3.8-flash', { temperature: 0.7 });
  assert.equal(legacy.thinkingLevel, undefined);
  // nothing chosen ⇒ nothing sent: the provider default applies (esp. gemini-2.5-flash-lite = OFF)
  assert.equal(resolveGeminiGeneration('gemini-2.5-flash-lite', {}).thinkingLevel, undefined);
  assert.equal(outputCapFor('gemini', 'gemini-3.8-flash').max, 65_536);
});

/* ── the legacy generateContent wire obeys the same gate ────────────────────── */
type Sent = { url: string; body: any };
function capture(replies: Array<Record<string, unknown>>) {
  const sent: Sent[] = []; const old = globalThis.fetch; let i = 0;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify(replies[Math.min(i++, replies.length - 1)]), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return { sent, restore: () => { globalThis.fetch = old; } };
}
const okReply = (text = 'ok') => ({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 2 } });
const ask = (model: string, extra: Record<string, unknown> = {}) =>
  geminiGenerate({ key: 'k', model, contents: [{ role: 'user', parts: [{ text: 'hi' }] }], ...extra } as never);

await provesAsync({ claim: ['gemini.model.sampling_guard', 'gemini.authority.every_surface'], id: 'v67.authority.legacy_wire_sampling_gate', evidence: ['wire-request', 'production-callsite'], sourceRef: 'utils/gemini.geminiGenerate → resolveGeminiGeneration' }, async () => {
  const c = capture([okReply()]);
  try {
    await ask('gemini-3.8-flash', { temperature: 0.7 });
    await ask('gemini-3.8-flash');                        // pre-v6.7 this defaulted to temperature 0.7
    await ask('gemini-flash-latest', { temperature: 0.7 });
    await ask('gemini-3.5-flash', { temperature: 0.4 });
    await ask('gemini-3.5-flash');
    const gc = c.sent.map(s => s.body.generationConfig);
    assert.equal(gc[0].temperature, undefined, '3.8: caller temperature never sent');
    assert.equal(gc[1].temperature, undefined, '3.8: no silent 0.7 default');
    assert.equal(gc[2].temperature, undefined, 'alias: no sampling');
    assert.equal(gc[3].temperature, 0.4, '3.5 still honours a temperature');
    assert.equal(gc[4].temperature, 0.7, 'a model that takes temperature keeps its historical default');
    assert.ok(gc.every((g: any) => g.maxOutputTokens === 8192), 'output cap unchanged');
    assert.ok(gc.every((g: any) => g.candidateCount === undefined && g.candidate_count === undefined), 'candidate_count is never sent');
  } finally { c.restore(); }
});

await provesAsync({ claim: ['gemini.model.thinking_level', 'gemini.authority.every_surface'], id: 'v67.authority.legacy_wire_thinking_level', evidence: ['wire-request', 'production-callsite'], sourceRef: 'utils/gemini.geminiGenerate → generationConfig.thinkingConfig' }, async () => {
  const c = capture([okReply()]);
  try {
    await ask('gemini-3.8-flash', { thinkingLevel: 'high' });
    await ask('gemini-3.8-flash', { thinkingLevel: 'minimal' });   // not a 3.8 level
    await ask('gemini-3.6-flash', { thinkingLevel: 'minimal' });
    await ask('gemini-3.8-flash');
    const gc = c.sent.map(s => s.body.generationConfig);
    assert.deepEqual(gc[0].thinkingConfig, { thinkingLevel: 'HIGH' }, 'REST enum is upper-case');
    assert.equal(gc[1].thinkingConfig, undefined, 'a level Google does not list for the model is dropped, not sent');
    assert.deepEqual(gc[2].thinkingConfig, { thinkingLevel: 'MINIMAL' });
    assert.equal(gc[3].thinkingConfig, undefined, 'nothing chosen ⇒ provider default');
    assert.equal(gc[0].thinking_budget, undefined);
  } finally { c.restore(); }
});

await provesAsync({ claim: ['gemini.model.sampling_guard', 'gemini.model.thinking_level', 'gemini.authority.every_surface'], id: 'v67.authority.same_gate_on_interactions_wire', evidence: ['wire-request', 'production-callsite'], sourceRef: 'utils/geminiInteractionsEngine.buildInteractionsBody → resolveGeminiGeneration' }, async () => {
  const c = capture([{ id: 'v1_a', status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }], usage: {} }]);
  try {
    await runInteractions({ key: 'k', model: 'gemini-3.8-flash', history: [{ role: 'user', content: 'x' }], generation: { temperature: 0.9, topP: 0.9, thinkingLevel: 'high', maxOutputTokens: 512 } });
    await runInteractions({ key: 'k', model: 'gemini-3.5-flash', history: [{ role: 'user', content: 'x' }], generation: { temperature: 0.9, thinkingLevel: 'minimal' } });
    assert.deepEqual(c.sent[0].body.generation_config, { thinking_level: 'high', max_output_tokens: 512 }, '3.8: no temperature / top_p even if a surface passes them');
    assert.deepEqual(c.sent[1].body.generation_config, { thinking_level: 'minimal', temperature: 0.9 }, '3.5 accepts both');
  } finally { c.restore(); }
});

await provesAsync({ claim: 'gemini.legacy.function_ids', id: 'v67.authority.legacy_function_response_id', evidence: ['wire-request', 'production-callsite'], sourceRef: 'utils/gemini.geminiGenerate function loop' }, async () => {
  const call = { functionCall: { id: 'fc_123', name: 'lookup', args: { q: 'x' } } };
  const c = capture([
    { candidates: [{ content: { role: 'model', parts: [call] } }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1 } },
    okReply('done'),
    { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'noid', args: {} } }] } }], usageMetadata: {} },
    okReply('done2'),
  ]);
  try {
    const decl = [{ name: 'lookup', description: 'd', parameters: { type: 'object', properties: {} } }, { name: 'noid', description: 'd', parameters: { type: 'object', properties: {} } }];
    const out = await ask('gemini-3.8-flash', { functionDeclarations: decl, onFunctionCall: async () => 'found' });
    assert.equal(out.text, 'done');
    const turn = c.sent[1].body.contents;
    assert.deepEqual(turn[turn.length - 2].parts, [call], 'the model turn is echoed verbatim');
    assert.deepEqual(turn[turn.length - 1].parts, [{ functionResponse: { id: 'fc_123', name: 'lookup', response: { result: 'found' } } }], 'legacy results associate by `id` (+name)');
    assert.equal(JSON.stringify(turn[turn.length - 1]).includes('call_id'), false, '`call_id` is the Interactions field — never on generateContent');
    await ask('gemini-3.8-flash', { functionDeclarations: decl, onFunctionCall: async () => 'r' });
    const t2 = c.sent[3].body.contents; const fr = t2[t2.length - 1].parts[0].functionResponse;
    assert.equal('id' in fr, false, 'no `id: undefined` key when the model sent none');
    assert.equal(fr.name, 'noid');
  } finally { c.restore(); }
});

/* ── mounted rail: the Gemini panel consumes the authority (no page-local truth) ── */
const textOf = (n: TestRenderer.ReactTestInstance | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const models = ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-flash-latest', 'gemini-3.1-flash-lite'].map(id => ({ id, label: id, description: '', role: '', badge: '' })) as never[];
const cfg = (model: string, extra: Partial<GeminiChatConfig> = {}): GeminiChatConfig => ({ model, systemPrompt: '', temperature: 0.7, maxTokens: 8192, ...extra });
async function mount(config: GeminiChatConfig, changes: Array<Partial<GeminiChatConfig>> = []) {
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<GeminiChatConfigPanel models={models} config={config} onChange={p => changes.push(p)} onNewConversation={() => {}} />); });
  return r;
}
const buttons = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'button').map(b => textOf(b));
const tempInput = (r: TestRenderer.ReactTestRenderer) => r.root.findAll(n => n.type === 'input' && n.props.step === 0.1 && n.props.max === 2)[0];

await provesAsync({ claim: ['gemini.model.thinking_level', 'gemini.surface.interact', 'gemini.authority.every_surface', 'gemini.defaults.pinned_stable', 'gemini.ui.interact_control_parity', 'gemini.ui.no_max_tokens', 'gemini.ui.system_presets_restored'], id: 'v67.authority.rail_consumes_authority', evidence: ['production-mount', 'production-behavior'], sourceRef: 'components/GeminiChatConfigPanel → modelCapabilities.effortFor / temperatureFor' }, async () => {
  const changes: Array<Partial<GeminiChatConfig>> = [];
  let r = await mount(cfg('gemini-3.8-flash'), changes);
  const b38 = buttons(r);
  for (const l of ['Default', 'Low', 'Medium', 'High']) assert.ok(b38.includes(l), `3.8 offers ${l}`);
  assert.equal(b38.includes('Minimal'), false, '3.8 has no Minimal');
  assert.equal(tempInput(r), undefined, '3.8 displays provider default, not an editable temperature');
  assert.match(textOf(r.root), /Temperature — Provider default/);
  assert.match(textOf(r.root), /Output — Automatic · model limit/);
  assert.doesNotMatch(textOf(r.root), /Max tokens/);
  for (const name of ['General','Advice','Research','Code','Writing','Concise']) {
    const chip=r.root.findAll(n=>n.type==='button' && textOf(n).includes(name))[0];
    assert.ok(chip,`${name} preset is present`);
    await act(async()=>chip.props.onClick());
    assert.ok('systemPrompt' in changes.at(-1)!);
  }
  assert.match(textOf(r.root), /Gemini 3\.8 removed temperature/, 'and says why (C5.6) instead of vanishing');
  assert.match(textOf(r.root), /Google's default for this model is Medium/);
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'High')[0].props.onClick(); });
  assert.deepEqual(changes.at(-1), { thinkingLevel: 'high' });
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Default')[0].props.onClick(); });
  assert.deepEqual(changes.at(-1), { thinkingLevel: undefined }, 'Default sends nothing');
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props.max === 65536).length, 0, 'output contract is display-only');
  await act(async () => r.unmount());

  r = await mount(cfg('gemini-3.6-flash', { thinkingLevel: 'minimal' }));
  assert.ok(buttons(r).includes('Minimal'), '3.6 offers Minimal');
  assert.equal(tempInput(r), undefined);
  await act(async () => r.unmount());

  r = await mount(cfg('gemini-3.5-flash'));
  assert.equal(tempInput(r).props.type, 'range', '3.5 uses the current provider-accent slider');
  assert.equal(tempInput(r).props.style.accentColor, 'var(--accent)');
  await act(async () => r.unmount());

  r = await mount(cfg('gemini-flash-latest'));
  assert.equal(buttons(r).includes('Default'), false, 'an alias offers no thinking control');
  assert.match(textOf(r.root), /dynamic alias/i);
  assert.equal(tempInput(r), undefined);
  await act(async () => r.unmount());

  r = await mount(cfg('gemini-3.1-flash-lite'));
  assert.equal(buttons(r).includes('Default'), false, 'an unlisted model gets no inferred control');
  assert.match(textOf(r.root), /Google publishes no thinking-level ladder/);
  await act(async () => r.unmount());
});

proves({ claim: 'gemini.locai_file_tools', id: 'v67.closure.functions_require_verified_model', evidence: ['production-callsite','production-behavior'], sourceRef: 'appTools.supportsTools ← curated model profile' }, () => {
  assert.equal(supportsTools('gemini-3.8-flash'),true);
  for(const id of ['gemini-flash-latest','gemini-3.1-flash-image','gemini-9-future','gemini-omni-1.1-flash']) assert.equal(supportsTools(id),false,id);
});

proves({ claim: 'gemini.authority.every_surface', id: 'v67.authority.effort_copy_has_minimal', evidence: 'production-behavior', sourceRef: 'utils/modelCapabilities.EFFORT_COPY' }, () => {
  assert.equal(EFFORT_COPY.minimal.label, 'Minimal');
  assert.notEqual(EFFORT_COPY.minimal.label, EFFORT_COPY.none.label, 'Minimal is a real rung, not Off');
});

/* ── overload fallback rebuilds the body FOR THE FALLBACK MODEL (was a shared body) ── */
await provesAsync({ claim: 'gemini.model.sampling_guard', id: 'v67.authority.fallback_model_gets_its_own_generation_config', evidence: ['wire-request', 'production-callsite'], sourceRef: 'utils/gemini.geminiGenerate fallback → generationConfigFor(model)' }, async () => {
  markGeminiOverloaded('gemini-3.6-flash');     // this process only; each test file runs in its own process
  const c = capture([okReply()]);
  try {
    const out = await ask('gemini-3.6-flash', { temperature: 0.5, thinkingLevel: 'minimal' });
    assert.match(c.sent[0].url, /gemini-3\.5-flash:generateContent/, 'served by the fallback model');
    assert.equal(c.sent[0].body.generationConfig.temperature, 0.5, 'the fallback (3.5) takes the temperature 3.6 would have dropped');
    assert.deepEqual(c.sent[0].body.generationConfig.thinkingConfig, { thinkingLevel: 'MINIMAL' });
    assert.match(out.text, /was overloaded — answered by gemini-3\.5-flash/, 'the substitution is still disclosed');
  } finally { c.restore(); }
});

finishEvidenceSuite('v6.7 Phase D — Gemini capability authority');
