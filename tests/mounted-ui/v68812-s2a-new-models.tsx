// v6.8.8.12 session 2A (B3): the New models page's cards. Protects one primary button per card and what it does (step 1 asks TIA
// for free and hands nothing to a research surface), that the research drafts open only from "More ways to do this", that picking
// a card redraws that card alone and reads no facts again, that the bar for picked models comes after every card, and that a card
// shows its Decision check's rows and cost. Real registries, stubbed TIA and network. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { NewModelsSpace } from '../../src/components/NewModelsSpace';
import { recordRawCatalog, learnAndIntegrate, updatePacketFact, __resetDiscoveriesForTests, PACKET_FIELD_KIND, type PacketField, type PacketSurface, type QualificationPacket } from '../../src/utils/modelDiscovery';
import { intakeStage, markReady, parameterRows, __resetIntakeForTests } from '../../src/utils/modelIntake';
import { setPacketRunner, resetPacketRunsForTests } from '../../src/utils/tai/analyst/runs';
import { resetModelChecksForTests } from '../../src/utils/modelDecisionCheck';
import { setGeminiKey } from '../../src/utils/gemini';
import { switchByLabel } from '../support/uiBlocks';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const sent: Array<{ url: string; body: any }> = [];
globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
  if (!String(url).includes('decisions')) throw new Error('no network');
  const body = JSON.parse(String(init!.body)); sent.push({ url: String(url), body });
  const answers = Object.fromEntries(Object.entries(body.questions as Record<string, any>).map(([id, q]) => {
    if (q.type === 'noul') { const p = id === 'limits_context' ? 0.05 : ['contradiction', 'fast', 'audio'].includes(id) ? 0.03 : 0.97; return [id, { type: 'noul', noul: p, confidence: Math.max(p, 1 - p) }]; }
    const keys = Object.keys(q.criteria);
    return [id, { type: 'choice', choice: 'adaptive', probabilities: Object.fromEntries(keys.map(k => [k, k === 'adaptive' ? 1 : 0])), confidence: 1 }];
  }));
  return new Response(JSON.stringify({ answers, usage: { total_input_tokens: 2000, total_output_tokens: 0 } }));
}) as typeof fetch;

type N = TestRenderer.ReactTestInstance; type R = TestRenderer.ReactTestRenderer;
const textOf = (n: N | string): string => (typeof n === 'string' ? n : n.children.map(textOf).join(''));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
/** Waits for what the page shows, however busy the machine is; a bound, so a page that never shows it fails by name. */
const until = async (ok: () => boolean, label: string) => { for (let i = 0; i < 300 && !ok(); i++) await settle(); assert.ok(ok(), label); };
const host = (r: R | N, pred: (n: N) => boolean) => ('root' in r ? r.root : r).findAll(n => typeof n.type === 'string' && pred(n));
const attr = (r: R | N, a: string, v?: string) => host(r, n => n.props[a] !== undefined && (v === undefined || n.props[a] === v));
const card = (r: R, key: string) => host(r, n => n.type === 'article' && n.props['data-discovery'] === key)[0]!;
const click = async (n: N) => { assert.ok(n, 'reachable control'); await act(async () => { n.props.onClick(); }); await settle(); };
const mount = async (el: JSX.Element) => { let r!: R; await act(async () => { r = TestRenderer.create(el); }); await settle(); return r; };
const reset = () => { __resetDiscoveriesForTests(); __resetIntakeForTests(); resetPacketRunsForTests(); resetModelChecksForTests(); };
const PRIMARY = (n: N) => n.type === 'button' && /ui-button--primary/.test(String(n.props.className));

const fill = (model: string, ready: boolean) => {
  const m = { provider: 'openai' as const, model };
  const p = learnAndIntegrate({ ...m, firstSeenAt: 1 });
  for (const [f, v] of [['pricing.input', 1], ['pricing.output', 5], ['limits.context', 500_000], ['limits.maxOutput', 64_000], ['reasoning.effortLevels', 'low, high'], ['tools.functionCalling', 'yes']] as const)
    updatePacketFact(p.id, f, { value: v, status: 'known', by: 'tia', source: 'OpenAI model page', passage: `passage about ${f} of ${model}`, sourceUrl: 'https://developers.openai.com/m', fetchedAt: 1 });
  if (!ready) return p;
  const value = (f: PacketField) => ({ 'yes-no': 'yes', count: 1000, price: 1, names: 'none', text: 'x' } as const)[PACKET_FIELD_KIND[f]];
  for (const row of parameterRows(m)) if (row.state !== 'known') updatePacketFact(p.id, row.field, { value: value(row.field as PacketField), status: 'known', source: 'fixture' });
  markReady(m);
  return p;
};
const seed = () => {
  reset();
  recordRawCatalog('openai', ['gpt-9-spotted', 'gpt-9-gathered', 'gpt-9-ready']);
  fill('gpt-9-gathered', false); fill('gpt-9-ready', true);
  assert.deepEqual(['gpt-9-spotted', 'gpt-9-gathered', 'gpt-9-ready'].map(model => intakeStage({ provider: 'openai', model })), [1, 2, 3], 'one card at each of the first three steps');
};
const C = { claim: 'models.new_models_space' as const, evidence: 'production-mount' as const };

