import {githubRemoteAction} from './githubClient';
// ── healClient.ts (v6.6.3) — browser side of the contained self-heal bridge ──
// Thin: every boundary (containment, offline runner, profile, ZIP safety) is
// enforced in scripts/heal/* on the Node side. This only calls it.

const BASE = '/launcher/heal';

/**
 * v6.6.3.1 §15 — the reusable Verification Profile contract (Hub today; Test
 * Bench / Build Crew later). Only `offline` exists; Controlled Dependency
 * Access is a future, separately approved policy.
 */
export type NetworkPolicy = 'offline';
export interface VerificationProfile { required: string[]; advisory: string[]; networkPolicy: NetworkPolicy; approvedAt: number }

export interface HealScript { name: string; command: string; kind: string; status: 'available' | 'unavailable'; reason?: string }
export interface HealStatus {
  ok: boolean; staged?: boolean; error?: string; platform?: string;
  source?: { kind: 'root' | 'zip'; rootId?: string; label?: string; name?: string; sha256?: string; stagedAt: number; baseFingerprint: string; files: number; packageVersion?: string };
  profile?: VerificationProfile | null;
  dependencies?: { status: 'ready' | 'needs-offline-prep' | 'blocked' | 'no-package'; detail: string; missing?: string[]; requirements?: Array<{ name: string; version: string }> };
  scripts?: { scripts: HealScript[]; proposal: { required: string[]; advisory: string[] } };
  diff?: DiffTotals;
  candidates?: string[];
}
export interface DiffTotals { files: number; added: number; edited: number; deleted: number; adds: number; dels: number }
export interface DiffChange { path: string; kind: 'added' | 'edited' | 'deleted'; beforeHash: string | null; afterHash: string | null; binary: boolean; adds: number; dels: number; diff: string }
export interface RunResult { ok: boolean; script?: string; command?: string; exitCode?: number | null; timedOut?: boolean; cancelled?: boolean; blocked?: boolean; refused?: boolean; ms?: number; output?: string; required?: boolean; pass?: 'targeted' | 'full' | 'advisory' }
export interface VerifyResult { passed: boolean; blocked: boolean; results: RunResult[]; fullProfilePassed?: boolean; reason?: string }

type Transport = (path: string, init?: RequestInit) => Promise<{ ok: boolean; body: Record<string, unknown> }>;
const httpTransport: Transport = async (path, init) => {
  try {
    const res = await fetch(`${BASE}/${path}`, init);
    const body = await res.json().catch(() => ({})) as Record<string, unknown>;
    return { ok: res.ok, body: res.ok ? body : { ...body, ok: false, error: String(body.error ?? `HTTP ${res.status}`) } };
  } catch (e) {
    return { ok: false, body: { ok: false, error: `The local launcher is not reachable. Contained code jobs need it (npm run dev). ${e instanceof Error ? e.message : ''}`.trim() } };
  }
};
let transport: Transport = httpTransport;
/** Test seam (tests drive the real Node session through this). */
export function setHealTransport(t: Transport | null): void { transport = t ?? httpTransport; }

