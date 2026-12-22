// v6.8.8.8 session 6, Gate T4 mounted: a check-up that failed before Z1 and was kept with only "no result" steps (the old file) gives
// no red box now: the launcher's status says failed null and `last`, the run as done with its not-run lines (evals.mjs
// storedFailureRead, run here on a made-up old-form file, not written by hand), and the check-up page shows each not-run line once,
// ending in one stop (it read "record.." before). A kept run with one real failure still shows its red box. Stubbed launcher,
// made-up data and a fixed clock; no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckResults } from '../../src/components/insights/CheckResults';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
// v6.8.8.9 s9 (Gate K4; rule 19): the results come from the page's one run hook. v6.8.8.11 s5 (Gate C4, rule 19): they are the
// Scoreboard's CheckResults (they stood inside the Skills tab).
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
function SkillsPage(p: InsightsTabProps) { const run = useCheckRun(p.visible, brainList(), p.reload); return <CheckResults run={run} />; }
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { storedFailureRead, NO_RESULT_LINE } from '../../scripts/tai-native/evals.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const DAY = 86_400_000, NOW = Date.UTC(2031, 0, 6, 9, 0, 0);

const summary = (): InsightsSummary => ({
  generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 },
  lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }],
  skills: [],
});
const LIST = { subjects: { pcc: "Apple's private cloud", apple: 'Apple on-device' }, estimates: { quick: 120_000, full: 600_000 }, skills: [
  { id: 'latency', name: 'Stays fast', subjects: ['apple', 'qwen'], judged: false, quickMs: 25000, fullMs: 100000 },
  { id: 'context', name: 'Uses what you told her', subjects: ['apple', 'pcc'], judged: false, quickMs: 25000, fullMs: 100000 },
] };
const OLD = 'The check stopped (code 1) before it wrote a result';
const oldFile = (failures: Array<Record<string, unknown>>) => ({ runId: 'e-old', state: 'failed', size: 'quick', engine: 'swift', startedAt: NOW, endedAt: NOW + 5, done: 4, total: 4, reason: `${failures.length} of the steps failed.`, results: [], failures });
const stepFail = (skillId: string, subject: string, reason: string) => ({ skillId, subject, reason, at: NOW });

const answer = (kept: ReturnType<typeof storedFailureRead>) => setInsightsTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher', '');
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null, failed: kept.failed, ...(kept.last ? { last: kept.last } : {}) });
  if (path === '/tai/evals/list') return ok(LIST);
  return { ok: false, status: 404, json: async () => ({}) } as Response;
}) as typeof fetch);

const mount = async () => {
  checkRunner.reset();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
  await act(async () => { root.render(<SkillsPage {...props} />); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6888.s6.t4.an_old_file_of_only_no_result_failures_gives_no_red_box_and_shows_each_not_run_line_once_with_one_closing_stop', sourceRef: 'scripts/tai-native/evals.mjs storedFailureRead; checkRunStore.ts refresh; CheckResults.tsx (data-sk-failed, data-sk-not-run)' }, async () => {
  answer(storedFailureRead(oldFile([stepFail('latency', 'apple', OLD), stepFail('context', 'pcc', OLD)])));
  const m = await mount();
  try {
    assert.equal(m.host.querySelector('[data-sk-failed]'), null, 'no red box');
    assert.equal(m.host.querySelector('[data-sk-failed-dismiss]'), null, 'and nothing to dismiss');
    const list = m.host.querySelector('[data-sk-not-run]'); assert.ok(list, 'the not-run lines are shown, as a new run\'s are');
    const steps = [...list!.querySelectorAll('[data-sk-not-run-step]')];
    assert.deepEqual(steps.map(s => s.getAttribute('data-sk-not-run-step')), ['latency:apple', 'context:pcc'], 'each step once');
    for (const s of steps) { const t = s.textContent ?? ''; assert.ok(t.includes(NO_RESULT_LINE), `the line is NO_RESULT_LINE: ${t}`); assert.ok(!t.includes('..'), 'one closing stop'); assert.ok(!/code 1\) before it wrote/.test(t), 'not the old red words'); }
    assert.ok((steps[0]!.textContent ?? '').includes('Apple on-device') && (steps[0]!.textContent ?? '').includes('Stays fast'), 'it names the brain and the skill');
    assert.equal(m.host.querySelectorAll(`[data-sk-not-run-step="latency:apple"]`).length, 1, 'shown once');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s6.t4.an_old_file_with_one_real_failure_keeps_its_red_box_with_that_failure_only', sourceRef: 'scripts/tai-native/evals.mjs storedFailureRead; CheckResults.tsx (data-sk-failed)' }, async () => {
  answer(storedFailureRead(oldFile([stepFail('latency', 'apple', OLD), stepFail('context', 'pcc', 'Two of the answers were wrong')])));
  const m = await mount();
  try {
    assert.ok(m.host.querySelector('[data-sk-failed="e-old"]'), 'the red box is there for the real failure');
    assert.deepEqual([...m.host.querySelectorAll('[data-sk-failure-step]')].map(s => s.getAttribute('data-sk-failure-step')), ['context:pcc'], 'only the real failure is listed as one');
    assert.ok(!(m.host.querySelector('[data-sk-failed]')?.textContent ?? '').includes(OLD), 'the old words are not in the box');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6888.s6.t4.no_failed_run_and_no_last_shows_neither_a_red_box_nor_not_run_lines', sourceRef: 'scripts/tai-native/evals.mjs storedFailureRead (null); CheckResults.tsx' }, async () => {
  answer(storedFailureRead(null));
  const m = await mount();
  try { assert.equal(m.host.querySelector('[data-sk-failed]'), null); assert.equal(m.host.querySelector('[data-sk-not-run]'), null); } finally { await m.unmount(); }
});

checkRunner.reset();
finishEvidenceSuite('v6888-s6-gate-t-stored-failure');
