// v6.8.8.9 session 7, Gate G mounted (G4 the composer says her model is loading, G5 Top-K is one control and each sampling control has its line).
// The real warmWalk.ts modelPostureWord and sessionPresentation.ts taiSessionPresentation (pure), then the real LabComposer and the real
// TaiModelSettings over the real stores. Names and defaults are read from scripts/local-models.json (the file the page reads: rule 22). No model,
// no network. $0.
// Proves: 1 the posture word reads "Loading <label>" while the model part warms, "Resting" once it is ready (and while it waits), "<label> did not
//   load" with the reason as its title when it failed; nothing else changes the word ("Listening" stays "Listening"); no model seated (no label)
//   says nothing; mounted in the composer the line reads "Mic off · Loading Gemma 4 E4B" with data-tai-model-loading, then "Mic off · Resting";
//   2 Top-K is one slider with no Toggle: its value reads "Off" at its first stop, its number above it, and moving it to a number then back to
//   its first stop stores that number then null; Temperature, Top-P and Top-K each show a hint line.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LabComposer } from '../../src/components/LabComposer';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { taiSessionPresentation } from '../../src/components/tai/sessionPresentation';
import { modelPostureWord, type WarmWalkState } from '../../src/utils/tai/warmWalk';
import { newTaiSession, reduceTaiSession } from '../../src/utils/tai/sessionProtocol';
import { TaiModelSettings } from '../../src/components/TaiModelSettings';
import { saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { LOCAL_MODEL_KEY, noteLocalStart } from '../../src/utils/tai/localModels';
import { localValuesFor, resetModelConfigForTests } from '../../src/utils/tai/modelConfig';
import { toolsKeyOf } from '../../src/utils/tai/brains/localSeat';
import { resetCloudProForTests } from '../../src/utils/tai/brains/cloudPro';
import { resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidChoiceForTests } from '../../src/utils/tai/brains/paidChoice';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

const FILE = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string }> };
const GEMMA = FILE.profiles.find(p => p.key === 'gemma4-e4b')!, QWEN = FILE.profiles.find(p => p.key === FILE.default)!;
const settle = async (ms = 60) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
setNativeTransportForTests((async () => new Response(JSON.stringify({ t: 'result', result: { names: [], folderMissing: false, ms: 1 }, receipt: null }) + '\n', { status: 200 })) as typeof fetch);
globalThis.fetch = (async (input: RequestInfo | URL) => {
  if (String(input).endsWith('/tai/local/status')) return new Response(JSON.stringify({ state: 'stopped', failedStarts: {}, configured: { pythonExists: true, modelExists: true, profileKnown: true, profile: QWEN.key, profiles: FILE.profiles.map(p => ({ key: p.key, label: p.label, pythonExists: true, modelExists: true })) } }), { status: 200 });
  return new Response('{}', { status: 404 });
}) as typeof fetch;
const q = (h: ParentNode, s: string) => h.querySelector(s) as HTMLElement | null;
const mount = async (node: React.ReactNode, ms = 100) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => root.render(node)); await settle(ms);
  return { host, root, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

/* ───── G4 ───── */
const walk = (model: WarmWalkState['parts']['model'], over: Partial<WarmWalkState> = {}): WarmWalkState => ({ parts: { voice: 'ready', senses: 'ready', model }, modelLabel: GEMMA.label, done: false, startedAt: 1, endedAt: null, reasons: {}, order: ['voice', 'senses', 'model'], partMs: {}, outOfTime: [], ...over } as WarmWalkState);
const idle = newTaiSession({ sessionId: 'g4-fixture', mode: 'apple-local', at: 1 });

proves({ claim: undefined as never, id: 'v6889s7.g4.the_posture_word_reads_loading_the_model_then_resting_and_did_not_load_with_its_reason', evidence: 'production-behavior', sourceRef: 'warmWalk.ts modelPostureWord; sessionPresentation.ts taiSessionPresentation (modelWord)' }, () => {
  assert.deepEqual(modelPostureWord(walk('warming')), { word: `Loading ${GEMMA.label}` });
  for (const p of ['waiting', 'ready'] as const) assert.equal(modelPostureWord(walk(p)), null, `${p}: no word of its own`);
  assert.deepEqual(modelPostureWord(walk('failed', { reasons: { model: 'The model folder is missing.' } })), { word: `${GEMMA.label} did not load`, title: 'The model folder is missing.' });
  assert.deepEqual(modelPostureWord(walk('failed')), { word: `${GEMMA.label} did not load` }, 'no reason: no title');
  assert.equal(modelPostureWord(walk('warming', { modelLabel: null })), null, 'no local model seated: nothing to say');
  const loading = taiSessionPresentation(idle, null, modelPostureWord(walk('warming')));
  assert.equal(loading.label, `Loading ${GEMMA.label}`); assert.equal((loading as { loading?: boolean }).loading, true); assert.equal(loading.micOn, false);
  assert.ok(loading.description.startsWith(`Loading ${GEMMA.label} · Mic off`), loading.description);
  const rest = taiSessionPresentation(idle, null, modelPostureWord(walk('ready')));
  assert.equal(rest.label, 'Resting'); assert.ok(!('loading' in rest)); assert.deepEqual(rest, taiSessionPresentation(idle), 'ready: exactly what it was');
  const failed = taiSessionPresentation(idle, null, modelPostureWord(walk('failed', { reasons: { model: 'Not enough memory.' } }))) as { label: string; labelTitle?: string };
  assert.equal(failed.label, `${GEMMA.label} did not load`); assert.equal(failed.labelTitle, 'Not enough memory.');
  // v6.8.8.10 s3 (0.3): it replaces "Resting" and the words between turns (Waiting, Listening); a session thinking keeps its own word
  const listening = { ...idle, state: 'listening' as const, connectedAt: 2, captureActive: true };
  assert.equal(taiSessionPresentation(listening, null, modelPostureWord(walk('warming'))).label, `Loading ${GEMMA.label}`);
  const thinking = reduceTaiSession({ ...idle, state: 'listening' as const, connectedAt: 2 }, { type: 'response.started', responseId: 'r1', source: 'local-echo', epoch: idle.epoch, at: 3 });
  assert.equal(taiSessionPresentation(thinking, null, modelPostureWord(walk('warming'))).label, taiSessionPresentation(thinking).label);
});

await provesAsync({ claim: undefined as never, id: 'v6889s7.g4.the_composer_reads_mic_off_loading_the_model_and_then_resting', evidence: 'production-mount', sourceRef: 'LabComposer.tsx liveStatus (data-tai-model-loading, title)' }, async () => {
  function Harness({ word }: { word: ReturnType<typeof modelPostureWord> }) {
    const m = useLabComposer({ active: true, onNavigate: async () => 'committed', onSay: async () => {} });
    return <LabComposer m={m} quick presentation="full" conversationHint="Same composer" liveStatus={taiSessionPresentation(idle, null, word)} />;
  }
  const m = await mount(<Harness word={modelPostureWord(walk('warming'))} />);
  try {
    const live = () => q(m.host, '[data-composer-live-status]')!;
    assert.match(live().textContent!, new RegExp(`Mic off · Loading ${GEMMA.label}`), live().textContent!);
    assert.equal(live().hasAttribute('data-tai-model-loading'), true); assert.equal(live().getAttribute('data-tai-mic'), 'off');
    assert.equal(live().getAttribute('title'), `Loading ${GEMMA.label}`);
    await act(async () => m.root.render(<Harness word={modelPostureWord(walk('ready'))} />)); await settle(30);
    assert.match(live().textContent!, /Mic off · Resting/); assert.equal(live().hasAttribute('data-tai-model-loading'), false);
    assert.ok(!live().getAttribute('title')!.startsWith('Loading'), 'the title is the description again');
    await act(async () => m.root.render(<Harness word={modelPostureWord(walk('failed', { reasons: { model: 'Not enough memory.' } }))} />)); await settle(30);
    assert.match(live().textContent!, new RegExp(`Mic off · ${GEMMA.label} did not load`)); assert.equal(live().getAttribute('title'), 'Not enough memory.', 'its reason is the title');
    assert.equal(live().hasAttribute('data-tai-model-loading'), true);
  } finally { await m.unmount(); }
});

/* ───── G5 ───── */
const reset = () => { resetModelConfigForTests(); resetCloudProForTests(); resetPccAccountForTests(); resetPaidChoiceForTests();
  for (const p of FILE.profiles) { globalThis.localStorage.removeItem(toolsKeyOf(p.key)); noteLocalStart(p.key, null); } globalThis.localStorage.removeItem(LOCAL_MODEL_KEY); saveDeepBrain('pcc'); };
const propsOf = (el: Element) => (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!]!;

await provesAsync({ claim: undefined as never, id: 'v6889s7.g5.top_k_is_one_slider_reading_off_at_its_first_stop_and_each_sampling_control_has_its_line', evidence: 'production-mount', sourceRef: 'TaiModelSettings.tsx SectionControls (offAtStart, hint); modelConfig.ts localControls' }, async () => {
  reset(); saveDeepBrain(GEMMA.key as never);
  const m = await mount(<TaiModelSettings mode="qwen-apple" live={false} />);
  try {
    const card = q(m.host, '[data-tai-model-settings="qwen-apple"]')!;
    const topK = q(card, '[data-tai-control="qwen.topK"]')!; assert.ok(topK);
    assert.equal(topK.querySelectorAll('input').length, 1, 'one control'); assert.equal(q(topK, '.taui-control-default'), null, 'no Toggle'); assert.equal(topK.querySelector('[role="switch"], input[type="checkbox"]'), null);
    const range = q(topK, 'input[type="range"]') as HTMLInputElement;
    assert.ok(range.hasAttribute('data-tai-control-off-at-start')); assert.equal(Number(range.getAttribute('min')), 0, 'one step below the smallest Top-K'); assert.equal(range.disabled, false);
    const value = () => q(topK, '[data-tai-control-value]')!.textContent;
    const was = localValuesFor(GEMMA.key)!.topK;
    // the profile's own start: a number when it names one, Off when it names none
    assert.equal(value(), was === null ? 'Off' : String(was)); assert.equal(range.getAttribute('aria-valuetext'), value());
    await act(async () => propsOf(range).onChange!({ target: { value: '40' } })); await settle(60);
    assert.equal(localValuesFor(GEMMA.key)!.topK, 40); assert.equal(value(), '40', 'its number above it');
    await act(async () => propsOf(q(topK, 'input[type="range"]')!).onChange!({ target: { value: '0' } })); await settle(60);
    assert.equal(localValuesFor(GEMMA.key)!.topK, null, 'its first stop is Off: null, not 0'); assert.equal(value(), 'Off');
    assert.equal(q(topK, 'input[type="range"]')!.getAttribute('aria-valuetext'), 'Off');
    // each of the three sampling controls says in one line what it does; the others (maximum output) have none
    for (const k of ['temperature', 'topP', 'topK']) {
      const hint = q(card, `[data-tai-control="qwen.${k}"] [data-tai-control-hint]`); assert.ok(hint, `${k} shows its line`); assert.ok(hint!.textContent!.trim().length > 10, `${k}: ${hint!.textContent}`);
    }
    assert.equal(new Set(['temperature', 'topP', 'topK'].map(k => q(card, `[data-tai-control="qwen.${k}"] [data-tai-control-hint]`)!.textContent)).size, 3, 'three different lines');
    assert.equal(q(card, '[data-tai-control="qwen.maxTokens"] [data-tai-control-hint]'), null, 'a control with no hint shows none');
    assert.equal(card.querySelectorAll('[data-tai-control-hint]').length, 3);
  } finally { await m.unmount(); reset(); }
});

reset();
finishEvidenceSuite('v6.8.8.9 s7 Gate G mounted: the composer says her model is loading and then rests, Top-K is one slider reading Off at its first stop, each sampling control has its line');
