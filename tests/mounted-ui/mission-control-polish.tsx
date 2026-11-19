// v6.6.6.4 reissue — Mission Control polish, on the real mounted Hub + BannerSlot.
import { jobPlaceLabel } from '../../src/utils/hubBuildThread';
import '../support/setup';
import { heldEngine, role, until, openBoardTab, openMore, openMoreDom, openTeam } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, planJob, runJob, approvePlanRevision, isJobPlanning, jobActivity, stopJob, type HubTask, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R, a: string) => r.root.findAll(n => typeof n.type === 'string' && n.props?.[a] !== undefined);
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const J = (id: string) => getJobs().find(j => j.id === id)!;
async function mount(engine: HubEngineDeps) { let r!: R; await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={engine} catalogs={{} as never} connections={[]} active /></>); }); await settle(); await openBoardTab(r, { ifPresent: true }); return r; }
const crew = () => [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('a', 'kimi', 'kimi-k3'), role('b', 'kimi', 'kimi-k2.6')];

await provesAsync({ claim: 'mission.polish', id: 'v6664r.v.header_order', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx mc-identity order' }, async () => {
  const j = newJob('Tickets (3)', '', 'x', { output: 'job' } as never); j.roles = crew();
  /* v6.8.7.5 Gate 4 — the stage strip belongs to large jobs (hubSize.ts), so this fixture is a code job. */
  j.codeJob = { mode: 'fix' } as never;
  j.tasks = ['a', 'b', 'c'].map((id, order) => ({ id, title: id, detail: 'x', roleId: j.roles[0].id, status: 'todo' as const, dependsOn: [], createdBy: 'lead' as const, order, spendUsd: 0 }));
  setJobs([j]);
  const r = await mount({ onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps);
  const id = byAttr(r, 'data-job-title-status')[0];
  const kids = id.children.filter((c): c is N => typeof c !== 'string');
  const order = kids.map(k => k.props.className?.includes('mc-job-title') ? 'title' : k.props.className === 'mc-where' ? 'where' : (typeof k.type === 'function' && k.type.name === 'MissionStateChip') || k.props['data-mission-state'] !== undefined || k.props.className==='mc-status-cluster' ? 'state' : k.props['data-job-progress'] !== undefined ? 'stages' : '?').filter(x => x !== '?');
  assert.deepEqual(order, ['title', 'where', 'state', 'stages'], 'Job title → Standalone → state, then stages');
  /* v6.8.7.5 Gate 7 corrective 2 — this fixture is a code job, so its place reads "Code job", not "Standalone" (jobPlaceLabel). A job with no Project and no code workspace still reads Standalone. */
  assert.match(textOf(kids[1]), /^Code job · staging a copy of a repository/);
  assert.equal(jobPlaceLabel({ projectId: '' } as never, null), 'Standalone');
  // Team view: the redundant disclosure is gone, the working controls remain.
  await openTeam(r); await settle();   // v6.8.7.5 Gate 4 — Team is a sheet (More › Team), not a tab
  assert.equal(byAttr(r, 'data-model-controls').length, 0, 'no Capabilities / controls disclosure on crew cards');
  assert.ok(byAttr(r, 'data-model-controls-live').length >= 1, 'the working model controls are still there');
  r.unmount();
});

await provesAsync({ claim: 'mission.polish', id: 'v6664r.v.lead_planning_everywhere', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx Lead card + Lead lane is-planning ← isJobPlanning' }, async () => {
  const j = newJob('Planning', '', 'Plan something.', { output: 'job' } as never); j.roles = crew();
  setJobs([j]);
  const eng = heldEngine();
  const r = await mount(eng.deps);
  const plan = planJob(eng.deps, j.id);
  await until(() => isJobPlanning(j.id), 'planning live'); await settle();
  assert.equal(byAttr(r, 'data-mission-state')[0].props['data-mission-state'], 'planning', 'header state chip says Lead planning');
  // Board: the Lead's swimlane carries the planning state.
  const boardTab = r.root.findAll(n => n.type === 'button' && n.props.role === 'tab' && textOf(n) === 'Board')[0];
  await act(async () => { boardTab.props.onClick(); }); await settle();
  const leadLane = byAttr(r, 'data-lead-lane-planning');
  assert.equal(leadLane.length, 1); assert.match(leadLane[0].props.className, /\bis-planning\b/);
  // Team: the Lead card itself.
  /* v6.8.7.5 Gate 4 — Team is a sheet (the tab is gone); More › Team opens the same editor. The sheet portals into the
     document, so the Lead card is read from a react-dom mount of the same planning job. */
  const host = document.createElement('div'); document.body.appendChild(host); const dom = createRoot(host);
  try {
    await act(async () => dom.render(<><BannerSlot /><HubWorkspace engine={eng.deps} catalogs={{} as never} connections={[]} active /></>)); await settle();
    await openMoreDom(host);
    await act(async () => (document.querySelector('[data-more-action="team"]') as HTMLButtonElement).click()); await settle();
    const card = document.querySelector('.hub-role.is-lead');
    assert.ok(card, 'the Team editor shows the Lead card');
    assert.match(card!.className, /\bis-planning\b/, 'the Lead card is raised while planning');
  } finally { await act(async () => dom.unmount()); host.remove(); }
  stopJob(j.id); await plan.catch(() => {}); await settle();
  assert.equal(byAttr(r, 'data-lead-lane-planning').length, 0, 'and drops the state when planning ends');
  r.unmount();
});

await provesAsync({ claim: 'mission.polish', id: 'v6664r.v.per_crew_spend_kept', evidence: 'production-mount', sourceRef: 'src/components/HubWorkspace.tsx Scoreboard hub-score-roles during a parallel run' }, async () => {
  const j = newJob('Parallel', '', 'x', { output: 'job', maxParallel: 2, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false } as never);
  j.roles = crew();
  const t = (id: string, roleId: string): HubTask => ({ id, title: `A very long parallel task title for ${id} that would once have crushed the lanes`, detail: 'x', roleId, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 });
  j.tasks = [t('A', 'a'), t('B', 'b')];
  setJobs([j]); approvePlanRevision(j.id);
  const eng = heldEngine();
  const r = await mount(eng.deps);
  const run = runJob(eng.deps, j.id);
  await eng.open(2); await until(() => jobActivity(j.id).running.length === 2, 'parallel'); await settle();
  const lanes = r.root.findAll(n => n.props?.className === 'hub-score-role');
  assert.equal(lanes.length, J(j.id).roles.length, 'every crew member keeps a spend lane');
  const bounded = r.root.findAll(n => typeof n.props?.className === 'string' && n.props.className.includes('hub-score-lbl--bounded'));
  assert.equal(bounded.length, 1, 'the active-workers label is bounded so it cannot crush the lanes');
  stopJob(j.id); await run.catch(() => {});
  r.unmount();
});

provesStatic({ claim: 'mission.polish', id: 'v6664r.v.css_invariants', sourceRef: 'src/styles/38-v6664-reissue.css' }, () => {
  const css = readFileSync('src/styles/38-v6664-reissue.css', 'utf8');
  assert.match(css, /\.hub-flow-node\.is-live \{\s*width: 240px/, 'live DAG nodes grow in layout (base width is 210px)');
  assert.match(css, /\.hub-flow-track \{ padding: 12px/, 'the track has room for the raised glow');
  assert.match(css, /--planning: #4f46e5[\s\S]*prefers-color-scheme: dark[\s\S]*--planning: #a5b4fc/, 'a planning tone for both themes');
  assert.match(css, /prefers-reduced-motion: reduce[\s\S]*\.hub-role\.is-planning, \.hub-lane\.is-planning \{ animation: none; box-shadow: 0 0 0 3px var\(--planning\)/, 'reduced motion keeps a static strong state');
  assert.doesNotMatch(css, /is-queued[^{]*\{[^}]*v6664r-live|is-blocked[^{]*\{[^}]*v6664r-live/, 'queued/blocked never get the live treatment');
});

await provesAsync({claim:'corrective.07',id:'corrective.mission.navigation_left_actions_right',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace actual command header parent/sibling ordering and live navigation'},async()=>{
 const j=newJob('Command layout','','Deliver',{output:'job'});j.roles=crew();setJobs([j]);const r=await mount({onSpend:()=>{},getConnections:()=>[],runTurn:async()=>{}} as unknown as HubEngineDeps);
 const nav=r.root.findByProps({'data-mission-navigation':true});const commands=r.root.findByProps({'data-mission-actions':true});assert.equal(nav.parent,commands.parent);assert.equal(nav.parent!.type,'header');const children=nav.parent!.children.filter((n):n is N=>typeof n!=='string');assert.ok(children.indexOf(nav)<children.indexOf(commands));/* v6.8.7.5 Gate 4 — Job is first and default; Team is a sheet now, not a tab. */assert.deepEqual(nav.findAllByType('button').map(textOf),['Job','Board','Crew','Ledger']);/* v6.8.7.5 Gate 3 — the commands are the one primary and More; Diagnostics is in the More sheet. */assert.match(textOf(commands),/More/);await openMore(r);assert.match(textOf(r.root.findAll(n=>typeof n.type==='string'&&n.props['data-more-sheet']!==undefined)[0]),/Diagnostics/);assert.doesNotMatch(textOf(nav),/Diagnostics|Archive/);await act(async()=>nav.findAllByType('button')[2].props.onClick());assert.equal(nav.findAllByType('button')[2].props['aria-selected'],true);await act(async()=>r.unmount());
});
finishEvidenceSuite('v6.6.6.4 reissue — Mission Control polish');
