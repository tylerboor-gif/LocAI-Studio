import type { HubJob, HubRole, HubTask } from './hub';
import type { ProviderKey } from '../types';
import { toolsFor } from './toolCapabilities';
import { spendingAuthority } from './fullSendAuthority';
import { antigravityCheckLine } from './antigravityAccountCheck';
export type ExecutionKind = 'provider-hosted-shell' | 'provider-code-execution' | 'provider-managed-agent' | 'provider-code-interpreter';
export interface ExecutionEnvironmentSpec {
  id: string; provider: ProviderKey; label: string; kind: ExecutionKind;
  capabilities: { shell?: boolean; python?: boolean; node?: boolean; filesystemRead?: boolean; filesystemWrite?: boolean; packageInstall?: boolean; persistentWorkspace?: boolean; outboundNetwork?: 'none' | 'allowlist' | 'provider-managed'; artifactExport?: boolean; skills?: boolean; mcp?: boolean; customFunctions?: boolean; computerUse?: boolean };
  inputLimits: { text: boolean; image?: boolean; binaryFiles: boolean; maxFileBytes: number };
  billing: { authorityId: string; pricingConfidence: 'exact' | 'account-dependent' | 'unknown'; hardBound: boolean; reason?: string };
  /** v6.8.8.5 session 4 (Gate D): what the choice must say about cost beside its name, in plain words. */
  costNote?: string;
}
const fs = { filesystemRead: true, filesystemWrite: true, persistentWorkspace: true, artifactExport: true };
const specs: ExecutionEnvironmentSpec[] = [
  { id: 'openai-shell', provider: 'openai', label: 'Hosted Shell', kind: 'provider-hosted-shell', capabilities: { ...fs, shell: true, python: true, node: true, packageInstall: true, outboundNetwork: 'allowlist', skills: true, customFunctions: true }, inputLimits: { text: true, image: true, binaryFiles: true, maxFileBytes: 32*1024*1024 }, billing: { authorityId: 'openai.container.1', pricingConfidence: 'exact', hardBound: false, reason: 'Idle expiry is not a hard running-time cap.' } },
  { id: 'anthropic-code', provider: 'anthropic', label: 'Code Execution', kind: 'provider-code-execution', capabilities: { ...fs, shell: true, python: true, outboundNetwork: 'none', customFunctions: true }, inputLimits: { text: true, image: true, binaryFiles: true, maxFileBytes: 32*1024*1024 }, billing: { authorityId: 'anthropic.code', pricingConfidence: 'account-dependent', hardBound: false, reason: 'Runtime/quota depend on actual provider execution.' } },
  { id: 'anthropic-managed', provider: 'anthropic', label: 'Managed Agent', kind: 'provider-managed-agent', capabilities: { ...fs, shell: true, python: true, node: true, packageInstall: true, outboundNetwork: 'allowlist', mcp: true, customFunctions: true }, inputLimits: { text: true, image: true, binaryFiles: true, maxFileBytes: 32*1024*1024 }, billing: { authorityId: 'anthropic.managed', pricingConfidence: 'account-dependent', hardBound: false, reason: 'Native cost limits are best effort; account availability is checked by the API.' } },
  { id: 'gemini-antigravity', provider: 'gemini', label: 'Antigravity · preview', kind: 'provider-managed-agent', capabilities: { ...fs, shell: true, python: true, node: true, packageInstall: true, outboundNetwork: 'provider-managed', mcp: true, customFunctions: true }, inputLimits: { text: true, image: true, binaryFiles: false, maxFileBytes: 32*1024*1024 }, billing: { authorityId: 'gemini.antigravity', pricingConfidence: 'exact', hardBound: false, reason: 'max_total_tokens is best effort and excludes cached tokens; search fees remain billable.' },
    // v6.8.8.5 session 4 (Gate D, Q13): Google documents no hard cost bound for the agent, so the choice says so.
    costNote: 'cost not capped — asks for your approval of unknown cost before its first run' },
  { id: 'xai-code', provider: 'xai', label: 'Code Execution', kind: 'provider-code-interpreter', capabilities: { python: true, outboundNetwork: 'none', customFunctions: true }, inputLimits: { text: true, binaryFiles: false, maxFileBytes: 32*1024*1024 }, billing: { authorityId: 'xai.code', pricingConfidence: 'exact', hardBound: false, reason: 'max_turns limits turns, not parallel tool calls; each continuation resets that limit.' } },
];
/** v6.8.8.5 session 4 (Gate D): every registered environment, read-only, so the build sheet can name the ones it cannot use. */
export const registeredExecutionEnvironments = (): readonly ExecutionEnvironmentSpec[] => specs;
/** v6.8.7.5 Gate 6b — the registry itself, read-only, so the remote lane's admission is computed from it. */
export const executionEnvironmentSpec = (id: string): ExecutionEnvironmentSpec | undefined => specs.find(s => s.id === id);
/* v6.8.8.5 session 4 (Gate D, Q13): Antigravity is offered to every Gemini seat. Cause: it was tied to gemini-3.8-flash,
   but LocAI sends the agent (antigravity-preview-09-2026), not the seat's model, so the agent does the work whatever the
   seat's model is; Google's pages say the agent supports Gemini 4 Neon and Hydrogen too. The rule: a seat whose provider
   connection is Gemini may choose it, and its spend goes on that Gemini key, the seat's wallet and the job's limit. */
