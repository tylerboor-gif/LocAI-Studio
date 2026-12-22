// v6.8.7.2 Gate 4 — Check-up's skills (v6.8.8.11 s5, Gate C4, rule 19: they stand on the Scoreboard, and a skill's columns, misses and
// one "What this means" open from its pill), mounted with the real tab props and a stubbed launcher.
// Behaviour only: what Ty reads before and after a click, why a skill dropped, and where a failure opens.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { InsightsScoreboard } from '../../src/components/insights/InsightsScoreboard';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
// v6.8.8.9 s9 (Gates K1, K4; rule 19): the run controls are the page's run card (the lens renders it above the tab with one run
// hook); the Scoreboard shows the results and the skills. Mounted here as the lens mounts them.
import { CheckRunCard } from '../../src/components/insights/CheckRunCard';
import { useCheckRun } from '../../src/components/insights/useCheckRun';
import { brainList } from '../../src/utils/tai/brains/brainList';
function SkillsPage(p: InsightsTabProps) { const run = useCheckRun(p.visible, brainList(), p.reload); return <><CheckRunCard run={run} /><InsightsScoreboard {...p} checkRun={run} /></>; }
import type { InsightsTabProps } from '../../src/components/insights/types';
import { setInsightsTransportForTests, type InsightsSummary, type SkillRun } from '../../src/utils/tai/insights/client';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: 'v6872.g4_insights_skills', evidence: 'production-mount' as const };
const settle = (ms = 30) => new Promise(r => setTimeout(r, ms));
const DAY = 86_400_000, NOW = Date.UTC(2026, 10, 12);

const run = (at: number, passed: number, samples: number, extra: Partial<SkillRun> = {}): SkillRun => ({ runId: `r${at}`, at, size: 'quick', engine: 'apple-evaluations', judge: null, samples, passed, graded: {}, osBuild: '27A100', failures: [], ...extra });
const summary = (o: { lastAt: number; osBuild?: string; agreement?: { agreed: number; rated: number } }): InsightsSummary & { judgeAgreement?: unknown } => ({
  generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 10, retentionDays: 30,
  models: { apple: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] }, qwen: { turns: 5, lastUsed: NOW, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] } },
  routing: { apple: 1, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 },
  lastCheckup: { runId: 'r2', at: o.lastAt, size: 'quick', osBuild: o.osBuild ?? '27A100', graded: {}, skills: 3 },
  hardware: [{ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: null, freeMemBytes: null, otherBytes: null, processes: {}, osBuild: '27A100' }],
  skills: [
    { skillId: 'routing-accuracy', subject: 'router-apple', runs: [
      run(NOW - DAY, 8, 10, { failures: [{ id: 'r06', input: 'what is the weather in Lisbon', expected: 'weather', actual: 'quick-fact', grade: 'wrong' }, { id: 'r07', input: 'play something calm', expected: 'music-studio', actual: 'unknown', grade: 'wrong' }] }),
      run(NOW - 3 * DAY, 9, 10)] },
    { skillId: 'fast-lane-quality', subject: 'apple', runs: [run(NOW - DAY, 19, 20, { judge: 'apple' })] },
    { skillId: 'fast-lane-quality', subject: 'qwen', runs: [run(NOW - DAY, 12, 20, { judge: 'apple' })] },
  ],
  ...(o.agreement ? { judgeAgreement: o.agreement } : {}),
});
const LIST = { subjects: {}, estimates: { quick: 120_000, full: 600_000 }, skills: [
  { id: 'routing-accuracy', name: "Understands what you're asking", subjects: ['router-apple', 'router-keywords'], judged: false, quickMs: 15000, fullMs: 70000 },
  { id: 'fast-lane-quality', name: 'Answers quick questions well', subjects: ['apple', 'qwen'], judged: true, quickMs: 25000, fullMs: 100000 },
] };

const calls: Array<{ path: string; method: string; body?: string }> = [];
let runningState: Record<string, unknown> | null = null;
setInsightsTransportForTests((async (url: string, init?: RequestInit) => {
  const path = String(url).replace('/launcher', ''); calls.push({ path, method: init?.method ?? 'GET', body: init?.body as string | undefined });
  const ok = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
  // the Scoreboard reads the macOS build from the live health reading
  if (path === '/tai/insights/health') return ok({ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, osBuild: '27A100', processes: {} });
  if (path === '/tai/evals/status') return ok({ engine: 'swift', ready: false, firstRun: true, running: null });
  if (path === '/tai/evals/list') return ok(LIST);
  if (path === '/tai/evals/run') { runningState = { runId: 'e1', state: 'running', size: JSON.parse(init!.body as string).size, engine: 'swift', preparing: true, done: 0 }; return ok(runningState); }
  if (path.startsWith('/tai/evals/progress')) return ok({ ...runningState, state: 'cancelled' });
  if (path === '/tai/evals/cancel') return ok({ cancelled: true });
  return { ok: false, status: 404, json: async () => ({}) } as Response;
}) as typeof fetch);

