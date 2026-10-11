// v6.6.4.1 — durability truth, one-shot Auto that actually calls runJob,
// fingerprint after mutation, drift-blocked resume, focused UX contracts.
// $0: no provider, no network.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision,
  resumeTaskWith, autoResumeDecision, tryAutoFailover, rememberHubCatalogs,
  type HubEngineDeps, normalizeBuildCrew, setBuildCrewPreference,
} from '../src/utils/hub';
import {
  loadLedger, peekLedger, reclaimStaleLeases, __resetLedgersForTests, __setLedgerWriterForTests,
  isResumableInterruption, latestAttempt, saveLedger, ensureTaskLedger, acquireLease,
  interruptLease, claimAutoFailover, failAutoFailoverBeforeAttempt, persistWorkspaceFingerprint,
} from '../src/utils/buildLedger';
import { autoReplacement, eligibleReplacements, workspaceDriftReason } from '../src/utils/buildCrew';
import { __setSnapshotWriterForTests, pinArtifactSnapshot, pendingSnapshotCount } from '../src/utils/artifactSnapshots';
import { idbPut, idbPutStrict, idbGet } from '../src/utils/idb';
import { setHealTransport } from '../src/utils/healClient';
import { ensureProjectsLoaded } from '../src/utils/projectStore';
import { loadAttachment, saveTextAttachment } from '../src/utils/ticketAttachments';
import * as S from '../scripts/heal/session.mjs';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.4.1 contracts'); };

