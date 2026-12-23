// v6.8.8.9 session 9, Gate K (K3, K4) mounted: nothing shown on the Check-up before is lost. The real Check-up page (TaiModelsLens) on
// each of its three views and the Lab's areas, over a stand-in launcher with made-up numbers: a summary with turns and stored skills, the check-up list (two
// local models, the private cloud's check refused by the budget but overridable), a failed run kept and a run with steps not run.
// No model, no network, no clock of today. $0.
// Proves: every element of docs/build-contract/v6.8.8.9/K3_OLD_TO_NEW.md marked "k3" is mounted in its new place (the rows marked ✱
// are mounted in the test that row names); K4 the results land on the Scoreboard (a card per brain, the latest results, the skills),
// System & Spend ("Teach her" its own card), and the Lab's Routing (a row per brain) and Turns.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiModelsLens } from '../../src/components/insights/TaiModelsLens';
import { BannerSlot } from '../../src/components/TipsSlot';   // the page header row the tab pills sit in
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import type { LabArea, TaiTab } from '../../src/utils/tai/insights/labNav';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 40) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(80); }); };

const NOW = Date.UTC(2026, 10, 12, 15), DAY = 86_400_000;
const agg = (turns: number) => ({ turns, lastUsed: NOW, firstWordsMs: [{ at: NOW - 1000, value: 900 }], wordsPerSecond: [], wholeTurnMs: [] });
const run = (at: number, passed: number, samples: number) => ({ runId: `r${at}`, at, size: 'quick', engine: 'swift', judge: null, samples, passed, graded: {}, osBuild: '27A100', failures: [] });
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 6, retentionDays: 30,
  models: { apple: agg(3), qwen: agg(3) }, localModels: { 'qwen3.5-4b': agg(2), 'gemma4-e4b': agg(1) },
  routing: { apple: 3, appleAssisted: 0, qwen: 3, web: 0, cloud: 0, none: 0, deepPcc: 0 }, byIntent: {},
  lastCheckup: { runId: 'r1', at: NOW - 10 * DAY, size: 'quick', osBuild: '27A100', graded: { good: 8 }, skills: 2 },
  hardware: [{ at: NOW - 60_000, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }, { at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }],
  skills: [{ skillId: 'fast-lane-quality', subject: 'apple', runs: [run(NOW - 10 * DAY, 8, 10)] }, { skillId: 'fast-lane-quality', subject: 'pcc', runs: [run(NOW - 10 * DAY, 9, 10)] }] } as unknown as InsightsSummary);
const LIST = { subjects: { apple: 'Apple on-device', pcc: "Apple's private cloud" }, estimates: { quick: 60_000, full: 120_000 },
  skills: [{ id: 'fast-lane-quality', name: 'Answers quick questions well', subjects: ['apple', 'pcc', 'qwen'], judged: false, quickMs: 20_000, fullMs: 60_000 }],
  localModels: [{ key: 'qwen3.5-4b', label: 'Qwen 3.5 4B' }, { key: 'gemma4-e4b', label: 'Gemma 4 E4B' }],
  privateCloud: { estimateMs: 20_000, calls: 10, skills: ['fast-lane-quality'], plan: { allowed: false, line: 'It would spend 10 calls, but the checks have 3 left. Nothing was sent.', overridable: true, overrideLine: 'Run it anyway: it would spend 10 calls of Apple\'s private cloud and leave conversation about 90 of about 140.' } } };
const FAILED = { runId: 'f1', state: 'failed', size: 'quick', engine: 'swift', done: 2, total: 2, reason: 'A step failed.', failures: [{ skillId: 'fast-lane-quality', subject: 'apple', reason: 'The check stopped before it wrote a result', at: NOW }] };
const LAST = { runId: 'l1', state: 'done', size: 'quick', engine: 'swift', done: 2, total: 2, notRun: [{ skillId: 'fast-lane-quality', subject: 'pcc', reason: 'The private cloud did not answer, so this skill was not scored.', at: NOW }] };
function serve() {
  setInsightsTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher', ''), res = (code: number, b: unknown) => ({ ok: code < 400, status: code, json: async () => b }) as Response;
    if (path.startsWith('/tai/insights/summary')) return res(200, summary());
    if (path === '/tai/evals/status') return res(200, { engine: 'swift', ready: true, firstRun: false, running: null, failed: FAILED, last: LAST });
    if (path === '/tai/evals/list') return res(200, LIST);
    return res(404, {});
  }) as typeof fetch);
  setTelemetryTransportForTests((async (url: string) => new Response(JSON.stringify({ turns: [] }), { status: String(url).includes('/turns') ? 200 : 404 })) as unknown as typeof fetch);
  setPccAccountTransportForTests((async () => new Response(JSON.stringify({ allowed: true, why: null, line: 'Plenty left.' }), { status: 200 })) as unknown as typeof fetch);
}
const readTurns = async () => ({ turns: [] });

/** Each view's elements of the table marked "k3", by the selector that stands for it now. v6.8.8.11 s5 (Gate C4, rule 19): six tabs
 *  became three views. Overview and Skills are the Scoreboard (row 10, "skills by type", is its skill cards); row 11, "the Mac right
 *  now", is System & Spend's "Now"; row 51, the model tests, is Lab › Mac acceptance; Routing, Turns and Workbench are Lab areas. */
