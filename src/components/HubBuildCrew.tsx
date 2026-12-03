import {jobSpendTruth,spendTruthLabel,attemptSpendTruth} from '../utils/hubSpendTruth';
// ── HubBuildCrew.tsx (v6.6.4 §18/§19) — small Build Crew surfaces ───────────
// Existing Hub chrome only: a right-siderail section, compact task badges and
// an inspection drawer. No new board, no new workflow editor.
import { useEffect, useState } from 'react';
import { jobActivity, deriveJobPhase, fileAuthorityOf } from '../utils/hub';
import { patchJob, runJob, resumeTaskWith, returnJobToPlan, evaluateHubReplacements, recoveryCoverageFor, isJobBusy, rememberHubCatalogs, tryAutoFailover, reconcileWorkspaceCheckpoint, type HubJob, type HubEngineDeps } from '../utils/hub';
import { buildCrewOf, effectiveFailover, getJobs, outputSettledIn } from '../utils/hub';
import {
  loadLedger, peekLedger, reclaimStaleLeases, resumableTasks, saveLedger, subscribeLedgers, latestAttempt,
  type JobLedger, type TaskLedger,
} from '../utils/buildLedger';
import { attemptSummary, resumeContinuityReason, type ReplacementCandidate } from '../utils/buildCrew';
import { PRISTINE_WORKSPACE_FINGERPRINT } from '../utils/hubCodeJob';
import { fmtUsd } from '../utils/hubCost';
import { HubSheet } from './HubMissionControlUI';
import { Segmented } from './ui';

