import '../support/setup';
import {strict as assert} from 'node:assert';
import {canonicalTextRates,exactTextPrice,exactCostUsd} from '../../src/utils/exactPricing';
import {boundedTextRequestUsd} from '../../src/utils/billingEnvelope';
import {priceFor} from '../../src/utils/pricing';
import {resolveHubRequest} from '../../src/utils/hubModelContract';
import {estimateTurn} from '../../src/utils/hubCost';
import {frontierUsageCost} from '../../src/utils/frontierBilling';
import {inferenceFetch,settleInferenceResponse,UnknownPricingBudgetError} from '../../src/utils/inferenceBroker';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:['cost.canonical_authority','owner.01.01','owner.01.02','owner.01.03','owner.01.04','owner.01.05','owner.01.06','owner.01.07'],id:'cost.exact_estimate_reserve_settle',evidence:['production-behavior','wire-request'],sourceRef:'exactPricing canonical identity → billingEnvelope → inferenceBroker → normalized settlement'},async()=>{
 for(const [provider,model]of [['xai','grok-4.6'],['xai','grok-4.7'],['gemini','gemini-3.8-flash'],['openai','gpt-6.1-sol'],['anthropic','claude-sonnet-5-5']]){
  const p=canonicalTextRates(provider,model,1000)!;assert.ok(p,model);assert.deepEqual([p.rates.input,p.rates.output],[exactTextPrice(provider,model)!.input,exactTextPrice(provider,model)!.output]);
  assert.deepEqual(priceFor((provider==='openai'?'gpt':provider) as never,model).rate,[p.rates.input,p.rates.output]);assert.ok(estimateTurn((provider==='openai'?'gpt':provider) as never,model,100,20)>0);const hub=resolveHubRequest(provider as never,model,undefined,{remainingUsd:.5,inputTokenUpperBound:1000}); assert.ok(hub.production.maxTokens!>8192); assert.ok(boundedTextRequestUsd(provider,model,{input:'hello',max_output_tokens:hub.production.maxTokens})!=null,'strict Hub wire allowance gives finite model-only reserve');
  const body={model,input:[{role:'user',content:'Make a small CSV and summary.'}],max_output_tokens:1024};const reserved=boundedTextRequestUsd(provider,model,body);assert.ok(reserved!=null&&reserved>0,model);
  globalThis.fetch=async()=>new Response('{}');const response=await inferenceFetch({actionId:model,surface:'hub',provider:provider as never,model,endpoint:'/responses',budget:{id:'authority:'+model,ceilingUsd:.5}},'/responses',{method:'POST',body:JSON.stringify(body)});
  const actual=frontierUsageCost(provider,model,{inputTokens:1000,outputTokens:100});assert.equal(actual,exactCostUsd(p.rates as never,{inputTokens:1000,outputTokens:100}));settleInferenceResponse(response,{inputTokens:1000,outputTokens:100,usd:actual!,confidence:'derived'});
 }
 assert.ok(Number.isNaN(estimateTurn('xai','grok-unknown-fixture',100,20)),'unknown estimate never becomes $0'); assert.equal(priceFor('xai','grok-unknown-fixture').rate,null); assert.equal(boundedTextRequestUsd('xai','grok-4.7',{input:'uncapped'}),null,'known price is not an invented output ceiling');
 assert.equal(canonicalTextRates('xai','grok-unknown-fixture'),null);assert.equal(exactTextPrice('xai','grok-unknown-fixture'),null);assert.equal(boundedTextRequestUsd('xai','grok-unknown-fixture',{max_output_tokens:100}),null);
 await assert.rejects(()=>inferenceFetch({actionId:'unknown',surface:'hub',provider:'xai',model:'grok-unknown-fixture',endpoint:'/responses',budget:{id:'unknown',ceilingUsd:.5}},'/responses',{body:JSON.stringify({max_output_tokens:100})}),e=>e instanceof UnknownPricingBudgetError&&e.message.includes('model input/output rate unknown'));
 /* v6.8.1 corrective §15 — a hosted tool no longer makes known base inference Unknown; it is withheld under a strict ceiling. */{let wire='';globalThis.fetch=async(_u,init)=>{wire=String(init?.body);return new Response('{}');};await inferenceFetch({actionId:'tool',surface:'hub',provider:'openai',model:'gpt-6.1-sol',endpoint:'/responses',budget:{id:'tool',ceilingUsd:.5}},'/responses',{body:JSON.stringify({tools:[{type:'web_search'}],max_output_tokens:100})});assert.ok(wire&&!wire.includes('web_search'));}
});
finishEvidenceSuite('Canonical exact money authority');
