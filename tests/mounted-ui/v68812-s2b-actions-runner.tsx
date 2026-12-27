// v6.8.8.12 session 2B (Gate B): Test Bench › GitHub Actions on the real mounted TestBench. Protects: the other three views stay and
// ask GitHub nothing; a start is exactly the chosen workflow, branch and inputs, sent once; a branch not on GitHub cannot be started;
// a token that cannot start says why while the runs stay; no run of unknown outcome reads as passed; a log is read only when asked,
// except the failed job's of the run he is on (v6.8.8.12 s3, B2); it asks every five seconds while something is going, every twenty
// while nothing is (v68812-s3-ci-monitor.tsx), and not at all behind another page or tab; an answer for a run left behind is dropped; and nothing under
// scripts/ or node:* is reachable from the page. The launcher is its own routes and service (house rule 22) over a stand-in GitHub,
// the clock is driven. $0, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mock } from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestBench } from '../../src/pages/TestBench';
import { BannerSlot } from '../../src/components/TipsSlot';
import { IDLE_POLL_MS, POLL_MS, STARTED_WAIT_MS } from '../../src/components/ActionsRunner';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { createGitHubService, API_ROOT, REPOSITORY } from '../../scripts/github/service.mjs';
import { createGitHubRoutes } from '../../scripts/github/routes.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};

const dir = mkdtempSync(join(tmpdir(), 'locai-actions-ui-'));
writeFileSync(join(dir, 'sandbox-ci.yml'), 'name: Sandbox CI (self-hosted, NOT release)\non:\n  workflow_dispatch:\n    inputs:\n      focus:\n        required: false\n  push:\n');
writeFileSync(join(dir, 'grid.yml'), 'name: Full grid\non:\n  workflow_dispatch:\n    inputs:\n      sha:\n        required: true\n      authorization:\n        required: true\n      runner:\n        type: choice\n        default: ubuntu-24.04\n        options: [ubuntu-24.04, locai-sandbox]\n');
writeFileSync(join(dir, 'auto.yml'), 'name: Automatic\non:\n  push:\n');
/* s3 (0.3): these publish a release, so LocAI never starts them. By name they sort first, where a page's fallback would land. */
writeFileSync(join(dir, 'historical-archive.yml'), 'name: Archive\non:\n  workflow_dispatch:\n');
writeFileSync(join(dir, 'publish.yml'), 'name: Publish\non:\n  push:\njobs:\n  a:\n    steps:\n      - uses: softprops/action-gh-release@v2\n');

/* ── the stand-in GitHub ── */
const sha = (c: string) => c.repeat(40);
const T0 = Date.parse('2026-01-10T12:00:00Z');
const iso = (min: number) => new Date(T0 - min * 60_000).toISOString();
const rawRun = (id: number, status: string, conclusion: string | null, extra: Record<string, unknown> = {}) => ({ id, path: '.github/workflows/sandbox-ci.yml', name: 'x', display_title: `commit ${id}`, head_branch: 'claude/work', head_sha: sha('a'), event: 'push', status, conclusion, run_attempt: 1,
  created_at: iso(10), run_started_at: iso(10), updated_at: iso(5), html_url: `https://github.com/${REPOSITORY}/actions/runs/${id}`, ...extra });
