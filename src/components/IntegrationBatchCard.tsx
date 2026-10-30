/* ── IntegrationBatchCard (v6.8.6.2 Gate I) — BATCH MODEL INTEGRATION IN HUB ──
   One compact disclosure per batch at the top of Hub's main column:
     · before approval — the ONE approval card: each model, the per-job hard
       stop (unchanged $1), the batch total, and the concurrency (1–4);
     · while running — one row per model with its state chip and an Open pill;
     · when nothing is left to run — Combine (pure code) → the batch plan,
       with Download and Send to Self-Build (the existing Build From Plan
       intake). Nothing is applied to LocAI automatically.
   The runner (useIntegrationBatchRunner) lives here because the Hub engine
   does: it is mounted once by HubWorkspace. */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import {
  BUILT_IN_JOB_PRESETS, approvePlanRevision, emitHubEvent, getJobs, isJobBusy, logJob, patchJob, planJob, runJob, setJobs,
  type HubEngineDeps, type HubJob, type RolePreset,
} from '../utils/hub';
import {
  BATCH_CONCURRENCY_MAX, BATCH_CONCURRENCY_MIN, approveIntegrationBatch, batchApprovalSummary, batchCrewProblems, batchIdle, batchModelState,
  combineIntegrationBatch, discardIntegrationBatch, dismissIntegrationBatch, integrationBatches, isBatchDriving,
  setBatchConcurrency, subscribeIntegrationBatches, tickIntegrationBatches, type BatchModelState, type IntegrationBatch,
} from '../utils/integrationBatch';
import { listJobFiles } from '../utils/jobFiles';
import { requestHubJob } from '../utils/hubSeed';
import { freezeBuildPlanText, stageBuildPlan } from '../utils/bench/buildPlanIntake';

let snapshot = '';
let cached: IntegrationBatch[] = [];
function readBatches(): IntegrationBatch[] {
  const list = integrationBatches();
  const key = JSON.stringify(list);
  if (key !== snapshot) { snapshot = key; cached = list; }
  return cached;
}
export function useIntegrationBatches(): IntegrationBatch[] {
  return useSyncExternalStore(subscribeIntegrationBatches, readBatches, readBatches);
}

/** Drives approved batches whenever jobs or batches change. Mounted once, by HubWorkspace. */
export function useIntegrationBatchRunner(engine: HubEngineDeps, jobs: HubJob[], ready: boolean, rolePresets: RolePreset[], catalogs: Record<string, Array<{ id: string }>>): void {
  const batches = useIntegrationBatches();
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    if (!ready || !batches.some(b => b.approval && !b.dismissedAt)) return;
    const drives = tickIntegrationBatches({
      getJob: id => getJobs().find(j => j.id === id),
      addJob: job => { setJobs(prev => [...prev, job]); emitHubEvent(job.id, 'job.created', { reason: `from integration batch ${job.integrationBatch?.batchId}` }); },
      markDriven: (jobId, at) => patchJob(jobId, j => ({ integrationBatch: j.integrationBatch ? { ...j.integrationBatch, drivenAt: at } : undefined })),
      isBusy: isJobBusy,
      plan: id => planJob(engine, id),
      approve: approvePlanRevision,
      run: id => runJob(engine, id),
      log: (jobId, text) => logJob(jobId, { kind: 'info', text }),
      rolePresets, catalogs,
    });
    /* A finished drive frees a slot: tick again so the next queued model starts. */
    if (drives.length) void Promise.allSettled(drives).then(() => setPulse(n => n + 1));
  }, [engine, jobs, ready, batches, rolePresets, catalogs, pulse]);
}

const STATE_LABEL: Record<BatchModelState, string> = {
  queued: 'Queued', ready: 'Starting', active: 'Running', complete: 'Complete', 'awaiting-review': 'Awaiting your review',
  failed: 'Failed', blocked: 'Needs your look', stopped: 'Stopped', 'not-started': 'Not started',
};
const usd = (n: number) => `$${n.toFixed(2)}`;

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

