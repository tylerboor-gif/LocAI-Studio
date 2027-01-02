/** Browser has only public issue data and a short-lived launcher capability, never GitHub credentials. */
export const GITHUB_REPOSITORY = 'tylerboor-gif/LocAI-Studio';
export interface GitHubIssue {
 number:number;id:string;url:string;title:string;body:string;state:'open'|'closed';stateReason:'completed'|'not_planned'|'reopened'|null;updatedAt:string;createdAt:string;
 labels:Array<{id?:number;name:string;color?:string}>;milestone:{number:number;title:string}|null;assignees:Array<{login:string;url:string}>;isIndex:boolean;
 version?:string;comments?:Array<{id:number;body:string;author:string;url:string;updatedAt:string}>;
}
export interface GitHubMetadata {labels:Array<{id:number;name:string}>;milestones:Array<{number:number;title:string;state:string}>}
interface Session {capability:string;expiresAt:number;repository:string;nativeCredentialStore:boolean}
/** v6.8.8.4 Gate C (C1): `reason` is the publisher's named refusal (scripts/github/service.mjs REFUSAL_REASONS), when it gave one. */
export class GitHubClientError extends Error {constructor(message:string,public code:string,public retryAt?:number,public reason?:string){super(message);}}
let transport:typeof fetch=(...args)=>fetch(...args);let session:Session|null=null;
/** Explicit fixture seam; never supplied by a model or persisted. */
export function setGitHubTransportForTests(fn:typeof fetch|null):void {transport=fn??((...args)=>fetch(...args));session=null;}
async function call<T>(path:string,body?:unknown,signal?:AbortSignal):Promise<T>{
 const headers:Record<string,string>={'X-LocAI-Client':'locai-app'};
 if(body!==undefined){if(!session||session.expiresAt<=Date.now())session=await call<Session>('session');headers['X-LocAI-Capability']=session.capability;headers['Content-Type']='application/json';}
 let response:Response;try{response=await transport('/launcher/github/'+path,{method:body===undefined?'GET':'POST',headers,body:body===undefined?undefined:JSON.stringify(body),signal});}catch{throw new GitHubClientError('GitHub launcher is unavailable. Your draft is unsent.','offline');}
 let result:{ok:boolean;value:T;error?:string;code?:string;retryAt?:number;reason?:string};try{result=await response.json();}catch{throw new GitHubClientError('GitHub launcher returned an invalid response.','invalid');}
 if(!response.ok||!result.ok)throw new GitHubClientError(result.error??'GitHub request refused.',result.code??'offline',result.retryAt,typeof result.reason==='string'?result.reason:undefined);
 return result.value;
}
export const listGitHubIssues=(state:'all'|'open'|'closed'='all')=>call<GitHubIssue[]>('issues?state='+state);
export const readGitHubIssue=(number:number)=>call<GitHubIssue>('issues/'+number);
export const readGitHubMetadata=()=>call<GitHubMetadata>('metadata');
export const connectGitHub=()=>call<{connected:boolean}>('connect',{});
/** Mutations always use server-side preview/approve; no arbitrary REST or URL surface. */
export const githubOwnerAction=<T>(body:unknown)=>call<T>('mutations',body);
export const githubPublisherAction=<T>(body:unknown)=>call<T>('publisher',body);

/** Remote-lane mutations share the native-grant/capability boundary, never a naked heal POST. */
export const githubRemoteAction=<T>(body:unknown,signal?:AbortSignal)=>call<T>('remote',body,signal);

/** v6.8.8 Gate A (TIA's clean-up proposals) — the last commits on this Mac's current branch and on main, READ ONLY (the
 *  launcher runs `git log` on its own clone; nothing is fetched or written). Sha, date, subject, the body's first lines
 *  and the files touched. */
export interface GitHubCommit {sha:string;date:string;subject:string;body:string;files:string[];url:string}
export const listRecentCommits=()=>call<{branch:string|null;main:string|null;commits:GitHubCommit[]}>('commits');

/* ── v6.8.8.12 session 2B (Gate B): GitHub Actions, for Test Bench. The launcher holds the token, reads this checkout's workflow files
   and allows exactly these eight (scripts/github/routes.mjs); starting and cancelling carry the session's capability like every write. ── */
export interface WorkflowInput {name:string;description:string;required:boolean;type:'string'|'choice'|'boolean'|'number'|'environment';default:string;options?:string[]}
export interface ActionsWorkflow {file:string;title:string;/** it can be started by hand */dispatch:boolean;inputs:WorkflowInput[];/** switched off on GitHub */off?:boolean;/** s3 (0.3): never started from here (it publishes or archives a release), and why */blocked?:boolean;blockedReason?:string}
export interface ActionsRun {id:string;workflow:string;name:string;title:string;branch:string;sha:string;event:string|null;status:string|null;conclusion:string|null;number:number|null;attempt:number;createdAt:string|null;startedAt:string|null;updatedAt:string|null;url:string|null}
export interface ActionsStep {number:number;name:string;status:string|null;conclusion:string|null;startedAt:string|null;completedAt:string|null}
export interface ActionsJob {id:string;name:string;status:string|null;conclusion:string|null;startedAt:string|null;completedAt:string|null;url:string|null;runner:string;steps:ActionsStep[]}
export const listActionsWorkflows=(signal?:AbortSignal)=>call<ActionsWorkflow[]>('actions/workflows',undefined,signal);
export const listActionsRuns=(o:{branch?:string;workflow?:string;perPage?:number}={},signal?:AbortSignal)=>call<ActionsRun[]>(`actions/runs?per_page=${o.perPage??20}${o.branch?`&branch=${encodeURIComponent(o.branch)}`:''}${o.workflow?`&workflow=${encodeURIComponent(o.workflow)}`:''}`,undefined,signal);
export const readActionsJobs=(run:string,signal?:AbortSignal)=>call<ActionsJob[]>(`actions/runs/${encodeURIComponent(run)}/jobs`,undefined,signal);
export const readActionsLogTail=(job:string,signal?:AbortSignal)=>call<{lines:string[]}>(`actions/jobs/${encodeURIComponent(job)}/tail`,undefined,signal);
/** v6.9 s3 (B2): one finished run, by its time and its size: what an estimate is made from. */
export interface RunBenchmark {id:string;workflow:string;event:string|null;attempt:number;conclusion:string|null;createdAt:string;/** the time its jobs worked, without a wait for a machine */jobMs:number;probeMs:number|null;/** test files it ran, when its log says */files:number|null;focus:boolean}
/** How many test files a running run plans to run; `files` is null until it has said so. */
export interface RunPlan {files:number|null;queue:number|null;serial:number|null;expectedMs:number|null;focus:boolean|null}
/** The launcher reads a few not yet known per call; `pending` is how many are left. */
export const readActionsBenchmarks=(workflow:string,signal?:AbortSignal)=>call<{runs:RunBenchmark[];pending:number}>(`actions/benchmarks?workflow=${encodeURIComponent(workflow)}`,undefined,signal);
export const readActionsPlan=(run:string,signal?:AbortSignal)=>call<RunPlan>(`actions/runs/${encodeURIComponent(run)}/plan`,undefined,signal);
export const startActionsWorkflow=(o:{workflow:string;ref:string;inputs:Record<string,string>})=>call<{started:true;workflow:string;ref:string;at:number}>('actions/dispatch',o);
export const cancelActionsRun=(run:string)=>call<{asked:true;run:string}>(`actions/runs/${encodeURIComponent(run)}/cancel`,{});
