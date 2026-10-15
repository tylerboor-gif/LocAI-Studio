import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import {createRoot} from 'react-dom/client';
import {DockRing} from '../../src/components/tai/horizon/dockRing';
import {horizon} from '../../src/components/tai/horizon/horizonBus';
import type * as THREE from 'three';
import { TaiScene } from '../../src/components/tai/taiScene';
import { taiDockLeft, taiDockRegion } from '../../src/components/tai/useTaiDock';
import { useTaiVoices } from '../../src/utils/tai/useVoiceDiscovery';
import { TaiConversation, taiVoiceMenuRect } from '../../src/components/tai/TaiConversation';
import { newTaiSession } from '../../src/utils/tai/sessionProtocol';
import type { TaiVoiceAdapter } from '../../src/utils/tai/voiceAdapter';
import { proves, provesAsync, finishEvidenceSuite } from '../support/evidence';

proves({ claim: ['plan.35.18','v6841.mini_stability'], id: 'tai.stable_resize_and_compact_cadence', evidence: 'production-behavior', sourceRef: 'TaiScene resize / real frame loop with recording renderer' }, () => {
  const host = document.createElement('div'); let width=640, height=400, resets=0, draws=0;
  Object.defineProperties(host,{clientWidth:{get:()=>width},clientHeight:{get:()=>height}});
  const oldRaf=globalThis.requestAnimationFrame, oldCancel=globalThis.cancelAnimationFrame;
  let tick:FrameRequestCallback=()=>{};
  globalThis.requestAnimationFrame = cb => { tick=cb; return 1; }; globalThis.cancelAnimationFrame=()=>{};
  const renderer = (canvas:HTMLCanvasElement) => ({domElement:canvas,setClearColor(){},setPixelRatio(){},setSize(){resets++;},render(){draws++;},dispose(){},forceContextLoss(){}}) as unknown as THREE.WebGLRenderer;
  const scene=new TaiScene(host,{quality:'low',adaptive:true,compact:true,reducedMotion:false,volatility:1},renderer);
  try {
    const initial=resets; for(let i=0;i<100;i++){scene.setCompact(true);scene.resize();}
    assert.equal(resets,initial,'unchanged layout must never reset canvas pixels');
    width=320;height=200;scene.resize();assert.equal(resets,initial+1);scene.resize();assert.equal(resets,initial+1);
    scene.setActive(true);const start=performance.now();
    for(let i=1;i<=144;i++)tick(start+i*1000/144);
    assert.ok(draws>=29 && draws<=31,`stable ~30fps compact budget at 144Hz, observed ${draws}`);
    assert.equal(scene.stats().volatility,1);assert.equal(scene.stats().quality,'low');
    scene.setReducedMotion(true);const before=draws;scene.resize();tick(start+1100);tick(start+1200);assert.ok(draws<=before+1,'unchanged reduced-motion scene stays still');
  } finally {scene.dispose();globalThis.requestAnimationFrame=oldRaf;globalThis.cancelAnimationFrame=oldCancel;}
});

proves({ claim: ['plan.35.18','v6841.mini_geometry'], id:'tai.measured_workspace_destination', evidence:'production-behavior',sourceRef:'taiDockLeft measured occupied workspace clamp'},()=>{
  assert.equal(taiDockLeft(1440,164,224),240);
  assert.equal(taiDockLeft(1440,164,0),16);
  assert.equal(taiDockLeft(1440,164,312),328,'pin width is measured, never fixed');
  assert.equal(taiDockLeft(640,164,224,600),240);
  assert.equal(taiDockLeft(390,164,224),210,'narrow destination remains within viewport');
});

proves({claim:'v6841.mini_geometry',id:'tai.pane_regions_include_visual_footprint',evidence:'production-behavior',sourceRef:'Actual pane-region selector, viewport and glow-sized footprint'},()=>{
  const panes=[{left:0,top:0,right:224,bottom:900},{left:900,top:350,right:1400,bottom:900}];
  const footprint={width:204,height:244}, p=taiDockRegion(1440,900,footprint,panes)!;
  assert.ok(p);assert.ok(p.left>=240);assert.ok(p.left+footprint.width<=900-16);
  assert.equal(taiDockRegion(390,300,footprint,[{left:0,top:0,right:390,bottom:300}]),null,'full-cover pane has no invented safe destination');
  const unoccupied=taiDockRegion(390,700,{width:164,height:200},[]);assert.deepEqual(unoccupied,{left:16,top:484});
});

