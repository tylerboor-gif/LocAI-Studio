import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
import {TaiSessionUsage} from '../../src/components/TaiSessionUsage';
import {StudioRail} from '../../src/components/StudioRail';
import {newTaiSession,type TaiSessionV1} from '../../src/utils/tai/sessionProtocol';
import {horizon,horizonFrame,HORIZON_DEFAULTS,__resetHorizonForTests} from '../../src/components/tai/horizon/horizonBus';
Object.assign(globalThis,{innerWidth:1440,innerHeight:1000,devicePixelRatio:1});
const text=(n:TestRenderer.ReactTestInstance):string=>n.children.map(c=>typeof c==='string'?c:text(c)).join(' ');
await provesAsync({claim:['v684.d09','v684.d10','v684.e01'],id:'v684.r1.current_tai_usage_not_hub_or_invoice',evidence:'production-mount',sourceRef:'Existing StudioRail override → actual controller-session read-only facts; canonical pre-estimated observations'},async()=>{
 let s=newTaiSession({sessionId:'r1-usage',mode:'text',at:1});let r!:TestRenderer.ReactTestRenderer;
 const mount=()=> <StudioRail pageLabel="Test Lab" pinned onTogglePin={()=>{}} spend={[{label:'Hub unrelated',value:'$999'}]} queueCount={0} spendOverride={<TaiSessionUsage session={s}/>}/>;
 try{
  await act(async()=>{r=TestRenderer.create(mount());});assert.match(text(r.root),/Idle \/ No current TIA usage/ /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA) */);assert.doesNotMatch(text(r.root),/Hub unrelated|\$999|Spend this session/);
  s={...newTaiSession({sessionId:'local-qwen',mode:'qwen-text',at:1}),state:'listening'};await act(async()=>r.update(mount()));assert.match(text(r.root),/zero external inference API charge/);assert.match(text(r.root),/Hardware energy\/compute costs are not measured/);assert.match(text(r.root),/Unknown/);
  s={...newTaiSession({sessionId:'xai',mode:'xai-realtime',at:1}),state:'listening',spend:{...s.spend,kind:'xai-realtime-minute',elapsedMs:60000,estimateUsd:.08,ratePerMinuteUsd:.08,confidence:'derived',toolsEnabled:[],toolChargesUsd:0}};await act(async()=>r.update(mount()));assert.match(text(r.root),/\$0.08.*derived/);assert.match(text(r.root),/not an actual invoice/);
  for(const tier of ['free','paid'] as const){s={...newTaiSession({sessionId:'google-'+tier,mode:`gemini-live-${tier}`,at:1}),state:'listening',billing:{provider:'gemini',profileId:tier==='free'?'gemini-live-free':'gemini-existing-paid',tier,costClass:tier==='free'?'conditional-free':'paid',modality:'tokens',entitlement:'unverified',pricingAsOf:'2026-10-14'},economicRequestId:'canonical-existing-ref',providerUsage:[{at:2,responseId:null,raw:{totalTokenCount:1000},estimatedUsd:.123,provenance:'Actual fixture observation'},{at:3,responseId:null,raw:{totalTokenCount:2000},estimatedUsd:.234,provenance:'Potentially cumulative snapshot'}]};
   await act(async()=>r.update(mount()));const out=text(r.root);assert.match(out,/Session total: Unknown/);assert.match(out,/2\s+provider-reported usage observations/);assert.doesNotMatch(out,/\$0.36|\$0.357/);assert.doesNotMatch(out,/canonical-existing-ref/,'receipt references are behind the pill until asked (v6.8.8.3 G2b)');assert.equal(r.root.findAll(n=>n.type==='button'&&String(n.props.className??'').includes('ui-detail-pill')&&/Provider usage and receipt references/.test(text(n))).length,1,'one pill opens the receipts');if(tier==='free'){assert.match(out,/entitlement unverified/);assert.doesNotMatch(out,/Paid USD per million/);}
  }
  await act(async()=>r.update(<StudioRail pageLabel="Hub" pinned onTogglePin={()=>{}} spend={[{label:'Hub unrelated',value:'$999'}]} queueCount={0}/>));assert.match(text(r.root),/Spend this session/);assert.match(text(r.root),/Hub unrelated/);
 }finally{await act(async()=>r.unmount());}
});
proves({claim:['v684.b06','v684.e05'],id:'v684.r1.resting_30_60_same_simulation_reduced_policy',evidence:'production-behavior',sourceRef:'Actual Horizon bus uniform projection; cadence changes no accepted shader/geometry'},()=>{
 const sample=(fps:30|60,reduced=false)=>{__resetHorizonForTests();const detach=horizon.attach({anchor:()=>({x:640,y:400,radius:120}),stage:()=>({x:200,y:100,w:880,h:650})});horizon.publish({mode:'full',state:'rest',reduced,settings:{...HORIZON_DEFAULTS,restFps:fps}});let f=horizonFrame(0);for(let i=1;i<=600;i++)f=horizonFrame(i*1000/60);detach();return f;};
 const old=sample(30),next=sample(60);assert.equal(old.targetFps,30);assert.equal(next.targetFps,60);assert.deepEqual(old.u,next.u,'identical time/geometry/hex sampling, draw rate only');assert.equal(sample(60,true).targetFps,0,'settled reduced-motion stays stopped');assert.equal(HORIZON_DEFAULTS.restFps,60);
});
finishEvidenceSuite('R1 truthful current-session usage and deterministic cadence policy; no invoice or Mac GPU acceptance');
