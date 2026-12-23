// v6.8.8.6 session 6C, item K5 mounted: the check-up says what happened, in words. A skill that could not run is one line with
// what its calls got back (numbers and codes), never a score; a failed step is one line, never a pane of the runner's own output.
// Cause: AppleEvaluation.swift throws when every sample's model call failed, so there is no result file and `swift test` exits 1
// in about half a second; the launcher now reads the private cloud's receipts instead of printing the test tail (no Swift changed).
// Stubbed launcher, made-up data.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckResults } from '../../src/components/insights/CheckResults';
// v6.8.8.9 s9 (Gate K4; rule 19): the results come from the page's one run hook. v6.8.8.11 s5 (Gate C4, rule 19): they are the
// Scoreboard's CheckResults (they stood inside the Skills tab).
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
function SkillsPage(p: InsightsTabProps) { const run = useCheckRun(p.visible, brainList(), p.reload); return <CheckResults run={run} />; }
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setInsightsTransportForTests, callLine, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const DAY = 86_400_000, NOW = Date.UTC(2026, 10, 12);
const PCC_LINE = "Apple's private cloud did not answer; this skill was not scored";

const summary = (): InsightsSummary => ({
  generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 },
  lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }],
  skills: [],
});
const LIST = { subjects: { pcc: "Apple's private cloud", apple: 'Apple on-device' }, estimates: { quick: 120_000, full: 600_000 }, skills: [
  { id: 'fast-lane-quality', name: 'Answers quick questions well', subjects: ['apple', 'pcc'], judged: true, quickMs: 25000, fullMs: 100000 },
  { id: 'latency', name: 'Stays fast', subjects: ['apple', 'qwen'], judged: false, quickMs: 25000, fullMs: 100000 },
  { id: 'context', name: 'Uses what you told her', subjects: ['apple', 'pcc'], judged: false, quickMs: 25000, fullMs: 100000 },
] };
const CALL = { code: 'http-429', httpStatus: 429, finishReason: null, bytes: 87, ms: 412 };
const CALL2 = { code: 'stream-ended-early', httpStatus: 200, finishReason: null, bytes: 1024, ms: 9000 };

const finished = {
  runId: 'e9', state: 'failed', size: 'quick', engine: 'swift', done: 6, total: 6, reason: '1 of the steps failed. First: Apple on-device, Stays fast: The check stopped (code 1) before it wrote a result',
  results: [], failures: [{ skillId: 'latency', subject: 'apple', reason: 'The check stopped (code 1) before it wrote a result', at: NOW }],
  notRun: [{ skillId: 'fast-lane-quality', subject: 'pcc', reason: PCC_LINE, calls: [CALL, CALL2], at: NOW }, { skillId: 'context', subject: 'pcc', reason: PCC_LINE, at: NOW }],
};
setInsightsTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher', '');
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: finished, failed: finished });
  if (path === '/tai/evals/list') return ok(LIST);
  return { ok: false, status: 404, json: async () => ({}) } as Response;
}) as typeof fetch);

const mount = async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
  await act(async () => { root.render(<SkillsPage {...props} />); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6886.s6c.k5.not_run_line_and_calls_no_pre', sourceRef: 'src/components/insights/CheckResults.tsx' }, async () => {
  const m = await mount();
  try {
    const list = m.host.querySelector('[data-sk-not-run]');
    assert.ok(list, 'a skill that could not run is listed');
    const steps = [...list!.querySelectorAll('[data-sk-not-run-step]')];
    assert.deepEqual(steps.map(s => s.getAttribute('data-sk-not-run-step')), ['fast-lane-quality:pcc', 'context:pcc']);
    const first = steps[0].textContent ?? '';
    assert.ok(first.includes(PCC_LINE), 'the one line says the private cloud did not answer and the skill was not scored');
    assert.ok(first.includes('Answers quick questions well') && first.includes("Apple's private cloud"), 'it names the skill and the brain');
    assert.ok(first.includes('2 calls') && first.includes(callLine(CALL)) && first.includes(callLine(CALL2)), 'each call reads as code, status, finish, bytes and time');
    assert.match(first, /http-429 · HTTP 429 · finish none · 87 bytes · 412 ms/);
    assert.ok(!/call/.test((steps[1].textContent ?? '').replace(PCC_LINE, '')), 'a step with no receipts shows no call list');
    assert.ok(!/was not scored.*wrong|0 of/.test(first), 'not run is not shown as a score');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6886.s6c.k5.failed_step_is_one_line_never_a_pane', sourceRef: 'src/components/insights/CheckResults.tsx' }, async () => {
  const m = await mount();
  try {
    const step = m.host.querySelector('[data-sk-failure-step="latency:apple"]');
    assert.ok(step, 'the failed step is listed');
    assert.ok((step!.textContent ?? '').includes('The check stopped (code 1) before it wrote a result'));
    assert.equal(m.host.querySelector('pre'), null, 'no pane of the runner\'s own output anywhere on the page');
    assert.equal(m.host.querySelector('.sk-failed-detail'), null);
  } finally { await m.unmount(); }
});

finishEvidenceSuite('v6886-s6c-k5-skills-not-run');