await provesAsync({claim:['v684.b02','v684.b07','v6841.voice_discovery'],id:'tai.voice_discovery_error_retry_empty_native_identity',evidence:'production-mount',sourceRef:'Actual useTaiVoices hook → TaiConversation VoicePill'},async()=>{
  let fail=true, roster:any[]=[{id:'native-a',label:'Installed A',locale:'en-US'}],calls=0,disposals=0,model:any;
  const adapterFor=()=>({async voices(){calls++;if(fail)throw Error('Helper transport unavailable');return roster;},dispose(){disposals++;}} as unknown as TaiVoiceAdapter);
  function Host(){model=useTaiVoices(adapterFor);return <TaiConversation session={{...newTaiSession({sessionId:'voice-test',mode:'qwen-local',at:1}),state:'listening'}} transports={[{mode:'qwen-local',label:'Qwen Apple',available:true,egress:'none',billing:'Local zero',privacy:'Local only',ratePerMinuteUsd:null,rateSource:null,rateAsOf:null,bargeIn:'natural'}]} voices={model.voices} voiceDiscovery={model.discovery} voiceIds={{'qwen-local':'native-a'}} onVoice={()=>{}} onLoadVoices={model.load} onStart={()=>{throw Error('Discovery cannot start');}} onStop={()=>{}} onInterrupt={()=>{}} composer={null}/>;}
  // A portal needs the actual DOM renderer. This is geometry-fixture coverage, not browser layout acceptance.
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host),g=globalThis as any;
  const proto=Object.getPrototypeOf(host), savedRect=Object.getOwnPropertyDescriptor(proto,'getBoundingClientRect'), savedFocus=Object.getOwnPropertyDescriptor(proto,'focus');
  const savedActive=Object.getOwnPropertyDescriptor(document,'activeElement'), savedNode=g.Node, oldWidth=g.innerWidth, oldHeight=g.innerHeight;let focused:any=null;
  Object.defineProperty(proto,'getBoundingClientRect',{configurable:true,value:()=>({left:330,right:430,top:500,bottom:520,width:100,height:20})});
  Object.defineProperty(proto,'focus',{configurable:true,value:function(){focused=this;}});Object.defineProperty(document,'activeElement',{configurable:true,get:()=>focused});
  g.Node=(document.defaultView as any).Node;g.innerWidth=390;g.innerHeight=700;
  const button=(label:string)=>[...document.querySelectorAll('button')].find(b=>b.textContent===label)!;
  const key=async(name:string)=>act(async()=>{const e=new (document.defaultView as any).Event('keydown',{bubbles:true,cancelable:true});Object.defineProperty(e,'key',{value:name});document.querySelector('[data-tai-voice-popup]')!.dispatchEvent(e);});
  try{
    await act(async()=>{root.render(<Host/>);});
    await act(async()=>host.querySelector<HTMLButtonElement>('.taui-voice-pill')!.click());
    assert.equal(model.discovery['qwen-local'].state,'error');assert.equal(model.voices['qwen-local'],undefined);assert.match(document.body.textContent!,/discovery failed/);assert.doesNotMatch(document.body.textContent!,/reported no other installed/);
    const popup=document.querySelector<HTMLElement>('[data-tai-voice-popup]')!;assert.equal(popup.parentElement,document.body,'menu escapes rail clipping into owned portal');
    assert.ok(Number.parseFloat(popup.style.left)>=8);assert.ok(Number.parseFloat(popup.style.left)+Number.parseFloat(popup.style.width)<=382);
    fail=false;await act(async()=>button('Retry voice discovery').click());
    assert.equal(model.voices['qwen-local'][0].id,'native-a');assert.match(document.body.textContent!,/Installed A/);assert.equal(disposals,2);
    await key('ArrowDown');assert.equal(focused?.getAttribute('role'),'option');await key('Escape');assert.equal(document.querySelector('[data-tai-voice-popup]'),null);assert.equal(focused,host.querySelector('.taui-voice-pill'));
    await act(async()=>host.querySelector<HTMLButtonElement>('.taui-voice-pill')!.click());
    await act(async()=>model.load('qwen-local'));assert.equal(calls,2,'successful roster stays cached');
    roster=[];await act(async()=>model.load('qwen-local',true));assert.equal(model.discovery['qwen-local'].state,'ready');assert.match(document.body.textContent!,/reported no other installed voices/);assert.equal(calls,3);
    fail=true;await act(async()=>model.load('qwen-local',true));assert.equal(model.discovery['qwen-local'].state,'error');assert.match(document.body.textContent!,/discovery failed/);
    await act(async()=>host.dispatchEvent(new (document.defaultView as any).Event('pointerdown',{bubbles:true})));assert.equal(document.querySelector('[data-tai-voice-popup]'),null,'outside click closes the portal');
  }finally{
    await act(async()=>root.unmount());host.remove();
    for(const [name,saved] of [['getBoundingClientRect',savedRect],['focus',savedFocus]] as const){if(saved)Object.defineProperty(proto,name,saved);else delete proto[name];}
    if(savedActive)Object.defineProperty(document,'activeElement',savedActive);else delete (document as any).activeElement;g.Node=savedNode;g.innerWidth=oldWidth;g.innerHeight=oldHeight;
  }
});
proves({claim:'v6841.mini_stability',id:'tai.ring_visibility_fade_not_replayed_by_energy',evidence:'production-behavior',sourceRef:'Actual DockRing + Horizon bus; controlled WAAPI state, no GPU acceptance'},()=>{
  const host=document.createElement('div');document.body.append(host);const proto=Object.getPrototypeOf(host);
  const savedAnimate=Object.getOwnPropertyDescriptor(proto,'animate'),savedRect=Object.getOwnPropertyDescriptor(proto,'getBoundingClientRect'),savedContext=Object.getOwnPropertyDescriptor(proto,'getContext');
  const hidden=Object.getOwnPropertyDescriptor(document,'hidden');let background=false;
  const animations:any[]=[];
  Object.defineProperty(document,'hidden',{configurable:true,get:()=>background});
  Object.defineProperty(proto,'getBoundingClientRect',{configurable:true,value:()=>({left:0,top:0,width:100,height:100,right:100,bottom:100})});
  Object.defineProperty(proto,'getContext',{configurable:true,value:()=>null});
  Object.defineProperty(proto,'animate',{configurable:true,value:function(_frames:any,options:any){const a={options,playState:'running',plays:0,play(){this.plays++;this.playState='running';},pause(){this.playState='paused';},cancel(){this.playState='idle';}};animations.push(a);return a;}});
  const previous={...horizon.state,settings:{...horizon.state.settings}},detach=horizon.attach({anchor:()=>({x:50,y:50,radius:42}),stage:()=>null});let ring:DockRing|undefined;
  try{
    horizon.publish({mode:'minimized',reduced:false,settings:{enabled:true,opacity:1,intensity:1}});ring=new DockRing(host);
    const fade=animations.find(a=>a.options.duration===320);assert.ok(fade);fade.playState='finished';
    for(let i=0;i<12;i++)horizon.publish({energy:i/20});assert.equal(fade.plays,0);assert.equal(fade.playState,'finished','normal energy updates never replay the one-shot fade');
    background=true;document.dispatchEvent(new (document.defaultView as any).Event('visibilitychange'));background=false;document.dispatchEvent(new (document.defaultView as any).Event('visibilitychange'));assert.equal(fade.plays,0,'completed fade is not paused/restarted across backgrounding');
    horizon.mark(.5);assert.ok(animations.some(a=>a.options.duration===420),'actual playback marks retain flashes');
    horizon.publish({mode:'full'});const hide=animations.find(a=>a.options.duration===120);assert.ok(hide);background=true;document.dispatchEvent(new (document.defaultView as any).Event('visibilitychange'));assert.equal(hide.playState,'paused');background=false;document.dispatchEvent(new (document.defaultView as any).Event('visibilitychange'));assert.equal(hide.plays,1,'only genuinely paused transition resumes');
    horizon.publish({mode:'minimized',reduced:true});assert.ok(animations.some(a=>a.options.duration===0),'reduced-motion transition remains immediate');
  }finally{
    ring?.dispose();detach();horizon.publish(previous);host.remove();if(hidden)Object.defineProperty(document,'hidden',hidden);else delete (document as any).hidden;
    for(const [name,saved] of [['animate',savedAnimate],['getBoundingClientRect',savedRect],['getContext',savedContext]] as const){if(saved)Object.defineProperty(proto,name,saved);else delete proto[name];}
  }
});
proves({claim:'v6841.provider_workflow',id:'tai.voice_menu_two_axis_viewport_bounds',evidence:'production-behavior',sourceRef:'Actual popup rectangle function; measured trigger and visible viewport'},()=>{
  for(const width of [320,390,760]){
    const p=taiVoiceMenuRect({left:width-20,top:500,bottom:524,width:200},{left:0,top:0,width,height:600});
    assert.ok(p.left>=8&&p.left+p.width<=width-8);assert.ok(p.top>=8&&p.top+p.maxHeight<=592);
  }
});
finishEvidenceSuite('TAI stable renderer, measured docking, honest retryable native voice discovery; no GPU/Mac audible acceptance claimed');
