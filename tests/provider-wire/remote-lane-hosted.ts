import '../support/setup';
import {strict as assert} from 'node:assert';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import AdmZip from 'adm-zip';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {createRemoteCoordinator} from '../../scripts/heal/remote-coordinator.mjs';
import {enrollRemoteLane,remoteLaneStatus} from '../../scripts/heal/remote-lane.mjs';
import {remoteExecutionCopies,remoteGateId,remoteLaneProblem} from '../../src/utils/remoteCodeJob';
import {setGitHubTransportForTests} from '../../src/utils/githubClient';
import {ProviderExecutionError} from '../../src/utils/providerExecutionError';
import {runProviderExecution} from '../../src/utils/providerExecution';
import {fileBytes} from '../../src/utils/executionFiles';
import {sha256Hex} from '../../src/utils/sourceCapture';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const json=(v:unknown)=>new Response(JSON.stringify(v),{headers:{'content-type':'application/json'}});
const original=globalThis.fetch;
try{
for(const {environmentId,wip,none} of [{environmentId:'openai-shell',wip:false,none:false},{environmentId:'anthropic-managed',wip:false,none:false},{environmentId:'openai-shell',wip:true,none:false},{environmentId:'openai-shell',wip:true,none:true}] as const)await provesAsync({claim:undefined as never,id:`v6843.remote.hosted_binary_roundtrip_${environmentId}_${wip?'interrupted':'normal'}_${none?'empty':'archive'}`,evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'remoteExecutionCopies → actual runProviderExecution upload/retrieval → coordinator checkpoint → production publisher; deterministic provider transport'},async()=>{
 const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId});await f.auth({environmentId});const coordinator=createRemoteCoordinator({publisher:f.publisher,resolveJob:()=>f.ws});let transfer:any;
 setGitHubTransportForTests(async(input,init)=>{if(String(input).endsWith('/session'))return json({ok:true,value:{capability:'fixture-capability',expiresAt:Date.now()+60000}});const b=JSON.parse(String(init?.body)),value=await coordinator.handle(b);if(b.action==='transfer')transfer=value;return json({ok:true,value});});
 const role:any={canWrite:true,provider:environmentId==='openai-shell'?'openai':'anthropic',model:environmentId==='openai-shell'?'gpt-6-sol':'claude-sonnet-5-5'};const job:any={id:f.ws.jobId,codeJob:{lane:'remote-verified',mode:'fix',remote:{environmentId,sourceEgressApprovedAt:Date.now(),scripts:['check'],allowedDomains:['registry.npmjs.org']}}};const task:any={id:'remote gate / unicode 資料',attempts:1};assert.notEqual(await remoteGateId(task),await remoteGateId({...task,attempts:2}));assert.match(remoteLaneProblem({...job,codeJob:{...job.codeJob,remote:{...job.codeJob.remote,environmentId:'gemini-antigravity'}}})!,/not an eligible/);
 const copies=await remoteExecutionCopies(job,role,task);const source=mkdtempSync(join(tmpdir(),'provider-source-')),out=mkdtempSync(join(tmpdir(),'provider-out-'));fixtures.push(source,out);new AdmZip(Buffer.from(transfer.base64,'base64')).extractAllTo(source,true);writeFileSync(join(source,'index.js'),wip?'syntax !!! invalid':'console.log("hosted roundtrip");\n');const verify=spawnSync(process.execPath,[join(source,'.locai/remote-verify/verify.mjs'),'checkpoint','--out',out,...(wip?['--wip']:[])],{cwd:source,encoding:'utf8'});assert.equal(verify.status,wip?1:0,verify.stderr);const archive=readFileSync(join(out,transfer.output));let uploads=0,dispatches=0,exportRoot='',mounts:any[]=[];
 globalThis.fetch=async(input,init)=>{const url=String(input),method=init?.method??'GET',body=typeof init?.body==='string'?JSON.parse(init.body):null;
  if(url.endsWith('/files')&&method==='POST'){const file=(init!.body as FormData).get('file') as File;const expected=copies.files[uploads++];assert.equal(await sha256Hex(new Uint8Array(await file.arrayBuffer())),await sha256Hex(fileBytes(expected)));return json({id:'upload-'+uploads});}
  if(url.endsWith('/containers')){assert.deepEqual(body.network_policy.allowed_domains,['registry.npmjs.org']);return json({id:'container'});}
  if(url.endsWith('/responses')){dispatches++;exportRoot=body.input.match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)[0];assert.ok(body.input.includes(transfer.output));return json({status:wip?'incomplete':'completed',...(wip?{incomplete_details:{reason:'max_output_tokens'}}:{}),output_text:'Done',usage:{input_tokens:10,output_tokens:2}});}
  if(url.endsWith('/agents'))return json({id:'agent'});if(url.endsWith('/environments'))return json({id:'environment'});
  if(url.endsWith('/sessions')){mounts=body.resources;return json({id:'session'});}
  if(url.endsWith('/events')&&method==='POST'){dispatches++;return json({data:[{id:'sent'}]});}
  if(url.endsWith('/sessions/session'))return json({status:'idle',usage:{input_tokens:10,output_tokens:2}});
  if(url.includes('/events?'))return json({data:[{id:'sent',processed_at:'2026-10-17T00:00:00Z'},{type:'session.status_idle',processed_at:'2026-10-17T00:00:01Z',stop_reason:'end_turn'}]});
  if(url.endsWith('/content'))return new Response(archive,{headers:{'content-type':'application/zip'}});
  if(url.includes('/files?scope_id='))return json({data:[{id:'result',filename:transfer.output,mime_type:'application/zip'}],has_more:false});
  if(url.endsWith('/files'))return json({data:none?[]:[{id:'result',path:exportRoot+'/'+transfer.output}],has_more:false});throw new Error('Unexpected fixture '+url);
 };
 let result:any,error:unknown;try{result=await runProviderExecution({provider:role.provider,model:role.model,key:'fixture',surface:'hub',scopeId:environmentId+'-'+wip+'-'+none,actionId:environmentId+'-'+wip+'-'+none,generalUnknownApproved:true,config:{environmentId,allowUnknownCost:true,allowance:{network:'allowlist',allowedDomains:['registry.npmjs.org']}},prompt:'Return checkpoint',system:'Fixture remote contract',files:copies.files,requiredOutputs:[transfer.output],signal:new AbortController().signal,importFiles:copies.importFiles});}catch(e){error=e;}if(wip){assert.ok(error instanceof ProviderExecutionError);assert.equal(error.evidence.failureClass,'execution-allowance');}else assert.equal(result.status,'completed',result.warning);assert.equal(uploads,2);assert.equal(dispatches,1);if(environmentId==='anthropic-managed')assert.deepEqual(mounts.map(x=>x.mount_path),copies.files.map(x=>'/mnt/session/uploads/'+x.name));if(none){assert.equal(remoteLaneStatus(f.ws).checkpoints.length,0);assert.equal(f.writes.length,0);return;}const last=remoteLaneStatus(f.ws).checkpoints.at(-1);assert.equal(last.publication.state,'pushed');if(wip){assert.equal(last.wip,true);assert.equal(last.passed,false);return;}assert.equal(f.git(f.remote,['show',remoteLaneStatus(f.ws).checkpoints.at(-1).publication.sha+':index.js']),'console.log("hosted roundtrip");');
});
}finally{globalThis.fetch=original;setGitHubTransportForTests(null);for(const dir of fixtures)rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('Remote lane actual hosted upload/output contracts with fake provider transport; no live compatibility claim');
