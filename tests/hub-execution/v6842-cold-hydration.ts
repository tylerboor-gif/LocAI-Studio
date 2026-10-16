import {beginHubStartupMetrics,hubStartupSample,finishHubStartupMetrics,getHubStartupMetrics} from '../../src/utils/hubStartupMetrics';
import '../support/setup';
import {strict as assert} from 'node:assert';
import {idbAtomicUpdate} from '../../src/utils/idb';
import {newJob,ensureJobsLoaded,getJobs,subscribeJobs,flushJobs} from '../../src/utils/hub';
import {hydrateBudgets,economicSnapshot} from '../../src/utils/durableBudget';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
globalThis.fetch=async()=>{throw Error('No provider/network');};
await provesAsync({claim:'v6842.hub_hydration',id:'v6842.hub.cold_wallet_readiness_then_noop_notifications',evidence:'production-behavior',sourceRef:'ensureJobsLoaded sequential strict hydration waves → projectJobEconomics; populated fake IndexedDB'},async()=>{
 const jobs=Array.from({length:35},(_,i)=>{const j=newJob('Cold fixture '+i,'','No execution');j.id='cold-fixture-'+i;return j;});
 const writes:Record<string,string>={'hub:jobs':JSON.stringify(jobs)};
 for(const j of jobs)writes['budget:hub:'+j.id+':job']=JSON.stringify({schema:1,id:'hub:'+j.id+':job',version:1,ceilingUsd:0,migratedKnownUsd:.25,migrationId:'retained',requests:{}});
 await idbAtomicUpdate(['hub:jobs'],()=>writes);let emits=0;
 const off=subscribeJobs(()=>{emits++;for(const j of getJobs())assert.equal(economicSnapshot({id:'hub:'+j.id+':job',ceilingUsd:0}).settledKnownUsd,.25,'no published job precedes complete strict wallet hydration');});
 const start=performance.now();await ensureJobsLoaded();await flushJobs();const elapsed=performance.now()-start,before=getJobs(),beforeEmits=emits;
 for(let n=0;n<10;n++)await hydrateBudgets([{id:'hub:'+jobs[0].id+':job',ceilingUsd:0}]);
 for(let n=0;n<4;n++)await hydrateBudgets([{id:'tai-live:unrelated-'+n,ceilingUsd:0}]);
 assert.equal(emits,beforeEmits,'no-op and foreign wallet notifications do not re-emit Hub');assert.equal(getJobs(),before,'job array identity remains stable');assert.equal(getJobs().length,35);
 console.log('cold-hydration measurement',JSON.stringify({jobs:35,elapsedMs:elapsed,noOpNotifications:10,foreignNotifications:4}));off();
});
await provesAsync({claim:'v6842.r1.wallet_hydration',id:'r1.startup_metrics.stale_async_samples_do_not_cross_epochs',evidence:'production-behavior',sourceRef:'Bounded startup instrumentation generation guard'},async()=>{
 const old=beginHubStartupMetrics(),stale=hubStartupSample('walletHydration');beginHubStartupMetrics();stale();finishHubStartupMetrics(old);const current=hubStartupSample('readyPublication');current();const metrics=getHubStartupMetrics();assert.equal(metrics.walletHydration,undefined);assert.equal(metrics.readyPublication?.count,1);
});
finishEvidenceSuite('v6.8.4.2 cold hydration readiness and projection no-op · provider-free');
