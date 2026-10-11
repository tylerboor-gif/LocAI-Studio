// v6.6.6.9 final recovery C — artifact viewer: Expand fills the workspace, one
// scroll owner, boot gate, persistent mount, honest lifecycle receipts.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { artifactStageHeight, isArtifactBootReady } from '../../src/components/ArtifactViewer';   // importing registers the lifecycle reporter
import { productionRuntimeDeps, runtimePermissions, answerRuntimePermission } from '../../src/utils/runtimeDeps';
import { openRuntimeSession } from '../../src/utils/artifactRuntimeHost';
import { ensureJobsLoaded, setJobs, getJobs, newJob } from '../../src/utils/hub';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

proves({ claim: 'artifact.viewer', id: 'recovery.c.expand_fills_workspace', evidence: 'production-behavior', sourceRef: 'ArtifactViewer.artifactStageHeight' }, () => {
  const short = { contentH: 600, viewportH: 1000 };
  const c = artifactStageHeight({ ...short, expanded: false }).height, e = artifactStageHeight({ ...short, expanded: true }).height;
  assert.equal(c, 600); assert.equal(e, 850, 'expanded FILLS the central workspace (the old rule re-used the content height)');
  assert.ok(e - c >= 200, 'Expand materially changes the stage');
  const tall = { contentH: 3000, viewportH: 1000 };
  assert.deepEqual(artifactStageHeight({ ...tall, expanded: false }), { height: 740, overflowing: true });
  assert.equal(artifactStageHeight({ ...tall, expanded: true }).height, 850, 'tall content scrolls INSIDE the artifact frame (single scroll owner), the stage does not grow past the workspace');
});

proves({ claim: 'artifact.viewer', id: 'recovery.c.boot_gate', evidence: 'production-behavior', sourceRef: 'ArtifactViewer.isArtifactBootReady' }, () => {
  assert.equal(isArtifactBootReady({ loaded: true, handshake: false, sized: true }, true), false, 'a Runtime-II artifact waits for its handshake');
  assert.equal(isArtifactBootReady({ loaded: true, handshake: true, sized: false }, true), false, 'and for a first stable layout');
  assert.equal(isArtifactBootReady({ loaded: true, handshake: true, sized: true }, true), true, 'revealed once, when all are in');
  assert.equal(isArtifactBootReady({ loaded: true, handshake: false, sized: true }, false), true, 'a static artifact needs no handshake');
});

await ensureJobsLoaded(); setJobs([]);
await provesAsync({ claim: 'artifact.viewer', id: 'recovery.c.lifecycle_receipts', evidence: 'production-behavior', sourceRef: 'runtimeDeps permission queue → lifecycle reporter (registered by ArtifactViewer) → Hub events' }, async () => {
  const j = newJob('Chess', '', 'x', { output: 'job' } as never); setJobs([j]);
  const session = openRuntimeSession({ artifactId: 'art_c', revision: 1, request: { 'model.invoke': { models: ['grok-4.7'] } } as never, title: 'Chess', jobId: j.id });
  const deps = productionRuntimeDeps({ readArtifactFile: async () => null, readWorkspaceFile: async () => null, state: async () => ({ ok: true }), recordSpend: () => {} });
  const decision = deps.requestPermission({ sessionId: session.id, artifactId: 'art_c', revision: 1, capability: 'model.invoke', requested: undefined as never, target: 'xai/grok-4.7', egress: 'prompt', ceilingPreview: { maxSpendUsd: 0.1, maxCalls: 5, maxOutputTokens: 100 } });
  const pending = runtimePermissions().find(p => p.prompt.sessionId === session.id)!;
  answerRuntimePermission(pending.id, { decision: 'deny' });
  await decision;
  const ev = (getJobs()[0].events ?? []).map(e => [e.type, e.reason]);
  assert.deepEqual(ev.filter(([t]) => String(t).startsWith('runtime.permission')), [
    ['runtime.permission-requested', 'owner preview · model.invoke · xai/grok-4.7'],
    ['runtime.permission-denied', 'owner preview · model.invoke → deny'],
  ], 'permission request and denial are distinct, labelled receipts');
});

provesStatic({ claim: 'artifact.viewer_static', id: 'recovery.c.persistent_mount_and_scroll_owner', sourceRef: 'HubWorkspace stage + 42-v6669.css' }, () => {
  const hw = readFileSync('src/components/HubWorkspace.tsx', 'utf8'), css = readFileSync('src/styles/42-v6669.css', 'utf8');
  assert.match(hw, /<div className="hub-stage-artifact" hidden=\{stageTab !== 'artifact'\} data-stage-artifact-mounted>\s*<ArtifactViewer/, 'the artifact stays mounted (hidden) across WBS / Timeline / Log — its iframe/session is not recreated');
  assert.match(hw, /\{stageTab !== 'artifact' && <JobSideViews/);
  assert.match(css, /\.hub-stage:has\(\.artifact-viewer\.is-expanded\), \.hub-stage-artifact:has\(\.artifact-viewer\.is-expanded\) \{ overflow: hidden; \}/, 'expanded: the outer stage does not compete for scroll');
  assert.match(css, /\.artifact-viewer\.is-expanded \{ overscroll-behavior: contain; \}/);
});

finishEvidenceSuite('v6.6.6.9 final recovery — artifact viewer stage');
