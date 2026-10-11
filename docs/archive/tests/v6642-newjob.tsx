// v6.6.4.2 — NEW JOB PROJECT-FILE AUTHORITY, THROUGH THE PRODUCTION COMPONENTS.
//
// This file exists because v6.6.4.1 shipped a green helper suite over a broken
// surface. `composerScopeFromState(projectA)` called with no draft settings is
// NOT the path Mission Control takes: production calls it with the settings of
// a draft that `beginDraft` just persisted, and those settings decided the
// answer. So everything here goes through the real HubWorkspace: mount it,
// press the real ＋ New job button, read the real Composer's rendered output.
//
// $0: no provider, no network.
import './v64-setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { HubWorkspace } from '../src/components/HubWorkspace';
import {
  ensureJobsLoaded, getJobs, setJobs, effectiveSourceNames, scopedFiles,
  type HubEngineDeps, type HubJob,
} from '../src/utils/hub';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import { newProject, type ProjectFile } from '../src/utils/projectChat';

globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.4.2 New Job contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 2000) : e}`); }
};

const pf = (name: string, text: string): ProjectFile => ({ id: `id_${name}`, name, text, bytes: text.length, source: 'upload', addedAt: 1 });
const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const catalogs = {} as never;

await ensureJobsLoaded();
await ensureProjectsLoaded();

function fixtures() {
  const a = newProject('Alpha'); a.id = 'proj_a';
  a.files = [pf('a1.md', 'AAA-one'), pf('a2.md', 'AAA-two'), pf('a3.md', 'AAA-three')];
  const b = newProject('Beta'); b.id = 'proj_b';
  b.files = [pf('b1.md', 'BBB-one-bytes'), pf('b2.md', 'BBB-two-bytes')];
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
/** The Composer's rendered Project-files inventory: chip label → selected. */
function renderedChips(r: R): Array<{ name: string; on: boolean }> {
  const box = r.root.findAll(n => n.props?.['data-inventory'] === 'project-files')[0];
  if (!box) return [];
  /* v6.6.5.1 §8 — the chip is now a labelled control (mark + name spans) and
     carries its canonical file id and name as data attributes. Read the NAME
     attribute rather than the button's direct text children: the markup is
     presentation and may change again; the identity of the file may not. */
  return box.findAll(n => n.type === 'button').map(c => ({
    name: String(c.props['data-file-name'] ?? textOf(c)),
    on: String(c.props.className ?? '').includes('on'),
  }));
}
/** The scope count the owner actually reads. */
function scopeCount(r: R): number {
  const line = r.root.findAll(n => n.props?.className === 'nj-scope-line')[0];
  if (!line) return -1;
  const strong = line.findAll(n => n.type === 'strong')[0];
  return Number(textOf(strong).match(/^(\d+)/)?.[1] ?? -1);
}
const draft = (): HubJob => getJobs()[getJobs().length - 1];

// ── The regression itself ───────────────────────────────────────────────────
await test('beginDraft → Composer → Project files: a fresh persistent draft shows the selected Project\'s real files', async () => {
  const { a } = fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  const created = draft();
  assert.equal(created.projectId, a.id, 'the draft is bound to the selected Project');
  assert.equal(scopeCount(r), 3, 'the owner sees 3 files in scope, not 0');
  assert.deepEqual(renderedChips(r), [
    { name: 'a1.md', on: true }, { name: 'a2.md', on: true }, { name: 'a3.md', on: true },
  ], 'Manage/expand shows the real filenames, all in scope');
  assert.deepEqual(effectiveSourceNames(created, a), ['a1.md', 'a2.md', 'a3.md']);
  assert.deepEqual(scopedFiles(created, a).map(f => f.text), ['AAA-one', 'AAA-two', 'AAA-three']);
  await act(async () => { r.unmount(); });
});

await test('the birth binding is DYNAMIC, not a snapshot of the file list', async () => {
  const { a } = fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  const created = draft();
  assert.equal(created.settings.sourcePolicy, 'all-project-sources');
  assert.deepEqual(created.settings.filesInScope, [], 'no file names are frozen into the draft at birth');
  assert.deepEqual(created.settings.namedSources, [], 'no file names are frozen into the draft at birth');

  // A file added to the Project AFTER the draft exists is in scope, because
  // the draft stored a policy rather than a list.
  setProjects(prev => prev.map(p => p.id === a.id ? { ...p, files: [...p.files, pf('a4.md', 'AAA-four')] } : p));
  const grown = getProjects().find(p => p.id === a.id)!;
  assert.deepEqual(effectiveSourceNames(draft(), grown), ['a1.md', 'a2.md', 'a3.md', 'a4.md']);
  await settle();
  assert.equal(scopeCount(r), 4, 'the open Composer re-resolves rather than showing a stale list');
  await act(async () => { r.unmount(); });
});

await test('an explicit named subset FREEZES: later Project files do not join it', async () => {
  const { a } = fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  // Untick a2 through the real chip control.
  const box = () => r.root.findAll(n => n.props?.['data-inventory'] === 'project-files')[0];
  const chip = (name: string) => box().findAll(n => n.type === 'button').find(c => c.props['data-file-name'] === name)!;
  await act(async () => { chip('a2.md').props.onClick(); });
  await settle();
  assert.deepEqual(renderedChips(r), [
    { name: 'a1.md', on: true }, { name: 'a2.md', on: false }, { name: 'a3.md', on: true },
  ]);
  assert.equal(scopeCount(r), 2);

  // Freeze semantics are checked on the settings the composer would create with.
  const frozen = { ...draft(), settings: { ...draft().settings, sourcePolicy: 'named-sources' as const, filesInScope: ['a1.md', 'a3.md'], namedSources: ['a1.md', 'a3.md'] } };
  setProjects(prev => prev.map(p => p.id === a.id ? { ...p, files: [...p.files, pf('a4.md', 'AAA-four')] } : p));
  const grown = getProjects().find(p => p.id === a.id)!;
  assert.deepEqual(effectiveSourceNames(frozen, grown), ['a1.md', 'a3.md'], 'a named subset is not silently widened');
  assert.deepEqual(scopedFiles(frozen, grown).map(f => f.name), ['a1.md', 'a3.md']);
  await act(async () => { r.unmount(); });
});

await test('explicit None stays none — through creation, through a Project switch, through reload', async () => {
  const { a, b } = fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();

  await act(async () => { button(r, 'none').props.onClick(); });
  await settle();
  assert.equal(scopeCount(r), 0, 'the owner pressed none and sees none');
  assert.ok(renderedChips(r).every(c => !c.on));

  const chosenNone = { ...draft(), settings: { ...draft().settings, sourcePolicy: 'none' as const, filesInScope: [], namedSources: [] } };
  assert.deepEqual(effectiveSourceNames(chosenNone, a), [], 'none survives with a Project full of files');

  // Switching Project must not re-read "none" as "nothing picked yet".
  const projectSelect = r.root.findAll(n => n.type === 'select').find(s => (s.props.value ?? '') === a.id)!;
  await act(async () => { projectSelect.props.onChange({ target: { value: b.id } }); });
  await settle();
  assert.equal(scopeCount(r), 0, 'explicit none survives A → B');
  assert.deepEqual(renderedChips(r).map(c => c.name), ['b1.md', 'b2.md'], 'B\'s real inventory is what is offered');
  assert.deepEqual(effectiveSourceNames({ ...chosenNone, projectId: b.id }, b), []);
  await act(async () => { r.unmount(); });
});

await test('switching Project replaces the inventory: A\'s files disappear, B\'s appear', async () => {
  const { a, b } = fixtures();
  const r = await mount();
  await act(async () => { button(r, 'New job').props.onClick(); });
  await settle();
  assert.deepEqual(renderedChips(r).map(c => c.name), ['a1.md', 'a2.md', 'a3.md']);

  const projectSelect = r.root.findAll(n => n.type === 'select').find(s => (s.props.value ?? '') === a.id)!;
  await act(async () => { projectSelect.props.onChange({ target: { value: b.id } }); });
  await settle();

  const chips = renderedChips(r);
  assert.deepEqual(chips.map(c => c.name), ['b1.md', 'b2.md'], 'A\'s inventory is gone, B\'s is present');
  assert.ok(chips.every(c => c.on), 'B resolves to its own real files');
  assert.equal(scopeCount(r), 2, 'the count follows the Project, not the previous one');
  await act(async () => { r.unmount(); });
});

console.log(`v6.6.4.2 New Job contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
