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
/* v6.8.8.5 session 3 (Gate 0.2) — who owns a running job. The lease exists so a second scheduler cannot take a job that
 * has an owner. Before, a renewal that came after the lease's 30 s had run out was refused as stale even when nobody had
 * taken the job, and the run aborted itself: on Ty's Mac (12-03, job_mx7mlc44_6mv6) the page was hidden, the browser
 * slowed the 8 s heartbeat to about once a minute, and the job stopped nine minutes after he walked away. Now:
 *   · the owner is the one whose owner id and epoch the stored lease holds, not stopped. Taking a job writes a new owner
 *     and a higher epoch, so a late renewal by the owner nobody replaced is still the owner (renew, validate);
 *   · a page that runs a job holds a Web Lock for it (navigator.locks) for as long as the run lives, and the browser drops
 *     it when the page goes away. A lease whose time ran out is taken only when that lock is free: a live page, however
 *     hidden, keeps its job; a closed or reloaded one gives it up at once. Without Web Locks (Node, tests) time decides,
 *     as before.
 *   · the lock keeps OTHER pages out, and is the page's, not one lease's. Cause (sandbox CI run 47150934677, Node 24, which
 *     has Web Locks): a lock per lease made a page refuse itself: its own next scheduler, or the owner's decision taken
 *     while a finished run's release was still settling, asked for a lock the same page held and got nothing ("timed
 *     out waiting for review settles"). Within one page the scheduler's own controllers keep one run per job and the
 *     lease decides as before; the page lets the lock go when its last lease of the job is released. */
const sameOwner=(current:JobLease|undefined,lease:JobLease):current is JobLease=>!!current&&current.owner===lease.owner&&current.epoch===lease.epoch&&current.purpose===lease.purpose&&!current.stopped;
/** Used inside the SAME transaction as admission/dispatch, rather than a
 * check followed by a separate write that a new scheduler could race. */
export function validateJobLease(raw:unknown,lease:JobLease,_now=Date.now()):void {
 const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
 if(lease.purpose === 'owner-finalization' || current?.purpose === 'owner-finalization')throw new Error('Owner finalization cannot authorize dispatch.');
 if(!sameOwner(current,lease))throw new Error(staleLine(current,lease));
}
/** Why a lease is no longer its holder's: said in words, so an abort records who took the job. */
function staleLine(current:JobLease|undefined,lease:JobLease):string{
 if(!current)return 'Stale Hub execution owner: the job has no owner on record.';
 if(current.stopped)return 'Stale Hub execution owner: the job\'s ownership was released.';
 return `Stale Hub execution owner: another scheduler took this job (epoch ${current.epoch}, this one held ${lease.epoch}).`;
}
interface LockManagerLike{request(name:string,options:{ifAvailable:boolean},cb:(lock:unknown)=>Promise<void>|void):Promise<unknown>}
const lockManager=():LockManagerLike|undefined=>(globalThis as {navigator?:{locks?:LockManagerLike}}).navigator?.locks;
export const jobRunLockName=(jobId:string)=>`locai-hub-run:${jobId}`;
/** The page's hold on a job it runs: null when another live page holds it; a no-op hold where there are no Web Locks. */
function takeRunLock(jobId:string):Promise<{release:()=>void;held:boolean}|null>{
 const locks=lockManager();
 if(!locks)return Promise.resolve({release:()=>{},held:false});
 return new Promise(resolve=>{
  let settled=false;
  locks.request(jobRunLockName(jobId),{ifAvailable:true},lock=>{
   settled=true;
   if(!lock){resolve(null);return;}
   return new Promise<void>(release=>resolve({release:()=>release(),held:true}));
  }).catch(()=>{if(!settled)resolve({release:()=>{},held:false});});
 });
}
/** The page's run lock per job, and the leases of this page it covers; asked for once while it is being asked. */
/* `taking` counts this page's acquires of the job still in flight: the lock is never let go under one (a run's release
   settling while the owner's decision takes its finalization lease must not leave that lease without the lock). */
