// Browser qualification fixture: actual production widgets, synthetic launcher facts; no hardware or provider access.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../../src/index.css';
import { newTaiSession, reduceTaiSession } from '../../../src/utils/tai/sessionProtocol';
import { VOICE_TUNING_DEFAULTS as values } from '../../../src/utils/tai/tuning/voiceTuning';
const now=1793901600000;
const trigger={id:'fixture-stretch',name:'Stretch your legs',kind:'schedule',schedule:{time:'14:30',days:[1,2,3,4,5]},enabled:true,action:{kind:'instruction',text:'Take a short break and stretch your legs.'},delivery:{mac:true,remote:true,nextConversation:true},quietHours:{start:'22:00',end:'07:00'},allowEgress:false,standing:[],createdAt:now,updatedAt:now,lastRun:{at:now,status:'done',summary:'Your reminder is ready.'},nextRunAt:now+86400000};
const brief={...trigger,id:'trg-morning-brief',builtin:'morning-brief',name:'Morning brief',enabled:false,action:{kind:'brief'},lastRun:null,schedule:{time:'07:30',days:[1,2,3,4,5]}};
const view={triggers:[trigger,brief],runs:[{id:'fixture-run',triggerId:trigger.id,name:trigger.name,at:now,scheduledFor:now,status:'done',summary:'Your reminder is ready.',actions:[],delivered:{mac:'requested',remote:true,nextConversation:true},finishedAt:now+400}],pending:[],now};
const levels={path:'broker',voiceRunning:true,capturing:true,levelMilli:12.3,levelPeakMilli:20.1,channelsMilli:[11.8,12.6],channelPeaksMilli:[19,21],channelDcMilli:[0,0],noiseFloorMilli:1.1,thresholdMilli:6,ownerLevelMilli:14,ownerSamples:9,ownerLevelKnown:true,holdMs:80,holdNeededMs:200,playback:true,ownerSpeaking:false,turnHeld:false,energyQualifiedAgoMs:-1,device:{sampleRate:48000,channels:2,interleaved:false,sampleFormat:'float32'},analyzer:{sampleRate:16000,channels:1,interleaved:true,sampleFormat:'int16'},tuningRevision:1};
const baseFetch:typeof fetch=async(input,init)=>{const path=String(input).replace('/launcher','').split('?')[0];let body:any={};
 if(path==='/tai/triggers')body=view;
 else if(path==='/tai/speech/tuning')body={path:'broker',voiceRunning:true,parameters:[],defaults:values,active:values,source:'saved',activeHash:'fixture',activeIsSaved:true,activeIsDefault:true,saved:{source:'saved',savedAt:now,values},native:{effective:values,revision:1,appliedRevision:1}};
 else if(path==='/tai/speech/levels')body=levels;
 else if(path==='/tai/speech/retained-stats')body={since:now,voiceRunning:true,bargeIn:{episodes:3,energyQualified:2,'input.speechMilli.asr.10-15':40},ambient:{},basis:'counts'};
 else if(path==='/tai/tts/status')body={worker:{state:'idle',loaded:false,busy:false},runtime:{installed:true}};
 else if(path==='/tai/tts/models')body={models:[]};
 else if(path==='/tai/tts/voices')body={saved:[],presets:[]};
 else if(path==='/tai/activity/list')body={entries:[]};
 else if(path==='/tai/activity/status')body={entries:0,byEffect:{},retention:'forever'};
 else if(path==='/tai/native/receipts')body={receipts:[]};
 else if(path==='/tai/native/consent')body={capabilities:[]};
 else if(path==='/tai/native/status')body={apps:{voice:{state:'stopped'},senses:{state:'stopped'}},mode:'fixture',build:{voice:{bundle:'LocAI Voice.app',freshness:'fresh'},senses:{bundle:'LocAI Senses.app',freshness:'fresh'}}};
 else if(path==='/tai/local/status')body={state:'stopped',health:{features:{}},restarts:[],cancels:[]};
 return Response.json(body);
};

