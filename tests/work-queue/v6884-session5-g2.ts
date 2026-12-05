// v6.8.8.4 session 5, Gate G2 — "what ran, shown as what ran". A finished sandbox-ci run is judged by the receipt its job printed
// to its log (between two whole-line markers), not by the workflow's one step. The real publisher reads it through the stand-in
// GitHub of tests/support/publisherFixture.ts (the log behind the 302), trusts it only when well formed, hash-true, for this
// commit, stage sandbox-ci and VALID, and names each check: passed, failed, not run, not applicable. $0, no network.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {rmSync,writeFileSync} from 'node:fs';
import {GitHubFault,REFUSAL_REASONS} from '../../scripts/github/service.mjs';
import {provesAsync,proves,finishEvidenceSuite} from '../support/evidence';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {RUN_46470632142,sandboxReceipt,sandboxLogOf,sandboxLog,stageSandboxRun,ciReceiptFields,payloadHash} from '../support/sandboxCi';
import {ciVerdict,ciCoverage,ciCoverageLine,ciRunLine,ciVerifyCodeChange,type CiRun} from '../../src/utils/hubCiLane';
import {setGitHubTransportForTests} from '../../src/utils/githubClient';
import {ensureJobsLoaded,setJobs,getJobs,newJob,recordCiRun} from '../../src/utils/hub';
import {ensureProjectsLoaded,setProjects} from '../../src/utils/projectStore';
import {newBuildRecord} from '../../src/utils/hubBuild';

