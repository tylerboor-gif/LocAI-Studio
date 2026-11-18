// v6.7.9.2 §3.16 — P0 OWNER-FLOW RELEASE GATE: the failed Tesseract owner smoke, reproduced through the
// production planner ingestion → semantic execution-intent normalization → approval blockers → owner
// "Revise plan" (intent) → atomic Plan Revision Bundle → Save Plan reconciliation gate → mounted readiness
// row → approval → scheduler dispatch. Only model replies are scripted (no provider transport, $0).
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {role,connections,until,openMoreDom} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,patchJob,planJob,approvePlanRevision,runJob,stopJobByOwner,isJobBusy,rememberHubCatalogs,planApprovalBlockers,acknowledgeAcceptanceJudgment,returnJobToPlan,revisePlanWithIntent,recoveryCoverageFor,planSemanticBasis,planFingerprint,type HubEngineDeps} from '../../src/utils/hub';
import {savePlanEdits} from '../../src/utils/hubMissionControl';
import {diagnoseHubState} from '../../src/utils/hubDiagnostics';
import {taskNeedsExecution} from '../../src/utils/executionEnvironment';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {HubPlanActionRow,HubWorkspace,ApprovalResolverSheet} from '../../src/components/HubWorkspace';
import {ContextChip} from '../../src/components/MissionHeader';
import type {SpeakerRunArgs} from '../../src/utils/senders';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

