// v6.8.7.5 Gate 6b, A4 (change C1) — one writer at a time in a code job; read-only tasks run alongside.
// The Hub's real scheduler (runJob) on a staged contained copy; provider turns are substituted, nothing leaves the machine.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeWorkspace, stage, status, approveProfile, tool, verify, diff, exportZip } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureJobsLoaded, newJob, setJobs, getJobs, planJob, approvePlanRevision, runJob, isJobBusy } from '../../src/utils/hub';
import { writerMayStart } from '../../src/utils/hubWriterLock';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);

const TURN_MS = 300;
async function scheduleRun({ codeJob }: { codeJob: boolean }) {
  const dir = mkdtempSync(join(tmpdir(), 'locai-6b-writers-')), source = join(dir, 'source');
  mkdirSync(source, { recursive: true });
  writeFileSync(join(source, 'package.json'), JSON.stringify({ name: 'w', version: '1.0.0', scripts: { test: 'node -e 0' } }));
  writeFileSync(join(source, 'index.js'), 'console.log(1);\n');
  const j = newJob(`Writers ${codeJob ? 'code' : 'plain'}`, '', 'Two writing tasks and one reading task.', { output: 'job', jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: 0, maxParallel: 3 } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 2 }),
    role('writer-a', 'gemini', 'gemini-3.5-flash', { ceilingUsd: 2, brief: 'SEAT-WA' }), role('writer-b', 'gemini', 'gemini-3.5-flash', { ceilingUsd: 2, brief: 'SEAT-WB' }),
    role('reader', 'gemini', 'gemini-3.5-flash', { ceilingUsd: 2, canWrite: false, brief: 'SEAT-RD' })];
  const ws = codeWorkspace(dir, j.id)!;
  if (codeJob) {
    assert.equal(stage(ws, { kind: 'root', path: source, rootId: 'fixture', label: 'writers' }).ok, true);
    assert.equal(approveProfile(ws, { required: ['test'], advisory: [], networkPolicy: 'offline' }).ok, true);
    const st = status(ws);
    j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'fixture' }, staged: { at: st.source.stagedAt, baseFingerprint: st.source.baseFingerprint, files: st.source.files, label: st.source.label }, profile: st.profile, dependencies: st.dependencies } as never;
  }
  setJobs(prev => [...prev, j]);
  setHealTransport(async (path, init) => {
    if (path === 'tool') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await tool(ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) }; }
    if (path.startsWith('diff?')) return { ok: true, body: diff(ws) };
    if (path === 'verify') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await verify(ws, { first: p.first, signal: init?.signal }) }; }
    if (path === 'export') return { ok: true, body: exportZip(ws, JSON.parse(String(init?.body))) };
    if (path.startsWith('status')) return { ok: true, body: status(ws) };
    return { ok: false, body: { ok: false, error: `not in this fixture: ${path}` } };
  });
  const windows = new Map<string, { start: number; end: number }>();
  const oldFetch = globalThis.fetch;
  let planned = false;
  globalThis.fetch = async (_input, init) => {
    const body = String(init?.body ?? ''); let text = 'Done.';
    if (body.includes('acceptanceCriteria') && !planned) { planned = true; text = JSON.stringify({ tasks: [
      { title: 'Write part A', detail: 'Change index.js for part A.', role: 'writer-a', dependsOn: [] },
      { title: 'Write part B', detail: 'Change index.js for part B.', role: 'writer-b', dependsOn: [] },
      { title: 'Read and report', detail: 'Read index.js and report.', role: 'reader', dependsOn: [] }],
      acceptanceCriteria: [{ id: 'AC-1', statement: 'index.js still runs.', evidenceKind: 'content', verification: 'Run the test script.', required: true, mechanism: 'reviewer' }] }); }
    else if (/crew finished|closing review/i.test(body)) text = JSON.stringify({ outcome: 'achieved', summary: 'ok', defects: [], checks: ['test'] });
    else if (body.includes('ARTIFACT:')) text = JSON.stringify({ status: 'PASS', detail: 'fixture reviewer' });
    else {
      const seat = /SEAT-(WA|WB|RD)/.exec(body)?.[1];
      if (seat && !windows.has(seat)) { const start = Date.now(); await new Promise(r => setTimeout(r, TURN_MS)); windows.set(seat, { start, end: Date.now() }); }
    }
    const events: any[] = [{ event_type: 'interaction.created', interaction: { id: `r-${Math.random()}`, status: 'in_progress', model: 'gemini-3.5-flash' } },
      { event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 },
      { event_type: 'interaction.completed', interaction: { id: 'done', status: 'completed', usage: { total_input_tokens: 100, total_output_tokens: 50 } } }];
    return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
  };
  const deps = { runTurn: makeRunRoundtableSpeaker({ geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never), getConnections: () => connections, onSpend: () => {} };
  try {
    await planJob(deps as never, j.id);
    const J = () => getJobs().find(x => x.id === j.id)!;
    assert.equal(J().status, 'planned', JSON.stringify(J().planFailure));
    assert.equal(approvePlanRevision(j.id), true);
    await runJob(deps as never, j.id);
    await until(() => !isJobBusy(j.id), 'run settled', 20000);
    return windows;
  } finally { setHealTransport(null); globalThis.fetch = oldFetch; rmSync(dir, { recursive: true, force: true }); }
}
const overlap = (a: { start: number; end: number }, b: { start: number; end: number }) => a.start < b.end && b.start < a.end;

try {
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.one_writer_at_a_time', evidence: ['production-callsite', 'production-behavior'], sourceRef: 'runJob scheduler → writerMayStart (hubWriterLock) on a staged code job, maxParallel 3' }, async () => {
    const w = await scheduleRun({ codeJob: true });
    assert.ok(w.has('WA') && w.has('WB') && w.has('RD'), `every task ran: ${[...w.keys()]}`);
    assert.equal(overlap(w.get('WA')!, w.get('WB')!), false, `the two writers never overlap: ${JSON.stringify(Object.fromEntries(w))}`);
    assert.ok(overlap(w.get('RD')!, w.get('WA')!) || overlap(w.get('RD')!, w.get('WB')!), 'the reader runs alongside a writer');
  });
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.plain_job_unchanged', evidence: 'production-behavior', sourceRef: 'runJob without a code workspace: writers still run in parallel up to maxParallel' }, async () => {
    const w = await scheduleRun({ codeJob: false });
    assert.equal(overlap(w.get('WA')!, w.get('WB')!), true, 'a job with no staged copy keeps its parallel writers');
  });
  await provesAsync({ claim: undefined as never, id: 'v6875.gate6b.writer_lock_rule', evidence: 'production-behavior', sourceRef: 'writerMayStart' }, async () => {
    const code = { codeJob: { mode: 'fix' } } as never, writer = { canWrite: true }, reader = { canWrite: false };
    assert.equal(writerMayStart(code, writer, [reader]), true);
    assert.equal(writerMayStart(code, writer, [writer]), false);
    assert.equal(writerMayStart(code, reader, [writer]), true);
    assert.equal(writerMayStart({ codeJob: undefined }, writer, [writer]), true);
  });
} finally { finishEvidenceSuite('v6875-gate6b'); }
