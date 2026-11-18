import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {createRoot} from 'react-dom/client';
import {HubWorkspace} from '../../src/components/HubWorkspace';
import {WorkerInspector} from '../../src/components/HubWorkerInspector';
import {ensureJobsLoaded,setJobs,getJobs,newJob,type HubJob,type HubEngineDeps} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {defaultManifest,contentHashOf,encodeManifestNote,stampArtifactNote} from '../../src/utils/interactiveArtifact';
import {pinArtifactSnapshot} from '../../src/utils/artifactSnapshots';
import {role,openBoardTab,openMore,openMoreDom} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const text=(n:any):string=>typeof n==='string'?n:Array.isArray(n)?n.map(text).join(''):n?text(n.children):'';
const dir='tests/support/fixtures/tesseract-owner/';
const exported=JSON.parse(readFileSync(dir+'locai.job.json','utf8'));
const files=['index.html','style.css','app.js','artifact-manifest.json','verification-report.md','spending-receipts.json'].map(name=>({name,text:readFileSync(dir+name,'utf8')}));
let calls=0;globalThis.fetch=async()=>{calls++;throw Error('No network authorized');};
await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);
function fixture():HubJob {
  // Exported bytes/contract/evidence, reconstructed presentation state only. No owner DB or acceptance mutation.
  const j=newJob('Retained Tesseract presentation','','Read-only',{output:'job',reviewPolicy:'off'});j.status='done';j.roles=[role('worker','gpt','gpt-6.1-sol')];
  j.tasks=[{id:'root',title:'Build Tesseract',detail:'Retained output',roleId:'worker',status:'done',verification:'failed',dependsOn:[],createdBy:'you',order:0,spendUsd:0,artifactExpectation:'interactive-web',checkResults:[{kind:'interactive-web',passed:true,detail:'Native files'},{kind:'acceptance',passed:false,detail:'Historical failed evidence preserved'}]}];
  j.acceptanceContract=exported.acceptance.contract;j.acceptanceEvidence=exported.acceptance.evidence;
  const manifest={...defaultManifest('Tesseract Instrument Mini',files.map(f=>f.name),'index.html',3),contentHash:contentHashOf(files)};
  j.artifacts=[{id:'retained-tesseract-ui',kind:'hub-job',ref:'interactive-web:/retained-tesseract-ui',title:manifest.title,createdAt:1,lineage:{jobId:j.id,taskId:'root'},note:stampArtifactNote(encodeManifestNote('',manifest),'fail','accepted')}];
  j.ownerVerificationExceptions=[{at:1,artifactId:'retained-tesseract-ui',revision:3,contentHash:manifest.contentHash,manualBehaviors:'Presentation fixture only',rationale:'Preserve historical failures',nativeChecks:[]}];return j;
}
await provesAsync({claim:['v6841.hub_artifact','hub.mission_composition','v6842.artifact_actions'],id:'hub.retained_result_single_composition_real_handlers_preserve_history',evidence:['production-mount','production-behavior'],sourceRef:'HubWorkspace existing result-card handlers → embedded ArtifactViewer summary / real inspectors and follow-up sheets'},async()=>{
  const j=fixture();await pinArtifactSnapshot('retained-tesseract-ui',3,files);setJobs([j]);const before=JSON.stringify(getJobs());
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const proto=Object.getPrototypeOf(host);proto.scrollIntoView=()=>{};
  // This DOM fixture has no layout engine. Establish the viewer's measured-size contract;
  // actual geometry, wrapping and hit tests belong to the preserved Chromium check.
  proto.getBoundingClientRect=()=>({height:28,width:800,top:0,left:0,right:800,bottom:28});
  for(const [name,value] of Object.entries({clientHeight:640,offsetTop:0,offsetHeight:28}))Object.defineProperty(proto,name,{configurable:true,get:()=>value});
  const browserWindow=document.defaultView as Window;
  const browserEvent=(type:string,init?:EventInit)=>new browserWindow.Event(type,init);
  const button=(label:string,scope:ParentNode=document)=>[...scope.querySelectorAll('button')].find(b=>b.textContent?.trim()===label);
  const click=async(el:HTMLButtonElement|undefined)=>{assert.ok(el,'actual reachable control');assert.equal(el.disabled,false);await act(async()=>{el.dispatchEvent(browserEvent('click',{bubbles:true,cancelable:true}));});};
  await act(async()=>root.render(<HubWorkspace active engine={{onSpend(){},getConnections:()=>[],runTurn:async()=>{calls++;throw Error('No execution');}} as unknown as HubEngineDeps} catalogs={{} as never} connections={[]}/>));
  await act(async()=>{await new Promise(r=>setTimeout(r,40));});
  /* v6.8.7.5 Gate 2 — the Job tab is the default; this test is about the Board. */await act(async()=>(host.querySelector('button[role="tab"][title^="The work:"]') as HTMLButtonElement).click());
  try{
    assert.equal(host.querySelectorAll('.artifact-card').length,1);assert.match(host.querySelector('.artifact-card')!.textContent!,/Owner accepted · verification exceptions/);assert.equal(button('Accept'),undefined);
    const goal=host.querySelector('[data-goal-compact]') as HTMLDetailsElement;assert.ok(goal);
    const retainedGoal=j.goal;assert.equal(goal.querySelectorAll('textarea').length,0);
    await act(async()=>{goal.open=true;goal.dispatchEvent(browserEvent('toggle'));});
    assert.equal(goal.querySelector('.hub-goal-line'),null,'expanded summary does not repeat the stored goal');
    assert.equal(goal.querySelector('[data-goal-readonly]')?.textContent,retainedGoal);assert.equal(goal.querySelectorAll('textarea').length,0,'historical goal is a single read-only presentation');
    await act(async()=>{goal.open=false;goal.dispatchEvent(browserEvent('toggle'));});assert.equal(goal.querySelector('[data-goal-readonly]'),null);
    /* v6.8.7.5 Gate 3 — the artifact's actions live in the More sheet; the header keeps one primary. */const closeMore=async()=>click(document.querySelector('.hub-more-sheet [aria-label="Close"]') as HTMLButtonElement);
    await openMoreDom(host);const actions=document.querySelector('[data-more-sheet] .artifact-card-actions')!;assert.equal(host.querySelectorAll('.artifact-card .artifact-card-actions').length,0,'result metadata does not own toolbar actions');assert.equal([...document.querySelectorAll('button')].filter(b=>b.textContent?.trim()==='Chain a job').length,1);assert.equal(actions.getAttribute('aria-label'),'Artifact actions');assert.ok([...actions.querySelectorAll('button')].every(b=>b.classList.contains('mission-action')));await closeMore();
    await click(button('Open artifact'));assert.equal(host.querySelectorAll('.artifact-card').length,1,'selected card moves into preview, never duplicates');assert.ok(host.querySelector('.artifact-viewer-summary .artifact-card'));assert.equal(button('Open artifact'),undefined,'no open button within or alongside an already open stage');
    assert.equal(host.querySelector('[data-artifact-identity]')!.getAttribute('aria-label'),'Tesseract Instrument Mini · r3');
    const details=host.querySelector('.artifact-viewer-evidence')!;assert.equal(details.querySelector('summary')!.textContent,'Revision evidence · r3');assert.match(details.textContent!,/verification failed/);
    for(const [label,tab] of [['Inspect files','Files'],['Verification','Verification'],['Lineage','Lineage']]){
      await openMoreDom(host);await click(button(label));const inspector=host.querySelector('[aria-label="Artifact inspector"]')!;assert.ok(inspector);assert.equal([...inspector.querySelectorAll('[role="tab"]')].find(t=>t.textContent===tab)!.getAttribute('aria-selected'),'true');await click(inspector.querySelector('[aria-label="Close inspector"]') as HTMLButtonElement);if(document.querySelector('.hub-more-sheet'))await closeMore();
    }
    for(const label of ['Create revision','Chain a job']){
      await openMoreDom(host);await click(button(label));const sheet=document.querySelector('.hub-sheet')!;assert.ok(sheet);assert.equal(getJobs().length,1,'opening a follow-up sheet never creates or executes work');await click(sheet.querySelector('[aria-label="Close"]') as HTMLButtonElement);
    }
    const frame=host.querySelector('iframe');assert.ok(frame);await click(host.querySelector('[data-artifact-expand]') as HTMLButtonElement);assert.ok(host.querySelector('[data-artifact-expanded="true"]'));
    for(const tab of ['WBS','Timeline','Log','Artifact']){await click(button(tab,host.querySelector('[data-artifact-workspace-nav]')!));assert.equal(host.querySelector('iframe'),frame,'every stage tab retains exact iframe');assert.equal(button('Open artifact'),undefined);await openMoreDom(host);assert.equal([...document.querySelectorAll('button')].filter(b=>b.textContent?.trim()==='Chain a job').length,1);await closeMore();}
    await click(button('✕ Close artifact'));assert.ok(button('Open artifact'),'one open action returns after closing stage');
    assert.equal(JSON.stringify(getJobs()),before);assert.ok(exported.acceptance.evidence.every((e:any)=>e.status==='FAIL'));assert.equal(calls,0);
  }finally{await act(async()=>root.unmount());host.remove();}

});
await provesAsync({claim:'v6842.artifact_actions',id:'hub.context_actions_exact_revision_and_absent_bytes',evidence:'production-mount',sourceRef:'HubWorkspace contextual revision selection + shared pinned-files/preview permission'},async()=>{
  for(const variant of ['none','missing','multiple']){
    const j=fixture();
    if(variant==='none')j.artifacts=[];
    if(variant==='missing')j.artifacts=j.artifacts?.map(a=>({...a,id:'missing-pinned-revision'}));
    if(variant==='multiple'){
      j.artifacts=[...j.artifacts!,{...j.artifacts![0],id:'second-retained-revision',title:'Second exact revision'}];
      await pinArtifactSnapshot('second-retained-revision',3,files);
    }
    setJobs([j]);const before=JSON.stringify(getJobs());let r!:TestRenderer.ReactTestRenderer;
    await act(async()=>{r=TestRenderer.create(<HubWorkspace active engine={{onSpend(){},getConnections:()=>[],runTurn:async()=>{calls++;throw Error('No execution');}} as unknown as HubEngineDeps} catalogs={{} as never} connections={[]}/>);});
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});await openBoardTab(r);
    const find=(label:string)=>r.root.findAll(n=>n.type==='button'&&n.children.join('')===label);
    if(variant!=='multiple')assert.equal(find('Open artifact').length,0,'no open affordance without genuine viewable bytes');
    else{
      /* v6.8.7.5 Gate 3 — the target is chosen with chips in the More sheet (no native select). */await openMore(r);
      const chips=r.root.findAll(n=>n.type==='div'&&n.props['aria-label']==='Artifact action target')[0].findAll(n=>n.type==='button');assert.equal(chips.length,2,'one chip per retained revision');
      const target=chips.find(c=>c.props['aria-checked']===false)!;await act(async()=>target.props.onClick());
      assert.equal(r.root.findAll(n=>n.type==='div'&&n.props['data-contextual-artifact-actions']==='second-retained-revision').length,1);
      assert.equal(find('Open artifact').length,1);assert.equal(find('Chain a job').length,1);
    }
    assert.equal(JSON.stringify(getJobs()),before);await act(async()=>r.unmount());
  }
  assert.equal(calls,0);
});
await provesAsync({claim:'v6841.worker_dismissal',id:'hub.worker_close_escape_and_focus_restore_without_authority_changes',evidence:['production-mount','production-behavior'],sourceRef:'WorkerInspector uses existing red close affordance and shared topmost Escape stack'},async()=>{
  const j=fixture(),before=JSON.stringify(j);let closes=0,focused=0,restored=0;const opener=document.createElement('button');document.body.append(opener);opener.focus=()=>{restored++;};
  const descriptor=Object.getOwnPropertyDescriptor(document,'activeElement');Object.defineProperty(document,'activeElement',{configurable:true,get:()=>opener});let root!:TestRenderer.ReactTestRenderer;
  try{
    await act(async()=>{root=TestRenderer.create(<WorkerInspector job={j} role={j.roles[0]} onClose={()=>closes++}/>,{createNodeMock:e=>e.type==='aside'?{focus(){focused++;}}:null});});
    assert.equal(focused,1);const close=root.root.findByProps({'aria-label':'Close'});assert.equal(close.props.className,'hub-inspector-close');await act(async()=>close.props.onClick());assert.equal(closes,1);
    const e=new Event('keydown',{cancelable:true});Object.defineProperty(e,'key',{value:'Escape'});await act(async()=>window.dispatchEvent(e));assert.equal(closes,2);assert.equal(e.defaultPrevented,true);
    assert.equal(JSON.stringify(j),before);assert.equal(calls,0);await act(async()=>root.unmount());assert.equal(restored,1);
  }finally{opener.remove();if(descriptor)Object.defineProperty(document,'activeElement',descriptor);else delete (document as any).activeElement;}
});
finishEvidenceSuite('Scoped retained-artifact composition/dismissal only; browser geometry and owner visual acceptance are separate; no job/provider execution');
