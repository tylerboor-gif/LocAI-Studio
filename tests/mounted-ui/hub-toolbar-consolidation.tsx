// v6.8.3.3 Gate C — #4 pinned-rail bounds, #5 one toolbar row, #6 one representation per status fact.
// Presentation only: every fact and action that existed before is still in the mounted tree.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { workspaceViewport, placeOwnerPopover } from '../../src/utils/popoverPlacement';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const byAttr = (r: R, attr: string) => r.root.findAll(n => typeof n.type === 'string' && n.props[attr] !== undefined);
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'x', roleId: 'a', status: 'done', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
function job(tasks: HubTask[], over: Partial<HubJob> = {}): HubJob {
  const j = newJob('Toolbar', '', 'Build the offline Tesseract instrument.', { output: 'job', reviewPolicy: 'off', reviewGate: false } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false }), role('a', 'kimi', 'kimi-k3')];
  return { ...j, status: 'stopped', tasks, consentAt: Date.now(), ...over };
}
async function mount(): Promise<R> { let r!: R; await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); }); await settle(); return r; }
const chips = (r: R) => byAttr(r, 'data-context-chip').map(n => String(n.props['data-context-chip']));
const failedCheck = { kind: 'interactive-web', passed: false, target: 'runtime bridge', detail: 'Runtime II bridge: model.invoke was never attempted' };

await provesAsync({ claim: 'hub.mission_composition', id: 'v6833.c.one_toolbar_row', evidence: 'production-mount', sourceRef: 'HubWorkspace header: navigation · context pills · commands' }, async () => {
  setJobs([job([task('A', { status: 'blocked', verification: 'failed', checkResults: [failedCheck] } as never)])]);
  const r = await mount();
  const nav = r.root.findByProps({ 'data-mission-navigation': true });
  const header = nav.parent!; assert.equal(header.type, 'header');
  const pills = header.findByProps({ 'data-context-chips': true });
  const commands = header.findByProps({ 'data-mission-actions': true });
  assert.equal(pills.parent, header, 'pills share the toolbar row with navigation and commands');
  assert.equal(commands.parent, header);
  const sticky = byAttr(r, 'data-job-sticky-header')[0];
  assert.equal(sticky.findAll(n => n.props?.['data-context-chips'] !== undefined && n.parent !== header).length, 0, 'no second pill row');
  r.unmount();
});

await provesAsync({ claim: 'hub.mission_composition', id: 'v6833.c.one_status_per_fact', evidence: 'production-mount', sourceRef: 'HubWorkspace showBlockedChip / reviewLocked / attentionTasks' }, async () => {
  // Blocked by failed verification → previously THREE pills (locked · 1 blocked · attention), one open by default.
  setJobs([job([task('A', { status: 'blocked', verification: 'failed', checkResults: [failedCheck] } as never), task('B', { status: 'todo', dependsOn: ['A'] })])]);
  let r = await mount();
  assert.deepEqual(chips(r).filter(c => ['review-locked', 'blocked', 'attention'].includes(c)), ['blocked']);
  const blocked = byAttr(r, 'data-context-chip').find(n => n.props['data-context-chip'] === 'blocked')!;
  /* v6.8.7.5 Gate 4 — ONE state pill: "blocked" is a section of it (it keeps its id), and the pill carries the label. */
  const pill = byAttr(r, 'data-context-chip').find(n => n.props['data-context-chip'] === 'job-state')!;
  /* v6.8.8.5 session 3 Gate U: a blocked job also has its "Needs you" pill (id `needs-you:<jobId>`), which says what to do
     and whose "Show me" opens the state pill. It is not a second STATE pill: exactly one `job-state` pill, one other. */
  const details = byAttr(r, 'data-context-chip').filter(n => n.type === 'details');
  assert.equal(details.filter(n => n.props['data-context-chip'] === 'job-state').length, 1, 'one state pill');
  const needs = details.filter(n => String(n.props['data-context-chip']).startsWith('needs-you:'));
  assert.equal(needs.length, 1, 'the Needs-you pill is present for the blocked job');
  assert.equal(details.length, 2, 'the state pill and the Needs-you pill are the only pills');
  assert.match(textOf(needs[0].findByType('summary')), /1 task blocked · your call/);
  assert.match(textOf(pill.findByType('summary')), /1 blocked · review locked/);
  assert.equal(pill.props.open, false, 'nothing opens over the result card by default');
  // The locked explanation and the blocker actions are BOTH still there, inside the one pill.
  assert.equal(blocked.findAll(n => n.props?.['data-review-locked'] !== undefined).length, 1);
  assert.match(textOf(blocked.findAll(n => n.props?.['data-review-locked'] !== undefined)[0]), /model\.invoke was never attempted/);
  assert.equal(blocked.findAll(n => n.props?.['data-blocked-actions'] !== undefined).length, 1);
  r.unmount();
  // A result ready for review is NOT blocked: it still gets its own attention pill.
  setJobs([job([task('A', { status: 'blocked', verification: 'failed', checkResults: [failedCheck] } as never), task('R', { status: 'review', verification: 'passed' })])]);
  r = await mount();
  const att = byAttr(r, 'data-context-chip').find(n => n.props['data-context-chip'] === 'attention');
  assert.ok(att, 'a result ready for review keeps its own attention pill'); assert.match(textOf(att!), /R · result ready/); assert.doesNotMatch(textOf(att!), /A · blocked/, 'blocked task is not repeated');
  r.unmount();
});

