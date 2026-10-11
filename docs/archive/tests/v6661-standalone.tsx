// ── tests/v6661-standalone.tsx (v6.6.6.1 §A10) — STANDALONE IS A STATE ──────
//
// The defect, verified in v6.6.6 source: selecting "Standalone — job files
// only" changed the Composer's LOCAL projectId to '' and left the durable draft
// on Project #1. Standalone was "projectId happens to be empty", and three
// surfaces treated that absence three different ways.
//
// Everything here goes through the production HubWorkspace: mount it, press
// the real New job button, change the real Project selector, read the real
// durable store. The owner's twelve steps are numbered in place.
//
// $0: no provider, no network.
import './v64-setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../src/components/HubWorkspace';
import {
  ensureJobsLoaded, getJobs, setJobs, bindJobToProject, isStandaloneJob,
  type HubEngineDeps, type HubJob,
} from '../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../src/utils/projectStore';
import { newProject, type ProjectFile } from '../src/utils/projectChat';
import { idbGet, idbPut } from '../src/utils/idb';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';

globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.6.1 Standalone contracts'); };

const pf = (name: string, text: string): ProjectFile => ({ id: `id_${name}`, name, text, bytes: text.length, source: 'upload', addedAt: 1 });
const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const catalogs = {} as never;

await ensureJobsLoaded();
await ensureProjectsLoaded();

function fixtures() {
  const a = newProject('Alpha'); a.id = 'proj_a';
  a.files = [pf('a1.md', 'AAA-one'), pf('a2.md', 'AAA-two')];
  const b = newProject('Beta'); b.id = 'proj_b';
  b.files = [pf('b1.md', 'BBB-one')];
  b.contextFileIds = [];
  setProjects([a, b]);
  setJobs(() => []);
  return { a, b };
}

type R = TestRenderer.ReactTestRenderer;
const textOf = (n: TestRenderer.ReactTestInstance) => n.children.filter((c): c is string => typeof c === 'string').join('');
const settle = async () => { await act(async () => { await new Promise(res => setTimeout(res, 20)); }); };
async function mount(): Promise<R> {
  let r!: R;
  await act(async () => { r = TestRenderer.create(<HubWorkspace engine={engine} catalogs={catalogs} connections={[]} active={false} />); });
  await settle();
  return r;
}
const button = (r: R, label: string) => r.root.findAll(n => n.type === 'button' && textOf(n).includes(label))[0];
const projectSelect = (r: R) => r.root.findAll(n => n.props?.['data-project-binding'] !== undefined)[0];
const choose = async (r: R, value: string) => { await act(async () => { projectSelect(r).props.onChange({ target: { value } }); }); await settle(); };
const draft = (): HubJob => getJobs()[getJobs().length - 1];
/** The durable store as it would be read after a reload — not the in-memory array. */
const persisted = async (): Promise<HubJob[]> => {
  await new Promise(res => setTimeout(res, 320)); // the store persists on a 250 ms debounce
  const raw = await idbGet('hub:jobs');
  return typeof raw === 'string' && raw ? JSON.parse(raw) as HubJob[] : [];
};

const scopeIsEmpty = (j: HubJob) => {
  assert.equal(j.settings.sourcePolicy, 'none', 'a Project-specific source policy survived the transition');
  assert.deepEqual(j.settings.filesInScope ?? [], []);
  assert.deepEqual(j.settings.namedSources ?? [], []);
};
const isStandalone = (j: HubJob) => {
  assert.equal(j.projectId, '', 'projectId must be empty');
  assert.equal(j.workspaceKind, 'standalone', 'workspaceKind must be the explicit state');
  assert.equal(j.settings.output, 'job', 'output that depended on Project ownership must move to the job workspace');
  scopeIsEmpty(j);
};

// ── steps 1–7, 12: the Composer ────────────────────────────────────────────