import TaiAppHost from '../../../src/components/TaiAppHost';
import { TestLab } from '../../../src/pages/TestLab';
import { StudioPageHeader } from '../../../src/components/StudioRail';
import { TipsSlotProvider } from '../../../src/components/TipsSlot';
import { idbPutStrict } from '../../../src/utils/idb';
import { saveTaiTranscript } from '../../../src/utils/tai/transcriptStore';
import { setFixtureTransports, saveTaiTransportPreference } from '../../../src/utils/tai/voicePrefs';
import { setRemotePresence } from '../../../src/utils/tai/remote/remotePresence';
import { SENSES } from '../../../src/utils/tai/senses/capabilities';
const entries=Array.from({length:8},(_,i)=>({id:`fixture-action-${i}`,createdAt:now-i*60000,capabilityId:'sense.calendar.create',title:`Calendar planning check ${i+1}`,method:'native',effect:'create',status:'ran',reason:'Created through the governed preview',why:{turnId:`fixture-turn-${i}`,sessionId:'fixture',paraphrase:'Owner-approved calendar planning check.',requestedBy:'owner'},where:{app:'Calendar',shortcut:null,module:'calendar'},approval:{policy:'per-use',by:'owner',at:now,what:'Exact event preview'},inputs:'LocAI UI qualification · disposable fixture only',verification:{spec:'calendar-readback',channel:'native'},duplicateKey:null,undo:{kind:'manual',instructions:'Fixture only; no real calendar event exists.'},money:null,globalLedgerRefs:[],outcome:'verified',outcomeReason:'Fixture readback matched',evidenceRefs:['fixture-calendar-readback'],events:[]}));
let consentOn=false;
view.pending.push({id:'fixture-approval',runId:'fixture-run',triggerId:trigger.id,capabilityId:'sense.calendar.delete-created',title:'Delete a fixture event',effect:'delete',args:{eventId:'fixture-owned-event'},summary:'Disposable qualification fixture',fields:[{label:'Event',value:'Fixture event only'}],status:'waiting',at:now,expiresAt:Date.now()+600000} as never);
const requests:Array<{path:string;method:string}>=[];
(window as any).acceptanceRequests=requests;
window.fetch=async(input,init)=>{
 const path=String(input).replace('/launcher','').split('?')[0];requests.push({path,method:init?.method||'GET'});
 if(path==='/tai/native/capabilities')return Response.json({apps:{voice:{state:'stopped',modules:[]},senses:{state:'ready',modules:SENSES.map(s=>({id:s.module,version:'fixture',readiness:'ready',permission:'fixture-not-hardware'}))}}});
 if(path==='/tai/native/consent')return Response.json({capabilities:SENSES.map(s=>({id:s.consent,kind:['calendar-create','screen-capture','camera'].includes(s.id)?'per-use':'standing',armed:consentOn,canStand:true})),log:[]});
 if(path==='/tai/remote/state')return Response.json({enabled:false,listening:false,port:8891,ownerLogin:null,lookSenses:false,devices:[],killedAt:null,pairing:{active:false},relayOnline:true,loadError:null});
 if(path==='/tai/remote/inbox'||path==='/tai/remote/stop')return Response.json({enabled:false,item:null,seq:0});
 if(path==='/tai/activity/list')return Response.json({entries});
 if(path==='/tai/activity/status')return Response.json({entries:entries.length,byEffect:{create:entries.length},retention:'forever'});
 if(path==='/tai/triggers/pending/claim'){const body=JSON.parse(String(init?.body||'{}'));const pending=view.pending[0] as any;pending.status=body.decision==='declined'?'declined':'claimed';return Response.json({ok:true,pending});}
 if(path==='/tai/activity/append'){const body=JSON.parse(String(init?.body||'{}'));return Response.json({entry:body.entry});}
 if(path==='/tai/triggers/save'){const draft=JSON.parse(String(init?.body||'{}'));const t={...trigger,...draft,id:draft.id||'fixture-created'};view.triggers.push(t);return Response.json({...view});}
 if(path==='/tai/triggers/run-now'){const body=JSON.parse(String(init?.body||'{}'));view.runs.unshift({...view.runs[0],id:'fixture-running',triggerId:body.id,status:'running',summary:'Running in fixture'} as never);setTimeout(()=>{view.runs[0].status='done';view.runs[0].summary='Fixture reminder completed';},300);return Response.json({...view});}
 if(path==='/tai/native/consent/arm'){consentOn=true;return Response.json({ok:true});}
 if(path==='/tai/native/consent/disarm'){consentOn=false;return Response.json({ok:true});}
 return baseFetch(input,init);
};
(window as any).acceptanceRemote=setRemotePresence;
setFixtureTransports(true);saveTaiTransportPreference('fixture');
for(let i=0;i<3;i++){let session=newTaiSession({sessionId:`ui-conversation-${i}`,mode:'text',at:now-i*1000});session=reduceTaiSession(session,{type:'user.typed',turnId:`fixture-user-${i}`,text:['Review my automation settings','Plan the afternoon','Inspect voice readiness'][i],at:now-i*1000,epoch:0});await saveTaiTranscript(session);}
await idbPutStrict('test-lab:experiments:v1' ,JSON.stringify([{id:'tai-companion',status:'experiment',note:'',updatedAt:0}]));
localStorage.setItem('test-lab:view:v1',new URLSearchParams(location.search).get('view')||'tai-voice');
function QualificationShell(){const [rail,setRail]=useState<HTMLElement|null>(null);return <TipsSlotProvider activePage="hub-test-lab"><div className="app-shell" data-ui="studio" data-page="hub-test-lab" data-workspace="fill" data-rail="on">
<header className="topbar" style={{gridColumn:'1/-1'}}>LocAI Studio · production Test Lab / synthetic launcher facts</header>
<aside className="sidebar" aria-label="Workspace navigation"><strong>LocAI</strong><p>Test Lab</p><p>Source qualification</p></aside>
<main className="main-content"><StudioPageHeader space="LocAI" page="Test Lab"/><div data-page-mount="hub-test-lab" aria-hidden="false"><TestLab active hostedTai settingsRailEl={rail} onNavigate={async()=>{}}/></div></main>
<aside ref={setRail} className="acceptance-inspector" data-tai-avoid aria-label="Right inspector" style={{padding:18,borderLeft:'1px solid var(--border)'}}><h3>TAI session</h3><p>Synthetic launcher data. No hardware or provider access.</p></aside>
<TaiAppHost route="hub-test-lab" space="hub" companion={{webgl:false}} onNavigate={async()=>{}}/></div></TipsSlotProvider>;}
createRoot(document.getElementById('root')!).render(<QualificationShell/>);
