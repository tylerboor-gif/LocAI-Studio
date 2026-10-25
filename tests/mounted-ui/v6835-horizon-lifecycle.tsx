import {horizonStatusTop} from '../../src/components/tai/horizon/statusGeometry';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {act,useRef} from 'react';
import TestRenderer from 'react-test-renderer';
import {horizon,horizonFrame,horizonDebug,__resetHorizonForTests,HORIZON_DEFAULTS,STATE_PROFILES,subscribeMarks} from '../../src/components/tai/horizon/horizonBus';
import {DockRing} from '../../src/components/tai/horizon/dockRing';
import {mountHorizonCanvas} from '../../src/components/tai/horizon/horizonCanvas';
import {useTaiHorizon} from '../../src/components/tai/horizon/useTaiHorizon';
import {taiRuntimeVisual} from '../../src/components/tai/taiModel';
import {newTaiSession,reduceTaiSession,type TaiSessionEvent,type TaiSessionV1} from '../../src/utils/tai/sessionProtocol';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';
const g=globalThis as any;g.innerWidth=1440;g.innerHeight=1000;g.devicePixelRatio=1;
proves({claim:undefined as never,id:'v6835.horizon.transition_modes_and_reduced_motion',evidence:'deterministic-behavior',sourceRef:'V4 horizon bus → actual FLIP finish/cancel identity; pure uniform projection'},()=>{
 __resetHorizonForTests();const detach=horizon.attach({anchor:()=>({x:600,y:400,radius:120}),stage:()=>({x:400,y:100,w:400,h:600})});
 horizon.publish({mode:'full',dark:true,settings:{...HORIZON_DEFAULTS}});for(let i=0;i<50;i++)horizonFrame(i*40);
 assert.ok(horizonFrame(2050).active);assert.deepEqual(horizonFrame(2100).u.stage.slice(0,2),[400,800],'displacement tapers at real stage/rail boundaries');
 const old=new EventTarget(),current=new EventTarget();horizon.trackTransition(old as Animation);horizon.trackTransition(current as Animation);old.dispatchEvent(new Event('finish'));assert.equal(horizon.transitioning,true);current.dispatchEvent(new Event('cancel'));assert.equal(horizon.transitioning,false);
 horizon.publish({state:'speaking'});horizon.mark(.8);assert.equal(horizonDebug().ripples,0,'external speech displacement/light ripples absent by default');
 horizon.publish({mode:'expanded'});assert.equal(horizonFrame(2150).active,false,'expanded overlay has no competing field');
 horizon.publish({mode:'full',reduced:true});const a=horizonFrame(2200),b=horizonFrame(2250);assert.equal(a.u.time,b.u.time);assert.equal(b.u.breathV,.5);assert.equal(horizonDebug().ripples,0);
 detach();assert.equal(horizon.attached,false);assert.equal(horizon.transitioning,false);assert.equal(horizon.anchor(),null);
});
proves({claim:undefined as never,id:'v6835.horizon.failed_context_mask_loss_restore_hide_dispose',evidence:'deterministic-behavior',sourceRef:'dedicated horizon canvas with graphics/resource edge substituted; real lifecycle and CSS mask protocol'},()=>{
 const DomEvent=(document as any).defaultView.Event;
 const css=g.getComputedStyle;g.getComputedStyle=()=>({getPropertyValue:()=>'',color:'rgb(80,90,120)'});
 const create=document.createElement.bind(document),raf=g.requestAnimationFrame,cancel=g.cancelAnimationFrame;
 let next=0;const pending=new Map<number,FrameRequestCallback>();g.requestAnimationFrame=(fn:FrameRequestCallback)=>{pending.set(++next,fn);return next;};g.cancelAnimationFrame=(id:number)=>pending.delete(id);
 const calls={draw:0,deleteShader:0,deleteProgram:0,deleteVertexArray:0};let compile=true,throws=false,context:any=null,generation=0,glError=0;
 const gl:any=new Proxy({NO_ERROR:0,getError:()=>{const e=glError;glError=0;return e;},createShader:()=>({}),createProgram:()=>({generation}),createVertexArray:()=>({generation}),getShaderParameter:()=>compile,getProgramParameter:()=>compile,getExtension:()=>null,getUniformLocation:()=>({}),
 drawArrays:()=>{if(throws)throw new Error('device failure');calls.draw++;},deleteShader:()=>calls.deleteShader++,deleteProgram:(p:any)=>{calls.deleteProgram++;if(p.generation!==generation)glError=1282;},deleteVertexArray:(p:any)=>{calls.deleteVertexArray++;if(p.generation!==generation)glError=1282;}},{get:(o,k)=>k in o?o[k as any]:()=>{}});
 (document as any).createElement=(tag:string,opts:any)=>{const el=create(tag,opts);if(tag==='canvas')(el as any).getContext=()=>context;return el;};
 const tick=(t:number)=>{const callbacks=[...pending.values()];pending.clear();callbacks.forEach(f=>f(t));};
 const hidden=(v:boolean)=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new DomEvent('visibilitychange'));};
 let canvas:ReturnType<typeof mountHorizonCanvas>=null;
 try{
  __resetHorizonForTests();assert.equal(mountHorizonCanvas(),null);assert.equal(document.querySelectorAll('.tai-horizon-canvas').length,0);assert.equal(document.documentElement.dataset.taiHorizon,undefined);
  context=gl;compile=false;assert.equal(mountHorizonCanvas(),null);assert.ok(calls.deleteShader>0,'failed shader allocations disposed');assert.equal(document.querySelectorAll('.tai-horizon-canvas').length,0);
  let anchorX=500;compile=true;const detach=horizon.attach({anchor:()=>({x:anchorX,y:400,radius:100}),stage:()=>({x:200,y:100,w:800,h:700})});horizon.publish({mode:'full',settings:{...HORIZON_DEFAULTS}});canvas=mountHorizonCanvas();assert.ok(canvas);assert.equal(document.documentElement.dataset.taiHorizon,undefined,'no mask before a successful frame');
  for(let i=0;i<12;i++)tick(i*50);assert.ok(calls.draw>0);assert.equal(document.documentElement.dataset.taiHorizon,'on');
  // A settled reduced-motion frame still repaints once when layout changes, then stays still.
  horizon.publish({reduced:true});tick(650);tick(700);const still=calls.draw;tick(750);assert.equal(calls.draw,still);
  anchorX=560;horizon.invalidate();tick(800);assert.equal(calls.draw,still+1);
  assert.equal(document.documentElement.style.getPropertyValue('--tai-hx'),'560px','painted horizon follows the actual new center');
  tick(850);assert.equal(calls.draw,still+1,'no continuous animation introduced');
  horizon.publish({reduced:false});tick(900);
  const el=document.querySelector('.tai-horizon-canvas')!;generation++;el.dispatchEvent(new DomEvent('webglcontextlost',{cancelable:true}));assert.equal(document.documentElement.dataset.taiHorizon,undefined);assert.equal(pending.size,0);
  el.dispatchEvent(new DomEvent('webglcontextrestored'));tick(1000);assert.equal(canvas.stats().lost,false);assert.equal(document.documentElement.dataset.taiHorizon,'on');
  hidden(true);assert.equal(document.documentElement.dataset.taiHorizon,undefined);assert.equal(pending.size,0);hidden(false);tick(1100);assert.equal(document.documentElement.dataset.taiHorizon,'on');
  // v6.8.5.3 Gate A: the canvas lives app-wide, so with nothing to draw it sleeps until the bus changes.
  horizon.publish({mode:'expanded'});tick(1150);tick(1160);assert.equal(pending.size,0,'nothing to draw: the canvas sleeps');horizon.publish({mode:'full'});assert.equal(pending.size,1,'a bus change wakes it');tick(1165);tick(1180);assert.equal(document.documentElement.dataset.taiHorizon,'on');
  throws=true;tick(1200);assert.equal(document.documentElement.dataset.taiHorizon,undefined);assert.equal((el as HTMLElement).style.visibility,'hidden');assert.equal(pending.size,0);
  canvas.dispose();detach();assert.equal(document.querySelectorAll('.tai-horizon-canvas').length,0);assert.equal(document.documentElement.dataset.taiHorizon,undefined);assert.ok(calls.deleteProgram>0&&calls.deleteVertexArray>0);assert.equal(pending.size,0);
 }finally{canvas?.dispose();hidden(false);(document as any).createElement=create;g.requestAnimationFrame=raf;g.cancelAnimationFrame=cancel;g.getComputedStyle=css;__resetHorizonForTests();}
});
proves({claim:undefined as never,id:'v6835.horizon.mini_calm_animation_cleanup',evidence:'deterministic-behavior',sourceRef:'production DockRing → reduced-motion updates / progressive visibility / disposal'},()=>{
 __resetHorizonForTests();const create=document.createElement.bind(document),css=g.getComputedStyle;let active=0,playedAfterCancel=0;
 (document as any).createElement=(tag:string,opts:any)=>{const el=create(tag,opts);(el as any).animate=()=>{active++;let cancelled=false;return {cancel(){if(!cancelled)active--;cancelled=true;},pause(){},play(){if(cancelled)playedAfterCancel++;}};};return el;};
 g.getComputedStyle=()=>({opacity:'1'});const container=document.createElement('div');container.getBoundingClientRect=()=>({x:0,y:0,left:0,top:0,width:140,height:140,right:140,bottom:140,toJSON(){}});document.body.append(container);
 const detach=horizon.attach({anchor:()=>({x:70,y:70,radius:58}),stage:()=>null});horizon.publish({mode:'minimized',settings:{...HORIZON_DEFAULTS}});let ring:DockRing|null=null;
 try{ring=new DockRing(container);horizon.publish({reduced:true});horizon.invalidate();assert.equal(playedAfterCancel,0,'Calm must not restart a cancelled breathing animation');ring.dispose();ring=null;assert.equal(active,0,'all sprite/transition animations cancelled');assert.equal(container.querySelectorAll('.tai-hz-dock-ring').length,0);}
 finally{ring?.dispose();detach();container.remove();(document as any).createElement=create;g.getComputedStyle=css;__resetHorizonForTests();}
});
await provesAsync({claim:undefined as never,id:'v6835.horizon.reattach_republishes_current_presentation',evidence:'production-mount',sourceRef:'useTaiHorizon → attachment/first-frame/selection lifecycle retains current mode facts'},async()=>{
 __resetHorizonForTests();const host=document.createElement('div');let root!:TestRenderer.ReactTestRenderer;
 function Bridge({ready,selected}:{ready:boolean;selected:boolean}){const sceneRef=useRef(null),frameRef=useRef(null),dockRef=useRef(null);useTaiHorizon({active:true,selected,running:false,visualReady:ready,host,mode:'full',runtime:taiRuntimeVisual(),reduced:false,settings:HORIZON_DEFAULTS,sceneRef,frameRef,dockRef});return null;}
 await act(async()=>{root=TestRenderer.create(<Bridge ready selected/>);});assert.equal(horizon.state.mode,'full');
 await act(async()=>root.update(<Bridge ready selected={false}/>));assert.equal(horizon.state.mode,'full');
 await act(async()=>root.update(<Bridge ready selected/>));assert.equal(horizon.state.mode,'full','selection reattachment may not retain cleanup closed mode');
 await act(async()=>root.update(<Bridge ready={false} selected/>));await act(async()=>root.update(<Bridge ready selected/>));assert.equal(horizon.state.mode,'full','first-frame retry must republish mode even though mode prop did not change');
 await act(async()=>root.unmount());assert.equal(horizon.state.mode,'closed');__resetHorizonForTests();
});
await provesAsync({claim:undefined as never,id:'v6835.horizon.real_playback_marks_not_fixture_or_text',evidence:'production-mount',sourceRef:'actual TaiSession reducer → runtime projection → useTaiHorizon shared state/word receipt bridge'},async()=>{
 __resetHorizonForTests();let session=newTaiSession({sessionId:'marks',mode:'apple-local',at:1});let at=1;
 const send=(e:any)=>{session=reduceTaiSession(session,{...e,epoch:session.epoch,at:++at} as TaiSessionEvent);};
 send({type:'session.connected'});send({type:'response.started',responseId:'response',source:'local-echo'});send({type:'response.generated',responseId:'response',text:'Real received words',cumulative:true});send({type:'response.completed',responseId:'response',audible:true});send({type:'playback.started',responseId:'response'});
 let marks=0;const unsub=subscribeMarks(()=>marks++);const host=document.createElement('div');let root!:TestRenderer.ReactTestRenderer;
 function Bridge({s}:{s:TaiSessionV1}){const sceneRef=useRef(null),frameRef=useRef(null),dockRef=useRef(null);useTaiHorizon({active:true,selected:true,running:false,visualReady:false,host,mode:'full',runtime:taiRuntimeVisual(s),reduced:false,settings:{...HORIZON_DEFAULTS},sceneRef,frameRef,dockRef,session:s});return null;}
 await act(async()=>{root=TestRenderer.create(<Bridge s={session}/>);});assert.equal(marks,0,'speaking state alone is not a playback word');
 send({type:'playback.progress',responseId:'response',heardText:'Real received',heardMs:400,basis:'synthesizer-reported-range'});await act(async()=>root.update(<Bridge s={session}/>));assert.equal(marks,1);
 await act(async()=>root.update(<Bridge s={session}/>));assert.equal(marks,1,'duplicate receipt does not pulse');
 const fixture={...session,mode:'fixture' as const};await act(async()=>root.update(<Bridge s={fixture}/>));assert.equal(marks,1,'fixture does not become provider audio');
 send({type:'playback.ended',responseId:'response',heardText:'Real received words',heardMs:600,completed:true,basis:'synthesizer-reported-range'});await act(async()=>root.update(<Bridge s={session}/>));assert.equal(marks,1,'ended playback does not fabricate more speech');
 await act(async()=>root.unmount());unsub();__resetHorizonForTests();
});
proves({claim:undefined as never,id:'v6835.r11.black_point_independent_voice_and_flip_preserved',evidence:'deterministic-behavior',sourceRef:'horizonFrame independent black point / unchanged accepted listening-speaking profiles'},()=>{
 assert.equal(HORIZON_DEFAULTS.blackPoint,0,'accepted R1 interior remains default');
 assert.deepEqual(STATE_PROFILES.listening,{lens:1.05,size:1.04,drag:.7,osc:.30,ring:1.15,ringWidth:.85,beam:.20,inflow:1,breathMs:3400});
 assert.deepEqual(STATE_PROFILES.speaking,{lens:1.06,size:1.01,drag:1,osc:.06,ring:1.12,ringWidth:1,beam:.50,inflow:0,breathMs:2600});
 const project=(state:'rest'|'speaking'|'listening',blackPoint:number)=>{__resetHorizonForTests();const detach=horizon.attach({anchor:()=>({x:600,y:400,radius:120}),stage:()=>({x:400,y:100,w:400,h:600})});horizon.publish({mode:'full',state,settings:{...HORIZON_DEFAULTS,blackPoint}});let f=horizonFrame(0);for(let i=1;i<=50;i++)f=horizonFrame(i*40);detach();return f.u;};
 for(const state of ['rest','speaking','listening'] as const){const a=project(state,0),b=project(state,.9);assert.equal(a.restExterior,state==='rest'?1:0,'new mapping never applies to accepted voice');assert.equal(b.blackPoint,.9);const {blackPoint:_a,...restA}=a,{blackPoint:_b,...restB}=b;assert.deepEqual(restB,restA,'black point changes no animation, neural/state or depth authority');}
 __resetHorizonForTests();
});
proves({claim:undefined as never,id:'v6854.reissue.status_rim_geometry',evidence:'deterministic-behavior',sourceRef:'Actual horizon status geometry across owner sizes and state-size envelopes'},()=>{
 for(const scale of [.85,.95,1,1.1,1.3])for(const state of [1,1.04,1.03])for(const center of [480,760]){
  const radius=260*scale*state, height=24, header=152;
  const top=horizonStatusTop(center,radius,height,header);
  assert.ok(top>=header+8);if(center-radius-height-8>=header+8)assert.equal(center-radius-top-height,8);
 }
});
finishEvidenceSuite('v6.8.3.5 isolated horizon lifecycle / mask safety / real state evidence');