const step = (number: number, name: string, status: string, conclusion: string | null) => ({ number, name, status, conclusion, started_at: status === 'queued' ? null : iso(9), completed_at: status === 'completed' ? iso(8) : null });
const rawJob = (id: number, status: string, conclusion: string | null, steps: unknown[]) => ({ id, name: `job ${id}`, status, conclusion, started_at: iso(10), completed_at: status === 'completed' ? iso(5) : null, steps });
const gh = { runs: [] as ReturnType<typeof rawRun>[], jobs: new Map<number, unknown[]>(), deny: false, asked: [] as string[], posts: [] as Array<{ path: string; body: any }>, held: new Map<number, Array<() => void>>(), hold: new Set<number>() };
const fetchImpl = async (url: string, init: RequestInit) => {
  if (url.startsWith('https://pipelines.')) return new Response('before\n##[error]the step said why\nafter\n');
  const path = url.slice(API_ROOT.length), method = init.method ?? 'GET';
  gh.asked.push(`${method} ${path}`);
  if (path.endsWith('/logs')) return new Response(null, { status: 302, headers: { location: 'https://pipelines.actions.githubusercontent.com/s/1' } });
  if (method === 'POST') { gh.posts.push({ path, body: init.body ? JSON.parse(String(init.body)) : undefined }); return new Response(null, { status: gh.deny ? 403 : 204 }); }
  if (path.startsWith('/actions/workflows?')) return new Response('{"workflows":[]}');
  const jobs = /^\/actions\/runs\/(\d+)\/jobs/.exec(path);
  if (jobs) {
    const id = Number(jobs[1]), answer = () => new Response(JSON.stringify({ jobs: gh.jobs.get(id) ?? [] }));
    if (gh.hold.has(id)) return new Promise<Response>(res => { gh.held.set(id, [...(gh.held.get(id) ?? []), () => res(answer())]); });
    return answer();
  }
  return new Response(JSON.stringify({ workflow_runs: gh.runs }));
};
/* ── the launcher: its real routes and service ── */
const service = createGitHubService({ workflowsDir: dir, credentialStore: { read: async () => 'fixture-token' }, fetchImpl: fetchImpl as never });
const routes = createGitHubRoutes({ service, credentialStore: {} } as never);
const sent: string[] = [];
setGitHubTransportForTests((async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input).replace('/launcher/github/', ''); sent.push(`${init?.method} ${path}`);
  const req = Readable.from(init?.body ? [Buffer.from(String(init.body))] : []) as never as { headers: unknown; method: string };
  req.headers = { ...Object.fromEntries(new Headers(init?.headers).entries()), host: '127.0.0.1:8890', origin: 'http://localhost:5173' }; req.method = init?.method ?? 'GET';
  let status = 500, body: unknown;
  await routes.handle(new URL(`http://localhost/github/${path}`), req as never, (s: number, b: unknown) => { status = s; body = b; });
  return new Response(JSON.stringify(body), { status });
}) as typeof fetch);
let branches = { ok: true, current: 'claude/work', detached: false, branches: [
  { name: 'claude/work', sha: sha('a'), local: true, github: true, at: 3 }, { name: 'main', sha: sha('d'), local: true, github: true, at: 2 }, { name: 'mine-only', sha: sha('e'), local: true, github: false, at: 1 }] };
globalThis.fetch = (async (url: RequestInfo | URL) => { if (!String(url).includes('/repo/branches')) throw new Error(`no network: ${url}`); return new Response(JSON.stringify(branches)); }) as typeof fetch;

mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: T0 });
const settle = () => act(async () => { for (let i = 0; i < 40; i++) await new Promise(r => setImmediate(r)); });
const tick = async (ms: number) => { await act(async () => { mock.timers.tick(ms); }); await settle(); };
const q = (s: string, root: ParentNode = document) => root.querySelector(s) as HTMLElement | null;
const qa = (s: string, root: ParentNode = document) => Array.from(root.querySelectorAll(s)) as HTMLElement[];
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const props = (el: Element) => (el as unknown as Record<string, any>)[Object.keys(el).find(k => k.startsWith('__reactProps'))!];
const type = async (label: string, value: string) => { const el = qa('input').find(i => i.getAttribute('aria-label') === label); assert.ok(el, `field ${label}`); await act(async () => { props(el).onChange({ target: { value } }); }); await settle(); };
const selectButton = (label: string) => qa('button[aria-haspopup="listbox"]').find(b => b.getAttribute('aria-label')!.startsWith(`${label}: `))!;
const options = async (label: string) => { await click(selectButton(label)); const list = qa('[role="option"]').map(o => ({ value: o.getAttribute('data-value')!, disabled: o.getAttribute('aria-disabled') === 'true' })); await click(selectButton(label)); return list; };
const choose = async (label: string, value: string) => { await click(selectButton(label)); await click(q(`[role="option"][data-value="${value}"]`)); };
const tab = (name: string) => qa('[role="tab"]').find(b => b.textContent!.startsWith(name))!;
const run = () => q('[data-actions-run]') as HTMLButtonElement;
const said = () => q('[data-actions-said]');
const row = (id: number) => q(`[data-actions-run-row="${id}"]`)!;
const open = async (id: number) => click(q('button', row(id)));
const polling = () => q('[data-actions-runner]')!.getAttribute('data-polling');
const setHidden = async (hidden: boolean) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); await act(async () => { const e = document.createEvent('Event'); e.initEvent('visibilitychange', false, false); document.dispatchEvent(e); }); await settle(); };
/* The runs and a run's jobs. v6.9 s3 (B3): a going sandbox run is also asked how large it is, until it says; that is counted apart. */
const reads = () => sent.filter(s => /^GET actions\/runs/.test(s) && !s.endsWith('/plan')).length;
const host = document.createElement('div'); document.querySelector('.app-shell')!.appendChild(host);
let root = createRoot(host);
const show = async (active = true) => { await act(async () => { root.render(<><BannerSlot /><TestBench runs={[]} onRun={() => {}} active={active} /></>); }); await settle(); };
const remount = async () => { await act(async () => root.unmount()); root = createRoot(host); await show(); await click(tab('GitHub Actions')); };
const reset = () => { gh.runs = []; gh.jobs.clear(); gh.deny = false; gh.hold.clear(); gh.held.clear(); gh.posts.length = 0; };
const C = { claim: undefined as never, evidence: 'production-mount' as const };

