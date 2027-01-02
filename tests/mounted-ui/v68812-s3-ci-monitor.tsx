// v6.8.8.12 session 3 (B2): Test Bench › GitHub Actions as a live monitor, on the real mounted ActionsRunner. Protects: a step reads by
// its own name (never a pinned action's commit) and GitHub's own steps fold away unless one failed; the list is asked again every
// twenty seconds while nothing is going and every five while something is, and not at all behind another page or tab; the run he
// watches says how far and how long, shows the step going right now, reads a log only when asked, and opens the failed job's by itself.
// v6.9 s3 (B3): the big clock is the time its job worked (a wait for a machine is said beside it), and with runs like it to go by the
// bar goes by time, of its size once the run has said it; it stops at 95 until GitHub says it ended, and with nothing to go by it counts
// steps (the launcher's half: tests/live-session/v69-s3-ci-benchmarks.ts).
// The launcher is stood in for at githubClient's transport and the clock is driven. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionsRunner, IDLE_POLL_MS, POLL_MS } from '../../src/components/ActionsRunner';
import { setGitHubTransportForTests, type ActionsStep } from '../../src/utils/githubClient';
import { clockWord, runProgress, stageSteps, stepTitle } from '../../src/utils/actionsRuns';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};

/* the real steps of sandbox-ci, as GitHub names them */
const CHECKOUT = 'Run actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683', NODE = 'Run actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020';
const INSTALL = 'Install locked dependencies (no provider/native postinstall)';
const NAMES = ['Set up job', CHECKOUT, 'Clean checkout (keeps only the built Swift apps)', 'Exact identity', "Runner disk (LocAI's leftovers and old caches)", NODE, INSTALL,
  'Python for the fixture tests (kept between runs)', "The branch's last sandbox runs (the lane's base, and failed tests run again)", 'Probe stage sandbox-ci (no post)', 'Keep the receipt and log',
  `Post ${NODE}`, `Post ${CHECKOUT}`, 'Complete job'];
const sha = (c: string) => c.repeat(40);
const T0 = Date.parse('2026-01-10T12:00:00Z');
const iso = (secAgo: number) => new Date(Date.now() - secAgo * 1000).toISOString();   /* the driven clock: see mock.timers below */
const step = (number: number, name: string, status: string, conclusion: string | null = null, from = 100, to: number | null = 50): ActionsStep =>
  ({ number, name, status, conclusion, startedAt: status === 'queued' ? null : iso(from), completedAt: status === 'completed' ? iso(to!) : null });
/** All of NAMES, the one at `at` going (or failed). */
const steps = (at: number, how: 'running' | 'failure' | 'success' = 'running') => NAMES.map((name, i) => how === 'success' || i < at ? step(i + 1, name, 'completed', 'success', 200 - i, 199 - i)
  : i === at ? (how === 'running' ? step(i + 1, name, 'in_progress', null, 62) : step(i + 1, name, 'completed', 'failure', 62, 60)) : step(i + 1, name, how === 'running' ? 'queued' : 'completed', how === 'running' ? null : 'skipped', 0, 0));
const job = (id: string, name: string, how: 'running' | 'failure' | 'success', at = 6) => ({ id, name, status: how === 'running' ? 'in_progress' : 'completed', conclusion: how === 'running' ? null : how, startedAt: iso(300), completedAt: how === 'running' ? null : iso(10), url: null, runner: 'locai-sandbox', steps: steps(at, how) });
const run = (id: string, status: string, conclusion: string | null, extra: Record<string, unknown> = {}) => ({ id, workflow: 'sandbox-ci.yml', name: 'x', title: `commit title ${id}`, branch: 'claude/work', sha: sha('a'), event: 'push', status, conclusion, number: 1, attempt: 1,
  createdAt: iso(722), startedAt: iso(722), updatedAt: iso(status === 'completed' ? 2 : 0), url: `https://github.com/x/y/actions/runs/${id}`, ...extra });

