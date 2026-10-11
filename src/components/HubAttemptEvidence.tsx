import {jobSpendTruth,spendTruthLabel,attemptSpendTruth} from '../utils/hubSpendTruth';
import type {HubJob,HubTask} from '../utils/hub';
import {executionRoleForTask} from '../utils/hub';
import {peekLedger} from '../utils/buildLedger';
import {budgetSnapshot} from '../utils/inferenceBroker';
import {fmtUsd} from '../utils/hubCost';
import {safeProviderMessage} from '../utils/providerExecutionError';
export function HubAttemptEvidence({job,task}:{job:HubJob;task:HubTask}) {
 const ledger=peekLedger(job.id)?.tasks[task.id],e=task.executionError;
 const executor=job.roles.find(r=>r.id===executionRoleForTask(job,task));
 const owner=job.roles.find(r=>r.id===task.roleId);
 const wallet=budgetSnapshot({id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd});
 return <section className="hub-attempt-evidence" data-attempt-evidence={task.id}>
  <p className="hub-fine">Logical owner: {owner?.name??task.roleId} · Execution seat: {executor?.name??'Unknown'} · Task total across attempts {spendTruthLabel(jobSpendTruth(job,{taskId:task.id}))}</p>
  {!!ledger?.attempts.length&&<ol className="hub-lineage">{ledger.attempts.map((a,i)=><li key={a.id} data-attempt-id={a.id} data-execution-role={a.roleId}><details><summary>Attempt {i+1} · {a.provider}/{a.model} · {a.environmentId??'Model context'} · {a.outcome} · {spendTruthLabel(attemptSpendTruth(job.id,a))}</summary><p>Started {new Date(a.startedAt).toLocaleString()}{a.endedAt?` · ${Math.round((a.endedAt-a.startedAt)/1000)}s`:''} · {a.failureClass??a.interruption??'No interruption'}{a.resumedFromAttemptId?` · resumed from ${a.resumedFromAttemptId}`:''}</p><p>{safeProviderMessage(a.stopReason)} · Read: {a.filesRead.join(', ')||'none'} · Changed: {a.filesChanged.join(', ')||'none'}</p></details></li>)}</ol>}
  {e&&<details open className="hub-execution-diagnostic" data-execution-denial={e.failureClass}><summary>{task.holdpoint?.kind??e.failureClass} · {e.provider} / {e.environmentId}</summary><dl className="connection-resolved">
    {Object.entries({stage:e.stage,providerStatus:e.providerStatus??'Unknown',httpStatus:e.status??'Not reported',code:e.code??'Unknown',type:e.type??'Unknown',requestId:e.requestId??'Not reported',requestStarted:e.requestStarted===true?'Yes':e.requestStarted===false?'No':'Unknown',classification:e.failureClass,retryable:e.retryable?'Bounded policy only':'No blind retry',estimate:task.estimateUsd==null?'Unknown':fmtUsd(task.estimateUsd),reserved:fmtUsd(wallet.reservedUsd),knownHeadroom:job.settings.jobCeilingUsd>0?fmtUsd(wallet.remainingUsd):'No job ceiling',ceiling:job.settings.jobCeilingUsd>0?fmtUsd(job.settings.jobCeilingUsd):'None',rule:task.spendPolicy?.kind??e.failureClass,knownExecution:task.executionReservation?fmtUsd(task.executionReservation.knownReserveUsd):'Not reserved',totalExecution:task.executionReservation?.reservedUsd==null?'Unknown':fmtUsd(task.executionReservation.reservedUsd)}).map(([key,value])=><div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>)}
   </dl><p>{safeProviderMessage(e.message)}</p><p>Recovery: {e.recoveryAction??task.holdpoint?.reason??'Inspect evidence before continuing'}</p><p>Checkpoint: {ledger?.checkpointSummary??'No checkpoint summary'} · Next: {ledger?.nextAction??'Inspect'} · {ledger?.receipts.length??0} retained receipts</p>
   {e.failureClass==='provider-account-config'&&e.provider==='openai'&&<p>Check OpenAI organization Admin → Data Controls → Hosted tools → Container network mode. Enable the account’s required network policy there; LocAI can send the approved npm/CDN allowlist but cannot modify organization controls.</p>}
  </details>}
 </section>;
}
