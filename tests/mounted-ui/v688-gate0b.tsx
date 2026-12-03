// v6.8.8 Gate 0b — the Hub on screen, in the REAL HubWorkspace (react-dom, a held engine, the real settings rail):
//   · item 2: a job that needs Ty for two reasons shows ONE "Needs you" pill on its row that says both;
//   · item 1: the job card's "Waiting on you" mark has a line of its own, after the status line. This DOM has no layout
//     engine, so the placement is read from the stylesheet the app imports (the gate's report has the measurement in
//     Chromium, light and dark, at the list's two widths). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { NeedsYouStrip } from '../../src/components/HubShell';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, connections } from '../support/fixtures';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const nameOf = (row: Element) => row.querySelector('.hub-job-name')!.textContent;

await provesAsync({ claim: 'v688.gate0b.one_pill_per_job', id: 'v688.gate0b.two_reasons_one_pill', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell NeedsYouStrip (grouped by job) ← needsYou(jobs) in HubWorkspace' }, async () => {
  // Ty's case on 89b2064e: the checks failed and the job waits on his call, AND a crew question waits for him.
  const checks = (pass: number, fail: number) => [...Array(pass).fill(0).map((_, i) => ({ kind: 'file-exists', target: `p${i}.txt`, passed: true, detail: 'present' })), ...Array(fail).fill(0).map((_, i) => ({ kind: 'interactive-web', target: `f${i}`, passed: false, detail: 'the move did not register' }))] as never;
  const both = job('Both job', { status: 'stopped', consentAt: 1, startedAt: 1,
    tasks: [task('A', { title: 'Build board', status: 'done', startedAt: 1, finishedAt: 2, checkResults: checks(2, 6), verification: 'failed', producedFiles: ['index.html'] } as never),
      task('A-r1', { title: 'Repair board', status: 'review', repairOfTaskId: 'A', repairRootTaskId: 'A', startedAt: 3, finishedAt: 4, checkResults: checks(3, 5), verification: 'failed', producedFiles: ['index.html'] } as never)],
    thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A-r1', text: 'Which colour?', status: 'open' }] as never });
  const other = job('Other job', { status: 'planned', tasks: [task('A')] });
  setJobs([other, both]);
  const host = document.createElement('div'), rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={heldEngine().deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active /></>));
  await settle();
  try {
    const row = [...host.querySelectorAll('.hub-jobs .hub-job')].find(r => nameOf(r) === 'Both job') as HTMLElement;
    await act(async () => row.click()); await settle();
    const strip = host.querySelector('[data-job-sticky-header] [data-needs-you]')!;
    assert.ok(strip, 'Needs you is on the open job\'s row');
    const pills = [...strip.querySelectorAll('[data-need]')];
    assert.equal(pills.length, 1, `one pill for the one job (got ${pills.map(p => p.textContent).join(' | ')})`);
    assert.equal(strip.getAttribute('data-needs-you'), '1', 'the count is the pills it shows');
    assert.deepEqual(pills[0].getAttribute('data-need-kinds')!.split(' ').sort(), ['decision', 'question'], 'both reasons are on it');
    /* v6.8.8.5 session 3 (Gate U): with sentences to say, the one pill is a popover chip; its label says the reasons together and
       the [data-need] button inside it is "Show me". */
    assert.match(strip.querySelector('[data-need-popover] summary')!.textContent!, /^Both job · 1 question waiting and checks failed · your call$/, 'said together, the most pressing first');
    assert.ok(pills[0].hasAttribute('data-need-mine'));
  } finally { await act(async () => root.unmount()); host.remove(); rail.remove(); setJobs([]); }
  // Ty's case on 89b2064e: a question and failed checks on one job; and with no job open, one pill per job.
  const html = renderToStaticMarkup(<NeedsYouStrip onOpen={() => {}} items={[
    { jobId: 'j1', jobName: 'Coin flip', kind: 'question', count: 1 }, { jobId: 'j2', jobName: 'Note', kind: 'plan', count: 1 }, { jobId: 'j1', jobName: 'Coin flip', kind: 'decision', count: 1 }]} />);
  assert.match(html, /data-needs-you="2"/, 'two jobs, two pills');
  assert.match(html, /<strong>Coin flip<\/strong> · 1 question waiting and checks failed · your call/);
  assert.equal((html.match(/data-need-job="j1"/g) ?? []).length, 1, 'one pill for Coin flip');
  // The pulse picks the pill's own kind: Decide pulses the decision reason on that job's single pill.
  const pulsed = renderToStaticMarkup(<NeedsYouStrip onOpen={() => {}} jobId="j1" pulse={{ jobId: 'j1', kind: 'decision' }} items={[{ jobId: 'j1', jobName: 'Coin flip', kind: 'question', count: 1 }, { jobId: 'j1', jobName: 'Coin flip', kind: 'decision', count: 1 }]} />);
  assert.match(pulsed, /data-need="decision"[^>]*data-need-next=""/);
});

proves({ claim: 'v688.gate0b.waiting_mark_own_line', id: 'v688.gate0b.waiting_on_you_has_its_own_line_on_the_card', evidence: 'source-static', sourceRef: 'src/styles/89-v688-gate0b.css (imported by src/index.css) · 16-hub.css .hub-job grid (8px dot | text)' }, () => {
  const index = readFileSync('src/index.css', 'utf8');
  assert.match(index, /@import "\.\/styles\/89-v688-gate0b\.css";/, 'the app imports it');
  const css = readFileSync('src/styles/89-v688-gate0b.css', 'utf8');
  const rule = (sel: string) => { const m = new RegExp(`${sel.replace(/[.>]/g, c => `\\${c}`)}\\s*\\{([^}]*)\\}`).exec(css); assert.ok(m, sel); return m![1]; };
  const prop = (body: string, p: string) => new RegExp(`(?:^|;)\\s*${p}:\\s*([^;]+)`).exec(body)?.[1].trim();
  const mark = rule('.hub-job > .hub-waiting.in-list'), meta = rule('.hub-job > .hub-job-meta'), name = rule('.hub-job > .hub-job-name');
  assert.equal(prop(mark, 'grid-column'), '2', 'the text column, never the 8 px dot column');
  assert.deepEqual([prop(name, 'grid-row'), prop(meta, 'grid-row'), prop(mark, 'grid-row')], ['1', '2', '3'], 'name, status line, then the mark: each on its own row');
  // And the card still carries the mark (the component is unchanged): the status line is a separate element after it.
  const base = readFileSync('src/styles/16-hub.css', 'utf8');
  assert.match(base, /\.hub-job \{ display: grid; grid-template-columns: 8px 1fr;/, 'the grid this places the mark in');
});

finishEvidenceSuite('v6.8.8 Gate 0b · the Hub on screen: one Needs you pill per job, the Waiting on you mark on its own line · $0');
