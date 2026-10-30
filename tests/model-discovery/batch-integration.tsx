// v6.8.6.2 Gate I — batch model integration. Fixtures only: no provider, no
// network, no paid call. The Hub engine is replaced by fixture ops; every other
// path (packets, preset, job build, pacing, Combine, Self-Build intake, durable
// budget) is production code.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { recordRawCatalog, pendingDiscoveries, packetFor, __resetDiscoveriesForTests } from '../../src/utils/modelDiscovery';
import { NewModelsIndicator } from '../../src/components/NewModelsIndicator';
import { BUILT_IN_JOB_PRESETS, BUILT_IN_ROLE_PRESETS, recoverBatchWalletHolds, type HubJob } from '../../src/utils/hub';
import {
  prepareIntegrationBatch, approveIntegrationBatch, batchApprovalSummary, buildBatchJob, setBatchConcurrency, integrationBatch,
  tickIntegrationBatches, batchModelState, batchSchedule, combineIntegrationBatch, batchScopeProblem, discardIntegrationBatch,
  __resetIntegrationBatchesForTests, type BatchRunnerOps, type IntegrationBatch,
} from '../../src/utils/integrationBatch';
import { combineIntegrationBatchPlan } from '../../src/utils/integrationBatchPlan';
import { fixtureInput } from './golden/integration-batch-fixture';
import { freezeBuildPlanText } from '../../src/utils/bench/buildPlanIntake';
import { parseBuildPlanClaims, verifyParserCompleteness } from '../../src/utils/bench/planClaims';
import { admitBudgetRequest, hydrateBudgets, economicSnapshot, type EconomicRequest } from '../../src/utils/durableBudget';
import { acquireJobLease } from '../../src/utils/hubOwnership';
import { proves, provesAsync, provesStatic, finishEvidenceSuite } from '../support/evidence';

const CATALOGS = { anthropic: [{ id: 'claude-sonnet-5' }], gemini: [{ id: 'gemini-3.8-flash' }], gpt: [{ id: 'gpt-6.1-sol' }], kimi: [{ id: 'kimi-k2.6' }] };
const fresh = () => { __resetDiscoveriesForTests(); __resetIntegrationBatchesForTests(); };
const discovered = (ids: string[]) => { recordRawCatalog('openai', ids, { now: 10 }); return pendingDiscoveries(); };

