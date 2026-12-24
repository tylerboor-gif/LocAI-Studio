import '../support/setup';
import { strict as assert } from 'node:assert';
import React, { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { Composer, HubWorkspace, currentComposerActions } from '../../src/components/HubWorkspace';
import { ensureJobsLoaded, setJobs, getJobs, newJob } from '../../src/utils/hub';
import { connections, role } from '../support/fixtures';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { ensureProjectsLoaded, setProjects } from '../../src/utils/projectStore';
console.warn=()=>{};await ensureJobsLoaded();setJobs([]);
const roles=[{...role('rp-lead','gpt','gpt-6.1-sol',{kind:'lead',name:'Lead',canWrite:false,ceilingUsd:1}),builtIn:false},{...role('rp-worker','gemini','gemini-3.5-flash',{name:'Implementer',ceilingUsd:1}),builtIn:false}];
const liveConnections=[...(connections as unknown as Array<{id:string;credentialPresent:boolean;configComplete:boolean}>),{id:'openai',credentialPresent:true,configComplete:true}] as never;
const catalogs={gpt:[{id:'gpt-6.1-sol'}],gemini:[{id:'gemini-3.5-flash'}]} as never;
const text=(n:TestRenderer.ReactTestInstance|string):string=>typeof n==='string'?n:n.children.map(text).join('');
/* v6.8.8.12 s1: a seat is a card (data-seat); its choices are segmented controls; Full Send is a switch. */
const seat=(r:TestRenderer.ReactTestRenderer,name:string)=>r.root.findAll(n=>n.type==='div'&&n.props['data-seat']===name);
const chosen=(r:TestRenderer.ReactTestRenderer,group:string)=>r.root.findAll(n=>n.type==='div'&&n.props.role==='radiogroup'&&n.props['aria-label']===group)[0]!.findAll(n=>n.type==='button'&&n.props['aria-checked']===true).map(n=>n.props['data-segment']);
let sent=0;globalThis.fetch=async(input)=>{if(String(input).startsWith('/launcher/'))return new Response(JSON.stringify({ok:true,roots:[]}),{headers:{'content-type':'application/json'}});sent++;throw new Error('Draft cannot reach providers');};
await provesAsync({claim:'v6821.hub.guided_defaults_owner_flow',id:'v6821.draft.connected_defaults_create_and_edit',evidence:['production-mount','production-behavior'],sourceRef:'mounted production Composer → real model catalog/presets/fitness → recommendations and create action; no provider calls'},async()=>{
  let r!:TestRenderer.ReactTestRenderer;const created:any[]=[];
  await act(async()=>{r=TestRenderer.create(<Composer projects={[]} presets={[]} rolePresets={roles as never} catalogs={catalogs} connections={liveConnections} jobs={[]} seed={{standalone:true} as never} onCreate={x=>created.push(x)}/>);});
  assert.match(text(r.root),/Why this crew/);assert.match(text(r.root),/gpt-6.1-sol/);assert.match(text(r.root),/gemini-3.5-flash/);assert.match(text(r.root),/Standalone · job files only/);assert.equal(r.root.findAll(n=>n.type==='button'&&n.props['data-full-send']!==undefined)[0]!.props['data-full-send'],'off');
  assert.ok(r.root.findByProps({'data-normal-run-setup':true}));assert.equal(r.root.findByProps({'data-normal-run-setup':true}).type,'div','ordinary controls are visible');
  const goal=r.root.findAll(n=>n.type==='textarea')[0];await act(async()=>goal.props.onChange({target:{value:'Write a report'}}));
  assert.equal(currentComposerActions()!.canCreate,true);await act(async()=>currentComposerActions()!.create());
  assert.equal(created.length,1);assert.deepEqual(created[0].crew,['Lead','Implementer']);assert.equal(created[0].settings.maxParallel,1);assert.equal(created[0].settings.reviewPolicy,'final-output');assert.equal(created[0].settings.jobCeilingUsd,2);assert.equal(created[0].settings.fullSend,undefined);assert.equal(created[0].settings.execution,undefined);
  // Changing crew recomputes the recommendation. No explicit model is replaced behind the owner's back.
  const remove=r.root.findByProps({'aria-label':'Remove Implementer'});await act(async()=>remove.props.onClick());assert.equal(seat(r,'Implementer').length,0);assert.match(text(seat(r,'Lead')[0]!),/GPT · gpt-6.1-sol/);assert.equal(sent,0);
  await act(async()=>r.unmount());
});
await provesAsync({claim:'v6821.hub.guided_defaults_owner_flow',id:'v6821.draft.preserve_existing_scope_and_no_credentials',evidence:['production-mount','production-behavior'],sourceRef:'production Composer existing durable source/crew/settings + disconnected empty catalog shows specific next step'},async()=>{
  const j=newJob('Preserved','','Existing goal',{output:'job',maxParallel:3,jobCeilingUsd:7,reviewPolicy:'every-task',containedSource:{kind:'root',label:'LocAI (This Repo)',files:100,bytes:500,fingerprint:'exact-source',rootId:'self'}} as never);j.codeJob={mode:'fix',source:{kind:'root',rootId:'self'},staged:{at:1,baseFingerprint:'exact-source',files:100,label:'LocAI (This Repo)'}} as never;j.roles=[role('lead','gpt','gpt-6.1-sol',{kind:'lead',name:'Custom owner lead',canWrite:false})];setJobs([j]);
  let r!:TestRenderer.ReactTestRenderer;
  await act(async()=>{r=TestRenderer.create(<Composer projects={[]} presets={[]} rolePresets={roles as never} catalogs={catalogs} connections={liveConnections} jobs={[j]} seed={undefined} draft={j} onCreate={()=>{}}/>);});
  assert.match(text(seat(r,'Custom owner lead')[0]!),/GPT · gpt-6.1-sol/);assert.match(text(r.root),/100 files · 500 B · fingerprint verified/);assert.match(text(r.root),/contained copy will be created\. The original stays untouched/);assert.deepEqual(chosen(r,'Workers at once'),['3']);assert.deepEqual(chosen(r,'You review'),['every-task']);assert.equal(r.root.findAllByType('details').some(n=>n.children.some(c=>typeof c!=='string'&&text(c)==='Advanced run settings')),false);
  assert.equal(getJobs()[0].settings.containedSource!.fingerprint,'exact-source');assert.equal(getJobs()[0].roles[0].model,'gpt-6.1-sol');assert.equal(sent,0);await act(async()=>r.unmount());
  await act(async()=>{r=TestRenderer.create(<Composer projects={[]} presets={[]} rolePresets={roles as never} catalogs={catalogs} connections={[]} jobs={[]} seed={undefined} onCreate={()=>{}}/>);});
  assert.match(text(r.root),/connect GPT in Accounts → Connections/);assert.match(text(r.root),/connect Gemini in Accounts → Connections/);assert.equal(sent,0);await act(async()=>r.unmount());
});
await provesAsync({claim:'v6821.hub.guided_defaults_owner_flow',id:'v6821.draft.hub_new_job_entrypoint',evidence:['production-mount','production-behavior'],sourceRef:'actual HubWorkspace → New job → Composer receives live Connections; durable safe defaults'},async()=>{
  await ensureProjectsLoaded();setProjects([]);setJobs([]);
  let r!:TestRenderer.ReactTestRenderer;
  await act(async()=>{r=TestRenderer.create(<HubWorkspace engine={{getConnections:()=>liveConnections,onSpend:()=>{},runTurn:async()=>{}} as never} catalogs={catalogs} connections={liveConnections}/>,{createNodeMock:()=>({focus(){},scrollIntoView(){},getBoundingClientRect:()=>({top:0,left:0,width:0,height:0})})});});
  /* v6.8.7.5 Gate 6a — with no jobs the box is the first screen; the guided draft is one press away, "Set it up by hand". */
  assert.equal(r.root.findAll(n=>n.props?.['data-brief-box']!==undefined).length>0,true);
  await act(async()=>r.root.findAll(n=>n.type==='button'&&n.props['data-brief-by-hand']!==undefined)[0].props.onClick());
  assert.deepEqual(r.root.findByType(Composer).props.connections,liveConnections);
  const button=r.root.findAll(n=>n.type==='button'&&text(n).includes('New job'))[0];assert.ok(button);
  await act(async()=>button.props.onClick());
  /* v6.8.7.5 Gate 4 — ＋ New job opens the one box; the guided draft is "Set it up by hand". */
  await act(async()=>r.root.findAll(n=>n.type==='button'&&n.props['data-brief-by-hand']!==undefined)[0].props.onClick());
  const draft=getJobs().find(j=>j.name==='Untitled job')!;assert.ok(draft);assert.equal(draft.workspaceKind,'standalone');assert.equal(draft.settings.maxParallel,1);assert.equal(draft.settings.jobCeilingUsd,2);assert.equal(draft.settings.reviewPolicy,'final-output');assert.equal(draft.settings.fullSend,undefined);assert.equal(draft.settings.execution,undefined);assert.equal(sent,0);
  await act(async()=>r.unmount());
});
finishEvidenceSuite('v6.8.2.1 corrective · guided Hub Draft, connected defaults and preserved explicit scope · $0');
