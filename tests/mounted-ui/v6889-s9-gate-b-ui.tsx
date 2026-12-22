// v6.8.8.9 session 9, Gate B (B1, B2, B3) mounted: every brain shown the way three were. The real Check-up page (TaiModelsLens with
// its views: Scoreboard, System & Spend, and the Lab's Routing and Turns since v6.8.8.11 s5), the real use pane (PrivateCloudUse) and the shared rows Today and Activity mount
// (insights/BrainRows.tsx), over stand-in records for five brains: Apple on this Mac, the private cloud, Qwen, Gemma and a paid model
// (Gemini 4 Hydrogen). Made-up turns and numbers, no model, no network, no clock of today. $0.
// Proves: B1 each screen lists the five from the one list (brains/brainList.ts), and picking one (a chip) filters every screen to it;
// a brain with nothing in the period is its name with no numbers, never an empty chart; B2 the use pane is named for every brain and its
// bars are coloured by who answered, each brain in its own tint; B3 a Gemma row never reads Qwen (her record's route names no model:
// the record's own `localModel` names her), on the Turns area, the Scoreboard card, the replay's sentence rows and the Feels fast card.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiModelsLens } from '../../src/components/insights/TaiModelsLens';
import { PrivateCloudUse } from '../../src/components/PrivateCloudUse';
import { BrainRows, brainsOfRecords } from '../../src/components/insights/BrainRows';
import { whoOf } from '../../src/components/insights/ConversationReplay';
import { whoLabel } from '../../src/components/insights/turnsView';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setPccAccountTransportForTests, resetPccAccountForTests, USE_KINDS, type PccUse } from '../../src/utils/tai/brains/pccAccount';
import { resetPaidBrainForTests } from '../../src/utils/tai/brains/paidBrain';
import type { LabArea, TaiTab } from '../../src/utils/tai/insights/labNav';
import type { TaiTurnRecord } from '../../src/utils/tai/telemetry/types';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(80); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(160); });
  return { host, render: async (n: React.ReactNode) => { await act(async () => { root.render(n); await settle(160); }); }, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

const NOW = Date.UTC(2026, 10, 12, 15), DAY = 86_400_000;
const rec = (id: string, at: number, answeredBy: string, route: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ turnId: id, sessionId: 's1', mode: 'qwen-apple', at, answeredBy, route: { answeredBy, tier: 'rules', ...route }, text: { prompt: `Made-up ask ${id}`, response: 'Made-up answer.' }, stages: {}, ...extra }) as unknown as TaiTurnRecord;
const RECORDS = [
  rec('t-apple', NOW - 5000, 'apple', {}),
  rec('t-pcc', NOW - 4000, 'qwen', { deepBrain: 'pcc' }),
  rec('t-qwen', NOW - 3000, 'qwen', { deepBrain: 'qwen', localModel: 'qwen3.5-4b' }, { localModel: 'qwen3.5-4b' }),
  rec('t-gemma', NOW - 2000, 'qwen', { deepBrain: 'qwen' }, { localModel: 'gemma4-e4b' }),   // B3: her route names no model; her record does
  rec('t-paid', NOW - 1000, 'qwen', { deepBrain: 'paid', paidModel: 'gemini-4-hydrogen' }),
];
const FIVE = ['apple', 'pcc', 'local:qwen3.5-4b', 'local:gemma4-e4b', 'paid:gemini-4-hydrogen'];
const agg = (turns: number) => ({ turns, lastUsed: turns ? NOW : null, firstWordsMs: turns ? [{ at: NOW - 1000, value: 900 }] : [], wordsPerSecond: [], wholeTurnMs: [] });
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 5, retentionDays: 30,
  models: { apple: agg(1), qwen: agg(2) }, localModels: { 'qwen3.5-4b': agg(1), 'gemma4-e4b': agg(1) },
  routing: { apple: 1, appleAssisted: 0, qwen: 4, web: 0, cloud: 0, none: 0, deepPcc: 1 }, byIntent: {}, lastCheckup: null,
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }], skills: [] } as unknown as InsightsSummary);
function serve() {
  setInsightsTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher', ''), res = (code: number, b: unknown) => ({ ok: code < 400, status: code, json: async () => b }) as Response;
    if (path.startsWith('/tai/insights/summary')) return res(200, summary());
    if (path === '/tai/evals/status') return res(200, { engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return res(200, { subjects: {}, estimates: { quick: 60_000, full: 120_000 }, skills: [], localModels: [{ key: 'qwen3.5-4b', label: 'Qwen 3.5 4B' }, { key: 'gemma4-e4b', label: 'Gemma 4 E4B' }] });
    return res(404, {});
  }) as typeof fetch);
  setTelemetryTransportForTests((async (url: string) => new Response(JSON.stringify(String(url).includes('/turns') ? { turns: RECORDS } : {}), { status: String(url).includes('/turns') ? 200 : 404 })) as unknown as typeof fetch);
  setPccAccountTransportForTests((async () => new Response('{}', { status: 404 })) as unknown as typeof fetch);
}
const clean = () => { setInsightsTransportForTests(null); setTelemetryTransportForTests(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); resetPaidBrainForTests(); };
const readTurns = async () => ({ turns: RECORDS as never[] });
const Lens = ({ tab, area }: { tab: TaiTab; area?: LabArea }) => <TaiModelsLens active tab={tab} area={area} onTab={() => undefined} readTurns={readTurns} />;
const chips = (h: ParentNode) => qa(h, '[data-brain-chips] [role="radio"]').map(c => c.textContent ?? '');
const pick = async (h: ParentNode, name: RegExp) => click(qa(h, '[data-brain-chips] [role="radio"]').find(c => name.test(c.textContent ?? '')) ?? null);

