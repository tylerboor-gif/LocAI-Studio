// v6.6.3 — BROWSER-SIDE CONTRACTS ($0: no provider, no network).
// Drives the production ticket store, handoff bus, Hub engine and the REAL
// Node heal session (in-process) through the healClient transport seam.
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, planJob, runJob, approvePlanRevision, acceptArtifact,
  requestArtifactRevision, rejectArtifact, deriveJobPhase, jobReviewRecords, isHistoricalJob, historyRefusalCount,
  type HubJob, type HubEngineDeps,
} from '../src/utils/hub';
import {
  ensureTicketsLoaded, getTickets, flushTickets, normalizeTicket, attachTicketDiagnosis, ticketMatchesFilter,
  ownerCloseTickets, type Ticket,
} from '../src/utils/tickets';
import { idbGet } from '../src/utils/idb';
import { submitTicket, requestWorkHandoff, registerHandoffHandler, buildSeed, parseDiagnosisText, egressSummary, setDossierFetcher, prepareRepoDossier } from '../src/utils/workHandoff';
import { resolutionForArtifact } from '../src/utils/ticketResolution';
import { redactDeep } from '../src/utils/redact';
import { pinArtifactSnapshot, loadArtifactSnapshot } from '../src/utils/artifactSnapshots';
import { setHealTransport } from '../src/utils/healClient';
import { codeJobToolsFor } from '../src/utils/hubCodeJob';
import * as S from '../scripts/heal/session.mjs';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.3 contracts'); };
let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : e}`); }
};
await ensureJobsLoaded();
await ensureTicketsLoaded();

// ── Tickets ─────────────────────────────────────────────────────────────────
await test('C/E: a ticket is persisted before routing; a failed route keeps it and records the failure', async () => {
  registerHandoffHandler(null);
  const r = await submitTicket({ type: 'bug', title: 'Composer loses draft' }, { destination: 'interact', destinationId: 'gpt', intent: 'diagnose' });
  assert.ok(r.ticket);
  assert.equal(r.persisted, true);
  assert.equal(r.routed, false);
  const stored = JSON.parse(String(await idbGet('hub:tickets:v66') || '[]')) as Ticket[];
  assert.ok(stored.some(t => t.id === r.ticket!.id), 'ticket is on disk before the route was attempted');
  const t = getTickets().find(x => x.id === r.ticket!.id)!;
  assert.equal(t.status, 'backlog');
  assert.equal(t.routes.at(-1)?.outcome, 'failed');
  assert.equal((await submitTicket({ type: 'bug', title: '   ' })).ticket, null, 'title required');
  const legacy = normalizeTicket({ id: 'old', title: 'Old', type: 'ux' } as never);
  assert.deepEqual([legacy.routes, legacy.diagnoses, legacy.attachmentIds], [[], [], []]);
  assert.equal(legacy.type, 'ux', 'legacy type preserved');
  assert.ok(ticketMatchesFilter(legacy, 'feature'));
});

await test('F/G/H: independent seeds by default; diagnoses accumulate; sprint brief; egress summary', async () => {
  const { ticket } = await submitTicket({ type: 'bug', title: 'Scroll clipped', description: 'Hub centre cuts off' });
  attachTicketDiagnosis(ticket!.id, { surface: 'interact', provider: 'gpt', raw: 'Root cause: A', rootCause: 'A', evidence: [] });
  attachTicketDiagnosis(ticket!.id, { surface: 'interact', provider: 'claude', raw: 'Root cause: B', rootCause: 'B', evidence: [] });
  const t = getTickets().find(x => x.id === ticket!.id)!;
  assert.equal(t.diagnoses.length, 2, 'side by side, nothing overwritten');
  assert.doesNotMatch(buildSeed('diagnose', [t]), /Earlier diagnoses/, 'second opinion is independent by default');
  assert.match(buildSeed('diagnose', [t], { includeDiagnoses: true }), /Earlier diagnoses \(2/);
  assert.match(buildSeed('build', [t]), /Root cause: A[\s\S]*Root cause: B/, 'Hub receives all diagnoses');
  assert.match(buildSeed('design-sprint', [t]), /ENGINEERING DESIGN SPRINT[\s\S]*BUILD_PLAN\.md/);
  const p = parseDiagnosisText('Root cause: off-by-one in src/a.ts:12-14\nProposed fix: clamp\nConfidence: high\nEvidence: src/a.ts:12-14');
  assert.equal(p.confidence, 'high');
  assert.equal(p.evidence[0].path, 'src/a.ts');
  assert.match(egressSummary({ tickets: [t], destinationLabel: 'Gemini' }).text, /will be sent to Gemini when you press Send/);
  setDossierFetcher(async url => ({ ok: true, body: url.includes('summary') ? { tree: ['package.json', 'src/a.ts'], files: 2, scripts: { test: 'x' }, label: 'repo' } : { hits: [{ path: 'src/a.ts', from: 1, to: 3, fingerprint: 'f'.repeat(64), excerpt: 'x' }] } }));
  const d = await prepareRepoDossier([t.id], 'self');
  assert.ok(!('error' in d) && d.excerpts.length === 1);
  const again = await prepareRepoDossier([t.id], 'self');
  assert.equal(again, d, 'dossier prepared once and reused');
  setDossierFetcher(null);
  let opened = 0;
  registerHandoffHandler(() => { opened++; });
  const routed = await requestWorkHandoff({ ticketIds: [t.id], destination: 'roundtable', destinationId: 'new', intent: 'design-sprint' });
  assert.equal(routed.ok, true);
  assert.equal(opened, 1);
  assert.equal(getTickets().find(x => x.id === t.id)!.status, 'backlog', 'routing for diagnosis never changes status');
  registerHandoffHandler(null);
});

await test('Y: honest ticket statuses — checks pass → review; owner accept → resolved; close is owner-only', async () => {
  assert.equal(resolutionForArtifact({ checksPassed: true }), 'review');
  assert.equal(resolutionForArtifact({ checksPassed: true, ownerAccepted: true }), 'resolved');
  const { ticket } = await submitTicket({ type: 'task', title: 'Close me' });
  ownerCloseTickets([ticket!.id], 'done');
  assert.equal(getTickets().find(x => x.id === ticket!.id)!.status, 'closed');
  await flushTickets();
});

// ── Gate 0 ──────────────────────────────────────────────────────────────────
await test('2.1/2.2/2.3: pinned revision bytes; recursive redaction; settled history rejects edits centrally', async () => {
  pinArtifactSnapshot('art_x', 1, [{ name: 'index.html', text: 'r1' }]);
  pinArtifactSnapshot('art_x', 2, [{ name: 'index.html', text: 'r2' }]);
  assert.equal((await loadArtifactSnapshot('art_x', 1))?.[0].text, 'r1');
  const red = redactDeep({ a: ['Bearer sk-abcdefghijklmnopqrstu', { nested: 'xai-ABCDEFGHIJKLMNOPQRS' }], apiKey: 'plain', note: 'password=hunter2222' });
  assert.doesNotMatch(JSON.stringify(red), /sk-abc|xai-ABC|plain|hunter2222/);
  const j = newJob('History', '', 'g');
  j.startedAt = Date.now(); j.status = 'done';
  j.tasks = [{ id: 't', title: 'T', detail: '', roleId: 'r', status: 'done', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0 }];
  setJobs(prev => [...prev, j]);
  assert.equal(isHistoricalJob(getJobs().find(x => x.id === j.id)!), true);
  const before = historyRefusalCount();
  patchJob(j.id, { goal: 'rewritten', status: 'draft', tasks: [] });
  const after = getJobs().find(x => x.id === j.id)!;
  assert.equal(after.goal, 'g');
  assert.equal(after.status, 'done');
  assert.equal(after.tasks.length, 1);
  assert.equal(historyRefusalCount(), before + 1);
  patchJob(j.id, { archivedAt: Date.now() });
  assert.ok(getJobs().find(x => x.id === j.id)!.archivedAt, 'archive remains allowed');
});

// ── Contained Hub code job, end to end through the real engine ───────────────
const base = mkdtempSync(join(tmpdir(), 'locai-v663c-'));
const repo = join(base, 'src-repo');
const write = (files: Record<string, string>) => { for (const [p, t] of Object.entries(files)) { mkdirSync(join(repo, p, '..'), { recursive: true }); writeFileSync(join(repo, p), t); } };
write({
  'package.json': JSON.stringify({ name: 'demo', scripts: { test: 'node test.js', build: 'node build.js' } }),
  'src/math.js': 'exports.add = (a, b) => a - b;\n',
  'test.js': "require('node:assert').equal(require('./src/math.js').add(2, 3), 5, 'add broken'); console.log('ok');\n",
  'build.js': "require('node:fs').mkdirSync('dist',{recursive:true}); require('node:fs').writeFileSync('dist/x.js','1');\n",
});
const original = readFileSync(join(repo, 'src/math.js'), 'utf8');
const WS = join(base, 'ws');
setHealTransport(async (path, init) => {
  const [name, query] = path.split('?');
  const qs = new URLSearchParams(query ?? '');
  const body = init?.body ? JSON.parse(String(init.body)) as Record<string, unknown> : {};
  const ws = S.codeWorkspace(WS, String(body.jobId ?? qs.get('jobId')))!;
  const out = async (): Promise<unknown> => {
    switch (name) {
      case 'status': return S.status(ws);
      case 'diff': return S.diff(ws);
      case 'stage': return S.stage(ws, { kind: 'root', path: repo, rootId: 'demo', label: 'demo' }, { replace: !!body.replace });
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
  { id: 'vv', name: 'V&V / QA', icon: 'V', kind: 'worker', provider: 'gemini', model: 'gemini-3.1-pro-preview', canWrite: false, tools: {}, ceilingUsd: 0, brief: 'Verify.' },
];
function engine(tasks: Record<string, (tool: (n: string, a: Record<string, unknown>) => Promise<string>, a: SpeakerRunArgs) => Promise<string>>, calls: string[], tools: string[][]) {
  return {
    onSpend: () => {}, getConnections: () => connections,
    runTurn: async (a: SpeakerRunArgs) => {
      const user = String(a.messages?.[0]?.content ?? '');
      let reply: string;
      if (/Produce a plan as JSON ONLY/.test(user)) {
        calls.push('plan');
        reply = JSON.stringify({ tasks: [
          { title: 'Fix add', detail: 'fix src/math.js', role: 'impl', dependsOn: [] },
          { title: 'Validate fix', detail: 'check', role: 'vv', dependsOn: ['Fix add'] },
        ] });
      } else if (/The crew finished/.test(user)) { calls.push('review'); reply = 'done'; }
      else {
        const title = /YOUR TASK: (.*)/.exec(user)?.[1]?.trim() ?? '?';
        calls.push(title);
        tools.push((a.fileTools ?? []).map(t => t.name));
        reply = await tasks[title]((n, args) => a.onFileTool!(n, args), a);
      }
      a.onCost?.(0.001); a.onChunk?.(reply); a.onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
}

async function codeJob(name: string): Promise<HubJob> {
  const { ticket } = await submitTicket({ type: 'bug', title: `${name}: add() subtracts` });
  const j = newJob(name, '', 'Fix add().', { output: 'job', maxRepairs: 2, compactAtEnd: false, jobCeilingUsd: 0, reviewPolicy: 'final-output' });
  j.roles = roles as never;
  j.ticketIds = [ticket!.id];
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'demo' } };
  setJobs(prev => [...prev, j]);
  const staged = await (await import('../src/utils/healClient')).healStageRoot(j.id, 'demo');
  assert.equal(staged.ok, true, String(staged.error));
  const prof = await (await import('../src/utils/healClient')).healApproveProfile(j.id, ['test', 'build'], []);
  assert.equal(prof.ok, true);
  patchJob(j.id, jj => ({ codeJob: { ...jj.codeJob!, staged: { at: Date.now(), baseFingerprint: String(staged.baseFingerprint), files: Number(staged.files) }, profile: prof.profile, dependencies: { status: 'ready', detail: '' }, targetVersion: '9.9.9' } }));
  return getJobs().find(x => x.id === j.id)!;
}
const J = (id: string) => getJobs().find(x => x.id === id)!;

await test('V/W/X/Z: code job — workspace tools only, real failure → repair from evidence → full profile → V&V → owner accept resolves tickets; original untouched', async () => {
  const job = await codeJob('Heal');
  assert.deepEqual(codeJobToolsFor(job, roles[2] as never).map(t => t.name).filter(n => /write|edit|run_check/.test(n)), [], 'read-only roles get no mutating tools');
  const calls: string[] = [];
  const tools: string[][] = [];
  let repairPrompt = '';
  const deps = engine({
    'Fix add': async tool => {
      assert.match(await tool('repo_write', { path: 'src/math.js', content: 'x' }), /Refused: this is a contained code job/);
      return 'I looked but changed nothing.'; // first attempt leaves the bug → real test failure
    },
    'Repair: Fix add': async (tool, a) => {
      repairPrompt = String(a.messages?.[0]?.content ?? '');
      const blind = await tool('workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' });
      assert.match(blind, /Read src\/math\.js with workspace_read/, 'no blind edits');
      await tool('workspace_read', { path: 'src/math.js' });
      assert.match(await tool('workspace_edit', { path: 'src/math.js', old_text: 'a - b', new_text: 'a + b' }), /applied/);
      return 'fixed';
    },
    'Validate fix': async tool => { assert.match(await tool('workspace_diff', {}), /\+exports\.add = \(a, b\) => a \+ b;/); return 'Looks right.\nVERDICT: PASS'; },
  }, calls, tools);
  await planJob(deps, job.id);
  assert.equal(J(job.id).tasks.find(t => t.title === 'Fix add')!.artifactExpectation, 'code-change');
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  assert.deepEqual(calls, ['plan', 'Fix add', 'Repair: Fix add', 'Validate fix', 'review'], calls.join(','));
  assert.ok(tools.every(list => !list.some(n => n.startsWith('repo_')) && !list.includes('write_file')), 'no live repo or Project write tools');
  assert.match(repairPrompt, /add broken/, 'repair starts from the real failure output');
  const rec = J(job.id).codeJob!.change!;
  assert.equal(rec.verification, 'pass');
  assert.equal(rec.acceptance, 'candidate');
  assert.equal(rec.repairs, 1);
  assert.equal(rec.vv, 'pass');
  assert.deepEqual(rec.checks.filter(c => c.pass === 'full').map(c => `${c.script}:${c.ok}`), ['test:true', 'build:true']);
  assert.equal(rec.candidate?.name, 'LocAI-studio_v9_9_9_candidate.zip');
  assert.equal(deriveJobPhase(J(job.id)), 'needs-review');
  const t = getTickets().find(x => x.id === job.ticketIds![0])!;
  assert.equal(t.status, 'review', 'machine checks → review');
  assert.equal(acceptArtifact(job.id, rec.id).ok, true);
  assert.equal(getTickets().find(x => x.id === t.id)!.status, 'resolved', 'owner accept → resolved (not closed)');
  assert.equal(deriveJobPhase(J(job.id)), 'complete');
  assert.equal(jobReviewRecords(J(job.id)).find(r => r.id === rec.id)?.acceptance, 'accepted');
  assert.equal(requestArtifactRevision(job.id, rec.id, 'more'), false, 'settled history cannot be reopened in place');
  assert.equal(readFileSync(join(repo, 'src/math.js'), 'utf8'), original, 'original repository unchanged');
  assert.ok(!existsSync(join(repo, 'dist')));
});

await test('X/Z: repair ceiling blocks honestly; owner reject returns tickets to backlog', async () => {
  const job = await codeJob('Ceiling');
  const calls: string[] = [];
  const noop = async () => 'no change';
  const deps = engine({ 'Fix add': noop, 'Repair: Fix add': noop, 'Validate fix': async () => 'VERDICT: FAIL' }, calls, []);
  await planJob(deps, job.id);
  approvePlanRevision(job.id);
  await runJob(deps, job.id);
  assert.equal(calls.filter(c => c.startsWith('Repair')).length, 2, 'bounded to maxRepairs');
  assert.ok(!calls.includes('Validate fix'));
  assert.equal(deriveJobPhase(J(job.id)), 'blocked');
  const rec = J(job.id).codeJob!.change!;
  assert.equal(rec.verification === 'pass', false);
  assert.equal(rejectArtifact(job.id, rec.id, 'wrong approach'), true);
  assert.equal(getTickets().find(x => x.id === job.ticketIds![0])!.status, 'backlog');
});

console.log(`v6.6.3 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
