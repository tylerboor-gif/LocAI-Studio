import {setEconomicsOptimization,economicsFaults} from '../../src/utils/executionEconomics';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {exactRates,exactTextPrice,exactCreativePrice} from '../../src/utils/exactPricing';
import {claudeCost} from '../../src/utils/anthropic';
import {estimateCost} from '../../src/utils/costs';
import {exactPriceRecord,estimateVideoCost} from '../../src/utils/pricingRegistry';
import {publishedTextPrices} from '../../src/utils/pricingProvenance';
import {boundedTextRequestUsd} from '../../src/utils/billingEnvelope';
import {textTokenEstimate} from '../../src/utils/requestUsage';
import {roundtableSeatEconomics} from '../../src/utils/roundtableAdmission';
import {estimateTaskTyped,estimateTask} from '../../src/utils/hubCost';
import {batchEligibility} from '../../src/utils/batchLifecycle';
import {planAnthropicCache} from '../../src/utils/cacheWire';
import {proves,finishEvidenceSuite} from '../support/evidence';

const H='claude-haiku-5-5',L='grok-imagine-video-1.5-lite';
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
const rates=(n:number)=>{const x=exactRates('anthropic',H,n);assert.ok(x?.ok);return x.rates;};

proves({claim:'v6834.a.haiku_price_parity',id:'v6834.a.haiku_whole_request_cache_threshold',evidence:'production-behavior',sourceRef:'exactPricing → claudeCost; approved ba2e612 vendor input'},()=>{
 const a=rates(100000),b=rates(100001);
 assert.deepEqual([a.input,a.output,a.cachedInput,a.cacheWrite,a.cacheWrite1h],[.1,.5,.01,.125,.2]);
 assert.deepEqual([b.input,b.output,b.cachedInput,b.cacheWrite,b.cacheWrite1h],[.5,2.5,.05,.625,1]);
 near(claudeCost(H,100000,1000,{cacheRead:0,cacheCreation:0}).cost,.01+.0005);
 near(claudeCost(H,100001,1000,{cacheRead:60000,cacheCreation:20000,cacheCreation1h:10000}).cost,(10001*.5+60000*.05+20000*.625+10000*1+1000*2.5)/1e6);
 for(const n of [-1,NaN,Infinity,1.5])assert.equal(claudeCost(H,n,10).unknown,true);
 assert.equal(claudeCost(H,100,10,{cacheRead:1.5}).unknown,true);
 assert.equal(claudeCost(H,100,10,{cacheRead:101}).unknown,true);
 assert.equal(claudeCost(H,100,10,{speed:'fast'}).unknown,true);
 const batch=exactRates('anthropic',H,100001,{batch:true});assert.ok(batch?.ok);assert.deepEqual([batch.rates.input,batch.rates.output],[.25,1.25]);
 const eligibility=batchEligibility({provider:'anthropic',model:H,endpoint:'/v1/messages',children:[{body:{model:H,max_tokens:100,messages:[{role:'user',content:'hi'}]}}],interactive:false});
 assert.equal(eligibility.eligible,false);assert.match(eligibility.reason,/not qualified/);
 const body={model:H,system:'long'.repeat(4000),messages:[{role:'user',content:'continue'}]};
 const cache=planAnthropicCache({model:H,body,mode:'apply',expectedReuses:3});assert.equal(cache.apply,false);assert.equal(cache.body,body);assert.match(cache.reason,/minimum is unverified/);
});

proves({claim:'v6834.a.haiku_admission_forecast',id:'v6834.a.canonical_bound_and_per_request_forecasts',evidence:'production-behavior',sourceRef:'billingEnvelope, roundtableAdmission and hubCost → canonicalTextRates'},()=>{
 const body={model:H,max_tokens:1000,messages:[{role:'user',content:'界'.repeat(40000)}]};
 const n=textTokenEstimate(body).bound;assert.ok(n>100000);
 near(boundedTextRequestUsd('anthropic',H,body)!,(n*1+1000*2.5)/1e6);
 assert.equal(boundedTextRequestUsd('anthropic',H,{...body,messages:[{role:'user',content:[{type:'image',source:{type:'base64',data:'AA=='}}]}]}),null,'unbounded media remains Unknown under existing authority');
 const rt=roundtableSeatEconomics([{speaker:'anthropic',model:H,outputAllowance:1000}], '界'.repeat(40000));
 assert.match(rt.basis,/tokenizer count is not measured/);assert.ok(rt.knownUsd>.05);assert.ok(rt.likelyUsd>=1000*2.5/1e6);
 const rtBound=textTokenEstimate({text:'界'.repeat(40000)}).bound;near(rt.knownUsd,(rtBound*1+1000*2.5)/1e6);
 const t={provider:'anthropic' as const,model:H,promptChars:24000,fileChars:0,rounds:2,thinkFactor:1};
 const q=estimateTaskTyped(t);assert.equal(q.kind,'exact-estimate');if(q.kind!=='exact-estimate')return;
 // One below-threshold and one above-threshold projected request, not a short-tier aggregate or whole aggregate repriced high.
 const x=24000*4+256,y=26000*4+256;
 near(q.estimatedUsd,(x*.1+1500*.5+y*.5+1500*2.5)/1e6);near(estimateTask(t),q.estimatedUsd);
 assert.ok(q.provenance.some(s=>s.includes('tokenizer unmeasured')));
});

