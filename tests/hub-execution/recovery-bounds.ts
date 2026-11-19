import '../support/setup';
import {strict as assert} from 'node:assert';
import {role,connections} from '../support/fixtures';
import {ensureJobsLoaded,newJob,setJobs,getJobs,approvePlanRevision,recoveryCoverageFor,autoResumeDecision,automaticRecoveryProblem,flushJobs,type HubTask} from '../../src/utils/hub';
import {ensureTaskLedger,acquireLease,interruptLease,saveLedger} from '../../src/utils/buildLedger';
import { readStoredJobsForTests } from '../../src/utils/hubJobStore';
import {boundedRecoveryDelay,RECOVERY_WINDOW_MS} from '../../src/utils/hubRecoveryBounds';
import {executionResponseError} from '../../src/utils/providerExecutionError';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

await provesAsync({claim:['hub.recovery.bounded_attempts','hub.recovery.bounded_persistent_attempts'],id:'resume.recovery_durable_history_and_preflight_parity',evidence:['production-callsite','production-behavior'],sourceRef:'actual recoveryCoverageFor / autoResumeDecision share durable attempt and elapsed-bound authority; fake time, no live dispatch'},async()=>{
 await ensureJobsLoaded();const j=newJob('Finite recovery','','Continue a text task',{output:'job',jobCeilingUsd:1000,allowUnknownSpend:true,buildCrew:{enabled:true,recoveryPolicy:'cost-aware'},reviewPolicy:'off'} as never);
 j.roles=[role('worker','gpt','gpt-6.1-sol',{canWrite:false,ceilingUsd:100,requestedModelConfig:{maxTokens:1500}}),role('alternate','anthropic','claude-sonnet-5-5',{canWrite:false,ceilingUsd:100,requestedModelConfig:{maxTokens:1500}})];
 const t:HubTask={id:'finite-task',title:'Continue text',detail:'Finish the text',roleId:'worker',dependsOn:[],order:0,createdBy:'you',status:'todo',spendUsd:0};j.tasks=[t];j.status='planned';setJobs([j]);approvePlanRevision(j.id);
 ensureTaskLedger(j.id,t);for(const failureClass of ['transport','usage-limit']){acquireLease(j.id,t.id,{roleId:'worker',provider:'gpt',model:'gpt-6.1-sol'});interruptLease(j.id,t.id,{reason:'Mock network interruption',failureClass});}await saveLedger(j.id);
 const catalogs={gpt:[{id:'gpt-6.1-sol'}],anthropic:[{id:'claude-sonnet-5-5'}]};
 const coverage=recoveryCoverageFor(getJobs()[0],{connections,catalogs})[0];assert.match(coverage.sameSeatRetry,/exhausted/);assert.deepEqual(coverage.eligibleAlternateSeats,['alternate']);
 const decision=autoResumeDecision(j.id,t.id,{connections,catalogs});assert.equal(decision.candidate?.executionRoleId,'alternate','class change cannot reset the exhausted seat');
 const now=Date.now();setJobs(prev=>prev.map(job=>({...job,tasks:job.tasks.map(task=>({...task,recoveryStartedAt:now-RECOVERY_WINDOW_MS,recoveryAttempts:{'worker:transport':1},recoveryNotBefore:now+600}))})));await flushJobs();
 const stored=(await readStoredJobsForTests());setJobs(stored);
 assert.equal(getJobs()[0].tasks[0].recoveryAttempts?.['worker:transport'],1,'counter persists through actual storage roundtrip');
 assert.match(automaticRecoveryProblem(getJobs()[0],getJobs()[0].tasks[0],'alternate',now)!,/Elapsed recovery limit/);
 assert.equal(recoveryCoverageFor(getJobs()[0],{connections,catalogs})[0].level,'None');assert.equal(autoResumeDecision(j.id,t.id,{connections,catalogs}).candidate,undefined,'elapsed boundary prevents automatic replacement too');
});
await provesAsync({claim:'hub.recovery.bounded_attempts',id:'resume.retry_hint_bounded',evidence:'production-behavior',sourceRef:'executionResponseError native HTTP Retry-After → shared boundedRecoveryDelay; fake header/time values, no waiting'},async()=>{
 const error=await executionResponseError(new Response('{"error":{"message":"retry later"}}',{status:502,headers:{'retry-after':'120'}}),{provider:'openai',environmentId:'openai-shell',stage:'model-dispatch'});
 assert.equal(error.evidence.retryAfterMs,120000);assert.equal(boundedRecoveryDelay(error.evidence.retryAfterMs),30000);assert.equal(boundedRecoveryDelay(-1),600);assert.equal(boundedRecoveryDelay(NaN),600);
});
finishEvidenceSuite('Shared durable finite recovery bounds — fake elapsed time, real storage/preflight, no network');