/* ── the stand-in launcher ── */
const gh = { runs: [] as ReturnType<typeof run>[], jobs: new Map<string, unknown[]>(), noLog: false, sent: [] as string[], history: [] as unknown[], pending: 0, plan: null as number | null };
setGitHubTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher/github/', ''); gh.sent.push(path);
  const value = (v: unknown) => new Response(JSON.stringify({ ok: true, value: v }));
  if (path.startsWith('actions/workflows')) return value([{ file: 'sandbox-ci.yml', title: 'Sandbox CI (self-hosted, NOT release)', dispatch: true, inputs: [] }]);
  if (path.startsWith('actions/runs?')) return value(gh.runs);
  if (path.startsWith('actions/benchmarks?')) return value({ runs: gh.history, pending: gh.pending });
  if (/^actions\/runs\/\d+\/plan$/.test(path)) return value(gh.plan === null ? { files: null, queue: null, serial: null, expectedMs: null, focus: null } : { files: gh.plan, queue: gh.plan, serial: 0, expectedMs: null, focus: false });
  const jobs = /^actions\/runs\/(\d+)\/jobs/.exec(path);
  if (jobs) return value(gh.jobs.get(jobs[1]!) ?? []);
  if (path.endsWith('/tail')) return gh.noLog ? new Response(JSON.stringify({ ok: false, error: 'GitHub has no log for this job yet.' }), { status: 404 }) : value({ lines: ['before', `tail of ${/jobs\/(\d+)/.exec(path)![1]}`] });
  return new Response(JSON.stringify({ ok: false, error: 'not expected' }), { status: 404 });
}) as never);
globalThis.fetch = (async (url: RequestInfo | URL) => { if (!String(url).includes('/repo/branches')) throw new Error(`no network: ${url}`); return new Response(JSON.stringify({ ok: true, current: 'claude/work', detached: false, branches: [{ name: 'claude/work', sha: sha('a'), local: true, github: true, at: 1 }] })); }) as typeof fetch;

mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: T0 });
const settle = () => act(async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); });
const tick = async (ms: number) => { await act(async () => { mock.timers.tick(ms); }); await settle(); };
const q = (s: string, root: ParentNode = document) => root.querySelector(s) as HTMLElement | null;
const qa = (s: string, root: ParentNode = document) => Array.from(root.querySelectorAll(s)) as HTMLElement[];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const fold = (el: Element) => q('.ui-disclosure-button', el)!;
const setHidden = async (hidden: boolean) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); await act(async () => { const e = document.createEvent('Event'); e.initEvent('visibilitychange', false, false); document.dispatchEvent(e); }); await settle(); };
const listReads = () => gh.sent.filter(s => s.startsWith('actions/runs?')).length;
const tails = () => gh.sent.filter(s => s.endsWith('/tail'));
const host = document.createElement('div'); document.querySelector('.app-shell')!.appendChild(host);
let root: ReturnType<typeof createRoot> | null = null;
const show = async (active = true, props: { pollMs?: number; idleMs?: number } = {}) => { await act(async () => { root!.render(<ActionsRunner active={active} {...props} />); }); await settle(); };
const mount = async (active = true, props: { pollMs?: number; idleMs?: number } = {}) => { if (root) await act(async () => root!.unmount()); root = createRoot(host); gh.sent.length = 0; await show(active, props); };
const reset = () => { gh.runs = []; gh.jobs.clear(); gh.noLog = false; gh.history = []; gh.pending = 0; gh.plan = null; };
/** A finished run as the launcher keeps it. */
const past = (id: string, seconds: number, files: number | null = 500, extra: Record<string, unknown> = {}) => ({ id, workflow: 'sandbox-ci.yml', event: 'push', attempt: 1, conclusion: 'success', createdAt: iso(90_000), jobMs: seconds * 1000, probeMs: null, files, focus: false, ...extra });
const planReads = () => gh.sent.filter(s => s.endsWith('/plan'));
const historyReads = () => gh.sent.filter(s => s.startsWith('actions/benchmarks?'));
const board = () => q('[data-actions-board]')!;
const meter = () => q('[role="progressbar"]', board())!;
const at = () => [meter().getAttribute('data-bar'), meter().getAttribute('aria-valuenow'), meter().getAttribute('aria-valuemax')];
const heroClock = () => q('[data-actions-hero] [data-run-time]')!.textContent;
const watch = () => q('[data-actions-watch]')!;
const state = () => q('[data-actions-runner]')!.getAttribute('data-polling');
const C = { claim: undefined as never, evidence: 'production-mount' as const };
const PURE = { claim: undefined as never, evidence: 'production-behavior' as const };

