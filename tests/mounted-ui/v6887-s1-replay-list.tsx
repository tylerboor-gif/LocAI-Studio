// v6.8.8.7 session 1, Gate R mounted: the conversation replay on the Check-up. The result reads "N of 30" with an Export button;
// "Each sentence" opens a popover listing each sentence by numbered conversation with a Pass or Miss badge and, for a miss, the
// reason in words, never an internal id. The state line reads idle/running/finished/stopped, and the button sits in the
// check-up's button row with the idle line shown. Made-up data, stubbed launcher, no model.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ReplayTrialCard } from '../../src/components/insights/ConversationReplay';   // v6.8.8.9 s9 (K2, rule 19): the replay with its pills is Workbench's trial card; the Check-up's run card proves its own (v6889-s9-gate-k-ui.tsx)
import { ReplayResults, replayStateLine } from '../../src/components/insights/ConversationReplay';
import { replayLine } from '../../src/utils/tai/telemetry/replay';
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setPccAccountTransportForTests, resetPccAccountForTests } from '../../src/utils/tai/brains/pccAccount';
import { setInsightsTransportForTests, type InsightsSummary } from '../../src/utils/tai/insights/client';
import { REPLAY_TURNS, type ReplayResult } from '../../src/utils/tai/telemetry/replay';
import { MISS_WORDS } from '../../scripts/probe/probes/replay-lib.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const DAY = 86_400_000, NOW = Date.UTC(2026, 10, 12);

const judgedFor = (t: (typeof REPLAY_TURNS)[number], over: Partial<ReplayResult['judged'][number]> = {}) => ({ id: t.id, conversation: t.conversation, act: t.act, found: 0, right: false, checks: [{ name: 'found', ok: false, why: MISS_WORDS.found }], ...over });
const result = (): ReplayResult => ({
  progress: { done: REPLAY_TURNS.length, total: REPLAY_TURNS.length, state: 'finished', part: 'replay', elapsedMs: 300_000 }, since: NOW, records: [], errandsCancelled: 0,
  judged: REPLAY_TURNS.map(t => t.id === 'b1' ? judgedFor(t, { found: 1, right: true, checks: [{ name: 'found', ok: true, why: '' }, { name: 'has', ok: true, why: '' }] })
    : t.id === 'a3' ? judgedFor(t, { found: 1, right: false, checks: [{ name: 'found', ok: true, why: '' }, { name: 'noLookup', ok: false, why: MISS_WORDS.noLookup }] })
    : judgedFor(t)),
});
const ID_WORDS = /\b(a1|a3|b1|k1|conversation-replay|replay-lib|noLookup)\b/;

const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const click = async (el: Element | null) => { assert.ok(el, 'the element to click exists'); await act(async () => { (el as HTMLElement).click(); await settle(); }); };
const mountNode = async (node: React.ReactNode) => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(node); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};

await provesAsync({ ...C, id: 'v6887.s1.replay.results_stat_and_each_sentence_popover', sourceRef: 'src/components/insights/ConversationReplay.tsx ReplayResults, ReplayList' }, async () => {
  const m = await mountNode(<ReplayResults result={result()} />);
  try {
    const root = q(m.host, '[data-sk-replay-result]')!;
    assert.match(root.textContent ?? '', /1 of 30/, 'the Stat reads how many sentences she got right out of 30');
    assert.equal(REPLAY_TURNS.length, 30, 'the replay is 30 sentences (v6.8.8.8 D3 added o1, o2)');
    assert.ok(q(m.host, '[data-sk-replay-export]'), 'Export sits beside the Stat');
    assert.equal(document.querySelector('[data-sk-replay-list]'), null, 'the list is not on the page until Ty opens it');
    await click(q(m.host, '.ui-detail-pill'));
    const list = document.querySelector('[data-sk-replay-list]') as HTMLElement | null;
    assert.ok(list, 'clicking "Each sentence" opens the list');
    const heads = [...list!.querySelectorAll('h4')].map(h => h.textContent);
    assert.deepEqual(heads, Array.from({ length: new Set(REPLAY_TURNS.map(t => t.conversation)).size }, (_, i) => `Conversation ${i + 1}`), 'conversations are numbered as they ran');
    const rows = [...list!.querySelectorAll('[data-sk-replay-row]')];
    assert.equal(rows.length, REPLAY_TURNS.length, 'every sentence is listed');
    const pass = rows.find(r => (r.textContent ?? '').includes('What is the tallest mountain in Europe?'))!;
    assert.equal(pass.getAttribute('data-sk-replay-row'), 'pass', 'the answered sentence is a pass');
    assert.match(pass.textContent ?? '', /Pass/, 'it carries a Pass badge');
    assert.ok(!/Miss/.test(pass.textContent ?? ''), 'a pass has no Miss badge');
    assert.equal(pass.querySelector('[data-sk-replay-why]'), null, 'a pass shows no reason');
    const miss = rows.find(r => (r.textContent ?? '').includes('What do you know about me?'))!;
    assert.match(miss.textContent ?? '', /Miss/, 'the other sentence carries a Miss badge');
    assert.equal(miss.querySelector('[data-sk-replay-why]')?.textContent, 'searched the web when she should not have', 'a miss gives its reason in words');
    assert.equal(list!.querySelectorAll('[data-sk-replay-why]').length, REPLAY_TURNS.length - 1, 'the not-found sentences each say why, the pass does not');
    assert.ok(!ID_WORDS.test(`${root.textContent}${list!.textContent}`), 'no internal id or check name shows in the rendered text');
  } finally { await m.unmount(); document.querySelectorAll('.ui-detail-popover').forEach(e => e.remove()); }
});

