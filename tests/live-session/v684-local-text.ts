import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { TaiSessionController } from '../../src/utils/tai/sessionController';
import { createLocalTextAdapter } from '../../src/utils/tai/localTextAdapter';
import { createQwenResponder } from '../../src/utils/tai/qwenResponder';
import { transcriptLines } from '../../src/utils/tai/sessionProtocol';
const identity={id:'mlx-community/Qwen3.5-4B-MLX-4bit',runtime:'mlx-vlm',runtimeVersion:'0.7.8',configSha256:'a'.repeat(64),contextTokens:16384,fixture:false};
const calls:Array<{path:string;body:any}>=[];let release=()=>{},hold=false;
// v6.8.7.1 Gate 0: resolves when the held /generate actually reaches the wire, so Stop is timed after the request is sent.
let generateSent:()=>void=()=>{};const nextGenerate=()=>new Promise<void>(r=>{generateSent=r;});
const fetchImpl=(async(input:RequestInfo|URL,init?:RequestInit)=>{const path=String(input),body=JSON.parse(String(init?.body??'{}'));calls.push({path,body});
  assert.ok(path.startsWith('/launcher/tai/local/'),'no native speech/microphone/provider path');
  if(path.endsWith('/status'))return Response.json({state:'ready',configured:{pythonExists:true,modelExists:true},health:{identity}});
  if(!path.endsWith('/generate'))return Response.json({ok:true});
  generateSent();
  let ended=false;
  return new Response(new ReadableStream({cancel(){ended=true;},start(c){const emit=(e:unknown)=>c.enqueue(new TextEncoder().encode(JSON.stringify({...e as object,requestId:body.requestId})+'\n'));
    emit({type:'started',identity});emit({type:'text',text:'A genuine local text path. '});
    const finish=()=>{if(ended)return;ended=true;emit({type:'text',text:'No microphone or speech was requested.'});emit({type:'completed',metrics:{promptTokens:50,outputTokens:12,completionMs:5}});c.close();};release=finish;if(!hold)finish();}}));
}) as typeof fetch;
await provesAsync({claim:['v684.e02','v684.e05'],id:'v684.local.text_intelligence_independent_of_native_voice',evidence:['production-behavior','production-callsite'],sourceRef:'Shared controller → text-only local adapter → same real Qwen request/parser, no capture/speech'},async()=>{
  const c=new TaiSessionController({adapters:{'qwen-text':()=>createLocalTextAdapter(createQwenResponder({fetchImpl}))}});
  await c.start('qwen-text');assert.equal(c.currentAdapter?.capabilities.capture,false);assert.equal(c.audio.holder('microphone'),undefined);
  await c.say('Explain local inference.');let a=c.getSnapshot().turns[1];assert.equal(a.role,'assistant');if(a.role==='assistant'){
    assert.equal(a.source,'qwen-local');assert.equal(a.speechSource,'none');assert.equal(a.delivery,'text-only');assert.equal(a.heardBasis,'text-shown');assert.equal(a.model?.resolved,identity.id);assert.equal(a.generationReceipt?.outputTokens,12);
  }
  assert.match(transcriptLines(c.getSnapshot())[1].note,/Qwen 3\.5 4B.*text only/);assert.equal(c.getSnapshot().privacy.egress,'none');
  await c.say('What did you just say?');const request=calls.filter(c=>c.path.endsWith('/generate')).at(-1)!.body;
  assert.ok(request.messages.some((m:any)=>m.role==='assistant'&&m.content.startsWith('A genuine local text path')));
  hold=true;const sent=nextGenerate();const waiting=c.say('A slow response.');await sent;
  await c.interrupt();release();await waiting;assert.equal(c.getSnapshot().activeResponseId,null);assert.ok(calls.some(c=>c.path.endsWith('/cancel')));
  // Stop before the request is sent: no /generate leaves, and no reply text appears.
  const generatesBefore=calls.filter(c=>c.path.endsWith('/generate')).length,turnsBefore=c.getSnapshot().turns.length;
  const early=c.say('Stop me before I am sent.');for(let i=0;i<100&&!c.getSnapshot().activeResponseId;i++)await Promise.resolve();
  assert.ok(c.getSnapshot().activeResponseId,'the turn is active before the request is sent');
  assert.equal(calls.filter(c=>c.path.endsWith('/generate')).length,generatesBefore,'no request sent yet');
  await c.interrupt();release();await early;await new Promise(r=>setTimeout(r,20));
  assert.equal(calls.filter(c=>c.path.endsWith('/generate')).length,generatesBefore,'Stop before send: no /generate');
  const reply=c.getSnapshot().turns.slice(turnsBefore).find(t=>t.role==='assistant');
  assert.ok(!reply||reply.role!=='assistant'||!/genuine local text path/.test((reply as any).text??''),'Stop before send: no reply');
  assert.equal(c.getSnapshot().activeResponseId,null);
  await c.stop();assert.equal(c.getSnapshot().state,'stopped');assert.ok(calls.some(c=>c.path.endsWith('/stop')));assert.equal(c.audio.holder('microphone'),undefined);
});
finishEvidenceSuite('v6.8.4 independent local text intelligence; deterministic Qwen wire fixture only, no hardware/provider call');
