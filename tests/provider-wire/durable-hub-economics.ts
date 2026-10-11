import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {inferenceFetch,settleInferenceResponse,budgetSnapshot,BudgetExceededError,UnknownPricingBudgetError,flushBudgetWrites} from '../../src/utils/inferenceBroker';
import {forgetBudgetProjection,hydrateBudgets} from '../../src/utils/durableBudget';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

// Only the external HTTP boundary is substituted. The broker owns admission,
// real request tracing and reconciliation; no syntheticInference shortcut.
await provesAsync({claim:['hub.budget.no_hidden_wallet','hub.budget.failed_request_reconciliation','hub.budget.unresolved_exposure_truth'],id:'hub.economics.http502_preserves_known_headroom',evidence:['wire-request','production-callsite','production-behavior'],sourceRef:'inferenceFetch → real HTTP failure reconciliation → budgetSnapshot'},async()=>{
 const budget={id:'hub:baseline-502:job',ceilingUsd:2,committedUsd:.06,allowUnknownPricing:true};
 let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}',{status:calls===1?502:200});};
 const meta={actionId:'hub-baseline-502',surface:'hub',provider:'openai' as const,model:'gpt-6.1-sol',endpoint:'/responses',budget,estimatedCostUsd:.8};
 const body=JSON.stringify({model:meta.model,input:'Write the complete artifact.',max_output_tokens:100});
 const failure=await inferenceFetch(meta,'/responses',{method:'POST',body});
 assert.equal(failure.status,502);
 const afterFailure=budgetSnapshot(budget);
 assert.equal(afterFailure.reservedUsd,0);
 assert.equal(afterFailure.committedUsd,.06,'ambiguous dispatch must not turn its reservation into hidden known spend');
 /* v6.8.2.1 Lane A (investigated, not just re-baselined): the 502 RELEASES its $0.80 reservation (reservedUsd 0 above) and
    creates NO known spend. Its exposure is now BOUNDED by what this exact wire could cost — 100-token cap × canonical rate
    × UTF-8 byte input bound — not by the caller's padded $0.80 estimate, and that bound (not $0.80) is held against
    headroom until the provider's actual arrives. Before v6.8.2.1 the exposure was "Unknown" and simply ignored by
    `remainingUsd` (1.94), which made a strict ceiling unguaranteeable and blocked every unrelated seat instead. */
 const wireBound=boundedTextRequestUsd('openai',meta.model,JSON.parse(body))!;
 assert.ok(wireBound>0&&wireBound<.01,`the exposure bound is the wire's own small bound (${wireBound})`);
 const exposure=afterFailure.exposures.find(e=>e.provider==='openai')!;
 assert.equal(exposure.classification,'bounded');assert.ok(Math.abs(exposure.amountUsd!-wireBound)<1e-12);
 assert.ok(Math.abs(afterFailure.remainingUsd-(2-.06-wireBound))<1e-9,'headroom = ceiling − known − bounded exposure');
 // An explicit new operation is distinct from silently retrying the ambiguous first request.
 const success=await inferenceFetch({...meta,actionId:'hub-baseline-502-owner-second'},'/responses',{method:'POST',body});
 settleInferenceResponse(success,{usd:.04,confidence:'actual',source:'recorded provider usage'});
 assert.equal(calls,2,'owner allows Unknown here, so the explicit second request is admitted');
 assert.ok(Math.abs(budgetSnapshot(budget).remainingUsd-(1.90-wireBound))<1e-9);
 await flushBudgetWrites();
 forgetBudgetProjection();await hydrateBudgets([budget]);
 assert.ok(Math.abs(budgetSnapshot(budget).remainingUsd-(1.90-wireBound))<1e-9,'durable across reload');
 assert.ok(Math.abs(budgetSnapshot(budget).unresolvedExposureUsd!-wireBound)<1e-12,'the unresolved amount is the bound, never a known charge');
 assert.equal(budgetSnapshot(budget).unresolvedCount,1);
 settleInferenceResponse(failure,{usd:.03,confidence:'actual',source:'late provider actual'});
 settleInferenceResponse(failure,{usd:.03,confidence:'actual',source:'late provider actual'});
 await flushBudgetWrites();
 assert.ok(Math.abs(budgetSnapshot(budget).settledKnownUsd-.13)<1e-9);
 assert.ok(Math.abs(budgetSnapshot(budget).remainingUsd-1.87)<1e-9,'the late actual replaces the bound exactly once');
 assert.equal(budgetSnapshot(budget).unresolvedCount,0);
 settleInferenceResponse(failure,{confidence:'unknown',source:'older ambiguous delivery'});
 await flushBudgetWrites();assert.equal(budgetSnapshot(budget).unresolvedCount,0);
});
await provesAsync({claim:['hub.budget.atomic_concurrent_admission','hub.budget.reload_invariant','hub.budget.idempotent_late_reconciliation'],id:'hub.economics.concurrent_wire_admission',evidence:['wire-request','production-behavior'],sourceRef:'two inferenceFetch calls → IndexedDB multi-wallet atomic admission; projection eviction → durable hydration'},async()=>{
 const budget={id:'hub:parallel-money:job',ceilingUsd:1,allowUnknownPricing:true};
 let calls=0;const replies:Array<(response:Response)=>void>=[];
 globalThis.fetch=async()=>{calls++;return await new Promise<Response>(resolve=>replies.push(resolve));};
 const meta={actionId:'hub-parallel',surface:'hub',provider:'openai' as const,model:'gpt-6.1-sol',endpoint:'/containers',budget,estimatedCostUsd:.7};
 const runs=[inferenceFetch(meta,'/containers'),inferenceFetch(meta,'/containers')];
 // Attach the rejected branch immediately; an admission refusal is not a crash.
 const results=Promise.allSettled(runs);
 while(!replies.length)await new Promise(r=>setTimeout(r,1));
 replies[0](new Response('{}'));
 const outcomes=await results;
 assert.equal(calls,1);assert.equal(outcomes.filter(r=>r.status==='rejected'&&r.reason instanceof BudgetExceededError).length,1);
 const response=outcomes.find(r=>r.status==='fulfilled') as PromiseFulfilledResult<Response>;
 settleInferenceResponse(response.value,{usd:.2,confidence:'actual'});await flushBudgetWrites();
 forgetBudgetProjection();await hydrateBudgets([budget]);
 assert.equal(budgetSnapshot(budget).settledKnownUsd,.2);
 assert.equal(budgetSnapshot(budget).reservedUsd,0);
 assert.equal(budgetSnapshot(budget).remainingUsd,.8);
});
await provesAsync({claim:'hub.budget.exposure_basis_and_policy',id:'hub.economics.strict_unknown_remains_authority',evidence:['wire-request','production-behavior'],sourceRef:'inferenceFetch HTTP uncertainty → strict subsequent admission refuses without provider call'},async()=>{
 const budget={id:'hub:strict-uncertainty:job',ceilingUsd:2};let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response('{}',{status:502});};
 const meta={actionId:'hub-strict',surface:'hub',provider:'openai' as const,model:'gpt-6.1-sol',endpoint:'/containers',budget,estimatedCostUsd:.4};
 await inferenceFetch(meta,'/containers');
 await assert.rejects(()=>inferenceFetch(meta,'/containers'),UnknownPricingBudgetError);
 assert.equal(calls,1);assert.equal(budgetSnapshot(budget).committedUsd,0);assert.equal(budgetSnapshot(budget).unresolvedExposureUsd,null);
});
finishEvidenceSuite('Canonical Hub economic recovery');