/** Fixture Hub engine: jobs in memory; plan/approve/run mutate them like the real phases do. */
function fixtureOps(opts: { failPlan?: (job: HubJob) => boolean; holdRun?: boolean } = {}) {
  const jobs = new Map<string, HubJob>();
  const gates = new Map<string, () => void>();
  let releasedAll = false;
  const releaseAll = () => { releasedAll = true; for (const g of gates.values()) g(); };
  const log: Array<[string, string]> = [];
  const calls = { plan: 0, approve: 0, run: 0 };
  const set = (id: string, patch: Partial<HubJob>) => jobs.set(id, { ...jobs.get(id)!, ...patch });
  const ops: BatchRunnerOps = {
    getJob: id => jobs.get(id), addJob: j => { jobs.set(j.id, j); }, isBusy: () => false,
    markDriven: (id, at) => set(id, { integrationBatch: { ...jobs.get(id)!.integrationBatch!, drivenAt: at } }),
    plan: async id => {
      calls.plan++;
      if (opts.failPlan?.(jobs.get(id)!)) throw new Error('Fixture planning failed.');
      set(id, { status: 'planned', tasks: [{ id: 't1', title: 'Qualify', detail: '', roleId: jobs.get(id)!.roles[0].id, status: 'todo', dependsOn: [], createdBy: 'lead', order: 0, spendUsd: 0 } as HubJob['tasks'][number]] });
    },
    approve: id => { calls.approve++; set(id, { consentAt: 1 }); return true; },
    run: async id => {
      calls.run++;
      if (opts.holdRun && !releasedAll) await new Promise<void>(resolve => gates.set(id, resolve));
      set(id, { status: 'done', tasks: jobs.get(id)!.tasks.map(t => ({ ...t, status: 'done' as const })) });
    },
    log: (id, text) => { log.push([id, text]); },
    rolePresets: BUILT_IN_ROLE_PRESETS, catalogs: CATALOGS, now: () => 1000,
  };
  return { ops, jobs, gates, log, calls, releaseAll };
}
const statesOf = (b: IntegrationBatch, jobs: Map<string, HubJob>) => b.models.map(m => batchModelState(m, m.jobId ? jobs.get(m.jobId) : undefined).state);

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.multi_select', evidence: 'production-mount', sourceRef: 'src/components/NewModelsIndicator.tsx nm-select / Learn & Integrate selected → prepareIntegrationBatch' }, async () => {
  fresh();
  discovered(['gpt-terra-6.1', 'gpt-terra-6.1-mini', 'gpt-image-9']);
  const got: IntegrationBatch[] = [];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onRoute={() => {}} onBatch={b => got.push(b)} />); });
  await act(async () => { r.root.findByProps({ 'aria-haspopup': 'dialog' }).props.onClick(); });
  const boxes = () => r.root.findAll(n => n.type === 'input' && n.props['data-nm-select']);
  assert.deepEqual(boxes().map(b => b.props['data-nm-select']).sort(), ['openai:gpt-terra-6.1', 'openai:gpt-terra-6.1-mini'], 'only Hub (chat) candidates can be ticked; the image model cannot');
  assert.equal(r.root.findAll(n => n.props['data-learn-selected']).length, 0, 'no batch action until something is selected');
  await act(async () => { for (const b of boxes()) b.props.onChange(); });
  assert.ok(boxes().every(b => b.props.checked), 'selection state is reflected on the cards');
  const learn = r.root.findAll(n => n.type === 'button' && n.props['data-learn'] === 'openai:gpt-terra-6.1')[0];
  assert.match(String(learn.props.className), /btn-ghost/, 'one primary action: per-card Learn & Integrate steps back while a selection exists');
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-learn-selected'])[0].props.onClick(); });
  assert.equal(got.length, 1, 'one batch for the whole selection');
  assert.deepEqual(got[0].models.map(m => m.model).sort(), ['gpt-terra-6.1', 'gpt-terra-6.1-mini']);
  assert.equal(got[0].approval, undefined, 'nothing is approved by selecting');
  await act(async () => { r.unmount(); });
});

proves({ claim: 'models.batch_integration', id: 'v6862.i.packet_per_model', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatch.ts prepareIntegrationBatch → learnAndIntegrate' }, () => {
  fresh();
  const ds = discovered(['gpt-terra-6.1', 'kimi-3.1-pro-x']);
  const b = prepareIntegrationBatch([...ds, ds[0]]);
  assert.equal(b.models.length, 2, 'a model selected twice still gets one packet and one job');
  for (const m of b.models) assert.equal(packetFor('openai', m.model)?.id, m.packetId, 'each model keeps its OWN packet');
  assert.equal(new Set(b.models.map(m => m.packetId)).size, 2, 'packets never merge');
  assert.throws(() => prepareIntegrationBatch([{ provider: 'openai', model: 'gpt-image-9', firstSeenAt: 1, modelClass: 'image' }]), /Not a Hub candidate/);
  assert.throws(() => prepareIntegrationBatch([]), /Select at least one/);
  discardIntegrationBatch(b.id);
  assert.equal(integrationBatch(b.id), undefined, 'an unapproved batch is only a proposal');
});