export function executionEnvironments(provider: ProviderKey, model: string, surface: string): ExecutionEnvironmentSpec[] {
  if (!['hub','projects','roundtable'].includes(surface)) return [];
  const tools = toolsFor(provider, model);
  return specs.filter(s => s.provider === provider && (s.kind === 'provider-managed-agent' ? provider === 'gemini' || tools.some(t => t.id === 'codeInterpreter') : tools.some(t => t.id === (s.kind === 'provider-hosted-shell' ? 'hostedShell' : 'codeInterpreter'))));
}
/* v6.8.8.5 session 4 (Gate D): what a seat's environment choice shows beside the name, read from the registry so every
   environment is described by the same rule. Cause: Antigravity's missing capabilities and uncapped cost were known in
   code (remote-lane.mjs, the spec) but never shown where Ty picks it. */
export function environmentChoiceLabel(spec: ExecutionEnvironmentSpec): string {
  return spec.costNote ? `${spec.label} · ${spec.costNote}` : spec.label;
}
/** One line shown beside the choice: what the environment lacks and, where LocAI checks it, what the live account said. */
export function environmentChoiceDetail(spec: ExecutionEnvironmentSpec): string {
  const gaps = environmentGaps(spec);
  return [gaps.length ? `${spec.label} has ${gaps.join(' and ')}.` : '', spec.id === 'gemini-antigravity' ? antigravityCheckLine() : ''].filter(Boolean).join(' ');
}
/** The capabilities an environment lacks that Ty would expect, in words ("no binary file input"). */
export function environmentGaps(spec: ExecutionEnvironmentSpec): string[] {
  return [
    ...(spec.capabilities.outboundNetwork === 'provider-managed' ? ['no network allowlist LocAI sets'] : []),
    ...(!spec.inputLimits.binaryFiles ? ['no binary file input'] : []),
  ];
}
export function executionSpec(id: string, provider: ProviderKey, model: string, surface: string): ExecutionEnvironmentSpec {
  const spec = executionEnvironments(provider, model, surface).find(s => s.id === id);
  if (!spec) throw new Error('Execution environment is not authorized for this provider/model/surface');
  return spec;
}

/** Functional task needs use the existing environment capability vocabulary. */
export interface TaskExecutionRequirements {
  shell?: boolean; python?: boolean; node?: boolean; filesystemRead?: boolean;
  filesystemWrite?: boolean; packageInstall?: boolean; persistentWorkspace?: boolean;
  artifactExport?: boolean; network?: 'none'|'allowlist'|'provider-managed-ok'; mcp?: boolean;
}
export interface ExecutionResolution { environment?: ExecutionEnvironmentSpec; missing: string[]; requirements: TaskExecutionRequirements }
export function executionRequirements(task?: {title?:string;detail?:string;requiredTools?:string[];executionRequirements?:TaskExecutionRequirements}, _authorizedTools: Record<string,unknown>={}): TaskExecutionRequirements {
  return {
    ...((task?.requiredTools??[]).includes('hostedShell')?{shell:true,filesystemRead:true,filesystemWrite:true}:{}),
    ...((task?.requiredTools??[]).includes('codeInterpreter')?{python:true}:{}),...task?.executionRequirements };
}
/* v6.7.9.2 §3.2 — one canonical task execution-intent semantic layer over the EXISTING execution
   vocabulary (no second capability registry). Hosted execution exists only for a real runtime need
   (shell / python / node / package install / persistent workspace / MCP, or a hosted tool). Hosted
   filesystem/network flags alone are NOT a runtime need: LocAI's native file tools author files, and
   "the finished artifact must run offline" is an artifact/acceptance contract, not the authoring
   worker's network contract. */
