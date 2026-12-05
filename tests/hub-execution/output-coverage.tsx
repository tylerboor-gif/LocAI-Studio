import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {role,connections,until} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,approvePlanRevision,runJob,isJobBusy,recoveryCoverageFor,rememberHubCatalogs,deriveJobPhase,jobArtifactRecords,type HubTask} from '../../src/utils/hub';
import {peekLedger,latestAttempt} from '../../src/utils/buildLedger';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {RecoveryCoveragePanel} from '../../src/components/HubBuildCrew';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await ensureJobsLoaded();setJobs([]);
await provesAsync({claim:'hub.output.minimum_allowance_not_silently_shrunk',id:'hub.output.native_admission_preserves_approved_requirement',evidence:['production-callsite','production-behavior','wire-request'],sourceRef:'approvePlanRevision freezes task envelope → runJob → real Hub request resolver rejects wallet-sized response before actual sender/fetch'},async()=>{
 const j=newJob('Complete document','','Write the complete long document to report.md',{output:'job',jobCeilingUsd:.04,allowUnknownSpend:false,reviewPolicy:'off',compactAtEnd:false} as never);
 j.roles=[role('writer','gemini','gemini-3.5-flash',{brief:'Write the report',ceilingUsd:0})];
 const task:HubTask={id:'long-output',title:'Write report',detail:'Write report.md in full',roleId:'writer',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0,expectedArtifact:{kind:'file',path:'report.md'},outputRequirement:{minimumTokens:10000,basis:'Approved complete document response envelope',channel:'response'}};
 j.tasks=[task];setJobs([j]);assert.equal(approvePlanRevision(j.id),true);
 let dispatches=0;const old=globalThis.fetch;globalThis.fetch=async()=>{dispatches++;throw new Error('Output envelope should block before transport');};
 const sender=makeRunRoundtableSpeaker({geminiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never);
 try{await runJob({runTurn:sender,onSpend:()=>{},getConnections:()=>connections},j.id);await until(()=>!isJobBusy(j.id),'output admission settled');const current=getJobs().find(x=>x.id===j.id)!;assert.equal(dispatches,0);assert.equal(current.totalUsd,0);assert.equal(current.tasks[0].status,'blocked');assert.equal(current.tasks[0].spendPolicy?.requestSent,false);assert.match(current.tasks[0].blockedReason??'',/Output allowance blocked.*requires 10000/);assert.equal(current.tasks[0].outputRequirement?.minimumTokens,10000);}
 finally{globalThis.fetch=old;}
});
await provesAsync({claim:['hub.recovery.coverage_preflight','hub.recovery.production_reachable_crew'],id:'hub.recovery.mounted_coverage_uses_dispatch_eligibility',evidence:['production-callsite','production-behavior','production-mount'],sourceRef:'RecoveryCoveragePanel → recoveryCoverageFor → evaluateHubReplacements / exact approved seats, credentials, task capabilities and canonical wallet'},async()=>{
 const j=newJob('Node crew','','Build the Node artifact',{output:'job',jobCeilingUsd:10,allowUnknownSpend:true,execution:{environmentId:'auto',allowUnknownCost:true,allowance:{preset:'lean',network:'allowlist',allowedDomains:['registry.npmjs.org']}},buildCrew:{enabled:true,recoveryPolicy:'cost-aware'}} as never);
 j.roles=[role('writer','gpt','gpt-6.1-sol',{brief:'Write the Node artifact',tools:{hostedShell:true} as never}),role('alternate','anthropic','claude-sonnet-5-5',{brief:'Continue the artifact',executionEnvironmentId:'auto'})];j.tasks=[{id:'node',title:'Node artifact',detail:'Build Node output',roleId:'writer',status:'todo',dependsOn:[],order:0,createdBy:'you',spendUsd:0,executionRequirements:{node:true,shell:true,filesystemRead:true,filesystemWrite:true,packageInstall:true},expectedArtifact:{kind:'file',path:'index.html'}}];
 const catalogs={gpt:[{id:'gpt-6.1-sol'},{id:'unapproved-global-model'}],anthropic:[{id:'claude-sonnet-5-5'}]};
 const covered=recoveryCoverageFor(j,{catalogs,connections})[0];assert.equal(covered.level,'Limited');assert.deepEqual(covered.eligibleAlternateSeats,['alternate']);assert.equal(covered.seats.length,2);assert.ok(covered.outputRequirement?.minimumTokens);
 const disconnected=(connections as Array<any>).map(c=>c.id==='anthropic'?{...c,credentialPresent:false}:c);const single=recoveryCoverageFor(j,{catalogs,connections:disconnected})[0];assert.equal(single.level,'Single-seat');assert.match(single.seats.find(s=>s.id==='alternate')!.reason,/connect|credential/i);
 let mounted!:TestRenderer.ReactTestRenderer;await act(async()=>{mounted=TestRenderer.create(<RecoveryCoveragePanel job={j} catalogs={catalogs} connections={disconnected}/>);});assert.equal(mounted.root.findAll(n=>typeof n.type==='string'&&n.props['data-coverage-level']==='Single-seat').length,1);await act(async()=>mounted.unmount());
});
/* v6.7.9.1 §32.9 — truncated/partial model output is never a completed deliverable: the actual Kimi chat
   adapter reports finish_reason "length" through the real sender; the Hub must continue/repair within
   bounds or stop with an explicit blocker, and must not register or present the partial text as done. */
await provesAsync({claim:['hub.output.incomplete_is_not_complete'],id:'hub.output.truncated_never_complete',evidence:['production-callsite','production-behavior','artifact','wire-request'],sourceRef:'approved runJob → runHubWorkerTurn → actual Kimi Responses adapter (fetch replay, status incomplete / max_output_tokens) → truncated failure class → bounded recovery → no completed artifact/result'},async()=>{
 const j=newJob('Truncated','','Write the complete release note',{output:'job',jobCeilingUsd:2,allowUnknownSpend:false,buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false,maxRepairs:0} as never);
 j.roles=[role('writer','kimi','kimi-k3',{canWrite:false,brief:'Write the note',ceilingUsd:1})];
 const task:HubTask={id:'truncated-note',title:'Write release note',detail:'Return the complete release note',roleId:'writer',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0};
 j.tasks=[task];setJobs([...getJobs(),j]);rememberHubCatalogs({kimi:[{id:'kimi-k3'}]} as never);assert.equal(approvePlanRevision(j.id),true);
 let dispatches=0;const old=globalThis.fetch;
 globalThis.fetch=async(input)=>{const url=String(input);dispatches++;
  if(url.endsWith('/chat/completions'))return new Response(`data: ${JSON.stringify({choices:[{delta:{content:'Partial release note, part '+dispatches},finish_reason:'length'}],usage:{prompt_tokens:50,completion_tokens:100}})}\n\ndata: [DONE]\n\n`,{headers:{'content-type':'text/event-stream'}});
  assert.match(url,/\/responses$/);
  return new Response(`data: ${JSON.stringify({type:'response.output_text.delta',delta:'Partial release note, part '+dispatches})}\n\ndata: ${JSON.stringify({type:'response.incomplete',response:{id:'trunc-'+dispatches,status:'incomplete',incomplete_details:{reason:'max_output_tokens'},usage:{input_tokens:50,output_tokens:100}}})}\n\n`,{headers:{'content-type':'text/event-stream'}});};
 const sender=makeRunRoundtableSpeaker({kimiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never);
 try{await runJob({runTurn:sender,onSpend:()=>{},getConnections:()=>connections},j.id);await until(()=>!isJobBusy(j.id),'truncation settled',20000);}
 finally{globalThis.fetch=old;}
 const current=getJobs().find(x=>x.id===j.id)!,t=current.tasks.find(x=>x.id==='truncated-note')!;
 assert.ok(dispatches>=1&&dispatches<=4,'bounded continuation/recovery');
 assert.notEqual(t.status,'done');assert.notEqual(t.finalOutcome,'verified');assert.notEqual(deriveJobPhase(current),'complete');
 /* v6.8.8.5 Gate L (rule 19): a reply cut at the output limit now continues in a new turn from the text that arrived; after the task's turns it
   stops for the owner (a typed owner-pause, the turns-per-task limit), never as done. */
assert.equal(latestAttempt(peekLedger(j.id)!.tasks[t.id])!.failureClass,'owner-pause','typed owner stop after the continued truncations');
assert.equal(t.holdpoint?.kind,'waiting-owner');assert.match(t.holdpoint?.reason??'',/Turns per task/);
 assert.equal(jobArtifactRecords(current).length,0,'partial output is not registered as a completed artifact');
});
finishEvidenceSuite('Output admission and reachable recovery preflight');
