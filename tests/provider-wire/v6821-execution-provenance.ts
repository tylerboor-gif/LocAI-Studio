import '../support/setup';
import { strict as assert } from 'node:assert';
import { runProviderExecution, retryExecutionImport, type ExecutionRequest } from '../../src/utils/providerExecution';
import { ProviderExecutionError, executionTerminalError } from '../../src/utils/providerExecutionError';
import { classifyBlocker } from '../../src/utils/hubJobActions';
import { idbGetStrict, idbPutStrict } from '../../src/utils/idb';
import { executionReadiness } from '../../src/utils/executionReadiness';
import { newJob, ensureJobsLoaded, getJobs, setJobs, approvePlanRevision, runJob, isJobBusy } from '../../src/utils/hub';
import { exportHubDiagnostics } from '../../src/utils/hubDiagnostics';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { connections, role, until } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json','x-request-id':'req-real-fixture'}});
let calls=0, root='', refusal=false, wrongRuntime=false;
globalThis.fetch=async(input,init)=>{
  const url=String(input),method=init?.method??'GET';
  if(url.endsWith('/containers')&&method==='POST')return json({id:'runtime-fixture'});
  if(url.endsWith('/files')&&method==='POST')return json({id:'input'});
  if(url.endsWith('/responses')){
    calls++;const b=JSON.parse(String(init?.body));root=String(b.input).match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)![0];
    if(refusal)return json({error:{message:'Container has too many files. Expected at most 1000 files, but got 7527. key-fixture-secret',code:'container_file_limit'}},400);
    return json({id:`response-${calls}`,status:'completed',output_text:'Outputs created.',output:[
      {type:'shell_call',call_id:'create',status:'completed',action:{commands:['create files']},environment:{container_id:wrongRuntime?'unapproved-runtime':'runtime-fixture'}},
      {type:'shell_call_output',call_id:'create',output:[{stdout:'created=1250 key-fixture-secret',stderr:'',outcome:{type:'exit',exit_code:0}}]},
      {type:'shell_call',call_id:'recount',status:'completed',action:{commands:['recount files']},environment:{container_id:'runtime-fixture'}},
      {type:'shell_call_output',call_id:'recount',output:[{stdout:'observed=1250',stderr:'',outcome:{type:'exit',exit_code:0}}]},
    ],diagnostic:'x'.repeat(2048)+' key-fixture-secret',usage:{input_tokens:100,output_tokens:20}});
  }
  if(url.endsWith('/files'))return json({data:[{id:'scratch',path:'/tmp/locai-work/node_modules/example/index.js'},{id:'export',path:`${root}/probe.txt`}],has_more:false});
  if(url.endsWith('/content'))return new Response('created=1250\nobserved=1250\n',{headers:{'content-type':'text/plain'}});
  if(url.endsWith('/containers/runtime-fixture'))return json({id:'runtime-fixture',status:'running'});
  throw new Error('unexpected '+url);
};
const request=(id:string,extra:Partial<ExecutionRequest>={}):ExecutionRequest=>({provider:'openai',model:'gpt-6.1-sol',key:'key-fixture-secret',surface:'hub',scopeId:id,actionId:id,system:'Approved scope',prompt:'Create and recount separately; export probe.txt.',files:[],requiredOutputs:['probe.txt'],outputContract:{kind:'file',requiredOutputs:['probe.txt'],directories:[]},generalUnknownApproved:true,config:{environmentId:'openai-shell',allowUnknownCost:true},requirements:{shell:true},signal:new AbortController().signal,importFiles:async()=>{},...extra});
await provesAsync({claim:'v6821.hub.execution_receipt_provenance',id:'v6821.execution.provider_calls_manifest_and_reload',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution native response → ordered shell calls, IDs, hash manifest, durable diagnostic journal'},async()=>{
  const r=await runProviderExecution(request('provenance'));
  const p=r.provenance!;
  assert.equal(p.runtimeId,'runtime-fixture');assert.equal(p.boundaries[0].responseId,'response-1');assert.equal(p.boundaries[0].requestId,'req-real-fixture');
  assert.deepEqual(p.shellCalls.map(c=>[c.sequence,c.callId,c.runtimeId,c.outputs[0].outcome]),[[1,'create','runtime-fixture',{type:'exit',exitCode:0}],[2,'recount','runtime-fixture',{type:'exit',exitCode:0}]]);
  assert.equal(p.compatibility,'unknown','returned shell calls and file counts do NOT prove real npm compatibility');
  assert.deepEqual(p.listing,{observedEntries:2,observedScopedExports:1,pages:1,exhausted:true,basis:'provider-file-listing',quotaExemptionProven:false});
  assert.equal(p.manifest![0].path,'probe.txt');assert.match(p.manifest![0].sha256,/^[a-f0-9]{64}$/);assert.ok(p.manifestSha256);
  const saved=String(await idbGetStrict('execution-provenance:provenance:provenance'));assert.equal(JSON.parse(saved).shellCalls.length,2);
  const raw=String(await idbGetStrict('execution-provenance:provenance:provenance:response:1'));assert.ok(raw.includes('[redacted]'));assert.ok(!raw.includes('key-fixture-secret'));
  assert.equal(JSON.parse(raw).diagnostic,'x'.repeat(2048)+' [redacted]','internal diagnostics are sanitized, not truncated UI summaries');
  const before=calls;await runProviderExecution(request('provenance'));assert.equal(calls,before,'same completed action reuses checkpoint; no paid replay');
  await runProviderExecution(request('provenance',{budget:{id:'exhausted-import-wallet',ceilingUsd:2,committedUsd:2}}));assert.equal(calls,before,'exhausted wallet cannot block the already-paid local handoff');
  await assert.rejects(()=>runProviderExecution(request('provenance',{prompt:'different scope'})),/identity differs/);assert.equal(calls,before);
  wrongRuntime=true;let imports=0;
  try{await assert.rejects(()=>runProviderExecution(request('wrong-runtime',{importFiles:async()=>{imports++;}})),/runtime differs/);assert.equal(imports,0);const rejected=JSON.parse(String(await idbGetStrict('execution-provenance:wrong-runtime:wrong-runtime')));assert.equal(rejected.shellCalls[0].runtimeId,'unapproved-runtime');}finally{wrongRuntime=false;}
});
await provesAsync({claim:'v6821.hub.no_paid_retries_for_persisted_output',id:'v6821.execution.delivery_failure_checkpoint_integrity',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'completed provider output → failed import → durable checkpoint replay and hash validation'},async()=>{
  let imports=0;
  const r=await runProviderExecution(request('failed-delivery',{importFiles:async()=>{imports++;throw new Error('storage unavailable');}}));assert.equal(r.status,'complete_with_warning');
  const before=calls;await runProviderExecution(request('failed-delivery',{importFiles:async()=>{imports++;}}));assert.equal(calls,before);assert.equal(imports,2);
  const key='execution-output:hub:failed-delivery:failed-delivery';const record=JSON.parse(String(await idbGetStrict(key)));record.imported=false;record.files[0].text='corrupted';await idbPutStrict(key,JSON.stringify(record));
  await assert.rejects(()=>retryExecutionImport(key,async()=>{imports++;}),/hashes changed/);assert.equal(imports,2);assert.equal(calls,before);
});
// Refusal handling only; separately qualified contained runner tests own the large-build claim.
await provesAsync({claim:undefined as never,id:'v6821.execution.provider_file_limit_is_blocked',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'real Hub scheduler → actual Hosted Shell request adapter → replayed HTTP 400 → retained provenance and blocked task'},async()=>{
  refusal=true;await ensureJobsLoaded();setJobs([]);
  const j=newJob('File-limit boundary','','Build in the approved shell.',{output:'job',allowUnknownSpend:true,jobCeilingUsd:2,maxParallel:1,reviewPolicy:'off',compactAtEnd:false,maxRepairs:0,execution:{environmentId:'auto',allowUnknownCost:true}});
  j.roles=[role('origin','gpt','gpt-6.1-sol',{tools:{hostedShell:true}}),role('worker','gpt','gpt-6.1-sol',{tools:{hostedShell:true}})];
  j.tasks=[{id:'T',title:'Build tree',detail:'Run shell and export probe.txt',status:'todo',roleId:'origin',workerOverride:{executionRoleId:'worker',provider:'gpt',model:'gpt-6.1-sol',at:1},dependsOn:[],createdBy:'you',order:0,spendUsd:0,requiredTools:['hostedShell'],expectedArtifact:{kind:'file',path:'probe.txt'}} as never];setJobs([j]);assert.ok(approvePlanRevision(j.id));
  const engine={runTurn:makeRunRoundtableSpeaker({openaiKey:'key-fixture-secret',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never),getConnections:()=>connections,onSpend:()=>{}};
  const before=calls;await runJob(engine as never,j.id);await until(()=>!isJobBusy(j.id),'file-limit settled');
  const task=getJobs()[0].tasks[0];assert.equal(calls,before+1,'refusal never auto-retries');assert.equal(task.status,'blocked');assert.equal(task.executionError?.failureClass,'provider-file-limit');assert.ok(task.holdpoint?.reason.includes('separate'));assert.equal(task.executionProvenance![0].compatibility,'provider-file-limit');
  assert.equal(task.executionProvenance![0].attribution!.logicalRoleId,'origin');assert.equal(task.executionProvenance![0].attribution!.executionRoleId,'worker');assert.ok(task.executionProvenance![0].attribution!.attemptId);assert.equal(classifyBlocker(task,getJobs()[0]).retryable,false);
  const terminal=executionTerminalError({status:'failed',error:{message:'Container has too many files. Expected at most 1000 files.'}},{provider:'openai',environmentId:'openai-shell'})!;assert.equal(terminal.evidence.failureClass,'provider-file-limit');assert.equal(terminal.evidence.retryable,false);assert.match(terminal.evidence.recoveryAction!,/separately approved/);
  const diagnostic=exportHubDiagnostics(j.id);assert.ok(diagnostic.includes('executionProvenance'));assert.ok(!diagnostic.includes('key-fixture-secret'));
  const ready=executionReadiness('openai','gpt-6.1-sol',{environmentId:'openai-shell'},{node:true,packageInstall:true});assert.match(ready.detail,/UNQUALIFIED/);
  refusal=false;
});
finishEvidenceSuite('v6.8.2.1 corrective · execution provenance, refusal classification, immutable delivery recovery · $0');
