import '../support/setup';
import { strict as assert } from 'node:assert';
import { sendChatMessage } from '../../src/utils/api';
import { inferenceFetch, settleInferenceResponse, budgetSnapshot, BudgetExceededError } from '../../src/utils/inferenceBroker';
import { boundedTextRequestUsd } from '../../src/utils/billingEnvelope';
import { getRequestTrace, type UsageReceipt } from '../../src/utils/requestTrace';
import { recordExecution, recordOutcome, aggregateLessons } from '../../src/utils/telemetry';
import { provesAsync, proves, finishEvidenceSuite } from '../support/evidence';

await provesAsync({claim:'spend.execution_allowance',id:'v672.allowance.atomic_expected_reserved_settled',evidence:['wire-request','production-behavior'],sourceRef:'inferenceFetch → real atomic budget reserve / settleInferenceResponse'},async()=>{
 const old=globalThis.fetch;let calls=0;globalThis.fetch=async()=>{calls++;return new Response('{}');};
 const body={model:'gpt-6-sol',input:'Authorized text',max_output_tokens:1000};
 const bound=boundedTextRequestUsd('openai',body.model,body)!;
 const job={id:'v672-atomic-job',ceilingUsd:bound*1.5};const role={id:'v672-atomic-role',ceilingUsd:bound*3};
 const meta={actionId:'allowance-fixture',surface:'hub',provider:'openai',model:body.model,budget:[job,role],estimatedCostUsd:bound/10};
 try{
  const res=await inferenceFetch(meta,'/openai/v1/responses',{body:JSON.stringify(body)});
  assert.ok(budgetSnapshot(job).reservedUsd>=bound);
  await assert.rejects(()=>inferenceFetch({...meta,actionId:'allowance-fixture-distinct-second-call'},'/openai/v1/responses',{body:JSON.stringify(body)}),BudgetExceededError);
  assert.equal(calls,1);assert.equal(budgetSnapshot(role).reservedUsd,bound,'failed overlapping reservation cannot leak role headroom');
  const usage:UsageReceipt={confidence:'derived',usd:bound/4};settleInferenceResponse(res,usage);
  assert.equal(usage.billing!.expectedUsd,bound/10);assert.equal(usage.billing!.reservedUsd,bound);assert.equal(usage.billing!.releasedReservationUsd,bound*3/4);
  assert.equal(budgetSnapshot(job).committedUsd,bound/4);
  const unknownBudget={id:'v672-partial-bill',ceilingUsd:bound*3};
  const partial=await inferenceFetch({...meta,budget:unknownBudget},'/openai/v1/responses',{body:JSON.stringify(body)});
  const partialUsage:UsageReceipt={confidence:'derived',usd:.001,billing:{modelUsd:.001,pricingConfidence:'unknown'}};
  settleInferenceResponse(partial,partialUsage);
  assert.equal(partialUsage.confidence,'unknown');assert.equal(partialUsage.usd,undefined);assert.equal(partialUsage.billing!.modelUsd,.001);assert.equal(partialUsage.billing!.releasedReservationUsd,bound-.001);
  assert.equal(budgetSnapshot(unknownBudget).settledKnownUsd,.001);assert.equal(budgetSnapshot(unknownBudget).activeReservationUsd,0);assert.equal(budgetSnapshot(unknownBudget).unresolvedCount,1);assert.equal(getRequestTrace().at(-1)!.usage!.confidence,'unknown');
  const ambiguous={id:'v672-ambiguous-bill',ceilingUsd:bound*3};globalThis.fetch=async()=>{throw new TypeError('socket dropped');};
  await assert.rejects(()=>inferenceFetch({...meta,budget:ambiguous},'/openai/v1/responses',{body:JSON.stringify(body)}));
  assert.equal(budgetSnapshot(ambiguous).settledKnownUsd,0);assert.equal(budgetSnapshot(ambiguous).activeReservationUsd,0);assert.equal(budgetSnapshot(ambiguous).unresolvedCount,1);
 }finally{globalThis.fetch=old;}
});
proves({claim:'spend.execution_allowance',id:'v672.allowance.bounded_hosted_search',evidence:'production-behavior',sourceRef:'billingEnvelope current Search / Fetch bounds use paid list price'},()=>{
 const body={max_tokens:100,input:'Find facts',tools:[{type:'web_search_20260318',max_uses:1},{type:'web_fetch_20260318',max_uses:1,max_content_tokens:1000}]};
 const bound=boundedTextRequestUsd('anthropic','claude-sonnet-5-5',body);assert.ok(bound!=null&&Number.isFinite(bound)&&bound>.01);
 assert.equal(boundedTextRequestUsd('anthropic','claude-sonnet-5-5',{...body,tools:[{type:'web_search_20260318'}]}),null);
});
proves({claim:'spend.execution_allowance',id:'v672.telemetry.unpriced_success_is_not_free',evidence:'production-behavior',sourceRef:'real execution/outcome telemetry → aggregateLessons'},()=>{
 const execution=recordExecution({surface:'hub',provider:'openai',model:'v672-unknown-fixture',usd:null,spendClassification:'unknown',taskClass:'v672-unknown-class'});
 recordOutcome({executionIds:[execution.id],status:'succeeded',taskClass:'v672-unknown-class'});
 const aggregate=aggregateLessons('model',{taskClass:'v672-unknown-class'})[0];assert.equal(aggregate.completionRate,1);assert.equal(aggregate.costPerSuccessUsd,null);assert.equal(aggregate.unpricedExecutions,1);
});
await provesAsync({claim:'spend.execution_allowance',id:'v672.allowance.compat_search_unknown_is_partial',evidence:['wire-request','production-behavior'],sourceRef:'actual Z.ai compat search → broker receipt; DashScope unbounded search preflight'},async()=>{
 const old=globalThis.fetch;let wire:any,receipt:UsageReceipt|undefined;globalThis.fetch=async(_url,init)=>{wire=JSON.parse(String(init?.body));return new Response('data: {"choices":[{"delta":{"content":"Found"},"finish_reason":"stop"}],"usage":{"prompt_tokens":100,"completion_tokens":10}}\n\ndata: [DONE]\n\n',{headers:{'content-type':'text/event-stream'}});};
 try{await sendChatMessage('fixture',[{role:'user',content:'Search'}],{model:'glm-5',apiBase:'/zai',systemPrompt:'',temperature:1,maxTokens:100,webSearch:true,costPer1M:[1,2]},()=>{},()=>{},u=>receipt=u.receipt);
 assert.ok(wire.tools.some((t:any)=>t.type==='web_search'));assert.equal(receipt!.confidence,'unknown');assert.equal(receipt!.usd,undefined);assert.ok(receipt!.billing!.modelUsd!>0);assert.equal(receipt!.billing!.pricingConfidence,'unknown');
 assert.equal(boundedTextRequestUsd('alibaba','qwen3-max',{input:'Search',max_tokens:100,enable_search:true}),null,'an unbounded DashScope search cannot reserve only model tokens');
 }finally{globalThis.fetch=old;}
});
finishEvidenceSuite('Execution allowance settlement and unknown telemetry · $0');
