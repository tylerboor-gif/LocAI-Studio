import '../support/setup';
import {strict as assert} from 'node:assert';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {codeWorkspace,stage,status,approveProfile,tool,verify,diff,exportZip} from '../../scripts/heal/session.mjs';
import {setHealTransport} from '../../src/utils/healClient';
import {ensureJobsLoaded,newJob,setJobs,getJobs,planJob,approvePlanRevision,acknowledgeAcceptanceJudgment,runJob,isJobBusy,runTaskChecks} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {connections,role,until} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const strings=(value:unknown):string[]=>typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(strings):value&&typeof value==='object'?Object.values(value).flatMap(strings):[];
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);
for(const {broken,unavailable} of [{broken:false,unavailable:false},{broken:true,unavailable:false},{broken:false,unavailable:true}])await provesAsync({claim:['hub.acceptance.verifier_uses_approved_contract','artifact.semantic_acceptance_behavior','artifact.provider_success_does_not_imply_artifact_success'],id:`contained.acceptance.native_hub_${unavailable?'discloses_unexercisable_before_approval':broken?'rejects_broken':'reads_actual_source'}`,evidence:['production-callsite','wire-request','production-behavior','artifact'],sourceRef:'planJob → real Gemini sender (HTTP edge substituted) → native workspace_read/edit → real contained Node session/profile → runTaskChecks bounded source/diff reviewer; tiny fixture, no live Self-Build'},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'locai-contained-acceptance-')),source=join(dir,'source');mkdirSync(join(source,'src'),{recursive:true});
 const originalSource='module.exports=(a,b)=>0;\n',newSource=broken?'module.exports=(a,b)=>a-b;\n':'module.exports=(a,b)=>a+b;\n';
 writeFileSync(join(source,'package.json'),JSON.stringify({name:'contained-acceptance-fixture',version:'1.0.0',scripts:{test:'node check.cjs'}}));
 writeFileSync(join(source,'check.cjs'),"require('node:assert').equal(typeof require('./src/calc.cjs'),'function');\n");writeFileSync(join(source,'src/calc.cjs'),originalSource);writeFileSync(join(source,'.env'),'SECRET=excluded-fixture');
 if(unavailable)writeFileSync(join(source,'large.cjs'),' '.repeat(128001));
 const j=newJob('Contained '+broken,'','Change the fixed copy so add(2,3) returns 5; keep the original repository unchanged.',{output:'job',jobCeilingUsd:5,reviewPolicy:'off',compactAtEnd:false,maxRepairs:0,maxParallel:1} as never);
 j.roles=[role('lead','gemini','gemini-3.5-flash',{kind:'lead',canWrite:false,ceilingUsd:2}),role('worker','gemini','gemini-3.5-flash',{ceilingUsd:2})];
 const ws=codeWorkspace(dir,j.id)!;assert.equal(stage(ws,{kind:'root',path:source,rootId:'fixture',label:'Tiny source'}).ok,true);assert.equal(approveProfile(ws,{required:['test'],advisory:[],networkPolicy:'offline'}).ok,true);
 const st=status(ws);j.codeJob={mode:'fix',source:{kind:'root',rootId:'fixture'},staged:{at:st.source.stagedAt,baseFingerprint:st.source.baseFingerprint,files:st.source.files,label:st.source.label},profile:st.profile,dependencies:st.dependencies};setJobs([j]);
 let fault:''|'oversized'|'truncated'|'missing'|'changed-during-review'='',reviews=0,workerHop=0,hop=0;
 const tools:Array<{name:string;canWrite:boolean}> = [];const bodies:unknown[]=[];
 setHealTransport(async(path,init)=>{
  if(path==='tool'){
   const p=JSON.parse(String(init?.body));tools.push({name:p.name,canWrite:p.canWrite});
   let result=await tool(ws,p.name,p.args,{canWrite:p.canWrite,taskId:p.taskId,signal:init?.signal});
   if(p.name==='workspace_list'&&fault==='oversized')result={ok:true,files:[{path:'large.cjs',bytes:128001}],truncated:false};
   if(p.name==='workspace_list'&&fault==='missing')result={ok:false,error:'Contained launcher unavailable'};
   if(p.name==='workspace_read'&&fault==='truncated')result={...result,text:String(result.text).slice(0,2)};
   return {ok:true,body:result};
  }
  if(path.startsWith('diff?'))return {ok:true,body:diff(ws)};
  if(path==='verify'){const p=JSON.parse(String(init?.body));return {ok:true,body:await verify(ws,{first:p.first,signal:init?.signal})};}
  if(path==='export')return {ok:true,body:exportZip(ws,JSON.parse(String(init?.body)))};
  throw new Error('Unexpected contained transport '+path);
 });
 const oldFetch=globalThis.fetch;
 globalThis.fetch=async(input,init)=>{
  assert.match(String(input),/\/gemini\/v1\/interactions/);const body=JSON.parse(String(init?.body));bodies.push(body);hop++;
  const prompt=strings(body).join('\n');let text='All requested behavior is perfect.';let calls:any[]|undefined;
  if(hop===1)text=JSON.stringify({tasks:[{title:'Implement addition',detail:'Read and edit src/calc.cjs in the fixed copy.',role:'worker',dependsOn:[]}],acceptanceCriteria:[{id:'AC-add',statement:'add(2,3) returns 5 from the changed fixed copy.',evidenceKind:'content',verification:'Review the actual changed source and diff against addition semantics.',required:true,mechanism:'reviewer'}]});
  else if(prompt.includes('ARTIFACT:')){
   reviews++;assert.equal(body.tools?.length??0,0,'criterion reviewer cannot write source');
   const payload=strings(body).find(s=>s.includes('ARTIFACT:'))!;const content=JSON.parse(payload.split('ARTIFACT: ')[1].split('\nReturn ONLY JSON')[0]);
   assert.equal(content.result,undefined,'worker success prose is never acceptance truth');assert.ok(content.diff.includes('src/calc.cjs'));assert.equal(content.changes[0].path,'src/calc.cjs');assert.ok(!JSON.stringify(content).includes('excluded-fixture'));
   const calc=content.files.find((f:any)=>f.name==='src/calc.cjs');assert.equal(calc.text.trim(),newSource.trim());
   const module={exports:undefined as unknown};runInNewContext(calc.text,{module});const actual=(module.exports as (a:number,b:number)=>number)(2,3);
   text=JSON.stringify({status:actual===5?'PASS':'FAIL',detail:`Offline fixture reviewer consumed actual source; add(2,3) gives ${actual}. Model judgment itself is substituted.`});
   if(fault==='changed-during-review')writeFileSync(join(ws.repo,'src/calc.cjs'),originalSource);
  } else {
   workerHop++;
   if(workerHop===1)calls=[{type:'function_call',id:'read-source',name:'workspace_read',arguments:{path:'src/calc.cjs'}}];
   if(workerHop===2)calls=[{type:'function_call',id:'edit-source',name:'workspace_edit',arguments:{path:'src/calc.cjs',old_text:originalSource,new_text:newSource}}];
  }
  const events:any[]=[{event_type:'interaction.created',interaction:{id:`contained-${hop}`,status:'in_progress',model:'gemini-3.5-flash'}}];
  if(calls)calls.forEach((step,index)=>events.push({event_type:'step.start',index,step},{event_type:'step.stop',index}));
  else events.push({event_type:'step.start',index:0,step:{type:'model_output'}},{event_type:'step.delta',index:0,delta:{type:'text',text}},{event_type:'step.stop',index:0});
  events.push({event_type:'interaction.completed',interaction:{id:`contained-${hop}`,status:calls?'requires_action':'completed',usage:{total_input_tokens:100,total_output_tokens:50}}});
  return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
 };
 const sender=makeRunRoundtableSpeaker({geminiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never),deps={runTurn:sender,getConnections:()=>connections,onSpend:()=>{}};
 const J=()=>getJobs().find(job=>job.id===j.id)!;
 try{
  await planJob(deps,j.id);assert.equal(J().status,'planned',JSON.stringify(J().planFailure));
  if(unavailable){assert.match(J().acceptanceContract!.criteria[0].machineUnavailable!,/bounded acceptance envelope/);assert.equal(approvePlanRevision(j.id),false);assert.equal(acknowledgeAcceptanceJudgment(j.id,'AC-add',true),true);assert.equal(approvePlanRevision(j.id),true);assert.equal(reviews,0);assert.equal(J().acceptanceContract!.criteria[0].ownerAcknowledged,true);return;}
  assert.equal(approvePlanRevision(j.id),true);
  await runJob(deps,j.id);await until(()=>!isJobBusy(j.id),'contained acceptance settled',15000);
  assert.equal(reviews,1);const evidence=J().acceptanceEvidence!.at(-1)!;assert.equal(evidence.status,broken?'FAIL':'PASS');assert.equal(evidence.sourceEvidence!.authority,'contained-copy');assert.equal(evidence.sourceEvidence!.files.length,3);assert.equal(evidence.sourceEvidence!.changes[0].path,'src/calc.cjs');assert.equal(J().tasks[0].verification,broken?'failed':'passed');assert.equal(readFileSync(join(source,'src/calc.cjs'),'utf8'),originalSource);assert.ok(tools.some(t=>t.name==='workspace_edit'&&t.canWrite));assert.ok(tools.some(t=>t.name==='workspace_read'&&!t.canWrite));
  if(!broken){
   await runTaskChecks(j.id,J().tasks[0].id);assert.equal(reviews,1,'exact source and approved criteria reuse terminal evidence');
   for(const mode of ['oversized','truncated','missing'] as const){fault=mode;const before=reviews;const checks=await runTaskChecks(j.id,J().tasks[0].id);assert.equal(reviews,before,'unavailable source cannot buy summary-based review');assert.ok(checks.some(c=>c.kind==='acceptance'&&!c.passed&&c.inconclusive==='unavailable'));assert.equal(J().acceptanceEvidence!.at(-1)!.status,'BLOCKED');}
   fault='changed-during-review';writeFileSync(join(ws.repo,'src/calc.cjs'),newSource+'\n');await runTaskChecks(j.id,J().tasks[0].id);assert.equal(reviews,2);assert.equal(J().acceptanceEvidence!.at(-1)!.status,'BLOCKED');assert.match(J().acceptanceEvidence!.at(-1)!.detail,/changed during acceptance/);
  }
  assert.ok(bodies.length>=5);
 } finally{setHealTransport(null);globalThis.fetch=oldFetch;rmSync(dir,{recursive:true,force:true});}
});
finishEvidenceSuite('Contained source acceptance · real tiny fixed-copy tools/profile, native sender HTTP fixture; no live Self-Build');