proves({ ...PURE, id: 'v68812.s3.monitor.clock_and_step_names', sourceRef: 'utils/actionsRuns clockWord, stepTitle' }, () => {
  assert.deepEqual([0, 58_000, 722_000, 3_792_000, -5].map(clockWord), ['0s', '58s', '12m 02s', '1h 03m 12s', '0s']);
  assert.deepEqual(NAMES.map(stepTitle), ['Set up job', 'Check out the code', 'Clean checkout', 'Exact identity', 'Runner disk', 'Set up Node', 'Install locked dependencies',
    'Python for the fixture tests', "The branch's last sandbox runs", 'Probe stage sandbox-ci', 'Keep the receipt and log', 'After: Set up Node', 'After: Check out the code', 'Complete job']);
  for (const n of NAMES) assert.doesNotMatch(stepTitle(n), /@|[0-9a-f]{12}/, n);
  assert.equal(stepTitle('Run softprops/action-gh-release@v2'), 'softprops/action-gh-release', 'an action it has no words for keeps its own name, not its version');
});

proves({ ...PURE, id: 'v68812.s3.monitor.githubs_own_steps_fold_unless_one_failed', sourceRef: 'utils/actionsRuns stageSteps, runProgress' }, () => {
  const all = steps(6), { real, around } = stageSteps(all);
  assert.deepEqual(around.map(s => s.name), ['Set up job', `Post ${NODE}`, `Post ${CHECKOUT}`, 'Complete job']);
  assert.deepEqual([...real, ...around].length, all.length);
  assert.equal(real.length, 10);
  const own = [step(1, 'Post the receipt', 'completed', 'success'), step(2, 'Upload', 'completed', 'success'), step(3, 'Post Upload', 'completed', 'success'), step(4, 'Complete job', 'completed', 'failure')];
  assert.deepEqual(stageSteps(own).real.map(s => s.name), ['Post the receipt', 'Upload', 'Complete job'], 'a workflow’s own "Post …" stays, and a failed one of GitHub’s');
  assert.deepEqual(stageSteps(own).around.map(s => s.name), ['Post Upload']);
  const jobs = [job('1', 'a', 'running'), job('2', 'b', 'success')];
  assert.deepEqual(runProgress(jobs as never), { done: 5 + 10, total: 20 });
  assert.deepEqual(runProgress([]), { done: 0, total: 0 });
});

await provesAsync({ ...C, id: 'v68812.s3.monitor.it_keeps_watching_20s_idle_5s_live_and_a_new_run_shows_by_itself', sourceRef: 'components/ActionsRunner polling; data-actions-watch' }, async () => {
  reset(); gh.runs = [run('1', 'completed', 'success')]; await mount();
  assert.equal(IDLE_POLL_MS, 20_000); assert.equal(POLL_MS, 5000);
  assert.equal(state(), 'idle'); assert.equal(watch().textContent, 'Watching · 20 s'); assert.equal(watch().getAttribute('data-actions-watch'), 'idle');
  const n = listReads(); await tick(IDLE_POLL_MS - 1); assert.equal(listReads(), n, 'not before the time');
  await tick(1); assert.equal(listReads(), n + 1, 'asked again though nothing is going');
  gh.runs = [run('2', 'in_progress', null), ...gh.runs]; gh.jobs.set('2', [job('20', 'sandbox-ci', 'running')]);
  await tick(IDLE_POLL_MS);
  assert.ok(q('[data-actions-run-row="2"]'), 'a pushed run appears by itself');
  assert.equal(state(), 'live'); assert.equal(watch().textContent, 'Watching · 5 s live'); assert.equal(watch().getAttribute('data-actions-watch'), 'live');
  const l = listReads(); await tick(POLL_MS); assert.equal(listReads(), l + 1); await tick(POLL_MS); assert.equal(listReads(), l + 2);
  gh.runs = [run('2', 'completed', 'success'), gh.runs[1]!];
  await tick(POLL_MS);
  assert.equal(state(), 'idle'); assert.equal(watch().textContent, 'Watching · 20 s');
  const e = listReads(); await tick(POLL_MS * 3); assert.equal(listReads(), e); await tick(POLL_MS); assert.equal(listReads(), e + 1);
  await mount(true, { pollMs: 100, idleMs: 700 });
  const s = listReads(); await tick(699); assert.equal(listReads(), s); await tick(1); assert.equal(listReads(), s + 1, 'the intervals are the page’s own');
});

