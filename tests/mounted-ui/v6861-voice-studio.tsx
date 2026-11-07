import '../support/setup';
import {strict as assert} from 'node:assert';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {TaiVoiceStudio,TAI_REFERENCE_LINE} from '../../src/components/TaiVoiceStudio';
import {ttsLauncher} from '../support/v6861-tts-launcher';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const realFetch=globalThis.fetch;
const host=document.createElement('div');document.body.appendChild(host);
const handler=(el:Element,key:string)=>(el as any)[Object.keys(el).find(k=>k.startsWith('__reactProps'))!][key];
const change=async(label:string,value:string)=>{const e=host.querySelector(`[aria-label="${label}"]`)!;await act(async()=>handler(e,'onChange')({target:{value}}));};
const button=(label:string)=>Array.from(host.querySelectorAll('button')).find(b=>b.textContent===label)!;
async function waitFor(f:()=>boolean){for(let i=0;i<300&&!f();i++)await act(async()=>{await new Promise(r=>setTimeout(r,20));});assert.ok(f(),'mounted UI reached expected state');}
const L=await ttsLauncher();const sent:Array<{path:string;body:any}>=[];
globalThis.fetch=((input:RequestInfo|URL,init?:RequestInit)=>{sent.push({path:String(input),body:init?.body?JSON.parse(String(init.body)):null});return L.fetcher(input,init);}) as typeof fetch;
const root=createRoot(host);let selected='';
try{
 await provesAsync({claim:['v6861.voice_studio'],id:'v6861.d2.design_save_lock_preview',evidence:['mounted-ui','production-callsite','production-behavior'],sourceRef:'Voice Calibration studio → real launcher fixture TTS/store/Voice preview'},async()=>{
  const render=()=>root.render(<TaiVoiceStudio activeVoiceId={selected} onUse={id=>{selected=id;render();}}/>);
  await act(async()=>render());await waitFor(()=>host.querySelectorAll('[data-tts-model]').length===7);
  assert.match(host.textContent!,/3.10 GB/);assert.match(host.textContent!,/Fixture/);assert.match(host.textContent!,/permission to use/);
  assert.equal((host.querySelector('[aria-label="Shared preview sentence"]') as HTMLTextAreaElement).value,TAI_REFERENCE_LINE);
  await change('Shared preview sentence','A new design sentence with enough words to save.');
  await act(async()=>button('Play design').click());await waitFor(()=>!(button('Save as voice') as HTMLButtonElement).disabled);
  const design=sent.find(r=>r.path.endsWith('/design'))!;assert.equal(design.body.text,'A new design sentence with enough words to save.');assert.equal(design.body.play,true);
  await act(async()=>button('Save as voice').click());await waitFor(()=>host.querySelectorAll('[data-saved-voice]').length===1);
  const save=sent.find(r=>r.path.endsWith('/voices')&&r.body?.origin==='designed')!;assert.equal(save.body.refText,design.body.text);assert.ok(save.body.audioBase64);
  await act(async()=>button('Lock in').click());assert.match(selected,/qwen:voice:/);/* v6.8.6.4 rewrite: v6.8.6.3 U.1 renamed the chip "Active voice" → "TAI's voice" ("… from the next session" while one is live). */await waitFor(()=>host.textContent!.includes('TAI’s voice'));
  const row=host.querySelector('[data-saved-voice]')!;assert.equal((Array.from(row.querySelectorAll('button')).find(b=>b.textContent==='Delete') as HTMLButtonElement).disabled,true);
  await change('Shared preview sentence','These are entirely new words for the cloned voice.');await act(async()=>button('Play clone').click());await waitFor(()=>sent.some(r=>r.path.endsWith('/preview')));assert.equal(sent.find(r=>r.path.endsWith('/preview'))?.body.text,'These are entirely new words for the cloned voice.');
  await waitFor(()=>!host.textContent!.includes('preview…'));
  await act(async()=>button('Rename').click());await change('Rename voice','TAI keeps this very long voice name after renaming');await act(async()=>button('Save name').click());await waitFor(()=>host.querySelector('[data-saved-voice] strong')?.textContent?.includes('very long')??false);
 });
 await provesAsync({claim:['v6861.voice_studio'],id:'v6861.d2.import_exact_words_guard',evidence:['mounted-ui','production-behavior'],sourceRef:'studio import → voice store exact transcript; live-session preview guards'},async()=>{
  await change('Exact clip transcript','');const input=host.querySelector('[aria-label="Reference WAV"]')!;
  await act(async()=>handler(input,'onChange')({target:{files:[{size:44,name:'ref.wav',arrayBuffer:async()=>new ArrayBuffer(44)}]}}));assert.equal(button('Import voice').disabled,true);
  assert.ok(!sent.some(r=>r.body?.origin==='imported'));
  const clip=Buffer.from(sent.find(r=>r.body?.origin==='designed')!.body.audioBase64,'base64');
  await act(async()=>handler(input,'onChange')({target:{files:[{size:clip.length,name:'tai_ref.wav',arrayBuffer:async()=>clip.buffer.slice(clip.byteOffset,clip.byteOffset+clip.byteLength)}]}}));
  await change('Exact clip transcript','These exact words belong to the imported clip.');
  await act(async()=>button('Import voice').click());await waitFor(()=>host.querySelectorAll('[data-saved-voice]').length===2);
  assert.equal(sent.find(r=>r.body?.origin==='imported')?.body.refText,'These exact words belong to the imported clip.');
  await act(async()=>root.render(<TaiVoiceStudio activeVoiceId={selected} onUse={()=>{}} sessionLive/>));assert.equal(button('Play design').disabled,true);assert.equal(button('Play clone').disabled,true);assert.match(host.textContent!,/End the current voice session/);
 });
}finally{await act(async()=>root.unmount());globalThis.fetch=realFetch;await L.close();}
const M=await ttsLauncher('');globalThis.fetch=M.fetcher;const second=createRoot(host);
try{await provesAsync({claim:['v6861.voice_studio'],id:'v6861.d2.download_states_consent',evidence:['mounted-ui','production-behavior'],sourceRef:'studio missing-model rows, size-bound download consent'},async()=>{
 await act(async()=>second.render(<TaiVoiceStudio onUse={()=>{}}/>));await waitFor(()=>host.querySelectorAll('[data-tts-model]').length===7);assert.match(host.textContent!,/Download model · 1.63 GB/);
 await act(async()=>button('Download').click());assert.ok(host.querySelector('[aria-label="Confirm model download"]'));await act(async()=>button('Download 3.10 GB').click());await waitFor(()=>host.querySelector('[data-tts-model="base-1.7b-8bit"]')?.textContent?.includes('Downloaded')??false);
});}finally{await act(async()=>second.unmount());globalThis.fetch=realFetch;await M.close();}
const unavailable=await ttsLauncher('all-downloaded,not-installed');let setupRequested:any=null, previewFailed=false;
globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
 if(String(input).endsWith('/tai/tts/preview')){previewFailed=true;return new Response(JSON.stringify({error:'PermissionError: cache lookup denied',code:'cache-resolution'}),{status:502});}
 if(String(input).endsWith('/tai/tts/setup')){setupRequested=JSON.parse(String(init?.body));return new Response(JSON.stringify({accepted:true}),{status:202});}
 const response=await unavailable.fetcher(input,init);
 if(String(input).endsWith('/tai/tts/status')){const b=await response.json();b.runtime.setup.supported=true;if(setupRequested){b.runtime.installed=true;b.worker.state='ready';}if(previewFailed)b.worker.synthesis={repo:null,weightsPresent:null,snapshotResolvable:false,modelLoaded:false,synthesisReady:false,error:{code:'cache-resolution',message:'PermissionError: cache lookup denied'}};return new Response(JSON.stringify(b));}return response;
}) as typeof fetch;const third=createRoot(host);
try{await provesAsync({claim:['v6861.voice_studio'],id:'v6861.runtime.installed_weights_unavailable_runtime_ui',evidence:['mounted-ui','production-behavior'],sourceRef:'studio runtime warning independent of installed models'},async()=>{
 await act(async()=>third.render(<TaiVoiceStudio onUse={()=>{}}/>));await waitFor(()=>host.querySelectorAll('[data-tts-model]').length===7);
 assert.match(host.textContent!,/Voice engine needs setup/);assert.ok(!host.textContent!.includes('Not downloaded'));assert.equal(button('Preview').disabled,true);
 const sections=Array.from(host.querySelectorAll('section[aria-label],details[aria-label]')).map(e=>e.getAttribute('aria-label'));assert.ok(sections.indexOf('Preset voices')<sections.indexOf('Models'));
 assert.ok(button('Set up voice engine'));await act(async()=>button('Set up voice engine').click());assert.ok(host.querySelector('[aria-label="Approve voice engine setup"]'));assert.match(host.textContent!,/Existing model weights stay where they are/);
 assert.equal(setupRequested,null);await act(async()=>button('Approve installation').click());await waitFor(()=>setupRequested!==null&&!button('Preview').disabled);assert.ok(setupRequested.consent.manifestId);assert.ok(setupRequested.consent.destination);assert.ok(setupRequested.consent.networkBytes>0);
});
 await provesAsync({claim:['v6861.voice_studio'],id:'v6861.cache.preview_error_visible',evidence:['mounted-ui','production-behavior'],sourceRef:'ready worker + installed weights; failed preview preserves error and refreshes diagnostics'},async()=>{
  await act(async()=>button('Preview').click());await waitFor(()=>host.textContent!.includes('cache lookup denied')&&!host.textContent!.includes('preview…'));
  assert.match(host.textContent!,/cache-resolution: PermissionError/);assert.match(host.textContent!,/Synthesis unverified/);assert.ok(!host.textContent!.includes('Playing through LocAI Voice.'));
 });}finally{await act(async()=>third.unmount());globalThis.fetch=realFetch;await unavailable.close();}
