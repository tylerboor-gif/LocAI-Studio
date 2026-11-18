import '../support/setup';
import { ensureJobsLoaded, newJob, setJobs, getJobs, runJob,approvePlanRevision,runHubWorkerTurn, readJobOutputFile } from '../../src/utils/hub';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
import { putJobFile } from '../../src/utils/jobFiles';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { executionArtifactPackage } from '../../src/utils/artifactPackage';
import { connections, role } from '../support/fixtures';

import { strict as assert } from 'node:assert';
import { executionResponseError,ProviderExecutionError } from '../../src/utils/providerExecutionError';
import { executionReadiness } from '../../src/utils/executionReadiness';
import { runProviderExecution } from '../../src/utils/providerExecution';
import { executionEnvironments,resolveExecutionEnvironment } from '../../src/utils/executionEnvironment';
import { pinExecutionOutputs } from '../../src/utils/executionImport';
import { binaryFile, fileBytes } from '../../src/utils/executionFiles';
import { loadArtifactSnapshot } from '../../src/utils/artifactSnapshots';
import { executionInputUpperBound } from '../../src/utils/executionReservation';
import { UnknownPricingBudgetError } from '../../src/utils/inferenceBroker';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const originalFetch = globalThis.fetch;
function validPdf(): Uint8Array {
  let text = '%PDF-1.4\n'; const offsets = [0];
  for (const [i, value] of ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << >> /Contents 4 0 R >>', '<< /Length 0 >>\nstream\nendstream'].entries()) { offsets.push(text.length); text += `${i+1} 0 obj\n${value}\nendobj\n`; }
  const xref=text.length; text += `xref\n0 5\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(text);
}
const pdf = validPdf();
const json = (body:unknown) => new Response(JSON.stringify(body),{headers:{'Content-Type':'application/json'}});
await provesAsync({ claim:['execution.environment_wires','owner.01.05','corrective.6.10'],id:'v672.execution.openai_roundtrip',evidence:['wire-request','production-behavior'],sourceRef:'providerExecution → explicit container upload / Responses / download → durable pinned snapshot' },async()=>{
  const calls:Array<{url:string;body?:Record<string,unknown>}>=[];let pinned='';
  let exportRoot='';
  globalThis.fetch=async(input,init)=>{
    const url=String(input),body=typeof init?.body==='string'?JSON.parse(init.body):undefined;calls.push({url,body});
    if(url.endsWith('/containers'))return json({id:'cntr_fixture'});
    if(url.endsWith('/files')&&init?.method==='POST'){assert.ok(init.body instanceof FormData);return json({id:'input'});}
    /* v6.8.1 corrective — the simulated worker honours the export contract: deliverables are copied into this dispatch's export root. */
    if(url.endsWith('/responses')){exportRoot=(String(body?.input??'').match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)??[''])[0];assert.ok(exportRoot,'dispatch declares a per-dispatch export root');return json({status:'completed',output_text:'Revised resume',usage:{input_tokens:200,output_tokens:50}});}
    if(url.endsWith('/files'))return json({data:[{id:'output',path:`${exportRoot}/revised.pdf`}],has_more:false});
    if(url.endsWith('/content'))return new Response(pdf,{headers:{'content-type':'application/pdf'}});
    throw new Error(`Unexpected fixture wire ${url}`);
  };
  try {
    const result=await runProviderExecution({config:{allowUnknownCost:true,environmentId:'openai-shell'},provider:'openai',model:'gpt-6-sol',key:'fixture-key',surface:'hub',scopeId:'resume-fixture',actionId:'resume-fixture',prompt:'Revise this resume',system:'Authorized resume editing',files:[binaryFile('resume.pdf',pdf,'application/pdf')],requiredOutputs:['revised.pdf'],signal:new AbortController().signal,importFiles:async files=>{pinned=await pinExecutionOutputs('resume-fixture',files,['revised.pdf']);}});
    assert.equal(result.files.length,1);assert.equal(result.files[0].text,'');assert.deepEqual(fileBytes(result.files[0]),pdf);
    assert.deepEqual(fileBytes((await loadArtifactSnapshot(pinned,1))![0]),pdf);
    const wire=calls.find(c=>c.url.endsWith('/responses'))!.body!;
    assert.deepEqual(wire.tools,[{type:'shell',environment:{type:'container_reference',container_id:'cntr_fixture'}}]);
    assert.equal(wire.max_tool_calls,16);assert.equal(result.billing.pricingConfidence,'unknown','unreported all-in usage must not become fake free/exact');
    assert.equal(calls[0].body!.memory_limit,'1g');
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:'execution.environment_wires',id:'v672.execution.strict_preflight_binary_guard',evidence:'production-behavior',sourceRef:'executionSpec + runProviderExecution before provisioning'},async()=>{
  let calls=0;globalThis.fetch=async()=>{calls++;throw new Error('No fixture request permitted');};
  const request={config:{environmentId:'gemini-antigravity'},provider:'gemini' as const,model:'gemini-3.8-flash',key:'fixture-key',surface:'hub' as const,scopeId:'blocked',actionId:'blocked',prompt:'Edit PDF',system:'',files:[binaryFile('resume.pdf',pdf,'application/pdf')],signal:new AbortController().signal,importFiles:async()=>{}};
  try{
    await assert.rejects(()=>runProviderExecution(request),/binary documents/);
    await assert.rejects(()=>runProviderExecution({...request,files:[],budget:{id:'strict-agent',ceilingUsd:.1}}),UnknownPricingBudgetError);
    assert.equal(calls,0);
    assert.equal(executionEnvironments('openai','gpt-6-sol','interact').length,0,'Interact does not become an autonomous workspace');
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:'execution.environment_wires',id:'v672.execution.anthropic_code_reuse',evidence:['wire-request','production-behavior'],sourceRef:'runProviderExecution current Claude tool + pause_turn + files'},async()=>{
  const calls:Array<{url:string;body?:Record<string,unknown>}>=[];let rounds=0;
  globalThis.fetch=async(input,init)=>{const url=String(input),body=typeof init?.body==='string'?JSON.parse(init.body):undefined;calls.push({url,body});
    if(url.endsWith('/files') && init?.method==='POST')return json({id:'input_claude'});
    if(url.endsWith('/messages')){rounds++;return json({container:{id:'claude_container'},stop_reason:rounds===1?'pause_turn':'end_turn',usage:{input_tokens:10,output_tokens:2},content:rounds===1?[{type:'text',text:'Continuing'}]:[{type:'text',text:'Done'},{type:'code_execution_tool_result',content:[{file_id:'claude_output'}]}]});}
    if(url.endsWith('/claude_output'))return json({filename:'revised.pdf',mime_type:'application/pdf'});
    if(url.endsWith('/content'))return new Response(pdf);
    throw new Error(`Unexpected Claude fixture wire ${url}`);};
  try{let imported=0;const request={config:{allowUnknownCost:true,environmentId:'anthropic-code'},provider:'anthropic' as const,model:'claude-sonnet-5-5',key:'fixture',surface:'projects' as const,scopeId:'claude-code-fixture',actionId:'claude-code-fixture',prompt:'Revise',system:'Scoped files only',files:[binaryFile('resume.pdf',pdf)],requiredOutputs:['revised.pdf'],signal:new AbortController().signal,importFiles:async files=>{imported++;assert.deepEqual(fileBytes(files[0]),pdf);}};
    await runProviderExecution(request);assert.equal(imported,1);const wires=calls.filter(c=>c.url.endsWith('/messages'));assert.deepEqual(wires[0].body!.tools,[{type:'code_execution_20260521',name:'code_execution'}]);assert.equal(wires[1].body!.container,'claude_container');assert.equal((wires[1].body!.messages as unknown[]).length,2);
    await /* v6.8.2.1 c2 audit: the reissue made a completed delivery bind its (scope, action): an IDENTICAL re-invocation reuses the saved output (no paid re-run) and a DIFFERENT request under the same action is refused. Production issues each follow-up under its own action (Roundtable/Projects: per turn; Hub: a repair is its own task scope), so follow-up turns here use a new actionId and the SAME scopeId — session/environment reuse is still what is proven. */runProviderExecution({...request,actionId:`${request.actionId}-turn2`,files:[]});assert.equal(calls.filter(c=>c.url.endsWith('/messages')).at(-1)!.body!.container,'claude_container');
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:['execution.environment_wires','execution.environment.gemini_antigravity_preserved','owner.01.04'],id:'v672.execution.antigravity_roundtrip_reuse_cancel',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution agent, filesystem copy, model receipt and cancellation'},async()=>{
  const calls:Array<{url:string;body?:Record<string,unknown>}>=[];let failPoll=false;let imported=0;let savedInteractionReads=0;
  globalThis.fetch=async(input,init)=>{const url=String(input),body=typeof init?.body==='string'?JSON.parse(init.body):undefined;calls.push({url,body});
    if(init?.method==='DELETE')return json({deleted:true});   // v6.8.7.5 Gate 6b: the stored interaction is deleted once LocAI has the result; not a poll read
    if(url.endsWith(':cancel'))return json({status:'cancelled'});
    if(url.endsWith('/interactions'))return json({id:'ag_interaction',environment_id:'ag_environment',status:failPoll?'running':'completed',usage:{total_input_tokens:20,total_output_tokens:4},outputs:[{type:'text',text:'Done'}]});
    if(url.endsWith('/ag_environment'))return json({id:'ag_environment',status:'active'});
    if(url.endsWith('/ag_interaction')){savedInteractionReads++;if(!failPoll||savedInteractionReads<=2)return json({id:'ag_interaction',status:'completed'});throw new Error('Fixture interrupted background poll');}
    if(url.includes('/files?recursive'))return json({files:[{type:'FILE',path:'/workspace/output.txt',mime_type:'text/plain'}]});
    if(url.includes('alt=media'))return new Response('Exact text output');
    throw new Error(`Unexpected Antigravity fixture wire ${url}`);};
  try{const receipts:unknown[]=[];const request={config:{allowUnknownCost:true,environmentId:'gemini-antigravity'},provider:'gemini' as const,model:'gemini-3.8-flash',key:'fixture',surface:'roundtable' as const,scopeId:'ag-fixture',actionId:'ag-fixture',prompt:'Produce output.txt',system:'',files:[{name:'source.txt',text:'Source'}],requiredOutputs:['output.txt'],signal:new AbortController().signal,importFiles:async files=>{assert.equal(files[0].encoding,undefined);assert.equal(files[0].text,'Exact text output');imported++;},onReceipt:(r:unknown)=>receipts.push(r)};
    /* v6.8.2.1 c2 audit: the reissue made a completed delivery bind its (scope, action): an IDENTICAL re-invocation reuses the saved output (no paid re-run) and a DIFFERENT request under the same action is refused. Production issues each follow-up under its own action (Roundtable/Projects: per turn; Hub: a repair is its own task scope), so follow-up turns here use a new actionId and the SAME scopeId — session/environment reuse is still what is proven. */await runProviderExecution(request);await runProviderExecution({...request,actionId:`${request.actionId}-turn2`});const wires=calls.filter(c=>c.url.endsWith('/interactions'));assert.equal(wires[0].body!.agent,'antigravity-preview-09-2026');assert.equal((wires[0].body!.agent_config as Record<string,unknown>).max_total_tokens,50000);assert.equal(wires[1].body!.environment,'ag_environment');assert.equal(imported,2);assert.equal((receipts[0] as {billing:{runtimeUsd:number}}).billing.runtimeUsd,0);
    failPoll=true;await assert.rejects(()=>runProviderExecution({...request,actionId:`${request.actionId}-turn3`}),/interrupted background/);assert.ok(calls.some(c=>c.url.endsWith(':cancel')));assert.equal(imported,2,'interrupted output cannot be delivered');
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:['execution.environment_wires','execution.environment.functional_requirement_contract','execution.environment.claude_capability_aware_resolution','owner.01.01'],id:'v672.execution.managed_session_delta',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'runProviderExecution Managed Agent idle acknowledgement, cumulative billing and files'},async()=>{
  const calls:Array<{url:string;body?:Record<string,unknown>}>=[];let runs=0;const receipts:Array<{usd?:number;billing?:{runtimeUsd?:number}}>=[];
  globalThis.fetch=async(input,init)=>{const url=String(input),body=typeof init?.body==='string'?JSON.parse(init.body):undefined;calls.push({url,body});
    if(url.endsWith('/agents')){
      assert.equal((init?.headers as Record<string,string>)['anthropic-beta'],'managed-agents-2026-04-01,files-api-2025-04-14');
      const tools=body.tools[0];assert.deepEqual(tools.default_config,{enabled:false});assert.deepEqual(tools.configs.map((c:any)=>c.name),['bash','read','write','edit','glob','grep']);
      for(const c of tools.configs){assert.equal(c.enabled,true);assert.deepEqual(c.permission_policy,{type:'always_allow'});}return json({id:'managed_agent'});}
    if(url.endsWith('/environments')){assert.deepEqual(body.config,{type:'cloud',networking:{type:'limited',allowed_hosts:[]}});return json({id:'managed_environment'});}
    if(url.endsWith('/sessions')){assert.equal(body.agent,'managed_agent');assert.equal(body.environment_id,'managed_environment');assert.deepEqual(body.resources,[]);return json({id:'managed_session'});}
    if(url.endsWith('/events') && init?.method==='POST'){runs++;return json({data:[{id:`sent_${runs}`}]});}
    if(url.includes('/events?'))return json({data:[{id:`sent_${runs}`,type:'user.message',processed_at:'2026-10-01T10:00:00Z'},{type:'session.status_idle',processed_at:'2026-10-01T10:00:01Z',stop_reason:'end_turn'},{type:'agent.message',content:[{type:'text',text:'Done'}]}]});
    if(url.endsWith('/managed_environment'))return json({id:'managed_environment',status:'active'});if(url.endsWith('/managed_session'))return json({status:'idle',usage:{list_cost:{currency:'USD',amount:String(runs*5)},input_tokens:runs*10,output_tokens:runs*2,active_seconds:runs*60}});
    if(url.includes('/files?scope_id'))return json({data:[{id:'managed_output',filename:'revised.pdf',mime_type:'application/pdf'}],has_more:false});
    if(url.endsWith('/content'))return new Response(pdf);
    throw new Error(`Unexpected Managed fixture wire ${url}`);};
  try{const request={config:{allowUnknownCost:true,environmentId:resolveExecutionEnvironment('anthropic','claude-sonnet-5-5','hub',{node:true,packageInstall:true,filesystemWrite:true,artifactExport:true}).environment!.id},provider:'anthropic' as const,model:'claude-sonnet-5-5',key:'fixture',surface:'hub' as const,scopeId:'managed-fixture',actionId:'managed-fixture',prompt:'Revise',system:'',files:[],requiredOutputs:['revised.pdf'],signal:new AbortController().signal,importFiles:async files=>assert.deepEqual(fileBytes(files[0]),pdf),onReceipt:(r:unknown)=>receipts.push(r as never)};
    /* v6.8.2.1 c2 audit: the reissue made a completed delivery bind its (scope, action): an IDENTICAL re-invocation reuses the saved output (no paid re-run) and a DIFFERENT request under the same action is refused. Production issues each follow-up under its own action (Roundtable/Projects: per turn; Hub: a repair is its own task scope), so follow-up turns here use a new actionId and the SAME scopeId — session/environment reuse is still what is proven. */await runProviderExecution(request);await runProviderExecution({...request,actionId:`${request.actionId}-turn2`});const before=calls.length;await runProviderExecution({...request,actionId:`${request.actionId}-turn2`});assert.equal(calls.length,before,'an identical re-invocation reuses the saved delivery: nothing dispatched');assert.equal(calls.filter(c=>c.url.endsWith('/sessions')).length,1);assert.equal(receipts.length,5);const setupReceipts=receipts.filter(r=>r.usd==null),turnReceipts=receipts.filter(r=>r.usd!=null);assert.equal(setupReceipts.length,3,'unreported setup usage stays Unknown');assert.equal(turnReceipts.length,2);assert.ok(Math.abs(turnReceipts[1].usd!-.05)<1e-10);assert.equal(turnReceipts[0].billing!.runtimeUsd,turnReceipts[1].billing!.runtimeUsd,'running-hour contribution must use the per-run delta');assert.deepEqual(((calls.find(c=>c.url.endsWith('/environments'))!.body!.config as Record<string,unknown>).networking as Record<string,unknown>).allowed_hosts,[]);
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:'artifact.execution_binary_roundtrip',id:'v672.execution.hub_resume_document_delivery',evidence:['production-callsite','artifact','production-behavior'],sourceRef:'runHubWorkerTurn → real shared sender → explicit sandbox copies → Job Files / artifact registry / immutable package'},async()=>{
  await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
  const job=newJob('Resume fixture','','Revise supplied resume',{output:'job',jobCeilingUsd:0,allowUnknownSpend:true,execution:{allowUnknownCost:true,environmentId:'openai-shell'},reviewPolicy:'off',compactAtEnd:false} as never);
  const worker=role('document-worker','gpt','gpt-6-sol');job.roles=[worker];const task={id:'resume-task',title:'Revise resume',detail:'Return revised.pdf',roleId:worker.id,status:'todo' as const,dependsOn:[],createdBy:'you' as const,order:0,spendUsd:0,executionRequirements:{shell:true,filesystemRead:true,filesystemWrite:true},expectedArtifact:{kind:'file' as const,path:'revised.pdf'}};job.tasks=[task];setJobs([job]);await putJobFile(job.id,{...binaryFile('resume.pdf',pdf,'application/pdf'),role:'input'});
  let hubExport='';
  globalThis.fetch=async(input,init)=>{const url=String(input);if(url.endsWith('/containers'))return json({id:'hub_container'});if(url.endsWith('/files')&&init?.method==='POST')return json({id:'hub_input'});if(url.endsWith('/responses')){const body=typeof init?.body==='string'?JSON.parse(init.body):undefined;hubExport=(String(body?.input??'').match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)??[''])[0];return json({status:'completed',output_text:'Revised resume delivered',usage:{input_tokens:10,output_tokens:2}});}if(url.endsWith('/files'))return json({data:[{id:'hub_output',path:`${hubExport}/revised.pdf`}],has_more:false});if(url.endsWith('/content'))return new Response(pdf,{headers:{'content-type':'application/pdf'}});throw new Error(`Unexpected Hub document wire ${url}`);};
  try{const runTurn=makeRunRoundtableSpeaker({apiKey:'',openaiKey:'fixture',claudeKey:'',geminiKey:'',kimiKey:'',deepseekKey:'',zaiKey:'',alibabaKey:'',alibabaApiBase:'',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null});assert.equal(approvePlanRevision(job.id),true);await runJob({runTurn,onSpend:()=>{},getConnections:()=>connections},job.id);
    const current=getJobs().find(j=>j.id===job.id)!;const output=await readJobOutputFile(current,'revised.pdf');assert.ok(output.ok);assert.deepEqual(fileBytes(output.file!),pdf);assert.ok(current.tasks[0].producedFiles?.includes('revised.pdf'));const artifact=current.artifacts!.find(a=>a.title==='revised.pdf')!;assert.ok(current.tasks[0].producedArtifactIds?.includes(artifact.id));assert.equal(artifact.lineage!.taskId,task.id);assert.ok(artifact.executionRevision);assert.ok((await executionArtifactPackage(artifact.executionRevision!.artifactId,1)).size>pdf.length);
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:['execution.reservation.request_shaped_input','execution.reservation.budget_shaped_agent_tokens','execution.reservation.no_full_context_preset_false_block','execution.reservation.known_over_budget_still_blocks','execution.reservation.unknown_dimensions_preserved','execution.reservation.dual_unknown_approval','execution.reservation.telemetry_preserved'],id:'execution.wallet_shaped_hosted_shell',evidence:['production-callsite','production-behavior','wire-request'],sourceRef:'runHubWorkerTurn → shared sender → runProviderExecution → broker/receipt'},async()=>{
  await ensureJobsLoaded();await ensureProjectsLoaded();setJobs([]);setProjects([]);
  const wires:Array<Record<string,unknown>>=[];let n=0;
  globalThis.fetch=async(input,init)=>{const url=String(input);if(url.endsWith('/containers'))return json({id:`wallet_container_${++n}`});if(url.endsWith('/responses')){wires.push(JSON.parse(String(init?.body)));return json({status:'completed',output_text:'Complete',usage:{input_tokens:10,output_tokens:2}});}if(url.endsWith('/files'))return json({data:[],has_more:false});throw new Error(`Unexpected wallet wire ${url}`);};
  try{
    const runTurn=makeRunRoundtableSpeaker({apiKey:'',openaiKey:'fixture',claudeKey:'',geminiKey:'',kimiKey:'',deepseekKey:'',zaiKey:'',alibabaKey:'',alibabaApiBase:'',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null});
    for(const [general,execution,ceiling] of [[false,true,0],[true,false,0],[false,true,2],[true,false,2],[true,true,2],[true,true,.00001]] as const){
      const job=newJob('Wallet canary','','Return a small implementation',{output:'job',jobCeilingUsd:ceiling,allowUnknownSpend:general,execution:{allowUnknownCost:execution,environmentId:'openai-shell',allowance:{preset:'balanced'}},reviewPolicy:'off',compactAtEnd:false} as never);
      const worker=role('wallet-writer','gpt','gpt-6.1-sol');job.roles=[worker];job.totalUsd=ceiling===2?.99:0;
      const task={id:`wallet_task_${general}_${execution}_${ceiling}`,executionRequirements:{shell:true,filesystemWrite:true},title:'Implement',detail:'Small task',roleId:worker.id,status:'todo' as const,dependsOn:[],createdBy:'you' as const,order:0,spendUsd:0};job.tasks=[task];setJobs([job]);
      const before=wires.length;
      const run=()=>runHubWorkerTurn({runTurn,onSpend:()=>{},getConnections:()=>connections},job,worker,task,'Scoped writer','Build the small task',new AbortController().signal);
      if(general&&execution&&ceiling===2){await run();assert.equal(wires.length,before+1);const wire=wires.at(-1)!;assert.ok(Number(wire.max_output_tokens)>0&&Number(wire.max_output_tokens)<=50000);const t=getJobs()[0].tasks[0];assert.equal(t.executionReservation!.reservedUsd,null);assert.ok(t.executionReservation!.knownReserveUsd<=1.01);assert.ok(t.executionReservation!.diagnostics!.inputTokenUpperBound<10000);assert.equal(t.executionReservation!.diagnostics!.sentMaxTokens,wire.max_output_tokens);assert.ok(t.executionReservation!.unknown.length>0);assert.ok(getJobs()[0].totalUsd>.99,'receipt settles known model/container dimensions');}
      else{await assert.rejects(run);assert.equal(wires.length,before,'no model dispatch without both approvals or input headroom');}
    }
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:['execution.reservation.request_shaped_input','execution.reservation.budget_shaped_agent_tokens','corrective.execution.mounted_context','corrective.execution.runtime_once'],id:'execution.large_mount_and_settled_runtime',evidence:['production-callsite','production-behavior','wire-request'],sourceRef:'runProviderExecution → 16MB mounted files vs actual Responses context → separately settled container → live wallet shaping'},async()=>{
  const text='x'.repeat(1024*1024),files=Array.from({length:16},(_,i)=>({name:`src/large-${i}.ts`,text}));
  const reserves:import('../../src/utils/executionReservation').ExecutionReservation[]=[];const bodies:Array<Record<string,unknown>>=[];let uploads=0,containers=0;
  globalThis.fetch=async(input,init)=>{const url=String(input);if(url.endsWith('/containers')){containers++;return json({id:'large_mount'});}if(url.endsWith('/containers/large_mount'))return json({id:'large_mount',status:'running'});if(url.endsWith('/files')&&init?.method==='POST'){uploads++;return json({id:'mounted'});}if(url.endsWith('/responses')){bodies.push(JSON.parse(String(init?.body)));return json({status:'completed',output_text:'Done',usage:{input_tokens:10,output_tokens:2}});}if(url.endsWith('/files'))return json({data:[],has_more:false});throw new Error(url);};
  try{
    /* v6.8.2.1 c2 audit: the reissue made a completed delivery bind its (scope, action): an IDENTICAL re-invocation reuses the saved output (no paid re-run) and a DIFFERENT request under the same action is refused. Production issues each follow-up under its own action (Roundtable/Projects: per turn; Hub: a repair is its own task scope), so follow-up turns here use a new actionId and the SAME scopeId — session/environment reuse is still what is proven. */let turn=0;const run=(prompt:string)=>runProviderExecution({provider:'openai',model:'gpt-6.1-sol',key:'fixture',surface:'hub',scopeId:'large-workspace',actionId:`large-mount-${++turn}`,system:'Use mounted copies',prompt,files,config:{environmentId:'openai-shell',allowUnknownCost:true,allowance:{preset:'balanced'}},generalUnknownApproved:true,budget:{id:'large-mount-wallet',ceilingUsd:.3,committedUsd:0,allowUnknownPricing:true},signal:new AbortController().signal,importFiles:async()=>{},onReservation:r=>reserves.push(r)});
    await run('Inspect one module');assert.equal(uploads,16);assert.equal(containers,1);
    const live=reserves.at(-1)!;assert.equal(live.reservedUsd,null);assert.equal(live.runtimeUsd,0,'settled container is not subtracted again');assert.ok(live.diagnostics!.inputTokenUpperBound<10000,'mounted 16MB is not initial model input');
    const d=live.diagnostics!;assert.ok(d.remainingUsd!<.3,'container receipt reduced real wallet');assert.equal(d.sentMaxTokens,Math.min(d.presetMaxAgentTokens,d.nativeMaxTokens??Infinity,Math.floor((d.remainingUsd!-d.inputTokenUpperBound*d.inputRate!/1e6)*1e6/d.outputRate!)),'one container charge, not two');
    assert.ok(!JSON.stringify(bodies[0]).includes(text));
    const before=reserves.length;await run('Read the supplied context: '+'y'.repeat(10000));assert.equal(containers,1,'reused session does not reserve a new container');assert.equal(reserves[before].runtimeUsd,0);assert.ok(reserves.at(-1)!.diagnostics!.inputTokenUpperBound>d.inputTokenUpperBound+30000,'actually injected context is counted');
    const wire=bodies.at(-1)!;assert.equal(reserves.at(-1)!.diagnostics!.inputTokenUpperBound,executionInputUpperBound({...wire,max_output_tokens:50000}));
  }finally{globalThis.fetch=originalFetch;}
});
await provesAsync({claim:['autonomy.provider_contract','owner.01.01','owner.01.02','owner.01.03'],id:'execution.provider_error_truth',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'actual container create failure → typed safe evidence / readiness'},async()=>{
  for(const [status,code,retryable] of [[400,'provider-account-config',false],[401,'credential-required',false],[403,'credential-required',false],[429,'usage-limit',true],[503,'transport',true]] as const){
    globalThis.fetch=async()=>new Response(JSON.stringify({error:{type:'provider_fixture',code:status===400?'network_policy_invalid':status===401||status===403?'invalid_key':status===429?'rate_limit':'upstream_unavailable',message:'Provider prerequisite failed fixture-secret'}}),{status,headers:{'x-request-id':'req-fixture'}});
    try{await assert.rejects(()=>runProviderExecution({provider:'openai',model:'gpt-6.1-sol',key:'fixture-secret',surface:'hub',scopeId:`error-${status}`,actionId:`error-${status}`,prompt:'Build',system:'',files:[],config:{environmentId:'openai-shell',allowUnknownCost:true,allowance:{network:'allowlist',allowedDomains:['registry.npmjs.org']}},generalUnknownApproved:true,signal:new AbortController().signal,importFiles:async()=>{}}),(e:any)=>{
      assert.ok(e instanceof ProviderExecutionError);assert.equal(e.evidence.status,status);assert.equal(e.evidence.stage,'container-create');assert.equal(e.evidence.requestId,'req-fixture');assert.equal(e.evidence.failureClass,code);assert.equal(e.evidence.retryable,retryable);assert.ok(!JSON.stringify(e.evidence).includes('fixture-secret'));return true;
    });}finally{globalThis.fetch=originalFetch;}
  }
  const claude=await executionResponseError(new Response(JSON.stringify({error:{type:'invalid_request_error',message:'Unexpected token always_allow'}}),{status:400,headers:{'request-id':'claude-request'}}),{provider:'anthropic',environmentId:'anthropic-managed',stage:'agent-create'});
  assert.equal(claude.evidence.type,'invalid_request_error');assert.equal(claude.evidence.requestId,'claude-request');
  assert.throws(()=>assert.deepEqual('always_allow',{type:'always_allow'}),'malformed string fixture must fail contract');
  const ready=executionReadiness('openai','gpt-6.1-sol',{environmentId:'openai-shell',allowance:{network:'allowlist',allowedDomains:['registry.npmjs.org']}});
  assert.equal(ready.state,'unknown');assert.ok(ready.detail.includes('organization'));assert.ok(ready.localContractValid);
});
finishEvidenceSuite('v6.7.2 execution environment wires · $0');