const opened: Array<[string, unknown]> = [];
const mount = async (s: InsightsSummary, over: Partial<InsightsTabProps> = {}) => {
  checkRunner.reset();
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const props: InsightsTabProps = { summary: s, error: null, reload: () => undefined, model: 'both', range: '7d', visible: true, open: (t, c) => { opened.push([t, c]); }, ...over };
  await act(async () => { root.render(<SkillsPage {...props} />); await settle(); });
  return { host, unmount: async () => { await act(async () => root.unmount()); host.remove(); } };
};
const q = (h: Element, sel: string) => h.querySelector(sel) as HTMLElement | null;
const text = (h: Element, sel: string) => q(h, sel)?.textContent ?? '';
/** A skill's detail, opened from its pill: the popover on the app shell. */
const detail = async (h: Element, skill: string) => { await click(q(h, `[data-sk-detail="${skill}"] button`)); const open = document.querySelectorAll('.ui-detail-popover'); assert.equal(open.length, 1, 'one detail open'); return open[0] as HTMLElement; };
const click = async (el: Element | null) => { assert.ok(el); await act(async () => { (el as HTMLElement).click(); await settle(); }); };

await provesAsync({ ...C, id: 'v6872.g4.skills.controls_estimate_before_click', sourceRef: 'src/components/insights/CheckRunCard.tsx, useCheckRun.ts (rewritten s9 K1)' }, async () => {
  const m = await mount(summary({ lastAt: NOW - DAY }));
  try {
    assert.match(text(m.host, '[data-ins-check-brain="all"] [data-ins-check-cost]'), /^about 2 minutes · 0 private-cloud calls · \$0$/, 'the quick check-up for every brain: its time before he clicks');
    assert.match(text(m.host, '[data-ins-check-brain="apple"] [data-ins-check-cost]'), /^about 1 minute · /);
    await click(q(m.host, '[data-ins-check="full"]')); assert.match(text(m.host, '[data-ins-check-brain="apple"] [data-ins-check-cost]'), /^about 3 minutes · /, 'and the full one\'s');
    await click(q(m.host, '[data-ins-check="quick"]')); await click(q(m.host, '[data-ins-check-brain="apple"]'));
    assert.match(text(m.host, '[data-sk-first]'), /first time only/i);
    assert.equal(calls.some(c => c.path === '/tai/evals/run'), false, 'nothing starts by itself');
    assert.equal(q(m.host, '[data-ins-check-stop]'), null);
    await click(q(m.host, '[data-ins-check-start]'));
    const posted = calls.find(c => c.path === '/tai/evals/run')!; assert.equal(JSON.parse(posted.body!).size, 'quick');
    assert.match(text(m.host, '[data-ins-check-line]'), /getting ready \(first time only\)/);
    assert.equal(q(m.host, '[data-ins-check-start]'), null, 'one run at a time: Start is Stop');
    await click(q(m.host, '[data-ins-check-stop]'));
    assert.ok(calls.some(c => c.path === '/tai/evals/cancel'), 'Stop cancels the run');
    assert.match(text(m.host, '[data-sk-run-row="apple"]'), /stopped/i);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.skills.apple_beside_qwen_and_keywords', sourceRef: 'src/components/insights/InsightsSkills.tsx on InsightsScoreboard.tsx' }, async () => {
  const m = await mount(summary({ lastAt: NOW - DAY }));
  try {
    assert.equal(m.host.querySelectorAll('[data-sk-skill="fast-lane-quality"] [data-sk-bar]').length, 2, 'both brains side by side on the card');
    const fast = await detail(m.host, 'fast-lane-quality');
    assert.equal(fast.querySelectorAll('[data-sk-col]').length, 2); assert.match(text(fast, '[data-sk-col="apple"]'), /95% right · 19 of 20/); assert.match(text(fast, '[data-sk-col="apple"]'), /Good/);
    assert.match(text(fast, '[data-sk-col="qwen"]'), /60% right/); assert.match(text(fast, '[data-sk-col="qwen"]'), /Struggling/);
    assert.match(text(fast, '[data-sk-col="apple"] [data-sk-engine]'), /Scored by Apple's Evaluations/);
    await click(q(document.body, '.ui-detail-popover button[aria-label^="Close"]'));
    const route = await detail(m.host, 'routing-accuracy');
    assert.match(text(route, '[data-sk-col="apple"]'), /Apple's decision/); assert.match(text(route, '[data-sk-col="apple"]'), /80% right/);
    assert.match(text(route, '[data-sk-col="keywords"]'), /Keyword fallback rules/); assert.match(text(route, '[data-sk-col="keywords"] [data-sk-engine]'), /Scored by LocAI's own checker/);
    assert.match(text(route, '[data-sk-col="keywords"] [data-sk-rate]'), /\d+(\.\d)?% right · \d+ of \d+ questions/, 'the keyword rules are scored in the browser');
    assert.equal(route.querySelector('[data-sk-col="qwen"]'), null, 'Qwen does not make the routing decision');
    assert.equal(q(route, '[data-sk-col="apple"] [role="img"]')!.getAttribute('aria-label'), 'Apple\'s decision across runs: 90% → 80% over 2 runs');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.skills.failures_open_in_workbench', sourceRef: 'src/components/insights/InsightsSkills.tsx on InsightsScoreboard.tsx' }, async () => {
  const m = await mount(summary({ lastAt: NOW - DAY }));
  try {
    const apple = q(await detail(m.host, 'routing-accuracy'), '[data-sk-col="apple"]')!;
    const fails = [...apple.querySelectorAll('[data-sk-failure]')]; assert.equal(fails.length, 2);
    // Why it missed is simply there, once the skill is open: no caret, nothing hidden, nothing to open.
    const box = q(apple, '[data-sk-failures="apple"]')!;
    assert.match(box.textContent ?? '', /Why it missed \(2\)/);
    assert.equal(box.querySelector('button.ui-disclosure-button'), null, 'no caret to open it');
    assert.equal(box.closest('[hidden]'), null, 'not inside a collapsed section');
    assert.equal(apple.querySelectorAll('[aria-expanded="false"]').length, 0, 'the card has no collapsed folds at all');
    const f = fails[0]; assert.match(f.textContent ?? '', /what is the weather in Lisbon/); assert.match(f.textContent ?? '', /What was expected/); assert.match(f.textContent ?? '', /weather/); assert.match(f.textContent ?? '', /What came back/); assert.match(f.textContent ?? '', /quick-fact/);
    await click(q(f, '[data-sk-open-workbench]'));
    assert.deepEqual(opened.at(-1), ['workbench', { prompt: 'what is the weather in Lisbon', expected: 'weather' }]);
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.skills.what_this_means_shown', sourceRef: 'src/components/insights/InsightsSkills.tsx on InsightsScoreboard.tsx' }, async () => {
  const m = await mount(summary({ lastAt: NOW - DAY }));
  try {
    assert.equal(document.querySelectorAll('[data-ins-why]').length, 0, 'not repeated down the page');
    const open = await detail(m.host, 'fast-lane-quality');
    assert.equal(open.querySelectorAll('[data-sk-col]').length, 2);
    const whys = open.querySelectorAll('[data-ins-why]'); assert.equal(whys.length, 1, 'said once for the skill, not once per brain');
    const why = whys[0] as HTMLElement;
    assert.match(why.textContent ?? '', /What this means/); assert.match(why.textContent ?? '', /Compared with/);
    assert.equal(why.closest('[hidden]'), null, 'visible, not folded away');
    assert.equal(open.querySelector('.ins-why .ui-disclosure-button'), null, 'no caret anywhere on it');
  } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.skills.judged_honesty_figure', sourceRef: 'src/components/insights/InsightsSkills.tsx on InsightsScoreboard.tsx' }, async () => {
  let m = await mount(summary({ lastAt: NOW - DAY }));
  try {
    const fast = await detail(m.host, 'fast-lane-quality');
    assert.match(text(fast, '[data-sk-judged]'), /Judged by Apple's model/); assert.equal(text(fast, '[data-sk-agreement]'), 'Not enough of your ratings yet');
    await click(q(document.body, '.ui-detail-popover button[aria-label^="Close"]'));
    assert.equal(q(await detail(m.host, 'routing-accuracy'), '[data-sk-judged]'), null, 'only judged skills carry the label');
  } finally { await m.unmount(); }
  m = await mount(summary({ lastAt: NOW - DAY, agreement: { agreed: 34, rated: 42 } }));
  try { assert.equal(text(await detail(m.host, 'fast-lane-quality'), '[data-sk-agreement]'), 'Agrees with your ratings 8 times in 10, from 42 rated turns'); } finally { await m.unmount(); }
});

await provesAsync({ ...C, id: 'v6872.g4.skills.checkup_due_notice', sourceRef: 'src/components/insights/InsightsSkills.tsx on InsightsScoreboard.tsx' }, async () => {
  let m = await mount(summary({ lastAt: NOW - DAY }));
  try { assert.equal(q(m.host, '[data-sk-due]'), null, 'a recent check-up on the same macOS is not nagged about'); } finally { await m.unmount(); }
  m = await mount(summary({ lastAt: NOW - 10 * DAY }));
  try { assert.match(text(m.host, '[data-sk-due]'), /10 days ago/); assert.ok(q(m.host, '[data-ins-check-start]')); } finally { await m.unmount(); }
  m = await mount(summary({ lastAt: NOW - DAY, osBuild: '27A050' }));
  try { assert.match(text(m.host, '[data-sk-due]'), /macOS changed since the last check-up/); } finally { await m.unmount(); }
  m = await mount(null as never, { summary: null, error: "LocAI isn't answering." });
  try { assert.match(m.host.textContent ?? '', /LocAI isn't answering/); assert.equal(q(m.host, '[data-sk-results]'), null, 'no results without a summary'); } finally { await m.unmount(); }
});

checkRunner.reset();
finishEvidenceSuite('v6872-insights-skills');
