import '../support/setup';
import {strict as assert} from 'node:assert';
import {IDBObjectStore} from 'fake-indexeddb';
import {idbPutStrict,idbGetStrict} from '../../src/utils/idb';
import {hydrateBudgets,economicSnapshot,forgetBudgetProjection,admitBudgetRequest,flushBudgetWrites,type EconomicRequest} from '../../src/utils/durableBudget';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'v6842.r1.wallet_hydration',id:'r1.wallet.valid_readonly_legacy_atomic_reload_and_cross_tab',evidence:'production-behavior',sourceRef:'hydrateBudgets → strict readonly snapshot / atomic migration; real IndexedDB substrate'},async()=>{
 const ref={id:'r1-valid',ceilingUsd:5},key='budget:'+ref.id;
 const state={schema:1,id:ref.id,version:7,ceilingUsd:5,migrationId:'old-preserved',migratedKnownUsd:1,requests:{}};
 await idbPutStrict(key,JSON.stringify(state));const original=await idbGetStrict(key);let writes=0;const put=IDBObjectStore.prototype.put;
 IDBObjectStore.prototype.put=function(value:any,key?:IDBValidKey){if(String(key).startsWith('budget:'))writes++;return put.call(this,value,key!);};
 try{
  for(let n=0;n<10;n++){forgetBudgetProjection();await hydrateBudgets([ref]);assert.equal(economicSnapshot(ref).version,7);assert.equal(economicSnapshot(ref).settledKnownUsd,1);}
  assert.equal(writes,0);assert.equal(await idbGetStrict(key),original,'valid unchanged wallet bytes never rewritten');
  const unknown:EconomicRequest={id:'cross-tab-request',actionId:'external',stage:'worker',provider:'gpt',model:'fixture',state:'unresolved',knownUsd:0,reservedUsd:0,createdAt:1,updatedAt:1,exposure:{amountUsd:null,basis:'Unknown billing retained',classification:'unknown',components:['provider usage'],stage:'worker',at:1,requestId:'cross-tab-request',provider:'gpt',model:'fixture'}};
  await idbPutStrict(key,JSON.stringify({...state,version:8,requests:{[unknown.id]:unknown}}));writes=0;
  await hydrateBudgets([ref]);assert.equal(economicSnapshot(ref).version,8);assert.equal(economicSnapshot(ref).blockingUnresolvedCount,1);assert.equal(writes,0,'fresh cross-tab snapshot without write');
  const changed={...ref,ceilingUsd:6};await hydrateBudgets([changed]);assert.equal(writes,1);const latest=JSON.parse(String(await idbGetStrict(key)));assert.equal(latest.ceilingUsd,6);assert.equal(latest.version,8);assert.deepEqual(latest.requests[unknown.id],unknown,'changed ceiling preserves latest request/version');
  await assert.rejects(admitBudgetRequest([changed],{...unknown,id:'new',state:'reserved'},(_ref,snapshot)=>{assert.equal(snapshot.blockingUnresolvedCount,1);throw Error('Unknown exposure blocks this fixture');}),/Unknown exposure blocks/);
  const legacy={id:'r1-legacy',ceilingUsd:2,committedUsd:.3,legacyUnresolved:true};await hydrateBudgets([legacy]);const raw=await idbGetStrict('budget:'+legacy.id);assert.ok(raw);assert.equal(economicSnapshot(legacy).settledKnownUsd,.3);assert.equal(economicSnapshot(legacy).unresolvedCount,1);const written=writes;await hydrateBudgets([legacy]);assert.equal(writes,written);assert.equal(await idbGetStrict('budget:'+legacy.id),raw);
  await idbPutStrict('budget:unsupported','{"schema":9,"id":"unsupported","requests":{}}');await assert.rejects(hydrateBudgets([{id:'unsupported',ceilingUsd:0}]),/Unsupported durable budget/);assert.equal(await idbGetStrict('budget:unsupported'),'{"schema":9,"id":"unsupported","requests":{}}');
  await flushBudgetWrites();
 }finally{IDBObjectStore.prototype.put=put;}
});
finishEvidenceSuite('Wallet hydration only; admission, Unknown exposure and atomic migration preserved');
