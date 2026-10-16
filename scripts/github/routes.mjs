import {randomBytes,timingSafeEqual} from 'node:crypto';
import {GitHubFault,REPOSITORY} from './service.mjs';
const HOSTS=new Set(['127.0.0.1','localhost','[::1]']);
export const UI_ORIGINS=new Set(['http://localhost:5173','http://127.0.0.1:5173','http://localhost:8081','http://127.0.0.1:8081']);
export function githubGuard(req,{mutating=false,capability='',origins=UI_ORIGINS}={}) {
 const host=String(req.headers.host??'').replace(/:\d+$/,'');if(!HOSTS.has(host)||req.headers['x-locai-client']!=='locai-app')return false;
 const origin=req.headers.origin;if(origin!==undefined&&!origins.has(origin))return false;
 if(mutating){if(req.method!=='POST'||!origins.has(origin))return false;const actual=String(req.headers['x-locai-capability']??'');return capability.length>0&&actual.length===capability.length&&timingSafeEqual(Buffer.from(actual),Buffer.from(capability));}return true;
}
export async function readGithubBody(req,limit=256*1024){let bytes=0,parts=[];for await(const c of req){bytes+=c.length;if(bytes>limit)throw new GitHubFault('invalid',413);parts.push(c);}try{return JSON.parse(Buffer.concat(parts).toString());}catch{throw new GitHubFault('invalid',400);}}
export function createGitHubRoutes({service,credentialStore,now=Date.now,mutations=null,publisher=null}={}) {
 let capability='',expiresAt=0;
 return {async handle(url,req,json){if(!url.pathname.startsWith('/github/'))return false;
  const mutating=req.method!=='GET';if(!githubGuard(req,{mutating,capability:now()<expiresAt?capability:''})){json(403,{ok:false,code:'forbidden',error:'GitHub client authorization required.'});return true;}
  try{const path=url.pathname.slice(8);let value;
   if(path==='session'&&req.method==='GET'){capability=randomBytes(32).toString('hex');expiresAt=now()+15*60000;value={repository:REPOSITORY,capability,expiresAt,nativeCredentialStore:process.platform==='darwin'};}
   else if(path==='connect'&&req.method==='POST'){await credentialStore.connect();service.clearCache();value={connected:true};}
   else if(path==='issues'&&req.method==='GET')value=await service.list(url.searchParams.get('state')??'all');
   else if(/^issues\/\d+$/.test(path)&&req.method==='GET')value=await service.detail(path.split('/')[1]);
   else if(path==='metadata'&&req.method==='GET')value=await service.metadata();
   else if(path==='mutations'&&req.method==='POST'&&mutations)value=await mutations.handle(await readGithubBody(req));
   else if(path==='publisher'&&req.method==='POST'&&publisher)value=await publisher.handle(await readGithubBody(req));
   else throw new GitHubFault('invalid',404);
   json(200,{ok:true,value});
  }catch(e){const fault=e instanceof GitHubFault?e:new GitHubFault('offline');json(fault.status,{ok:false,code:fault.code,error:fault.message,retryAt:fault.retryAt});}return true;
 }};
}
