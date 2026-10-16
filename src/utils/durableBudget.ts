import {idbAtomicUpdate,idbReadManyStrict} from './idb';
import {jobLeaseKey,jobStopKey,validateJobLease,type JobLease} from './hubOwnership';

export interface EconomicProvenance {
 taskClass?:string; jobId?:string; taskId?:string; attemptId?:string; logicalRoleId?:string;
 executionRoleId?:string; environmentId?:string; runtimeId?:string; executionEpoch?:number;
 /** v6.8 — the concrete paid operation (e.g. `planning-repair`, `verifier-repair`, `governor-audition`)
  *  and its parent. Carried on the budget ref so EVERY provider engine records it without per-route wiring. */
 operation?:string; parentOperation?:string; operationReason?:string;
}
export interface DurableBudgetRef { id:string; ceilingUsd:number; committedUsd?:number; allowUnknownPricing?:boolean; provenance?:EconomicProvenance; ownerLease?:JobLease; legacyUnresolved?:boolean; legacyTaskUsd?:Record<string,number>; legacyRoleUsd?:Record<string,number>; /** v6.8.2.2 — spend posture of the operation (see inferenceBroker.BudgetRef.mode). */ mode?:'hard'|'advisory' }
export interface EconomicExposure {
 amountUsd:number|null; basis:string;
 /** v6.8.2.1 Lane A — `bounded`: the request was admitted on a hard bound (real wire output cap × canonical
  *  rate × byte-level input bound) and its usage went unreported; the charge cannot exceed `amountUsd`. */
 classification:'estimate'|'unknown'|'bounded'; components:string[];
 stage:string; at:number; requestId:string; provider:string; model:string;
 provenance?:EconomicProvenance;
}
export interface EconomicRequest extends EconomicProvenance {
 id:string; actionId:string; stage:string; provider:string; model:string;
 state:'reserved'|'dispatched'|'released'|'settled'|'unresolved';
 reservedUsd:number; knownUsd:number; confidence?:string; receiptSource?:string;
 exposure?:EconomicExposure; createdAt:number; updatedAt:number;
 /** v6.8.2.1 Lane A — the owner explicitly authorized Unknown exposure for THIS request (seat price or tools). */
 unknownAuthorized?:boolean;
 /** v6.8.2.1 corrective-2 audit — fingerprint of the TRANSMITTED body. A re-send of the identical request is a retry;
  *  a continuation (tool results appended) is a different request and is not a retry. */
 wireFingerprint?:string;
 providerRequestId?:string;
 usage?:import('./requestTrace').UsageReceipt;
}
export interface DurableBudget {
 schema:1; id:string; version:number; ceilingUsd:number; migratedKnownUsd:number;
 migrationId:string; requests:Record<string,EconomicRequest>;
 legacyUnresolved?:boolean; legacyTaskUsd?:Record<string,number>; legacyRoleUsd?:Record<string,number>;
}
export interface EconomicSnapshot {
 version:number; ceilingUsd:number; settledKnownUsd:number; activeReservationUsd:number;
 unresolvedExposureUsd:number|null; unresolvedEstimatedUsd:number; unresolvedCount:number;
 /** v6.8.2.1 Lane A — exposures that make the remaining known capacity UNGUARANTEEABLE: amount unknown AND
  *  never owner-authorized. Bounded or explicitly authorized exposure no longer poisons unrelated seats. */
 blockingUnresolvedCount:number; boundedExposureUsd:number;
 exposures:EconomicExposure[]; requests:EconomicRequest[];
 ceilingMode:'known-usd'|'absent'; legacyUnresolved:boolean;
 /** Compatibility aliases, projections of the same durable records. */
 committedUsd:number; reservedUsd:number; remainingUsd:number;
}
const cache=new Map<string,DurableBudget>();
/** Listeners receive the ids of the wallets that changed, so an observer can skip wallets it does not own.
 *  v6.8.4.1 R3 — previously every listener ran a full recompute on every wallet change app-wide; Hub's
 *  projection over all jobs × ledger ran 3-4× on each Gemini Live start and once on stop (owner-visible freeze). */
