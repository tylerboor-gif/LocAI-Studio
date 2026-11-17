import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {LabComposer} from '../../src/components/LabComposer';
import {useLabComposer} from '../../src/utils/testLab/useLabComposer';
import {taiSessionPresentation,composerLine} from '../../src/components/tai/sessionPresentation';
import {beginTurnFloor,noteTurnDoing,whileTurnDoing,endTurnFloor,turnFloor,resetTurnFloorForTests} from '../../src/utils/tai/floor/turnFloor';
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
// v6.8.7.4 D1.8: the composer's line says what TAI is doing, read from the turn's floor; it only reads, never writes.
await provesAsync({claim:undefined as never,id:'v6874.d1.composer_line_says_what_tai_is_doing',evidence:['production-mount','production-behavior'],sourceRef:'LabComposer liveStatus line ← sessionPresentation.composerLine(taiSessionPresentation, floor/turnFloor.turnFloor) on subscribeTurnFloor'},async()=>{
 resetTurnFloorForTests();
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 function Harness({session}:{session:TaiSessionV1}){const m=useLabComposer({active:true,onNavigate:async()=> 'committed',onSay:async()=>{}});return <LabComposer m={m} quick presentation="full" conversationHint="Same composer" liveStatus={taiSessionPresentation(session)}/>;}
 const line=()=>host.querySelector('[data-composer-line]')!.textContent!;
 const at=(state:TaiSessionV1['state'])=>({...base,state,connectedAt:2,captureActive:true});
 try{
  await act(async()=>root.render(<Harness session={at('listening')}/>));assert.match(line(),/Listening/);
  assert.equal(turnFloor(),null,'showing the line creates no turn state');
  await act(async()=>root.render(<Harness session={at('responding')}/>));assert.match(line(),/Thinking/);
  for(const [doing,words] of [['looking','Looking at the desk'],['calendar','Checking your calendar'],['looking-up','Looking that up'],['private-cloud','Asking Apple’s private cloud'],['thinking','Thinking']] as const){
   await act(async()=>{if(!turnFloor())beginTurnFloor('turn-1');noteTurnDoing('turn-1',doing);});assert.match(line(),new RegExp(words),`the line follows the turn while he thinks: ${doing}`);
  }
  let release!:()=>void,looking!:Promise<void>;
  await act(async()=>{looking=whileTurnDoing('turn-1','looking',()=>new Promise<void>(r=>{release=r;}));});assert.match(line(),/Looking at the desk/);
  await act(async()=>{release();await looking;});assert.match(line(),/Thinking/,'back to what it was doing when the look finished');
  await act(async()=>noteTurnDoing('turn-1','calendar'));
  await act(async()=>root.render(<Harness session={at('speaking')}/>));assert.match(line(),/Speaking/,'speaking wins over what the turn was doing');
  await act(async()=>root.render(<Harness session={at('listening')}/>));assert.match(line(),/Listening/);
  endTurnFloor('turn-1');
  await act(async()=>root.render(<Harness session={at('responding')}/>));assert.match(line(),/Thinking/,'a finished turn leaves nothing behind');
  assert.equal(composerLine({posture:'thinking',label:'Permission pending'},{doing:'looking'}),'Permission pending','what the session itself says first still wins');
 }finally{await act(async()=>root.unmount());resetTurnFloorForTests();host.remove();}
});
finishEvidenceSuite('Full composer status shares existing capture truth; no native capture or live provider call');
