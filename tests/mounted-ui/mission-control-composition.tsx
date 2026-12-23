// v6.6.6.4 Gate B — Mission Control composition, through the REAL mounted
// HubWorkspace + the REAL BannerSlot it publishes into. $0 — no provider.
import '../support/setup';
import { heldEngine, role, until, openBoardTab, openMore, openMoreDom } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import {createRoot} from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import { Board, HubWorkspace, standaloneSourcePolicyDescription } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, deriveJobPhase, jobActivity, stopJobByOwner,updateWorkerAuthority,useJobs, type HubJob, type HubTask, type HubEngineDeps } from '../../src/utils/hub';
import { missionState } from '../../src/components/MissionHeader';
import {WorkerInspector} from '../../src/components/HubWorkerInspector';
import {ensurePresetsLoaded} from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
(globalThis as { confirm?: unknown }).confirm = () => true;
(globalThis as { alert?: unknown }).alert = () => {};
const J = (id: string) => getJobs().find(j => j.id === id)!;
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R, attr: string, v?: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined && (v === undefined || n.props[attr] === v));
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;

async function mountWith(job: HubJob, engine: HubEngineDeps = noEngine): Promise<R> {
  setJobs([job]);
  let r!: R;
  await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active /></>, { createNodeMock: () => ({ focus() {}, scrollIntoView() {}, addEventListener() {}, removeEventListener() {}, contains: () => false, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0 }) }) }); });
  await settle();
  await openBoardTab(r, { ifPresent: true });
  return r;
}
const task = (id: string, roleId: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'x', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const baseJob = (name: string) => {
  const j = newJob(name, '', 'Do the work.', { output: 'job', maxParallel: 2, jobCeilingUsd: 2, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('a', 'kimi', 'kimi-k3'), role('b', 'kimi', 'kimi-k2.6')];
  return j;
};

await provesAsync({ claim: 'hub.mission_composition', id: 'v6664.b.composition', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx usePublishBanner(mc-compose) + hub-actions-bar' }, async () => {
  /* v6.8.7.5 Gate 4 — the stage strip belongs to large jobs (hubSize.ts), so this fixture is a code job. */
  const j = baseJob('Tickets (3)'); j.codeJob = { mode: 'fix' } as never; j.tasks = [task('T1', 'a'), task('T2', 'b'), task('T3', 'c')]; j.status = 'planned';
  const r = await mountWith(j);
  const compose = byAttr(r, 'data-mission-compose')[0];
  assert.ok(compose, 'the Mission composition renders in the title row (BannerSlot)');
  const identity = compose.findAll(n => n.props['data-job-title-status'] !== undefined && typeof n.type === 'string')[0];
  assert.equal(identity.findAll(n => n.type === 'input' && n.props?.className === 'mc-job-title')[0].props.value, 'Tickets (3)', 'job identity sits in the composition');
  assert.equal(compose.findAll(n => n.props['data-mission-state'] !== undefined && typeof n.type === 'string').length, 1, 'exactly one state chip');
  assert.ok(identity.findAll(n => n.type === 'ol' && /is-compact/.test(n.props.className)).length === 1, 'the stages ride the identity row, compact');
  // Scoreboard preserved with all metrics and lanes, beneath identity.
  const score = compose.findAll(n => typeof n.props?.className === 'string' && n.props.className.startsWith('hub-scorestrip'))[0];
  const labels = score.findAll(n => n.props?.className === 'hub-score-lbl').map(textOf);
  for (const l of ['settled subtotal', 'est. plan', 'settled / est.', 'avg rate']) assert.ok(labels.includes(l), `scoreboard keeps "${l}"`);
  assert.ok(labels.some(l => l.startsWith('live burn')));
  // The sticky row is actions only.
  const bar = byAttr(r, 'data-job-sticky-header')[0];
  assert.match(bar.props.className, /hub-actions-bar/); assert.doesNotMatch(bar.props.className, /pane-glass/, 'no slab surface');
  assert.equal(bar.findAll(n => n.type === 'input' && /hub-title/.test(String(n.props.className))).length, 0, 'no duplicate title row');
  assert.equal(bar.findAll(n => n.type === 'ol').length, 0, 'no stage row in the sticky bar');
  assert.equal(byAttr(r, 'data-job-spend-activity').length, 0, 'the struck-through metadata line is gone');
  assert.ok(bar.findAll(n => n.props.role === 'tablist').length === 1, 'Team/Board/Crew/Ledger stay fixed in the bar');
  r.unmount();
});

await provesAsync({ claim: 'hub.mission_composition', id: 'v6664.b.no_slabs_actions_kept', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx ContextChip / mc-approval-summary' }, async () => {
  // Awaiting approval: summary beside Approve, no band.
  const ready = baseJob('Ready'); ready.tasks = [task('T1', 'a', { estimateUsd: 0.1 })]; ready.status = 'planned'; ready.estimate = { ...ready.estimate, job: 0.1 };
  let r = await mountWith(ready);
  assert.equal(deriveJobPhase(J(ready.id)), 'awaiting-approval');
  // v6.8.7.5 Gate 3b — the approval summary left the centre: the estimate rides the one Go button, the rest (blockers,
  // spend, checks) is the right rail's Job panel (proven mounted in tests/mounted-ui/v6875-hub-next-step.tsx). Still no slab.
  assert.equal(byAttr(r, 'data-context-chip').find(n => n.props['data-context-chip'] === 'approval'), undefined, 'no approval pill under the tabs');
  assert.equal(byAttr(r, 'data-approval-summary').length, 0, 'and no approval details in the centre');
  assert.ok(byAttr(r, 'data-approve-plan').length === 1, 'Go is still offered in the action cluster');
  assert.match(textOf(byAttr(r, 'data-approve-plan')[0]), /^Go · est \$0\.10$/, 'the button says what the status says, with the estimate the pill showed');
  assert.equal(r.root.findAll(n => typeof n.props?.className === 'string' && /\bhub-attention\b/.test(n.props.className) && /Plan ready/.test(textOf(n))).length, 0, 'no "Plan ready" slab');
  r.unmount();
  // Blocked: the blocker content and EVERY action survive inside the chip.
  const blocked = baseJob('Blocked'); blocked.consentAt = 1; blocked.startedAt = 1; blocked.status = 'stopped';
  blocked.tasks = [task('Spend task', 'a', { status: 'blocked', note: 'spend ceiling', spendPolicy: { kind: 'ceiling-exceeded', estimatedUsd: 0.5 } as never })];
  r = await mountWith(blocked);
  const chip = byAttr(r, 'data-context-chip', 'blocked')[0];
  assert.ok(chip, 'blocked is a chip');
  assert.equal(chip.findAll(n => n.props['data-blocked-actions'] !== undefined && typeof n.type === 'string').length, 1, 'the full blocker panel lives in the popover');
  assert.ok(chip.findAll(n => n.props['data-return-to-plan'] !== undefined).length === 1, 'Return to Plan survives');
  assert.equal(r.root.findAll(n => typeof n.props?.className === 'string' && n.props?.className === 'hub-recovery' && n.props?.['data-blocked-actions'] !== undefined).length, 0, 'no full-width blocker band');
  r.unmount();
  // Plan edited: a chip, with Save Plan still in the action cluster.
  const edited = baseJob('Edited'); edited.tasks = [task('T1', 'a')]; edited.planStale = true; edited.status = 'planned';
  r = await mountWith(edited);
  assert.ok(byAttr(r, 'data-context-chip', 'plan-edited')[0], 'plan-edited is a chip');
  assert.ok(r.root.findAll(n => n.type === 'button' && /Save Plan/.test(textOf(n))).length >= 1, 'Save Plan is still offered');
  r.unmount();
});

await provesAsync({ claim: 'hub.mission_composition', id: 'v6664.b.review_required_override', evidence: 'production-mount', sourceRef: 'src/components/MissionHeader.tsx ReviewRequiredPanel → overrideClosingReview' }, async () => {
  const j = baseJob('Reviewed'); j.consentAt = 1; j.startedAt = 1; j.status = 'stopped';
  j.tasks = [task('T1', 'a', { status: 'done', startedAt: 1 })];
  j.closingReview = { outcome: 'needs-repair', summary: 'Tuning missing.', defects: ['No tuning line'], checks: [], at: 1 };
  const r = await mountWith(j);
  assert.equal(missionState(J(j.id), deriveJobPhase(J(j.id)), false, jobActivity(j.id)).kind, 'review-required');
  const chip = byAttr(r, 'data-context-chip', 'review-required')[0];
  assert.ok(chip && /No tuning line/.test(textOf(chip)), 'the defects are shown');
  const accept = chip.findAll(n => n.props['data-review-override'] !== undefined && n.type === 'button')[0];
  await act(async () => { accept.props.onClick(); });
  assert.equal(J(j.id).closingReviewOverride, undefined, 'no override without a reason');
  const box = chip.findAll(n => n.type === 'textarea' && n.props['data-override-reason'] !== undefined)[0];
  await act(async () => { box.props.onChange({ target: { value: 'Tuning is audible; accepted.' } }); });
  await act(async () => { chip.findAll(n => n.props['data-review-override'] !== undefined && n.type === 'button')[0].props.onClick(); });
  assert.match(J(j.id).closingReviewOverride!.reason, /accepted/);
  assert.equal(deriveJobPhase(J(j.id)), 'complete');
  r.unmount();
});

await provesAsync({ claim: 'hub.mission_composition', id: 'v6664.b.live_state_chip', evidence: 'production-mount', sourceRef: 'src/components/MissionHeader.tsx missionState ← jobActivity' }, async () => {
  const j = baseJob('Live'); j.tasks = [task('A', 'a'), task('B', 'b')];
  setJobs([j]); approvePlanRevision(j.id);
  const eng = heldEngine();
  const r = await mountWith(J(j.id), eng.deps);
  const run = runJob(eng.deps, j.id);
  await eng.open(2);
  await until(() => jobActivity(j.id).running.length === 2, 'two live');
  await settle();
  const chip = byAttr(r, 'data-mission-state')[0];
  assert.equal(chip.props['data-mission-state'], 'live');
  assert.match(textOf(chip), /Live · 2 requests/);
  stopJobByOwner(j.id); await run.catch(() => {}); await settle();
  assert.equal(byAttr(r, 'data-mission-state')[0].props['data-mission-state'], 'stopped');
  r.unmount();
});

proves({ claim: 'hub.mission_composition', id: 'v6664.b.planning_state', evidence: 'production-behavior', sourceRef: 'src/components/MissionHeader.tsx missionState planning' }, () => {
  const j = baseJob('Planning');
  const s = missionState(j, 'planning', true, jobActivity(j.id));
  assert.equal(s.kind, 'planning'); assert.equal(s.label, 'Lead planning');
});

proves({ claim: 'hub.standalone_policy', id: 'v6667.reissue.contained_source_wording', evidence: 'production-behavior', sourceRef: 'HubWorkspace.RailPanel → standaloneSourcePolicyDescription' }, () => {
  assert.match(standaloneSourcePolicyDescription('owner repo'), /contained copy of owner repo; original untouched/);
  assert.match(standaloneSourcePolicyDescription('owner repo'), /Project source policy does not govern this copy/);
  assert.match(standaloneSourcePolicyDescription(), /No repository staged/);
});

await provesAsync({claim:['execution.ui.per_worker_environment_truth','hub.plan.lead_tool_recommendations_non_authoritative','hub.plan.postplan_worker_tool_edit','hub.plan.postplan_edit_preserves_paid_history','hub.ui.worker_inspector_left_singleton','hub.ui.worker_and_task_inspectors_coexist'],id:'hub.worker_inspector_authority',evidence:['production-callsite','production-mount','production-behavior'],sourceRef:'Board worker/task clicks → WorkerInspector → updateWorkerAuthority → same persisted paid plan'},async()=>{
 const j=baseJob('Worker authority');j.status='planned';j.settings.execution={environmentId:'auto',allowUnknownCost:true};j.roles=[role('a','gpt','gpt-6.1-sol',{tools:{}}),role('b','gemini','gemini-3.8-flash')];j.totalUsd=.2;j.planText='Paid Lead plan';j.planRevision=3;j.tasks=[task('T1','a',{recommendedTools:['hostedShell','Node']}),task('T2','b')];setJobs([j]);
 function MountedBoard(){const [jobs]=useJobs();return <Board job={jobs[0]} engine={noEngine} project={null} running={false}/>;}
 let r!:R;await act(async()=>{r=TestRenderer.create(<MountedBoard/>);});
 const clickWorker=async(id:string)=>act(async()=>byAttr(r,'data-worker-card',id)[0].props.onClick());
 await clickWorker('a');assert.equal(byAttr(r,'data-worker-inspector').length,1);assert.equal(byAttr(r,'data-worker-inspector')[0].props['data-worker-inspector'],'a');
 /* v6.8.7.5 Gate 2 — the popover opens on the member's conversation; its settings are behind the Settings button. */await act(async()=>byAttr(r,'data-worker-inspector')[0].findByProps({'data-face-toggle':true}).props.onClick());
 assert.match(JSON.stringify(r.toJSON()),/advice only/);assert.equal(J(j.id).roles[0].tools.hostedShell,undefined);const chip=r.root.findAll(n=>n.type==='button'&&/shell/i.test(n.props.title??''))[0];assert.ok(chip);await act(async()=>chip.props.onClick());assert.equal(J(j.id).roles[0].tools.hostedShell,true);
 const taskCard=r.root.findAll(n=>n.props.className?.startsWith('hub-task s-')&&typeof n.type==='string')[0];await act(async()=>taskCard.props.onClick());assert.equal(byAttr(r,'data-worker-inspector').length,1);assert.equal(r.root.findAll(n=>n.type==='aside'&&n.props.className==='hub-task-inspector').length,1);
 await clickWorker('b');assert.equal(byAttr(r,'data-worker-inspector').length,1);assert.equal(byAttr(r,'data-worker-inspector')[0].props['data-worker-inspector'],'b');assert.match(JSON.stringify(r.toJSON()),/Antigravity/);assert.equal(r.root.findAll(n=>n.type==='aside'&&n.props.className==='hub-task-inspector').length,1);
 assert.equal(J(j.id).totalUsd,.2);assert.equal(J(j.id).planText,'Paid Lead plan');assert.equal(J(j.id).planRevision,3);assert.equal(J(j.id).tasks.length,2);
 await act(async()=>r.root.findAll(n=>n.type==='div'&&n.props.className?.startsWith('hub-board '))[0].props.onKeyDown({key:'Escape'}));assert.equal(byAttr(r,'data-worker-inspector').length,0);await act(async()=>r.unmount());
});
await provesAsync({claim:['hub.ui.setup_grid_2x2','hub.ui.revise_setup_revise_plan'],id:'hub.setup_revise_composition',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace new-job setup and existing rollback lifecycle controls'},async()=>{
 const j=baseJob('Revision controls');j.status='planned';j.tasks=[task('T1','a')];j.totalUsd=.2;j.planText='Paid plan';setJobs([j]);
 /* v6.7.9.2 — the Revise plan sheet portals into the document, so this lifecycle is mounted with react-dom. */
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>));await settle();
 /* v6.8.7.5 Gate 3 — Revise setup / Revise plan live in the More sheet (it portals into the document). */await openMoreDom(host);
 assert.equal(document.querySelector('[data-return-to-draft]')?.textContent,'Revise setup');const revise=document.querySelector('[data-return-to-plan]') as HTMLButtonElement;assert.equal(revise.textContent,'Revise plan');assert.match(revise.title,/paid spend/);await act(async()=>revise.click());assert.equal(J(j.id).totalUsd,.2);assert.equal(J(j.id).planText,'Paid plan');
 assert.ok(document.querySelector('[data-revise-intent]'),'v6.7.9.2: Revise plan opens What should change? (intent revision)');assert.ok(document.querySelector('[data-edit-manually]'),'Edit manually remains available');assert.match(document.querySelector('[data-revision-cost]')!.textContent!,/Estimated planning cost/);assert.match(document.querySelector('[data-revision-cost]')!.textContent!,/source-blind verification turn when needed/);
 await act(async()=>root.unmount());host.remove();
 setJobs([]);await ensurePresetsLoaded();let empty!:R;await act(async()=>{empty=TestRenderer.create(<HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active/>);});await settle();
 /* v6.8.7.5 Gate 6a — with no jobs the box is the first screen; the setup grid is "Set it up by hand". */await act(async()=>empty.root.findAll(n=>n.type==='button'&&n.props['data-brief-by-hand']!==undefined)[0].props.onClick());await settle();
 const main=empty.root.findAll(n=>n.props.className==='hnj-columns')[0];assert.ok(main);for(const name of ['identity','sources','build-from-plan','crew','run','resilience'])assert.equal(main.findAll(n=>n.type==='section'&&n.props['data-section']===name).length,1);await act(async()=>empty.unmount());
});
await provesAsync({claim:['owner.03.01','owner.03.02','owner.03.03','owner.03.04','owner.03.05','owner.03.06','owner.03.07','owner.24.23','owner.24.24','owner.24.25','owner.24.26'],id:'autonomy.mission_layout_history',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace live toolbar/spend metadata → independent Draft columns → Board retained history'},async()=>{
 const j=baseJob('Elegant revision');j.status='planned';j.tasks=[task('T1','a',{estimateUsd:.1})];const r=await mountWith(j);
 const bar=byAttr(r,'data-job-sticky-header')[0];
 /* v6.8.7.5 Gate 3 — the header carries ONE primary (Approve & run) and More; Revise setup and Revise plan are both in the More sheet. */
 assert.ok(bar.findByProps({'data-approve-plan':true}));const actions=bar.findByProps({className:'hub-head-r'}).findAll(n=>n.type==='button');assert.ok(actions.length>=2);assert.equal(actions.filter(b=>b.props['data-open-more']!==undefined).length,1);
 await openMore(r);const group=r.root.findAll(n=>typeof n.type==='string'&&n.props['data-more-sheet']!==undefined)[0];assert.equal(group.findAll(n=>n.type==='button'&&(n.props['data-return-to-draft']!==undefined||n.props['data-return-to-plan']!==undefined)).length,2);
 assert.equal(byAttr(r,'data-return-to-draft').length,1);for(const button of group.findAll(n=>n.type==='button'&&n.props['data-more-action']!==undefined))assert.ok(button.props.className.includes('mission-action'),'shared compact geometry is CSS-owned');for(const button of actions){assert.ok(button.props.className.includes('mission-action'),'shared compact geometry is CSS-owned');assert.equal(button.props.style?.minHeight,undefined);}const approve=byAttr(r,'data-approve-plan')[0];assert.ok(approve.props.className.includes('btn-primary'));for(const button of byAttr(r,'data-return-to-draft').concat(byAttr(r,'data-return-to-plan')))assert.ok(!button.props.className.includes('btn-primary'));/* v6.8.7.5 Gate 3b — the readiness row (spend status, plan summary, Spend details) moved to the right rail's Job panel:
   the centre has none of it; the rail's Money row carries the same spend status with its ceiling, Spend details opens from
   it, and each member row says its task count (tests/mounted-ui/v6875-hub-next-step.tsx, mounted with the rail). */const statusCluster=r.root.findByProps({className:'mc-status-cluster'});assert.equal(byAttr(r,'data-plan-action-row').length,0,'no readiness row under the tabs');assert.equal(r.root.findAll(n=>typeof n.type==='string'&&n.props?.className==='hub-plan-economics').length,0);assert.equal(byAttr(r,'data-hub-spend-status').length,0,'the spend status is not in the centre');assert.ok(statusCluster.findAll(n=>n.type==='span'&&n.props['data-mission-state']).length);
 /* v6.8 §4.9 — the redundant plain pre-run line is gone; its facts live in the pill row: tasks + estimate in the summary chip, the ceiling in the spend status, Unknown authority in Spend details. */assert.equal(r.root.findAll(n=>typeof n.type==='string'&&n.props?.className==='hub-approval-meta').length,0,'no redundant pre-run subtext');
 await act(async()=>group.findByProps({'data-return-to-draft':true}).props.onClick());
 const cols=r.root.findAll(n=>n.type==='div'&&n.props.className==='hnj-column');assert.equal(cols.length,2);assert.deepEqual(cols.map(c=>c.findAll(n=>n.type==='section').map(n=>n.props['data-section']).filter(Boolean)),[['identity','sources','build-from-plan'],['crew','run','resilience']]);assert.equal(r.root.findAll(n=>n.type==='input'&&n.props['aria-label']==='Auto Failover').length,0);await act(async()=>r.unmount());
 const failed=baseJob('Retained failure');failed.startedAt=1;failed.consentAt=1;failed.status='stopped';failed.totalUsd=.12;failed.codeJob={mode:'fix'} as never;/* v6.8.7.5 Gate 4 — the strip belongs to large jobs (hubSize.ts), so this fixture is a code job. */failed.tasks=[task('old','a',{status:'failed',note:'Original provider failure',startedAt:1,finishedAt:2}),task('old2','a',{status:'failed',startedAt:1,finishedAt:2}),task('old3','a',{status:'failed',startedAt:1,finishedAt:2})];/* v6.8.7.5 Gate 3b — three tasks: the stage strip shows for a code job or more than two (a small job reaches Retained setup from the rail's Approved setup row). */
 const history=await mountWith(failed);const board=history.root.findByType(Board);assert.ok(board.findAll(n=>n.type==='button'&&n.children.includes('Timeline')&&n.props.className.includes('active')).length,'failed history defaults to Timeline');
 const strip=byAttr(history,'data-job-progress')[0];const draftButton=strip.findAll(n=>n.type==='button'&&n.children.includes('Draft'))[0];assert.equal(draftButton.props.disabled,false);await act(async()=>history.unmount());
 const host=document.createElement('div');document.body.appendChild(host);const dom=createRoot(host);const proto=Object.getPrototypeOf(host);const oldFocus=proto.focus;proto.focus=()=>{};
 try{await act(async()=>dom.render(<><BannerSlot/><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active/></>));await settle();const draft=[...host.querySelectorAll('[data-job-progress] button')].find(b=>b.textContent?.includes('Draft'))!;assert.ok(draft);await act(async()=>draft.click());assert.ok(document.querySelector('[aria-label="Retained setup"]'));assert.equal(J(failed.id).totalUsd,.12);assert.equal(J(failed.id).tasks[0].status,'failed');await act(async()=>dom.unmount());}finally{proto.focus=oldFocus;host.remove();}

 /* v6.8.7.5 Gate 4 — Team is a sheet (the tab is gone): More › Team opens the same editor. The sheet portals into the document, so this is a react-dom mount. */
 const team=baseJob('Environment hints');team.roles=[role('worker','gpt','gpt-6.1-sol')];team.status='draft';setJobs([team]);const hintHost=document.createElement('div');document.body.appendChild(hintHost);const hintDom=createRoot(hintHost);
 try{await act(async()=>hintDom.render(<><BannerSlot/><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active/></>));await settle();await openMoreDom(hintHost);await act(async()=>(document.querySelector('[data-more-action="team"]') as HTMLButtonElement).click());const envs=document.querySelector('[data-team-environments]');assert.ok(envs);assert.match(envs!.textContent??'',/Shell|Interpreter/);await act(async()=>hintDom.unmount());}finally{hintHost.remove();}
});
finishEvidenceSuite('v6.6.6.4 Gate B — Mission Control composition');
