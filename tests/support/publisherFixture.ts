import {remoteLaneOf} from '../../scripts/heal/remote-lane.mjs';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,symlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createPublisher} from '../../scripts/github/publisher.mjs';
import {createGitHubService,REPOSITORY,GitHubFault} from '../../scripts/github/service.mjs';
import {memoryJournal} from '../../scripts/github/journal.mjs';
import {codeWorkspace,stage,approveProfile,verify} from '../../scripts/heal/session.mjs';
import {classifyScript} from '../../scripts/heal/profile.mjs';
export const fixtures:string[]=[];
/** v6.8.8.4 Gate C (C2): `repository:true` stages the way a repository job does (`stage(...,{repository:true})`: the copy is the
 *  commit, the job is latched to the CI lane). `dirtyBefore:true` (with it) puts an untracked file, an ignored file and an
 *  uncommitted edit in the folder BEFORE staging, which is how Ty's folder really is; the old fixture staged a clean folder and
 *  dirtied it afterwards, which is why the working-folder copy always matched. Default options keep the old behaviour. */
export function publisherFixture({production=false,native=async()=>{},activity=()=>false,repository=false,dirtyBefore=false,executable=false}={} as {production?:boolean;native?:()=>Promise<void>;activity?:()=>boolean;repository?:boolean;dirtyBefore?:boolean;executable?:boolean}){const dir=mkdtempSync(join(tmpdir(),'locai-publisher-'));fixtures.push(dir);const root=join(dir,'original'),remote=join(dir,'remote.git');mkdirSync(root);
 const git=(cwd:string,args:string[],input?:string|Buffer)=>execFileSync('git',['-c','core.hooksPath=/dev/null',...args],{cwd,input,encoding:'utf8',stdio:['pipe','pipe','pipe']}).trim();
 git(root,['init','-b','baseline']);git(root,['config','user.email','fixture@localhost']);git(root,['config','user.name','Fixture']);writeFileSync(join(root,'package.json'),JSON.stringify({name:'fixture',version:'6.8.4.3',scripts:{check:'node --check index.js'}}));writeFileSync(join(root,'package-lock.json'),JSON.stringify({name:'fixture',version:'6.8.4.3',lockfileVersion:3,packages:{'':{name:'fixture',version:'6.8.4.3'}}}));writeFileSync(join(root,'index.js'),'console.log("base");\n');if(repository)writeFileSync(join(root,'.gitignore'),'*.log\n');if(executable){writeFileSync(join(root,'run.sh'),'#!/bin/sh\necho base\n',{mode:0o755});}git(root,['add','.']);git(root,['commit','-m','base']);const baseSHA=git(root,['rev-parse','HEAD']);git(dir,['clone','--bare',root,remote]);git(root,['remote','add','origin','https://github.com/'+REPOSITORY+'.git']);
 const dirtyNames={untracked:'owner-untracked.txt',ignored:'owner-ignored.log',edited:'index.js'};if(dirtyBefore){writeFileSync(join(root,dirtyNames.untracked),'untracked');writeFileSync(join(root,dirtyNames.ignored),'ignored');writeFileSync(join(root,dirtyNames.edited),'console.log("uncommitted edit");\n');}
 const ws=codeWorkspace(join(dir,'workspaces'),'fixture-job');const staged=stage(ws,{kind:'root',path:root,rootId:'fixture',label:'fixture'},repository?{repository:true}:{});assert.equal(staged.ok,true);writeFileSync(join(root,'owner-dirty.txt'),'owner edit untouched');const ownerStatus=git(root,['status','--porcelain']);let loss='',prs:any[]=[],seq=0;const actions={runs:[] as any[],jobs:{} as Record<string,any[]>,seen:[] as string[]};const writes:string[]=[];
 const fetchImpl:typeof fetch=async(input,init)=>{const path=new URL(String(input)).pathname.replace('/repos/'+REPOSITORY,''),method=init?.method??'GET',body=init?.body?JSON.parse(String(init.body)):null;assert.equal(new Headers(init?.headers).get('Authorization'),'Bearer fixture-private-credential');let result:any;
  if(method!=='GET')writes.push(method+' '+path);
  if(path.startsWith('/actions/')){actions.seen.push(method+' '+path+new URL(String(input)).search);const sha=new URL(String(input)).searchParams.get('head_sha');const jm=path.match(/^\/actions\/runs\/(\d+)\/jobs$/);if(path==='/actions/workflows/sandbox-ci.yml/runs')result={workflow_runs:actions.runs.filter(r=>r.head_sha===sha)};else if(jm)result={jobs:actions.jobs[jm[1]]??[]};else throw new Error('Unexpected fixture request '+method+' '+path);return new Response(JSON.stringify(result),{status:200});}
  const ref=path.match(/^\/git\/ref\/heads\/(.+)$/);if(ref){try{result={object:{sha:git(remote,['rev-parse','refs/heads/'+ref[1]])}};}catch{return new Response('{}',{status:404});}}
  else if(path==='/issues/27')result={number:27,title:'fixture',body:'owner contract',state:'open',updated_at:new Date().toISOString(),labels:[],assignees:[]};
  else if(path==='/issues/27/comments')result=[];
  else if(path==='/git/blobs')result={sha:git(remote,['hash-object','-w','--stdin'],Buffer.from(body.content,'base64'))};
  else if(path==='/git/trees'){const index=join(dir,'index-'+(++seq));const env={...process.env,GIT_INDEX_FILE:index,GIT_WORK_TREE:root};execFileSync('git',['--git-dir',remote,'read-tree',body.base_tree],{env});for(const e of body.tree){execFileSync('git',['--git-dir',remote,'update-index',...(e.sha?['--add','--cacheinfo',e.mode,e.sha,e.path]:['--force-remove',e.path])],{env});}result={sha:execFileSync('git',['--git-dir',remote,'write-tree'],{env,encoding:'utf8'}).trim()};}
  else if(path==='/git/commits'){const stamp=Math.floor(Date.parse(body.author.date)/1000)+' +0000';const raw=`tree ${body.tree}\nparent ${body.parents[0]}\nauthor ${body.author.name} <${body.author.email}> ${stamp}\ncommitter ${body.committer.name} <${body.committer.email}> ${stamp}\n\n${body.message}`;result={sha:git(remote,['hash-object','-t','commit','-w','--stdin'],raw)};}
  else if(/^\/git\/commits\/[a-f0-9]+$/.test(path)){const sha=path.split('/').pop()!;try{result={sha,tree:{sha:git(remote,['rev-parse',sha+'^{tree}'])}};}catch{return new Response('{}',{status:404});}}
  else if(path==='/git/refs'&&method==='POST'){try{git(remote,['show-ref','--verify',body.ref]);return new Response('{}',{status:422});}catch{git(remote,['update-ref',body.ref,body.sha]);result={object:{sha:body.sha}};}}
  else if(path.startsWith('/git/refs/heads/')){assert.equal(body.force,false);const ref='refs/heads/'+path.slice('/git/refs/heads/'.length),old=git(remote,['rev-parse',ref]);try{git(remote,['merge-base','--is-ancestor',old,body.sha]);}catch{return new Response('{}',{status:422});}git(remote,['update-ref',ref,body.sha,old]);result={object:{sha:body.sha}};}
  else if(path==='/pulls'&&method==='GET')result=prs;
  else if(path==='/pulls'&&method==='POST'){const head={ref:body.head,sha:git(remote,['rev-parse','refs/heads/'+body.head]),repo:{full_name:REPOSITORY}};result={...body,number:1,head,base:{ref:body.base},mergeable:true,mergeable_state:'clean'};prs.push(result);}
  else if(/^\/pulls\/\d+$/.test(path)){result=prs.find(p=>p.number===Number(path.split('/').pop()));if(method==='PATCH')Object.assign(result,body);}
  else throw new Error('Unexpected fixture request '+method+' '+path);
  if(loss===method+' '+path){loss='';throw new Error('fixture network lost after durable write');}return new Response(JSON.stringify(result),{status:200});
 };
 const service=createGitHubService({credentialStore:{read:async()=> 'fixture-private-credential'},fetchImpl});const journal=memoryJournal();const makePublisher=()=>createPublisher({fixtureExecution:!production,ownerPresence:native,localExecutionActive:activity,laneOf:()=>remoteLaneOf(ws.dir)?.lane,service,journal,resolveJob:(j:string)=>j===ws.jobId?{...ws,root}:null,scratchRoot:join(dir,'scratch')});let publisher=makePublisher();
 const call=(b:any)=>publisher.handle({jobId:ws.jobId,...b});const auth=(extra:Record<string,unknown>={})=>call({action:'authorize',ownerApproved:true,repository:REPOSITORY,mode:'checkpoints',baseSHA,issue:27,contract:'Frozen owner-approved fixture contract',spendLimitUSD:0,egress:'github-source-only',expiresAt:Date.now()+3600000,allowedPaths:['index.js','new.js'],...(production?{egress:'remote-provider-source',environmentId:'openai-shell',scripts:['check']}:{}) ,...extra});
 const check=async()=>{assert.equal(approveProfile(ws,{required:['check'],advisory:[],networkPolicy:'offline'}).ok,true);const r=await verify(ws);assert.equal(r.passed,true);return r;};
 return {dir,root,remote,ws,baseSHA,actions,staged,dirtyNames,writes,call,auth,check,git,service,journal,get publisher(){return publisher;},loss:(v:string)=>{loss=v;},restart:()=>{publisher=makePublisher();},unchanged:()=>assert.equal(git(root,['status','--porcelain']),ownerStatus)};
}
