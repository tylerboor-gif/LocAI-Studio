// v6.8.8.12 session 2B (Gate B): the page tests/mounted-ui/v68812-s2b-actions-layout.tsx opens in headless Chrome (./run.mjs): the real
// Test Bench on GitHub Actions with the app's own stylesheet. The launcher is stood in for at githubClient's transport; its workflows
// are this checkout's own files, read by the launcher's own reader (run.mjs hands them over), its runs are made up. No network.
import '../../../src/index.css';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { TestBench } from '../../../src/pages/TestBench';
import { StudioPageHeader } from '../../../src/components/StudioRail';
import { setGitHubTransportForTests } from '../../../src/utils/githubClient';

const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const $ = <T extends Element = HTMLElement>(s: string) => document.querySelector(s) as T | null;
const $$ = (s: string) => Array.from(document.querySelectorAll<HTMLElement>(s));
const until = async (ok: () => unknown, what: string) => { const end = Date.now() + 8000; while (!ok()) { if (Date.now() > end) throw new Error(`${what} did not show; the page says: ${document.body.textContent?.slice(0, 300)}`); await wait(20); } };
const now = Date.now(), iso = (minAgo: number) => new Date(now - minAgo * 60_000).toISOString(), sha = (c: string) => c.repeat(40), RUN_URL = 'https://github.com/tylerboor-gif/LocAI-Studio/actions/runs/';
const TITLE = 'v6.8.8.12 session 2B Gate B: Test Bench runs GitHub Actions, and a rather long commit title that has to fit';
const run = (id: string, workflow: string, status: string, conclusion: string | null, from: number, to: number, c: string, branch = 'claude/friendly-clarke-zbn6z5') => ({
  id, workflow, name: workflow, title: TITLE, branch, sha: sha(c), event: 'push', status, conclusion, number: 1, attempt: 1, createdAt: iso(from), startedAt: iso(from), updatedAt: iso(to), url: RUN_URL + id });
const RUNS = [
  run('9001', 'sandbox-ci.yml', 'in_progress', null, 7, 0, 'a'), run('9002', 'lightweight-qualification.yml', 'queued', null, 1, 1, 'a'), run('9003', 'sandbox-ci.yml', 'completed', 'failure', 95, 84, 'b'),
  run('9004', 'sandbox-ci.yml', 'completed', 'success', 190, 186, 'c'), run('9005', 'milestone-full-grid.yml', 'completed', 'cancelled', 1600, 1590, 'd', 'main'), run('9006', 'v687-desk-visual.yml', 'completed', 'success', 3000, 2990, 'e', 'main'),
];
/* the real steps of sandbox-ci, as GitHub names them */
const STEPS = ['Set up job', 'Run actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683', 'Clean checkout (keeps only the built Swift apps)', 'Exact identity', "Runner disk (LocAI's leftovers and old caches)", 'Run actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020',
  'Install locked dependencies (no provider/native postinstall)', 'Python for the fixture tests (kept between runs)', "The branch's last sandbox runs (the lane's base, and failed tests run again)", 'Probe stage sandbox-ci (no post)', 'Keep the receipt and log',
  'Post Run actions/setup-node@49933ea5288caeca8642d1e84afbd3f7d6820020', 'Post Run actions/checkout@11bd71901bbe5b1630ceea73d27597364c9af683', 'Complete job'];
type How = 'running' | 'failure' | 'success';
const steps = (at: number, how: How) => STEPS.map((name, i) => ({ number: i + 1, name, status: i < at ? 'completed' : how !== 'running' ? 'completed' : i === at ? 'in_progress' : 'queued',
  conclusion: i < at ? 'success' : how === 'running' ? null : how === 'success' ? 'success' : i === at ? 'failure' : 'skipped', startedAt: i <= at ? iso(7 - i * 0.4) : null, completedAt: i < at ? iso(6.7 - i * 0.4) : null }));
