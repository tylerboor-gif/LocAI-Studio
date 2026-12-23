// v6.8.8 Gate 0 — the Hub's cosmetic items in the REAL HubWorkspace (react-dom, a held engine, the real settings rail):
// "Needs you" on an open job's row shows only that job (issue 31); each job that needs Ty is yellow in the job list
// (issue 32); the settings rail's spend chip reads the open job's settled amount, the same figure as Money (issue 33);
// "Review success criteria" opens the Checks sheet with its checkboxes (issue 11); and the first render shows a plain
// loading line, never the old draft composer (issue 29). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { HubRailSpend } from '../../src/components/HubRailSpend';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, planApprovalBlockers, getJobs, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { getOpenHubJob } from '../../src/utils/hubOpenJob';
import { heldEngine, role, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const press = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const nameOf = (row: Element) => row.querySelector('.hub-job-name')!.textContent;
const ws = (rail: HTMLElement) => <HubWorkspace engine={heldEngine().deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active />;

async function mount(jobs: HubJob[], withChip = false) {
  setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'), chip = document.createElement('div');
  document.body.append(host, rail, chip);
  const root: Root = createRoot(host), chipRoot: Root = createRoot(chip);
  await act(async () => root.render(<><BannerSlot />{ws(rail)}</>));
  if (withChip) await act(async () => chipRoot.render(<HubRailSpend />));
  await settle();
  return { host, rail, chip, async close() { await act(async () => { root.unmount(); chipRoot.unmount(); }); host.remove(); rail.remove(); chip.remove(); } };
}

await provesAsync({ claim: ['v688.gate0.needs_you_open_job_only', 'v688.gate0.list_marks_needs_you'], id: 'v688.gate0.needs_you_on_the_row_is_this_jobs_and_the_list_is_yellow', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell NeedsYouStrip (jobId) · HubWorkspace job list ← needsYou(jobs)' }, async () => {
  const plan = job('Plan job', { status: 'planned', tasks: [task('A')] });
  const asked = job('Asked job', { status: 'stopped', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'todo', holdpoint: { kind: 'waiting-owner', reason: 'asks', at: 1 } } as never)], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] });
  const quiet = job('Quiet job', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done' })] });
  const m = await mount([quiet, plan, asked]);
  try {
    const rows = [...m.host.querySelectorAll('.hub-jobs .hub-job')];
    assert.deepEqual(rows.filter(r => r.hasAttribute('data-job-needs-you')).map(nameOf).sort(), ['Asked job', 'Plan job'], 'the two that need Ty are marked; the quiet one is not');
    assert.ok(rows.filter(r => r.hasAttribute('data-job-needs-you')).every(r => r.classList.contains('needs-you')));
    assert.ok(!rows.find(r => nameOf(r) === 'Quiet job')!.classList.contains('needs-you'));
    /* v6.8.8.12 s2B (0.2): all Plan job waits for is what Go does, so its row does not say it a second time. */
    await press(rows.find(r => nameOf(r) === 'Plan job'));
    assert.equal(m.host.querySelector('[data-job-sticky-header] [data-needs-you]'), null);
    assert.equal(m.host.querySelector('[data-mission-actions] [data-primary-action]')?.getAttribute('data-primary-action'), 'go', 'Go says it');
    for (const name of ['Asked job']) {
      await press(rows.find(r => nameOf(r) === name));
      const strip = m.host.querySelector('[data-job-sticky-header] [data-needs-you]')!;
      assert.ok(strip, `${name}: Needs you is on its row`);
      const pills = [...strip.querySelectorAll('[data-need]')];
      assert.ok(pills.length >= 1 && pills.every(p => p.hasAttribute('data-need-mine')), `${name}: only its own items`);
      assert.match(strip.textContent!, new RegExp(name));
      assert.doesNotMatch(strip.textContent!, /Plan job/, `${name}: not the other job's`);
      assert.equal(strip.getAttribute('data-needs-you'), String(pills.length), 'the count is what it shows');
    }
    await press(rows.find(r => nameOf(r) === 'Quiet job'));
    assert.equal(m.host.querySelector('[data-job-sticky-header] [data-needs-you]'), null, 'a job that needs nothing shows no Needs you, even while others do');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v688.gate0.rail_spend_matches_money', id: 'v688.gate0.rail_spend_chip_is_the_open_jobs_settled_amount', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubRailSpend ← hubOpenJob ← HubWorkspace; spendTruthLabel(jobSpendTruth(job)) = HubJobPanel Money' }, async () => {
  const spent = job('Spent job', { status: 'done', consentAt: 1, startedAt: 1, totalUsd: 0.008, tasks: [task('A', { status: 'done', spendUsd: 0.008 })] });
  const m = await mount([spent], true);
  try {
    assert.equal(getOpenHubJob(), spent.id, 'Mission Control says which job is open');
    const chip = m.chip.querySelector('[data-hub-rail-spend-value]')!;
    assert.ok(chip, 'the rail\'s spend chip names the open job');
    const money = m.rail.querySelector('[data-jp-money] [data-hub-spend-status] strong')!;
    assert.ok(money, 'the job panel\'s Money row');
    assert.equal(chip.textContent, money.textContent, 'the chip and Money show the same settled figure');
    assert.notEqual(chip.textContent, '$0.00', 'not the $0.00 the space table fell back to');
    assert.match(chip.textContent!, /0\.008|0\.01/);
  } finally { await m.close(); }
  assert.equal(getOpenHubJob(), null, 'leaving Mission Control clears it');
  const host = document.createElement('div'); document.body.append(host); const r = createRoot(host);
  await act(async () => r.render(<HubRailSpend />));
  assert.ok(host.querySelector('[data-hub-rail-spend-none]'), 'no job open: it says so, with no number');
  await act(async () => r.unmount()); host.remove();
});

