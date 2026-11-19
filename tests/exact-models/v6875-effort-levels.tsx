// v6.8.7.5 Gate 8 item 0 — the crash on every space change: "Cannot read properties of undefined (reading 'tip')".
// Gemini's thinking matrix holds Google's wire spelling ("xhigh"); effortFor handed it to the rail untranslated and
// the rail read EFFORT_COPY['xhigh']. Every policy level, for every model LocAI knows, must be a key of EFFORT_COPY,
// and Gemini's request must still say thinking_level "xhigh". Real effortFor, real panel, real request builder. $0.
import '../support/setup';
import '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import {
  effortFor, resolveGeminiGeneration, geminiEffort, effortWire, GEMINI_THINKING_MATRIX, EFFORT_COPY, type Provider,
} from '../../src/utils/modelCapabilities';
import { EXACT_MODEL_CONTRACTS } from '../../src/data/exactModelContracts';
import { GEMINI_CARBON, GEMINI_HYDROGEN } from '../../src/data/geminiArgonContract';
import { modelRoster } from '../../src/utils/hubRoster';
import { runInteractions } from '../../src/utils/geminiInteractionsEngine';
import { GeminiChatConfigPanel } from '../../src/components/GeminiChatConfigPanel';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const PROVIDERS: Provider[] = ['xai', 'openai', 'gemini', 'kimi', 'anthropic', 'deepseek', 'zai', 'alibaba'];
const known = (l: string) => Object.prototype.hasOwnProperty.call(EFFORT_COPY, l);
const SRC = 'src/utils/modelCapabilities.ts effortFor (gemini branch)';

proves({ claim: 'v6875.effort.levels_have_copy', id: 'v6875.gate8.carbon_and_hydrogen_levels_exist_in_copy', evidence: 'production-behavior', sourceRef: SRC }, () => {
  for (const id of ['gemini-4-carbon', GEMINI_CARBON.id, GEMINI_HYDROGEN.id]) {
    const p = effortFor('gemini', id);
    assert.ok(p.levels.length > 0, `${id} has a ladder`);
    for (const l of p.levels) assert.ok(known(l), `${id}: level "${l}" has a label and a tip`);
    assert.ok(known(p.fallback) && p.levels.includes(p.fallback), `${id}: fallback is on the ladder`);
    assert.ok(p.providerDefault === 'off' || known(p.providerDefault!), `${id}: provider default has copy`);
  }
  assert.deepEqual(effortFor('gemini', GEMINI_HYDROGEN.id).levels, ['low', 'medium', 'high', 'extra'], "Hydrogen's fourth level is spelled the way every other provider's is");
  assert.ok(GEMINI_HYDROGEN.thinkingLevels.includes('xhigh'), 'the contract keeps Google\'s wire spelling');
});

proves({ claim: 'v6875.effort.levels_have_copy', id: 'v6875.gate8.every_model_every_provider_sweep', evidence: 'production-behavior', sourceRef: 'effortFor over EXACT_MODEL_CONTRACTS, GEMINI_THINKING_MATRIX and modelRoster()' }, () => {
  const ids = new Set<string>([
    ...EXACT_MODEL_CONTRACTS.map(c => c.id), ...Object.keys(GEMINI_THINKING_MATRIX), ...modelRoster().map(e => e.model),
  ]);
  assert.ok(ids.size > 30, `the sweep covers the real tables (${ids.size} ids)`);
  let ladders = 0;
  // Every id against every provider's branch: a superset of the real pairs, so no branch can hide an untranslated level.
  for (const provider of PROVIDERS) for (const id of ids) {
    const p = effortFor(provider, id);
    for (const l of p.levels) assert.ok(known(l), `${provider}/${id}: level "${l}" is not in EFFORT_COPY`);
    if (p.levels.length) { ladders++; assert.ok(p.levels.includes(p.fallback), `${provider}/${id}: fallback "${p.fallback}" is not on its ladder`); }
    if (p.providerDefault !== undefined && p.providerDefault !== 'off') assert.ok(known(p.providerDefault), `${provider}/${id}: providerDefault "${p.providerDefault}"`);
  }
  assert.ok(ladders > 30, 'ladders were actually checked');
});

