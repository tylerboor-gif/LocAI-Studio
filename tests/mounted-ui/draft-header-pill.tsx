// v6.6.6.9 reissue (owner request) — the DRAFT stage's header pill carries the
// whole action array (Discard draft · Save as preset · Create job →), shrinks to
// fit, and the old bottom "Ready to create" bar is gone. Other stages unchanged.
import '../support/setup';
import { role } from '../support/fixtures';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { ensureJobsLoaded, setJobs, getJobs, newJob, type HubEngineDeps } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';
import { readFileSync } from 'node:fs';

type R = TestRenderer.ReactTestRenderer; type N = TestRenderer.ReactTestInstance;
const textOf = (n: N | string): string => typeof n === 'string' ? n : n.children.map(textOf).join('');
const noEngine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const settle = () => act(async () => { await new Promise(res => setTimeout(res, 30)); });
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
/* v6.8.7.5 Gate 6a — with no jobs the box is the first screen; the draft is "Set it up by hand". */
async function mount(): Promise<R> { let r!: R; await act(async () => { r = TestRenderer.create(<><BannerSlot /><HubWorkspace engine={noEngine} catalogs={{} as never} connections={[]} active /></>); }); await settle(); const byHand = r.root.findAll(n => n.type === 'button' && n.props['data-brief-by-hand'] !== undefined)[0]; if (byHand) { await act(async () => byHand.props.onClick()); await settle(); } return r; }
const banner = (r: R) => r.root.findAll(n => n.type === 'div' && !!n.props && typeof n.props.className === 'string' && n.props.className.includes('mc-compose'))[0];

await provesAsync({ claim: 'hub.draft_header_pill', id: 'reissue.p.draft_actions_in_pill', evidence: 'production-mount', sourceRef: 'HubWorkspace draft banner DraftHeaderActions ← Composer publishComposerActions' }, async () => {
  const r = await mount();
  const pill = banner(r);
  assert.ok(pill && pill.props['data-draft-compose'] !== undefined, 'the draft-stage header pill');
  const group = pill.findAll(n => n.props && n.props['data-draft-actions'] !== undefined)[0];
  const buttons = group.findAll(n => n.type === 'button').map(textOf);
  assert.deepEqual(buttons, ['Discard draft', 'Save as preset', 'Create job'], 'ONE action array in the pill, in this order');
  assert.equal(r.root.findAll(n => !!n.props && n.props['data-section'] === 'ready').length, 0, 'the bottom "Ready to create" bar is gone');
  /* final recovery F2 — three deliberate zones, in order: identity · progress · actions. */
  assert.deepEqual(pill.findAll(n => !!n.props && typeof n.props['data-zone'] === 'string').map(n => n.props['data-zone']), ['identity', 'progress', 'actions']);
  assert.equal(pill.findAll(n => n.props && n.props['data-zone'] === 'actions')[0].findAll(n => n.props && n.props['data-draft-actions'] !== undefined).length, 1, 'the action cluster lives in the right zone');
  assert.equal(r.root.findAll(n => n.type === 'button' && /Create job/.test(textOf(n))).length, 1, 'no duplicate Create button anywhere');
  const create = () => group.findAll(n => n.type === 'button' && n.props['data-draft-action'] === 'create')[0];
  assert.equal(create().props.disabled, true, 'not ready without a goal');
  assert.equal(textOf(group.findAll(n => n.props && n.props['data-draft-ready'] !== undefined)[0]), 'Needs you: write the goal');
  // Gate C mounts HubBatchWork before the composer, so the first textarea is
  // Independent requests. Target the actual Goal field explicitly.
  const goal = r.root.findAll(n => n.type === 'textarea' && n.props.placeholder === 'What done looks like. Name files if you know them.')[0];
  assert.ok(goal, 'the composer Goal textarea is mounted');
  await act(async () => { goal.props.onChange({ target: { value: 'Build a tiny site.' } }); }); await settle();
  const g2 = banner(r).findAll(n => n.props && n.props['data-draft-actions'] !== undefined)[0];
  const ready = g2.findAll(n => n.props && n.props['data-draft-ready'] !== undefined)[0];
  assert.equal(ready.props['data-draft-ready'], 'ready', 'a goal + the default crew make the draft creatable');
  {
    assert.match(String(ready.props.title), /^Crew: \d+ roles · Files: \d+ · Planning projection: /, 'the summary rides as the chip tooltip (reissue relabelled "Estimated cost" → "Planning projection"; this assertion was left stale)');
    /* v6.8.7.5 Gate 6a — "Set it up by hand" already saved the draft; Create job turns that draft into the job. */
    const draftId = getJobs().find(j => j.status === 'draft')!.id;
    await act(async () => { g2.findAll(n => n.type === 'button' && n.props['data-draft-action'] === 'create')[0].props.onClick(); }); await settle();
    assert.equal(getJobs().find(j => j.id === draftId)?.goal, 'Build a tiny site.', 'Create job in the header creates the job');
  }
  r.unmount();
});

await provesAsync({ claim: 'hub.draft_header_pill', id: 'reissue.p.draft_stage_only', evidence: 'production-mount', sourceRef: 'HubWorkspace banner (non-draft stages unchanged)' }, async () => {
  const j = newJob('Planned', '', 'Do it.', { output: 'job' } as never);
  j.roles = [role('lead', 'anthropic', 'claude-sonnet-5', { kind: 'lead', canWrite: false })];
  j.status = 'planned'; j.tasks = [{ id: 't', title: 't', detail: 'x', roleId: 'lead', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  setJobs([j]);
  const r = await mount();
  assert.equal(r.root.findAll(n => !!n.props && n.props['data-draft-actions'] !== undefined).length, 0, 'a non-draft job has no draft action array');
  r.unmount();
});

/* v6.8.8.12 s1 (Gate B, Ty 12-23): the draft's strip is its own shared Surface (.hnj-strip), one wrapping row, the actions held at
   the right. The centred progress track of the old three-column row went with that layout. */
provesStatic({ claim: 'hub.draft_header_layout', id: 'recovery.f2.progress_centered_glass', sourceRef: 'src/styles/99-v68812-new-job.css .hnj-strip; HubNewJob.DraftStrip (Surface)' }, () => {
  const css = readFileSync('src/styles/99-v68812-new-job.css', 'utf8');
  assert.match(css, /\.hnj-strip \{ display: flex; flex-wrap: wrap; align-items: center;/, 'narrow widths wrap and stay usable');
  assert.match(css, /\.hnj-strip > \[data-zone="actions"\] \{ margin-left: auto; min-width: 0; \}/, 'the actions stay at the right whatever their width');
  assert.match(readFileSync('src/components/HubNewJob.tsx', 'utf8'), /<Surface as="div" className="hnj-strip"/, 'the strip sits on the shared glass surface');
});

finishEvidenceSuite('v6.6.6.9 reissue — draft-stage header pill (owner request)');