proves({ claim: 'models.batch_integration', id: 'v6862.i.one_approval_totals', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatch.ts batchApprovalSummary / approveIntegrationBatch / buildBatchJob' }, () => {
  fresh();
  const b = prepareIntegrationBatch(discovered(['gpt-terra-6.1', 'gpt-terra-6.1-mini', 'gpt-terra-6.1-nano']));
  const preset = BUILT_IN_JOB_PRESETS.find(p => p.id === 'model-integration')!;
  assert.equal(preset.settings?.jobCeilingUsd, 1, 'the preset ceiling is unchanged');
  assert.equal(preset.settings?.maxParallel, 1);
  const s = batchApprovalSummary(b);
  assert.equal(s.lines.length, 3, 'the one card lists each model');
  assert.equal(s.perJobCeilingUsd, 1);
  assert.equal(s.totalCeilingUsd, 3, 'batch total = per-job ceiling × models');
  assert.equal(s.concurrency, 3, 'default concurrency 3');
  assert.equal(setBatchConcurrency(b.id, 9).concurrency, 4, 'owner-adjustable, clamped to 1–4');
  assert.equal(setBatchConcurrency(b.id, 0).concurrency, 1);
  setBatchConcurrency(b.id, 3);
  assert.throws(() => buildBatchJob(b, b.models[0], packetFor('openai', b.models[0].model)!, BUILT_IN_ROLE_PRESETS, CATALOGS), /not approved/, 'no job before the approval');
  const ok = approveIntegrationBatch(b.id, 500);
  assert.deepEqual([ok.approval!.perJobCeilingUsd, ok.approval!.totalCeilingUsd, ok.approval!.approvedAt], [1, 3, 500]);
  const job = buildBatchJob(ok, ok.models[0], packetFor('openai', ok.models[0].model)!, BUILT_IN_ROLE_PRESETS, CATALOGS);
  assert.equal(job.settings.jobCeilingUsd, 1);
  assert.equal(job.settings.maxParallel, 1, 'each job keeps maxParallel 1 internally');
  assert.equal(job.settings.spendPosture?.mode, 'hard', 'a hard stop, not the Advisory composer default');
  assert.equal(job.settings.allowUnknownSpend, false);
  assert.deepEqual(job.integrationBatch, { batchId: b.id, packetId: ok.models[0].packetId, batchCeilingUsd: 3 });
  assert.deepEqual(job.roles.map(r => r.name), preset.crew, 'the preset crew, as the composer builds it');
  assert.ok(job.roles.every(r => r.model), 'every seat has a model from the catalogs');
  assert.match(job.goal, /MODEL QUALIFICATION PACKET/);
  assert.equal(job.settings.output, 'job');
  assert.equal(batchScopeProblem(ok, job), undefined, 'the job is inside the approved scope');
  assert.match(batchScopeProblem(ok, { ...job, settings: { ...job.settings, jobCeilingUsd: 5 } })!, /not the approved \$1\.00/);
  assert.match(batchScopeProblem(ok, { ...job, settings: { ...job.settings, allowUnknownSpend: true } })!, /Unknown-price/);
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.concurrency_limit', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatch.ts tickIntegrationBatches / batchSchedule / driveBatchJob' }, async () => {
  fresh();
  const b0 = prepareIntegrationBatch(discovered(['m-a', 'm-b', 'm-c', 'm-d', 'm-e'].map(x => `gpt-terra-${x}`)));
  assert.deepEqual(batchSchedule(b0, ['queued', 'queued']), [], 'nothing starts before approval');
  approveIntegrationBatch(b0.id);
  const f = fixtureOps({ holdRun: true });
  const first = tickIntegrationBatches(f.ops);
  assert.equal(first.length, 3, 'three start at the default concurrency');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(tickIntegrationBatches(f.ops).length, 0, 'a full batch starts nothing more');
  let b = integrationBatch(b0.id)!;
  assert.equal(b.models.filter(m => m.jobId).length, 3, 'jobs are created only as slots open');
  assert.equal(f.calls.run, 3);
  f.gates.get(b.models[0].jobId!)!();
  await first[0];
  const next = tickIntegrationBatches(f.ops);
  assert.equal(next.length, 1, 'a settled job frees exactly one slot');
  f.releaseAll();
  await Promise.all([...first, ...next]);
  for (let pass = 0; pass < 10; pass++) { const more = tickIntegrationBatches(f.ops); if (!more.length) break; await Promise.all(more); }
  b = integrationBatch(b0.id)!;
  assert.deepEqual(statesOf(b, f.jobs), ['complete', 'complete', 'complete', 'complete', 'complete']);
  assert.equal(f.calls.plan, 5);
  assert.equal(f.calls.approve, 5, 'each plan approved under the one batch approval');
  assert.ok(f.log.every(([, t]) => !/not approved/.test(t)));
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.failing_job_isolated', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatch.ts driveBatchJob (errors stay with the job) / batchModelState' }, async () => {
  fresh();
  const b0 = prepareIntegrationBatch(discovered(['gpt-terra-bad', 'gpt-terra-good-1', 'gpt-terra-good-2']));
  approveIntegrationBatch(b0.id);
  const f = fixtureOps({ failPlan: j => /bad/.test(j.name) });
  await Promise.all(tickIntegrationBatches(f.ops));
  const b = integrationBatch(b0.id)!;
  const states = statesOf(b, f.jobs);
  assert.deepEqual(states, ['blocked', 'complete', 'complete'], 'the failing job blocks only itself');
  assert.ok(f.log.some(([, t]) => /Fixture planning failed\. The rest of the batch continues\./.test(t)));
  assert.equal(tickIntegrationBatches(f.ops).length, 0, 'never an automatic paid retry of a driven job');
  const bad = f.jobs.get(b.models[0].jobId!)!;
  assert.match(batchModelState(b.models[0], bad).reason!, /needs your look/);
});

