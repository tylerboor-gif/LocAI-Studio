// v6.8.6.2 Gate I — the shared batch wallet. v6.8.8.5 Gate B (rule 19): the batch runner, the Combine plan and the
// "Send N to Model Integration" path are gone (several models are now one Hub job), so the proofs pinned to them are
// retired. What stays is the part of the code that stays: a saved batch job still loads, and its wallet holds recover.
// Fixtures only: no provider, no network, no paid call.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { recoverBatchWalletHolds } from '../../src/utils/hub';
import { admitBudgetRequest, hydrateBudgets, economicSnapshot, type EconomicRequest } from '../../src/utils/durableBudget';
import { acquireJobLease } from '../../src/utils/hubOwnership';
import { provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

await provesAsync({ claim: 'v6862.batch_integration', id: 'v6862.i.batch_wallet_bounds_jobs', evidence: 'production-behavior', sourceRef: 'src/utils/durableBudget.ts admitBudgetRequest (multi-wallet) / src/utils/hub.ts recoverBatchWalletHolds (job-scoped)' }, async () => {
  const batch = { id: 'hub:integration-batch:ib_wallet', ceilingUsd: 2, mode: 'hard' as const };
  const jobA = { id: 'hub:job_wa:job', ceilingUsd: 1 }, jobB = { id: 'hub:job_wb:job', ceilingUsd: 1 }, jobC = { id: 'hub:job_wc:job', ceilingUsd: 1 };
  await hydrateBudgets([batch, jobA, jobB, jobC]);
  const req = (id: string, jobId: string, usd: number): EconomicRequest => ({ id, actionId: id, stage: 'worker', provider: 'openai', model: 'm', state: 'reserved', reservedUsd: usd, knownUsd: 0, createdAt: 1, updatedAt: 1, jobId, executionEpoch: 0 });
  const fits = (ref: { ceilingUsd: number }, snap: { remainingUsd: number }, usd: number) => { if (usd > snap.remainingUsd + 1e-9) throw new Error(`exceeds ${ref.ceilingUsd}`); };
  await admitBudgetRequest([jobA, batch], req('ra', 'job_wa', 0.9), (r, s) => fits(r, s, 0.9));
  await admitBudgetRequest([jobB, batch], req('rb', 'job_wb', 0.9), (r, s) => fits(r, s, 0.9));
  await assert.rejects(admitBudgetRequest([jobC, batch], req('rc', 'job_wc', 0.9), (r, s) => fits(r, s, 0.9)), /exceeds 2/, 'the batch total stops a third job its own $1 would have allowed');
  assert.equal(economicSnapshot(batch).reservedUsd, 1.8);
  const lease = await acquireJobLease('job_wa');
  assert.ok(lease, 'a fresh scheduler for job A holds its durable lease');
  await recoverBatchWalletHolds({ id: 'job_wa', integrationBatch: { batchId: 'ib_wallet', packetId: 'p', batchCeilingUsd: 2 } }, lease!);
  const after = economicSnapshot(batch).requests;
  assert.equal(after.find(r => r.id === 'ra')!.state, 'released', 'a new scheduler recovers its own abandoned hold');
  assert.equal(after.find(r => r.id === 'rb')!.state, 'reserved', '…and never another live job\'s money in the shared wallet');
});

provesStatic({ claim: 'v6862.batch_integration', id: 'v6862.i.batch_wallet_wired', sourceRef: 'src/utils/hub.ts runHubWorkerTurn budgetRefs' }, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /\.\.\.\(job\.integrationBatch\?\[\{id:`hub:integration-batch:\$\{job\.integrationBatch\.batchId\}`,mode:'hard' as const,ceilingUsd:job\.integrationBatch\.batchCeilingUsd\}\]:\[\]\),\n {2}\]\.map\(ref=>/, 'every paid Hub turn of a batch job is admitted against the batch wallet too');
});

finishEvidenceSuite('v6.8.6.2 Gate I — the shared batch wallet (v6.8.8.5 Gate B: the runner is retired)');