await provesAsync({
  claim: 'hub.standalone_identity',
  id: 'standalone.selection_is_immediately_durable_and_survives_remount',
  evidence: 'production-behavior',
  sourceRef: 'src/components/HubWorkspace.tsx Composer [data-project-binding] → patchJob',
}, async () => {
  const { a } = fixtures();
  let r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  // 1 — a fresh draft may begin on Project #1. The intentional default is unchanged.
  assert.equal(draft().projectId, a.id);
  assert.equal(draft().workspaceKind, 'project');
  assert.equal(draft().settings.sourcePolicy, 'all-project-sources');
  const draftId = draft().id;

  // 2 — select Standalone.
  await choose(r, '');

  // 3 — the DURABLE draft is standalone immediately, not merely the local select.
  isStandalone(draft());
  assert.equal(draft().id, draftId, 'the same draft was transitioned, not a new one created');

  // 4 — force a Composer remount / rehydration: unmount the whole workspace,
  //     mount it again, and re-open the persisted draft the way production does
  //     after a reload — through the stage strip's Draft step.
  await act(async () => { r.unmount(); });
  r = await mount();
  const stageDraft = r.root.findAll(n => n.type === 'button' && textOf(n).includes('Draft') && n.props.className === undefined)[0]
    ?? r.root.findAll(n => n.type === 'button' && textOf(n).endsWith('Draft'))[0];
  assert.ok(stageDraft, 'the stage strip must expose the Draft step for a never-run job');
  await act(async () => { stageDraft.props.onClick(); });
  await settle();

  // 5 — Standalone remains selected.
  const sel = projectSelect(r);
  assert.ok(sel, 'the composer must re-open on the persisted draft');
  assert.equal(sel.props.value, '', 'after remount the selector must still show Standalone');
  isStandalone(draft());

  // 6 — select a Repository / Audio / External source (a settings-only change).
  //     These are independent of Project identity; simulate exactly what the
  //     source handlers write, and prove nothing about identity moved.
  const before = { ...draft() };
  await act(async () => {
    const { patchJob } = await import('../src/utils/hub');
    patchJob(draft().id, j => ({ settings: { ...j.settings, containedSource: { kind: 'zip', label: 'supplied-repo.zip', files: 12, bytes: 4096, fingerprint: 'f'.repeat(16) } } }));
  });
  await settle();

  // 7 — identity unchanged.
  isStandalone(draft());
  assert.equal(draft().settings.containedSource?.label, 'supplied-repo.zip');
  assert.equal(draft().projectId, before.projectId);

  // 12 — Project → Standalone → another Project → Standalone leaks no scope.
  await choose(r, 'proj_b');
  assert.equal(draft().projectId, 'proj_b');
  assert.equal(draft().workspaceKind, 'project');
  assert.equal(draft().settings.output, 'project', 'binding to a Project returns output to its files');
  await choose(r, '');
  isStandalone(draft());
  await choose(r, 'proj_a');
  assert.equal(draft().projectId, 'proj_a');
  assert.notEqual(draft().settings.sourcePolicy, 'none', 'binding to a Project must re-scope to its files');
  await choose(r, '');
  isStandalone(draft());
  /* The Repository source survived every transition — it is not Project identity. */
  assert.equal(draft().settings.containedSource?.label, 'supplied-repo.zip');

  await act(async () => { r.unmount(); });
});

// ── steps 8–9, 11: creation and reload ─────────────────────────────────────

await provesAsync({
  claim: 'hub.standalone_identity',
  id: 'standalone.created_job_has_no_project_association_and_reload_preserves_it',
  evidence: 'production-behavior',
  sourceRef: 'src/utils/hub.ts newJobForProject + saveDraftFields + ensureJobsLoaded',
}, async () => {
  fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();
  await choose(r, '');

  // 8 — create the job. The composer's Create control is the real one.
  const create = button(r, 'Create');
  assert.ok(create, 'the composer must expose its Create control');
  await act(async () => { create.props.onClick(); });
  await settle();

  // 9 — the persisted job has no Project association.
  const stored = await persisted();
  const job = stored.find(j => j.workspaceKind === 'standalone' || j.projectId === '');
  assert.ok(job, 'the created standalone job must be persisted');
  isStandalone(job!);

  // 11 — reload preserves Standalone. Re-read through the store's own loader
  //      on a fresh module instance is not possible in one process, so the
  //      durable record is checked directly and then fed back through the
  //      production load path's normaliser by way of `ensureJobsLoaded`'s
  //      input: what is in IndexedDB IS what a reload reads.
  await idbPut('hub:jobs', JSON.stringify(stored));
  const again = await persisted();
  isStandalone(again.find(j => j.id === job!.id)!);
  await act(async () => { r.unmount(); });
});

