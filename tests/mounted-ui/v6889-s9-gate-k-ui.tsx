// v6.8.8.9 session 9, Gate K (K1, K2) mounted: TIA › Check-up's one run card. The real CheckRunCard and its real hook (useCheckRun)
// over the REAL evals service's own list (scripts/tai-native/evals.mjs createEvalsService on its fixture engine, house rule 22: the
// minutes the card prints are the ones the launcher plans), with two local profiles installed; a check-up's run is captured and
// answered done at once; a replay runs the real runConversationReplay with stand-in parts (no voice, no model). Made-up data, no
// network, no clock of today. $0.
// Proves: K1 each check's brain list (the two check-ups: Apple on this Mac, the private cloud, each installed local model; the replay:
// the private cloud, each local model and the paid brain when chosen; each with minutes, private-cloud calls and dollars, and All);
// All runs them in turn (one check-up posted after the other, each brain's own subjects; a replay seats each brain in turn and puts his
// Deep brain choice back); a local replay makes no /tai/pcc/ call; K2 no option appears or greys out while a run goes (Start becomes
// Stop), the run is silent and "As she is", and the arrangement and wording pills and Spoken (v6.8.8.11 s5; it was Silent) are on Workbench.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { EventEmitter } from 'node:events';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import { useCheckRun, type CheckRunDeps } from '../../src/components/insights/useCheckRun';
import { InsightsWorkbench } from '../../src/components/insights/InsightsWorkbench';
import { brainList } from '../../src/utils/tai/brains/brainList';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { checkupMs, costWords } from '../../src/utils/tai/insights/checkPlan';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { replayCalls, type ReplayDeps } from '../../src/utils/tai/telemetry/replay';
import { loadDeepBrainChoice, saveDeepBrain } from '../../src/utils/tai/brains/deepSeat';
import { selectPaidCard, paidChoice } from '../../src/utils/tai/brains/paidChoice';
import { resetPaidBrainForTests, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { createEvalsService } from '../../scripts/tai-native/evals.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import type { InsightsTabProps } from '../../src/components/insights/types';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const asked: string[] = [];
globalThis.fetch = (async (url: string) => { asked.push(String(url)); throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null, ms = 60) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(ms); }); };
const mount = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(120); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const H = { host: '127.0.0.1:5173', 'x-locai-client': 'locai-app' };
const LOCALS = [{ key: 'qwen3.5-4b', label: 'Qwen 3.5 4B' }, { key: 'gemma4-e4b', label: 'Gemma 4 E4B' }];
/** What the real evals service answers to GET /tai/evals/list (its skills and datasets from the repository), with two local models installed. */
const realList = await (async () => {
  const svc = createEvalsService({ selfRoot: process.cwd(), engine: 'fixture', localModels: () => LOCALS });
  const req = Object.assign(new EventEmitter(), { method: 'GET', headers: H }); let out: { code: number; body: any } | undefined;
  await svc.handle(new URL('http://127.0.0.1/tai/evals/list'), req, (code: number, b: unknown) => { out = { code, body: b }; });
  assert.equal(out!.code, 200); return JSON.parse(JSON.stringify(out!.body));
})();
const PLAN = { allowed: true, why: null, line: 'Plenty of calls left for this.' };
const posted: Array<{ size: string; subjects: string[]; localModel?: string }> = [];
let holdRuns = false;
function serve() {
  posted.length = 0; asked.length = 0;
  setPccAccountTransportForTests((async (url: string) => { asked.push(String(url)); return new Response(JSON.stringify(PLAN), { status: 200 }); }) as unknown as typeof fetch);
  setTelemetryTransportForTests((async (url: string) => { asked.push(String(url)); return new Response('{"turns":[]}', { status: 200 }); }) as unknown as typeof fetch);
  setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
    asked.push(String(url));
    const path = String(url).replace('/launcher', ''), res = (code: number, b: unknown) => ({ ok: code < 400, status: code, json: async () => b }) as Response;
    if (path === '/tai/evals/run') { const b = JSON.parse(String(init?.body)); posted.push({ size: b.size, subjects: b.subjects, ...(b.localModel ? { localModel: b.localModel } : {}) }); return res(202, { runId: `r${posted.length}`, state: holdRuns ? 'running' : 'done', size: b.size, engine: 'fixture', done: holdRuns ? 0 : 6, total: 6 }); }
    if (path.startsWith('/tai/evals/progress')) return res(200, { runId: 'r1', state: holdRuns ? 'running' : 'done', size: 'quick', engine: 'fixture', done: 1, total: 6 });
    if (path === '/tai/evals/cancel') return res(200, { cancelled: true });
    if (path === '/tai/evals/status') return res(200, { engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return res(200, JSON.parse(JSON.stringify(realList)));
    return res(404, {});
  }) as typeof fetch);
}
const clean = () => { setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); setTelemetryTransportForTests(null); resetPaidBrainForTests(); holdRuns = false; };
/** The stand-in parts of a replay: no voice, no model; the speech script says it finished (or waits while held). */
const seats: string[] = [];
const replayDeps = (): ReplayDeps => ({
  run: (async (o: { onProgress?: (p: unknown) => void; signal?: AbortSignal }) => {
    seats.push(String(loadDeepBrainChoice()) + (paidChoice() ? `+paid:${paidChoice()!.model}` : ''));
    o.onProgress?.({ done: 0, total: 30, state: 'running' });
    if (holdRuns) await new Promise<void>(r => o.signal?.addEventListener('abort', () => r(), { once: true }));
    return { done: o.signal?.aborted ? 0 : 30, total: 30, state: o.signal?.aborted ? 'stopped' : 'finished' };
  }) as unknown as NonNullable<ReplayDeps['run']>,
  turns: async () => ({ turns: [] }), flush: async () => undefined, putRow: async () => ({}), closeErrand: async () => ({}),
  memories: async () => [], removeMemory: async () => true, runs: async () => ({ runs: [] }), withdrawActions: () => 0, timers: async () => [], cancelTimer: async () => ({}), ownerName: 'Sam',
});
function Card({ deps }: { deps?: CheckRunDeps }) { const run = useCheckRun(true, brainList({ paidChosen: paidChoice()?.model ?? null }), undefined, { everyMs: 5, ...deps }); return <CheckRunCard run={run} />; }
const brainsShown = (h: ParentNode) => qa(h, '[data-ins-check-brain]').map(b => b.getAttribute('data-ins-check-brain'));
const costOf = (h: ParentNode, id: string) => q(h, `[data-ins-check-brain="${id}"] [data-ins-check-cost]`)?.textContent ?? '';