await provesAsync({ ...C, id: 'v68812.s3.monitor.behind_another_page_or_tab_it_asks_nothing', sourceRef: 'components/ActionsRunner seen = active && !document.hidden' }, async () => {
  reset(); gh.runs = [run('1', 'completed', 'success')]; await mount(false);
  await tick(IDLE_POLL_MS * 3);
  assert.deepEqual(gh.sent, []); assert.equal(state(), 'no'); assert.equal(watch().textContent, 'Paused');
  await show(true); assert.ok(listReads() > 0); assert.equal(state(), 'idle');
  await setHidden(true);
  assert.equal(state(), 'no'); assert.equal(watch().textContent, 'Paused');
  const h = gh.sent.length; await tick(IDLE_POLL_MS * 3); assert.equal(gh.sent.length, h, 'hidden');
  await setHidden(false); assert.ok(gh.sent.length > h, 'read again on return'); assert.equal(state(), 'idle');
});

await provesAsync({ ...C, id: 'v68812.s3.monitor.the_run_he_watches_is_a_stage_of_its_own', sourceRef: 'components/ActionsRunner RunBoard hero' }, async () => {
  reset(); gh.runs = [run('3', 'in_progress', null)]; gh.jobs.set('3', [job('30', 'sandbox-ci', 'running')]); await mount();
  const hero = q('[data-actions-hero]')!;
  assert.ok(q('.gha-emblem.is-running .gha-ring', hero));
  assert.equal(q('h2', hero)!.textContent, 'Sandbox CI');
  assert.equal(q('.gha-hero-commit', hero)!.textContent, 'commit title 3');
  assert.deepEqual(qa('.gha-pill', hero).map(p => p.textContent), ['claude/work', 'aaaaaaa', 'waited 7 min 2 s in queue'], 'the run was made 722 s ago and its job began 300 s ago');
  const clock = () => q('[data-run-time]', hero)!.textContent;
  assert.equal(clock(), '5m 00s', 'the time its job has worked, not the time since the run was made'); await tick(1000); assert.equal(clock(), '5m 01s', 'it ticks');
  const bar = q('[role="progressbar"]', hero)!;
  assert.equal(bar.getAttribute('aria-valuenow'), '5'); assert.equal(bar.getAttribute('aria-valuemax'), '10'); assert.equal(bar.getAttribute('aria-valuemin'), '0');
  assert.match(bar.className, /is-sweeping/); assert.match(hero.textContent!, /5 of 10 steps/);
  assert.ok(q('[data-actions-cancel]', hero)); assert.ok(q('[data-actions-refresh]', hero));
  const link = qa('a', hero).find(a => a.textContent === 'On GitHub')!;
  assert.equal(link.getAttribute('href'), 'https://github.com/x/y/actions/runs/3');
  const b = listReads(); await click(q('[data-actions-refresh]')); assert.ok(listReads() > b);
  gh.runs = [run('3', 'completed', 'success')]; gh.jobs.set('3', [job('30', 'sandbox-ci', 'success')]);
  await click(q('[data-actions-refresh]'));
  const done = q('[data-actions-hero]')!;
  assert.ok(q('.gha-emblem.is-passed', done)); assert.equal(q('[data-actions-cancel]', done), null);
  const full = q('[role="progressbar"]', done)!;
  assert.equal(full.getAttribute('aria-valuenow'), full.getAttribute('aria-valuemax')); assert.doesNotMatch(full.className, /is-sweeping/);
  assert.equal(q('[data-running-now]'), null);
});

