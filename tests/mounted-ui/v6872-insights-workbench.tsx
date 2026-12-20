// v6.8.7.2 Gate 4 — the Workbench tab, mounted with the real tab props and stubbed model calls.
// Behaviour only: nothing runs until a click, answers stream in, readouts say what was measured, a routing decision
// reads as labelled fields, and a good question can be added to Ty's own test set.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InsightsWorkbench } from '../../src/components/insights/InsightsWorkbench';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setWorkbenchRunnersForTests, type Ask, type AskOutcome } from '../../src/utils/tai/insights/workbench';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6872.g4_insights_workbench', evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));

const base = (model: 'apple' | 'qwen'): AskOutcome => ({ model, ready: { ok: true, detail: 'Available' }, text: '', values: null, valid: null, problems: [], firstWordsMs: null, totalMs: null, tokens: null, tokensExact: false, error: null, raw: null });
const asks: Array<{ model: string; ask: Ask }> = [];
const runner = (model: 'apple' | 'qwen', o: Partial<AskOutcome>) => async (a: Ask): Promise<AskOutcome> => {
  asks.push({ model, ask: a }); a.onText('Hello '); a.onText('there.'); await settle(5);
  return { ...base(model), text: 'Hello there.', ...o };
};
setWorkbenchRunnersForTests({
  apple: runner('apple', { firstWordsMs: 800, totalMs: 3000, tokens: 40, tokensExact: false, raw: { text: 'Hello there.' } }),
  qwen: runner('qwen', { firstWordsMs: 4200, totalMs: 9000, tokens: 61, tokensExact: true }),
});

const posts: Array<{ url: string; init?: RequestInit }> = [];
const realFetch = globalThis.fetch;
globalThis.fetch = (async (url: string, init?: RequestInit) => { posts.push({ url: String(url), init }); return { ok: true, status: 200, json: async () => ({}) } as Response; }) as typeof fetch;

const mount = async (over: Partial<InsightsTabProps> = {}) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const props: InsightsTabProps = { summary: null, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined, ...over };
  await act(async () => { root.render(<InsightsWorkbench {...props} />); await settle(); });
  const rerender = async (next: Partial<InsightsTabProps>) => { await act(async () => { root.render(<InsightsWorkbench {...props} {...next} />); await settle(); }); };
  return { host, rerender, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const text = (h: Element, sel: string) => q(h, sel)?.textContent ?? '';
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(40); }); };
// The test DOM does not turn typing into React change events, so call the field's own onChange as the browser would.
const typeInto = async (el: Element | null, value: string) => {
  assert.ok(el);
  const props = (el as unknown as Record<string, { onChange?: (e: unknown) => void }>)[Object.keys(el).find(k => k.startsWith('__reactProps$'))!];
  await act(async () => { props.onChange!({ target: { value }, currentTarget: { value } }); await settle(); });
};
const choose = async (host: Element, label: string, option: string) => {
  await click(host.querySelector(`.ui-select-button[aria-label^="${label}:"]`));
  await click([...host.querySelectorAll('.ui-select-option')].find(o => o.textContent === option) ?? null);
};

