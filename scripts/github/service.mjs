// Launcher-owned GitHub boundary. Never imported into the model/offline worker.
import {createHash} from 'node:crypto';
import {usableBranch} from './gitCopy.mjs';
import {WORKFLOW_FILE,checkInputs,listWorkflows} from './workflows.mjs';
export const REPOSITORY = 'tylerboor-gif/LocAI-Studio';
export const API_ROOT = `https://api.github.com/repos/${REPOSITORY}`;
/** v6.8.8.4 Gate C (C1): the publisher's named refusals. 31 sites said one sentence ("Remote issue changed…"); each now
 *  carries one of these codes, which the page turns into a sentence that says what Ty can do (hubBuild.ts REFUSAL_SENTENCE). */
export const REFUSAL_REASONS = Object.freeze(['LOCAL_RUN_ACTIVE', 'PUBLISHER_BUSY', 'EMPTY_CANDIDATE', 'CI_REQUIRED_NOT_RUN', 'BASE_COPY_CHANGED', 'STAGED_COPY_NOT_COMMIT', 'ALREADY_GRANTED',
  'JOB_BRANCH_EXISTS', 'GRANT_EXPIRED', 'RECEIPT_MISMATCH', 'CHECKS_NOT_PASSED', 'NO_RECEIPT', 'GATE_REUSED', 'BRANCH_MOVED', 'CANDIDATE_MOVING',
  'GITHUB_OBJECT_MISMATCH', 'NOTHING_PUBLISHED', 'CANDIDATE_CHANGED_SINCE_PUSH', 'PR_READBACK_MISMATCH', 'PATH_OUTSIDE_ALLOWED',
  'DEPENDENCY_PATH_NEEDS_GRANT', 'EXECUTABLE_FILE', 'ORIGIN_NOT_LOCAI', 'OWNER_DECLINED', 'NO_GRANT', 'LANE_NOT_ALLOWED', 'SECRET_IN_CANDIDATE',
  'CI_NOT_GREEN', 'CI_NOT_FOUND', 'CI_EVIDENCE_MISSING', 'SUMMARY_NOT_THIS_HEAD',
  // v6.8.8.5 session 4 (Gate F1): the draft's target moved while its macOS dialog was open (was reported as BRANCH_MOVED).
  'TARGET_MOVED',
  // v6.8.8.5 session 3 (Gate 0.5): a renewal of a grant Ty revoked is refused by name (publisher.mjs renewal).
  'GRANT_REVOKED']);