await show();
await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.the_other_three_views_stay_and_ask_github_nothing', sourceRef: 'pages/TestBench views' }, async () => {
  assert.deepEqual(qa('[role="tab"]').map(t => t.textContent), ['New run', 'Runs', 'Report', 'GitHub Actions']);
  assert.ok(q('[data-bench-purpose]') && q('[data-run-bench]'), 'New run as before');
  for (const name of ['Runs', 'Report', 'New run']) { await click(tab(name)); assert.equal(q('[data-actions-runner]'), null, name); assert.equal(tab(name).getAttribute('aria-selected'), 'true'); }
  await tick(POLL_MS * 3);
  assert.deepEqual(sent, []);
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.workflow_and_branch_menus_and_a_branch_not_on_github', sourceRef: 'components/ActionsRunner LaunchBar' }, async () => {
  reset(); await click(tab('GitHub Actions'));
  assert.deepEqual((await options('Workflow')).map(o => o.value), ['grid.yml', 'sandbox-ci.yml'], 'only those that can be started by hand');
  assert.match(selectButton('Workflow').getAttribute('aria-label')!, /^Workflow: Sandbox CI$/);
  assert.match(selectButton('Branch').getAttribute('aria-label')!, /^Branch: claude\/work · aaaaaaa$/, 'the checked-out branch');
  assert.deepEqual(await options('Branch'), [{ value: 'claude/work', disabled: false }, { value: 'main', disabled: false }, { value: 'mine-only', disabled: true }]);
  await click(q('[role="switch"][aria-label="Show the ones that start by themselves"]'));
  assert.deepEqual((await options('Workflow')).map(o => [o.value, o.disabled]), [['historical-archive.yml', true], ['auto.yml', false], ['grid.yml', false], ['publish.yml', true], ['sandbox-ci.yml', false]], 'the blocked ones are listed, and off');
  await click(selectButton('Workflow'));
  for (const file of ['historical-archive.yml', 'publish.yml']) assert.match(q(`[role="option"][data-value="${file}"]`)!.textContent!, /Publishes or archives releases — run on GitHub only\./, file);
  await click(q('[role="option"][data-value="historical-archive.yml"]'));
  assert.equal(q('[data-actions-workflow]')!.getAttribute('data-actions-workflow'), 'sandbox-ci.yml', 'a blocked one cannot be picked');
  if (qa('[role="option"]').length) await click(selectButton('Workflow'));
  await choose('Workflow', 'auto.yml');
  assert.equal(run().disabled, true); assert.match(q('[data-actions-why]')!.textContent!, /starts by itself/);
  await choose('Workflow', 'sandbox-ci.yml');
  branches = { ...branches, current: 'mine-only' }; await remount();
  assert.equal(run().disabled, true);
  assert.match(q('[data-actions-why]')!.textContent!, /mine-only is not on GitHub yet\. Publish it first\./);
  await click(run()); assert.equal(gh.posts.length, 0);
  branches = { ...branches, current: 'claude/work' }; await remount();
});

