import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { role, connections, until, heldEngine } from '../support/fixtures';
import { ensureJobsLoaded, setJobs, getJobs, newJob, runJob, approvePlanRevision, isJobBusy, armFullSend, fullSendState, stopJobByOwner, reopenStoppedJob, deriveJobPhase, taskDeliveryState, taskRecoveryPresentation, recoverableOutput, writeOutputCheckpoint, type HubTask } from '../../src/utils/hub';
import { spendingAuthority } from '../../src/utils/fullSendAuthority';
import { hubExecutionContract } from '../../src/utils/executionEnvironment';
import { makeRunRoundtableSpeaker } from '../../src/utils/senders';
import { putJobFile } from '../../src/utils/jobFiles';
import { Board, HubPlanActionRow } from '../../src/components/HubWorkspace';
import { loadLedger, ensureTaskLedger, acquireLease, completeLease, reclaimStaleLeases, resumableTasks, LEASE_STALE_MS } from '../../src/utils/buildLedger';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
console.warn=()=>{};await ensureJobsLoaded();setJobs([]);
const J=(id:string)=>getJobs().find(j=>j.id===id)!;
function job(name:string,ceiling:number,roleCeiling=5){const j=newJob(name,'','Write a short note.',{output:'job',jobCeilingUsd:ceiling,maxParallel:1,reviewPolicy:'off',compactAtEnd:false,maxRepairs:0});j.roles=[role('pen','gpt','gpt-6.1-sol',{ceilingUsd:roleCeiling})];j.tasks=[{id:'T',title:'Write note',detail:'Write a note in the response',roleId:'pen',status:'todo',dependsOn:[],createdBy:'you',order:0,spendUsd:0} as HubTask];setJobs(p=>[...p,j]);return j.id;}
let wires=0;
globalThis.fetch=async(input)=>{assert.match(String(input),/\/responses$/);wires++;return new Response(`data: ${JSON.stringify({type:'response.output_text.delta',delta:'A useful note.'})}\n\ndata: ${JSON.stringify({type:'response.completed',response:{id:`wire-${wires}`,status:'completed',usage:{input_tokens:100,output_tokens:20}}})}\n\n`,{headers:{'content-type':'text/event-stream'}});};
const native={runTurn:makeRunRoundtableSpeaker({openaiKey:'fixture',mcpServers:[],pendingToolCalls:{current:[]},xaiPriceFor:()=>null} as never),getConnections:()=>connections,onSpend:()=>{}};
await provesAsync({claim:'v6821.hub.full_send_truthful_receipts',id:'v6821.l1.job_alert_and_role_hard_stop',evidence:['production-callsite','wire-request','production-behavior'],sourceRef:'approved uncapped Full Send → Hub scheduler → native OpenAI sender and broker role wallet → known spend alert'},async()=>{
  const id=job('soft target',.00001);assert.ok(armFullSend(id,{uncapped:true,uncappedConfirmed:true}).ok);assert.ok(approvePlanRevision(id));
  await runJob(native as never,id);await until(()=>!isJobBusy(id),'alert run');assert.equal(wires,1);assert.ok(J(id).totalUsd>.00001);assert.ok(J(id).log.some(l=>l.text.includes('alert only')&&l.text.includes('role wallets')),'crossed known target recorded once');
  const blocked=job('role still hard',.00001,.00001);assert.ok(armFullSend(blocked,{uncapped:true,uncappedConfirmed:true}).ok);assert.ok(approvePlanRevision(blocked));
  const before=wires;await runJob(native as never,blocked);await until(()=>!isJobBusy(blocked),'role blocked');assert.equal(wires,before,'uncapped job authority does not bypass a role wallet');assert.ok(J(blocked).tasks[0].spendPolicy||J(blocked).tasks[0].status==='blocked');
  assert.equal(spendingAuthority(J(blocked)).enforcedJobCeilingUsd,0);assert.equal(J(blocked).roles[0].ceilingUsd,.00001,'approved seat limit retained');
});
await provesAsync({claim:'v6821.hub.full_send_truthful_receipts',id:'v6821.l1.stop_revokes_and_preserves_history',evidence:['production-callsite','production-behavior'],sourceRef:'runJob → in-flight Stop → abort and spend disarm → reopen requires fresh approval and explicit rearm'},async()=>{
  const id=job('stop',2);assert.ok(armFullSend(id,{uncapped:true,uncappedConfirmed:true}).ok);assert.ok(approvePlanRevision(id));const fingerprint=J(id).settings.fullSend!.boundPlanFingerprint;
  const held=heldEngine();void runJob(held.deps,id);await held.open(1);assert.equal(stopJobByOwner(id).ok,true);await until(()=>!isJobBusy(id),'stopped');
  assert.equal(fullSendState(J(id)),'disarmed');assert.equal(spendingAuthority(J(id)).generalUnknownApproved,false);assert.equal(spendingAuthority(J(id)).executionUnknownApproved,false);assert.equal(spendingAuthority(J(id)).enforcedJobCeilingUsd,2);
  assert.equal(J(id).settings.fullSend!.boundPlanFingerprint,fingerprint);assert.equal(J(id).tasks.length,1);assert.equal(deriveJobPhase(J(id)),'stopped');
  assert.ok(reopenStoppedJob(id).ok);assert.equal(J(id).consentAt,undefined);assert.ok(approvePlanRevision(id));assert.equal(fullSendState(J(id)),'disarmed','reapproval alone never resurrects Full Send');
});
await provesAsync({claim:'v6821.hub.full_send_single_authority_ui',id:'v6821.l1.scope_egress_and_write_do_not_expand',evidence:['production-callsite','production-behavior'],sourceRef:'approved Full Send → canonical execution envelope / read-only role and native tool authority'},async()=>{
  const id=job('scope',2);J(id).roles[0].canWrite=false;J(id).settings.execution={environmentId:'auto',allowance:{network:'none'}};
  assert.ok(armFullSend(id,{uncapped:true,uncappedConfirmed:true}).ok);assert.ok(approvePlanRevision(id));const c=hubExecutionContract(J(id),J(id).roles[0],J(id).tasks[0]);
  assert.equal(c.authority.network,'none');assert.deepEqual(c.authority.allowedDomains,[]);assert.equal(J(id).roles[0].canWrite,false);assert.deepEqual(J(id).roles[0].tools,{});
  setJobs(p=>p.map(j=>j.id===id?{...j,settings:{...j.settings,execution:{environmentId:'auto',allowance:{network:'allowlist',allowedDomains:['example.com']}}}}:j));
  const before=wires;await runJob(native as never,id);await until(()=>!isJobBusy(id),'scope refusal');assert.equal(wires,before,'changed network authority requires approval; Full Send cannot bless it');
});
await provesAsync({claim:['v6821.hub.job_task_status_consistency','v6821.hub.no_paid_retries_for_persisted_output'],id:'v6821.lifecycle.status_checkpoint_causal_matrix',evidence:['production-callsite','production-behavior'],sourceRef:'canonical deriveJobPhase/taskDeliveryState → durable output checkpoint → recoverableOutput input and byte checks → completed lease aging'},async()=>{
  const id=job('matrix',2);const task=J(id).tasks[0];
  for(const [status,phase] of [['todo','team'],['doing','team'],['review','needs-review'],['blocked','blocked'],['done','complete']] as const){setJobs(p=>p.map(j=>j.id===id?{...j,status:'planned',consentAt:1,tasks:[{...task,status}]}:j));assert.equal(deriveJobPhase(J(id)),phase,`${status} phase`);}
  setJobs(p=>p.map(j=>j.id===id?{...j,status:'stopped',ownerStoppedAt:1,tasks:[{...task,status:'blocked'}]}:j));assert.equal(deriveJobPhase(J(id)),'stopped','owner Stop outranks preserved blocker');
  setJobs(p=>p.map(j=>j.id===id?{...j,status:'stopped',ownerStoppedAt:undefined,tasks:[{...task,status:'review'}]}:j));assert.equal(deriveJobPhase(J(id)),'needs-review','legacy stopped status alone is not owner cancellation');
  setJobs(p=>p.map(j=>j.id===id?{...j,status:'planned',ownerStoppedAt:undefined,tasks:[{...task,status:'review',result:'Output produced',producedFiles:['note.txt'],verification:'skipped'}]}:j));
  await putJobFile(id,{name:'note.txt',text:'immutable',role:'generated'});await writeOutputCheckpoint(id,'T',null);assert.ok(await recoverableOutput(id,'T'));assert.equal(taskDeliveryState(J(id).tasks[0]),'verification-needs-attention');
  assert.equal(taskRecoveryPresentation(J(id).tasks[0])!.state,'verification');await putJobFile(id,{name:'note.txt',text:'changed',role:'generated'});assert.equal(await recoverableOutput(id,'T'),null,'changed bytes cannot replay the saved worker output');
  await loadLedger(id);ensureTaskLedger(id,J(id).tasks[0]);const lease=acquireLease(id,'T',{roleId:'pen',provider:'gpt',model:'gpt-6.1-sol'} as never);assert.ok(lease,'actual task lease acquired');completeLease(id,'T','Delivered');reclaimStaleLeases(id,Date.now()+LEASE_STALE_MS+60000);assert.deepEqual(resumableTasks(id),[]);
});
await provesAsync({claim:['v6821.hub.inspector_close_location','v6821.hub.review_action_and_recovery_copy'],id:'v6821.lifecycle.mounted_inspector_and_recovery_truth',evidence:['production-mount','production-behavior'],sourceRef:'mounted Board → task card → upper-left named close / Escape; HubPlanActionRow produced-review summary'},async()=>{
  const id=job('inspector',2);setJobs(p=>p.map(j=>j.id===id?{...j,tasks:j.tasks.map(t=>({...t,status:'review',producedFiles:['note.txt'],outputCheckpoint:{at:1,files:[]},verification:'skipped'}))}:j));
  let r!:TestRenderer.ReactTestRenderer;await act(async()=>{r=TestRenderer.create(<Board job={J(id)} engine={native as never} project={null} running={false}/>);});
  const card=r.root.findAll(n=>n.type==='button'&&n.props.className?.includes('hub-task'))[0]??r.root.findAll(n=>n.props.className?.includes('hub-task ')&&n.props.onClick)[0];assert.ok(card);
  const snapshot=JSON.stringify(J(id).tasks);await act(async()=>card.props.onClick());const close=r.root.findByProps({'aria-label':'Close task inspector'});assert.equal(close.props.className,'hub-inspector-close');assert.equal(close.parent!.children[0],close,'close owns first position in inspector header');
  await act(async()=>close.props.onClick());assert.equal(r.root.findAllByProps({'aria-label':'Close task inspector'}).length,0);assert.equal(JSON.stringify(J(id).tasks),snapshot,'closing never deletes/stops task');
  await act(async()=>card.props.onClick());await act(async()=>window.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'})));assert.equal(r.root.findAllByProps({'aria-label':'Close task inspector'}).length,0);
  await act(async()=>r.update(<HubPlanActionRow job={J(id)} summary={<span>Review results</span>} catalogs={{gpt:[{id:'gpt-6.1-sol'}]}} connections={connections as never}/>));
  assert.ok(JSON.stringify(r.toJSON()).includes('Review · produced output'),'worker recovery is not the default for saved output');await act(async()=>r.unmount());
});
finishEvidenceSuite('v6.8.2.1 corrective · role authority, Stop, causal checkpoints, state and inspector · $0');
