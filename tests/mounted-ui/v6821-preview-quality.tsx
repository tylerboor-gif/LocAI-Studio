import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {createRoot} from 'react-dom/client';
import type * as THREE from 'three';
import {TaiCompanion,__resetTaiSessionForTests} from '../../src/components/tai/TaiCompanion';
import {TaiScene} from '../../src/components/tai/taiScene';
import {ArtifactViewer,PREVIEW_BASELINE_STYLE} from '../../src/components/ArtifactViewer';
import {defaultManifest,encodeManifestNote,interactiveRef} from '../../src/utils/interactiveArtifact';
import {pinArtifactSnapshot,loadArtifactSnapshot} from '../../src/utils/artifactSnapshots';
import {CANARY_INDEX_HTML} from '../support/v682-hosted-shell-canary';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const make=(canvas:HTMLCanvasElement)=>({domElement:canvas,setClearColor(){},setPixelRatio(){},setSize(){},render(){},dispose(){},forceContextLoss(){}}) as unknown as THREE.WebGLRenderer;
const proto=Object.getPrototypeOf(document.createElement('div'));const oldRect=proto.getBoundingClientRect;proto.getBoundingClientRect=()=>({left:0,top:0,width:640,height:400,right:640,bottom:400});
globalThis.fetch=async()=>{throw new Error('Preview and TAI cannot dispatch providers');};
await provesAsync({claim:'v6821.tai.quality_log_copy',id:'v6821.tai.manual_and_adaptive_have_typed_causes',evidence:['production-mount','production-behavior'],sourceRef:'mounted TaiCompanion manual quality button → real TaiScene callback cause; adaptive slow-frame path uses its own typed cause'},async()=>{
 const host=document.createElement('div');Object.defineProperties(host,{clientWidth:{configurable:true,value:640},clientHeight:{configurable:true,value:400}});const causes:string[]=[];const scene=new TaiScene(host,{quality:'high',reducedMotion:false,volatility:0,compact:false,adaptive:true,onQualityChange:(_q,cause)=>causes.push(cause)},make);scene.setActive(false);scene.setQuality('balanced');assert.deepEqual(causes,['manual']);scene.setQuality('high');
 const internals=scene as unknown as {frame:(t:number)=>void;last:number;frameBudget:{sample:()=>boolean};active:boolean};internals.frameBudget.sample=()=>true;internals.active=true;internals.frame(internals.last+50);scene.setActive(false);assert.equal(causes.at(-1),'adaptive','real slow-frame branch carries adaptive cause');scene.dispose();
 __resetTaiSessionForTests();const el=document.createElement('div');document.body.append(el);const root=createRoot(el);
 try{await act(async()=>root.render(<TaiCompanion active selected webgl createRenderer={make}/>));await act(async()=>new Promise(r=>setTimeout(r,40)));
  const low=[...el.querySelectorAll('button[role="radio"]')].find(b=>b.textContent==='Low') as HTMLButtonElement;assert.ok(low);await act(async()=>low.click());await act(async()=>new Promise(r=>setTimeout(r,40)));
  assert.match(el.textContent??'',/Quality set manually/);assert.doesNotMatch(el.textContent??'',/Sustained slow frames/,'manual scene rebuild is never logged as slow-frame recovery');
 }finally{await act(async()=>root.unmount());el.remove();}
});
// Mounted srcDoc/control evidence only. REAL IFRAME CONTRAST remains pending owner visual review.
await provesAsync({claim:'v6821.hub.artifact_viewer_readability_controls',id:'v6821.preview.immutable_canary_and_one_close_states',evidence:['production-mount','production-behavior'],sourceRef:'production ArtifactViewer with actual pinned canary bytes; source document baseline and single host-owned close, loading/error/reload UI'},async()=>{
 const id='corrective-preview';const files=[{name:'index.html',text:CANARY_INDEX_HTML}];await pinArtifactSnapshot(id,1,files);
 const project={id:'P',name:'P',files,artifacts:[{id,title:'Canary',ref:interactiveRef('P',id),note:encodeManifestNote('',defaultManifest('Canary',['index.html'])),createdAt:1,lineage:{jobId:'fixture'}}]} as never;
 let r!:TestRenderer.ReactTestRenderer;let closed=0;await act(async()=>{r=TestRenderer.create(<ArtifactViewer project={project} artifactId={id} hideClose onClose={()=>closed++}/>);});
 const frame=r.root.findByType('iframe');assert.ok(frame.props.srcDoc.includes(PREVIEW_BASELINE_STYLE));assert.ok(frame.props.srcDoc.includes('Hosted Shell Canary Passed.'));assert.equal(frame.props.sandbox.includes('allow-same-origin'),false);
 assert.equal(r.root.findAll(n=>n.type==='button'&&/Close/.test(String(n.props.title??'')+n.children.join(''))).length,0,'host owns close');assert.ok(JSON.stringify(r.toJSON()).includes('HTML unverified'));
 await act(async()=>frame.props.onError());assert.ok(JSON.stringify(r.toJSON()).includes('Artifact render error'));assert.equal(closed,0);const reload=r.root.findByProps({title:'Reload the sandboxed document'});await act(async()=>reload.props.onClick());assert.equal(r.root.findAllByProps({'data-artifact-render-error':true}).length,0);
 assert.equal((await loadArtifactSnapshot(id,1))![0].text,CANARY_INDEX_HTML,'preview injections never modify pinned bytes');
 await act(async()=>r.update(<ArtifactViewer project={project} artifactId="missing" hideClose onClose={()=>closed++}/>));assert.ok(JSON.stringify(r.toJSON()).includes('No artifact available'));assert.equal(r.root.findAll(n=>n.type==='button'&&n.props.onClick).length,0,'missing-artifact state also respects host close ownership');await act(async()=>r.unmount());
});
proto.getBoundingClientRect=oldRect;
finishEvidenceSuite('v6.8.2.1 corrective · TAI quality causes and artifact controls; real iframe contrast pending · $0');
