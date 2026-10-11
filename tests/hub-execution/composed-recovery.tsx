import {ProviderExecutionError} from '../../src/utils/providerExecutionError';
import '../support/setup';
import {createRoot} from 'react-dom/client';
import {BuildCrewPanel} from '../../src/components/HubBuildCrew';
import {classifyHubFailure} from '../../src/utils/hubFailure';
import {isResumableInterruption} from '../../src/utils/buildLedger';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {role,connections,until,heldEngine} from '../support/fixtures';
import {planApprovalBlockers,evaluateHubReplacements,ensureJobsLoaded,newJob,setJobs,getJobs,approvePlanRevision,runJob,deriveJobPhase,isJobBusy,rememberHubCatalogs,jobActivity,stopJobByOwner,type HubJob,type HubTask} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {makeRunRoundtableSpeaker} from '../../src/utils/senders';
import {putJobFile,listJobFiles} from '../../src/utils/jobFiles';
import {peekLedger,latestAttempt} from '../../src/utils/buildLedger';
import {getLedger} from '../../src/utils/ledger';
import {Timeline,Board} from '../../src/components/HubWorkspace';
import {HubAttemptEvidence} from '../../src/components/HubAttemptEvidence';
import {setRuntimeSandboxRunner} from '../../src/utils/runtimeContract';
import {vmRuntimeRunner} from '../support/runtimeSandbox';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{'content-type':'application/json'}});
const files=[{name:'index.html',text:'<!doctype html><html><head><title>Dependency fixture</title></head><body><h1>Node artifact</h1><script src="app.js"></script></body></html>'},{name:'app.js',text:"window.locaiSelfTest=async function(){await window.locai.state.write({done:true});var s=await window.locai.state.read();if(!s.done)throw Error('state roundtrip');return {exercised:['state.read','state.write']};};"},{name:'locai.runtime.json',text:JSON.stringify({version:2,capabilities:['state.read','state.write']})}];
const J=(id:string)=>getJobs().find(j=>j.id===id)!;
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
// Literal per-mode claim arrays (bench intent derivation reads them). The expired-runtime mode
// additionally proves canonical-input restoration into the replacement runtime and the exact
// delivered artifact bytes, so it emits artifact evidence for the 6.7.9.1 restore claim.
const COMPOSED={
 'stale-runtime':{claim:['owner.24.01','owner.24.02','owner.24.03','owner.24.04','owner.24.05','owner.24.06','owner.24.07','owner.24.08','owner.24.12','owner.24.55','hub.execution.stale_runtime_checkpoint_restore'],evidence:['production-callsite','wire-request','production-behavior','production-mount','artifact']},
 'account-failover':{claim:['owner.24.01','owner.24.02','owner.24.03','owner.24.04','owner.24.05','owner.24.06','owner.24.07','owner.24.08','owner.24.12','owner.24.55'],evidence:['production-callsite','wire-request','production-behavior','production-mount']},
} as const;
for(const mode of ['stale-runtime','account-failover'] as const)await provesAsync({claim:[...COMPOSED[mode].claim],id:`hub.composed_${mode}`,evidence:[...COMPOSED[mode].evidence],sourceRef:'approved runJob → real shared sender → providerExecution fixture transport → checkpoint / automatic recovery → Runtime II VM bridge → mounted attempt timeline'},async()=>{
 const original=globalThis.fetch;const wires:Array<{url:string;method:string;body:any}>=[];let exportRoot='';let containers=0,dispatches=0,filesPresent=false,packageReads=0;
 const j=newJob('Composed '+mode,'','Build a Node artifact using an approved package destination',{output:'job',jobCeilingUsd:10,allowUnknownSpend:true,execution:{environmentId:'auto',allowUnknownCost:true,allowance:{preset:'lean',network:'allowlist',allowedDomains:['registry.npmjs.org']}},buildCrew:{enabled:true,durableCheckpoints:true,resumeSameWorkspace:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false,maxRepairs:0,maxParallel:1} as never);
 j.roles=[role('lead','kimi','kimi-k3',{kind:'lead',canWrite:false,brief:'Review the completed artifact',ceilingUsd:2}),role('implementer','gpt','gpt-6.1-sol',{brief:'IMPLEMENTER COMPLETE AUTHORITY',tools:{hostedShell:true,skills:true} as never,ceilingUsd:4,requestedModelConfig:{maxTokens:2000}}),role('designer','anthropic','claude-sonnet-5-5',{brief:'DESIGNER COMPLETE AUTHORITY',tools:{},ceilingUsd:5,executionEnvironmentId:'auto',requestedModelConfig:{maxTokens:1500}})];
 const task:HubTask={id:`build-${mode}`,title:'Build dependency artifact',detail:'Use Node and npm at registry.npmjs.org, preserve checkpoint.txt, return index.html and its Runtime II state self-test',roleId:'implementer',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0,executionRequirements:{shell:true,node:true,packageInstall:true,filesystemRead:true,filesystemWrite:true},expectedArtifact:{kind:'file',path:'index.html'},artifactExpectation:'interactive-web',checks:[{kind:'interactive-web',entry:'index.html'}]};j.tasks=[task];j.status='planned';setJobs([j]);
 await putJobFile(j.id,{name:'workspace/src/seed.js',text:'// canonical input',role:'input'});
 const catalogs={kimi:[{id:'kimi-k3'}],gpt:[{id:'gpt-6.1-sol'},...Array.from({length:50},(_,i)=>({id:`global-only-${i}`}))],anthropic:[{id:'claude-sonnet-5-5'}]};rememberHubCatalogs(catalogs);approvePlanRevision(j.id);assert.ok(J(j.id).authorityEnvelope);
 globalThis.fetch=async(input,init)=>{
  const url=String(input),method=init?.method??'GET',body=typeof init?.body==='string'?JSON.parse(init.body):undefined;wires.push({url,method,body});
  if(url==='https://registry.npmjs.org/three'){packageReads++;return json({name:'three',version:'fixture',dist:{integrity:'fixture-only'}});}
  if(url.endsWith('/chat/completions'))return new Response(`data: ${JSON.stringify({choices:[{delta:{content:'{"outcome":"achieved","summary":"Verified artifact","defects":[],"checks":["Runtime II state roundtrip"]}'},finish_reason:'stop'}],usage:{prompt_tokens:10,completion_tokens:10}})}\n\ndata: [DONE]\n\n`,{headers:{'content-type':'text/event-stream'}});
  if(url==='/openai/v1/containers'){
   if(mode==='account-failover')return json({error:{code:'network_policy_rejected',message:'Organization container network policy rejects registry.npmjs.org',type:'invalid_request_error'}},400);
   containers++;assert.deepEqual(body.network_policy,{type:'allowlist',allowed_domains:['registry.npmjs.org']});return json({id:`container-${containers}`});
  }
  if(/^\/openai\/v1\/containers\/[^/]+$/.test(url))return json({error:{message:'expired container'}},404);
  if(!url.startsWith('/openai/')&&url.endsWith('/responses')){assert.ok(Array.isArray(body.input));const review='{"outcome":"achieved","summary":"Verified artifact","defects":[],"checks":["Runtime II state roundtrip"]}';return new Response(`data: ${JSON.stringify({type:'response.output_text.delta',delta:review})}\n\ndata: ${JSON.stringify({type:'response.completed',response:{id:'lead-review',status:'completed',usage:{input_tokens:10,output_tokens:10}}})}\n\n`,{headers:{'content-type':'text/event-stream'}});}
  if(url.startsWith('/openai/')&&url.endsWith('/responses')){dispatches++;exportRoot=(String(body?.input??'').match(/\/mnt\/data\/export\/[A-Za-z0-9_-]+/)??[''])[0];await globalThis.fetch('https://registry.npmjs.org/three');assert.match(body.input,/IMPLEMENTER COMPLETE AUTHORITY/);if(dispatches===1)return json({status:'incomplete',output_text:'Checkpoint written',usage:{input_tokens:100,output_tokens:30}});filesPresent=true;return json({status:'completed',output_text:'Artifact complete',usage:{input_tokens:80,output_tokens:40}});}
  if(url.startsWith('/openai/')&&url.endsWith('/files')&&method==='POST')return json({id:'mounted-input'});
  if(url.startsWith('/openai/')&&url.endsWith('/files'))return json({data:(filesPresent?files:[{name:'checkpoint.txt',text:'retained checkpoint'}]).map((f,i)=>({id:String(i),path:`${exportRoot}/${f.name}`})),has_more:false});
  if(url.startsWith('/openai/')&&url.endsWith('/content'))return new Response((filesPresent?files:[{name:'checkpoint.txt',text:'retained checkpoint'}])[Number(url.split('/').at(-2))].text,{headers:{'content-type':'text/plain'}});
  if(url==='/anthropic/v1/agents'){assert.match(body.system,/DESIGNER COMPLETE AUTHORITY/);assert.doesNotMatch(body.system,/IMPLEMENTER COMPLETE AUTHORITY/);return json({id:'designer-agent'});}
  if(url==='/anthropic/v1/environments'){assert.deepEqual(body.config.networking.allowed_hosts,['registry.npmjs.org']);return json({id:'designer-environment'});}
  if(url==='/anthropic/v1/files'&&method==='POST'){const form=init!.body as FormData;assert.match((form.get('file') as File).name,/^[A-Za-z0-9_.-]+$/);return json({id:'designer-input'});}
  if(url==='/anthropic/v1/sessions'){assert.equal(body.agent,'designer-agent');assert.equal(body.environment_id,'designer-environment');return json({id:'designer-session'});}
  if(url.endsWith('/designer-session/events')&&method==='POST'){await globalThis.fetch('https://registry.npmjs.org/three');filesPresent=true;assert.match(body.events[0].content[0].text,/earlier work is already done|YOUR TASK/);return json({data:[{id:'sent'}]});}
  if(url.includes('/designer-session/events?'))return json({data:[{id:'sent',processed_at:'2026-10-05T00:00:00Z'},{type:'session.status_idle',processed_at:'2026-10-05T00:00:01Z',stop_reason:{type:'end_turn'}},{type:'agent.message',content:[{type:'text',text:'Artifact complete'}]}]});
  if(url.endsWith('/designer-session'))return json({id:'designer-session',status:'idle',usage:{input_tokens:80,output_tokens:40,total_cost:{currency:'USD',amount:'2'},active_seconds:1}});
  if(url.startsWith('/anthropic/v1/files?'))return json({data:files.map((f,i)=>({id:`output-${i}`,filename:f.name,mime_type:'text/plain'}))});
  if(url.startsWith('/anthropic/v1/files/output-')&&url.endsWith('/content'))return new Response(files[Number(url.split('/').at(-2)!.split('-')[1])].text,{headers:{'content-type':'text/plain'}});
  throw new Error(`Unexpected offline fixture request ${method} ${url}`);
 };
 const runTurn=makeRunRoundtableSpeaker({apiKey:'',openaiKey:'fixture-openai',claudeKey:'fixture-claude',geminiKey:'',kimiKey:'fixture-kimi',deepseekKey:'',zaiKey:'',alibabaKey:'',alibabaApiBase:'',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null});
 setRuntimeSandboxRunner(vmRuntimeRunner);
 try {
  await runJob({runTurn,getConnections:()=>connections,onSpend:()=>{}},j.id);
  await until(()=>!isJobBusy(j.id)&&J(j.id).tasks[0].status==='done','composed task completion: '+JSON.stringify(J(j.id).tasks[0]),15000);
  const done=J(j.id),t=done.tasks[0],l=peekLedger(j.id)!.tasks[t.id];assert.equal(t.roleId,'implementer');assert.equal(l.roleId,'implementer');assert.equal(l.attempts.length,2);assert.ok(l.attempts[0].endedAt);assert.equal(l.attempts[1].resumedFromAttemptId,l.attempts[0].id);assert.equal(latestAttempt(l)!.outcome,'completed');assert.equal(t.holdpoint,undefined);assert.ok(['complete','needs-review'].includes(deriveJobPhase(done)),JSON.stringify({phase:deriveJobPhase(done),status:done.status,closingReview:done.closingReview,closingReviewDeferred:done.closingReviewDeferred,log:done.log?.slice(-4),runtime:t.runtimeEvidence,verification:t.verification}));assert.equal(t.verification,'passed');assert.equal(t.runtimeEvidence?.selfTest,'ran');assert.equal(t.runtimeEvidence?.runner,'injected-substitute');assert.deepEqual(t.runtimeEvidence?.capabilities.map(e=>[e.capability,e.outcome]),[['state.read','completed'],['state.write','completed']]);
  assert.equal(l.attempts[1].roleId,mode==='stale-runtime'?'implementer':'designer');assert.equal(l.attempts[1].environmentId,mode==='stale-runtime'?'openai-shell':'anthropic-managed');assert.ok(packageReads>=1);assert.ok(done.totalUsd>0);assert.equal(done.totalUsd,Object.values(done.spendByRole).reduce((a,b)=>a+b,0));assert.ok(Math.abs(l.attempts.reduce((s,a)=>s+a.spendUsd,0)-t.spendUsd)<1e-8);assert.ok(l.receipts.some(r=>r.name==='execution.import'&&r.attemptId===l.attempts[1].id&&r.logicalRoleId==='implementer'&&r.executionRoleId===l.attempts[1].roleId));assert.ok((await listJobFiles(j.id)).some(f=>f.name==='index.html'));
  if(mode==='stale-runtime'){assert.equal(containers,2);assert.ok((await listJobFiles(j.id)).some(f=>f.name==='checkpoint.txt'));/* v6.8.1 corrective §5.D — an incomplete stateful dispatch marks its runtime dirty: it is retired without a reuse probe and the canonical checkpoint is re-materialized into a fresh runtime. (The clean-completion → later-expired probe path is proven in hub-execution/hosted-shell-export.tsx.) */assert.ok(!wires.some(w=>w.url==='/openai/v1/containers/container-1'&&w.method==='GET'),'dirty runtime never probed for reuse');assert.ok(wires.some(w=>w.url==='/openai/v1/containers/container-2/files'&&w.method==='POST'),'canonical checkpoint re-uploaded into the fresh runtime');
   assert.ok(wires.some(w=>w.url==='/openai/v1/containers/container-2/files'&&w.method==='POST'),'canonical inputs restored into the replacement runtime, not the expired one');
   assert.equal((await listJobFiles(j.id)).find(f=>f.name==='index.html')?.text,files.find(f=>f.name==='index.html')!.text,'exact delivered artifact bytes after replacement');}
  else{assert.equal(dispatches,0);assert.equal(done.spendByRole.implementer??0,0);assert.ok(done.spendByRole.designer>0);assert.ok(!done.roles.some(r=>r.model.startsWith('global-only')));assert.equal(t.workerOverride!.executionRoleId,'designer');}
  const spend=getLedger().filter(r=>r.jobId===j.id&&r.taskId===t.id);assert.ok(spend.every(r=>r.logicalRoleId==='implementer'&&r.executionRoleId===r.roleId&&r.attemptId));
  let mounted!:TestRenderer.ReactTestRenderer;await act(async()=>{mounted=TestRenderer.create(<><Timeline job={done}/><HubAttemptEvidence job={done} task={t}/><Board job={done} project={null} running={false} engine={{runTurn,onSpend:()=>{},getConnections:()=>connections}} catalogs={catalogs as never} connections={connections}/></>);});for(const timeline of mounted.root.findAllByType(Timeline))assert.equal(timeline.findAll(n=>typeof n.type==='string'&&n.props['data-timeline-attempt']).length,2,'each standalone/Board timeline has one bar per actual attempt');for(const inspector of mounted.root.findAllByType(HubAttemptEvidence))assert.equal(inspector.findAll(n=>typeof n.type==='string'&&n.props['data-attempt-id']).length,2,'each inspector preserves both attempts');await act(async()=>mounted.unmount());
 }finally{setRuntimeSandboxRunner(null);globalThis.fetch=original;}
});
/* v6.7.9.1 reissue §3 — no post-approval authority expansion. Recovery selects only already-approved
   eligible seats; a new seat requires Revise crew → plan → owner re-approval. The former post-approval
   append API is gone, the interrupted-task sheet offers approved seats plus Revise crew only, and the
   crew/authority fingerprint changes only through the normal approval lifecycle. */
await provesAsync({claim:['owner.24.09','hub.recovery.no_post_approval_authority_expansion'],id:'hub.no_post_approval_crew_expansion',evidence:['production-callsite','production-behavior','production-mount'],sourceRef:'interrupted approved runJob → mounted BuildCrewPanel → ResumeSheet (approved candidates + Revise crew) → returnJobToPlan → owner plan edit → approvePlanRevision'},async()=>{
 assert.equal((await import('../../src/utils/hub') as Record<string,unknown>).addApprovedFallbackWorker,undefined,'no post-approval seat-append API exists');
 const j=newJob('Crew authority','','Write a note',{output:'job',jobCeilingUsd:3,allowUnknownSpend:true,buildCrew:{enabled:true,recoveryPolicy:'ask'},reviewPolicy:'off',compactAtEnd:false} as never);
 j.roles=[role('primary','kimi','kimi-k3',{canWrite:false,brief:'Return a note'}),role('approved-alt','kimi','kimi-k2.6',{canWrite:false,brief:'Approved alternate'})];
 j.tasks=[{id:'crew-auth-task',roleId:'primary',title:'Note',detail:'Return a note',status:'todo',dependsOn:[],order:0,createdBy:'you',spendUsd:0}];setJobs([j]);rememberHubCatalogs({kimi:[{id:'kimi-k3'},{id:'kimi-k2.6'}]});assert.equal(approvePlanRevision(j.id),true);
 const approvedPrint=J(j.id).approvedPlanFingerprint,approvedCrew=J(j.id).authorityEnvelope?.crew?.map(r=>r.id);
 // Interrupt the approved primary seat so the owner recovery surface is live.
 await runJob({getConnections:()=>connections,onSpend:()=>{},runTurn:async()=>{throw new ProviderExecutionError({provider:'openai',environmentId:'openai-shell',stage:'fixture',message:'Safe fixture refusal',failureClass:'transport',retryable:true,requestId:'auth-request',requestStarted:false});}},j.id);await until(()=>!isJobBusy(j.id),'interrupted');
 const held=J(j.id);assert.equal(held.roles.length,2);assert.equal(held.approvedPlanFingerprint,approvedPrint);
 const candidates=evaluateHubReplacements(held,held.tasks[0],{connections,catalogs:{kimi:[{id:'kimi-k3'},{id:'kimi-k2.6'},{id:'kimi-k2.5'}]},includeCurrent:true});assert.ok(candidates.every(c=>held.roles.some(r=>r.id===c.executionRoleId)),'recovery candidates are approved seats only');assert.ok(candidates.some(c=>c.executionRoleId==='approved-alt'),'approved compatible fallback remains selectable');
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(<BuildCrewPanel job={held} engine={{getConnections:()=>connections,onSpend:()=>{},runTurn:async()=>{}}} catalogs={{kimi:[{id:'kimi-k3'},{id:'kimi-k2.6'}]}} connections={connections as never}/>));
 const resume=[...host.querySelectorAll('button')].find(b=>b.textContent==='Resume with…') as HTMLButtonElement|undefined;assert.ok(resume,'Resume with… offered');await act(async()=>resume!.click());
 assert.equal(host.querySelectorAll('[data-add-fallback-worker]').length,0,'no add-seat form');assert.doesNotMatch(host.textContent!,/Add fallback worker|Approve this seat/);
 const revise=(host.querySelector('[data-revise-crew]')??document.querySelector('[data-revise-crew]')) as HTMLButtonElement|null;assert.ok(revise,'Revise crew offered: '+(host.textContent??'').slice(0,500)+' / body: '+(document.body.textContent??'').slice(-400));await act(async()=>revise!.click());await act(async()=>root.unmount());host.remove();
 const planned=J(j.id);assert.equal(planned.status,'planned');assert.equal(planned.approvedPlanFingerprint,undefined,'authority must be re-approved');assert.equal(planned.tasks.length,held.tasks.length);assert.equal(planned.totalUsd,held.totalUsd);assert.ok(peekLedger(j.id)?.tasks['crew-auth-task'],'attempt evidence preserved');
 // Owner revises the crew in Plan; only re-approval changes the approved crew/authority fingerprint.
 setJobs(getJobs().map(x=>x.id===j.id?{...x,roles:[...x.roles,role('new-seat','kimi','kimi-k2.5',{canWrite:false,brief:'Owner-added in plan'})]}:x));rememberHubCatalogs({kimi:[{id:'kimi-k3'},{id:'kimi-k2.6'},{id:'kimi-k2.5'}]});
 assert.equal(J(j.id).authorityEnvelope?.crew?.some(r=>r.id==='new-seat')??false,false,'editing the plan grants nothing');
 assert.equal(approvePlanRevision(j.id),true);const reapproved=J(j.id);assert.notEqual(reapproved.approvedPlanFingerprint,approvedPrint);assert.ok(reapproved.authorityEnvelope?.crew?.some(r=>r.id==='new-seat'),'new seat authorised only by re-approval');assert.notDeepEqual(reapproved.authorityEnvelope?.crew?.map(r=>r.id),approvedCrew);
});
for(const [cause,phase] of [['waiting-authority','waiting-authority'],['credential-required','waiting-provider-setup'],['provider-account-config','waiting-provider-setup'],['invalid-config','blocked-product-defect'],['unknown','blocked-product-defect'],['transport','paused-safely'],['execution-budget','waiting-spend']] as const)await provesAsync({claim:['owner.24.10','owner.24.14','owner.24.15','owner.24.56','hub.recovery.pause_reasons_truthful'],id:`hub.genuine_hold_${cause}`,evidence:['production-callsite','production-behavior','production-mount'],sourceRef:'real approved runJob catch → bounded per-seat recovery → stable honest hold / typed ledger evidence, no broadening authority'},async()=>{
 const j=newJob('Hold '+cause,'','Write a note',{output:'job',jobCeilingUsd:3,allowUnknownSpend:true,buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false} as never);j.roles=[role('single-seat','kimi','kimi-k3',{canWrite:false,brief:'Return a note'})];j.tasks=[{id:'hold-'+cause,roleId:'single-seat',title:'Note',detail:'Return a note',status:'todo',dependsOn:[],order:0,createdBy:'you',spendUsd:0}];setJobs([j]);rememberHubCatalogs({kimi:[{id:'kimi-k3'}]});approvePlanRevision(j.id);let calls=0;
 await runJob({getConnections:()=>connections,onSpend:()=>{},runTurn:async()=>{calls++;throw new ProviderExecutionError({provider:'openai',environmentId:'openai-shell',stage:'fixture-refusal',message:'Safe fixture refusal',failureClass:cause,retryable:['transport','execution-budget'].includes(cause),requestId:'hold-request',requestStarted:false});}},j.id);await until(()=>!isJobBusy(j.id),'settled hold');const current=J(j.id);assert.equal(deriveJobPhase(current),phase);assert.equal(calls,['transport','execution-budget'].includes(cause)?2:1);assert.equal(current.totalUsd,0);assert.equal(current.tasks[0].roleId,'single-seat');assert.equal(current.tasks[0].executionError!.failureClass,cause);assert.ok(peekLedger(j.id)!.lastCheckpointAt);assert.equal(latestAttempt(peekLedger(j.id)!.tasks[j.tasks[0].id])!.failureClass,cause);assert.equal(current.roles.length,1);
 /* 6.7.9.1 — the mounted crew status states the typed hold reason the scheduler recorded, never a
    generic or wallet explanation for a non-spend cause. */
 const reason=current.tasks.find(t=>t.holdpoint)?.holdpoint?.reason;assert.ok(reason,'typed hold reason recorded');
 let crew!:TestRenderer.ReactTestRenderer;await act(async()=>{crew=TestRenderer.create(<BuildCrewPanel job={current} engine={{getConnections:()=>connections,onSpend:()=>{},runTurn:async()=>{}}} catalogs={{kimi:[{id:'kimi-k3'}]}} connections={connections as never}/>);});
 const shown=JSON.stringify(crew.toJSON());assert.ok(shown.includes(`Paused safely — ${reason}`.replace(/"/g,'\\"')),`mounted pause reason: ${shown.slice(0,400)}`);if(cause!=='execution-budget')assert.doesNotMatch(shown,/wallet|known headroom exhausted/i,'no fake wallet reason');await act(async()=>crew.unmount());
});
await provesAsync({claim:'owner.24.56',id:'hub.owner_stop_never_resumes',evidence:['production-callsite','production-behavior'],sourceRef:'runJob active attempt → stopJobByOwner abort → preserved checkpoint + no automatic dispatch after stop'},async()=>{
 const j=newJob('Owner stop','','Wait for stop',{output:'job',jobCeilingUsd:3,allowUnknownSpend:true,buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false} as never);j.roles=[role('stop-seat','kimi','kimi-k3',{canWrite:false})];j.tasks=[{id:'stop-task',title:'Hold note',detail:'Return note',roleId:'stop-seat',status:'todo',dependsOn:[],order:0,createdBy:'you',spendUsd:0}];setJobs([j]);approvePlanRevision(j.id);const engine=heldEngine();const run=runJob(engine.deps,j.id);await engine.open(1);assert.equal(stopJobByOwner(j.id).ok,true);await run;await until(()=>!isJobBusy(j.id),'owner stop complete');assert.ok(J(j.id).ownerStoppedAt);assert.equal(engine.calls.length,1);await runJob(engine.deps,j.id);assert.equal(engine.calls.length,1);assert.ok(peekLedger(j.id)!.tasks['stop-task'].attempts[0].endedAt);
});
/* v6.7.9.1 — an execution capability mismatch is a typed configuration fact, never transport. The
   production approval gate refuses a seat whose environment cannot satisfy the task's typed
   requirements (typed execution blocker, no dispatch); after approval, changing the seat's
   environment is refused as changed authority rather than dispatched into a mismatch. */
await provesAsync({claim:['hub.failure.execution_mismatch_not_transport'],id:'hub.execution_mismatch_typed_not_transport',evidence:['production-callsite','production-behavior'],sourceRef:'planApprovalBlockers → hubExecutionContract → resolveExecutionEnvironment miss → typed execution blocker; approved runJob → authority-change guard; no dispatch, no transport classification'},async()=>{
 const make=(env:string|undefined)=>{const j=newJob('Mismatch '+env,'','Build with Node',{output:'job',jobCeilingUsd:3,allowUnknownSpend:true,execution:{environmentId:'auto',allowUnknownCost:true},buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false} as never);
  j.roles=[role('builder','gpt','gpt-6.1-sol',{brief:'Build',tools:{hostedShell:true} as never,...(env?{executionEnvironmentId:env}:{})})];
  j.tasks=[{id:'mismatch-task-'+(env??'auto'),roleId:'builder',title:'Build with Node',detail:'Use Node and npm to build index.html',status:'todo',dependsOn:[],order:0,createdBy:'you',spendUsd:0,executionRequirements:{shell:true,node:true,packageInstall:true,filesystemRead:true,filesystemWrite:true}}];setJobs([...getJobs(),j]);return j;};
 rememberHubCatalogs({gpt:[{id:'gpt-6.1-sol'}]});
 // 1. Approval gate: an ineligible explicit environment is a typed execution blocker.
 const bad=make('anthropic-code');assert.equal(approvePlanRevision(bad.id),false);const blockers=planApprovalBlockers(J(bad.id));const execBlocker=blockers.find(b=>/mismatch|ineligible|environment/i.test(b.message));assert.ok(execBlocker,JSON.stringify(blockers));assert.doesNotMatch(JSON.stringify(blockers),/transport/i);
 let calls=0;const engine={getConnections:()=>connections,onSpend:()=>{},runTurn:async()=>{calls++;}};await runJob(engine,bad.id);await until(()=>!isJobBusy(bad.id),'refused');assert.equal(calls,0);
 // 2. After approval, the seat environment changing to one without Node/npm is never dispatched.
 const ok=make(undefined);assert.equal(approvePlanRevision(ok.id),true);setJobs(getJobs().map(x=>x.id===ok.id?{...x,roles:x.roles.map(r=>({...r,executionEnvironmentId:'anthropic-code'}))}:x));
 await runJob(engine,ok.id);await until(()=>!isJobBusy(ok.id),'guarded');assert.equal(calls,0,'no provider dispatch');assert.notEqual(deriveJobPhase(J(ok.id)),'paused-safely');assert.ok(!J(ok.id).tasks.some(t=>t.executionError?.failureClass==='transport'));
 // 3. The production classifier maps the dispatch-boundary message to invalid-config (non-resumable), never transport.
 assert.equal(classifyHubFailure('Execution capability mismatch: node, packageInstall'),'invalid-config');assert.equal(isResumableInterruption(classifyHubFailure('Execution capability mismatch: node')),false);
});
finishEvidenceSuite('Composed Hub recovery · actual sender, mocked transport, deterministic Runtime II VM · $0');
