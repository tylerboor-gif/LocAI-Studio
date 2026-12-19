// v6.8.8.8 session 2, Gate P3 and P5 mounted: the replay row's third pill and the allowance line. The real InsightsSkills (its real
// replay hook and pills) on a stub launcher, the real ReplayResults, and the real runConversationReplay with fake deps; made-up
// plans and records, fixed clocks, no model, no network, no clock of today. $0.
// Rewritten in v6.8.8.8 s3 (A0, rule 19): the third pill is "On-device decision first" (the older arrangement, kept to be measured).
// Proves: with the private cloud in the seat the replay row has three pills (As she is, Deep brain first with tools, On-device
// decision first) and choosing the third makes the run line read "This run: Apple's private cloud · On-device decision first ·
// about N private-cloud calls"; with a paid model chosen there are exactly the two old pills, an on-device-first choice made before
// the paid model was is shown and run as "As she is"; a finished result with an allowance shows allowanceLine's words
// (both forms), and a result with none (the paid model's, or an older one) shows nothing.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayTrialCard } from '../../src/components/insights/ConversationReplay';   // v6.8.8.9 s9 (K2, rule 19): the pills moved to Workbench's trial card
import { ReplayResults } from '../../src/components/insights/ConversationReplay';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { REPLAY_TURNS, replayCalls, replayRunLine, replaySeat, runConversationReplay, type ReplayDeps, type ReplayResult } from '../../src/utils/tai/telemetry/replay';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { resetPaidBrainForTests, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidChoice } from '../../src/utils/tai/brains/paidChoice';
import { allowanceLine, REPLAY_SUITE, type ReplayRecord, type ReplayTurn } from '../../scripts/probe/probes/replay-lib.mjs';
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
function serve() {
  setPccAccountTransportForTests(((async (url: string) => String(url).endsWith('/plan') ? new Response(JSON.stringify(PLAN), { status: 200 }) : new Response('{}', { status: 404 })) as unknown) as typeof fetch);
  setInsightsTransportForTests((async (url: string) => {
    const path = String(url).replace('/launcher', ''), ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
    if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null });
    if (path === '/tai/evals/list') return ok({ subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [], privateCloud: { estimateMs: 60_000, calls: 12, skills: [], plan: PLAN } });
    return { ok: false, status: 404, json: async () => ({}) } as Response;
  }) as typeof fetch);
}
const clean = () => { resetCommandKindsForTests(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPaidChoice(null); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const S = 'claude-sonnet-5-5';
const choose = () => setPaidChoice({ model: S, level: 'low', maxOutput: 2048 });
const pills = (row: ParentNode) => qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.getAttribute('data-segment'));

await provesAsync({ ...C, id: 'v6888.s2.p3.the_private_cloud_has_three_pills_and_the_third_is_on_device_first_and_changes_the_run_line', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills; replay.ts replayArrangementsFor, replayRunLine' }, async () => {
  clean(); serve();
  const m = await mount(<ReplayTrialCard />);
  try {
    const row = q(m.host, '[data-sk-check-row="replay"]')!;
    assert.deepEqual(pills(row), ['as-is', 'deep-first', 'on-device-first']);
    assert.deepEqual(qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.textContent!.trim()), ['As she is', 'Deep brain first, with tools', 'On-device decision first']);
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'pcc');
    await click(q(row, '[data-segment="on-device-first"]'));
    const line = q(row, '[data-sk-replay-this-run]')!;
    assert.equal(line.textContent, `This run: Apple's private cloud · On-device decision first · silent · about ${replayCalls('on-device-first', replaySeat())} private-cloud calls`);
    assert.ok(line.textContent!.startsWith("This run: Apple's private cloud · On-device decision first · "));
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-arrangement'), 'on-device-first', 'the chosen pill');
    assert.equal(qa(row, '[data-sk-replay-this-run]').length, 1);
    await click(q(row, '[data-segment="deep-first"]'));
    assert.equal(q(row, '[data-sk-replay-this-run]')!.textContent, replayRunLine('deep-first', replaySeat()), 'another pill changes it back');
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6888.s2.p3.a_paid_model_has_exactly_the_two_old_pills_and_an_on_device_first_choice_made_before_reads_as_as_she_is', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills (offeredArrangement)' }, async () => {
  clean(); serve();
  const m = await mount(<ReplayTrialCard />);
  try {
    const row = q(m.host, '[data-sk-check-row="replay"]')!;
    await click(q(row, '[data-segment="on-device-first"]'));   // chosen while the private cloud is in the seat
    assert.match(q(row, '[data-sk-replay-this-run]')!.textContent!, /On-device decision first/);
    await act(async () => { choose(); await settle(); });
    assert.deepEqual(pills(row), ['as-is', 'deep-first'], 'exactly the two old pills');
    assert.deepEqual(qa(row, '[data-sk-replay-arrangement] [data-segment]').map(x => x.textContent!.trim()), ['As she is', 'Deep brain first, with tools']);
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'paid'); assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-arrangement'), 'as-is', 'the older arrangement is not offered: "As she is" is shown');
    assert.match(q(row, '[data-sk-replay-this-run]')!.textContent!, /^This run: Claude Sonnet 5\.5 · As she is · silent · about \$/);
    assert.ok(!/On-device decision first/.test(row.textContent!), 'the words "On-device decision first" are nowhere on the paid model\'s row');
  } finally { await m.unmount(); clean(); }
  // a paid model from the start
  clean(); serve(); choose();
  const p = await mount(<ReplayTrialCard />);
  try { assert.deepEqual(pills(q(p.host, '[data-sk-check-row="replay"]')!), ['as-is', 'deep-first']); } finally { await p.unmount(); clean(); }
});