type BudgetListener=(changedIds:readonly string[])=>void;
const listeners=new Set<BudgetListener>();
let pending:Promise<void>=Promise.resolve();
let storageError:unknown;
const key=(id:string)=>`budget:${id}`;
const nonnegative=(value:number|undefined)=>Number.isFinite(value)?Math.max(0,value!):0;
function initial(ref:DurableBudgetRef):DurableBudget {
 const migrationId=`legacy-known:${ref.id}`;
 const at=Date.now(),id=`legacy-unresolved:${ref.id}`;
 const requests:Record<string,EconomicRequest>=ref.legacyUnresolved?{[id]:{
  id,actionId:migrationId,stage:'migration',provider:'unknown/legacy',model:'',state:'unresolved',reservedUsd:0,knownUsd:0,createdAt:at,updatedAt:at,
  exposure:{requestId:id,provider:'unknown/legacy',model:'',amountUsd:null,classification:'unknown',components:['historic unreported billing'],basis:'Historic job has incomplete billing evidence; missing broker commitments cannot be reconstructed',stage:'migration',at},
 }}:{};
 return {schema:1,id:ref.id,version:0,ceilingUsd:nonnegative(ref.ceilingUsd),migratedKnownUsd:nonnegative(ref.committedUsd),migrationId,requests,legacyUnresolved:ref.legacyUnresolved,legacyTaskUsd:ref.legacyTaskUsd,legacyRoleUsd:ref.legacyRoleUsd};
}
function decode(raw:unknown,ref:DurableBudgetRef):DurableBudget {
 if(typeof raw!=='string'||!raw)return initial(ref);
 const value=JSON.parse(raw) as DurableBudget;
 if(value.schema!==1||value.id!==ref.id||!value.requests)throw new Error('Unsupported durable budget record; dispatch is blocked.');
 return {...value,ceilingUsd:nonnegative(ref.ceilingUsd)};
}
function publish(records:DurableBudget[]):void {
 for(const record of records)cache.set(record.id,record);
 const changedIds=records.map(record=>record.id);
 for(const listener of [...listeners])try{listener(changedIds);}catch{/* Observers do not own finance. */}
}
export function subscribeBudgets(listener:BudgetListener):()=>void {listeners.add(listener);return()=>{listeners.delete(listener);};}
/** Strict, multi-wallet transactions are the authority. Cache is only a UI projection. */
async function updateNow(refs:DurableBudgetRef[],change:(states:DurableBudget[])=>void,guard?:JobLease):Promise<void> {
 if(storageError)throw storageError;
 let next:DurableBudget[]=[];let semanticError:unknown;
 try {await idbAtomicUpdate([...new Set([...refs.map(ref=>key(ref.id)),...(guard?[jobLeaseKey(guard.jobId),jobStopKey(guard.jobId)]:[])])],values=>{
  try {if(guard){if(values[jobStopKey(guard.jobId)])throw new Error('Stopped by the owner.');validateJobLease(values[jobLeaseKey(guard.jobId)],guard);}next=refs.map(ref=>decode(values[key(ref.id)],ref));change(next);}
  catch(error){semanticError=error;throw error;}
  return Object.fromEntries(next.map(state=>[key(state.id),JSON.stringify(state)]));
 });}catch(error){if(error!==semanticError)storageError=error;throw error;}
 publish(next);
}
function enqueue(task:()=>Promise<void>):Promise<void>{const next=pending.then(task);pending=next.catch(()=>{});return next;}
function transact(refs:DurableBudgetRef[],change:(states:DurableBudget[])=>void,guard?:JobLease):Promise<void>{return enqueue(()=>updateNow(refs,change,guard));}
export async function flushBudgetWrites():Promise<void>{await pending;if(storageError)throw storageError;}
export async function hydrateBudgets(refs:DurableBudgetRef[]):Promise<void>{
 if(!refs.length)return flushBudgetWrites();
 return enqueue(async()=>{
  if(storageError)throw storageError;
  let values:Record<string,unknown>;
  try{values=await idbReadManyStrict(refs.map(ref=>key(ref.id)));}catch(error){storageError=error;throw error;}
  // Decode every persisted wallet under the same supported schema contract. Never use a cache hit
  // as proof of cross-tab freshness. Admission/settlement still re-read atomically in read/write txs.
  const states=refs.map(ref=>decode(values[key(ref.id)],ref));
  const requiresDurableChange=refs.some((ref,i)=>typeof values[key(ref.id)]!=='string'||JSON.parse(values[key(ref.id)] as string).ceilingUsd!==states[i].ceilingUsd);
  if(requiresDurableChange){
   // A missing legacy wallet or changed ceiling must be re-read and migrated atomically;
   // another tab may have created/updated it since the read-only snapshot above.
   await updateNow(refs,()=>{});
  }else publish(states);
 });
}
export function economicSnapshot(ref:DurableBudgetRef):EconomicSnapshot {
 const state=cache.get(ref.id)??initial(ref);
 const requests=Object.values(state.requests);
 const settledKnownUsd=state.migratedKnownUsd+requests.reduce((n,r)=>n+r.knownUsd,0);
 const activeReservationUsd=requests.reduce((n,r)=>n+(['reserved','dispatched'].includes(r.state)?r.reservedUsd:0),0);
 const exposures=requests.flatMap(r=>r.exposure?[r.exposure]:[]);
 const unresolvedEstimatedUsd=exposures.reduce((n,e)=>n+(e.amountUsd??0),0);
 const unresolvedExposureUsd=exposures.some(e=>e.amountUsd==null)?null:unresolvedEstimatedUsd;
 const boundedExposureUsd=exposures.reduce((n,e)=>n+(e.classification==='bounded'&&e.amountUsd!=null?e.amountUsd:0),0);
 const blockingUnresolvedCount=requests.filter(r=>r.exposure&&r.exposure.amountUsd==null&&!r.unknownAuthorized).length;
 const ceilingUsd=nonnegative(ref.ceilingUsd);
 return {version:state.version,ceilingUsd,ceilingMode:ceilingUsd>0?'known-usd':'absent',legacyUnresolved:!!state.legacyUnresolved,settledKnownUsd,activeReservationUsd,unresolvedExposureUsd,unresolvedEstimatedUsd,unresolvedCount:exposures.length,exposures,requests,committedUsd:settledKnownUsd,reservedUsd:activeReservationUsd,remainingUsd:ceilingUsd>0?Math.max(0,ceilingUsd-settledKnownUsd-activeReservationUsd-boundedExposureUsd):Infinity,blockingUnresolvedCount,boundedExposureUsd};
}
export interface BudgetAdmission {request:EconomicRequest; refs:DurableBudgetRef[]}
export async function admitBudgetRequest(refs:DurableBudgetRef[],request:EconomicRequest,validate:(ref:DurableBudgetRef,snapshot:EconomicSnapshot)=>void):Promise<BudgetAdmission>{
 if(!refs.length)return {request,refs};
 await transact(refs,states=>{
  // All validations precede any writes. IndexedDB serializes across tabs.
  for(let i=0;i<states.length;i++){
   const prior=cache.get(refs[i].id);cache.set(refs[i].id,states[i]);
   try{validate(refs[i],economicSnapshot(refs[i]));}finally{if(prior)cache.set(refs[i].id,prior);else cache.delete(refs[i].id);}
  }
  for(const state of states){if(state.requests[request.id])throw new Error('Duplicate dispatch identity.');state.requests[request.id]=request;state.version++;}
 },refs.find(ref=>ref.ownerLease)?.ownerLease);
 return {request,refs};
}
export async function markBudgetDispatched(admission:BudgetAdmission):Promise<void>{
 if(!admission.refs.length)return;
 await transact(admission.refs,states=>{for(const state of states){const r=state.requests[admission.request.id];if(!r||r.state!=='reserved')throw new Error('Request no longer owns its reservation.');state.requests[r.id]={...r,state:'dispatched',updatedAt:Date.now()};state.version++;}},admission.refs.find(ref=>ref.ownerLease)?.ownerLease);
}
/** Correlation learned after dispatch never changes ownership or economic state. */
export async function annotateBudgetRequest(admission:BudgetAdmission,patch:Pick<EconomicRequest,'providerRequestId'|'runtimeId'|'environmentId'>):Promise<void>{
 Object.assign(admission.request,patch);
 if(!admission.refs.length)return;
 await transact(admission.refs,states=>{for(const state of states){const request=state.requests[admission.request.id];if(!request)throw new Error('Economic correlation identity is missing.');state.requests[request.id]={...request,...patch,updatedAt:Date.now()};state.version++;}});
}
const confidenceRank=(c?:string)=>c==='actual'?3:['derived','local-zero'].includes(c??'')?2:1;
/** Assignment by immutable request identity makes duplicate/late usage idempotent.
 * Higher-confidence late evidence replaces uncertainty; never cap provider actuals. */
