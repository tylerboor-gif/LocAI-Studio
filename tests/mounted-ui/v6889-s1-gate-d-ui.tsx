// v6.8.8.9 session 1, Gate D (D3) mounted: the replay row under the local seat (the Qwen row). The real InsightsSkills (its real replay hook
// and pills) on a stub launcher, the real runConversationReplay with fake deps; made-up plans, fixed clocks, no model, no network. $0.
// Proves: with his Deep brain Qwen the replay row has four pills (As she is, Deep brain first, short list and its W1 and W2 wordings; v6.8.8.9 s2 rule 19), the seat is marked local,
// the run line names Qwen by its profile and says 0 private-cloud calls (and changes with the short pill), no /tai/pcc/ request is made by
// mounting or choosing, the private cloud's row still has its three pills, and a paid model takes the Qwen row's pills away.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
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
const profiles = JSON.parse(readFileSync('scripts/local-models.json', 'utf8')) as { default: string; profiles: Array<{ key: string; label: string }> };
const LABEL = profiles.profiles.find(p => p.key === profiles.default)!.label;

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
const qwen = () => globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'qwen');

await provesAsync({ ...C, id: 'v6889.s1.d3.the_qwen_row_has_four_pills_and_the_run_line_names_qwen_and_says_zero_private_cloud_calls', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills; replay.ts replaySeat, replayArrangementsFor, replayRunLine' }, async () => {
  clean(); serve(); qwen();
  const m = await mount(<ReplayTrialCard />);
  try {
    const row = q(m.host, '[data-sk-check-row="replay"]')!;
    assert.deepEqual(pills(row), ['as-is', 'deep-first-short', 'deep-first-short-w1', 'deep-first-short-w2']);
    assert.deepEqual(qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.textContent!.trim()), ['As she is', 'Deep brain first, short list', 'Deep brain first, short list · W1', 'Deep brain first, short list · W2']);
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'local');
    const line = q(row, '[data-sk-replay-this-run]')!;
    assert.equal(line.textContent, replayRunLine('as-is', replaySeat())); assert.ok(line.textContent!.startsWith(`This run: ${LABEL} on this Mac · As she is · tools `) && line.textContent!.endsWith(' · silent · 0 private-cloud calls'), line.textContent!);
    await click(q(row, '[data-segment="deep-first-short"]'));
    assert.equal(q(row, '[data-sk-replay-this-run]')!.textContent, replayRunLine('deep-first-short', replaySeat())); assert.ok(q(row, '[data-sk-replay-this-run]')!.textContent!.startsWith(`This run: ${LABEL} on this Mac · Deep brain first, short list · tools `));
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-arrangement'), 'deep-first-short', 'the chosen pill');
    assert.equal(qa(row, '[data-sk-replay-this-run]').length, 1);
    assert.ok(!/about \d+ private-cloud calls|\$\d/.test(row.textContent!), 'no private-cloud estimate and no dollar sum on the Qwen row');
    assert.ok(!/On-device decision first|Deep brain first, with tools/.test(row.textContent!), "the other seats' pills are not on the Qwen row");
    await click(q(row, '[data-segment="as-is"]')); assert.match(q(row, '[data-sk-replay-this-run]')!.textContent!, /As she is · tools (on|off) · silent · 0 private-cloud calls$/);
    assert.deepEqual(pccRequests.filter(u => u.includes('/pcc/') && !u.endsWith('/plan') && !u.endsWith('/status')), [], 'no private-cloud call from the row');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s1.d3.the_private_cloud_row_keeps_its_three_pills_and_a_paid_model_takes_the_qwen_pills_away', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills (replayArrangementsFor)' }, async () => {
  clean(); serve(); globalThis.localStorage.setItem(DEEP_BRAIN_KEY, 'pcc');
  const a = await mount(<ReplayTrialCard />);
  try { const row = q(a.host, '[data-sk-replay-arrangement]')!.closest('[data-sk-check-row="replay"]')!; assert.deepEqual(pills(row), ['as-is', 'deep-first', 'on-device-first']); assert.ok(!/short list/.test(row.textContent!), 'no short pill on the private cloud'); } finally { await a.unmount(); clean(); }
  serve(); qwen(); setPaidChoice({ model: 'claude-sonnet-5-5', level: 'low', maxOutput: 2048 });
  const b = await mount(<ReplayTrialCard />);
  try { const row = q(b.host, '[data-sk-check-row="replay"]')!; assert.deepEqual(pills(row), ['as-is', 'deep-first'], 'a paid model chosen: its two pills, not the Qwen row'); assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'paid'); } finally { await b.unmount(); clean(); }
});

finishEvidenceSuite('v6889-s1-gate-d-ui');
