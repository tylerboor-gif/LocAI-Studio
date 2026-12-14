// Bounded Stage 3 corrective: real durable store + dispatcher, fake capability side effects, no owner credentials.
import '../support/setup';
import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { createRemoteTai } from '../../scripts/remote/remote-tai.mjs';
import { request } from 'node:http';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
import * as api from '../../src/utils/tai/triggers/client';
import { decideTriggerPending } from '../../src/utils/tai/triggers/approvals';
import { dispatchCapability, registerCapabilityExecutor, setDispatchInputsForTests, resetDispatcherForTests, setDuplicateGuard } from '../../src/utils/tai/capabilities/dispatch';
import { declaredCapability } from '../../src/utils/tai/capabilities/declared';
import { loadShortcutPrefs } from '../../src/utils/tai/shortcutPrefs';
import { loadCloudPrefs } from '../../src/utils/tai/cloudPrefs';
import { withActionTruth } from '../../src/utils/tai/capabilities/actionTruth';
import { setActionState, resetActionStatesForTests } from '../../src/utils/tai/capabilities/actionState';
import { bindTurnOrigin } from '../../src/utils/tai/origin/turnOrigin';
const C = { claim: 'v6863.g_triggers', evidence: ['production-behavior'] as const, sourceRef: 'triggers store → approvals → governed dispatcher' };
let clock = Date.now();
const dir = mkdtempSync('/tmp/locai-corrective-authority-');
let store = createTriggers({ dir, now: () => clock, autoTick: false });
const shim = (s: { handleLocal: Function }) => async (input: RequestInfo | URL, init?: RequestInit) => {
  let code=404, body: unknown; await s.handleLocal(new URL(String(input).replace('/launcher','http://fixture.invalid')), {method:init?.method??'GET'}, (c:number,b:unknown)=>{code=c;body=b;},async()=>({body:JSON.parse(String(init?.body??'{}'))}));
  return new Response(JSON.stringify(body),{status:code});
};
api.setTriggersTransportForTests(shim(store));
const call = async (p:string,b?:unknown) => {const r=await shim(store)(`/launcher/tai/triggers/${p}`,b?{method:'POST',body:JSON.stringify(b)}:{}); return {code:r.status,...await r.json()};};
resetDispatcherForTests();
setDispatchInputsForTests(()=>({asOf:Date.now(),native:{apps:{senses:{state:'ready',modules:[{id:'calendar',version:'1',operations:['create','deleteCreated'],readiness:'ready',permission:{calendar:'granted'}}]}}} as never,consent:{capabilities:[]},shortcuts:loadShortcutPrefs(),cloud:loadCloudPrefs(),reserved:{},navigator:true}));
let writes=0;
registerCapabilityExecutor(declaredCapability('sense.calendar.delete-created')!.binding.handler!,async()=>{writes++;return {value:{deleted:true}};});
const pending = async (name='fixture') => {
  const v=await api.saveTrigger({name,kind:'external',enabled:true,action:{kind:'capability',capabilityId:'sense.calendar.delete-created',args:{eventId:'test-only'}}});
  const t=v.triggers.find(x=>x.name===name)!; await api.runTriggerNow(t.id); const {run}=await api.nextTriggerRun(0);
  const p=await api.fileTriggerPending({runId:run!.id,capabilityId:'sense.calendar.delete-created',title:'Delete test',effect:'delete',args:{eventId:'test-only'},summary:'Delete fixture',fields:[{label:'Event',value:'test-only'}]});
  await api.postTriggerOutcome({runId:run!.id,status:'waiting-approval',summary:'Waiting',actions:[{capabilityId:'sense.calendar.delete-created',title:'Delete test',state:'refused'}]});
  return {p:p.id,t:t.id,run:run!.id};
};
await provesAsync({...C,claim:['v6863.g_triggers','v6863.f0_action_authority'],id:'corrective.approval_claim_atomic_and_stale_no_dispatch'},async()=>{
 const {p}=await pending(); const before=writes;
 const rs=await Promise.allSettled([decideTriggerPending(p,true),decideTriggerPending(p,true)]);
 assert.equal(rs.filter(r=>r.status==='fulfilled').length,1); assert.equal(writes,before+1);
 await assert.rejects(decideTriggerPending(p,true),/no longer waiting/); assert.equal(writes,before+1);
 const expired=await pending('expired'); clock+=24*3600_000+1;
 await assert.rejects(decideTriggerPending(expired.p,true),/no longer waiting/); assert.equal(writes,before+1);
 const view=await api.triggersView();assert.equal(view.runs.find(r=>r.id===expired.run)!.status,'expired');
});
await provesAsync({...C,id:'corrective.decline_sync_restart_and_latest_run'},async()=>{
 const {p,t,run}=await pending('decline'); const before=writes;
 await decideTriggerPending(p,false); let v=await api.triggersView();
 assert.equal(v.pending.find(x=>x.id===p)!.status,'declined'); assert.equal(v.runs.find(r=>r.id===run)!.status,'declined');assert.equal(v.triggers.find(x=>x.id===t)!.lastRun!.status,'declined');assert.equal(writes,before);
 store=createTriggers({dir,now:()=>clock,autoTick:false}); api.setTriggersTransportForTests(shim(store));v=await api.triggersView();assert.equal(v.runs.find(r=>r.id===run)!.status,'declined');
 // Two decisions on the same item cannot change an already-declined durable outcome.
 await assert.rejects(decideTriggerPending(p,true),/no longer waiting/);
});
await provesAsync({...C,id:'corrective.pause_cancel_claimed_and_queued_work'},async()=>{
 const {p,t}=await pending('pause'); const claim=await api.claimTriggerPending(p,'approved');await api.enableTrigger(t,false);
 await assert.rejects(api.authorizeTriggerPending(p,claim.claim!),/cannot execute again/);
 await api.runTriggerNow(t);await api.enableTrigger(t,false);assert.equal((await api.nextTriggerRun(0)).run,null);
 const r=await api.runTriggerNow(t);const picked=await api.nextTriggerRun(0);assert.equal(picked.run!.id,r.runId,'explicit owner Run now on a paused trigger still works');
 await api.enableTrigger(t,false);await assert.rejects(api.validateTriggerRun(r.runId),/paused/);
 await api.postTriggerOutcome({runId:r.runId,status:'failed',summary:'Cancelled before dispatch',actions:[]});
});
await provesAsync({...C,claim:['v6863.a01_dispatcher_queue','v6863.d_remote_tai','v6863.g_triggers'],id:'corrective.expiry_after_queue_and_duplicate_guard'},async()=>{
 const {p}=await pending('race');let release!:()=>void,entered!:()=>void;
 const reached=new Promise<void>(r=>entered=r);let asks=0;setDuplicateGuard(async()=>{if(++asks<2)return null;/* v6.8.8.8 s10Z (F6): the first ask is before the card; the race is the second, before execution */entered();await new Promise<void>(r=>release=r);return null;});
 // Delete has no duplicate key; create uses the duplicate guard, so exercise remote origin revalidation on that path.
 let permitted=true;bindTurnOrigin('revoked-race',{kind:'remote',deviceId:'test',deviceName:'fixture',lookSenses:false,approve:async()=>({approved:true}),validate:async()=>{if(!permitted)throw new Error('revoked at dispatch');}});
 registerCapabilityExecutor(declaredCapability('sense.calendar.create')!.binding.handler!,async()=>{writes++;return {value:{created:true}};});
 const before=writes;const work=dispatchCapability({id:'sense.calendar.create',args:{title:'fixture',start:'2026-11-10T10:00:00Z',end:'2026-11-10T10:05:00Z'},turnId:'revoked-race',requestedBy:'owner-intent'});
 await reached;permitted=false;release();assert.equal((await work).status,'refused');assert.equal(writes,before);setDuplicateGuard(null);
 // A claim's two-minute dispatch lifetime cannot be extended by a late client.
 const claim=await api.claimTriggerPending(p,'approved');clock+=120001;await assert.rejects(api.authorizeTriggerPending(p,claim.claim!),/cannot execute again/);
});
await provesAsync({...C,id:'corrective.failed_and_restart_unknown_never_retry'},async()=>{
 const {p,run}=await pending('execution-fails');const before=writes;
 registerCapabilityExecutor(declaredCapability('sense.calendar.delete-created')!.binding.handler!,async()=>{throw new Error('fixture write failed');});
 await decideTriggerPending(p,true);let v=await api.triggersView();assert.equal(v.runs.find(r=>r.id===run)!.status,'failed');assert.equal(writes,before);
 const x=await pending('lost-after-dispatch');const claim=await api.claimTriggerPending(x.p,'approved');await api.authorizeTriggerPending(x.p,claim.claim!);
 store=createTriggers({dir,now:()=>clock,autoTick:false});api.setTriggersTransportForTests(shim(store));v=await api.triggersView();
 assert.equal(v.pending.find(p=>p.id===x.p)!.status,'unknown');assert.equal(v.runs.find(r=>r.id===x.run)!.status,'unknown');await assert.rejects(decideTriggerPending(x.p,true),/no longer waiting/);
 registerCapabilityExecutor(declaredCapability('sense.calendar.delete-created')!.binding.handler!,async()=>{writes++;return {value:{deleted:true}};});
});
await provesAsync({...C,claim:'v6863.f0_action_authority',id:'corrective.failed_unknown_and_cancelled_are_not_success_evidence'},async()=>{
 const responder=withActionTruth({respond:async()=>"I've added the event.",source:'qwen-local',streaming:false} as never);
 for(const state of ['executing','unknown','failed','refused'] as const){resetActionStatesForTests();setActionState({turnId:'truth',capabilityId:'sense.calendar.create',title:'Calendar',state});assert.match(await responder.respond('test',{currentTurnId:'truth',turnIndex:1} as never),/Correction:/);}
 resetActionStatesForTests();setActionState({turnId:'truth',capabilityId:'memory.remember',title:'Memory',state:'verified'});assert.match(await responder.respond('test',{currentTurnId:'truth',turnIndex:1} as never),/Correction:/,'unrelated verified action is not calendar evidence');
});
await provesAsync({...C,claim:'v6863.f0_action_authority',id:'corrective.streamed_unsupported_claim_never_reaches_output'},async()=>{
 resetActionStatesForTests();let output='';const responder=withActionTruth({source:'qwen-local',streaming:true,respond:async(_t:string,c:any)=>{c.onText("I've ");c.onText('added the event. ');return "I've added the event. ";}} as never);
 const result=await responder.respond('test',{turnIndex:1,currentTurnId:'no-action',onText:(d:string)=>output+=d});assert.doesNotMatch(output,/I.ve added/);assert.match(result,/Correction:/);
});
await provesAsync({...C,claim:['v6863.d_remote_tai','v6863.g_triggers'],id:'corrective.revoked_remote_queue_and_external_run'},async()=>{
 const ext=await api.saveTrigger({name:'remote fixture',kind:'external',enabled:true,action:{kind:'capability',capabilityId:'sense.calendar.delete-created',args:{eventId:'test-only'}}});const extId=ext.triggers.find(t=>t.name==='remote fixture')!.id;
 const port=35000+Math.floor(Math.random()*5000);const remote=createRemoteTai({dir:mkdtempSync('/tmp/locai-corrective-remote-'),port,triggers:store});
 const f=shim(remote),local=async(p:string,b?:unknown)=>{const r=await f('/launcher/tai/remote/'+p,b?{method:'POST',body:JSON.stringify(b)}:{});return r.json();};
 try {
 await local('settings',{ownerLogin:'owner@example.invalid'});await local('settings',{enabled:true});
 const {code}=await local('pair/start',{});
 const http=(path:string,b:unknown,token?:string)=>new Promise<any>((resolve,reject)=>{const data=JSON.stringify(b);const q=request({host:'127.0.0.1',port,path,method:'POST',headers:{Host:'fixture.ts.net','Tailscale-User-Login':'owner@example.invalid','Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})}},res=>{let out='';res.on('data',c=>out+=c);res.on('end',()=>resolve(JSON.parse(out)));});q.on('error',reject);q.end(data);});
 const pair=await http('/remote/api/pair',{code,name:'test only'});await local('inbox?wait=0');
 await http('/remote/api/turn',{text:'test only'},pair.token);await http('/remote/api/trigger',{trigger:extId},pair.token);
 const external=await api.nextTriggerRun(0);assert.equal(external.run!.triggerId,extId);const approval=await api.fileTriggerPending({runId:external.run!.id,capabilityId:'sense.calendar.delete-created',title:'Delete test',effect:'delete',args:{eventId:'test-only'},summary:'Test only',fields:[]});await api.postTriggerOutcome({runId:external.run!.id,status:'waiting-approval',summary:'Waiting',actions:[]});
 await local('devices/revoke',{id:pair.device.id});
 assert.equal((await api.triggersView()).runs.find(r=>r.triggerId===extId)!.status,'cancelled');assert.equal((await api.triggersView()).pending.find(p=>p.id===approval.id)!.status,'cancelled');await assert.rejects(decideTriggerPending(approval.id,true),/no longer waiting/);
 assert.equal((await local('inbox?wait=0')).item,null,'revoked queued turn never handed to relay');
 }finally{await remote.shutdown();}
});
finishEvidenceSuite('Stage 3 corrective authority: store/dispatcher regressions passed; hardware acceptance pending.');