export function reconcileBudgetRequest(admission:BudgetAdmission,patch:Pick<EconomicRequest,'state'|'knownUsd'|'confidence'|'receiptSource'|'exposure'|'usage'>):Promise<void>{
 const apply=(states:DurableBudget[])=>{for(const state of states){const prior=state.requests[admission.request.id];if(!prior)throw new Error('Economic request identity is missing.');if(confidenceRank(patch.confidence)<confidenceRank(prior.confidence))continue;const next={...prior,...patch,knownUsd:patch.state==='unresolved'?Math.max(prior.knownUsd,patch.knownUsd):patch.knownUsd,reservedUsd:0,updatedAt:Date.now()};if(JSON.stringify({...prior,updatedAt:0})===JSON.stringify({...next,updatedAt:0}))continue;state.requests[prior.id]=next;state.version++;}};
 // Make the already-observed receipt visible synchronously. The next admission
 // awaits strict persistence and reads stored truth, including other tabs.
 const projected=admission.refs.flatMap(ref=>cache.has(ref.id)?[structuredClone(cache.get(ref.id)!)]:[]);
 if(projected.length){apply(projected);publish(projected);}
 if(!admission.refs.length)return Promise.resolve();
 return transact(admission.refs,apply);
}
/** Renderer refresh discards the projection; durable money is never reset. */
export function forgetBudgetProjection(id?:string):void {if(id)cache.delete(id);else cache.clear();}
/** Explicit reset is used for non-Hub disposable turn budgets only. */
export function resetTurnBudget(id:string):void {
 cache.delete(id);
 if(id.startsWith('hub:'))return;
 const task=pending.then(async()=>{await idbAtomicUpdate([key(id)],()=>({[key(id)]:null}));});
 pending=task.catch(error=>{storageError=error;});
}
/** Recovery distinguishes a proven-unsent reservation from a dispatched call. */
export async function recoverBudgetRequests(refs:DurableBudgetRef[],requestIds:string[]):Promise<void>{
 if(!refs.length||!requestIds.length)return;
 await transact(refs,states=>{for(const state of states)for(const id of requestIds){const r=state.requests[id];if(!r||!['reserved','dispatched'].includes(r.state))continue;state.requests[id]={...r,state:r.state==='reserved'?'released':'unresolved',reservedUsd:0,exposure:r.state==='reserved'?undefined:{amountUsd:null,basis:'Dispatched before interruption; billing outcome not reported',classification:'unknown',components:['provider usage'],stage:r.stage,at:Date.now(),requestId:r.id,provider:r.provider,model:r.model},updatedAt:Date.now()};state.version++;}});
}
/** Only a newly acquired scheduler may recover abandoned holds. A renderer
 * loading the same job while its owner is alive must leave in-flight money alone. */