proves({claim:'v6834.a.published_price_provenance',id:'v6834.a.accounts_and_registry_share_complete_terms',evidence:'production-behavior',sourceRef:'publishedTextPrices / exactPriceRecord / exactCreativePrice'},()=>{
 const [row]=publishedTextPrices([{provider:'anthropic',model:H}],Date.parse('2026-10-13T00:00:00Z'));
 assert.deepEqual([row.inputPerM,row.outputPerM,row.cachedInputPerM],[.1,.5,.01]);assert.equal(row.source.asOf,'2026-10-13');
 assert.match(row.note!,/100K|threshold/);assert.match(row.note!,/0.50|0.5/);assert.match(row.note!,/1h/);assert.match(row.source.notes!,/independent/);
 const high=exactTextPrice('anthropic',H,{inputTokens:100001})!;assert.deepEqual([high.input,high.output,high.cacheWrite,high.cacheWrite1h],[.5,2.5,.625,1]);
 const p=exactPriceRecord('anthropic',H,'text-tokens')!;assert.equal(p.cacheWrite1h,.2);assert.equal(p.tiers![1].cacheWrite1h,1);
 const v=exactCreativePrice('xai',L);assert.equal(v.status,'exact');assert.match(v.note!,/upscaled|1080p/);assert.match(v.note!,/0.01/);assert.match(v.note!,/2026-10-12/);
});

proves({claim:'v6834.a.lite_pricing',id:'v6834.a.lite_all_resolutions_durations_image_surcharge',evidence:'production-behavior',sourceRef:'costs.estimateCost / canonical pricingRegistry.estimateVideoCost'},()=>{
 for(const [resolution,rate] of [['480p',.02],['720p',.03],['1080p',.14]] as const)for(const seconds of [1,6,15]){
  near(estimateCost('text-to-video',seconds,resolution,1,L).high,seconds*rate);
  near(estimateCost('image-to-video',seconds,resolution,1,L).high,seconds*rate+.01);
  near(estimateVideoCost('xai',L,{resolution,inputSeconds:0,outputSeconds:seconds,inputImages:1})!,seconds*rate+.01);
 }
 for(const seconds of [0,16,1.5])assert.equal(estimateVideoCost('xai',L,{resolution:'720p',inputSeconds:0,outputSeconds:seconds}),null);
 assert.ok(Number.isNaN(estimateCost('reference-to-video',6,'720p',1,L).high));
 assert.equal(estimateVideoCost('xai',L,{resolution:'720p',inputSeconds:6,outputSeconds:6}),null);
 near(estimateCost('text-to-video',6,'720p',1,'grok-imagine-video-1.5').high,.84);
});
proves({claim:'v6834.a.haiku_price_parity',id:'v6834.corrective.added_model_optimizer_states',evidence:'production-behavior',sourceRef:'new Haiku exact prices separate from frozen historical inventory'},()=>{
 for(const mode of ['off','advisory','apply'] as const){setEconomicsOptimization(mode);for(const fail of [false,true]){economicsFaults.quoteThrows=fail;economicsFaults.settlementThrows=fail;assert.deepEqual([rates(100000).input,rates(100000).output,rates(100001).input,rates(100001).output],[.1,.5,.5,2.5]);}}
 economicsFaults.quoteThrows=false;economicsFaults.settlementThrows=false;setEconomicsOptimization('advisory');
});
finishEvidenceSuite('v6.8.3.4 Gate A pricing, unknowns and source parity · fixtures only · $0');