/* ── the result's allowance ── */
const SINCE = 1_000_000, R0 = 100_000, script = REPLAY_TURNS as unknown as readonly ReplayTurn[];
const rec = (t: ReplayTurn, at: number, route: Record<string, unknown>, answeredBy?: string) => ({ at, text: { prompt: t.text, response: 'Sure thing.' }, route, stages: { firstAudioOut: 1 }, ...(answeredBy ? { answeredBy } : {}) }) as unknown as ReplayRecord;
const asIs = { suiteId: REPLAY_SUITE, event: 'replay-run', state: 'finished', metrics: { startedAt: R0, endedAt: R0 + 50_000, done: 30, total: 30, onDeviceFirst: 1 } };   // v6.8.8.8 s3: the reference is a run with the on-device decision first
const rig = (o: { reference: boolean }): ReplayDeps => ({ now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, closeErrand: async () => undefined, memories: async () => [], removeMemory: async () => true, ownerName: 'Madeup Person',
  run: (async () => ({ state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length })) as never,
  turns: async () => ({ turns: [...(o.reference ? script.map((t, i) => (i < 4 ? rec(t, R0 + i, { answeredBy: 'apple' }, 'apple') : rec(t, R0 + i, { deepBrain: 'pcc' }))) : []), ...script.map((t, i) => rec(t, SINCE + i, { deepBrain: 'pcc' }))] }),
  runs: async () => ({ runs: o.reference ? [asIs] : [] }) });

await provesAsync({ ...C, id: 'v6888.s2.p5.a_finished_result_shows_its_allowance_in_both_forms_and_none_when_there_is_none', sourceRef: 'ConversationReplay.tsx ReplayResults (data-sk-replay-allowance); replay-lib.mjs allowanceLine' }, async () => {
  clean(); serve();
  try {
    const withRef = await runConversationReplay({ arrangement: 'as-is', deps: rig({ reference: true }) });
    assert.deepEqual(withRef.allowance && [withRef.allowance.calls, withRef.allowance.appleAloneCalls, withRef.allowance.appleAloneSentences], [30, 4, 4]);
    const a = await mount(<ReplayResults result={withRef} />);
    try {
      const el = q(a.host, '[data-sk-replay-allowance]')!; assert.ok(el, 'the allowance line is shown'); assert.equal(el.textContent, allowanceLine(withRef.allowance!));
      assert.match(el.textContent!, /^This run made 30 private-cloud calls\. 4 of them were on 4 sentences Apple on this Mac answered alone, with no call, in your last run with the on-device decision first\.$/);
      assert.equal(qa(a.host, '[data-sk-replay-allowance]').length, 1);
    } finally { await a.unmount(); }
    const without = await runConversationReplay({ arrangement: 'as-is', deps: rig({ reference: false }) });
    const b = await mount(<ReplayResults result={without} />);
    try { assert.match(q(b.host, '[data-sk-replay-allowance]')!.textContent!, /^This run made 30 private-cloud calls\. No finished run on the private cloud with the on-device decision first is in LocAI's records to compare with\.$/); } finally { await b.unmount(); }
    // a paid model's run, and an older result with no field: nothing is shown
    choose();
    const paid = await runConversationReplay({ arrangement: 'deep-first', deps: rig({ reference: true }) }); assert.equal(paid.allowance, null);
    const c = await mount(<ReplayResults result={paid} />);
    try { assert.equal(q(c.host, '[data-sk-replay-allowance]'), null, 'no allowance with a paid model in the seat'); } finally { await c.unmount(); }
    const { allowance: _a, ...older } = withRef; const d = await mount(<ReplayResults result={older as unknown as ReplayResult} />);
    try { assert.equal(q(d.host, '[data-sk-replay-allowance]'), null, 'an older result has none'); } finally { await d.unmount(); }
  } finally { clean(); }
});

finishEvidenceSuite('v6888-s2-short-pill');
