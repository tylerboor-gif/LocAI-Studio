// v6.8.8.5 session 2, Gate R (R4): the tools each turn was offered and used, kept and exported.
// Cause (Ty, 12-02): "how do I see what tools are enabled for them?" Gate A recorded each writer turn's tools (writerTurns) and nothing
// exported them; no turn recorded what it was offered. Now each turn records {offered, used} on its task (turnTools), each ledger row of
// the turn carries `toolsOffered`, and the diagnostics export carries both. Unit level, $0. The turn that records them runs in the
// rehearsal (v6885-gate-l-rehearsal.ts, the Gate R case); here the export and the ledger row are proved at their own seams.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { ensureJobsLoaded, setJobs, newJob, type HubJob, type HubTask } from '../../src/utils/hub';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { recordLedger, getLedger, ensureLedgerLoaded } from '../../src/utils/ledger';
import { readLedgerHotTail } from '../../src/utils/ledgerHistory';
import { idbGetStrict } from '../../src/utils/idb';
import { newDefaultPosture } from '../../src/utils/spendPosture';
import { role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

await ensureJobsLoaded(); setJobs([]);
const claim = undefined as never;
const ID = (s: string) => `v6885.r4.${s}`;
const T0 = Date.UTC(2026, 11, 2, 15, 0);

const task = (id: string, over: Partial<HubTask> = {}): HubTask => ({ id, title: id, detail: 'Do it.', roleId: 'w', status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0, ...over });
const WRITER_OFFERED = ['workspace_read', 'workspace_search', 'workspace_edit', 'workspace_write', 'workspace_diff', 'check_my_work', 'ask_owner'];
const TURNS = [
  { at: T0 + 1000, roleId: 'w', model: 'gpt-6.1-sol', kind: 'worker', offered: WRITER_OFFERED, used: ['workspace_read', 'workspace_edit'], ok: true },
  { at: T0 + 900_000, roleId: 'w', model: 'gpt-6.1-sol', kind: 'worker', offered: WRITER_OFFERED, used: [], ok: false },
];
const WRITER_TURNS = [{ at: T0 + 1000, tools: ['workspace_read', 'workspace_edit'], grant: 'locai/job-job_mx6nj1lw_072l', stagedCommit: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', changedFiles: 1 }];

await provesAsync({ claim, id: ID('diagnostics_export_carries_turn_tools_and_writer_turns'), evidence: 'production-behavior', sourceRef: 'hubDiagnostics.exportHubDiagnostics (tasks: turnTools, writerTurns)' }, async () => {
  const j: HubJob = { ...newJob('Integrate gemini-4-neon', '', 'Integrate gemini-4-neon.', { output: 'job', maxParallel: 1, reviewPolicy: 'final-output', jobCeilingUsd: 5, spendPosture: newDefaultPosture(5) } as never), id: 'r4-export',
    roles: [role('lead', 'anthropic', 'claude-sonnet-5-5', { kind: 'lead', name: 'Lead' }), role('w', 'gpt', 'gpt-6.1-sol', { name: 'Writer' })],
    tasks: [task('A', { status: 'review', turnTools: TURNS, writerTurns: WRITER_TURNS }), task('B')] };
  setJobs([j]);
  const d = JSON.parse(exportHubDiagnostics('r4-export')) as { tasks: Array<{ id: string; turnTools?: typeof TURNS; writerTurns?: typeof WRITER_TURNS }> };
  const a = d.tasks.find(t => t.id === 'A')!, b = d.tasks.find(t => t.id === 'B')!;
  assert.deepEqual(a.turnTools, TURNS, 'the export carries each turn\'s offered and used tools, in order, with the ok flag');
  assert.deepEqual(a.writerTurns, WRITER_TURNS, 'and each writer turn (tools, grant, staged commit, changed files), recorded by Gate A and never exported before');
  assert.equal(b.turnTools, undefined); assert.equal(b.writerTurns, undefined, 'a task with none exports none');
  assert.deepEqual(Object.keys(a.turnTools![0]).sort(), ['at', 'kind', 'model', 'offered', 'ok', 'roleId', 'used'], 'a turn\'s record is these seven fields and nothing else');
  setJobs([]);
});

await provesAsync({ claim, id: ID('a_ledger_row_keeps_the_tools_its_turn_offered_through_storage'), evidence: 'production-behavior', sourceRef: 'ledger.recordLedger (LedgerRow.toolsOffered) → idb ledger: key → ledgerHistory.readLedgerHotTail' }, async () => {
  await ensureLedgerLoaded();
  recordLedger({ at: T0 + 5, space: 'hub', provider: 'gpt', model: 'gpt-6.1-sol', usd: 0.0123, jobId: 'r4-ledger', roleId: 'w', taskId: 'A', operation: 'worker', toolsOffered: WRITER_OFFERED, note: 'A' });
  recordLedger({ at: T0 + 6, space: 'hub', provider: 'gpt', model: 'gpt-6.1-sol', usd: 0.0021, jobId: 'r4-ledger', roleId: 'w', taskId: 'A', operation: 'verifier', note: 'A' });
  const mine = getLedger().filter(r => r.jobId === 'r4-ledger');
  assert.equal(mine.length, 2);
  const withTools = mine.find(r => r.operation === 'worker')!, without = mine.find(r => r.operation === 'verifier')!;
  assert.deepEqual(withTools.toolsOffered, WRITER_OFFERED, 'the row in memory has the tools its turn offered');
  assert.equal(without.toolsOffered, undefined, 'a row of a turn that recorded none has none (older rows load unchanged)');
  /* the row as it is stored, and as it is read back on the next start */
  const stored = JSON.parse(String(await idbGetStrict(`ledger:${withTools.id}`))) as { toolsOffered?: string[] };
  assert.deepEqual(stored.toolsOffered, WRITER_OFFERED, 'the stored row (the JSON in the ledger: key) carries toolsOffered');
  const back = (await readLedgerHotTail()).find(r => r.id === withTools.id);
  assert.deepEqual(back?.toolsOffered, WRITER_OFFERED, 'read back on the next start, it still names the tools');
});

finishEvidenceSuite('v6885-gate-r-tools');
