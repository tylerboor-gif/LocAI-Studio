import '../support/setup';
import {strict as assert} from 'node:assert';
import {ensureJobsLoaded,newJobForProject,setJobs,getJobs,planJob,returnJobToDraft,returnJobToPlan} from '../../src/utils/hub';
import {newProject} from '../../src/utils/projectChat';
import {role,scriptedEngine} from '../support/fixtures';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:['owner.05.03','owner.05.04','owner.05.06'],id:'hub.proportional_plan_real_rollback',evidence:['production-behavior','production-callsite'],sourceRef:'planJob proportional Lead prompt → actual Draft/Plan mutation retaining spend and archived plan'},async()=>{
 await ensureJobsLoaded();const p=newProject('Unrelated active project');const j=newJobForProject('tiny CSV',null,'Create a tiny CSV and summary.');j.roles=[role('lead','xai','grok-4.7',{kind:'lead',canWrite:false}),role('writer','gemini','gemini-3.8-flash')];j.settings.jobCeilingUsd=.5;setJobs([j]);
 const engine=scriptedEngine({plan:{tasks:[{title:'CSV and summary',detail:j.goal,role:'writer',dependsOn:[]}]}});await planJob(engine.deps,j.id);const planned=getJobs().find(x=>x.id===j.id)!;assert.equal(planned.status,'planned');assert.equal(planned.tasks.length,1);assert.match(String(engine.calls[0].args.messages[0].content),/1–12 tasks, proportional/);assert.ok(!String(engine.calls[0].args.messages[0].content).includes('3–12 tasks'));
 planned.totalUsd=.03;planned.spendByRole={lead:.03};planned.consentAt=1;planned.approvedRevision=1;planned.approvedPlanFingerprint='old';const tasks=structuredClone(planned.tasks);setJobs([planned]);assert.equal(returnJobToPlan(j.id).ok,true);const revised=getJobs()[0];assert.equal(revised.totalUsd,.03);assert.equal(revised.consentAt,undefined);assert.equal(revised.approvedPlanFingerprint,undefined);assert.equal(revised.planStale,true);assert.ok(revised.log.length);assert.equal(returnJobToDraft(j.id).ok,true);const draft=getJobs()[0];assert.equal(draft.status,'draft');assert.equal(draft.tasks.length,0);assert.equal(draft.totalUsd,.03);assert.deepEqual(draft.previousPlans?.[0].tasks,tasks);assert.equal(draft.projectId,'');assert.ok(p.files.length===0);assert.equal(engine.calls.length,1,'rollback never sends provider work');
});
finishEvidenceSuite('Hub corrective lifecycle and proportional planning');
