import { newExecutionProvenance, captureShellCalls, sealExecutionManifest, saveExecutionProvenance, type ExecutionProvenance } from './executionProvenance';
import {OutputAllowanceError} from './hubOutputRequirement';
import {provisioningJournal,retireProvisioning} from './executionProvisioning';
import {deleteCopiesAfterUse,deleteRetiredRuntime,providerCopiesOf,type ProviderCopyRecord,type ProviderStopRecord} from './providerCopy';
/** The provider transport for deleting a retired runtime (same base path and auth as its read-only validation). */
const retiredSend=(r:{provider:string;key:string})=>async(path:string)=>{const prefix=r.provider==='openai'?'/openai/v1':r.provider==='anthropic'?'/anthropic/v1':'/gemini/v1beta';const auth:Record<string,string>=r.provider==='openai'?{Authorization:`Bearer ${r.key}`}:r.provider==='gemini'?{'x-goog-api-key':r.key}:{'x-api-key':r.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true','anthropic-beta':'managed-agents-2026-04-01,files-api-2025-04-14'};return (await fetch(prefix+path,{method:'DELETE',headers:auth,signal:AbortSignal.timeout(15000)})).status;};
import { executionResponseError, executionTerminalError, ProviderExecutionError } from './providerExecutionError';
import { executionReadiness } from './executionReadiness';
import { executionReceipt } from './executionReceipt';
import { combineBillingReceipts } from './billingReceipt';
import { executionReservation, executionInputUpperBound, executionContextExposure, type ExecutionReservation } from './executionReservation';
import { executionSpec,resolveExecutionEnvironment,type TaskExecutionRequirements } from './executionEnvironment';
import { executionAllowance, type ExecutionAllowance } from './executionAllowance';
import { binaryFile, fileBytes, safeExecutionPath, validateExecutionFiles, executionUploadName, type ExecutionUploadMapping, type ExecutionFile } from './executionFiles';
import { verifyExecutionOutputs } from './executionVerification';
import { exportRootFor, openAiShellWorkspaceInstructions, exportRelativePath, isDeclaredOutput, walkProviderFilePages, EXPORT_MAX_FILES, type ExecutionOutputContract } from './executionExport';
import { sha256Hex } from './sourceCapture';
import { idbGetStrict, idbPutStrict, idbDelete } from './idb';
import { inferenceFetch, settleInferenceResponse, annotateInferenceResponse, flushBudgetWrites, budgetSnapshot, BudgetExceededError, UnknownPricingBudgetError, type BudgetInput } from './inferenceBroker';
import { containerCost, serviceCost, type BillingBreakdown } from './servicePricing';
import type { ProviderKey } from '../types';
import type { UsageReceipt } from './requestTrace';
import { ANTIGRAVITY_AGENT } from './antigravityAccountCheck';   // v6.8.8.5 session 4 (Gate D): one name for the agent, shared with the live check

export interface ExecutionConfig {
  environmentId: string;
  allowance?: Partial<ExecutionAllowance>;
  allowUnknownCost?: boolean;
}
export interface ExecutionRequest {
  config: ExecutionConfig; provider: ProviderKey; model: string; key: string;
  surface: 'hub' | 'projects' | 'roundtable'; scopeId: string; actionId: string;
  prompt: string; system: string; files: ExecutionFile[]; requiredOutputs?: string[];
  /** v6.8.1 corrective §5.E — the declared deliverable (exact files and/or directory artifact), known before execution. */
  outputContract?: ExecutionOutputContract;
  budget?: BudgetInput; signal: AbortSignal;
  generalUnknownApproved?: boolean;
  minimumOutputTokens?:number;
  requirements?: TaskExecutionRequirements;
  importFiles: (files: ExecutionFile[]) => Promise<void>;
  onReceipt?: (usage: UsageReceipt) => void;
  onStatus?: (status: string) => void;
  onProvenance?: (provenance: ExecutionProvenance) => void;
  onReservation?: (reservation: ExecutionReservation) => void;
  onWarning?: (warning: string, retry: () => Promise<void>) => void;
  onProviderCopy?: (rec: ProviderCopyRecord) => void;
  /** v6.8.7.5 Gate 7 item 4 — set by a caller whose Stop must end the run at the provider (the Hub's remote lane). With it,
   *  an aborted Hosted Shell dispatch deletes its container, and every aborted hosted run reports what is left there. */
  onStopped?: (rec: ProviderStopRecord) => void;
}
const completedImportRetries=new Map<string,()=>Promise<void>>();
export function rememberCompletedImportRetry(id:string,retry:()=>Promise<void>) {completedImportRetries.set(id,retry);}
export async function retryCompletedImport(id:string) {const retry=completedImportRetries.get(id);if(!retry)throw new Error('Completed output retrieval is unavailable in this session; inspect the saved provider output.');await retry();completedImportRetries.delete(id);}
type Json = Record<string, unknown>;
const obj = (v: unknown): Json => v && typeof v === 'object' ? v as Json : {};
const arr = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const str = (v: unknown): string => typeof v === 'string' ? v : '';
const numeric = (v: unknown): number | undefined => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
interface EnvironmentState {
  id: string; interactionId?: string; /** every stored interaction of this environment, oldest first (Gate 7 item 0: deleted with the runtime) */ interactionChain?: string[]; model: string; environmentId: string;
  createdAt: number; policyHash: string; inputHash: string;
  listCost?: number; inputTokens?: number; outputTokens?: number; activeSeconds?: number;
  cancellationUnconfirmed?: boolean; environmentRef?:string; agentRef?:string; uploads?:ExecutionUploadMapping[];
  cachedTokens?:number; cacheWriteTokens?:number; cacheWrite1hTokens?:number;
  /** v6.8.1 corrective §5.D — set durably BEFORE a stateful model dispatch and cleared only when that
   *  dispatch completed cleanly. Present on load ⇒ the runtime may hold side effects of an ambiguous
   *  attempt and is never reused. */
  dispatchInFlight?: { at: number; actionId: string; exportRoot: string };
  retiredReason?: string;
}
const activeScopes = new Set<string>();
function executionStage(path:string):string {
  if(path==='/agents')return 'agent-create';if(path==='/environments')return 'environment-create';if(path==='/sessions')return 'session-create';
  if(path==='/responses'||path==='/messages'||path==='/interactions'||path.endsWith('/events'))return 'model-dispatch';
  if(path.endsWith('/content')||path.includes('alt=media'))return 'download';
  if(path.includes('/files'))return path.includes('?')?'file-list':'file-upload';
  return 'execution-poll';
}
const pendingStatus = (result: Json) => ['running', 'in_progress', 'queued', 'pending'].includes(str(result.status));
function wait(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(signal.reason ?? new DOMException('Execution cancelled', 'AbortError')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export interface ExecutionResult { text: string; files: ExecutionFile[]; billing: BillingBreakdown; environmentId: string; provenance?: ExecutionProvenance; status: 'completed'|'complete_with_warning'; warning?: string; providerCopy?: ProviderCopyRecord; retryImport?: () => Promise<void> }
/** Retry only the completed output handoff. Never dispatches a model request. */
export async function retryExecutionImport(key: string, importFiles: ExecutionRequest['importFiles']): Promise<void> {
  const saved = await idbGetStrict(key);
  if (typeof saved !== 'string' || !saved) throw new Error('Completed output checkpoint unavailable; retrieve the existing provider files before importing.');
  const record = JSON.parse(saved) as {files: ExecutionFile[]; required: string[]; imported?:boolean; provenance?: ExecutionProvenance};
  if(record.provenance?.manifest){const actual=newExecutionProvenance('', '', '');await sealExecutionManifest(actual,record.files);if(actual.manifestSha256!==record.provenance.manifestSha256)throw new Error('Completed output checkpoint hashes changed; refusing import.');}
  if(record.imported)return;
  await verifyExecutionOutputs(record.files, record.required);
  await importFiles(record.files);
  await idbPutStrict(key, JSON.stringify({...record, imported: true}));
}
/** Provider completion and paid settlement survive a failed local delivery. */
export async function runProviderExecution(r: ExecutionRequest): Promise<ExecutionResult> {
  const resolved=resolveExecutionEnvironment(r.provider,r.model,r.surface,r.requirements,r.config.environmentId,r.config.allowance?.network);
  if(!resolved.environment)throw new Error(`Execution capability mismatch: ${resolved.missing.join(', ')}`);
  const spec = executionSpec(resolved.environment.id, r.provider, r.model, r.surface);
  const readiness=executionReadiness(r.provider,r.model,{...r.config,environmentId:spec.id},r.requirements,!!r.key);
  if(!readiness.localContractValid)throw new ProviderExecutionError({provider:r.provider,environmentId:spec.id,stage:'local-preflight',message:readiness.detail,failureClass:readiness.state==='credential-required'?'credential-required':'invalid-config',retryable:false});
  const allowance = executionAllowance(r.config.allowance);
  r = {...r, signal: AbortSignal.any([r.signal, AbortSignal.timeout(allowance.runtimeMinutes * 60000)])};
  validateExecutionFiles(r.files);
  if (!spec.inputLimits.binaryFiles && r.files.some(f => f.encoding === 'base64')) throw new Error(`${spec.label} currently accepts source/text inputs, not binary documents. Select Hosted Shell or Claude execution.`);
  if (r.files.length > 500 || r.files.reduce((n, f) => n + fileBytes(f).length, 0) > 64 * 1024 * 1024) throw new Error('Authorized execution inputs exceed file/count limits');
  for (const f of r.files) if (fileBytes(f).length > spec.inputLimits.maxFileBytes) throw new Error(`Execution input too large: ${f.name}`);
  if (allowance.network === 'allowlist' && (!allowance.allowedDomains.length || allowance.allowedDomains.some(d => !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d)))) throw new Error('Execution network allowlist requires explicit domain names');
  const refs = !r.budget ? [] : Array.isArray(r.budget) ? r.budget : [r.budget];
  const remaining = Math.min(Infinity, ...refs.filter(b => b.ceilingUsd > 0).map(b => budgetSnapshot(b).remainingUsd));
  /* v6.8.1 corrective §5.A — OpenAI Hosted Shell separates disposable build scratch from a per-dispatch
     export root; only the export root is ever retrieved. Other environments keep their existing contract. */
  const outputContract: ExecutionOutputContract = r.outputContract ?? { kind: (r.requiredOutputs?.length ? 'file' : 'unspecified'), requiredOutputs: r.requiredOutputs ?? [], directories: [] };
  const exportRoot = exportRootFor(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const scope = spec.id === 'openai-shell'
    ? openAiShellWorkspaceInstructions(exportRoot, outputContract)
    : `Only use the mounted workspace copies. Write deliverables to ${r.provider === 'openai' ? '/mnt/data' : r.provider === 'gemini' ? '/workspace' : spec.id === 'anthropic-managed' ? '/mnt/session/outputs' : '$OUTPUT_DIR'}. Do not access accounts, credentials, unrelated files or broaden network access. Deliver: ${(r.requiredOutputs ?? []).join(', ') || 'the requested files'}.`;
  const stateKey = `execution:${r.scopeId}:${spec.id}:${r.model}`;
  if (activeScopes.has(stateKey)) throw new Error('This execution workspace is already running');
  const policyHash = await sha256Hex(JSON.stringify({ network: allowance.network, domains: allowance.allowedDomains, memory: allowance.containerGb }));
  const inputHash = await sha256Hex(JSON.stringify(await Promise.all(r.files.map(async f => [f.name, await sha256Hex(fileBytes(f))]))));
  const deliveryKey = `execution-output:${r.surface}:${r.scopeId}:${r.actionId}`;
  const deliveryBinding = await sha256Hex(JSON.stringify({inputHash,policyHash,outputContract,provider:r.provider,environmentId:spec.id,allowance,requirements:r.requirements,model:r.model,prompt:r.prompt,system:r.system}));
  const priorDelivery = await idbGetStrict(deliveryKey);
  if(typeof priorDelivery==='string'){const prior=JSON.parse(priorDelivery) as ExecutionResult & {deliveryBinding?:string};
    if(prior.deliveryBinding===deliveryBinding){r.signal.throwIfAborted();await retryExecutionImport(deliveryKey,r.importFiles);if(prior.provenance)r.onProvenance?.(prior.provenance);return {...prior,status:'completed'};}
    throw new Error('Completed action identity differs; inspect saved output instead of rerunning under the same action.');
  }
  // Wallet admission is for new provider work, never an already-paid local handoff.
  if (remaining <= 0 || (spec.id === 'anthropic-managed' && remaining < .01)) throw new Error('Execution remaining wallet is exhausted or below the native budget minimum');
  const provenance = newExecutionProvenance(r.actionId,r.scopeId,spec.id);
  const actor=refs[0]?.provenance;
  provenance.attribution={provider:r.provider,model:r.model,jobId:actor?.jobId,taskId:actor?.taskId,logicalRoleId:actor?.logicalRoleId,executionRoleId:actor?.executionRoleId,attemptId:actor?.attemptId};
  const publishProvenance = async (raw?:unknown) => {provenance.runtimeId=state?.id;await saveExecutionProvenance(provenance,raw,[r.key]);r.onProvenance?.(structuredClone(provenance));};
  let state: EnvironmentState | undefined;
  const saved=await idbGetStrict(stateKey);
  if(saved!=null){
    try { const parsed=typeof saved==='string'?obj(JSON.parse(saved)):{};
      if(!str(parsed.id)||parsed.model!==r.model||parsed.environmentId!==spec.id||parsed.policyHash!==policyHash)throw new Error('Runtime authority differs or is invalid');
      state=parsed as unknown as EnvironmentState;
    } catch { throw new ProviderExecutionError({provider:r.provider,environmentId:spec.id,stage:'runtime-validate',failureClass:'waiting-authority',message:'Saved runtime authority is unreadable, invalid or differs from the current policy. Inspect its retained identity before recreating it.',retryable:false}); }
  }
  /* v6.8.1 corrective §5.D — a failed/ambiguous stateful dispatch is NOT evidence that the shell produced no side
     effects. A runtime whose last dispatch never completed cleanly is retired (identity and reason retained; prior
     spend, attempt provenance and job state are untouched) and a fresh runtime is materialized from LocAI's
     canonical inputs. Nothing is deleted from the dirty runtime; it simply is never trusted again. */
  if(state&&spec.id==='openai-shell'&&state.dispatchInFlight){
    const old=state;
    const deleted=await deleteRetiredRuntime(spec.id,old,retiredSend(r),rec=>r.onProviderCopy?.(rec),line=>r.onStatus?.(line));
    await idbPutStrict(`${stateKey}:retired:${Date.now()}`,JSON.stringify({...old,retiredAt:Date.now(),retiredReason:'ambiguous-dispatch',...(deleted?{providerCopy:deleted}:{})}));
    await idbDelete(stateKey);state=undefined;
    r.onStatus?.(`${spec.label}: the previous attempt's runtime may hold side effects of an unfinished dispatch; creating a fresh runtime from LocAI's canonical inputs`);
  }
  // Validate saved runtime identity using read-only metadata, never a paid probe.
  if(state&&spec.id!=='anthropic-code'){
    const old=state;
    const prefix=r.provider==='openai'?'/openai/v1':r.provider==='anthropic'?'/anthropic/v1':'/gemini/v1beta';
    const auth:Record<string,string>=r.provider==='openai'?{Authorization:`Bearer ${r.key}`} : r.provider==='gemini'?{'x-goog-api-key':r.key}:{'x-api-key':r.key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true','anthropic-beta':'managed-agents-2026-04-01'};
    const paths=spec.id==='openai-shell'?[`/containers/${encodeURIComponent(old.id)}`]:spec.id==='gemini-antigravity'?[`/environments/${encodeURIComponent(old.id)}`,...(old.interactionId?[`/interactions/${encodeURIComponent(old.interactionId)}`]:[])]:[`/sessions/${encodeURIComponent(old.id)}`,...(old.environmentRef?[`/environments/${encodeURIComponent(old.environmentRef)}`]:[])];
    let stale=false;
    for(const path of paths){const response=await fetch(prefix+path,{method:'GET',headers:auth,signal:r.signal});if(response.status===404||response.status===410){stale=true;break;}if(!response.ok)throw await executionResponseError(response,{provider:r.provider,environmentId:spec.id,stage:'runtime-validate',secrets:[r.key]});const metadata=obj(await response.json());if(['expired','terminated','deleted','failed','cancelled'].includes(str(metadata.status))){stale=true;break;}if(spec.id==='anthropic-managed'&&!old.environmentRef&&str(metadata.environment_id)){old.environmentRef=str(metadata.environment_id);paths.push(`/environments/${encodeURIComponent(old.environmentRef)}`);}}
    if(stale){const deleted=await deleteRetiredRuntime(spec.id,old,retiredSend(r),rec=>r.onProviderCopy?.(rec),line=>r.onStatus?.(line));await idbPutStrict(`${stateKey}:retired:${Date.now()}`,JSON.stringify({...old,retiredAt:Date.now(),reason:'stale-runtime',...(deleted?{providerCopy:deleted}:{})}));if(spec.id==='anthropic-managed')await retireProvisioning(`${stateKey}:provisioning`,'Confirmed stale runtime');await idbDelete(stateKey);state=undefined;r.onStatus?.(`${spec.label}: stale runtime discarded; rematerializing the LocAI checkpoint`);}
  }
  if(state?.cancellationUnconfirmed)throw new ProviderExecutionError({provider:r.provider,environmentId:spec.id,stage:'runtime-validate',failureClass:'waiting-authority',message:'Previous execution cancellation remains unconfirmed on a live runtime; owner inspection required.',retryable:false});
  let outstandingRuntimeUsd=state&&['openai-shell','anthropic-code'].includes(spec.id)?0:undefined;
  const initialContext={model:r.model,system:r.system,input:`${scope}\n${r.prompt}`,requiredOutputs:r.requiredOutputs,
    tools:spec.id};
  const shape=(body:Json=initialContext)=>({inputTokenUpperBound:executionInputUpperBound(executionContextExposure(spec.id,body,`${r.system}\n${scope}`)),remainingUsd:Math.min(Infinity,...refs.filter(b=>b.ceilingUsd>0).map(b=>budgetSnapshot(b).remainingUsd)),runtimeReserveUsd:outstandingRuntimeUsd,inputBasis:'4× supplied provider context/wire metadata + 256; mounted bodies excluded; later reads Unknown'});
  let reservation=executionReservation(r.provider,r.model,spec.id,allowance,{},shape());
  const validMinimum=reservation.diagnostics?.shapedMaxTokens;
  if(validMinimum!=null&&validMinimum<1){const ref=refs.find(b=>b.ceilingUsd>0);throw new BudgetExceededError(remaining,(reservation.knownReserveUsd+((reservation.diagnostics?.outputRate??0)/1e6)),ref?.ceilingUsd??0,ref?.id??r.scopeId);}
  const checkOutputMinimum=(reserve:ExecutionReservation)=>{const admitted=reserve.diagnostics?.shapedMaxTokens,required=r.minimumOutputTokens;
    if(required!=null&&admitted!=null&&admitted<required){const ref=refs.find(b=>b.ceilingUsd>0&&budgetSnapshot(b).remainingUsd===Math.min(...refs.filter(b=>b.ceilingUsd>0).map(b=>budgetSnapshot(b).remainingUsd)))??refs[0];const left=ref?budgetSnapshot(ref).remainingUsd:Infinity;const requiredUsd=reserve.knownReserveUsd+Math.max(0,required-admitted)*(reserve.diagnostics?.outputRate??0)/1e6;throw new OutputAllowanceError(required,admitted,left,requiredUsd,ref?.ceilingUsd??0,ref?.id??r.scopeId,'Approved execution output requirement');}
  };
  checkOutputMinimum(reservation);
  r.onReservation?.(reservation);
  const strict = refs.find(b => b.ceilingUsd > 0 && !b.allowUnknownPricing);
  if (reservation.reservedUsd==null && (!r.config.allowUnknownCost || (r.surface==='hub' && (r.generalUnknownApproved===false || !!strict)))) {
    throw new UnknownPricingBudgetError(strict?.ceilingUsd??0,strict?.id??r.scopeId,strict?budgetSnapshot(strict).remainingUsd:Infinity,reservation.unknown);
  }
  for(const ref of refs.filter(b=>b.ceilingUsd>0)){const remaining=budgetSnapshot(ref).remainingUsd;if(reservation.knownReserveUsd>remaining)throw new BudgetExceededError(remaining,reservation.knownReserveUsd,ref.ceilingUsd,ref.id);}
  const budget = refs.map(b => ({ ...b, allowUnknownPricing: b.allowUnknownPricing || (r.surface !== 'hub' && !!r.config.allowUnknownCost) }));
  let backgroundActive = false, completed = false, reused=!!state;
  let deferredResponse: Response | undefined;
  let result: Json = {};
  const receipts: UsageReceipt[] = [];
  let runtimeUsd: number | undefined = spec.id === 'gemini-antigravity' ? 0 : undefined;
  const base = r.provider === 'openai' ? '/openai/v1' : r.provider === 'anthropic' ? '/anthropic/v1' : '/gemini/v1beta';
  const headers: Record<string, string> = r.provider === 'openai' ? { Authorization: `Bearer ${r.key}` } : r.provider === 'anthropic' ? { 'x-api-key': r.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true', 'anthropic-beta': spec.id === 'anthropic-managed' ? 'managed-agents-2026-04-01,files-api-2025-04-14' : 'files-api-2025-04-14' } : { 'x-goog-api-key': r.key };
  const raw = async (path: string, init: RequestInit = {}, signal = r.signal, prefix = base) => {
    const response = await fetch(`${prefix}${path}`, { ...init, headers: { ...headers, ...init.headers }, signal });
    if (!response.ok) throw await executionResponseError(response,{provider:r.provider,environmentId:spec.id,stage:executionStage(path),secrets:[r.key]});
    return response;
  };
  const json = async (path: string, body?: Json, signal = r.signal) => obj(await (await raw(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}, signal)).json());
  const receiptFor=(value:Json)=>executionReceipt(r.provider,r.model,spec.id,value,{id:state?.id,reused,containerGb:allowance.containerGb});
  const record = (response: Response | undefined, receipt: UsageReceipt) => {
    receipt={...receipt,billing:{...receipt.billing,executionReservation:reservation,unknownApprovals:{general:r.generalUnknownApproved??refs.every(b=>b.allowUnknownPricing),execution:!!r.config.allowUnknownCost}}};
    settleInferenceResponse(response, receipt); receipts.push(receipt); r.onReceipt?.(receipt);
    if(receipt.billing?.runtimeUsd!=null)outstandingRuntimeUsd=0;
  };
  const bill = async (path: string, body: Json, defer = false) => {
    // Re-shape each paid continuation from its actual payload and live wallets.
    const sentShape=shape(body);
    const live=executionReservation(r.provider,r.model,spec.id,allowance,{},sentShape);
    checkOutputMinimum(live);
    const output=live.diagnostics?.shapedMaxTokens;
    if(output!=null&&output<1){const ref=refs.find(b=>b.ceilingUsd>0);throw new BudgetExceededError(sentShape.remainingUsd,live.knownReserveUsd+(live.diagnostics?.outputRate??0)/1e6,ref?.ceilingUsd??0,ref?.id??r.scopeId);}
    if(spec.id==='openai-shell')body.max_output_tokens=output;
    if(spec.id==='anthropic-code')body.max_tokens=output;
    if(spec.id==='gemini-antigravity')body.agent_config={...obj(body.agent_config),max_total_tokens:output};
    reservation=live;
    // Container session was reserved/settled separately; do not reserve it twice.
    const knownModelTool=live.knownReserveUsd;
    for(const ref of refs.filter(b=>b.ceilingUsd>0)){const left=budgetSnapshot(ref).remainingUsd;if(knownModelTool>left+1e-9)throw new BudgetExceededError(left,knownModelTool,ref.ceilingUsd,ref.id);}
    r.onReservation?.(live);
    const response = await inferenceFetch({ provenance:{environmentId:spec.id,runtimeId:state?.id},actionId: r.actionId, surface: r.surface, provider: r.provider, model: r.model, endpoint: `${base}${path}`, budget, estimatedCostUsd: reservation.reservedUsd, knownReserveUsd:reservation.knownReserveUsd, executionAllowance: allowance, allowUnknownExecution:!!r.config.allowUnknownCost, note: `${spec.label}; known $${reservation.knownReserveUsd.toFixed(4)}; model max ${reservation.diagnostics?.sentMaxTokens??'best effort / Unknown'}; ${reservation.unknown.join('; ')}` }, `${base}${path}`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: r.signal });
    if (!response.ok) {const error=await executionResponseError(response,{provider:r.provider,environmentId:spec.id,stage:executionStage(path),secrets:[r.key]});
      provenance.boundaries.push({sequence:provenance.boundaries.length+1,at:Date.now(),stage:executionStage(path),outcome:'rejected',requestId:error.evidence.requestId,status:response.status,detail:error.evidence.message});
      if(error.evidence.failureClass==='provider-file-limit'){provenance.compatibility='provider-file-limit';r.onStatus?.(error.evidence.recoveryAction!);}
      await publishProvenance();throw error;}
    const value = obj(await response.json());
    // Billing evidence survives a later provenance/checkpoint write failure.
    if(str(value.id))await annotateInferenceResponse(response,{providerRequestId:str(value.id),runtimeId:state?.id,environmentId:spec.id});
    if (defer) deferredResponse = response;
    else record(response, receiptFor(value));
    provenance.runtimeId=state?.id;
    provenance.boundaries.push({sequence:provenance.boundaries.length+1,at:Date.now(),stage:executionStage(path),outcome:'returned',requestId:response.headers.get('x-request-id')??response.headers.get('request-id')??undefined,responseId:str(value.id)||undefined,status:response.status});
    if(spec.id==='openai-shell')await captureShellCalls(provenance,value,[r.key]);
    await publishProvenance(value);
    if(spec.id==='openai-shell'&&provenance.shellCalls.some(c=>c.runtimeId!==state?.id))throw new ProviderExecutionError({provider:r.provider,environmentId:spec.id,stage:'runtime-validate',failureClass:'adapter-defect',message:'Returned shell call runtime differs from the approved runtime. Receipt retained; refusing output attribution and import.',retryable:false});
    return value;
  };
  const uploadMappings:ExecutionUploadMapping[] = [...(state?.uploads ?? [])];
  let setupJournal:Awaited<ReturnType<typeof provisioningJournal>>|undefined;
  const managedSetupRequest=async(path:string,init:RequestInit,stage:string)=>{
    const response=await inferenceFetch({provenance:{environmentId:spec.id,runtimeId:state?.id},actionId:r.actionId,surface:r.surface,provider:r.provider,model:r.model,endpoint:`${base}${path}`,kind:'other',stage,budget,estimatedCostUsd:null,knownReserveUsd:0,note:'Managed runtime setup; provider usage not reported'},`${base}${path}`,{...init,headers:{...headers,...init.headers},signal:r.signal});
    try { if(!response.ok)throw await executionResponseError(response,{provider:r.provider,environmentId:spec.id,stage,secrets:[r.key]});return response; }
    finally { record(response,{confidence:'unknown',source:`Managed ${stage} setup usage not reported`});await flushBudgetWrites(); }
  };
  const upload = async (path: string, file: ExecutionFile) => {
    const form = new FormData();
    const providerFilename=r.provider==='anthropic'?await executionUploadName(file.name):file.name;
    form.append('file', new Blob([fileBytes(file) as Uint8Array<ArrayBuffer>], { type: file.mimeType ?? 'application/octet-stream' }), providerFilename);
    const create=async()=>{const response=setupJournal?await managedSetupRequest(path,{method:'POST',body:form},'file-upload'):await raw(path,{method:'POST',body:form});const uploaded=obj(await response.json());return {resourceId:str(uploaded.id),requestId:response.headers.get('request-id')??response.headers.get('x-request-id')??undefined};};
    const uploaded={id:setupJournal?await setupJournal.run(`upload:${file.name}:${await sha256Hex(fileBytes(file))}`,'file-upload',create):(await create()).resourceId};
    if (!str(uploaded.id)) throw new Error('Provider file upload returned no identity');
    if(r.provider==='anthropic'){const idx=uploadMappings.findIndex(m=>m.canonicalPath===file.name);if(idx>=0)uploadMappings.splice(idx,1);uploadMappings.push({canonicalPath:file.name,providerFilename,providerFileId:str(uploaded.id),mountPath:`/mnt/session/uploads/${file.name}`});if(state)state.uploads=uploadMappings;}
    return str(uploaded.id);
  };
  const makeState = (id: string): EnvironmentState => ({ id, model: r.model, environmentId: spec.id, createdAt: state?.createdAt ?? Date.now(), policyHash, inputHash, uploads: uploadMappings });
  activeScopes.add(stateKey);
  try {
    r.signal.throwIfAborted();
    r.onStatus?.(`${spec.label}: ${state ? 'reusing' : 'creating'} scoped environment for ${r.model}`);
    if (state?.cancellationUnconfirmed) throw new Error('Previous provider execution cancellation is unconfirmed; inspect the provider session before resuming');
    if (spec.id === 'openai-shell') {
      if (!state) {
        const response = await inferenceFetch({ provenance:{environmentId:spec.id},actionId: r.actionId, surface: r.surface, provider: r.provider, model: r.model, endpoint: `${base}/containers`, budget, estimatedCostUsd: containerCost(allowance.containerGb, 20), note: 'One explicit container billing session' }, `${base}/containers`, { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: `LocAI ${r.scopeId}`, memory_limit: `${allowance.containerGb}g`, expires_after: { anchor: 'last_active_at', minutes: 20 }, ...(allowance.network === 'allowlist' ? { network_policy: { type: 'allowlist', allowed_domains: allowance.allowedDomains } } : {}) }), signal: r.signal });
        if (!response.ok) throw await executionResponseError(response,{provider:r.provider,environmentId:spec.id,stage:'container-create',secrets:[r.key]});
        const container = obj(await response.json()); runtimeUsd = containerCost(allowance.containerGb, 20)!;
        if (!str(container.id)) throw new Error('Container creation returned no identity');
        state = makeState(str(container.id));
        await annotateInferenceResponse(response,{runtimeId:state.id,environmentId:spec.id});
        record(response, { usd: runtimeUsd, confidence: 'derived', source: 'New explicit container session; later running extensions are not implied free', billing: { runtimeUsd, services: [{ authorityId: `openai.container.${allowance.containerGb}`, quantity: 1, usd: runtimeUsd, effectiveDate: '2026-10-01', containerGb: allowance.containerGb, environmentId:state.id, kind:spec.kind, reused: false }] } });
      }
      await flushBudgetWrites();
      await idbPutStrict(stateKey,JSON.stringify(state)); // Durable identity before uploads/model dispatch.
      for (const file of r.files) await upload(`/containers/${encodeURIComponent(state.id)}/files`, file);
      state.inputHash=inputHash;
      await idbPutStrict(stateKey,JSON.stringify(state));
      state.dispatchInFlight={at:Date.now(),actionId:r.actionId,exportRoot};
      await idbPutStrict(stateKey,JSON.stringify(state)); // Durable BEFORE dispatch: an ambiguous outcome is detectable next time.
      result = await bill('/responses', { model: r.model, input: `${r.system}\n${scope}\n${r.prompt}`, prompt_cache_key: r.scopeId, max_output_tokens: allowance.maxAgentTokens, max_tool_calls: allowance.maxToolCalls, tools: [{ type: 'shell', environment: { type: 'container_reference', container_id: state.id } }] });
    } else if (spec.id === 'gemini-antigravity') {
      if (state && state.inputHash !== inputHash) for (const file of r.files) {
        await raw(`/environments/${encodeURIComponent(state.id)}/files/${file.name.split('/').map(encodeURIComponent).join('/')}?overwrite=true`, { method: 'PUT', headers: { 'Content-Type': file.mimeType ?? 'text/plain' }, body: fileBytes(file) as Uint8Array<ArrayBuffer> }, r.signal, '/gemini/upload/v1beta');
      }
      if(state){state.inputHash=inputHash;await idbPutStrict(stateKey,JSON.stringify(state));}
      result = await bill('/interactions', { agent: ANTIGRAVITY_AGENT, background: true, store: true, input: `${r.system}\n${scope}\n${r.prompt}`, agent_config: { type: 'antigravity', max_total_tokens: allowance.maxAgentTokens }, ...(state ? { environment: state.id, previous_interaction_id: state.interactionId } : { environment: { type: 'remote', sources: r.files.map(f => ({ type: 'inline', target: `/workspace/${f.name}`, content: f.text })) } }) }, true);
      backgroundActive = true;
      const environmentId = str(result.environment_id) || str(result.environment) || str(obj(result.environment).id);
      if (!environmentId && !state) throw new Error('Antigravity returned no environment identity');
      state = { ...makeState(environmentId || state!.id), interactionId: str(result.id), interactionChain: [...(state?.interactionChain ?? (state?.interactionId ? [state.interactionId] : [])), str(result.id)].filter((v, i, a) => v && a.indexOf(v) === i).slice(-500) };
    } else if (spec.id === 'anthropic-code') {
      const blocks: Json[] = [{ type: 'text', text: `${scope}\n${r.prompt}` }];
      for (const file of r.files) blocks.push({ type: 'container_upload', file_id: await upload('/files', file) });
      const messages: Json[] = [{ role: 'user', content: blocks }];
      for (let round = 0; ; round++) {
        result = await bill('/messages', { model: r.model, system: r.system, max_tokens: allowance.maxAgentTokens, tools: [{ type: 'code_execution_20260521', name: 'code_execution' }], messages, ...(state ? { container: state.id } : {}) });
        if (str(obj(result.container).id)) state = makeState(str(obj(result.container).id));
        if (result.stop_reason !== 'pause_turn') break;
        if (round + 1 >= allowance.maxToolRounds) throw new Error('Execution tool-round allowance reached; output is incomplete');
        messages.push({ role: 'assistant', content: result.content });
      }
    } else if (spec.id === 'anthropic-managed') {
      setupJournal=await provisioningJournal({key:`${stateKey}:provisioning`,binding:await sha256Hex(JSON.stringify({policyHash,system:r.system,model:r.model})),provider:r.provider,environmentId:spec.id,signal:r.signal});
      if (!state) {
        const journal=setupJournal;
        journal.inspect('session:'+inputHash,'session-create'); // Stop before uploads when session creation is uncertain.
        const provision=async(key:string,path:string,body:Json)=>journal.run(key,executionStage(path),async()=>{
          const response=await managedSetupRequest(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)},executionStage(path));
          const value=obj(await response.json());return {resourceId:str(value.id),requestId:response.headers.get('request-id')??response.headers.get('x-request-id')??undefined};
        });
        const agentId=await provision('agent','/agents', { name: `LocAI ${r.scopeId}`, model: r.model, system: `${r.system}\n${scope}`, tools: [{ type: 'agent_toolset_20260401', default_config: { enabled: false }, configs: ['bash', 'read', 'write', 'edit', 'glob', 'grep'].map(name => ({ name, enabled: true, permission_policy: { type: 'always_allow' } })) }] });
        const environmentId=await provision('environment','/environments', { name: `LocAI ${r.scopeId}`, config: { type: 'cloud', networking: { type: 'limited', allowed_hosts: allowance.allowedDomains } } });
        const resources: Json[] = [];
        for (const file of r.files) resources.push({ type: 'file', file_id: await upload('/files', file), mount_path: `/mnt/session/uploads/${file.name}` });
        const sessionId=await provision('session:'+inputHash,'/sessions', { agent:agentId, environment_id:environmentId, resources, ...(Number.isFinite(remaining) ? { budget: { type:'limit', max_list_cost: { currency: 'USD', amount: String(Math.floor(remaining * 100)) } } } : {}) });
        state = {...makeState(sessionId),environmentRef:environmentId,agentRef:agentId};
      } else if (state.inputHash !== inputHash) for (const file of r.files) {
        const resourceKey=`resource:${state.id}:${file.name}:${await sha256Hex(fileBytes(file))}`;
        setupJournal.inspect(resourceKey,'resource-attach');
        const fileId=await upload('/files',file);
        await setupJournal.run(resourceKey,'resource-attach',async()=>{
          const response=await managedSetupRequest(`/sessions/${encodeURIComponent(state!.id)}/resources`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'file',file_id:fileId,mount_path:`/mnt/session/uploads/${file.name}`})},'resource-attach');
          // A successful attachment acknowledges this exact uploaded file even
          // when the provider returns an empty resource metadata body.
          return {resourceId:fileId,requestId:response.headers.get('request-id')??response.headers.get('x-request-id')??undefined};
        });
      }
      state.inputHash=inputHash; // All input resources are acknowledged, not merely attempted.
      await idbPutStrict(stateKey,JSON.stringify(state)); // Session is durable before an event can execute.
      const sent = await bill(`/sessions/${encodeURIComponent(state.id)}/events`, { events: [{ type: 'user.message', content: [{ type: 'text', text: `${scope}\n${r.prompt}` }] }] }, true);
      const eventId = str(obj(arr(sent.data)[0]).id);
      backgroundActive = true;
      if (!eventId) throw new Error('Managed Agent did not acknowledge the input event');
      result = { status: 'queued', sentEventId: eventId };
    } else throw new Error('Use the existing xAI Code Execution transport; no duplicate environment adapter');
    if (state) await idbPutStrict(stateKey, JSON.stringify(state));
    const sentEventId = str(result.sentEventId);
    for (let poll = 0; pendingStatus(result) && poll < Math.min(2400, allowance.runtimeMinutes * 60); poll++) {
      await wait(1000, r.signal);
      if (spec.id === 'gemini-antigravity') result = await json(`/interactions/${encodeURIComponent(state!.interactionId!)}`);
      else {
        const session = await json(`/sessions/${encodeURIComponent(state!.id)}`);
        const events = await json(`/sessions/${encodeURIComponent(state!.id)}/events?limit=100&order=desc`);
        const entries = arr(events.data).map(obj), sent = entries.find(e => e.id === sentEventId);
        const idle = entries.find(e => e.type === 'session.status_idle');
        const processed = sent?.processed_at ? Date.parse(str(sent.processed_at)) : NaN;
        const idleAt = idle?.processed_at ? Date.parse(str(idle.processed_at)) : NaN;
        const done = Number.isFinite(processed) && Number.isFinite(idleAt) && idleAt >= processed;
        result = { ...session, status: done ? 'completed' : 'running', content: entries.find(e => e.type === 'agent.message')?.content, stopReason: idle?.stop_reason };
        if (session.status === 'terminated') result.status = 'terminated';
      }
    }
    if (deferredResponse) {
      let receipt = receiptFor(result);
      if (spec.id === 'anthropic-managed') {
        const usage = obj(result.usage), cost = obj(usage.list_cost ?? result.list_cost);
        const cents = cost.currency === 'USD' && typeof cost.amount === 'string' && /^\d+$/.test(cost.amount) ? Number(cost.amount) : undefined;
        const it = numeric(usage.input_tokens), ot = numeric(usage.output_tokens), seconds = numeric(usage.active_seconds);
        const usd = cents == null ? undefined : Math.max(0, cents / 100 - (state!.listCost ?? 0));
        const runningSeconds = seconds == null ? undefined : Math.max(0, seconds - (state!.activeSeconds ?? 0));
        runtimeUsd = runningSeconds == null ? undefined : serviceCost('anthropic.managed', runningSeconds / 3600) ?? undefined;
        const prior=state!;
        const delta=(now:number|undefined,before:number|undefined)=>now==null?undefined:Math.max(0,now-(before??0));
        const cached=receipt.cachedInputTokens,write=receipt.cacheWriteTokens,write1h=receipt.cacheWrite1hTokens;
        const deltaUsage={...usage,input_tokens:delta(it,prior.inputTokens),output_tokens:delta(ot,prior.outputTokens),cache_read_input_tokens:delta(cached,prior.cachedTokens),cache_creation_input_tokens:delta(write,prior.cacheWriteTokens),cache_creation:{ephemeral_5m_input_tokens:delta(write,prior.cacheWriteTokens),ephemeral_1h_input_tokens:delta(write1h,prior.cacheWrite1hTokens)},active_seconds:runningSeconds};
        const dimensions=receiptFor({...result,usage:deltaUsage});
        receipt={...dimensions,usd,confidence:usd==null?'unknown':'derived',source:usd==null?'Managed Agent cumulative cost not reported':'Managed Agent provider public-list cumulative USD delta; not invoice cost',billing:{...dimensions.billing,runtimeUsd,derivedUsd:usd,settledUsd:usd,reconciliationStatus:usd==null?'partial':'derived',pricingConfidence:usd==null?'unknown':'derived'}};
        state={...prior,listCost:cents==null?prior.listCost:cents/100,inputTokens:it??prior.inputTokens,outputTokens:ot??prior.outputTokens,activeSeconds:seconds??prior.activeSeconds,cachedTokens:cached??prior.cachedTokens,cacheWriteTokens:write??prior.cacheWriteTokens,cacheWrite1hTokens:write1h??prior.cacheWrite1hTokens};
      }
      record(deferredResponse, receipt); deferredResponse = undefined;
    }
    const terminalError=executionTerminalError(result,{provider:r.provider,environmentId:spec.id,secrets:[r.key]});
    backgroundActive = backgroundActive && ['running','in_progress','queued','pending'].includes(str(result.status));
    completed = !terminalError;
    const text = str(result.output_text) || arr(result.output ?? result.outputs ?? result.content).map(obj).flatMap(x => x.type === 'text' ? [str(x.text)] : arr(x.content).map(obj).map(c => str(c.text))).filter(Boolean).join('\n');
    const files: ExecutionFile[] = [];
    const retryImport = async () => {
      const saved=await idbGetStrict(deliveryKey);
      if (typeof saved !== 'string' || !saved) { await retrieveOutputs(); await checkpointOutputs(); }
      await retryExecutionImport(deliveryKey, r.importFiles);
    };
    const billing = combineBillingReceipts(receipts)?.billing ?? {pricingConfidence:'unknown' as const};
    const retrieveOutputs = async () => {
    files.length=0;
    const retrievalSignal=AbortSignal.timeout(30000);
    const deliveryJson=async(path:string)=>obj(await(await raw(path,{},retrievalSignal)).json());
    const download = async (name: string, path: string, mime?: string) => {
      name = state?.uploads?.find(m=>m.providerFilename===name)?.canonicalPath ?? name;
      safeExecutionPath(name); const response = await raw(path,{},retrievalSignal);
      const bytes = new Uint8Array(await response.arrayBuffer());
      const contentType = mime || response.headers.get('content-type')?.split(';')[0] || 'application/octet-stream';
      const textOutput = /^(text\/|application\/(json|javascript|xml))/.test(contentType) || /\.(?:html?|css|[cm]?[jt]sx?|json|md|txt|csv|svg|xml|py|sh|yaml|yml)$/i.test(name);
      const file = textOutput ? { name, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), mimeType: contentType } : binaryFile(name, bytes, contentType);
      // Multiple provider identities may describe revisions of one path. The
      // final returned revision wins; duplicate metadata creates no duplicate file.
      const prior = files.findIndex(f => f.name === name);
      if (prior < 0) files.push(file); else files[prior] = file;
    };
    if (spec.id === 'openai-shell') {
      /* v6.8.1 corrective §5.B/§5.C — output-scoped, paginated retrieval: only THIS dispatch's export root,
         only declared outputs, walking `has_more` instead of failing a completed run. */
      const base = `/containers/${encodeURIComponent(state!.id)}/files`;
      const found = new Map<string, string>();
      const exact = outputContract.directories.length === 0 && outputContract.requiredOutputs.length > 0;
      const consider = (item: Json) => {
        const rel = exportRelativePath(str(item.path), exportRoot);
        if (rel && isDeclaredOutput(rel, outputContract) && str(item.id)) found.set(rel, str(item.id));
      };
      const listing = await walkProviderFilePages(async after => {
        const page = await deliveryJson(after ? `${base}?after=${encodeURIComponent(after)}` : base);
        for (const item of arr(page.data).map(obj)) consider(item);
        if (found.size > EXPORT_MAX_FILES) throw new Error(`The export root holds more than ${EXPORT_MAX_FILES} declared files; refusing to import a runtime tree as an artifact`);
        return { data: arr(page.data), has_more: page.has_more === true, last_id: str(page.last_id) || undefined };
      }, () => exact && outputContract.requiredOutputs.every(p => found.has(p)));
      provenance.listing={observedEntries:listing.items.length,observedScopedExports:found.size,pages:listing.pages,exhausted:listing.exhausted,basis:'provider-file-listing',quotaExemptionProven:false};
      await publishProvenance();
      for (const [name, id] of found) await download(name, `${base}/${encodeURIComponent(id)}/content`);
    } else if (spec.id === 'gemini-antigravity') {
      const listing = await deliveryJson(`/environments/${encodeURIComponent(state!.id)}/files?recursive=true`);
      if (listing.next_page_token) throw new Error('Antigravity output listing is incomplete');
      for (const item of arr(listing.files).map(obj)) { const path = str(item.path), name = path.replace(/^\/workspace\//, ''); if (item.type === 'FILE' && name && (!r.files.some(f => f.name === name) || r.requiredOutputs?.includes(name))) await download(name, `/environments/${encodeURIComponent(state!.id)}/files/${name.split('/').map(encodeURIComponent).join('/')}?alt=media`, str(item.mime_type)); }
    } else if (spec.id === 'anthropic-managed') {
      let listing: Json = {};
      for (let attempt = 0; attempt < 5; attempt++) {
        listing = await deliveryJson(`/files?scope_id=${encodeURIComponent(state!.id)}`);
        if ((r.requiredOutputs ?? []).every(name => arr(listing.data).some(item => obj(item).filename === name))) break;
        if (attempt < 4) await wait(1000, r.signal);
      }
      if (listing.has_more) throw new Error('Managed Agent output listing is incomplete');
      for (const item of arr(listing.data).map(obj)) await download(str(item.filename), `/files/${encodeURIComponent(str(item.id))}/content`, str(item.mime_type));
    } else {
      const seen = new Set<string>();
      const walk = async (v: unknown): Promise<void> => {
        if (Array.isArray(v)) for (const x of v) await walk(x);
        else if (v && typeof v === 'object') {
          const x = obj(v), id = str(x.file_id);
          if (id) { if (!seen.has(id)) { seen.add(id); const meta = await deliveryJson(`/files/${encodeURIComponent(id)}`); await download(str(meta.filename), `/files/${encodeURIComponent(id)}/content`, str(meta.mime_type)); } }
          else for (const value of Object.values(x)) await walk(value);
        }
      };
      await walk(result.content);
    }
    };
    const checkpointOutputs=async()=>{
      await verifyExecutionOutputs(files,r.requiredOutputs);
      await sealExecutionManifest(provenance,files);await publishProvenance();
      await idbPutStrict(deliveryKey, JSON.stringify({files,required:r.requiredOutputs??[],text,billing,environmentId:state?.id,provenance,deliveryBinding,imported:false}));
    };
    if(terminalError){
      if(terminalError.evidence.failureClass==='provider-file-limit'){provenance.compatibility='provider-file-limit';await publishProvenance();}
      // Preserve safe available work before a bounded continuation/reassignment.
      if(terminalError.evidence.failureClass!=='runtime-terminated'){
        try{await retrieveOutputs();}catch(retrievalError){r.onStatus?.(`Partial output retrieval: ${retrievalError instanceof Error?retrievalError.message:'unavailable'}; existing LocAI checkpoint retained`);}
        if(files.length){validateExecutionFiles(files);await idbPutStrict(`${deliveryKey}:partial`,JSON.stringify({files,text,billing,environmentId:state?.id,completed:false}));try{await r.importFiles(files);}catch(importError){r.onWarning?.(`Available partial output saved; checkpoint import/publication needs attention: ${importError instanceof Error?importError.message:String(importError)}. Original provider failure remains; no task PASS.`,async()=>{await r.importFiles(files);});}}
        else r.onStatus?.('Interrupted provider returned no recoverable output bytes; no WIP checkpoint was published.');
      }
      throw terminalError;
    }
    try {
    r.onStatus?.(`${spec.label}: retrieving/verifying completed output`);
    await retrieveOutputs();
    await checkpointOutputs();
    await retryImport();
    r.onStatus?.(`${spec.label}: deliverables saved to LocAI`);
    const providerCopy = await deleteCopiesAfterUse(spec.id, { responseId: spec.id === 'openai-shell' ? str(result.id) : undefined, runtimeId: state?.id, interactionId: state?.interactionId, environmentRef: state?.environmentRef, fileIds: uploadMappings.map(m => m.providerFileId) },
      async path => (await fetch(`${base}${path}`, { method: 'DELETE', headers, signal: AbortSignal.timeout(15000) })).status,
      { deliveryKey, stateKey, warn: line => r.onStatus?.(line), report: rec => r.onProviderCopy?.(rec) });
    return { text, files, environmentId: state?.id ?? '', billing, provenance, status:'completed', ...(providerCopy ? { providerCopy } : {}) };
    } catch (error) {
      const warning = `Provider completed; local output delivery needs attention: ${error instanceof Error ? error.message : String(error)}. Retry import/retrieval of this completed run; do not rerun the model.`;
      r.onWarning?.(warning, retryImport);
      r.onStatus?.(`${spec.label}: complete with delivery warning`);
      return {text, files, environmentId:state?.id ?? '', billing, provenance, status:'complete_with_warning', warning, retryImport};
    }
  } catch(error) {
    if(state?.dispatchInFlight&&!completed&&!provenance.boundaries.some(b=>b.outcome==='rejected')){provenance.boundaries.push({sequence:provenance.boundaries.length+1,at:Date.now(),stage:'model-dispatch',outcome:'ambiguous',detail:'Provider outcome not confirmed; runtime is retained as dirty.'});await publishProvenance();}
    throw error;
  } finally {
    if (deferredResponse) record(deferredResponse, { confidence: 'unknown', source: 'Background execution interrupted; billing outcome unknown' });
    if (backgroundActive && !completed && state) {
      // Cancellation uses a separate short-lived signal; the run signal may already be aborted.
      try {
        const signal = AbortSignal.timeout(10000);
        if (spec.id === 'gemini-antigravity') {
          const cancelled = await json(`/interactions/${encodeURIComponent(state.interactionId!)}:cancel`, {}, signal);
          state.cancellationUnconfirmed = !['cancelled', 'completed', 'failed'].includes(str(cancelled.status));
        } else {
          await json(`/sessions/${encodeURIComponent(state.id)}/events`, { events: [{ type: 'user.interrupt' }] }, signal);
          const session = await json(`/sessions/${encodeURIComponent(state.id)}`, undefined, signal);
          state.cancellationUnconfirmed = !['idle', 'terminated'].includes(str(session.status));
        }
      } catch { state.cancellationUnconfirmed = true; }
    }
    if (state && r.signal.aborted && ['openai-shell','anthropic-code'].includes(spec.id)) state.cancellationUnconfirmed = true;
    /* v6.8.7.5 Gate 7 item 4 — Stop ends the run at the provider and says what is left there. Only for a caller that asks
       (onStopped), and only when this run was cut short: a completed run is never touched here. */
    if (state && r.signal.aborted && !completed && r.onStopped) {
      try {
        const old = state;
        if (spec.id === 'openai-shell' && old.dispatchInFlight) {
          const copy = await deleteRetiredRuntime(spec.id, old, retiredSend(r), rec => r.onProviderCopy?.(rec), line => r.onStatus?.(line));
          const confirmed = !!copy && copy.notDeleted === 0;
          if (confirmed) { await idbPutStrict(`${stateKey}:retired:${Date.now()}`, JSON.stringify({ ...old, retiredAt: Date.now(), retiredReason: 'owner-stop', providerCopy: copy })); await idbDelete(stateKey); state = undefined; }
          r.onStopped({ environmentId: spec.id, at: Date.now(), action: 'runtime-deleted', confirmed, left: confirmed ? [] : providerCopiesOf(spec.id, { runtimeId: old.id }), ...(copy ? { copy } : {}) });
        } else if (spec.id === 'anthropic-managed' && backgroundActive) {
          r.onStopped({ environmentId: spec.id, at: Date.now(), action: 'interrupt-sent', confirmed: !old.cancellationUnconfirmed, left: providerCopiesOf(spec.id, { runtimeId: old.id, environmentRef: old.environmentRef, fileIds: (old.uploads ?? []).map(u => u.providerFileId) }) });
        } else {
          r.onStopped({ environmentId: spec.id, at: Date.now(), action: 'request-closed', confirmed: false, left: providerCopiesOf(spec.id, { runtimeId: old.id, interactionId: old.interactionId, interactionIds: old.interactionChain, environmentRef: old.environmentRef, fileIds: (old.uploads ?? []).map(u => u.providerFileId) }) });
        }
      } catch { /* reporting a Stop never replaces the Stop */ }
    }
    if (state?.dispatchInFlight && completed) delete state.dispatchInFlight; // only a clean completion clears the ambiguity mark
    try { if (state) await idbPutStrict(stateKey, JSON.stringify(state)); }
    finally { activeScopes.delete(stateKey); }
  }
}