await provesAsync({ ...C, id: 'v6889.s9.k1.each_check_shows_the_brains_it_can_run_for_with_minutes_calls_and_dollars_and_all', sourceRef: 'CheckRunCard.tsx data-ins-check-brain; insights/checkPlan.ts checkBrains, checkupMs, costWords' }, async () => {
  serve(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key');
  let m = await mount(<Card />);
  try {
    assert.deepEqual(qa(m.host, '[data-ins-check]').map(b => b.textContent?.replace(/(check-up|replay).*/, '$1')), ['Quick check-up', 'Full check-up', 'Conversation replay'], 'three checks');
    assert.deepEqual(brainsShown(m.host), ['apple', 'pcc', 'local:qwen3.5-4b', 'local:gemma4-e4b', 'all'], 'a check-up: Apple on this Mac, the private cloud, each installed local model, and All');
    // house rule 22: Apple's minutes are the launcher's own "on this Mac" plan, and the private cloud's calls its own count
    assert.equal(checkupMs(realList, ['apple'], 'quick'), realList.onThisMac.estimateMs, 'the planner sums as the launcher does');
    assert.equal(checkupMs(realList, ['pcc'], 'quick'), realList.privateCloud.estimateMs);
    // v6.8.8.10 s4 (C1): a Qwen or Gemma check-up (subject qwen) scores Qwen only: no router-apple step rides along
    assert.equal(checkupMs(realList, ['qwen'], 'quick'), realList.onThisMac.withQwenMs - realList.onThisMac.estimateMs, 'Qwen alone is the plan\'s Qwen steps');
    assert.equal(costOf(m.host, 'apple'), costWords({ ms: realList.onThisMac.estimateMs, pccCalls: 0, usd: 0 }));
    assert.match(costOf(m.host, 'apple'), /^about \d+ minutes? · 0 private-cloud calls · \$0$/);
    assert.equal(costOf(m.host, 'pcc'), costWords({ ms: realList.privateCloud.estimateMs, pccCalls: realList.privateCloud.calls, usd: 0 }));
    assert.match(costOf(m.host, 'local:gemma4-e4b'), / · 0 private-cloud calls · \$0$/);
    assert.match(costOf(m.host, 'all'), new RegExp(`about ${realList.privateCloud.calls} private-cloud calls`), 'All: the sum');
    await click(q(m.host, '[data-ins-check="full"]'));
    assert.deepEqual(brainsShown(m.host), ['apple', 'pcc', 'local:qwen3.5-4b', 'local:gemma4-e4b', 'all'], 'the full check-up runs the same brains');
    assert.equal(costOf(m.host, 'apple'), costWords({ ms: checkupMs(realList, ['apple'], 'full'), pccCalls: 0, usd: 0 }));
    await click(q(m.host, '[data-ins-check="replay"]'));
    assert.deepEqual(brainsShown(m.host), ['pcc', 'local:qwen3.5-4b', 'local:gemma4-e4b', 'all'], 'the replay: no Apple on this Mac, and no paid brain while none is chosen');
    assert.equal(costOf(m.host, 'pcc'), `a few minutes · about ${replayCalls('as-is', { brain: 'pcc' })} private-cloud calls · $0`);
    assert.equal(costOf(m.host, 'local:qwen3.5-4b'), 'a few minutes · 0 private-cloud calls · $0');
    assert.equal(posted.length, 0, 'nothing starts by itself');
  } finally { await m.unmount(); }
  selectPaidCard(true);
  m = await mount(<Card />);
  try {
    await click(q(m.host, '[data-ins-check="replay"]'));
    const paid = brainsShown(m.host).find(id => id?.startsWith('paid:'));
    assert.ok(paid, 'the paid brain, chosen, is offered for the replay'); assert.match(costOf(m.host, paid!), /^a few minutes · 0 private-cloud calls · about \$\d+\.\d\d$/, 'its dollars from its price record');
    await click(q(m.host, '[data-ins-check="quick"]'));
    assert.equal(brainsShown(m.host).some(id => id?.startsWith('paid:')), false, 'the launcher has no check-up subject for a paid brain: not offered there');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s9.k1.all_runs_each_brain_in_turn_with_its_own_subjects_and_a_replay_seats_each_and_puts_his_choice_back', sourceRef: 'useCheckRun.ts begin/runOne; insights/runSeat.ts seatForRun' }, async () => {
  serve();
  let m = await mount(<Card />);
  try {
    await click(q(m.host, '[data-ins-check-brain="all"]'));
    assert.match(q(m.host, '[data-ins-check-line]')!.textContent ?? '', /^Quick check-up · every brain, one after another \(4\)/);
    await click(q(m.host, '[data-ins-check-start]'), 200);
    assert.deepEqual(posted, [{ size: 'quick', subjects: ['apple'] }, { size: 'quick', subjects: ['pcc'] }, { size: 'quick', subjects: ['qwen'], localModel: 'qwen3.5-4b' }, { size: 'quick', subjects: ['qwen'], localModel: 'gemma4-e4b' }], 'one after another, each its own');
  } finally { await m.unmount(); }
  serve(); seats.length = 0; saveDeepBrain('pcc');
  m = await mount(<Card deps={{ replayDeps: replayDeps() }} />);
  try {
    await click(q(m.host, '[data-ins-check="replay"]')); await click(q(m.host, '[data-ins-check-brain="all"]'));
    await click(q(m.host, '[data-ins-check-start]'), 300);
    assert.deepEqual(seats, ['pcc', 'qwen3.5-4b', 'gemma4-e4b'], 'each brain sat in the deep seat for its own run, in turn');
    assert.equal(loadDeepBrainChoice(), 'pcc', 'and his Deep brain choice is back');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6889.s9.k1.a_local_replay_makes_no_private_cloud_call', sourceRef: 'useCheckRun.ts (replay plan asked only with the private cloud); replay.ts replayPlan local' }, async () => {
  serve(); saveDeepBrain('pcc');
  const m = await mount(<Card deps={{ replayDeps: replayDeps() }} />);
  try {
    await click(q(m.host, '[data-ins-check="replay"]')); await click(q(m.host, '[data-ins-check-brain="local:gemma4-e4b"]'));
    asked.length = 0;   // from his pick of Gemma on (All, picked before it, holds the private cloud and reads its plan)
    assert.equal(q(m.host, '[data-ins-check-pcc-plan]'), null, 'no account plan is read for it');
    await click(q(m.host, '[data-ins-check-start]'), 300);
    assert.ok(q(m.host, '[data-ins-check-start]'), 'the run ended');
    assert.deepEqual(asked.filter(u => u.includes('/tai/pcc/')), [], 'not one /tai/pcc/ request');
  } finally { await m.unmount(); clean(); saveDeepBrain('pcc'); }
});

await provesAsync({ ...C, id: 'v6889.s9.k2.nothing_appears_or_greys_out_while_a_run_goes_and_the_pills_are_on_workbench', sourceRef: 'CheckRunCard.tsx (Start → Stop only), AS_SET_UP_LINE; ConversationReplay.tsx ReplayTrialCard on InsightsWorkbench' }, async () => {
  serve(); holdRuns = true;
  const m = await mount(<Card deps={{ replayDeps: replayDeps() }} />);
  const shape = () => qa(m.host, '[data-ins-check], [data-ins-check-brain]').map(b => `${b.getAttribute('data-ins-check') ?? b.getAttribute('data-ins-check-brain')}:${(b as HTMLButtonElement).disabled}`);
  try {
    assert.match(m.host.textContent ?? '', /She runs as she is set up right now, with your switches as they are\. Her answers are shown, not spoken\./);
    assert.equal(q(m.host, '[data-sk-replay-arrangement]'), null, 'no arrangement pills on the card'); assert.equal(q(m.host, '[data-sk-replay-spoken]'), null, "the trial's Spoken is not on the card");
    await click(q(m.host, '[data-ins-check="replay"]')); await click(q(m.host, '[data-ins-check-brain="local:qwen3.5-4b"]'));
    const before = shape();
    await click(q(m.host, '[data-ins-check-start]'), 120);
    assert.equal(q(m.host, '[data-ins-check-run]')!.getAttribute('data-ins-check-run'), 'running');
    assert.deepEqual(shape(), before, 'the same options, none greyed out, while it runs');
    assert.equal(q(m.host, '[data-ins-check-start]'), null, 'Start is Stop'); assert.ok(q(m.host, '[data-ins-check-stop]'));
    assert.match(q(m.host, '[data-ins-check-line]')!.textContent ?? '', /^Qwen: sentence 1 of 30…$/, 'its progress');
    await click(q(m.host, '[data-ins-check-stop]'), 200);
    assert.ok(q(m.host, '[data-ins-check-start]'), 'stopped: Start again');
  } finally { await m.unmount(); clean(); saveDeepBrain('pcc'); }
  serve();
  const props: InsightsTabProps = { summary: null, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
  const w = await mount(<InsightsWorkbench {...props} />);
  try { assert.ok(q(w.host, '[data-wb-replay-trial] [data-sk-replay-arrangement]'), 'the arrangement and wording pills are on Workbench'); assert.ok(q(w.host, '[data-wb-replay-trial] [data-sk-replay-spoken]'), 'with Spoken'); assert.ok(q(w.host, '[data-wb-replay-trial] [data-sk-replay-start]')); }
  finally { await w.unmount(); clean(); }
});

finishEvidenceSuite('v6.8.8.9 s9 Gate K mounted: three checks, the brains each runs for with what it costs, All in turn, a local replay with no private-cloud call, nothing greys out while it runs');