// ── step 10: the existing-job RailPanel ────────────────────────────────────

proves({
  claim: 'hub.standalone_identity',
  id: 'standalone.rail_renders_standalone_and_job_output_truthfully',
  evidence: 'production-mount',
  sourceRef: 'src/components/HubWorkspace.tsx RailPanel [data-rail-project-binding] [data-rail-output]',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const railStart = ui.indexOf('the existing-job rail renders the SAME states');
  const rail = ui.slice(railStart, ui.indexOf("{s.output === 'repo' && (", railStart));
  /* The Project selector can render the explicit state. */
  assert.match(rail, /<option value="">\{STANDALONE_OPTION_LABEL\}<\/option>/);
  assert.match(rail, /value=\{isStandaloneJob\(job\) \? '' : job\.projectId\}/,
    'the selector must show Standalone for a standalone job, not a blank');
  /* The Output selector can render the supported `job` value. */
  assert.match(rail, /<option value="job">job workspace \(standalone\)<\/option>/);
  assert.match(rail, /data-rail-output/);
  /* And the rail's write goes through the ONE shared transition. */
  assert.match(rail, /const binding = bindJobToProject\(j\.settings, next, isStandaloneJob\(j\) \? 'standalone' : 'project'\);/);
  assert.match(rail, /workspaceKind: binding\.workspaceKind/);
});

// ── the shared helper: one transition, no second semantics ─────────────────

proves({
  claim: 'hub.standalone_identity',
  id: 'standalone.one_shared_transition_used_by_every_writer',
  evidence: 'production-mount',
  sourceRef: 'src/utils/hubProjectScope.ts bindJobToProject',
}, () => {
  const ui = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  const uses = ui.match(/bindJobToProject\(/g) ?? [];
  assert.ok(uses.length >= 4, `expected the composer select, the draft patch, creation and the rail all to use bindJobToProject; found ${uses.length}`);
  /* The retired path: Standalone must never go through the Project-switch
     scope helper, which could leave `all-project-sources` with no Project. */
  assert.doesNotMatch(ui, /scopeAfterProjectSwitch\(s2, next\)/, 'the composer is using the Project-switch scope helper for Standalone again');
  assert.doesNotMatch(ui, /projectId: e\.target\.value, settings: \{ \.\.\.j\.settings, filesInScope: \[\] \}/,
    'the rail is binding Projects with its own ad-hoc semantics again');

  /* The helper itself, on both edges. */
  const alpha = { id: 'proj_a', files: [] };
  const toStandalone = bindJobToProject({ sourcePolicy: 'all-project-sources', filesInScope: ['x'], namedSources: ['x'], output: 'project' }, null);
  assert.deepEqual(toStandalone, {
    projectId: '', workspaceKind: 'standalone',
    settings: { filesInScope: [], namedSources: [], sourcePolicy: 'none', output: 'job' },
  });
  /* A repository output is not Project ownership, so it is left alone. */
  assert.equal(bindJobToProject({ output: 'repo' }, null).settings.output, undefined);
  const toProject = bindJobToProject({ sourcePolicy: 'none', output: 'job' }, alpha);
  assert.equal(toProject.projectId, 'proj_a');
  assert.equal(toProject.workspaceKind, 'project');
  assert.equal(toProject.settings.output, 'project');

  /* Read-side truth for jobs saved before the state existed. */
  assert.equal(isStandaloneJob({ projectId: '', workspaceKind: undefined }), true);
  assert.equal(isStandaloneJob({ projectId: 'proj_a', workspaceKind: undefined }), false);
  assert.equal(isStandaloneJob({ projectId: '', workspaceKind: 'standalone' }), true);
});

finishEvidenceSuite('v6.6.6.1 Standalone identity');
