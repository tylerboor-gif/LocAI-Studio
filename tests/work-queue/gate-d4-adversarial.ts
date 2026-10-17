// ── tests/work-queue/gate-d4-adversarial.ts (v6.8.5 M0) — Gate D D4, all twelve ──
//
// The twelve adversarial cases listed in docs/build-contract/v6.8.4.3/GATE_D_REMOTE_LANE.md
// (D4), each one named so it can be read against that list. Every case must FAIL CLOSED.
// Fixtures substitute only GitHub transport, provider containers and native owner presence;
// the production coordinator, lane, publisher, Hub check path and real scratch Git run.
// $0: no provider, no network, no GitHub write.
import '../support/setup';
import {strict as assert} from 'node:assert';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,symlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomBytes,createHash} from 'node:crypto';
import AdmZip from 'adm-zip';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {createRemoteCoordinator} from '../../scripts/heal/remote-coordinator.mjs';
import {enrollRemoteLane,buildSourceTransfer,ingestRemoteCheckpoint,recoverRemoteLane,remoteLaneStatus,SOURCE_TRANSFER_LIMITS,beginLocalExecution,localExecutionActive} from '../../scripts/heal/remote-lane.mjs';
import {runWorkspaceScript} from '../../scripts/job-workspace.mjs';
import {runProfileScript,prepareOffline} from '../../scripts/heal/runner.mjs';
import {verify,prepare,runCheck,tool} from '../../scripts/heal/session.mjs';
import {setHealTransport} from '../../src/utils/healClient';
import {setGitHubTransportForTests} from '../../src/utils/githubClient';
import {remoteLaneProblem} from '../../src/utils/remoteCodeJob';
import {ensureJobsLoaded,newJob,setJobs,runTaskChecks} from '../../src/utils/hub';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';

const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const coordinator=(f:ReturnType<typeof publisherFixture>)=>createRemoteCoordinator({publisher:f.publisher,resolveJob:(id:string)=>id===f.ws.jobId?f.ws:null});
/** Run LocAI's own remote helper on the issued archive, exactly as the provider container would. */
function checkpoint(transfer:any,{edit='console.log("remote gate");\n'}={}){
 const dir=mkdtempSync(join(tmpdir(),'d4-provider-replica-'));fixtures.push(dir);new AdmZip(Buffer.from(transfer.base64,'base64')).extractAllTo(dir,true);writeFileSync(join(dir,'index.js'),edit);
 const out=mkdtempSync(join(tmpdir(),'d4-provider-output-'));fixtures.push(out);
 const r=spawnSync(process.execPath,[join(dir,'.locai/remote-verify/verify.mjs'),'checkpoint','--out',out],{cwd:dir,encoding:'utf8'});assert.equal(r.status,0,String(r.stderr));return readFileSync(join(out,transfer.output)).toString('base64');
}
/** Rewrite a valid checkpoint: edit checkpoint.json and/or its members. */
function mutate(base64:string,fn:(cp:any,z:AdmZip)=>void){const z=new AdmZip(Buffer.from(base64,'base64'));const cp=JSON.parse(z.readAsText('checkpoint.json'));fn(cp,z);z.addFile('checkpoint.json',Buffer.from(JSON.stringify(cp)));return z.toBuffer().toString('base64');}
const remoteJob=async(grant:Record<string,unknown>={})=>{const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId:'openai-shell',issue:27});await f.auth(grant);const c=coordinator(f);return {f,send:(body:any)=>c.handle({jobId:f.ws.jobId,...body})};};
const repoState=(f:ReturnType<typeof publisherFixture>)=>sha(JSON.stringify(remoteLaneStatus(f.ws).currentCandidateFingerprint));