Object.getPrototypeOf(document.createElement('div')).scrollIntoView=()=>{};
const G1='Build an interactive offline-capable rotating tesseract (4D cube) web artifact. The finished artifact must not load any CDN or external runtime resource.';
const G2=G1+' Add keyboard controls for rotation speed.';
const task=(title:string,detail:string,roleId:string,dependsOn:string[],executionRequirements?:Record<string,unknown>)=>({title,detail,role:roleId,dependsOn,...(executionRequirements?{executionRequirements}:{})});
// The reproduced semantic error: final-artifact offline isolation leaked onto the design-authoring task,
// and the npm build declared package install with network none.
const BAD_PLAN={tasks:[
  task('Design UI spec and styles','Write ui-spec.md and styles.css for the tesseract viewer.','ui',[], {filesystemRead:true,filesystemWrite:true,network:'none'}),
  task('Build bundle with npm','Install three via npm and bundle it locally into vendor/three.module.js.','impl',[], {shell:true,node:true,packageInstall:true,filesystemRead:true,filesystemWrite:true,network:'none'}),
  task('Implement tesseract artifact','Write index.html and app.js using the local bundle and the UI spec.','impl',['Design UI spec and styles','Build bundle with npm']),
  task('Verify offline','Run the artifact with networking disabled and confirm no external request.','impl',['Implement tesseract artifact'], {shell:true,node:true,filesystemRead:true,network:'none'}),
],acceptanceCriteria:[
  {id:'AC-1',statement:'The tesseract renders and rotates.',evidenceKind:'runtime',verification:'Load and observe rotation state.',required:true,mechanism:'host-script'},
  {id:'AC-2',statement:'No external network resource is requested.',evidenceKind:'runtime',verification:'Inspect requests.',required:true,mechanism:'host-script'},
]};
const REVISED_PLAN={...BAD_PLAN,goal:G2,acceptanceCriteria:[
  BAD_PLAN.acceptanceCriteria[0],
  {id:'AC-2',statement:'No external network resource is requested.',evidenceKind:'runtime',verification:'Inspect requests.',required:true,mechanism:'host-script'},
  {id:'AC-3',statement:'Arrow keys change the rotation speed.',evidenceKind:'runtime',verification:'Press keys and read speed.',required:true,mechanism:'host-script'},
]};
let invalidBlindScripts=false;let planReply:unknown=BAD_PLAN;const dispatched:string[]=[];
const deps={onSpend:()=>{},getConnections:()=>connections,runTurn:async(a:SpeakerRunArgs)=>{
  const first=a.messages?.[0]?.content;const user=typeof first==='string'?first:Array.isArray(first)?first.map((p:{text?:string})=>p.text??'').join('\n'):'';const system=String((a as {system?:string}).system??'');
  let reply='ok';
  if(/Produce a plan as JSON ONLY/.test(user))reply=typeof planReply==='string'?planReply:JSON.stringify(planReply);
  else if(/source-blind acceptance verifier/.test(system+user)){/* v6.8 host-owned identity: the verifier sees positions, never criterion ids, and answers in that order. */assert.doesNotMatch(user,/"id":"AC-/,'criterion ids are not sent to the verifier');const positions=[...user.matchAll(/"position":(\d+)/g)].map(m=>Number(m[1]));reply=JSON.stringify({scripts:positions.map(p=>({steps:[{op:'wait',ms:10},{op:'assert',selector:'#status',property:'text',expected:`criterion ${p}`}]}))});}
  else dispatched.push(/YOUR TASK: (.*)/.exec(user)?.[1]?.trim()??'?');
  if(invalidBlindScripts&&/source-blind acceptance verifier/.test(system+user))reply=JSON.stringify({scripts:[]});
  a.onCost?.(0);a.onChunk?.(reply);a.onFinishReason?.('stop');
}} as unknown as HubEngineDeps;
const J=(id:string)=>getJobs().find(j=>j.id===id)!;
const byTitle=(id:string,t:string)=>J(id).tasks.find(x=>x.title===t)!;

await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
rememberHubCatalogs({anthropic:[{id:'claude-sonnet-5-5'}],gpt:[{id:'gpt-6.1-sol'}],gemini:[{id:'gemini-3.5-flash'}]} as never);

await provesAsync({claim:['v682.popover.adaptive_size','v682.popover.recovery.form_fit','hub.plan.execution_intent_semantic','hub.plan.revision_bundle_atomic','hub.plan.derived_state_current','hub.diagnostics.blocker_not_invariant','hub.recovery.owner_summary_truth','hub.ui.prerun_progressive_disclosure','hub.approval.owner_level_resolution','hub.owner_flow.revision_to_approval'],id:'hub.owner_revision_reconciliation',evidence:['production-callsite','production-behavior','production-mount'],sourceRef:'planJob → validateHubPlan semantic normalization → planApprovalBlockers → returnJobToPlan → revisePlanWithIntent → planJob single bundle commit → savePlanEdits gate → mounted HubPlanActionRow → approvePlanRevision → runJob dispatch'},async()=>{
  const j=newJob('Tesseract','',G1,{output:'job',jobCeilingUsd:5,allowUnknownSpend:true,execution:{environmentId:'auto',allowUnknownCost:true},buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off',compactAtEnd:false,maxParallel:1} as never);
  j.roles=[role('lead','anthropic','claude-sonnet-5-5',{kind:'lead',canWrite:false,brief:'Plan and review'}),role('impl','gpt','gpt-6.1-sol',{brief:'Implement and build',tools:{hostedShell:true} as never}),role('ui','gemini','gemini-3.5-flash',{brief:'UI/UX writer'})];
  setJobs([j]);
  // 1. Planner output with the reproduced semantic error is normalized before the owner sees it.
  await planJob(deps,j.id);let cur=J(j.id);assert.equal(cur.status,'planned',JSON.stringify(cur.log.slice(-3).map(l=>l.text)));
  const design=byTitle(j.id,'Design UI spec and styles'),build=byTitle(j.id,'Build bundle with npm'),verify=byTitle(j.id,'Verify offline');
  assert.equal(design.executionRequirements,undefined,'design/spec authoring does not acquire hosted execution');assert.equal(taskNeedsExecution(cur,design),false);
  assert.equal(build.executionRequirements?.packageInstall,true);assert.equal(build.executionRequirements?.network,'allowlist','package build keeps bounded dependency retrieval, not offline isolation');
  assert.equal(verify.executionRequirements?.network,'none','verification stays enforceably offline');
  assert.ok((cur.planWarnings??[]).some(w=>/authoring work: removed hosted execution/.test(w))&&(cur.planWarnings??[]).some(w=>/bounded dependency retrieval/.test(w)),'normalizations are visible Plan corrections');
  assert.ok(!planApprovalBlockers(cur).some(b=>b.taskId===design.id),'no execution blocker on the design-only task');
  assert.equal(cur.acceptanceContract?.goal,G1);assert.ok(cur.acceptanceContract!.criteria.every(c=>c.mechanism!=='host-script'||(c.script?.length??0)>0),'source-blind scripts bound');
  // prior paid history that must survive the revision
  patchJob(j.id,{totalUsd:0.06});const before=J(j.id);
  // 2. Owner: Revise plan → edits the goal → plain-English revision. One transaction updates every derived authority.
  planReply=REVISED_PLAN;assert.equal(J(j.id).goal,G1,'goal remains the original until the owner revision response commits');
  const ownerHost=document.createElement('div');document.body.append(ownerHost);const ownerRoot=createRoot(ownerHost);
  await act(async()=>ownerRoot.render(<HubWorkspace engine={deps} catalogs={{} as never} connections={connections}/>));await act(async()=>{await new Promise(r=>setTimeout(r,30));});
  /* v6.8.7.5 Gate 3 — Revise plan is in the job's More sheet (portalled into the document). */await openMoreDom(ownerHost);const reviseButton=document.querySelector('[data-return-to-plan]') as HTMLButtonElement;assert.ok(reviseButton,'actual owner Revise plan action is reachable');await act(async()=>reviseButton.click());
  const intent=document.querySelector('textarea[aria-label="What should change?"]')!;assert.ok(intent);assert.ok(document.querySelector('[data-revision-cost]'),'planning estimate is visible before submit');assert.equal(document.querySelector('[data-submit-revision]')!.getAttribute('disabled'),'');
  const props=Object.keys(intent).find(k=>k.startsWith('__reactProps'))!;await act(async()=>(intent as any)[props].onChange({target:{value:'The UI design task is authoring-only; keep offline isolation on final verification. Add keyboard speed controls.'}}));
  assert.equal(J(j.id).goal,G1,'opening and typing the intent never pre-patches the goal');await act(async()=>(document.querySelector('[data-submit-revision]') as HTMLButtonElement).click());await act(async()=>until(()=>!J(j.id).pendingPlanRevision&&!isJobBusy(j.id),'owner revision finished',15000));assert.equal(J(j.id).pendingPlanRevision,undefined);assert.equal(J(j.id).planFailure,undefined);
  await act(async()=>ownerRoot.unmount());ownerHost.remove();
  cur=J(j.id);
  assert.equal(cur.acceptanceContract?.goal,cur.goal,'Acceptance Contract and job goal identify the same revision');assert.equal(cur.goal,G2);
  assert.ok(!planApprovalBlockers(cur).some(b=>b.id==='acceptance:goal-drift'),'no acceptance:goal-drift');
  assert.deepEqual(cur.acceptanceContract!.criteria.map(c=>c.id),['AC-1','AC-2','AC-3'],'unchanged criterion ids preserved; new criterion added');
  assert.ok(cur.acceptanceContract!.criteria.filter(c=>c.mechanism==='host-script').every((c,i)=>(c.script?.length??0)>0&&c.script!.some(s=>s.op==='assert'&&s.expected===`criterion ${i+1}`)),'changed behavioral criteria carry scripts generated from the CURRENT contract, bound by LocAI in host order');assert.equal(cur.acceptanceContract!.scriptProvenance?.artifactSeen,false);
  assert.equal(cur.planSemanticBasis?.goal,G2);assert.equal(cur.planRevision,(before.planRevision??0)+2,'return-to-plan + revision each advance plan identity');assert.equal(cur.planStale,false);
  const coverage=recoveryCoverageFor(cur,{catalogs:{anthropic:[{id:'claude-sonnet-5-5'}],gpt:[{id:'gpt-6.1-sol'}],gemini:[{id:'gemini-3.5-flash'}]},connections});assert.deepEqual(coverage.map(c=>c.taskId).sort(),cur.tasks.filter(t=>!t.repairOfTaskId).map(t=>t.id).sort(),'recovery coverage recomputed from current tasks');
  assert.equal(cur.totalUsd,0.06,'previous paid spend/history intact across revision');
  assert.ok(!byTitle(j.id,'Design UI spec and styles').executionRequirements);assert.equal(byTitle(j.id,'Build bundle with npm').executionRequirements?.network,'allowlist');assert.equal(byTitle(j.id,'Verify offline').executionRequirements?.network,'none');
  // 3. State check does not duplicate ordinary approval blockers as contradictions.
  assert.deepEqual(diagnoseHubState(cur).filter(f=>f.area==='approval'),[]);for(const b of planApprovalBlockers(cur))assert.ok(!diagnoseHubState(cur).some(f=>f.message===b.message),'blocker is not reported as an invariant');
  // 4. A failed revision cannot half-commit: the prior coherent bundle is retained unchanged.
  const snapshot=JSON.stringify({tasks:cur.tasks,contract:cur.acceptanceContract,basis:cur.planSemanticBasis,goal:cur.goal,rev:cur.planRevision});
  planReply='not json at all';assert.equal(returnJobToPlan(j.id).ok,true);const reopened=J(j.id);const reopenedSnap=JSON.stringify({tasks:reopened.tasks,contract:reopened.acceptanceContract,basis:reopened.planSemanticBasis,goal:reopened.goal,rev:reopened.planRevision});
  const bad=await revisePlanWithIntent(deps,j.id,'Change everything.');assert.equal(bad.ok,false);const kept=J(j.id);
  assert.equal(JSON.stringify({tasks:kept.tasks,contract:kept.acceptanceContract,basis:kept.planSemanticBasis,goal:kept.goal,rev:kept.planRevision}),reopenedSnap,'prior bundle unchanged after a failed revision');assert.notEqual(snapshot,'');
  for(const failure of ['missing-goal','missing-blind-scripts']){
    planReply=failure==='missing-goal'?BAD_PLAN:REVISED_PLAN;invalidBlindScripts=failure==='missing-blind-scripts';
    assert.equal((await revisePlanWithIntent(deps,j.id,'Add keyboard speed controls.')).ok,false,failure);
    const coherent=J(j.id);assert.equal(JSON.stringify({tasks:coherent.tasks,contract:coherent.acceptanceContract,basis:coherent.planSemanticBasis,goal:coherent.goal,rev:coherent.planRevision}),reopenedSnap,'failed '+failure+' rolls back the complete semantic bundle');
  }invalidBlindScripts=false;
  // 5. Manual Save Plan: cosmetic edits stay local; a semantic edit cannot be marked current without reconciliation.
  patchJob(j.id,j2=>({planStale:true,tasks:j2.tasks.map(t=>t.title==='Verify offline'?{...t,title:'Verify offline (final)'}:t)}));assert.equal(savePlanEdits(j.id).ok,true,'cosmetic title edit saves locally');assert.equal(J(j.id).planStale,false);
  patchJob(j.id,j2=>({planStale:true,tasks:j2.tasks.map(t=>t.title==='Implement tesseract artifact'?{...t,detail:t.detail+' Also add a VR mode.'}:t)}));const semantic=savePlanEdits(j.id);assert.equal(semantic.ok,false);assert.ok(semantic.needsReconcile?.reasons.some(r=>/changed what it delivers/.test(r)));assert.equal(J(j.id).planStale,true,'semantic edit is not falsely marked current');
  planReply=REVISED_PLAN;assert.equal((await revisePlanWithIntent(deps,j.id,`Reconcile the plan with my manual edits: ${semantic.needsReconcile!.reasons.join(' ')}`)).ok,true);cur=J(j.id);assert.equal(cur.planStale,false);assert.equal(cur.acceptanceContract?.goal,cur.goal);
  const savedChecks=cur.tasks.map(t=>({id:t.id,checks:t.checks}));
  patchJob(j.id,j2=>({planStale:true,tasks:j2.tasks.map((t,i)=>i===0?{...t,checks:[...(t.checks??[]),{kind:'file',path:'different-deliverable.md'} as never]}:t)}));assert.equal(savePlanEdits(j.id).ok,false,'changed output path is a semantic edit');
  patchJob(j.id,j2=>({planStale:false,tasks:j2.tasks.map(t=>({...t,checks:savedChecks.find(x=>x.id===t.id)!.checks}))}));cur=J(j.id);
  // 6. Mounted pre-run hierarchy: static status first, compact Acceptance / Recovery, technical detail collapsed.
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  await act(async()=>root.render(<HubPlanActionRow job={cur} catalogs={{anthropic:[{id:'claude-sonnet-5-5'}],gpt:[{id:'gpt-6.1-sol'}],gemini:[{id:'gemini-3.5-flash'}]}} connections={connections as never} summary={<ContextChip id="approval" tone="info" label={`${cur.tasks.length} tasks · est`}><span>summary</span></ContextChip>}/>));
  const row=host.querySelector('[data-plan-action-row]')!;const first=row.firstElementChild!;assert.ok(first.hasAttribute('data-static-economics'),'static settled/headroom status leads the row');assert.equal(first.querySelector('button,summary'),null,'static status is not interactive');
  const acc=row.querySelector(`[data-context-chip="acceptance-${cur.id}"]`)!;assert.match(acc.querySelector('summary')!.textContent!,/Acceptance · 3/);assert.equal(acc.querySelectorAll('[data-acceptance-plain]').length,3);assert.equal((acc.querySelector('[data-advanced-verification]') as HTMLElement).hasAttribute('open'),false,'fixed interaction JSON collapsed under Advanced');
  const rec=row.querySelector(`[data-context-chip^="recovery-"]`)!;assert.match(rec.querySelector('summary')!.textContent!,/Recovery · /);assert.ok([...rec.querySelectorAll('[data-recovery-state]')].every(x=>['ready','single-seat','needs-approval','no-compatible'].includes(x.getAttribute('data-recovery-state')!)));assert.equal((rec.querySelector('[data-advanced-recovery]') as HTMLElement).hasAttribute('open'),false);
  assert.equal(rec.querySelector('.mc-pop')!.getAttribute('data-popover-size'),'form','Recovery uses the shared form size');
  assert.ok(row.querySelector(`[data-context-chip="spend-${cur.id}"]`),'Spend details remains a peer action');
  Object.defineProperty(window,'innerWidth',{configurable:true,value:1024});Object.defineProperty(window,'innerHeight',{configurable:true,value:768});
  // Native summary clicks: one disclosure in this real pre-run row, including the injected summary.
  for(const chip of Array.from(row.querySelectorAll<HTMLDetailsElement>('[data-context-chip]'))){
    Object.defineProperty(chip,'getBoundingClientRect',{configurable:true,value:()=>({left:window.innerWidth-30,right:window.innerWidth-5,top:window.innerHeight-60,bottom:window.innerHeight-30,height:30,width:25})});
    const pop=chip.querySelector<HTMLElement>('.mc-pop')!;Object.defineProperty(pop,'getBoundingClientRect',{configurable:true,value:()=>({height:180,width:560})});
    await act(async()=>(chip.querySelector('summary') as HTMLElement).click());assert.equal(row.querySelectorAll('[data-context-chip][open]').length,1,'opening a sibling closes its peer');assert.ok(chip.hasAttribute('open'));
    assert.ok(parseFloat(pop.style.left)>=12&&parseFloat(pop.style.left)+parseFloat(pop.style.width)<=window.innerWidth-12,'right-edge disclosure shifts into viewport');assert.ok(parseFloat(pop.style.top)<window.innerHeight-60,'bottom-edge disclosure flips above trigger');assert.ok(parseFloat(pop.style.maxHeight)<=window.innerHeight-24,'popover is constrained to viewport');
  }

  await act(async()=>root.unmount());host.remove();
  // 7. Approval is reachable without Advanced execution settings, and the reconciled plan is schedulable.
  assert.ok(!planApprovalBlockers(cur).some(b=>b.resolver==='execution'),'no blocker requires the low-level execution editor: '+JSON.stringify(planApprovalBlockers(cur).map(b=>b.message)));
  for(const c of J(j.id).acceptanceContract!.criteria.filter(c=>!!c.machineUnavailable || c.mechanism==='owner'))assert.equal(acknowledgeAcceptanceJudgment(j.id,c.id,true),true);
  assert.equal(approvePlanRevision(j.id),true,'approval reachable: '+JSON.stringify(planApprovalBlockers(J(j.id)).map(b=>b.message)));
  const run=runJob(deps,j.id);await until(()=>dispatched.length>0,'first dispatch',15000);stopJobByOwner(j.id);await run;await until(()=>!isJobBusy(j.id),'stopped');
  assert.equal(dispatched[0],'Design UI spec and styles','scheduler dispatches the reconciled plan (design task first, native authoring): '+JSON.stringify(J(j.id).log.slice(-4).map(l=>l.text)));
  assert.equal(J(j.id).totalUsd,0.06);
});
await provesAsync({claim:'hub.approval.owner_level_resolution',id:'hub.owner_fix_plan_reconciliation',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'actual ApprovalResolverSheet Fix plan click → savePlanEdits canonical local correction → current basis/revision/recovery/approval'},async()=>{
 const j=newJob('Legacy authored plan','',G1,{output:'job',jobCeilingUsd:5,allowUnknownSpend:true,execution:{environmentId:'auto',allowUnknownCost:true},buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off'} as never);
 j.roles=[role('lead','anthropic','claude-sonnet-5-5',{kind:'lead'}),role('impl','gpt','gpt-6.1-sol',{brief:'Implement and build',tools:{hostedShell:true} as never}),role('ui','gemini','gemini-3.5-flash',{brief:'UI/UX writer'})];setJobs([j]);planReply=BAD_PLAN;await planJob(deps,j.id);
 const current=J(j.id);const design=current.tasks.find(t=>t.title==='Design UI spec and styles')!;
 // Reproduce a persisted legacy plan with the invalid hosted requirement; no mutation during the owner action.
 const legacy={...current,tasks:current.tasks.map(t=>t.id===design.id?{...t,executionRequirements:{filesystemRead:true,filesystemWrite:true,network:'none' as const}}:t)};
 legacy.planSemanticBasis=planSemanticBasis(legacy);setJobs([legacy]);const blocker=planApprovalBlockers(J(j.id)).find(b=>b.taskId===design.id&&b.resolver==='execution');assert.ok(blocker,'real execution blocker exposes the owner resolver');
 const revision=legacy.planRevision??0;const before=planFingerprint(legacy);let closed=false;
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);await act(async()=>root.render(<ApprovalResolverSheet job={legacy} blocker={blocker} onClose={()=>{closed=true;}}/>));
 assert.equal(document.querySelector('[data-advanced-execution]')!.hasAttribute('open'),false);await act(async()=>(document.querySelector('[data-fix-plan]') as HTMLButtonElement).click());assert.equal(closed,true);
 const fixed=J(j.id);assert.equal(fixed.tasks.find(t=>t.id===design.id)!.executionRequirements,undefined);assert.deepEqual(fixed.planSemanticBasis,planSemanticBasis(fixed));assert.equal(fixed.planRevision,revision+1);assert.equal(fixed.planStale,false);assert.equal(fixed.approvedPlanFingerprint,undefined);assert.notEqual(planFingerprint(fixed),before);assert.equal(fixed.acceptanceContract?.goal,fixed.goal);assert.deepEqual(fixed.acceptanceContract?.criteria,legacy.acceptanceContract?.criteria,'safe correction preserves current acceptance meaning and blind scripts');assert.ok(!planApprovalBlockers(fixed).some(b=>b.id===blocker.id));
 const projection=recoveryCoverageFor(fixed,{catalogs:{anthropic:[{id:'claude-sonnet-5-5'}],gpt:[{id:'gpt-6.1-sol'}],gemini:[{id:'gemini-3.5-flash'}]},connections});assert.deepEqual(projection.map(c=>c.taskId).sort(),fixed.tasks.filter(t=>!t.repairOfTaskId).map(t=>t.id).sort());for(const c of J(j.id).acceptanceContract!.criteria.filter(c=>!!c.machineUnavailable || c.mechanism==='owner'))assert.equal(acknowledgeAcceptanceJudgment(j.id,c.id,true),true);assert.equal(approvePlanRevision(j.id),true,'all genuine authorities including visual acknowledgment satisfied, no Advanced needed');await act(async()=>root.unmount());host.remove();
 // A package correction that changes acceptance meaning hands off; it cannot silently keep stale criteria.
 const installed=fixed.tasks.find(t=>t.title==='Build bundle with npm')!;
 const meaningful={...fixed,consent:undefined,approvedPlanFingerprint:undefined,tasks:fixed.tasks.map(t=>t.id===installed.id?{...t,executionRequirements:{...t.executionRequirements,network:'none' as const}}:t),acceptanceContract:{...fixed.acceptanceContract!,criteria:fixed.acceptanceContract!.criteria.map((c,i)=>i===0?{...c,statement:'Install dependencies offline without network.'}:c)}};
 meaningful.planSemanticBasis=planSemanticBasis(meaningful);setJobs([meaningful]);const packageBlocker=planApprovalBlockers(meaningful).find(b=>b.taskId===installed.id&&b.resolver==='execution')!;assert.ok(packageBlocker);
 let handoff:string[]=[];const handoffHost=document.createElement('div');document.body.append(handoffHost);const handoffRoot=createRoot(handoffHost);const intact=JSON.stringify(J(j.id));
 await act(async()=>handoffRoot.render(<ApprovalResolverSheet job={meaningful} blocker={packageBlocker} onClose={()=>{}} onReconcile={reasons=>{handoff=reasons;}}/>));await act(async()=>(document.querySelector('[data-fix-plan]') as HTMLButtonElement).click());
 assert.ok(handoff.some(r=>/acceptance requirement/.test(r)));assert.equal(JSON.stringify(J(j.id)),intact,'normal acceptance handoff leaves previous bundle intact');await act(async()=>handoffRoot.unmount());handoffHost.remove();
});
finishEvidenceSuite('v6.7.9.2 owner revision reconciliation gate · planner normalization → atomic revision → approval → dispatch · scripted model replies, $0');
