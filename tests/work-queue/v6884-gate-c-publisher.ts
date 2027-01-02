// v6.8.8.4 Gate C, the launcher side: a repository job's copy is the commit (the dirty-folder case the old fixture could not
// reach, because it staged before it dirtied the folder), every refusal carries a named reason, the CI lane (latched at staging,
// a work-in-progress checkpoint on `locai/job-<id>`, the draft pull request only on a green run for that exact commit) and the
// service's /actions boundary. Real publisher, real session.stage and real remote-lane over scratch git repositories
// and a stand-in GitHub that is a bare repository plus a runs table. $0, no network.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createGitHubService,GitHubFault,REFUSAL_REASONS} from '../../scripts/github/service.mjs';
import {createGitHubRoutes} from '../../scripts/github/routes.mjs';
import {codeWorkspace,stage} from '../../scripts/heal/session.mjs';
import {remoteLaneOf,latchRepositoryJob,enrollRemoteLane,assertLocalExecutionAllowed,buildSourceTransfer,CI_LANE,REMOTE_LANE,LATCHED_LANES} from '../../scripts/heal/remote-lane.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {stageSandboxRun,sandboxLog,sandboxLogOf,RUN_46470632142} from '../support/sandboxCi';

const C={claim:'v6884.gate_c' as never,evidence:'production-behavior' as const};
const reasonOf=(reason:string|null,code?:string)=>(e:unknown)=>e instanceof GitHubFault&&e.reason===reason&&(code===undefined||e.code===code);
const scratch:string[]=[];
function gitRepo(files:Record<string,string>={'package.json':'{"name":"x","version":"1.0.0"}','index.js':'console.log(1);\n'},{commit=true}={}){
 const dir=mkdtempSync(join(tmpdir(),'locai-gatec-'));scratch.push(dir);const root=join(dir,'folder');mkdirSync(root);
 const git=(...a:string[])=>execFileSync('git',['-c','core.hooksPath=/dev/null',...a],{cwd:root,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
 git('init','-b','main');git('config','user.email','t@localhost');git('config','user.name','T');
 for(const [p,t] of Object.entries(files)){mkdirSync(join(root,p,'..'),{recursive:true});writeFileSync(join(root,p),t);}
 if(commit){git('add','.');git('commit','-m','base');}
 return {dir,root,git};
}
const ghUrl=(p:string)=>'https://api.github.com/repos/x/y'+p;
try {
// ── C2 · the copy is the commit, even when the folder is dirty ──────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.c2.a_dirty_folder_is_staged_from_its_commit_and_the_grant_succeeds',sourceRef:'session.stage(repository:true) → gitCopy.checkoutCommit; publisher.authorization source.baseSHA'},async()=>{
 const f=publisherFixture({repository:true,dirtyBefore:true});
 // The folder had an untracked file, an ignored file and an uncommitted edit BEFORE staging.
 assert.equal(f.git(f.root,['status','--porcelain','--ignored']).split('\n').length>=3,true);
 for(const gone of [f.dirtyNames.untracked,f.dirtyNames.ignored])assert.equal(existsSync(join(f.ws.base,gone)),false,gone+' is not in the staged copy');
 assert.equal(readFileSync(join(f.ws.base,'index.js'),'utf8'),'console.log("base");\n','the uncommitted edit is not in the staged copy');
 assert.equal(readFileSync(join(f.ws.repo,'index.js'),'utf8'),'console.log("base");\n');
 const src=JSON.parse(readFileSync(f.ws.source,'utf8'));
 assert.equal(src.copyOf,'commit');assert.equal(src.baseSHA,f.baseSHA);assert.equal(src.branch,'baseline');
 assert.deepEqual(src.leftOut,{uncommitted:1,untracked:1,ignored:1});
 assert.equal(src.leftOut&&Object.values(src.leftOut).every(v=>typeof v==='number'),true,'counts only, never names');
 assert.equal(JSON.stringify(src).includes(f.dirtyNames.untracked),false);
 // The latch is set at staging, before any grant.
 assert.equal(remoteLaneOf(f.ws.dir)?.lane,CI_LANE);
 // The grant succeeds and records the staged commit, not the folder's HEAD at grant time.
 const a=await f.auth();assert.equal(a.baseSHA,f.baseSHA);assert.equal(a.lane,CI_LANE);
 f.unchanged();
});
await provesAsync({...C,id:'v6884.c2.the_old_working_folder_copy_of_a_dirty_folder_is_refused_as_not_the_commit',sourceRef:'publisher.authorization STAGED_COPY_NOT_COMMIT'},async()=>{
 const f=publisherFixture({dirtyBefore:true});// staged WITHOUT repository: the working folder, dirty
 assert.equal(JSON.parse(readFileSync(f.ws.source,'utf8')).copyOf,undefined);
 await assert.rejects(()=>f.auth({baseSHA:'staged-head'}),reasonOf('STAGED_COPY_NOT_COMMIT','conflict'));
});
await provesAsync({...C,id:'v6884.c2.a_caller_base_that_differs_from_the_recorded_commit_is_refused',sourceRef:'publisher.authorization BASE_COPY_CHANGED'},async()=>{
 const f=publisherFixture({repository:true,dirtyBefore:true});
 await assert.rejects(()=>f.auth({baseSHA:'0123456789abcdef0123456789abcdef01234567'}),reasonOf('BASE_COPY_CHANGED','conflict'));
 assert.equal((await f.auth({baseSHA:'staged-head'})).baseSHA,f.baseSHA,'the placeholder takes the recorded commit');
});
await provesAsync({...C,id:'v6884.c2.the_recorded_commit_is_used_after_head_moves_and_base_reports_it',sourceRef:'publisher.authorization recorded baseSHA; publisher.baseBranch recorded/leftOut'},async()=>{
 const f=publisherFixture({repository:true,dirtyBefore:true});
 const before=await f.call({action:'base'});
 assert.equal(before.recorded.sha,f.baseSHA);assert.equal(before.recorded.copyOf,'commit');assert.equal(before.recorded.branch,'baseline');
 assert.deepEqual(before.leftOut,{uncommitted:1,untracked:2,ignored:1},'counts the folder as it is now: the fixture added owner-dirty.txt after staging');
 // Ty commits again after staging: HEAD moves, the copy does not.
 f.git(f.root,['add','index.js']);f.git(f.root,['commit','-m','later']);
 const moved=await f.call({action:'base'});assert.notEqual(moved.head,f.baseSHA);assert.equal(moved.recorded.sha,f.baseSHA);
 const a=await f.auth();assert.equal(a.baseSHA,f.baseSHA,'authorization uses the recorded SHA, not rev-parse HEAD at grant time');
});
await provesAsync({...C,id:'v6884.c2.a_folder_that_is_not_a_commit_is_refused_at_staging_and_leaves_nothing',sourceRef:'session.stage NOT_A_COMMIT'},async()=>{
 const noGit=mkdtempSync(join(tmpdir(),'locai-gatec-'));scratch.push(noGit);writeFileSync(join(noGit,'package.json'),'{"name":"x","version":"1.0.0"}');
 const ws=codeWorkspace(join(noGit,'ws'),'job-a')!;
 const r=stage(ws,{kind:'root',path:noGit,rootId:'r',label:'r'},{repository:true});
 assert.equal(r.ok,false);assert.equal(r.code,'NOT_A_COMMIT');assert.equal(existsSync(ws.dir),false);assert.equal(remoteLaneOf(ws.dir),null,'no latch was left');
 const empty=gitRepo({'a.txt':'a'},{commit:false});const ws2=codeWorkspace(join(empty.dir,'ws'),'job-b')!;
 assert.equal(stage(ws2,{kind:'root',path:empty.root,rootId:'r',label:'r'},{repository:true}).code,'NOT_A_COMMIT','a repository with no commit');
});
await provesAsync({...C,id:'v6884.c2.a_change_to_an_executable_file_has_its_own_refusal',sourceRef:'publisher.checkpoint executablePaths EXECUTABLE_FILE'},async()=>{
 const f=publisherFixture({executable:true});await f.auth({allowedPaths:['run.sh','index.js']});
 writeFileSync(join(f.ws.repo,'run.sh'),'#!/bin/sh\necho changed\n');
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'exe',wip:true}),reasonOf('EXECUTABLE_FILE','forbidden'));
 writeFileSync(join(f.ws.repo,'run.sh'),'#!/bin/sh\necho base\n');writeFileSync(join(f.ws.repo,'index.js'),'console.log("plain");\n');
 assert.equal((await f.call({action:'checkpoint',gate:'plain',wip:true})).state,'pushed','a plain file beside it still publishes');
});
// ── C1 · named refusals ──────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.c1.every_refusal_is_a_named_machine_code_never_in_the_message',sourceRef:'service.mjs GitHubFault reason / REFUSAL_REASONS'},async()=>{
 for(const r of ['LOCAL_RUN_ACTIVE','PUBLISHER_BUSY','BASE_COPY_CHANGED','STAGED_COPY_NOT_COMMIT','ALREADY_GRANTED','JOB_BRANCH_EXISTS','RECEIPT_MISMATCH','CHECKS_NOT_PASSED','NO_RECEIPT','GATE_REUSED','BRANCH_MOVED','CANDIDATE_MOVING','GITHUB_OBJECT_MISMATCH','NOTHING_PUBLISHED','CANDIDATE_CHANGED_SINCE_PUSH','PR_READBACK_MISMATCH'])assert.ok(REFUSAL_REASONS.includes(r),r);
 assert.ok(Object.isFrozen(REFUSAL_REASONS));assert.ok(REFUSAL_REASONS.every(r=>/^[A-Z_]+$/.test(r)));
 const e=new GitHubFault('conflict',409,null,'a detail','ALREADY_GRANTED');assert.equal(e.reason,'ALREADY_GRANTED');assert.equal(e.detail,'a detail');
 assert.equal(e.message.includes('ALREADY_GRANTED'),false,'the reason is never appended to the message');
 assert.equal(new GitHubFault('conflict',409,null,null,'not a listed code').reason,null,'free text is dropped');
 assert.equal(new GitHubFault('conflict',409).reason,null);assert.equal(new GitHubFault('conflict',409,null,null,{x:1} as never).reason,null);
});
await provesAsync({...C,id:'v6884.c1.the_publisher_names_why_it_refused',sourceRef:'publisher.mjs fail(code, reason) at the former bare conflict sites'},async()=>{
 const f=publisherFixture();
 const a=await f.auth();assert.equal(a.branch,'locai/issue-27-job-fixture-job');
 await assert.rejects(()=>f.auth(),reasonOf('ALREADY_GRANTED','conflict'));
 writeFileSync(join(f.ws.repo,'unapproved.txt'),'x');
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'g1',wip:true}),reasonOf('PATH_OUTSIDE_ALLOWED','forbidden'));
 rmSync(join(f.ws.repo,'unapproved.txt'));
 writeFileSync(join(f.ws.repo,'index.js'),'console.log("g");\n');
 assert.equal((await f.call({action:'checkpoint',gate:'g2',wip:true})).state,'pushed');
 writeFileSync(join(f.ws.repo,'index.js'),'console.log("g changed");\n');
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'g2',wip:true}),reasonOf('GATE_REUSED','conflict'));
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'g3'}),reasonOf('NO_RECEIPT','conflict'),'a gate that is not wip with no receipt');
 await assert.rejects(()=>f.call({action:'preview-pr',target:'baseline',title:'t',jobId:'unknown-job'}));
 const bare=publisherFixture();await assert.rejects(()=>bare.call({action:'preview-pr',target:'baseline',title:'t'}),reasonOf('NO_GRANT','forbidden'));
 await bare.auth();await assert.rejects(()=>bare.call({action:'preview-pr',target:'baseline',title:'t'}),reasonOf('NOTHING_PUBLISHED','conflict'));
});
await provesAsync({...C,id:'v6884.c1.a_job_branch_that_exists_and_a_changed_base_copy_are_named',sourceRef:'publisher.authorization JOB_BRANCH_EXISTS, BASE_COPY_CHANGED'},async()=>{
 const f=publisherFixture();f.git(f.remote,['update-ref','refs/heads/locai/issue-27-job-fixture-job',f.baseSHA]);
 await assert.rejects(()=>f.auth(),reasonOf('JOB_BRANCH_EXISTS','conflict'));
 const m=publisherFixture();writeFileSync(join(m.ws.base,'index.js'),'modified frozen base');
 await assert.rejects(()=>m.auth(),reasonOf('BASE_COPY_CHANGED','conflict'));
 const g=publisherFixture();await g.auth();writeFileSync(join(g.ws.base,'index.js'),'modified after grant');
 await assert.rejects(()=>g.call({action:'checkpoint',gate:'x',wip:true}),reasonOf('BASE_COPY_CHANGED','conflict'));
});
await provesAsync({...C,id:'v6884.c1.busy_and_a_running_local_process_are_named',sourceRef:'publisher.handle PUBLISHER_BUSY; quiet() LOCAL_RUN_ACTIVE'},async()=>{
 const f=publisherFixture();
 const first=f.call({action:'authorize',ownerApproved:true,repository:'tylerboor-gif/LocAI-Studio',mode:'checkpoints',baseSHA:f.baseSHA,issue:27,contract:'c',spendLimitUSD:0,egress:'github-source-only',expiresAt:Date.now()+3600000,allowedPaths:['index.js']});
 /* v6.8.8.5 Gate A (A5), rule 19: this case used to prove a `status` read during a change is refused PUBLISHER_BUSY. A read now waits for the change
    (publisher.exclusive, READ_ACTIONS); only another change is refused. */
 const order:string[]=[];
 const second=f.call({action:'authorize',ownerApproved:true,repository:'tylerboor-gif/LocAI-Studio',mode:'checkpoints',baseSHA:f.baseSHA,issue:27,contract:'c',spendLimitUSD:0,egress:'github-source-only',expiresAt:Date.now()+3600000,allowedPaths:['index.js']});
 const read=f.call({action:'status'}).then((v:unknown)=>{order.push('read');return v;});
 first.then(()=>order.push('change'),()=>order.push('change'));
 await assert.rejects(()=>second,reasonOf('PUBLISHER_BUSY','conflict'),'a second change during the first is refused');
 await first;const seen=await read;
 assert.deepEqual(order,['change','read'],'the read waited for the change and resolved after it');
 assert.ok(seen&&(seen as any).authorization,'the read saw the grant the change saved');
 let active=true;const p=publisherFixture({production:true,repository:true,activity:()=>active});
 await assert.rejects(()=>p.auth({egress:'github-source-only',environmentId:undefined,scripts:undefined,issue:null}),reasonOf('LOCAL_RUN_ACTIVE','conflict'));
 active=false;assert.equal((await p.auth({egress:'github-source-only',environmentId:undefined,scripts:undefined,issue:null})).branch,'locai/job-fixture-job');
});
await provesAsync({...C,id:'v6884.c1.routes_carry_the_reason_in_the_json_error_and_not_a_free_sentence',sourceRef:'routes.mjs catch → json {code, error, reason}'},async()=>{
 const headers={host:'127.0.0.1:8890','x-locai-client':'locai-app',origin:'http://localhost:5173','x-locai-capability':'cap'};
 let capability='';const send=async(publisher:unknown)=>{
  const routes=createGitHubRoutes({service:{},credentialStore:{},publisher} as never);let reply:{code:number;body:any}|undefined;
  const sess=await routes.handle(new URL('http://localhost/github/session'),{headers,method:'GET'},(c:number,b:any)=>{reply={code:c,body:b};});assert.equal(sess,true);capability=reply!.body.value.capability;
  const req=Object.assign((async function*(){yield Buffer.from('{"action":"authorize"}');})(),{headers:{...headers,'x-locai-capability':capability},method:'POST'});
  await routes.handle(new URL('http://localhost/github/publisher'),req,(c:number,b:any)=>{reply={code:c,body:b};});return reply!;
 };
 const named=await send({handle:async()=>{throw new GitHubFault('conflict',409,null,null,'JOB_BRANCH_EXISTS');}});
 assert.equal(named.code,409);assert.equal(named.body.ok,false);assert.equal(named.body.code,'conflict');assert.equal(named.body.reason,'JOB_BRANCH_EXISTS');assert.equal(named.body.error.includes('JOB_BRANCH_EXISTS'),false);
 const plain=await send({handle:async()=>{throw new GitHubFault('conflict',409);}});assert.equal('reason' in plain.body,false);
 const foreign=await send({handle:async()=>{throw Object.assign(new Error('x'),{reason:'SECRET_TEXT'});}});assert.equal('reason' in foreign.body,false,'a non-GitHubFault error carries no reason');
});
// ── C4 · the CI lane ────────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.c4.the_latch_is_set_at_staging_and_a_refused_grant_leaves_the_job_ready_to_approve_again',sourceRef:'session.stage latchRepositoryJob; publisher native() OWNER_DECLINED'},async()=>{
 let answer:'no'|'yes'='no';const f=publisherFixture({production:true,repository:true,native:async()=>{if(answer==='no')throw new Error('declined');}});
 const before=remoteLaneOf(f.ws.dir);assert.equal(before?.lane,CI_LANE,'latched before any grant');
 const grant=()=>f.auth({egress:'github-source-only',environmentId:undefined,scripts:undefined,issue:null});
 await assert.rejects(()=>grant(),reasonOf('OWNER_DECLINED','forbidden'));
 assert.deepEqual(remoteLaneOf(f.ws.dir),before,'a declined grant changes nothing about the job');
 assert.equal(await f.call({action:'status'}),null,'no authorization was saved');
 answer='yes';const a=await grant();assert.equal(a.lane,CI_LANE);assert.equal(a.issue,null);
});
await provesAsync({...C,id:'v6884.c4.a_job_with_no_ticket_publishes_a_wip_checkpoint_to_its_own_branch_and_nothing_else',sourceRef:'publisher.checkpoint on the CI lane; branchFor; verification()'},async()=>{
 const f=publisherFixture({repository:true,dirtyBefore:true});
 const a=await f.auth({issue:null,allowedPaths:['index.js','new.js','package.json','scripts/x.js']});assert.equal(a.branch,'locai/job-fixture-job');assert.equal(a.issue,null);assert.equal(a.lane,CI_LANE);
 assert.ok(!f.writes.some(w=>/issues/.test(w)));
 writeFileSync(join(f.ws.repo,'index.js'),'console.log("ci one");\n');
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'not-wip'}),reasonOf('CHECKS_NOT_PASSED','conflict'),'the CI lane publishes only wip checkpoints');
 assert.equal(f.git(f.remote,['branch','--list','locai/*']),'','nothing was pushed by the refusal');
 const c=await f.call({action:'checkpoint',gate:'ci-1',wip:true});
 assert.equal(c.state,'pushed');assert.equal(c.branch,'locai/job-fixture-job');assert.equal(c.receipt.lane,CI_LANE);assert.match(c.receipt.status,/CHECKED ON THE CI MAC/);assert.equal(c.receipt.passed,false);
 assert.equal(f.git(f.remote,['rev-parse','refs/heads/locai/job-fixture-job']),c.sha);
 assert.match(f.git(f.remote,['log','-1','--format=%B','locai/job-fixture-job']),/No ticket/);
 // Dependency-path refusal holds on this lane; a native-approved dependency grant lifts it.
 writeFileSync(join(f.ws.repo,'package.json'),JSON.stringify({name:'fixture',version:'6.8.4.3',scripts:{}}));
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'dep',wip:true}),reasonOf('DEPENDENCY_PATH_NEEDS_GRANT','forbidden'));
 rmSync(join(f.ws.repo,'package.json'));writeFileSync(join(f.ws.repo,'package.json'),readFileSync(join(f.ws.base,'package.json')));
 mkdirSync(join(f.ws.repo,'scripts'),{recursive:true});writeFileSync(join(f.ws.repo,'scripts/x.js'),'1');
 await assert.rejects(()=>f.call({action:'checkpoint',gate:'dep2',wip:true}),reasonOf('DEPENDENCY_PATH_NEEDS_GRANT'),'scripts/ is a dependency path');
 f.unchanged();
 const d=publisherFixture({repository:true});await d.auth({issue:null,dependencyChanges:true,allowedPaths:['package.json']});
 writeFileSync(join(d.ws.repo,'package.json'),JSON.stringify({name:'fixture',version:'6.8.4.3',scripts:{}}));assert.equal((await d.call({action:'checkpoint',gate:'dep',wip:true})).state,'pushed');
});
const runOf=(id:number,sha:string,status:string,conclusion:string|null,created='2026-11-30T10:00:00Z')=>({id,head_sha:sha,status,conclusion,created_at:created});
const step=(name:string,conclusion:string)=>({name,conclusion});
async function pushedCi(){
 const f=publisherFixture({repository:true});await f.auth({issue:null});writeFileSync(join(f.ws.repo,'index.js'),'console.log("ci");\n');
 const c=await f.call({action:'checkpoint',gate:'ci-1',wip:true});return {f,head:c.sha as string};
}
await provesAsync({...C,id:'v6884.c4.ci_run_reads_the_run_for_exactly_that_commit_and_only_reads',sourceRef:'publisher.ciRun → GET /actions/workflows/sandbox-ci.yml/runs?head_sha=, GET /actions/runs/<id>/jobs'},async()=>{
 const {f,head}=await pushedCi();const writesBefore=f.writes.length;
 const other='1'.repeat(40);
 assert.deepEqual(await f.call({action:'ci-run'}),{state:'none',sha:head},'no run yet');
 f.actions.runs.push(runOf(5,other,'completed','success'));
 assert.equal((await f.call({action:'ci-run'})).state,'none','a green run for another commit is not this commit\'s');
 f.actions.runs.push(runOf(6,head,'in_progress',null));assert.equal((await f.call({action:'ci-run'})).state,'running');
 f.actions.runs.length=0;f.actions.runs.push(runOf(7,head,'completed','cancelled'));assert.equal((await f.call({action:'ci-run'})).state,'cancelled','cancelled is not red');
 f.actions.runs.length=0;f.actions.runs.push(runOf(8,head,'completed','failure'));f.actions.jobs['8']=[{steps:[step('Typecheck','success'),step('Unit tests','failure'),step('Boot check','skipped')]}];
 const red=await f.call({action:'ci-run'});assert.equal(red.state,'red');assert.deepEqual(red.failed,['Unit tests']);assert.deepEqual(red.notRun,['Boot check']);assert.equal(red.runId,8);
 stageSandboxRun(f,{id:9,sha:head,steps:[step('Typecheck','success')]});f.actions.runs.push(runOf(10,head,'completed','failure','2026-11-30T09:00:00Z'));
 const green=await f.call({action:'ci-run'});assert.equal(green.state,'green','the newest run for the commit decides');assert.equal(green.runId,9);assert.deepEqual(green.notRun,[]);assert.equal(green.evidence,'receipt','a green run is read with the receipt its sandbox job printed (v6.8.8.4 session 5, G2)');assert.equal(green.checks.length,9);
 assert.equal(f.writes.length,writesBefore,'ci-run wrote nothing to GitHub');assert.ok(f.actions.seen.every(s=>s.startsWith('GET ')));
 await assert.rejects(()=>publisherFixture({repository:true}).call({action:'ci-run'}),reasonOf('NO_GRANT'),'it needs a grant for the job');
});
await provesAsync({...C,id:'v6885.focus_run_is_never_a_jobs_ci_evidence_only_a_push_run_is_read',sourceRef:'publisher.ciRunRead: runs whose event is push (or missing) only (v6.8.8.5 session 2, Gate 0)'},async()=>{
 const {f,head}=await pushedCi();
 // A newer focus run (dispatched by hand) is red; the older push run is the one to read.
 f.actions.runs.length=0;f.actions.runs.push({...runOf(21,head,'completed','success','2026-11-30T09:00:00Z'),event:'push'});f.actions.runs.push({...runOf(22,head,'completed','failure','2026-11-30T11:00:00Z'),event:'workflow_dispatch'});
 f.actions.jobs['21']=[{steps:[step('Typecheck','success')]}];
 const read=await f.call({action:'ci-run'});assert.equal(read.runId,21,'the push run is read, not the newer workflow_dispatch focus run (got run '+read.runId+', state '+read.state+')');assert.notEqual(read.state,'red','a focus run that failed must not turn the job red');
 // Only a focus run for the commit: there is no CI evidence at all.
 f.actions.runs.length=0;f.actions.runs.push({...runOf(23,head,'completed','success','2026-11-30T12:00:00Z'),event:'workflow_dispatch'});
 assert.deepEqual(await f.call({action:'ci-run'}),{state:'none',sha:head},'a green focus run alone is not CI evidence');
});
await provesAsync({...C,id:'v6884.c4.the_draft_pull_request_waits_for_a_green_run_for_exactly_that_commit',sourceRef:'publisher.previewPR / approvePR on the CI lane'},async()=>{
 const {f,head}=await pushedCi();const title='AI-authored fixture proposal';
 const preview=()=>f.call({action:'preview-pr',target:'baseline',title});
 await assert.rejects(preview,reasonOf('CI_NOT_FOUND','conflict'),'no run found yet');
 f.actions.runs.push(runOf(1,head,'in_progress',null));await assert.rejects(preview,reasonOf('CI_NOT_GREEN','conflict'),'still running');
 f.actions.runs.length=0;f.actions.runs.push(runOf(2,head,'completed','failure'));await assert.rejects(preview,reasonOf('CI_NOT_GREEN','conflict'));
 f.actions.runs.length=0;f.actions.runs.push(runOf(3,head,'completed','cancelled'));await assert.rejects(preview,reasonOf('CI_NOT_GREEN','conflict'),'a cancelled run is not a pass');
 f.actions.runs.length=0;f.actions.runs.push(runOf(4,'2'.repeat(40),'completed','success'));await assert.rejects(preview,reasonOf('CI_NOT_FOUND','conflict'),'green for another commit');
 stageSandboxRun(f,{id:5,sha:head,steps:[step('Typecheck','success'),step('Boot check','skipped'),step('Milestone grid','skipped')]});
 const p=await preview();assert.equal(p.head,head);assert.match(p.body,/CI Mac/);assert.match(p.body,/7 passed, 1 ran with an escalation: ci-quick-lane \(385 files ran and passed, none deferred; ESCALATED\), 1 not run: evals-package-build \(NEEDS_FULL_XCODE\)/,'the draft names the checks that ran and those that did not (receipt, not workflow steps)');assert.doesNotMatch(p.body,/not run[^,.]*ci-quick-lane/);assert.match(p.body,/Not qualification/);assert.equal(/closes?\b/i.test(p.body),false);
 // The run turned red between the preview and the approval: approving re-reads it.
 f.actions.runs.length=0;f.actions.runs.push(runOf(6,head,'completed','failure'));
 await assert.rejects(()=>f.call({action:'approve-pr',previewId:p.previewId,ownerApproved:true}),reasonOf('CI_NOT_GREEN','conflict'));assert.ok(!f.writes.some(w=>/\/pulls/.test(w)),'no pull request was opened');
 stageSandboxRun(f,{id:7,sha:head,log:sandboxLog(head,RUN_46470632142.filter(r=>r.status==='pass'))});
 const q=await preview();assert.doesNotMatch(q.body,/not run/);assert.match(q.body,/7 passed\./);
 // Green by the workflow but no readable receipt: not offered (evidence missing is neither green nor red).
 stageSandboxRun(f,{id:8,sha:head,log:sandboxLogOf(null)});await assert.rejects(preview,reasonOf('CI_EVIDENCE_MISSING','conflict'));stageSandboxRun(f,{id:9,sha:head,log:sandboxLog(head,RUN_46470632142.filter(r=>r.status==='pass'))});
 const pr=await f.call({action:'approve-pr',previewId:q.previewId,ownerApproved:true});assert.equal(pr.status,'STOP FOR OWNER SMOKE');assert.ok(f.writes.includes('POST /pulls'));
});
await provesAsync({...C,id:'v6884.c4.the_lane_marker_is_read_as_a_lane_and_both_lanes_refuse_local_runs',sourceRef:'remote-lane.mjs remoteLaneOf, latchRepositoryJob, enrollRemoteLane, requireLane'},async()=>{
 assert.deepEqual([...LATCHED_LANES],[REMOTE_LANE,CI_LANE]);
 const g=gitRepo();const ws=codeWorkspace(join(g.dir,'ws'),'job-lane')!;
 assert.equal(stage(ws,{kind:'root',path:g.root,rootId:'r',label:'r'},{repository:true}).ok,true);
 const rec=remoteLaneOf(ws.dir)!;assert.equal(rec.lane,CI_LANE);assert.deepEqual(rec.environments,[]);
 assert.deepEqual(latchRepositoryJob(ws),rec,'idempotent: never rewrites the record');
 assert.throws(()=>assert.ok(assertLocalExecutionAllowed(ws.repo)),(e:any)=>e.code==='LOCAL_EXECUTION_REFUSED','the CI lane refuses every local run');
 assert.throws(()=>buildSourceTransfer(ws,{gate:'x'}),/CI Mac/,'requireLane: the provider-sandbox actions need remote-verified');
 // Choosing the provider sandbox adds restriction and keeps the latch time.
 const moved=enrollRemoteLane(ws,{environmentId:'openai-shell'});assert.equal(moved.ok,true);assert.equal(moved.lane,REMOTE_LANE);assert.equal(moved.latchedAt,rec.latchedAt);assert.deepEqual(moved.environments,['openai-shell']);
 assert.equal(remoteLaneOf(ws.dir)?.lane,REMOTE_LANE);
 assert.throws(()=>enrollRemoteLane(ws,{environmentId:'anthropic-managed'}),/pinned to its original environment/);
 // A marker that is neither lane is still corrupt (fail closed); a job never staged as a repository job has no lane.
 const odd=codeWorkspace(join(g.dir,'ws'),'job-odd')!;mkdirSync(odd.dir,{recursive:true});writeFileSync(join(odd.dir,'remote-lane.json'),JSON.stringify({schema:1,lane:'something-else'}));
 assert.equal(remoteLaneOf(odd.dir)?.lane,'corrupt');
 const plain=codeWorkspace(join(g.dir,'ws'),'job-plain')!;assert.equal(stage(plain,{kind:'root',path:g.root,rootId:'r',label:'r'}).ok,true);assert.equal(remoteLaneOf(plain.dir),null,'the old folder copy is not latched');
 assert.equal(JSON.parse(readFileSync(plain.source,'utf8')).copyOf,undefined);
});
// ── v6.8.8.4 A6 (item 10): the bounded tail of a red run's failing job log, read only ───────────────────────────────
const stamp=(i:number)=>`2026-11-30T10:00:${String(i%60).padStart(2,'0')}.1234567Z `;
const logOf=(n:number)=>Array.from({length:n},(_,i)=>`${stamp(i)}line ${i+1} \u001b[31;1mred text\u001b[0m ok`).join('\n')+'\n';
await provesAsync({...C,id:'v6884.a6.a_red_run_brings_back_the_last_lines_of_its_failing_jobs_log_stripped_and_bounded',sourceRef:'service.jobLogTail (302 to an Actions storage host, one signed URL read without the token); publisher.ciRun logTail on red only'},async()=>{
 const {f,head}=await pushedCi();const writesBefore=f.writes.length;
 f.actions.runs.length=0;f.actions.runs.push(runOf(21,head,'completed','failure'));
 f.actions.jobs['21']=[{id:7001,conclusion:'success',steps:[step('Typecheck','success')]},{id:7002,conclusion:'failure',steps:[step('Typecheck','success'),step('Unit tests','failure'),step('Boot check','skipped')]}];
 f.actions.logs['7002']=logOf(300)+'\n\n'+stamp(1)+'x'.repeat(400)+'\n';   // a very long last line and blank lines at the end
 const red=await f.call({action:'ci-run'});
 assert.equal(red.state,'red');assert.deepEqual(red.failed,['Unit tests']);assert.deepEqual(red.notRun,['Boot check']);
 assert.ok(Array.isArray(red.logTail),'a red run carries logTail (before: none)');
 assert.equal(red.logTail.length,40,'the last 40 non-empty lines');
 assert.equal(red.logTail[38],'line 300 red text ok','timestamps and colour codes are gone; the last real line is where it should be');
 assert.equal(red.logTail[39],'x'.repeat(240),'a line is cut to 240 characters');
 assert.equal(red.logTail[0],'line 262 red text ok');
 assert.ok(red.logTail.every((l:string)=>l.length<=240&&!/\u001b/.test(l)&&!/^\d{4}-\d\d-\d\dT/.test(l)&&l.trim()!==''));
 // the wire: one authenticated GET for the redirect (never followed), then one unauthenticated read of the one signed URL; reads only
 assert.ok(f.actions.seen.includes('GET /actions/jobs/7002/logs'),f.actions.seen.join(' | '));
 assert.ok(!f.actions.seen.some(x=>x.includes('/jobs/7001/logs')),'only the failing job\'s log is read');
 assert.equal(f.actions.logRequests.length,1);assert.equal(f.actions.logRequests[0].authorization,null,'the token is never sent to the storage host');
 assert.equal(f.actions.logRequests[0].redirect,'error','a redirect from the signed URL is an error, not followed');
 assert.ok(new URL(f.actions.logRequests[0].url).hostname==='pipelines.actions.githubusercontent.com');
 assert.equal(f.writes.length,writesBefore,'nothing was written to GitHub');assert.ok(f.actions.seen.every(x=>x.startsWith('GET ')));
 assert.deepEqual(Object.keys(red).sort(),['conclusion','evidence','evidenceCode','failed','logTail','notRun','runId','sha','state','url'].sort());
 // a failing job whose log cannot be read leaves the rest of the run's facts alone
 f.actions.logs['7002']=undefined as never;delete f.actions.logs['7002'];
 const unread=await f.call({action:'ci-run'});assert.equal(unread.state,'red');assert.deepEqual(unread.failed,['Unit tests']);assert.ok(!('logTail' in unread),'no log: no logTail');
});
await provesAsync({...C,id:'v6884.a6.a_green_cancelled_or_running_run_has_no_log_tail_and_only_a_green_one_reads_its_sandbox_log_for_the_receipt',sourceRef:'publisher.ciRun: logTail only when state is red; the sandbox job log is read for the receipt on a finished, not cancelled, run (v6.8.8.4 session 5, G2)'},async()=>{
 const {f,head}=await pushedCi();
 f.actions.logs['7002']=logOf(5);
 for(const [id,status,conclusion,expected] of [[31,'completed','success','green'],[32,'completed','cancelled','cancelled'],[33,'in_progress',null,'running']] as const){
  f.actions.runs.length=0;f.actions.runs.push(runOf(id,head,status,conclusion));f.actions.jobs[String(id)]=[{id:7002,name:'sandbox-ci',conclusion:conclusion==='success'?'success':'failure',steps:[step('Unit tests',conclusion==='success'?'success':'failure')]}];
  const seenBefore=f.actions.seen.length;const r=await f.call({action:'ci-run'});
  assert.equal(r.state,expected);assert.ok(!('logTail' in r),expected+' carries no logTail');
  assert.equal(f.actions.seen.slice(seenBefore).some(x=>x.includes('/logs')),expected==='green',expected+(expected==='green'?': the log is read once, for the receipt':': no log was asked for'));
  if(expected==='green'){assert.equal(r.evidenceCode,'NO_RECEIPT_IN_LOG','this log has no receipt');assert.equal(f.actions.logRequests.length,1);}else assert.equal(r.evidenceCode,expected==='cancelled'?'RUN_CANCELLED':undefined);
 }
 assert.equal(f.actions.logRequests.length,1,'only the green run read a log');
});
await provesAsync({...C,id:'v6884.a6.a_log_redirect_to_another_host_or_scheme_is_refused_and_the_read_is_bounded',sourceRef:'service.jobLogTail: redirect:manual, host allowlist (actions.githubusercontent.com, blob.core.windows.net), https only, last maxBytes kept'},async()=>{
 // direct, with a substituted fetch
 const calls:Array<{url:string;init:RequestInit}>=[];
 const mk=(location:string|null,bodyOf:()=>Response|AsyncIterable<Uint8Array>|null=()=>null)=>createGitHubService({credentialStore:{read:async()=> 'tok'},fetchImpl:(async(url:string,init:RequestInit)=>{calls.push({url:String(url),init});
  if(String(url).startsWith('https://api.github.com/'))return new Response(null,{status:location==null?200:302,headers:location==null?{}:{Location:location}});
  const b=bodyOf();return b instanceof Response?b:new Response('should not be read');}) as never});
 for(const [bad,why] of [['https://evil.example.com/signed/1','another host'],['https://actions.githubusercontent.com.evil.example.com/x','a lookalike host'],['http://pipelines.actions.githubusercontent.com/x','plain http'],['https://169.254.169.254/latest/meta-data','an address'],['','no location']] as const){
  calls.length=0;await assert.rejects(()=>mk(bad).jobLogTail(7002),(e:unknown)=>e instanceof GitHubFault&&e.code==='invalid',why);
  assert.equal(calls.length,1,why+': the second fetch never happened');assert.equal(calls[0].init.redirect,'manual');
  assert.equal(new Headers(calls[0].init.headers).get('Authorization'),'Bearer tok');
 }
 // other first answers
 for(const [status,code] of [[401,'auth'],[403,'forbidden'],[404,'private'],[410,'private'],[200,'offline'],[500,'offline']] as const){
  const svc=createGitHubService({credentialStore:{read:async()=> 'tok'},fetchImpl:(async()=>new Response(null,{status}))as never});
  await assert.rejects(()=>svc.jobLogTail(7002),(e:unknown)=>e instanceof GitHubFault&&e.code===code,'status '+status);
 }
 for(const bad of [0,-1,1.5,'7002; rm','abc',NaN])await assert.rejects(()=>mk('https://x.blob.core.windows.net/a').jobLogTail(bad as never),(e:unknown)=>e instanceof GitHubFault&&e.code==='invalid',String(bad));
 // no token: not connected, nothing fetched
 let fetched=0;await assert.rejects(()=>createGitHubService({credentialStore:{read:async()=>''},fetchImpl:(async()=>{fetched++;return new Response('');})as never}).jobLogTail(7002),(e:unknown)=>e instanceof GitHubFault&&e.code==='not_connected');assert.equal(fetched,0);
 // bounded: a 3 MB log is read through, only its last 64 KiB kept, at most 40 lines of at most 240 characters
 const big=Array.from({length:60000},(_,i)=>`${stamp(i)}row ${i+1} \u001b[32mgreen\u001b[0m`).join('\n');
 assert.ok(big.length>1_500_000);
 const chunked=new Response(new ReadableStream({start(c){const b=Buffer.from(big);for(let i=0;i<b.length;i+=65536)c.enqueue(new Uint8Array(b.subarray(i,i+65536)));c.close();}}),{status:200});
 const tail=await mk('https://productionresultssa1.blob.core.windows.net/logs/1',()=>chunked).jobLogTail(7002);
 assert.equal(tail.length,40);assert.equal(tail.at(-1),'row 60000 green');assert.equal(tail[0],'row 59961 green');
 assert.ok(tail.every(l=>l.length<=240));
 const few=await mk('https://a.actions.githubusercontent.com/z',()=>new Response(`${stamp(1)}only\n\n  \n${stamp(2)}two\r\n`,{status:200})).jobLogTail(7002,{lines:5} as never);
 assert.deepEqual(few,['only','two'],'blank lines and CRLF handled; fewer lines than asked is fine');
 assert.deepEqual(await mk('https://a.actions.githubusercontent.com/z',()=>new Response(logOf(10),{status:200})).jobLogTail(7002,{lines:3,maxBytes:65536}),['line 8 red text ok','line 9 red text ok','line 10 red text ok'],'the lines option bounds the tail');
 // through the publisher: a redirect to another host leaves a red run red, with no tail and no second read
 const {f,head}=await pushedCi();f.actions.runs.length=0;f.actions.runs.push(runOf(41,head,'completed','failure'));f.actions.jobs['41']=[{id:7002,conclusion:'failure',steps:[step('Unit tests','failure')]}];
 f.actions.logs['7002']=logOf(50);f.actions.logHost='evil.example.com';
 const red=await f.call({action:'ci-run'});assert.equal(red.state,'red');assert.deepEqual(red.failed,['Unit tests']);assert.ok(!('logTail' in red),'a redirect to another host is refused');
 assert.equal(f.actions.logRequests.length,0,'the other host was never contacted');
});
// ── service.mjs · the /actions boundary ──────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.c4.the_service_allows_the_named_actions_reads_and_writes_and_the_job_branch_and_nothing_else',sourceRef:'service.mjs request(): actionsPath, gitPath'},async()=>{
 const seen:string[]=[];const svc=createGitHubService({credentialStore:{read:async()=> 'tok'},fetchImpl:(async(url:string,init:RequestInit)=>{seen.push((init.method??'GET')+' '+url.replace('https://api.github.com/repos/tylerboor-gif/LocAI-Studio',''));return new Response('{}',{status:200});}) as never});
 const sha='a'.repeat(40);
 await svc.request('GET',`/actions/workflows/sandbox-ci.yml/runs?head_sha=${sha}`);await svc.request('GET','/actions/runs/123/jobs');
 await svc.request('GET','/git/ref/heads/locai/job-abc-1');await svc.request('GET','/git/ref/heads/locai/issue-27-job-abc-1');
 assert.equal(seen.length,4);
 /* v6.8.8.12 s2B (Gate B), rule 19: Test Bench reads the workflows and runs, starts a workflow and cancels a run; those, and no other write. */
 for(const p of ['/actions/workflows','/actions/runs','/actions/workflows/other.yml/runs','/actions/workflows/sandbox-ci.yml/runs?head_sha='+sha+'&per_page=100','/actions/runs/123/artifacts?per_page=30'])await svc.request('GET',p);   /* v6.9 s3, rule 19: and a run's list of artifacts */
 await svc.request('POST','/actions/workflows/sandbox-ci.yml/dispatches');await svc.request('POST','/actions/runs/123/cancel');
 assert.equal(seen.length,11);
 const before=seen.length;
 const refused=[['GET','/actions/runs/123'],['GET','/actions/runs/123/logs'],['GET','/actions/runs/123/artifacts/4'],['GET','/actions/artifacts/123/zip'],['GET','/actions/workflows/123/runs'],['GET','/actions/runners'],
  ['GET','/actions/workflows/sandbox-ci.yml/runs?head_sha=main'],['GET','/actions/runs?actor=x'],['GET','/actions/secrets'],['GET','/actions/runs/abc/jobs'],['GET','/actions/runs/123/jobs/../logs'],
  ['POST','/actions/runs/123/rerun'],['GET','/actions/runs/123/cancel'],['POST','/actions/runs/123/jobs'],['PATCH','/actions/runs/123/jobs'],['DELETE','/actions/runs/123'],['POST',`/actions/workflows/sandbox-ci.yml/runs?head_sha=${sha}`],['GET','/actions/workflows/sandbox-ci.yml/dispatches'],
  ['GET','/git/refs/heads/locai/../main'],['PATCH','/git/refs/heads/main'],['GET','/git/ref/heads/..']] as const;
 for(const [m,p] of refused)await assert.rejects(()=>svc.request(m,p),(e:unknown)=>e instanceof GitHubFault&&e.code==='invalid',m+' '+p);
 assert.equal(seen.length,before,'a refused request never reached the network');
});
} finally {for(const d of [...fixtures,...scratch])rmSync(d,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.8.4 Gate C launcher: the copy is the commit, named refusals, the CI lane, the actions boundary');
