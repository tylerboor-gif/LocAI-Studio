// v6.8.8.12 session 3 (B2): Test Bench › GitHub Actions as a live monitor, on the real mounted ActionsRunner. Protects: a step reads by
// its own name (never a pinned action's commit) and GitHub's own steps fold away unless one failed; the list is asked again every
// twenty seconds while nothing is going and every five while something is, and not at all behind another page or tab; the run he
// watches says how far and how long, shows the step going right now, reads a log only when asked, and opens the failed job's by itself.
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
const gh = { runs: [] as ReturnType<typeof run>[], jobs: new Map<string, unknown[]>(), noLog: false, sent: [] as string[] };
setGitHubTransportForTests((async (url: string) => {
  const path = String(url).replace('/launcher/github/', ''); gh.sent.push(path);
  const value = (v: unknown) => new Response(JSON.stringify({ ok: true, value: v }));
  if (path.startsWith('actions/workflows')) return value([{ file: 'sandbox-ci.yml', title: 'Sandbox CI (self-hosted, NOT release)', dispatch: true, inputs: [] }]);
  if (path.startsWith('actions/runs?')) return value(gh.runs);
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
const reset = () => { gh.runs = []; gh.jobs.clear(); gh.noLog = false; };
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
  assert.deepEqual(qa('.gha-pill', hero).map(p => p.textContent), ['claude/work', 'aaaaaaa']);
  const clock = () => q('[data-run-time]', hero)!.textContent;
  assert.equal(clock(), '12m 02s'); await tick(1000); assert.equal(clock(), '12m 03s', 'it ticks');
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

await act(async () => root!.unmount());
setGitHubTransportForTests(null);
finishEvidenceSuite('v6.8.8.12 s3 B2: Test Bench’s live CI monitor · $0');