export async function recoverOwnedBudgetRequests(refs:DurableBudgetRef[],lease:JobLease):Promise<void>{
 if(!refs.length)return;
 await transact(refs,states=>{for(const state of states)for(const r of Object.values(state.requests)){
  if(!['reserved','dispatched'].includes(r.state)||r.executionEpoch===lease.epoch)continue;
  const unsent=r.state==='reserved';
  state.requests[r.id]={...r,state:unsent?'released':'unresolved',reservedUsd:0,
   exposure:unsent?undefined:{amountUsd:null,basis:'Prior scheduler interrupted after dispatch; billing outcome unreported',classification:'unknown',components:['provider usage'],stage:r.stage,at:Date.now(),requestId:r.id,provider:r.provider,model:r.model,provenance:r},updatedAt:Date.now()};
  state.version++;
 }},lease);
}
/** Read-only projections by immutable identities; no task/role additive counters. */
export function scopedEconomicRequests(ref:DurableBudgetRef,scope:EconomicProvenance):EconomicRequest[]{
 return economicSnapshot(ref).requests.filter(r=>Object.entries(scope).every(([field,value])=>value===undefined||r[field as keyof EconomicProvenance]===value));
}
export function scopedEconomicKnown(ref:DurableBudgetRef,scope:EconomicProvenance):number {
 const state=cache.get(ref.id)??initial(ref);
 const legacy=scope.attemptId?0:scope.taskId?state.legacyTaskUsd?.[scope.taskId]??ref.legacyTaskUsd?.[scope.taskId]??0:scope.executionRoleId?state.legacyRoleUsd?.[scope.executionRoleId]??ref.legacyRoleUsd?.[scope.executionRoleId]??0:state.migratedKnownUsd;
 return legacy+scopedEconomicRequests(ref,scope).reduce((total,r)=>total+r.knownUsd,0);
}
