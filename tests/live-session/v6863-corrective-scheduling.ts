import { strict as assert } from 'node:assert';
import { mkdtempSync } from 'node:fs';
import { createTriggers } from '../../scripts/tai-store/triggers.mjs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const C={claim:'v6863.g_triggers',evidence:'production-behavior' as const,sourceRef:'production strict schedule + live-window epoch / durable store'};
const due=new Date(2026,10,5,14,0).getTime();
async function setup(){let clock=due-120000;const dir=mkdtempSync('/tmp/locai-strict-schedule-');let store=createTriggers({dir,now:()=>clock,autoTick:false});
const call=async(path:string,body?:unknown)=>{let out:any;await store.handleLocal(new URL(`http://fixture/tai/triggers/${path}`),{method:body?'POST':'GET'},(code:number,b:unknown)=>out={code,...b as object},async()=>({body}));return out;};
const v=await call('save',{name:'strict fixture',kind:'schedule',schedule:{time:'14:00',days:[0,1,2,3,4,5,6]},enabled:true,action:{kind:'instruction',text:'test only'}});const id=v.triggers.find((t:any)=>t.name==='strict fixture').id;
return {call,id,get store(){return store;},set(t:number){clock=t;},restart(){store=createTriggers({dir,now:()=>clock,autoTick:false});}};}
await provesAsync({...C,id:'corrective.strict_skip_after_five_minute_launcher_outage'},async()=>{const f=await setup();f.set(due+5*60000);f.restart();let v=await f.call('');assert.equal(v.runs[0].status,'missed');assert.equal((await f.call('next?runnerId=reopened')).run,null);v=await f.call('');assert.equal(v.runs.length,1,'one missed record, never stacked');});
await provesAsync({...C,id:'corrective.strict_skip_window_absent_launcher_alive'},async()=>{const f=await setup();await f.call('runner',{id:'old-window'});f.set(due+1000);let v=await f.call('');assert.equal(v.runs[0].status,'missed');assert.equal((await f.call('next?runnerId=reopened')).run,null);});
await provesAsync({...C,id:'corrective.live_window_executes_once_and_reopen_cannot_take_queue'},async()=>{const f=await setup();for(let t=due-120000;t<=due+1000;t+=1000){f.set(t);f.store.runnerHeartbeat('live');}let v=await f.call('');assert.equal(v.runs[0].status,'queued');assert.equal((await f.call('next?runnerId=live')).run.status,'running');assert.equal((await f.call('next?runnerId=live')).run,null);
const g=await setup();for(let t=due-120000;t<=due+1000;t+=1000){g.set(t);g.store.runnerHeartbeat('closed');}v=await g.call('');assert.equal(v.runs[0].status,'queued');assert.equal((await g.call('next?runnerId=new-window')).run,null);assert.equal((await g.call('')).runs[0].status,'missed');});
finishEvidenceSuite('Owner-selected strict skip policy: +5 minute outages, window closure, live delivery and exactly-once pickup.');
