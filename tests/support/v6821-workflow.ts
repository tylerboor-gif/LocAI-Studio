import './setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { codeWorkspace, stage, status, approveProfile, tool, verify, diff, exportZip } from '../../scripts/heal/session.mjs';
import { setHealTransport } from '../../src/utils/healClient';
import { ensureJobsLoaded, newJob, setJobs, getJobs, planJob, approvePlanRevision, runJob, isJobBusy, ownerAccept, reviewNextAction } from '../../src/utils/hub';
import { reclaimStaleLeases, resumableTasks, LEASE_STALE_MS } from '../../src/utils/buildLedger';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections, role, until } from './fixtures';
console.warn = () => {};
await ensureJobsLoaded(); await ensureProjectsLoaded(); setProjects([]);
type Edit = { path: string; old_text: string; new_text: string };
export async function rehearse(o: { name: string; goal: string; label: string; files: Record<string, string>; test: string; edits: Edit[][]; targetVersion?: string; maxRepairs: number; workspaceParent?:string; required?:string[]; adversary?:'transport'|'unknown'|'truncated' }) {
  const dir = mkdtempSync(join(o.workspaceParent??tmpdir(), 'locai-rehearsal-')), source = join(dir, 'source');
  for (const [p, t] of Object.entries(o.files)) { mkdirSync(join(source, p, '..'), { recursive: true }); writeFileSync(join(source, p), t); }
  writeFileSync(join(source, 'check.cjs'), o.test);
  const j = newJob(o.name, '', o.goal, { output: 'job', jobCeilingUsd: 5, reviewPolicy: 'off', compactAtEnd: false, maxRepairs: o.maxRepairs, maxParallel: 1 } as never);
  j.roles = [role('lead', 'gemini', 'gemini-3.5-flash', { kind: 'lead', canWrite: false, ceilingUsd: 2 }), role('worker', 'gemini', 'gemini-3.5-flash', { ceilingUsd: 2 })];
  const ws = codeWorkspace(dir, j.id)!; assert.equal(stage(ws, { kind: 'root', path: source, rootId: 'fixture', label: o.label }).ok, true);
  assert.equal(approveProfile(ws, { required: o.required??['test'], advisory: [], networkPolicy: 'offline' }).ok, true);
  const st = status(ws);
  j.codeJob = { mode: 'fix', source: { kind: 'root', rootId: 'fixture' }, staged: { at: st.source.stagedAt, baseFingerprint: st.source.baseFingerprint, files: st.source.files, label: st.source.label }, profile: st.profile, dependencies: st.dependencies, ...(o.targetVersion ? { targetVersion: o.targetVersion } : {}) } as never;
  setJobs(prev => [...prev, j]);
  const kinds: string[] = []; let editRound = 0, step = 0, failedWorker=false;
  setHealTransport(async (path, init) => {
    if (path === 'tool') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await tool(ws, p.name, p.args, { canWrite: p.canWrite, taskId: p.taskId, signal: init?.signal }) }; }
    if (path.startsWith('diff?')) return { ok: true, body: diff(ws) };
    if (path === 'verify') { const p = JSON.parse(String(init?.body)); return { ok: true, body: await verify(ws, { first: p.first, signal: init?.signal }) }; }
    if (path === 'export') { kinds.push('export'); return { ok: true, body: exportZip(ws, JSON.parse(String(init?.body))) }; }
    throw new Error('unexpected contained transport ' + path);
  });
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (_input, init) => {
    const body = JSON.stringify(JSON.parse(String(init?.body))); let text = 'Done.'; let calls: any[] | undefined;
    if (body.includes('ARTIFACT:')) { kinds.push('reviewer'); text = JSON.stringify({ status: 'PASS', detail: 'Offline fixture reviewer: the required profile result and diff satisfy the approved criterion (model judgment substituted).' }); }
    else if (body.includes('acceptanceCriteria') && !kinds.includes('worker')) { kinds.push('plan'); text = JSON.stringify({ tasks: [{ title: 'Implement change', detail: o.goal, role: 'worker', dependsOn: [] }],
      acceptanceCriteria: [{ id: 'AC-goal', statement: 'The fixed copy implements the goal and its required test passes.', evidenceKind: 'content', verification: 'Review the actual changed source and diff against the goal.', required: true, mechanism: 'reviewer' }] }); }
    else if (/crew finished|closing review/i.test(body)) { kinds.push('closing'); text = JSON.stringify({ outcome: 'achieved', summary: 'Required profile passed on the fixed copy.', defects: [], checks: ['test'] }); }
    else { kinds.push('worker');
      if(o.adversary==='transport'&&!failedWorker){failedWorker=true;throw new TypeError('socket disconnected before response');}

      /* Workers read before they edit (the contained tool policy), exactly like a real model turn. */
      const steps = o.edits[Math.min(editRound, o.edits.length - 1)].flatMap(e => [{ name: 'workspace_read', arguments: { path: e.path } }, { name: 'workspace_edit', arguments: e }]);
      if (step < steps.length) { calls = [{ type: 'function_call', id: `e-${editRound}-${step}`, ...steps[step] }]; step++; }
      else { step = 0; editRound++; text = 'Edits applied in the fixed copy.'; } }
    const events: any[] = [{ event_type: 'interaction.created', interaction: { id: `r-${kinds.length}`, status: 'in_progress', model: 'gemini-3.5-flash' } }];
    if (calls) calls.forEach((s, index) => events.push({ event_type: 'step.start', index, step: s }, { event_type: 'step.stop', index }));
    else events.push({ event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text } }, { event_type: 'step.stop', index: 0 });
    events.push({ event_type: 'interaction.completed', interaction: { id: `r-${kinds.length}`, status: calls ? 'requires_action' : 'completed', usage: { total_input_tokens: 100, total_output_tokens: 50 } } });
    return new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), { headers: { 'content-type': 'text/event-stream' } });
  };
  const deps = { runTurn: makeRunRoundtableSpeaker({ geminiKey: 'fixture', mcpServers: [], pendingToolCalls: { current: [] }, xaiPriceFor: () => null } as never), getConnections: () => connections, onSpend: () => {} };
  const J = () => getJobs().find(x => x.id === j.id)!;
  const cleanup = () => { setHealTransport(null); globalThis.fetch = oldFetch; rmSync(dir, { recursive: true, force: true }); };
  return { j, J, ws, source, dir, kinds, deps, cleanup, original: (p: string) => readFileSync(join(source, p), 'utf8') };
}
export async function drive(r: Awaited<ReturnType<typeof rehearse>>) {
  await planJob(r.deps as never, r.j.id); assert.equal(r.J().status, 'planned', JSON.stringify(r.J().planFailure));
  assert.equal(approvePlanRevision(r.j.id), true, 'ONE plan approval');
  await runJob(r.deps as never, r.j.id); await until(() => !isJobBusy(r.j.id), 'rehearsal settled', 20000);
}

