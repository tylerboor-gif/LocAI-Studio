// v6.6.4.2 — Project-file authority, post-mutation fail-closed, replacement
// preflight, one Files Send to Hub, Role Preset composition, WQ honesty.
// $0: no provider, no network.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision,
  resumeTaskWith, rememberHubCatalogs, planFingerprint,
  composerScopeFromState, defaultProjectScope, scopeAfterProjectSwitch, scopeForSelectedFiles, projectFileInventory,
  type HubEngineDeps,
} from '../src/utils/hub';
import {
  peekLedger, loadLedger, reclaimStaleLeases, __resetLedgersForTests, __setLedgerWriterForTests,
  persistWorkspaceFingerprint, saveLedger,
} from '../src/utils/buildLedger';
import { workspaceDriftReason, resumeContinuityReason } from '../src/utils/buildCrew';
import { reconcileWorkspaceCheckpoint, tryAutoFailover } from '../src/utils/hub';
import { executionPreflight, effectiveHubRole } from '../src/utils/hubPreflight';
import { idbPutStrict, idbGet, __forceIdbOpenNullForTests } from '../src/utils/idb';
import { setHealTransport } from '../src/utils/healClient';
import { ensureProjectsLoaded, setProjects } from '../src/utils/projectStore';
import { newProject, type ProjectFile } from '../src/utils/projectChat';
import * as S from '../scripts/heal/session.mjs';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.4.2 contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 2000) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
await ensureJobsLoaded(); await ensureProjectsLoaded();
const J = (id: string) => getJobs().find(x => x.id === id)!;

const pf = (name: string, text: string): ProjectFile => ({
  id: `id_${name}`, name, text, bytes: text.length, source: 'upload', addedAt: 1,
});

const connectionsAll = ['anthropic', 'kimi', 'gemini'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const connectionsKimiDown = [
  { id: 'anthropic', credentialPresent: true, configComplete: true, configValues: {} },
  { id: 'kimi', credentialPresent: false, configComplete: false, configValues: {} },
  { id: 'gemini', credentialPresent: true, configComplete: true, configValues: {} },
] as never;
const roles = [
  { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' },
  { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' },
];

const tmp = mkdtempSync(join(tmpdir(), 'locai-v6642-'));
const repo = join(tmp, 'calc');
const write = (root: string, files: Record<string, string>) => {
  for (const [p, t] of Object.entries(files)) { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), t); }
};
write(repo, {
  'package.json': JSON.stringify({ name: 'tiny-calc', scripts: { test: 'node test.js', build: 'node build.js' } }),
  'calc.js': 'exports.mul = (a, b) => a + b;\nexports.sub = (a, b) => a + b;\n',
  'test.js': "const a=require('node:assert');const c=require('./calc.js');a.equal(c.mul(3,4),12,'mul broken');a.equal(c.sub(5,2),3,'sub broken');console.log('ok');\n",
  'build.js': "require('node:fs').mkdirSync('dist',{recursive:true});require('node:fs').copyFileSync('calc.js','dist/calc.js');\n",
});
const WS = join(tmp, 'ws');
setHealTransport(async (path, init) => {
  const [name, query] = path.split('?');
  const qs = new URLSearchParams(query ?? '');
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const ws = S.codeWorkspace(WS, String(body.jobId ?? qs.get('jobId')))!;
  const out = async (): Promise<unknown> => {
    switch (name) {
      case 'status': return S.status(ws);
      case 'diff': return S.diff(ws);
      case 'stage': return S.stage(ws, { kind: 'root', path: repo, rootId: 'calc', label: 'tiny-calc' }, { replace: !!body.replace });
      case 'profile': return S.approveProfile(ws, body as never);
      case 'tool': return S.tool(ws, String(body.name), (body.args ?? {}) as never, { canWrite: body.canWrite === true, taskId: body.taskId as string });
      case 'verify': return S.verify(ws, { first: (body.first ?? []) as string[] });
      case 'export': return S.exportZip(ws, { version: body.version as string });
      default: return { ok: false, error: 'unknown' };
    }
  };
  return { ok: true, body: await out() as Record<string, unknown> };
});

async function stageJob(name: string, failover: 'ask' | 'auto-same-or-cheaper' = 'ask') {
  const job = newJob(name, '', 'Fix calc.js so the tests pass.', { output: 'job', maxRepairs: 2, jobCeilingUsd: 5, compactAtEnd: false, reviewPolicy: 'off', failover });
  job.roles = roles as never;
  job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'calc' } };
  setJobs(prev => [...prev, job]);
  const client = await import('../src/utils/healClient');
  const staged = await client.healStageRoot(job.id, 'calc');
  assert.equal(staged.ok, true, String(staged.error));
  const prof = await client.healApproveProfile(job.id, ['test', 'build'], []);
  assert.equal(prof.ok, true);
  patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, staged: { at: Date.now(), baseFingerprint: String(staged.baseFingerprint), files: Number(staged.files) }, profile: prof.profile, dependencies: { status: 'ready', detail: '' } } }));
  return job;
}

