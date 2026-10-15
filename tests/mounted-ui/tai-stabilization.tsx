import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import type * as THREE from 'three';
import { TaiScene } from '../../src/components/tai/taiScene';
import { taiDockLeft, taiDockRegion } from '../../src/components/tai/useTaiDock';
import { useTaiVoices } from '../../src/utils/tai/useVoiceDiscovery';
import { TaiConversation } from '../../src/components/tai/TaiConversation';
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
  let r!:TestRenderer.ReactTestRenderer;
  const text=(n:TestRenderer.ReactTestInstance):string=>n.children.map(c=>typeof c==='string'?c:text(c)).join(' ');
  try{
    await act(async()=>{r=TestRenderer.create(<Host/>);});
    await act(async()=>r.root.findByProps({'aria-label':'Qwen speech · Apple voice: Unavailable selection'}).props.onClick());
    assert.equal(model.discovery['qwen-local'].state,'error');assert.equal(model.voices['qwen-local'],undefined);assert.match(text(r.root),/discovery failed/);assert.doesNotMatch(text(r.root),/reported no other installed/);
    fail=false;await act(async()=>r.root.findAllByType('button').find(b=>text(b)==='Retry voice discovery')!.props.onClick());
    assert.equal(model.voices['qwen-local'][0].id,'native-a');assert.match(text(r.root),/Installed A/);assert.equal(disposals,2);
    await act(async()=>model.load('qwen-local'));assert.equal(calls,2,'successful roster stays cached');
    roster=[];await act(async()=>model.load('qwen-local',true));assert.equal(model.discovery['qwen-local'].state,'ready');assert.match(text(r.root),/reported no other installed voices/);assert.equal(calls,3);
    fail=true;await act(async()=>model.load('qwen-local',true));assert.equal(model.discovery['qwen-local'].state,'error');assert.match(text(r.root),/discovery failed/);
  }finally{await act(async()=>r.unmount());}
});
finishEvidenceSuite('TAI stable renderer, measured docking, honest retryable native voice discovery; no GPU/Mac audible acceptance claimed');
