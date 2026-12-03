import '../support/setup';
import {strict as assert} from 'node:assert';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {inferenceFetch,settleInferenceResponse,budgetSnapshot,flushBudgetWrites,BudgetExceededError} from '../../src/utils/inferenceBroker';
import {acquireJobLease,releaseJobLease} from '../../src/utils/hubOwnership';
import {hydrateBudgets,forgetBudgetProjection,recoverOwnedBudgetRequests,admitBudgetRequest,markBudgetDispatched,scopedEconomicKnown} from '../../src/utils/durableBudget';
import {recordLedger,getLedger,ensureLedgerLoaded} from '../../src/utils/ledger';
import {getExecutions} from '../../src/utils/telemetry';

await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'hub.economics.atomic_owner_fenced_dispatch',evidence:['wire-request','production-behavior'],sourceRef:'inferenceFetch → atomic lease+admission+dispatch transaction'},async()=>{
 const jobId='economic-owner-race';const first=(await acquireJobLease(jobId))!;
 const ref={id:`hub:${jobId}:job`,ceilingUsd:1,allowUnknownPricing:true,ownerLease:first,provenance:{jobId,taskId:'t1',attemptId:'attempt1',executionRoleId:'r1',executionEpoch:first.epoch}};
 await releaseJobLease(first);const second=(await acquireJobLease(jobId))!;
 let sent=0;globalThis.fetch=async()=>{sent++;return new Response('{}');};
 const meta={actionId:'fenced',surface:'hub',provider:'openai',model:'gpt-6.1-sol',budget:ref,estimatedCostUsd:.6};
 await assert.rejects(()=>inferenceFetch(meta,'/containers'),/Stale Hub execution owner: another scheduler took this job \(epoch \d+, this one held \d+\)/);
 assert.equal(sent,0);assert.equal(budgetSnapshot(ref).reservedUsd,0);
 const response=await inferenceFetch({...meta,budget:{...ref,ownerLease:second,provenance:{...ref.provenance,executionEpoch:second.epoch}}},'/containers');
 settleInferenceResponse(response,{usd:.2,confidence:'actual'});await flushBudgetWrites();
 assert.equal(sent,1);assert.equal(scopedEconomicKnown(ref,{taskId:'t1'}),.2);
 assert.equal(budgetSnapshot(ref).requests[0].attemptId,'attempt1');
 await releaseJobLease(second);
});

await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'hub.economics.interrupted_holds_preserve_runtime',evidence:'helper-unit',sourceRef:'strict abandoned-epoch recovery primitives; scheduler integration still needs complete-job fixture'},async()=>{
 const jobId='abandoned-holds';const old=(await acquireJobLease(jobId))!;
 const ref={id:`hub:${jobId}:job`,ceilingUsd:2,allowUnknownPricing:true,ownerLease:old};
 await hydrateBudgets([ref]);
 const make=async(id:string)=>admitBudgetRequest([ref],{id,actionId:jobId,jobId,taskId:'t1',attemptId:'a1',executionEpoch:old.epoch,stage:'worker',provider:'openai',model:'gpt-6.1-sol',state:'reserved',reservedUsd:.4,knownUsd:0,createdAt:Date.now(),updatedAt:Date.now()},()=>{});
 await make('unsent');const sent=await make('sent');await markBudgetDispatched(sent);
 globalThis.fetch=async()=>new Response('{}');
 const runtime=await inferenceFetch({actionId:jobId,surface:'hub',provider:'openai',model:'gpt-6.1-sol',budget:ref,estimatedCostUsd:.03,provenance:{jobId,taskId:'t1',environmentId:'openai-shell',runtimeId:'container1',executionEpoch:old.epoch}},'/containers');
 settleInferenceResponse(runtime,{usd:.03,confidence:'actual'});await flushBudgetWrites();
 await releaseJobLease(old);const current=(await acquireJobLease(jobId))!;
 await recoverOwnedBudgetRequests([ref],current);
 const s=budgetSnapshot(ref);assert.equal(s.reservedUsd,0);assert.equal(s.settledKnownUsd,.03);assert.equal(s.unresolvedCount,1);
 assert.equal(s.requests.find(r=>r.id==='unsent')?.state,'released');assert.equal(s.requests.find(r=>r.id==='sent')?.state,'unresolved');
 settleInferenceResponse(runtime,{confidence:'unknown'});await flushBudgetWrites();assert.equal(budgetSnapshot(ref).settledKnownUsd,.03);
 await recoverOwnedBudgetRequests([ref],current);assert.equal(budgetSnapshot(ref).unresolvedCount,1);
 await releaseJobLease(current);
});

await provesAsync({claim:['hub.budget.existing_job_migration','hub.budget.idempotent_late_reconciliation'],id:'hub.economics.migration_and_receipt_projection',evidence:'production-behavior',sourceRef:'broker durable hydration → real wire → settlement → native ledger and telemetry projection'},async()=>{
 await ensureLedgerLoaded();
 const ref={id:'hub:migration:job',ceilingUsd:1,committedUsd:.1,allowUnknownPricing:true,legacyUnresolved:true,legacyTaskUsd:{t1:.1},legacyRoleUsd:{r1:.1},provenance:{jobId:'migration',taskId:'t1',executionRoleId:'r1'}};
 await hydrateBudgets([ref]);forgetBudgetProjection();await hydrateBudgets([{...ref,committedUsd:99}]);
 assert.equal(budgetSnapshot(ref).settledKnownUsd,.1);assert.equal(budgetSnapshot(ref).unresolvedCount,1);
 globalThis.fetch=async()=>new Response('{}');
 const response=await inferenceFetch({actionId:'migration',surface:'hub',provider:'openai',model:'gpt-6.1-sol',budget:ref,estimatedCostUsd:.2},'/containers');
 const receipt={usd:.4,confidence:'actual' as const};settleInferenceResponse(response,receipt);await flushBudgetWrites();
 assert.equal(scopedEconomicKnown(ref,{taskId:'t1'}),.5);
 for(let i=0;i<2;i++)recordLedger({space:'hub',provider:'gpt',model:'gpt-6.1-sol',usd:.4,economicRequestId:(receipt as import('../../src/utils/requestTrace').UsageReceipt).economicRequestId});
 assert.equal(getLedger().filter(r=>r.economicRequestId===(receipt as import('../../src/utils/requestTrace').UsageReceipt).economicRequestId).length,1);
 assert.equal(getExecutions().filter(e=>e.id===`economic-${(receipt as import('../../src/utils/requestTrace').UsageReceipt).economicRequestId}`).length,1);
 settleInferenceResponse(response,{usd:1.2,confidence:'actual'});await flushBudgetWrites();
 assert.equal(budgetSnapshot(ref).settledKnownUsd,1.3);
 await assert.rejects(()=>inferenceFetch({actionId:'overrun',surface:'hub',provider:'openai',model:'gpt-6.1-sol',budget:ref,estimatedCostUsd:.01},'/containers'),BudgetExceededError);
});
finishEvidenceSuite('Interrupted Hub economic authority');
