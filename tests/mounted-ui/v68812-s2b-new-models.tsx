// v6.8.8.12 session 2B (0.3): the New models page with 79 models. A change of one model's facts, look-up or check draws only that
// model's card (renders are counted per card, commit by commit), and the page itself only when a stage changed; the page opens on
// 12 cards with the rest one press away; a search field filters all of them; an untouched model's parameters are a closed line
// that mounts nothing; the gather button names the brain that would be paid. Real stores, stubbed TIA and network. $0.
// v6.8.8.12 s3 (A1, A3, rule 19): one table of facts, the unfound optional ones folded; the reader is his choice (utils/factReader),
// and the button says what a paid one costs.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, Profiler } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsSpace, CARDS_SHOWN } from '../../src/components/NewModelsSpace';
import { recordRawCatalog, learnAndIntegrate, updatePacketFact, packets, pendingDiscoveries, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { intakeKey, intakeStage, markReady, parameterRows, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { setPacketRunner, setPacketRun, resetPacketRunsForTests, type PacketReader } from '../../src/utils/tai/analyst/runs';
import { checkModel, resetModelChecksForTests } from '../../src/utils/modelDecisionCheck';
import { setGeminiKey } from '../../src/utils/gemini';
import { chooseFactReader } from '../../src/utils/factReader';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  if (!String(url).includes('decisions')) throw new Error('no network');
  const body = JSON.parse(String(init!.body));
  const answers = Object.fromEntries(Object.entries(body.questions as Record<string, any>).map(([id, q]) => q.type === 'noul' ? [id, { type: 'noul', noul: 0.97, confidence: 0.97 }] : [id, { type: 'choice', choice: Object.keys(q.criteria)[0], probabilities: Object.fromEntries(Object.keys(q.criteria).map((k, i) => [k, i ? 0 : 1])), confidence: 1 }]));
  return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 2000, total_output_tokens: 0 } }));
}) as typeof fetch;

type N = TestRenderer.ReactTestInstance; type R = TestRenderer.ReactTestRenderer;
const textOf = (n: N | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 0)); });
const host = (r: R | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const attr = (r: R | N, a: string, v?: string) => host(r, n => n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const click = async (n: N) => { assert.ok(n, 'reachable control'); await act(async () => { n.props.onClick(); }); await settle(); };

const IDS = Array.from({ length: 79 }, (_, i) => `gpt-9-m${String(i).padStart(2, '0')}`);
const reset = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); resetModelChecksForTests(); };
const seed = () => { reset(); recordRawCatalog('openai', IDS); assert.equal(pendingDiscoveries().length, 79); };
const keyOf = (model: string) => `openai:${model}`;
const fact = (model: string, field: string, value: string | number, extra: Record<string, unknown> = {}) =>
  updatePacketFact(learnAndIntegrate({ provider: 'openai', model, firstSeenAt: 1 }).id, field as never, { value, status: 'known', source: 'OpenAI model page', passage: `passage about ${field} of ${model}`, sourceUrl: 'https://developers.openai.com/m', fetchedAt: 1, ...extra } as never);
const ESSENTIALS: Array<[string, string | number]> = [['pricing.input', 1], ['pricing.output', 5], ['limits.context', 500_000], ['limits.maxOutput', 64_000], ['reasoning.effortLevels', 'low, high'], ['tools.functionCalling', 'yes']];

/** The list's own cards (not the Recently added ones), in the order the page shows them. */
const listCards = (r: R) => { const recent = attr(r, 'data-nm-recent')[0]; const inRecent = new Set(recent ? host(recent, n => n.type === 'article') : []); return host(r, n => n.type === 'article' && n.props['data-discovery'] !== undefined && !inRecent.has(n)); };
const keys = (r: R) => listCards(r).map(n => String(n.props['data-discovery']));
const card = (r: R, key: string) => listCards(r).find(n => n.props['data-discovery'] === key)!;
const showAll = (r: R) => attr(r, 'data-nm-show-all')[0];

/** Mounts the page and counts, after every commit, which cards were drawn again: a host element keeps the very same props object
 *  while its component is not. */