const pageHolds=new Map<string,{release:()=>void;leases:Set<string>;taking:number}>();
const pendingHolds=new Map<string,Promise<{release:()=>void;held:boolean}|null>>();
async function pageHold(jobId:string):Promise<{hold:{release:()=>void;leases:Set<string>;taking:number};fresh:boolean}|null>{
 const have=pageHolds.get(jobId);if(have){have.taking++;return {hold:have,fresh:false};}
 let asking=pendingHolds.get(jobId);
 if(!asking){asking=takeRunLock(jobId);pendingHolds.set(jobId,asking);void asking.finally(()=>pendingHolds.delete(jobId));}
 const lock=await asking;
 if(!lock)return null;
 const again=pageHolds.get(jobId);if(again){again.taking++;return {hold:again,fresh:false};}
 const hold={release:lock.release,leases:new Set<string>(),taking:1};pageHolds.set(jobId,hold);return {hold,fresh:true};
}
function letGo(jobId:string,owner?:string):void{
 const hold=pageHolds.get(jobId);if(!hold)return;
 if(owner)hold.leases.delete(owner);
 if(!hold.leases.size&&!hold.taking){pageHolds.delete(jobId);hold.release();}
}
const leases=new Map<string,JobLease>();
const ttlMs=30000;
export async function acquireJobLease(jobId:string,now=Date.now()):Promise<JobLease|undefined>{return acquireLease(jobId,now);}
export async function acquireOwnerFinalizationLease(jobId:string):Promise<JobLease|undefined>{return acquireLease(jobId,Date.now(),'owner-finalization');}
async function acquireLease(jobId:string,now:number,purpose?:'owner-finalization'):Promise<JobLease|undefined>{
 await flushJobStopWrites();
 /* Gate 0.2: another live page runs this job (it holds the run lock): it keeps it, whatever its lease's time says. */
 const page=await pageHold(jobId);
 if(!page)return undefined;
 let acquired:JobLease|undefined;
 try {
  await idbAtomicUpdate([key(jobId),jobStopKey(jobId)],values=>{
   if(values[jobStopKey(jobId)] && purpose !== 'owner-finalization')return {};
   const raw=values[key(jobId)];const prior=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
   /* An unexpired lease is its owner's. With the run lock held by this page, an expired one has no other live page
      behind it (this page's own run of the job is kept single by its controllers). */
   if(prior&&!prior.stopped&&prior.expiresAt>now)return {};
   acquired={jobId,owner:crypto.randomUUID(),epoch:(prior?.epoch??0)+1,expiresAt:now+ttlMs,purpose};
   return {[key(jobId)]:JSON.stringify(acquired)};
  });
 } catch(error){page.hold.taking--;letGo(jobId);throw error;}
 page.hold.taking--;
 if(!acquired){letGo(jobId);return undefined;}
 /* the stored lease is now this one: an earlier lease of this page for the job is superseded and no longer holds the lock */
 page.hold.leases.clear();page.hold.leases.add(acquired.owner);leases.set(jobId,acquired);return acquired;
}
/** The owner's renewal. Late is not stale (Gate 0.2): it is refused only when the owner pressed Stop, or the job's lease was
 *  released or taken by another scheduler. */
export async function renewJobLease(lease:JobLease,now=Date.now()):Promise<void>{
 await idbAtomicUpdate([key(lease.jobId),jobStopKey(lease.jobId)],values=>{
  if(values[jobStopKey(lease.jobId)] && lease.purpose !== 'owner-finalization')throw new Error('Stopped by the owner.');
  const raw=values[key(lease.jobId)];const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
  if(!sameOwner(current,lease))throw new Error(staleLine(current,lease));
  return {[key(lease.jobId)]:JSON.stringify({...current,expiresAt:Math.max(current.expiresAt,now+ttlMs)})};
 });
}
export async function releaseJobLease(lease:JobLease):Promise<void>{
 try {
  await idbAtomicUpdate([key(lease.jobId)],values=>{
   const raw=values[key(lease.jobId)];const current=typeof raw==='string'?JSON.parse(raw) as JobLease:undefined;
   if(!current||current.owner!==lease.owner||current.epoch!==lease.epoch)return {};
   return {[key(lease.jobId)]:JSON.stringify({...current,stopped:true,expiresAt:0})};
  });
 } finally {
  letGo(lease.jobId,lease.owner);
  if(leases.get(lease.jobId)?.owner===lease.owner)leases.delete(lease.jobId);
 }
}
export async function assertJobLease(lease:JobLease):Promise<void>{await renewJobLease(lease);}
export function currentJobLease(jobId:string):JobLease|undefined{return leases.get(jobId);}
