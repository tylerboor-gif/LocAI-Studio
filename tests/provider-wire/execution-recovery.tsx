import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {runProviderExecution} from '../../src/utils/providerExecution';
import {ProviderExecutionError,executionTerminalError,executionResponseError} from '../../src/utils/providerExecutionError';
import {executionUploadName} from '../../src/utils/executionFiles';
import {classifyHubFailure} from '../../src/utils/hubFailure';
import {applyRecoveryPolicy} from '../../src/utils/hubRecovery';
import {budgetSnapshot} from '../../src/utils/inferenceBroker';
import {HubAttemptEvidence} from '../../src/components/HubAttemptEvidence';
import {newJob} from '../../src/utils/hub';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json','request-id':'safe-request-id'}});
const original=globalThis.fetch;
for(const [name,result,expected] of [
 ['incomplete',{status:'incomplete'},'execution-allowance'],['max_tokens',{status:'completed',stopReason:'max_tokens'},'execution-allowance'],['budget',{status:'completed',stopReason:'budget_reached'},'execution-budget'],['terminated',{status:'terminated'},'runtime-terminated'],['confirmation',{status:'requires_action'},'waiting-authority'],
] as const)await provesAsync({claim:['owner.24.10','owner.24.11','owner.24.12','owner.24.56'],id:`execution.terminal_${name}`,evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution actual Gemini terminal response → checkpoint first → typed executionTerminalError'},async()=>{
 let dispatches=0,imports=0;const reservations:any[]=[];
 globalThis.fetch=async(input)=>{const url=String(input);if(url.endsWith('/interactions')){dispatches++;return json({...result,id:'terminal-interaction',environment_id:'terminal-environment',usage:{total_input_tokens:10,total_output_tokens:5}});}if(url.includes('/files?'))return json({files:[]});throw new Error('Unexpected terminal fixture '+url);};
 try{await assert.rejects(()=>runProviderExecution({provider:'gemini',model:'gemini-3.8-flash',key:'fixture',config:{environmentId:'gemini-antigravity',allowUnknownCost:true},generalUnknownApproved:true,surface:'hub',scopeId:'terminal-'+name,actionId:'terminal-'+name,prompt:'Continue approved work',system:'',files:[],signal:new AbortController().signal,importFiles:async()=>{imports++;},onReservation:r=>reservations.push(r)}),(e:unknown)=>{assert.ok(e instanceof ProviderExecutionError);assert.equal(e.evidence.failureClass,expected);assert.equal(e.evidence.requestStarted,true);assert.equal(e.evidence.retryable,expected==='execution-allowance'||expected==='runtime-terminated');return true;});assert.equal(dispatches,1);assert.equal(imports,0);assert.ok(reservations.some(r=>r.reservedUsd===null),'Unknown total is never a fake finite ceiling');}finally{globalThis.fetch=original;}
});
for(const [status,code,expected] of [[429,'rate_limit','usage-limit'],[503,'upstream_unavailable','transport'],[401,'invalid_key','credential-required'],[400,'network_policy_rejected','provider-account-config'],[400,'schema_error','invalid-config']] as const)await provesAsync({claim:['owner.24.14','owner.24.56'],id:`execution.http_failure_${status}_${code}`,evidence:['production-callsite','wire-request','production-behavior','production-mount'],sourceRef:'actual container provisioning refusal → safe typed evidence → zero model dispatch / released hold / inspector'},async()=>{
 const id=`error-${status}-${code}`,ref={id,ceilingUsd:2,committedUsd:0,allowUnknownPricing:true};let calls=0;
 globalThis.fetch=async()=>{calls++;return json({error:{code,type:'provider_error',message:`${code} authorization: sk-fixture-secret`}},status);};
 try{let evidence:any;await assert.rejects(()=>runProviderExecution({provider:'openai',model:'gpt-6.1-sol',key:'sk-fixture-secret',config:{environmentId:'openai-shell',allowUnknownCost:true},generalUnknownApproved:true,budget:[ref],surface:'hub',scopeId:id,actionId:id,prompt:'Continue',system:'',files:[],signal:new AbortController().signal,importFiles:async()=>{}}),(e:unknown)=>{assert.ok(e instanceof ProviderExecutionError);evidence=e.evidence;assert.equal(evidence.failureClass,expected);assert.equal(evidence.requestStarted,false);assert.equal(evidence.requestId,'safe-request-id');assert.ok(!evidence.message.includes('sk-fixture-secret'));return true;});assert.equal(calls,1);assert.equal(budgetSnapshot(ref).reservedUsd,0,'failed provisioning releases its hold');
  const j=newJob('Inspect','','x',{output:'job',jobCeilingUsd:2} as never);const t={id,roleId:'w',title:'Task',detail:'x',status:'todo',order:0,createdBy:'you',dependsOn:[],spendUsd:0,executionError:evidence} as never;let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<HubAttemptEvidence job={j} task={t}/>);});const rendered=JSON.stringify(r.toJSON());for(const field of ['stage','httpStatus','requestId','requestStarted','reserved','knownHeadroom','ceiling','rule'])assert.ok(rendered.includes(field));assert.ok(!rendered.includes('sk-fixture-secret'));if(expected==='provider-account-config')assert.ok(rendered.includes('Data Controls'));await act(async()=>r.unmount());
 }finally{globalThis.fetch=original;}
});
await provesAsync({claim:'owner.24.13',id:'execution.claude_legal_uploads_canonical_mounts',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution Managed Agent upload mapping: hashed legal basenames → exact original mount paths → canonical returned paths'},async()=>{
 const names=['workspace/foo/bar.js','workspace/other/bar.js','PROVENANCE','workspace/資料/space name.js'];const uploads:string[]=[],resources:any[]=[];let imported:string[]=[];
 globalThis.fetch=async(input,init)=>{const url=String(input),method=init?.method??'GET',b=typeof init?.body==='string'?JSON.parse(init.body):undefined;
  if(url.endsWith('/agents'))return json({id:'agent'});if(url.endsWith('/environments'))return json({id:'environment'});if(url==='/anthropic/v1/files'&&method==='POST'){const filename=((init!.body as FormData).get('file') as File).name;uploads.push(filename);return json({id:`upload-${uploads.length}`});}
  if(url.endsWith('/sessions')){resources.push(...b.resources);return json({id:'session'});}
  if(url.endsWith('/sessions/session/events')&&method==='POST')return json({data:[{id:'sent'}]});
  if(url.includes('/sessions/session/events?'))return json({data:[{id:'sent',processed_at:'2026-10-05T00:00:00Z'},{type:'session.status_idle',processed_at:'2026-10-05T00:00:01Z'},{type:'agent.message',content:[{type:'text',text:'Done'}]}]});
  if(url.endsWith('/sessions/session'))return json({status:'idle',usage:{input_tokens:1,output_tokens:1,total_cost:{currency:'USD',amount:'1'},active_seconds:1}});
  if(url.startsWith('/anthropic/v1/files?'))return json({data:uploads.map((filename,i)=>({filename,id:`output-${i}`,mime_type:'text/javascript'}))});
  if(url.endsWith('/content'))return new Response('// file content',{headers:{'content-type':'text/javascript'}});
  throw new Error('Unexpected upload fixture '+url);
 };
 try{await runProviderExecution({provider:'anthropic',model:'claude-sonnet-5-5',key:'fixture',surface:'hub',scopeId:'legal-upload',actionId:'legal-upload',generalUnknownApproved:true,config:{environmentId:'anthropic-managed',allowUnknownCost:true},requirements:{node:true,packageInstall:true},prompt:'Edit mounted files',system:'',files:names.map(name=>({name,text:'// input'})),signal:new AbortController().signal,importFiles:async files=>{imported=files.map(f=>f.name);}});assert.equal(uploads.length,names.length);assert.equal(new Set(uploads).size,names.length);assert.ok(uploads.every(n=>/^[A-Za-z0-9_.-]+$/.test(n)&&!n.includes('/')));assert.notEqual(uploads[0],uploads[1]);assert.deepEqual(resources.map(r=>r.mount_path),names.map(n=>'/mnt/session/uploads/'+n));assert.deepEqual(imported,names);assert.equal(await executionUploadName(names[0]),uploads[0]);}finally{globalThis.fetch=original;}
});
proves({claim:['owner.24.15','owner.24.56'],id:'execution.classification_and_bounded_recovery_matrix',evidence:'production-behavior',sourceRef:'classifyHubFailure / applyRecoveryPolicy / exact terminal classifier'},()=>{
 assert.equal(classifyHubFailure('unexpected token in local adapter'),'unknown');assert.equal(classifyHubFailure('socket disconnected'),'transport');assert.equal(applyRecoveryPolicy('unknown',0).allow,false);assert.equal(applyRecoveryPolicy('adapter-defect',0).allow,false);assert.equal(applyRecoveryPolicy('invalid-config',0).allow,false);assert.equal(applyRecoveryPolicy('cancelled',0).allow,false);assert.equal(applyRecoveryPolicy('verification',0).action,'artifact-repair');assert.equal(applyRecoveryPolicy('verification',2).allow,false);
 for(const cause of ['transport','usage-limit','execution-allowance','runtime-terminated','stale-runtime']){assert.equal(applyRecoveryPolicy(cause,0).allow,true);assert.equal(applyRecoveryPolicy(cause,1).allow,false);}
 assert.equal(executionTerminalError({status:'failed',error:{message:'Unknown native failure'}},{provider:'gemini',environmentId:'gemini-antigravity'})!.evidence.failureClass,'unknown');
});
finishEvidenceSuite('Typed execution recovery, safe evidence and Claude filename authority · $0');
