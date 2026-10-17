import '../support/setup';
import {strict as assert} from 'node:assert';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,mkdirSync,existsSync,symlinkSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import AdmZip from 'adm-zip';
import {publisherFixture,fixtures} from '../support/publisherFixture';
import {createRemoteCoordinator} from '../../scripts/heal/remote-coordinator.mjs';
import {enrollRemoteLane,buildSourceTransfer,remoteLaneStatus,assertLocalExecutionAllowed,remoteLaneOf,dependencyPlan,SOURCE_TRANSFER_LIMITS} from '../../scripts/heal/remote-lane.mjs';
import {runWorkspaceScript} from '../../scripts/job-workspace.mjs';
import {runProfileScript,prepareOffline,dependencyReadiness} from '../../scripts/heal/runner.mjs';
import {verify,preflightDependencies} from '../../scripts/heal/session.mjs';
import {createGitHubRoutes} from '../../scripts/github/routes.mjs';
import {verifiedZipMembers} from '../../src/utils/executionVerification';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const coordinator=(f:ReturnType<typeof publisherFixture>)=>createRemoteCoordinator({publisher:f.publisher,resolveJob:(id:string)=>id===f.ws.jobId?f.ws:null});
function checkpoint(transfer:any,{edit='console.log("remote gate");\n',wip=false,fail=false}={}){
 const dir=mkdtempSync(join(tmpdir(),'remote-provider-replica-'));fixtures.push(dir);new AdmZip(Buffer.from(transfer.base64,'base64')).extractAllTo(dir,true);writeFileSync(join(dir,'index.js'),edit);if(fail)writeFileSync(join(dir,'index.js'),'syntax !!! invalid');const output=mkdtempSync(join(tmpdir(),'remote-provider-output-'));fixtures.push(output);
 const result=spawnSync(process.execPath,[join(dir,'.locai/remote-verify/verify.mjs'),'checkpoint','--out',output,...(wip?['--wip']:[])],{cwd:dir,encoding:'utf8'});assert.equal(result.status,fail?1:0,String(result.stderr));assert.match(result.stdout,/LOCAI_REMOTE_RECEIPT/);return readFileSync(join(output,transfer.output)).toString('base64');
}
try {
 await provesAsync({claim:undefined as never,id:'v6843.remote.real_helper_checkpoint_publishes_and_recovers',evidence:['production-callsite','production-behavior'],sourceRef:'native-grant production publisher → coordinator → issued archive → actual remote verify helper → ZIP validation → Git Data fake → scratch Git readback'},async()=>{
  let nativeCalls=0;const f=publisherFixture({production:true,native:async()=>{nativeCalls++;}});enrollRemoteLane(f.ws,{environmentId:'openai-shell',issue:27});await f.auth();assert.equal(nativeCalls,1);const c=coordinator(f),send=(body:any)=>c.handle({jobId:f.ws.jobId,...body});const transfer=await send({action:'transfer',gate:'gate-1',scripts:['check']});const base64=checkpoint(transfer);await verifiedZipMembers(Uint8Array.from(Buffer.from(base64,'base64')));const receipt=await send({action:'checkpoint',gate:'gate-1',base64,provenance:{environmentId:'openai-shell'}});assert.equal(receipt.passed,true);assert.equal(receipt.publication.state,'pushed');assert.equal(f.git(f.remote,['show',receipt.publication.sha+':index.js']),'console.log("remote gate");');assert.equal((await send({action:'checkpoint',gate:'gate-1',base64})).publication.sha,receipt.publication.sha);assert.equal(nativeCalls,1,'bounded job grant covers multiple gates without native reapproval');assert.equal(remoteLaneStatus(f.ws).checkpoints[0].publication.state,'pushed');f.unchanged();
 });
 await provesAsync({claim:undefined as never,id:'v6843.remote.publication_failure_not_verification_failure',evidence:'production-behavior',sourceRef:'real bound checkpoint retained after ambiguous GitHub write, explicit same-gate publication retry'},async()=>{
  const f=publisherFixture({production:true});enrollRemoteLane(f.ws,{environmentId:'openai-shell'});await f.auth();const c=coordinator(f),send=(body:any)=>c.handle({jobId:f.ws.jobId,...body});const t=await send({action:'transfer',gate:'recoverable',scripts:['check']}),bytes=checkpoint(t);f.loss('POST /git/blobs');const r=await send({action:'checkpoint',gate:'recoverable',base64:bytes});assert.equal(r.passed,true);assert.notEqual(r.publication.state,'pushed');assert.equal(remoteLaneStatus(f.ws).checkpoints.at(-1).publication.state,'publication-uncertain');const recovered=await send({action:'publish',gate:'recoverable'});assert.equal(recovered.publication.state,'pushed');assert.equal((await send({action:'publish',gate:'recoverable'})).publication.sha,recovered.publication.sha);f.unchanged();
 });

}finally{for(const dir of fixtures)rmSync(dir,{recursive:true,force:true});}
finishEvidenceSuite('v6.8.4.3 production remote lane integration, actual helper and recoverable publisher');
