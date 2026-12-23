// v6.8.8.11 session 5, Gate C4 mounted (Ty 12-22): the real TIA › Check-up page over scripted launcher routes and a stand-in replay.
// The run is LocAI's, not the page's: unmounting the page or changing its view ends nothing, her mark keeps its line, level and Stop,
// and coming back shows where the run is and then its result. Spoken is off unless turned on. The Scoreboard cards only the brains
// with numbers, says "What this means" only in an opened skill, gives each result card its own Export CSV, and holds the read ideas
// that stood on Today. Each Lab area mounts its panel; the two memory settings call the memory routes. No network, no model, $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TiaCheckup } from '../../src/pages/TiaCheckup';
import { TaiToday } from '../../src/components/TaiToday';
import { BannerSlot } from '../../src/components/TipsSlot';
import { checkRunner } from '../../src/utils/tai/insights/checkRunStore';
import { setInsightsTransportForTests } from '../../src/utils/tai/insights/client';
import { setTelemetryTransportForTests } from '../../src/utils/tai/telemetry/client';
import { setPccAccountTransportForTests } from '../../src/utils/tai/brains/pccAccount';
import { setSleepTransportForTests } from '../../src/utils/tai/sleep/client';
import { setMemoryTransportForTests } from '../../src/utils/tai/memory/client';
import { loadLabView, requestLabView, saveLabView } from '../../src/utils/tai/insights/labNav';
import { backgroundMark, resetBackgroundForTests } from '../../src/utils/tai/jobs/background';
import { localBrainId } from '../../src/utils/tai/brains/brainList';
import { LOCAL_MODEL_PROFILES } from '../../src/utils/tai/localModels';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

const domWindow = document.defaultView!;
Object.assign(globalThis, { HTMLElement: domWindow.HTMLElement, Element: domWindow.Element, Node: domWindow.Node });
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const settle = (ms = 25) => new Promise(r => setTimeout(r, ms));
const tick = async (ms?: number) => { await act(async () => { await settle(ms); }); };
/** Waits for a condition, not for a length of time. */
const until = async (ok: () => boolean, what: string) => { for (let i = 0; i < 600; i++) { if (ok()) return; await tick(3); } assert.fail(`never happened: ${what}`); };
const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const qa = (sel: string) => [...document.querySelectorAll(sel)] as HTMLElement[];
const click = async (sel: string) => { await until(() => !!q(sel), sel); await act(async () => { q(sel)!.click(); await settle(); }); };
const byText = (sel: string, text: string) => qa(sel).find(e => e.textContent === text)!;
const press = async (el: HTMLElement) => { assert.ok(el); await act(async () => { el.click(); await settle(); }); };

/* ── the launcher, scripted ── */
const NOW = Date.UTC(2026, 10, 13, 12), DAY = 86_400_000, profile = LOCAL_MODEL_PROFILES[0]!;
const skillRun = { runId: 'old', at: NOW - 45 * DAY, size: 'quick', engine: 'apple-evaluations', judge: null, samples: 10, passed: 6, graded: {}, osBuild: '27A100', failures: [{ id: 'f1', input: 'what is the weather', expected: 'weather', actual: 'quick-fact', grade: 'wrong' }] };
const speed = (turns: number) => ({ turns, lastUsed: turns ? NOW : null, firstWordsMs: [], wordsPerSecond: [], wholeTurnMs: [] });
const summary = { generatedAt: NOW, range: '7d', since: NOW - 7 * DAY, turns: 4, byIntent: {}, retentionDays: 90,
  models: { apple: speed(4), qwen: speed(0) }, routing: { apple: 4, appleAssisted: 0, qwen: 0, web: 0, cloud: 0, none: 0 },
  lastCheckup: { runId: 'old', at: NOW - 45 * DAY, size: 'quick', osBuild: '27A100', graded: {}, skills: 1 }, hardware: [],
  skills: [{ skillId: 'routing-accuracy', subject: 'router-apple', runs: [skillRun] }] };
