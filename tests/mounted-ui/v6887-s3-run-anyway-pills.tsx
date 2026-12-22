// v6.8.8.7 session 3, Gate F3 mounted: "Run it anyway". The replay's line shows what the run would spend and leave when the
// plan is refused by the budget or the reserve, with a pill that asks the launcher for a grant and then runs the replay with
// override; never for a limit; a grant that is refused says so and starts nothing. The private-cloud check-up on the Check-up's
// run card shows the same pill and starts its run with override. Fake run, plan and override; made-up data. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayArrangementPills, ReplayButton, ReplayOverrideLines, ReplayRunAnyway, useConversationReplay } from '../../src/components/insights/ConversationReplay';
// v6.8.8.9 s9 (Gate K1; rule 19): the private-cloud check-up is the Check-up's run card with Private cloud picked.
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
function Checkup() { const run = useCheckRun(true, brainList()); return <CheckRunCard run={run} />; }
import type { InsightsTabProps } from '../../src/components/insights/types';
import { REPLAY_TURNS, replayCalls, type ReplayArrangement, type runConversationReplay } from '../../src/utils/tai/telemetry/replay';
import { setPccAccountTransportForTests, resetPccAccountForTests, type PccPlan, type PccOverride } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };

const OVER: PccPlan = { allowed: false, why: 'reserve', line: 'The replay would leave conversation 40 under the limit. Nothing was sent.', overridable: true, overrideLine: 'Run it anyway: it would spend 28 calls of Apple\'s private cloud and leave conversation about 52 of about 140.', leftAfter: 52 };
const LIMITED: PccPlan = { allowed: false, why: 'limited', line: 'Apple\'s private cloud is at its limit until about 4:00 PM.' };

function Harness({ run, plan, override }: { run: typeof runConversationReplay; plan: (a: ReplayArrangement) => Promise<PccPlan>; override: (o: { kind: 'checkup' | 'probe' | 'replay'; planned: number }) => Promise<PccOverride | null> }) {
  const replay = useConversationReplay(run, plan as never, override as never);
  return <div><ReplayArrangementPills replay={replay} /><ReplayButton replay={replay} disabled={false} /><ReplayRunAnyway replay={replay} /><ReplayOverrideLines replay={replay} /></div>;   // v6.8.8.7 s4 M1: the anyway button and its lines moved out of the pills
}
const mount = async (node: React.ReactNode) => {
  checkRunner.reset();   // v6.8.8.11 s5 (Gate C4): the run and the trial are LocAI's one store; each case starts fresh
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6887.s3.f3.replay_shows_run_it_anyway_only_for_a_budget_refusal_and_runs_with_override_once_granted', sourceRef: 'ConversationReplay.tsx useConversationReplay.runAnyway, ReplayArrangementPills' }, async () => {
  const runs: Array<{ arrangement?: ReplayArrangement; override?: boolean }> = [], asked: Array<{ kind: string; planned: number }> = [];
  const run = (async (o: { arrangement?: ReplayArrangement; override?: boolean }) => { runs.push({ arrangement: o.arrangement, override: o.override }); return new Promise(() => undefined); }) as unknown as typeof runConversationReplay;
  const m = await mount(<Harness run={run} plan={async () => OVER} override={async o => { asked.push(o); return { granted: true, why: null, line: 'Running it anyway, on your word: up to 28 calls.' }; }} />);
  try {
    assert.equal((q(m.host, '[data-sk-replay-start]') as HTMLButtonElement).disabled, true, 'a refused plan does not start');
    assert.match(q(m.host, '[data-sk-replay-anyway]')!.textContent ?? '', /Run it anyway: it would spend 28 calls of Apple's private cloud and leave conversation about 52 of about 140\./, 'what it would spend and leave');
    assert.deepEqual(runs, []);
    await click(q(m.host, '[data-sk-replay-run-anyway]'));
    assert.deepEqual(asked, [{ kind: 'replay', planned: replayCalls('as-is') }], 'it asks the launcher for a grant for the replay\'s calls');
    assert.deepEqual(runs, [{ arrangement: 'as-is', override: true }], 'and the run starts with override');
    assert.ok(q(m.host, '[data-sk-replay-stop]'), 'it is running');
  } finally { await m.unmount(); }
  // a limit is never overridable: no pill
  const lim = await mount(<Harness run={run} plan={async () => LIMITED} override={async () => { throw new Error('never asked'); }} />);
  try { assert.equal(q(lim.host, '[data-sk-replay-run-anyway]'), null, 'no pill for Apple\'s limit'); assert.equal(q(lim.host, '[data-sk-replay-anyway]'), null); } finally { await lim.unmount(); }
  // an allowed plan has no pill and starts as before, with no override
  runs.length = 0;
  const ok = await mount(<Harness run={run} plan={async () => ({ allowed: true, why: null, line: 'Plenty.' })} override={async () => { throw new Error('never asked'); }} />);
  try { assert.equal(q(ok.host, '[data-sk-replay-run-anyway]'), null); await click(q(ok.host, '[data-sk-replay-start]')); assert.deepEqual(runs, [{ arrangement: 'as-is', override: undefined }], 'an ordinary start sends no override'); } finally { await ok.unmount(); }
});

