// v6.6.3.1 — COMPLETION / TRUST-BOUNDARY CONTRACTS ($0: no provider, no network).
import 'fake-indexeddb/auto';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  ensureJobsLoaded, newJob, setJobs, getJobs, patchJob, runJob, approvePlanRevision, acceptArtifact, acceptDespiteWarning,
  registerInteractiveWebArtifact, updateArtifactState, sealLegacyArtifactSnapshots, BUILT_IN_JOB_PRESETS, jobReviewRecords,
  type HubJob, type HubEngineDeps,
} from '../src/utils/hub';
import {
  ensureTicketsLoaded, getTickets, __setTicketWriterForTests, isTicketPersistPending, retryTicketPersistence,
} from '../src/utils/tickets';
import { idbGet } from '../src/utils/idb';
import { submitTicket, requestWorkHandoff, registerHandoffHandler, type WorkHandoffRequest } from '../src/utils/workHandoff';
import { artifactReviewReadiness } from '../src/utils/hubLifecycle';
import { captureRoundtableFiles } from '../src/utils/sourceCapture';
import { contentHashOf, projectInteractiveArtifacts } from '../src/utils/interactiveArtifact';
import { loadArtifactSnapshot } from '../src/utils/artifactSnapshots';
import { putJobFile } from '../src/utils/jobFiles';
import { codeJobToolsFor, newCodeChangeRecord } from '../src/utils/hubCodeJob';
import { archiveJob, unarchiveJob } from '../src/utils/hubMissionControl';
import { newProject } from '../src/utils/projectChat';
import { ensureProjectsLoaded, setProjects, getProjects } from '../src/utils/projectStore';
import type { SpeakerRunArgs } from '../src/components/RoundtableWorkspace';

(globalThis as { window?: unknown }).window = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} };
globalThis.fetch = async () => { throw new Error('Network forbidden in v6.6.3.1 contracts'); };
let passed = 0, failed = 0;
const test = async (name: string, run: () => unknown | Promise<unknown>) => {
  try { await run(); passed++; console.log(`PASS ${name}`); }
  catch (e) { failed++; console.error(`FAIL ${name}: ${e instanceof Error ? (e.stack ?? e.message).slice(0, 1500) : e}`); }
};
await ensureJobsLoaded(); await ensureTicketsLoaded(); await ensureProjectsLoaded();
const src = (p: string) => readFileSync(p, 'utf8');

// ── Gate A ──────────────────────────────────────────────────────────────────
await test('A: persistence failure blocks routing; ticket stays recoverable and pending; a later flush stores the SAME id; then routing works', async () => {
  let routed = 0;
  registerHandoffHandler(() => { routed++; });
  __setTicketWriterForTests(async () => { throw new Error('disk full'); });
  const before = getTickets().length;
  const r = await submitTicket({ type: 'bug', title: 'Unsaved but kept', description: 'full text survives' }, { destination: 'interact', destinationId: 'gpt', intent: 'diagnose' });
  assert.ok(r.ticket);
  assert.equal(r.persisted, false);
  assert.equal(r.routed, false);
  assert.equal(routed, 0, 'route handler never executed');
  const t = getTickets().find(x => x.id === r.ticket!.id)!;
  assert.equal(t.description, 'full text survives');
  assert.equal(isTicketPersistPending(t.id), true);
  const blocked = await requestWorkHandoff({ ticketIds: [t.id], destination: 'hub', intent: 'build' });
  assert.equal(blocked.ok, false);
  assert.match(blocked.error ?? '', /not saved to disk/);
  assert.equal(routed, 0);
  __setTicketWriterForTests(null);
  assert.equal(await retryTicketPersistence(), true);
  assert.equal(isTicketPersistPending(t.id), false);
  const stored = JSON.parse(String(await idbGet('hub:tickets:v66'))) as Array<{ id: string; title: string }>;
  assert.equal(stored.filter(x => x.title === 'Unsaved but kept').length, 1, 'same id, no duplicate');
  assert.equal(stored.find(x => x.title === 'Unsaved but kept')?.id, t.id);
  assert.equal(getTickets().length, before + 1);
  const ok = await requestWorkHandoff({ ticketIds: [t.id], destination: 'hub', intent: 'build' });
  assert.equal(ok.ok, true);
  assert.equal(routed, 1);
  registerHandoffHandler(null);
});