const RUNTIME_NEED_KEYS=['shell','python','node','packageInstall','persistentWorkspace','mcp'] as const;
export type TaskExecutionIntent='no-execution'|'native-authoring'|'hosted-build'|'hosted-compute'|'offline-verification';
export function hostedRuntimeNeed(req?:TaskExecutionRequirements,tools?:string[]):boolean {
  return RUNTIME_NEED_KEYS.some(k=>req?.[k]===true)||(tools??[]).some(t=>t==='hostedShell'||t==='codeInterpreter');
}
export function normalizeTaskExecutionIntent(task:{title?:string;detail?:string;requiredTools?:string[];executionRequirements?:TaskExecutionRequirements}):{intent:TaskExecutionIntent;requirements?:TaskExecutionRequirements;correction?:string} {
  const req=task.executionRequirements,label=task.title?`“${task.title}”`:'A task';
  if(!req||!Object.values(req).some(Boolean))return hostedRuntimeNeed(undefined,task.requiredTools)?{intent:'hosted-compute',requirements:req}:{intent:'no-execution'};
  if(!hostedRuntimeNeed(req,task.requiredTools))return {intent:'native-authoring',correction:`${label} is authoring work: removed hosted execution requirements (${Object.entries(req).filter(([,v])=>v).map(([k,v])=>k==='network'?`network ${v}`:k).join(', ')}). LocAI's native file tools write its files; offline/runtime isolation stays on the finished artifact and its verification.`};
  if (/LocAI native verification/i.test(task.detail ?? '') && !(task.requiredTools ?? []).some(t => t === 'hostedShell' || t === 'codeInterpreter')
    && !req.packageInstall && !req.python && !req.mcp && !req.persistentWorkspace
    && !/\b(?:npm|npx|node\s+\S|python\s+\S|bash|sh\s+-|command|install packages)\b/i.test(task.detail ?? ''))
    return {intent:'native-authoring',correction:`${label} uses supported LocAI native verification; removed unnecessary hosted runtime flags. No Shell/Node authority was granted. Review and reconcile the plan before approval.`};
  if(req.packageInstall&&req.network==='none')return {intent:'hosted-build',requirements:{...req,network:'allowlist'},correction:`${label} installs packages, which needs bounded dependency retrieval: network changed from none to the canonical package allowlist. Offline isolation belongs on the verification task, not the build.`};
  if(req.packageInstall)return {intent:'hosted-build',requirements:req};
  if(req.network==='none')return {intent:'offline-verification',requirements:req};
  return {intent:'hosted-compute',requirements:req};
}
/** Execution is a real hosted runtime need, never a keyword, a file permission or an artifact-runtime rule. */
export function taskNeedsExecution(job:HubJob,task?:HubTask|null):boolean {
  const explicit=!!task&&hostedRuntimeNeed(task.executionRequirements,task.requiredTools);
  return explicit||!!job.settings.execution&&(!!job.codeJob||!!job.settings.containedSource);
}
export function normalizeTaskExecutionRequirements(value:unknown):TaskExecutionRequirements|undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const raw=value as Record<string,unknown>, next:Record<string,unknown>={};
  for(const key of ['shell','python','node','filesystemRead','filesystemWrite','packageInstall','persistentWorkspace','artifactExport','mcp'])if(typeof raw[key]==='boolean')next[key]=raw[key];
  if(['none','allowlist','provider-managed-ok'].includes(String(raw.network)))next.network=raw.network;
  return Object.keys(next).length ? next as TaskExecutionRequirements : undefined;
}
/** Job authority is deterministic; optional enabled tools are never task needs. */
export function hubExecutionContract(job: HubJob, role: HubRole, task?: HubTask) {
  const contained=!!job.codeJob||!!job.settings.containedSource;
  /* v6.8.4.3 D1 — a remote-verified job is a DISTINCT contract: provider-hosted
     build + verification, dependency egress limited to the launcher's
     lockfile-derived allowlist, and the environment pinned to the one the owner
     approved source egress for. The local runner refuses this job. */
  const remote=job.codeJob?.lane==='remote-verified'&&!!job.codeJob.remote;
  const build=job.codeJob?.mode==='fix'||(contained&&!!job.settings.buildPlan);
  const requirements:TaskExecutionRequirements=remote?{...executionRequirements(task),shell:true,node:true,filesystemRead:true,filesystemWrite:role.canWrite,packageInstall:true,artifactExport:true,network:'allowlist'}:{...executionRequirements(task),
    ...(build?{shell:true,node:true,filesystemRead:true,filesystemWrite:true,packageInstall:true,artifactExport:true}:{}),
    ...(contained?{filesystemRead:true,filesystemWrite:role.canWrite,network:'none' as const}:{})};
  const config=job.settings.execution;
  // The owner approves an execution envelope. Each task gets only the egress
  // needed inside it. Contained source never inherits dependency retrieval.
  const dependencyRetrieval = remote || (!contained && !!requirements.node && !!requirements.packageInstall);
  const offline = !remote && (contained || requirements.network === 'none');
  const network = offline ? 'none' as const : dependencyRetrieval ? 'allowlist' as const : config?.allowance?.network ?? 'none';
  const allowedDomains = offline ? [] : remote ? [...(job.codeJob!.remote!.allowedDomains ?? [])] : dependencyRetrieval ? ['registry.npmjs.org'] : [...(config?.allowance?.allowedDomains ?? [])];
  if (dependencyRetrieval && !offline) requirements.network = 'allowlist';
  /* v6.8.2.1 — Full Send widens only the Unknown-cost dimension; network/egress/allowance below are unchanged. */
  const resolvedConfig=config?{...config,allowUnknownCost:spendingAuthority(job).executionUnknownApproved,environmentId:remote?job.codeJob!.remote!.environmentId:role.executionEnvironmentId??'auto',
    allowance:{...config.allowance,network,allowedDomains}}:undefined;
  return {requirements,config:resolvedConfig, authority:{taskId:task?.id,containedSource:contained,lane:remote?'remote-verified' as const:'local' as const,
    dependencyRetrieval:dependencyRetrieval&&!offline,network,allowedDomains,
    artifactRuntimeNetwork:'none' as const,unknownSpendApproved:spendingAuthority(job).generalUnknownApproved,
    unknownExecutionApproved:spendingAuthority(job).executionUnknownApproved}};
}
export function resolveExecutionEnvironment(provider:ProviderKey,model:string,surface:string,requirements:TaskExecutionRequirements={},explicitOwnerChoice='auto',network:'none'|'allowlist'='none'):ExecutionResolution {
  const eligible=executionEnvironments(provider,model,surface);
  const missingFor=(s:ExecutionEnvironmentSpec)=>Object.entries(requirements).flatMap(([key,value])=>{
    if(!value)return [];
    if(key==='network'&&value==='none')return s.capabilities.outboundNetwork==='none'||s.capabilities.outboundNetwork==='allowlist'&&network==='none'?[]:['network: enforceable offline isolation required'];
    if(key==='network')return value==='allowlist'?(network==='allowlist'&&s.capabilities.outboundNetwork==='allowlist'?[]:['network: approved allowlist required']):(s.capabilities.outboundNetwork==='provider-managed'||network==='allowlist'&&s.capabilities.outboundNetwork==='allowlist'?[]:['network: owner-authorized network required']);
    return s.capabilities[key as keyof ExecutionEnvironmentSpec['capabilities']]===true?[]:[key];
  });
  if(explicitOwnerChoice!=='auto') {const env=eligible.find(s=>s.id===explicitOwnerChoice);const missing=env?missingFor(env):['explicit environment is ineligible'];return{environment:missing.length?undefined:env,missing,requirements};}
  // Registry order is never authority: prefer the smallest sufficient capability set.
  const capable=eligible.filter(s=>!missingFor(s).length).sort((a,b)=>Object.values(a.capabilities).filter(v=>v&&v!=='none').length-Object.values(b.capabilities).filter(v=>v&&v!=='none').length||a.id.localeCompare(b.id));
  return{environment:capable[0],missing:capable.length?[]:eligible.length?[...new Set(eligible.flatMap(missingFor))]:['no eligible environment'],requirements};
}
