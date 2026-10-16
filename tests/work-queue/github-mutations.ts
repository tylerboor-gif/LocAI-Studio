import '../support/setup';
import {strict as assert} from 'node:assert';
import {githubFixture} from '../support/githubFixture';
import {createGitHubMutations} from '../../scripts/github/mutations.mjs';
import {GitHubFault,issueVersion} from '../../scripts/github/service.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:undefined as never,id:'v6843.github.owner_preview_conflict_and_retry',evidence:['production-callsite','production-behavior'],sourceRef:'launcher service → real preview/approval mutation boundary against fake private GitHub'},async()=>{
 const f=githubFixture();f.seed(27);let id=0;
 const preview=async(operation:unknown,n?:number)=>f.mutations.handle({action:'preview',operation,operationId:'fixture-operation-'+(++id),...(n?{expectedVersion:issueVersion(await f.service.detail(n,{fresh:true}))}:{})});
 const approve=(p:{previewId:string})=>f.mutations.handle({action:'approve',previewId:p.previewId,ownerApproved:true});
 const create=await preview({kind:'create',title:'TEST fixture',body:'No attachments',labels:['bug'],milestone:1});assert.equal(f.writes.length,0);await assert.rejects(()=>f.mutations.handle({action:'approve',previewId:create.previewId,ownerApproved:false}),GitHubFault);
 const issue=await approve(create);assert.ok(issue.number>0);assert.match(issue.url,/github.com\/tylerboor-gif\/LocAI-Studio\/issues\//);assert.equal((await approve(create)).number,issue.number);assert.equal(f.writes.length,1);
 const edit=await preview({kind:'edit',number:27,title:'owner updated',labels:['owner-deferred']},27);await approve(edit);assert.equal(f.issues.get(27)!.title,'owner updated');
 const stale=await preview({kind:'edit',number:27,title:'stale'},27);f.issues.get(27)!.title='newer owner edit';await assert.rejects(()=>approve(stale),(e:unknown)=>e instanceof GitHubFault&&e.code==='conflict');assert.equal(f.issues.get(27)!.title,'newer owner edit');
 const comment=await preview({kind:'comment',number:27,comment:'Owner comment'},27);await approve(comment);await approve(comment);assert.equal(f.comments.get(27)!.length,1);
 const close=await preview({kind:'state',number:27,state:'closed',stateReason:'completed',rationale:'Owner accepted fixture'},27);await approve(close);assert.equal(f.issues.get(27)!.state,'closed');assert.equal(f.comments.get(27)!.length,2);assert.ok((await f.service.list('closed')).some(i=>i.number===27));
 const reopen=await preview({kind:'state',number:27,state:'open',rationale:'Owner requests revision'},27);await approve(reopen);assert.equal(f.issues.get(27)!.state,'open');
 await assert.rejects(()=>preview({kind:'create',title:'Bad label',body:'',labels:['not-real']}),GitHubFault);
});
await provesAsync({claim:undefined as never,id:'v6843.github.ambiguous_write_reconciles_without_duplicate',evidence:'production-behavior',sourceRef:'durable operation identity and remote marker reconciliation'},async()=>{
 const f=githubFixture();const p=await f.mutations.handle({action:'preview',operationId:'stable-create-identity',operation:{kind:'create',title:'TEST pending',body:'Unsent until approved'}});f.loseNextWrite();await assert.rejects(()=>f.mutations.handle({action:'approve',previewId:p.previewId,ownerApproved:true}),GitHubFault);assert.equal(f.writes.length,1);const recovered=await f.mutations.handle({action:'approve',previewId:p.previewId,ownerApproved:true});assert.ok(recovered.number);assert.equal(f.writes.length,1);
 const before=f.writes.length;f.setOffline(true);await assert.rejects(()=>f.mutations.handle({action:'preview',operationId:'offline-edit-identity',expectedVersion:'missing',operation:{kind:'edit',number:recovered.number,title:'offline'}}));assert.equal(f.writes.length,before);
});
await provesAsync({claim:undefined as never,id:'v6843.github.native_owner_presence_fail_closed',evidence:'production-behavior',sourceRef:'loopback capability cannot grant native owner consent; native dialog cancellation and changed remote refuse writes'},async()=>{
 const f=githubFixture();f.seed(27);const denied=createGitHubMutations({service:f.service});const p=await denied.handle({action:'preview',operationId:'native-denied-operation',operation:{kind:'create',title:'TEST denied',body:'fixture'}});await assert.rejects(()=>denied.handle({action:'approve',previewId:p.previewId,ownerApproved:true}));assert.equal(f.writes.length,0);
 const changed=createGitHubMutations({service:f.service,ownerPresence:async()=>{f.issues.get(27)!.title='owner changed during native confirmation';}});const version=issueVersion(await f.service.detail(27,{fresh:true}));const e=await changed.handle({action:'preview',operationId:'native-conflict-operation',expectedVersion:version,operation:{kind:'edit',number:27,title:'stale'}});await assert.rejects(()=>changed.handle({action:'approve',previewId:e.previewId,ownerApproved:true}));assert.equal(f.writes.length,0);
});
finishEvidenceSuite('v6.8.4.3 owner issue writes, conflict, explicit closure and idempotent retry');
