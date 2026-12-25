// v6.8.8.12 session 3 (A3): a New models card is one strip of buttons, in the order of the work and with its next step the strong one,
// and one table that says each fact once with its state. Protects: which button is primary in each state; the reader choice, one
// that cannot read listed with why; that for a model not yet wired (Claude Opus 5.6's real pages under a made-up name), read from those pages, two presses (Confirm prices, Mark ready)
// and no typing make it ready although no page states its tools, temperature or tool prices; the inline edit saving as his own
// entry; the optional facts folded; what a paid read cost, on the card and to the Hub. Real: the card, the packet runner, the reading
// and its checks, the registries. Stand-ins: the web pages (tests/support/modelPages.ts) and the provider at its fetch seam. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { Select } from '../../src/components/ui';
import { recordRawCatalog, packetFor, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { intakeStage, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { chooseFactReader, chosenFactReader } from '../../src/utils/factReader';
import { setPacketRunner, setPacketRun, resetPacketRunsForTests } from '../../src/utils/tai/analyst/runs';
import { preparePacketFor } from '../../src/utils/tai/analyst/live';
import { factKey, type PacketWeb, type WebPage } from '../../src/utils/tai/analyst/packet';
import { setAnalystBackingForTests, loadAnalyst } from '../../src/utils/tai/analyst/store';
import { resetModelChecksForTests } from '../../src/utils/modelDecisionCheck';
import { saveGeminiKeyTier } from '../../src/utils/tai/brains/paidBrain';
import { setCloudPrefsIsolation } from '../../src/utils/tai/cloudPrefs';
import { UNWIRED_OPUS as MODEL, UNWIRED_OPUS_NAME as NAME, UNWIRED_OPUS_PAGE as OPUS_PAGE, UNWIRED_CLAUDE_PRICES as CLAUDE_PRICES } from '../support/modelPages';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const AT = Date.UTC(2026, 11, 23, 15);
const own: WebPage = { ...OPUS_PAGE, fetchedAt: AT }, prices: WebPage = { ...CLAUDE_PRICES, fetchedAt: AT };
/* What the frontier reader answers: each fact with the page's words. Nothing for tools, temperature or tool prices: no page says them. */
const SAID: Array<[string, string, string]> = [
  ['pricing.input', '$4 / MTok', 'Input $4 / MTok'], ['pricing.output', '$20 / MTok', 'Output $20 / MTok'], ['pricing.cachedInput', '$0.20 / MTok', 'Cache read $0.20 / MTok'],
  ['limits.context', '1M tokens', 'Context window 1M tokens'], ['limits.maxOutput', '128K tokens', 'Max output 128K tokens'],
  ['thinking', 'Adaptive (always on)', 'Thinking Adaptive (always on)'], ['reasoning.defaultEffort', 'medium', 'Default effort medium'],
  ['modalities.input', 'Text and images → text', 'Input → output Text and images → text'], ['modalities.output', 'Text and images → text', 'Input → output Text and images → text'],
  ['lifecycle.deprecation', 'Not sooner than December 21, 2027', 'Retirement Not sooner than December 21, 2027'],
];
const REPLY = JSON.stringify(Object.fromEntries(SAID.flatMap(([f, v, q]) => { const k = factKey(f as never); return [[k, v], [`${k}_quote`, q], [`${k}_page`, 'P1']]; })));
const sse = (type: string, data: Record<string, unknown> = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
const requests: any[] = [];
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  if (!body?.messages || !/claude/.test(String(body.model))) return new Response('{}', { status: 404 });
  requests.push(body);
  return new Response(sse('message_start', { message: { usage: { input_tokens: 9000, output_tokens: 0 } } }) + sse('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
    + sse('content_block_delta', { index: 0, delta: { type: 'text_delta', text: REPLY } }) + sse('content_block_stop', { index: 0 }) + sse('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1000 } }) + sse('message_stop'), { headers: { 'content-type': 'text/event-stream' } });
}) as typeof fetch;
const web: PacketWeb = { pagesOn: async () => true, open: async urls => [own, prices].filter(p => urls.includes(p.url)), read: async () => [], rank: async () => [] };

type N = TestRenderer.ReactTestInstance; type R = TestRenderer.ReactTestRenderer;
const textOf = (n: N | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const settle = () => act(async () => { await new Promise(res => setImmediate(res)); });
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 500 && !ok(); i++) await settle(); assert.ok(ok(), label); };
const host = (r: R | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const attr = (r: R | N, a: string, v?: string) => host(r, n => n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const click = async (n: N) => { assert.ok(n, 'reachable control'); await act(async () => { n.props.onClick(); }); await settle(); };

const KEY = `anthropic:${MODEL}`;
const reset = () => {
  localStorage.clear(); setCloudPrefsIsolation(null); __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); resetModelChecksForTests(); requests.length = 0;
  recordRawCatalog('anthropic', [{ id: MODEL, displayName: NAME }]);
};
const keys = () => { localStorage.setItem('locai-anthropic-key', 'made-up'); saveGeminiKeyTier(true); };
const mount = async (el: JSX.Element = <NewModelsSpace />) => { let r!: R; await act(async () => { r = TestRenderer.create(el); }); await settle(); return r; };
const card = (r: R, key = KEY) => host(r, n => n.type === 'article' && n.props['data-discovery'] === key)[0]!;
const strip = (r: R, key = KEY) => attr(card(r, key), 'data-nm-strip')[0]!;
const primaries = (r: R, key = KEY) => host(card(r, key), n => n.type === 'button' && /ui-button--primary/.test(String(n.props.className))).map(n => String(n.props['data-primary']));
const STEPS = ['data-tia-packet-ask', 'data-nm-reader', 'data-tia-packet-confirm', 'data-nm-check-run', 'data-nm-ready', 'data-nm-integrate'];
const order = (r: R, key = KEY) => { const out: string[] = []; for (const n of host(strip(r, key), x => STEPS.some(a => x.props[a] !== undefined))) for (const a of STEPS) if (n.props[a] !== undefined && out.at(-1) !== a) out.push(a); return out; };
const fact = (r: R, f: string) => attr(card(r), 'data-fact', f)[0]!;
const state = (r: R, f: string) => String(fact(r, f).props['data-state']);
const C = { claim: undefined as never, evidence: 'production-mount' as const };

setAnalystBackingForTests({ load: async () => null, save: async () => {} });
await loadAnalyst();
const off = setPacketRunner(async (t, o) => { await preparePacketFor(t as never, { ...o, web }); });

await provesAsync({ ...C, id: 'v68812.s3.nm.one_strip_in_the_order_of_the_work', evidence: ['production-mount', 'production-behavior'], sourceRef: 'NewModelsSpace ModelEntry [data-nm-strip] / [data-primary] → requestPacketRun → confirmPacketPrices → markReady' }, async () => {
  reset(); keys(); chooseFactReader('claude');
  const spent: Array<[number | null, string]> = [];
  const r = await mount(<NewModelsSpace onFactSpend={(usd, p) => spent.push([usd, p])} onIntegrate={() => {}} />);
  try {
    assert.equal(attr(card(r), 'data-nm-strip').length, 1, 'one strip');
    assert.deepEqual(order(r), ['data-tia-packet-ask', 'data-nm-reader', 'data-nm-ready']);
    assert.deepEqual(primaries(r), ['gather'], 'nothing known: gather');
    assert.equal(attr(strip(r), 'data-nm-ready').find(n => n.type === 'button')!.props.disabled, true);
    for (const a of STEPS) assert.equal(attr(card(r), a).length, attr(strip(r), a).length, `${a} is in the strip and nowhere else`);

    /* the look-up runs: no strong button, the ask and the reader are held */
    await act(async () => { setPacketRun({ key: KEY, state: 'running', step: 'Opening its own page', done: 0, total: 18, at: 1 }); });
    assert.deepEqual(primaries(r), []);
    assert.equal(attr(strip(r), 'data-tia-packet-ask')[0]!.props.disabled, true);
    await act(async () => { setPacketRun({ key: KEY, state: 'stopped', step: 'Stopped', done: 0, total: 18, at: 2 }); });

    await click(attr(strip(r), 'data-primary', 'gather')[0]!);
    await until(() => attr(card(r), 'data-tia-packet-read-by').length === 1, 'the reader answered');
    assert.equal(requests.length, 1, 'one paid request');
    assert.equal(spent.length, 1, 'onFactSpend is the request\'s own cost'); assert.equal(spent[0]![1], 'anthropic'); assert.ok(spent[0]![0]! > 0);
    assert.match(textOf(attr(card(r), 'data-tia-packet-read-by')[0]!), /^Read by Claude Sonnet 5\.6 · \$0\.\d+$/);

    assert.deepEqual(order(r), ['data-tia-packet-ask', 'data-nm-reader', 'data-tia-packet-confirm', 'data-nm-check-run', 'data-nm-ready']);
    assert.deepEqual(primaries(r), ['confirm'], 'prices wait for him');
    assert.equal(textOf(attr(strip(r), 'data-tia-packet-confirm')[0]!), 'Confirm prices (3)');
    assert.equal(textOf(attr(strip(r), 'data-tia-packet-ask')[0]!).startsWith('Gather again'), true);
    assert.equal(state(r, 'pricing.input'), 'needs-confirm');
    assert.equal(attr(strip(r), 'data-nm-ready').find(n => n.type === 'button')!.props.disabled, true);

    await click(attr(strip(r), 'data-tia-packet-confirm')[0]!);
    assert.equal(attr(card(r), 'data-tia-packet-confirm').length, 0);
    assert.deepEqual(primaries(r), ['ready'], 'two presses and no typing');
    const ready = attr(strip(r), 'data-nm-ready').find(n => n.type === 'button')!;
    assert.equal(ready.props.disabled, false);
    for (const f of ['tools.functionCalling', 'temperature', 'pricing.tools']) assert.equal(packetFor('anthropic', MODEL)!.facts[f as 'temperature'].status, 'unknown', `${f} is not stated on the pages`);
    await click(ready);
    assert.equal(intakeStage({ provider: 'anthropic', model: MODEL }), 3);
    assert.deepEqual(primaries(r), ['integrate']);
    assert.deepEqual(order(r).slice(-2), ['data-nm-check-run', 'data-nm-integrate']);
    assert.equal(attr(card(r), 'data-nm-ready').length, 0);

    /* a wired-in model: the one thing left is the test message, and nothing is gathered for it */
    assert.deepEqual(primaries(r, 'openai:gpt-6.1-terra'), ['test']);
    assert.equal(attr(card(r, 'openai:gpt-6.1-terra'), 'data-tia-packet-ask').length, 0);
  } finally { chooseFactReader('local'); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s3.nm.each_fact_once_with_its_state', sourceRef: 'NewModelsSpace FactTable ← modelIntake.factTable; [data-nm-optional], [data-nm-edit] → FactEditor → updatePacketFact' }, async () => {
  reset(); keys(); chooseFactReader('claude');
  const r = await mount();
  try {
    await click(attr(strip(r), 'data-primary', 'gather')[0]!);
    await until(() => attr(card(r), 'data-tia-packet-read-by').length === 1, 'read');
    const rows = () => attr(card(r), 'data-fact').map(n => String(n.props['data-fact']));
    assert.equal(attr(card(r), 'data-nm-facts').length, 1);
    const toggle = () => attr(card(r), 'data-nm-optional').find(n => n.type === 'button')!;
    const folded = Number(toggle().props['data-nm-optional']), shown = rows().length;
    assert.equal(toggle().props['aria-expanded'], false); assert.ok(folded > 0);
    await click(toggle());
    assert.equal(rows().length, shown + folded); assert.equal(rows().length, 22);
    assert.equal(new Set(rows()).size, 22, 'no fact twice');
    assert.deepEqual(attr(card(r), 'data-fact-group').map(n => n.props['data-fact-group']), ['price-limits', 'thinking-controls', 'tools-modalities', 'lifecycle']);
    for (const f of ['limits.context', 'limits.maxOutput', 'thinking', 'reasoning.defaultEffort', 'modalities.input', 'modalities.output', 'lifecycle.deprecation']) assert.equal(state(r, f), 'confirmed', f);
    for (const f of ['pricing.input', 'pricing.output', 'pricing.cachedInput']) assert.equal(state(r, f), 'needs-confirm', f);
    for (const f of ['tools.functionCalling', 'tools.structuredOutput', 'tools.hosted', 'temperature', 'pricing.tools', 'reasoning.effortLevels', 'lifecycle.aliases']) assert.equal(state(r, f), 'optional', f);
    assert.match(textOf(fact(r, 'temperature')), /not stated \(omit on wire\)/);
    assert.match(textOf(fact(r, 'modalities.input')), /Text and images(?! →)/);
    assert.equal(host(fact(r, 'limits.context'), n => n.type === 'a')[0]!.props.href, own.url, 'with its page');
    assert.equal(attr(card(r), 'data-tia-fact').length + attr(card(r), 'data-param').length, 0, 'the old second and third lists are gone');

    /* his own entry, in the row */
    const editor = () => attr(card(r), 'data-nm-fact-edit');
    await click(attr(card(r), 'data-nm-edit', 'tools.functionCalling')[0]!);
    assert.equal(editor().length, 1); assert.equal(editor()[0]!.props['data-nm-fact-edit'], 'tools.functionCalling');
    const inputs = () => host(editor()[0]!, n => n.type === 'input');
    await act(async () => { inputs()[0]!.props.onChange({ target: { value: 'yes' } }); });
    await act(async () => { inputs()[1]!.props.onChange({ target: { value: 'the tool use page' } }); });
    await click(host(editor()[0]!, n => n.type === 'button' && textOf(n) === 'Save')[0]!);
    assert.equal(editor().length, 0, 'the form closes');
    const saved = packetFor('anthropic', MODEL)!.facts['tools.functionCalling'];
    assert.deepEqual([saved.by, saved.status, saved.value], ['ty', 'known', 'yes']); assert.match(saved.source!, /^the tool use page, /);
    assert.equal(state(r, 'tools.functionCalling'), 'confirmed'); assert.match(textOf(fact(r, 'tools.functionCalling')), /Ty's own entry.*the tool use page/);
    await click(toggle());
    assert.equal(toggle().props['aria-expanded'], false); assert.ok(rows().includes('tools.functionCalling') && rows().length < 22);
  } finally { chooseFactReader('local'); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s3.nm.a_reader_that_cannot_read_is_listed_with_why', sourceRef: 'NewModelsSpace ReaderSelect ← factReader.factReaderNow' }, async () => {
  reset();
  const options = (r: R) => r.root.findAllByType(Select).find(s => s.props.label === 'Who reads the pages')!.props.options as Array<{ value: string; hint: string; disabled?: boolean }>;
  let r = await mount();
  try {
    assert.equal(chosenFactReader(), 'local');
    assert.deepEqual(options(r).map(o => o.value), ['claude', 'gemini', 'local']);
    for (const o of options(r).slice(0, 2)) { assert.equal(o.disabled, true, o.value); assert.match(o.hint, /key in Accounts/); }
    assert.equal(options(r)[2]!.disabled, undefined);
  } finally { await act(async () => r.unmount()); }
  keys(); setCloudPrefsIsolation({ prefs: { zeroEgress: true } });
  r = await mount();
  try { assert.equal(options(r)[0]!.disabled, true); assert.match(options(r)[0]!.hint, /Zero-egress/i); } finally { setCloudPrefsIsolation(null); await act(async () => r.unmount()); }
  r = await mount();
  try {
    assert.equal(options(r)[0]!.disabled, undefined); assert.match(options(r)[0]!.hint, /your key, about \$\d\.\d\d/);
    /* a chosen reader whose key is gone: the card says so and the ask is off */
    localStorage.removeItem('locai-anthropic-key');
    await act(async () => { chooseFactReader('claude'); }); await settle();
    assert.equal(attr(strip(r), 'data-tia-packet-ask')[0]!.props.disabled, true);
    assert.match(textOf(attr(card(r), 'data-nm-sentence')[0]!), /cannot read now: Connect a Claude key in Accounts/);
    assert.equal(requests.length, 0);
  } finally { chooseFactReader('local'); await act(async () => r.unmount()); }
});

off(); setAnalystBackingForTests(null); setCloudPrefsIsolation(null);
finishEvidenceSuite('v6.8.8.12 s3 A3 · one strip and one table on a New models card · $0');
