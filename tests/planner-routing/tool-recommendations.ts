import '../support/setup';
import {strict as assert} from 'node:assert';
import {ensureJobsLoaded,newJob,setJobs,getJobs,planJob} from '../../src/utils/hub';
import {connections,role,supportingPlan} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'hub.plan.lead_tool_recommendations_non_authoritative',id:'hub.planner_advisory_tools',evidence:['production-callsite','production-behavior'],sourceRef:'planJob → actual plan reply validation/normalization → persisted advisory recommendations, owner authority unchanged'},async()=>{
 await ensureJobsLoaded();const job=newJob('Advisory tools','','Build an artifact',{output:'job',jobCeilingUsd:2,reviewPolicy:'off',compactAtEnd:false});job.roles=[role('lead','anthropic','claude-sonnet-5-5',{kind:'lead',canWrite:false}),role('writer','gpt','gpt-6.1-sol')];setJobs([job]);let calls=0;
 await planJob({getConnections:()=>connections,onSpend:()=>{},runTurn:async a=>{calls++;a.onChunk(JSON.stringify(supportingPlan({tasks:[{title:'Implement',detail:'Produce the requested artifact',role:'writer',recommendedTools:['Hosted Shell','Node','package install']}]})));a.onCost(.02);a.onFinishReason?.('stop');}},job.id);
 const next=getJobs().find(j=>j.id===job.id)!;assert.equal(calls,1);assert.equal(next.status,'planned');assert.deepEqual(next.tasks[0].recommendedTools,['Hosted Shell','Node','package install']);assert.deepEqual(next.roles[1].tools,{});assert.equal(next.settings.execution,undefined);assert.equal(next.settings.allowUnknownSpend,false);assert.ok(next.totalUsd>=.02);
});
finishEvidenceSuite('Lead recommendations remain advice');