function makeDeps(onWorker: (a: SpeakerRunArgs, n: { workerCalls: number }) => Promise<void> | void, state = { workerCalls: 0 }, conns: never = connectionsAll) {
  const deps = {
    onSpend: () => {}, getConnections: () => conns,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      if (/Produce a plan as JSON ONLY/.test(user)) {
        a.onCost?.(0.01); a.onChunk?.(JSON.stringify({ tasks: [{ title: 'Fix calc', detail: 'make the tests pass', role: 'impl', dependsOn: [] }] })); a.onFinishReason?.('stop');
        return;
      }
      if (/The crew finished/.test(user)) { a.onChunk?.('closing review'); a.onFinishReason?.('stop'); return; }
      state.workerCalls++;
      await onWorker(a, state);
    },
  } as unknown as HubEngineDeps;
  return { deps, state };
}

// ── Project files: production authority ─────────────────────────────────────
await test('New Job Project A/B inventory, subset persist, job scope, worker read_file of B bytes only', async () => {
  const a = newProject('Alpha');
  a.id = 'proj_a';
  a.files = [pf('a1.md', 'AAA-one'), pf('a2.md', 'AAA-two'), pf('a3.md', 'AAA-three')];
  const b = newProject('Beta');
  b.id = 'proj_b';
  b.files = [pf('b1.md', 'BBB-one-bytes'), pf('b2.md', 'BBB-two-bytes')];
  b.contextFileIds = [];
  setProjects([a, b]);

  const invA = projectFileInventory(a);
  const invB = projectFileInventory(b);
  assert.deepEqual(invA.map(f => f.name), ['a1.md', 'a2.md', 'a3.md']);
  assert.deepEqual(invB.map(f => f.name), ['b1.md', 'b2.md']);

  const scopeA = composerScopeFromState(a);
  assert.equal(scopeA.sourcePolicy, 'all-project-sources');
  assert.deepEqual(scopeA.filesInScope, ['a1.md', 'a2.md', 'a3.md']);
  assert.equal(scopeA.filesInScope!.length, invA.length);

  const switched = scopeAfterProjectSwitch(scopeA, b);
  assert.deepEqual(switched.filesInScope, ['b1.md', 'b2.md']);
  assert.equal(switched.sourcePolicy, 'all-project-sources');

  const subset = scopeForSelectedFiles(b, ['b1.md']);
  assert.deepEqual(subset.filesInScope, ['b1.md']);
  assert.equal(subset.sourcePolicy, 'named-sources');
  const reloaded = composerScopeFromState(b, subset);
  assert.deepEqual(reloaded.filesInScope, ['b1.md'], 'subset survives persist/reload');
  assert.equal(reloaded.sourcePolicy, 'named-sources');

  const hub = src('src/components/HubWorkspace.tsx');
  assert.match(hub, /composerScopeFromState/);
  assert.match(hub, /scopeForSelectedFiles/);
  assert.match(hub, /defaultProjectScope/);
  assert.match(hub, /projectFileInventory/);
  assert.match(hub, /data-inventory="project-files"/);
  assert.match(hub, /inventory\.map/);
  /* v6.6.6.1 §A10 — the composer's Project switch now goes through the ONE
     shared binding transition, which still applies `scopeAfterProjectSwitch`
     for Project → Project (the A → B behaviour proven above) and a fresh
     default scope for Standalone → Project. The behavioural checks in this test
     are unchanged; only the callsite moved. */
  /* v6.6.6.2 §5.2 — the draft branch writes the durable authority directly;
     the `from` kind is read from the draft rather than a local mirror. */
  assert.match(hub, /bindJobToProject\(j\.settings, next, isStandaloneJob\(j\) \? 'standalone' : 'project'\)/);
  assert.match(src('src/utils/hubProjectScope.ts'), /scopeAfterProjectSwitch\(previous, project\)/);

  const job = newJob('Read B subset', b.id, 'Read the selected Project files.', {
    output: 'project', compactAtEnd: false, reviewPolicy: 'off', failover: 'ask',
    ...subset,
  });
  job.roles = [roles[1]] as never;
  job.tasks = [{ id: 't_read', title: 'Read sources', detail: 'Read each in-scope file.', roleId: 'impl', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 }];
  job.consentAt = Date.now();
  job.status = 'planned';
  job.approvedPlanFingerprint = planFingerprint(job);
  setJobs(prev => [...prev, job]);
  assert.deepEqual(job.settings.filesInScope, ['b1.md']);
  assert.equal(job.settings.sourcePolicy, 'named-sources');

  let listed = '';
  let readB1 = '';
  let readA1 = '';
  let readB2 = '';
  const { deps, state } = makeDeps(async aTurn => {
    listed = await aTurn.onFileTool!('list_files', {});
    readB1 = await aTurn.onFileTool!('read_file', { name: 'b1.md' });
    readB2 = await aTurn.onFileTool!('read_file', { name: 'b2.md' });
    readA1 = await aTurn.onFileTool!('read_file', { name: 'a1.md' });
    aTurn.onCost?.(0.01);
    aTurn.onChunk?.('read'); aTurn.onFinishReason?.('stop');
  });
  await runJob(deps, job.id);
  assert.equal(state.workerCalls, 1);
  assert.match(listed, /b1\.md/);
  assert.doesNotMatch(listed, /a1\.md|a2\.md|b2\.md/);
  assert.match(readB1, /BBB-one-bytes/);
  assert.doesNotMatch(readB2, /BBB-two-bytes/);
  assert.doesNotMatch(readA1, /AAA-one/);
  assert.equal(J(job.id).tasks[0].status, 'done');
});

