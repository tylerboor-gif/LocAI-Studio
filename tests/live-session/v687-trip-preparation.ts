import '../support/setup';
import assert from 'node:assert/strict';
import { setNativeTransportForTests } from '../../src/utils/tai/nativeClient';
import { createTripDraft, readTripEvidence, validateTripSearch } from '../../src/utils/tai/hands/tripPreparation';
import { DUMMY_PARKING, HandsPilot, applyHandsOwnerUtterance } from '../../src/utils/tai/hands/pilot';
import { projectHandsTask, withHandsTaskContext } from '../../src/utils/tai/hands/taskContext';
import { cloudSafeHistory } from '../../src/utils/tai/sourcePolicy';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
/* v6.8.8.5 session 5: no calendar date is written in this file but one. Every instant is an offset from that one fixed constant (the window start, T0), so the
   relations it protects are explicit: the window is 10 days (the limit is 21), the arrival and the calendar event are inside it, the departure is after
   the arrival, and the too-long window is one millisecond over 21 days. `NOW` is the clock the code under test is given where it takes one. */
const T0 = Date.parse('2027-01-10T00:00:00-05:00'), DAY = 86_400_000, HOUR = 3_600_000;
const NOW = T0 + 36 * HOUR;
const at = (ms: number) => new Date(ms).toISOString();
const WINDOW = { start: at(T0), end: at(T0 + 10 * DAY) };
const ARRIVAL = T0 + 2 * DAY + 8 * HOUR, DEPARTURE = T0 + 5 * DAY + 18 * HOUR;
const search = {...WINDOW,accountId:'acct:trip-one',sender:'airline',subject:'trip'};
const terms = {...DUMMY_PARKING,arrival:at(ARRIVAL),departure:at(DEPARTURE)};
const proof={claim:undefined as never,evidence:'production-behavior' as const,sourceRef:'tripPreparation → bounded existing Calendar/Mail readers → owner-reviewed draft in existing HandsTask'};
await provesAsync({...proof,id:'v687.trip.bounded_account_search_and_incomplete_sources'},async()=>{
 const calls:any[]=[];
 setNativeTransportForTests(async(_url,init)=>{const b=JSON.parse(String(init?.body));calls.push(b);const result=b.module==='calendar'?{events:[{eventId:'event-one',title:'Flight',start:at(ARRIVAL),end:at(ARRIVAL+2*HOUR),location:'RDU',allDay:false,calendar:'Travel'}]}:{coverage:'partial',windowExhausted:true,messages:[{ref:'trip-one/101',accountId:'acct:trip-one',account:'Trip',subject:'Trip fixture',from:'airline',unread:false}],accountIds:['acct:trip-one'],accountResults:[{accountId:'acct:trip-one',status:'ok',kind:'icloud',name:'Trip'}]};return new Response(JSON.stringify({t:'result',result,receipt:{ms:1}})+'\n');});
 try{
  const e=await readTripEvidence(search,new AbortController().signal);assert.equal(e.calendar.state,'read');assert.equal(e.mail.state,'partial');assert.match(e.questions.join(' '),/incomplete/);
  const mail=calls.find(c=>c.module==='mail');assert.deepEqual(mail.args.accounts,['acct:trip-one']);assert.equal(mail.args.limit,10);assert.equal(mail.args.mode,'search');assert.ok(mail.args.since&&mail.args.until);assert.equal(calls.find(c=>c.module==='calendar').args.limit,20);
  assert.ok(ARRIVAL>T0&&ARRIVAL<T0+10*DAY&&DEPARTURE>ARRIVAL&&DEPARTURE<T0+10*DAY,'the fixture\'s arrival and departure are inside the window');assert.doesNotThrow(()=>validateTripSearch({...search,end:at(T0+21*DAY)}),'a window of exactly 21 days is the longest allowed');assert.throws(()=>validateTripSearch({...search,end:at(T0+21*DAY+1)}),/up to 21 days/,'one millisecond more is too long');assert.throws(()=>validateTripSearch({...search,end:at(T0)}),/up to 21 days/,'an empty window is refused');assert.throws(()=>validateTripSearch({...search,sender:'',subject:''}));assert.throws(()=>validateTripSearch({...search,accountId:'all'}));
  const d=createTripDraft(terms,e,true,NOW);assert.equal(d.refs.length,2);assert.equal((d as any).messages,undefined,'source bodies/headers are not persisted in the task draft');
  assert.throws(()=>createTripDraft(terms,e,false,NOW),/Review/);assert.throws(()=>createTripDraft({...terms,feesMinor:terms.amountMinor+1},e,true,NOW),/fees/);assert.throws(()=>createTripDraft({...terms,timezone:'invalid-zone'},e,true,NOW),/timezone/);
 }finally{setNativeTransportForTests(null);}
});
await provesAsync({...proof,id:'v687.trip.wrong_account_is_excluded_and_failure_is_not_no_trip'},async()=>{
 setNativeTransportForTests(async(_url,init)=>{const b=JSON.parse(String(init?.body));return new Response(JSON.stringify(b.module==='calendar'?{t:'error',code:'denied',message:'denied'}:{t:'result',result:{coverage:'complete',messages:[{ref:'other/1',accountId:'acct:other'}],accountIds:['acct:other']},receipt:{ms:1}})+'\n');});
 try{const e=await readTripEvidence(search,new AbortController().signal);assert.equal(e.calendar.state,'unavailable');assert.equal(e.mail.state,'wrong-account');assert.equal(e.mail.messages.length,0);assert.equal(e.refs.length,0);assert.ok(e.questions.length>1);}finally{setNativeTransportForTests(null);}
});
await provesAsync({...proof,id:'v687.trip.saved_facts_revise_task_and_stay_local_across_profile_changes'},async()=>{
 let saved:string|undefined;
 const p=new HandsPilot({read:async()=>saved,write:async value=>{saved=value;},now:()=>NOW,execute:async()=>({id:'FAKE',terms}),observeOutcome:async()=>null});
 try{
  await p.open();await p.startSimulation('standard',true);await p.inspect('payment',DUMMY_PARKING);await p.propose();await p.approve(DUMMY_PARKING);const revision=p.snapshot()!.revision;
  const draft=createTripDraft(terms,{refs:[{kind:'mail',id:'trip-one/101',accountId:'acct:trip-one',observedAt:NOW}],questions:['Check source conflict']},true,NOW);
  await p.saveTripPreparation(draft);assert.equal(p.snapshot()!.revision,revision+1);assert.equal(p.snapshot()!.approval,null);assert.equal(p.snapshot()!.proposal,null);assert.equal(p.snapshot()!.observation,null);
  const oldRevision=p.snapshot()!.revision;await applyHandsOwnerUtterance('My friend said I need uncovered parking');assert.equal(p.snapshot()!.revision,oldRevision);
  await applyHandsOwnerUtterance('Actually, I need uncovered parking only.');assert.equal(p.snapshot()!.revision,oldRevision+1);assert.deepEqual(p.snapshot()!.constraints,[]);assert.equal(p.snapshot()!.approval,null);assert.equal(p.snapshot()!.phase,'paused');
  const projection=projectHandsTask(p.snapshot(),null)!;assert.match(projection.text,/ownerConfirmedTripFacts/);assert.match(projection.text,/Check source conflict/);
  const routes:any[]=[];const c=await withHandsTaskContext('Where were we with parking?',{turnIndex:1,onRoute:r=>routes.push(r)});c.onRoute?.({answeredBy:'apple',reason:'fixture'});assert.ok(routes[0].restrictedSources.includes('hands'));
  const sequence:string[]=[];const streaming=await withHandsTaskContext('What are you looking at?',{turnIndex:2,onRoute:r=>{if(r.restrictedSources?.includes('hands'))sequence.push('restricted');},onText:()=>sequence.push('text')},'qwen');streaming.onText?.('A task-derived partial answer');assert.deepEqual(sequence,['restricted','text'],'partial replies are restricted before their text is retained');
  const privateTurn={id:'reply',role:'assistant',text:'task-derived facts',restrictedSources:['hands']} as any;const filtered=cloudSafeHistory([privateTurn],{mail:true,contacts:true,reminders:true,shelf:true});assert.equal(filtered.history.length,0);assert.match(filtered.notice,/Hands task facts/);
  const reopened=new HandsPilot({read:async()=>saved,write:async value=>{saved=value;},now:()=>NOW,execute:async()=>({id:'NEVER',terms}),observeOutcome:async()=>null});await reopened.open();assert.equal(reopened.snapshot()!.tripPreparation!.terms.vehicle,terms.vehicle);assert.equal(reopened.snapshot()!.approval,null);reopened.dispose();
 }finally{p.dispose();}
});
finishEvidenceSuite('Bounded trip evidence, exact reviewed draft and local task continuity');
