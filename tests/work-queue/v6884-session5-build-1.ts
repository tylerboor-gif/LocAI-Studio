// v6.8.8.4 session 5 — probe `build-1` run end to end at $0: the probe's own run(ctx) against the real GitHub service over the
// local bare-repository stand-in (tests/support/publisherFixture.ts) with an Actions stand-in. Real owner presence is a recorder.
// The probe's own stage, grant, change, the Hub's ciVerifyCodeChange (bundled by the probe), preview-pr/approve-pr and the read-back.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {rmSync,symlinkSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {GitHubFault} from '../../scripts/github/service.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {stageSandboxRun} from '../support/sandboxCi';
import {pathToFileURL} from 'node:url';
// Loaded natively (not bundled into this test): the probe bundles the Hub's CI lane with esbuild at run time, as it does on Ty's Mac.
const probe:any=await import(pathToFileURL(resolve('scripts/probe/probes/build-1.mjs')).href);
const native:any=await import(pathToFileURL(resolve('scripts/github/service.mjs')).href);
/** The native module's fault class is not this test's bundled one; the publisher the probe builds tells them apart with instanceof. */
const asNative=(e:any)=>e instanceof GitHubFault?new native.GitHubFault(e.code,e.status,e.retryAt,e.detail,e.reason):e;
const {run,REHEARSAL_DIR}=probe as {run:(ctx:any)=>Promise<any>;REHEARSAL_DIR:string};

const C={claim:'v6884.session5_build_1' as never,evidence:'production-behavior' as const};
const SRC=resolve('src');
type Opts={decline?:number;ci?:'green'|'red';forbidden?:boolean};
/** One rehearsal: the fixture's folder is the probe's root (origin: the LocAI URL, branch `baseline`, on the stand-in); the Hub's
 *  source is linked in untracked so the probe can bundle the Hub's CI lane from `ctx.root`. The CI stand-in says `running` on the
 *  first read and the final answer after. */