async function mountCounting(el = <NewModelsSpace />) {
  const marks = new Map<string, object>(), renders = new Map<string, number>(), page = { renders: 0, mark: null as object | null };
  let r: R | undefined;
  const look = () => {
    if (!r) return;
    for (const c of host(r, n => n.type === 'article' && n.props['data-discovery'] !== undefined)) {
      const key = String(c.props['data-discovery']), now = host(c, n => n.type === 'h4')[0]!.props;
      if (marks.has(key) && marks.get(key) !== now) renders.set(key, (renders.get(key) ?? 0) + 1);
      marks.set(key, now);
    }
    const shown = attr(r, 'data-nm-shown')[0]?.props ?? null;
    if (page.mark && shown !== page.mark) page.renders++;
    page.mark = shown;
  };
  await act(async () => { r = TestRenderer.create(<Profiler id="nm" onRender={look}>{el}</Profiler>); });
  await settle();
  const zero = () => { look(); renders.clear(); page.renders = 0; };
  const drawn = () => Object.fromEntries(renders);
  return { r: r!, zero, drawn, page, look };
}
const C = { claim: 'models.new_models_space' as const, evidence: 'production-mount' as const };

await provesAsync({ ...C, id: 'v68812.s2b.nm.opens_on_twelve_with_those_on_their_way_among_them', sourceRef: 'NewModelsSpace CardList (CARDS_SHOWN, [data-nm-show-all])' }, async () => {
  seed();
  const probe = await mountCounting(); await click(showAll(probe.r));
  const full = keys(probe.r); await act(async () => probe.r.unmount());
  assert.equal(full.length, 79);
  /* two models far down the list: one with its facts gathered, one being looked up right now */
  const gathered = full[70]!, looking = full[75]!;
  for (const [f, v] of ESSENTIALS) fact(gathered.slice('openai:'.length), f, v);
  assert.equal(intakeStage({ provider: 'openai', model: gathered.slice(7) }), 2);
  setPacketRun({ key: looking, state: 'running', step: 'Starting', done: 0, total: 0, at: 1 });
  const { r } = await mountCounting();
  try {
    assert.equal(CARDS_SHOWN, 12);
    const first = keys(r);
    assert.equal(first.length, 12);
    const want = new Set([gathered, looking, ...full.filter(k => k !== gathered && k !== looking).slice(0, 10)]);
    assert.deepEqual(first, full.filter(k => want.has(k)), 'the newest, with those on their way always among them, in the list\'s own order');
    assert.equal(textOf(showAll(r)!), 'Show all (79)'); assert.equal(showAll(r)!.props['aria-expanded'], false);
    await click(showAll(r)!);
    assert.deepEqual(keys(r), full); assert.equal(showAll(r)!.props['aria-expanded'], true); assert.equal(textOf(showAll(r)!), 'Show the newest 12');
    await click(showAll(r)!); assert.equal(keys(r).length, 12);
  } finally { await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2b.nm.search_provider_and_kind_filter_all_models', sourceRef: 'NewModelsSpace [data-nm-find] / Select / Segmented over every model' }, async () => {
  seed(); recordRawCatalog('gemini', ['zebra-9']);
  const { r } = await mountCounting();
  try {
    const find = async (v: string) => { await act(async () => { attr(r, 'data-nm-find')[0]!.props.onChange({ target: { value: v } }); }); await settle(); };
    const shown = () => textOf(attr(r, 'data-nm-shown')[0]!);
    const all = keys(r); assert.equal(all.length, 12);
    const far = IDS.find(id => !all.includes(keyOf(id)))!;
    await find(`  ${far.toUpperCase()} `);
    assert.deepEqual(keys(r), [keyOf(far)], 'a model that was not among the twelve is found'); assert.equal(showAll(r), undefined);
    assert.match(shown(), /^1 of 80 ·/);
    await find('gemini'); assert.deepEqual(keys(r), ['gemini:zebra-9'], 'the provider\'s name finds its models');
    await find('no-such-model'); assert.equal(keys(r).length, 0); assert.match(textOf(attr(r, 'data-nm-empty')[0]!), /Nothing matches/);
    await find(''); assert.equal(keys(r).length, 12); assert.equal(textOf(showAll(r)!), 'Show all (80)');
  } finally { await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2b.nm.one_models_change_draws_one_card_of_seventy_nine', sourceRef: 'NewModelsSpace ModelEntry ← subscribeIntakeOf / subscribePacketRun / modelCheckRevision; readPage' }, async () => {
  seed();
  const m = 'gpt-9-m40', k = keyOf(m), other = keyOf('gpt-9-m41');
  learnAndIntegrate({ provider: 'openai', model: m, firstSeenAt: 1 });
  const { r, zero, drawn, page } = await mountCounting();
  try {
    await click(showAll(r)!);
    assert.equal(listCards(r).length, 79);
    const marks = () => new Map(listCards(r).map(c => [String(c.props['data-discovery']), host(c, n => n.type === 'h4')[0]!.props]));
    const before = marks();
    const onlyK = (what: string) => {
      const got = drawn();
      assert.ok((got[k] ?? 0) >= 1, `${what}: its card was drawn (${JSON.stringify(got)})`);
      assert.deepEqual(Object.keys(got), [k], `${what}: no other card was drawn`);
      assert.equal(page.renders, 0, `${what}: nor the page`);
      assert.equal(marks().get(other), before.get(other), `${what}: the neighbour is untouched`);
    };
    /* TIA's progress: three ticks, three draws of one card */
    zero();
    for (const done of [1, 2, 3]) await act(async () => { setPacketRun({ key: k, state: 'running', step: 'Looking up limits and inputs', done, total: 14, at: done }); });
    onlyK('a progress tick'); assert.equal(drawn()[k], 3, 'one draw per tick');
    assert.match(textOf(attr(card(r, k), 'data-tia-packet-progress')[0]!), /3 of 14/);
    zero();
    await act(async () => { setPacketRun({ key: k, state: 'done', step: 'Done', done: 14, total: 14, at: 9 }); });
    onlyK('the end of the run');
    /* a fact written that changes no stage */
    zero();
    await act(async () => { fact(m, 'limits.context', 123_456); });
    onlyK('a fact write'); assert.ok(drawn()[k]! <= 2);
    assert.match(textOf(attr(card(r, k), 'data-nm-facts')[0]!), /123,?456/);
    /* the facts that change its stage draw the page too, and still no other card */
    zero();
    for (const [f, v] of ESSENTIALS) await act(async () => { fact(m, f, v); });
    await settle();
    assert.equal(card(r, k).props['data-stage'], 2);
    assert.deepEqual(Object.keys(drawn()), [k], 'a stage change draws no other card');
    assert.ok(page.renders >= 1, 'the page was drawn for the new stage');
    /* his Mark ready: the flag of one model */
    for (const row of parameterRows({ provider: 'openai', model: m })) if (row.state !== 'known') await act(async () => { fact(m, row.field, row.field.startsWith('pricing') ? 1 : /tools\.(?:function|structured)/.test(row.field) ? 'yes' : /limits/.test(row.field) ? 1000 : /modalities/.test(row.field) ? 'text' : /reasoning/.test(row.field) ? 'high' : /deprecation/.test(row.field) ? 'none announced' : 'none'); });
    zero();
    await act(async () => { markReady({ provider: 'openai', model: m }); });
    await settle();
    assert.equal(card(r, k).props['data-stage'], 3); assert.deepEqual(Object.keys(drawn()), [k], 'Mark ready draws no other card');
    /* a fact about a model LocAI is not showing differently at all */
    zero();
    await act(async () => { setPacketRun({ key: 'openai:not-on-this-page', state: 'running', step: 'x', done: 0, total: 0, at: 1 }); });
    assert.deepEqual(drawn(), {}); assert.equal(page.renders, 0);
  } finally { await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2b.nm.a_decision_check_draws_its_own_card_alone', sourceRef: 'NewModelsSpace ModelCheck ← modelDecisionCheck.modelCheckRevision(key)' }, async () => {
  seed(); setGeminiKey('AIzaFixtureKey');
  const m = 'gpt-9-m05', k = keyOf(m);
  for (const model of [m, 'gpt-9-m06']) for (const [f, v] of ESSENTIALS) fact(model, f, v, { by: 'tia' });
  const { r, zero, drawn, page } = await mountCounting();
  try {
    assert.ok(attr(card(r, k), 'data-nm-check-run')[0]);
    const neighbour = () => attr(card(r, keyOf('gpt-9-m06')), 'data-nm-check')[0]!.props;
    const before = neighbour();
    zero();
    await act(async () => { await checkModel({ provider: 'openai', model: m }, { onSpend: () => {} }); });
    await settle();
    assert.ok(attr(card(r, k), 'data-decision-check-rows').length + attr(card(r, k), 'data-nm-check').length >= 1);
    assert.equal(textOf(attr(card(r, k), 'data-nm-check-run')[0]!), 'Check again', 'the check ran');
    /* v6.8.8.12 s3 (A3, rule 19): the check's button and rows are the card's own now, so its card may be drawn, and no other. */
    assert.deepEqual(Object.keys(drawn()).filter(x => x !== k), [], 'no other card is drawn'); assert.equal(page.renders, 0);
    assert.equal(neighbour(), before, 'the other card\'s check block was not drawn');
  } finally { setGeminiKey(''); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2b.nm.parameters_are_a_closed_line_until_there_is_something_to_read', sourceRef: 'NewModelsSpace FactTable [data-nm-optional]: unfound optional facts are one line' }, async () => {
  seed(); recordRawCatalog('openai', ['gpt-9-touched']);
  fact('gpt-9-touched', 'limits.context', 100_000, { by: 'tia' });
  const { r } = await mountCounting();
  try {
    await click(showAll(r)!);
    const k = keyOf('gpt-9-m00');
    const button = (key: string) => attr(card(r, key), 'data-nm-optional').find(n => n.type === 'button')!;
    const rows = (key: string) => attr(card(r, key), 'data-fact').map(n => String(n.props['data-fact']));
    const n = Number(button(k).props['data-nm-optional']);
    assert.ok(n > 10, `most of an untouched model's facts are folded: ${n}`);
    assert.equal(button(k).props['aria-expanded'], false); assert.match(textOf(button(k)), new RegExp(`^${n} optional facts not found yet`));
    const shut = rows(k);
    assert.deepEqual([...shut].sort(), ['limits.context', 'limits.maxOutput', 'pricing.input', 'pricing.output', 'thinking'], 'only what Mark ready waits for is mounted');
    await click(button(k));
    assert.equal(button(k).props['aria-expanded'], true); assert.equal(rows(k).length, shut.length + n, 'every fact the line counted');
    await click(button(k)); assert.equal(rows(k).length, shut.length);
    await click(button(k));
    await act(async () => { fact('gpt-9-m00', 'limits.context', 200_000); });
    assert.equal(button(k).props['aria-expanded'], true, 'what he opened stays open');
    assert.equal(button(keyOf('gpt-9-touched')).props['aria-expanded'], false, 'another card\'s fold is its own');
  } finally { await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2b.nm.the_button_names_a_brain_his_key_pays_for', sourceRef: 'NewModelsSpace ← factReader.factReaderNow (his choice) and analyst/runs.packetReaderKey (her free brain)' }, async () => {
  seed(); localStorage.removeItem('locai-anthropic-key'); chooseFactReader('local');
  let reader: PacketReader | null = null; const listeners = new Set<() => void>();
  const off = setPacketRunner(async () => {}, { now: () => reader, subscribe: f => { listeners.add(f); return () => { listeners.delete(f); }; } });
  const { r } = await mountCounting();
  const k = keys(r)[0]!;
  const button = () => attr(card(r, k), 'data-primary', 'gather')[0]!;
  const tell = async (next: PacketReader | null) => { reader = next; await act(async () => { for (const f of [...listeners]) f(); }); };
  try {
    assert.equal(textOf(button()), 'Gather facts'); assert.match(button().props.title, /^Free:/);
    await tell({ label: 'Gemma 4 31B' });
    assert.equal(textOf(button()), 'Gather facts'); assert.match(button().props.title, /Gemma 4 31B reads them/); assert.doesNotMatch(button().props.title, /your key/);
    localStorage.setItem('locai-anthropic-key', 'made-up');
    await act(async () => { chooseFactReader('claude'); }); await settle();
    assert.match(textOf(button()), /^Gather facts \(about \$\d\.\d\d\)$/, 'a paid reader says what it costs on the button'); assert.match(button().props.title, /on your key/);
    await act(async () => { setPacketRun({ key: k, state: 'running', step: 'Reading 2 pages whole', done: 0, total: 14, at: 1, reader: 'Claude Sonnet 5.5' }); });
    assert.match(textOf(attr(card(r, k), 'data-tia-packet-progress')[0]!), /Claude Sonnet 5\.5: Reading 2 pages whole \(0 of 14 facts\)/);
  } finally { off(); chooseFactReader('local'); localStorage.removeItem('locai-anthropic-key'); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, evidence: 'production-behavior', id: 'v68812.s2b.nm.packets_are_parsed_once_per_stored_text', sourceRef: 'modelDiscovery.loadPackets cache' }, async () => {
  seed(); fact('gpt-9-m00', 'limits.context', 100_000);
  const one = packets(); assert.equal(packets(), one, 'the same text, the same parse');
  fact('gpt-9-m00', 'limits.context', 200_000);
  assert.notEqual(packets(), one); assert.equal(packets()[0]!.facts['limits.context'].value, 200_000);
  localStorage.removeItem('locai:model-qualification-packets:v1'); assert.deepEqual(packets(), []);
  assert.ok(intakeKey({ provider: 'openai', model: 'gpt-9-m00' }) === 'openai:gpt-9-m00');
});

finishEvidenceSuite('v6.8.8.12 s2B — New models draws one card per change');
