// Launcher-owned GitHub boundary. Never imported into the model/offline worker.
import {createHash} from 'node:crypto';
export const REPOSITORY = 'tylerboor-gif/LocAI-Studio';
export const API_ROOT = `https://api.github.com/repos/${REPOSITORY}`;
export class GitHubFault extends Error {
 constructor(code, status=503, retryAt=null) { super({publisher_blocked:'Live publisher is BLOCKED: an OS boundary for untrusted verification and immutable authorization is required. Fixture qualification only.',offline:'GitHub is unavailable. Your draft is unsent.',auth:'GitHub credential expired or was revoked.',private:'Repository unavailable: private access or permission could not be confirmed.',forbidden:'GitHub permission refused.',rate_limit:'GitHub rate limit reached. Retry after the displayed time.',conflict:'Remote issue changed. Reload and review both versions.',invalid:'Invalid GitHub data or request.',not_connected:'Connect GitHub using the owner Keychain dialog.',unsupported:'Native Keychain requires the owner Mac.',uncertain:'Remote outcome is uncertain. Reconcile before retrying.'}[code]??'GitHub operation refused.');this.code=code;this.status=status;this.retryAt=retryAt; }
}
const text=(v,max=65536)=>typeof v==='string'&&v.length<=max?v:'';
export function issueNumber(v) { const n=Number(v);if(!Number.isSafeInteger(n)||n<1)throw new GitHubFault('invalid',400);return n; }
export function projectIssue(raw) {
 const number=issueNumber(raw?.number);if(!['open','closed'].includes(raw.state)||typeof raw.title!=='string'||!Number.isFinite(Date.parse(raw.updated_at)))throw new GitHubFault('invalid',502);
 return {number,id:`github:${REPOSITORY}#${number}`,url:`https://github.com/${REPOSITORY}/issues/${number}`,title:text(raw.title,1024),body:text(raw.body),state:raw.state,stateReason:['completed','not_planned','reopened'].includes(raw.state_reason)?raw.state_reason:null,updatedAt:raw.updated_at,createdAt:raw.created_at,labels:(Array.isArray(raw.labels)?raw.labels:[]).map(l=>typeof l==='string'?{name:l}:{id:l.id,name:text(l.name,100),color:/^[a-f0-9]{6}$/i.test(l.color)?l.color:undefined}),milestone:raw.milestone?{number:issueNumber(raw.milestone.number),title:text(raw.milestone.title,256)}:null,assignees:(raw.assignees??[]).filter(a=>typeof a.login==='string').map(a=>({login:text(a.login,100),url:`https://github.com/${encodeURIComponent(a.login)}`})),isIndex:number===1};
}
export const issueVersion=i=>createHash('sha256').update(JSON.stringify({title:i.title,body:i.body,state:i.state,stateReason:i.stateReason,labels:i.labels.map(l=>l.name).sort(),milestone:i.milestone?.number??null,updatedAt:i.updatedAt,comments:i.comments?.map(c=>[c.id,c.updatedAt])??[]})).digest('hex');
export async function boundedJson(response,limit=2*1024*1024) {
 if(Number(response.headers.get('content-length'))>limit)throw new GitHubFault('invalid',502);
 let size=0,chunks=[];
 if(response.body){for await(const chunk of response.body){size+=chunk.length;if(size>limit){throw new GitHubFault('invalid',502);}chunks.push(chunk);}}
 try{return JSON.parse(Buffer.concat(chunks).toString()||'null');}catch{throw new GitHubFault('invalid',502);}
}
export function createGitHubService({credentialStore,fetchImpl=fetch,now=Date.now,timeoutMs=10000,maxPages=20}={}) {
 const cache=new Map(),versions=new Map();let scope='',retryAt=0;
 async function request(method,path,{body,fresh=false}={}) {
  if(!['GET','POST','PATCH'].includes(method))throw new GitHubFault('invalid',400);
  const issuePath=/^\/(?:issues(?:\/\d+(?:\/comments)?)?|issues\/comments\/\d+|labels|milestones|pulls(?:\/\d+)?)?(?:\?[a-zA-Z0-9_=&,-]+)?$/.test(path);
  const gitPath=/^\/git\/(?:blobs|trees|commits(?:\/[a-f0-9]{40})?|refs|refs\/heads\/locai\/issue-\d+-job-[A-Za-z0-9._-]+|ref\/heads\/[A-Za-z0-9][A-Za-z0-9._/-]{0,159})$/.test(path)&&!path.includes('..');
  if(!issuePath&&!gitPath)throw new GitHubFault('invalid',400);
  if(now()<retryAt)throw new GitHubFault('rate_limit',429,retryAt);
  const token=await credentialStore.read();if(typeof token!=='string'||!token)throw new GitHubFault('not_connected',401);
  const key=createHash('sha256').update(token).digest('hex');if(scope!==key){cache.clear();versions.clear();scope=key;}
  const sequence=(versions.get(path)??0)+1;versions.set(path,sequence);
  const previous=cache.get(path),headers={'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Authorization':`Bearer ${token}`};
  if(method==='GET'&&!fresh&&previous?.etag)headers['If-None-Match']=previous.etag;
  if(body)headers['Content-Type']='application/json';const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);let response;
  try{
   response=await fetchImpl(API_ROOT+path,{method,headers,body:body?JSON.stringify(body):undefined,signal:controller.signal,redirect:'error'});
  if(response.status===304&&previous)return previous.data;
  if(response.status===401){cache.clear();throw new GitHubFault('auth',401);}
  if(response.status===404)throw new GitHubFault('private',404);
  if(response.status===429||(response.status===403&&(response.headers.get('x-ratelimit-remaining')==='0'||response.headers.has('retry-after')))){
   const seconds=Number(response.headers.get('retry-after'));retryAt=Math.max(now()+1000,seconds?now()+Math.min(seconds,3600)*1000:Number(response.headers.get('x-ratelimit-reset'))*1000||now()+60000);throw new GitHubFault('rate_limit',429,retryAt);
  }
  if(response.status===403)throw new GitHubFault('forbidden',403);
  if([409,412,422].includes(response.status))throw new GitHubFault('conflict',409);
  if(!response.ok)throw new GitHubFault(method==='GET'?'offline':'uncertain',503);
  const data=await boundedJson(response);if(method==='GET'){if(scope===key&&versions.get(path)===sequence)cache.set(path,{data,etag:response.headers.get('etag')});}else cache.clear();return data;
  }catch(e){if(e instanceof GitHubFault)throw e;throw new GitHubFault(method==='GET'?'offline':'uncertain',503);}finally{clearTimeout(timer);}
 }
 async function pages(path,{fresh=false}={}) {let all=[];for(let page=1;page<=maxPages;page++){const d=await request('GET',`${path}${path.includes('?')?'&':'?'}per_page=100&page=${page}`,{fresh});if(!Array.isArray(d))throw new GitHubFault('invalid',502);all.push(...d);if(d.length<100)return all;}throw new GitHubFault('invalid',502);}
 return {
  async list(state='all'){if(!['open','closed','all'].includes(state))throw new GitHubFault('invalid',400);return (await pages(`/issues?state=${state}&sort=updated&direction=desc`)).filter(x=>!x.pull_request).map(projectIssue);},
  async detail(number,{fresh=false}={}){number=issueNumber(number);const issue=projectIssue(await request('GET',`/issues/${number}`,{fresh}));const comments=(await pages(`/issues/${number}/comments`,{fresh})).map(c=>({id:issueNumber(c.id),body:text(c.body),author:text(c.user?.login,100),url:`https://github.com/${REPOSITORY}/issues/${number}#issuecomment-${issueNumber(c.id)}`,updatedAt:c.updated_at}));const detail={...issue,comments};return {...detail,version:issueVersion(detail)};},
  async metadata(){const labels=await pages('/labels'),milestones=await pages('/milestones?state=all');return {labels:labels.map(l=>({id:l.id,name:text(l.name,100)})),milestones:milestones.map(m=>({number:issueNumber(m.number),title:text(m.title,256),state:m.state}))};},
  // Internal transport stays launcher-only; mutation service adds owner authorization.
  request,pages,clearCache(){cache.clear();scope='';retryAt=0;},repository:REPOSITORY,
 };
}
