import {economicSnapshot,scopedEconomicRequests,scopedEconomicKnown} from './durableBudget';
import { DERIVED_WORDS } from './costBasis';
import type { HubJob } from './hub';
import type { UsageReceipt } from './requestTrace';
import { getLedger, type LedgerRow } from './ledger';
import { getExecutions } from './telemetry';
import { fmtUsd } from './hubCost';
import type { JobLedger } from './buildLedger';

/** Additive, durable receipt completeness. Dollars remain the existing known
 * subtotal used by wallets; this evidence never grants or revokes authority. */
export interface SpendEvidence { receipts: number; unresolved: number; actual: number; derived: number }
export interface HubSpendEvidence { job: SpendEvidence; tasks: Record<string, SpendEvidence>; roles: Record<string, SpendEvidence> }
const blank = (): SpendEvidence => ({ receipts: 0, unresolved: 0, actual: 0, derived: 0 });
export function receiptSpendEvidence(receipt?: UsageReceipt): SpendEvidence {
  const confidence = receipt?.billing?.pricingConfidence ?? receipt?.confidence;
  const complete = receipt?.billing?.reconciliationStatus !== 'partial' && !receipt?.possibleAdditionalUsd;
  return { receipts: 1, unresolved: complete && ['actual','derived','local-zero'].includes(confidence ?? '') ? 0 : 1,
    actual: complete && confidence === 'actual' ? 1 : 0, derived: complete && ['derived','local-zero'].includes(confidence ?? '') ? 1 : 0 };
}
export function addSpendEvidence(previous: HubSpendEvidence | undefined, receipt: UsageReceipt | undefined, roleId: string, taskId?: string): HubSpendEvidence {
  const delta = receiptSpendEvidence(receipt);
  const add = (e = blank()): SpendEvidence => ({ receipts:e.receipts+delta.receipts, unresolved:e.unresolved+delta.unresolved, actual:e.actual+delta.actual, derived:e.derived+delta.derived });
  return { job:add(previous?.job), roles:{...previous?.roles,[roleId]:add(previous?.roles[roleId])},
    tasks:taskId?{...previous?.tasks,[taskId]:add(previous?.tasks[taskId])}:{...previous?.tasks} };
}
export interface SpendTruth { knownUsd: number; unresolved: boolean; kind: 'provider-actual'|'derived'|'partial'|'legacy'|'not-started'; receipts: number }
export function usageSpendTruth(receipt: UsageReceipt): SpendTruth {
  const evidence=receiptSpendEvidence(receipt);
  return {knownUsd:Math.max(receipt.usd??0,receipt.billing?.knownSubtotalUsd??receipt.billing?.modelUsd??0),unresolved:evidence.unresolved>0,receipts:1,kind:evidence.unresolved?'partial':evidence.actual?'provider-actual':'derived'};
}
export function rowSpendEvidence(row: Pick<LedgerRow,'billing'|'spendClassification'>): SpendEvidence {
  return receiptSpendEvidence({ confidence:row.spendClassification === 'unknown'?'unknown':row.spendClassification === 'derived'?'derived':row.billing?.pricingConfidence ?? 'unknown', billing:row.billing });
}
export function jobSpendTruth(job: HubJob, scope: {taskId?: string; roleId?: string} = {}): SpendTruth {
  const economy=economicSnapshot({id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd,committedUsd:job.totalUsd});
  if(!scope.taskId&&!scope.roleId&&economy.requests.length)return {knownUsd:economy.settledKnownUsd,unresolved:economy.unresolvedCount>0,receipts:economy.requests.filter(r=>['settled','unresolved'].includes(r.state)).length,kind:economy.unresolvedCount?'partial':economy.requests.every(r=>r.confidence==='actual')?'provider-actual':'derived'};
  if((scope.taskId||scope.roleId)&&economy.requests.length){
    const ref={id:`hub:${job.id}:job`,ceilingUsd:job.settings.jobCeilingUsd};
    const requests=scopedEconomicRequests(ref,{taskId:scope.taskId,executionRoleId:scope.roleId});
    const knownUsd=scopedEconomicKnown(ref,{taskId:scope.taskId,executionRoleId:scope.roleId});
    return {knownUsd,unresolved:requests.some(r=>!!r.exposure)||economy.legacyUnresolved,receipts:requests.length,kind:requests.some(r=>!!r.exposure)||economy.legacyUnresolved?'partial':requests.every(r=>r.confidence==='actual')?'provider-actual':'derived'};
  }
  const knownUsd = scope.taskId ? job.tasks.find(t=>t.id===scope.taskId)?.spendUsd ?? 0 : scope.roleId ? job.spendByRole[scope.roleId] ?? 0 : job.totalUsd;
  let evidence = scope.taskId ? job.spendEvidence?.tasks[scope.taskId] : scope.roleId ? job.spendEvidence?.roles[scope.roleId] : job.spendEvidence?.job;
  if (!evidence) {
    const rows = getLedger().filter(r=>r.jobId===job.id && (!scope.taskId||r.taskId===scope.taskId) && (!scope.roleId||(r.executionRoleId??r.roleId)===scope.roleId));
    if (rows.length) evidence = rows.map(rowSpendEvidence).reduce((a,b)=>({receipts:a.receipts+b.receipts,unresolved:a.unresolved+b.unresolved,actual:a.actual+b.actual,derived:a.derived+b.derived}),blank());
    // Legacy Unknown execution evidence must survive ledger ring truncation.
    const unknown = getExecutions().some(e=>e.jobId===job.id&&(!scope.taskId||e.taskId===scope.taskId)&&(!scope.roleId||e.roleId===scope.roleId)&&(e.usd==null||e.spendClassification==='unknown'||e.billing?.pricingConfidence==='unknown'));
    if (unknown) evidence={...(evidence??blank()),unresolved:Math.max(1,evidence?.unresolved??0)};
  }
  const unresolved = !!evidence?.unresolved || (!evidence && knownUsd>0);
  return {knownUsd,unresolved,receipts:evidence?.receipts??0,kind:unresolved?(evidence?'partial':'legacy'):!evidence?'not-started':evidence.actual===evidence.receipts?'provider-actual':'derived'};
}
/** Preserve incomplete pre-corrective history when a new receipt arrives. */
export function historicalSpendEvidence(job: HubJob): HubSpendEvidence {
  const from=(scope:{taskId?:string;roleId?:string}={}):SpendEvidence=>{const t=jobSpendTruth(job,scope);const receipts=Math.max(t.receipts,t.knownUsd>0||t.unresolved?1:0);return {receipts,unresolved:t.unresolved?1:0,actual:t.kind==='provider-actual'?receipts:0,derived:t.kind==='derived'?receipts:0};};
  return {job:from(),roles:Object.fromEntries(job.roles.map(r=>[r.id,from({roleId:r.id})])),tasks:Object.fromEntries(job.tasks.map(t=>[t.id,from({taskId:t.id})]))};
}
export function spendTruthLabel(truth: SpendTruth): string {
  if (truth.unresolved) return truth.knownUsd>0?`≥ ${fmtUsd(truth.knownUsd)} known`:'Unknown · total unresolved';
  /* v6.8.8.5 session 4 (Gate P): a derived figure says how it was derived (costBasis.ts). */
  return `${fmtUsd(truth.knownUsd)}${truth.kind==='provider-actual'?' actual':truth.kind==='derived'?` · ${DERIVED_WORDS}`:''}`;
}
/** v6.8.8.12 s2B (0.2): the same label in two parts, for a figure with its basis under it. Cause: the whole sentence ("$0.23 · derived
 *  from token counts") stood in the figure's own narrow column, so it wrapped into a tall stack beside empty space. */
