// v6.6.6.2 Gate D — registered-root source continuity, immutable staging and
// ZIP parity. $0: deterministic fixtures, real production stores/components.

import './v64-setup';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import AdmZip from 'adm-zip';
import { HubWorkspace } from '../src/components/HubWorkspace';
import {
  approvePlanRevision, ensureJobsLoaded, getJobs, patchJob, setJobs,
  type HubEngineDeps,
} from '../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../src/utils/projectStore';
import { setHealTransport } from '../src/utils/healClient';
import { freezePlanReceipt } from '../src/utils/bench/receipts';
import { PLAN_CLAIM_PARSER_VERSION, PLAN_CLAIM_SCHEMA } from '../src/utils/bench/planClaims';
import { snapshotDiff } from '../src/utils/hubCodeJob';
import {
  __resetLedgersForTests, ensureTaskLedger, loadLedger, peekLedger,
  persistWorkspaceFingerprint, saveLedger, updateJobLedger,
} from '../src/utils/buildLedger';
import { inspectZip, ZIP_LIMITS } from '../scripts/heal/intake.mjs';
import { buildManifest } from '../scripts/heal/manifest.mjs';
import * as S from '../scripts/heal/session.mjs';
import { proves, provesAsync, finishEvidenceSuite } from './support/evidence';

(globalThis as { window?: unknown }).window ??= globalThis;
await ensureJobsLoaded();
await ensureProjectsLoaded();
setProjects([]);
setJobs(() => []);

const runtimeRoot = join(process.cwd(), '.locai', 'gate-d-tests', `${process.pid}-${Date.now()}`);
mkdirSync(runtimeRoot, { recursive: true });
process.on('exit', () => rmSync(runtimeRoot, { recursive: true, force: true }));

const stageBody = {
  ok: true,
  files: 2,
  bytes: 180,
  baseFingerprint: 'f'.repeat(64),
  verification: 'npm test',
  preview: [{ rel: 'package.json', bytes: 100 }, { rel: 'src/index.ts', bytes: 80 }],
  source: { kind: 'root', rootId: 'self', label: 'LocAI (This Repo)', stagedAt: Date.now(), baseFingerprint: 'f'.repeat(64), files: 2 },
};

