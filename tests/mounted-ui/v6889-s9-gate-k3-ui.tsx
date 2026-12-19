// v6.8.8.9 session 9, Gate K (K3, K4) mounted: nothing shown on the Check-up before is lost. The real Check-up page (TaiModelsLens) on
// each of its six tabs, over a stand-in launcher with made-up numbers: a summary with turns and stored skills, the check-up list (two
// local models, the private cloud's check refused by the budget but overridable), a failed run kept and a run with steps not run.
// No model, no network, no clock of today. $0.
// Proves: every element of docs/build-contract/v6.8.8.9/K3_OLD_TO_NEW.md marked "k3" is mounted in its new place (the rows marked ✱
// are mounted in the test that row names); K4 the results land in Overview (a card per brain), Health ("Teach her" its own card),
// Skills (the latest results and each skill's columns), Routing (a row per brain) and Turns.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TaiModelsLens } from '../../src/components/insights/TaiModelsLens';
import { BannerSlot } from '../../src/components/TipsSlot';   // the page header row the tab pills sit in
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import type { TaiTab } from '../../src/utils/tai/insights/labNav';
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

/** Each tab's elements of the table marked "k3", by the selector the table names. */
const PLACES: Record<TaiTab, Array<[string, string]>> = {
  overview: [['1 brain chips', '[data-brain-chips]'], ['3 tab pills', '[data-ins-tab-button="workbench"]'], ['4 headline', '[data-ins-headline]'], ['5 run card: Quick check-up', '[data-ins-check="quick"]'], ['5 Start', '[data-ins-check-start]'],
    ['7 Apple\'s card', '[data-ins-brain-card="apple"]'], ['8 a local model\'s card', '[data-ins-brain-card^="local:"]'], ['9 latest check-up', '[data-ins-latest-checkup]'], ['10 skills by type', '[data-ins-skills-card]'], ['11 the Mac right now', '[data-ins-mac-now]'], ['12 what changed', '[data-ins-what-changed]']],
  skills: [['14 run card', '[data-ins-check-run]'], ['15 due line', '[data-sk-due]'], ['17 each brain\'s cost', '[data-ins-check-brain] [data-ins-check-cost]'], ['18 Full check-up', '[data-ins-check="full"]'], ['20 a local model', '[data-ins-check-brain^="local:"]'],
    ['22 Private cloud', '[data-ins-check-brain="pcc"]'], ['25 Export all', '[data-sk-export-all]'], ['26 Conversation replay', '[data-ins-check="replay"]'], ['29 the line beside Start', '[data-ins-check-line]'], ['36 failed run', '[data-sk-failed]'], ['38 steps not run', '[data-sk-not-run]'], ['40 a skill card', '[data-sk-skill]']],
  health: [['33 Teach her, its own card', '[data-ins-health-teach] [data-sk-teach]'], ['41 Now', '[data-ins-health-now]'], ['42 Feels fast', '[data-ins-feels-fast]'], ['44 Speed', '[data-ins-health-speed]'], ['45 Over time', '[data-ins-health-over-time]'], ['47 Check-ups on this Mac', '[data-ins-health-checkups]'],
    ['48 More detail', '[data-ins-health-details]'], ['49 LocAI\'s own parts', '[data-ins-health-running]'], ['51 model tests', '[data-ins-health-model-tests]'], ['52 Apple Intelligence', '[data-ins-health-apple]'], ['54 Native apps', '[data-ins-health-native]'], ['55 Senses', '[data-ins-health-senses]']],
  routing: [['56 who answered', '[data-ins-routing-brains]']],
  turns: [['58 the turns table', '[data-turns-table]']],
  workbench: [['26 trial replay button', '[data-wb-replay-trial] [data-sk-replay-start]'], ['27 arrangement pills', '[data-wb-replay-trial] [data-sk-replay-arrangement]'], ['28 Silent', '[data-wb-replay-trial] [data-sk-replay-silent]'], ['29 This run line', '[data-wb-replay-trial] [data-sk-replay-this-run]'],
    ['31 replay state line', '[data-wb-replay-trial] [data-sk-replay-state]'], ['59 Ask a model', '[data-wb-ask]'], ['59 settings', '[data-wb-settings]']],
};

await provesAsync({ ...C, id: 'v6889.s9.k3.every_old_element_is_mounted_in_its_new_place', sourceRef: 'docs/build-contract/v6.8.8.9/K3_OLD_TO_NEW.md; TaiModelsLens.tsx and its six tabs' }, async () => {
  serve();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const show = async (tab: TaiTab) => { await act(async () => { root.render(<><BannerSlot /><TaiModelsLens active tab={tab} onTab={() => undefined} readTurns={readTurns} /></>); await settle(200); }); };
  try {
    for (const tab of Object.keys(PLACES) as TaiTab[]) {
      await show(tab);
      for (const [row, sel] of PLACES[tab]) assert.ok(q(host, sel), `${tab}: row ${row} (${sel})`);
      if (tab !== 'workbench') assert.ok([...host.querySelectorAll('.ui-select-button')].some(b => (b.getAttribute('aria-label') ?? '').startsWith('Time range')), `${tab}: row 2 the time range`);
      if (tab === 'workbench') assert.equal(q(host, '[data-ins-check-run]'), null, 'the run card is not on Workbench: its trials are');
    }
    await show('skills');
    assert.equal(q(host, '[data-sk-with-qwen]'), null, 'row 21: no "Also check Qwen" switch; the local models are brains');
    await click(q(host, '[data-ins-check-brain="pcc"]'));
    for (const sel of ['[data-ins-check-pcc-plan]', '[data-ins-check-run-anyway]', '[data-ins-check-anyway-line]']) assert.ok(q(host, sel), `row 23: ${sel}`);
  } finally { await act(async () => root.unmount()); host.remove(); setInsightsTransportForTests(null); setTelemetryTransportForTests(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); }
});

finishEvidenceSuite('v6.8.8.9 s9 Gate K3 mounted: every element of the old Check-up in its new place');