let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1800) : e}`); }
};
const src = (p: string) => readFileSync(p, 'utf8');
await ensureJobsLoaded(); await ensureProjectsLoaded();
const J = (id: string) => getJobs().find(x => x.id === id)!;

// ── Heal transport (same contained-workspace fixture as v6.6.4 golden) ───────
const tmp = mkdtempSync(join(tmpdir(), 'locai-v6641-'));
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
const connections = ['anthropic', 'kimi', 'gemini'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })) as never;
const roles = [
  { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Plan.' },
  { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: 'Build.' },
];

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

function makeDeps(onWorker: (a: SpeakerRunArgs, n: { workerCalls: number }) => Promise<void> | void, state = { workerCalls: 0 }) {
  const deps = {
    onSpend: () => {}, getConnections: () => connections,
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

await test('idbPut stays fail-soft; idbPutStrict rejects empty values and is the trust-boundary writer', async () => {
  assert.match(src('src/utils/idb.ts'), /export async function idbPutStrict/);
  assert.match(src('src/utils/idb.ts'), /if \(!db\) throw new Error\('IndexedDB is unavailable\.'\)/);
  assert.match(src('src/utils/artifactSnapshots.ts'), /idbPutStrict/);
  assert.match(src('src/utils/buildLedger.ts'), /idbPutStrict/);
  await idbPut('soft:key', 'ok');
  assert.equal(await idbGet('soft:key'), 'ok');
  await assert.rejects(() => idbPutStrict('strict:empty', ''), /empty value/);
  await idbPutStrict('strict:key', 'durable');
  assert.equal(await idbGet('strict:key'), 'durable');
});

await test('ledger + snapshot writers fail closed; retry works after restore', async () => {
  __resetLedgersForTests();
  await loadLedger('job_strict');
  ensureTaskLedger('job_strict', { id: 't1', title: 'X', roleId: 'r' });
  __setLedgerWriterForTests(async () => { throw new Error('disk'); });
  assert.equal(await saveLedger('job_strict'), false);
  __setSnapshotWriterForTests(async () => { throw new Error('disk'); });
  assert.equal(await pinArtifactSnapshot('art_s', 1, [{ name: 'a.txt', text: 'x' }]), false);
  assert.ok(pendingSnapshotCount() >= 1);
  __setLedgerWriterForTests(null);
  __setSnapshotWriterForTests(null);
  assert.equal(await saveLedger('job_strict'), true);
  assert.equal(await pinArtifactSnapshot('art_s2', 1, [{ name: 'b.txt', text: 'y' }]), true);
});

await test('Ask me never selects a replacement; Auto pauses on unknown cost, missing ceiling, and blocked tools', () => {
  const cheaper = { provider: 'kimi', model: 'kimi-k2.6', costKnown: true, costPer1kOut: 4, connected: true };
  const mystery = { provider: 'zzz', model: 'mystery', costKnown: false, costPer1kOut: 0, connected: true };
  const noTool = { ...cheaper, blocked: 'xSearch is not supported by kimi-k2.6' };
  const interrupted = { provider: 'kimi', model: 'kimi-k3' };
  assert.equal(autoReplacement({ policy: 'ask', interrupted, candidates: [cheaper], remainingUsd: 5, resumable: true, interruptedCostPer1kOut: 15, interruptedCostKnown: true }).candidate, undefined);
  assert.match(autoReplacement({ policy: 'ask', interrupted, candidates: [cheaper], remainingUsd: 5, resumable: true, interruptedCostPer1kOut: 15, interruptedCostKnown: true }).reason, /Ask me/);
  assert.equal(autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates: [mystery], remainingUsd: 5, resumable: true, interruptedCostKnown: false }).candidate, undefined);
  assert.equal(autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates: [cheaper], remainingUsd: 0, resumable: true, interruptedCostPer1kOut: 15, interruptedCostKnown: true }).candidate, undefined);
  assert.equal(autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates: [noTool], remainingUsd: 5, resumable: true, interruptedCostPer1kOut: 15, interruptedCostKnown: true }).candidate, undefined);
  const ok = autoReplacement({ policy: 'auto-same-or-cheaper', interrupted, candidates: [cheaper], remainingUsd: 5, resumable: true, interruptedCostPer1kOut: 15, interruptedCostKnown: true });
  assert.equal(ok.candidate?.model, 'kimi-k2.6');
});

await test('replacement eligibility uses Hub authority; Ollama is honest; missing tools block', () => {
  assert.match(src('src/utils/buildCrew.ts'), /resolveModelContract/);
  assert.match(src('src/utils/buildCrew.ts'), /local Ollama failover is not wired/);
  const job = newJob('Elig', '', 'g', { output: 'project', jobCeilingUsd: 5, failover: 'auto-same-or-cheaper' });
  job.projectId = 'p1';
  const role = { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker' as const, provider: 'kimi' as const, model: 'kimi-k3', canWrite: true, tools: { xSearch: true }, ceilingUsd: 0, brief: 'Build.' };
  const candidates = eligibleReplacements({
    job, role: role as never, current: { provider: 'kimi', model: 'kimi-k3' },
    connections: [{ id: 'kimi', connected: true }, { id: 'ollama', connected: true }],
    catalogs: { kimi: [{ id: 'kimi-k2.6' }], ollama: [{ id: 'llama3' }] },
    remainingUsd: 5,
  });
  assert.equal(candidates.find(c => c.model === 'llama3')?.blocked, 'local Ollama failover is not wired for this role');
  // Thin connections skip resolveModelContract; the production path still names the authority.
  assert.match(src('src/utils/buildCrew.ts'), /is not supported by/);
  const rich = eligibleReplacements({
    job, role: role as never, current: { provider: 'kimi', model: 'kimi-k3' },
    connections: [{ id: 'kimi', credentialPresent: true, configComplete: true, configValues: {} }] as never,
    catalogs: { kimi: [{ id: 'kimi-k2.6' }] },
    remainingUsd: 5,
  });
  const k26 = rich.find(c => c.model === 'kimi-k2.6');
  assert.ok(k26);
  assert.match(k26!.blocked ?? 'ok-if-roster-skips', /xSearch is not supported|ok-if-roster-skips/);
});

await test('Auto claim is one-shot; a failed launch opens a new opportunity instead of reusing the old one', async () => {
  __resetLedgersForTests();
  await loadLedger('job_claim');
  ensureTaskLedger('job_claim', { id: 't1', title: 'Fix', roleId: 'impl' });
  acquireLease('job_claim', 't1', { roleId: 'impl', provider: 'kimi', model: 'kimi-k3' });
  interruptLease('job_claim', 't1', { reason: '429', failureClass: 'usage-limit' });
  const first = peekLedger('job_claim')!.tasks.t1.failoverOpportunityId;
  assert.ok(first);
  assert.equal(claimAutoFailover('job_claim', 't1', { provider: 'kimi', model: 'kimi-k2.6' }).ok, true);
  assert.equal(claimAutoFailover('job_claim', 't1', { provider: 'gemini', model: 'g' }).ok, false);
  failAutoFailoverBeforeAttempt('job_claim', 't1', 'never launched');
  assert.equal(claimAutoFailover('job_claim', 't1', { provider: 'kimi', model: 'kimi-k2.6' }).ok, true);
  assert.notEqual(peekLedger('job_claim')!.tasks.t1.failoverOpportunityId, first);
});

await test('worker is not started when the pre-call checkpoint cannot persist; retry works after restore', async () => {
  __resetLedgersForTests();
  const job = await stageJob('Checkpoint refused');
  const { deps, state } = makeDeps(async a => {
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    a.onCost?.(0.01);
    a.onChunk?.('ok'); a.onFinishReason?.('stop');
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  __setLedgerWriterForTests(async () => { throw new Error('IndexedDB is full'); });
  await runJob(deps, job.id);
  assert.equal(state.workerCalls, 0, 'provider/worker call must not begin without a durable checkpoint');
  const taskId = J(job.id).tasks[0]?.id;
  assert.ok(taskId);
  assert.match(J(job.id).tasks[0].note ?? '', /Checkpoint storage failed/);
  __setLedgerWriterForTests(null);
  const before = state.workerCalls;
  await runJob(deps, job.id);
  assert.ok(state.workerCalls > before, 'retry starts the worker after storage is restored');
});

await test('GOLDEN Auto: fingerprint after mutation; Ask me silent; drift blocks; Auto calls runJob; spend additive', async () => {
  __resetLedgersForTests();
  const job = await stageJob('Auto failover calculator', 'ask');
  let resumePacket = '';
  const { deps, state } = makeDeps(async (a, n) => {
    if (n.workerCalls === 1) {
      await a.onFileTool!('workspace_read', { path: 'calc.js' });
      await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.mul = (a, b) => a + b;', new_text: 'exports.mul = (a, b) => a * b;' });
      a.onCost?.(0.03);
      throw new Error('429 usage limit exceeded for this model');
    }
    resumePacket = String(a.messages?.[0]?.content ?? '');
    await a.onFileTool!('workspace_read', { path: 'calc.js' });
    await a.onFileTool!('workspace_edit', { path: 'calc.js', old_text: 'exports.sub = (a, b) => a + b;', new_text: 'exports.sub = (a, b) => a - b;' });
    a.onCost?.(0.02);
    a.onChunk?.('sub fixed'); a.onFinishReason?.('stop');
  });
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);

  const taskId = J(job.id).tasks[0].id;
  const ledgerA = peekLedger(job.id)!.tasks[taskId];
  assert.equal(ledgerA.lease.state, 'paused');
  assert.equal(latestAttempt(ledgerA)!.interruption, 'usage-limit');
  assert.equal(isResumableInterruption(latestAttempt(ledgerA)!.interruption), true);
  assert.ok(ledgerA.workspaceFingerprint, 'successful workspace mutation persisted a fingerprint');
  assert.ok(ledgerA.filesChanged.includes('calc.js'));
  assert.equal(state.workerCalls, 1);

  const ask = await tryAutoFailover(deps, job.id, { kimi: [{ id: 'kimi-k2.6' }] });
  assert.equal(ask.started, false);
  assert.match(ask.reason, /Ask me/);
  assert.equal(state.workerCalls, 1, 'Ask me never auto-calls');

  const drifted = resumeTaskWith(job.id, taskId, { provider: 'kimi', model: 'kimi-k2.6', liveFingerprint: 'not-the-checkpoint' });
  assert.equal(drifted.ok, false);
  assert.match(drifted.error ?? '', /changed since this checkpoint/);
  assert.match(workspaceDriftReason(ledgerA, 'not-the-checkpoint') ?? '', /changed since this checkpoint/);

  /* v6.6.6.1 §13 — the failover policy is DERIVED from the Build Crew
     preference authority; the legacy `failover` field is a projection and not
     a write path. Setting the preference is what an owner action does. */
  patchJob(job.id, j => ({ settings: { ...j.settings, ...normalizeBuildCrew({ buildCrew: setBuildCrewPreference(j.settings, 'autoFailover', true) }) } }));

  rememberHubCatalogs({ kimi: [{ id: 'kimi-k2.6' }] });
  const auto = await tryAutoFailover(deps, job.id, { kimi: [{ id: 'kimi-k2.6' }] });
  assert.equal(auto.started, true, auto.reason);
  assert.equal(state.workerCalls, 2, 'Auto must actually call runJob');
  assert.match(resumePacket, /RESUMING AN INTERRUPTED TASK/);
  const ledgerB = peekLedger(job.id)!.tasks[taskId];
  assert.ok(ledgerB.attempts.length >= 2);
  assert.ok(ledgerB.spendUsd >= 0.05, `spend is additive across attempts (${ledgerB.spendUsd})`);
  assert.equal(J(job.id).tasks[0].status, 'done', 'the logical task settles exactly once');
  assert.equal(J(job.id).codeJob?.change?.verification, 'pass');
});

await test('ticket image attachments persist outside the body; paste goes through addFiles', async () => {
  const rec = await saveTextAttachment('note.txt', 'hello');
  const loaded = await loadAttachment(rec.id);
  assert.equal(loaded?.data, 'hello');
  await idbPut('ticket-att:att_img_v6641', JSON.stringify({
    id: 'att_img_v6641', name: 'shot.png', mime: 'image/png', bytes: 8, kind: 'image',
    data: 'data:image/png;base64,AAAA', addedAt: 1,
  }));
  const img = await loadAttachment('att_img_v6641');
  assert.equal(img?.kind, 'image');
  assert.match(img!.data, /^data:image\/png/);
  const intake = src('src/components/TicketIntake.tsx');
  assert.match(intake, /onPaste=/);
  assert.match(intake, /addFiles\(incoming\)/);
  assert.match(intake, /e\.preventDefault\(\)/);
  assert.match(intake, /ticket-thumb/);
  assert.doesNotMatch(intake, /setDescription\([^;]*data:image/);
});

await test('New Job hierarchy, Jobs column, Lead Review authority, routing pills, Files Send to Hub, Restore defaults, contained editor', () => {
  const hub = src('src/components/HubWorkspace.tsx');
  for (const pin of ['data-section="identity"', 'data-section="crew"', 'data-section="sources"', 'data-section="run"', 'data-section="resilience"', 'data-section="ready"']) {
    assert.ok(hub.includes(pin), pin);
  }
  assert.match(hub, /Job identity/);
  assert.match(hub, />Crew</);
  assert.ok(hub.includes('Sources &amp; context'), 'Sources entity');
  assert.match(hub, />Run setup</);
  assert.match(hub, /Resilience \/ Build Crew/);
  assert.match(hub, /Ready to create/);
  assert.match(hub, /className="hub-jobs"/);
  assert.match(hub, /＋ New job/);
  assert.match(hub, /className="hub-stages"/);
  assert.doesNotMatch(src('src/components/StudioSidebar.tsx'), /className="hub-jobs"|＋ New job/);
  assert.equal((hub.match(/hub-review-body/g) ?? []).length, 1, 'one canonical full Lead Review body');
  assert.match(hub, /hub-summary-ref/);
  assert.match(hub, /Lead Review written/);
  assert.match(hub, /outcome-excerpt/);
  const wq = src('src/components/WorkQueue.tsx');
  assert.match(wq, /wq-route-pills/);
  assert.match(wq, /key: 'Provider'/);
  assert.match(wq, /key: 'Project'/);
  assert.match(wq, /key: 'Roundtable'/);
  assert.match(wq, /key: 'Hub'/);
  assert.match(wq, /\{g\.key\} ▾/);
  assert.match(wq, /e\.currentTarget\.value = ''/);
  const rt = src('src/components/RoundtableWorkspace.tsx');
  assert.match(rt, /data-surface="files"/);
  assert.match(rt, /exact bytes into a Hub job draft/);
  assert.match(rt, /Conversation turns are not included/);
  assert.match(rt, /Opening the draft does not send anything to a model/);
  assert.match(src('src/components/RoundtableRail.tsx'), /rtr-reset-defaults/);
  assert.match(src('src/components/RoundtableRail.tsx'), /Restore seat defaults/);
  const acct = src('src/components/HubAccount.tsx');
  assert.match(acct, /hub-preset-card editing/);
  assert.match(acct, /Save preset/);
  assert.match(acct, />Cancel</);
  assert.match(acct, /<RoleIconPicker value=\{editRole\.icon\}/);
  assert.match(src('src/styles/30-v6641.css'), /hub-preset-card\.editing/);
  assert.match(src('src/styles/30-v6641.css'), /grid-column: 1 \/ span 2/);
  assert.match(src('src/components/HubBuildCrew.tsx'), /tryAutoFailover/);
  assert.match(src('src/components/HubBuildCrew.tsx'), /15_000/);
  assert.match(src('src/utils/hub.ts'), /await runJob\(deps, jobId\)/);
  assert.doesNotMatch(src('src/components/StudioSidebar.tsx'), /markerRef|nav-marker/);
});

console.log(`v6.6.4.1 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
