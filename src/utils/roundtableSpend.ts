import {BudgetExceededError,UnknownPricingBudgetError} from './budgetErrors';
import type {SpendPosture} from './spendPosture';
import type {ChatProject} from './projectChat';
/** Legacy lifetime totals remain authority; receipt-backed history fills missing
 * seat totals. Pending dimensions are disclosed alongside, never added as bills. */
export function roundtableSpendProjection(project:ChatProject|null) {
 const seats:Record<string,{usd:number;unknown:number;knownPartialUsd:number}>={};
 if(!project)return {seats,totalUsd:0};
 for(const [seat,usd]of Object.entries(project.spend??{}))seats[seat]={usd,unknown:0,knownPartialUsd:0};
 const history:Record<string,number>={};
 for(const msg of project.chats.flatMap(c=>c.messages)){
  if(msg.role!=='assistant'||!msg.speaker||msg.participation?.status==='skipped')continue;
  const s=seats[msg.speaker]??(seats[msg.speaker]={usd:0,unknown:0,knownPartialUsd:0});
  const r=msg.receipt;
  if(r&&r.usd==null){s.unknown++;s.knownPartialUsd+=r.billing?.knownSubtotalUsd??0;}
  else if(!r&&msg.cost==null&&msg.failure?.sentToProvider){s.unknown++;}
  const known=r?.usd??(!r?msg.cost:undefined);if(known!=null)history[msg.speaker]=(history[msg.speaker]??0)+known;
 }
 for(const [seat,usd]of Object.entries(history))if(project.spend?.[seat]==null)seats[seat].usd=usd;
 return {seats,totalUsd:Object.values(seats).reduce((a,s)=>a+s.usd,0)};
}

/* ── v6.8.2.2 Lane B — COMPACT SPEND REFUSALS ────────────────────────────────────────────────────────────────
   One line per refused seat (what was refused, why, what is still possible). Never the full broker paragraph cloned
   onto every seat; the operation-level stop is explained ONCE by operationStopSummary. */
export function spendRefusalLine(e:unknown,ctx:{speaker:string;model:string;posture:SpendPosture;projectedUpperUsd?:number|null;outputAllowance?:number;estimatedInputTokens?:number;rate?:{input:number;output:number}|null}):string{
 const target=`$${ctx.posture.targetUsd.toFixed(2)}`;
 if(e instanceof BudgetExceededError){
  return e.refusalScope==='operation'
   ?`Hard Stop target ${target} reached; nothing was sent.`
   :`Hard Stop: this seat's provable maximum $${e.estimatedUsd.toFixed(4)} exceeds the $${Math.max(0,e.remainingUsd).toFixed(4)} left of ${target}. Not sent; cheaper seats can still run.`;
 }
 if(e instanceof UnknownPricingBudgetError){
  if(e.refusalScope==='operation'){
   const who=e.detail?.blockingRequests?.map(r=>`${r.provider} ${r.model} · ${r.stage} · ${r.requestId.slice(0,8)}`).join('; ');
   return `Hard Stop suspended: an earlier request${who?` (${who})`:''} has unreported billing with no proven maximum. Not sent.`;
  }
  return `${ctx.posture.mode==='hard'?'Hard Stop: ':''}${e.unresolvedDimensions.join('; ')}. Not sent.${e.detail?.resolution?` ${e.detail.resolution}`:''}`;
 }
 return e instanceof Error?e.message:String(e);
}
export function operationStopSummary(stop:{line:string;resolution:string},unsent:string[]):string{
 return `${stop.line} ${unsent.length} seat${unsent.length===1?'':'s'} not sent${unsent.length?`: ${unsent.join(', ')}`:''}. ${stop.resolution}`;
}
