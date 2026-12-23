// v6.8.8.8 session 1, Gate B4 mounted: the replay's "This run" line. The real InsightsSkills (its real replay hook, pills and button
// row) on a stub launcher, the real ReplayResults, and the real runConversationReplay with fake deps; made-up plans and records,
// fixed clocks, no model, no network, no clock of today. $0.
// Proves: the one line sits last in the replay's pill block, directly above the button row, holding "This run: <brain> · <how> ·
// <cost>" (the private cloud: about N private-cloud calls; a paid model: about $X.XX), once, while `[data-sk-replay-plan]` holds only
// the account plan's words; its `data-provider` is hybrid for the private cloud and the brain's own colour for a paid model (gemini,
// claude); choosing the other arrangement changes the line; a paid seat that asks every sentence counts all of them (replayCalls);
// the stylesheet maps each provider to its colour; a finished run's result shows the same words as it said above the button when
// it began (the seat at the start, not the one after), the CSV's "this run" column carries them on every row, and a result with
// no line (an older one) shows none.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayTrialCard } from '../../src/components/insights/ConversationReplay';   // v6.8.8.9 s9 (K2, rule 19): the pills moved to Workbench's trial card
import { ReplayResults, runAccent } from '../../src/components/insights/ConversationReplay';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { REPLAY_TURNS, replayCalls, replayExport, replayRunLine, replaySeat, runConversationReplay, type ReplayDeps, type ReplayResult } from '../../src/utils/tai/telemetry/replay';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { resetPaidBrainForTests, setPaidKeysForTests } from '../../src/utils/tai/brains/paidBrain';
import { setPaidChoice, paidModelOf } from '../../src/utils/tai/brains/paidChoice';
import { CSV_COLUMNS } from '../../scripts/probe/probes/replay-lib.mjs';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';
import { resetCommandKindsForTests } from '../../src/utils/tai/router/commandRead';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
globalThis.fetch = (async () => { throw new Error('No launcher in this test'); }) as typeof fetch;
const C = { claim: undefined as never, evidence: ['production-mount', 'production-behavior'] as Array<'production-mount' | 'production-behavior'> };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const q = (h: ParentNode, sel: string) => h.querySelector(sel) as HTMLElement | null;
const qa = (h: ParentNode, sel: string) => [...h.querySelectorAll(sel)] as HTMLElement[];
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mount = async (node: React.ReactNode) => {
  checkRunner.reset();   // v6.8.8.11 s5 (Gate C4): the run and the trial are LocAI's one store; each case starts fresh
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
const clean = () => { resetCommandKindsForTests(); resetPaidBrainForTests(); setPaidKeysForTests(() => 'made-up-key'); setPccAccountTransportForTests(null); resetPccAccountForTests(); setInsightsTransportForTests(null); };
const choose = (model: string) => setPaidChoice({ model, level: 'low', maxOutput: 2048 });
const H = 'gemini-4-hydrogen', S = 'claude-sonnet-5-5';

await provesAsync({ ...C, id: 'v6888.s1.b4.the_line_sits_last_above_the_button_row_and_the_plan_holds_only_its_own_words', sourceRef: 'ConversationReplay.tsx ReplayArrangementPills, ReplayRunLine; InsightsSkills.tsx replay row' }, async () => {
  clean(); serve();
  const m = await mount(<ReplayTrialCard />);
  try {
    const row = q(m.host, '[data-sk-check-row="replay"]')!, block = q(row, '[data-sk-replay-arrangement]')!, line = q(row, '[data-sk-replay-this-run]')!;
    assert.equal(qa(row, '[data-sk-replay-this-run]').length, 1, 'one line'); assert.equal(line.getAttribute('data-sk-replay-this-run'), 'next'); assert.equal(line.tagName, 'P'); assert.ok(line.classList.contains('sk-replay-this-run'));
    const words = `This run: Apple's private cloud · As she is · silent · about ${replayCalls('as-is', replaySeat())} private-cloud calls`;
    assert.equal(line.textContent, words, 'the brain first, then how, then what it will spend');
    // position: the last thing in the pill block, and that block is directly followed by the button row
    assert.equal(block.lastElementChild, line, 'last in its block'); assert.equal(line.parentElement, block);
    const buttons = block.nextElementSibling as HTMLElement; assert.ok(buttons && buttons.contains(q(row, '[data-sk-replay-start]')), 'the next thing under it is the button row');
    // the plan's element holds only the plan's words
    const plan = q(row, '[data-sk-replay-plan]')!; assert.equal(plan.getAttribute('data-sk-replay-plan'), 'allowed'); assert.equal(plan.textContent, PLAN.line);
    assert.ok(!plan.contains(line) && !/This run|private-cloud calls|\$/.test(plan.textContent!), 'no brain, calls or dollars in the plan\'s words');
    assert.equal(q(row, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), 'pcc');
    // choosing the other arrangement changes the line
    await click(q(row, '[data-segment="deep-first"]'));
    assert.equal(q(row, '[data-sk-replay-this-run]')!.textContent, `This run: Apple's private cloud · Deep brain first, with tools · silent · about ${REPLAY_TURNS.length} private-cloud calls`);
    assert.equal(qa(row, '[data-sk-replay-this-run]').length, 1);
  } finally { await m.unmount(); clean(); }
});

await provesAsync({ ...C, id: 'v6888.s1.b4.its_provider_is_hybrid_for_the_private_cloud_and_the_brains_own_colour_for_a_paid_model_and_its_cost_is_dollars', sourceRef: 'ConversationReplay.tsx runAccent, ReplayRunLine (data-provider); replay.ts replayRunLine' }, async () => {
  const seats: Array<[string, string | null, string]> = [['the private cloud', null, 'hybrid'], ['Gemini 4 Hydrogen', H, 'gemini'], ['Claude Sonnet 5.5', S, 'claude']];
  for (const [what, model, provider] of seats) {
    clean(); serve(); if (model) choose(model);
    const m = await mount(<ReplayTrialCard />);
    try {
      const line = q(m.host, '[data-sk-replay-this-run="next"]')!, seat = replaySeat();
      assert.equal(line.getAttribute('data-provider'), provider, `${what}: its colour`); assert.equal(runAccent(seat), provider);
      assert.equal(q(m.host, '[data-sk-replay-arrangement]')!.getAttribute('data-sk-replay-seat'), model ? 'paid' : 'pcc');
      assert.equal(line.textContent, replayRunLine('as-is', seat), `${what}: the words are replayRunLine's`);
      if (model) {
        const label = paidModelOf(model)!.label; assert.match(line.textContent!, new RegExp(`^This run: ${label.replace('.', '\\.')} · As she is · silent · about \\$\\d+\\.\\d\\d$`), 'a paid model: its name and dollars, no calls');
        assert.equal(replayCalls('as-is', seat), REPLAY_TURNS.length, 'a seat whose arrangement is deep brain first asks every sentence even "As she is"');
        assert.equal(line.textContent, `This run: ${label} · As she is · silent · about $${(seat.usdEach! * REPLAY_TURNS.length).toFixed(2)}`, 'the dollars are every sentence\'s');
      } else {
        assert.equal(replayCalls('as-is', seat), REPLAY_TURNS.length, 'the private cloud as she is asks every sentence too (v6.8.8.8 s3 A0: live on deep brain first)');
        assert.ok(replayCalls('on-device-first', seat) < REPLAY_TURNS.length, 'the older arrangement, on-device decision first, asks fewer than every sentence');
      }
    } finally { await m.unmount(); clean(); }
  }
});

proves({ ...C, id: 'v6888.s1.b4.the_stylesheet_gives_each_provider_its_own_colour_to_the_line', sourceRef: 'styles/78-ui-blocks.css .sk-replay-this-run; styles/70-v6852-tai-models.css (the one tint table)' }, () => {
  // v6.8.8.9 s6 (0b.4), rule 19: the line no longer writes its own three colours; it reads --card-accent, which the one tint table (70-v6852-tai-models.css,
  // by data-provider) sets once per accent, and a weightless reset gives the default accent to a line with no provider.
  const css = readFileSync('src/styles/78-ui-blocks.css', 'utf8'), table = readFileSync('src/styles/70-v6852-tai-models.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.sk-replay-this-run\s*\{[^}]*var\(--card-accent/, 'the base rule reads the accent');
  assert.match(css, /:where\(\.sk-replay-this-run\)\s*\{\s*--card-accent:\s*var\(--accent\)/, 'a weightless default, so a named accent always wins');
  assert.doesNotMatch(css, /\.sk-replay-this-run\[data-provider=/, 'no per-line repeat of the colours');
  const colour = (p: string) => table.match(new RegExp(`(?:^|\\})\\s*\\[data-provider="${p}"\\][^{]*\\{\\s*--card-accent:\\s*(#[0-9a-fA-F]{6})`))?.[1]?.toLowerCase();
  const colours = ['hybrid', 'claude', 'gemini'].map(p => { const c = colour(p); assert.ok(c, `${p} has its own colour in the table`); return c!; });
  assert.equal(new Set(colours).size, 3, 'three different colours');
});

/* ── the result and the export ── */
const SINCE = 1_000_000;
function rig(run: () => Promise<unknown> = async () => ({ state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length })) {
  const deps: ReplayDeps = { now: () => SINCE, putRow: async () => undefined, flush: async () => undefined, turns: async () => ({ turns: [] }), closeErrand: async () => undefined, ownerName: 'Madeup Person',
    memories: async () => [], removeMemory: async () => true, run: run as never };
  return deps;
}

await provesAsync({ ...C, id: 'v6888.s1.b4.the_result_and_the_export_carry_the_line_the_run_began_with', sourceRef: 'replay.ts runConversationReplay (runLine, runSeat), replayExport; ConversationReplay.tsx ReplayResults' }, async () => {
  clean(); serve(); choose(S);
  try {
    const began = replayRunLine('deep-first', replaySeat());
    // the seat changes while the run goes: the line is the one he saw above the button when it began
    const res = await runConversationReplay({ arrangement: 'deep-first', deps: rig(async () => { choose(H); return { state: 'finished', done: REPLAY_TURNS.length, total: REPLAY_TURNS.length }; }) });
    assert.equal(res.runLine, began); assert.match(res.runLine, /^This run: Claude Sonnet 5\.5 · Deep brain first, with tools · silent · about \$/); assert.equal(res.runSeat.brain, 'paid'); assert.equal(res.runSeat.model, S);
    assert.equal(replaySeat().model, H, 'the seat did change while it ran');
    const m = await mount(<ReplayResults result={res} />);
    try {
      const line = q(m.host, '[data-sk-replay-this-run="result"]')!;
      assert.ok(line, 'the result shows the line'); assert.equal(line.textContent, began, 'the same words'); assert.equal(line.getAttribute('data-provider'), 'claude', 'in the colour of the brain that answered, not the one chosen since');
      assert.equal(qa(m.host, '[data-sk-replay-this-run]').length, 1);
    } finally { await m.unmount(); }
    // the export: the same words in the "this run" column of every row
    const csv = replayExport(res).trimEnd().split('\n'), header = csv[0]!.split(',');
    assert.equal(header.at(-1), 'this run'); assert.equal(header.length, CSV_COLUMNS.length);
    assert.equal(csv.length, REPLAY_TURNS.length + 1);
    for (const row of csv.slice(1)) assert.ok(row.endsWith(`,"${began}"`) || row.endsWith(`,${began}`), `every row ends with the run's line: ${row.slice(-60)}`);
    // a private-cloud run
    clean(); serve(); const pcc = await runConversationReplay({ deps: rig() });
    assert.equal(pcc.runLine, replayRunLine('as-is', replaySeat())); assert.equal(pcc.runSeat.brain, 'pcc');
    const m2 = await mount(<ReplayResults result={pcc} />);
    try { assert.equal(q(m2.host, '[data-sk-replay-this-run="result"]')!.getAttribute('data-provider'), 'hybrid'); } finally { await m2.unmount(); }
    // an older result (no line): nothing is shown, the export's column is empty
    const { runLine: _l, runSeat: _s, ...older } = pcc; const m3 = await mount(<ReplayResults result={older as unknown as ReplayResult} />);
    try { assert.equal(q(m3.host, '[data-sk-replay-this-run]'), null); } finally { await m3.unmount(); }
    assert.ok(replayExport(older).trimEnd().split('\n').slice(1).every(r => r.endsWith(',')), 'without a line the cell is empty');
  } finally { clean(); }
});

checkRunner.reset();
finishEvidenceSuite('v6888-s1-run-line');