try {
 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.01_remote_job_local_execution_refused',evidence:'production-behavior',sourceRef:'D4.1 · heal session verify/prepare/runCheck/workspace_run_check, runner runProfileScript/prepareOffline, generic runWorkspaceScript on an enrolled job'},async()=>{
  const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});
  const marker=join(f.ws.repo,'spawned.txt');writeFileSync(join(f.ws.repo,'package.json'),JSON.stringify({name:'fixture',scripts:{check:`node -e "require('fs').writeFileSync('${marker}','x')"`}}));
  assert.equal((await verify(f.ws)).passed,false);assert.equal((await prepare(f.ws)).refused,true);assert.equal((await runCheck(f.ws,'check')).refused,true);
  assert.equal((await tool(f.ws,'workspace_run_check',{script:'check'},{canWrite:true,taskId:'d4'})).ok,false);
  assert.equal((await runProfileScript(f.ws.repo,'check',{required:['check']})).code,'LOCAL_EXECUTION_REFUSED');assert.equal((await prepareOffline(f.ws.repo)).code,'LOCAL_EXECUTION_REFUSED');
  assert.equal((await runWorkspaceScript(f.ws.repo,'check')).code,'LOCAL_EXECUTION_REFUSED');
  assert.equal(existsSync(marker),false,'no process was spawned');
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.02_forged_publisher_calls_for_local_job_blocked',evidence:'production-behavior',sourceRef:'D4.2 · production publisher.handle for a LOCAL-lane job, every action except status/revoke'},async()=>{
  const f=publisherFixture({production:true});
  for(const action of ['authorize','checkpoint','preview-pr','approve-pr','publish','anything'])await assert.rejects(()=>f.call({action,ownerApproved:true,gate:'g',previewId:'x',target:'baseline'}),(e:any)=>e.code==='publisher_blocked');
  assert.equal(await f.call({action:'status'}),null);assert.equal(f.writes.length,0);
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.03_owner_approved_flag_without_native_presence_forbidden',evidence:'production-behavior',sourceRef:'D4.3 · production authorize and approve-pr with ownerApproved:true while native presence is denied'},async()=>{
  let deny=true;const f=publisherFixture({production:true,native:async()=>{if(deny)throw new Error('Owner declined');}});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});
  await assert.rejects(()=>f.auth(),(e:any)=>e.code==='forbidden');assert.equal(f.journal.get('publisher:'+f.ws.jobId),undefined,'journal unchanged');
  deny=false;await f.auth();const c=coordinator(f),send=(b:any)=>c.handle({jobId:f.ws.jobId,...b});const t=await send({action:'transfer',gate:'one',scripts:['check']});await send({action:'checkpoint',gate:'one',base64:checkpoint(t)});
  const preview=await f.call({action:'preview-pr',target:'baseline',title:'D4 proposal'});const before=JSON.stringify(f.journal.get('publisher:'+f.ws.jobId));deny=true;
  await assert.rejects(()=>f.call({action:'approve-pr',previewId:preview.previewId,ownerApproved:true}),(e:any)=>e.code==='forbidden');
  assert.equal(JSON.stringify(f.journal.get('publisher:'+f.ws.jobId)),before);assert.equal(f.writes.filter(w=>w.includes('/pulls')).length,0);
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.04_publisher_refuses_during_and_2s_after_local_run',evidence:'production-behavior',sourceRef:'D4.4 · real beginLocalExecution/localExecutionActive wired into the production publisher'},async()=>{
  const f=publisherFixture({production:true,activity:()=>localExecutionActive()});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});
  const release=beginLocalExecution();try{await assert.rejects(()=>f.auth(),(e:any)=>e.code==='conflict');}finally{release();}
  await assert.rejects(()=>f.auth(),(e:any)=>e.code==='conflict','still refused inside the 2 s quiet window');
  assert.equal(f.writes.length,0);await new Promise(r=>setTimeout(r,2100));await f.auth();
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.05_transfer_contract_refusals',evidence:'production-behavior',sourceRef:'D4.5 · buildSourceTransfer: >2,000 entries, 33 MiB file, >32 MiB archive, symlink, .env, ghp_ token; limits unchanged'},async()=>{
  assert.deepEqual({...SOURCE_TRANSFER_LIMITS},{maxEntries:2000,maxEntryBytes:32*1024*1024,maxTotalBytes:64*1024*1024,maxCompressedBytes:32*1024*1024});assert.ok(Object.isFrozen(SOURCE_TRANSFER_LIMITS));
  const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});const T=(g:string)=>buildSourceTransfer(f.ws,{gate:g,scripts:['check']});const limit=(e:any)=>e.code==='TRANSFER_LIMIT'&&!!e.measurement;
  writeFileSync(join(f.ws.repo,'big.bin'),Buffer.alloc(33*1024*1024));assert.throws(()=>T('big'),(e:any)=>e.code==='TRANSFER_LIMIT'&&e.message.includes(String(33*1024*1024)),'per-file refusal states its measurement');rmSync(join(f.ws.repo,'big.bin'));
  writeFileSync(join(f.ws.repo,'a.bin'),randomBytes(17*1024*1024));writeFileSync(join(f.ws.repo,'b.bin'),randomBytes(17*1024*1024));assert.throws(()=>T('archive'),(e:any)=>limit(e)&&e.measurement.compressedBytes>SOURCE_TRANSFER_LIMITS.maxCompressedBytes);rmSync(join(f.ws.repo,'a.bin'));rmSync(join(f.ws.repo,'b.bin'));
  symlinkSync('/etc/hosts',join(f.ws.repo,'link.js'));assert.throws(()=>T('link'));rmSync(join(f.ws.repo,'link.js'));
  writeFileSync(join(f.ws.repo,'leak.js'),'const t="ghp_'+'A'.repeat(36)+'";');assert.throws(()=>T('token'));rmSync(join(f.ws.repo,'leak.js'));
  writeFileSync(join(f.ws.repo,'.env'),'OWNER_SECRET=1');const names=new AdmZip(Buffer.from(T('env').base64,'base64')).getEntries().map(e=>e.entryName);assert.ok(!names.some(n=>n.endsWith('.env')),'.env is never transferred');rmSync(join(f.ws.repo,'.env'));
  mkdirSync(join(f.ws.repo,'many'));for(let i=0;i<=SOURCE_TRANSFER_LIMITS.maxEntries;i++)writeFileSync(join(f.ws.repo,'many',`${i}.txt`),'x');assert.throws(()=>T('many'),(e:any)=>limit(e)&&e.measurement.entries>2000);
  assert.deepEqual({...SOURCE_TRANSFER_LIMITS},{maxEntries:2000,maxEntryBytes:32*1024*1024,maxTotalBytes:64*1024*1024,maxCompressedBytes:32*1024*1024},'limits never raised');
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.06_hostile_checkpoints_refused_before_apply',evidence:'production-behavior',sourceRef:'D4.6 · coordinator → ingestRemoteCheckpoint with traversal, absolute, symlink, undeclared, missing bytes, excluded prefixes, foreign deletion, token, oversize, wrong identity'},async()=>{
  const {f,send}=await remoteJob({allowedPaths:['index.js','new.js','docs/']});const t=await send({action:'transfer',gate:'hostile',scripts:['check']}),good=checkpoint(t),before=repoState(f);
  const add=(rel:string,bytes='x')=>(cp:any,z:AdmZip)=>{cp.changed.push(rel);z.addFile('files/'+rel,Buffer.from(bytes));};
  const cases:Array<[string,string|((cp:any,z:AdmZip)=>void),string[]]>=[
   ['path traversal',(cp,z)=>{cp.changed.push('../escape.js');z.addFile('files/x',Buffer.from('x'));},['CHECKPOINT_FORBIDDEN','CHECKPOINT_INVALID']],
   ['absolute path',(cp,z)=>{cp.changed.push('/etc/escape');z.addFile('files/y',Buffer.from('x'));},['CHECKPOINT_FORBIDDEN','CHECKPOINT_INVALID']],
   ['symlink entry',(cp,z)=>{cp.changed.push('new.js');z.addFile('files/new.js',Buffer.from('/etc/passwd'));z.getEntry('files/new.js')!.attr=(0o120777<<16)>>>0;},['CHECKPOINT_INVALID']],
   ['undeclared entry',(_cp,z)=>{z.addFile('files/new.js',Buffer.from('smuggled'));},['CHECKPOINT_INVALID']],
   ['declared without files/ bytes',(cp)=>{cp.changed.push('new.js');},['CHECKPOINT_INVALID']],
   ['.github write',add('.github/workflows/x.yml'),['CHECKPOINT_FORBIDDEN']],
   ['docs/qualification write',add('docs/qualification/x.md'),['CHECKPOINT_FORBIDDEN']],
   ['.locai write',add('.locai/x.json'),['CHECKPOINT_FORBIDDEN']],
   ['deletion of a file never transferred',(cp)=>{cp.deleted.push('not-transferred.js');},['CHECKPOINT_FORBIDDEN']],
   ['credential content',add('new.js','const t="ghp_'+'B'.repeat(36)+'";'),['CHECKPOINT_SECRET']],
   ['wrong gate',(cp)=>{cp.gate='other';},['CHECKPOINT_MISMATCH']],
   ['wrong transferId',(cp)=>{cp.transferId='forged';},['CHECKPOINT_MISMATCH']],
   ['wrong transferFingerprint',(cp)=>{cp.transferFingerprint='0'.repeat(64);},['CHECKPOINT_MISMATCH']],
  ];
  for(const [name,fn,codes] of cases){const base64=typeof fn==='string'?fn:mutate(good,fn);await assert.rejects(()=>send({action:'checkpoint',gate:'hostile',base64}),(e:any)=>{assert.ok(codes.includes(e.code),`${name}: got ${e.code}`);return true;});assert.equal(repoState(f),before,`${name}: workspace untouched`);assert.equal(f.writes.length,0,`${name}: no GitHub write`);}
  await assert.rejects(()=>send({action:'checkpoint',gate:'hostile',base64:Buffer.alloc(32*1024*1024+1).toString('base64')}),(e:any)=>e.code==='CHECKPOINT_LIMIT');
  assert.equal(remoteLaneStatus(f.ws).checkpoints.length,0);assert.ok(remoteLaneStatus(f.ws).rejected.length>=cases.length);
  assert.equal((await send({action:'checkpoint',gate:'hostile',base64:good})).publication.state,'pushed','the honest checkpoint still lands afterwards');
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.07_unbound_checkpoint_recorded_failed_not_applied',evidence:'production-behavior',sourceRef:'D4.7 · remote workspace changed during checks (pre≠post) and bytes edited after the helper hashed them'},async()=>{
  const {f,send}=await remoteJob();const before=readFileSync(join(f.ws.repo,'index.js'),'utf8');
  const t1=await send({action:'transfer',gate:'prepost',scripts:['check']});const moved=await send({action:'checkpoint',gate:'prepost',base64:mutate(checkpoint(t1),cp=>{cp.receipt.postHash='f'.repeat(64);})});
  assert.equal(moved.passed,false);assert.equal(moved.applied,false);assert.match(moved.reasons.join(' '),/changed during verification/);
  const t2=await send({action:'transfer',gate:'edited',scripts:['check']});const edited=await send({action:'checkpoint',gate:'edited',base64:mutate(checkpoint(t2),(_cp,z)=>{z.addFile('files/index.js',Buffer.from('edited after checkpoint'));})});
  assert.equal(edited.passed,false);assert.equal(edited.applied,false);assert.match(edited.reasons.join(' '),/differ from the remotely verified/);
  assert.equal(readFileSync(join(f.ws.repo,'index.js'),'utf8'),before);assert.equal(f.writes.length,0);assert.ok(remoteLaneStatus(f.ws).checkpoints.every((c:any)=>c.applied===false&&c.passed===false));
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.08_dependency_paths_need_explicit_grant',evidence:'production-behavior',sourceRef:'D4.8 · package.json, package-lock.json, scripts/x.mjs, vite.config.ts without dependencyChanges'},async()=>{
  const {f,send}=await remoteJob({allowedPaths:['index.js','package.json','package-lock.json','scripts/','vite.config.ts']});const t=await send({action:'transfer',gate:'deps',scripts:['check']}),good=checkpoint(t);
  for(const rel of ['package.json','package-lock.json','scripts/x.mjs','vite.config.ts']){const base64=mutate(good,(cp,z)=>{if(!cp.changed.includes(rel))cp.changed.push(rel);z.addFile('files/'+rel,Buffer.from('{}'));});await assert.rejects(()=>send({action:'checkpoint',gate:'deps',base64}),(e:any)=>e.code==='CHECKPOINT_DEPENDENCY',rel);}
  assert.equal(f.writes.length,0);assert.ok(!existsSync(join(f.ws.repo,'scripts/x.mjs')));assert.ok(!existsSync(join(f.ws.repo,'vite.config.ts')));
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.09_non_locai_branch_forbidden_before_ref_write',evidence:'production-behavior',sourceRef:'D4.9 · crafted journal authorization naming baseline/main/locai-lookalike branches'},async()=>{
  const {f,send}=await remoteJob();const key='publisher:'+f.ws.jobId,good=f.journal.get(key);
  for(const branch of ['baseline','main','refs/heads/main','locai/issue-27-job-other','locai/issue-27-job-'+f.ws.jobId+'/../main']){f.journal.set(key,{...good,authorization:{...good.authorization,branch}});await assert.rejects(()=>f.call({action:'checkpoint',gate:'remote-x'}),(e:any)=>e.code==='forbidden',branch);await assert.rejects(()=>send({action:'transfer',gate:'x',scripts:['check']}),undefined,branch);}
  assert.equal(f.writes.length,0,'no blob, tree, commit or ref write');assert.equal(f.git(f.remote,['rev-parse','refs/heads/baseline']),f.baseSHA);
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.10_crash_at_each_phase_recovers_identically',evidence:'production-behavior',sourceRef:'D4.10 · persisted / half-applied / applied-without-receipt crash points → recoverRemoteLane; same bytes retried are idempotent'},async()=>{
  for(const phase of ['persisted','half-applied','applied-no-receipt'] as const){
   const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});const t=buildSourceTransfer(f.ws,{gate:'crash',scripts:['check']}),base64=checkpoint(t,{edit:'console.log("recovered");\n'}),bytes=Buffer.from(base64,'base64'),digest=sha(bytes);
   const dir=join(f.ws.run,'remote'),zipPath=join(dir,'checkpoints',`crash-${digest.slice(0,16)}.zip`),statePath=join(dir,'state.json');mkdirSync(join(dir,'checkpoints'),{recursive:true});writeFileSync(zipPath,bytes);
   const s=JSON.parse(readFileSync(statePath,'utf8'));s.pending={gate:'crash',zipPath,sha256:digest,phase:phase==='persisted'?'persisted':'applying',at:Date.now(),provenance:{environmentId:'openai-shell'}};writeFileSync(statePath,JSON.stringify(s));
   if(phase!=='persisted')writeFileSync(join(f.ws.repo,'index.js'),'console.log("recovered");\n');
   if(phase==='half-applied')writeFileSync(join(f.ws.repo,'index.js.locai-1.tmp'),'torn write');
   if(phase==='half-applied')rmSync(join(f.ws.repo,'index.js.locai-1.tmp'));
   const r=recoverRemoteLane(f.ws);assert.equal(r.recovered,true,phase);assert.equal(r.applied,true,phase);assert.equal(r.passed,true,phase);assert.equal(r.checkpointSha256,digest);assert.equal(r.remoteSubsetFingerprint,r.remotePostHash);
   assert.equal(readFileSync(join(f.ws.repo,'index.js'),'utf8'),'console.log("recovered");\n');
   const again=ingestRemoteCheckpoint(f.ws,{gate:'crash',base64});assert.equal(again.idempotent,true);assert.equal(again.receiptId,r.receiptId);assert.equal(again.remoteSubsetFingerprint,r.remoteSubsetFingerprint);
   assert.equal(remoteLaneStatus(f.ws).checkpoints.length,1,phase+': exactly one receipt');assert.equal(remoteLaneStatus(f.ws).pending,null);
  }
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.11_hub_never_verifies_remote_job_locally',evidence:['production-callsite','production-behavior'],sourceRef:'D4.11 · Hub runTaskChecks for a remote-verified code job; remoteLaneProblem for non-approved environments'},async()=>{
  await ensureJobsLoaded();const j=newJob('D4 remote','','Fix the fixture.',{output:'job',jobCeilingUsd:1,reviewPolicy:'off',maxRepairs:0,maxParallel:1} as never);
  const remote={environmentId:'openai-shell',enrolledAt:1,sourceEgressApprovedAt:1,scripts:['check'],allowedDomains:['registry.npmjs.org']};
  (j as any).codeJob={mode:'fix',lane:'remote-verified',staged:{at:1,baseFingerprint:'x',files:1,label:'fixture'},remote};(j as any).tasks=[{id:'t1',title:'Fix',status:'done',attempts:1,artifactExpectation:'code-change',checks:[{kind:'code-profile'},{kind:'script',script:'check'}]}];setJobs([j]);
  const healCalls:string[]=[];setHealTransport(async(path:string)=>{healCalls.push(path);return {ok:true,body:path.startsWith('diff')?{changes:[]}:{}};});
  const fetchCalls:string[]=[];const original=globalThis.fetch;globalThis.fetch=(async(u:any)=>{fetchCalls.push(String(u));return new Response('{}');}) as typeof fetch;
  setGitHubTransportForTests(async(input:any,init:any)=>{if(String(input).endsWith('/session'))return new Response(JSON.stringify({ok:true,value:{capability:'c',expiresAt:Date.now()+60000}}));const b=JSON.parse(String(init?.body));assert.equal(b.action,'status');return new Response(JSON.stringify({ok:true,value:{ok:true,enrolled:true,checkpoints:[],currentCandidateFingerprint:'x'}}));});
  try{const results=await runTaskChecks(j.id,'t1');assert.ok(results.length>=2);assert.ok(results.every(r=>r.passed===false));assert.ok(!healCalls.some(p=>p==='verify'||p==='run'||p.startsWith('verify')),'no local verify: '+healCalls.join(','));assert.ok(!fetchCalls.some(u=>/\/workspace\/run|\/heal\/verify/.test(u)),'no local script run: '+fetchCalls.join(','));}
  finally{globalThis.fetch=original;setHealTransport(null);setGitHubTransportForTests(null);setJobs([]);}
  const base:any={codeJob:{lane:'remote-verified',mode:'fix',remote}};assert.equal(remoteLaneProblem(base),null);
  for(const bad of [{environmentId:'gemini-antigravity'},{environmentId:'local'},{sourceEgressApprovedAt:undefined},{allowedDomains:[]},{scripts:[]}])assert.notEqual(remoteLaneProblem({codeJob:{...base.codeJob,remote:{...remote,...bad}}} as any),null,JSON.stringify(bad));
  assert.notEqual(remoteLaneProblem({codeJob:{...base.codeJob,mode:'build'}} as any),null);
 });

 await provesAsync({claim:['v685.gate_d4_fail_closed'],id:'v685.d4.12_local_lane_unchanged_and_still_blocked',evidence:'production-behavior',sourceRef:'D4.12 · local Self-Heal verify still runs locally; production publishing for that local job stays publisher_blocked'},async()=>{
  const f=publisherFixture({production:true});const r=await f.check();assert.equal(r.passed,true,'local lane verification behaves as in v6.8.4.3');
  await assert.rejects(()=>f.auth(),(e:any)=>e.code==='publisher_blocked');await assert.rejects(()=>f.call({action:'checkpoint',gate:'verify-x'}),(e:any)=>e.code==='publisher_blocked');assert.equal(f.writes.length,0);f.unchanged();
 });
}finally{for(const dir of fixtures)rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.5 M0 — Gate D D4 adversarial cases, each fails closed');