const C={claim:'v6884.session5_g2' as never,evidence:'production-behavior' as const};
const reasonOf=(reason:string|null,code?:string)=>(e:unknown)=>e instanceof GitHubFault&&e.reason===reason&&(code===undefined||e.code===code);
async function pushedCi(){
 const f=publisherFixture({repository:true});await f.auth({issue:null});writeFileSync(`${f.ws.repo}/index.js`,'console.log("g2");\n');
 const c=await f.call({action:'checkpoint',gate:'g2-1',wip:true});return {f,head:c.sha as string};
}
const title='AI-authored fixture proposal';
/* v6.8.8.5 Gate A (A7): a row from a real receipt carries the check's own counts (files, passed, deferred) when its metrics have them. */
const row=(id:string,result:string,code='OK',counts:Record<string,number>={})=>({id,result,code,...counts});
try {
// ── a · the real shape of run 46470632142 ───────────────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.g2.a_green_run_with_a_trusted_receipt_names_its_nine_checks_seven_passed_two_not_run',sourceRef:'service.sandboxReceiptText → publisher.sandboxEvidence → ciRun; hubCiLane ciVerdict / ciRunLine'},async()=>{
 const {f,head}=await pushedCi();
 // Every GitHub step succeeded (the workflow has one step for the whole stage); the receipt is in the log after the echoed script.
 const log=sandboxLog(head);
 assert.match(log,/^2026-11-30T17:34:\d\d\.\d{7}Z {3}echo '===== LOCAI SANDBOX RECEIPT JSON BEGIN ====='$/m,'the log carries the echoed script line, stamped, as GitHub writes it');
 stageSandboxRun(f,{id:46470632142,sha:head,log});
 const run=await f.call({action:'ci-run'});
 assert.equal(run.state,'green');assert.equal(run.evidence,'receipt');assert.equal(run.evidenceCode,undefined);assert.equal(run.runId,46470632142);
 assert.equal(run.checks.length,9);
 assert.deepEqual(run.checks.filter((c:any)=>c.result==='passed').map((c:any)=>c.id),['kit-self-check','ci-typecheck','ci-build','native-apps-build','browser-sim-mac','ci-swift-tests','design-lint']);
 assert.deepEqual(run.checks.filter((c:any)=>c.result==='not run'),[row('evals-package-build','not run','NEEDS_FULL_XCODE'),row('ci-quick-lane','not run','ESCALATED',{files:385,passed:385})]);
 assert.equal(run.checks.some((c:any)=>c.result==='failed'),false);
 assert.ok(f.actions.seen.every((s:string)=>s.startsWith('GET ')),'reading the receipt only reads');assert.ok(f.actions.seen.includes(`GET /actions/jobs/${46470632142*10+1}/logs`));
 // The sentence names what ran, not "green".
 const line=ciRunLine(run);
 /* v6.8.8.5 Gate A (A7): the quick lane ran 385 files and escalated: it is said as that, not as "not run"; the Swift check says its 15 files. */
 assert.match(line,new RegExp(`^Sandbox CI green for ${head.slice(0,10)}: 7 passed \\(.*ci-swift-tests \\(15 files ran and passed, none deferred\\).*\\), 1 ran with an escalation: ci-quick-lane \\(385 files ran and passed, none deferred; ESCALATED.*\\), 1 not run: evals-package-build \\(NEEDS_FULL_XCODE\\)\\.$`));
 assert.equal(ciVerdict(run),'green');
 // The draft preview is allowed and its body names the checks.
 const p=await f.call({action:'preview-pr',target:'baseline',title});
 assert.match(p.body,/7 passed, 1 ran with an escalation: ci-quick-lane \(385 files ran and passed, none deferred; ESCALATED\), 1 not run: evals-package-build \(NEEDS_FULL_XCODE\)/);assert.doesNotMatch(p.body,/step\(s\) not run/);assert.doesNotMatch(p.body,/not run[^,.]*ci-quick-lane/);
 // The same through the Hub's ciVerifyCodeChange: the real publisher's ci-run answer, the checkpoint stood in (it only names the sha).
 const transport=(actionsOf:(b:any)=>Promise<unknown>)=>setGitHubTransportForTests((async(input:RequestInfo|URL,init?:RequestInit)=>{
  if(String(input).endsWith('/session'))return new Response(JSON.stringify({ok:true,value:{capability:'c',expiresAt:Date.now()+60000}}),{status:200});
  const b=JSON.parse(String(init?.body));return new Response(JSON.stringify({ok:true,value:b.action==='checkpoint'?{sha:head,state:'pushed'}:await actionsOf({...b,jobId:f.ws.jobId})}),{status:200});
 }) as typeof fetch);
 try{
  transport(b=>f.publisher.handle(b));
  const ok=await ciVerifyCodeChange('job1','g2',undefined,{waitMs:1000,pollMs:1});
  assert.equal(ok.passed,true);assert.equal(ok.inconclusive,undefined);assert.match(ok.detail,/^Sandbox CI green for [0-9a-f]{10}: 7 passed .*1 ran with an escalation: ci-quick-lane .*1 not run: evals-package-build \(NEEDS_FULL_XCODE\)\./);
  stageSandboxRun(f,{id:2,sha:head,log:sandboxLogOf(null)});
  const missing=await ciVerifyCodeChange('job1','g2',undefined,{waitMs:1000,pollMs:1});
  assert.equal(missing.passed,false);assert.equal(missing.inconclusive,'unavailable','evidence missing is inconclusive: not red, not green');assert.match(missing.detail,/evidence missing.*Not counted as green/);
 }finally{setGitHubTransportForTests(null);}
});