export function spendTruthParts(truth: SpendTruth): { figure: string; basis: string } {
  if (truth.unresolved) return truth.knownUsd>0?{figure:`≥ ${fmtUsd(truth.knownUsd)}`,basis:'known · total unresolved'}:{figure:'Unknown',basis:'total unresolved'};
  return {figure:fmtUsd(truth.knownUsd),basis:truth.kind==='provider-actual'?'provider actual':truth.kind==='derived'?DERIVED_WORDS:'settled subtotal'};
}
export function attemptSpendTruth(jobId:string,attempt:import('./buildLedger').WorkerAttempt):SpendTruth {
  const rows=getLedger().filter(r=>r.jobId===jobId&&r.attemptId===attempt.id);
  const evidence=rows.map(rowSpendEvidence);
  const unresolved=!evidence.length||evidence.some(e=>e.unresolved>0);
  return {knownUsd:attempt.spendUsd,unresolved,receipts:evidence.length,kind:unresolved?'partial':evidence.every(e=>e.actual>0)?'provider-actual':'derived'};
}
export function unknownAuthorityLabel(general: boolean, executionRequired: boolean, execution: boolean): string {
  return general && (!executionRequired || execution) ? 'Unknown approved · total unresolved' : 'Unknown — owner approval required';
}

/** Attempt evidence owns model economics. Never bill the original task owner
 * for a replacement, or infer a missing legacy executor from that owner. */
export function executorEconomics(jobs: HubJob[], ledgers: Map<string, JobLedger>, rows: LedgerRow[]) {
  return jobs.flatMap(job=>job.tasks.flatMap(task=>{
    const logicalOwner=job.roles.find(r=>r.id===task.roleId);
    const taskLedger=ledgers.get(job.id)?.tasks[task.id];
    if (!taskLedger?.attempts.length) return task.spendUsd>0?[{jobId:job.id,taskId:task.id,title:task.title,logicalRoleId:task.roleId,logicalRoleName:logicalOwner?.name??'',provider:'Unknown/legacy',model:'',usd:task.spendUsd,unresolved:true,completed:false}]:[];
    return taskLedger.attempts.map(attempt=>{
      const charges=rows.filter(r=>r.jobId===job.id&&r.taskId===task.id&&r.attemptId===attempt.id);
      const unresolved=!attempt.provider||!attempt.model||!charges.length||charges.some(r=>rowSpendEvidence(r).unresolved>0);
      return {jobId:job.id,taskId:task.id,title:task.title,logicalRoleId:task.roleId,logicalRoleName:logicalOwner?.name??'',executionRoleId:attempt.roleId,attemptId:attempt.id,provider:attempt.provider??'Unknown/legacy',model:attempt.model??'',usd:charges.length?charges.reduce((s,r)=>s+r.usd,0):attempt.spendUsd,unresolved,completed:attempt.outcome==='completed'};
    });
  }));
}
