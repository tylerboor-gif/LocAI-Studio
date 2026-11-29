import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {LabComposer} from '../../src/components/LabComposer';
import {useLabComposer} from '../../src/utils/testLab/useLabComposer';
import {taiSessionPresentation} from '../../src/components/tai/sessionPresentation';
function StatusComposer({session}:{session:TaiSessionV1}){const m=useLabComposer({active:true,onNavigate:async()=> 'committed',onSay:async()=>{}});return <LabComposer m={m} quick conversationHint="Fixture" liveStatus={taiSessionPresentation(session)}/>;}
import TestRenderer from 'react-test-renderer';
import {TaiCompanion,__resetTaiSessionForTests} from '../../src/components/tai/TaiCompanion';
import {newTaiSession,reduceTaiSession,transcriptLines,type TaiSessionV1} from '../../src/utils/tai/sessionProtocol';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';
const initial=()=>newTaiSession({sessionId:'r11-presentation',mode:'xai-realtime',at:1});
const props=(session:TaiSessionV1)=>({session,transports:[],voices:{},voiceIds:{},onVoice(){},onLoadVoices(){},onStart(){},onStop(){},onInterrupt(){},composer:<StatusComposer session={session}/>});
await provesAsync({claim:undefined as never,id:'v6835.r11.controls_timer_and_long_streamer',evidence:'production-mount',sourceRef:'Actual TaiCompanion/TaiStage/useTaiConversationParts with canonical session/spend and unsent controls'},async()=>{
 __resetTaiSessionForTests();let session=initial();const long='Deterministic long transcript fixture '.repeat(400);
 session=reduceTaiSession(session,{type:'session.connected',epoch:session.epoch,at:2});
 session=reduceTaiSession(session,{type:'user.final',epoch:session.epoch,at:3,turnId:'long',text:long,source:'xai-transcribed'});
 session=reduceTaiSession(session,{type:'spend.updated',epoch:session.epoch,at:4,spend:{...session.spend,kind:'xai-realtime-minute',elapsedMs:30000,capMs:120000,ratePerMinuteUsd:.08,estimateUsd:.04,confidence:'derived'}});
 const spend=structuredClone(session.spend);let root!:TestRenderer.ReactTestRenderer;
 try{await act(async()=>{root=TestRenderer.create(<TaiCompanion active selected webgl={false} conversation={props(session)}/>);});
  const header=root.root.find(n=>typeof n.type==='string'&&n.props['data-composer-live-status']!==undefined);assert.match(header.props.title,/Thinking.*Mic off/);assert.equal(root.root.findAll(n=>n.props.className==='taui-status').length,0);assert.equal(header.findAll(n=>n.props['data-tai-countdown']!==undefined).length,0,'central status has no timer');
  const rail=root.root.findByProps({'aria-label':'Voice and session'}),timer=rail.findByProps({'data-tai-countdown':true});assert.equal(timer.props.role,'timer');assert.match(JSON.stringify(timer.findByType('strong').children),/1:30 remaining/);
  const disclosure=JSON.stringify(timer.findByType('small').children);assert.match(disclosure,/LocAI stops at the duration limit/);assert.match(disclosure,/not a provider invoice ceiling/);assert.deepEqual(session.spend,spend,'presentation owns no clock or budget changes');
  assert.equal(root.root.findAll(n=>n.type==='summary'&&n.children.includes('Conversation history')).length,0);
  const streamer=root.root.findByProps({'data-tai-streamer':true});assert.ok(streamer.findAllByType('span').some(n=>n.children[0]===long),'long text remains intact despite CSS viewport clipping');assert.equal(session.turns[0].text,long);
  const labels=root.root.findAllByType('label');const control=(text:string)=>labels.find(n=>n.findAllByType('span').some(s=>s.children.includes(text)))!;
  const black=control('Black point');assert.equal(black.findByType('input').props.value,0);
  await act(async()=>black.findByType('input').props.onChange({target:{value:'80'}}));const changed=root.root.findAllByType('label').find(n=>n.findAllByType('span').some(s=>s.children.includes('Black point')))!;assert.equal(changed.findByType('output').children.join(''),'80%');assert.equal(changed.findByType('input').props.value,80);
  for(const setting of ['Volatility','Horizon intensity'])assert.ok(control(setting),setting+' retained');
  /* v6.8.8.3 G2b: the rest of the tuning sits behind the "Advanced horizon tuning" pill (mounted only while open; opened in v6883-corrective-g2b). */
  for(const setting of ['Opacity','Depth','Speech light ripples','Minimize warp','External hex breath','Bend','Horizon size','Frame drag','Photon ring'])assert.equal(labels.find(n=>n.findAllByType('span').some(s=>s.children.includes(setting))),undefined,setting+' is not mounted until the pill opens');
  assert.equal(root.root.findAll(n=>n.type==='button'&&String(n.props.className??'').includes('ui-detail-pill')&&n.children.includes('Advanced horizon tuning')).length,1,'one Advanced horizon tuning pill');
  const newer=reduceTaiSession(session,{type:'spend.updated',epoch:session.epoch,at:5,spend:{...session.spend,elapsedMs:90000}});await act(async()=>root.update(<TaiCompanion active selected webgl={false} conversation={props(newer)}/>));assert.match(JSON.stringify(root.root.findByProps({'data-tai-countdown':true}).findByType('strong').children),/0:30 remaining/);
 }finally{if(root)await act(async()=>root.unmount());__resetTaiSessionForTests();}
});
proves({claim:undefined as never,id:'v6835.r11.final_transcription_authority_and_redacted_receipt',evidence:'production-behavior',sourceRef:'TaiSession reducer cumulative replace / authoritative final / stop partial preservation'},()=>{
 let s=initial();const epoch=s.epoch,partial='Deterministic partial recognition '.repeat(500),final='Confirmed final fixture.';
 for(const [i,text] of ['first partial',partial,partial.slice(0,8000)].entries())s=reduceTaiSession(s,{type:'user.partial',epoch,at:i+2,turnId:'turn',text,source:'xai-transcribed',cumulative:true});
 assert.equal(s.turns.length,1);assert.equal(s.turns[0].text,partial.slice(0,8000),'cumulative updates replace, never concatenate');
 s=reduceTaiSession(s,{type:'user.final',epoch,at:6,turnId:'turn',text:final,source:'xai-transcribed'});const t=s.turns[0];assert.ok(t.role==='user');assert.equal(t.text,final);assert.equal(t.status,'final');assert.equal(t.transcriptionReceipt?.partialChars,8000);assert.equal(t.transcriptionReceipt?.finalChars,final.length);assert.equal(t.transcriptionReceipt?.partialRevisions,3);assert.equal(t.transcriptionReceipt?.shorterFinal,true);assert.ok(!JSON.stringify(t.transcriptionReceipt).includes('recognition'),'receipt has no private transcript content');
 assert.equal(reduceTaiSession(s,{type:'user.partial',epoch,at:7,turnId:'turn',text:partial,source:'xai-transcribed',cumulative:true}),s,'late partial cannot overwrite confirmed final');
 let interrupted=reduceTaiSession(initial(),{type:'user.partial',epoch,at:3,turnId:'unfinished',text:partial,source:'xai-transcribed',cumulative:true});interrupted=reduceTaiSession(interrupted,{type:'session.stopped',epoch,at:4,reason:'owner stopped'});
 const unfinished=interrupted.turns[0];assert.ok(unfinished.role==='user');assert.equal(unfinished.text,partial);assert.equal(unfinished.status,'partial','stop is not a provider final recognition');assert.match(transcriptLines(interrupted)[0].note,/not confirmed/);
});
finishEvidenceSuite('v6.8.3.5 R1.1 controls, timer and transcript integrity');
