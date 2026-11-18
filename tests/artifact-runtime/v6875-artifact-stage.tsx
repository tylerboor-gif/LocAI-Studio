// v6.8.7.5 Gate 3b — the artifact stage in the real ArtifactViewer (react-dom): Expand opens a full-window sheet (Esc
// closes it and focus returns to Expand, the artifact stays open); a permission request from the page sits at the top
// edge of the stage, over the artifact (and pulses), not below it; and the item-11 look: one frame load per open, first
// and second visit alike, with or without the Host line's receipts updating (the evidence behind the flicker Hold). $0.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { scriptedEngine, role, until, type ToolCall } from '../support/fixtures';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, jobArtifactRecords, type HubTask } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { ArtifactViewer } from '../../src/components/ArtifactViewer';
import { RUNTIME_FIXTURE_FILES } from '../../src/data/artifactRuntimeFixture';
import { runtimeSession, handleRuntimeMessage, runtimeReceipts } from '../../src/utils/artifactRuntimeHost';
import { createStubRuntimeDeps, productionRuntimeDeps, runtimePermissions, answerRuntimePermission } from '../../src/utils/runtimeDeps';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

(Object.getPrototypeOf(document.createElement('div')) as { scrollIntoView: () => void }).scrollIntoView = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]); setJobs([]);
const J = (id: string) => getJobs().find(j => j.id === id)!;
const writeSite = async (tool: ToolCall) => { for (const f of RUNTIME_FIXTURE_FILES) await tool('write_file', { name: f.name, content: f.text, why: 'site' }); return 'site written'; };
const build: HubTask = { id: 'site', title: 'Build site', detail: 'Build the site.', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, artifactExpectation: 'interactive-web', checks: [{ kind: 'interactive-web', entry: 'index.html' }] } as HubTask;
const j = newJob('Stage', '', 'Build the tiny stateful website.', { output: 'job', maxParallel: 1, jobCeilingUsd: 0, reviewPolicy: 'off', reviewGate: false, compactAtEnd: false, maxRepairs: 0 } as never);
j.roles = [role('impl', 'kimi', 'kimi-k3')]; j.tasks = [build];
setJobs([j]); approvePlanRevision(j.id);
await runJob(scriptedEngine({ tasks: { 'Build site': writeSite } }).deps, j.id);
await until(() => !isJobBusy(j.id) && J(j.id).status !== 'running', 'the site is built');
const artifactId = jobArtifactRecords(J(j.id))[0].id;
const settle = (ms = 30) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const escape = async () => { const e = new Event('keydown', { cancelable: true }); Object.defineProperty(e, 'key', { value: 'Escape' }); await act(async () => { window.dispatchEvent(e); }); };

/** Mount the viewer and track what decides a frame load in a browser: an iframe element inserted, or its srcdoc changed. */
async function openViewer() {
  const host = document.createElement('div'); document.body.append(host);
  const root = createRoot(host); let closed = 0;
  const frames: Element[] = []; const srcdocs: string[] = [];
  const sample = () => { const f = host.querySelector('iframe'); if (f && frames.at(-1) !== f) frames.push(f); const sd = f?.getAttribute('srcdoc') ?? f?.getAttribute('srcDoc') ?? (f as HTMLIFrameElement | null)?.srcdoc ?? ''; if (sd && srcdocs.at(-1) !== sd) srcdocs.push(sd); };
  await act(async () => root.render(<ArtifactViewer job={J(j.id)} artifactId={artifactId} onClose={() => { closed++; }} />));
  for (let i = 0; i < 6; i++) { await settle(40); sample(); }
  /* This DOM never loads frames: fire the iframe's load once, as a browser does for one srcdoc, with a stand-in window. */
  const inits: Array<{ sessionId?: string }> = [];
  const f = host.querySelector('iframe')!;
  Object.defineProperty(f, 'contentWindow', { value: { postMessage: (m: { sessionId?: string }) => { inits.push(m); } }, configurable: true });
  await act(async () => { const k = Object.keys(f).find(x => x.startsWith('__reactProps'))!; (f as unknown as Record<string, { onLoad: () => void }>)[k].onLoad(); });
  sample();
  const sessionId = inits.find(m => m?.sessionId)?.sessionId!;
  return { host, sample, frames, srcdocs, sessionId, closed: () => closed, async close() { await act(async () => root.unmount()); host.remove(); } };
}

await provesAsync({ claim: 'v6875b.artifact_flicker_look', id: 'v6875.gate3b.one_frame_load_per_open', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactViewer iframe srcdoc / key; ArtifactHostLine ← runtimeReceipts (item 11, held)' }, async () => {
  for (const visit of ['first', 'second']) {
    const v = await openViewer();
    try {
      assert.ok(v.sessionId, `${visit} open: one runtime session per frame load`);
      assert.deepEqual([v.frames.length, v.srcdocs.length], [1, 1], `${visit} open: one iframe, one document`);
      const s = runtimeSession(v.sessionId)!; const { deps } = createStubRuntimeDeps({});
      for (let i = 0; i < 5; i++) { await act(async () => { await handleRuntimeMessage(s.id, { v: 2, type: 'runtime.request', requestId: `${visit}mv${i}`, sessionId: s.id, nonce: s.nonce, artifactId: s.artifactId, revision: s.revision, capability: 'state.write', payload: { key: 'board', value: `m${i}` } } as never, deps); }); await settle(200); v.sample(); }
      await settle(1300); v.sample();
      assert.ok(runtimeReceipts(artifactId, 1).filter(r => r.sessionId === s.id).length >= 5, 'the page\'s requests reached the host');
      assert.ok(v.host.querySelectorAll('[data-host-capability]').length > 0, 'and the Host line shows them');
      assert.deepEqual([v.frames.length, v.srcdocs.length], [1, 1], `${visit} open: receipts updating the Host line never replace or reload the frame`);
    } finally { await v.close(); }
  }
});

