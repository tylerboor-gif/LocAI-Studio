import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {LabComposer} from '../../src/components/LabComposer';
import {useLabComposer} from '../../src/utils/testLab/useLabComposer';
import {taiSessionPresentation} from '../../src/components/tai/sessionPresentation';
import {newTaiSession,reduceTaiSession,type TaiSessionV1} from '../../src/utils/tai/sessionProtocol';
import {publishTaiStartAction,clearTaiStartAction} from '../../src/utils/tai/sessionStartAction';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
const base=newTaiSession({sessionId:'presentation-fixture',mode:'apple-local',at:1});
proves({claim:undefined as never,id:'v6854.ii.status.actual_capture_not_readiness',evidence:'production-behavior',sourceRef:'Same existing runtime capture projection, passive presentation only; synthetic session facts are not native microphone acceptance'},()=>{
 for(const state of ['listening','responding','speaking','requesting-permission'] as const){const s={...base,state,connectedAt:2,captureActive:false};assert.equal(taiSessionPresentation(s).micOn,false);}
 for(const egress of ['none','google-live','xai-realtime'] as const){const s={...base,state:'listening' as const,captureActive:true,privacy:{...base.privacy,egress}};const p=taiSessionPresentation(s);assert.equal(p.micOn,true);assert.match(p.privacy,/Microphone on/);assert.equal(p.destination,egress==='none'?'Local':egress==='google-live'?'Google':'xAI');}
 const pending=taiSessionPresentation({...base,state:'requesting-permission',privacy:{...base.privacy,microphone:'requested'}});assert.equal(pending.micOn,false);assert.equal(pending.label,'Permission pending');
 const started=reduceTaiSession(base,{type:'response.started',responseId:'fixture-playback',source:'local-echo',epoch:base.epoch,at:2});
 const playback={...reduceTaiSession(started,{type:'playback.started',responseId:'fixture-playback',epoch:base.epoch,at:3}),captureActive:true};assert.doesNotMatch(taiSessionPresentation(playback,'hot').privacy,/waiting for your wake phrase/);assert.equal(taiSessionPresentation(playback,'hot').micOn,true);
 const ended=reduceTaiSession(playback,{type:'response.cancelled',responseId:'fixture-playback',remote:true,epoch:base.epoch,at:4});assert.match(taiSessionPresentation(ended,'hot').privacy,/waiting for your wake phrase/,'terminal reply cannot leave the ambient microphone visually speaking');
 assert.equal(taiSessionPresentation({...base,state:'listening',mode:'fixture',captureActive:true}).micOn,false);
});
await provesAsync({claim:undefined as never,id:'v6854.ii.status.existing_footer_alert_and_stop_preserved',evidence:['production-mount','production-behavior'],sourceRef:'Real LabComposer/useLabComposer footer: one row, passive capture facts, alerts, slash feedback, readiness and unchanged Stop'},async()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);let stops=0;
 function Harness({session,mini=false}:{session:TaiSessionV1;mini?:boolean}){const m=useLabComposer({active:true,onNavigate:async()=> 'committed',onSay:async()=>{throw new Error('Fixture send failure');}});return <LabComposer m={m} quick presentation={mini?'mini':'full'} conversationHint="Same composer" liveStatus={mini?undefined:taiSessionPresentation(session)} feedback={<span title="Readiness unavailable · no session started">Unavailable</span>}/>;}
 const props=(el:Element)=>(el as unknown as Record<string,Record<string,(e:unknown)=>void>>)[Object.keys(el).find(k=>k.startsWith('__reactProps'))!];
 const live={...base,state:'listening' as const,captureActive:true};
 try{
  await act(async()=>root.render(<Harness session={live}/>));await act(async()=>publishTaiStartAction({startable:false,voice:true,canStart:false,blocker:'',needsApproval:false,live:true,liveMode:'apple-local',busy:false,label:'Local'},{start(){throw Error('No start');},stop(){stops++;}}));
  assert.equal(host.querySelectorAll('.taui-composer-bar').length,1);assert.equal(host.querySelectorAll('.taui-composer-status').length,1);assert.equal(host.querySelectorAll('[data-composer-live-status]').length,1);assert.match(host.querySelector('[data-composer-live-status]')!.textContent!,/Mic on.*Listening/);assert.match(host.textContent!,/Unavailable/);
  await act(async()=>props(host.querySelector('#tl-command')!).onChange({target:{value:'/not-a-route'}}));assert.ok(host.querySelector('[data-composer-slash-note]'));assert.match(host.querySelector('[data-composer-live-status]')!.textContent!,/Mic on/);
  await act(async()=>host.querySelector<HTMLButtonElement>('[data-composer-session="stop"]')!.click());assert.equal(stops,1);
  await act(async()=>props(host.querySelector('#tl-command')!).onChange({target:{value:'Owner prompt'}}));await act(async()=>host.querySelector<HTMLButtonElement>('[data-composer-send]')!.click());assert.match(host.querySelector('[role="alert"]')!.textContent!,/Fixture send failure/);assert.match(host.querySelector('[data-composer-live-status]')!.textContent!,/Mic on/);
  await act(async()=>root.render(<Harness session={live} mini/>));assert.equal(host.querySelectorAll('[data-composer-live-status]').length,0,'Mini retains its existing dock status without duplicate Full indicator');
 }finally{await act(async()=>root.unmount());clearTaiStartAction();host.remove();}
});
finishEvidenceSuite('Full composer status shares existing capture truth; no native capture or live provider call');