const GOLDEN = 'tests/model-discovery/golden/integration-batch-plan.md';

proves({ claim: 'models.batch_integration', id: 'v6862.i.combine_deterministic_golden', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatchPlan.ts combineIntegrationBatchPlan' }, () => {
  const a = combineIntegrationBatchPlan(fixtureInput());
  const shuffled = fixtureInput(); shuffled.models.reverse();
  assert.equal(combineIntegrationBatchPlan(shuffled).markdown, a.markdown, 'input order does not change a byte');
  assert.equal(a.markdown, readFileSync(GOLDEN, 'utf8'), 'golden file');
  assert.deepEqual(a.qualified.map(e => e.model), ['kimi-3.1-pro', 'gpt-terra-6.1'], 'sections sorted by provider, then model');
});

proves({ claim: 'models.batch_integration', id: 'v6862.i.excluded_section', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatchPlan.ts batchPlanEntry / Excluded' }, () => {
  const plan = combineIntegrationBatchPlan(fixtureInput());
  assert.deepEqual(plan.excluded.map(e => [e.model, e.reason]), [
    ['gemini-4-carbon', 'Job is waiting provider setup and needs your look in Hub.'],
    ['kimi-3.1-code', 'exact-contract.json is not valid JSON.'],
  ]);
  const excluded = plan.markdown.split('## Excluded')[1].split('## Claims')[0];
  assert.match(excluded, /gemini-4-carbon\*\* — Job is waiting provider setup.*\n {2}Unknowns: limits\.context \(Unknown in the packet\); pricing\.input/);
  assert.match(excluded, /kimi-3\.1-code\*\* — exact-contract\.json is not valid JSON/);
  const review = combineIntegrationBatchPlan({ ...fixtureInput(), models: [{ ...fixtureInput().models[0], settlement: 'awaiting-review' }] });
  assert.match(review.excluded[0].reason!, /awaiting your review/, 'unaccepted output is never qualified');
  assert.match(review.markdown, /No model in this batch qualified/);
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.self_build_accepts_plan', evidence: 'production-behavior', sourceRef: 'src/utils/bench/buildPlanIntake.ts freezeBuildPlanText (the Build From Plan attach path)' }, async () => {
  const plan = combineIntegrationBatchPlan(fixtureInput());
  assert.deepEqual(verifyParserCompleteness(plan.markdown, parseBuildPlanClaims(plan.markdown)), [], 'quoted job notes cannot add a second appendix or an owner checklist');
  const receipt = await freezeBuildPlanText(plan.name, plan.markdown);
  assert.equal(receipt.claims.length, 14, 'seven checklist claims per qualified model');
  assert.ok(receipt.claims.every(c => c.required), 'every integration claim is required');
  assert.ok(!receipt.claims.some(c => c.id === 'injected.claim'), 'an injected claim inside job notes is not parsed');
  assert.ok(receipt.buildManifest && receipt.sha256.length === 64);
  const none = combineIntegrationBatchPlan({ ...fixtureInput(), models: [fixtureInput().models[2]] });
  const empty = await freezeBuildPlanText(none.name, none.markdown);
  assert.deepEqual(empty.claims.map(c => [c.id, c.required]), [['integration.batch.nothing_qualified', false]], 'an all-excluded batch still yields a parseable, honest plan');
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.combine_from_jobs', evidence: 'production-behavior', sourceRef: 'src/utils/integrationBatch.ts combineIntegrationBatch' }, async () => {
  fresh();
  const b0 = prepareIntegrationBatch(discovered(['gpt-terra-x', 'gpt-terra-y']));
  approveIntegrationBatch(b0.id);
  const f = fixtureOps({ failPlan: j => /terra-y/.test(j.name) });
  await Promise.all(tickIntegrationBatches(f.ops));
  const files = { name: 'exact-contract.json', text: '{"model":"gpt-terra-x"}' };
  const plan = await combineIntegrationBatch(b0.id, { getJob: id => f.jobs.get(id), listFiles: async () => [files, { name: 'integration-notes.md', text: 'ok' }], now: () => 7 });
  assert.deepEqual([plan.qualified.map(e => e.model), plan.excluded.map(e => e.model)], [['gpt-terra-x'], ['gpt-terra-y']]);
  assert.deepEqual(integrationBatch(b0.id)!.plan, { name: 'INTEGRATION_BATCH_PLAN.md', markdown: plan.markdown, combinedAt: 7, qualified: 1, excluded: 1 }, 'the plan is kept on the batch as its Hub artifact');
  const pending = prepareIntegrationBatch(discovered(['gpt-terra-z']));
  approveIntegrationBatch(pending.id);
  await assert.rejects(combineIntegrationBatch(pending.id, { getJob: () => undefined, listFiles: async () => [] }), /still has jobs to run/, 'Combine waits until nothing is left to run');
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.batch_wallet_bounds_jobs', evidence: 'production-behavior', sourceRef: 'src/utils/durableBudget.ts admitBudgetRequest (multi-wallet) / src/utils/hub.ts recoverBatchWalletHolds (job-scoped)' }, async () => {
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

provesStatic({ claim: 'models.batch_integration', id: 'v6862.i.batch_wallet_wired', sourceRef: 'src/utils/hub.ts runHubWorkerTurn budgetRefs' }, () => {
  const hub = readFileSync('src/utils/hub.ts', 'utf8');
  assert.match(hub, /\.\.\.\(job\.integrationBatch\?\[\{id:`hub:integration-batch:\$\{job\.integrationBatch\.batchId\}`,mode:'hard' as const,ceilingUsd:job\.integrationBatch\.batchCeilingUsd\}\]:\[\]\),\n {2}\]\.map\(ref=>/, 'every paid Hub turn of a batch job is admitted against the batch wallet too');
});

await provesAsync({ claim: 'models.batch_integration', id: 'v6862.i.single_model_flow_unchanged', evidence: 'production-mount', sourceRef: 'src/components/NewModelsIndicator.tsx (no onBatch) → Learn & Integrate → onRoute' }, async () => {
  fresh();
  discovered(['gpt-terra-solo']);
  const routed: string[] = [];
  let r!: TestRenderer.ReactTestRenderer;
  await act(async () => { r = TestRenderer.create(<NewModelsIndicator onRoute={(s, p) => routed.push(`${s}:${p.model}`)} />); });
  await act(async () => { r.root.findByProps({ 'aria-haspopup': 'dialog' }).props.onClick(); });
  assert.equal(r.root.findAll(n => n.type === 'input' && n.props['data-nm-select']).length, 0, 'no checkboxes without a batch handler');
  const learn = r.root.findAll(n => n.type === 'button' && n.props['data-learn'] === 'openai:gpt-terra-solo')[0];
  assert.match(String(learn.props.className), /btn-primary/);
  await act(async () => { learn.props.onClick(); });
  await act(async () => { r.root.findAll(n => n.type === 'button' && n.props['data-route'] === 'hub')[0].props.onClick(); });
  assert.deepEqual(routed, ['hub:gpt-terra-solo']);
  assert.equal(packetFor('openai', 'gpt-terra-solo')!.routedTo.length, 0, 'routing is the App\'s job, exactly as before');
  await act(async () => { r.unmount(); });
});

finishEvidenceSuite('v6.8.6.2 Gate I — batch model integration');