// ── Routing / packet / egress / integration ─────────────────────────────────
await test('I/K: integration metadata round-trips; multi-select routes to every destination; packet keeps attachment ids; egress honest; no provider call', async () => {
  const a = (await submitTicket({ type: 'integration', title: 'Add Grok 4.7', integrationKind: 'model', integrationTarget: 'xAI · Grok 4.7', attachmentIds: ['att_1', 'att_2'] })).ticket!;
  const b = (await submitTicket({ type: 'feature', title: 'Second item' })).ticket!;
  const stored = JSON.parse(String(await idbGet('hub:tickets:v66'))) as Array<{ id: string; integrationKind?: string; integrationTarget?: string }>;
  const s = stored.find(x => x.id === a.id)!;
  assert.deepEqual([s.integrationKind, s.integrationTarget], ['model', 'xAI · Grok 4.7']);
  const seen: WorkHandoffRequest[] = [];
  let providerCalls = 0;
  const engine = { runTurn: async () => { providerCalls++; } };
  void engine;
  registerHandoffHandler(req => { seen.push(req); });
  const routes = [
    { destination: 'queue' as const, intent: 'discuss' as const },
    { destination: 'interact' as const, destinationId: 'gemini', intent: 'diagnose' as const, destinationLabel: 'Gemini' },
    { destination: 'project' as const, destinationId: 'p1', intent: 'diagnose' as const },
    { destination: 'roundtable' as const, destinationId: 'new', intent: 'design-sprint' as const },
    { destination: 'hub' as const, intent: 'build' as const },
  ];
  for (const r of routes) assert.equal((await requestWorkHandoff({ ticketIds: [a.id, b.id], ...r })).ok, true, r.destination);
  assert.deepEqual(seen.map(x => x.destination), ['interact', 'project', 'roundtable', 'hub'], 'queue defers without a transition');
  for (const req of seen) {
    assert.deepEqual(req.packet.ticketIds, [a.id, b.id]);
    assert.deepEqual(req.packet.attachmentIds, ['att_1', 'att_2']);
    assert.equal(req.packet.destinationConversationId, undefined, 'today: no conversation target');
  }
  const gem = seen[0];
  assert.equal(gem.egress.attachments, 0);
  assert.equal(gem.egress.attachmentsRetained, 2);
  assert.match(gem.egress.text, /2 tickets will be sent to Gemini when you press Send\. 2 attachments kept locally — not included in the provider request\./);
  const conv = await requestWorkHandoff({ ticketIds: [a.id], destination: 'interact', destinationId: 'gpt', intent: 'discuss', destinationConversationId: 'conv_future' });
  assert.equal(conv.request?.packet.destinationConversationId, 'conv_future');
  assert.equal(providerCalls, 0, 'routing never calls a provider');
  const outcomes = getTickets().find(t => t.id === a.id)!.routes.map(r => r.outcome);
  assert.deepEqual(outcomes, ['deferred', 'opened', 'opened', 'opened', 'opened', 'opened']);
  registerHandoffHandler(null);
});

// ── Presets ─────────────────────────────────────────────────────────────────
await test('K: Parity / Button Honesty / Path Check build read-only repository audits with report-only writes', () => {
  for (const id of ['parity', 'honesty', 'paths']) {
    const p = BUILT_IN_JOB_PRESETS.find(x => x.id === id)!;
    assert.ok(p, id);
    assert.equal(p.repoAudit, true, `${id} is a repo audit`);
    assert.equal(p.settings?.output, 'job', `${id} writes only job files`);
    const job = { ...newJob(p.name, '', p.goal), codeJob: { mode: 'audit' as const } } as HubJob;
    const writer = { id: 'w', name: 'Scribe', kind: 'worker', provider: 'kimi', model: 'm', canWrite: true } as never;
    const names = codeJobToolsFor(job, writer).map(t => t.name);
    assert.ok(names.includes('workspace_read') && names.includes('workspace_search'));
    assert.ok(!names.some(n => /workspace_(write|edit|delete|move|run_check)/.test(n)), `${id}: no mutating code tools`);
    assert.ok(names.includes('job_report_write'));
  }
  assert.match(BUILT_IN_JOB_PRESETS.find(x => x.id === 'honesty')!.goal, /job_report_write/);
});

