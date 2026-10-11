/** One finite automatic recovery envelope. Counters are the existing durable
 * task/attempt history; successful work does not erase prior attempts. */
export const RECOVERY_WINDOW_MS=10*60_000;
export const RECOVERY_BACKOFF_MS=600;
export const RECOVERY_MAX_BACKOFF_MS=30_000;
export function automaticRecoveryBound(a:{stopped:boolean;policy:string;seatId:string;currentSeatId?:string;crewSeats:number;startedAt?:number;now:number;attempts:Array<{roleId?:string;interruption?:string}>;recoveryAttempts?:Record<string,number>;queued?:boolean}):string|undefined {
 if(a.stopped)return 'Owner Stop blocks automatic recovery.';
 if(a.policy==='ask')return 'Owner decision required: automatic recovery is disabled.';
 if(a.startedAt!=null&&a.now-a.startedAt>=RECOVERY_WINDOW_MS)return 'Elapsed recovery limit reached (10 minutes); checkpoint retained.';
 if(a.attempts.length>=2*Math.max(1,a.crewSeats))return 'Finite total automatic attempt limit reached; checkpoint retained.';
 const seatAttempts=a.attempts.filter(t=>t.roleId===a.seatId);
 if(seatAttempts.length>=2)return 'Automatic recovery for this execution seat is exhausted (initial attempt plus one retry).';
 const retries=Object.entries(a.recoveryAttempts??{}).filter(([key])=>key.startsWith(a.seatId+':')).reduce((n,[,count])=>n+count,0);
 if(!a.queued&&a.seatId===a.currentSeatId&&retries>=1)return 'The one bounded same-seat retry is exhausted.';
 if(a.seatId!==a.currentSeatId&&seatAttempts.length)return 'Automatic replacement cannot cycle back to a previously attempted seat.';
 if(a.policy==='resume-same'&&a.seatId!==a.currentSeatId)return 'Same-seat policy excludes automatic replacement.';
}
export function boundedRecoveryDelay(retryAfterMs?:number):number {
 return Math.min(RECOVERY_MAX_BACKOFF_MS,Math.max(RECOVERY_BACKOFF_MS,Number.isFinite(retryAfterMs)?retryAfterMs!:0));
}
export function waitRecoveryBackoff(until:number,signal:AbortSignal):Promise<void> {
 signal.throwIfAborted();const ms=Math.max(0,until-Date.now());
 return new Promise((resolve,reject)=>{
  const abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(signal.reason??new DOMException('Stopped','AbortError'));};
  const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
  signal.addEventListener('abort',abort,{once:true});
 });
}