async function rehearse({decline=0,ci='green',forbidden=false}:Opts={}){
 const f=publisherFixture();symlinkSync(SRC,join(f.root,'src'));
 const dialogs:string[]=[],logs:string[]=[];let ciReads=0;
 const real=f.service;
 const service={...real,request:async(method:string,path:string,o?:any)=>{
  const m=path.match(/^\/actions\/workflows\/sandbox-ci\.yml\/runs\?head_sha=([a-f0-9]{40})$/);
  if(m){
   if(forbidden)throw new native.GitHubFault('forbidden',403);
   ciReads+=1;
   if(ciReads===1){f.actions.runs.length=0;f.actions.runs.push({id:777,head_sha:m[1],status:'in_progress',conclusion:null,created_at:'2026-11-30T10:00:00Z'});}
   else stageSandboxRun(f,{id:777,sha:m[1],conclusion:ci==='green'?'success':'failure'});
  }
  try{return await real.request(method,path,o);}catch(e){throw asNative(e);}
 }} as typeof real;
 const ownerPresence=async(review:any)=>{dialogs.push(review?.kind);if(dialogs.length<=decline)throw new Error('declined');};
 const result=await run({root:f.root,githubService:service,ownerPresence,waitMs:20000,pollMs:5,log:(s:string)=>logs.push(s)});
 const jobRefs=f.git(f.remote,['for-each-ref','--format=%(refname) %(objectname)','refs/heads/locai/']).split('\n').filter(Boolean);
 const pushes=f.writes.filter(w=>w==='POST /git/refs'||w.startsWith('PATCH /git/refs/heads/locai/'));
 return {f,result,dialogs,logs,ciReads,jobRefs,pushes};
}
const flat=(m:Record<string,unknown>)=>Object.values(m).every(v=>typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v)));
try {
// Warm-up outside any check: the first run loads the probe's lazy modules, whose source reads are not what a check proves.
await rehearse({decline:1});
await provesAsync({...C,id:'v6884.build1.a_declined_grant_dialog_is_named_and_nothing_is_pushed',sourceRef:'probes/build-1.mjs run → publisher authorize OWNER_DECLINED'},async()=>{
 const {f,result,dialogs,jobRefs,pushes}=await rehearse({decline:1});
 assert.deepEqual([result.status,result.code],['fail','GRANT_DECLINED']);
 assert.deepEqual(dialogs,['publishing-grant']);assert.equal(jobRefs.length,0);assert.deepEqual(pushes,[]);assert.equal(result.metrics.granted,false);assert.ok(flat(result.metrics));
 assert.ok(!f.writes.some(w=>w.includes('/pulls')));
});
await provesAsync({...C,id:'v6884.build1.reaches_the_draft_with_two_dialogs_one_push_one_file_and_a_read_back',sourceRef:'probes/build-1.mjs run → publisher authorize / workspace_write / hubCiLane ciVerifyCodeChange / preview-pr / approve-pr'},async()=>{
 const {f,result,dialogs,jobRefs,pushes,ciReads,logs}=await rehearse();
 assert.deepEqual([result.status,result.code],['pass','REACHED_THE_DRAFT'],JSON.stringify(result.metrics)+logs.join('|'));
 assert.deepEqual(dialogs,['publishing-grant','draft-pull-request']);
 assert.equal(jobRefs.length,1);assert.match(jobRefs[0],/^refs\/heads\/locai\/job-build1-/);
 assert.equal(pushes.length,1,'exactly one push: '+pushes.join(', '));
 const tip=jobRefs[0].split(' ')[1];
 const changed=f.git(f.remote,['diff','--name-status',f.baseSHA,tip]).split('\n').filter(Boolean);
 assert.equal(changed.length,1,changed.join(', '));assert.match(changed[0],new RegExp('^A\\t'+REHEARSAL_DIR.replace(/[./]/g,'\\$&')+'build-1-build1-[a-z0-9]+\\.md$'));
 assert.ok(ciReads>=2,'the first read said running, a later one green: '+ciReads);
 const m=result.metrics;
 assert.equal(m.pushed,true);assert.equal(m.changeWritten,true);assert.equal(m.granted,true);assert.equal(m.ciReads,2,'the first ci-run read said running, the second green');assert.equal(m.ciEvidence,true);
 assert.equal(m.ciChecks,9);assert.equal(m.ciChecksPassed,7);assert.equal(m.ciChecksNotRun,2);assert.equal(m.ciChecksFailed,0);
 assert.equal(m.stepReached,6);assert.equal(m.dialogsShown,2);assert.equal(m.prNumber,1);
 for(const k of ['draftOpened','readbackDraft','readbackHead','readbackCommit','readbackTarget'])assert.equal((m as any)[k],true,k);
 assert.ok(flat(m),'numbers and booleans only: '+JSON.stringify(m));
 const out=JSON.stringify(result);for(const leak of [tip,f.baseSHA,f.root,'locai/job-'])assert.ok(!out.includes(leak),'leaked '+leak);
 const pr=await f.service.request('GET','/pulls/1',{fresh:true});
 assert.equal(pr.draft,true);assert.equal(pr.base.ref,'baseline');assert.equal(pr.head.sha,tip);
 assert.match(f.git(f.root,['status','--porcelain']),/^\?\? src$/m,'the folder is untouched (only the test\'s link and the fixture\'s own file)');
});
await provesAsync({...C,id:'v6884.build1.a_red_run_is_named_and_no_draft_dialog_opens',sourceRef:'probes/build-1.mjs run → hubCiLane ciVerifyCodeChange red → CI_RED'},async()=>{
 const {f,result,dialogs,jobRefs,pushes}=await rehearse({ci:'red'});
 assert.deepEqual([result.status,result.code],['fail','CI_RED'],JSON.stringify(result.metrics));
 assert.deepEqual(dialogs,['publishing-grant'],'no draft dialog');assert.equal(jobRefs.length,1);assert.equal(pushes.length,1);assert.ok(!f.writes.some(w=>w==='POST /pulls'));assert.ok(flat(result.metrics));
});
await provesAsync({...C,id:'v6884.build1.a_403_on_the_actions_read_is_named_not_readable',sourceRef:'probes/build-1.mjs run → ciReadFault forbidden → ACTIONS_NOT_READABLE'},async()=>{
 const {f,result,dialogs,pushes}=await rehearse({forbidden:true});
 assert.deepEqual([result.status,result.code],['fail','ACTIONS_NOT_READABLE'],JSON.stringify(result.metrics));
 assert.deepEqual(dialogs,['publishing-grant']);assert.equal(pushes.length,1);assert.ok(!f.writes.some(w=>w==='POST /pulls'));assert.ok(flat(result.metrics));
});
} finally {for(const d of fixtures)rmSync(d,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.8.4 session 5: probe build-1 end to end at $0 (two dialogs, one push, one file, the draft read back)');