// ── b · no receipt in the log ───────────────────────────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.g2.a_green_run_whose_log_has_no_receipt_is_evidence_missing_not_green_and_not_red',sourceRef:'publisher.sandboxEvidence NO_RECEIPT_IN_LOG; ciGate CI_EVIDENCE_MISSING; hubCiLane ciVerdict / ciRunLine'},async()=>{
 const {f,head}=await pushedCi();
 // The log quotes the markers only inside the echoed script (not whole lines): that is no receipt.
 stageSandboxRun(f,{id:1,sha:head,log:sandboxLogOf(null)});
 const run=await f.call({action:'ci-run'});
 assert.equal(run.state,'green','the workflow itself was green');assert.equal(run.evidence,'missing');assert.equal(run.evidenceCode,'NO_RECEIPT_IN_LOG');assert.equal(run.checks,undefined);
 assert.equal(ciVerdict(run),'evidence-missing');assert.notEqual(ciVerdict(run),'red');assert.notEqual(ciVerdict(run),'green');
 const line=ciRunLine(run);assert.match(line,/evidence missing/);assert.match(line,/Not counted as green: open the run, then press Recheck\./);assert.doesNotMatch(line,/^Sandbox CI green/);
 assert.match(line,/NO_RECEIPT_IN_LOG/);
 await assert.rejects(()=>f.call({action:'preview-pr',target:'baseline',title}),reasonOf('CI_EVIDENCE_MISSING','conflict'));
 assert.ok(!f.writes.some((w:string)=>/\/pulls/.test(w)),'no pull request');
 // An unterminated block (a BEGIN marker, no END) is no receipt either.
 stageSandboxRun(f,{id:2,sha:head,log:sandboxLogOf(JSON.stringify(sandboxReceipt(head))).replace(/^.*SANDBOX RECEIPT JSON END =====$/m,'')});
 assert.equal((await f.call({action:'ci-run'})).evidenceCode,'NO_RECEIPT_IN_LOG','a block that never ends is not read');
 // A run with no job at all (nothing to read): NO_SANDBOX_JOB; a cancelled run is not asked for a receipt.
 f.actions.runs.length=0;f.actions.runs.push({id:3,head_sha:head,status:'completed',conclusion:'success',created_at:'2026-11-30T10:00:00Z'});f.actions.jobs['3']=[];
 const nojob=await f.call({action:'ci-run'});assert.deepEqual([nojob.evidence,nojob.evidenceCode],['missing','NO_SANDBOX_JOB']);
 stageSandboxRun(f,{id:4,sha:head,conclusion:'cancelled'});
 const cancelled=await f.call({action:'ci-run'});assert.deepEqual([cancelled.state,cancelled.evidence,cancelled.evidenceCode],['cancelled','missing','RUN_CANCELLED']);
 // Two jobs, none named sandbox-ci: no guess.
 f.actions.runs.length=0;f.actions.runs.push({id:5,head_sha:head,status:'completed',conclusion:'success',created_at:'2026-11-30T10:00:00Z'});f.actions.jobs['5']=[{id:51,name:'a',conclusion:'success',steps:[]},{id:52,name:'b',conclusion:'success',steps:[]}];
 assert.equal((await f.call({action:'ci-run'})).evidenceCode,'NO_SANDBOX_JOB');
});