const PLACES: Array<{ name: string; tab: TaiTab; area?: LabArea; rows: Array<[string, string]> }> = [
  { name: 'scoreboard', tab: 'scoreboard', rows: [['1 brain chips', '[data-brain-chips]'], ['3 view pills', '[data-ins-tab-button="lab"]'], ['4 headline', '[data-ins-headline]'], ['5 run card: Quick check-up', '[data-ins-check="quick"]'], ['5 Start', '[data-ins-check-start]'],
    ['7 Apple\'s card', '[data-ins-brain-card="apple"]'], ['8 a local model\'s card', '[data-ins-brain-card^="local:"]'], ['9 latest check-up', '[data-ins-latest-checkup]'], ['10 skills', '[data-ins-skills]'], ['12 what changed', '[data-ins-what-changed]'],
    ['14 run card', '[data-ins-check-run]'], ['15 due line', '[data-sk-due]'], ['17 each brain\'s cost', '[data-ins-check-brain] [data-ins-check-cost]'], ['18 Full check-up', '[data-ins-check="full"]'], ['20 a local model', '[data-ins-check-brain^="local:"]'],
    ['22 Private cloud', '[data-ins-check-brain="pcc"]'], ['25 Export all', '[data-sk-export-all]'], ['26 Conversation replay', '[data-ins-check="replay"]'], ['29 the line beside Start', '[data-ins-check-line]'], ['36 failed run', '[data-sk-failed]'], ['38 steps not run', '[data-sk-not-run]'], ['40 a skill card', '[data-sk-skill]']] },
  { name: 'health', tab: 'health', rows: [['11 the Mac right now', '[data-ins-health-now]'], ['33 Teach her, its own card', '[data-ins-health-teach] [data-sk-teach]'], ['42 Feels fast', '[data-ins-feels-fast]'], ['44 Speed', '[data-ins-health-speed]'], ['45 Over time', '[data-ins-health-over-time]'], ['47 Check-ups on this Mac', '[data-ins-health-checkups]'],
    ['48 More detail', '[data-ins-health-details]'], ['49 LocAI\'s own parts', '[data-ins-health-running]'], ['52 Apple Intelligence', '[data-ins-health-apple]'], ['54 Native apps', '[data-ins-health-native]'], ['55 Senses', '[data-ins-health-senses]']] },
  { name: 'lab acceptance', tab: 'lab', area: 'acceptance', rows: [['51 model tests', '[data-ins-health-model-tests]']] },
  { name: 'lab routing', tab: 'lab', area: 'routing', rows: [['56 who answered', '[data-ins-routing-brains]']] },
  { name: 'lab turns', tab: 'lab', area: 'turns', rows: [['58 the turns table', '[data-turns-table]']] },
  { name: 'lab workbench', tab: 'lab', area: 'workbench', rows: [['26 trial replay button', '[data-wb-replay-trial] [data-sk-replay-start]'], ['27 arrangement pills', '[data-wb-replay-trial] [data-sk-replay-arrangement]'], ['28 Spoken', '[data-wb-replay-trial] [data-sk-replay-spoken]'], ['29 This run line', '[data-wb-replay-trial] [data-sk-replay-this-run]'],
    ['31 replay state line', '[data-wb-replay-trial] [data-sk-replay-state]'], ['59 Ask a model', '[data-wb-ask]'], ['59 settings', '[data-wb-settings]']] },
];

await provesAsync({ ...C, id: 'v6889.s9.k3.every_old_element_is_mounted_in_its_new_place', sourceRef: 'docs/build-contract/v6.8.8.9/K3_OLD_TO_NEW.md; TaiModelsLens.tsx and its three views' }, async () => {
  serve();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const show = async (tab: TaiTab, area?: LabArea) => { await act(async () => { root.render(<><BannerSlot /><TaiModelsLens active tab={tab} area={area} onTab={() => undefined} readTurns={readTurns} /></>); await settle(200); }); };
  try {
    for (const v of PLACES) {
      await show(v.tab, v.area);
      for (const [row, sel] of v.rows) assert.ok(q(host, sel), `${v.name}: row ${row} (${sel})`);
      const ranged = [...host.querySelectorAll('.ui-select-button')].some(b => (b.getAttribute('aria-label') ?? '').startsWith('Time range'));
      if (v.tab !== 'lab' || v.area === 'routing' || v.area === 'turns') assert.ok(ranged, `${v.name}: row 2 the time range`);
      if (v.tab !== 'scoreboard') assert.equal(q(host, '[data-ins-check-run]'), null, `the run card is the Scoreboard's, not ${v.name}'s`);
    }
    await show('scoreboard');
    assert.equal(q(host, '[data-sk-with-qwen]'), null, 'row 21: no "Also check Qwen" switch; the local models are brains');
    await click(q(host, '[data-ins-check-brain="pcc"]'));
    for (const sel of ['[data-ins-check-pcc-plan]', '[data-ins-check-run-anyway]', '[data-ins-check-anyway-line]']) assert.ok(q(host, sel), `row 23: ${sel}`);
  } finally { await act(async () => root.unmount()); host.remove(); setInsightsTransportForTests(null); setTelemetryTransportForTests(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

finishEvidenceSuite('v6.8.8.9 s9 Gate K3 mounted: every element of the old Check-up in its new place');