await provesAsync({ claim: 'v6875.effort.gemini_wire_xhigh', id: 'v6875.gate8.hydrogen_sends_xhigh_for_both_spellings', evidence: ['wire-request', 'production-behavior'], sourceRef: 'resolveGeminiGeneration + geminiInteractionsEngine request builder' }, async () => {
  const H = GEMINI_HYDROGEN.id;
  assert.equal(geminiEffort('xhigh'), 'extra'); assert.equal(effortWire('extra'), 'xhigh');
  assert.equal(resolveGeminiGeneration(H, { effort: 'extra' }).thinkingLevel, 'xhigh', "the rail's choice goes out as xhigh");
  assert.equal(resolveGeminiGeneration(H, { effort: 'xhigh' }).thinkingLevel, 'xhigh', 'a level saved before this fix is still honoured');
  const carbon = resolveGeminiGeneration(GEMINI_CARBON.id, { effort: 'extra' });
  assert.equal(carbon.thinkingLevel, undefined, 'Carbon has no fourth level'); assert.equal(carbon.omitted[0]?.field, 'thinkingLevel');
  const sent: any[] = []; const old = globalThis.fetch;
  globalThis.fetch = (async (_u: string, init: RequestInit) => {
    sent.push(JSON.parse(String(init.body)));
    return Response.json({ id: 'h', status: 'completed', model: H, steps: [{ type: 'model_output', content: [{ type: 'text', text: 'ok' }] }], usage: { total_input_tokens: 1, total_output_tokens: 1 } });
  }) as typeof fetch;
  try {
    for (const lv of ['extra', 'xhigh'] as const) {
      await runInteractions({ key: 'paid-key', model: H, credentialTier: 'paid', history: [{ role: 'user', parts: [{ text: 'hi' }] }] as never, generation: { thinkingLevel: lv as never } });
      const body = sent[sent.length - 1];
      assert.equal(body.generation_config.thinking_level, 'xhigh', `${lv} reaches Google as thinking_level "xhigh"`);
      assert.ok(!JSON.stringify(body).includes('"extra"'), "LocAI's spelling never reaches the wire");
    }
    await assert.rejects(runInteractions({ key: 'paid-key', model: GEMINI_CARBON.id, credentialTier: 'paid', history: [{ role: 'user', parts: [{ text: 'hi' }] }] as never, generation: { thinkingLevel: 'extra' as never } }), /thinking_level must be/);
    assert.equal(sent.length, 2, 'the refused Carbon request never reached the wire');
  } finally { globalThis.fetch = old; }
});

await provesAsync({ claim: 'v6875.effort.levels_have_copy', id: 'v6875.gate8.gemini_rail_mounts_with_carbon_and_hydrogen', evidence: 'production-mount', sourceRef: 'src/components/GeminiChatConfigPanel.tsx' }, async () => {
  const txt = (n: any): string => typeof n === 'string' ? n : Array.isArray(n) ? n.map(txt).join('') : n ? txt(n.children) : '';
  const models = [{ id: GEMINI_CARBON.id, label: GEMINI_CARBON.label, role: 'Chat' }, { id: GEMINI_HYDROGEN.id, label: GEMINI_HYDROGEN.label, role: 'Chat' }] as any;
  for (const [model, thinkingLevel, label, picked] of [
    [GEMINI_CARBON.id, undefined, 'High', undefined], [GEMINI_HYDROGEN.id, undefined, 'Extra', undefined],
    [GEMINI_HYDROGEN.id, 'extra', 'Extra', 'Extra'], [GEMINI_HYDROGEN.id, 'xhigh', 'Extra', 'Extra'],   // 'xhigh': saved by an older build
  ] as const) {
    let r!: TestRenderer.ReactTestRenderer; const patches: any[] = [];
    await act(async () => { r = TestRenderer.create(<GeminiChatConfigPanel models={models} config={{ model, systemPrompt: '', temperature: .7, maxTokens: 512, thinkingLevel: thinkingLevel as never }} onChange={p => patches.push(p)} onNewConversation={() => {}} />); });
    try {
      const buttons = r.root.findAll(n => n.type === 'button' && typeof n.props.title === 'string' && Object.values(EFFORT_COPY).some(c => c.tip === n.props.title));
      const labels = buttons.map(b => txt(b));
      assert.ok(labels.includes(label), `${model}: the rail mounted and offers ${label} (${labels.join(', ')})`);
      assert.equal(labels.includes('Extra'), model === GEMINI_HYDROGEN.id, 'only Hydrogen offers Extra');
      if (picked) assert.ok(txt(r.root).includes(EFFORT_COPY.extra.tip), 'the saved level shows as the choice, with its tip');
      if (model === GEMINI_HYDROGEN.id) {
        await act(async () => { buttons[labels.indexOf('Extra')].props.onClick(); });
        assert.deepEqual(patches.pop(), { thinkingLevel: 'extra' }, "the rail saves LocAI's spelling");
      }
    } finally { await act(async () => r.unmount()); }
  }
});

finishEvidenceSuite('v6.8.7.5 Gate 8 item 0 · every effort level has copy; Gemini still sends thinking_level "xhigh" · $0, no live call');
