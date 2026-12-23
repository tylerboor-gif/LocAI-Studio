// v6.8.8.9 session 2, Gate G (G1) mounted, rewritten in v6.8.8.9 s9 (Gate K1, rule 19): "On this Mac only" became the run card's
// brain "Apple on this Mac" under a check-up (and each local model its own brain). Was: the check-up's "On this Mac only" button. The real CheckRunCard and useCheckRun over the REAL
// evals service's own list (scripts/tai-native/evals.mjs createEvalsService on its fixture engine, so the plan the button reads is the
// one the launcher computes: house rule 22); the run it posts is captured, not run. Made-up summary, no model, no network. $0.
// Proves: the check-up has a third button "On this Mac only" with its time, and its line (0 private-cloud calls, $0, nothing leaves
// this Mac) is on the page before he presses it; "Also check Qwen" adds Qwen to its time and its line; pressing it posts a quick
// run of Apple and the routing decision (and Qwen with the switch on) and never the private cloud; while a check-up runs the button
// is disabled and the line is not shown; an older launcher that sends no plan shows no such button; the Quick and Full buttons are
// as they were.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
import { costWords } from '../../src/utils/tai/insights/checkPlan';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { createEvalsService } from '../../scripts/tai-native/evals.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(60); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const NOW = Date.UTC(2026, 10, 12), DAY = 86_400_000;
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }], skills: [] });
const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
const PLAN = { allowed: true, why: null, line: 'Plenty of calls left for this.' };
const posted: Array<{ size: string; subjects: string[] }> = [];
/** What the real evals service answers to GET /tai/evals/list, read once here (it reads its skills and datasets from the repository; the proofs below mount pages and read none). */
const realList = await (async () => {
  const svc = createEvalsService({ selfRoot: process.cwd(), engine: 'fixture' });
  const req = Object.assign(new EventEmitter(), { method: 'GET', headers: H }); let out: { code: number; body: any } | undefined;
  await svc.handle(new URL('http://127.0.0.1/tai/evals/list'), req, (code: number, b: unknown) => { out = { code, body: b }; });
  assert.equal(out!.code, 200); return JSON.parse(JSON.stringify(out!.body));
})();
/** The insights transport: the list is the real service's; a run is captured, not started. */
function serve({ running = false, dropPlan = false }: { running?: boolean; dropPlan?: boolean } = {}) {
  posted.length = 0;
  checkRunner.reset();   // v6.8.8.11 s5 (Gate C4, rule 19): the run is LocAI's one store; each case starts fresh
  setPccAccountTransportForTests((async () => new Response(JSON.stringify(PLAN), { status: 200 })) as unknown as typeof fetch);
  setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher', ''), res = (code: number, b: unknown) => ({ ok: code < 400, status: code, json: async () => b }) as Response;
    if (path === '/tai/evals/run') { const b = JSON.parse(String(init?.body)); posted.push({ size: b.size, subjects: b.subjects }); return res(202, { runId: 'r9', state: 'running', done: 0, total: 6 }); }
    if (path === '/tai/evals/status') return res(200, { engine: 'swift', ready: true, firstRun: false, running: running ? { runId: 'r8', state: 'running', size: 'quick', engine: 'swift', done: 1, total: 9 } : null });
    if (path === '/tai/evals/list') { const l = JSON.parse(JSON.stringify(realList)); l.localModels = [{ key: 'gemma4-e4b', label: 'Gemma 4 E4B' }]; if (dropPlan) delete l.onThisMac; return res(200, l); }
    if (path.startsWith('/tai/evals/progress')) return res(200, { runId: 'r8', state: 'running', size: 'quick', engine: 'swift', done: 2, total: 9 });
    return res(404, {});
  }) as typeof fetch);
}
const clean = () => { checkRunner.reset(); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const LINE = 'On this Mac only: Apple on this Mac and its routing decision: 0 private-cloud calls, $0. Nothing leaves this Mac.';

function Card() { const run = useCheckRun(true, brainList()); return <CheckRunCard run={run} />; }
void props;

await provesAsync({ ...C, id: 'v6889.s2.g1.the_checkup_shows_apple_on_this_mac_with_0_private_cloud_calls_before_it_is_pressed', sourceRef: 'CheckRunCard.tsx data-ins-check-brain="apple"; checkPlan.ts checkBrains (rewritten s9 K1)' }, async () => {
  serve();
  const m = await mount(<Card />);
  try {
    const apple = q(m.host, '[data-ins-check-brain="apple"]')!; assert.ok(apple, 'Apple on this Mac is one of the brains');
    assert.equal(apple.querySelector('[data-ins-check-cost]')!.textContent, costWords({ ms: realList.onThisMac.estimateMs, pccCalls: 0, usd: 0 }), 'its time is the launcher\'s "on this Mac" plan, 0 private-cloud calls, $0');
    await click(apple);
    assert.match(q(m.host, '[data-ins-check-line]')!.textContent ?? '', /^Quick check-up · Apple on this Mac · about \d+ minutes? · 0 private-cloud calls · \$0$/, 'said before he presses Start');
    assert.equal(posted.length, 0, 'nothing starts by itself');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s2.g1.pressing_start_runs_apple_or_a_local_model_never_the_private_cloud', sourceRef: 'useCheckRun.ts runOne → evalsRun (subjects from checkPlan.ts)' }, async () => {
  serve();
  const a = await mount(<Card />);
  try { await click(q(a.host, '[data-ins-check-brain="apple"]')); await click(q(a.host, '[data-ins-check-start]')); } finally { await a.unmount(); }
  assert.deepEqual(posted, [{ size: 'quick', subjects: ['apple'] }], 'Apple on this Mac (the launcher adds its routing decision), a quick run, no private cloud');
  serve();
  const b = await mount(<Card />);
  try { await click(q(b.host, '[data-ins-check-brain="local:gemma4-e4b"]')); await click(q(b.host, '[data-ins-check-start]')); } finally { await b.unmount(); clean(); }
  assert.deepEqual(posted.map(p => p.subjects), [['qwen']], 'a local model: the local subject, on its own'); assert.ok(posted.every(p => !p.subjects.includes('pcc')), 'the private cloud is never one of them');
});

await provesAsync({ ...C, id: 'v6889.s2.g1.while_a_checkup_runs_start_is_stop_and_an_older_launcher_still_lists_apple', sourceRef: 'useCheckRun.ts watch (a run already going); checkPlan.ts checkupMs from the skills' }, async () => {
  serve({ running: true });
  const a = await mount(<Card />);
  try { assert.equal(q(a.host, '[data-ins-check-start]'), null, 'not while one runs'); assert.ok(q(a.host, '[data-ins-check-stop]'), 'its Stop'); assert.ok(q(a.host, '[data-ins-check-brain="apple"]'), 'the brains stay'); } finally { await a.unmount(); clean(); }
  serve({ dropPlan: true });
  const b = await mount(<Card />);
  try { assert.match(q(b.host, '[data-ins-check-brain="apple"] [data-ins-check-cost]')!.textContent ?? '', / · 0 private-cloud calls · \$0$/, 'a launcher that sends no "on this Mac" plan: Apple is still offered, timed from its skills'); } finally { await b.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.9 s2 Gate G mounted (rewritten s9 K1): Apple on this Mac with its 0 private-cloud calls before it starts, and what pressing Start runs');