const LIST = { subjects: { apple: 'Apple' }, estimates: { quick: 60_000, full: 600_000 }, localModels: [{ key: profile.key, label: profile.label }],
  skills: [{ id: 'routing-accuracy', name: "Understands what you're asking", subjects: ['apple', 'qwen'], judged: false, samples: 4, quickMs: 1000, fullMs: 2000 }] };
let checkState = 'running', checkDone = 0, summaryReads = 0;
const posts: string[] = [], exports_: string[] = [];
const progress = () => ({ runId: 'r1', state: checkState, size: 'quick', engine: 'fixture', done: checkDone, total: 4, startedAt: 1000,
  ...(checkState === 'done' ? { results: [{ skillId: 'routing-accuracy', subject: 'apple', passed: 3, samples: 4 }] } : {}) });
const insights = (async (input: string, init?: RequestInit) => {
  const u = new URL(String(input), 'http://x'), path = u.pathname.replace('/launcher', '');
  if (init?.method === 'POST') posts.push(path);
  if (path === '/tai/insights/summary') { summaryReads++; return Response.json(summary); }
  if (path === '/tai/insights/health') return Response.json({ at: NOW, memoryPressure: 'normal', thermalState: 'nominal', lowPowerMode: false, totalMemBytes: 1, freeMemBytes: 1, otherBytes: 0, processes: {} });
  if (path === '/tai/evals/status') return Response.json({ engine: 'fixture', ready: true, firstRun: false, running: null, last: null, failed: null });
  if (path === '/tai/evals/list') return Response.json(LIST);
  if (path === '/tai/evals/run') { checkState = 'running'; checkDone = 0; return Response.json(progress()); }
  if (path === '/tai/evals/progress') return Response.json(progress());
  if (path === '/tai/evals/cancel') { checkState = 'cancelled'; return Response.json({ cancelled: true }); }
  return Response.json({ error: 'not in this fixture' }, { status: 404 });
}) as typeof fetch;
const telemetry = (async (input: string) => {
  const u = String(input);
  if (u.includes('export')) { exports_.push(u); return new Response('a,b'); }
  if (!u.includes('/turns')) return Response.json({ error: 'not in this fixture' }, { status: 404 });
  return Response.json({ turns: [{ at: NOW, answeredBy: 'apple', stages: { turnStart: 0, brainFirstToken: 900 } }] });
}) as typeof fetch;
const allKinds = ['open_app', 'media', 'play', 'timer', 'shortcut', 'browser', 'calendar_event', 'reminder'];
const week = { sentences: 200, none: { n: 150, falseStarts: 0 }, byKind: Object.fromEntries(allKinds.map(k => [k, { right: 25, wrong: 0, falseStarts: 0, missed: 0 }])) };
setInsightsTransportForTests(insights);
setTelemetryTransportForTests(telemetry);
setPccAccountTransportForTests((async () => Response.json({ allowed: true, why: null, line: 'Plenty left.', routes: {} })) as typeof fetch);
setSleepTransportForTests((async (input: string) => (String(input).endsWith('read-score') ? Response.json({ week, perNight: 20, wired: true }) : Response.json({ error: 'no' }, { status: 404 }))) as typeof fetch);
globalThis.fetch = insights;

/* ── the replay, a stand-in that waits to be told ── */
const asked: Array<{ silent?: boolean; signal?: AbortSignal; progress: (p: unknown) => void }> = [];
let finishReplay: () => void = () => undefined, seated = 0;
checkRunner.setDeps({ everyMs: 100, seat: () => { seated++; return () => { seated--; }; }, hold: async () => ({ held: true, release: async () => undefined }),
  runReplay: (async (o: { silent?: boolean; signal: AbortSignal; onProgress: (p: unknown) => void }) => {
    asked.push({ silent: o.silent, signal: o.signal, progress: o.onProgress });
    await new Promise<void>(res => { finishReplay = res; o.signal.addEventListener('abort', () => res(), { once: true }); });
    return { progress: { done: 30, total: 30, state: o.signal.aborted ? 'stopped' : 'finished' }, since: NOW, records: [], judged: [{ id: 'a', right: true }, { id: 'b', right: false, reasons: [] }],
      runLine: 'This run: stand-in', runSeat: { brain: 'qwen', name: 'Qwen', model: null, usdEach: null }, allowance: null, notScored: [] };
  }) as never });

