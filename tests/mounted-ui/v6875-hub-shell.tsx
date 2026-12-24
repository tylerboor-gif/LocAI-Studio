// v6.8.7.5 Gate 3 — the shell in the REAL HubWorkspace (react-dom, real scheduler behind a held engine):
// no job rail, the header's status sentence and settings summary, the Job settings sheet (no dropdowns), ONE primary
// action that goes through hubCommands (Go → Stop → Reopen), the More sheet, "Needs you" across jobs, the Ledger tab
// owning its subscription, and the artifact viewer's Host line reading real runtime receipts. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ArtifactHostLine, HOST_LINE_EVERY_MS } from '../../src/components/ArtifactHostLine';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobBusy, type HubJob, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { recordLedger } from '../../src/utils/ledger';
import { openRuntimeSession, handleRuntimeMessage, __resetRuntimeHostForTests } from '../../src/utils/artifactRuntimeHost';
import { createStubRuntimeDeps } from '../../src/utils/runtimeDeps';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections, openMoreDom } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement("div")) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const J = (id: string) => getJobs().find(j => j.id === id)!;
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('w', 'anthropic', 'claude-sonnet-5-5', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); };
const byText = (scope: ParentNode, label: string) => [...scope.querySelectorAll('button')].find(b => b.textContent?.trim() === label) ?? null;