await provesAsync({ claim: 'v6875b.artifact_permission_at_top', id: 'v6875.gate3b.permission_over_the_artifact', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactViewer artifact-stage-box → RuntimePermissionOverlay ← runtimeDeps.requestPermission' }, async () => {
  const v = await openViewer();
  try {
    const deps = productionRuntimeDeps({ readArtifactFile: async () => null, readWorkspaceFile: async () => null, state: async () => ({ ok: true }), recordSpend: () => {} });
    let decision: Promise<unknown> | undefined;
    await act(async () => { decision = deps.requestPermission({ sessionId: v.sessionId, artifactId, revision: 1, capability: 'model.invoke', requested: undefined as never, target: 'xai/grok-4.7', egress: 'prompt', ceilingPreview: { maxSpendUsd: 0.1, maxCalls: 5, maxOutputTokens: 100 } }); });
    await settle();
    const box = v.host.querySelector('[data-artifact-stage-box]')!;
    const overlay = box.querySelector('[data-runtime-permission-overlay]')!;
    assert.ok(overlay, 'the permission request is inside the stage');
    assert.equal(box.firstElementChild, overlay, 'anchored at its top edge, over the artifact (before the frame, not after it)');
    assert.ok(box.querySelector('iframe'), 'the artifact is under it');
    assert.ok(overlay.querySelector('.is-next [data-runtime-permission="model.invoke"]'), 'and it pulses: it is the one thing to answer');
    assert.equal(v.host.querySelectorAll('[data-runtime-permission]').length, 1, 'shown once: not again below the artifact');
    const pending = runtimePermissions().find(p => p.prompt.sessionId === v.sessionId)!;
    await act(async () => { answerRuntimePermission(pending.id, { decision: 'deny' }); await decision; });
    await settle();
    assert.equal(v.host.querySelector('[data-runtime-permission-overlay]'), null, 'answered: the overlay is gone');
  } finally { await v.close(); }
});

await provesAsync({ claim: 'v6875b.artifact_expand_sheet', id: 'v6875.gate3b.expand_full_window_sheet', evidence: ['production-mount', 'production-behavior'], sourceRef: 'ArtifactViewer Expand → is-expanded full-window sheet; ExpandedEscape (useEscape stack); 84-hub-next-step.css' }, async () => {
  const v = await openViewer();
  try {
    const expand = v.host.querySelector('[data-artifact-expand]') as HTMLButtonElement;
    let focused = 0; expand.focus = () => { focused++; };
    await act(async () => expand.click());
    const viewer = v.host.querySelector('.artifact-viewer')!;
    assert.equal(viewer.getAttribute('data-artifact-sheet'), 'full-window', 'Expand opens a full-window sheet');
    assert.equal(viewer.getAttribute('aria-modal'), 'true');
    assert.equal(expand.getAttribute('aria-expanded'), 'true');
    assert.equal((v.host.querySelector('iframe') as HTMLIFrameElement).style.height, '', 'the frame takes the sheet\'s height, not the small stage\'s');
    await escape(); await settle();
    assert.equal(viewer.getAttribute('data-artifact-sheet'), null, 'Esc closes the sheet');
    assert.equal(v.closed(), 0, 'and only the sheet: the artifact stays open');
    assert.ok(focused >= 1, 'focus returns to Expand');
    assert.equal(v.frames.length, 1, 'the same frame throughout (no reload)');
    await escape(); await settle();
    assert.equal(v.closed(), 1, 'a second Esc closes the artifact, as before');
  } finally { await v.close(); }
});

provesStatic({ claim: 'v6875b.artifact_expand_sheet', id: 'v6875.gate3b.expand_and_overlay_css', sourceRef: 'src/styles/84-hub-next-step.css' }, () => {
  const css = readFileSync('src/styles/84-hub-next-step.css', 'utf8');
  assert.match(css, /\.hub-main \.hub-stage:has\(\.artifact-viewer\.is-expanded\) \{ position: fixed; inset: 0; top: 0; z-index: 1300;/, 'the expanded stage covers the whole window');
  assert.match(css, /\.artifact-viewer\.is-expanded \.artifact-frame \{ flex: 1 1 auto; min-height: 0; height: auto; \}/, 'and the frame fills it');
  assert.match(css, /\.rt-perm-overlay \{ position: absolute; top: 0; left: 0; right: 0;/, 'the permission request is anchored at the stage\'s top edge');
});

finishEvidenceSuite('v6.8.7.5 Gate 3b · the artifact stage: full-window Expand, permission over the artifact, one frame load per open · $0');
