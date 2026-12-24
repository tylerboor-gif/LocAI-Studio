// v6.8.8.5 session 3, Gate U — the sticky row is one line, and a job has one clear next step. In the REAL HubWorkspace
// (react-dom, a held engine, the real settings rail):
//   · U1: a stop for Ty, and a checks-failed decision, show their choices on the sticky row and NOT their sentence; the
//     sentence is in the "Needs you" pill's popover (with a "Show me" that goes where the pill went); the right rail keeps it;
//   · U2: no job headline while the Lead plans (the state chip already says so), and it is there otherwise;
//   · U3: the build sheet's spend limit has its label and selector in one head;
//   · U4: a writer that changed nothing opens its choices at once (no ✕); a blocked job's step is an enabled button that
//     opens the state pill at its Blocked section; a job with nothing to run keeps a disabled statement. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { HubBuildSheet } from '../../src/components/HubBuildSheet';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, stopJob, isJobPlanning, type HubJob, type HubTask } from '../../src/utils/hub';
import { openContextChip } from '../../src/components/MissionHeader';
import { CI_NO_CHANGE } from '../../src/utils/hubCiLane';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const checks = (pass: number, fail: number) => [...Array(pass).fill(0).map((_, i) => ({ kind: 'file-exists', target: `p${i}.txt`, passed: true, detail: 'present' })), ...Array(fail).fill(0).map((_, i) => ({ kind: 'interactive-web', target: `f${i}`, passed: false, detail: 'the move did not register' }))] as never;
function job(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, ...over };
}
const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }] };
async function mount(jobs: HubJob[], engine: unknown = heldEngine().deps) {
  setJobs(jobs);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  const sticky = () => host.querySelector('[data-job-sticky-header]')!;
  const row = () => sticky().querySelector('[data-primary-row]')!;
  return { host, rail, sticky, row, async close() { openContextChip(null); await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

try {
  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.stop_row_has_choices_popover_has_the_sentence', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell rowSentences / StopInPlace onRow / NeedsYouStrip sentences ← HubWorkspace sticky header; HubJobPanel keeps StopInPlace' }, async () => {
    const stopped = job('Stopped site', { status: 'stopped', consentAt: 1, startedAt: 1,
      tasks: [task('A', { title: 'Build board', status: 'todo', holdpoint: { kind: 'paused-safely', reason: 'the page was closed or reloaded', at: 1 } as never })] });
    const m = await mount([stopped]);
    try {
      const sticky = m.sticky(), row = m.row();
      const stop = row.querySelector('[data-owner-stop]');
      assert.ok(stop, 'the stop\'s choices are on the sticky row');
      assert.deepEqual([...stop!.querySelectorAll('[data-stop-choice]')].map(b => b.getAttribute('data-stop-choice')), ['continue', 'stop-job'], 'Continue and Stop the job are buttons');
      assert.ok(!sticky.querySelector('[data-owner-stop-text]'), 'the row does not say why beside the buttons');
      const sentence = text(sticky.querySelector('[data-need-popover] [data-need-sentence]'));
      assert.match(sentence, /^"Build board" stopped \(the page was closed or reloaded\)\./, 'the Needs-you popover holds the sentence');
      assert.match(stop!.querySelector('[data-stop-choice="continue"]')!.getAttribute('title')!, /^"Build board" stopped/, 'and the button\'s title carries it');
      const pill = sticky.querySelector('[data-need-popover] [data-context-chip] summary')!;
      assert.match(text(pill), /^Stopped site · /, 'the pill is the job\'s one Needs-you pill');
      assert.equal(sticky.querySelectorAll('[data-need-popover]').length, 1, 'one popover');
      const show = sticky.querySelector('[data-need-popover] button[data-need]');
      assert.equal(text(show), 'Show me', 'the popover offers Show me, which keeps the old pill\'s attributes');
      assert.equal(show!.getAttribute('data-need'), 'stop'); assert.ok(show!.hasAttribute('data-need-mine'));
      /* The right rail's copy is not the sticky row: it keeps its sentence. */
      assert.match(text(m.rail.querySelector('[data-owner-stop-text]')), /^"Build board" stopped \(the page was closed or reloaded\)\./, 'the right rail still says why');
      assert.ok(m.rail.querySelector('[data-owner-stop] [data-stop-choice="continue"]'), 'with its choices');
    } finally { await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.decision_row_has_choices_popover_has_the_sentence', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell DecideInPlace onRow / rowSentences(decision) ← HubWorkspace sticky header; HubJobPanel keeps the why' }, async () => {
    const paused = job('Chess repair', { status: 'stopped', consentAt: 1, startedAt: 1,
      tasks: [
        task('A', { title: 'Build board', status: 'done', startedAt: 1, finishedAt: 2, estimateUsd: 0.05, checkResults: checks(2, 6), verification: 'failed', producedFiles: ['index.html'] }),
        task('A-r1', { title: 'Repair board', status: 'review', repairOfTaskId: 'A', repairRootTaskId: 'A', startedAt: 3, finishedAt: 4, checkResults: checks(3, 5), verification: 'failed', producedFiles: ['index.html'] } as never),
      ] });
    const m = await mount([paused]);
    try {
      const sticky = m.sticky();
      await click(m.row().querySelector('[data-decide]'));
      const choices = m.row().querySelector('[data-decide-choices]')!;
      assert.ok(choices, 'the choices open on the sticky row');
      assert.ok(choices.querySelector('[data-decision="repair"]') && choices.querySelector('[data-decision="accept-anyway"]'), 'Repair again and Accept anyway are there');
      assert.ok(choices.querySelector('[data-decide-close]'), 'a decision with something to decide keeps its close');
      assert.ok(!sticky.querySelector('[data-decide-why]'), 'no sentence beside the buttons on the row');
      assert.doesNotMatch(text(choices), /5 of 8 checks failed/, 'the choices are only buttons');
      const sentences = [...sticky.querySelectorAll('[data-need-popover] [data-need-sentence]')].map(text);
      assert.ok(sentences.some(s => /5 of 8 checks failed after 1 repair/.test(s)), `the Needs-you popover holds the sentence (got ${sentences.join(' | ')})`);
      assert.ok(sticky.querySelector('[data-need-popover] button[data-need="decision"]'), 'and its Show me goes where the pill went');
      /* The right rail's own Decide keeps its words beside the buttons. */
      await click(m.rail.querySelector('[data-decide]'));
      assert.match(text(m.rail.querySelector('[data-decide-choices] [data-decide-why]')), /5 of 8 checks failed after 1 repair/, 'the right rail still says why');
    } finally { await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.no_headline_while_the_lead_plans', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace sticky header: JobHeadline only when !planning' }, async () => {
    const planned = job('Plan ready', { status: 'planned', tasks: [task('A', { estimateUsd: 0.05 })], estimate: { plan: 0, job: 0.05 } });
    const m1 = await mount([planned]);
    try {
      /* v6.8.8.12 s2B (0.2): a job that waits on Ty says it in the rail's Next step, not a second time under the title. */
      assert.equal(text(m1.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')), 'Plan ready · waiting for your Go');
      assert.ok(!m1.host.querySelector('[data-job-headline]'), 'no headline while it waits on Ty');
    } finally { await m1.close(); }
    const m0 = await mount([job('Finished job', { status: 'done', consentAt: 1, startedAt: 1, finishedAt: 2, tasks: [task('A', { status: 'done', startedAt: 1, finishedAt: 2 })] })]);
    try {
      const said = text(m0.host.querySelector('[data-job-headline] [data-job-status-sentence]'));
      assert.ok(said.length > 0, 'a job that neither plans nor waits on Ty has its headline');
      assert.equal(said, text(m0.rail.querySelector('[data-hub-job-panel] .hub-jp-sentence')));
    } finally { await m0.close(); }
    const draft = job('Planning now', { status: 'draft', tasks: [] });
    const eng = heldEngine();
    const m2 = await mount([draft], eng.deps);
    const planning = planJob(eng.deps, draft.id);
    try {
      await until(() => isJobPlanning(draft.id), 'planning live'); await settle();
      assert.ok(m2.host.querySelector('[data-mission-state="planning"]'), 'the state chip says the Lead is planning');
      assert.ok(!m2.host.querySelector('[data-job-headline]'), 'no headline sentence under it');
    } finally { stopJob(draft.id); await planning.catch(() => {}); await m2.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.build_sheet_spend_head', evidence: ['production-mount', 'source-static'], sourceRef: 'HubBuildSheet data-build-spend-head ← 86-hub-packs.css .hub-build-head' }, async () => {
    const j = newJob('Change the message', '', 'Say that LocAI stopped checking.', { output: 'job', jobCeilingUsd: 2 } as never);
    j.roles = [role('lead', 'claude', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('builder', 'gpt', 'gpt-6-sol')];
    j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 2226, label: 'self' } } as never;
    j.build = { ticket: { id: 'gh-131', number: 131, title: 'Say it' }, rootId: 'self', receipts: [], events: [] };
    setJobs([j]);
    setHealTransport(async path => path.startsWith('status')
      ? { ok: true, body: { ok: true, staged: true, scripts: { scripts: [{ name: 'typecheck', command: 'tsc -b', kind: 'typecheck', status: 'available' }], proposal: { required: ['typecheck'], advisory: [] } } } }
      : { ok: true, body: { ok: true } });
    const oldFetch = globalThis.fetch;
    const view = { ok: true, pack: { schema: 1, kind: 'default', touches: [], tests: [], entries: [{ path: 'README.md', bytes: 10, hash: 'h', purpose: null }], files: 3, count: 3, bytes: 100, cap: { maxEntries: 2000, maxTotalBytes: 64 * 1024 * 1024 }, overCap: false, whole: { entries: 3, bytes: 100 }, excluded: [], folders: [] }, choice: null };
    globalThis.fetch = (async () => new Response(JSON.stringify(view), { headers: { 'content-type': 'application/json' } })) as typeof fetch;
    setGitHubTransportForTests((async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).endsWith('/session') ? { ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } } : { ok: true, value: { branch: 'claude/x', detached: false, head: 'a'.repeat(40), remoteTip: 'a'.repeat(40), relation: 'same' } }), { headers: { 'content-type': 'application/json' } })) as never);
    const inputs = { connections: [{ id: 'openai', connected: true }, { id: 'anthropic', connected: true }], catalogs: { gpt: [{ id: 'gpt-6-sol' }], claude: [{ id: 'claude-sonnet-5' }] } };
    const host = document.createElement('div'); document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => { root.render(<HubBuildSheet job={getJobs()[0]} commands={{} as never} inputs={inputs} onClose={() => {}} />); });
      await until(() => !!host.querySelector('[data-build-spend-line]'), 'the sheet shows');
      const spend = host.querySelector('[data-build-spend]')!, head = spend.querySelector('[data-build-spend-head]');
      assert.ok(head, 'the spend limit has a head');
      assert.ok(head!.parentElement === spend, 'the head is the spend row\'s own first block');
      assert.ok(spend.firstElementChild === head, 'it comes before the sentence');
      assert.equal(text(head!.firstElementChild), 'Spend limit', 'the label is first');
      assert.ok(head!.querySelector('[role="radiogroup"]') ?? head!.lastElementChild!.matches('[role="radiogroup"], [data-segmented]') ?? head!.lastElementChild, 'the selector is last, on the same line');
      const amounts = [...head!.querySelectorAll('[role="radio"]')].map(r => r.textContent);
      assert.ok(amounts.length >= 2 && amounts.every(a => /^\$\d/.test(a ?? '')), `the amounts are in the head (got ${amounts.join(' ')})`);
      assert.equal(spend.querySelectorAll('[role="radio"]').length, amounts.length, 'and nowhere else in the row');
      assert.ok(spend.lastElementChild === host.querySelector('[data-build-spend-line]'), 'the sentence is under it');
      /* No layout engine here: the placement is read from the stylesheet the app imports. */
      const css = readFileSync('src/styles/86-hub-packs.css', 'utf8');
      const rule = /\.hub-build-sheet \.hub-build-head \{([^}]*)\}/.exec(css)?.[1] ?? '';
      assert.match(rule, /display:\s*flex/); assert.match(rule, /justify-content:\s*space-between/);
      assert.match(css, /\.hub-build-sheet \.hub-build-head > :last-child \{[^}]*margin-left:\s*auto/, 'the selector is right-justified');
    } finally { await act(async () => { root.unmount(); }); host.remove(); globalThis.fetch = oldFetch; setHealTransport(null); setGitHubTransportForTests(null); setJobs([]); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.no_change_opens_its_choices_at_once', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell DecideInPlace (open when decision.noChange; no close) ← hubNextStep verificationDecision' }, async () => {
    const nothing = job('Nothing to change', { status: 'stopped', consentAt: 1, startedAt: 1, codeJob: { lane: 'ci-verified' } as never,
      tasks: [task('A', { title: 'Change the message', status: 'review', startedAt: 1, finishedAt: 2, verification: 'failed', producedFiles: ['index.html'],
        checkResults: [{ kind: 'script', target: CI_NO_CHANGE, passed: false, detail: 'The writer made no change to the copy, so nothing was pushed and nothing was checked.', inconclusive: 'unavailable' }] } as never)] });
    const m = await mount([nothing]);
    try {
      const sticky = m.sticky();
      assert.ok(!m.row().querySelector('[data-decide]'), 'no Decide button to press first');
      const choices = m.row().querySelector('[data-decide-choices]');
      assert.ok(choices, 'the choices are open on the row at once');
      assert.equal(text(choices!.querySelector('[data-decision="close-no-change"]')), 'Close · nothing to change');
      assert.ok(choices!.querySelector('[data-decision="repair"]'), 'and Repair');
      assert.ok(!choices!.querySelector('[data-decide-close]'), 'with no ✕ to close them');
      assert.ok(!sticky.querySelector('[data-decide-why]'), 'no sentence beside them');
      assert.match(text(sticky.querySelector('[data-need-popover] [data-need-sentence]')), /^The writer made no change/, 'the popover says why');
      /* The choice still works: Close sends the job to done without a model call. */
      await click(choices!.querySelector('[data-decision="close-no-change"]'));
      assert.equal(getJobs()[0].status, 'done', 'Close · nothing to change closed the job');
    } finally { await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6885.s3.gate_u.blocked_step_is_a_button_that_opens_blocked', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubShell JobPrimary run-blocked (data-show-blocked) → HubWorkspace onShowBlocked → openContextChip(job-state)' }, async () => {
    const blocked = job('Blocked site', { status: 'stopped', consentAt: 1, startedAt: 1,
      tasks: [task('A', { title: 'Build board', status: 'blocked', blockedReason: 'Verification failed.', startedAt: 1, finishedAt: 2, checkResults: checks(1, 2), verification: 'failed' }),
        task('B', { title: 'Write notes', status: 'todo', dependsOn: ['A'] })] });
    const m = await mount([blocked]);
    try {
      const btn = m.row().querySelector('[data-show-blocked]') as HTMLButtonElement | null;
      assert.ok(btn, 'a blocked job\'s step is the Show-blocked button');
      assert.equal(btn!.disabled, false, 'enabled');
      assert.match(text(btn), /^Resolve \d+ blocked tasks?$/);
      assert.match(btn!.getAttribute('title') ?? '', /Opens the Blocked section/, 'its title still says what it opens');
      const bp = m.sticky().querySelector('[data-need-popover]');
      assert.ok(bp, 'a blocked job has a Needs-you pill on the sticky row');
      assert.match(text(bp!.querySelector('summary')), /^Blocked site · \d+ tasks? blocked · your call$/);
      assert.ok(text(bp!.querySelector('[data-need-sentence]')).length > 0, 'its reason is a sentence in the popover');
      assert.equal(text(bp!.querySelector('button[data-need="blocked"]')), 'Show me', 'with Show me');
      const pill = () => m.sticky().querySelector('details[data-context-chip="job-state"]') as HTMLDetailsElement;
      assert.equal(pill().hasAttribute('open'), false, 'the state pill is closed first');
      assert.ok(pill().querySelector('[data-state-section="blocked"]'), 'its Blocked section exists');
      await click(btn);
      assert.equal(pill().hasAttribute('open'), true, 'pressing it opens the job-state popover');
      assert.ok(pill().querySelector('[data-state-section="blocked"] [data-blocked-actions]'), 'at its Blocked section, with each task\'s choices');
    } finally { await m.close(); }
    /* Nothing that can run, nothing blocked: still a disabled statement, never a button that does nothing. */
    const idle = job('Idle site', { status: 'stopped', consentAt: 1, startedAt: 1, tasks: [task('A', { status: 'done', result: 'Done.', startedAt: 1, finishedAt: 2 })] });
    const m2 = await mount([idle]);
    try {
      const step = m2.row().querySelector('[data-run-blocked]') as HTMLButtonElement | null;
      assert.ok(step, 'the step is a statement');
      assert.equal(text(step), 'Nothing to run');
      assert.equal(step!.disabled, true, 'disabled');
      assert.ok(!m2.row().querySelector('[data-show-blocked]'), 'it does not offer the blocked button');
      assert.equal(m2.row().querySelector('[data-run-blocked]')!.getAttribute('title'), 'There is no task left to run.', 'its reason stays in the title');
      assert.ok(!m2.sticky().querySelector('[data-need-popover]'), 'nothing is blocked and nothing waits on Ty, so there is no Needs-you pill');
    } finally { await m2.close(); }
    /* A job whose publishing grant ended: Renew is the one step. */
    const ended = job('Ended grant', { status: 'stopped', consentAt: 1, startedAt: 1, codeJob: { lane: 'ci-verified' } as never,
      build: { grant: { branch: 'locai/job-x', expiresAt: 1 }, receipts: [{ publication: 'pushed' }] } as never, tasks: [task('A', { status: 'todo' })] });
    const m3 = await mount([ended]);
    try {
      const renew = m3.row().querySelector('[data-renew-grant]');
      assert.ok(renew, 'Renew the publishing grant is the step');
      assert.match(renew!.getAttribute('title') ?? '', /^Its publishing grant ended/, 'the reason is still in the button\'s title');
      const gp = m3.sticky().querySelector('[data-need-popover]');
      assert.ok(gp, 'a grant that ended has a Needs-you pill on the sticky row');
      assert.match(text(gp!.querySelector('summary')), /^Ended grant · publishing grant ended · renew it$/);
      assert.match(text(gp!.querySelector('[data-need-sentence]')), /^Its publishing grant ended/, 'its reason is a sentence in the popover');
      assert.equal(text(gp!.querySelector('button[data-need="grant"]')), 'Show me', 'with Show me');
    } finally { await m3.close(); }
  });
} finally { setJobs([]); }

finishEvidenceSuite('v6.8.8.5 session 3 Gate U · one sticky row, one clear next step · $0');