await provesAsync({ ...C, id: 'v6889.s9.b1.each_checkup_screen_lists_the_five_brains_and_picking_one_filters_it', sourceRef: 'TaiModelsLens.tsx BrainChips; InsightsScoreboard, InsightsHealth, InsightsRouting, InsightsTurns (brain pick); BrainRows.tsx' }, async () => {
  serve();
  const m = await mount(<Lens tab="scoreboard" />);
  try {
    assert.deepEqual(chips(m.host).map(c => c.replace(/\d+$/, '')), ['All', 'Apple on this Mac', 'Private cloud', 'Qwen', 'Gemma', 'Gemini 4 Hydrogen'], 'one row of chips: All and the five, from the one list');
    assert.deepEqual(qa(m.host, '[data-ins-brain-card]').map(c => c.getAttribute('data-ins-brain-card')), FIVE, 'Scoreboard: one card per brain');
    await m.render(<Lens tab="lab" area="routing" />);
    assert.deepEqual(qa(m.host, '[data-ins-routing-brains] [data-brain-row]').map(r => r.getAttribute('data-brain-row')), FIVE, 'Routing: one row per brain');
    await m.render(<Lens tab="lab" area="turns" />);
    assert.deepEqual(qa(m.host, '[data-turn]').map(r => r.getAttribute('data-turn')).sort(), RECORDS.map(r => r.turnId).sort(), 'Turns: every brain\'s turn');
    await m.render(<Lens tab="health" />);
    assert.deepEqual(qa(m.host, '[data-ins-health-model]').map(x => x.getAttribute('data-ins-health-local') ?? x.getAttribute('data-ins-health-model')), ['apple', 'qwen3.5-4b', 'gemma4-e4b'], 'Health: Apple and each local model with their speed');
    // v6.8.8.11 s5 (Gate C4, rule 19): the brains with no speed record stand with every other in the families table, always six rows.
    assert.deepEqual(qa(m.host, '[data-ins-family]').map(r => [r.getAttribute('data-ins-family'), r.getAttribute('data-family-numbers')]),
      [['apple', 'yes'], ['local:qwen3.5-4b', 'yes'], ['local:gemma4-e4b', 'yes'], ['apple-cloud', 'yes'], ['paid', 'yes'], ['realtime', 'no']]);
    // picking Gemma filters every screen to her
    await pick(m.host, /^Gemma/);
    assert.deepEqual(qa(m.host, '[data-ins-health-model]').map(x => x.getAttribute('data-ins-health-local')), ['gemma4-e4b'], 'Health: Gemma alone');
    assert.equal(qa(m.host, '[data-ins-family]').length, 6, 'the families table does not filter: six rows side by side');
    await m.render(<Lens tab="lab" area="turns" />); assert.deepEqual(qa(m.host, '[data-turn]').map(r => r.getAttribute('data-turn')), ['t-gemma'], 'Turns: her turn alone');
    await m.render(<Lens tab="lab" area="routing" />); assert.deepEqual(qa(m.host, '[data-ins-routing-brains] [data-brain-row]').map(r => r.getAttribute('data-brain-row')), ['local:gemma4-e4b']);
    await m.render(<Lens tab="scoreboard" />); assert.deepEqual(qa(m.host, '[data-ins-brain-card]').map(c => c.getAttribute('data-ins-brain-card')), ['local:gemma4-e4b'], 'Scoreboard: her card alone');
    await pick(m.host, /^All/); assert.equal(qa(m.host, '[data-ins-brain-card]').length, 5, 'All: the five again');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s9.b1.a_brain_with_nothing_in_the_period_is_its_name_with_no_numbers_and_the_shared_rows_list_five', sourceRef: 'BrainRows.tsx (Today and Activity mount it); brainList.ts hasNumbers' }, async () => {
  const five = brainsOfRecords(RECORDS as never[], { since: NOW - 7 * DAY, installed: ['qwen3.5-4b', 'gemma4-e4b'], paidChosen: null });
  assert.deepEqual(five.map(b => b.id), FIVE);
  let m = await mount(<BrainRows brains={five} />);
  try {
    assert.deepEqual(qa(m.host, '[data-brain-row]').map(r => [r.getAttribute('data-brain-row'), r.getAttribute('data-brain-numbers')]), FIVE.map(id => [id, 'yes']), 'Today and Activity\'s rows: five, each with its numbers');
    assert.equal(q(m.host, '[data-brain-row="local:gemma4-e4b"]')!.getAttribute('data-provider'), 'gemma', 'each in its own tint');
  } finally { await m.unmount(); }
  const quiet = brainsOfRecords(RECORDS.filter(r => r.turnId !== 't-gemma') as never[], { installed: ['qwen3.5-4b', 'gemma4-e4b'], paidChosen: null });
  m = await mount(<BrainRows brains={quiet} />);
  try {
    const g = q(m.host, '[data-brain-row="local:gemma4-e4b"]')!;
    assert.equal(g.getAttribute('data-brain-numbers'), 'no'); assert.match(g.textContent ?? '', /^Gemma\s*Nothing in this period\.$/, 'her name, no numbers');
    assert.equal(g.querySelector('svg, [role="img"], .ui-stackbars'), null, 'never an empty chart');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6889.s9.b2.the_use_pane_is_named_for_every_brain_and_its_bars_are_coloured_by_who_answered', sourceRef: 'PrivateCloudUse.tsx dayBrainSegments, BrainChips; 79-insights.css tint-* hues' }, async () => {
  const day = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const counts = (answered: number, refused = 0) => ({ answered, refused, notReached: 0, byKind: Object.fromEntries(USE_KINDS.map(k => [k.kind, { answered: 0, refused: 0 }])) as never });
  const use = { today: day(NOW), days: 30, dayRows: [{ day: day(NOW), routes: { pcc: counts(3, 1), 'cloud-pro': counts(0) } }], conversations: [] } as unknown as PccUse;
  const paidRows = () => [{ at: NOW - 1000, model: 'gemini-4-hydrogen', usd: 0.01, what: 'answer', conversation: 'c1' }] as never[];
  const m = await mount(<PrivateCloudUse read={async () => use} paidRows={paidRows} readAccount={async () => null} readUse={async () => null} readTurns={readTurns} />);
  try {
    assert.match(q(m.host, '.ui-surface-head, [data-private-cloud-use]')!.textContent ?? '', /Every brain's use/, 'named for every brain');
    assert.deepEqual(chips(m.host).map(c => c.replace(/\d+$/, '')), ['All', 'Apple on this Mac', 'Private cloud', 'Qwen', 'Gemma', 'Gemini 4 Hydrogen']);
    const segs = () => qa(m.host, '.ui-stackbars .ui-minibar-seg').map(s => s.getAttribute('data-hue'));
    assert.deepEqual(segs(), ['tint-apple', 'tint-apple', 'tint-qwen', 'tint-gemma', 'tint-gemini', 'bad'], 'today\'s bar: one segment per brain that answered, each in its tint, then the refused');
    assert.deepEqual(qa(m.host, '.ui-hue-legend li').map(l => l.textContent), ['Apple on this Mac', 'Private cloud', 'Qwen', 'Gemma', 'Gemini 4 Hydrogen', 'Refused']);
    await pick(m.host, /^Gemma/);
    assert.deepEqual(segs(), ['tint-gemma'], 'Gemma picked: her segment alone');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s9.b3.a_gemma_row_never_reads_qwen', sourceRef: 'turnsView.ts whoLabel (the record\'s localModel); ConversationReplay.tsx whoOf; InsightsScoreboard brain cards; FeelsFast.tsx WHO' }, async () => {
  const gemma = RECORDS.find(r => r.turnId === 't-gemma')!;
  assert.equal(whoLabel(gemma), 'Gemma', 'the Turns tab\'s "Who answered"'); assert.equal(whoLabel(RECORDS.find(r => r.turnId === 't-paid')!), 'Gemini 4 Hydrogen', 'a paid row by its model\'s name');
  assert.equal(whoOf(RECORDS as never[], 'Made-up ask t-gemma'), 'Gemma', 'the replay\'s sentence row'); assert.equal(whoOf(RECORDS as never[], 'Made-up ask t-pcc'), 'Private cloud');
  serve();
  const m = await mount(<Lens tab="lab" area="turns" />);
  try {
    const row = q(m.host, '[data-turn="t-gemma"]')!; assert.doesNotMatch(row.textContent ?? '', /Qwen/); assert.match(row.textContent ?? '', /Gemma/);
    await m.render(<Lens tab="scoreboard" />);
    const card = q(m.host, '[data-ins-brain-card="local:gemma4-e4b"]')!; assert.doesNotMatch(card.textContent ?? '', /Qwen/, 'her card never says Qwen');
    await m.render(<Lens tab="health" />);
    assert.doesNotMatch(q(m.host, '[data-ins-feels-fast]')?.textContent ?? '', /Qwen answered|Apple, then Qwen/, 'Feels fast names the deep brain, not Qwen');
  } finally { await m.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.9 s9 Gate B mounted: five brains on every screen, picked the same way, the use pane by who answered, and no Qwen on a Gemma row');
