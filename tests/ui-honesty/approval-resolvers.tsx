import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {HubWorkspace} from '../../src/components/HubWorkspace';
import {BannerSlot} from '../../src/components/TipsSlot';
import {ensureJobsLoaded,newJob,setJobs,getJobs,planApprovalBlockers,approvePlanRevision,stopJobByOwner, type HubTask} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {hubExecutionContract,resolveExecutionEnvironment} from '../../src/utils/executionEnvironment';
import {exportHubDiagnostics} from '../../src/utils/hubDiagnostics';
import {role,heldEngine,connections,until} from '../support/fixtures';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
(Object.getPrototypeOf(document.createElement('div')) as any).scrollIntoView=()=>{};
/* v6.8.8.12 (0.3): the page is waited for, not the clock. Two mounts slept a fixed 30 ms and then read the rail, which is filled
   by effects; on a busy machine it was not there yet (one failure beside three other tests, v6.8.8.11 CLOSEOUT). `shown` looks
   again inside `act` until the thing is there, gives up after WAIT_MS and says what never came and what the page held. */
const WAIT_MS=5000;
async function shown<T>(what:string,probe:()=>T):Promise<NonNullable<Exclude<T,false>>>{
 const end=Date.now()+WAIT_MS;
 for(;;){const got=probe();if(got)return got as NonNullable<Exclude<T,false>>;
  if(Date.now()>end)throw new Error(`${what} did not appear within ${WAIT_MS} ms. On the page: ${(document.body.textContent??'').replace(/\s+/g,' ').slice(0,600)}`);
  await act(async()=>{await new Promise(res=>setTimeout(res,5));});}
}
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);
const base=()=>{const j=newJob('Standalone','', 'Build a working artifact',{output:'job',reviewPolicy:'off',reviewGate:false} as never);j.roles=[role('worker','anthropic','claude-sonnet-5-5')];j.tasks=[{id:'build',title:'Build',detail:'Build',roleId:'worker',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0}];j.status='planned';return j;};
proves({claim:['hub.approval.typed_blockers','hub.approval.standalone_no_fake_claim_gate','hub.execution.task_scoped_egress','hub.execution.offline_verification_isolated','hub.diagnostics.approval_truth','hub.recovery.single_policy_authority'],id:'hub679.typed_task_authority',evidence:'production-behavior',sourceRef:'hub.planApprovalBlockers → hubExecutionContract → resolveExecutionEnvironment → exportHubDiagnostics'},()=>{
 const j=base();j.settings.execution={environmentId:'auto',allowUnknownCost:true};j.settings.allowUnknownSpend=true;
 j.tasks[0].executionRequirements={node:true,packageInstall:true,filesystemRead:true,shell:true};
 const c=hubExecutionContract(j,j.roles[0],j.tasks[0]);assert.deepEqual(c.config!.allowance!.allowedDomains,['registry.npmjs.org']);assert.equal(c.config!.allowance!.network,'allowlist');
 assert.equal(resolveExecutionEnvironment('anthropic',j.roles[0].model,'hub',c.requirements,c.config!.environmentId,c.config!.allowance!.network).environment?.id,'anthropic-managed');
 const verify={...j.tasks[0],id:'verify',executionRequirements:{shell:true,filesystemRead:true,network:'none' as const}};
 const offline=hubExecutionContract(j,j.roles[0],verify);assert.equal(offline.config!.allowance!.network,'none');assert.deepEqual(offline.config!.allowance!.allowedDomains,[]);
 assert.equal(resolveExecutionEnvironment('gemini','gemini-3.8-flash','hub',offline.requirements,'auto',offline.config!.allowance!.network).environment,undefined);
 j.roles[0].executionEnvironmentId='anthropic-code';j.tasks[0].checks=[{kind:'project-file',path:'index.html'}];j.settings.failover='ask';j.settings.buildCrew={...j.settings.buildCrew!,enabled:true,recoveryPolicy:'cost-aware'};
 const blockers=planApprovalBlockers(j);assert.ok(blockers.some(b=>b.kind==='execution-capability'&&b.taskId==='build'&&b.requiredCapabilities?.includes('node')));assert.ok(blockers.some(b=>b.kind==='verification-authority'));
 assert.ok(blockers.every(b=>b.kind!=='claim-coverage'));setJobs([j]);assert.equal(approvePlanRevision(j.id),false);
 const d=JSON.parse(exportHubDiagnostics(j.id));assert.deepEqual(d.job.approvalBlockers,blockers);/* v6.7.9.2 §3.11 (deliberate behaviour change, owner plan RCA-D): approval blockers stay in the exported readiness authority (job.approvalBlockers) but are never re-reported as State-check invariant findings. */assert.deepEqual(d.findings.filter((f:any)=>f.area==='approval'),[]);assert.equal(d.job.settings.failover,'cost-aware');assert.equal(d.job.recoveryPolicy,'cost-aware');assert.equal(d.tasks[0].executionAuthority.artifactRuntimeNetwork,'none');
});
await provesAsync({claim:['hub.approval.resolver_reachability','hub.action_reachability.semantic'],id:'hub679.resolvers_and_approve_dispatch',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace actual resolver buttons → canonical edits; actual Approve & run → held production scheduler'},async()=>{
 const j=base();j.settings.execution={environmentId:'auto',allowUnknownCost:true};j.settings.allowUnknownSpend=true;j.roles[0].executionEnvironmentId='anthropic-code';j.tasks[0].executionRequirements={node:true,packageInstall:true};setJobs([j]);const eng=heldEngine();const host=document.createElement('div');const rail=document.createElement('aside');document.body.append(host,rail);const root=createRoot(host);
 /* v6.8.7.5 Gate 3b — the approval blockers and their resolvers moved to the right rail's Job panel (Next step). */
 await act(async()=>root.render(<><BannerSlot/><HubWorkspace engine={eng.deps} catalogs={{} as never} connections={connections} settingsRailEl={rail} active/></>));
 const query=(a:string)=>host.querySelector(`[${a}]`) as HTMLButtonElement;
 const approve=await shown('the plan\'s Approve button',()=>query('data-approve-plan'));assert.equal(approve.disabled,true);assert.equal(query('data-show-unmapped-claims'),null);
 const resolver=await shown('the rail\'s resolver for the blocker',()=>rail.querySelector('[data-approval-resolver]') as HTMLButtonElement|null);assert.equal(resolver.tagName,'BUTTON');assert.equal(resolver.type,'button');
 await act(async()=>resolver.click());const dialog=await shown('the "Review execution requirements" dialog',()=>document.querySelector('[role="dialog"][aria-label="Review execution requirements"]'));
 const select=await shown('its "Worker environment" choice',()=>dialog.querySelector('[aria-label="Worker environment"]'));const props=Object.keys(select).find(k=>k.startsWith('__reactProps'))!;
 await act(async()=>(select as any)[props].onChange({target:{value:'anthropic-managed'}}));assert.equal(planApprovalBlockers(getJobs()[0]).length,0);
 await act(async()=>(dialog.querySelector('[aria-label="Close"]') as HTMLButtonElement).click());await shown('an enabled Approve button once nothing blocks the plan',()=>query('data-approve-plan')?.disabled===false);
 await act(async()=>query('data-approve-plan').click());await eng.open(1);assert.equal(eng.calls.length,1);assert.ok(getJobs()[0].consentAt);assert.equal(getJobs()[0].authorityEnvelope?.execution?.allowUnknownCost,true);
 await act(async()=>{stopJobByOwner(j.id);});await act(async()=>root.unmount());host.remove();
});
await provesAsync({claim:['hub.acceptance.owner_visible_before_approval','hub.acceptance.goal_derived_contract','hub.acceptance.uncheckable_owner_authority'],id:'contained.unexercisable_native_owner_ack',evidence:['production-mount','production-callsite','production-behavior'],sourceRef:'HubWorkspace actual Success criteria checkbox → acknowledgeAcceptanceJudgment → canonical approval blockers; source preflight separately proven on native planning'},async()=>{
 const j=base();j.tasks[0].checks=[{kind:'acceptance'}];j.acceptanceContract={schema:1,goal:j.goal,generatedBy:{provider:'anthropic',model:'claude-sonnet-5-5',at:1,artifactSeen:false},criteria:[{id:'AC-source',statement:'The changed source satisfies the brief.',evidenceKind:'content',verification:'Grade actual source and diff.',required:true,mechanism:'reviewer',machineUnavailable:'Contained source exceeds the bounded acceptance envelope; owner judgment is required.'}]};setJobs([j]);
 const host=document.createElement('div');const rail=document.createElement('aside');document.body.append(host,rail);const root=createRoot(host),eng=heldEngine();
 try{
  await act(async()=>root.render(<HubWorkspace engine={eng.deps} catalogs={{} as never} connections={connections} settingsRailEl={rail} active/>));
  /* v6.8.7.5 Gate 3b — the success criteria left the readiness row: the rail's Checks row opens them (no artifact yet). */
  const checks=await shown('the rail\'s Checks row',()=>rail.querySelector('[data-jp-checks]') as HTMLButtonElement|null);await act(async()=>checks.click());
  const criterion=await shown('the success criterion AC-source',()=>document.querySelector('[data-acceptance-criterion="AC-source"]'));assert.match(criterion.textContent!,/bounded acceptance envelope/);assert.match(criterion.textContent!,/NOT EXERCISED by automation/);
  const approve=await shown('the plan\'s Approve button',()=>host.querySelector('[data-approve-plan]') as HTMLButtonElement|null);assert.equal(approve.disabled,true);const input=criterion.querySelector('input[type="checkbox"]')!;const props=Object.keys(input).find(k=>k.startsWith('__reactProps'))!;
  await act(async()=>(input as any)[props].onChange({target:{checked:true}}));assert.equal(getJobs()[0].acceptanceContract!.criteria[0].ownerAcknowledged,true);assert.equal(planApprovalBlockers(getJobs()[0]).length,0);assert.equal((host.querySelector('[data-approve-plan]') as HTMLButtonElement).disabled,false);assert.equal(eng.calls.length,0,'acknowledgement grants no provider dispatch');
  const d=JSON.parse(exportHubDiagnostics(j.id));assert.equal(d.job.acceptance.criteria[0].requiresOwnerJudgment,true);assert.equal(d.job.acceptance.criteria[0].ownerAcknowledged,true);
 }finally{await act(async()=>root.unmount());host.remove();rail.remove();}
});
finishEvidenceSuite('Hub typed approval and task-scoped execution authority');
