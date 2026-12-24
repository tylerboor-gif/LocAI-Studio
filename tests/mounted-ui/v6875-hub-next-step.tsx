// v6.8.7.5 Gate 3b — the corrective in the REAL HubWorkspace (react-dom, the real scheduler behind a held engine, the real
// settings rail): the button says what the status says and the one next step pulses (with its "Needs you" chip); the
// right rail's Job panel (Next step, Crew, Checks, Money, the three settings rows, Files) and what left the centre; the
// stage-strip rule; recovery advice as a neutral note; the reply box (To follows whoever is mid-turn, a greyed button
// says why in words); passing checks folded; the decision card when checks failed. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const checks = (pass: number, fail: number) => [...Array(pass).fill(0).map((_, i) => ({ kind: 'file-exists', target: `p${i}.txt`, passed: true, detail: 'present' })), ...Array(fail).fill(0).map((_, i) => ({ kind: 'interactive-web', target: `f${i}`, passed: false, detail: 'the move did not register' }))] as never;
const paused = (over: Partial<HubJob> = {}) => job('Chess repair', {
  status: 'stopped', consentAt: 1, startedAt: 1,
  tasks: [
    task('A', { title: 'Build board', status: 'done', startedAt: 1, finishedAt: 2, estimateUsd: 0.05, checkResults: checks(2, 6), verification: 'failed', producedFiles: ['index.html'] }),
    task('A-r1', { title: 'Repair board', status: 'review', repairOfTaskId: 'A', repairRootTaskId: 'A', startedAt: 3, finishedAt: 4, checkResults: checks(3, 5), verification: 'failed', producedFiles: ['index.html'] } as never),
  ], ...over,
});
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); };

async function mount(jobs: HubJob[], engine: unknown = heldEngine().deps) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

await provesAsync({ claim: 'v6875b.one_next_step', id: 'v6875.gate3b.go_says_what_status_says_and_pulses', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell JobPrimary (Go label, NextRing) ← hubNextStep.nextStep; NeedsYouStrip pulse' }, async () => {
  const j = job('Tiny site', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })], estimate: { job: 0.05 } as never });
  const other = job('Other plan', { status: 'planned', tasks: [task('A')] });
  const m = await mount([j, other]);
  try {
    /* v6.8.8.12 s2B (0.2): a job that waits on Ty says it once, in the rail's Next step; no headline under the title repeats it. */
    assert.equal(m.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')?.textContent, 'Plan ready · waiting for your Go');
    assert.equal(document.querySelector('[data-job-status-sentence]'), null);
    /* v6.8.8 Gate 0 (issue 31): another job's chip is not on the open job's row; its yellow card in the job list opens it. */
    const card = [...m.host.querySelectorAll('.hub-jobs [data-job-needs-you]')].find(r => r.querySelector('.hub-job-name')!.textContent === j.name) as HTMLElement;
    assert.ok(card, 'the job is marked in the list'); await act(async () => card.click()); await settle();
    const go = m.host.querySelector('[data-mission-actions] [data-primary-action="go"]')!;
    assert.match(go.textContent!, /^Go · est \$\d+\.\d\d$/, `the button says what the status says, with the plan estimate (got "${go.textContent}")`);
    assert.doesNotMatch(m.host.textContent!, /Approve & run/);
    const ring = go.closest('.is-next')!;
    assert.ok(ring, 'the one next step pulses'); assert.equal(ring.getAttribute('data-next-step'), 'go');
    assert.equal(document.querySelectorAll('.hub-next.is-next').length, 2, 'one step: the header and its copy in the rail\'s Next step, nothing else');
    assert.ok(m.rail.querySelector('[data-jp-primary] .is-next [data-primary-action="go"]'), 'the rail\'s copy is the same step');
    const chips = [...m.host.querySelectorAll('[data-need]')];
    const selected = [j, other].find(x => x.name === (document.querySelector('.mc-job-title') as HTMLInputElement).value)!;
    assert.equal(chips.length, 0, 's2B: a chip that only repeats Go is not drawn on the open job\'s row');
    assert.equal(m.host.querySelectorAll('.hub-jobs [data-job-needs-you]').length, 2, 'both plans wait for Go: both are marked in the job list');
    assert.equal(selected.id, j.id, 'the card opened its job');
    await click(go);
    await settle();
    assert.ok(J(j.id).consentAt, 'Go went through hubCommands.go');
    assert.equal(m.host.querySelector('[data-mission-actions] .is-next'), null, 'Stop does not pulse: it is not a next step');
    await act(async () => { (m.host.querySelector('[data-stop-job]') as HTMLButtonElement).click(); });
    await until(() => !isJobBusy(j.id), 'stopped');
    await settle(450);
  } finally { await m.close(); }
});