const post = (path: string, body: Record<string, unknown>, signal?: AbortSignal) =>
  transport(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
const q = (jobId: string) => `jobId=${encodeURIComponent(jobId)}`;

export async function healStatus(jobId: string): Promise<HealStatus> {
  return (await transport(`status?${q(jobId)}`)).body as unknown as HealStatus;
}
export interface DependencyReadiness {ok:boolean;state:'Ready offline'|'Needs bounded dependency acquisition'|'Blocked';detail:string;requirements?:Array<{name:string;version:string}>;at:number;network:false}
export async function healDependencyReadiness(jobId:string):Promise<DependencyReadiness>{
 const response=await transport(`dependency-readiness?${q(jobId)}`);
 if(!response.ok)return {ok:false,state:'Blocked',detail:String(response.body.error??'Dependency readiness could not be checked.'),at:Date.now(),network:false};
 return response.body as unknown as DependencyReadiness;
}

/** v6.8.8.4 Gate C (C2): `repository` — a repository job: the copy is the folder's HEAD commit (never its working files),
 *  source.json records the commit and branch, and the job is latched so nothing model-written runs on this Mac. */
export async function healStageRoot(jobId: string, rootId: string, replace = false, repository = false, /** v6.8.8.12 s2A: the branch Ty chose; without one, the folder as it stands (or its own commit for a repository job) */ branch?: string | null): Promise<Record<string, unknown>> {
  return (await post('stage', { jobId, replace, ...(repository ? { repository: true } : {}), ...(branch ? { branch } : {}), source: { kind: 'root', rootId } })).body;
}
export async function healStageZip(jobId: string, file: { name: string; base64: string }, replace = false): Promise<Record<string, unknown>> {
  return (await post('stage', { jobId, replace, source: { kind: 'zip', name: file.name, base64: file.base64 } })).body;
}
export async function healApproveProfile(jobId: string, required: string[], advisory: string[]): Promise<{ ok: boolean; problems?: string[]; profile?: VerificationProfile }> {
  return (await post('profile', { jobId, required, advisory, networkPolicy: 'offline' })).body as never;
}
export async function healPrepare(jobId: string, signal?: AbortSignal): Promise<RunResult & { status?: HealStatus['dependencies']; skipped?: boolean }> {
  return (await post('prepare', { jobId }, signal)).body as never;
}
export async function healTool(jobId: string, name: string, args: Record<string, unknown>, opts: { canWrite: boolean; taskId?: string; signal?: AbortSignal }): Promise<Record<string, unknown>> {
  return (await post('tool', { jobId, name, args, canWrite: opts.canWrite, taskId: opts.taskId }, opts.signal)).body;
}
/** v6.6.5 §16 — destroy a contained workspace. Used when its owner is deleted. */
export async function healDiscard(jobId: string): Promise<{ ok: boolean; existed?: boolean; removed?: boolean; error?: string }> {
  return (await transport('discard', { method: 'POST', body: JSON.stringify({ jobId }) })).body as unknown as { ok: boolean; existed?: boolean; removed?: boolean; error?: string };
}
export async function healVerify(jobId: string, first: string[], signal?: AbortSignal): Promise<VerifyResult> {
  return (await post('verify', { jobId, first }, signal)).body as unknown as VerifyResult;
}
/** v6.8.7.5 Gate 7 corrective 2 — the planning map of the staged copy: purpose lines, exports and tests for the files the brief names. Read only. */
export async function healPlanMap(jobId: string, candidates: string[], text = ''): Promise<import('./hubPlanBudget').PlanMap> {
  return (await post('plan-map', { jobId, candidates, text })).body as unknown as import('./hubPlanBudget').PlanMap;
}
export async function healDiff(jobId: string): Promise<{ ok: boolean; changes?: DiffChange[]; totals?: DiffTotals; error?: string }> {
  return (await transport(`diff?${q(jobId)}`)).body as never;
}
export async function healExport(jobId: string, version?: string, repoName?: string): Promise<{ ok: boolean; name?: string; entries?: number; includesDist?: boolean; error?: string }> {
  return (await post('export', { jobId, version, repoName })).body as never;
}
/** v6.6.6.1 §1.3 — stage a contained copy from the exact failed candidate. */
export async function healStageFromPath(jobId: string, path: string, label: string): Promise<Record<string, unknown>> {
  return (await post('stage-path', { jobId, path, label })).body;
}
/** v6.6.6.1 §11 — write the candidate package beside the export. */
export async function healPackage(jobId: string, body: Record<string, unknown>): Promise<{ ok: boolean; record?: import('./candidatePackage').CandidatePackageRecord; error?: string }> {
  return (await post('package', { jobId, ...body })).body as never;
}
export function healDownloadUrl(jobId: string, name: string): string {
  return `${BASE}/download?${q(jobId)}&name=${encodeURIComponent(name)}`;
}

/* ── v6.8.4.3 D1/D2 — remote-verified lane (launcher never executes this job's code) ── */
export interface RemoteDependencyPlan { ok: boolean; installCommand?: string; allowedDomains?: string[]; skippedInstallScripts?: Array<{ name: string; version: string | null; optional: boolean; dev: boolean }>; skippedOwnLifecycleScripts?: string[]; note?: string; detail?: string }
export interface RemoteTransfer { ok: boolean; gate: string; name: string; base64: string; sha256: string; bytes: number; output: string; readme: string; dependencyPlan: RemoteDependencyPlan; measurement: { entries: number; expandedBytes: number; compressedBytes: number; excludedByContract: number; disclosedKeyShapes: string[] }; error?: string; code?: string }
export interface RemoteReceipt { ok: boolean; receiptId?: string; gate?: string; passed?: boolean; reasons?: string[]; evidenceClass?: 'remote-model-environment'; checkpointSha256?: string; publisherCandidateFingerprint?: string; results?: Array<{ script: string; ok: boolean; exitCode: number | null; ms: number; output: string }>; changed?: string[]; deleted?: string[]; wip?:boolean;applied?:boolean;publication?: {state?:string;sha?:string;code?:string|null;message?:string} | null; error?: string; code?: string; recovered?: boolean }
export interface RemoteLaneStatus { ok: boolean; enrolled: boolean; corrupt?: boolean; currentCandidateFingerprint?:string; checkpoints?: Array<{ gate: string; receiptId: string; checkpointSha256: string; candidateFingerprint: string | null; passed: boolean; applied?: boolean; at: number; wip?:boolean;state?:string;publication?:{state?:string;sha?:string;code?:string|null}; checks?: { scripts: string[]; passed: number; failed: number }; changed?: number }>; pending?: { gate: string; phase: string; at: number } | null; transfers?: Record<string, { transferId: string; sha256: string; bytes: number; scripts: string[]; output: string; createdAt: number }>; dependencyPlan?: RemoteDependencyPlan; error?: string }
export async function healRemoteEnroll(jobId: string, environmentId: string, issue?: number | null): Promise<{ ok: boolean; dependencyPlan?: RemoteDependencyPlan; error?: string; code?: string }> {
  return githubRemoteAction({action:'enroll',jobId,environmentId,issue:issue??null});
}
export async function healRemoteTransfer(jobId: string, gate: string, scripts: string[], signal?: AbortSignal): Promise<RemoteTransfer> {
  return githubRemoteAction({action:'transfer',jobId,gate,scripts},signal);
}
export async function healRemoteCheckpoint(jobId: string, gate: string, base64: string, provenance: Record<string, string | undefined>, signal?: AbortSignal): Promise<RemoteReceipt> {
  return githubRemoteAction({action:'checkpoint',jobId,gate,base64,provenance},signal);
}
export async function healRemoteRecover(jobId: string): Promise<RemoteReceipt> {
  return githubRemoteAction({action:'recover',jobId});
}
export async function healRemoteStatus(jobId: string): Promise<RemoteLaneStatus> {
  return githubRemoteAction({action:'status',jobId});
}

export const healRemotePublish=(jobId:string,gate:string)=>githubRemoteAction<RemoteReceipt>({action:'publish',jobId,gate});