await provesAsync({ ...C, id: 'v68812.s3.monitor.running_now_with_a_log_only_when_asked', sourceRef: 'components/ActionsRunner RunningNow, LogTail, StepRow' }, async () => {
  reset(); gh.noLog = true; gh.runs = [run('4', 'in_progress', null)]; gh.jobs.set('4', [job('40', 'sandbox-ci', 'running')]); await mount();
  const now = q('[data-running-now]')!;
  assert.equal(now.getAttribute('data-running-now'), '7'); assert.equal(now.getAttribute('title'), INSTALL);
  assert.equal(q('strong', now)!.textContent, 'Install locked dependencies'); assert.match(now.textContent!, /Running now · sandbox-ci/);
  const clock = () => q('[data-step-clock]', now)!.textContent;
  const was = clock(); assert.equal(was, '1m 02s'); await tick(2000); assert.equal(clock(), '1m 04s');
  assert.deepEqual(tails(), [], 'no log until asked');
  await click(fold(q('[data-live-tail]', now)!));
  assert.deepEqual(tails(), ['actions/jobs/40/tail']);
  assert.match(q('[data-log-not-yet]')!.textContent!, /GitHub gives a job’s log out only when the job has ended\./);
  assert.equal(q('[data-log-tail]'), null); assert.ok(!qa('[role="alert"]', now).length, 'a refusal for a running job is not an error');
  await click(q('[data-log-again]')); assert.equal(tails().length, 2);
  gh.noLog = false; await click(q('[data-log-again]'));
  assert.match(q('[data-log-tail]')!.textContent!, /tail of 40/);

  const board = q('[data-actions-job="40"]')!, around = q('[data-actions-around]', board)!;
  assert.equal(around.getAttribute('data-actions-around'), '4');
  assert.equal(q('.ui-disclosure-title', around)!.textContent, 'Setup & cleanup (4)');
  const rows = () => qa('[data-step-look]', board);
  assert.equal(rows().length, 10, 'the folded ones are not drawn');
  const install = rows().find(r => r.getAttribute('title')!.startsWith(INSTALL))!;
  assert.equal(install.getAttribute('data-step-look'), 'running');
  assert.match(install.textContent!, /^.?Install locked dependencies \(Running\)/);
  assert.ok(rows().some(r => r.getAttribute('title')!.startsWith(CHECKOUT)), 'the whole name is the tooltip');
  assert.ok(rows().every(r => !/@[0-9a-f]{40}/.test(r.textContent!)));
  await click(fold(around));
  assert.equal(rows().length, 14);
  assert.match(around.textContent!, /After: Set up Node/);
});

await provesAsync({ ...C, id: 'v68812.s3.monitor.a_failed_run_opens_its_first_failed_jobs_log_by_itself', sourceRef: 'components/ActionsRunner JobBoard openTail' }, async () => {
  reset(); gh.runs = [run('5', 'completed', 'failure')];
  gh.jobs.set('5', [job('50', 'fine', 'success'), job('51', 'first', 'failure'), job('52', 'second', 'failure')]); await mount();
  assert.deepEqual(tails(), ['actions/jobs/51/tail']);
  assert.equal(q('.ui-disclosure-button', q('[data-actions-job="51"] [data-actions-tail]')!)!.getAttribute('aria-expanded'), 'true');
  assert.equal(q('.ui-disclosure-button', q('[data-actions-job="52"] [data-actions-tail]')!)!.getAttribute('aria-expanded'), 'false');
  assert.match(q('[data-actions-job="51"] [data-log-tail]')!.textContent!, /tail of 51/);
  assert.equal(q('[data-actions-job="50"] [data-actions-tail]'), null);
  assert.ok(q('.gha-emblem.is-failed')); assert.equal(q('[data-running-now]'), null);
  await click(fold(q('[data-actions-job="52"] [data-actions-tail]')!));
  assert.equal(tails().length, 2);
});