provesStatic({ claim: 'v6875b.one_next_step', id: 'v6875.gate3b.pulse_reduced_motion', sourceRef: 'src/styles/84-hub-next-step.css' }, () => {
  const css = readFileSync('src/styles/84-hub-next-step.css', 'utf8');
  assert.match(css, /:is\(\.hub-next, \.hub-need, \.hub-need-pop, \.rt-perm-slot\)\.is-next \{ animation: hub-next-pulse/);
  assert.doesNotMatch(css, /(^|[\s,])\.is-next\b/m, 'never every .is-next: the New models steps use that name too');
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*:is\([^)]*\)\.is-next \{ animation: none; outline: 2px solid var\(--ui-accent\)/, 'reduced motion: a steady outline instead');
  assert.match(css, /\.srail:has\(\[data-hub-job-panel\]\) \.srail-note \{ display: none; \}/, 'the Job panel takes the place of the generic tab note');
  assert.match(readFileSync('src/index.css', 'utf8'), /84-hub-next-step\.css/);
});

await provesAsync({ claim: 'v6875b.job_panel', id: 'v6875.gate3b.rail_job_panel', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace portal → HubJobPanel ← hubNextStep.jobPanel; sheets: member peek, Spend details, Job settings at a section' }, async () => {
  const j = job('Panel job', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })] });
  const m = await mount([j]);
  try {
    const panel = m.rail.querySelector('[data-hub-job-panel]')!;
    assert.ok(panel, 'the rail shows the Job panel');
    assert.deepEqual([...panel.querySelectorAll('[data-jp], [data-jp-checks], [data-jp-money]')].map(e => e.getAttribute('data-jp') ?? (e.hasAttribute('data-jp-checks') ? 'checks' : 'money')), ['next', 'crew', 'checks', 'money', 'settings', 'files'], 'in this order');
    assert.match(panel.querySelector('[data-jp="next"]')!.textContent!, /Plan ready · waiting for your Go/);
    assert.match(panel.querySelector('[data-jp-member="w"]')!.textContent!, /Writer.*1 task to do/, 'one row per member with what they are doing');
    assert.match(panel.querySelector('[data-jp-checks]')!.textContent!, /Checks.*No checks yet/);
    const money = panel.querySelector('[data-jp-money]')!;
    assert.equal(money.querySelectorAll('[data-hub-spend-status]').length, 1); assert.match(money.textContent!, /spent \/ \$2\.00/, 'settled against the job\'s limit');
    assert.deepEqual([...panel.querySelectorAll('[data-open-job-settings]')].map(b => b.getAttribute('data-open-job-settings')), ['runs', 'spending', 'limits', 'crew']);
    /* What left the centre. */
    assert.equal(m.host.querySelector('[data-plan-action-row]'), null, 'no readiness row under the tabs');
    assert.equal(m.host.querySelector('[data-open-job-settings]'), null, 'no settings one-liner in the header');
    assert.equal(m.host.querySelector('[data-job-progress]'), null, 'a one-task job shows no stage strip');
    /* Each row opens its thing. */
    await click(panel.querySelector('[data-jp-member="w"]'));
    assert.ok(document.querySelector('[data-hub-thread="peek"][data-thread-scope="member:w"]'), 'a member row opens that member\'s peek');
    await click(document.querySelector('[aria-label="Close"]'));
    await click(m.rail.querySelector('[data-jp-money]'));
    const spend = document.querySelector('[data-spend-details-open]')!;
    assert.ok(spend && /Job economics/.test(spend.textContent!), 'Money opens Spend details, already open');
    await click(document.querySelector('[aria-label="Close"]'));
    await click(m.rail.querySelector('[data-open-job-settings="crew"]'));
    const sheet = document.querySelector('[data-job-settings-sheet]')!;
    assert.equal(sheet.getAttribute('data-settings-focus'), 'crew', 'the sheet opens at the section the row named');
    assert.ok(sheet.querySelector('[data-settings-section="crew"]'));
    assert.match(sheet.textContent!, /Crew and recovery/);
    const note = sheet.querySelector('[data-recovery-note]')!;
    assert.ok(note, 'recovery advice is in the Crew and recovery section');
    assert.ok(note.classList.contains('hub-note'), 'as a neutral note'); assert.equal(note.closest('.is-warn, .is-danger, .tone-warn'), null, 'not amber: nothing has failed');
    assert.match(note.textContent!, /If a worker stops/);
    await click(document.querySelector('[aria-label="Close"]'));
    await click(m.rail.querySelector('[data-jp-checks]'));
    assert.ok(document.querySelector('[role="dialog"][aria-label="Checks"], .hub-sheet'), 'Checks opens the success criteria before there is an artifact');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875b.job_panel', id: 'v6875.gate3b.strip_rule_and_approved_setup', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace banner showStageStrip; HubJobPanel Approved setup → Retained setup sheet' }, async () => {
  /* Gate 4 — size decides (hubSize.ts): the strip belongs to a large job (a code job), not to a task count. */
  const big = job('Code job', { status: 'planned', codeJob: { mode: 'fix' } as never, tasks: [task('A'), task('B'), task('C')] });
  let m = await mount([big]);
  try { assert.ok(document.querySelector('[data-job-progress] .hub-stages.is-compact'), 'a code job: the stage strip shows'); } finally { await m.close(); }
  const ran = job('Small finished', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done', startedAt: 1, finishedAt: 2 })] });
  m = await mount([ran]);
  try {
    assert.equal(document.querySelector('[data-job-progress]'), null, 'one task: no strip');
    await click(m.rail.querySelector('[data-open-retained-setup]'));
    assert.ok(document.querySelector('[aria-label="Retained setup"]'), 'the strip\'s Draft step (Retained setup) is still one click away');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875b.reply_box', id: 'v6875.gate3b.to_follows_mid_turn_and_reasons_in_words', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView ← hubNextStep.defaultRecipient / sendReason; real scheduler midTurnRoleIds' }, async () => {
  const engine = heldEngine();
  const j = job('Talk job', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })] });
  const m = await mount([j], engine.deps);
  try {
    const thread = () => m.host.querySelector('[data-hub-thread="job"]')!;
    const pressed = () => thread().querySelector('[data-thread-to][aria-pressed="true"]')?.getAttribute('data-thread-to');
    assert.equal(pressed(), 'lead', 'nobody is mid-turn: To is the Lead');
    const why = thread().querySelector('[data-thread-why-mode="steer"]')!;
    assert.ok(why, 'the greyed Steer now says why, beside the buttons'); assert.match(why.textContent!, /Steer now: Nobody is mid-turn, so there is nothing to steer\./);
    assert.equal((thread().querySelector('[data-thread-send="steer"]') as HTMLButtonElement).disabled, true);
    await click(m.host.querySelector('[data-mission-actions] [data-primary-action="go"]'));
    await engine.open(1); await settle();
    assert.equal(pressed(), 'w', 'the Writer is mid-turn: To follows it');
    assert.equal(thread().querySelector('[data-thread-why-mode="steer"]'), null, 'Steer now is live, so it has no reason');
    assert.match(thread().querySelector('[data-thread-why-mode="ask"]')!.textContent!, /Ask now: .*mid-turn/);
    await click(thread().querySelector('[data-thread-to="lead"]'));
    assert.match(thread().querySelector('[data-thread-why-mode="steer"]')!.textContent!, /Lead is not mid-turn; Writer is\./, 'picking someone else says who to pick');
    await act(async () => { (m.host.querySelector('[data-stop-job]') as HTMLButtonElement).click(); });
    await until(() => !isJobBusy(j.id), 'stopped'); await settle(450);
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875b.thread_shape', id: 'v6875.gate3b.checks_fold_and_decision_card', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubThreadView PassedChecks / DecisionCard → hubCommands.acceptAnyway; header Decide pulses; Needs you decision chip' }, async () => {
  const j = paused();
  const m = await mount([j]);
  try {
    assert.equal(m.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')?.textContent, 'Waiting for your decision · 5 of 8 checks failed after 1 repair');
    assert.equal(document.querySelector('[data-job-status-sentence]'), null, 's2B: no second copy under the title');
    const decide = m.host.querySelector('[data-mission-actions] [data-primary-action="decide"]')!;
    assert.equal(decide.textContent, 'Decide'); assert.equal(decide.closest('.is-next')?.getAttribute('data-next-step'), 'decide', 'Decide is the one step and it pulses');
    assert.ok(m.host.querySelector('[data-need="decision"][data-need-next]'), 'its "Needs you" chip pulses too');
    await click(decide);
    await settle(80);
    const thread = m.host.querySelector('[data-hub-thread="job"]')!;
    /* Passing checks: one line per run; each failed check keeps its own line. */
    const folds = [...thread.querySelectorAll('[data-thread-entry="passed"]')];
    assert.deepEqual(folds.map(f => f.getAttribute('data-passed-count')), ['2', '3'], 'two attempts: 2 and 3 passing checks, one line each');
    assert.match(folds[1].textContent!, /3 checks passed.*Show/);
    assert.equal(thread.querySelectorAll('[data-thread-entry="check"][data-entry-status="fail"]').length, 11, 'every failed check keeps its line (6 + 5)');
    await click(folds[1].querySelector('[data-passed-toggle]'));
    assert.equal(folds[1].querySelectorAll('[data-thread-entry="check"]').length, 3, 'Show lists them');
    /* The decision card ends the thread. */
    const list = thread.querySelector('.hub-thread-list')!;
    const card = list.lastElementChild!;
    assert.ok(card.hasAttribute('data-decision-card'), 'the thread ends with the decision card');
    assert.match(card.textContent!, /^5 of 8 checks failed after 1 repair\./);
    assert.deepEqual([...card.querySelectorAll('[data-decision]')].map(b => b.textContent), ['Repair again · est $0.05', 'Accept anyway'], 'Repair again with its estimate, and Accept anyway (Open artifact appears when the repair made an artifact)');
    await click(card.querySelector('[data-decision="accept-anyway"]'));
    assert.equal(J(j.id).tasks.find(t => t.id === 'A-r1')!.status, 'done', 'Accept anyway went through hubCommands.acceptAnyway');
    await settle();
    assert.equal(m.host.querySelector('[data-decision-card]'), null, 'nothing left to decide');
  } finally { await m.close(); }
  const limit = paused({ settings: { ...paused().settings, maxRepairs: 1 } });
  const m2 = await mount([limit]);
  try {
    await click(m2.host.querySelector('[data-primary-action="decide"]')); await settle(80);
    const card = m2.host.querySelector('[data-decision-card]')!;
    assert.equal((card.querySelector('[data-decision="repair"]') as HTMLButtonElement).disabled, true);
    assert.match(card.querySelector('[data-decision-why]')!.textContent!, /repair limit is reached \(1 of 1\)/, 'a greyed choice says why, in words');
  } finally { await m2.close(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 3b · one next step, the rail Job panel, the reply box, the thread\'s shape, in the real Hub · $0');