const job = (id: string, name: string, how: How, at: number) => ({ id, name, status: how === 'running' ? 'in_progress' : 'completed', conclusion: how === 'running' ? null : how, startedAt: iso(7), completedAt: how === 'running' ? null : iso(1), url: `${RUN_URL}1`, runner: 'locai-sandbox', steps: steps(at, how) });
function answer(path: string): unknown {
  if (path.startsWith('actions/workflows')) return (window as unknown as { WORKFLOWS: unknown }).WORKFLOWS;
  if (path.startsWith('actions/runs?')) return RUNS;
  if (path.startsWith('actions/benchmarks')) return { runs: [], pending: 0 };   // v6.9 s3: no history, so the bar counts steps
  if (path.endsWith('/plan')) return { files: null, queue: null, serial: null, expectedMs: null, focus: null };
  if (path === 'actions/runs/9001/jobs') return [job('1', 'sandbox-ci', 'running', 9), { ...job('2', 'publish the receipt', 'running', 0), status: 'queued', startedAt: null, steps: [] }];
  if (path === 'actions/runs/9003/jobs') return [job('3', 'sandbox-ci', 'failure', 9)];
  if (path.endsWith('/tail')) return { lines: Array.from({ length: 30 }, (_, i) => `FAIL v68812.example.${i} the reply said something else`) };
  return [];
}
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { 'Content-Type': 'application/json' } });
setGitHubTransportForTests((async (url: string) => json({ ok: true, value: answer(String(url).replace('/launcher/github/', '')) })) as unknown as typeof fetch);
const BRANCHES = { ok: true, current: 'claude/friendly-clarke-zbn6z5', branches: [{ name: 'claude/friendly-clarke-zbn6z5', sha: sha('a'), local: true, github: true, at: now }, { name: 'main', sha: sha('d'), local: true, github: true, at: now - 1e8 }] };
globalThis.fetch = (async (url: string) => json(String(url).includes('/repo/branches') ? BRANCHES : {})) as unknown as typeof fetch;

async function show() {
  flushSync(() => createRoot($('#root')!).render(
    <div className="app-shell" data-ui="studio" data-space="hub" data-page="hub-bench" style={{ display: 'block' }}>
      <main className="main-content scrollbar-thin" style={{ height: '100vh', boxSizing: 'border-box' }}>
        <StudioPageHeader space="Hub · Studio" page="Test Bench" surfaceKey="hub-bench" hint="Qualify a candidate against known contracts. $0 deterministic." />
        <div data-page-mount="hub-bench" style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0, width: '100%', height: '100%' }}><TestBench runs={[]} active /></div>
      </main>
    </div>));
  // v6.9 s3: the views reach the header's row by an effect
  const tab = () => $$('.studio-pagehead-row [role="tab"]').find(b => b.textContent === 'GitHub Actions');
  await until(tab, 'the views in the page header');
  tab()!.click();
  await until(() => $$('[data-actions-run-row]').length === 6 && $$('[data-actions-job]').length === 2, 'the runs and the jobs');
  await wait(60);
}
function measure() {
  for (const t of document.getAnimations()) if (t instanceof CSSTransition) t.finish();   // the bar where it is going, not on its way
  const root = $('[data-actions-runner]')!, runs = $('[data-actions-runs]')!.getBoundingClientRect(), board = $('[data-actions-board]')!.getBoundingClientRect();
  const bar = $('.gha-bar--hero')!;
  /* v6.9 s3 (A1): the views stand in the page header. Nothing of the header may lie on the launch panel's labels, and the panel starts
     right under the header. */
  const nav = $('.studio-pagehead-row [data-page-header-nav="test-bench"]')!.getBoundingClientRect();
  const labels = $$('[data-actions-runner] .gha-label').filter(e => ['Workflow', 'Branch'].includes(e.textContent ?? ''));
  const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const head = { labels: labels.map(l => l.textContent), tabs: [Math.round(nav.width), Math.round(nav.height)], overlaps: labels.filter(l => hit(nav, l.getBoundingClientRect())).map(l => l.textContent),
    band: Math.round(Math.min(...$$('[data-actions-runner] .ui-surface').map(e => e.getBoundingClientRect().top)) - $('.studio-pagehead')!.getBoundingClientRect().bottom) };
  return { head, overflow: Math.max(root.scrollWidth - root.clientWidth, document.documentElement.scrollWidth - innerWidth), inside: $$('.gha-hero, .gha-now, .gha-job, .gha-rows').filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className),
    beside: board.left >= runs.right && Math.abs(board.top - runs.top) < 4, logs: $$('[data-log-tail]').length, rows: $$('[data-actions-job] [data-step-look]').length,
    running: $$('[data-running-now]').filter(e => e.getBoundingClientRect().height > 0).map(e => e.querySelector('strong')!.textContent), watch: $('[data-actions-watch]')!.textContent, polling: root.dataset.polling,
    barPercent: Math.round(bar.querySelector('span')!.getBoundingClientRect().width / bar.getBoundingClientRect().width * 100), looks: [...new Set($$('[data-actions-run-row]').map(r => r.dataset.look))], scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light' };
}
/** The run that is going, then the one that failed with its log's end open. `stay`: only the first (for a picture). */
async function layout(_width: number) {
  await show();
  if (new URLSearchParams(location.search).has('stay')) return {};
  const going = measure();
  ($('[data-actions-run-row="9003"] button') as HTMLElement).click();
  await until(() => $('[data-actions-board="9003"] [data-actions-tail]'), 'the failed job');
  await until(() => $('[data-log-tail]'), 'the tail');
  await wait(60);
  return { going, failed: measure() };
}
(window as unknown as { nmLayout: unknown }).nmLayout = { run: layout };
