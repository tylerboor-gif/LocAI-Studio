import {rowSpendEvidence} from './hubSpendTruth';
import type {LedgerRow} from './ledger';
export interface ProviderFinanceSnapshot {id:string;provider:string;accountScope?:string;region?:string;kind:'funds'|'actual-spend';amountUsd:number;source:'owner-console'|'provider-api';periodStart?:number;periodEnd?:number;capturedAt:number;note?:string;supersedesId?:string}
const KEY='locai:provider-finance:v1';const listeners=new Set<()=>void>();let version=0;
export const subscribeFinance=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export const financeVersion=()=>version;
export function financeSnapshots():ProviderFinanceSnapshot[]{try{const rows=JSON.parse(localStorage.getItem(KEY)??'[]');return Array.isArray(rows)?rows.filter(r=>r&&typeof r.id==='string'&&Number.isFinite(r.amountUsd)&&(r.kind==='funds'||r.amountUsd>=0)&&['funds','actual-spend'].includes(r.kind)&&['owner-console','provider-api'].includes(r.source)):[];}catch{return [];}}
/** Separate local reconciliation journal: never writes ledger, telemetry,
 * lifetime counters, provider credentials, or execution authority. */
export function saveFinanceSnapshot(value:Omit<ProviderFinanceSnapshot,'id'|'capturedAt'>&{id?:string;capturedAt?:number}):ProviderFinanceSnapshot {
 if(!value.provider||!Number.isFinite(value.amountUsd)||value.kind==='actual-spend'&&value.amountUsd<0)throw new Error('Enter a valid USD amount; actual spend must be non-negative.');
 if(value.kind==='actual-spend'&&(!Number.isFinite(value.periodStart)||!Number.isFinite(value.periodEnd)||value.periodEnd!<value.periodStart!))throw new Error('Actual spend requires a valid start and end period.');
 if(value.capturedAt!=null&&!Number.isFinite(value.capturedAt))throw new Error('Enter a valid capture date and time.');
 const row={...value,id:value.id??crypto.randomUUID(),capturedAt:value.capturedAt??Date.now()};
 const rows=financeSnapshots();if(rows.some(r=>r.id===row.id))return rows.find(r=>r.id===row.id)!;
 localStorage.setItem(KEY,JSON.stringify([...rows,row]));version++;for(const fn of listeners)fn();return row;
}
const norm=(p:string)=>p==='gpt'?'openai':p==='claude'?'anthropic':p;
export function reconcileFinance(rows:LedgerRow[],provider:string,start:number,end:number,scope?:{region?:string;accountScope?:string}) {
 const period=rows.filter(r=>norm(r.provider)===norm(provider)&&r.at>=start&&r.at<=end);
 const selected=rows.filter(r=>norm(r.provider)===norm(provider)&&r.at>=start&&r.at<=end&&(!scope?.region||r.region===scope.region)&&(!scope?.accountScope||r.accountScope===scope.accountScope));
 const actual=financeSnapshots().filter(r=>norm(r.provider)===norm(provider)&&r.kind==='actual-spend'&&r.periodStart===start&&r.periodEnd===end&&r.region===scope?.region&&r.accountScope===scope?.accountScope).sort((a,b)=>b.capturedAt-a.capturedAt)[0];
 const sum=(list:LedgerRow[])=>list.reduce((n,r)=>n+(Number.isFinite(r.usd)?r.usd:0),0);
 const estimates=selected.filter(r=>r.billing?.expectedUsd!=null||r.billing?.pricingConfidence==='estimated');
 const estimated=estimates.length?estimates.reduce((n,r)=>n+(r.billing?.expectedUsd??r.usd),0):null;
 const settled=sum(selected.filter(r=>{const e=rowSpendEvidence(r);return e.actual>0||e.derived>0;}));
 const unresolved=selected.filter(r=>rowSpendEvidence(r).unresolved>0);
 const knownSubtotal=sum(selected);return {actual,estimated,settled,knownSubtotal,unresolvedCalls:unresolved.length,delta:actual?settled-actual.amountUsd:null,scopeUnspecified:period.filter(r=>scope?.region&&!r.region||scope?.accountScope&&!r.accountScope).length};
}