await provesAsync({ ...C, id: 'v6872.g4.workbench.nothing_runs_without_a_click', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  const m = await mount({ context: { prompt: 'what is the weather in Lisbon', expected: 'weather' } });
  try {
    assert.equal((q(m.host, '[data-wb-prompt]') as HTMLTextAreaElement).value, 'what is the weather in Lisbon', 'prefilled from the failure');
    assert.equal(asks.length, 0); assert.equal(q(m.host, '[data-wb-answers]'), null);
    // settings are real blocks with plain labels
    for (const l of ['Model', 'Use TIA\'s personality', 'Warm up first', 'Answer format', 'Style', 'Length']) assert.match(m.host.textContent ?? '', new RegExp(l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    assert.equal(m.host.querySelectorAll('input[type="checkbox"], select').length, 0);
    // v6.8.8.9 s9 (K2; rule 19): the replay trial card (its Silent switch) joined Workbench; the settings keep their two switches
    assert.equal(m.host.querySelectorAll('[data-wb-settings] [role="switch"]').length, 2);
    await click(q(m.host, '[data-wb-ask-one]'));
    assert.equal(asks.length, 1); assert.equal(asks[0].model, 'apple'); assert.equal(asks[0].ask.prompt, 'what is the weather in Lisbon');
    assert.deepEqual(asks[0].ask.settings, { personality: true, warm: true, format: 'text', style: 'balanced', length: 'medium' });
  } finally { await m.unmount(); asks.length = 0; }
});

await provesAsync({ ...C, id: 'v6872.g4.workbench.answer_streams_and_readouts', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  const m = await mount();
  try {
    await typeInto(q(m.host, '[data-wb-prompt]'), 'Say hello'); await choose(m.host, 'Model', 'Qwen'); await click(q(m.host, '[data-wb-ask-one]'));
    assert.equal(asks.at(-1)!.model, 'qwen'); assert.equal(text(m.host, '[data-wb-text="qwen"]'), 'Hello there.');
    const r = (k: string) => q(m.host, `[data-wb-readout="${k}"]`)!;
    assert.match(r('ready').textContent ?? '', /Ready/); assert.match(r('first-words').textContent ?? '', /4\.2s/); assert.match(r('first-words').textContent ?? '', /Struggling/);
    assert.match(r('total-time').textContent ?? '', /9s/);
    assert.match(r('writing-speed').textContent ?? '', /words\/s/); assert.ok(r('writing-speed').getAttribute('data-ins-verdict'));
    assert.equal(r('length').getAttribute('data-wb-exact'), 'yes'); assert.match(r('length').textContent ?? '', /61tokens/); assert.match(r('length').textContent ?? '', /Counted by the model/);
    await choose(m.host, 'Model', 'Apple'); await click(q(m.host, '[data-wb-ask-one]'));
    const len = q(m.host, '[data-wb-readout="length"]')!;
    assert.equal(len.getAttribute('data-wb-exact'), 'no'); assert.match(len.textContent ?? '', /about 40/); assert.match(len.textContent ?? '', /Estimate/);
    assert.match(q(m.host, '[data-wb-readout="first-words"]')!.textContent ?? '', /Good/);
  } finally { await m.unmount(); asks.length = 0; }
});

await provesAsync({ ...C, id: 'v6872.g4.workbench.ask_both_side_by_side', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  const m = await mount();
  try {
    await typeInto(q(m.host, '[data-wb-prompt]'), 'Say hello'); await click(q(m.host, '[data-wb-ask-both]'));
    assert.deepEqual(asks.map(a => a.model), ['apple', 'qwen'], 'one after the other, so timings do not fight');
    assert.ok(q(m.host, '[data-wb-answers].is-pair')); assert.ok(q(m.host, '[data-wb-answer="apple"]')); assert.ok(q(m.host, '[data-wb-answer="qwen"]'));
    assert.equal(m.host.querySelectorAll('[data-wb-readouts]').length, 2);
  } finally { await m.unmount(); asks.length = 0; }
});

await provesAsync({ ...C, id: 'v6872.g4.workbench.routing_decision_as_fields', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  const values = { intent: 'weather', fast_lane_ok: false, needs_fresh_information: true, reasoning_depth: 'light', needs_frontier: false };
  setWorkbenchRunnersForTests({ apple: runner('apple', { text: '', values, valid: true, totalMs: 700, raw: { values } }) });
  const m = await mount();
  try {
    await typeInto(q(m.host, '[data-wb-prompt]'), 'weather in Lisbon'); await choose(m.host, 'Answer format', 'Routing decision');
    assert.equal((q(m.host, '[data-wb-ask-both]') as HTMLButtonElement).disabled, true, 'only Apple makes routing decisions');
    await click(q(m.host, '[data-wb-ask-one]'));
    assert.equal(asks.at(-1)!.ask.settings.format, 'route');
    const fields = q(m.host, '[data-wb-route]')!; assert.equal(q(fields, '[data-wb-route-valid]')!.getAttribute('data-wb-route-valid'), 'valid');
    assert.match(fields.textContent ?? '', /What it thinks you want/); assert.match(fields.textContent ?? '', /weather/); assert.match(fields.textContent ?? '', /Needs today's information/);
    assert.equal(q(m.host, '[data-wb-text]'), null, 'never a raw JSON answer');
    // v6.8.8.3 G2b: the raw output is behind a pill's popover (mounted only while open), not a Disclosure.
    assert.ok(q(m.host, '[data-wb-raw="apple"] .ui-detail-pill'));
    assert.equal(q(document as unknown as Element, '.ui-detail-popover'), null, 'raw output is not mounted until asked');
    await click(q(m.host, '[data-wb-raw="apple"] .ui-detail-pill'));
    assert.match(text(document as unknown as Element, '.ui-detail-popover'), /needs_fresh_information/, 'raw output is in the popover');
    await click(q(document as unknown as Element, '.ui-detail-popover button[aria-label="Close"]'));
    setWorkbenchRunnersForTests({ apple: runner('apple', { text: '', values: { intent: 'sing' }, valid: false, problems: ['intent "sing" is not a choice'], totalMs: 500 }) });
    await click(q(m.host, '[data-wb-ask-one]'));
    assert.equal(q(m.host, '[data-wb-route-valid]')!.getAttribute('data-wb-route-valid'), 'not-valid'); assert.match(text(m.host, '[data-wb-route]'), /Not a valid decision/);
  } finally { await m.unmount(); asks.length = 0; }
});

await provesAsync({ ...C, id: 'v6872.g4.workbench.add_to_test_set', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  setWorkbenchRunnersForTests({ apple: runner('apple', { firstWordsMs: 800, totalMs: 3000, tokens: 40 }) });
  const m = await mount({ context: { prompt: 'Say hello', expected: 'A friendly greeting' } });
  try {
    assert.equal(q(m.host, '[data-wb-add]'), null, 'nothing to add before an answer');
    await click(q(m.host, '[data-wb-ask-one]'));
    posts.length = 0; await click(q(m.host, '[data-wb-add="apple"]'));
    assert.equal(JSON.parse(posts.find(x => x.url.includes('owner-set'))!.init!.body as string).expected, 'A friendly greeting', 'prefilled from the failure');
    await typeInto(q(m.host, '[data-wb-expected]'), 'A short friendly greeting');
    posts.length = 0; await click(q(m.host, '[data-wb-add="apple"]'));
    const p = posts.find(x => x.url.includes('/tai/evals/owner-set'))!; assert.ok(p, 'posts to the launcher, on this Mac');
    assert.equal(p.init?.method, 'POST'); assert.equal((p.init?.headers as Record<string, string>)['X-LocAI-Client'], 'locai-app');
    assert.deepEqual(JSON.parse(p.init!.body as string), { prompt: 'Say hello', expected: 'A short friendly greeting', answer: 'Hello there.', model: 'apple' });
    assert.match(text(m.host, '[data-wb-note]'), /Added to your test set/);
  } finally { await m.unmount(); asks.length = 0; }
});

await provesAsync({ ...C, id: 'v6872.g4.workbench.opening_a_failure_refills', sourceRef: 'src/components/insights/InsightsWorkbench.tsx' }, async () => {
  const m = await mount({ context: { prompt: 'first' } });
  try {
    await click(q(m.host, '[data-wb-ask-one]')); assert.ok(q(m.host, '[data-wb-answers]'));
    await m.rerender({ context: { prompt: 'second one', expected: 'x' } });
    assert.equal((q(m.host, '[data-wb-prompt]') as HTMLTextAreaElement).value, 'second one'); assert.equal(q(m.host, '[data-wb-answers]'), null, 'the old answer does not belong to the new question');
    assert.equal(asks.length, 1);
  } finally { await m.unmount(); asks.length = 0; globalThis.fetch = realFetch; setWorkbenchRunnersForTests(null); }
});

finishEvidenceSuite('v6872-insights-workbench');