async function mount(jobs: HubJob[], engine: unknown = heldEngine().deps, onRender?: () => void) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  const ws = <HubWorkspace engine={engine as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }] } as never} connections={connections as never} settingsRailEl={rail} active />;
  await act(async () => root.render(<><BannerSlot />{onRender ? <Profiler id="hub" onRender={onRender}>{ws}</Profiler> : ws}</>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

await provesAsync({ claim: ['v6875.hub.rail_dissolved', 'v6875.hub.job_settings_sheet', 'v6875.hub.status_sentence'], id: 'v6875.gate3.header_and_settings_sheet', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace banner JobHeadline → JobSettingsSheet (HubJobSettings.tsx)' }, async () => {
  const j = job('Tiny site', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })] });
  const m = await mount([j]);
  try {
    assert.equal(m.rail.querySelector('[data-job-settings-sheet]'), null, 'the settings rail carries no job settings');
    assert.doesNotMatch(m.rail.textContent ?? '', /Job settings|Build crew|Spending posture/, 'the job rail is gone');
    /* v6.8.8.12 s2B (0.2): while the job waits on Ty, its sentence is in the rail's Next step alone. */
    assert.equal(m.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')?.textContent, 'Plan ready · waiting for your Go');
    assert.equal(document.querySelector('[data-job-status-sentence]'), null);
    /* Gate 3b — the header's one-line summary moved into the right rail's Job panel, one row per section (same facts). */
    const row = (id: string) => m.rail.querySelector(`[data-open-job-settings="${id}"]`)!;
    assert.equal(m.host.querySelector('[data-open-job-settings]'), null, 'the header carries no settings one-liner');
    assert.match(row('spending').textContent!, /Spend target \$2\.00 · an alert only, the job does not stop$/);
    assert.match(row('runs').textContent!, /One at a time · review at the end$/);
    await click(row('spending'));
    const sheet = document.querySelector('[data-job-settings-sheet]')!;
    assert.ok(sheet, 'the summary opens the Job settings sheet');
    assert.equal(sheet.querySelectorAll('select').length, 0, 'no dropdowns in the sheet');
    assert.equal(sheet.querySelectorAll('input[type="checkbox"]').length, 0, 'switches, not checkboxes');
    assert.ok(sheet.querySelector('[data-build-crew], .hub-build-crew, [aria-label*="crew" i]') || /crew/i.test(sheet.textContent ?? ''), 'build crew is in the sheet');
    assert.match(sheet.textContent ?? '', /Spending/);
    const review = sheet.querySelector('[role="radiogroup"][aria-label="Review"]')!;
    await click([...review.querySelectorAll('button')].find(b => b.textContent === 'Every task'));
    assert.equal(J(j.id).settings.reviewPolicy, 'every-task', 'the segmented choice is the same setting');
    assert.match(row('runs').textContent!, /review every task$/, 'the summary follows');
    const parallel = sheet.querySelector('[role="radiogroup"][aria-label="Roles at once"]')!;
    await click([...parallel.querySelectorAll('button')].find(b => b.textContent === '3'));
    assert.equal(J(j.id).settings.maxParallel, 3);
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.hub.one_primary_action', id: 'v6875.gate3.primary_go_stop_reopen', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell JobPrimary → hubCommands.go / stop / reopen → real scheduler' }, async () => {
  const engine = heldEngine();
  const j = job('Go job', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })] });
  const m = await mount([j], engine.deps);
  try {
    const cluster = () => m.host.querySelector('[data-mission-actions]')!;
    const primaries = () => [...cluster().querySelectorAll('[data-primary-action]')];
    assert.equal(primaries().length, 1, 'one primary action'); assert.equal(cluster().querySelectorAll('[data-open-more]').length, 1, 'and More');
    assert.equal(primaries()[0].getAttribute('data-primary-action'), 'go');
    await click(primaries()[0]);
    await engine.open(1);
    assert.ok(J(j.id).consentAt, 'Go approved the plan shown'); assert.equal(engine.calls.length, 1, 'and started it');
    await settle();
    assert.deepEqual(primaries().map(b => b.getAttribute('data-primary-action')), ['stop'], 'while it runs, the one step is Stop');
    await click(primaries()[0]);
    await until(() => !isJobBusy(j.id), 'the run stopped');
    await settle(450);
    assert.ok(J(j.id).ownerStoppedAt, 'Stop is recorded as yours');
    assert.deepEqual(primaries().map(b => b.getAttribute('data-primary-action')), ['reopen']);
    await click(primaries()[0]);
    assert.equal(J(j.id).ownerStoppedAt, undefined, 'Reopen went through hubCommands.reopen');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.hub.one_primary_action', id: 'v6875.gate3.more_sheet_actions', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell MoreSheet → hubCommands.archive / unarchive; Diagnostics sheet' }, async () => {
  const done = job('Finished job', { status: 'done', consentAt: 1, startedAt: 1, totalUsd: 0.02, tasks: [task('A', { status: 'done', startedAt: 1, finishedAt: 2 })] });
  const m = await mount([done]);
  try {
    await openMoreDom(m.host);
    const sheet = document.querySelector('[data-more-sheet]')!;
    assert.deepEqual([...sheet.querySelectorAll('[data-more-action]')].map(b => b.getAttribute('data-more-action')), ['chain', 'team', 'diagnostics', 'archive']);   // Gate 4: Team is a sheet, reached from More
    await click(byText(sheet, 'Archive'));
    assert.ok(J(done.id).archivedAt, 'Archive went through hubCommands.archive');
    assert.equal(document.querySelector('[data-more-sheet]'), null, 'picking closes the sheet');
    await openMoreDom(m.host);
    await click(byText(document, 'Unarchive'));
    assert.equal(J(done.id).archivedAt, undefined);
    await openMoreDom(m.host);
    const esc = new Event('keydown', { cancelable: true }); Object.defineProperty(esc, 'key', { value: 'Escape' });
    await act(async () => { window.dispatchEvent(esc); });
    assert.equal(document.querySelector('[data-more-sheet]'), null, 'Escape closes More');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.hub.needs_you_strip', id: 'v6875.gate3.needs_you_mounted', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace NeedsYouStrip ← needsYou(jobs)' }, async () => {
  const plan = job('Plan job', { status: 'planned', tasks: [task('A')] });
  const asked = job('Asked job', { status: 'stopped', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'todo', holdpoint: { kind: 'waiting-owner', reason: 'asks', at: 1 } } as never)], thread: [{ id: 'q1', at: 1, kind: 'question', roleId: 'w', taskId: 'A', text: 'Which colour?', status: 'open' }] });
  const result = job('Result job', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done' })], finalReview: { artifactIds: ['a1'], at: 1 } as never });
  const quiet = job('Quiet job', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done' })] });
  const m = await mount([quiet, plan, asked, result]);
  try {
    const openJob = async (name: string) => {
      const card = [...m.host.querySelectorAll('.hub-jobs .hub-job')].find(r => r.querySelector('.hub-job-name')!.textContent === name) as HTMLElement;
      assert.ok(card, name); await act(async () => card.click()); await settle();
      assert.equal((document.querySelector('.mc-job-title') as HTMLInputElement).value, name);
    };
    const marked = [...m.host.querySelectorAll('.hub-jobs [data-job-needs-you]')].map(r => r.querySelector('.hub-job-name')!.textContent);
    assert.deepEqual([...marked].sort(), ['Asked job', 'Plan job', 'Result job'], 'each job that needs Ty is marked in the job list, the quiet one is not');
    assert.ok([...m.host.querySelectorAll('.hub-jobs .hub-job')].filter(r => r.hasAttribute('data-job-needs-you')).every(r => r.classList.contains('needs-you')), 'the mark is the yellow card style');
    /* v6.8.8 Gate 0 (issue 31): on an open job's sticky row only that job's items show. */
    await openJob('Asked job');
    const strip = m.host.querySelector('[data-job-sticky-header] [data-needs-you]')!;
    assert.ok(strip, 'a question is more than the primary button says: Needs you stays on the sticky row');
    const pills = [...strip.querySelectorAll('[data-need]')];
    assert.ok(pills.length >= 1 && pills.every(b => b.hasAttribute('data-need-mine')), 'every pill on the sticky row is the open job\'s');
    assert.match(strip.textContent!, /Asked job/);
    assert.doesNotMatch(strip.textContent!, /Plan job|Result job|Quiet job/);
    await click(strip.querySelector('[data-need]'));
    await settle();
    assert.equal((document.querySelector('.mc-job-title') as HTMLInputElement | null)?.value, 'Asked job', 'the chip keeps its job open');
    /* v6.8.8.12 s2B (0.2): all Plan job waits for is what Go does, so the strip does not say it again. */
    await openJob('Plan job');
    assert.equal(m.host.querySelector('[data-needs-you]'), null, 'no strip that only repeats Go');
    assert.equal(m.host.querySelector('[data-mission-actions] [data-primary-action]')?.getAttribute('data-primary-action'), 'go', 'the one step is on the row');
    assert.equal(m.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')?.textContent, 'Plan ready · waiting for your Go');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.hub.ledger_subscription_on_tab', id: 'v6875.gate3.ledger_tab_owns_subscription', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace Ledger tab useSyncExternalStore(subscribeLedger) (H06)' }, async () => {
  let commits = 0;
  const j = job('Spending job', { status: 'done', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done' })] });
  const m = await mount([j], undefined, () => { commits++; });
  try {
    await settle(); const before = commits;
    await act(async () => { recordLedger({ space: 'hub', provider: 'anthropic', model: 'claude-sonnet-5-5', usd: 0.01, jobId: 'some-other-job', note: 'FIXTURE' } as never); });
    await settle();
    assert.equal(commits, before, 'a ledger row does not re-render the Hub while the Ledger tab is closed');
    await click([...m.host.querySelectorAll('button[role="tab"]')].find(b => b.textContent?.startsWith('Ledger')));
    await act(async () => { recordLedger({ space: 'hub', provider: 'anthropic', model: 'claude-sonnet-5-5', usd: 0.03, jobId: j.id, taskId: 'A', note: 'FIXTURE' } as never); });
    await settle();
    assert.match(m.host.querySelector('.hub-ledger')!.textContent!, /0\.03/, 'the Ledger tab updates itself');
  } finally { await m.close(); }
});

await provesAsync({ claim: 'v6875.hub.host_line', id: 'v6875.gate3.host_line_real_receipts', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactHostLine ← runtimeReceipts ← handleRuntimeMessage (real host)' }, async () => {
  __resetRuntimeHostForTests();
  const session = openRuntimeSession({ artifactId: 'chess-fixture', revision: 2, stateCapabilities: [], title: 'Chess' });
  const { deps } = createStubRuntimeDeps({});
  const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
  try {
    await act(async () => root.render(<ArtifactHostLine sessionId={session.id} />));
    assert.match(host.textContent!, /asked the host for nothing yet/);
    await act(async () => { await handleRuntimeMessage(session.id, { v: 2, type: 'runtime.request', requestId: 'move0001', sessionId: session.id, nonce: session.nonce, artifactId: session.artifactId, revision: session.revision, capability: 'state.write', payload: { key: 'board', value: 'e4' } }, deps); });
    await settle(HOST_LINE_EVERY_MS + 200);
    const line = host.querySelector('[data-host-capability="state.write"]')!;
    assert.ok(line, 'the Host line shows the request');
    assert.equal(line.getAttribute('data-host-code'), 'undeclared');
    assert.match(line.textContent!, /The page asked to save its state · refused: not declared/);
  } finally { await act(async () => root.unmount()); host.remove(); }
});

finishEvidenceSuite('v6.8.7.5 Gate 3 · the shell in the real Hub: no rail, one primary, More, Needs you, Ledger tab, Host line · $0');