interface CardProps { jobs: HubJob[]; onOpenJob: (jobId: string) => void; rolePresets: RolePreset[]; catalogs: Record<string, Array<{ id: string }>> }
function BatchCard({ batch, jobs, onOpenJob, rolePresets, catalogs }: CardProps & { batch: IntegrationBatch }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const states = useMemo(() => batch.models.map(m => {
    const job = m.jobId ? jobs.find(j => j.id === m.jobId) : undefined;
    return batchModelState(m, job, { busy: !!m.jobId && isJobBusy(m.jobId), driving: !!m.jobId && isBatchDriving(m.jobId) });
  }), [batch, jobs]);
  const idle = batch.approval ? batchIdle(states.map(s => s.state)) : false;
  const summary = batchApprovalSummary(batch);
  const crewProblems = batch.approval ? [] : batchCrewProblems(rolePresets, catalogs);
  const act = useCallback(async (fn: () => unknown) => {
    setError(''); setBusy(true);
    try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  }, []);
  const combine = () => act(() => combineIntegrationBatch(batch.id, { getJob: id => getJobs().find(j => j.id === id), listFiles: listJobFiles, isBusy: isJobBusy }));
  const sendToSelfBuild = () => act(async () => {
    const plan = batch.plan!;
    const receipt = await stageBuildPlan(await freezeBuildPlanText(plan.name, plan.markdown), plan.name, plan.markdown);
    const selfBuild = BUILT_IN_JOB_PRESETS.find(p => p.id === 'selfbuild-locai');
    requestHubJob({ name: `Integrate batch ${batch.id}`, goal: selfBuild?.goal ?? '', projectId: '', presetId: 'selfbuild-locai', standalone: true, buildPlan: receipt });
  });
  const head = batch.approval
    ? `Batch integration · ${batch.models.length} model${batch.models.length === 1 ? '' : 's'} · ${states.filter(s => s.state === 'active').length} running`
    : `Approve batch integration · ${batch.models.length} model${batch.models.length === 1 ? '' : 's'} · up to ${usd(summary.totalCeilingUsd)}`;

  return (
    <details className="hub-ibatch" data-integration-batch={batch.id} open={!batch.approval || !batch.plan}>
      <summary className="hub-ibatch-head"><b>{head}</b>{batch.plan && <span className="nm-state" data-ibatch-plan-chip>{batch.plan.qualified} qualified · {batch.plan.excluded} excluded</span>}</summary>
      <ul className="hub-ibatch-list">
        {batch.models.map((m, i) => (
          <li key={m.packetId} className="hub-ibatch-row" data-ibatch-model={m.packetId}>
            <span className="hub-ibatch-model" title={`${m.provider} / ${m.model} · packet ${m.packetId}`}>{m.provider} / <b>{m.model}</b></span>
            {batch.approval
              ? <span className={`nm-state is-${states[i].state}`} data-ibatch-state={states[i].state} title={states[i].reason ?? STATE_LABEL[states[i].state]}>{STATE_LABEL[states[i].state]}</span>
              : <span className="nm-state" data-ibatch-ceiling>hard stop {usd(summary.perJobCeilingUsd)}</span>}
            {m.jobId && <button type="button" className="btn btn-ghost hub-ibatch-open" onClick={() => onOpenJob(m.jobId!)}>Open</button>}
          </li>
        ))}
      </ul>
      <div className="hub-ibatch-foot">
        <label className="hub-ibatch-conc hub-fine" title="How many of this batch's jobs may run at once. Each job still runs one task at a time inside.">
          At once
          <select value={batch.concurrency} onChange={e => void act(() => setBatchConcurrency(batch.id, Number(e.target.value)))} data-ibatch-concurrency>
            {Array.from({ length: BATCH_CONCURRENCY_MAX - BATCH_CONCURRENCY_MIN + 1 }, (_, k) => k + BATCH_CONCURRENCY_MIN).map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {!batch.approval ? (
          <>
            <span className="hub-fine hub-ibatch-terms" data-ibatch-terms>
              One Model Integration job per model: plans with its Lead, approves that plan when it stays inside these limits, and runs it. Each job stops at {usd(summary.perJobCeilingUsd)}; the batch stops at {usd(summary.totalCeilingUsd)}. A plan outside these limits waits for you; the other jobs continue.
            </span>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act(() => discardIntegrationBatch(batch.id))}>Discard</button>
            {crewProblems.length > 0 && <span className="hub-fine hub-ibatch-error" data-ibatch-crew role="status">Connect a model first — {crewProblems.join('; ')}.</span>}
            <button type="button" className="btn btn-primary" disabled={busy || crewProblems.length > 0} data-ibatch-approve onClick={() => void act(() => approveIntegrationBatch(batch.id))}>Approve batch · up to {usd(summary.totalCeilingUsd)}</button>
          </>
        ) : !idle ? (
          <span className="hub-fine hub-ibatch-terms">Each job stops at {usd(batch.approval.perJobCeilingUsd)}; the batch stops at {usd(batch.approval.totalCeilingUsd)}. Combine runs when nothing is left to run.</span>
        ) : !batch.plan ? (
          <>
            <span className="hub-fine hub-ibatch-terms">Nothing left to run. Combine writes one plan from every job's contract and notes (code only, no model).</span>
            <button type="button" className="btn btn-primary" disabled={busy} data-ibatch-combine onClick={() => void combine()}>Combine</button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void act(() => dismissIntegrationBatch(batch.id))}>Hide</button>
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => void combine()} title="Re-run Combine (deterministic) after you settle a job">Combine again</button>
            <button type="button" className="btn btn-ghost" onClick={() => download(batch.plan!.name, batch.plan!.markdown)}>Download plan</button>
            <button type="button" className="btn btn-primary" disabled={busy || !batch.plan.qualified} data-ibatch-selfbuild onClick={() => void sendToSelfBuild()}
              title={batch.plan.qualified ? 'Open Build LocAI from Plan with this plan attached. You still choose the source, review the plan and approve the run.' : 'No model qualified, so there is nothing to build.'}>Send to Self-Build</button>
          </>
        )}
        {error && <span className="hub-fine hub-ibatch-error" role="alert">{error}</span>}
      </div>
      {batch.plan && (
        <details className="hub-ibatch-plan">
          <summary className="hub-fine">{batch.plan.name}</summary>
          <pre data-ibatch-plan>{batch.plan.markdown}</pre>
        </details>
      )}
    </details>
  );
}

export function IntegrationBatchCards(props: CardProps) {
  const batches = useIntegrationBatches().filter(b => !b.dismissedAt);
  if (!batches.length) return null;
  return <div className="hub-ibatches" data-integration-batches>{batches.map(b => <BatchCard key={b.id} batch={b} {...props} />)}</div>;
}