await provesAsync({ ...C, id: 'v68812.s2a.nm.one_primary_and_what_it_does', sourceRef: 'NewModelsSpace ModelEntry primary [data-primary] / [data-tia-packet-ask] / [data-route]' }, async () => {
  seed();
  const asked: string[] = [], routed: string[] = [], jobs: unknown[] = [];
  const off = setPacketRunner(async (t, o) => { assert.equal(o.reader, 'local', 'the free reader until he chooses another'); asked.push(t.model); });
  const r = await mount(<NewModelsSpace onRoute={(s: PacketSurface, p: QualificationPacket) => routed.push(`${s}:${p.model}`)} onIntegrate={j => { jobs.push(j); }} />);
  try {
    for (const c of host(r, n => n.type === 'article' && n.props['data-discovery'] !== undefined)) {
      const primaries = host(c, PRIMARY), want = c.props['data-stage'] <= 4 ? 1 : 0;
      assert.equal(primaries.filter(p => p.props['data-primary'] !== undefined).length, want, `${c.props['data-discovery']}: one primary step button`);
    }
    const spotted = card(r, 'openai:gpt-9-spotted');
    assert.equal(host(spotted, PRIMARY).length, 1, 'no second blue button on a new card');
    const gather = attr(spotted, 'data-primary', 'gather')[0]!;
    assert.equal(textOf(gather), 'Gather facts');
    assert.equal(attr(spotted, 'data-tia-packet-ask').length, 1, 'the same ask is not offered twice on step 1');
    await click(gather);
    assert.deepEqual(asked, ['gpt-9-spotted']); assert.deepEqual(routed, [], 'nothing is handed to a research surface');
    for (const model of ['gpt-9-gathered', 'gpt-9-ready']) {
      const again = attr(card(r, `openai:${model}`), 'data-tia-packet-ask');
      assert.equal(again.length, 1, `${model}: TIA can be asked again`);
      assert.doesNotMatch(String(again[0]!.props.className), /ui-button--primary/);
      await click(again[0]!);
    }
    assert.deepEqual(asked, ['gpt-9-spotted', 'gpt-9-gathered', 'gpt-9-ready']);
    await click(attr(card(r, 'openai:gpt-9-ready'), 'data-primary', 'integrate')[0]!);
    assert.equal(jobs.length, 1); assert.deepEqual(routed, []);
    /* The research drafts: under "More ways to do this" and nowhere else (v6.8.8.12 s3: mounted when it is opened). */
    const more = () => attr(card(r, 'openai:gpt-9-spotted'), 'data-nm-more')[0]!;
    assert.equal(attr(card(r, 'openai:gpt-9-spotted'), 'data-route').length, 0, 'closed: no route button anywhere on the card');
    await click(host(more(), n => n.type === 'button' && n.props['aria-expanded'] === false)[0]!);
    assert.equal(attr(card(r, 'openai:gpt-9-spotted'), 'data-route').length, attr(more(), 'data-route').length, 'every route button is inside it');
    for (const surface of ['interact', 'projects', 'roundtable']) await click(attr(more(), 'data-route', surface)[0]!);
    assert.deepEqual(routed, ['interact:gpt-9-spotted', 'projects:gpt-9-spotted', 'roundtable:gpt-9-spotted']);
    assert.equal(asked.length, 3, 'a draft asks TIA nothing');
  } finally { off(); await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2a.nm.picking_redraws_one_card_and_reads_no_facts_again', sourceRef: 'NewModelsSpace memo(ModelEntry) + useMemo([model, version]) + [data-nm-select] aria-pressed' }, async () => {
  seed();
  const r = await mount(<NewModelsSpace />);
  try {
    const keys = host(r, n => n.type === 'article' && n.props['data-discovery'] !== undefined).map(n => String(n.props['data-discovery']));
    assert.ok(keys.length >= 5, 'several cards');
    /* A host element keeps the very same props object while its component is not drawn again. */
    const marks = () => new Map(keys.map(k => [k, host(card(r, k), n => n.type === 'h4')[0]!.props]));
    const facts = (k: string) => textOf(attr(card(r, k), 'data-nm-facts')[0]!);
    const pick = (k: string) => attr(card(r, k), 'data-nm-select')[0]!;
    const k = 'openai:gpt-9-gathered';
    assert.equal(textOf(pick(k)), 'Select for batch'); assert.equal(pick(k).props['aria-pressed'], false); assert.equal(pick(k).type, 'button');
    const before = marks(), factsBefore = facts(k);
    /* The stored facts change behind the page's back (no change is announced): a card that read its facts again would show it. */
    const PACKETS = 'locai:model-qualification-packets:v1';
    localStorage.setItem(PACKETS, localStorage.getItem(PACKETS)!.replace(/500000/g, '777000'));
    await click(pick(k));
    assert.equal(pick(k).props['aria-pressed'], true); assert.equal(textOf(pick(k)), 'Selected ✓');
    const after = marks();
    assert.deepEqual(keys.filter(x => after.get(x) !== before.get(x)), [k], 'only the picked card was drawn again');
    assert.equal(facts(k), factsBefore, 'and it did not read its facts again');
    await click(pick(k));
    assert.equal(pick(k).props['aria-pressed'], false); assert.equal(attr(r, 'data-nm-selectbar').length, 0);
    assert.deepEqual(keys.filter(x => marks().get(x) !== after.get(x)), [k]);
    /* The bar is the last thing on the page, after every card. */
    await click(pick(k)); await click(pick('openai:gpt-9-spotted'));
    const all = r.root.findAll(n => typeof n.type === 'string');
    const bar = all.findIndex(n => n.props['data-nm-selectbar'] !== undefined);
    assert.ok(bar > 0); assert.match(textOf(all[bar]!), /2 picked/);
    assert.ok(all.every((n, i) => i < bar || !['article'].includes(n.type as string)), 'no card after it');
    const space = attr(r, 'data-new-models-space')[0]!;
    const last = space.children.filter((c): c is N => typeof c !== 'string').at(-1)!;
    assert.equal(host(last, n => n.props['data-nm-selectbar'] !== undefined).length + (last.props['data-nm-selectbar'] !== undefined ? 1 : 0) > 0, true, 'last on the page');
    assert.throws(() => switchByLabel(r.root, 'Pick this model'), 'no switch any more');
  } finally { await act(async () => r.unmount()); }
});

await provesAsync({ ...C, id: 'v68812.s2a.nm.decision_check_rows_and_cost_on_the_card', sourceRef: 'NewModelsSpace ModelCheck [data-nm-check-run] → checkModel → DecisionCheckRows' }, async () => {
  seed(); sent.length = 0;
  const spent: Array<[number, string]> = [];
  setGeminiKey('');
  let r = await mount(<NewModelsSpace />);
  const run = () => attr(card(r, 'openai:gpt-9-gathered'), 'data-nm-check-run')[0]!;
  assert.equal(textOf(run()), 'Decision check'); assert.equal(run().props.disabled, true, 'no key: it cannot run');
  assert.match(String(run().props.title), /Connect a Gemini key/, 'and the button says why');
  await act(async () => r.unmount());
  setGeminiKey('gm-fixture');
  r = await mount(<NewModelsSpace onCheckSpend={(usd, p) => spent.push([usd, p])} />);
  try {
    assert.equal(run().props.disabled, false);
    assert.equal(sent.length, 0, 'nothing is sent until he presses');
    await click(run()); await until(() => textOf(run()) === 'Check again', 'the check answered and its rows are drawn');
    assert.equal(sent.length, 1); assert.equal(sent[0]!.url, '/gemini/v1beta/decisions');
    assert.match(sent[0]!.body.input, /passage about limits\.context of gpt-9-gathered/);
    const check = card(r, 'openai:gpt-9-gathered');   // v6.8.8.12 s3 (A3): the button is in the strip, the rows stand below it
    const rows = host(check, n => n.props['data-check-row'] !== undefined);
    const flagged = rows.find(n => n.props['data-check-row'] === 'limits_context')!;
    assert.equal(flagged.props['data-check-state'], 'warn');
    assert.match(textOf(flagged), /Context window.*does not clearly say.*95% sure/);
    assert.match(textOf(check), /1 of \d+ to look at/);
    assert.match(textOf(check), /Gemini Decision 2 · \$0\.0002/, 'who judged and what it cost');
    assert.equal(textOf(run()), 'Check again');
    assert.deepEqual(spent, [[0.0002, 'gemini']]);
    assert.equal(attr(card(r, 'openai:gpt-9-ready'), 'data-check-row').length, 0, 'only on the card asked about');
  } finally { await act(async () => r.unmount()); }
});

finishEvidenceSuite('v6.8.8.12 s2A B3 · New models cards · $0');