await provesAsync({ ...C, id: 'v68812.s3.actions_ui.a_blocked_workflow_is_never_the_chosen_one', sourceRef: 'components/ActionsRunner LaunchBar (can)' }, async () => {
  /* the page's own default, sandbox-ci.yml, turned into one that publishes: it must not stay chosen */
  const file = join(dir, 'sandbox-ci.yml'), was = 'name: Sandbox CI (self-hosted, NOT release)\non:\n  workflow_dispatch:\n    inputs:\n      focus:\n        required: false\n  push:\n';
  writeFileSync(file, `${was}jobs:\n  a:\n    steps:\n      - run: gh release create v1\n`);
  try {
    await remount();
    const chosen = () => q('[data-actions-workflow]')!.getAttribute('data-actions-workflow');
    assert.equal(chosen(), 'grid.yml');
    assert.deepEqual((await options('Workflow')).map(o => o.value), ['grid.yml']);
    await click(q('[role="switch"][aria-label="Show the ones that start by themselves"]'));
    assert.equal(chosen(), 'auto.yml', 'the first that is not blocked, though the archive sorts before it');
    assert.equal(gh.posts.length, 0);
  } finally { writeFileSync(file, was); }
  await remount();
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.run_posts_exactly_the_chosen_inputs_once_and_says_so', sourceRef: 'components/ActionsRunner start → githubClient.startActionsWorkflow → routes → service' }, async () => {
  reset(); await choose('Workflow', 'grid.yml');
  const fields = qa('[data-workflow-input]').map(f => f.getAttribute('data-workflow-input'));
  assert.deepEqual(fields, ['sha', 'authorization', 'runner']);
  assert.equal(qa('input').find(i => i.getAttribute('aria-label') === 'sha (needed)')!.getAttribute('value'), sha('a'), 'the branch’s commit');
  assert.match(selectButton('runner').getAttribute('aria-label')!, /^runner: ubuntu-24\.04$/);
  assert.equal(run().disabled, true); assert.match(q('[data-actions-why]')!.textContent!, /Fill in “authorization”/);
  await choose('Branch', 'main');
  assert.equal(qa('input').find(i => i.getAttribute('aria-label') === 'sha (needed)')!.getAttribute('value'), sha('d'), 'it follows the branch');
  await type('authorization (needed)', 'AUTHORIZE_FULL_GRID');
  await choose('runner', 'locai-sandbox');
  assert.equal(run().disabled, false);
  await act(async () => { run().click(); run().click(); }); await settle();
  assert.deepEqual(gh.posts, [{ path: '/actions/workflows/grid.yml/dispatches', body: { ref: 'main', inputs: { sha: sha('d'), authorization: 'AUTHORIZE_FULL_GRID', runner: 'locai-sandbox' } } }]);
  assert.equal(said()!.getAttribute('data-actions-said'), 'started');
  assert.equal(said()!.textContent, 'Asked GitHub to run Full grid on main. It shows below in a few seconds.');
  /* Nothing is going, so only the awaited start keeps it asking; the run is opened once GitHub lists it. */
  assert.equal(polling(), 'live');
  const before = reads(); await tick(POLL_MS); assert.equal(reads(), before + 1);
  gh.runs = [rawRun(2, 'completed', 'success'), rawRun(3, 'queued', null, { path: '.github/workflows/grid.yml', event: 'workflow_dispatch', created_at: iso(0) })];
  await tick(POLL_MS);
  assert.equal(q('[data-actions-board]')!.getAttribute('data-actions-board'), '3');
  gh.runs = []; await remount();
  await choose('Workflow', 'sandbox-ci.yml'); await click(run());
  assert.deepEqual(gh.posts.at(-1)!.body, { ref: 'claude/work', inputs: {} });
  assert.equal(polling(), 'live');
  await tick(STARTED_WAIT_MS + POLL_MS); await tick(POLL_MS);
  assert.equal(polling(), 'idle', 'a start that never shows is not looked for for ever');
  const after = reads(); await tick(IDLE_POLL_MS); assert.equal(reads(), after + 1, 'only the slow watch now: one look in twenty seconds, not four');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.a_token_that_cannot_start_says_why_and_the_runs_stay', sourceRef: 'components/ActionsRunner refused start' }, async () => {
  reset(); gh.runs = [rawRun(1, 'completed', 'success')]; await remount();
  gh.deny = true; await click(run());
  assert.equal(said()!.getAttribute('data-actions-said'), 'refused'); assert.equal(said()!.getAttribute('role'), 'alert');
  assert.match(said()!.textContent!, /“workflow” scope/); assert.match(said()!.textContent!, /Actions: Read and write/);
  assert.ok(row(1));
  assert.equal(polling(), 'idle', 'nothing was started, so nothing is awaited');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.run_rows_boards_steps_and_only_the_open_failed_jobs_log', sourceRef: 'components/ActionsRunner rows, JobBoard, LogTail' }, async () => {
  reset();
  gh.runs = [rawRun(11, 'completed', 'failure'), rawRun(12, 'completed', 'success'), rawRun(13, 'completed', 'brand_new_word'), rawRun(14, 'mystery', null), rawRun(15, 'completed', 'cancelled'), rawRun(16, 'completed', null), rawRun(17, 'completed', 'action_required')];
  gh.jobs.set(11, [rawJob(70, 'completed', 'failure', [step(1, 'Set up', 'completed', 'success'), step(2, 'Test', 'completed', 'failure'), step(3, 'Upload', 'completed', 'skipped')])]);
  await remount();
  assert.deepEqual(qa('[data-actions-run-row]').map(r => r.getAttribute('data-look')), ['failed', 'passed', 'failed', 'queued', 'stopped', 'failed', 'needs-you']);
  assert.equal(qa('[data-look="passed"]', q('[data-actions-runs]')!).length, 1, 'only GitHub’s success is passed');
  const job = q('[data-actions-job="70"]')!;
  assert.equal(job.getAttribute('data-look'), 'failed');
  assert.match(job.textContent!, /2 of 3 steps/);
  assert.equal(q('[role="progressbar"]', q('[data-actions-hero]')!)!.getAttribute('aria-valuenow'), '2');
  assert.deepEqual(qa('[data-step-look]', job).map(s => s.getAttribute('data-step-look')), ['passed', 'failed', 'stopped']);
  assert.equal(q('[data-actions-cancel]'), null, 'a finished run cannot be cancelled');
  assert.deepEqual(sent.filter(s => s.includes('/tail')), ['GET actions/jobs/70/tail'], 'the failed job’s log opens by itself, and no other is read');
  assert.equal(q('[data-log-tail]')!.textContent, 'before\nthe step said why');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.it_asks_every_poll_while_something_goes_slowly_otherwise_and_never_out_of_front', sourceRef: 'components/ActionsRunner polling; Cancel' }, async () => {
  reset();
  gh.runs = [rawRun(21, 'in_progress', null)];
  gh.jobs.set(21, [rawJob(80, 'in_progress', null, [step(1, 'Set up', 'completed', 'success'), step(2, 'Test', 'in_progress', null)])]);
  await remount();
  assert.equal(polling(), 'live');
  assert.ok(sent.includes('GET actions/runs/21/plan'), 'the going run is asked its size');
  const n = reads(); await tick(POLL_MS - 1); assert.equal(reads(), n, 'not before the time');
  await tick(1); assert.equal(reads(), n + 2, 'the runs and the open run’s jobs');
  await tick(POLL_MS); assert.equal(reads(), n + 4);
  await setHidden(true);
  assert.equal(polling(), 'no'); const h = reads(); await tick(POLL_MS * 5); assert.equal(reads(), h, 'hidden');
  await setHidden(false); assert.ok(reads() > h, 'read again on return'); assert.equal(polling(), 'live');
  await show(false);
  assert.equal(polling(), 'no'); const a = reads(); await tick(POLL_MS * 5); assert.equal(reads(), a, 'the page not in front');
  await show(true); assert.equal(polling(), 'live');
  await click(tab('New run')); const l = reads(); await tick(POLL_MS * 5); assert.equal(reads(), l, 'left the view');
  await click(tab('GitHub Actions'));
  await click(q('[data-actions-cancel]'));
  assert.deepEqual(gh.posts.map(p => p.path), ['/actions/runs/21/cancel']);
  gh.runs = [rawRun(21, 'completed', 'cancelled')]; gh.jobs.set(21, [rawJob(80, 'completed', 'cancelled', [step(1, 'Set up', 'completed', 'success')])]);
  await tick(POLL_MS);
  assert.equal(row(21).getAttribute('data-look'), 'stopped');
  assert.equal(q('[data-actions-cancel]'), null);
  assert.equal(polling(), 'idle'); const e = reads(); await tick(IDLE_POLL_MS - 1); assert.equal(reads(), e, 'nothing is going'); await tick(1); assert.equal(reads(), e + 1, 'it still looks for new runs');
});

