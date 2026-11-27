import '../support/setup';
import {strict as assert} from 'node:assert';
import {createGitHubService,GitHubFault,API_ROOT,projectIssue} from '../../scripts/github/service.mjs';
import {githubGuard,createGitHubRoutes} from '../../scripts/github/routes.mjs';
import {createKeychainStore} from '../../scripts/github/credentials.mjs';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const raw=(n=27)=>({number:n,title:'Issue',body:'<script>evil()</script>',state:'open',updated_at:'2026-10-16T00:00:00Z',created_at:'2026-10-15T00:00:00Z',labels:[{id:5,name:'owner-deferred'}],milestone:null,assignees:[],html_url:'https://evil.invalid'});
const response=(data:unknown,status=200,headers:Record<string,string>={})=>new Response(status===304?null:JSON.stringify(data),{status,headers});
await provesAsync({claim:undefined as never,id:'v6843.github.fixed_private_read_transport',evidence:['production-callsite','production-behavior'],sourceRef:'scripts/github/service.mjs injected GitHub fetch'},async()=>{
 const seen:Array<{url:string;headers:Record<string,string>}>=[];let page=0;
 const service=createGitHubService({credentialStore:{read:async()=> 'fixture-secret'},fetchImpl:async(url:string,init:RequestInit)=>{seen.push({url,headers:init.headers as Record<string,string>});page++;return response(page===1?[...Array.from({length:99},(_,i)=>raw(i+1)),{...raw(100),pull_request:{}}]:[raw(101)],200,{etag:'"one"'});}});
 const issues=await service.list('all');assert.equal(issues.length,100);assert.equal(issues[0].url,API_ROOT.replace('api.github.com/repos','github.com')+'/issues/1');assert.ok(seen.every(r=>r.url.startsWith(API_ROOT+'/issues?')&&r.headers.Authorization==='Bearer fixture-secret'));assert.equal(seen.length,2);assert.equal(issues[0].body,'<script>evil()</script>');
 assert.throws(()=>projectIssue({...raw(),state:'invented'}),GitHubFault);assert.throws(()=>projectIssue({...raw(),number:-1}),GitHubFault);
 await assert.rejects(()=>service.request('GET','/../../user'),GitHubFault);
 let conditional=false;const cached=createGitHubService({credentialStore:{read:async()=> 'fixture-secret'},fetchImpl:async(_url:string,init:RequestInit)=>{if((init.headers as Record<string,string>)['If-None-Match']){conditional=true;return response(null,304);}return response(raw(),200,{etag:'"same"'});}});
 const a=await cached.request('GET','/issues/27');const b=await cached.request('GET','/issues/27');assert.deepEqual(a,b);assert.ok(conditional);
});
await provesAsync({claim:undefined as never,id:'v6843.github.error_redaction_backoff',evidence:'production-behavior',sourceRef:'GitHubFault safe response classes and capped JSON'},async()=>{
 for(const [status,code] of [[401,'auth'],[403,'forbidden'],[404,'private'],[429,'rate_limit'],[409,'conflict'],[500,'offline']] as const){const s=createGitHubService({credentialStore:{read:async()=> 'super-secret'},fetchImpl:async()=>response({message:'super-secret'},status)});await assert.rejects(()=>s.list(),(e:unknown)=>e instanceof GitHubFault&&e.code===code&&!e.message.includes('super-secret'));}
 let calls=0;const limited=createGitHubService({credentialStore:{read:async()=> 'secret'},now:()=>1000,fetchImpl:async()=>{calls++;return response({},403,{'x-ratelimit-remaining':'0','retry-after':'60'});}});await assert.rejects(()=>limited.list());await assert.rejects(()=>limited.list());assert.equal(calls,1);
 const offline=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>{throw Error('secret token');}});await assert.rejects(()=>offline.list(),(e:unknown)=>e instanceof GitHubFault&&e.code==='offline'&&!e.message.includes('token'));
 const huge=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>response([],200,{'content-length':'999999999'})});await assert.rejects(()=>huge.list());
 await assert.rejects(()=>createKeychainStore({platform:'linux'}).read(),(e:unknown)=>e instanceof GitHubFault&&e.code==='unsupported');
});
await provesAsync({claim:undefined as never,id:'v6843.github.local_capability_boundary',evidence:'production-behavior',sourceRef:'scripts/github/routes.mjs all write routes'},async()=>{
 const headers={host:'127.0.0.1:8890','x-locai-client':'locai-app',origin:'http://localhost:5173','x-locai-capability':'cap'};
 assert.ok(githubGuard({headers,method:'POST'},{mutating:true,capability:'cap'}));
 for(const patch of [{host:'evil.invalid'},{origin:'http://localhost:9999'},{origin:'https://evil.invalid'},{'x-locai-capability':'wrong'},{'x-locai-client':''},{origin:undefined}])assert.equal(githubGuard({headers:{...headers,...patch},method:'POST'},{mutating:true,capability:'cap'}),false);
 let writes=0;const router=createGitHubRoutes({service:{},credentialStore:{connect:()=>writes++}});let reply:unknown;
 await router.handle(new URL('http://localhost/github/connect'),{headers,method:'POST'},(code:number,body:unknown)=>{reply={code,body};});assert.equal(writes,0);assert.equal((reply as {code:number}).code,403);
});
await provesAsync({claim:undefined as never,id:'v6843.github.bounded_reads_and_stale_cache',evidence:'production-behavior',sourceRef:'GitHub service caps, timeout and request sequence'},async()=>{
 const empty=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>response([])});assert.deepEqual(await empty.metadata(),{labels:[],milestones:[]});await assert.rejects(()=>empty.request('DELETE','/issues/27'));
 const capped=createGitHubService({maxPages:1,credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>response(Array.from({length:100},(_,i)=>raw(i+1)))});await assert.rejects(()=>capped.list());
 const timeout=createGitHubService({timeoutMs:5,credentialStore:{read:async()=> 'secret'},fetchImpl:async(_url:string,init:RequestInit)=>new Promise((_res,rej)=>init.signal!.addEventListener('abort',()=>rej(Error('aborted'))))});await assert.rejects(()=>timeout.list());
 let release!:(r:Response)=>void,calls=0,etag='';const ordered=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async(_url:string,init:RequestInit)=>{calls++;if(calls===1)return new Promise<Response>(r=>{release=r;});if(calls===2)return response({...raw(),title:'new'},200,{etag:'new'});etag=(init.headers as Record<string,string>)['If-None-Match'];return response(null,304);}});
 const first=ordered.request('GET','/issues/27',{fresh:true});await new Promise(r=>setTimeout(r,1));await ordered.request('GET','/issues/27',{fresh:true});release(response({...raw(),title:'old'},200,{etag:'old'}));await first;assert.equal((await ordered.request('GET','/issues/27')).title,'new');assert.equal(etag,'new');
});
await provesAsync({claim:undefined as never,id:'v6882.github.uncertain_names_the_real_status_or_error',evidence:'production-behavior',sourceRef:'scripts/github/service.mjs request statusDetail / networkDetail'},async()=>{
 // Ty, 11-25: two probe posts ended as a bare "Remote outcome is uncertain". The fault now names GitHub's status and
 // request id, the network error's code, or the timeout, and still never the body's or the error's free text.
 const s502=createGitHubService({credentialStore:{read:async()=> 'super-secret'},fetchImpl:async()=>new Response(JSON.stringify({message:'super-secret'}),{status:502,statusText:'Bad Gateway',headers:{'x-github-request-id':'ABCD:1234:EF'}})});
 await assert.rejects(()=>s502.request('POST','/issues/101/comments',{body:{body:'x'}}),(e:unknown)=>e instanceof GitHubFault&&e.code==='uncertain'&&/HTTP 502 Bad Gateway to POST \/issues\/101\/comments, request ABCD:1234:EF/.test(e.message)&&!e.message.includes('super-secret'));
 const reset=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>{throw Object.assign(new TypeError('fetch failed secret token'),{cause:Object.assign(new Error('read ECONNRESET secret'),{code:'ECONNRESET'})});}});
 await assert.rejects(()=>reset.request('PATCH','/issues/comments/9',{body:{body:'x'}}),(e:unknown)=>e instanceof GitHubFault&&e.code==='uncertain'&&/network error on PATCH \/issues\/comments\/9: TypeError · ECONNRESET/.test(e.message)&&!/secret|token/.test(e.message));
 const slow=createGitHubService({timeoutMs:5,credentialStore:{read:async()=> 'secret'},fetchImpl:async(_u:string,init:RequestInit)=>new Promise((_r,rej)=>init.signal!.addEventListener('abort',()=>rej(Error('aborted'))))});
 await assert.rejects(()=>slow.request('POST','/issues/101/comments',{body:{body:'x'}}),(e:unknown)=>e instanceof GitHubFault&&e.code==='uncertain'&&/timed out/.test(e.message)&&(e as GitHubFault&{detail:string}).detail.startsWith('no answer from GitHub'));
 const read=createGitHubService({credentialStore:{read:async()=> 'secret'},fetchImpl:async()=>new Response('{}',{status:500})});
 await assert.rejects(()=>read.list(),(e:unknown)=>e instanceof GitHubFault&&e.code==='offline'&&/HTTP 500/.test(e.message));
});
finishEvidenceSuite('v6.8.4.3 GitHub read service, private errors and owner route boundary');
