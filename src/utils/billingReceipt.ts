import type { UsageReceipt } from './requestTrace';
import type { LedgerRow } from './ledger';
import { combineReceiptEconomics } from './executionEconomics';
/** One projection for all shared spend surfaces. Unknown receipts never become free rows. */
export function billingReceiptFields(receipt?: UsageReceipt): Partial<LedgerRow> {
  if (!receipt) return {};
  const confidence = receipt.billing?.pricingConfidence ?? receipt.confidence;
  return { inputTokens: receipt.inputTokens, outputTokens: receipt.outputTokens, billedOutputTokens:receipt.billedOutputTokens, cachedInputTokens: receipt.cachedInputTokens, cacheWriteTokens: receipt.cacheWriteTokens, cacheWrite1hTokens:receipt.cacheWrite1hTokens, serviceTier: receipt.serviceTier, reasoningTokens: receipt.reasoningTokens,
    /* v6.8.3.2 Gate B — the durable projection no longer drops derived cache savings (labelled derived comparable, may be
       negative) or the observed hit ratio; absent stays absent (unknown), never $0. */
    ...(receipt.cacheSavedUsd != null ? { cacheSavedUsd: receipt.cacheSavedUsd } : {}), ...(receipt.cacheHitPercent != null ? { cacheHitPercent: receipt.cacheHitPercent } : {}), ...(receipt.economics ? { economics: receipt.economics } : {}), providerUsage: receipt.serviceUnits, billing: receipt.billing, pricingBasis: confidence === 'unknown' || confidence === 'estimated' ? 'unknown' : 'tokens',
    spendClassification: confidence === 'actual' || confidence === 'local-zero' ? 'measured' : confidence === 'derived' ? 'derived' : 'unknown' };
}
/** What these requests are known to have cost: a settled one its price, an unresolved one only what was counted. */
export function knownUsdOf(receipts: UsageReceipt[]): number | undefined {
  const one = (r: UsageReceipt) => r.usd != null && ['actual', 'derived', 'local-zero'].includes(r.billing?.pricingConfidence ?? r.confidence) ? r.usd : r.billing?.knownSubtotalUsd ?? r.billing?.modelUsd;
  return receipts.some(r => one(r) != null) ? receipts.reduce((n, r) => n + (one(r) ?? 0), 0) : undefined;
}
export function combineBillingReceipts(receipts: UsageReceipt[]): UsageReceipt | undefined {
  if (!receipts.length) return undefined;
  const unknown = receipts.some(r => r.usd == null || !['actual', 'derived', 'local-zero'].includes(r.billing?.pricingConfidence ?? r.confidence));
  const sum = (key: keyof NonNullable<UsageReceipt['billing']>) => receipts.some(r => typeof r.billing?.[key] === 'number') ? receipts.reduce((n,r)=>n+(typeof r.billing?.[key] === 'number' ? r.billing[key] as number : 0),0) : undefined;
  const tokens = (key: 'inputTokens'|'billedOutputTokens'|'outputTokens'|'cachedInputTokens'|'cacheWriteTokens'|'cacheWrite1hTokens'|'reasoningTokens') => receipts.some(r=>r[key]!=null) ? receipts.reduce((n,r)=>n+(r[key]??0),0) : undefined;
  const serviceUnits:Record<string,number>={};for(const receipt of receipts)for(const [key,n] of Object.entries(receipt.serviceUnits??{}))serviceUnits[key]=(serviceUnits[key]??0)+n;
  /* v6.8.3.2 — cache savings aggregate only when EVERY receipt with cache activity carries a derived figure; a hit ratio is
     recomputed from summed observed tokens (never an average of percentages); economics combine without double counting. */
  const cacheActive=receipts.filter(r=>(r.cachedInputTokens??0)+(r.cacheWriteTokens??0)+(r.cacheWrite1hTokens??0)>0);
  const cacheSavedUsd=cacheActive.length&&cacheActive.every(r=>typeof r.cacheSavedUsd==='number')?cacheActive.reduce((n,r)=>n+r.cacheSavedUsd!,0):undefined;
  const allInput=receipts.every(r=>typeof r.inputTokens==='number'), sumInput=receipts.reduce((n,r)=>n+(r.inputTokens??0),0);
  const cacheHitPercent=allInput&&sumInput>0&&receipts.some(r=>r.cachedInputTokens!=null)?100*receipts.reduce((n,r)=>n+(r.cachedInputTokens??0),0)/sumInput:undefined;
  const economics=receipts.some(r=>r.economics)?combineReceiptEconomics(receipts.map(r=>r.economics)):undefined;
  /* v6.8.6.5 follow-up — keep the request identities this receipt aggregates (reference only; never a billing input). */
  const economicRequestIds=[...new Set(receipts.flatMap(r=>[r.economicRequestId,...(r.economicRequestIds??[])]).filter((x):x is string=>typeof x==='string'&&!!x))];
  /* v6.8.8.12 s2A: the tier, when every request of the turn ran on the same one. */
  const tiers=new Set(receipts.map(r=>r.serviceTier)), serviceTier=tiers.size===1?receipts[0].serviceTier:undefined;
  /* v6.8.8.13 s2 (C2): where a known subtotal is reported at all, it covers the requests that settled too, not only the unresolved
     one's own: otherwise an earlier round's money dropped out of it. */
  const knownSubtotalUsd=unknown&&sum('knownSubtotalUsd')!=null?knownUsdOf(receipts):sum('knownSubtotalUsd');
  return { ...(serviceTier?{serviceTier}:{}),...(economicRequestIds.length?{economicRequestIds}:{}),...(cacheSavedUsd!=null?{cacheSavedUsd}:{}),...(cacheHitPercent!=null?{cacheHitPercent}:{}),...(economics?{economics}:{}), inputTokens:tokens('inputTokens'),outputTokens:tokens('outputTokens'),billedOutputTokens:tokens('billedOutputTokens'),cachedInputTokens:tokens('cachedInputTokens'),cacheWriteTokens:tokens('cacheWriteTokens'),cacheWrite1hTokens:tokens('cacheWrite1hTokens'),reasoningTokens:tokens('reasoningTokens'),serviceUnits, confidence: unknown ? 'unknown' : receipts.every(r => r.confidence === 'actual') ? 'actual' : 'derived', usd: unknown ? undefined : receipts.reduce((n,r)=>n+(r.usd??0),0), source: 'Aggregated provider request receipts', billing: { knownSubtotalUsd,providerActualPending:receipts.some(r=>r.billing?.providerActualPending===true),aggregateBounded:receipts.every(r=>r.billing?.aggregateBounded===true),knownReserveUsd:sum('knownReserveUsd'),reconciliationStatus:unknown?'partial':receipts.every(r=>r.confidence==='actual')?'provider-actual':'derived',expectedUsd: sum('expectedUsd'), reservedUsd:receipts.some(r=>r.billing?.aggregateBounded===false)?undefined:sum('reservedUsd'), releasedReservationUsd: sum('releasedReservationUsd'), settledUsd: unknown ? undefined : sum('settledUsd'), derivedUsd:sum('derivedUsd'),providerReportedUsd:receipts.every(r=>r.billing?.providerReportedUsd!=null)?sum('providerReportedUsd'):undefined,reconciliationDeltaUsd:sum('reconciliationDeltaUsd'),pricingConfidence:unknown?'unknown':receipts.every(r=>r.confidence==='actual')?'actual':'derived', modelUsd: sum('modelUsd'), runtimeUsd: sum('runtimeUsd'), toolUsd: sum('toolUsd'), services: receipts.flatMap(r=>r.billing?.services??[]) } };
}