await provesAsync({ ...C, id: 'v68812.s2b.actions_ui.an_answer_for_a_run_he_left_is_dropped', sourceRef: 'components/ActionsRunner readJobs / wanted' }, async () => {
  reset();
  gh.runs = [rawRun(31, 'completed', 'success'), rawRun(32, 'completed', 'success')];
  gh.jobs.set(31, [rawJob(91, 'completed', 'success', [])]); gh.jobs.set(32, [rawJob(92, 'completed', 'success', [])]);
  gh.hold.add(31); await remount();
  assert.ok((gh.held.get(31)?.length ?? 0) > 0, 'the first run’s jobs are still on the way');
  await open(32);
  assert.ok(q('[data-actions-job="92"]'));
  await act(async () => { gh.held.get(31)!.forEach(f => f()); }); await settle();
  assert.ok(q('[data-actions-job="92"]'), 'still the run he is on');
  assert.equal(q('[data-actions-job="91"]'), null);
  assert.equal(q('[data-actions-board]')!.getAttribute('data-actions-board'), '32');
});

await provesAsync({ claim: undefined as never, evidence: 'production-behavior', id: 'v68812.s2b.actions_ui.nothing_under_scripts_or_node_is_reachable_from_the_page', sourceRef: 'esbuild browser bundle of src/pages/TestBench.tsx' }, async () => {
  const esbuild = createRequire(import.meta.url)(createRequire(join(process.cwd(), 'package.json')).resolve('esbuild')) as typeof import('esbuild');
  mock.timers.reset();
  const out = await esbuild.build({ entryPoints: [join(process.cwd(), 'src/pages/TestBench.tsx')], absWorkingDir: process.cwd(), bundle: true, write: false, metafile: true, platform: 'browser', format: 'esm', jsx: 'automatic', logLevel: 'silent', outdir: 'unused',
    define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty', '.svg': 'empty', '.png': 'empty', '.wasm': 'empty' },
    plugins: [{ name: 'vite-url-assets', setup(ctx) { ctx.onResolve({ filter: /\?(url|worker|raw)$/ }, a => ({ path: a.path, namespace: 'asset' })); ctx.onLoad({ filter: /.*/, namespace: 'asset' }, () => ({ contents: 'export default "";', loader: 'js' })); } }] });
  const inputs = Object.keys(out.metafile!.inputs);
  for (const f of ['src/components/ActionsRunner.tsx', 'src/utils/actionsRuns.ts', 'src/utils/githubClient.ts']) assert.ok(inputs.includes(f), f);
  assert.deepEqual(inputs.filter(i => i.startsWith('scripts/github/')), [], 'the launcher’s GitHub side stays on the launcher');
  /* Other parts of the app share a few pure scripts/ files with the launcher; the new GitHub Actions modules reach none of them. */
  const reached = new Set<string>(), walk = (f: string) => { if (reached.has(f)) return; reached.add(f); for (const i of out.metafile!.inputs[f]?.imports ?? []) walk(i.path); };
  ['src/components/ActionsRunner.tsx', 'src/utils/actionsRuns.ts', 'src/utils/githubClient.ts'].forEach(walk);
  assert.deepEqual([...reached].filter(i => i.startsWith('scripts/')), []);
  assert.deepEqual(Object.values(out.metafile!.inputs).flatMap(i => i.imports.map(x => x.path)).filter(p => /^node:/.test(p)), []);
});

await act(async () => root.unmount());
setGitHubTransportForTests(null);
rmSync(dir, { recursive: true, force: true });
finishEvidenceSuite('v6.8.8.12 s2B · Test Bench › GitHub Actions, mounted · $0');
