import {idbAtomicUpdate} from './idb';
export interface JobLease {jobId:string;owner:string;epoch:number;expiresAt:number;stopped?:boolean;purpose?:'owner-finalization'}
export const jobLeaseKey=(jobId:string)=>`hub-owner:${jobId}`;
const key=jobLeaseKey;
export const jobStopKey=(jobId:string)=>`hub-stop:${jobId}`;
let stopWrites:Promise<void>=Promise.resolve();
export function setJobStoppedIntent(jobId:string,stopped:boolean):Promise<void>{
 const write=stopWrites.catch(()=>{}).then(()=>idbAtomicUpdate([jobStopKey(jobId)],()=>({[jobStopKey(jobId)]:stopped?JSON.stringify({stopped:true,at:Date.now()}):null})));
 stopWrites=write;return write;
}
export async function flushJobStopWrites():Promise<void>{await stopWrites;}
/** Used inside the SAME transaction as admission/dispatch, rather than a
 * check followed by a separate write that a new scheduler could race. */
export function validateJobLease(raw:unknown,lease:JobLease,now=Date.now()):void {
 const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
 if(lease.purpose === 'owner-finalization' || current?.purpose === 'owner-finalization')throw new Error('Owner finalization cannot authorize dispatch.');
 if(!current||current.owner!==lease.owner||current.epoch!==lease.epoch||current.purpose!==lease.purpose||current.stopped||current.expiresAt<=now)throw new Error('Stale Hub execution owner.');
}
const leases=new Map<string,JobLease>();
const ttlMs=30000;
export async function acquireJobLease(jobId:string,now=Date.now()):Promise<JobLease|undefined>{return acquireLease(jobId,now);}
export async function acquireOwnerFinalizationLease(jobId:string):Promise<JobLease|undefined>{return acquireLease(jobId,Date.now(),'owner-finalization');}
async function acquireLease(jobId:string,now:number,purpose?:'owner-finalization'):Promise<JobLease|undefined>{
 await flushJobStopWrites();
 let acquired:JobLease|undefined;
 await idbAtomicUpdate([key(jobId),jobStopKey(jobId)],values=>{
  if(values[jobStopKey(jobId)] && purpose !== 'owner-finalization')return {};
  const raw=values[key(jobId)];const prior=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
  if(prior&&!prior.stopped&&prior.expiresAt>now)return {};
  acquired={jobId,owner:crypto.randomUUID(),epoch:(prior?.epoch??0)+1,expiresAt:now+ttlMs,purpose};
  return {[key(jobId)]:JSON.stringify(acquired)};
 });
 if(acquired)leases.set(jobId,acquired);return acquired;
}
export async function renewJobLease(lease:JobLease,now=Date.now()):Promise<void>{
 await idbAtomicUpdate([key(lease.jobId),jobStopKey(lease.jobId)],values=>{
  if(values[jobStopKey(lease.jobId)] && lease.purpose !== 'owner-finalization')throw new Error('Stopped by the owner.');
  const raw=values[key(lease.jobId)];const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
  if(!current||current.owner!==lease.owner||current.epoch!==lease.epoch||current.purpose!==lease.purpose||current.stopped||current.expiresAt<=now)throw new Error('Stale Hub execution owner.');
  return {[key(lease.jobId)]:JSON.stringify({...current,expiresAt:now+ttlMs})};
 });
}
export async function releaseJobLease(lease:JobLease):Promise<void>{
 await idbAtomicUpdate([key(lease.jobId)],values=>{
  const raw=values[key(lease.jobId)];const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
  if(!current||current.owner!==lease.owner||current.epoch!==lease.epoch)return {};
  return {[key(lease.jobId)]:JSON.stringify({...current,stopped:true,expiresAt:0})};
 });
 if(leases.get(lease.jobId)?.owner===lease.owner)leases.delete(lease.jobId);
}
export async function assertJobLease(lease:JobLease):Promise<void>{await renewJobLease(lease);}
export function currentJobLease(jobId:string):JobLease|undefined{return leases.get(jobId);}