// ── c · each trust rule ────────────────────────────────────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.g2.a_receipt_is_trusted_only_for_this_commit_this_stage_valid_and_hash_true',sourceRef:'publisher.sandboxEvidence: RECEIPT_OTHER_COMMIT, RECEIPT_OTHER_STAGE, RECEIPT_INVALID, RECEIPT_HASH_MISMATCH, RECEIPT_NOT_JSON, RECEIPT_MALFORMED, LOG_NOT_READABLE'},async()=>{
 const {f,head}=await pushedCi();const other='9'.repeat(40);
 const codeFor=async(log:string|null,id=1)=>{stageSandboxRun(f,{id,sha:head,log});const r=await f.call({action:'ci-run'});assert.equal(r.state,'green');assert.equal(r.evidence,'missing',String(r.evidenceCode));assert.equal(r.checks,undefined);assert.equal(ciVerdict(r),'evidence-missing');return r.evidenceCode as string;};
 const logOfReceipt=(r:unknown)=>sandboxLogOf(JSON.stringify(r));
 assert.equal(await codeFor(logOfReceipt(sandboxReceipt(other))),'RECEIPT_OTHER_COMMIT','a receipt for another commit');
 assert.equal(await codeFor(logOfReceipt(sandboxReceipt(head,RUN_46470632142,{stage:'check-up'}))),'RECEIPT_OTHER_STAGE','a receipt for another stage');
 assert.equal(await codeFor(logOfReceipt(sandboxReceipt(head,RUN_46470632142,{dirty:true}))),'RECEIPT_INVALID','an INVALID receipt (a dirty tree)');
 const tampered=sandboxReceipt(head);tampered.results[1].durationMs+=1;
 assert.equal(await codeFor(logOfReceipt(tampered)),'RECEIPT_HASH_MISMATCH','a field changed under the old hash');
 const flipped=sandboxReceipt(head);flipped.results[1].status='fail';
 assert.equal(await codeFor(logOfReceipt(flipped)),'RECEIPT_MALFORMED','a status changed without its counts is not the receipt shape');
 const reshaped={...sandboxReceipt(head),extra:1};
 assert.equal(await codeFor(logOfReceipt(reshaped)),'RECEIPT_MALFORMED','an unknown field is not the receipt shape');
 assert.equal(await codeFor(sandboxLogOf('{this is not json')),'RECEIPT_NOT_JSON','not JSON');
 // A receipt a person re-signed for the wrong commit is still the wrong commit: the hash alone is not enough.
 const resigned=sandboxReceipt(other);assert.equal(resigned.payloadSha256,payloadHash(resigned));
 assert.equal(await codeFor(logOfReceipt(resigned)),'RECEIPT_OTHER_COMMIT');
 // A log that is not there (404) and a token that cannot read job logs (403): the run is green, the evidence is missing, the code says why.
 assert.equal(await codeFor(null),'LOG_NOT_READABLE','no log served: private/404');
 const real=f.service.sandboxReceiptText;
 try{
  f.service.sandboxReceiptText=async()=>{throw new GitHubFault('forbidden',403);};
  assert.equal(await codeFor(logOfReceipt(sandboxReceipt(head)),6),'LOG_NOT_READABLE','403: the token cannot read the job log');
  f.service.sandboxReceiptText=async()=>{throw new GitHubFault('not_connected',401);};
  assert.equal(await codeFor(logOfReceipt(sandboxReceipt(head)),7),'NOT_CONNECTED');
  f.service.sandboxReceiptText=async()=>{throw new GitHubFault('offline',503);};
  assert.equal(await codeFor(logOfReceipt(sandboxReceipt(head)),8),'LOG_NOT_READ');
 }finally{f.service.sandboxReceiptText=real;}
 // The service itself: a 403 on the log GET is a `forbidden` fault, and a quoted marker line is not the marker.
 const {createGitHubService}=await import('../../scripts/github/service.mjs');
 const svc=createGitHubService({credentialStore:{read:async()=>'t'},fetchImpl:(async()=>new Response('{}',{status:403})) as typeof fetch});
 await assert.rejects(()=>svc.sandboxReceiptText(1),(e:unknown)=>e instanceof GitHubFault&&e.code==='forbidden');
 // Nothing is trusted that the publisher did not verify: with the real reader back, a good receipt is read again.
 assert.equal((await (async()=>{stageSandboxRun(f,{id:9,sha:head});return f.call({action:'ci-run'});})()).evidence,'receipt');
});

// ── d · a green workflow whose receipt has a failed check ─────────────────────────────────────────────────────────
await provesAsync({...C,id:'v6884.g2.a_green_workflow_with_a_failed_check_in_its_receipt_is_red_and_the_draft_is_refused',sourceRef:'hubCiLane ciVerdict (failed check → red); publisher.ciGate CI_NOT_GREEN'},async()=>{
 const {f,head}=await pushedCi();
 const results=RUN_46470632142.map(r=>r.id==='ci-swift-tests'?{...r,status:'fail' as const,code:'SWIFT_TEST_FAILED'}:r);
 stageSandboxRun(f,{id:1,sha:head,log:sandboxLog(head,results)});
 const run=await f.call({action:'ci-run'});
 assert.equal(run.state,'green','GitHub says success: the stage exits 0 whatever its checks say');assert.equal(run.evidence,'receipt');
 assert.deepEqual(run.checks.filter((c:any)=>c.result==='failed'),[row('ci-swift-tests','failed','SWIFT_TEST_FAILED',{files:15,passed:15})]);
 assert.equal(ciVerdict(run),'red');
 assert.match(ciRunLine(run),/^Sandbox CI finished for [0-9a-f]{10} with a failed check: 6 passed, 1 failed: ci-swift-tests \(SWIFT_TEST_FAILED\), 1 ran with an escalation: ci-quick-lane .*, 1 not run: /);
 await assert.rejects(()=>f.call({action:'preview-pr',target:'baseline',title}),reasonOf('CI_NOT_GREEN','conflict'));
 // Approval reads the run again: a preview taken while it was fine is refused once the receipt says a check failed.
 stageSandboxRun(f,{id:2,sha:head});const p=await f.call({action:'preview-pr',target:'baseline',title});
 stageSandboxRun(f,{id:3,sha:head,log:sandboxLog(head,results)});
 await assert.rejects(()=>f.call({action:'approve-pr',previewId:p.previewId,ownerApproved:true}),reasonOf('CI_NOT_GREEN','conflict'));assert.ok(!f.writes.some((w:string)=>/\/pulls/.test(w)));
 // And the same for evidence that went missing between preview and approval.
 stageSandboxRun(f,{id:4,sha:head,log:sandboxLogOf(null)});
 await assert.rejects(()=>f.call({action:'approve-pr',previewId:p.previewId,ownerApproved:true}),reasonOf('CI_EVIDENCE_MISSING','conflict'));
 stageSandboxRun(f,{id:5,sha:head});const q=await f.call({action:'preview-pr',target:'baseline',title});
 assert.equal((await f.call({action:'approve-pr',previewId:q.previewId,ownerApproved:true})).status,'STOP FOR OWNER SMOKE');
});
await provesAsync({...C,id:'v6884.g2.the_new_refusal_reasons_are_named',sourceRef:'service.REFUSAL_REASONS'},async()=>{
 for(const r of ['CI_EVIDENCE_MISSING','SUMMARY_NOT_THIS_HEAD'])assert.ok(REFUSAL_REASONS.includes(r),r);
});