await provesAsync({ ...C, id: 'v6887.s3.f3.a_grant_refused_or_unreadable_starts_nothing_and_says_so', sourceRef: 'ConversationReplay.tsx useConversationReplay.runAnyway' }, async () => {
  let ran = 0;
  const run = (async () => { ran++; return new Promise(() => undefined); }) as unknown as typeof runConversationReplay;
  const refused = await mount(<Harness run={run} plan={async () => OVER} override={async () => ({ granted: false, why: 'limited', line: 'Apple\'s private cloud is at its limit; nothing was sent.' })} />);
  try {
    await click(q(refused.host, '[data-sk-replay-run-anyway]'));
    assert.equal(ran, 0); assert.match(q(refused.host, '[data-sk-replay-override]')?.textContent ?? '', /at its limit; nothing was sent/);
  } finally { await refused.unmount(); }
  const silent = await mount(<Harness run={run} plan={async () => OVER} override={async () => null} />);
  try {
    await click(q(silent.host, '[data-sk-replay-run-anyway]'));
    assert.equal(ran, 0); assert.match(q(silent.host, '[data-sk-replay-override]')?.textContent ?? '', /could not read its account of private-cloud calls, so the replay does not start/);
  } finally { await silent.unmount(); }
  assert.ok(REPLAY_TURNS.length > 0);
});

/* ── the private-cloud check-up on the run card ── */
const NOW = Date.UTC(2026, 10, 12), DAY = 86_400_000;
const summary = (): InsightsSummary => ({ generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 }, lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }], skills: [] });
await provesAsync({ ...C, id: 'v6887.s3.f3.the_private_cloud_checkup_shows_run_it_anyway_and_starts_with_override', sourceRef: 'CheckRunCard.tsx data-ins-check-run-anyway → useCheckRun.runAnyway (evalsRun override)' }, async () => {
  const posted: any[] = [];
  let plan: Record<string, unknown> = { allowed: false, line: 'The check-up would spend 12 calls, but the checks have 3 left. Nothing was sent.', overridable: true, overrideLine: 'Run it anyway: it would spend 12 calls of Apple\'s private cloud and leave conversation about 90 of about 140.' };
  setPccAccountTransportForTests(((async () => ({ ok: true, status: 200, json: async () => ({ allowed: true, why: null, line: 'Plenty left.' }) }) as Response)) as typeof fetch);
  setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
    const path = String(url).replace('/launcher', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return ok({ subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [], privateCloud: { estimateMs: 60_000, calls: 12, skills: [], plan } });
    if (path === '/tai/evals/run') { posted.push(JSON.parse(String(init?.body))); return ok({ runId: 'r9', state: 'running', done: 0, total: 6 }); }
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as typeof fetch);
  const props: InsightsTabProps = { summary: summary(), error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: () => undefined };
  void props;
  let m = await mount(<Checkup />); await act(async () => { await settle(60); });
  try {
    await click(q(m.host, '[data-ins-check-brain="pcc"]'));
    assert.equal(q(m.host, '[data-ins-check-pcc-plan]')?.getAttribute('data-ins-check-pcc-plan'), 'not-now');
    assert.equal((q(m.host, '[data-ins-check-start]') as HTMLButtonElement).disabled, true, 'Start waits for his override');
    assert.match(q(m.host, '[data-ins-check-anyway-line]')?.textContent ?? '', /Run it anyway: it would spend 12 calls of Apple's private cloud and leave conversation about 90 of about 140\./);
    await click(q(m.host, '[data-ins-check-run-anyway]'));
    assert.equal(posted.length, 1); assert.equal(posted[0].override, true); assert.deepEqual(posted[0].subjects, ['pcc']);
  } finally { await m.unmount(); }
  plan = { allowed: false, line: 'Apple\'s private cloud is at its limit.' }; posted.length = 0;
  m = await mount(<Checkup />); await act(async () => { await settle(60); });
  try { await click(q(m.host, '[data-ins-check-brain="pcc"]')); assert.equal(q(m.host, '[data-ins-check-run-anyway]'), null, 'no pill for a limit'); } finally { await m.unmount(); }
  setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null);
});

checkRunner.reset();
finishEvidenceSuite('v6887-s3-run-anyway-pills');