await provesAsync({ ...C, id: 'v69.s3.monitor.with_runs_like_it_the_bar_goes_by_time_and_stops_at_95', sourceRef: 'components/ActionsRunner RunBoard estimate, liveBarProgress, leftWords' }, async () => {
  reset(); gh.runs = [run('6', 'in_progress', null)]; gh.jobs.set('6', [job('60', 'sandbox-ci', 'running')]); gh.history = [past('901', 480), past('902', 540), past('903', 600)]; await mount();
  assert.deepEqual(at(), ['time', '56', '100'], '300 s of a usual 540 s');
  const left = () => q('[data-run-left]', board())!;
  assert.equal(left().textContent, 'About 3–5 min left'); assert.equal(left().getAttribute('data-run-left'), 'within');
  assert.equal(meter().getAttribute('aria-valuetext'), 'About 3–5 min left'); assert.match(meter().getAttribute('aria-label')!, /time, against runs like it/);
  assert.equal(q('[data-run-typical]', board())!.textContent, 'Typical 8–10 min · 3 runs'); assert.equal(q('[data-run-typical]', board())!.getAttribute('data-run-typical'), 'workflow');
  const eta = q('.gha-eta', board())!;
  assert.ok(eta.contains(left())); assert.match(eta.textContent!, /5 of 10 steps/, 'beside how many steps');
  await tick(1000); assert.equal(heroClock(), '5m 01s');
  await tick(5000); assert.deepEqual(at(), ['time', '57', '100'], 'it moves with the clock');
  await tick(294_000);
  assert.equal(heroClock(), '10m 00s'); assert.deepEqual(at(), ['time', '95', '100']); assert.equal(left().getAttribute('data-run-left'), 'within');
  await tick(120_000);
  assert.deepEqual(at(), ['time', '95', '100'], 'never full until GitHub says it ended');
  assert.equal(left().textContent, 'Taking longer than usual (+2m past 10m)'); assert.equal(left().getAttribute('data-run-left'), 'over'); assert.match(left().className, /is-over/);
  gh.runs = [run('6', 'completed', 'success')]; gh.jobs.set('6', [job('60', 'sandbox-ci', 'success')]);
  await click(q('[data-actions-refresh]'));
  assert.equal(at()[0], 'steps'); assert.equal(at()[1], at()[2]); assert.equal(q('[data-run-left]'), null); assert.equal(q('[data-run-typical]'), null);
});

await provesAsync({ ...C, id: 'v69.s3.monitor.with_nothing_to_go_by_it_counts_steps_as_before', sourceRef: 'components/ActionsRunner RunBoard (no estimate)' }, async () => {
  for (const history of [[], [past('901', 500)]]) {
    reset(); gh.runs = [run('6', 'in_progress', null)]; gh.jobs.set('6', [job('60', 'sandbox-ci', 'running')]); gh.history = history; await mount();
    assert.deepEqual(at(), ['steps', '5', '10'], `${history.length} run(s) kept`);
    assert.equal(q('[data-run-left]'), null); assert.equal(q('[data-run-typical]'), null);
    assert.match(meter().getAttribute('aria-label')!, /steps done/);
  }
});

await provesAsync({ ...C, id: 'v69.s3.monitor.the_plan_sizes_the_estimate_and_is_asked_only_for_a_live_sandbox_run_until_known', sourceRef: 'components/ActionsRunner wantsPlan, readPlan' }, async () => {
  reset(); gh.runs = [run('7', 'in_progress', null)]; gh.jobs.set('7', [job('70', 'sandbox-ci', 'running')]);
  gh.history = [past('911', 480, 500), past('912', 540, 540), past('913', 600, 560), past('914', 100, 40), past('915', 120, 50)];
  await mount();
  assert.equal(q('[data-run-typical]', board())!.getAttribute('data-run-typical'), 'workflow'); assert.equal(q('[data-run-files]'), null);
  assert.deepEqual([...new Set(planReads())], ['actions/runs/7/plan']);
  const before = planReads().length; await tick(POLL_MS); assert.equal(planReads().length, before + 1, 'not said yet: asked again');
  gh.plan = 520; await tick(POLL_MS);
  assert.equal(q('[data-run-files]', board())!.textContent, '520 test files');
  assert.equal(q('[data-run-typical]', board())!.textContent, 'Typical 8–10 min · 3 similar runs (500–560 files)');
  assert.equal(q('[data-run-typical]', board())!.getAttribute('data-run-typical'), 'size-matched'); assert.equal(at()[0], 'time');
  const known = planReads().length, runs = listReads(); await tick(POLL_MS); await tick(POLL_MS);
  assert.ok(listReads() > runs); assert.equal(planReads().length, known, 'once known it is not asked again');
  for (const [why, r] of [['a finished run', run('8', 'completed', 'success')], ['another workflow', run('9', 'in_progress', null, { workflow: 'grid.yml' })]] as const) {
    reset(); gh.plan = 520; gh.runs = [r]; gh.jobs.set(r.id, [job('80', 'x', r.status === 'completed' ? 'success' : 'running')]); await mount(); await tick(IDLE_POLL_MS);
    assert.deepEqual(planReads(), [], why); assert.equal(q('[data-run-files]'), null, why);
  }
});

