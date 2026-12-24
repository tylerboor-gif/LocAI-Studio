import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {HubWorkspace,Board,shouldResumeHubDraft} from '../../src/components/HubWorkspace';
import {ArtifactInspector} from '../../src/components/HubMissionControlUI';
import {ensureJobsLoaded,setJobs,newJob,getJobs,type HubEngineDeps} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {interactiveRef,defaultManifest,encodeManifestNote} from '../../src/utils/interactiveArtifact';
import {role,openBoardTab,openMore} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
let network=0,turns=0;globalThis.fetch=(async()=>{network++;throw new Error('no network');}) as typeof fetch;
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);
const text=(v:any):string=>typeof v==='string'?v:Array.isArray(v)?v.map(text).join(''):v&&typeof v==='object'?text(v.children):'';
await provesAsync({claim:'v6834.d.inspectors',id:'v6834.d.actual_workspace_task_artifact_verification_lineage_exclusive',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace → Board task opening / ArtifactInspector files-verification-lineage state'},async()=>{
 const j=newJob('Ownership fixture','','No dispatch',{output:'job',maxParallel:1,jobCeilingUsd:2,reviewPolicy:'off',reviewGate:false,compactAtEnd:false,maxRepairs:0} as never);j.status='planned';j.roles=[role('lead','anthropic','claude-sonnet-5-5',{kind:'lead',canWrite:false}),role('worker','kimi','kimi-k3')];
 j.tasks=[{id:'task',title:'Fixture task',detail:'No execution',roleId:'worker',status:'todo',dependsOn:[],createdBy:'lead',order:0,spendUsd:0}];
 j.artifacts=[{id:'a',kind:'preview',ref:interactiveRef('job:'+j.id,'a'),title:'Fixture artifact',createdAt:1,lineage:{jobId:j.id,taskId:'task',roleId:'worker'},note:encodeManifestNote('state:pending acceptance:candidate',defaultManifest('Fixture artifact',['index.html']))}];setJobs([j]);
 let root!:TestRenderer.ReactTestRenderer;await act(async()=>{root=TestRenderer.create(<HubWorkspace engine={{onSpend(){},getConnections:()=>[],runTurn:async()=>{turns++;}} as unknown as HubEngineDeps} catalogs={{} as never} connections={[]} active/>,{createNodeMock:()=>({focus(){},scrollIntoView(){},contains(){return false;},isConnected:true,getBoundingClientRect(){return {top:0,left:0,width:0,height:0};}})});});await act(async()=>{await new Promise(r=>setTimeout(r,50));});
 await openBoardTab(root);
 const taskCard=()=>root.root.findAll(n=>typeof n.type==='string'&&String(n.props.className).startsWith('hub-task s-'))[0];
 const taskPanels=()=>root.root.findAll(n=>n.type==='aside'&&n.props.className==='hub-task-inspector');
 /* v6.8.7.5 Gate 3 — the artifact's actions (Inspect files…) are in the job's More sheet. */const inspect=async()=>{await openMore(root);return root.root.findAllByType('button').find(b=>text(b.children)==='Inspect files')!;};
 const snapshot=JSON.stringify(getJobs()[0].artifacts);
 try{
  await act(async()=>taskCard().props.onClick());assert.equal(taskPanels().length,1);
  {const b=await inspect();await act(async()=>b.props.onClick());}assert.equal(taskPanels().length,0);assert.equal(root.root.findAllByType(ArtifactInspector).length,1);assert.equal(root.root.findByType(Board).props.artifactInspectorOpen,true);
  for(const tab of ['Verification','Lineage']){await act(async()=>root.root.findAll(n=>n.type==='button'&&n.props.role==='tab'&&text(n.children)===tab)[0].props.onClick());assert.equal(taskPanels().length,0);assert.equal(root.root.findAllByType(ArtifactInspector).length,1);}
  const node={};let prevented=false;await act(async()=>taskCard().props.onKeyDown({target:node,currentTarget:node,key:'Enter',preventDefault(){prevented=true;}}));assert.equal(prevented,true);assert.equal(root.root.findAllByType(ArtifactInspector).length,0);assert.equal(taskPanels().length,1);
  await act(async()=>taskPanels()[0].findByProps({'aria-label':'Close task inspector'}).props.onClick());assert.equal(taskPanels().length,0);
  {const b=await inspect();await act(async()=>b.props.onClick());}const close=root.root.findByProps({'aria-label':'Close inspector'});assert.equal(close.props.className,'hub-inspector-close');await act(async()=>close.props.onClick());assert.equal(root.root.findAllByType(ArtifactInspector).length,0);
  assert.equal(JSON.stringify(getJobs()[0].artifacts),snapshot);assert.equal(getJobs()[0].tasks[0].spendUsd,0);assert.equal(network,0);assert.equal(turns,0);
 }finally{await act(async()=>root.unmount());}
});
await provesAsync({claim:'v6834.d.inspector',id:'v6834.corrective.same_job_stage_one_reentry',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace existing persisted draft hydration → Composer'},async()=>{
 const draft=newJob('Saved unfinished job',null as never,'Preserved goal');setJobs([draft]);const originalId=draft.id;let root!:TestRenderer.ReactTestRenderer;
 const props={active:true,engine:{runTurn:async()=>{throw new Error('No planning authorized');}} as any,catalogs:{},connections:[]};
 await act(async()=>{root=TestRenderer.create(<HubWorkspace {...props}/>);});await act(async()=>{await new Promise(r=>setTimeout(r,80));});
 assert.ok(text(root.toJSON()).includes('What are we building?'));assert.equal(getJobs()[0].id,originalId);assert.equal(getJobs().length,1);
 await act(async()=>root.update(<HubWorkspace {...props} active={false}/>));await act(async()=>root.update(<HubWorkspace {...props}/>));assert.ok(text(root.toJSON()).includes('What are we building?'));assert.equal(getJobs()[0].goal,'Preserved goal');
 assert.equal(shouldResumeHubDraft({...draft,status:'planned'}),false);assert.equal(shouldResumeHubDraft({...draft,status:'done'}),false);await act(async()=>root.unmount());
});
finishEvidenceSuite('v6.8.3.4 bounded inspector ownership / unchanged artifact and spend authority · $0');
