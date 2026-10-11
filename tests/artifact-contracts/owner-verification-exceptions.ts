import '../support/setup';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {newJob,setJobs,getJobs,ensureJobsLoaded,acceptArtifactWithExceptions,jobArtifactRecords,jobAttentionActive,approvePlanRevision,patchJob} from '../../src/utils/hub';
import {role} from '../support/fixtures';
import {artifactReviewReadiness} from '../../src/utils/hubLifecycle';
import {requestScopedRepair} from '../../src/utils/hubRepair';
import {pinArtifactSnapshot} from '../../src/utils/artifactSnapshots';
import {defaultManifest,contentHashOf,encodeManifestNote,stampArtifactNote} from '../../src/utils/interactiveArtifact';
import {normalizeTaskExecutionIntent} from '../../src/utils/executionEnvironment';
import {proves,provesAsync,finishEvidenceSuite} from '../support/evidence';
import {acquireJobLease,releaseJobLease} from '../../src/utils/hubOwnership';
await ensureJobsLoaded();
const files=['index.html','style.css','app.js'].map(name=>({name,text:readFileSync(`tests/support/fixtures/tesseract-owner/${name}`,'utf8')}));
function candidate(){const j=newJob('Owner review','','native offline',{output:'job'} as never);j.status='stopped';j.tasks=[{id:'root',title:'Build tesseract',detail:'Build native artifact',roleId:'worker',status:'blocked',verification:'failed',failureClass:'verification',note:'Repair ceiling reached',dependsOn:[],createdBy:'you',order:0,spendUsd:0,artifactExpectation:'interactive-web',checkResults:[{kind:'interactive-web',passed:true,detail:'Native file checks passed'},{kind:'acceptance',passed:false,detail:'Legacy string-count assertion invalid'}]}];
const manifest={...defaultManifest('Tesseract',files.map(f=>f.name),'index.html',3),contentHash:contentHashOf(files)};
j.artifacts=[{id:'artifact',kind:'hub-job',ref:'interactive-web:/artifact',title:'Tesseract',createdAt:1,lineage:{jobId:j.id,taskId:'root'},note:stampArtifactNote(encodeManifestNote('',manifest),'fail','candidate')} as never];return j;}
proves({claim:'repair.bookkeeping',id:'v6823.native_verification_requires_no_hosted_authority',evidence:'production-behavior',sourceRef:'normalizeTaskExecutionIntent'},()=>{
const native=normalizeTaskExecutionIntent({title:'Verify',detail:'LocAI native verification: entry, manifest, local references and JavaScript parser.',executionRequirements:{shell:true,node:true,network:'none'}});assert.equal(native.requirements,undefined);assert.match(native.correction!,/reconcile/);
assert.equal(normalizeTaskExecutionIntent({title:'Verify',detail:'Run npm test on Node',executionRequirements:{shell:true,node:true,network:'none'}}).requirements?.node,true);
assert.equal(normalizeTaskExecutionIntent({detail:'LocAI native verification; run command bash',requiredTools:['hostedShell'],executionRequirements:{shell:true,node:true}}).requirements?.shell,true);
});
proves({claim:'repair.bookkeeping',id:'v6823.root_titles_ceiling_attention',evidence:'production-behavior',sourceRef:'requestScopedRepair / artifactReviewReadiness / jobAttentionActive'},()=>{
const j=candidate();j.roles=[role('worker','kimi','kimi-k3')];j.status='planned';j.tasks[0].status='review';setJobs([j]);approvePlanRevision(j.id);patchJob(j.id,{status:'running'});const first=requestScopedRepair(j.id,'root')!;assert.match(first.title,/Build tesseract \(attempt 1\/2\)/);assert.equal(jobAttentionActive(getJobs()[0]),false);
let live=getJobs()[0];assert.equal(artifactReviewReadiness(live,jobArtifactRecords(live)[0]).stage,'repairing');first.status='review';first.verification='failed';setJobs([{...live,tasks:live.tasks.map(t=>t.id===first.id?first:t)}]);const second=requestScopedRepair(j.id,first.id)!;assert.equal(second.repairRootTaskId,'root');assert.match(second.title,/^Verifier repair: Build tesseract \(attempt 2\/2\)$/);assert.equal(second.repairGeneration,2);second.status='review';second.verification='failed';live=getJobs()[0];setJobs([{...live,tasks:live.tasks.map(t=>t.id===second.id?second:t)}]);assert.equal(requestScopedRepair(j.id,second.id),null);
});
await provesAsync({claim:'artifact.expectation_contract',id:'v6823.qualified_owner_completion_preserves_raw_failures',evidence:'production-behavior',sourceRef:'acceptArtifactWithExceptions → pinned native checks → job / artifact / outcome'},async()=>{
const j=candidate();setJobs([j]);await pinArtifactSnapshot('artifact',3,files);const foreign=await acquireJobLease(j.id);assert.ok(foreign);assert.equal((await acceptArtifactWithExceptions(j.id,'artifact','Manual check')).ok,false);await releaseJobLease(foreign!);const before=JSON.stringify(j.tasks[0].checkResults);assert.equal(artifactReviewReadiness(j,jobArtifactRecords(j)[0]).canAcceptWithExceptions,true);assert.equal((await acceptArtifactWithExceptions(j.id,'artifact','')).ok,false);assert.equal((await acceptArtifactWithExceptions(j.id,'artifact','Pause freezes motion; reset restores counts.','Manually inspected this revision.')).ok,true);const done=getJobs()[0];assert.equal(done.status,'done');assert.equal(done.tasks[0].verification,'failed');assert.equal(JSON.stringify(done.tasks[0].checkResults),before);assert.equal(jobArtifactRecords(done)[0].verification,'fail');assert.equal(jobArtifactRecords(done)[0].acceptance,'accepted');assert.equal(done.ownerVerificationExceptions?.[0].contentHash,contentHashOf(files));assert.equal(done.tasks[0].finalOutcome,'accepted');
});
await provesAsync({claim:'artifact.expectation_contract',id:'v6823.exception_refuses_broken_active_or_authority_candidates',evidence:'production-behavior',sourceRef:'acceptArtifactWithExceptions refusal guards'},async()=>{
for(const mutate of [(j:ReturnType<typeof candidate>)=>{j.archivedAt=Date.now();},(j:ReturnType<typeof candidate>)=>{j.tasks[0].checkResults![1].detail='Security permission failure';},(j:ReturnType<typeof candidate>)=>{j.status='running';},(j:ReturnType<typeof candidate>)=>{j.tasks[0].failureClass='permission';},(j:ReturnType<typeof candidate>)=>{j.tasks[0].artifactExpectation='code-change';}]){const j=candidate();mutate(j);setJobs([j]);assert.equal((await acceptArtifactWithExceptions(j.id,'artifact','Manual check')).ok,false);assert.equal(jobArtifactRecords(getJobs()[0])[0].acceptance,'candidate');}
const j=candidate();setJobs([j]);await pinArtifactSnapshot('artifact',3,files.filter(f=>f.name!=='style.css'));assert.equal((await acceptArtifactWithExceptions(j.id,'artifact','Manual check')).ok,false);assert.equal(getJobs()[0].status,'stopped');
});
finishEvidenceSuite('Native verification, bounded self-repair and qualified owner completion');