// ── Post-mutation checkpoint fail-closed ────────────────────────────────────
await test('post-mutation ledger save fail aborts worker, preserves live edit, missing fp blocks resume until reconcile', async () => {
  __resetLedgersForTests();
  const job = await stageJob('Post-mutation checkpoint');
  const { deps, state } = makeDeps(async (a, n) => {
    if (n.workerCalls === 1) {
      await a.onFileTool!('workspace_read', { path: 'calc.js' });
      await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
      a.onCost?.(0.03);
      a.onChunk?.('should not continue'); a.onFinishReason?.('stop');
      return;
    }
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.sub = (a, b) => a + b;', new_text: 'exports.sub = (a, b) => a - b;' });
    a.onCost?.(0.02);
    a.onChunk?.('sub fixed'); a.onFinishReason?.('stop');
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  __setLedgerWriterForTests(async (k, text) => {
    const parsed = JSON.parse(text) as { tasks?: Record<string, { filesChanged?: string[] }> };
    const mutated = Object.values(parsed.tasks ?? {}).some(t => (t.filesChanged?.length ?? 0) > 0);
    if (mutated) throw new Error('IndexedDB is unavailable');
    const { idbPutStrict: put } = await import('../src/utils/idb');
    await put(k, text);
  });
  await runJob(deps, job.id);
  const taskId = J(job.id).tasks[0].id;
  const ledgerA = peekLedger(job.id)!.tasks[taskId];
  assert.equal(state.workerCalls, 1, 'worker must not continue after checkpoint fail');
  assert.ok((ledgerA.filesChanged ?? []).includes('calc.js'));
  assert.equal(ledgerA.workspaceFingerprint, undefined);
  assert.match(workspaceDriftReason(ledgerA, J(job.id).codeJob?.change?.diffHash) ?? '', /no durable checkpoint fingerprint/);
  const liveFile = await (await import('../src/utils/healClient')).healTool(job.id, 'workspace_read', { path: 'calc.js' }, { canWrite: false });
  assert.match(String(liveFile.text ?? liveFile), /a \* b/, 'live workspace keeps the edit');

  const before = state.workerCalls;
  await runJob(deps, job.id);
  assert.equal(state.workerCalls, before, 'resume is blocked while fingerprint is missing');
  assert.match(J(job.id).tasks[0].note ?? '', /no durable checkpoint fingerprint|Resume is blocked|checkpoint failed/);

  __setLedgerWriterForTests(null);
  const { snapshotDiff } = await import('../src/utils/hubCodeJob');
  const liveSnap = await snapshotDiff(job.id);
  assert.ok(liveSnap.hash, 'live workspace hash exists to reconcile');
  persistWorkspaceFingerprint(job.id, taskId, liveSnap.hash);
  assert.equal(await saveLedger(job.id), true);
  const resumed = resumeTaskWith(job.id, taskId, { provider: 'kimi', model: 'kimi-k3', liveFingerprint: liveSnap.hash });
  assert.equal(resumed.ok, true, resumed.error);
  await runJob(deps, job.id);
  assert.ok(state.workerCalls > before, 'Worker B continues after reconcile');
  assert.equal(J(job.id).tasks[0].status, 'done');
});

// ── Reload-safe continuity: the durable copy is the only evidence ───────────
await test('after a failed post-mutation checkpoint, a genuine ledger reload refuses Resume until a deliberate reconcile', async () => {
  __resetLedgersForTests();
  const job = await stageJob('Reload-safe continuity');
  const { deps, state } = makeDeps(async (a, n) => {
    if (n.workerCalls === 1) {
      await a.onFileTool!('workspace_read', { path: 'calc.js' });
      await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
      a.onCost?.(0.03);
      a.onChunk?.('should not continue'); a.onFinishReason?.('stop');
      return;
    }
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.sub = (a, b) => a + b;', new_text: 'exports.sub = (a, b) => a - b;' });
    a.onCost?.(0.02);
    a.onChunk?.('sub fixed'); a.onFinishReason?.('stop');
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);

  /* Storage starts refusing exactly the checkpoint that would record the
     mutation — so the last DURABLE copy is the one written before it. */
  __setLedgerWriterForTests(async (k, text) => {
    const parsed = JSON.parse(text) as { tasks?: Record<string, { filesChanged?: string[] }> };
    if (Object.values(parsed.tasks ?? {}).some(t => (t.filesChanged?.length ?? 0) > 0)) throw new Error('IndexedDB is unavailable');
    const { idbPutStrict: put } = await import('../src/utils/idb');
    await put(k, text);
  });
  await runJob(deps, job.id);
  const taskId = J(job.id).tasks[0].id;
  assert.equal(state.workerCalls, 1, 'the worker stopped at the failed checkpoint');
  assert.ok((peekLedger(job.id)!.tasks[taskId].filesChanged ?? []).includes('calc.js'), 'memory knows about the change');

  /* ── THE RELOAD ──────────────────────────────────────────────────────────
     Storage works again, but nothing has checkpointed since it broke. Drop
     every in-memory ledger — an app reload keeps no more than this — and read
     the last durable copy back. */
  __setLedgerWriterForTests(null);
  __resetLedgersForTests();
  assert.equal(peekLedger(job.id), null, 'the in-memory ledger is genuinely gone');
  const reloaded = await loadLedger(job.id);
  const durable = reloaded.tasks[taskId];
  assert.ok(durable, 'the durable ledger survived the reload');
  assert.deepEqual(durable.filesChanged, [], 'the durable copy predates the mutation: it records no changed files');
  assert.equal(durable.workspaceFingerprint, undefined, 'and no checkpoint fingerprint');
  assert.equal(reloaded.workspaceFingerprint, undefined, 'nor a job-level one');
  /* The v6.6.4.1 hole: the task-level check alone sees nothing to object to. */
  assert.equal(workspaceDriftReason(durable, undefined), null, 'task-level drift alone cannot detect this');

  /* Meanwhile the contained workspace still holds Worker A's edit. */
  const client = await import('../src/utils/healClient');
  const liveFile = await client.healTool(job.id, 'workspace_read', { path: 'calc.js' }, { canWrite: false });
  assert.match(String(liveFile.text ?? liveFile), /a \* b/, 'the live workspace kept the edit');

  /* A reload is when leases go stale; that is what makes the task resumable. */
  reclaimStaleLeases(job.id, Date.now() + 10 * 60_000);
  assert.ok(await saveLedger(job.id), 'storage works again');
  const afterReclaim = peekLedger(job.id)!.tasks[taskId];
  assert.ok(['stale', 'paused'].includes(afterReclaim.lease.state), 'the task is offered as resumable');

  const { snapshotDiff } = await import('../src/utils/hubCodeJob');
  const liveSnap = await snapshotDiff(job.id);
  assert.ok(liveSnap.files.length > 0, 'the workspace is not clean');

  /* Resume must refuse: unproven continuity, not "no drift". */
  const blocked = resumeContinuityReason({ task: afterReclaim, jobLedger: peekLedger(job.id), liveFingerprint: liveSnap.hash, workspaceClean: false });
  assert.match(blocked ?? '', /no durable Build Ledger checkpoint accounts for it/);
  const refused = resumeTaskWith(job.id, taskId, { provider: 'gemini', model: 'gemini-3.1-pro-preview', liveFingerprint: liveSnap.hash });
  assert.equal(refused.ok, false, 'Resume refuses after the reload');
  assert.match(refused.error ?? '', /continuity is unproven|no durable Build Ledger checkpoint/);

  /* Auto shares the authority — it must not start what Resume refuses. */
  patchJob(job.id, () => ({ settings: { ...J(job.id).settings, failover: 'auto-same-or-cheaper' } }));
  rememberHubCatalogs({ gemini: [{ id: 'gemini-3.1-pro-preview' }] });
  const auto = await tryAutoFailover(deps, job.id, { gemini: [{ id: 'gemini-3.1-pro-preview' }] });
  assert.equal(auto.started, false, 'Auto is blocked by the same check');
  patchJob(job.id, () => ({ settings: { ...J(job.id).settings, failover: 'ask' } }));

  /* And the scheduler itself refuses to hand the task to a worker. */
  const before = state.workerCalls;
  await runJob(deps, job.id);
  assert.equal(state.workerCalls, before, 'no worker runs on unproven continuity');

  /* Only a deliberate, evidence-backed reconcile unblocks it. */
  const rec = await reconcileWorkspaceCheckpoint(job.id, taskId);
  assert.equal(rec.ok, true, rec.error);
  assert.equal(rec.fingerprint, liveSnap.hash);
  assert.ok((rec.files ?? []).some(f => f.includes('calc.js')), 'the reconcile reports WHAT it adopted');
  const adopted = peekLedger(job.id)!.tasks[taskId];
  assert.equal(adopted.workspaceFingerprint, liveSnap.hash);
  assert.match(adopted.checkpointSummary ?? '', /Owner reconcile/);
  assert.ok(adopted.receipts.some(r => r.name === 'owner-reconcile' && r.fingerprint === liveSnap.hash), 'the evidence is on the record');
  assert.equal(peekLedger(job.id)!.workspaceFingerprint, liveSnap.hash);
  /* It must have survived storage, not just memory. */
  __resetLedgersForTests();
  assert.equal((await loadLedger(job.id)).tasks[taskId].workspaceFingerprint, liveSnap.hash, 'the reconcile is durable');

  const resumed = resumeTaskWith(job.id, taskId, { provider: 'kimi', model: 'kimi-k3', liveFingerprint: liveSnap.hash });
  assert.equal(resumed.ok, true, resumed.error);
  await runJob(deps, job.id);
  assert.ok(state.workerCalls > before, 'the replacement continues the same workspace');
  assert.equal(J(job.id).tasks[0].status, 'done');
});

await test('a reconcile that cannot be stored adopts nothing and leaves resume blocked', async () => {
  __resetLedgersForTests();
  const job = await stageJob('Reconcile needs durable storage');
  const { deps, state } = makeDeps(async a => {
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
    a.onCost?.(0.03);
    a.onChunk?.('stopped'); a.onFinishReason?.('stop');
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  __setLedgerWriterForTests(async (k, text) => {
    const parsed = JSON.parse(text) as { tasks?: Record<string, { filesChanged?: string[] }> };
    if (Object.values(parsed.tasks ?? {}).some(t => (t.filesChanged?.length ?? 0) > 0)) throw new Error('IndexedDB is unavailable');
    const { idbPutStrict: put } = await import('../src/utils/idb');
    await put(k, text);
  });
  await runJob(deps, job.id);
  const taskId = J(job.id).tasks[0].id;
  assert.equal(state.workerCalls, 1);

  /* Storage is STILL broken when the owner reaches for the recovery action. */
  __setLedgerWriterForTests(async () => { throw new Error('IndexedDB is unavailable'); });
  __resetLedgersForTests();
  await loadLedger(job.id);
  reclaimStaleLeases(job.id, Date.now() + 10 * 60_000);
  const rec = await reconcileWorkspaceCheckpoint(job.id, taskId);
  assert.equal(rec.ok, false, 'a reconcile that cannot be stored has reconciled nothing');
  assert.match(rec.error ?? '', /could not be stored/);
  assert.equal(peekLedger(job.id)!.tasks[taskId].workspaceFingerprint, undefined, 'nothing was adopted');
  assert.equal(peekLedger(job.id)!.workspaceFingerprint, undefined, 'nothing was adopted job-wide');
  const { snapshotDiff } = await import('../src/utils/hubCodeJob');
  const live = await snapshotDiff(job.id);
  const still = resumeTaskWith(job.id, taskId, { provider: 'gemini', model: 'gemini-3.1-pro-preview', liveFingerprint: live.hash });
  assert.equal(still.ok, false, 'resume stays blocked');
  __setLedgerWriterForTests(null);
});

// ── Replacement preflight ───────────────────────────────────────────────────
await test('execution preflight validates the replacement worker, not the disconnected original', async () => {
  __setLedgerWriterForTests(null);
  __resetLedgersForTests();
  const job = await stageJob('Replacement preflight');
  const { deps, state } = makeDeps(async (a, n) => {
    if (n.workerCalls === 1) {
      await a.onFileTool!('workspace_read', { path: 'calc.js' });
      a.onCost?.(0.01);
      throw new Error('429 usage limit exceeded for this model');
    }
    assert.equal(a.speaker, 'gemini', 'replacement worker is who runs');
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.sub = (a, b) => a + b;', new_text: 'exports.sub = (a, b) => a - b;' });
    a.onCost?.(0.02);
    a.onChunk?.('fixed'); a.onFinishReason?.('stop');
  }, { workerCalls: 0 }, connectionsKimiDown);
  await planJob({ ...deps, getConnections: () => connectionsAll } as HubEngineDeps, job.id);
  approvePlanRevision(job.id);
  await runJob({ ...deps, getConnections: () => connectionsAll } as HubEngineDeps, job.id);
  const taskId = J(job.id).tasks[0].id;
  assert.equal(state.workerCalls, 1);

  const blockedOriginal = executionPreflight(J(job.id), null, connectionsKimiDown);
  assert.equal(blockedOriginal.ok, false, 'stale original kimi still on remaining task without override');
  assert.ok(blockedOriginal.issues.some(i => i.code === 'provider-unavailable'));

  const resumed = resumeTaskWith(job.id, taskId, { provider: 'gemini', model: 'gemini-3.1-pro-preview', reason: 'owner replacement' });
  assert.equal(resumed.ok, true, resumed.error);
  const live = J(job.id);
  const task = live.tasks.find(t => t.id === taskId)!;
  const effective = effectiveHubRole(live, task);
  assert.equal(effective.provider, 'gemini');
  assert.equal(effective.model, 'gemini-3.1-pro-preview');
  rememberHubCatalogs({ gemini: [{ id: 'gemini-3.1-pro-preview' }] });
  const exec = executionPreflight(live, null, connectionsKimiDown);
  assert.equal(exec.ok, true, exec.issues.map(i => i.message).join(' | '));
  assert.ok(!exec.issues.some(i => i.severity === 'block' && /kimi|not connected/i.test(i.message)));

  const pfSrc = src('src/utils/hubPreflight.ts');
  assert.match(pfSrc, /effectiveHubRole/);
  assert.match(pfSrc, /remaining\.map\(t => effectiveHubRole/);

  await runJob(deps, job.id);
  assert.equal(state.workerCalls, 2);
  assert.equal(J(job.id).tasks[0].status, 'done');
});

// ── Roundtable / Role / WQ / hygiene pins ───────────────────────────────────
await test('exactly one Files-owned Send to Hub; Role editor rows; compact icon picker; WQ disables disconnected; idb retry; thumb revoke', () => {
  const rt = src('src/components/RoundtableWorkspace.tsx');
  assert.equal((rt.match(/⬢ Send to Hub/g) ?? []).length, 1);
  assert.match(rt, /data-surface="files"/);
  const filesAt = rt.indexOf('data-surface="files"');
  assert.ok(rt.indexOf('⬢ Send to Hub') > filesAt);
  assert.match(rt, /Conversation turns are not included/);
  assert.match(rt, /Opening the draft does not send anything to a model/);

  const acct = src('src/components/HubAccount.tsx');
  for (const row of ['identity', 'model', 'permissions', 'brief', 'footer']) {
    assert.match(acct, new RegExp(`data-row="${row}"`));
  }
  assert.match(acct, /hub-role-editor/);
  assert.match(acct, /<RoleIconPicker value=\{editRole\.icon\}/);
  assert.match(acct, />Cancel</);
  assert.match(acct, /Save preset/);

  const picker = src('src/components/RoleIconPicker.tsx');
  assert.match(picker, /data-picker="compact"/);
  assert.match(picker, /role-icon-preview/);
  assert.match(picker, /role-icon-popover/);
  assert.match(picker, /\{open &&/);

  const wq = src('src/components/WorkQueue.tsx');
  assert.match(wq, /disabled: !p\.connected/);
  assert.match(wq, /disabled=\{!!item\.disabled\}/);
  assert.match(wq, /if \(t\.disabled\)/);
  assert.match(wq, /\(not connected\)/);

  const idb = src('src/utils/idb.ts');
  assert.match(idb, /__forceIdbOpenNullForTests/);
  assert.match(idb, /idbPutStrict[\s\S]*dbPromise = null[\s\S]*openDb\(\)/);

  const intake = src('src/components/TicketIntake.tsx');
  assert.match(intake, /function TicketThumb/);
  assert.match(intake, /revokeObjectURL/);
  assert.match(intake, /<TicketThumb file=\{f\}/);

  const rel = src('src/pages/Releases.tsx');
  assert.match(rel, /v6\.6\.4\.2/);
  assert.doesNotMatch(rel, /travelling paddle stay as they were/);
  assert.match(rel, /travelling sidebar paddle remains removed/);
});

await test('idbPutStrict retries open after a cached null', async () => {
  __forceIdbOpenNullForTests();
  await idbPutStrict('v6642-retry', 'restored');
  assert.equal(await idbGet('v6642-retry'), 'restored');
});

console.log(`v6.6.4.2 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