// ── e · the pure functions, and what the receipt on the job keeps ──────────────────────────────────────────────────
proves({...C,id:'v6884.g2.ci_verdict_coverage_and_the_coverage_line_over_synthetic_rows'  as never,sourceRef:'hubCiLane.ts ciVerdict, ciCoverage, ciCoverageLine'},()=>{
 const sha='e'.repeat(40);const checks=[row('a','passed'),row('b','passed'),row('c','not run','NEEDS_FULL_XCODE'),row('d','not applicable','NOT_ON_THIS_MAC'),row('e','failed','BOOM')] as any;
 const g={state:'green',evidence:'receipt',checks:checks.filter((c:any)=>c.result!=='failed')} as const;
 assert.equal(ciVerdict(g),'green');
 assert.equal(ciVerdict({state:'green',evidence:'receipt',checks}),'red','one failed check');
 assert.equal(ciVerdict({state:'green',evidence:'missing'}),'evidence-missing');assert.equal(ciVerdict({state:'green'}),'evidence-missing','no evidence field');
 assert.equal(ciVerdict({state:'green',evidence:'receipt',checks:[]}),'evidence-missing','a receipt with no checks says nothing');
 assert.equal(ciVerdict({state:'green',evidence:'missing',checks:g.checks}),'evidence-missing','checks without trusted evidence do not count');
 assert.equal(ciVerdict({state:'red'}),'red');for(const s of ['running','cancelled','none'] as const)assert.equal(ciVerdict({state:s}),s);
 assert.deepEqual(ciCoverage(g),{evidence:'receipt',passed:['a','b'],failed:[],notRun:['c (NEEDS_FULL_XCODE)'],notApplicable:['d (NOT_ON_THIS_MAC)']});
 assert.deepEqual(ciCoverage({evidence:'receipt',checks}).failed,['e (BOOM)']);
 assert.deepEqual(ciCoverage({evidence:'missing',evidenceCode:'RECEIPT_OTHER_COMMIT'}),{evidence:'missing',evidenceCode:'RECEIPT_OTHER_COMMIT',passed:[],failed:[],notRun:[],notApplicable:[]});
 assert.equal(ciCoverage({evidence:'receipt',checks:[]}).evidence,'missing');
 assert.equal(ciCoverageLine(g),'2 passed, 1 not run: c (NEEDS_FULL_XCODE), 1 not applicable: d (NOT_ON_THIS_MAC)');
 assert.equal(ciCoverageLine({evidence:'receipt',checks}),'2 passed, 1 failed: e (BOOM), 1 not run: c (NEEDS_FULL_XCODE), 1 not applicable: d (NOT_ON_THIS_MAC)');
 assert.equal(ciCoverageLine({evidence:'missing',evidenceCode:'NO_RECEIPT_IN_LOG'}),"evidence missing: the run's receipt could not be read (NO_RECEIPT_IN_LOG)");
 assert.equal(ciRunLine({state:'green',sha,...ciReceiptFields()}),'Sandbox CI green for eeeeeeeeee: 7 passed, 2 not run: evals-package-build (NEEDS_FULL_XCODE), ci-quick-lane (ESCALATED).');
 assert.match(ciRunLine({state:'red',sha,failed:['Unit tests']}),/^Sandbox CI failed for eeeeeeeeee at: Unit tests\.$/,'a red workflow keeps its words');
});
await provesAsync({...C,id:'v6884.g2.the_job_receipt_keeps_the_checks_and_the_evidence_and_passes_only_on_a_green_verdict'  as never,sourceRef:'hub.ts recordCiRun (ci.evidence, ci.evidenceCode, ci.checks, passed from ciVerdict)'},async()=>{
 await ensureJobsLoaded();await ensureProjectsLoaded();setProjects([]);setJobs([]);
 const sha='c'.repeat(40);
 const make=()=>{const j=newJob('Change the message','','Say it.',{output:'job',jobCeilingUsd:2} as never);j.codeJob={mode:'fix',source:{kind:'root',rootId:'self'},staged:{at:1,baseFingerprint:'f',files:3,label:'self'}} as never;j.build=newBuildRecord(null,'self');setJobs([j]);return j.id;};
 const last=(id:string)=>getJobs().find(j=>j.id===id)!.build!.receipts.at(-1)!;
 const green:CiRun={state:'green',sha,runId:21,url:'https://github.com/x/y/actions/runs/21',notRun:[],...ciReceiptFields()};
 let id=make();recordCiRun(id,green);
 let r=last(id);assert.equal(r.passed,true);assert.equal(r.gate,'ci-21');assert.equal(r.ci?.evidence,'receipt');assert.equal(r.ci?.checks?.length,9);assert.deepEqual([r.checksPassed,r.checksFailed],[7,0]);
 assert.deepEqual(r.ci?.checks?.find(c=>c.id==='ci-quick-lane'),row('ci-quick-lane','not run','ESCALATED'));
 assert.match(getJobs()[0].build!.events.at(-1)!.text,/^Sandbox CI green for cccccccccc: 7 passed, 2 not run/);
 // The workflow was green but the receipt could not be read: passed false, the code kept, and it is not counted as a failed check.
 id=make();recordCiRun(id,{state:'green',sha,runId:22,evidence:'missing',evidenceCode:'NO_RECEIPT_IN_LOG'});
 r=last(id);assert.equal(r.passed,false);assert.equal(r.ci?.state,'green');assert.equal(r.ci?.evidence,'missing');assert.equal(r.ci?.evidenceCode,'NO_RECEIPT_IN_LOG');assert.equal(r.ci?.checks,undefined);assert.deepEqual([r.checksPassed,r.checksFailed],[0,0]);
 assert.match(getJobs()[0].build!.events.at(-1)!.text,/evidence missing/);
 // A green workflow with a failed check in its receipt is a failed receipt.
 id=make();recordCiRun(id,{state:'green',sha,runId:23,...ciReceiptFields(RUN_46470632142.map(x=>x.id==='ci-build'?{...x,status:'fail' as const,code:'BUILD_FAILED'}:x))});
 r=last(id);assert.equal(r.passed,false);assert.equal(r.checksFailed,1);assert.equal(r.ci?.checks?.filter(c=>c.result==='failed').length,1);
 // The same run read again with better evidence replaces the receipt; the same evidence again changes nothing.
 id=make();recordCiRun(id,{state:'green',sha,runId:24,evidence:'missing',evidenceCode:'NO_RECEIPT_IN_LOG'});recordCiRun(id,{state:'green',sha,runId:24,...ciReceiptFields()});
 assert.equal(getJobs()[0].build!.receipts.filter(x=>x.gate==='ci-24').length,1);assert.equal(last(id).passed,true,'press Recheck: the receipt is read this time');
 const n=getJobs()[0].build!.events.length;recordCiRun(id,{state:'green',sha,runId:24,...ciReceiptFields()});assert.equal(getJobs()[0].build!.events.length,n,'no duplicate event');
 setJobs([]);
});
} finally {for(const d of fixtures)rmSync(d,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.8.4 session 5 G2: what ran, shown as what ran (the sandbox receipt in the job log, its trust rules, the verdict)');
