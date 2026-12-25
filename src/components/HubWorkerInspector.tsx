import {useEffect,useRef,useState} from 'react';
import {HubThreadView} from './HubThreadView';
import {askOwnerOffer,MAX_OWNER_QUESTIONS_PER_TASK} from '../utils/hubThread';
import type {HubEngineDeps} from '../utils/hub';
import {useEscape} from '../utils/hubUiHelpers';
import {jobSpendTruth,spendTruthLabel,unknownAuthorityLabel} from '../utils/hubSpendTruth';
import type { HubJob,HubRole,HubTask } from '../utils/hub';
import {updateWorkerAuthority,planApprovalBlockers,evaluateHubReplacements,executionRoleForTask} from '../utils/hub';
import {executionEnvironments,hubExecutionContract,resolveExecutionEnvironment,environmentChoiceLabel,environmentChoiceDetail} from '../utils/executionEnvironment';
import {registryKeyFor} from '../utils/providerNames';
import {roleSelectionBasis} from '../utils/roleProvenance';
import {hubModelContract} from '../utils/hubModelContract';
import {RoleModelControls} from './HubRoleControls';
import { ProviderStoreTool, storeToolLabel } from './ProviderStoreTool';
import {CapabilityChips} from './HubMissionControlUI';
import {hubToolTruth} from '../utils/hubToolPolicy';
import type {SpeakerTools} from '../utils/roundtable';
import {fmtUsd} from '../utils/hubCost';
export function WorkerInspector({job,role,selectedTask,onClose,engine,onPin,catalogs={},connections=[]}:{/** v6.8.7.5 Gate 2 — with an engine the popover opens on the member's conversation; its settings sit behind one button. */engine?:HubEngineDeps;onPin?:()=>void;catalogs?:Record<string,Array<{id:string}>>;connections?:Array<{id:string;connected?:boolean;credentialPresent?:boolean;configComplete?:boolean}>;job:HubJob;role:HubRole;selectedTask?:HubTask;onClose:()=>void}) {
  useEscape(onClose);
  const [face,setFace]=useState<'thread'|'settings'>(engine?'thread':'settings');
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{const opener=document.activeElement as HTMLElement|null;panel.current?.focus();return()=>{if(opener?.isConnected)opener.focus({preventScroll:true});};},[]);
  const provider=registryKeyFor(role.provider),contract=hubModelContract(provider,role.model);
  const envs=executionEnvironments(provider,role.model,'hub');
  const task=selectedTask&&executionRoleForTask(job,selectedTask)===role.id?selectedTask:job.tasks.find(t=>executionRoleForTask(job,t)===role.id&&t.status!=='done')??job.tasks.find(t=>t.roleId===role.id);
  const resolution=job.settings.execution&&task?resolveExecutionEnvironment(provider,role.model,'hub',hubExecutionContract(job,role,task).requirements,role.executionEnvironmentId??'auto',hubExecutionContract(job,role,task).config?.allowance?.network):undefined;
  const editable=!job.consentAt&&['draft','planned'].includes(job.status);
  const set=(patch:Partial<Pick<HubRole,'tools'|'canWrite'|'executionEnvironmentId'>>)=>updateWorkerAuthority(job.id,role.id,patch);
  const recommendations=[...new Set(job.tasks.filter(t=>t.roleId===role.id).flatMap(t=>t.recommendedTools??[]))];
  const rows=hubToolTruth(provider,role.model);
  const reserve=task?.executionReservation;
  const replacements=task?evaluateHubReplacements(job,task,{catalogs,connections}):[];
  return <aside ref={panel} tabIndex={-1} className={`hub-worker-inspector provider-${provider}`} role="dialog" aria-label={`Worker Inspector: ${role.name}`} data-worker-inspector={role.id}>
    <header><span className="hub-kicker">Worker Inspector</span><button className="hub-inspector-close" onClick={onClose} title="Close Worker Inspector (Esc)" aria-label="Close">×</button></header>
    <h2>{role.icon} {role.name}</h2><p className="hub-worker-model">{role.kind} · {provider} / {role.model}</p><p>{roleSelectionBasis(role).detail}</p>
    {engine&&<div className="hub-face-switch" data-worker-face={face}><button type="button" className="btn btn-ghost btn-sm" data-face-toggle aria-pressed={face==='settings'} onClick={()=>setFace(f=>f==='thread'?'settings':'thread')}>{face==='thread'?'Settings':'Conversation'}</button></div>}
    {engine&&face==='thread'&&<HubThreadView job={job} engine={engine} size="peek" scope={{roleId:role.id}} onPin={onPin}/>}
    {face==='settings'&&<>
    <section><h3>Standing brief</h3><p>{role.brief||'No standing brief.'}</p></section>
    <section><h3>Owner authority</h3><label><input type="checkbox" disabled={!editable} checked={role.canWrite} onChange={e=>set({canWrite:e.target.checked})}/> May write</label><p>Role ceiling {role.ceilingUsd?fmtUsd(role.ceilingUsd):'None'} · Job {job.settings.jobCeilingUsd?fmtUsd(job.settings.jobCeilingUsd):'None'} · Recorded {spendTruthLabel(jobSpendTruth(job,{roleId:role.id}))}</p>
      <p data-ask-owner-offer>{(()=>{const offer=askOwnerOffer({worker:true,hostedShell:!!job.settings.execution});return offer.offered?`Can ask you a question mid-task (up to ${MAX_OWNER_QUESTIONS_PER_TASK} per task); the task waits for your answer.`:offer.reason;})()}</p>
      <h3>Hosted tools</h3><p>Available: {contract.hostedTools.map(t=>t.id).join(', ')||'None'}</p>
      {rows.filter(r=>r.spec.requiresConfig).map(row=><ProviderStoreTool key={row.spec.id} provider={provider} field={row.spec.requiresConfig!} value={String(role.tools[row.spec.requiresConfig as keyof SpeakerTools]??'')} enabled={!!role.tools[row.spec.id as keyof SpeakerTools]} label={storeToolLabel(row.spec.id)} disabledReason={!editable?'Revise plan before editing':!row.hubEnabled?row.reason:undefined} onChange={(value,on)=>set({tools:{...role.tools,[row.spec.requiresConfig!]:value,[row.spec.id]:on}})}/>)}
      <CapabilityChips rows={rows.filter(r=>!r.spec.requiresConfig).map(r=>editable?r:{...r,hubEnabled:false,reason:'Revise plan before editing'})} enabled={id=>!!role.tools[id as keyof SpeakerTools]} onToggle={id=>{if(editable)set({tools:{...role.tools,[id]:!role.tools[id as keyof SpeakerTools]}});}}/>
      <p data-lead-recommendations><strong>Lead recommendations · advice only:</strong> {recommendations.join(', ')||'None recorded'}. Owner controls above grant authority.</p>
    </section>
    <section><h3>Execution environments</h3>{/* v6.8.8.5 session 4 (Gate D): cost note, gaps and the account check beside each choice */}{envs.map(e=><div key={e.id}><strong>{environmentChoiceLabel(e)}</strong><p>{Object.entries(e.capabilities).filter(([,v])=>v&&v!=='none').map(([k,v])=>v===true?k:`${k}: ${v}`).join(' · ')}</p>{environmentChoiceDetail(e)&&<p className="hub-fine" data-environment-detail={e.id}>{environmentChoiceDetail(e)}</p>}</div>)}{!envs.length&&<p>No eligible execution environment.</p>}
      {!!job.settings.execution&&<label>Owner environment<select aria-label="Worker execution environment" disabled={!editable} value={role.executionEnvironmentId??'auto'} onChange={e=>set({executionEnvironmentId:e.target.value})}><option value="auto">Automatic · task capabilities</option>{envs.map(e=><option key={e.id} value={e.id}>{environmentChoiceLabel(e)}</option>)}</select></label>}
      <p data-worker-resolved-environment>{task?`${task.title}: ${resolution?.environment?.label??(job.settings.execution?resolution?.missing.join(', '):'Execution off')}`:'Resolves per assigned task after planning'}</p>
    </section>
    {task&&replacements.length>0&&<details data-worker-replacement-preview><summary>Compatible replacements · {replacements.filter(r=>!r.blocked).length} eligible</summary>{replacements.map(r=><p key={`${r.provider}:${r.model}`}>{r.model} · {executionEnvironments(registryKeyFor(r.provider),r.model,'hub').find(e=>e.id===r.environmentId)?.label??r.environmentId??'Model context'} · {r.reservationUsd==null?`Unknown (known ${fmtUsd(r.knownReserveUsd??0)})`:fmtUsd(r.reservationUsd)}{r.blocked?` · ${r.blocked}`:' · inside current authority'}</p>)}</details>}
    <RoleModelControls jobId={job.id} role={role} readOnly={!editable}/>
    <section><h3>Spend / evidence</h3><p>{reserve?`Known ${fmtUsd(reserve.knownReserveUsd)} · Total ${reserve.reservedUsd==null?unknownAuthorityLabel(!!job.settings.allowUnknownSpend,!!job.settings.execution,!!job.settings.execution?.allowUnknownCost):fmtUsd(reserve.reservedUsd)} · Model max ${reserve.diagnostics?.sentMaxTokens??'best effort'}`:'Estimate/Unknown until actual task request is shaped'}</p><p>Task {task?spendTruthLabel(jobSpendTruth(job,{taskId:task.id})):'Not started'}{task?.startedAt?` · runtime ${Math.round(((task.finishedAt??Date.now())-task.startedAt)/1000)}s`:''}</p>{reserve&&<details><summary>Reservation diagnostics</summary><dl>{Object.entries(reserve.diagnostics??{}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl><p>{reserve.unknown.join('; ')}</p></details>}<p>Receipts and provider usage: this job’s Ledger tab.</p></section>
    {editable&&planApprovalBlockers(job).length>0&&<section role="status"><h3>Resolve before approval</h3>{planApprovalBlockers(job).map(p=><p key={p.id} data-approval-blocker-kind={p.kind}>{p.message}</p>)}<p>Correct owner authority or Revise plan. No planner call runs automatically.</p></section>}
  </>}
  </aside>;
}