async function mountPage() {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<><BannerSlot /><TiaCheckup active /></>); await settle(60); });
  return async () => { await act(async () => root.unmount()); host.remove(); };
}
const fresh = async () => { localStorage.clear(); checkRunner.reset(); resetBackgroundForTests(); asked.length = 0; posts.length = 0; exports_.length = 0; checkState = 'running'; checkDone = 0; return mountPage(); };
const card = () => q('[data-ins-check-run]')?.getAttribute('data-ins-check-run');
const view = () => q('[data-ins-lens]')!.getAttribute('data-ins-tab');
const tab = (id: string) => click(`[data-ins-tab-button="${id}"]`);
const area = async (label: string) => { await press(byText('[role="tablist"][aria-label="Lab"] [role="tab"]', label)); };
const pickReplay = async () => { await click('[data-ins-check="replay"]'); await click(`[data-ins-check-brain="${localBrainId(profile.key)}"]`); };
const startReplay = async () => { await pickReplay(); await click('[data-ins-check-start]'); await until(() => asked.length > 0 && !!backgroundMark('checkup-running'), 'the replay started'); };

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.a_replay_outlives_the_page_keeps_its_mark_and_is_there_on_return', sourceRef: 'insights/checkRunStore.ts checkRunner; useCheckRun.ts; TaiModelsLens' }, async () => {
  let drop = await fresh();
  await startReplay();
  await drop();
  assert.equal(document.querySelector('[data-ins-check-run]'), null, 'the whole page is gone');
  assert.equal(asked[0]!.signal!.aborted, false, 'and the run goes on'); assert.equal(checkRunner.get().running, true); assert.equal(seated, 1, 'its brain still seated');
  await act(async () => { asked[0]!.progress({ state: 'running', done: 15, total: 30 }); });
  assert.match(backgroundMark('checkup-running')!.line, /sentence 16 of 30/, 'her mark moves'); assert.equal(backgroundMark('checkup-running')!.level, 0.5); assert.equal(typeof backgroundMark('checkup-running')!.cancel, 'function');
  drop = await mountPage();
  try {
    assert.equal(card(), 'running'); assert.match(q('[data-ins-check-line]')!.textContent!, /sentence 16 of 30/, 'where it is');
    assert.equal(asked.length, 1, 'not started again');
    const before = summaryReads;
    await act(async () => { finishReplay(); }); await until(() => !checkRunner.get().running, 'finished');
    await until(() => summaryReads > before, 'the numbers are read again when it ends on the page');
    assert.ok(q('[data-sk-run-row][data-sk-run-check="replay"]'), 'its result card'); assert.equal(backgroundMark('checkup-running'), null); assert.equal(seated, 0);

    // Ended while he was away: the card is there on return, the numbers read again.
    await click('[data-ins-check-start]'); await until(() => asked.length === 2, 'a second run');
    await drop(); await act(async () => { finishReplay(); }); await until(() => !checkRunner.get().running, 'finished away');
    const away = summaryReads;
    drop = await mountPage();
    assert.ok(summaryReads > away, 'read again'); assert.equal(card(), 'idle'); assert.ok(q('[data-sk-run-check="replay"]'));
    assert.match(q('[data-ins-check-done]')!.textContent!, /finished · 1 \/ 2 passed/);
  } finally { await drop(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.her_marks_stop_ends_a_run_with_no_page_open', sourceRef: 'checkRunStore.ts mark → stop' }, async () => {
  const drop = await fresh();
  await startReplay(); await drop();
  await act(async () => { backgroundMark('checkup-running')!.cancel!(); }); await until(() => !checkRunner.get().running, 'stopped');
  assert.equal(asked[0]!.signal!.aborted, true); assert.equal(checkRunner.get().runs[0]!.state, 'stopped'); assert.equal(backgroundMark('checkup-running'), null);
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.a_check_up_outlives_the_page_and_the_other_views_show_only_a_strip', sourceRef: 'checkRunStore.ts follow; CheckRunCard.tsx CheckRunStrip' }, async () => {
  let drop = await fresh();
  await click('[data-ins-check-brain="apple"]'); await click('[data-ins-check-start]'); await until(() => !!backgroundMark('checkup-running'), 'marked');
  assert.equal(q('[data-ins-check-spoken]'), null, 'a check-up has no answers to speak');
  await drop();
  checkDone = 2; await until(() => backgroundMark('checkup-running')?.level === 0.5, 'followed with no page');
  assert.match(backgroundMark('checkup-running')!.line, /2 of 4 questions/);
  drop = await mountPage();
  try {
    assert.equal(card(), 'running');
    await tab('health'); await until(() => !!q('[data-ins-health]'), 'System & Spend');
    assert.equal(q('[data-ins-check-run]'), null, 'no big card here'); assert.match(q('[data-ins-check-strip]')!.textContent!, /2 of 4 questions/);
    assert.ok(q('[data-ins-families]'), 'every brain side by side is here');
    await tab('lab'); await until(() => !!q('[data-ins-lab]'), 'the Lab');
    assert.equal(q('[data-ins-check-run]'), null); assert.ok(q('[data-ins-check-strip-stop]'));
    assert.equal(q('[data-sk-replay-start]') ? (q('[data-sk-replay-start]') as HTMLButtonElement).disabled : false, true, 'the Workbench trial waits');
    assert.equal(posts.filter(p => p === '/tai/evals/cancel').length, 0, 'nothing ended it'); assert.equal(checkRunner.get().running, true);
    await click('[data-ins-check-strip-stop]'); await until(() => !checkRunner.get().running, 'stopped from the strip');
    assert.equal(posts.filter(p => p === '/tai/evals/cancel').length, 1); assert.equal(q('[data-ins-check-strip]'), null, 'no strip when none runs');
    // and the other way round: while the trial runs, Start begins no check
    let signal: AbortSignal | undefined;
    await act(async () => { checkRunner.beginTrial((async (o: { signal: AbortSignal }) => { signal = o.signal; await new Promise<void>(res => o.signal.addEventListener('abort', () => res(), { once: true })); return { progress: { state: 'stopped', done: 0, total: 1 } }; }) as never, false); });
    await tab('scoreboard'); const runsBefore = posts.filter(p => p === '/tai/evals/run').length;
    await click('[data-ins-check-brain="apple"]'); const start = q('[data-ins-check-start]') as HTMLButtonElement; if (!start.disabled) await press(start);
    assert.equal(posts.filter(p => p === '/tai/evals/run').length, runsBefore, 'two runs never overlap'); assert.equal(signal!.aborted, false);
    await act(async () => { checkRunner.stopTrial(); await settle(); });
  } finally { await drop(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.spoken_is_off_until_turned_on', sourceRef: 'CheckRunCard.tsx data-ins-check-spoken; ConversationReplay.tsx data-sk-replay-spoken' }, async () => {
  const drop = await fresh();
  try {
    assert.equal(q('[data-ins-check-spoken]'), null, 'only the replay has answers to speak');
    await startReplay(); assert.equal(asked[0]!.silent, true, 'off by default');
    await act(async () => { finishReplay(); }); await until(() => !checkRunner.get().running, 'done');
    assert.equal(q('[data-ins-check-spoken]')!.getAttribute('data-ins-check-spoken'), 'off');
    await click('[data-ins-check-spoken]'); assert.equal(q('[data-ins-check-spoken]')!.getAttribute('data-ins-check-spoken'), 'on');
    await click('[data-ins-check-start]'); await until(() => asked.length === 2, 'again'); assert.equal(asked[1]!.silent, false);
    await act(async () => { finishReplay(); }); await until(() => !checkRunner.get().running, 'done');
    await click('[data-ins-check="quick"]'); assert.equal(q('[data-ins-check-spoken]'), null);
    await tab('lab'); await until(() => !!q('[data-sk-replay-spoken]'), 'the trial');
    assert.equal(q('[data-sk-replay-spoken]')!.getAttribute('data-sk-replay-spoken'), 'off', 'the trial has its own, off');
    await click('[data-sk-replay-spoken]'); assert.equal(checkRunner.get().trial.spoken, true);
  } finally { await drop(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.the_scoreboard_cards_brains_with_numbers_and_each_result_has_its_export', sourceRef: 'InsightsScoreboard.tsx; InsightsSkills.tsx; CheckResults.tsx RunCard' }, async () => {
  const drop = await fresh();
  try {
    await until(() => !!q('[data-ins-brain-strip]') && !!q('[data-ins-skills]'), 'the Scoreboard');
    await until(() => qa('[data-ins-brain-card]').length > 0, 'cards');
    assert.deepEqual(qa('[data-ins-brain-card]').map(c => c.getAttribute('data-ins-brain-card')), ['apple'], 'only the brain with numbers gets a card');
    assert.match(q('[data-ins-brains-quiet]')!.textContent!, /^Nothing in this period: .*Private cloud.*\.$/); assert.ok(q('[data-ins-brains-quiet]')!.textContent!.includes(profile.label.split(' ')[0]!), 'the others, by name, in one line');
    assert.match(q('[data-sk-due]')!.textContent!, /45 days ago/);
    assert.equal(qa('[data-ins-why]').length, 0, 'no "What this means" on the page');
    await press(q('[data-sk-detail="routing-accuracy"] button')!);
    assert.equal(qa('[data-ins-why]').length, 1, 'once, in the opened skill'); assert.ok(q('[data-sk-failure="f1"]'), 'with what she missed');
    await until(() => !!q('[data-tai-today-read-ideas]'), 'the read ideas are here');

    await click('[data-ins-check-brain="apple"]'); await click('[data-ins-check-start]'); await until(() => !!backgroundMark('checkup-running'), 'running');
    checkDone = 4; checkState = 'done'; await until(() => !checkRunner.get().running, 'done');
    await startReplay(); await act(async () => { finishReplay(); }); await until(() => !checkRunner.get().running, 'replay done');
    assert.equal(qa('[data-sk-run-row]').length, 2, 'one card per run');
    const done = q('[data-ins-check-run]')!.textContent!;
    assert.ok(!done.includes('Export'), "the run card's finish line has no export");
    await click('[data-sk-export-checkup="r1"]'); await until(() => exports_.length === 1, 'the check-up export is asked for'); assert.match(exports_[0]!, /r1/);
    const downloads = (globalThis as unknown as { __v64downloads: string[] }).__v64downloads;
    await click(`[data-sk-export-replay="${localBrainId(profile.key)}"]`);
    assert.ok(downloads.some(n => /^locai-tia-replay-.*\.csv$/.test(n)), `the replay's CSV: ${downloads.join(', ')}`);
  } finally { await drop(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.today_no_longer_holds_the_read_ideas', sourceRef: 'TaiToday.tsx (TaiReadIdeas moved to InsightsScoreboard)' }, async () => {
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  await act(async () => { root.render(<TaiToday />); await settle(120); });
  try { assert.ok(host.textContent!.length > 0, 'Today is drawn'); assert.equal(host.querySelector('[data-tai-today-read-ideas]'), null); }
  finally { await act(async () => root.unmount()); host.remove(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.each_lab_area_mounts_its_panel_and_the_memory_settings_call_the_memory_routes', sourceRef: 'InsightsLab.tsx, MemoryTuning; pages/TiaCheckup.tsx' }, async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  setMemoryTransportForTests((async (input: string, init?: RequestInit) => {
    if (init?.method === 'POST') sent.push({ path: String(input), body: JSON.parse(String(init.body)) });
    return Response.json({ manifest: { embedding: { backend: 'apple-nl', model: 'x' } }, pending: 0, probeAging: true });
  }) as typeof fetch);
  localStorage.clear(); checkRunner.reset(); saveLabView({ lens: 'governor', tab: 'scoreboard', governorTab: 'cases' });
  const drop = await mountPage();
  try {
    assert.equal(view(), 'scoreboard');
    assert.equal(loadLabView().governorTab, 'cases', "the Governor's saved tab survives Check-up saving its own view"); assert.equal(loadLabView().lens, 'tai');
    await act(async () => { requestLabView({ lens: 'tai', tab: 'skills' }); await settle(); }); assert.equal(view(), 'scoreboard', 'asking for skills works');
    await tab('lab');
    const panels: Array<[string, string]> = [['Workbench', '[data-wb-replay-trial]'], ['Routing', '[data-ins-routing]'], ['Turns', '[data-turns-refresh]'], ['Mac acceptance', '[data-ins-acceptance]'], ['Stalls', '[data-ins-stalls]'], ['Memory tuning', '[data-lab-memory]']];
    for (const [label, sel] of panels) { await area(label); await until(() => !!q(sel), label); assert.equal(qa('[data-ins-lab]').length, 1); }
    await area('Mac acceptance'); assert.ok(q('[data-ins-health-model-tests]'), 'the model tests are with acceptance');
    await until(() => !!q('[data-ins-acceptance] [data-acceptance]'), 'the acceptance checks'); assert.equal(q('[data-acceptance] select'), null, 'no native select');
    await act(async () => { requestLabView('turns'); await settle(); }); assert.equal(view(), 'lab'); assert.equal(q('[data-ins-lab]')!.getAttribute('data-ins-lab'), 'turns', 'an old link opens its area');
    await area('Memory tuning'); await until(() => !!q('[data-lab-memory]'), 'memory');
    await press(byText('[data-lab-memory] [role="radio"]', 'Keywords only'));
    await click('[data-tai-probe-aging]');
    assert.deepEqual(sent, [{ path: '/launcher/tai/memory/backend', body: { backend: 'keyword' } }, { path: '/launcher/tai/memory/probe-aging', body: { allowed: false } }]);
  } finally { await drop(); setMemoryTransportForTests(null); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.leaving_while_the_summary_is_still_arriving_draws_nothing_from_nothing', sourceRef: 'TaiModelsLens.tsx summary effect; insights/client.ts readAnswer' }, async () => {
  localStorage.clear(); checkRunner.reset(); resetBackgroundForTests();
  const bodies: Array<{ signal: AbortSignal; fail: (e: Error) => void; finish: () => void }> = [];
  let pending = true;
  setInsightsTransportForTests((async (input: string, init?: RequestInit) => {
    if (!pending || !String(input).includes('/tai/insights/summary')) return insights(input, init);
    let body!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({ start(c) { body = c; c.enqueue(new TextEncoder().encode('{"generatedAt":')); } });
    bodies.push({ signal: init!.signal!, fail: e => body.error(e), finish: () => { body.enqueue(new TextEncoder().encode('0}')); body.close(); } });
    return new Response(stream);
  }) as typeof fetch);
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  const show = async (active: boolean) => { await act(async () => { root.render(<TiaCheckup active={active} />); await settle(60); }); };
  const nothingDrawn = (what: string) => {
    assert.ok(q('[data-ins-lens]'), `${what}: the page stands`); assert.equal(q('[data-ins-overview]'), null, `${what}: no scoreboard from nothing`);
    assert.ok(host.textContent!.includes('Reading how TIA is doing'), `${what}: still only reading, no error`);
  };
  try {
    // He leaves, and the body then fails; he leaves again, and it then arrives whole but empty.
    for (const [i, end] of (['fail', 'finish'] as const).entries()) {
      await show(true); await until(() => bodies.length === i + 1, 'the summary is being read'); assert.equal(view(), 'scoreboard');
      await show(false); assert.equal(bodies[i]!.signal.aborted, true, 'leaving aborts the read');
      await act(async () => { if (end === 'fail') bodies[i]!.fail(new DOMException('This operation was aborted', 'AbortError')); else bodies[i]!.finish(); await settle(); });
      nothingDrawn(end);
    }
    pending = false; await show(true);
    await until(() => !!q('[data-ins-scoreboard] [data-ins-headline]'), 'the good summary is shown');
    // The body breaks with him still on the page: it is said, and nothing is drawn from it.
    pending = true; await show(false); await show(true); await until(() => bodies.length === 3, 'read again');
    await act(async () => { bodies[2]!.fail(new TypeError('terminated')); await settle(); });
    assert.ok(q('[data-ins-lens]'), 'the page stands'); assert.equal(q('[data-ins-overview]'), null); assert.match(host.textContent!, /terminated/);
  } finally { await act(async () => root.unmount()); host.remove(); setInsightsTransportForTests(insights); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.while_a_trial_runs_the_scoreboards_start_waits_and_says_why', sourceRef: 'CheckRunCard.tsx data-ins-check-start, data-ins-check-waits; useCheckRun.ts trialRuns' }, async () => {
  const drop = await fresh();
  const start = () => q('[data-ins-check-start]') as HTMLButtonElement;
  try {
    await click('[data-ins-check-brain="apple"]');
    await until(() => !!start() && !start().disabled, 'Start is ready'); assert.equal(q('[data-ins-check-waits]'), null);
    let end: () => void = () => undefined;
    await act(async () => { checkRunner.beginTrial((async () => { await new Promise<void>((_, rej) => { end = () => rej(new Error('over')); }); }) as never, false); await settle(); });
    assert.equal(checkRunner.get().trial.running, true);
    assert.equal(start().disabled, true); assert.match(q('[data-ins-check-waits]')!.textContent!, /One runs at a time/);
    await act(async () => { end(); await settle(); });
    assert.equal(checkRunner.get().trial.running, false);
    assert.equal(start().disabled, false); assert.equal(q('[data-ins-check-waits]'), null);
  } finally { await drop(); }
});

await provesAsync({ ...C, id: 'v68811.s5.c4.ui.while_a_check_runs_the_workbench_trial_waits_and_says_why', sourceRef: 'ConversationReplay.tsx ReplayTrialCard data-sk-replay-start, data-sk-replay-state' }, async () => {
  const drop = await fresh();
  const start = () => q('[data-wb-replay-trial] [data-sk-replay-start]') as HTMLButtonElement | null;
  const state = () => q('[data-sk-replay-state]')!.textContent!;
  try {
    await click('[data-ins-check-brain="apple"]'); await click('[data-ins-check-start]'); await until(() => checkRunner.get().running, 'a check runs');
    await tab('lab'); await area('Workbench'); await until(() => !!start(), 'the trial card');
    assert.equal(start()!.disabled, true); assert.match(state(), /A check from the Scoreboard is running/);
    checkDone = 4; checkState = 'done'; await until(() => !checkRunner.get().running, 'the check ends');
    await until(() => !start()!.disabled, 'the trial can start now'); assert.doesNotMatch(state(), /A check from the Scoreboard/);
  } finally { await drop(); }
});

checkRunner.reset();
finishEvidenceSuite('v68811-s5-gate-c4-ui');