await provesAsync({ claim: 'hub.mission_composition', id: 'v6833.c.goal_contextual_after_execution', evidence: 'production-mount', sourceRef: 'HubWorkspace Board goal ← jobHasExecuted' }, async () => {
  setJobs([job([task('A', { status: 'done', spendUsd: 0.1 })])]);
  let r = await mount();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Board')[0]?.props.onClick(); }); await settle();
  const compact = byAttr(r, 'data-goal-compact');
  assert.equal(compact.length, 1, 'executed job: one-line goal disclosure');
  assert.match(textOf(compact[0].findByType('summary')), /Build the offline Tesseract instrument\./);
  assert.equal(compact[0].props.open, false, 'the completed job presents its goal compactly by default');
  await act(async () => compact[0].props.onToggle({ currentTarget: { open: true } }));
  assert.equal(compact[0].findAllByType('textarea').length, 1, 'expanding the compact goal reveals the same editable field');
  r.unmount();
  setJobs([job([task('A', { status: 'todo' })], { consentAt: undefined, status: 'planned' })]);
  r = await mount();
  await act(async () => { r.root.findAll(n => n.type === 'button' && textOf(n) === 'Board')[0]?.props.onClick(); }); await settle();
  assert.equal(byAttr(r, 'data-goal-compact').length, 0, 'before execution the goal stays open for planning');
  r.unmount();
});

proves({ claim: 'hub.pinned_rail_bounds', id: 'v6833.c.popover_viewport_excludes_pinned_rail', evidence: 'production-behavior', sourceRef: 'popoverPlacement.workspaceViewport ← --rail-w on .app-shell → placeOwnerPopover' }, () => {
  const g = globalThis as { getComputedStyle?: unknown; innerWidth?: number; innerHeight?: number };
  const prev = g.getComputedStyle; const shell = document.createElement('div'); shell.className = 'app-shell'; const anchor = document.createElement('span'); shell.appendChild(anchor); document.body.appendChild(shell);
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: 1440 }); g.innerHeight = 900;
  try {
    for (const [rail, want] of [['272px', 1168], ['0px', 1440]] as const) {
      g.getComputedStyle = (el: Element) => ({ getPropertyValue: (k: string) => (el === shell && k === '--rail-w' ? rail : '') });
      const vp = workspaceViewport(anchor);
      assert.equal(vp.width, want);
      // a popover anchored at the right edge never extends past the workspace (rail starts at x=1168 when pinned)
      const p = placeOwnerPopover({ left: 1400, top: 100, bottom: 130, height: 30 }, 300, vp, 'standard');
      assert.ok(p.left + p.width <= want, `${rail}: ${p.left + p.width} ≤ ${want}`);
    }
  } finally { g.getComputedStyle = prev; shell.remove(); }
});
finishEvidenceSuite('v6.8.3.3 Gate C — one toolbar row, one status per fact, contextual goal, rail-aware popovers · $0');
