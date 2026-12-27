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
export function createGitHubRoutes({service,credentialStore,now=Date.now,mutations=null,publisher=null,remote=null,commits=null,benchmarks=null}={}) {
 let capability='',expiresAt=0;
 return {async handle(url,req,json){if(!url.pathname.startsWith('/github/'))return false;
  const mutating=req.method!=='GET';if(!githubGuard(req,{mutating,capability:now()<expiresAt?capability:''})){json(403,{ok:false,code:'forbidden',error:'GitHub client authorization required.'});return true;}
  try{const path=url.pathname.slice(8);let value;
   if(path==='session'&&req.method==='GET'){capability=randomBytes(32).toString('hex');expiresAt=now()+15*60000;value={repository:REPOSITORY,capability,expiresAt,nativeCredentialStore:process.platform==='darwin'};}
   else if(path==='connect'&&req.method==='POST'){await credentialStore.connect();service.clearCache();value={connected:true};}
   else if(path==='issues'&&req.method==='GET')value=await service.list(url.searchParams.get('state')??'all');
   else if(/^issues\/\d+$/.test(path)&&req.method==='GET')value=await service.detail(path.split('/')[1]);
   else if(path==='metadata'&&req.method==='GET')value=await service.metadata();
   else if(path==='commits'&&req.method==='GET'&&commits)value=await commits.recent();   // v6.8.8 Gate A: read only, this Mac's clone
   // v6.8.8.12 s2B (Gate B): GitHub Actions for Test Bench. The two POSTs passed the capability guard above, as every other mutation.
   else if(path==='actions/workflows'&&req.method==='GET')value=await service.actionsWorkflows();
   else if(path==='actions/runs'&&req.method==='GET')value=await service.actionsRuns({branch:url.searchParams.get('branch'),workflow:url.searchParams.get('workflow'),status:url.searchParams.get('status'),perPage:url.searchParams.get('per_page')??20});
   else if(/^actions\/runs\/\d{1,20}\/jobs$/.test(path)&&req.method==='GET')value=await service.actionsRunJobs(path.split('/')[2]);
   // v6.9 s3 (B2): how long this workflow's finished runs took, and how many test files a running one plans to run (benchmarks.mjs).
   else if(path==='actions/benchmarks'&&req.method==='GET'&&benchmarks)value=await benchmarks.read(url.searchParams.get('workflow'));
   else if(/^actions\/runs\/\d{1,20}\/plan$/.test(path)&&req.method==='GET'&&benchmarks)value=await benchmarks.plan(path.split('/')[2]);
   else if(/^actions\/jobs\/\d{1,20}\/tail$/.test(path)&&req.method==='GET')value={lines:await service.jobLogTail(path.split('/')[2],{failure:true})};
   else if(path==='actions/dispatch'&&req.method==='POST')value=await service.actionsDispatch(await readGithubBody(req));
   else if(/^actions\/runs\/\d{1,20}\/cancel$/.test(path)&&req.method==='POST'){await readGithubBody(req);value=await service.actionsCancel(path.split('/')[2]);}
   else if(path==='mutations'&&req.method==='POST'&&mutations)value=await mutations.handle(await readGithubBody(req));
   else if(path==='remote'&&req.method==='POST'&&remote)value=await remote.handle(await readGithubBody(req,45*1024*1024));
   else if(path==='publisher'&&req.method==='POST'&&publisher)value=await publisher.handle(await readGithubBody(req));
   else throw new GitHubFault('invalid',404);
   json(200,{ok:true,value});
  }catch(e){const remoteCode=typeof e?.code==='string'&&/^(REMOTE_|TRANSFER_|CHECKPOINT_|LOCAL_EXECUTION_)[A-Z_]+$/.test(e.code)?e.code:null;const fault=e instanceof GitHubFault?e:new GitHubFault('offline');json(remoteCode?(/LIMIT/.test(remoteCode)?413:409):fault.status,{ok:false,code:remoteCode??fault.code,error:remoteCode?'Remote operation refused. Preserve the checkpoint and inspect its state; no unverified publication was accepted.':fault.message,retryAt:fault.retryAt,...(!remoteCode&&fault.reason?{reason:fault.reason}:{}),...(e?.measurement?{measurement:e.measurement}:{})});}return true;
 }};
}