/** v6.8.8.4 session 5 (G2): the lines .github/workflows/sandbox-ci.yml prints around the sandbox receipt's JSON. */
export const SANDBOX_RECEIPT_BEGIN = '===== LOCAI SANDBOX RECEIPT JSON BEGIN =====';
export const SANDBOX_RECEIPT_END = '===== LOCAI SANDBOX RECEIPT JSON END =====';
export class GitHubFault extends Error {
 constructor(code, status=503, retryAt=null, detail=null, reason=null) { super({publisher_blocked:'Live publisher is BLOCKED: an OS boundary for untrusted verification and immutable authorization is required. Fixture qualification only.',offline:'GitHub is unavailable. Your draft is unsent.',auth:'GitHub credential expired or was revoked.',private:'Repository unavailable: private access or permission could not be confirmed.',forbidden:'GitHub permission refused.',rate_limit:'GitHub rate limit reached. Retry after the displayed time.',conflict:'Remote issue changed. Reload and review both versions.',invalid:'Invalid GitHub data or request.',not_connected:'Connect GitHub using the owner Keychain dialog.',unsupported:'Native Keychain requires the owner Mac.',uncertain:'Remote outcome is uncertain. Reconcile before retrying.',
  // v6.8.8.12 s2B (Gate B): starting and stopping GitHub Actions.
  actions_scope:'Your GitHub token may read Actions but not start or stop them. A classic token needs the “workflow” scope (with “repo”); a fine-grained one needs Actions: Read and write on this repository. Change it on GitHub under Settings › Developer settings, then connect GitHub again in LocAI. Watching runs keeps working meanwhile.',
  dispatch_refused:'GitHub would not start this workflow on that branch. The branch must be on GitHub, and the workflow file must be on it and on main with the same inputs.',
  run_finished:'That run has already finished, so there is nothing to cancel.',
  blocked:'LocAI does not start this workflow. Run it on GitHub.'}[code]??'GitHub operation refused.');this.code=code;this.status=status;this.retryAt=retryAt;
  // v6.8.8.2 (Ty, 11-25): two probe posts ended as a bare "uncertain". `detail` names what actually happened (GitHub's
  // HTTP status and request id, or the network error's code, or the timeout), so a failed post can be diagnosed. No free text.
  this.detail=typeof detail==='string'&&detail?detail.slice(0,300):null;if(this.detail)this.message+=` (${this.detail})`;
  // v6.8.8.4 Gate C (C1): which refusal it was, as a machine code (REFUSAL_REASONS); never appended to the message, never free text.
  this.reason=typeof reason==='string'&&REFUSAL_REASONS.includes(reason)?reason:null; }
}
/** What GitHub answered: its status, status text and request id (GitHub support can trace it). Never its body's text,
 *  which could echo something we sent (the protected rule in tests/provider-wire/github-service.ts). */
export function statusDetail(method,path,response){
 const id=String(response.headers?.get?.('x-github-request-id')??'').replace(/[^A-Za-z0-9:._-]/g,'').slice(0,64);
 const text=String(response.statusText??'').replace(/[^A-Za-z ]/g,'').trim().slice(0,40);
 return `GitHub answered HTTP ${response.status}${text?` ${text}`:''} to ${method} ${String(path).split('?')[0]}${id?`, request ${id}`:''}`;
}
/** A fetch that threw: the timeout, or the network error's name and code (ECONNRESET, ENOTFOUND, a certificate code...).
 *  Never the error's free text. */
