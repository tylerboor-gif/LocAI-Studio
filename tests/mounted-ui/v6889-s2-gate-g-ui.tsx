// v6.8.8.9 session 2, Gate G (G1) mounted: the check-up's "On this Mac only" button. The real InsightsSkills and useCheckup over the REAL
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
import { InsightsSkills } from '../../src/components/insights/InsightsSkills';
import { onThisMacLine } from '../../src/components/insights/useCheckup';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { createEvalsService } from '../../scripts/tai-native/evals.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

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
  setPccAccountTransportForTests((async () => new Response(JSON.stringify(PLAN), { status: 200 })) as unknown as typeof fetch);
  setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher', ''), res = (code: number, b: unknown) => ({ ok: code < 400, status: code, json: async () => b }) as Response;
    if (path === '/tai/evals/run') { const b = JSON.parse(String(init?.body)); posted.push({ size: b.size, subjects: b.subjects }); return res(202, { runId: 'r9', state: 'running', done: 0, total: 6 }); }
    if (path === '/tai/evals/status') return res(200, { engine: 'swift', ready: true, firstRun: false, running: running ? { runId: 'r8', state: 'running', size: 'quick', engine: 'swift', done: 1, total: 9 } : null });
    if (path === '/tai/evals/list') { const l = JSON.parse(JSON.stringify(realList)); if (dropPlan) delete l.onThisMac; return res(200, l); }
    return res(404, {});
  }) as typeof fetch);
}
const clean = () => { setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const LINE = 'On this Mac only: Apple on this Mac and its routing decision: 0 private-cloud calls, $0. Nothing leaves this Mac.';

await provesAsync({ ...C, id: 'v6889.s2.g1.the_checkup_shows_on_this_mac_only_with_its_line_saying_0_private_cloud_calls_before_it_is_pressed', sourceRef: 'InsightsSkills.tsx data-sk-start-mac, data-sk-mac-plan; useCheckup.ts onThisMac' }, async () => {
  serve();
  const m = await mount(<InsightsSkills {...props} />);
  try {
    const btn = q(m.host, '[data-sk-start-mac]')!; assert.ok(btn, 'the third button is there');
    assert.match(btn.textContent ?? '', /^On this Mac only · about \d+ minutes?$/); assert.equal(btn.getAttribute('title'), onThisMacLine(false)); assert.equal((btn as HTMLButtonElement).disabled, false);
    assert.equal(q(m.host, '[data-sk-mac-plan]')!.textContent, LINE, 'its line is on the page before he presses it'); assert.equal(onThisMacLine(false), 'Apple on this Mac and its routing decision: 0 private-cloud calls, $0. Nothing leaves this Mac.');
    assert.match(q(m.host, '[data-sk-start-quick]')!.textContent ?? '', /^Quick check-up · /); assert.match(q(m.host, '[data-sk-start-full]')!.textContent ?? '', /^Full check-up · /);
    assert.equal(posted.length, 0, 'nothing starts by itself');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s2.g1.pressing_it_runs_apple_and_the_routing_decision_and_qwen_with_also_check_qwen_never_the_private_cloud', sourceRef: 'useCheckup.ts startOnThisMac (list.onThisMac.subjects + withQwen) → evalsRun' }, async () => {
  // a press starts a run, which takes the page out of its idle state: each case is its own mount
  serve(); let without = '';
  const a = await mount(<InsightsSkills {...props} />);
  try { without = q(a.host, '[data-sk-start-mac]')!.textContent ?? ''; await click(q(a.host, '[data-sk-start-mac]')); } finally { await a.unmount(); }
  assert.deepEqual(posted, [{ size: 'quick', subjects: ['apple', 'router-apple'] }], 'Apple on this Mac and its routing decision, a quick run, no private cloud');
  serve();
  const b = await mount(<InsightsSkills {...props} />);
  try {
    const sw = q(b.host, '[data-sk-with-qwen]')!; assert.ok(sw, 'the switch is there'); await click(sw);
    assert.equal(q(b.host, '[data-sk-mac-plan]')!.textContent, 'On this Mac only: Apple on this Mac and its routing decision, and Qwen: 0 private-cloud calls, $0. Nothing leaves this Mac.', 'the line names Qwen with the switch on');
    assert.equal(q(b.host, '[data-sk-start-mac]')!.getAttribute('title'), onThisMacLine(true)); assert.match(q(b.host, '[data-sk-start-mac]')!.textContent ?? '', /^On this Mac only · about \d+ minutes?$/);
    assert.notEqual(q(b.host, '[data-sk-start-mac]')!.textContent, without, 'and its time includes Qwen\'s steps');
    await click(q(b.host, '[data-sk-start-mac]'));
  } finally { await b.unmount(); }
  assert.deepEqual(posted, [{ size: 'quick', subjects: ['apple', 'router-apple', 'qwen'] }]); assert.ok(posted.every(p => !p.subjects.includes('pcc')), 'the private cloud is never one of them');
  serve();
  const c = await mount(<InsightsSkills {...props} />);
  try { await click(q(c.host, '[data-sk-with-qwen]')); await click(q(c.host, '[data-sk-with-qwen]')); assert.equal(q(c.host, '[data-sk-start-mac]')!.getAttribute('title'), onThisMacLine(false), 'switched on and off again: the line is back'); await click(q(c.host, '[data-sk-start-mac]')); }
  finally { await c.unmount(); clean(); }
  assert.deepEqual(posted[0]?.subjects, ['apple', 'router-apple'], 'switched off again: Qwen is not asked');
});

await provesAsync({ ...C, id: 'v6889.s2.g1.while_a_checkup_runs_the_button_is_off_and_the_line_waits_and_an_older_launcher_shows_none', sourceRef: 'InsightsSkills.tsx (idle, checkup.onThisMac)' }, async () => {
  serve({ running: true });
  const a = await mount(<InsightsSkills {...props} />);
  try { assert.equal((q(a.host, '[data-sk-start-mac]') as HTMLButtonElement).disabled, true, 'not while one runs'); assert.equal(q(a.host, '[data-sk-mac-plan]'), null, 'the line is for the moment he can press it'); } finally { await a.unmount(); clean(); }
  serve({ dropPlan: true });
  const b = await mount(<InsightsSkills {...props} />);
  try { assert.equal(q(b.host, '[data-sk-start-mac]'), null, 'a launcher that sends no plan: no button'); assert.equal(q(b.host, '[data-sk-mac-plan]'), null); assert.ok(q(b.host, '[data-sk-start-quick]') && q(b.host, '[data-sk-start-full]'), 'Quick and Full are as they were'); } finally { await b.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.9 s2 Gate G mounted: "On this Mac only" with its line before it starts, and what pressing it runs');
