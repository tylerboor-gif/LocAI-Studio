// v6.8.7.5 Gate 7 — a ticket job in the REAL HubWorkspace (react-dom, a held engine, a substituted launcher).
// 1. The tabs always answer: with the Team sheet open, Plan and then Job, Board, Crew and Ledger each show their own
//    content, while planning is in flight and after it fails.
// 2. The Team sheet on a code job is the crew and nothing else, and a crew row in the side panel opens it on that member.
// $0, no model, no network.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, isJobPlanning, type HubJob } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeBrief } from '../../src/utils/hubBrief';
import { setHealTransport } from '../../src/utils/healClient';
import { setGitHubTransportForTests } from '../../src/utils/githubClient';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections, openMoreDom } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

/* This DOM has no layout engine. */(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
/* It has no focus either: record which element the page moved focus to. */
let focused: Element | null = null;
(Object.getPrototypeOf(document.createElement('div')) as { focus: (this: Element) => void }).focus = function () { focused = this; };
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
setHealTransport(async () => ({ ok: true, body: { ok: true, staged: true } }));
/* v6.8.8.4 Gate C (rule 19): Plan on a repository job first reads the job's base (the launcher's `base`: commit, branch, GitHub's tip); here the
   branch is on GitHub at the copy's commit, so Plan plans. (A refusal before any planning call is v6884-gate-c-drive.) */
setGitHubTransportForTests((async (input: RequestInfo | URL) => new Response(JSON.stringify(String(input).endsWith('/session') ? { ok: true, value: { capability: 'c', expiresAt: Date.now() + 60000 } }
  : { ok: true, value: { branch: 'main', detached: false, head: 'a'.repeat(40), remoteTip: 'a'.repeat(40), relation: 'same' } }), { headers: { 'content-type': 'application/json' } })) as typeof fetch);

const settle = async (ms = 40) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); assert.equal((el as HTMLButtonElement).disabled, false, `${el!.textContent} is enabled`); await act(async () => (el as HTMLButtonElement).click()); await settle(); };
/** The job "Fix with the Hub" makes: the issue is the brief, a staged copy of the repository, Lead and Implementer. */
function ticketJob(): HubJob {
  const j = newJob('Video: say what actually stopped', '', 'Change the message.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { name: 'Lead', kind: 'lead', canWrite: false, ceilingUsd: 1 }), role('impl', 'gpt', 'gpt-6-sol', { name: 'Implementer', ceilingUsd: 1.5 })];
  j.brief = makeBrief('Change the message.', ['It says what stopped']);
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 2226, label: 'self' } } as never;
  j.planMap = { at: 2, text: 'src/a.ts', files: 1 } as never;
  j.build = { ticket: { id: 'gh-131', number: 131, title: 'Video: say what actually stopped' }, rootId: 'self', receipts: [], events: [] } as never;
  return j;
}
async function mount(engine: unknown) {
  setJobs([ticketJob()]);
  const host = document.createElement('div'); const rail = document.createElement('aside');
  document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={engine as never} catalogs={{ anthropic: [{ id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6-sol' }] } as never} connections={connections as never} settingsRailEl={rail} active /></>));
  await settle();
  const tab = (name: string) => [...host.querySelectorAll('[data-mission-navigation] [role="tab"]')].find(b => b.textContent?.trim().startsWith(name));
  /* Each tab's own content, and that it is the only one of the four on screen. */
  const CONTENT: Record<string, string> = { Job: '.hub-thread', Board: '.hub-board', Crew: '[data-crew-room]', Ledger: '.hub-ledger' };
  const showsOnly = (name: string, when: string) => {
    for (const [n, sel] of Object.entries(CONTENT)) assert.equal(!!host.querySelector(`.hub-main > ${sel}`), n === name, `${when}: the ${name} tab shows ${n === name ? 'its content' : `no ${n} content`}`);
    assert.equal(host.querySelector('[data-team-sheet]'), null, `${when}: the Team sheet is not in the way of ${name}`);
    assert.equal(tab(name)!.getAttribute('aria-selected'), 'true');
  };
  const walk = async (when: string) => { for (const name of ['Job', 'Board', 'Crew', 'Ledger']) { await click(tab(name)); showsOnly(name, when); } };
  const openTeam = async () => { await openMoreDom(document); await click([...document.querySelectorAll('.hub-more-sheet button')].find(b => b.textContent?.trim() === 'Team')); assert.ok(host.querySelector('[data-team-sheet]'), 'More › Team opens the Team sheet'); };
  return { host, rail, tab, showsOnly, walk, openTeam, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.tabs_answer_after_plan', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace setView (closes the in-place Team sheet) ← tab row, JobPrimary Plan → onShowBoard' }, async () => {
    const engine = heldEngine();
    const m = await mount(engine.deps);
    try {
      m.showsOnly('Job', 'at first');
      /* The Team sheet is open when Plan is pressed: it used to stay over every view. */
      await m.openTeam();
      await click(document.querySelector('[data-primary-action="plan"]'));
      await until(() => isJobPlanning(getJobs()[0].id), 'planning in flight'); await settle();
      m.showsOnly('Board', 'Plan pressed with the Team sheet open');
      await m.walk('while planning');
      /* A tab pressed with the Team sheet open closes the sheet and shows that tab. */
      await m.openTeam();
      await click(m.tab('Ledger')); m.showsOnly('Ledger', 'a tab pressed over the Team sheet, while planning');
      /* Planning fails: back to a draft with the failure kept. */
      await engine.open(1);
      for (const call of [...engine.pending.values()]) call.reject(new Error('Planning stopped before sending its next call.'));
      await until(() => !!getJobs()[0].planFailure && !isJobPlanning(getJobs()[0].id), 'planning failed'); await settle(80);
      assert.equal(getJobs()[0].status, 'draft');
      assert.ok(m.host.querySelector('[data-plan-failure]'), 'the failure is on screen');
      await m.walk('after planning failed');
      await m.openTeam();
      await m.walk('after planning failed, from the Team sheet');
    } finally { await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6875.gate7.team_sheet_on_a_code_job_is_the_crew', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace Team (no CodeWorkspacePanel when job.codeJob) · HubJobPanel onMember → Team sheet, crewFocus' }, async () => {
    const m = await mount(heldEngine().deps);
    try {
      await m.openTeam();
      const sheet = () => m.host.querySelector('[data-team-sheet]')!;
      const body = sheet().querySelector('.hub-teams')!;
      /* The crew is first: nothing but the "The crew" heading comes before the member rows. */
      const scope = body.querySelector('fieldset.hub-readonly-scope')!;
      assert.equal(body.firstElementChild, scope, 'the crew block is the first thing in the sheet');
      assert.match(scope.firstElementChild!.textContent ?? '', /^The crew/);
      const rows = [...sheet().querySelectorAll('[data-crew-role]')];
      assert.deepEqual(rows.map(r => r.getAttribute('data-crew-role')), ['lead', 'impl']);
      /* Each member: name, model, ceiling, tools. */
      const facts = (r: Element) => ({ name: (r.querySelector('.hub-role-name') as HTMLInputElement).value, ceiling: (r.querySelector('input[type="number"]') as HTMLInputElement).value, model: ([...r.querySelectorAll('.hub-field')].find(f => f.querySelector('span')?.textContent === 'Model')!.querySelector('.ui-select-value') as HTMLElement).textContent!.replace(/ — .*$/, ''), text: r.textContent ?? '' });   /* v6.8.8.4 Gate D3 (rule 19): the Model field is the shared Select; its shown value, not a native select's `value` */
      assert.equal(facts(rows[0]).name, 'Lead'); assert.equal(facts(rows[1]).name, 'Implementer');
      assert.equal(facts(rows[0]).ceiling, '1'); assert.equal(facts(rows[1]).ceiling, '1.5');
      assert.equal(facts(rows[0]).model, 'claude-sonnet-5-5'); assert.equal(facts(rows[1]).model, 'gpt-6-sol');
      for (const r of rows) assert.match(facts(r).text, /Tools & access/);
      /* None of the old code-workspace and lane controls. */
      for (const sel of ['.hub-code-panel', '[data-repo-source-selector]', '[data-make-code-job]', '[data-dependency-readiness]', '[data-dependency-approval]', '[data-qualification-summary]', '[data-advanced-scripts]', '[data-pack-list]', '[data-build-agree]', '[data-build-provider]', 'input[type="file"]'])
        assert.ok(!sheet().querySelector(sel), `${sel} is not in a code job's Team sheet`);
      /* v6.8.8.12 s2A (rule 19): a seat's own Fast mode switch is part of the crew; the old lane and approval switches are not. */
      assert.deepEqual([...sheet().querySelectorAll('[role="switch"]')].filter(x => !x.closest('[data-fast-mode]')).map(x => x.getAttribute('aria-label')), [], 'no other switch');
      assert.doesNotMatch(sheet().textContent ?? '', /Code workspace|Restage copy|Stage copy|Upload ZIP|Dependency readiness|Target version|Approve profile|Publishing/);
      /* Close it, then a crew row in the side panel opens it on that member. */
      await click(sheet().querySelector('.hub-sheet-x'));
      assert.equal(m.host.querySelector('[data-team-sheet]'), null);
      for (const [id, name] of [['impl', 'Implementer'], ['lead', 'Lead']] as const) {
        const row = m.rail.querySelector(`[data-jp-member="${id}"]`)!;
        assert.match(row.getAttribute('title') ?? '', new RegExp(`Team sheet on ${name}`));
        await click(row);
        assert.ok(m.host.querySelector('[data-team-sheet]'), `${name} in the side panel opens the Team sheet`);
        assert.equal((focused as Element | null)?.getAttribute('data-crew-role'), id, `and it is on ${name}`);
        assert.equal(document.querySelector('.hub-sheet-backdrop'), null, 'not the conversation sheet');
      }
    } finally { await m.close(); }
  });
} finally { setHealTransport(null); setGitHubTransportForTests(null); finishEvidenceSuite('v6.8.7.5 Gate 7 · tabs answer after Plan; the Team sheet on a code job is the crew · $0'); }