await provesAsync({ ...C, id: 'v69.s3.monitor.a_run_waiting_for_a_machine_counts_no_time_and_says_it_is_waiting', sourceRef: 'components/ActionsRunner RunBoard activeJobMs, queuedWaitMs' }, async () => {
  reset(); gh.runs = [run('10', 'queued', null)]; gh.history = [past('901', 480), past('902', 540)];
  gh.jobs.set('10', [{ ...job('100', 'sandbox-ci', 'running'), status: 'queued', steps: [] }]); await mount();
  assert.equal(at()[0], 'steps'); assert.equal(q('[data-run-left]'), null);
  assert.equal(heroClock(), '–', 'GitHub gives a queued job a start time; no work is counted from it');
  assert.equal(q('[data-run-waited]', board())!.textContent, 'waiting 12 min 2 s in queue');
  await tick(1000); assert.equal(q('[data-run-waited]', board())!.textContent, 'waiting 12 min 3 s in queue');
});

await provesAsync({ ...C, id: 'v69.s3.monitor.a_finished_run_says_how_long_it_worked_and_how_many_files', sourceRef: 'components/ActionsRunner RunBoard past, RunTime worked' }, async () => {
  reset(); gh.runs = [run('11', 'completed', 'success')]; gh.jobs.set('11', [job('110', 'sandbox-ci', 'success')]); gh.history = [past('11', 290, 58)]; await mount();
  assert.equal(heroClock(), '4m 50s'); assert.match(q('.gha-eta', board())!.textContent!, /10 of 10 steps · It took 4m 50s/);
  assert.equal(q('[data-run-files]', board())!.textContent, '58 test files');
  assert.equal(at()[1], at()[2], 'full');
  assert.equal(q('[data-actions-run-row="11"] [data-run-time]')!.textContent, '4 min 50 s', 'the list says the time it worked too');
  reset(); gh.runs = [run('12', 'completed', 'failure')]; gh.jobs.set('12', [job('120', 'sandbox-ci', 'failure')]); gh.history = [past('901', 480), past('902', 540)]; await mount();
  assert.deepEqual(at(), ['steps', '6', '10'], 'stopped at the failed step: five passed before it, it failed, the rest were skipped');
  assert.match(q('.gha-eta', board())!.textContent!, /It took 4m 50s/); assert.equal(q('[data-run-left]'), null);
});

await provesAsync({ ...C, id: 'v69.s3.monitor.the_history_is_asked_again_when_a_run_ends_and_slowly_while_some_is_unread', sourceRef: 'components/ActionsRunner readHistory' }, async () => {
  reset(); gh.runs = [run('13', 'in_progress', null)]; gh.jobs.set('13', [job('130', 'sandbox-ci', 'running')]); await mount();
  assert.deepEqual(historyReads(), ['actions/benchmarks?workflow=sandbox-ci.yml']);
  await tick(POLL_MS * 4); assert.equal(historyReads().length, 1, 'not with every poll');
  gh.runs = [run('13', 'completed', 'success')]; await tick(POLL_MS);
  assert.equal(historyReads().length, 2, 'a run of it has ended');
  gh.pending = 3; await mount(); const n = historyReads().length;
  await tick(IDLE_POLL_MS); assert.ok(historyReads().length > n, 'the launcher still has some to read');
});

await act(async () => root!.unmount());
setGitHubTransportForTests(null);
finishEvidenceSuite('v6.8.8.12 s3 B2, v6.9 s3 B3: Test Bench’s live CI monitor · $0');