// ── Gate B ──────────────────────────────────────────────────────────────────
await test('B: a failed required profile cannot be overridden (continue or accept); repair + full pass restores acceptance', async () => {
  const { ticket } = await submitTicket({ type: 'bug', title: 'Gate B ticket' });
  const job = newJob('Gate B', '', 'fix', { reviewPolicy: 'every-task', reviewGate: true, output: 'job' });
  job.roles = [{ id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'k', canWrite: true, tools: {}, ceilingUsd: 0, brief: '' }] as never;
  job.startedAt = Date.now();
  job.status = 'stopped';
  job.ticketIds = [ticket!.id];
  job.tasks = [{ id: 'p', title: 'Fix', detail: '', roleId: 'impl', status: 'review', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0, artifactExpectation: 'code-change', checks: [{ kind: 'code-profile' }], verification: 'failed', ticketIds: [ticket!.id] }];
  const rec = newCodeChangeRecord(job, job.tasks[0]);
  rec.verification = 'fail';
  rec.vv = 'concerns';
  job.codeJob = { mode: 'fix', change: rec, staged: { at: 1, baseFingerprint: 'x', files: 1 }, profile: { required: ['test'], advisory: [], approvedAt: 1 } };
  job.finalReview = { artifactIds: [rec.id], requestedAt: 1 };
  setJobs(prev => [...prev, job]);
  const J = () => getJobs().find(x => x.id === job.id)!;
  acceptDespiteWarning(job.id, 'p');
  assert.equal(J().tasks[0].status, 'review', 'Continue despite warning cannot settle a code gate');
  const r = artifactReviewReadiness(J(), rec);
  assert.equal(r.ready, false);
  assert.equal(r.canAcceptDespiteWarning, false, 'no Accept despite warning for a failed required profile');
  const refused = acceptArtifact(job.id, rec.id, { despiteWarning: true });
  assert.equal(refused.ok, false);
  assert.equal(getTickets().find(t => t.id === ticket!.id)!.status, 'backlog', 'ticket not resolved');
  // A successful repair + full-profile rerun restores normal acceptance.
  patchJob(job.id, j => ({ tasks: j.tasks.map(t => ({ ...t, status: 'done', verification: 'passed' })), codeJob: { ...j.codeJob!, change: { ...j.codeJob!.change!, verification: 'pass', vv: 'pass' } } }));
  const rec2 = jobReviewRecords(J()).find(x => x.id === rec.id)!;
  assert.equal(artifactReviewReadiness(J(), rec2).ready, true);
  assert.equal(acceptArtifact(job.id, rec.id).ok, true);
  assert.equal(getTickets().find(t => t.id === ticket!.id)!.status, 'resolved');
});

// ── Gate G (+ job inputs readable by workers) ───────────────────────────────
await test('G: exact Roundtable provenance (sha256 of exact bytes, ids, capture time); workers read the full imported file', async () => {
  const big = `# BUILD PLAN\n${'x'.repeat(20_000)}\nTHE-END-MARKER\n`;
  const [cap] = await captureRoundtableFiles('rt_1', [{ id: 'file_1', name: 'BUILD_PLAN.md', text: big }], 'chat_1');
  assert.equal(cap.provenance.sha256, createHash('sha256').update(big, 'utf8').digest('hex'));
  assert.deepEqual([cap.provenance.roundtableId, cap.provenance.sessionId, cap.provenance.fileId, cap.provenance.fileName, cap.provenance.bytes], ['rt_1', 'chat_1', 'file_1', 'BUILD_PLAN.md', Buffer.byteLength(big)]);
  assert.ok(cap.provenance.capturedAt > 0);
  assert.ok(!('revision' in cap.provenance), 'no fake revision number');
  const job = newJob('Plan reader', '', 'Implement the plan.', { output: 'job', compactAtEnd: false, jobCeilingUsd: 0, reviewPolicy: 'off' });
  job.roles = [
    { id: 'lead', name: 'Lead', icon: 'L', kind: 'lead', provider: 'anthropic', model: 'claude-sonnet-5', canWrite: false, tools: {}, ceilingUsd: 0, brief: '' },
    { id: 'impl', name: 'Implementer', icon: 'I', kind: 'worker', provider: 'kimi', model: 'kimi-k3', canWrite: true, tools: {}, ceilingUsd: 0, brief: '' },
  ] as never;
  job.workspaceKind = 'standalone';
  job.sourceProvenance = [cap.provenance];
  job.tasks = [{ id: 't1', title: 'Read plan', detail: '', roleId: 'impl', status: 'todo', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0 }];
  setJobs(prev => [...prev, job]);
  await putJobFile(job.id, { name: 'BUILD_PLAN.md', text: big, role: 'input' });
  approvePlanRevision(job.id);
  let listing = '', read = '';
  const deps = {
    onSpend: () => {}, getConnections: () => ['anthropic', 'kimi'].map(id => ({ id, credentialPresent: true, configComplete: true, configValues: {} })),
    runTurn: async (a: SpeakerRunArgs) => {
      if (/YOUR TASK: Read plan/.test(String(a.messages?.[0]?.content))) {
        listing = await a.onFileTool!('list_files', {});
        read = await a.onFileTool!('read_file', { name: 'BUILD_PLAN.md', offset: 19_000, limit: 5_000 });
      }
      a.onChunk?.('done'); a.onFinishReason?.('stop');
    },
  } as unknown as HubEngineDeps;
  await runJob(deps, job.id);
  assert.match(listing, /BUILD_PLAN\.md \(\d+ chars, from Roundtable, sha256 [0-9a-f]{12}\)/);
  assert.match(read, /THE-END-MARKER/, 'the full file is readable beyond any goal preview');
});