export function networkDetail(method,path,e,timeoutMs,timedOut=false){
 const where=`${method} ${String(path).split('?')[0]}`;
 if(timedOut||e?.name==='AbortError')return `no answer from GitHub within ${Math.round(timeoutMs/1000)} s to ${where} (timed out)`;
 const safe=v=>String(v??'').replace(/[^A-Za-z0-9_]/g,'').slice(0,48);
 const parts=[safe(e?.name),safe(e?.code),safe(e?.cause?.name),safe(e?.cause?.code)].filter((v,i,a)=>v&&v!=='Error'&&a.indexOf(v)===i);
 return `network error on ${where}: ${parts.join(' · ')||'no error code given'}`;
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
/* ── v6.8.8.12 session 2B (Gate B): GitHub Actions for Test Bench ───────────────────────────────────────────────────────────────
   Reads: the workflows, the latest runs (all, or one workflow's; one branch, one status), one run's jobs, the list
   of its artifacts. Writes: start one of
   this checkout's own workflows on a branch, and cancel a run, both only through the routes' capability guard. Every path is one
   of these shapes; everything GitHub sends back is projected to the fields below, with its links held to this repository. */
const RUN_QUERY='(?:per_page=\\d{1,3}|branch=[A-Za-z0-9%._-]{1,200}|status=[a-z_]{1,24}|head_sha=[a-f0-9]{40})';
export const ACTIONS_READ=new RegExp(`^/actions/(?:workflows(?:\\?per_page=\\d{1,3})?|(?:workflows/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\\.ya?ml/)?runs(?:\\?${RUN_QUERY}(?:&${RUN_QUERY}){0,3})?|runs/\\d{1,20}/(?:jobs|artifacts)(?:\\?per_page=\\d{1,3})?)$`);
export const ACTIONS_WRITE=/^\/actions\/(?:workflows\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.ya?ml\/dispatches|runs\/\d{1,20}\/cancel)$/;
export const RUN_STATUSES=Object.freeze(['queued','in_progress','completed','success','failure','cancelled','waiting','pending']);
const word=v=>typeof v==='string'&&/^[a-z_]{1,32}$/.test(v)?v:null,when=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?v:null;
const runId=v=>{const s=String(v??'');if(!/^[1-9]\d{0,19}$/.test(s))throw new GitHubFault('invalid',400);return s;};
const ownLink=v=>typeof v==='string'&&v.startsWith(`https://github.com/${REPOSITORY}/`)?v.slice(0,300):null;
export function projectRun(raw){
 const id=runId(raw?.id),file=/^\.github\/workflows\/([^@/]+)/.exec(String(raw.path??''))?.[1]??'';
 return {id,workflow:WORKFLOW_FILE.test(file)?file:'',name:text(raw.name,200),title:text(raw.display_title,300),branch:text(raw.head_branch,200),sha:/^[a-f0-9]{40}$/.test(raw.head_sha??'')?raw.head_sha:'',event:word(raw.event),status:word(raw.status),conclusion:word(raw.conclusion),
  number:Number.isSafeInteger(raw.run_number)?raw.run_number:null,attempt:Number.isSafeInteger(raw.run_attempt)?raw.run_attempt:1,createdAt:when(raw.created_at),startedAt:when(raw.run_started_at)??when(raw.created_at),updatedAt:when(raw.updated_at),url:ownLink(raw.html_url)};
}
export function projectRunJob(raw){
 return {id:runId(raw?.id),name:text(raw.name,200),status:word(raw.status),conclusion:word(raw.conclusion),startedAt:when(raw.started_at),completedAt:when(raw.completed_at),url:ownLink(raw.html_url),runner:text(raw.runner_name,100),
  steps:(Array.isArray(raw.steps)?raw.steps:[]).slice(0,200).map(s=>({number:Number.isSafeInteger(s?.number)?s.number:0,name:text(s?.name,200),status:word(s?.status),conclusion:word(s?.conclusion),startedAt:when(s?.started_at),completedAt:when(s?.completed_at)}))};
}
export function createGitHubService({credentialStore,fetchImpl=fetch,now=Date.now,timeoutMs=10000,maxPages=20,/** this checkout's .github/workflows */workflowsDir=null}={}) {
 const cache=new Map(),versions=new Map();let scope='',retryAt=0;
 /* A file GitHub keeps outside its API, READ ONLY: a job's log (GET /actions/jobs/<id>/logs) or an artifact's ZIP (GET
    /actions/artifacts/<id>/zip). GitHub answers with a redirect to a short-lived signed URL on its Actions storage; that one URL
    (https, those hosts only) is read without the token and follows no further redirect. `use(response)` reads the body. */
 async function signedDownload(path, use) {
  const token = await credentialStore.read();
  if (typeof token !== 'string' || !token) throw new GitHubFault('not_connected', 401);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs * 3);
  try {
   const first = await fetchImpl(`${API_ROOT}${path}`, { method: 'GET', redirect: 'manual', signal: controller.signal,
    headers: { 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Authorization': `Bearer ${token}` } });
   if (first.status === 401) throw new GitHubFault('auth', 401);
   if (first.status === 403) throw new GitHubFault('forbidden', 403);
   if (first.status === 404 || first.status === 410) throw new GitHubFault('private', 404);
   if (first.status !== 302) throw new GitHubFault('offline', 503);
   let where;
   try { where = new URL(first.headers.get('location') ?? ''); } catch { throw new GitHubFault('invalid', 502); }
   if (where.protocol !== 'https:' || !/(^|\.)(actions\.githubusercontent\.com|blob\.core\.windows\.net)$/.test(where.hostname)) throw new GitHubFault('invalid', 502);
   const file = await fetchImpl(where.href, { method: 'GET', redirect: 'error', signal: controller.signal });
   if (!file.ok) throw new GitHubFault('offline', 503);
   return await use(file);
  } catch (e) {
   if (e instanceof GitHubFault) throw e;
   throw new GitHubFault('offline', 503);
  } finally { clearTimeout(timer); }
 }
 /* One job's log. `each(line)` sees every line, timestamps and colour codes removed; it returns true to stop reading. Reads at
    most `limitBytes`. */
 async function readJobLog(jobId, each, { limitBytes = 64 * 1024 * 1024 } = {}) {
  const id = Number(jobId);
  if (!Number.isSafeInteger(id) || id < 1) throw new GitHubFault('invalid', 400);
  await signedDownload(`/actions/jobs/${id}/logs`, async log => {
   const clean = l => l.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/, '').replace(/\u001b\[[0-9;]*m/g, '');
   let rest = '', read = 0;
   if (log.body) for await (const chunk of log.body) {
    const buf = Buffer.from(chunk); read += buf.length;
    const lines = (rest + buf.toString('utf8')).split(/\r?\n/); rest = lines.pop() ?? '';
    for (const l of lines) if (each(clean(l))) return;
    if (read > limitBytes) return;
   }
   if (rest) each(clean(rest));
  });
 }
 /* v6.9 s3 (B2): one named artifact of a run, as the bytes of its ZIP, or null when the run has none by that name (yet). One that says
    it is larger than `limit`, or turns out to be, is refused. */
 async function artifactZip(run, name, limit) {
  const list = await request('GET', `/actions/runs/${runId(run)}/artifacts?per_page=30`);
  const found = (Array.isArray(list?.artifacts) ? list.artifacts : []).find(a => a?.name === name && a.expired !== true);
  if (!found) return null;
  if (!(found.size_in_bytes <= limit)) throw new GitHubFault('invalid', 502);
  return signedDownload(`/actions/artifacts/${runId(found.id)}/zip`, async zip => {
   let size = 0; const chunks = [];
   if (Number(zip.headers.get('content-length')) > limit) throw new GitHubFault('invalid', 502);
   if (zip.body) for await (const chunk of zip.body) { size += chunk.length; if (size > limit) throw new GitHubFault('invalid', 502); chunks.push(chunk); }
   return Buffer.concat(chunks);
  });
 }
 /* v6.8.8.12 s2B: `failure`: the lines that end at the job's first `##[error]`, where the step that failed says why; a job's log goes
    on after it with the steps that always run. With no such line, its end, as before. */
 async function jobLogTail(jobId, { lines = 40, maxBytes = 65536, failure = false } = {}) {
  let kept = [], size = 0;
  await readJobLog(jobId, l => { const t = l.slice(0, 240); if (!t.trim()) return false; if (failure && t.startsWith('##[error]')) { kept.push(t.slice(9)); return true; } kept.push(t); size += t.length + 1; while (size > maxBytes && kept.length) size -= kept.shift().length + 1; if (kept.length > lines * 4) kept = kept.slice(-lines); return false; });
  return kept.slice(-lines);
 }
 /* v6.8.8.4 session 5 (G2): the sandbox receipt the job printed to its own log, between the workflow's two marker lines
    (.github/workflows/sandbox-ci.yml), as text; null when the log has no such block. A line that only quotes a marker (the
    step's script, echoed by GitHub) does not count: the marker must be the whole line. At most `maxBytes` of receipt. */
 async function sandboxReceiptText(jobId, { maxBytes = 1024 * 1024 } = {}) {
  let inside = false, text = null, size = 0;
  await readJobLog(jobId, l => {
   const t = l.trim();
   if (!inside) { if (t === SANDBOX_RECEIPT_BEGIN) { inside = true; text = ''; } return false; }
   if (t === SANDBOX_RECEIPT_END) { inside = false; return true; }
   size += l.length + 1; if (size > maxBytes) { text = null; return true; }
   text += l + '\n'; return false;
  });
  return inside ? null : text;
 }
 async function request(method,path,{body,fresh=false}={}) {
  if(!['GET','POST','PATCH'].includes(method))throw new GitHubFault('invalid',400);
  const issuePath=/^\/(?:issues(?:\/\d+(?:\/comments)?)?|issues\/comments\/\d+|labels|milestones|pulls(?:\/\d+)?)?(?:\?[a-zA-Z0-9_=&,-]+)?$/.test(path);
  // v6.8.8.4 Gate C (C4): a job with no ticket writes `locai/job-<id>`; the CI lane READS Ty's sandbox CI runs for one exact
  // commit and that run's jobs (GET only; nothing else under /actions).
  const gitPath=/^\/git\/(?:blobs|trees|commits(?:\/[a-f0-9]{40})?|refs|refs\/heads\/locai\/(?:issue-\d+-)?job-[A-Za-z0-9._-]+|ref\/heads\/[A-Za-z0-9][A-Za-z0-9._/-]{0,159})$/.test(path)&&!path.includes('..');
  // v6.8.8.12 s2B (Gate B): and what Test Bench reads and starts there (ACTIONS_READ, ACTIONS_WRITE above), nothing else.
  const actionsPath=method==='GET'?ACTIONS_READ.test(path):method==='POST'&&ACTIONS_WRITE.test(path);
  if(!issuePath&&!gitPath&&!actionsPath)throw new GitHubFault('invalid',400);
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
  if(response.status===404)throw actionsPath&&path.endsWith('/dispatches')?new GitHubFault('dispatch_refused',409):new GitHubFault('private',404);
  if(response.status===429||(response.status===403&&(response.headers.get('x-ratelimit-remaining')==='0'||response.headers.has('retry-after')))){
   const seconds=Number(response.headers.get('retry-after'));retryAt=Math.max(now()+1000,seconds?now()+Math.min(seconds,3600)*1000:Number(response.headers.get('x-ratelimit-reset'))*1000||now()+60000);throw new GitHubFault('rate_limit',429,retryAt);
  }
  if(response.status===403)throw new GitHubFault(actionsPath&&method==='POST'?'actions_scope':'forbidden',403);
  if(actionsPath&&method==='POST'&&[409,422].includes(response.status))throw new GitHubFault(path.endsWith('/cancel')?'run_finished':'dispatch_refused',409);
  if([409,412,422].includes(response.status))throw new GitHubFault('conflict',409);
  if(!response.ok)throw new GitHubFault(method==='GET'?'offline':'uncertain',503,null,statusDetail(method,path,response));
  const data=await boundedJson(response);if(method==='GET'){if(scope===key&&versions.get(path)===sequence)cache.set(path,{data,etag:response.headers.get('etag')});}else cache.clear();return data;
  }catch(e){if(e instanceof GitHubFault)throw e;throw new GitHubFault(method==='GET'?'offline':'uncertain',503,null,networkDetail(method,path,e,timeoutMs,controller.signal.aborted));}finally{clearTimeout(timer);}
 }
 async function pages(path,{fresh=false}={}) {let all=[];for(let page=1;page<=maxPages;page++){const d=await request('GET',`${path}${path.includes('?')?'&':'?'}per_page=100&page=${page}`,{fresh});if(!Array.isArray(d))throw new GitHubFault('invalid',502);all.push(...d);if(d.length<100)return all;}throw new GitHubFault('invalid',502);}
 return {
  async list(state='all'){if(!['open','closed','all'].includes(state))throw new GitHubFault('invalid',400);return (await pages(`/issues?state=${state}&sort=updated&direction=desc`)).filter(x=>!x.pull_request).map(projectIssue);},
  async detail(number,{fresh=false}={}){number=issueNumber(number);const issue=projectIssue(await request('GET',`/issues/${number}`,{fresh}));const comments=(await pages(`/issues/${number}/comments`,{fresh})).map(c=>({id:issueNumber(c.id),body:text(c.body),author:text(c.user?.login,100),url:`https://github.com/${REPOSITORY}/issues/${number}#issuecomment-${issueNumber(c.id)}`,updatedAt:c.updated_at}));const detail={...issue,comments};return {...detail,version:issueVersion(detail)};},
  async metadata(){const labels=await pages('/labels'),milestones=await pages('/milestones?state=all');return {labels:labels.map(l=>({id:l.id,name:text(l.name,100)})),milestones:milestones.map(m=>({number:issueNumber(m.number),title:text(m.title,256),state:m.state}))};},
  // v6.8.8.4 A6 (Ty agreed GATE_C question 1): the tail of one job's log in Ty's sandbox CI run, READ ONLY, as repair
  // evidence for a red run. GitHub answers GET /actions/jobs/<id>/logs with a redirect to a short-lived signed URL for
  // the log on its own storage; that one URL (https, GitHub's Actions storage hosts only) is read without the token. The
  // body is read to the end keeping only its last `maxBytes`; the result is at most `lines` lines of at most 240 chars,
  // timestamps and colour codes removed.
  jobLogTail,
  // v6.9 s3 (B2): what benchmarks.mjs measures finished runs by; neither has a route of its own.
  readJobLog,artifactZip,
  // v6.8.8.12 s2B (Gate B): Test Bench › GitHub Actions.
  /** This Mac's own workflow files; whether GitHub has one switched off is added when it can be asked. */
  async actionsWorkflows(){
   const mine=workflowsDir?listWorkflows(workflowsDir):[];let off=new Set();
   try{const d=await request('GET','/actions/workflows?per_page=100');off=new Set((Array.isArray(d?.workflows)?d.workflows:[]).filter(w=>typeof w?.state==='string'&&w.state!=='active').map(w=>String(w.path??'').split('/').pop()));}catch{/* the files are here either way; the runs say why GitHub did not answer */}
   return mine.map(w=>({...w,...(off.has(w.file)?{off:true}:{})}));
  },
  async actionsRuns({branch=null,workflow=null,status=null,perPage=20}={}){
   const n=Number(perPage);if(!Number.isInteger(n)||n<1||n>50||(branch&&!usableBranch(branch))||(workflow&&!WORKFLOW_FILE.test(workflow))||(status&&!RUN_STATUSES.includes(status)))throw new GitHubFault('invalid',400);
   const d=await request('GET',`/actions/${workflow?`workflows/${workflow}/`:''}runs?per_page=${n}${branch?`&branch=${encodeURIComponent(branch)}`:''}${status?`&status=${status}`:''}`);
   if(!Array.isArray(d?.workflow_runs))throw new GitHubFault('invalid',502);return d.workflow_runs.slice(0,n).map(projectRun);
  },
  async actionsRunJobs(id){const d=await request('GET',`/actions/runs/${runId(id)}/jobs?per_page=100`);if(!Array.isArray(d?.jobs))throw new GitHubFault('invalid',502);return d.jobs.slice(0,100).map(projectRunJob);},
  /** Start one of this checkout's own workflows: a file that is here and says it can be started by hand, a branch, and only the
   *  inputs the file declares. */
  async actionsDispatch({workflow,ref,inputs}={}){
   const file=WORKFLOW_FILE.test(String(workflow??''))&&workflowsDir?listWorkflows(workflowsDir).find(w=>w.file===workflow):null;
   if(file?.blocked)throw Object.assign(new GitHubFault('blocked',403),{message:file.blockedReason});   // s3 (0.3): checked here, whatever the page offers
   if(!file?.dispatch||!usableBranch(ref))throw new GitHubFault('invalid',400);
   const checked=checkInputs(file,inputs);if(!checked.ok)throw Object.assign(new GitHubFault('invalid',400),{message:checked.why});
   await request('POST',`/actions/workflows/${file.file}/dispatches`,{body:{ref,inputs:checked.inputs}});return {started:true,workflow:file.file,ref,at:now()};
  },
  async actionsCancel(id){const run=runId(id);await request('POST',`/actions/runs/${run}/cancel`);return {asked:true,run};},
  // v6.8.8.4 session 5 (G2): the sandbox receipt printed in a job's log (READ ONLY, the same log GET as jobLogTail).
  sandboxReceiptText,
  // Internal transport stays launcher-only; mutation service adds owner authorization.
  request,pages,clearCache(){cache.clear();scope='';retryAt=0;},repository:REPOSITORY,
 };
}

/* ── v6.8.8 Gate A (TIA's clean-up proposals) — recent commits, READ ONLY, from this Mac's own clone ──────────────────
   The last COMMIT_LIMIT commits on the current branch and on main (local `main`, else `origin/main`): sha, date, subject,
   the body's first lines and the files touched. `git log` only: nothing is fetched, written or pushed, and no token is
   used. Bounded per field and in total. */
import {execFileSync} from 'node:child_process';
export const COMMIT_LIMIT=100;
const FS='\x1f',RS='\x1e';
const firstLines=(s,n=5,max=600)=>String(s??'').split('\n').map(l=>l.trimEnd()).filter(Boolean).slice(0,n).join('\n').slice(0,max);
/** `git log --format=%x1e%H%x1f%cI%x1f%s%x1f%b%x1f --name-only` → commits. Pure. */
export function parseGitLog(text,{repository=REPOSITORY}={}) {
 const out=[];
 for(const rec of String(text??'').split(RS)){
  const parts=rec.split(FS);if(parts.length<5)continue;
  const [sha,date,subject,body,rest]=parts;const s=sha.trim();
  if(!/^[a-f0-9]{40}$/.test(s)||!Number.isFinite(Date.parse(date)))continue;
  out.push({sha:s,date:date.trim(),subject:String(subject).slice(0,300),body:firstLines(body),files:String(rest).split('\n').map(f=>f.trim()).filter(Boolean).slice(0,40).map(f=>f.slice(0,300)),url:`https://github.com/${repository}/commit/${s}`});
 }
 return out;
}
export function createCommitReader({repoRoot,exec=null,limit=COMMIT_LIMIT}={}) {
 const git=exec??(args=>execFileSync('git',args,{cwd:repoRoot,encoding:'utf8',timeout:8000,maxBuffer:8*1024*1024,stdio:['ignore','pipe','ignore']}));
 const tryGit=args=>{try{return git(args);}catch{return null;}};
 const n=Math.max(1,Math.min(COMMIT_LIMIT,Number(limit)||COMMIT_LIMIT));
 const logOf=ref=>tryGit(['log','--no-merges',`-n`,String(n),`--format=${RS}%H${FS}%cI${FS}%s${FS}%b${FS}`,'--name-only',ref,'--']);
 return {
  async recent(){
   const branch=(tryGit(['rev-parse','--abbrev-ref','HEAD'])??'').trim().slice(0,200)||null;
   const main=['main','origin/main'].find(r=>tryGit(['rev-parse','--verify','--quiet',`${r}^{commit}`])!=null)??null;
   const seen=new Map();
   for(const ref of ['HEAD',...(main?[main]:[])]){const t=logOf(ref);if(t==null)continue;for(const c of parseGitLog(t))if(!seen.has(c.sha))seen.set(c.sha,c);}
   if(!seen.size&&tryGit(['rev-parse','--git-dir'])==null)throw new GitHubFault('offline',503);
   const commits=[...seen.values()].sort((a,b)=>Date.parse(b.date)-Date.parse(a.date)).slice(0,2*n);
   return {branch,main,commits};
  },
 };
}
