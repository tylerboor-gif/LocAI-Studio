import {createElement,act} from 'react';
import TestRenderer from 'react-test-renderer';
import {TextToImagePage} from '../../src/pages/TextToImage';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {createCreativeSpendSink,creativeMeta} from '../../src/utils/creativeSpend';
import {idbPutStrict,idbGetStrict,idbKeys} from '../../src/utils/idb';
import {ensureLedgerLoaded} from '../../src/utils/ledger';
import {queryLedgerHistory} from '../../src/utils/ledgerHistory';
import {generateTextToImage,generateImage,generateMultiImageEdit} from '../../src/utils/api';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await ensureLedgerLoaded();
await provesAsync({claim:'v6842.r1.creative_attribution',id:'r1.creative.exact_receipts_single_projection_and_confidence',evidence:'production-behavior',sourceRef:'App creative sink → canonical billing fields / projectLedgerReceipt; provider-fixture receipts only'},async()=>{
 const legacy='{"id":"legacy-unattributed","at":1,"provider":"xai","space":"xai","usd":0.3}';await idbPutStrict('ledger:legacy-unattributed',legacy);
 const sink=createCreativeSpendSink();let total=0;const bump=(n:number)=>{total+=n;};
 for(const [provider,surface,kind] of [['xai','text-to-image','image'],['xai','image-to-image','image'],['xai','multi-image-edit','image'],['gpt','gpt-image','image'],['gpt','gpt-image-edit','image'],['gemini','gemini-image','image'],['gemini','gemini-image-edit','image'],['xai','text-to-video','video'],['xai','image-to-video','video'],['xai','reference-to-video','video'],['gpt','gpt-video','video'],['gemini','gemini-video','video']] as const){
  const id='r1-'+surface,model='exact-executed-'+surface;const estimated={economicRequestId:id,estimatedUsd:3,confidence:'estimated' as const,source:'Recorded fixture forecast'};
  await sink.report(provider,3,creativeMeta(model,surface,estimated,kind),bump);
  let page=await queryLedgerHistory({requestId:id});assert.equal(page.rows.length,1);assert.equal(page.rows[0].spendClassification,'unknown');assert.equal(page.summary.knownUsd,0,'estimate never known');assert.equal(page.rows[0].billing?.expectedUsd,3);
  const derived={economicRequestId:id,usd:.2,confidence:'derived' as const,source:'Recorded fixture derived',serviceUnits:kind==='video'?{video_seconds:6}:{output_images:2}};
  await sink.report(provider,.2,creativeMeta(model,surface,derived,kind),bump);await sink.report(provider,.2,creativeMeta(model,surface,derived,kind),bump);
  const actual={...derived,usd:.25,confidence:'actual' as const,source:'Recorded fixture provider actual'};await sink.report(provider,.25,creativeMeta(model,surface,actual,kind),bump);await sink.report(provider,.25,creativeMeta(model,surface,actual,kind),bump);
  await sink.report(provider,3,creativeMeta(model,surface,estimated,kind),bump);page=await queryLedgerHistory({requestId:id});assert.equal(page.rows.length,1);assert.equal(page.rows[0].model,model);assert.equal(page.rows[0].usd,.25);assert.equal(page.rows[0].billing?.pricingConfidence,'actual');assert.equal(page.rows[0].economicRequestId,id);assert.equal(page.rows[0].jobId,undefined);assert.equal(page.rows[0].inputTokens,undefined);assert.equal(page.rows[0].images,kind==='image'?2:undefined);assert.equal(page.rows[0].videoSeconds,kind==='video'?6:undefined);
 }
 assert.ok(Math.abs(total-3)<1e-9,'one .25 net session increment per request including duplicates and late correction');
 await sink.report('xai',9,creativeMeta('known-attempt','cancelled-video',{economicRequestId:'cancelled',confidence:'unknown',estimatedUsd:9,source:'Polling cancelled; billing unknown'},'video'),bump);await sink.report('xai',0,creativeMeta('known-attempt','missing-usage',{economicRequestId:'missing',confidence:'actual',source:'No amount returned'},'image'),bump);assert.equal((await queryLedgerHistory({requestId:'missing'})).rows[0].spendClassification,'unknown');assert.equal((await queryLedgerHistory({requestId:'cancelled'})).rows[0].videoSeconds,undefined);assert.equal(total,3);
 assert.equal(await idbGetStrict('ledger:legacy-unattributed'),legacy);assert.equal((await idbKeys('ledger:')).length,15);
 const tokenReceipt={economicRequestId:'image-token-basis',usd:.1,inputTokens:20,outputTokens:10,confidence:'derived' as const,source:'Canonical image token receipt'};await sink.report('gpt',.1,creativeMeta('exact-token-image','gpt-image',tokenReceipt,'image',1,'tokens'),bump);const tokenRow=(await queryLedgerHistory({requestId:'image-token-basis'})).rows[0];assert.equal(tokenRow.pricingBasis,'tokens');assert.equal(tokenRow.inputTokens,20);assert.equal(tokenRow.outputTokens,10);assert.equal(tokenRow.images,1);
});
await provesAsync({claim:'v6842.r1.creative_attribution',id:'r1.xai.actual_sender_correlations_and_returned_image_count',evidence:'wire-request',sourceRef:'Existing xAI text/edit/multi senders → original broker settlement → metadata-only receipt callback'},async()=>{
 let calls=0;globalThis.fetch=async()=>{calls++;return Response.json({data:[{b64_json:'AAAA'}],usage:{cost_in_usd_ticks:1000000}});};
 class Reader {result='data:image/png;base64,AAAA';onload?: (e:unknown)=>void;onerror?: (e:unknown)=>void;readAsDataURL(){queueMicrotask(()=>this.onload?.({target:this}));}}
 Object.assign(globalThis,{FileReader:Reader});
 const receipts:any[]=[];const onReceipt=(r:any)=>receipts.push(r);
 await generateTextToImage('fixture','image',{model:'grok-imagine-image',onReceipt});
 await generateImage('fixture','image',new File(['fixture'],'fixture.png',{type:'image/png'}),{model:'grok-imagine-image',onReceipt});
 await generateMultiImageEdit('fixture','image',[new File(['fixture'],'fixture.png',{type:'image/png'})],{model:'grok-imagine-image',onReceipt});
 assert.equal(receipts.length,3);assert.equal(new Set(receipts.map(r=>r.economicRequestId)).size,3);assert.ok(receipts.every(r=>r.economicRequestId&&r.serviceUnits.output_images===1));assert.equal(calls,3);
});
await provesAsync({claim:'v6842.r1.creative_attribution',id:'r1.creative.actual_page_callback_to_canonical_sink',evidence:'production-mount',sourceRef:'Real TextToImagePage Generate → fixture HTTP sender → receipt callback → same App sink → canonical Ledger/session delta'},async()=>{
 globalThis.fetch=async()=>Response.json({data:[{b64_json:'AAAA'}],usage:{cost_in_usd_ticks:1000000}});
 const sink=createCreativeSpendSink();let received:any,total=0,generated=0;let r!:TestRenderer.ReactTestRenderer;
 await act(async()=>{r=TestRenderer.create(createElement(TextToImagePage,{apiKey:'fixture',injectedPrompt:'recorded fixture image',onPromptConsumed(){},onSavePrompt(){},onGenerated(){generated++;},onSpend:(usd,meta)=>{received=meta;void sink.report('xai',usd,meta!,n=>{total+=n;});}}));});
 try{
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});const button=r.root.findAll(n=>n.type==='button'&&n.props.title==='Generate')[0];assert.ok(button);assert.equal(button.props.disabled,false);await act(async()=>button.props.onClick());
  for(let n=0;n<60&&!generated;n++)await act(async()=>{await new Promise(resolve=>setTimeout(resolve,20));});await sink.flush();
  assert.equal(generated,1);assert.equal(received.model,'grok-imagine-image-2.0');assert.equal(received.surface,'text-to-image');assert.ok(received.receipt.economicRequestId);const page=await queryLedgerHistory({requestId:received.receipt.economicRequestId});assert.equal(page.rows.length,1);assert.equal(page.rows[0].model,received.model);assert.equal(total,received.receipt.usd);
 }finally{await act(async()=>r.unmount());}
});
finishEvidenceSuite('Creative receipt projection / deterministic provider fixtures; zero live calls');