const partial=await ttsLauncher('all-downloaded');let phase=0;const requested:string[]=[];
globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{
 const path=String(input);requested.push(path);
 const voices=path.endsWith('/voices'),models=path.includes('/models?'),status=path.endsWith('/status');
 if((phase===0&&voices)||(phase===1&&(models||status))||(phase===2&&voices))return new Response(JSON.stringify({code:'cache-resolution',error:'PermissionError: /Users/owner/private token=hf_abc'}),{status:502});
 const response=await partial.fetcher(input,init);
 if(phase===2&&models){const body=await response.json();body.models=body.models.map((m:any)=>({...m,downloaded:null,snapshotResolvable:false,cacheError:{code:'cache-resolution',message:'PermissionError: /Users/owner/private token=hf_abc'}}));return new Response(JSON.stringify(body));}
 if(phase===2&&status){const body=await response.json();body.worker.state='unknown';return new Response(JSON.stringify(body));}
 return response;
}) as typeof fetch;const fourth=createRoot(host);
try{
 await provesAsync({claim:['v6861.voice_studio'],id:'v6861.discovery.partial_refresh',evidence:['mounted-ui','production-behavior'],sourceRef:'real fixture launcher responses with independent endpoint failures; successes commit and survive subsequent errors'},async()=>{
  await act(async()=>fourth.render(<TaiVoiceStudio onUse={()=>{}}/>));await waitFor(()=>host.querySelectorAll('[data-tts-model]').length===7&&host.textContent!.includes('Voices: cache-resolution'));
  assert.match(host.textContent!,/Runtime installed · Worker ready/);assert.match(host.textContent!,/Weights present/);assert.ok(!host.textContent!.includes('hf_abc'));assert.ok(!host.textContent!.includes('/Users/owner'));
  phase=1;await act(async()=>button('Refresh voices & models').click());await waitFor(()=>host.textContent!.includes('Models: cache-resolution')&&host.textContent!.includes('Runtime: cache-resolution')&&host.textContent!.includes('Ryan'));
  assert.equal(host.querySelectorAll('[data-tts-model]').length,7);assert.match(host.textContent!,/Runtime installed · Worker ready/);
 });
 await provesAsync({claim:['v6861.voice_studio'],id:'v6861.discovery.retained_models_and_runtime',evidence:['mounted-ui','production-behavior'],sourceRef:'inconclusive model refresh preserves installed rows and voice roster; installed runtime + unknown worker never offers reinstall'},async()=>{
  phase=2;await act(async()=>button('Refresh voices & models').click());await waitFor(()=>host.textContent!.includes('Previously verified installed')&&host.textContent!.includes('Worker unknown'));
  assert.equal(host.querySelectorAll('[data-tts-model]').length,7);assert.match(host.textContent!,/Ryan/);assert.ok(!button('Set up voice engine'));assert.ok(!button('Retry setup'));
  assert.match(host.textContent!,/PermissionError/);assert.ok(!host.textContent!.includes('hf_abc'));assert.ok(!host.textContent!.includes('/Users/owner'));
  assert.ok(!requested.some(path=>/\/(setup|download|delete)$/.test(path)));
 });
}finally{await act(async()=>fourth.unmount());globalThis.fetch=realFetch;await partial.close();}
finishEvidenceSuite('v6861-voice-studio');
