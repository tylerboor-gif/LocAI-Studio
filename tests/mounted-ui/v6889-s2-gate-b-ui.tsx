// v6.8.8.9 session 2, Gate B (B5) mounted: the Conversation replay row's pills per seat. The real InsightsSkills (its real replay hook and
// pills) on a stub launcher; made-up plans, fixed clocks, no model, no network. $0.
// v6.9.1 s1 (rule 19): the W1 and W2 pills (and the short list's) are gone with their wordings; the rows show the pills that exist.
// Proves: with his Deep brain Qwen the replay row shows "As she is" and "Deep brain first, with tools"; choosing the second marks it chosen and
// the run line names its label and says 0 private-cloud calls; no seat's row shows a retired pill or a wording's name.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayTrialCard } from '../../src/components/insights/ConversationReplay';   // v6.8.8.9 s9 (K2, rule 19): the pills moved to Workbench's trial card
import type { InsightsTabProps } from '../../src/components/insights/types';
import { replayRunLine, replaySeat } from '../../src/utils/tai/telemetry/replay';
import { DEEP_BRAIN_KEY } from '../../src/utils/tai/brains/deepSeat';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { resetPaidBrainForTests, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidChoice } from '../../src/utils/tai/brains/paidChoice';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(60); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const NOW = Date.UTC(2026, 10, 12), DAY = 86_400_000;
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }], skills: [] });
const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
const PLAN = { allowed: true, why: null, line: 'Plenty of calls left for this.' };
const pccRequests: string[] = [];
function serve() {
  pccRequests.length = 0;
  setPccAccountTransportForTests(((async (url: string) => { pccRequests.push(String(url)); return String(url).endsWith('/plan') ? new Response(JSON.stringify(PLAN), { status: 200 }) : new Response('{}', { status: 404 }); }) as unknown) as typeof fetch);
  setInsightsTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path.startsWith('/tai/pcc/')) pccRequests.push(path);
    if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return ok({ subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [], privateCloud: { estimateMs: 60_000, calls: 12, skills: [], plan: PLAN } });
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as typeof fetch);
}
const clean = () => { resetCommandKindsForTests(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); globalThis.localStorage.removeItem(DEEP_BRAIN_KEY); };
const pills = (row: ParentNode) => qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.getAttribute('data-segment'));
const labels = (row: ParentNode) => qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.textContent!.trim());
const W_PILLS = ['deep-first-short', 'deep-first-short-w1', 'deep-first-short-w2'];   // retired: none may be on any row

await provesAsync({ ...C, id: 'v6889.s2.b5.the_local_seats_replay_row_shows_the_two_wording_pills_after_the_short_list_and_choosing_one_names_it_in_the_run_line', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills; replay.ts REPLAY_ARRANGEMENTS, replayArrangementsFor, replayRunLine' }, async () => {
  clean(); serve(); globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen');
  const m = await mount(<ReplayTrialCard />);
  try {
    const row = q(m.host, '[data-sk-check-row="replay"]')!;
    assert.deepEqual(labels(row), ['As she is', 'Deep brain first, with tools']);
    assert.deepEqual(pills(row), ['as-is', 'deep-first']); assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'local');
    assert.ok(!pills(row).some(p => W_PILLS.includes(p!)) && !/short list| · W[12]/.test(row.textContent!), 'no retired pill or label');
    await click(q(row, '[data-segment="deep-first"]'));
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-arrangement'), 'deep-first', 'the chosen pill');
    const line = q(row, '[data-sk-replay-this-run]')!.textContent!; assert.ok(line.includes('Deep brain first, with tools · tools ') && line.endsWith(' · silent · 0 private-cloud calls'), line);
    assert.equal(line, replayRunLine('deep-first', replaySeat()));
    await click(q(row, '[data-segment="as-is"]')); assert.match(q(row, '[data-sk-replay-this-run]')!.textContent!, /As she is · tools (on|off) · silent · 0 private-cloud calls$/);
    assert.deepEqual(pccRequests.filter(u => u.includes('/pcc/') && !u.endsWith('/plan') && !u.endsWith('/status')), [], 'no private-cloud call from the row');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s2.b5.the_private_clouds_row_and_a_paid_models_show_no_w_pills', sourceRef: 'replay.ts REPLAY_ARRANGEMENTS (only: local), replayArrangementsFor' }, async () => {
  clean(); serve(); globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc');
  const a = await mount(<ReplayTrialCard />);
  try {
    const row = q(a.host, '[data-sk-check-row="replay"]')!;
    assert.deepEqual(pills(row), ['as-is', 'deep-first', 'on-device-first']); assert.ok(!pills(row).some(p => W_PILLS.includes(p!)), 'no W pill on the private cloud');
    assert.ok(!/ · W[12]/.test(row.textContent!), 'no W label anywhere on its row'); assert.ok(!/short list/.test(row.textContent!));
  } finally { await a.unmount(); clean(); }
  serve(); globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen'); setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
  const b = await mount(<ReplayTrialCard />);
  try { const row = q(b.host, '[data-sk-check-row="replay"]')!; assert.ok(!pills(row).some(p => W_PILLS.includes(p!)), 'no W pill on a paid model\'s row'); assert.ok(!/ · W[12]/.test(row.textContent!)); } finally { await b.unmount(); clean(); }
});

finishEvidenceSuite('v6889-s2-gate-b-ui');
