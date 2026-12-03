// v6.8.8.4 Gate D / D3 — the one box shows its crew seat by seat and changes a seat in place; Start wears the Lead's provider accent
// and its estimate follows the crew; "Integrate with the Hub" opens the box prefilled and starts nothing; both Go buttons say what the
// first press of a repository job does; the job panel carries the crew sentence; the Team editor's provider and model are the shared Select.
// The REAL BriefBox / HubWorkspace; the launcher is substituted so nothing is read, sent or spent. $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BriefBox, PlanReply } from '../../src/components/HubSayIt';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubJob, type HubRole, type HubTask } from '../../src/utils/hub';
import { setHealTransport } from '../../src/utils/healClient';
import { requestBriefJob } from '../../src/utils/hubBrief';
import { crewLine } from '../../src/utils/hubBrief';
import { newBuildRecord, sheetPlanFingerprint, SHEET_FIRST_LABEL, SHEET_FIRST_TITLE } from '../../src/utils/hubBuild';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { heldEngine, role, until, connections } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
console.warn = () => {};

const settle = async (ms = 30) => { await act(async () => { await new Promise(r => setTimeout(r, ms)); }); };
const click = async (el: Element | null | undefined) => { assert.ok(el, 'reachable control'); await act(async () => (el as HTMLElement).click()); await settle(); };
const type = async (el: Element | null, value: string) => {
  assert.ok(el, 'reachable field');
  const key = Object.keys(el).find(k => k.startsWith('__reactProps$'))!;
  await act(async () => { (el as unknown as Record<string, { onChange: (e: { target: { value: string } }) => void }>)[key].onChange({ target: { value } }); });
};
const CONNECTIONS = [...(connections as unknown as Array<{ id: string }>), { id: 'openai', credentialPresent: true, configComplete: true, configValues: {} }];
const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }, { id: 'claude-sonnet-5-5' }], gpt: [{ id: 'gpt-6.1-sol' }, { id: 'gpt-6-luna' }], gemini: [{ id: 'gemini-3.5-flash' }, { id: 'gemini-3.8-flash' }] };
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Write a short note.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const contract = (goal: string) => ({ schema: 1 as const, goal, criteria: [{ id: 'c1', statement: 'The note reads well.', evidenceKind: 'content' as const, verification: 'Read it.', required: true, mechanism: 'reviewer' as const }], generatedBy: { provider: 'anthropic', model: 'claude-sonnet-5-5', at: 1, artifactSeen: false } });
const SETTINGS = { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', reviewGate: false, compactAtEnd: false, jobCeilingUsd: 2, spendPosture: newDefaultPosture(2), allowUnknownSpend: true, maxRepairs: 2 } as never;

const crewOf = (): { roles: HubRole[]; seats: Array<{ seat: 'leads' | 'builds' | 'checks'; roleId: string; why: string }> } => ({
  roles: [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' }), role('c', 'gemini', 'gemini-3.5-flash', { name: 'Checker', canWrite: false })],
  seats: [{ seat: 'leads', roleId: 'lead', why: '' }, { seat: 'builds', roleId: 'w', why: '' }, { seat: 'checks', roleId: 'c', why: '' }],
});
/* This DOM does not reflect a controlled textarea's initial value in `.value`; the value React holds is the one on screen. */
const shown = (el: Element | null) => { const key = Object.keys(el!).find(k => k.startsWith('__reactProps$'))!; return (el as unknown as Record<string, { value: string }>)[key].value; };
const seatText = (host: Element) => [...host.querySelectorAll('[data-brief-seat]')].map(li => [li.getAttribute('data-brief-seat'), li.querySelector('[data-brief-seat-model]')!.textContent]);
const pickOption = async (scope: Element, label: string, value: string) => {
  await click(scope.querySelector(`.ui-select-button[aria-label^="${label}:"]`));
  const opt = scope.querySelector(`li[role="option"][data-value="${value}"]`); assert.ok(opt, `option ${value}`);
  await click(opt);
};

async function mountWorkspace(jobs: HubJob[] = []) {
  setJobs(jobs);
  const host = document.createElement('div'), rail = document.createElement('aside'); document.body.append(host, rail);
  const root: Root = createRoot(host);
  await act(async () => root.render(<><BannerSlot /><HubWorkspace engine={heldEngine().deps as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} settingsRailEl={rail} active /></>));
  await settle();
  return { host, rail, async close() { await act(async () => root.unmount()); host.remove(); rail.remove(); } };
}
function repoJob(name: string, over: Partial<HubJob> = {}): HubJob {
  const j = newJob(name, '', 'Make a small page.', SETTINGS);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead', canWrite: false }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })];
  return { ...j, status: 'planned', tasks: [task('A', { estimateUsd: 0.05, checks: [{ kind: 'acceptance' }] })], estimate: { plan: 0, job: 0.05 }, acceptanceContract: contract('Make a small page.'),
    codeJob: { mode: 'fix', source: { kind: 'root', rootId: 'self' }, staged: { at: 1, baseFingerprint: 'f', files: 3, label: 'self' } } as never, build: newBuildRecord(null, 'self'), ...over };
}

try {
  await provesAsync({ claim: undefined as never, id: 'v6884.d3.the_draft_shows_each_seat_with_its_model_and_with_the_pill_on_only_the_lead_and_writers', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt BriefBox [data-brief-seats] / [data-brief-seat] / [data-brief-seat-model]; crewLine({ repository })' }, async () => {
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const estimates: string[][] = [];
    try {
      await act(async () => root.render(<BriefBox crew={crewOf() as never} onStart={() => undefined} onByHand={() => {}} estimate={(_a, _c, roles) => { estimates.push((roles ?? []).map(r => r.id)); return `est $${(roles ?? []).length}`; }} />));
      assert.deepEqual(seatText(host), [['lead', 'claude-sonnet-5'], ['w', 'gpt-6.1-sol'], ['c', 'gemini-3.5-flash']], 'each seat, with its model');
      assert.match(host.querySelector('[data-brief-seats]')!.textContent!, /Leads Lead · Claude · claude-sonnet-5.*Builds Writer · GPT · gpt-6\.1-sol.*Checks Checker · Gemini · gemini-3\.5-flash/);
      assert.equal(host.querySelector('[data-brief-crew]')!.textContent, 'Claude leads, GPT builds, Gemini checks.');
      /* no catalogs or connections handed in: the crew is shown, not changed */
      assert.equal(host.querySelectorAll('[data-brief-seat-change]').length, 0);
      await type(host.querySelector('[data-brief-ask]'), 'Make a page.');
      assert.equal(host.querySelector('[data-brief-start]')!.textContent, 'Start · plan est $3', 'the estimate is for the whole crew');
      /* LocAI's code on: the Lead, the writers and the read-only seat Ty seated (v6.8.8.4 Gate G4, rule 19: it was dropped), and the sentence says who checks */
      await click(host.querySelector('[data-brief-target="locai"]'));
      assert.deepEqual(seatText(host).map(s => s[0]), ['lead', 'w', 'c'], 'a read-only checker Ty seated stays seated on a repository job');
      assert.equal(host.querySelector('[data-brief-crew]')!.textContent, 'Claude leads, GPT builds; your CI Mac checks each change and Gemini reads the diff.');
      assert.equal(host.querySelector('[data-brief-start]')!.textContent, 'Start · plan est $3', 'and the estimate follows the seated crew');
      assert.deepEqual(estimates.at(-1), ['lead', 'w', 'c']);
      await click(host.querySelector('[data-brief-target="locai"]'));
      assert.deepEqual(seatText(host).map(s => s[0]), ['lead', 'w', 'c'], 'off again: the whole crew');
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d3.change_opens_the_shared_chooser_start_takes_the_leads_accent_and_the_estimate_and_onstart_follow_the_crew', evidence: ['production-mount', 'production-behavior'], sourceRef: 'BriefBox [data-brief-seat-change] → HubSeatChooser (shared Select); [data-brief-start] data-provider-accent / --provider-accent ← providerAccent(Lead); onStart(…, roles)' }, async () => {
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const starts: Array<{ target?: string; roles?: HubRole[] }> = [];
    const estimates: string[][] = [];
    const onlyConnected = (CONNECTIONS as Array<{ id: string }>).filter(c => c.id !== 'kimi');
    try {
      await act(async () => root.render(<BriefBox crew={crewOf() as never} catalogs={CATALOGS as never} connections={onlyConnected as never} onStart={(_a, _c, _f, target, roles) => { starts.push({ target, roles }); return undefined; }} onByHand={() => {}}
        estimate={(_a, _c, roles) => { estimates.push((roles ?? []).map(r => `${r.provider}:${r.model}`)); return `est $${(roles ?? []).map(r => r.provider).join('+').length}`; }} />));
      const start = () => host.querySelector('[data-brief-start]') as HTMLButtonElement;
      assert.equal(start().getAttribute('data-provider-accent'), 'anthropic', 'the Lead\'s provider');
      assert.match(start().getAttribute('style')!, /--provider-accent:\s*#d97757/i, 'its accent, from the provider tokens');
      assert.ok(start().classList.contains('hub-brief-start'));
      await type(host.querySelector('[data-brief-ask]'), 'Make a page.');
      const seat = (id: string) => host.querySelector(`[data-brief-seat="${id}"]`)!;
      assert.equal(host.querySelectorAll('[data-brief-seat-change]').length, 3, 'every seat can be changed in place');
      assert.equal(host.querySelector('[data-brief-seat-chooser]'), null, 'closed until asked');
      await click(seat('lead').querySelector('[data-brief-seat-change]'));
      const chooser = seat('lead').querySelector('[data-brief-seat-chooser]')!; assert.ok(chooser, 'Change opens the chooser');
      assert.equal(seat('lead').querySelector('[data-brief-seat-change]')!.getAttribute('aria-expanded'), 'true');
      assert.equal(chooser.querySelectorAll('select').length, 0, 'the shared Select, not a native select');
      assert.equal(chooser.querySelectorAll('.ui-select').length, 2, 'provider and model');
      assert.ok(chooser.querySelector('[data-seat-provider]') && chooser.querySelector('[data-seat-model]'), 'the same fields the Team editor has');
      /* an option that cannot be chosen now stays in the list, disabled, with its reason */
      await click(chooser.querySelector('.ui-select-button[aria-label^="Provider:"]'));
      const kimi = chooser.querySelector('li[role="option"][data-value="kimi"]')!;
      assert.equal(kimi.getAttribute('aria-disabled'), 'true'); assert.match(kimi.textContent!, /not connected/i); assert.ok(kimi.querySelector('small')!.textContent!.length > 0, 'with its reason');
      await click(kimi);
      assert.equal(seatText(host)[0][1], 'claude-sonnet-5', 'a disabled option cannot be chosen');
      await click(chooser.querySelector('li[role="option"][data-value="gemini"]'));
      /* the provider changed: its default model filled the seat, the accent follows the Lead, and the estimate follows the crew */
      assert.equal(seatText(host)[0][1], 'gemini-3.8-flash', 'the provider\'s default model');
      assert.equal(start().getAttribute('data-provider-accent'), 'gemini', 'Start takes the new Lead\'s provider accent');
      assert.match(start().getAttribute('style')!, /--provider-accent:\s*#3b82f6/i);
      assert.deepEqual(estimates.at(-1), ['gemini:gemini-3.8-flash', 'gpt:gpt-6.1-sol', 'gemini:gemini-3.5-flash'], 'the estimate is asked for the chosen crew');
      assert.equal(start().textContent, `Start · plan est $${'gemini+gpt+gemini'.length}`);
      assert.match(host.querySelector('[data-brief-crew]')!.textContent!, /^Gemini leads, GPT builds, Gemini checks\.$/, 'and the sentence says the same crew');
      /* a model change on another seat */
      await click(seat('w').querySelector('[data-brief-seat-change]'));
      await pickOption(seat('w').querySelector('[data-brief-seat-chooser]')!, 'Model', 'gpt-6-luna');
      assert.deepEqual(seatText(host).map(s => s[1]), ['gemini-3.8-flash', 'gpt-6-luna', 'gemini-3.5-flash']);
      await click(seat('w').querySelector('[data-brief-seat-change]'));
      assert.equal(seat('w').querySelector('[data-brief-seat-chooser]'), null, '"Done" closes it');
      /* Start hands the chosen crew to onStart */
      await click(start());
      assert.equal(starts.length, 1);
      assert.deepEqual(starts[0].roles!.map(r => [r.id, r.provider, r.model]), [['lead', 'gemini', 'gemini-3.8-flash'], ['w', 'gpt', 'gpt-6-luna'], ['c', 'gemini', 'gemini-3.5-flash']]);
      assert.equal(starts[0].roles![0].selectionBasis, 'owner-selection', 'recorded as the owner\'s choice');
      /* with the pill on, the Lead, the writers and the seated reviewer go */
      await click(host.querySelector('[data-brief-target="locai"]'));
      await click(start());
      assert.equal(starts.at(-1)!.target, 'locai'); assert.deepEqual(starts.at(-1)!.roles!.map(r => r.id), ['lead', 'w', 'c']);
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d3.a_changed_seat_survives_a_new_pick_and_an_unchanged_seat_follows_it', evidence: ['production-mount', 'production-behavior'], sourceRef: 'BriefBox: crew.roles replaced by a new pick follows only seats the owner has not changed' }, async () => {
    const host = document.createElement('div'); document.body.append(host); const root = createRoot(host);
    const render = (crew: ReturnType<typeof crewOf>) => act(async () => root.render(<BriefBox crew={crew as never} catalogs={CATALOGS as never} connections={CONNECTIONS as never} onStart={() => undefined} onByHand={() => {}} />));
    const picked = (leadModel: string, writerModel: string) => { const c = crewOf(); c.roles = [{ ...c.roles[0], model: leadModel }, { ...c.roles[1], model: writerModel }, c.roles[2]]; return c; };
    try {
      /* nothing changed: a new pick (a provider connected meanwhile) is followed whole */
      await render(crewOf());
      await render(picked('claude-sonnet-5-5', 'gpt-6-luna'));
      assert.deepEqual(seatText(host).map(s => s[1]), ['claude-sonnet-5-5', 'gpt-6-luna', 'gemini-3.5-flash'], 'unchanged seats follow the new pick');
      /* the owner changes the Writer; the next pick changes both seats */
      await click(host.querySelector('[data-brief-seat="w"] [data-brief-seat-change]'));
      await pickOption(host.querySelector('[data-brief-seat="w"] [data-brief-seat-chooser]')!, 'Model', 'gpt-6.1-sol');
      await render(picked('claude-sonnet-5', 'gpt-6-luna'));
      const models = seatText(host).map(s => s[1]);
      assert.equal(models[1], 'gpt-6.1-sol', 'the changed seat survives the new pick');
      assert.equal(models[0], 'claude-sonnet-5', 'an unchanged seat still follows it');
    } finally { await act(async () => root.unmount()); host.remove(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d2.integrate_with_the_hub_opens_the_one_box_prefilled_and_starts_nothing', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace briefJob review request → BriefBox prefill (ask, acceptance, LocAI\'s code on, the file attached); Start then makes the repository job' }, async () => {
    const stages: Array<Record<string, unknown>> = [];
    setHealTransport(async (path, init) => {
      if (path === 'stage') { stages.push(JSON.parse(String(init?.body))); return { ok: false, body: { ok: false, error: 'the fixture launcher does not stage' } }; }
      return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
    });
    const m = await mountWorkspace([]);
    try {
      const text = '# Wire in gpt-9\n\nFacts.';
      await act(async () => { requestBriefJob({ name: 'Integrate GPT 9', ask: 'Integrate GPT 9 (`gpt-9`, OpenAI) into LocAI so it has zero integration gaps.', acceptance: ['GPT 9 has an exact contract.', 'The completeness test passes.'], open: [], files: [{ name: 'wire-in-gpt-9.md', text, bytes: text.length }], target: 'locai', review: true, integrates: [{ provider: 'openai', model: 'gpt-9' }] }); });
      await settle(60);
      assert.ok(m.host.querySelector('[data-brief-box]'), 'the one box is open');
      assert.equal(shown(m.host.querySelector('[data-brief-ask]')), 'Integrate GPT 9 (`gpt-9`, OpenAI) into LocAI so it has zero integration gaps.', 'the ask, filled in');
      assert.equal(shown(m.host.querySelector('[data-brief-acceptance]')), 'GPT 9 has an exact contract.\nThe completeness test passes.', 'the acceptance lines');
      assert.equal(m.host.querySelector('[data-brief-target="locai"]')!.getAttribute('aria-pressed'), 'true', 'LocAI\'s code pill is on');
      assert.match(m.host.querySelector('[data-brief-box]')!.textContent!, /wire-in-gpt-9\.md/, 'the file is attached');
      assert.ok(m.host.querySelectorAll('[data-brief-seat]').length >= 2, 'the crew is shown');
      assert.match(m.host.querySelector('[data-brief-start]')!.textContent!, /^Start · plan est \$/, 'with its estimate');
      assert.equal(getJobs().length, 0, 'no job was made');
      await settle(60); assert.equal(stages.length, 0, 'nothing was staged, sent or spent');
      /* Start is the one press that makes it: a repository job on 'self', with the file */
      await click(m.host.querySelector('[data-brief-start]'));
      await until(() => getJobs().length === 1, 'the job was created by Start');
      const made = getJobs()[0];
      assert.equal(made.build?.rootId, 'self'); assert.deepEqual(made.codeJob?.source, { kind: 'root', rootId: 'self' });
      assert.match(made.goal, /zero integration gaps/);
      assert.deepEqual(made.build?.integrates, [{ provider: 'openai', model: 'gpt-9' }], 'v6.8.8.4 Gate E (E3), v6.8.8.5 Gate B (B1): the model travelled brief → box prefill → Start → the job\'s evidence');
      await until(() => stages.length === 1, 'staged on Start');
    } finally { setHealTransport(null); await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d.both_go_buttons_say_the_first_press_opens_the_sheet_and_spends_nothing', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubSayIt PlanReply [data-plan-go] and HubShell GoInPlace [data-approve-plan] ← hubBuild.opensSheetFirst' }, async () => {
    const unapproved = repoJob('Repository job');
    const plain = { ...repoJob('Plain job'), codeJob: undefined, build: undefined } as HubJob;
    const approved = repoJob('Approved job'); approved.build = { ...approved.build!, consent: { planFingerprint: sheetPlanFingerprint(approved), fingerprint: 'x', approvedAt: 1 } as never, grant: { at: 1, branch: 'locai/job-1', expiresAt: Date.now() + 1e7 } };
    const m = await mountWorkspace([unapproved, plain, approved]);
    const select = async (name: string) => { const row = [...m.host.querySelectorAll('.hub-job')].find(r => r.textContent!.includes(name)); assert.ok(row, name); await act(async () => (row as HTMLElement).click()); await settle(); };
    try {
      await select('Repository job');
      const shells = [...document.querySelectorAll('[data-approve-plan]')] as HTMLButtonElement[];
      assert.ok(shells.length >= 1, `the Go in the Hub shell (${[...document.querySelectorAll('[data-primary-action]')].map(e => e.getAttribute('data-primary-action') + ':' + e.textContent).join(' | ')})`);
      for (const shell of shells) {
        assert.equal(shell.textContent, SHEET_FIRST_LABEL); assert.equal(shell.getAttribute('title'), SHEET_FIRST_TITLE);
        assert.doesNotMatch(shell.textContent!, /est \$/, 'no estimate on a press that spends nothing');
      }
      assert.equal(SHEET_FIRST_LABEL, 'Open the sheet · nothing is spent yet');
      const shell = shells[0];
      /* the plan reply's own Go (a small or medium job's reply; a repository job is "large", so the shell is where it shows) says the same */
      const goOf = async (job: HubJob) => {
        const h = document.createElement('div'); document.body.append(h); const r = createRoot(h);
        await act(async () => r.render(<PlanReply job={job} size="small" check={null as never} commands={{ go: () => ({ ok: true }), reviseEstimate: () => null, revise: async () => ({ ok: true }) } as never} canGo goEnabled goReason={undefined} estimate="est $0.24" onChangeCrew={() => {}} onOpenBoard={() => {}} />));
        const text = h.querySelector('[data-plan-go]')?.textContent, title = h.querySelector('[data-plan-go]')?.getAttribute('title');
        await act(async () => r.unmount()); h.remove(); return { text, title };
      };
      assert.equal((await goOf(unapproved)).text, SHEET_FIRST_LABEL, 'the plan reply\'s Go says it too');
      assert.equal((await goOf(plain)).text, 'Go · est $0.24', 'an ordinary job\'s reply: Go as before');
      assert.equal((await goOf(approved)).text, 'Go · est $0.24', 'an approved repository job\'s reply: Go as before');
      /* the press opens the sheet and approves and spends nothing */
      await click(shell);
      assert.equal(getJobs().find(j => j.name === 'Repository job')!.consentAt, undefined, 'nothing approved');
      assert.equal(getJobs().find(j => j.name === 'Repository job')!.status, 'planned', 'and nothing ran');
      await select('Plain job');
      assert.match((document.querySelector('[data-approve-plan]') as HTMLElement).textContent!, /^Go · est \$/);
      await select('Approved job');
      assert.match((document.querySelector('[data-approve-plan]') as HTMLElement).textContent!, /^Go · est \$/);
    } finally { await m.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d3.the_job_panel_row_carries_the_crew_sentence_the_draft_used', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubJobPanel [data-jp-crew-line] ← jobPanel(job).crewLine ← hubBrief.crewLine' }, async () => {
    const repo = repoJob('Repository job');
    const m = await mountWorkspace([repo]);
    try {
      const row = document.querySelector('[data-jp-crew-line]') ?? m.host.querySelector('[data-jp-crew-line]');
      assert.ok(row, 'the Job panel has a crew line');
      assert.equal(row!.textContent, crewLine(repo));
      assert.match(row!.textContent!, /your CI Mac checks each change/, 'a repository job says who checks it');
    } finally { await m.close(); }
    const plain = { ...repoJob('Plain job'), codeJob: undefined, build: undefined } as HubJob;
    const m2 = await mountWorkspace([plain]);
    try {
      const row = document.querySelector('[data-jp-crew-line]') ?? m2.host.querySelector('[data-jp-crew-line]');
      assert.ok(row); assert.equal(row!.textContent, 'Claude leads, GPT builds');
    } finally { await m2.close(); }
  });

  await provesAsync({ claim: undefined as never, id: 'v6884.d3.the_team_editor_changes_a_seat_with_the_shared_select', evidence: ['production-mount', 'production-behavior'], sourceRef: 'HubWorkspace Team sheet ([data-crew-change]) → HubSeatChooser: provider and model are the shared Select, not native selects' }, async () => {
    const job = repoJob('Plain job', { codeJob: undefined, build: undefined });
    const m = await mountWorkspace([job]);
    try {
      await click(m.host.querySelector('[data-crew-change]'));
      const sheet = document.querySelector('[data-team-sheet]')!; assert.ok(sheet, '"change" opens the Team editor');
      assert.equal(sheet.querySelectorAll('select').length, 0, 'no native select in the Team editor');
      assert.ok(sheet.querySelectorAll('[data-seat-provider] .ui-select').length >= 2 && sheet.querySelectorAll('[data-seat-model] .ui-select').length >= 2, 'each member has the shared Select for provider and model');
      const writer = [...sheet.querySelectorAll('[data-seat-model]')].find(el => /gpt-6\.1-sol/.test(el.textContent!))!; assert.ok(writer, 'the writer\'s model field');
      await pickOption(writer, 'Model', 'gpt-6-luna');
      assert.equal(getJobs()[0].roles.find(r => r.id === 'w')!.model, 'gpt-6-luna', 'the choice reached the job');
      assert.equal(getJobs()[0].roles.find(r => r.id === 'w')!.selectionBasis, 'owner-selection');
      const lead = [...sheet.querySelectorAll('[data-seat-provider]')].find(el => /Claude|Anthropic/.test(el.textContent!))!; assert.ok(lead, 'the Lead\'s provider field');
      await pickOption(lead, 'Provider', 'gemini');
      const changed = getJobs()[0].roles.find(r => r.id === 'lead')!;
      assert.deepEqual([changed.provider, changed.model], ['gemini', 'gemini-3.8-flash'], 'the provider\'s default model filled the seat');
    } finally { await m.close(); }
  });
} finally { finishEvidenceSuite('v6884-gate-d-box'); }
