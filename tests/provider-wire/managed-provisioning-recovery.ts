import '../support/setup';
import {strict as assert} from 'node:assert';
import {runProviderExecution,type ExecutionRequest} from '../../src/utils/providerExecution';
import {ProviderExecutionError} from '../../src/utils/providerExecutionError';
import {idbGetStrict,idbPutStrict} from '../../src/utils/idb';
import {flushBudgetWrites} from '../../src/utils/inferenceBroker';
import {economicSnapshot} from '../../src/utils/durableBudget';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const originalFetch=globalThis.fetch;
const json=(value:unknown,status=200,id='fixture-request')=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','request-id':id}});
function fixture(scope:string,mode:'rejected-environment'|'lost-session'|'lost-upload'|'lost-attachment'|'normal') {
 const calls:Array<{url:string;method:string}>=[];let rejected=false;
 const request:ExecutionRequest={config:{environmentId:'anthropic-managed',allowUnknownCost:true},provider:'anthropic',model:'claude-sonnet-5-5',key:'fixture',surface:'hub',scopeId:scope,actionId:scope,prompt:'Return result.txt',system:'Authorized fixture',files:[{name:'input.txt',text:'Retain this input'}],requiredOutputs:['result.txt'],budget:{id:`provision-${scope}`,ceilingUsd:5,allowUnknownPricing:true},signal:new AbortController().signal,importFiles:async files=>{assert.equal(files[0].name,'result.txt');assert.equal(files[0].text,'Retained result');}};
 globalThis.fetch=async(input,init)=>{
  const url=String(input),method=init?.method??'GET';calls.push({url,method});
  if(url.endsWith('/agents'))return json({id:`agent-${scope}`},200,'agent-request');
  if(url.endsWith('/environments')){if(mode==='rejected-environment'&&!rejected){rejected=true;return json({error:{message:'Invalid fixture environment',type:'invalid_request_error'}},400,'rejected-request');}return json({id:`environment-${scope}`},200,'environment-request');}
  if(url.endsWith('/files')&&method==='POST'){assert.ok(init?.body instanceof FormData);if(mode==='lost-upload')throw new TypeError('Upload response lost');return json({id:`input-${scope}`},200,'upload-request');}
  if(url.endsWith('/sessions')){if(mode==='lost-session')return json({error:{message:'Response lost upstream'}},502,'lost-session-request');const body=JSON.parse(String(init?.body));assert.equal(body.agent,`agent-${scope}`);assert.equal(body.environment_id,`environment-${scope}`);assert.equal(body.resources[0].file_id,`input-${scope}`);return json({id:`session-${scope}`},200,'session-request');}
  if(url.endsWith('/events')&&method==='POST')return json({data:[{id:'sent'}]});
  if(url.endsWith('/resources')&&method==='POST'){assert.equal(mode,'lost-attachment');return json({error:{message:'Attachment outcome lost'}},502,'attachment-request');}
  if(url.endsWith(`/session-${scope}`))return json({status:'idle',usage:{list_cost:{currency:'USD',amount:'5'},input_tokens:10,output_tokens:2,active_seconds:1}});
  if(url.endsWith(`/environment-${scope}`))return json({status:'active'});
  if(url.includes('/events?'))return json({data:[{id:'sent',type:'user.message',processed_at:'2026-10-06T00:00:00Z'},{type:'session.status_idle',processed_at:'2026-10-06T00:00:01Z',stop_reason:'end_turn'},{type:'agent.message',content:[{type:'text',text:'Done'}]}]});
  if(url.includes('/files?scope_id='))return json({data:[{id:'result-file',filename:'result.txt',mime_type:'text/plain'}],has_more:false});
  if(url.endsWith('/result-file/content'))return new Response('Retained result');
  throw new Error(`Unexpected provisioning fixture ${method} ${url}`);
 };
 const stateKey=`execution:${scope}:anthropic-managed:${request.model}`;
 const journal=async()=>JSON.parse(String(await idbGetStrict(`${stateKey}:provisioning`))) as {operations:Array<{key:string;state:string;resourceId?:string;requestId?:string}>};
 const count=(suffix:string)=>calls.filter(c=>c.method==='POST'&&c.url.endsWith(suffix)).length;
 return {request,calls,stateKey,journal,count};
}
await provesAsync({claim:['hub.lifecycle.crash_stop_resume_ownership','hub.budget.exposure_basis_and_policy'],id:'managed.provisioning.confirmed_partial_setup',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → strict provisioning journal → actual inferenceFetch + IndexedDB'},async()=>{
 const f=fixture('confirmed-partial','rejected-environment');
 await assert.rejects(()=>runProviderExecution(f.request),e=>e instanceof ProviderExecutionError&&e.evidence.status===400);
 const partial=await f.journal();assert.equal(partial.operations.find(o=>o.key==='agent')!.resourceId,'agent-confirmed-partial');assert.equal(partial.operations.find(o=>o.key==='environment')!.state,'rejected');
 const done=await runProviderExecution(f.request);assert.equal(done.status,'completed');assert.equal(f.count('/agents'),1);assert.equal(f.count('/environments'),2);assert.equal(f.count('/sessions'),1);assert.equal(f.count('/files'),1);
 const retained=await f.journal();assert.equal(retained.operations.find(o=>o.key==='agent')!.requestId,'agent-request');assert.equal(retained.operations.find(o=>o.key.startsWith('session:'))!.resourceId,done.environmentId);
 await flushBudgetWrites();const economic=economicSnapshot(f.request.budget as never);assert.equal(economic.activeReservationUsd,0);assert.equal(economic.settledKnownUsd,.05);assert.ok(economic.requests.some(r=>r.stage==='agent-create'&&r.providerRequestId==='agent-request'&&r.state==='unresolved'));assert.equal(economic.requests.filter(r=>r.stage==='agent-create').length,1);
});
for(const mode of ['lost-session','lost-upload'] as const)await provesAsync({claim:['hub.lifecycle.crash_stop_resume_ownership','hub.budget.exposure_basis_and_policy'],id:`managed.provisioning.${mode}`,evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → ambiguous setup response → persisted unknown authority blocks recreation'},async()=>{
 const f=fixture(mode,mode);await assert.rejects(()=>runProviderExecution(f.request));const before=f.calls.length;
 await assert.rejects(()=>runProviderExecution(f.request),e=>e instanceof ProviderExecutionError&&e.evidence.failureClass==='waiting-authority');
 assert.equal(f.calls.length,before,'no uploads, creates or events after an ambiguous setup outcome');assert.equal(f.count('/agents'),1);assert.equal(f.count('/environments'),1);assert.equal(f.count('/events'),0);
 const operations=(await f.journal()).operations;assert.equal(operations.at(-1)!.state,'unknown');if(mode==='lost-session')assert.equal(operations.at(-1)!.requestId,'lost-session-request');
 await flushBudgetWrites();const economic=economicSnapshot(f.request.budget as never);assert.equal(economic.activeReservationUsd,0);assert.equal(economic.settledKnownUsd,0);assert.ok(economic.unresolvedCount>=2,'setup exposure stays Unknown, not a fabricated charge');
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'managed.provisioning.session_checkpoint_write_failure',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → native IndexedDB state write fault → acknowledged setup and uploaded IDs reused'},async()=>{
 const f=fixture('session-state-loss','normal');const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value,key){if(key===f.stateKey)throw new Error('Injected runtime checkpoint write loss');return put.call(this,value,key!);};
 try{await assert.rejects(()=>runProviderExecution(f.request),/checkpoint write loss/);}finally{IDBObjectStore.prototype.put=put;}
 assert.equal(f.count('/events'),0,'session must be persisted before any paid event');assert.equal((await f.journal()).operations.at(-1)!.state,'acknowledged');
 const done=await runProviderExecution(f.request);assert.equal(done.status,'completed');for(const path of ['/agents','/environments','/sessions','/files','/events'])assert.equal(f.count(path),1,`${path} must not be duplicated after state loss`);
 const state=JSON.parse(String(await idbGetStrict(f.stateKey)));assert.equal(state.id,'session-session-state-loss');assert.equal(state.uploads[0].providerFileId,'input-session-state-loss');
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'managed.provisioning.read_failure_and_corruption',evidence:['production-callsite','production-behavior'],sourceRef:'runProviderExecution → strict checkpoint reads fail closed without a new provider resource'},async()=>{
 const f=fixture('unreadable-state','normal');const get=IDBObjectStore.prototype.get;
 for(const failedKey of [f.stateKey,`${f.stateKey}:provisioning`]){
  IDBObjectStore.prototype.get=function(key){if(key===failedKey)throw new Error('Injected checkpoint read loss');return get.call(this,key);};
  try{await assert.rejects(()=>runProviderExecution(f.request),/checkpoint read loss/);}finally{IDBObjectStore.prototype.get=get;}
 }
 assert.equal(f.calls.length,0);await idbPutStrict(f.stateKey,'{broken');await assert.rejects(()=>runProviderExecution(f.request),e=>e instanceof ProviderExecutionError&&e.evidence.failureClass==='waiting-authority');assert.equal(f.calls.length,0);
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'managed.provisioning.acknowledgement_write_failure',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → lost journal acknowledgement → durable prepared state blocks duplicate agent creation'},async()=>{
 const f=fixture('lost-ack','normal');const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value,key){if(key===`${f.stateKey}:provisioning`&&JSON.parse(String(value)).operations[0]?.state==='acknowledged')throw new Error('Injected acknowledgement loss');return put.call(this,value,key!);};
 try{await assert.rejects(()=>runProviderExecution(f.request),/acknowledgement loss/);}finally{IDBObjectStore.prototype.put=put;}
 assert.equal((await f.journal()).operations[0].state,'prepared');const calls=f.calls.length;
 await assert.rejects(()=>runProviderExecution(f.request),e=>e instanceof ProviderExecutionError&&e.evidence.failureClass==='waiting-authority');assert.equal(f.calls.length,calls);assert.equal(f.count('/agents'),1);assert.equal(f.count('/events'),0);
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'managed.provisioning.changed_input_attachment_unknown',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → changed-input resource POST 502 → prior acknowledged input hash retained → next execution blocked before upload/event'},async()=>{
 const f=fixture('lost-resource-attachment','lost-attachment');await runProviderExecution(f.request);const before=JSON.parse(String(await idbGetStrict(f.stateKey)));
 const changed={...f.request,actionId:'changed-input',files:[{name:'input.txt',text:'Changed input bytes'}]};
 await assert.rejects(()=>runProviderExecution(changed),e=>e instanceof ProviderExecutionError&&e.evidence.status===502);
 const saved=JSON.parse(String(await idbGetStrict(f.stateKey)));assert.equal(saved.inputHash,before.inputHash,'cleanup cannot advance an unacknowledged input revision');assert.equal((await f.journal()).operations.at(-1)!.state,'unknown');assert.equal((await f.journal()).operations.at(-1)!.requestId,'attachment-request');
 const mutations=f.calls.filter(c=>c.method==='POST').length;await assert.rejects(()=>runProviderExecution(changed),e=>e instanceof ProviderExecutionError&&e.evidence.failureClass==='waiting-authority');assert.equal(f.calls.filter(c=>c.method==='POST').length,mutations);assert.equal(f.count('/events'),1);assert.equal(f.count('/resources'),1);assert.equal(f.count('/files'),2);
 await flushBudgetWrites();const economic=economicSnapshot(f.request.budget as never);assert.equal(economic.activeReservationUsd,0);assert.equal(economic.settledKnownUsd,.05);assert.ok(economic.requests.some(r=>r.stage==='resource-attach'&&r.state==='unresolved'&&r.providerRequestId==='attachment-request'));
});
await provesAsync({claim:'hub.lifecycle.crash_stop_resume_ownership',id:'execution.antigravity.changed_input_partial_upload',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution → partial native environment PUT failure → previous input hash retained → acknowledged overwrite of both files before second model dispatch'},async()=>{
 const scope='partial-antigravity-upload',stateKey=`execution:${scope}:gemini-antigravity:gemini-3.8-flash`;let models=0,puts=0,fail=true;
 globalThis.fetch=async(input,init)=>{
  const url=String(input);
  if(url.includes('?overwrite=true')){puts++;return puts===2&&fail?json({error:{message:'Upload failed'}},502):json({ok:true});}
  if(url.endsWith('/interactions')){models++;return json({id:'interaction-'+models,environment_id:'fixture-environment',status:'completed',output_text:'Done',usage:{total_input_tokens:10,total_output_tokens:2}});}
  if(url.endsWith('/fixture-environment'))return json({id:'fixture-environment',status:'active'});
  if(/\/interaction-\d$/.test(url))return json({status:'completed'});
  if(url.endsWith('/files?recursive=true'))return json({files:[]});
  throw new Error('Unexpected partial upload wire '+url);
 };
 const request:ExecutionRequest={config:{environmentId:'gemini-antigravity',allowUnknownCost:true},provider:'gemini',model:'gemini-3.8-flash',key:'fixture',surface:'hub',scopeId:scope,actionId:scope,prompt:'Use mounted source',system:'',files:[{name:'a.js',text:'old a'},{name:'b.js',text:'old b'}],signal:new AbortController().signal,importFiles:async()=>{}};
 await runProviderExecution(request);const old=JSON.parse(String(await idbGetStrict(stateKey))).inputHash;
 const changed={...request,actionId:'changed-ag-input',files:[{name:'a.js',text:'new a'},{name:'b.js',text:'new b'}]};await assert.rejects(()=>runProviderExecution(changed),e=>e instanceof ProviderExecutionError&&e.evidence.status===502);assert.equal(models,1);assert.equal(JSON.parse(String(await idbGetStrict(stateKey))).inputHash,old);
 fail=false;await runProviderExecution(changed);assert.equal(models,2);assert.equal(puts,4,'both exact overwrite requests are acknowledged before paid continuation');assert.notEqual(JSON.parse(String(await idbGetStrict(stateKey))).inputHash,old);
});
globalThis.fetch=originalFetch;
finishEvidenceSuite();