const realFetch = globalThis.fetch;
globalThis.fetch = (async input => {
  const url = String(input);
  if (url.includes('/launcher/repo/status')) {
    return new Response(JSON.stringify({
      root: process.cwd(),
      roots: [{ id: 'self', label: 'LocAI (This Repo)', path: process.cwd(), writable: true, self: true }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  throw new Error(`Network forbidden in Gate D fixture: ${url}`);
}) as typeof fetch;

let firstStageResolve: ((value: { ok: boolean; body: Record<string, unknown> }) => void) | null = null;
let stageCalls = 0;
setHealTransport(async (path, init) => {
  if (path === 'discard') return { ok: true, body: { ok: true, existed: true, removed: true } };
  if (path !== 'stage') return { ok: false, body: { ok: false, error: `unexpected ${path}` } };
  const body = JSON.parse(String(init?.body ?? '{}')) as { jobId?: string; source?: { rootId?: string } };
  assert.equal(body.source?.rootId, 'self');
  stageCalls++;
  if (stageCalls === 1) {
    return await new Promise(resolve => { firstStageResolve = resolve; });
  }
  return { ok: true, body: stageBody };
});

type R = TestRenderer.ReactTestRenderer;
const engine = { onSpend: () => {}, getConnections: () => [], runTurn: async () => {} } as unknown as HubEngineDeps;
const catalogs = {} as never;
const textOf = (node: TestRenderer.ReactTestInstance): string => node.children.map(child =>
  typeof child === 'string' || typeof child === 'number' ? String(child) : textOf(child),
).join('');
const settle = async (ms = 35) => { await act(async () => { await new Promise(resolve => setTimeout(resolve, ms)); }); };
const button = (r: R, label: string) => {
  const found = r.root.findAll(node => node.type === 'button' && textOf(node).includes(label))[0];
  if (!found) throw new Error(`Missing button ${label}; mounted buttons: ${r.root.findAll(node => node.type === 'button').map(textOf).join(' | ')}`);
  return found;
};

let mountedJobId = '';
const crossRenderErrors: string[] = [];
const originalConsoleError = console.error;
console.error = (...args: unknown[]) => {
  const text = args.map(String).join(' ');
  if (text.includes('Cannot update a component') && text.includes('while rendering a different component')) {
    crossRenderErrors.push(text);
  }
  originalConsoleError(...args);
};

await provesAsync({
  claim: 'selfbuild.registered_root_staging',
  id: 'selfbuild.source_picker.stages_self_without_losing_the_draft',
  evidence: 'production-behavior',
  sourceRef: 'HubWorkspace Composer → SourceIntakeCard → intakePrepared → healStageRoot',
}, async () => {
  let renderer!: R;
  await act(async () => {
    renderer = TestRenderer.create(<HubWorkspace engine={engine} catalogs={catalogs} connections={[]} active={false} />);
  });
  await settle();
  await act(async () => { button(renderer, 'New job').props.onClick(); });
  await settle();
  mountedJobId = getJobs()[0].id;
  assert.ok(mountedJobId);

  await act(async () => { button(renderer, 'Repository').props.onClick(); });
  await settle();
  const repositoryTab = button(renderer, 'Repository');
  assert.equal(repositoryTab.props['aria-selected'], true);
  const preparedSelect = renderer.root.findAll(node => node.type === 'select'
    && node.findAll(child => child.type === 'option' && textOf(child).includes('LocAI (This Repo)')).length > 0)[0];
  assert.ok(preparedSelect, `the registered self root must be offered; selects: ${renderer.root.findAll(node => node.type === 'select').map(textOf).join(' | ')}`);

  await act(async () => {
    preparedSelect.props.onChange({ target: { value: 'self' } });
    await Promise.resolve();
  });
  const busy = renderer.root.findAll(node => node.props?.['data-source-busy'] === 'prepared')[0];
  assert.match(textOf(busy), /Staging prepared repository/);
  assert.equal(getJobs()[0].id, mountedJobId, 'selection must not replace the draft');
  assert.equal(repositoryTab.props['aria-selected'], true, 'the composer stayed on Repository while staging');

  await act(async () => {
    firstStageResolve!({ ok: true, body: stageBody });
    await new Promise(resolve => setTimeout(resolve, 20));
  });
  const card = renderer.root.findAll(node => node.props?.['data-source-card'] !== undefined)[0];
  assert.ok(card, 'the staged source card must remain in the same mounted composer');
  assert.match(textOf(card), /LocAI \(This Repo\)/);
  assert.match(textOf(card), /2 files/);
  assert.match(textOf(card), /fingerprint verified/);
  assert.equal(getJobs()[0].id, mountedJobId);

  /* Owner-smoke contract: once staged, the durable source is reused. Do not
     discard and restage merely to prove the picker can repeat network work. */
  assert.equal(stageCalls, 1, 'the prepared source must not be staged twice');
  const goal = renderer.root.findAll(node => node.type === 'textarea')[0];
  await act(async () => { goal.props.onChange({ target: { value: 'Build from this registered root.' } }); });
  await act(async () => { button(renderer, 'Create job').props.onClick(); });
  await settle();

  const created = getJobs().find(job => job.id === mountedJobId)!;
  assert.equal(created.codeJob?.source?.kind, 'root');
  assert.equal(created.codeJob?.source?.kind === 'root' ? created.codeJob.source.rootId : '', 'self');
  assert.equal(created.settings.containedSource?.rootId, 'self');
  assert.equal(created.codeJob?.staged?.baseFingerprint, stageBody.baseFingerprint);

  const plan = await freezePlanReceipt({
    path: 'BUILD_PLAN.md', markdownBytes: 1, markdownSha256: 'a'.repeat(64),
    manifest: { release: '6.6.6.2', schema: PLAN_CLAIM_SCHEMA, parserVersion: PLAN_CLAIM_PARSER_VERSION, claims: [] },
  });
  patchJob(created.id, job => ({ settings: { ...job.settings, buildPlan: plan } }));
  approvePlanRevision(created.id);
  assert.equal(getJobs().find(job => job.id === created.id)?.buildInputReceipt?.preparedRepositoryId, 'self');
  assert.deepEqual(crossRenderErrors, [], 'source staging must not update HubWorkspace from inside Composer state evaluation');
  await act(async () => { renderer.unmount(); });
});
console.error = originalConsoleError;

proves({
  claim: 'selfbuild.registered_root_staging',
  id: 'selfbuild.source_picker.has_one_registered_root_staging_authority',
  evidence: 'production-callsite',
  sourceRef: 'src/utils/sourceIntake.ts + SourceIntakeCard.tsx + HubWorkspace.tsx',
}, () => {
  const intake = readFileSync('src/utils/sourceIntake.ts', 'utf8');
  const card = readFileSync('src/components/SourceIntakeCard.tsx', 'utf8');
  const hub = readFileSync('src/components/HubWorkspace.tsx', 'utf8');
  assert.match(intake, /healStageRoot\(workspaceId, root\.id, opts\.replace \?\? true\)/);
  assert.match(card, /intakePrepared\(workspaceId, root\)/);
  assert.match(hub, /rootId: source\.rootId \?\? source\.label/);
});

proves({
  claim: 'selfbuild.root_identity',
  id: 'selfbuild.identity.root_id_reaches_job_and_build_input_receipt',
  evidence: 'production-behavior',
  sourceRef: 'SourceSnapshot.rootId → containedSource.rootId → codeJob.source.rootId → Build Input Receipt',
}, () => {
  const job = getJobs().find(item => item.id === mountedJobId)!;
  assert.equal(job.settings.containedSource?.rootId, 'self');
  assert.equal(job.codeJob?.source?.kind === 'root' ? job.codeJob.source.rootId : '', 'self');
  assert.equal(job.buildInputReceipt?.preparedRepositoryId, 'self');
  assert.equal(job.buildInputReceipt?.sourceFingerprint, stageBody.baseFingerprint);
});

proves({
  claim: 'selfbuild.root_identity',
  id: 'selfbuild.identity.receipt_is_the_persisted_root_artifact',
  evidence: 'artifact',
  sourceRef: 'HubJob.buildInputReceipt + HubJob.codeJob',
}, () => {
  const job = JSON.parse(JSON.stringify(getJobs().find(item => item.id === mountedJobId)));
  assert.equal(job.buildInputReceipt.preparedRepositoryId, 'self');
  assert.equal(job.codeJob.source.rootId, 'self');
  assert.equal(job.settings.containedSource.rootId, 'self');
});

let immutableArtifact: {
  source: Record<string, unknown>;
  baseManifestCount: number;
  liveFingerprint: string;
  containedFingerprint: string;
  ledgerFingerprint: string;
} | null = null;

await provesAsync({
  claim: 'selfbuild.live_root_immutable',
  id: 'selfbuild.immutability.contained_edit_never_changes_registered_root',
  evidence: 'production-behavior',
  sourceRef: 'scripts/heal/session.mjs stage/tool/diff + src/utils/buildLedger.ts',
}, async () => {
  const fixtureBytes = readFileSync('tests/fixtures/LocAI-SelfHeal-Smoke.zip');
  const liveRoot = join(runtimeRoot, 'registered-root');
  new AdmZip(fixtureBytes).extractAllTo(liveRoot, true);
  const fingerprint = (root: string) => createHash('sha256').update(JSON.stringify(
    Object.entries(buildManifest(root).files).map(([path, value]) => [path, value.hash]),
  )).digest('hex');
  const liveBefore = fingerprint(liveRoot);
  const ws = S.codeWorkspace(join(runtimeRoot, 'workspaces'), 'immutable-job')!;
  const staged = S.stage(ws, { kind: 'root', path: liveRoot, rootId: 'self', label: 'LocAI (This Repo)' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);
  const read = await S.tool(ws, 'workspace_read', { path: 'math.js' }, { canWrite: false, taskId: 'edit' });
  assert.equal(read.ok, true);
  const edit = await S.tool(ws, 'workspace_edit', {
    path: 'math.js', old_text: 'return a - b;', new_text: 'return a + b;',
  }, { canWrite: true, taskId: 'edit' });
  assert.equal(edit.ok, true, JSON.stringify(edit));
  assert.equal(fingerprint(liveRoot), liveBefore, 'the registered source fingerprint changed');
  assert.notEqual(fingerprint(ws.repo), liveBefore, 'the contained tree must carry the edit');

  setHealTransport(async path => path.startsWith('diff?')
    ? { ok: true, body: S.diff(ws) }
    : { ok: false, body: { ok: false, error: `unexpected ${path}` } });
  const diff = await snapshotDiff('immutable-job');
  assert.deepEqual(diff.files, ['~ math.js']);
  __resetLedgersForTests();
  await loadLedger('immutable-job');
  ensureTaskLedger('immutable-job', { id: 'edit', title: 'Edit contained copy', roleId: 'implementer' });
  persistWorkspaceFingerprint('immutable-job', 'edit', diff.hash);
  updateJobLedger('immutable-job', {
    workspaceId: ws.repo,
    baseline: { kind: 'root', label: 'LocAI (This Repo)', fingerprint: String(staged.baseFingerprint) },
    workspaceFingerprint: diff.hash,
  });
  assert.equal(await saveLedger('immutable-job'), true);
  const ledger = peekLedger('immutable-job')!;
  assert.equal(ledger.workspaceFingerprint, diff.hash);
  assert.equal(ledger.tasks.edit.workspaceFingerprint, diff.hash);

  immutableArtifact = {
    source: JSON.parse(readFileSync(ws.source, 'utf8')),
    baseManifestCount: JSON.parse(readFileSync(ws.manifest, 'utf8')).count,
    liveFingerprint: liveBefore,
    containedFingerprint: fingerprint(ws.repo),
    ledgerFingerprint: ledger.workspaceFingerprint!,
  };
});

proves({
  claim: 'selfbuild.live_root_immutable',
  id: 'selfbuild.immutability.source_manifest_and_ledger_bind_distinct_trees',
  evidence: 'artifact',
  sourceRef: '.locai/code-workspaces source.json + base-manifest.json + Build Ledger checkpoint',
}, () => {
  assert.ok(immutableArtifact);
  assert.equal(immutableArtifact!.source.rootId, 'self');
  assert.ok(immutableArtifact!.baseManifestCount > 0);
  assert.notEqual(immutableArtifact!.containedFingerprint, immutableArtifact!.liveFingerprint);
  assert.ok(immutableArtifact!.ledgerFingerprint);
});

proves({
  claim: 'selfbuild.zip_intake_preserved',
  id: 'selfbuild.zip.validation_identity_and_contained_staging_remain_intact',
  evidence: 'production-behavior',
  sourceRef: 'scripts/heal/intake.mjs inspectZip/extractZip + session.mjs stage',
}, () => {
  const fixture = readFileSync('tests/fixtures/LocAI-SelfHeal-Smoke.zip');
  const inspected = inspectZip(fixture, ZIP_LIMITS);
  assert.equal(inspected.ok, true, inspected.error);
  const ws = S.codeWorkspace(join(runtimeRoot, 'workspaces'), 'zip-job')!;
  const staged = S.stage(ws, { kind: 'zip', buffer: fixture, name: 'LocAI-SelfHeal-Smoke.zip' }, { replace: true });
  assert.equal(staged.ok, true, staged.error);
  assert.equal(staged.source.kind, 'zip');
  assert.equal(staged.source.sha256, createHash('sha256').update(fixture).digest('hex'));
  assert.ok(existsSync(ws.base) && existsSync(ws.repo));
  assert.ok(staged.baseFingerprint);

  const traversal = new AdmZip();
  traversal.addFile('safe.txt', Buffer.from('safe'));
  traversal.getEntries()[0].entryName = '../escape.txt';
  assert.equal(inspectZip(traversal.toBuffer(), ZIP_LIMITS).ok, false);

  const symlink = new AdmZip();
  symlink.addFile('link', Buffer.from('target'));
  /* AdmZip normalises attributes when serialising, so mark the real central
     directory record the way a hostile Unix ZIP does. */
  const symlinkBytes = symlink.toBuffer();
  const central = symlinkBytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
  assert.ok(central >= 0);
  symlinkBytes[central + 5] = 3; // "version made by" OS = Unix
  symlinkBytes.writeUInt32LE(((0o120777 << 16) >>> 0), central + 38);
  assert.equal(inspectZip(symlinkBytes, ZIP_LIMITS).ok, false);

  const oversized = new AdmZip();
  oversized.addFile('large.bin', Buffer.alloc(2_048));
  assert.equal(inspectZip(oversized.toBuffer(), { ...ZIP_LIMITS, maxEntryBytes: 1_024 }).ok, false);
});

globalThis.fetch = realFetch;
setHealTransport(null);
finishEvidenceSuite('v6662 Gate D self-build source');
