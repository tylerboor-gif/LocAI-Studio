import '../support/setup';
import {strict as assert} from 'node:assert';
import {generateTextToVideo,generateVideo} from '../../src/utils/api';
import {validateLiteBasicBody,xaiVideoModeAllowed,XAI_VIDEO_LITE} from '../../src/data/xaiVideoContracts';
import {buildImagineVideoCompositionBody} from '../../src/utils/xaiImagine';
import {getRequestTrace} from '../../src/utils/requestTrace';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';

const model=XAI_VIDEO_LITE.model;
const originalFetch=globalThis.fetch,originalTimer=globalThis.setTimeout,originalReader=globalThis.FileReader;
let bodies:any[]=[];let cancelAfterSubmit:AbortController|undefined;let final:any={status:'done',video:{url:'https://fixture.invalid/video.mp4'},usage:{cost_in_usd_ticks:1800000000}};
(globalThis as any).FileReader=class{result='data:image/png;base64,AA==';onload:any;readAsDataURL(){this.onload({target:this});}};
globalThis.setTimeout=((cb:any,ms:any,...args:any[])=>originalTimer(cb,ms===3000?0:ms,...args)) as typeof setTimeout;
globalThis.fetch=(async(url,init)=>{
 if(String(url)==='/v1/videos/generations'){bodies.push(JSON.parse(String(init?.body)));cancelAfterSubmit?.abort();return Response.json({request_id:'fixture-lite'});}
 if(String(url)==='/v1/videos/fixture-lite')return Response.json(final);
 if(String(url).includes('fixture.invalid'))return new Response(new Blob(['fixture-video']));
 throw new Error(`Unexpected fixture endpoint ${url}`);
}) as typeof fetch;
async function text(){let receipt:any;await generateTextToVideo('fixture','  slow pan  ',6,'720p','16:9',model,undefined,undefined,undefined,r=>receipt=r);return receipt;}
try{
 await provesAsync({claim:'v6834.a.lite_wire',id:'v6834.a.basic_submit_poll_and_receipt',evidence:['wire-request','production-callsite'],sourceRef:'generateTextToVideo / generateVideo → submitXaiVideoRequest → existing pollVideoJob'},async()=>{
  const a=await text();assert.equal(a.confidence,'actual');assert.equal(a.estimatedUsd,.18);assert.equal(a.pricingAsOf,'2026-10-12');assert.ok(a.usd>0);
  assert.deepEqual(bodies[0],{model,prompt:'slow pan',duration:6,resolution:'720p'});
  let b:any;await generateVideo('fixture','move',new File(['img'],'fixture.png',{type:'image/png'}),6,'480p',model,undefined,undefined,undefined,r=>b=r);
  assert.ok(Math.abs(b.estimatedUsd-.13)<1e-12);assert.deepEqual(bodies.at(-1),{model,prompt:'move',image:{url:'data:image/png;base64,AA=='},duration:6,resolution:'480p'});
  const trace=getRequestTrace().filter(t=>t.model===model).at(-1)!;assert.equal(trace.usage?.pricingAsOf,'2026-10-12');
  for(const ticks of [null,undefined,-1,1.5,'0']){final={status:'done',video:{url:'https://fixture.invalid/video.mp4'},usage:{cost_in_usd_ticks:ticks}};const r=await text();assert.equal(r.usd,undefined);assert.equal(r.confidence,'estimated');assert.equal(r.estimatedUsd,.18);}
  final={status:'failed',error:'fixture failure'};let failed:any;await assert.rejects(generateTextToVideo('fixture','move',6,'720p','auto',model,undefined,undefined,undefined,r=>failed=r));assert.equal(failed.confidence,'unknown');assert.equal(failed.usd,undefined);
  final={status:'queued'};const abort=new AbortController();abort.abort();await assert.rejects(generateTextToVideo('fixture','move',6,'720p','auto',model,undefined,abort.signal),/abort|cancel/i);
  cancelAfterSubmit=new AbortController();let cancelled:any;const n=bodies.length;
  await assert.rejects(generateTextToVideo('fixture','move',6,'720p','auto',model,undefined,cancelAfterSubmit.signal,undefined,r=>cancelled=r),/cancel/i);
  assert.equal(bodies.length,n+1);assert.equal(cancelled.confidence,'unknown');assert.equal(cancelled.usd,undefined);assert.equal(cancelled.pricingAsOf,'2026-10-12');assert.equal(cancelled.estimatedUsd,.18);cancelAfterSubmit=undefined;
  let timeout:any;const before=bodies.length;
  await assert.rejects(generateTextToVideo('fixture','move',6,'720p','auto',model,undefined,undefined,undefined,r=>timeout=r),/timed out/i);
  assert.equal(bodies.length,before+1);assert.equal(timeout.confidence,'unknown');assert.equal(timeout.usd,undefined);assert.equal(timeout.pricingAsOf,'2026-10-12');assert.equal(timeout.estimatedUsd,.18);
 });
 await provesAsync({claim:'v6834.a.lite_negative',id:'v6834.a.unsupported_fields_and_advanced_modes_block_before_fetch',evidence:['wire-request','production-callsite'],sourceRef:'Lite validator / pure composer / basic sender'},async()=>{
  const basic={model,prompt:'move',duration:6,resolution:'720p'};
  for(const field of ['reference_images','reference_audios','last_frame','first_frame','video','voice_id','generate_audio','aspect_ratio'])assert.throws(()=>validateLiteBasicBody(model,'text-to-video',{...basic,[field]:[]}));
  for(const mode of ['reference-to-video','video-edit','video-extension','advanced-composition']){assert.equal(xaiVideoModeAllowed(model,mode),false);assert.throws(()=>validateLiteBasicBody(model,mode,basic));}
  assert.throws(()=>buildImagineVideoCompositionBody({model,prompt:'move',duration:6,resolution:'720p'} as never),/Lite/);
  const n=bodies.length;await assert.rejects(generateTextToVideo('fixture','move',6,'720p','auto',model,undefined,undefined,['voice-id']),/reference_audios/);assert.equal(bodies.length,n);
  for(const duration of [0,16,1.5]){await assert.rejects(generateTextToVideo('fixture','move',duration,'720p','auto',model));assert.equal(bodies.length,n);}
 });
 proves({claim:'v6834.a.lite_limits',id:'v6834.a.all_basic_limit_combinations',evidence:'production-behavior',sourceRef:'canonical Lite contract'},()=>{for(const resolution of XAI_VIDEO_LITE.resolutions)for(const duration of [1,15])validateLiteBasicBody(model,'text-to-video',{model,prompt:'move',duration,resolution});});
}finally{globalThis.fetch=originalFetch;globalThis.setTimeout=originalTimer;globalThis.FileReader=originalReader;}
finishEvidenceSuite('v6.8.3.4 Lite basic production wire and negative modes · deterministic · $0');
