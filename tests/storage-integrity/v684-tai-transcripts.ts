import '../support/setup';
import { strict as assert } from 'node:assert';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import { newTaiSession, reduceTaiSession } from '../../src/utils/tai/sessionProtocol';
import { saveTaiTranscript, loadTaiTranscript, taiHistoryIndex, setTaiHistoryPreferences, deleteTaiTranscripts, reviewTaiTranscript, taiTranscriptRecord, createTaiTranscriptRecorder } from '../../src/utils/tai/transcriptStore';
import { taiTranscriptJson, taiTranscriptMarkdown } from '../../src/utils/tai/transcriptExport';
import { idbGetStrict, idbAtomicUpdate, __forceIdbOpenNullForTests, __resetIdbOpenForTests } from '../../src/utils/idb';
let network=0;globalThis.fetch=(async(url?:unknown)=>{if(!String(url).startsWith('/launcher/tai/use/'))network++;throw Error('No network');}) as typeof fetch; // v6.8.8.9 s2 (rule 19, F1): saving a conversation reads its paid spend, which reads the launcher's own rows once (/launcher/tai/use/paid/rows, loopback, numbers): that is not a network call
const at=Date.parse('2026-10-14T12:00:00Z');
let s=newTaiSession({sessionId:'persist-qwen-1',mode:'qwen-local',at,epoch:1});
const emit=(e:any)=>{s=reduceTaiSession(s,{...e,epoch:1,at:at+100});};
emit({type:'user.typed',turnId:'typed-1',text:'Speak an answer.'});emit({type:'response.started',responseId:'response-1',source:'qwen-local',model:{requested:'Qwen',resolved:'Qwen'},speechSource:'apple-native'});
emit({type:'response.generated',responseId:'response-1',text:'This was generated but only partly heard.',cumulative:true});emit({type:'playback.started',responseId:'response-1'});emit({type:'playback.progress',responseId:'response-1',heardText:'This was',heardMs:100,basis:'synthesizer-reported-range'});
await provesAsync({claim:['v684.e03','v684.e04'],id:'v684.history.actual_text_delivery_provenance_reload_export',evidence:'production-behavior',sourceRef:'Shared session reducer → strict existing IndexedDB → historical review / Markdown+JSON export'},async()=>{
  await idbAtomicUpdate(['budget:historical-fixture','governor:historical-fixture'],()=>({'budget:historical-fixture':'frozen-money','governor:historical-fixture':'frozen-governor'}));
  assert.equal(await saveTaiTranscript({...s,rawMicAudio:'must-not-persist',ephemeralToken:'must-not-persist',resumeHandle:'must-not-persist'} as never,at+200),true);
  const r=(await loadTaiTranscript(s.sessionId))!;assert.equal(r.session.turns[0].role==='user'&&r.session.turns[0].text,'Speak an answer.');
  const a=r.session.turns[1];assert.equal(a.role,'assistant');if(a.role==='assistant'){assert.equal(a.generatedText,'This was generated but only partly heard.');assert.equal(a.heardText,'This was');assert.equal(a.delivery,'playing');assert.equal(a.heardBasis,'synthesizer-reported-range');assert.equal(a.speechSource,'apple-native');}
  const reviewed=reviewTaiTranscript(r);assert.equal(reviewed.state,'stopped');assert.equal(reviewed.captureActive,false);assert.equal(reviewed.turns[1].role==='assistant'&&reviewed.turns[1].delivery,'interrupted');
  assert.equal(r.session.state,'speaking','review cannot rewrite recorded facts');
  const json=taiTranscriptJson(r),md=taiTranscriptMarkdown(r);assert.doesNotMatch(json,/must-not-persist|rawMicAudio|ephemeralToken|resumeHandle/);assert.equal(JSON.parse(json).record.rawAudioPersisted,false);
  assert.match(md,/Generated text \(may not have been heard\)/);assert.match(md,/Reported heard\/shown text/);assert.match(md,/synthesizer-reported-range/);assert.match(md,/Speak an answer/);assert.match(md,/Raw audio retained: no/);
  assert.equal(network,0);
});
await provesAsync({claim:'v684.e03',id:'v684.history.retention_atomic_delete_no_resurrection_no_financial_mutation',evidence:'production-behavior',sourceRef:'Existing IDB atomic index/record changes, explicit retention/tombstones'},async()=>{
  await setTaiHistoryPreferences({maxSessions:10,maxAgeDays:30},at+200);
  for(let i=0;i<12;i++)await saveTaiTranscript({...s,sessionId:'persist-'+i},at+300+i);
  const index=await taiHistoryIndex();assert.equal(index.entries.length,10);assert.equal(await loadTaiTranscript('persist-0'),null);
  assert.equal(await idbGetStrict('tai:transcript:persist-0'),undefined,'index and record expire in one transaction');
  await deleteTaiTranscripts(['persist-11']);assert.equal(await saveTaiTranscript({...s,sessionId:'persist-11'},at+500),false);assert.equal(await loadTaiTranscript('persist-11'),null,'late playback snapshot cannot restore an owner-deleted record');
  await setTaiHistoryPreferences({enabled:false},at+500);assert.equal(await saveTaiTranscript({...s,sessionId:'disabled-session'},at+600),false);assert.equal(await loadTaiTranscript('disabled-session'),null);
  assert.equal(await idbGetStrict('budget:historical-fixture'),'frozen-money');assert.equal(await idbGetStrict('governor:historical-fixture'),'frozen-governor');
  await setTaiHistoryPreferences({enabled:true,maxAgeDays:7},at+8*86400000);assert.equal((await taiHistoryIndex()).entries.length,0);
  await assert.rejects(()=>setTaiHistoryPreferences({maxSessions:0} as never),/Invalid/);
});
await provesAsync({claim:['v684.e03','v684.e04'],id:'v684.history.strict_failures_and_terminal_flush',evidence:'production-behavior',sourceRef:'Host observer terminal flush / strict storage failure; complete record projection'},async()=>{
  const status:string[]=[];const recorder=createTaiTranscriptRecorder(x=>status.push(x));
  emit({type:'interruption.detected',cause:'user-speech'});emit({type:'session.stopped',reason:'owner stop'});
  recorder.observe({type:'session.stopped',epoch:1,at,reason:'owner stop'},s);await recorder.flush();
  const record=(await loadTaiTranscript(s.sessionId))!;assert.equal(record.session.state,'stopped');assert.equal(record.session.turns[1].role==='assistant'&&record.session.turns[1].heardText,'This was');
  __forceIdbOpenNullForTests();await assert.rejects(()=>saveTaiTranscript({...s,sessionId:'must-not-claim-saved'}),/storage is unavailable/i);__resetIdbOpenForTests();
  const huge={...s,turns:[{...s.turns[1],generatedText:'x'.repeat(8*1024*1024)}]} as typeof s;await assert.rejects(()=>saveTaiTranscript(huge),/8 MB/);
  assert.ok(status.some(x=>x.includes('saved locally')));assert.equal(taiTranscriptRecord(s).rawAudioPersisted,false);recorder.dispose();assert.equal(network,0);
});
await provesAsync({claim:'v684.e03',id:'v684.history.continuous_stream_has_periodic_durable_checkpoints',evidence:'production-behavior',sourceRef:'Host recorder while real reducer deltas keep arriving → strict IndexedDB before terminal event'},async()=>{
  let live=newTaiSession({sessionId:'continuous-stream-proof',mode:'qwen-text',at:Date.now(),epoch:8});
  live=reduceTaiSession(live,{type:'user.typed',epoch:8,at:Date.now(),turnId:'continuous-user',text:'Keep a durable incomplete stream.'});
  live=reduceTaiSession(live,{type:'response.started',epoch:8,at:Date.now(),responseId:'continuous-response',source:'qwen-local',speechSource:'none'});
  const recorder=createTaiTranscriptRecorder();
  try {
    for(let i=0;i<20;i++) {
      const event={type:'response.generated' as const,epoch:8,at:Date.now(),responseId:'continuous-response',text:'chunk ',cumulative:false};
      live=reduceTaiSession(live,event);recorder.observe(event,live);await new Promise(r=>setTimeout(r,20));
    }
    const retained=await loadTaiTranscript(live.sessionId);
    assert.ok(retained,'a continuous token stream must be durable before its terminal event or quiet period');
    assert.equal(retained.session.state,'responding');
    assert.ok(retained.session.turns[1].role==='assistant'&&retained.session.turns[1].generatedText.length>0);
    assert.equal(reviewTaiTranscript(retained).turns[1].role==='assistant'&&reviewTaiTranscript(retained).turns[1].delivery,'cancelled','unheard generated output remains unconfirmed after reload');
  } finally {await recorder.flush();recorder.dispose();}
});

finishEvidenceSuite('v6.8.4 TAI text archive/retention/export on real strict IndexedDB path; no raw audio, financial mutation, provider or automatic replay');