const ago = (at?: number) => {
  if (!at) return 'never';
  const s = Math.max(0, Math.round((Date.now() - at) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.round(s / 60)}m ago` : `${Math.round(s / 3600)}h ago`;
};

const LEASE_LABEL: Record<string, string> = {
  available: 'not started', leased: 'active', paused: 'interrupted', stale: 'stale lease', completed: 'complete', blocked: 'blocked',
};

/** A compact state badge for a task row. */
const RECOVERY_POLICY_HELP = "Ask me pauses for your choice. Cost-aware failover selects an eligible connected worker using capability, containment and remaining spend authority. Unknown exposure uses existing approved authority; new authority is requested only when absent.";

export function WorkerBadge({ ledger, taskId }: { ledger: JobLedger | null; taskId: string }) {
  const t = ledger?.tasks[taskId];
  if (!t || t.attempts.length === 0) return null;
  const last = latestAttempt(t);
  const resumed = t.attempts.length > 1;
  const state = t.lease.state;
  if (state === 'completed' && !resumed) return null;
  return (
    <span className={`crew-badge s-${state}`} title={t.attempts.map(attemptSummary).join('\n')}>
      {state === 'leased' ? 'active' : state === 'paused' || state === 'stale' ? `interrupted · ${last?.interruption ?? 'worker'}` : resumed ? `resumed ×${t.attempts.length}` : LEASE_LABEL[state]}
    </span>
  );
}

/**
 * v6.6.6.6 Gate H1 — the Build Crew line consumes the CANONICAL lifecycle, not
 * a lease flag. A ledger lease can stay `leased` after a job settles Blocked,
 * repair-exhausted or Review Required; that must never read as "Working".
 * "Working" requires a live attempt for that task right now.
 */
export function crewStatusLine(job: HubJob, active: { taskId: string; title: string; model?: string } | undefined, waiting: number): string {
  const { live, ciWait } = jobActivity(job.id);
  /* Gate 0.4: waiting on the CI Mac is said as that. */
  if (ciWait && !live.length) return `Waiting on your CI Mac: ${job.tasks.find(t => t.id === ciWait.taskId)?.title ?? 'the change'} · commit ${ciWait.sha.slice(0, 7)}${ciWait.runId ? ` · run ${ciWait.runId}` : ''}`;
  const liveActive = active && isJobBusy(job.id) && live.some(a => a.taskId === active.taskId);
  if (liveActive) return `Working: ${active!.title} · ${active!.model ?? 'worker'}`;
  if (live.length && isJobBusy(job.id)) return `Working: ${job.tasks.find(t => t.id === live[0].taskId)?.title ?? 'a task'} · ${live[0].model}`;
  const phase = deriveJobPhase(job);
  if(['recovering','waiting-authority','waiting-owner','waiting-provider-setup','waiting-spend','paused-safely','blocked-product-defect'].includes(phase))return `Paused safely — ${job.tasks.find(t=>t.holdpoint)?.holdpoint?.reason??'checkpoint retained'}`;
  if (phase === 'blocked') {
    const b = job.tasks.find(t => t.status === 'blocked');
    return `No worker active — blocked${b ? `: ${b.title}${b.finalOutcome === 'blocked' || /repair/i.test(b.note ?? '') ? ' (repairs exhausted)' : ''}` : ''}.`;
  }
  if (phase === 'review-required') return 'No worker active — the closing review requires your decision.';
  if (phase === 'needs-review') return 'No worker active — work is waiting for your review.';
  if (phase === 'complete') return 'No worker active — all work settled.';
  if (phase === 'stopped') return job.ownerStoppedAt ? 'No worker active — stopped by you.' : 'No worker active — paused.';
  return waiting ? `${waiting} task(s) waiting for a worker` : 'No worker active.';
}

/* v6.8.7.5 Gate 3 — segmented buttons, not a dropdown (Build crew now sits in the Job settings sheet). */
function RecoveryPolicyChoice({ job, policy }: { job: HubJob; policy: string }) {
  type P = 'ask' | 'resume-same' | 'cost-aware' | 'auto-same-or-cheaper';
  const tabs: Array<{ id: P; label: string }> = [{ id: 'ask', label: 'Ask me' }, { id: 'resume-same', label: 'Resume same worker' }, { id: 'cost-aware', label: 'Cost-aware failover' }];
  if (policy === 'auto-same-or-cheaper') tabs.push({ id: 'auto-same-or-cheaper', label: 'Legacy policy (normalized to Cost-aware)' });
  return <Segmented<P> label="If a worker stops" tabs={tabs} value={policy as P} onChange={v => { if (v !== 'auto-same-or-cheaper') patchJob(job.id, j => ({ settings: { ...j.settings, buildCrew: { ...buildCrewOf(j.settings), recoveryPolicy: v } } })); }} />;
}

export function BuildCrewPanel({ job, engine, catalogs, connections }: {
  job: HubJob;
  engine: HubEngineDeps;
  catalogs: Record<string, Array<{ id: string }>>;
  connections: Array<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
}) {
  const [, force] = useState(0);
  const [ledger, setLedger] = useState<JobLedger | null>(() => peekLedger(job.id));
  const [resumeFor, setResumeFor] = useState<TaskLedger | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [notice, setNotice] = useState('');
  const [busyReconcile, setBusyReconcile] = useState(false);
  useEffect(() => subscribeLedgers(() => { setLedger(peekLedger(job.id)); force(n => n + 1); }), [job.id]);
  useEffect(() => { rememberHubCatalogs(catalogs); }, [catalogs]);
  useEffect(() => {
    let live = true;
    void loadLedger(job.id).then(async l => {
      if (!live) return;
      if (!isJobBusy(job.id)) {
        const reclaimed = reclaimStaleLeases(job.id, Date.now(), outputSettledIn(getJobs().find(x => x.id === job.id) ?? job));
        if (reclaimed.length) await saveLedger(job.id);
      }
      setLedger(peekLedger(job.id) ?? l);
      /* §13.3 — active, not merely preferred: the master gates the behaviour. */
      if (live && effectiveFailover(job.settings) !== 'ask' && !isJobBusy(job.id)) {
        const result = await tryAutoFailover(engine, job.id, catalogs);
        if (live) setNotice(result.reason);
      }
    });
    const tick = window.setInterval(() => {
      if (isJobBusy(job.id)) return;
      const reclaimed = reclaimStaleLeases(job.id, Date.now(), outputSettledIn(getJobs().find(x => x.id === job.id) ?? job));
      if (reclaimed.length) void saveLedger(job.id);
    }, 15_000);
    return () => { live = false; window.clearInterval(tick); };
  }, [job.id, job.settings.failover, job.settings.buildCrew, engine, catalogs]);

  const waiting = resumableTasks(job.id);
  const active = Object.values(ledger?.tasks ?? {}).find(t => t.lease.state === 'leased');
  const policy = effectiveFailover(job.settings);
  if (!ledger || (!ledger.tasks || Object.keys(ledger.tasks).length === 0)) {
    return (
      <div className="crew-panel">
        <div className="hub-kicker">Build Crew</div>
        <span className="hub-fine">Work becomes resumable once this job runs: each task gets a worker lease, durable checkpoints and attempt history.</span>
        <div className="hub-rail-row" title={RECOVERY_POLICY_HELP}><span>If a worker stops</span>
          <RecoveryPolicyChoice job={job} policy={policy} />
        </div>
      </div>
    );
  }
  return (
    <div className="crew-panel">
      <div className="hub-kicker">Build Crew</div>
      <div className="hub-fine">
        {crewStatusLine(job, active, waiting.length)}
        {' · '}lease {LEASE_LABEL[active?.lease.state ?? waiting[0]?.lease.state ?? 'available']}
        {' · '}checkpoint {ago(ledger.lastCheckpointAt)}
        {ledger.totalUsd ? ` · ${spendTruthLabel(jobSpendTruth(job))}` : ''}
      </div>
      {ledger.attentionReason && <div className="hub-fine">Checkpoint: {ledger.attentionReason}</div>}
      <div className="hub-rail-row" title={RECOVERY_POLICY_HELP}>
        <span>If a worker stops</span>
        <RecoveryPolicyChoice job={job} policy={policy} />
      </div>
      {waiting.map(t => {
        /* v6.6.4.2 — the panel asks the SAME authority Resume and Auto ask, so
           a task the engine would refuse is never offered as resumable here. */
        const liveFp = job.codeJob?.change?.diffHash ?? ledger.workspaceFingerprint;
        const blocked = resumeContinuityReason({
          authority: fileAuthorityOf(job), task: t, jobLedger: ledger, liveFingerprint: liveFp,
          workspaceClean: !job.codeJob || liveFp === PRISTINE_WORKSPACE_FINGERPRINT,
        });
        return (
          <div key={t.taskId} className="crew-waiting" data-continuity={blocked ? 'blocked' : 'ok'}>
            <strong>{t.title}</strong>
            <span className="hub-fine">{latestAttempt(t)?.model ?? 'worker'} stopped ({latestAttempt(t)?.interruption ?? 'interrupted'}) · {t.filesChanged.length} file(s) changed · next: {t.nextAction}</span>
            {blocked && <span className="hub-fine" role="status">Continuity unproven — {blocked}</span>}
            <div className="wq-actions">
              <button className="btn btn-primary btn-sm" disabled={!!blocked} title={blocked ?? 'Hand this task to another eligible worker from the last checkpoint.'}
                onClick={() => setResumeFor(t)}>Resume with…</button>
              {/* reissue A5 — reconciliation exists only for a contained repo workspace. */}
              {blocked && !!job.codeJob && (
                <button className="btn btn-ghost btn-sm" disabled={busyReconcile}
                  title="Read the contained workspace as it actually is, record the changed files and its fingerprint as this task's checkpoint, and store that evidence. Nothing is adopted if the write fails. No model is called."
                  onClick={async () => {
                    setBusyReconcile(true);
                    const r = await reconcileWorkspaceCheckpoint(job.id, t.taskId);
                    setBusyReconcile(false);
                    setNotice(r.ok
                      ? `Workspace reconciled: ${r.files?.length ?? 0} changed file(s) checkpointed at ${r.fingerprint}. “${t.title}” can resume.`
                      : r.error ?? 'The workspace could not be reconciled.');
                  }}>{busyReconcile ? 'Reconciling…' : 'Reconcile workspace'}</button>
              )}
              {policy === 'auto-same-or-cheaper' && (
                <span className="hub-fine">
                  {blocked ? 'Auto is blocked by the same check'
                    : t.autoFailoverClaim?.outcome === 'claimed' || t.autoFailoverClaim?.outcome === 'launched'
                    ? `Auto claimed ${t.autoFailoverClaim.model}`
                    : 'Auto resumes if every gate still passes'}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {notice && <span className="hub-fine" role="status">{notice}</span>}
      <div className="wq-actions">
        <button className="btn btn-ghost btn-sm" onClick={() => setShowLedger(true)}>View ledger</button>
      </div>
      {resumeFor && (
        <ResumeSheet job={job} engine={engine} task={resumeFor} catalogs={catalogs} connections={connections}
          onClose={() => setResumeFor(null)} onDone={msg => { setResumeFor(null); setNotice(msg); }} />
      )}
      {showLedger && <LedgerDrawer job={job} ledger={ledger} onClose={() => setShowLedger(false)} />}
    </div>
  );
}

function ResumeSheet({ job, engine, task, catalogs, connections, onClose, onDone }: {
  job: HubJob; engine: HubEngineDeps; task: TaskLedger;
  catalogs: Record<string, Array<{ id: string }>>;
  connections: Array<{ id: string; credentialPresent?: boolean; configComplete?: boolean; connected?: boolean }>;
  onClose: () => void; onDone: (msg: string) => void;
}) {
  const role = job.roles.find(r => r.id === task.roleId);
    const candidates: ReplacementCandidate[] = role
    ? evaluateHubReplacements(job,job.tasks.find(t=>t.id===task.taskId)!,{connections,catalogs,includeCurrent:true})
    : [];
  const last = latestAttempt(task);
  const [pick, setPick] = useState('');
  const [error, setError] = useState('');
  const chosen = candidates.find(c => c.executionRoleId === pick);
  return (
    <HubSheet title={`Resume “${task.title}” with…`}
      subtitle={`${last?.model ?? 'The previous worker'} stopped: ${last?.interruption ?? 'interrupted'}. The same contained workspace, checkpoint and spend continue.`}
      onClose={onClose}
      footer={<>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={!chosen||!!chosen.blocked} onClick={() => {
          if (!chosen) return;
          const r = resumeTaskWith(job.id, task.taskId, { executionRoleId:chosen.executionRoleId,provider: chosen.provider, model: chosen.model, environmentId:chosen.environmentId, reason: 'owner choice' },{connections,catalogs});
          if (!r.ok) { setError(r.error ?? 'Could not resume.'); return; }
          window.setTimeout(() => void runJob(engine, job.id), 0);
          onDone(`${chosen.model} resumed “${task.title}” from the last checkpoint.`);
        }}>Resume &amp; run</button>
      </>}>
      <div className="hub-fine">Role: {role?.name ?? 'worker'} · {task.filesChanged.length} file(s) already changed · {task.receipts.length} receipts · next action: {task.nextAction}</div>
      <div className="crew-candidates">
        {candidates.slice(0, 40).map(c => {
          const id = c.executionRoleId!;
          return (
            <label key={id} className={`crew-candidate ${c.blocked ? 'blocked' : ''} ${pick === id ? 'on' : ''}`}>
              <input type="radio" name="crew-pick" disabled={!!c.blocked} checked={pick === id} onChange={() => setPick(id)} />
              <span className="crew-model">{c.seat?.name} · {c.model}</span>
              <span className="hub-fine">{c.provider} · {c.blocked ? c.blocked : `${c.environmentId??'model context'} · ${c.reservationUsd!=null?fmtUsd(c.reservationUsd)+' reserved':c.unknownApproved?'Unknown approved · known '+fmtUsd(c.knownReserveUsd??0):'Unknown spend'} · task, network and workspace eligible`}</span>
            </label>
          );
        })}
        {!candidates.length && <span className="hub-fine">No approved crew seats are available for this task right now.</span>}
      </div>
      <div className="crew-revise-row" data-revise-crew-row>
        <p className="hub-fine">Need a different worker? Recovery only uses seats you already approved. A new seat means revising the crew and approving the plan again; tasks, receipts, artifacts and spend are kept.</p>
        <button type="button" className="btn" data-revise-crew onClick={()=>{const r=returnJobToPlan(job.id);if(!r.ok){setError(r.reason??'Could not return to plan');return;}onDone('Returned to plan — revise the crew and approve again to continue.');}}>Revise crew</button>
      </div>
      {error && <div className="hub-sheet-error" role="alert">{error}</div>}
    </HubSheet>
  );
}

function LedgerDrawer({ ledger, job, onClose }: { ledger: JobLedger; job:HubJob; onClose: () => void }) {
  return (
    <HubSheet title="Build ledger" subtitle={`${Object.keys(ledger.tasks).length} task(s) · ${spendTruthLabel(jobSpendTruth(job))} · ${ledger.state}`} onClose={onClose} wide>
      {Object.values(ledger.tasks).map(t => (
        <div key={t.taskId} className="hub-vv">
          <strong>{t.title}</strong>
          <div className="hub-fine">{t.state} · lease {LEASE_LABEL[t.lease.state]} · {spendTruthLabel(jobSpendTruth(job,{taskId:t.taskId}))} · checkpoint {ago(t.updatedAt)}</div>
          <ol className="hub-lineage">
            {t.attempts.map((a, i) => <li key={a.id} className={i === t.attempts.length - 1 ? 'now' : ''}>Attempt {i + 1} — {attemptSummary(a)}{a.spendUsd ? ` · ${spendTruthLabel(attemptSpendTruth(job.id,a))}` : ''}</li>)}
          </ol>
          <div className="hub-fine">Files changed: {t.filesChanged.join(', ') || '(none)'}</div>
          {t.lastCheck && <div className={`hub-check ${t.lastCheck.passed ? 'ok' : 'bad'}`}>{t.lastCheck.passed ? '✓' : '✕'} {t.lastCheck.detail.slice(0, 300)}</div>}
          <div className="hub-fine">Next action: {t.nextAction}</div>
        </div>
      ))}
    </HubSheet>
  );
}

export function RecoveryCoveragePanel({job,catalogs,connections}:{job:HubJob;catalogs:Record<string,Array<{id:string}>>;connections:Array<{id:string;credentialPresent?:boolean;configComplete?:boolean;connected?:boolean}>}) {
 const coverage=recoveryCoverageFor(job,{catalogs,connections});
 if(!coverage.length)return null;
 return <section className="crew-panel" data-recovery-coverage><h3>Recovery coverage</h3><p className="hub-fine">Current approved crew and local readiness. Rechecked at dispatch; provider availability can change. Single-seat choices remain approvable.</p>{coverage.map(c=><div className="hub-check" key={c.taskId} data-recovery-task={c.taskId} data-coverage-level={c.level}><strong>{job.tasks.find(t=>t.id===c.taskId)?.title} · {c.level}</strong><div className="hub-fine">Assigned: {job.roles.find(r=>r.id===c.assignedSeat)?.name??'unassigned'} · {c.policy} · {c.sameSeatRetry}</div><div className="hub-fine">Alternate seats: {c.eligibleAlternateSeats.map(id=>job.roles.find(r=>r.id===id)?.name).join(', ')||'None'}</div>{c.outputRequirement&&<div className="hub-fine">Required output allowance: {c.outputRequirement.minimumTokens.toLocaleString()} tokens · {c.outputRequirement.channel} · {c.outputRequirement.basis}. Tool-written files still require their own output/behavior checks.</div>}<details><summary>Seat eligibility</summary>{c.seats.map(s=><div className="hub-fine" key={s.id}>{job.roles.find(r=>r.id===s.id)?.name} ({s.model}): {s.reason}</div>)}<div className="hub-fine">Assessment {new Date(c.at).toISOString()}</div></details></div>)}</section>;
}