await provesAsync({ ...C, id: 'v6887.s1.replay.state_line_words', sourceRef: 'src/components/insights/ConversationReplay.tsx replayStateLine' }, async () => {
  // v6.8.8.9 s3 (0.2): a replay is silent by default; its line is read from the code (replayLine), the spoken run's line is as it was.
  assert.equal(replayStateLine(null, false), `Conversation replay: ${replayLine(true)}.`, 'idle line says what a run costs (silent by default)');
  assert.equal(replayStateLine(null, false, false), 'Conversation replay: about 8 minutes · she speaks each answer.', 'a spoken run says what it costs');
  assert.match(replayStateLine(null, true), /starting/i, 'pressed but no progress yet reads as starting');
  assert.match(replayStateLine({ done: 2, total: 24, state: 'running', part: 'replay' }, true), /sentence 3 of 24/, 'running reads the sentence now being said');
  assert.match(replayStateLine({ done: 24, total: 24, state: 'finished', part: 'replay', elapsedMs: 300_000 }, false), /done: 24 of 24 sentences said\. It took 5\.0 minutes\./, 'finished says how many and how long');
  assert.match(replayStateLine({ done: 24, total: 24, state: 'finished', part: 'replay' }, true), /reading her answers/, 'finished but still judging says so');
  assert.match(replayStateLine({ done: 5, total: 24, state: 'stopped', part: 'replay' }, false), /stopped after 5 of 24 sentences/, 'stopped says how far it got');
});

// ── on the Check-up ───────────────────────────────────────────────────────────────────────────────────────────────
const summary = (): InsightsSummary => ({
  generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 },
  lastCheckup: { runId: 'r2', at: NOW - DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }],
  skills: [],
});
setPccAccountTransportForTests(((async (url: string) => ({ ok: true, status: 200, json: async () => ({ allowed: true, why: null, line: 'Plenty left.' }) }) as Response)) as typeof fetch);
setInsightsTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher', '');
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: true, firstRun: false, running: null });
  if (path === '/tai/evals/list') return ok({ subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [] });
  return { ok: false, status: 404, json: async () => ({}) } as Response;
}) as typeof fetch);

await provesAsync({ ...C, id: 'v6887.s1.replay.button_in_checkup_row_and_idle_line', sourceRef: 'src/components/insights/ConversationReplay.tsx ReplayTrialCard' }, async () => {
  void summary;
  const m = await mountNode(<ReplayTrialCard />);
  try {
    const btn = q(m.host, '[data-sk-replay-start]');
    assert.ok(btn, 'the Conversation replay button is on the trial card');
    assert.equal((btn!.textContent ?? '').trim(), 'Conversation replay', 'the button says what it is');
    assert.equal(btn!.closest('[data-sk-check-row]'), q(m.host, '[data-sk-check-row="replay"]'), 'it sits in the replay\'s own row (v6.8.8.7 s4 M1; it was in the quick check-up\'s button row)');
    assert.equal((btn as HTMLButtonElement).disabled, false, 'it is ready while nothing else runs');
    assert.equal(q(m.host, '[data-sk-replay-state]')?.textContent, `Conversation replay: ${replayLine(true)}.`, 'the idle line is shown (silent by default, v6.8.8.9 s3)');
    assert.equal(q(m.host, '[data-sk-replay-result]'), null, 'no result before a run');
  } finally { await m.unmount(); }
});

setPccAccountTransportForTests(null); resetPccAccountForTests();
finishEvidenceSuite('v6887-s1-replay-list');