await provesAsync({ claim: 'v688.gate0.review_criteria_opens_checks', id: 'v688.gate0.review_success_criteria_opens_the_checks_sheet', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace resolveApproval (verification, no task) → Checks sheet AcceptanceContractPanel' }, async () => {
  const contract = { schema: 1 as const, goal: 'Make a small page.', criteria: [{ id: 'c1', statement: 'It looks right to you.', evidenceKind: 'quality' as const, verification: 'You look at it.', required: true, mechanism: 'owner' as const, ownerDisclosure: 'Only you can judge this.' }], generatedBy: { provider: 'anthropic', model: 'claude-sonnet-5-5', at: 1, artifactSeen: false } };
  const planned = job('Owner check job', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05, checks: [{ kind: 'acceptance' }] } as never)], estimate: { plan: 0, job: 0.05 }, acceptanceContract: contract as never });
  const m = await mount([planned]);
  try {
    const blocker = planApprovalBlockers(getJobs()[0]).find(b => b.resolverLabel === 'Review success criteria')!;
    assert.ok(blocker && !blocker.taskId && blocker.resolverLabel === 'Review success criteria', 'a success-criteria blocker names no task');
    await press(m.rail.querySelector('[data-approval-resolver="verification"]'));
    const panel = document.querySelector('[data-acceptance-contract]');
    assert.ok(panel, 'the Checks sheet opens with the success criteria');
    assert.ok(panel!.closest('[role="dialog"]'), 'as a sheet');
    const box = panel!.querySelector('[data-acceptance-criterion="c1"] input[type="checkbox"]') as HTMLInputElement | null;
    assert.ok(box && !box.disabled, 'with its checkbox to press');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v688.gate0.no_draft_cockpit_flash', id: 'v688.gate0.first_render_is_a_loading_line_not_the_draft_composer', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace hubLoading (jobs not ready, or hydration about to pick a job) → .hub-loading' }, async () => {
  /* The very first render, before any effect runs: what Ty saw for a moment on entering the Hub. */
  setJobs([job('Earlier job', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done' })] })]);
  const html = renderToString(<HubWorkspace engine={heldEngine().deps as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={null} active />);
  assert.match(html, /data-hub-loading/, 'a plain loading line');
  assert.doesNotMatch(html, /Set it up by hand|mc-job-title|data-composer/, 'not the old draft composer');
  setJobs([]);
});

finishEvidenceSuite('v6.8.8 Gate 0 · the Hub on screen: Needs you for the open job, yellow jobs, the spend chip, review success criteria, no draft flash · $0');
