import {createHash,randomUUID} from 'node:crypto';
import {GitHubFault,issueNumber,projectIssue,issueVersion} from './service.mjs';
import {memoryJournal} from './journal.mjs';
export {issueVersion} from './service.mjs';

const content=i=>JSON.stringify({title:i.title,body:i.body,state:i.state,stateReason:i.stateReason,labels:i.labels.map(l=>l.name).sort(),milestone:i.milestone?.number??null});
const UPSERT_KEY=/^[a-z][a-z0-9:._-]{2,119}$/;
export const upsertMarker=key=>`<!-- locai:upsert:${key} -->`;
const upsertTarget=(detail,key)=>{const found=detail.comments.filter(c=>c.body.includes(upsertMarker(key)));if(found.length>1)throw new GitHubFault('conflict',409);return found[0]??null;};
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const string=(v,max,required=false)=>{if(typeof v!=='string'||v.length>max||(required&&!v.trim()))throw new GitHubFault('invalid',400);return v;};
export function createGitHubMutations({service,journal=memoryJournal(),now=Date.now,ownerPresence=async()=>{throw new GitHubFault('forbidden',403);}}={}) {
 const previews=new Map(),locks=new Map();
 async function serial(key,fn){const before=locks.get(key)??Promise.resolve();let release;const after=new Promise(r=>release=r);locks.set(key,after);await before;try{return await fn();}finally{release();if(locks.get(key)===after)locks.delete(key);}}
 async function normalize(op){
  if(!op||!['create','edit','comment','state','upsert-comment'].includes(op.kind))throw new GitHubFault('invalid',400);
  const out={kind:op.kind};if(op.kind!=='create')out.number=issueNumber(op.number);
  if(op.kind==='create'||op.title!==undefined)out.title=string(op.title,256,true);
  if(op.kind==='create'||op.body!==undefined)out.body=string(op.body??'',60000);
  if(op.kind==='comment'||op.kind==='upsert-comment')out.comment=string(op.comment,60000,true);
  // v6.8.6.4 probe kit: one comment per stable key; a re-run replaces it instead of adding another.
  if(op.kind==='upsert-comment'){out.key=string(op.key,120,true);if(!UPSERT_KEY.test(out.key))throw new GitHubFault('invalid',400);}
  if(op.kind==='state'){if(!['open','closed'].includes(op.state))throw new GitHubFault('invalid',400);out.state=op.state;out.rationale=string(op.rationale,4000,true);if(op.state==='closed'){if(!['completed','not_planned'].includes(op.stateReason))throw new GitHubFault('invalid',400);out.stateReason=op.stateReason;}}
  if(op.labels!==undefined||op.milestone!==undefined){const meta=await service.metadata();if(op.labels!==undefined){if(!Array.isArray(op.labels)||op.labels.length>30||!op.labels.every(l=>meta.labels.some(x=>x.name===l)))throw new GitHubFault('invalid',400);out.labels=[...new Set(op.labels)].sort();}if(op.milestone!==undefined){if(op.milestone!==null&&!meta.milestones.some(m=>m.number===op.milestone))throw new GitHubFault('invalid',400);out.milestone=op.milestone;}}
  return out;
 }
 async function reconcile(record){
  const marker=`<!-- locai:issue-action:${record.id} -->`;let value;
  if(record.op.kind==='create'){value=(await service.list('all')).find(i=>i.body.includes(marker));}
  else if(['comment','state','upsert-comment'].includes(record.op.kind)){const detail=await service.detail(record.op.number,{fresh:true});const comment=detail.comments.find(c=>c.body.includes(marker));if(comment)value={...detail,comment};}
  if(value&&(record.op.kind!=='state'||value.state===record.op.state&&(!record.op.stateReason||value.stateReason===record.op.stateReason))){journal.set(record.id,{...record,state:'done',result:value});return value;}
  throw new GitHubFault('uncertain',409,null,`the earlier attempt${record.detail?` (${record.detail})`:''} left no ${record.op.kind==='create'?'issue':'comment'} carrying its marker${record.op.number?` on issue #${record.op.number}`:''}`);
 }
 async function execute(preview){return serial(preview.op.number??'create',async()=>{
  const existing=journal.get(preview.id);if(existing){if(existing.hash!==preview.hash)throw new GitHubFault('conflict',409);if(existing.state==='done')return existing.result;if(existing.state!=='refused')return reconcile(existing);}
  const {op}=preview;let before;if(op.kind!=='create'){before=await service.detail(op.number,{fresh:true});if(issueVersion(before)!==preview.version)throw new GitHubFault('conflict',409);}
  await ownerPresence({repository:service.repository,operation:op,operationId:preview.id,version:preview.version,...(op.kind==='upsert-comment'?{replacesComment:preview.target}:{})});
  // Native confirmation may take time: compare again after owner presence.
  if(op.kind!=='create'){before=await service.detail(op.number,{fresh:true});if(issueVersion(before)!==preview.version)throw new GitHubFault('conflict',409);}
  let record={id:preview.id,hash:preview.hash,op,version:preview.version,state:'pending',at:now()};journal.set(record.id,record);
  const marker=`<!-- locai:issue-action:${preview.id} -->`;let result;
  try{
   if(op.kind==='create'){result=projectIssue(await service.request('POST','/issues',{body:{title:op.title,body:op.body+'\n\n'+marker,...(op.labels?{labels:op.labels}:{}),...(op.milestone!==undefined?{milestone:op.milestone}:{})}}));}
   else if(op.kind==='comment'){const comment=await service.request('POST',`/issues/${op.number}/comments`,{body:{body:op.comment+'\n\n'+marker}});result={...(await service.detail(op.number,{fresh:true})),comment:{id:comment.id,body:comment.body}};}
   else if(op.kind==='upsert-comment'){
    const target=upsertTarget(before,op.key);
    // The preview named the comment it would replace (or none); a different target now means someone else wrote.
    if((target?.id??null)!==(preview.target??null))throw new GitHubFault('conflict',409);
    const body=op.comment+'\n\n'+upsertMarker(op.key)+'\n'+marker;
    const comment=target?await service.request('PATCH',`/issues/comments/${target.id}`,{body:{body}}):await service.request('POST',`/issues/${op.number}/comments`,{body:{body}});
    result={...(await service.detail(op.number,{fresh:true})),comment:{id:comment.id,body:comment.body,updated:!!target}};
   }
   else if(op.kind==='state'){
    await service.request('POST',`/issues/${op.number}/comments`,{body:{body:'Owner status decision: '+op.rationale+'\n\n'+marker}});
    const afterComment=await service.detail(op.number,{fresh:true});if(content(before)!==content(afterComment))throw new GitHubFault('conflict',409);
    result=projectIssue(await service.request('PATCH',`/issues/${op.number}`,{body:{state:op.state,...(op.stateReason?{state_reason:op.stateReason}:{})}}));
   }else{
    const body={};for(const key of ['title','body','labels','milestone'])if(op[key]!==undefined)body[key]=op[key];if(!Object.keys(body).length)throw new GitHubFault('invalid',400);
    result=projectIssue(await service.request('PATCH',`/issues/${op.number}`,{body}));
   }
   // Readback confirms current issue fields; remote edits between read and PATCH are not atomic CAS.
   const readback=await service.detail(result.number,{fresh:true});
   if(op.labels!==undefined&&JSON.stringify(readback.labels.map(l=>l.name).sort())!==JSON.stringify(op.labels)||op.milestone!==undefined&&(readback.milestone?.number??null)!==op.milestone||op.title!==undefined&&readback.title!==op.title||op.kind==='edit'&&op.body!==undefined&&readback.body!==op.body||op.state!==undefined&&readback.state!==op.state)throw new GitHubFault('conflict',409);
   result={...readback,...(result.comment?{comment:result.comment}:{})};journal.set(record.id,{...record,state:'done',result});return result;
  }catch(e){if(e instanceof GitHubFault&&['auth','forbidden','private','rate_limit','invalid'].includes(e.code)){journal.set(record.id,{...record,state:'refused',error:e.code});}else if(e?.detail){journal.set(record.id,{...record,error:e.code??'error',detail:e.detail});}throw e;}
 });}
 return {async handle(input){
  if(input?.action==='preview'){
   const op=await normalize(input.operation);const id=string(input.operationId,80,true);if(!/^[A-Za-z0-9_-]{12,80}$/.test(id))throw new GitHubFault('invalid',400);const digest=hash(op),existing=journal.get(id);if(existing&&existing.hash!==digest)throw new GitHubFault('conflict',409);
   let remote=null,version=null,target=null;if(op.kind!=='create'){remote=await service.detail(op.number,{fresh:true});version=issueVersion(remote);if(input.expectedVersion!==version)throw new GitHubFault('conflict',409);}
   if(op.kind==='upsert-comment')target=upsertTarget(remote,op.key)?.id??null;
   const previewId=randomUUID();const preview={previewId,id,hash:digest,op,version,target,expiresAt:now()+5*60000};previews.set(previewId,preview);
   return {previewId,operation:op,remote,version,target,expiresAt:preview.expiresAt,warning:'GitHub PATCH is not atomic compare-and-swap. LocAI re-reads before writing and verifies afterward; concurrent edits in that narrow interval remain a disclosed race. No attachments are uploaded.'};
  }
  if(input?.action==='approve'){
   const p=previews.get(input.previewId);if(!p||p.expiresAt<=now()||input.ownerApproved!==true)throw new GitHubFault('forbidden',403);return execute(p);
  }
  if(input?.action==='cancel'){previews.delete(input.previewId);return {cancelled:true};}
  throw new GitHubFault('invalid',400);
 }};
}
