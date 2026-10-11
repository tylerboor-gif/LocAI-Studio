// v6.6.4 — BUILD CREW + CARRY-FORWARD CONTRACTS ($0: no provider, no network).
// The heart of this file is the golden Worker A → Worker B continuation: a real
// contained workspace, a real interruption, and a replacement worker that
// finishes from durable LocAI state alone.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AdmZip from 'adm-zip';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision,
  registerInteractiveWebArtifact, updateArtifactState, sealLegacyArtifactSnapshots, resumeTaskWith, autoResumeDecision,
  type HubJob, type HubEngineDeps,
} from '../src/utils/hub';
import {
  loadLedger, peekLedger, reclaimStaleLeases, resumableTasks, __resetLedgersForTests, __setLedgerWriterForTests,
  isResumableInterruption, latestAttempt,
} from '../src/utils/buildLedger';
import { buildResumePacket, eligibleReplacements, autoReplacement, workspaceDriftReason } from '../src/utils/buildCrew';
import { refuseCommand, tokenizeCommand } from '../scripts/heal/profile.mjs';
import { __setSnapshotWriterForTests, loadArtifactSnapshot, pendingSnapshotCount, retryPendingSnapshots, pinArtifactSnapshot } from '../src/utils/artifactSnapshots';
import { contentHashOf, projectInteractiveArtifacts } from '../src/utils/interactiveArtifact';
import { resolveExpandedProvider, providerSurfacesFor } from '../src/utils/providerSurfaces';
import { sanitizeRoleIcon } from '../src/components/RoleIconPicker';
import { setHealTransport } from '../src/utils/healClient';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import * as S from '../scripts/heal/session.mjs';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.4 contracts'); };
let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1600) : e}`); }
};
await ensureJobsLoaded(); await ensureProjectsLoaded();
const src = (p: string) => readFileSync(p, 'utf8');

// ── §4 offline containment ──────────────────────────────────────────────────
await test('§4: offline classification refuses every known bypass and still allows the local toolchain', () => {
  const refused: Array<[string, RegExp]> = [
    ['"/usr/bin/python3" -c "print(1)"', /not part of the approved local toolchain/],
    ["'/bin/unknown-tool' --go", /not part of the approved local toolchain/],
    ['echo $(whoami)', /command substitution/],
    ['echo `id`', /command substitution/],
    ['sh -c "node x.js"', /runs a shell/],
    ['bash -c ls', /runs a shell/],
    ['$TOOL --run', /executable comes from a variable/],
    ['TOOL=python3 $TOOL -c 1', /executable comes from a variable/],
    ['node a.js && perl b.pl', /"perl" is not part of the approved local toolchain/],
    ['cat <(curl http://x)', /command substitution/],
  ];
  for (const [cmd, re] of refused) assert.match(refuseCommand(cmd) ?? '', re, cmd);
  for (const ok of ['node scripts/build.js', 'tsc -b && vite build', 'vitest run --reporter dot', './node_modules/.bin/eslint .', 'cross-env CI=1 node test.js']) {
    assert.equal(refuseCommand(ok), null, ok);
  }
  assert.deepEqual(tokenizeCommand('node -e "a; b" && tsc -b').map(seg => seg.map(a => a.text)), [['node', '-e', 'a; b'], ['tsc', '-b']]);
  // The runtime guard mirrors the same rules and fails closed on shell text.
  const guard = src('scripts/heal/guard.cjs');
  assert.match(guard, /LOCAI_APPROVED_CMDS/);
  assert.match(guard, /wrapExec\('exec', true\)/);
  assert.match(guard, /approvedShellPayload/);
});

// ── §5 snapshot durability ──────────────────────────────────────────────────
await test('§5: a failed snapshot write cannot produce a sealed artifact; retry then succeeds', async () => {
  const project = newProject('Durability');
  project.files = [{ id: 'f1', name: 'index.html', text: '<p>r1</p>', bytes: 9, addedAt: 1 } as never];
  setProjects([...getProjects(), project]);
  const job = newJob('Durability job', project.id, 'g');
  job.startedAt = Date.now(); job.status = 'done';
  job.tasks = [{ id: 'prod', title: 'Build', detail: '', roleId: 'r', status: 'done', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0, artifactExpectation: 'interactive-web' }];
  setJobs(prev => [...prev, job]);
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'prod', roleId: 'r', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Durable', files: ['index.html'], entry: 'index.html' })!;
  updateArtifactState(project.id, art.id, { acceptance: 'accepted', manifest: { contentHash: contentHashOf([{ name: 'index.html', text: '<p>r1</p>' }]) } });
  __setSnapshotWriterForTests(async () => { throw new Error('IndexedDB is full'); });
  const failedRun = await sealLegacyArtifactSnapshots(project.id);
  assert.deepEqual(failedRun.map(r => r.result), ['storage-failed']);
  const rec = () => projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(r => r.id === art.id)!;
  assert.notEqual(rec().sealStatus, 'sealed', 'no sealed claim on a failed write');
  assert.equal(rec().sealStatus, 'pending');
  assert.equal(await loadArtifactSnapshot(art.id, 1), null, 'reload finds no bytes it does not have');
  assert.equal(pendingSnapshotCount(), 1);
  __setSnapshotWriterForTests(null);
  assert.equal(await retryPendingSnapshots(), true);
  assert.equal((await loadArtifactSnapshot(art.id, 1))?.[0].text, '<p>r1</p>');
  const sealed = await sealLegacyArtifactSnapshots(project.id);
  assert.deepEqual(sealed.map(r => r.result), ['already-pinned']);
  // A new revision uses the same durable-success contract.
  assert.equal(await pinArtifactSnapshot('art_new', 1, [{ name: 'a.txt', text: 'x' }]), true);
});

// ── §6 sidebar inventory ────────────────────────────────────────────────────
await test('§6: destination switching restores the right child spaces; Interact keeps Chat', () => {
  const connected = { xai: true, openai: true, gemini: true, anthropic: true } as never;
  const seq = ['interact', 'generate', 'accounts', 'interact', 'gallery', 'interact'] as const;
  let expanded: string | null = null;
  let lastDestination: string | null = null;
  for (const destination of seq) {
    const surfaces = providerSurfacesFor(destination, connected);
    const page = destination === 'interact' ? 'chat' : destination === 'generate' ? 'text-to-image' : 'connections';
    expanded = resolveExpandedProvider(surfaces, page, expanded as never, { destinationChanged: lastDestination !== destination });
    lastDestination = destination;
    if (destination === 'interact') {
      const xai = surfaces.find(s => s.id === 'xai')!;
      assert.ok(xai.items.some(i => i.page === 'chat'), 'Interact exposes Chat');
      assert.equal(expanded, 'xai', 'the provider owning the active page is open');
    }
    assert.ok(!expanded || surfaces.some(s => s.id === expanded), `no stale provider survives into ${destination}`);
  }
  // A collapsed choice from another destination never hides the active page.
  const interact = providerSurfacesFor('interact', connected);
  assert.equal(resolveExpandedProvider(interact, 'gpt-chat', 'gemini' as never, { destinationChanged: true }), 'openai');
});

// ── Build Crew: ledger, leases, policy ──────────────────────────────────────
await test('§7/§8/§18: ledger persists and reloads; leases go stale; interruptions are not code failures', async () => {
  __resetLedgersForTests();
  const jobId = 'job_ledger';
  await loadLedger(jobId);
  const { ensureTaskLedger, acquireLease, checkpointTask, saveLedger } = await import('../src/utils/buildLedger');
  ensureTaskLedger(jobId, { id: 't1', title: 'Fix add', roleId: 'impl' });
  const a = acquireLease(jobId, 't1', { roleId: 'impl', provider: 'kimi', model: 'kimi-k3' })!;
  assert.ok(a);
  assert.equal(acquireLease(jobId, 't1', { roleId: 'impl', provider: 'gpt', model: 'g' }), null, 'one active writer lease per task');
  checkpointTask(jobId, 't1', { receipt: { at: Date.now(), kind: 'tool', name: 'workspace_read', ok: true }, addFilesRead: ['calc.js'], spendDelta: 0.02 });
  assert.equal(await saveLedger(jobId), true);
  __resetLedgersForTests();
  const reloaded = await loadLedger(jobId);
  assert.equal(reloaded.tasks.t1.filesRead[0], 'calc.js');
  assert.equal(reloaded.tasks.t1.spendUsd, 0.02);
  assert.equal(reloaded.tasks.t1.lease.state, 'leased');
  const reclaimed = reclaimStaleLeases(jobId, Date.now() + 10 * 60_000);
  assert.deepEqual(reclaimed, ['t1']);
  assert.equal(peekLedger(jobId)!.tasks.t1.lease.state, 'stale');
  assert.equal(latestAttempt(peekLedger(jobId)!.tasks.t1)!.interruption, 'stale-lease');
  assert.deepEqual(resumableTasks(jobId).map(t => t.taskId), ['t1']);
  // §8 — worker failure vs code failure.
  for (const c of ['usage-limit', 'provider-unavailable', 'transport', 'context-ceiling', 'timeout']) assert.equal(isResumableInterruption(c), true, c);
  for (const c of ['verification', 'invalid-config', 'runtime', 'spend-ceiling', 'cancelled']) assert.equal(isResumableInterruption(c), false, c);
  // A failed ledger write is reported, never silently "saved".
  __setLedgerWriterForTests(async () => { throw new Error('disk'); });
  assert.equal(await saveLedger(jobId), false);
  __setLedgerWriterForTests(null);
});

await test('§14/§20: Ask me never auto-calls; auto refuses unknown or dearer cost; ceiling is honoured', () => {
  const candidates = [
    { provider: 'kimi', model: 'kimi-k3', costKnown: true, costPer1kOut: 0.001, connected: true },
    { provider: 'gpt', model: 'gpt-5.6', costKnown: true, costPer1kOut: 0.02, connected: true },
    { provider: 'zzz', model: 'mystery', costKnown: false, costPer1kOut: 0, connected: true },
  ];
  const interrupted = { provider: 'gpt', model: 'gpt-5.6' };
  assert.equal(autoReplacement({ policy: 'ask', interrupted, candidates, remainingUsd: 5, resumable: true }).candidate, undefined);
  assert.match(autoReplacement({ policy: 'ask', interrupted, candidates, remainingUsd: 5, resumable: true }).reason, /Ask me/);
  assert.equal(autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates, remainingUsd: 0, resumable: true, interruptedCostPer1kOut: 0.02, interruptedCostKnown: true }).candidate, undefined, 'no ceiling headroom');
  assert.equal(autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates, remainingUsd: 5, resumable: false, interruptedCostPer1kOut: 0.02, interruptedCostKnown: true }).candidate, undefined, 'not a resumable interruption');
  const auto = autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates, remainingUsd: 5, resumable: true, interruptedCostPer1kOut: 0.02, interruptedCostKnown: true });
  assert.ok(auto.candidate && auto.candidate.costPer1kOut <= 0.02 && auto.candidate.costKnown, 'same class or cheaper, known cost');
  const unknownInterrupted = autoReplacement({ policy: 'auto-same-or-cheaper', interrupted: { provider: 'zzz', model: 'mystery' }, candidates, remainingUsd: 5, resumable: true, interruptedCostKnown: false });
  assert.equal(unknownInterrupted.candidate, undefined);
  assert.match(unknownInterrupted.reason, /cost class is unknown/);
});

// ── §21 GOLDEN: Worker A interrupted → Worker B finishes ────────────────────
const tmp = mkdtempSync(join(tmpdir(), 'locai-v664-'));
const repo = join(tmp, 'calc');
const write = (root: string, files: Record<string, string>) => { for (const [p, t] of Object.entries(files)) { mkdirSync(join(root, p, '..'), { recursive: true }); writeFileSync(join(root, p), t); } };
write(repo, {
  'package.json': JSON.stringify({ name: 'tiny-calc', scripts: { test: 'node test.js', build: 'node build.js' } }),
  'calc.js': 'exports.mul = (a, b) => a + b;\nexports.sub = (a, b) => a + b;\n',
  'test.js': "const a=require('node:assert');const c=require('./calc.js');a.equal(c.mul(3,4),12,'mul broken');a.equal(c.sub(5,2),3,'sub broken');console.log('ok');\n",
  'build.js': "require('node:fs').mkdirSync('dist',{recursive:true});require('node:fs').copyFileSync('calc.js','dist/calc.js');\n",
});
const originalBytes = readFileSync(join(repo, 'calc.js'), 'utf8');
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
const connections = ['anthropic', 'kimi', 'gemini'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const roles = [
  { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' },
  { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' },
];
const J = (id: string) => getJobs().find(x => x.id === id)!;

await test('§21 GOLDEN: Worker A is interrupted mid-task; Worker B resumes from durable state and finishes; one candidate, source untouched', async () => {
  const job = newJob('Tiny calculator repair', '', 'Fix calc.js so the tests pass.', { output: 'job', maxRepairs: 2, jobCeilingUsd: 5, compactAtEnd: false, reviewPolicy: 'off', failover: 'ask' });
  job.roles = roles as never;
  job.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'calc' } };
  setJobs(prev => [...prev, job]);
  const client = await import('../src/utils/healClient');
  const staged = await client.healStageRoot(job.id, 'calc');
  assert.equal(staged.ok, true, String(staged.error));
  const prof = await client.healApproveProfile(job.id, ['test', 'build'], []);
  assert.equal(prof.ok, true);
  patchJob(job.id, j => ({ codeJob: { ...j.codeJob!, staged: { at: Date.now(), baseFingerprint: String(staged.baseFingerprint), files: Number(staged.files) }, profile: prof.profile, dependencies: { status: 'ready', detail: '' } } }));

  let workerCalls = 0;
  let resumePacket = '';
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      if (/Produce a plan as JSON ONLY/.test(user)) {
        a.onCost?.(0.01); a.onChunk?.(JSON.stringify({ tasks: [{ title: 'Fix calc', detail: 'make the tests pass', role: 'impl', dependsOn: [] }] })); a.onFinishReason?.('stop');
        return;
      }
      if (/The crew finished/.test(user)) { a.onChunk?.('closing review'); a.onFinishReason?.('stop'); return; }
      workerCalls++;
      if (workerCalls === 1) {
        // WORKER A: reads, makes a REAL partial fix, then hits a usage limit.
        await a.onFileTool!('workspace_read', { path: 'calc.js' });
        await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
        a.onCost?.(0.03);
        throw new Error('429 usage limit exceeded for this model');
      }
      // WORKER B: only durable resume context, then finishes the remaining half.
      resumePacket = user;
      await a.onFileTool!('workspace_read', { path: 'calc.js' });
      await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.sub = (a, b) => a + b;', new_text: 'exports.sub = (a, b) => a - b;' });
      a.onCost?.(0.02);
      a.onChunk?.('sub fixed'); a.onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;

  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);

  // Worker A's interruption pauses the LEASE; the task and its work stand.
  const taskId = J(job.id).tasks[0].id;
  const ledgerA = peekLedger(job.id)!.tasks[taskId];
  assert.equal(ledgerA.lease.state, 'paused');
  assert.equal(ledgerA.state, 'interrupted');
  assert.equal(latestAttempt(ledgerA)!.interruption, 'usage-limit');
  assert.deepEqual(ledgerA.filesChanged, ['calc.js']);
  assert.ok(ledgerA.receipts.some(r => r.name === 'workspace_edit' && r.ok), 'the real edit is on the record');
  assert.ok(ledgerA.spendUsd >= 0.03, `attempt A spend recorded (${ledgerA.spendUsd})`);
  assert.deepEqual(resumableTasks(job.id).map(t => t.taskId), [taskId]);
  const partial = await client.healDiff(job.id);
  assert.match(partial.changes![0].diff, /\+exports\.mul = \(a, b\) => a \* b;/, 'A\'s work survives in the workspace');

  // The resume packet is built from durable state, not from A's transcript.
  const packet = buildResumePacket(J(job.id), J(job.id).tasks[0], peekLedger(job.id)!.tasks[taskId], { repoLabel: 'tiny-calc' });
  assert.match(packet, /ALREADY DONE/);
  assert.match(packet, /workspace_edit/);
  assert.match(packet, /NEXT ACTION:/);
  assert.match(packet, /usage-limit/);
  assert.doesNotMatch(packet, /Produce a plan as JSON ONLY/, 'no planning chatter');
  assert.doesNotMatch(packet, /closing review/, 'no unrelated job log');

  // §16 — drift blocks an unsafe resume.
  const drifted = { ...peekLedger(job.id)!.tasks[taskId], workspaceFingerprint: 'stale-fingerprint' };
  assert.match(workspaceDriftReason(drifted, 'live-fingerprint') ?? '', /changed since this checkpoint/);

  // Replacement worker takes the SAME logical task.
  const r = resumeTaskWith(job.id, taskId, { provider: 'gemini', model: 'gemini-3.1-pro-preview', reason: 'owner choice' });
  assert.equal(r.ok, true, r.error);
  assert.equal(J(job.id).tasks.length, 1, 'no duplicate task is created');
  await runJob(deps, job.id);

  assert.match(resumePacket, /RESUMING AN INTERRUPTED TASK/);
  assert.match(resumePacket, /FILES CHANGED: calc\.js/);
  const ledgerB = peekLedger(job.id)!.tasks[taskId];
  assert.equal(ledgerB.attempts.length, 2, 'two attempts, one logical task');
  assert.deepEqual(ledgerB.attempts.map(x => x.outcome), ['interrupted', 'completed']);
  assert.deepEqual(ledgerB.attempts.map(x => x.model), ['kimi-k3', 'gemini-3.1-pro-preview']);
  assert.ok(ledgerB.attempts[1].resumedFromAttemptId === ledgerB.attempts[0].id, 'lineage links the attempts');
  assert.ok(ledgerB.spendUsd >= 0.05, `spend is additive across attempts (${ledgerB.spendUsd})`);
  assert.equal(ledgerB.lease.state, 'completed');
  assert.equal(J(job.id).tasks[0].status, 'done', 'the logical task settles exactly once');
  assert.equal(workerCalls, 2, 'no repeated worker turns');

  const rec = J(job.id).codeJob!.change!;
  assert.equal(rec.verification, 'pass', 'the required profile passes after the handoff');
  assert.deepEqual(rec.checks.filter(c => c.pass === 'full').map(c => `${c.script}:${c.ok}`), ['test:true', 'build:true']);
  const finalDiff = await client.healDiff(job.id);
  assert.equal(finalDiff.totals!.files, 1);
  assert.match(finalDiff.changes![0].diff, /\+exports\.mul = \(a, b\) => a \* b;/);
  assert.match(finalDiff.changes![0].diff, /\+exports\.sub = \(a, b\) => a - b;/);
  assert.ok(rec.candidate?.name, 'one candidate ZIP');
  const zipEntries = new AdmZip(join(WS, job.id, 'artifacts', rec.candidate!.name)).getEntries().map(e => e.entryName);
  assert.ok(zipEntries.some(e => e.endsWith('/calc.js')));
  assert.equal(readFileSync(join(repo, 'calc.js'), 'utf8'), originalBytes, 'the original repository is byte-identical');
  assert.equal(J(job.id).totalUsd >= 0.05, true, 'job spend keeps both attempts');
});

await test('§13/§15: replacement candidates come from existing eligibility; a busy job refuses replacement', () => {
  const job = getJobs().find(j => j.name === 'Tiny calculator repair')!;
  const role = job.roles.find(r => r.id === 'impl')!;
  const candidates = eligibleReplacements({
    job, role, current: { provider: 'kimi', model: 'kimi-k3' },
    connections: [{ id: 'kimi', connected: true }, { id: 'gemini', connected: false }],
    catalogs: { kimi: [{ id: 'kimi-k3' }, { id: 'kimi-k2' }], gemini: [{ id: 'gemini-3.1-pro-preview' }] },
    remainingUsd: 5,
  });
  assert.ok(!candidates.some(c => c.model === 'kimi-k3'), 'the interrupted model is not offered again');
  assert.equal(candidates.find(c => c.model === 'gemini-3.1-pro-preview')?.blocked, 'provider not connected');
  assert.equal(candidates.find(c => c.model === 'kimi-k2')?.blocked, undefined);
  const missing = resumeTaskWith(job.id, 'no-such-task', { provider: 'kimi', model: 'kimi-k2' });
  assert.equal(missing.ok, false);
  const done = resumeTaskWith(job.id, job.tasks[0].id, { provider: 'kimi', model: 'kimi-k2' });
  assert.equal(done.ok, false);
  assert.match(done.error ?? '', /already complete/);
  const decision = autoResumeDecision(job.id, job.tasks[0].id, { connections: [{ id: 'kimi', connected: true }], catalogs: { kimi: [{ id: 'kimi-k2' }] } });
  assert.equal(decision.candidate, undefined, 'default Ask me never chooses for you');
});

await test('§23–§28: ticket drawer, New Job hierarchy, Lead Review, inline role editor, icon picker, no paddle', () => {
  const css = src('src/styles/29-v662.css');
  const qa = src('src/styles/20-v643.css') + src('src/styles/21-v6432.css');
  // §23 — compact drawer, portalled; Quick Ask geometry untouched.
  assert.match(src('src/components/TicketIntake.tsx'), /<HubSheet title="New ticket" anchor="topbar"/);
  assert.match(src('src/components/HubMissionControlUI.tsx'), /anchor === 'topbar' \? 'drawer' : ''/);
  assert.match(src('src/components/HubMissionControlUI.tsx'), /<Overlay>\s*<div className=\{`hub-sheet-backdrop/);
  assert.match(css, /\.hub-sheet\.drawer \{[^}]*position: fixed;[^}]*top: 58px/s);
  assert.match(css, /\.hub-sheet\.drawer \{[^}]*width: min\(420px/s);
  assert.match(css, /\.hub-sheet-backdrop\.anchored \{[^}]*background: transparent/s);
  assert.match(qa, /\.topbar-search-region\s*\{[^}]*transform:\s*translate\(-50%,\s*-50%\)/s);
  assert.match(css, /\.topbar-ticket-anchor \{ position: absolute; right: calc\(100% \+ 10px\)/);
  // §24 — Identity/Goal → Crew + Sources → Run setup (with Build Crew policy).
  const hub = src('src/components/HubWorkspace.tsx');
  for (const pin of ['hub-composer-identity', 'hub-composer-main', '>Crew<', '>Run setup<', 'Sources &amp; context', 'hub-sources-card']) assert.ok(hub.includes(pin), pin);
  /* v6.6.6.1 §13 — the failover select became a real Build Crew preference on
     the resilience card; the policy is derived by `effectiveFailover`. */
  assert.match(hub, /data-build-crew-child=\{key\}/);
  assert.match(src('src/utils/hub.ts'), /export function effectiveFailover/);
  assert.match(hub, /project file\{project\.files\.length === 1 \? '' : 's'\} in scope/, 'files are summarised, not listed naked');
  // §25 — Lead Review promoted into the siderail with a drawer.
  assert.match(hub, /function OutcomeCard/);
  assert.match(hub, /Open review/);
  assert.match(hub, /<OutcomeCard job=\{job\} \/>/);
  // §26/§27 — inline editing card in the grid; icon picker round-trips.
  const acct = src('src/components/HubAccount.tsx');
  assert.match(acct, /hub-preset-card editing/);
  assert.match(acct, /<RoleIconPicker value=\{editRole\.icon\}/);
  assert.match(css, /\.hub-preset-card\.editing \{[^}]*grid-column: span 2/s);
  assert.equal(sanitizeRoleIcon('<script>x</script>'), 'sc'.slice(0, 0) || 'sc'.slice(0, 2), 'markup is stripped to plain text');
  assert.equal(sanitizeRoleIcon('◆'), '◆');
  assert.equal(sanitizeRoleIcon(''), '');
  assert.ok(!sanitizeRoleIcon('<b>').includes('<'));
  assert.match(acct, /icon: sanitizeRoleIcon\(editRole\.icon\) \|\| '●'/, 'saved icons are sanitised and round-trip');
  // §28 — no paddle anywhere.
  assert.doesNotMatch(src('src/components/StudioSidebar.tsx'), /markerRef|nav-marker|getBoundingClientRect/);
  assert.doesNotMatch(src('src/styles/12-nav.css'), /\.nav-marker\s*\{/);
});

console.log(`v6.6.4 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