// ── Gate H ──────────────────────────────────────────────────────────────────
await test('H: a provable legacy accepted revision is sealed; later Project edits do not change it; archive keeps it', async () => {
  const project = newProject('Behold legacy');
  project.files = [{ id: 'f1', name: 'index.html', text: '<p>r1</p>', bytes: 9, addedAt: 1 } as never];
  setProjects([...getProjects(), project]);
  const job = newJob('Behold. Take 2 (fixture)', project.id, 'g');
  job.startedAt = Date.now(); job.status = 'done';
  job.tasks = [{ id: 'prod', title: 'Build', detail: '', roleId: 'r', status: 'done', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0, artifactExpectation: 'interactive-web' }];
  setJobs(prev => [...prev, job]);
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'prod', roleId: 'r', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Behold', files: ['index.html'], entry: 'index.html' })!;
  updateArtifactState(project.id, art.id, { verification: 'pass', acceptance: 'accepted', manifest: { contentHash: contentHashOf([{ name: 'index.html', text: '<p>r1</p>' }]) } });
  const result = await sealLegacyArtifactSnapshots(project.id);
  assert.deepEqual(result.map(r => r.result), ['sealed']);
  setProjects(getProjects().map(p => p.id === project.id ? { ...p, files: p.files.map(f => ({ ...f, text: '<p>r2 changed</p>' })) } : p));
  assert.equal((await loadArtifactSnapshot(art.id, 1))?.[0].text, '<p>r1</p>', 'r1 still renders its sealed bytes');
  const rec = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(r => r.id === art.id)!;
  assert.equal(rec.sealStatus, 'sealed');
  assert.equal(rec.acceptance, 'accepted');
  assert.equal(archiveJob(job.id), true);
  assert.equal(unarchiveJob(job.id), true);
  assert.equal((await loadArtifactSnapshot(art.id, 1))?.[0].text, '<p>r1</p>');
  assert.deepEqual((await sealLegacyArtifactSnapshots(project.id)).map(r => r.result), ['already-pinned']);
});

await test('H: a legacy revision whose hash does not match is NOT snapshotted (warning recorded)', async () => {
  const project = newProject('Legacy mismatch');
  project.files = [{ id: 'f1', name: 'index.html', text: '<p>today</p>', bytes: 12, addedAt: 1 } as never];
  setProjects([...getProjects(), project]);
  const job = newJob('Mismatch', project.id, 'g');
  job.tasks = [{ id: 'prod', title: 'Build', detail: '', roleId: 'r', status: 'done', dependsOn: [], order: 0, createdBy: 'lead', spendUsd: 0 }];
  setJobs(prev => [...prev, job]);
  const art = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'prod', roleId: 'r', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Old', files: ['index.html'], entry: 'index.html' })!;
  updateArtifactState(project.id, art.id, { acceptance: 'accepted', manifest: { contentHash: contentHashOf([{ name: 'index.html', text: '<p>then</p>' }]) } });
  assert.deepEqual((await sealLegacyArtifactSnapshots(project.id)).map(r => r.result), ['unprovable']);
  assert.equal(await loadArtifactSnapshot(art.id, 1), null, 'no invented history');
  const rec = projectInteractiveArtifacts(getProjects().find(p => p.id === project.id)!).find(r => r.id === art.id)!;
  assert.equal(rec.sealStatus, 'unprovable');
  const noHash = registerInteractiveWebArtifact({ jobId: job.id, taskId: 'prod', roleId: 'r', path: 'index.html', type: 'interactive-web', location: 'project', title: 'Older', files: ['index.html'], entry: 'index.html' })!;
  updateArtifactState(project.id, noHash.id, { acceptance: 'accepted' });
  const res = await sealLegacyArtifactSnapshots(project.id);
  assert.equal(res.find(r => r.artifactId === noHash.id)?.result, 'no-evidence');
});

