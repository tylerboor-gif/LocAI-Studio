import type {UsageReceipt} from './requestTrace';
import {billingReceiptFields} from './billingReceipt';
import {recordLedger,projectLedgerReceipt} from './ledger';
type LedgerInput=Parameters<typeof recordLedger>[0];
export interface CreativeSpendMeta {
 creative:true;model:string;surface:string;receipt:UsageReceipt;
 images?:number;videoSeconds?:number;pricingBasis?:LedgerInput['pricingBasis'];
}
export type CreativeSpendCallback=(amount:number,meta?:CreativeSpendMeta)=>void;
/** App-session projection, not financial admission. Broker receipts and durable wallets remain authoritative.
 * One tiny correlation entry per creative request in this App mount; no raw payloads or history migration. */
export function createCreativeSpendSink(){
 const seen=new Map<string,{usd:number;rank:number}>();let pending=Promise.resolve();
 return {report(provider:string,_forecast:number,meta:CreativeSpendMeta,bump:(delta:number)=>void):Promise<void>{
  const run=pending.then(async()=>{
   const receipt=meta.receipt,reported=receipt.billing?.pricingConfidence??receipt.confidence;
   const confidence=!Number.isFinite(receipt.usd)&&['actual','derived','local-zero'].includes(reported)?'unknown':reported;
   const rank=confidence==='actual'?3:confidence==='derived'||confidence==='local-zero'?2:1;
   const usd=rank>1&&Number.isFinite(receipt.usd)?receipt.usd!:0;
   const key=receipt.economicRequestId?provider+':'+receipt.economicRequestId:undefined,prior=key?seen.get(key):undefined;
   if(prior&&rank<prior.rank)return;
   const fields=billingReceiptFields(receipt);
   const row:LedgerInput={...fields,space:meta.surface,provider,model:meta.model,usd,economicRequestId:receipt.economicRequestId,
    ...(rank===1?{spendClassification:'unknown' as const}:{}),images:meta.images,videoSeconds:meta.videoSeconds,pricingBasis:rank>1?meta.pricingBasis??fields.pricingBasis:'unknown',
    note:receipt.source,taskClass:'creative',billing:{...receipt.billing,pricingConfidence:confidence,expectedUsd:receipt.billing?.expectedUsd??receipt.estimatedUsd}};
   if(row.economicRequestId)await projectLedgerReceipt({...row,economicRequestId:row.economicRequestId});else recordLedger(row);
   if(key)seen.set(key,{usd,rank});
   const delta=usd-(prior?.usd??0);if(delta!==0)bump(delta);
  });pending=run.catch(()=>{});return run;
 },flush:()=>pending};
}
/** Metadata seam only; values absent from a receipt remain absent. */
export function creativeMeta(model:string,surface:string,receipt:UsageReceipt,kind:'image'|'video',images?:number,pricingBasis?:LedgerInput['pricingBasis']):CreativeSpendMeta {
 const seconds=receipt.serviceUnits?.video_seconds;
 return {creative:true,model,surface,receipt,images:images??receipt.serviceUnits?.output_images,videoSeconds:typeof seconds==='number'?seconds:undefined,pricingBasis:pricingBasis??(kind==='image'?'image-tier':'video-seconds')};
}
