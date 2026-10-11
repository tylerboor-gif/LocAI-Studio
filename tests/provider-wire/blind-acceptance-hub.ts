import '../support/setup';
import {strict as assert} from 'node:assert';
import {role,connections,until} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,planJob,approvePlanRevision,runJob,isJobBusy,planFingerprint,jobArtifactRecords,acceptArtifact} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {listJobFiles} from '../../src/utils/jobFiles';
import {getLedger} from '../../src/utils/ledger';
import {economicSnapshot} from '../../src/utils/durableBudget';
import {installEmulatedBrowser} from '../support/emulatedBrowser';
import {setRuntimeSandboxRunner} from '../../src/utils/runtimeContract';
import {vmRuntimeRunner} from '../support/runtimeSandbox';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const criterion={id:'AC-count',statement:'Increment displays one and preserves it after reopening.',evidenceKind:'persistence',required:true,verification:'Click Increment then reopen; count is 1.',mechanism:'host-script'};
const steps=[{op:'wait',ms:20},{op:'click',selector:'#increment'},{op:'wait',ms:20},{op:'assert',selector:'#count',property:'text',expected:'1'},{op:'reload'},{op:'wait',ms:20},{op:'assert',selector:'#count',property:'text',expected:'1'}];
const files=(broken:boolean)=>[
 {name:'index.html',content:'<!doctype html><html><head><title>Persistent counter</title></head><body><h1>Persistent counter</h1><output id="count">0</output><button id="increment">Increment</button><script src="app.js"></script></body></html>'},
 {name:'app.js',content:`let n=0;window.locaiSelfTest=async()=>{await window.locai.state.write(0);await window.locai.state.read();return {exercised:['state.read','state.write']};};window.locai.ready.then(async()=>{n=(await window.locai.state.read())||0;document.getElementById('count').textContent=String(n);});document.getElementById('increment').onclick=async()=>{${broken?'n=0':'n++'};document.getElementById('count').textContent=String(n);await window.locai.state.write(n);};`},
 {name:'locai.runtime.json',content:JSON.stringify({version:2,capabilities:['state.read','state.write']})},
];
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
for(const broken of [false,true])await provesAsync({claim:['hub.acceptance.blind_executable_checks','hub.acceptance.generic_unseen_fixture','artifact.semantic_acceptance_behavior','artifact.provider_success_does_not_imply_artifact_success','hub.acceptance.budgeted_reviewer_verdicts','hub.regression.non_code_deliverable'],id:`acceptance.actual_hub_${broken?'rejects_broken':'passes_generic'}`,evidence:['production-callsite','wire-request','production-behavior','artifact'],sourceRef:'planJob → actual Gemini sender / provider-shaped transport → source-blind scripts → approval → native file tools → production observer with emulated DOM → real task/artifact gates; no live provider'},async()=>{
 const j=newJob('Counter '+broken,'','Build a persistent counter whose Increment button updates the visible count and retains it after reopening.',{output:'job',jobCeilingUsd:5,allowUnknownSpend:false,reviewPolicy:'final-output',compactAtEnd:false,maxRepairs:0,maxParallel:1} as never);
 j.roles=[role('lead','gemini','gemini-3.5-flash',{kind:'lead',canWrite:false,brief:'Plan and review the counter',ceilingUsd:2}),role('worker','gemini','gemini-3.5-flash',{brief:'Implement the counter',ceilingUsd:2})];setJobs([j]);
 const old=globalThis.fetch;const bodies:any[]=[];let hop=0;
 globalThis.fetch=async(input,init)=>{
  assert.match(String(input),/\/gemini\/v1\/interactions/);const body=JSON.parse(String(init?.body));bodies.push(body);hop++;
  let text='Artifact written.';let toolSteps:any[]|undefined;
  if(hop===1)text=JSON.stringify({tasks:[{title:'Build counter',detail:'Write a persistent counter with Increment and visible count.',role:'worker',dependsOn:[],verify:{interactiveWeb:true,entry:'index.html'}}],acceptanceCriteria:[criterion,{id:'AC-quality',statement:'The interface clearly labels the counter and Increment action.',evidenceKind:'quality',required:true,verification:'Review labels against the goal.',mechanism:'reviewer'}]});
  else if(hop===2){assert.equal((await listJobFiles(j.id)).length,0);assert.equal(body.tools?.length??0,0);assert.doesNotMatch(JSON.stringify(body),/app\.js|locaiSelfTest|window\.locai|filesIndex/);text=JSON.stringify({scripts:[{criterionId:'AC-count',steps}]});}
  else if(hop===3)toolSteps=files(broken).map((f,i)=>({type:'function_call',id:`write-${i}`,name:'write_file',arguments:{...f,why:'Implement approved counter'}}));
  else if(JSON.stringify(body).includes('independent artifact content/quality reviewer'))text=JSON.stringify({status:'PASS',detail:'The h1 names Persistent counter and the button labels Increment.'});
  else if(JSON.stringify(body).includes('The crew finished'))text=JSON.stringify({outcome:'achieved',summary:'Counter complete',defects:[],checks:['Approved criteria']});
  const events:any[]=[{event_type:'interaction.created',interaction:{id:`fixture-${hop}`,status:'in_progress',model:'gemini-3.5-flash'}}];
  if(toolSteps)toolSteps.forEach((step,index)=>events.push({event_type:'step.start',index,step},{event_type:'step.stop',index}));
  else events.push({event_type:'step.start',index:0,step:{type:'model_output'}},{event_type:'step.delta',index:0,delta:{type:'text',text}},{event_type:'step.stop',index:0});
  events.push({event_type:'interaction.completed',interaction:{id:`fixture-${hop}`,status:toolSteps?'requires_action':'completed',usage:{total_input_tokens:100,total_output_tokens:50}}});
  return new Response(events.map(e=>`data: ${JSON.stringify(e)}\n\n`).join(''),{headers:{'content-type':'text/event-stream'}});
 };
 const sender=makeRunRoundtableSpeaker({geminiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never);
 const deps={runTurn:sender,getConnections:()=>connections,onSpend:()=>{}};
 const env=installEmulatedBrowser();setRuntimeSandboxRunner(vmRuntimeRunner);
 try{
  await planJob(deps,j.id);const planned=getJobs().find(x=>x.id===j.id)!;assert.equal(planned.status,'planned',JSON.stringify({failure:planned.planFailure,log:planned.log.slice(-3),hop}));assert.equal(hop,2);assert.equal(planned.acceptanceContract?.scriptProvenance?.artifactSeen,false);
  assert.equal(approvePlanRevision(j.id),true);const approved=getJobs().find(x=>x.id===j.id)!;const scripts=JSON.stringify(approved.acceptanceContract!.criteria);const fingerprint=planFingerprint(approved);assert.ok(approved.acceptanceContract!.approvedAt);
  await runJob(deps,j.id);await until(()=>!isJobBusy(j.id),'acceptance job settled',15000);const done=getJobs().find(x=>x.id===j.id)!;assert.equal(JSON.stringify(done.acceptanceContract!.criteria),scripts);assert.equal(planFingerprint(done),fingerprint);assert.ok(done.totalUsd>0);
  assert.equal(done.acceptanceEvidence?.find(r=>r.criterionId==='AC-count')?.status,broken?'FAIL':'PASS');assert.equal(done.acceptanceEvidence?.find(r=>r.criterionId==='AC-quality')?.status,'PASS');assert.equal(done.tasks[0].verification,broken?'failed':'passed');
  const artifact=jobArtifactRecords(done)[0];assert.ok(artifact);const accept=acceptArtifact(j.id,artifact.id);assert.equal(accept.ok,!broken,JSON.stringify(accept));
  const econ=economicSnapshot({id:`hub:${j.id}:job`,ceilingUsd:5});assert.equal(econ.unresolvedCount,0);assert.equal(econ.activeReservationUsd,0);assert.equal(econ.settledKnownUsd,done.totalUsd);assert.equal(getLedger().filter(r=>r.jobId===j.id).reduce((s,r)=>s+r.usd,0),done.totalUsd);assert.ok(bodies.length>=5);
 }finally{env.restore();setRuntimeSandboxRunner(null);globalThis.fetch=old;}
});
finishEvidenceSuite('Actual Hub planning + independent artifact acceptance · offline provider wire and emulated DOM');