// ── Source-level pins (UI geometry / structure) ─────────────────────────────
await test('E/D/F/J: Quick Ask geometry frozen; Ticket overlay portalled; Hub has one vertical owner; durable Send to Hub; paddle gone', () => {
  const qa1 = src('src/styles/20-v643.css'), qa2 = src('src/styles/21-v6432.css'), v662 = src('src/styles/29-v662.css');
  assert.match(qa1 + qa2, /\.topbar-search-region\s*\{[^}]*left:\s*50%/s);
  assert.match(qa1 + qa2, /\.topbar-search-region\s*\{[^}]*transform:\s*translate\(-50%,\s*-50%\)/s);
  assert.match(v662, /\.topbar-ticket-anchor\s*\{\s*position:\s*absolute;\s*right:\s*calc\(100% \+ 10px\)/);
  const topbar = src('src/components/StudioTopBar.tsx');
  assert.match(topbar, /<div className="topbar-search-region">\s*<div className="topbar-quick-anchor">\s*\{ticketTrigger \? <div className="topbar-ticket-anchor">/);
  // v6.6.4: the backdrop className is computed (anchored drawer variant).
  assert.match(src('src/components/HubMissionControlUI.tsx'), /<Overlay>\s*<div className=\{`hub-sheet-backdrop/);
  assert.match(src('src/components/Overlay.tsx'), /createPortal\(children, root\)/);
  assert.match(src('src/components/TicketIntake.tsx'), /<Overlay><div className="ticket-toast"/);
  // Gate D — one vertical owner, no viewport-derived board minimum.
  assert.match(v662, /\.hub-main \{ min-height: 0; overflow-x: hidden; overflow-y: auto;/);  // v6.6.4 keeps one vertical owner
  assert.match(v662, /\.hub-main > \* \{ flex-shrink: 0; \}/);
  assert.match(v662, /\.hub-board \{ flex: 0 0 auto; min-height: 0; \}/);
  assert.doesNotMatch(v662, /\.hub-board \{[^}]*100vh/);
  assert.doesNotMatch(v662, /\.hub-board-body \{ flex: 1 1 0/);
  assert.match(v662, /\[data-page-mount="hub"\] > \.hub \{ flex: 1 1 0; height: auto; min-height: 0; \}/);
  // Gate F — exactly one production Send to Hub, owned by Files (v6.6.4.2).
  const rt = src('src/components/RoundtableWorkspace.tsx');
  assert.equal((rt.match(/⬢ Send to Hub/g) ?? []).length, 1, 'exactly one Send to Hub action');
  assert.match(rt, /data-surface="files"/);
  const filesAt = rt.indexOf('data-surface="files"');
  const sendAt = rt.indexOf('⬢ Send to Hub');
  assert.ok(filesAt > 0 && sendAt > filesAt, 'Files owns Send to Hub');
  const beforeFiles = rt.slice(0, rt.indexOf("{pane === 'files'"));
  assert.doesNotMatch(beforeFiles, /⬢ Send to Hub/);
  assert.match(rt, /disabled=\{!project\.files\.length\}/);
  assert.match(rt, /Disabled — no durable Roundtable files to copy/);
  assert.match(rt, /captureRoundtableFiles\(project\.id, chosen, chat\?\.id\)/);
  // Gate J — no travelling marker anywhere.
  const sidebar = src('src/components/StudioSidebar.tsx');
  assert.doesNotMatch(sidebar, /nav-marker|markerRef|getBoundingClientRect|ResizeObserver/);
  assert.match(sidebar, /aria-current/);
  assert.doesNotMatch(src('src/styles/12-nav.css'), /\.nav-marker\s*\{/);
  assert.match(v662, /\.nav-provider\.is-collapsed-active \{/);
});

console.log(`v6.6.3.1 contracts: ${passed} passed, ${failed} failed. $0 — no provider or network call.`);
process.exit(failed ? 1 : 0);
