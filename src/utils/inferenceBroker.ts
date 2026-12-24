import { reasoningWithinCap } from './modelContract';
import { announceModelReply } from './modelReplies';
import { refuseEgress } from './egressDoor';
import { vaultFetch } from './vaultClient';   // v6.8.8.13 s3 (Gate B2)
import {BudgetExceededError,UnknownPricingBudgetError} from './budgetErrors';
export {BudgetExceededError,UnknownPricingBudgetError} from './budgetErrors';
import {economicSnapshot,hydrateBudgets,admitBudgetRequest,markBudgetDispatched,annotateBudgetRequest,reconcileBudgetRequest,resetTurnBudget,flushBudgetWrites,type BudgetAdmission,type EconomicExposure,type DurableBudgetRef,type EconomicProvenance} from './durableBudget';
export {flushBudgetWrites} from './durableBudget';
import { connectionGeneration, observeModelAvailability, observeModelSuccess } from './connectionAvailability';
import { boundedExecutionWire } from './executionReservation';
import { knownTextRequestUsd, textAdmissionEnvelope, windowBoundUsd, withoutUnboundedHostedTools } from './billingEnvelope';
import { cacheUsageDetails } from './frontierBilling';
import { combineBillingReceipts, knownUsdOf } from './billingReceipt';
import { settlementEconomics } from './executionEconomics';
// ── inferenceBroker.ts (v6.2) — ONE GATE FOR BILLABLE REQUESTS ──────────────
// This is intentionally small. Provider adapters keep their native schemas;
// the broker owns the invariants that must not drift by surface: request trace,
// budget reservation, retry visibility, and normalized receipts.

import {
  beginRequestTrace, finishRequestTrace, patchRequestTrace,
  type ContextManifestItem, type RequestKind, type TraceProvider, type UsageReceipt,
} from './requestTrace';

export interface BudgetRef extends DurableBudgetRef {
  id: string;
  ceilingUsd: number;
  /** Existing spend when a persisted budget is first seen (Hub resume/reload). */
  committedUsd?: number;
  /** Explicit opt-in only. A guaranteed ceiling cannot price an unknown model. */
  allowUnknownPricing?: boolean;
  /** v6.8.2 Lane I — SEPARATE owner permission for provider-hosted tools whose cost cannot be bounded.
   *  When set, it alone decides the hosted-tool boundary for this budget, so permitting Unknown BASE
   *  pricing (Roundtable "Allow Unknown Price Seats") never silently authorizes unresolved tool spend.
   *  When unset, the pre-6.8.2 meaning is unchanged (`allowUnknownPricing` covers both). */
  allowUnresolvedHostedTools?: boolean;
  /** v6.8.2.2 Lane A — the operation's explicit spend posture. `advisory`: always metered, the target never vetoes
   *  dispatch. `hard`: posture-selected Hard Stop (strict, per-request). Absent: the pre-6.8.2.2 contract, unchanged
   *  (Hub wallets, Projects, Compare and every other existing caller keep their exact semantics). */
  mode?: 'hard' | 'advisory';
  /** v6.8.4.1 R3 — who allowed Unknown pricing on this wallet. Absent = the owner (pre-R3 meaning). `free-tier-policy` is
   *  LocAI's own metering record for a Free Gemini Live session: no owner dollar authority was requested or given. */
  unknownApprovalSource?: 'owner' | 'free-tier-policy';
}
/** Trace note for Unknown-price allowance, attributed to whoever actually allowed it. */
function unknownAllowanceNote(input?: BudgetInput): string | undefined {
  const refs = budgetRefs(input).filter(b => b.allowUnknownPricing);
  if (!refs.length) return undefined;
  return refs.every(b => b.unknownApprovalSource === 'free-tier-policy')
    ? 'Free-tier metering record: eligible Free rate $0, entitlement unverified; no owner spend approval was requested'
    : 'Owner approved Unknown spend; known ceilings apply';
}
/** v6.8.2 Lane I — the one hosted-tool permission rule. */
export const hostedToolsPermitted = (b: BudgetRef): boolean => b.allowUnresolvedHostedTools ?? !!b.allowUnknownPricing;
export type BudgetInput = BudgetRef | BudgetRef[];

const continuationTokens = new Map<string, number>();
/** Only provider-reported usage may bound retained provider context. Missing
 * context after reload stays unbounded; never reconstruct it from a clipped tail. */
export function rememberBilledContinuation(provider: string, model: string, id: string, input: number, output: number): void {
  if (!id || !Number.isFinite(input) || !Number.isFinite(output) || input < 0 || output < 0) return;
  continuationTokens.set(`${provider}:${model}:${id}`, input + output);
  if (continuationTokens.size > 1800) continuationTokens.delete(continuationTokens.keys().next().value!);
}

export interface InferenceRequestMeta {
  provenance?: EconomicProvenance;
  actionId: string;
  parentId?: string;
  surface: string;
  provider: TraceProvider;
  model: string;
  endpoint?: string;
  kind?: RequestKind;
  /** Concrete provider operation when a runtime turn has several setup stages. */
  stage?: string;
  attempt?: number;
  context?: ContextManifestItem[];
  requestedTranscriptMode?: string;
  finalMessageCount?: number;
  note?: string;
  budget?: BudgetInput;
  /** Conservative reservation used only when a hard ceiling is configured. */
  estimatedCostUsd?: number | null;
  expectedUsd?: number;
  knownReserveUsd?: number;
  unresolvedDimensions?: string[];
  /** v6.8.1 corrective §15.2 — unpriceable hosted tools sent with this request (Unknown approved); unresolved only if invoked. */
  potentialHostedTools?: string[];
  /** v6.8.2 — set by admission when the BASE model price is Unknown (never tool-only exposure). */
  unknownBase?: boolean;
  /** v6.8.2.1 — the reservation is a broker-derived hard bound of THIS text wire (not a caller estimate). */
  wireBounded?: boolean;
  /** The broker-derived bound itself — never a larger caller-supplied estimate that happens to be reserved. */
  wireBoundUsd?: number;
  /** v6.8.2.1 audit — fingerprint of the body actually transmitted (retry detection). */
  wireFingerprint?: string;
  /** Match unresolved c3 records during the SHA-256 migration; never used for new record identity. */
  legacyWireFingerprint?: string;
  /** v6.8.2.2 Lane A — a text wire admitted on its cap whose provider does NOT document that the cap bounds reasoning.
   *  Posture-Hard refuses it before dispatch (its maximum is not proven); Advisory sends and records the uncertainty. */
  strictBoundUnproven?: boolean;
  /** v6.8.8.12 Gate Z.0 — set when the reservation is the model's whole context window (its cap leaves reasoning out): what the
   *  request costs at its cap. A wallet that is not a Hard Stop is compared with this, as before. */
  capBoundUsd?: number;
  /** v6.8.8.12 Gate Z.0 — what the provider already counted of this tool loop, and the bytes added since (billingEnvelope.ts). */
  measuredPrefix?: import('./billingEnvelope').MeasuredPrefix;
  /** v6.8.1 corrective §15.3 — unpriceable hosted tools withheld from this request under a strict ceiling. */
  withheldHostedTools?: string[];
  allowUnknownExecution?: boolean;
  executionAllowance?: import('./executionAllowance').ExecutionAllowance;
  /** v6.7 — the resolved Gemini transport, recorded verbatim on the trace row. */
  transport?: import('./geminiTransport').GeminiTransportReceipt;
  /** v6.7 — the model the caller asked for, when `model` is an overload fallback for it. */
  requestedModel?: string;
  /** v6.8.3.2 — processing mode the sender actually put on the wire (default standard). Accounting metadata only:
   *  it never changes admission, reservation or the standard bound. */
  processingMode?: string;
  /** v6.8.3.2 — the sender's explicit-cache decision for this wire (accounting/readout only). */
  cacheDecision?: string;
  /** v6.8.3.2 Gate C2 — this request SUBMITS a provider Batch. The body is a batch envelope, not one text wire, so the
   *  text admission envelope is not applied; admission uses the caller's aggregate of the children's STANDARD hard
   *  bounds (`estimatedCostUsd`, never discounted). `unbounded` = some child has no finite bound (existing Unknown
   *  policy then applies exactly as for any unbounded request). */
  batchSubmission?: { children: number; unbounded: boolean };
}



export function resetBudget(refOrId: BudgetRef | string): void {
  resetTurnBudget(typeof refOrId === 'string' ? refOrId : refOrId.id);
}
export function budgetSnapshot(ref: BudgetRef) { return economicSnapshot(ref); }
function budgetRefs(input?: BudgetInput): BudgetRef[] {
  if (!input) return [];
  /* v6.8.2.2 Lane A — an Advisory operation is ALWAYS metered (durable request records, traces, receipts), even with
     no positive target: an absent strict ceiling must never mean an absent receipt. */
  return (Array.isArray(input) ? input : [input]).filter(b => b.ceilingUsd > 0 || b.id.startsWith('hub:') || b.mode === 'advisory');
}
/** v6.8.2.2 — the strict posture refs in an input (the only refs whose target can refuse a request). */
export const isAdvisoryBudget = (b: BudgetRef): boolean => b.mode === 'advisory';
type Reservations = Map<string,number> & {admission:BudgetAdmission};
/** Admission is one strict transaction across all overlapping wallets. */
async function reserve(meta: InferenceRequestMeta): Promise<Reservations> {
  const refs=budgetRefs(meta.budget);
  const bounded=meta.estimatedCostUsd!=null && Number.isFinite(meta.estimatedCostUsd);
  const requested=Math.max(0,(bounded?meta.estimatedCostUsd:meta.knownReserveUsd)??0);
  const at=Date.now();
  const admission=await admitBudgetRequest(refs,{
    ...refs[0]?.provenance,...meta.provenance,
    id:crypto.randomUUID(),actionId:meta.actionId,stage:meta.stage??meta.kind??'initial',provider:meta.provider,model:meta.model,
    state:'reserved',reservedUsd:requested,knownUsd:0,createdAt:at,updatedAt:at,
    wireFingerprint:meta.wireFingerprint,
    unknownAuthorized:!bounded||!!meta.potentialHostedTools?.length?refs.every(b=>b.allowUnknownPricing||(!!meta.potentialHostedTools?.length&&hostedToolsPermitted(b))):undefined,
  },(ref,snapshot)=>{
    /* v6.8.2 Lane I — exposure that is ONLY owner-permitted potential hosted tools is admitted under the tool
       permission; the known base reservation is still checked against the hard ceiling below. */
    /* v6.8.2.1 — a BOUNDED unreported exposure never poisons unrelated seats, but it does stop an automatic re-send of the
       SAME provider/model under a strict ceiling (no silent retry after provider-side ambiguity, rule 7). */
    /* v6.8.2.1 corrective-2 AUDIT FIX — "same request" means the same TRANSMITTED body, not the same model. Keyed on the model,
       this guard refused a seat's own tool-loop continuation (e.g. Kimi hop 2 carrying a LocAI Source result) whenever hop 1's
       usage went unreported. A genuine automatic re-send (gateway retry) repeats the identical body and is still refused. */
    const ambiguousRequest=snapshot.requests.find(r=>['reserved','dispatched','unresolved'].includes(r.state)&&r.provider===meta.provider&&r.model===meta.model&&r.actionId===meta.actionId&&!!r.wireFingerprint&&(r.wireFingerprint===meta.wireFingerprint||r.wireFingerprint===meta.legacyWireFingerprint));
    /* Idempotency, not a spend target: applies in EVERY posture (no double-paying silent re-send). */
    if(ambiguousRequest&&((ref.mode!==undefined&&meta.kind!=='other'&&!meta.executionAllowance)||(!ref.allowUnknownPricing&&ambiguousRequest.exposure?.classification==='bounded')))
      throw new UnknownPricingBudgetError(ref.ceilingUsd,ref.id,snapshot.remainingUsd,['an earlier request to this same model has unreported billing'],{activeReservationUsd:snapshot.activeReservationUsd,scope:'request',resolution:'LocAI does not silently re-send after an ambiguous provider response. Other seats are unaffected; start a new explicit turn.'});
    /* v6.8.2.2 Lane A — ADVISORY: the target is a comparison line for warnings, never an admission condition. Prior
       unreported charges, unverified caps and a crossed target do not refuse anything; all of it stays on the ledger.
       Advisory is NOT Unknown-price approval: a seat whose BASE model price is unpublished still needs the explicit
       Unknown-price authorization — refused alone, never poisoning another request. */
    if(ref.mode==='advisory'){
      if(!bounded&&meta.unknownBase&&!ref.allowUnknownPricing)
        throw new UnknownPricingBudgetError(ref.ceilingUsd,ref.id,snapshot.remainingUsd,meta.unresolvedDimensions??['model input/output rate unknown'],{scope:'request',resolution:'This seat has no published price. Allow Unknown Price Seats for this table, or pick a model with a known price. (Your Advisory target never blocks known-price work.)'});
      return;
    }
    /* v6.8.2.2 Lane A — POSTURE HARD STOP: a request whose maximum is not proven on the wire is refused BEFORE it is
       sent, alone, instead of being sent and then freezing every later request when its usage goes unreported. */
    if(ref.mode==='hard'&&(meta.strictBoundUnproven||!bounded||(!meta.wireBounded&&!meta.executionAllowance)))
      throw new UnknownPricingBudgetError(ref.ceilingUsd,ref.id,snapshot.remainingUsd,meta.unknownBase ? (meta.unresolvedDimensions ?? ['base request price unknown']) : [`${meta.provider} does not document a finite maximum for this wire, including reasoning and any hosted services`],{scope:'request',resolution:'Hard Stop only sends requests it can bound. Switch this operation to Advisory to include it, or choose a model whose cap is documented.'});
    if(ref.mode==='hard'&&snapshot.exposures.some(e=>e.amountUsd==null))
      throw new UnknownPricingBudgetError(ref.ceilingUsd,ref.id,snapshot.remainingUsd,['earlier unreported billing has no proven maximum'],{scope:'operation',priorUnresolved:snapshot.exposures.filter(e=>e.amountUsd==null).length,blockingRequests:snapshot.exposures.filter(e=>e.amountUsd==null).map(e=>({requestId:e.requestId,provider:e.provider,model:e.model,stage:e.stage})),resolution:'Switch this operation to Advisory for future work, or reconcile the unresolved request. Hard Stop cannot ignore an unbounded charge.'});
    const toolExposureOnly=!!meta.potentialHostedTools?.length && meta.unknownBase!==true && hostedToolsPermitted(ref) && !snapshot.legacyUnresolved;
    /* v6.8.2.1 Lane A — only UNBOUNDED, UNAUTHORIZED prior exposure makes the remaining known capacity unguaranteeable.
       Bounded unreported requests are already subtracted at their bound; owner-authorized Unknown exposure is disclosed,
       not a reason to refuse an unrelated known-price seat (§unknown_spend_separation). */
    if((!bounded || snapshot.blockingUnresolvedCount>0 || snapshot.legacyUnresolved)&&!ref.allowUnknownPricing&&!toolExposureOnly){
      /* v6.8.2.2 Lane B — an earlier UNBOUNDED charge suspends THIS strict operation only (the guarantee cannot be kept);
         the refusal names the offending request(s) so the UI can explain it once instead of cloning it onto every seat. */
      const operationWide=bounded&&(snapshot.blockingUnresolvedCount>0||snapshot.legacyUnresolved);
      const blockingRequests=snapshot.requests.filter(r=>r.exposure&&r.exposure.amountUsd==null&&!r.unknownAuthorized).map(r=>({requestId:r.id,provider:r.provider,model:r.model,stage:r.stage}));
      throw new UnknownPricingBudgetError(ref.ceilingUsd,ref.id,snapshot.remainingUsd,bounded&&snapshot.blockingUnresolvedCount>0?['earlier unreported billing on this budget is unbounded']:meta.unresolvedDimensions??['provider billing remains unresolved'],{activeReservationUsd:snapshot.activeReservationUsd,priorUnresolved:snapshot.blockingUnresolvedCount,scope:operationWide?'operation':'request',blockingRequests,resolution:!bounded&&meta.unknownBase?'Allow Unknown Price Seats for this table, or pick a seat model with a known price.':bounded?(ref.mode==='hard'?'Switch this operation to Advisory to continue, or start a new continuation; the unresolved charge stays on the ledger either way.':'Allow Unknown spend for this action, or start a new turn after the earlier request settles.'):undefined});
    }
    const need=ref.mode==='hard'?requested:meta.capBoundUsd??requested;
    if(ref.ceilingUsd>0 && need>snapshot.remainingUsd+1e-9)
      throw new BudgetExceededError(snapshot.remainingUsd,need,ref.ceilingUsd,ref.id);
  });
  const reservations=new Map(refs.map(ref=>[ref.id,requested])) as Reservations;
  reservations.admission=admission;
  return reservations;
}
/** Supported known dimensions only. A reservation never becomes actual usage. */
function partialExecutionCharge(_meta:InferenceRequestMeta,usage?:UsageReceipt):number|undefined {
  const subtotal=usage?.billing?.knownSubtotalUsd??usage?.billing?.modelUsd;
  return subtotal!=null&&Number.isFinite(subtotal)?Math.max(0,subtotal):undefined;
}
function reconcile(meta: InferenceRequestMeta, reservations: Reservations, usage?: UsageReceipt): void {
  const complete=!!usage && ['actual','derived','local-zero'].includes(usage.confidence) && usage.usd!=null && Number.isFinite(usage.usd);
  const subtotal=usage?.billing?.knownSubtotalUsd??usage?.billing?.modelUsd;
  const knownUsd=complete?Math.max(0,usage!.usd!):Number.isFinite(subtotal)?Math.max(0,subtotal!):0;
  /* v6.8.2.1 Lane A — a request admitted on a HARD bound (finite estimate from the real wire cap) whose usage went
     unreported stays bounded by that reservation; it is not an unknown that blocks every later seat. */
  /* The exposure is bounded by what THIS wire could cost (cap × canonical rate × byte bound), not by a caller's padded
     reservation: a $0.80 caller estimate on a 100-token request must not freeze $0.80 of headroom. */
  const boundedAt=meta.wireBounded===true&&meta.wireBoundUsd!=null&&Number.isFinite(meta.wireBoundUsd)?meta.wireBoundUsd:undefined;
  const exposure: EconomicExposure|undefined=complete?undefined:boundedAt!=null?{
    amountUsd:Math.max(0,boundedAt-knownUsd),classification:'bounded',basis:`Usage unreported; bounded by the admitted request (real output cap × canonical rate): ≤ $${Math.max(0,boundedAt-knownUsd).toFixed(4)}`,
    components:['provider usage'],stage:meta.stage??meta.kind??'initial',at:Date.now(),requestId:reservations.admission.request.id,provider:meta.provider,model:meta.model,provenance:reservations.admission.request,
  }:{
    amountUsd:null,classification:'unknown',basis:usage?.source??'Provider billing not reported; reservation is not a provider-enforced cap',
    components:meta.unresolvedDimensions?.length?meta.unresolvedDimensions:['provider usage'],
    stage:meta.stage??meta.kind??'initial',at:Date.now(),requestId:reservations.admission.request.id,provider:meta.provider,model:meta.model,provenance:reservations.admission.request,
  };
  void reconcileBudgetRequest(reservations.admission,{state:complete?'settled':'unresolved',knownUsd,confidence:complete?usage!.confidence:'unknown',receiptSource:usage?.source,exposure,usage:usage?{...usage,provenance:{jobId:reservations.admission.request.jobId,taskId:reservations.admission.request.taskId,attemptId:reservations.admission.request.attemptId,logicalRoleId:reservations.admission.request.logicalRoleId,executionRoleId:reservations.admission.request.executionRoleId,environmentId:reservations.admission.request.environmentId,runtimeId:reservations.admission.request.runtimeId,executionEpoch:reservations.admission.request.executionEpoch}}:undefined}).catch(()=>{});
}
function release(_meta:InferenceRequestMeta,reservations:Reservations):void {
  void reconcileBudgetRequest(reservations.admission,{state:'released',knownUsd:0,confidence:'unknown',receiptSource:'Proven unsent request',exposure:undefined}).catch(()=>{});
}
const responseTrace = new WeakMap<Response, { id: string; meta: InferenceRequestMeta; reservations: Reservations }>();

/**
 * Fetch one actual provider request. Every retry calls this again and therefore
 * receives its own trace row. Successful responses are left pending until the
 * provider parser settles usage via `settleInferenceResponse`.
 */
async function recordBrokerSaw(meta: InferenceRequestMeta, body: unknown, trace: { traceId: string; economicRequestId?: string }): Promise<void> {
  try {
    const saw = await import('./knowing/modelSaw');
    const detail = saw.suppliedFor(meta.actionId) ?? (meta.parentId ? saw.suppliedFor(meta.parentId) : undefined);
    const fromManifest = (meta.context ?? []).map(c => ({ id: c.source, kind: 'context', revision: 'unknown', chars: c.chars ?? null, extent: 'full' as const }));
    const supplied = detail?.supplied ?? [...fromManifest, ...(meta.finalMessageCount ? [{ id: 'conversation', kind: 'messages', revision: 'unknown', chars: null, extent: 'full' as const, span: { unit: 'messages' as const, start: 1, end: meta.finalMessageCount } }] : [])];
    const offDevice = saw.offDeviceProvider(meta.provider);
    await saw.recordModelSaw({
      surface: saw.surfaceOf(meta.surface), label: meta.surface, provider: meta.provider, model: meta.model,
      ...(detail?.turnId ? { turnId: detail.turnId } : {}), ...(detail?.conversationId ? { conversationId: detail.conversationId } : {}),
      supplied, summaries: detail?.summaries ?? [], omitted: detail?.omitted ?? [],
      budget: { basis: 'estimated', inputTokens: null, chars: typeof body === 'string' ? body.length : null },
      destination: { offDevice, decision: 'allowed', reason: offDevice ? 'Sent to a cloud provider the owner chose for this surface.' : 'Local model on this Mac.' },
      requestDigest: await saw.requestDigest(body), coverage: detail ? 'itemized' : 'kinds', body,
      /* v6.8.6.5 follow-up: a reference to this call's existing trace row and economic request, not a copy of them. */
      trace: { traceId: trace.traceId, actionId: meta.actionId, ...(meta.parentId ? { parentId: meta.parentId } : {}),
        ...(trace.economicRequestId ? { economicRequestId: trace.economicRequestId } : {}), kind: meta.kind ?? 'initial', attempt: Math.max(1, meta.attempt ?? 1) },
    });
  } catch { /* the record is diagnostics; the call proceeds regardless */ }
}

export async function inferenceFetch(meta: InferenceRequestMeta, input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  /* v6.8.8.13 s1 (Gate 0.3): Zero-egress covers every provider call, whoever asks (Interact, Projects, Roundtable, the Hub, TIA). Refused here, before a dollar is reserved or a trace row begun; the page's door (egressDoor.ts) stands under it. */
  refuseEgress(input);
  if (meta.provider === 'openai' && (/sora/i.test(meta.model ?? '') || (/\/videos/.test(meta.endpoint ?? '') && init?.method === 'POST')) && Date.now() >= Date.parse('2026-09-24T00:00:00Z')) throw new Error('Sora creation is retired (24 September 2026). Historical Gallery videos remain available.');
  await hydrateBudgets(budgetRefs(meta.budget));
  const availabilityGeneration = connectionGeneration(meta.provider);
  if (meta.batchSubmission && budgetRefs(meta.budget).length > 0) {
    /* v6.8.3.2 Gate C2 — aggregate STANDARD bound of the children (no Batch discount in admission). */
    const b = meta.batchSubmission.unbounded || meta.estimatedCostUsd == null || !Number.isFinite(meta.estimatedCostUsd) ? null : meta.estimatedCostUsd;
    meta = { ...meta, knownReserveUsd: meta.knownReserveUsd ?? b ?? undefined, expectedUsd: meta.expectedUsd ?? b ?? undefined, estimatedCostUsd: b,
      ...(b == null ? { unresolvedDimensions: ['a batch child has no finite standard bound'] } : { wireBounded: true, wireBoundUsd: b }) };
  } else if ((meta.executionAllowance || budgetRefs(meta.budget).length > 0)
    && /responses|chat\/completions|\/messages|interactions|generateContent/i.test(meta.endpoint ?? String(input))) {
    let bound: number | null = null;
    let knownReserve=meta.knownReserveUsd;
    try {
      if (typeof init?.body === 'string') {
        const body = JSON.parse(init.body);
        const previous = body.previous_response_id ?? body.previous_interaction_id;
        const retained = previous ? continuationTokens.get(`${meta.provider}:${meta.model}:${previous}`) : undefined;
        if(meta.executionAllowance && meta.provider==='xai') {const envelope=boundedExecutionWire(meta.provider,meta.model,body);bound=envelope.reservedUsd;knownReserve=envelope.knownReserveUsd;meta={...meta,unresolvedDimensions:envelope.unknown};}
        else if(meta.executionAllowance){bound=null;meta={...meta,unresolvedDimensions:['execution runtime or hosted-tool exposure unbounded']};}
        else {
          /* v6.8.1 corrective §15 — one wire-neutral admission envelope. Known base inference is admitted under its
             known reservation; unpriceable hosted tools are potential exposure, never base cost. */
          const admission=textAdmissionEnvelope(meta.provider,meta.model,body,retained,meta.measuredPrefix);let withheld=false;
          if(admission.kind==='unknown-base'){bound=null;knownReserve=knownTextRequestUsd(meta.provider,meta.model,body,retained);meta={...meta,unknownBase:true,unresolvedDimensions:admission.reasons};}
          else{
            bound=admission.baseUsd;knownReserve=admission.baseUsd;
            /* v6.8.2.1 — a bound the broker derived from THIS text wire (cap × canonical rate × byte bound). */
            /* Only where the provider DOCUMENTS that the cap also bounds reasoning tokens (contract table). */
            if(admission.potentialHostedTools.length){
              if(budgetRefs(meta.budget).some(b=>!hostedToolsPermitted(b))){
                /* §15.3 — provider-hosted tools execute INSIDE this request, so the tool boundary LocAI controls is the
                   wire. Owner policy forbids Unknown spend here: the base turn runs; the unpriceable tools are withheld
                   for this turn — identically for every provider — and the withholding is recorded on the trace. */
                init={...init,body:JSON.stringify(withoutUnboundedHostedTools(meta.provider,body))};
                meta={...meta,withheldHostedTools:admission.potentialHostedTools};
                /* v6.8.2.1 corrective-2 — the request ACTUALLY SENT has no hosted tools, so its base bound is a real bound. */
                withheld=true;
              } else {
                /* Owner allows Unknown: the tools are sent. The KNOWN reservation is the base turn; the aggregate is not
                   bounded (an invoked tool settles as unresolved exposure), exactly as 6.7.9 accounted it. */
                bound=null;
                meta={...meta,potentialHostedTools:admission.potentialHostedTools,unresolvedDimensions:admission.potentialHostedTools.map(t=>`hosted tool ${t}: potential exposure, unresolved only if invoked`)};
              }
            }
            /* v6.8.2.1 corrective-2 — bounded-exposure status is decided on the TRANSMITTED request: no hosted tools on the
               wire (none requested, or all withheld) + a provider whose cap documentedly bounds reasoning. The v6.8.2.1 live
               run sent Kimi with Web withheld, but the old check looked at the REQUESTED tools, so a plain bounded request
               was recorded as unbounded/unauthorized and refused GLM and Claude. */
            if((!admission.potentialHostedTools.length||withheld)&&reasoningWithinCap(meta.provider,meta.model,String(input))==='documented')meta={...meta,wireBounded:true,wireBoundUsd:admission.baseUsd};
            /* v6.8.2.2 Lane A — known price, finite cap, but the provider does not document that the cap bounds
               reasoning: the request's maximum is unproven. Posture-Hard refuses it pre-dispatch; Advisory records it. */
            /* v6.8.8.12 Gate Z.0 — cause of "Pricing is unknown" on a Grok seat whose price and cap were both known
               (job_my0piuiv_dl2p): xAI's cap leaves reasoning out, so Hard Stop had no maximum to hold and refused. Where the
               model's record states its context window there is one, and Hard Stop reserves it; the unused part is released when
               the call settles. Every other wallet is compared with the cap's cost, as before. The Hub's requests only: a Roundtable
               seat with an unproven cap is still skipped by name under Hard Stop. */
            else if(!admission.potentialHostedTools.length||withheld){
              const whole=meta.surface==='hub'&&budgetRefs(meta.budget).some(b=>b.mode==='hard')?windowBoundUsd(meta.provider,meta.model,body,admission.baseUsd,retained):null;
              if(whole==null)meta={...meta,strictBoundUnproven:true};
              else{meta={...meta,wireBounded:true,wireBoundUsd:whole,capBoundUsd:Math.max(admission.baseUsd,meta.estimatedCostUsd??0)};bound=whole;}
            }
          }
        }
      }
    } catch { /* an uninspectable request is unbounded */ }
    if(meta.executionAllowance && bound==null && !meta.allowUnknownExecution) {const strict=budgetRefs(meta.budget)[0];throw new UnknownPricingBudgetError(strict?.ceilingUsd??0,strict?.id??meta.actionId,strict?budgetSnapshot(strict).remainingUsd:Infinity,meta.unresolvedDimensions);}
    meta = { ...meta, knownReserveUsd:knownReserve, expectedUsd: meta.expectedUsd ?? meta.estimatedCostUsd ?? undefined, estimatedCostUsd: bound == null ? null : Math.max(bound, meta.estimatedCostUsd ?? 0) };
  }
  if(typeof init?.body==='string'){let legacy=2166136261;for(let i=0;i<init.body.length;i++){legacy^=init.body.charCodeAt(i);legacy=Math.imul(legacy,16777619);}const legacyWireFingerprint=`${init.body.length}:${(legacy>>>0).toString(36)}`;const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(init.body));meta={...meta,legacyWireFingerprint,wireFingerprint:`sha256:${Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')}`};}
  const reservations = await reserve(meta);
  const refs = budgetRefs(meta.budget);
  const primaryBudget = refs[0];
  const reservedUsd = primaryBudget ? (reservations.get(primaryBudget.id) ?? 0) : 0;
  const row = beginRequestTrace({
    economicRequestId:reservations.admission.request.id,provenance:reservations.admission.request,
    actionId: meta.actionId,
    parentId: meta.parentId,
    surface: meta.surface,
    provider: meta.provider,
    model: meta.model,
    endpoint: meta.endpoint ?? (typeof input === 'string' ? input : String(input)),
    kind: meta.kind ?? 'initial',
    attempt: Math.max(1, meta.attempt ?? 1),
    context: meta.context,
    requestedTranscriptMode: meta.requestedTranscriptMode,
    finalMessageCount: meta.finalMessageCount,
    note: [meta.note,unknownAllowanceNote(meta.budget),...(meta.withheldHostedTools?.length?[`hosted tools withheld this turn (Unknown tool price under a strict ceiling): ${meta.withheldHostedTools.join(', ')}`]:[]),...(meta.unresolvedDimensions??[])].filter(Boolean).join('; ') || undefined,
    ...(meta.transport ? { transport: meta.transport } : {}),
    ...(meta.requestedModel ? { requestedModel: meta.requestedModel } : {}),
    budgetId: primaryBudget?.id,
    budgetCeilingUsd: primaryBudget?.ceilingUsd,
    budgets: refs.map(b => ({ id: b.id, ceilingUsd: b.ceilingUsd, reservedUsd: reservations.get(b.id) ?? 0 })),
    reservedUsd,
  });

  if(init?.signal?.aborted){release(meta,reservations);await flushBudgetWrites();finishRequestTrace(row.id,'aborted',{confidence:'unknown',source:'Stopped before dispatch; no provider request sent'});init.signal.throwIfAborted();}
  try {await markBudgetDispatched(reservations.admission);init?.signal?.throwIfAborted();}
  catch(error){release(meta,reservations);await flushBudgetWrites();finishRequestTrace(row.id,'failed',{confidence:'unknown',source:'Ownership lost before dispatch; no provider request sent'});throw error;}
  try {
    /* v6.8.6.5 Gate 4b: "what the model saw", once per text-model call, at the last step before it leaves. Metadata only;
       never blocks or fails the call. Packers that itemize (Projects) register detail by action id (noteSupplied). */
    if (/responses|chat\/completions|\/messages|interactions|generateContent|\/api\/chat/i.test(meta.endpoint ?? String(input)) && !/embed/i.test(meta.endpoint ?? String(input))) void recordBrokerSaw(meta, init?.body, { traceId: row.id, economicRequestId: reservations.admission.request.id });
    const res = await vaultFetch(input, init);   // a key in the Mac's Keychain: LocAI Vault makes the call; any other is sent as before
    responseTrace.set(res, { id: row.id, meta, reservations });
    const providerRequestId=res.headers.get('x-request-id')??res.headers.get('request-id')??res.headers.get('x-goog-request-id');
    if(providerRequestId)await annotateBudgetRequest(reservations.admission,{providerRequestId:providerRequestId.slice(0,200)});
    if (!res.ok) {
      if (!/\/tools\//.test(meta.endpoint??String(input)) && [400, 403, 404].includes(res.status)) {
        // Clone only error responses; provider parser and original stream stay untouched.
        void res.clone().text().then(detail => observeModelAvailability(meta.provider, meta.model, res.status, detail, availabilityGeneration)).catch(() => {});
      }
      // HTTP failure releases the active hold and retains uncertain provider
      // exposure by request identity. Unknown approval governs that uncertainty;
      // it never manufactures a known charge or a provider-enforced ceiling.
      reconcile(meta, reservations, {
        estimatedUsd: meta.estimatedCostUsd ?? undefined,
        confidence: 'unknown',
        source: `HTTP ${res.status}; billing outcome unknown — unresolved exposure retained; active reservation released`,
      });
      finishRequestTrace(row.id, 'failed', {
        confidence: 'unknown', source: `HTTP ${res.status}; billing outcome not proven`,
      }, { error: `HTTP ${res.status}` });
    } else {
      if(!/\/tools\//.test(meta.endpoint??String(input)))observeModelSuccess(meta.provider, meta.model, availabilityGeneration);
      responseTrace.set(res, { id: row.id, meta, reservations });
    }
    /* v6.8.2.1 audit — tell the sender which hosted tools were WITHHELD from this wire, so it never runs a tool protocol
       for a tool the request did not carry. */
    if(meta.withheldHostedTools?.length)Object.defineProperty(res,'locaiWithheldHostedTools',{value:[...meta.withheldHostedTools]});
    return res;
  } catch (e) {
    /* v6.8.8.13 s3 (Gate B2): refused on this Mac (LocAI Vault has no key, the launcher is away): it never left, so it is no charge. */
    if ((e as { requestSent?: boolean } | null)?.requestSent === false) {
      release(meta, reservations); await flushBudgetWrites();
      finishRequestTrace(row.id, 'failed', { confidence: 'unknown', source: 'Refused on this Mac; no provider request sent' }, { error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
    // A dropped socket is not proof of free usage. Preserve unresolved exposure,
    // separate from known spend and new active reservations.
    reconcile(meta, reservations, {
      estimatedUsd: meta.estimatedCostUsd ?? undefined,
      confidence: 'unknown',
      source: 'network outcome unknown — unresolved exposure retained; active reservation released',
    });
    if(e && typeof e==='object')Object.assign(e,{inferenceUsage:{economicRequestId:reservations.admission.request.id,provenance:reservations.admission.request,confidence:'unknown',source:'network outcome unknown; bounded exposure retained',estimatedUsd:meta.wireBoundUsd}});
    const aborted = (e as Error)?.name === 'AbortError';
    finishRequestTrace(row.id, aborted ? 'aborted' : 'unknown', {
      confidence: 'unknown', source: aborted ? 'request aborted' : 'network outcome unknown',
    }, { error: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}

/** v6.8.3.2 Gate C2 — a serializable identity for a dispatched request whose settlement may happen after a reload
 *  (provider Batch). Persist it immediately after dispatch; settle later with `settleDetachedRequest`. */
export interface DetachedRequestHandle {
  traceId: string; economicRequestId: string; provider: string; model: string; endpoint?: string; stage?: string; kind?: RequestKind;
  refs: DurableBudgetRef[]; reservedUsd: number; wireBounded?: boolean; wireBoundUsd?: number; unresolvedDimensions?: string[];
  expectedUsd?: number; knownReserveUsd?: number; aggregateBounded: boolean; processingMode?: string;
}
export function detachInferenceResponse(res: Response): DetachedRequestHandle | null {
  const hit = responseTrace.get(res);
  if (!hit) return null;
  return { traceId: hit.id, economicRequestId: hit.reservations.admission.request.id, provider: hit.meta.provider, model: hit.meta.model, endpoint: hit.meta.endpoint, stage: hit.meta.stage, kind: hit.meta.kind,
    refs: hit.reservations.admission.refs.map(r => ({ ...r })), reservedUsd: Math.max(0, ...hit.reservations.values()), wireBounded: hit.meta.wireBounded, wireBoundUsd: hit.meta.wireBoundUsd,
    unresolvedDimensions: hit.meta.unresolvedDimensions, expectedUsd: hit.meta.expectedUsd, knownReserveUsd: hit.meta.knownReserveUsd, aggregateBounded: hit.meta.estimatedCostUsd != null, processingMode: hit.meta.processingMode };
}
/**
 * Settle a detached request through the SAME reconcile path as `settleInferenceResponse` (durable budget, exposure
 * rules, trace). Idempotent by economic identity: the durable store ignores a lower-confidence repeat.
 */
export function settleDetachedRequest(h: DetachedRequestHandle, usage: UsageReceipt, extra: { status?: 'ok' | 'failed' | 'aborted' | 'unknown'; note?: string } = {}): void {
  const admission = { request: { id: h.economicRequestId } as import('./durableBudget').EconomicRequest, refs: h.refs };
  const reservations = Object.assign(new Map(h.refs.map(r => [r.id, h.reservedUsd] as const)), { admission }) as Reservations;
  const meta = { actionId: '', surface: '', provider: h.provider, model: h.model, endpoint: h.endpoint, stage: h.stage, kind: h.kind, wireBounded: h.wireBounded, wireBoundUsd: h.wireBoundUsd, unresolvedDimensions: h.unresolvedDimensions, expectedUsd: h.expectedUsd, knownReserveUsd: h.knownReserveUsd, estimatedCostUsd: h.aggregateBounded ? h.reservedUsd : null, processingMode: h.processingMode } as InferenceRequestMeta;
  usage.economicRequestId = h.economicRequestId;
  const settled = usage.confidence === 'actual' || usage.confidence === 'derived' || usage.confidence === 'local-zero' ? usage.usd : undefined;
  usage.billing = { ...usage.billing, expectedUsd: usage.billing?.expectedUsd ?? h.expectedUsd, reservedUsd: h.aggregateBounded ? h.reservedUsd : undefined, aggregateBounded: h.aggregateBounded, knownReserveUsd: h.knownReserveUsd,
    releasedReservationUsd: settled == null ? undefined : Math.max(0, h.reservedUsd - settled), settledUsd: settled, derivedUsd: usage.billing?.derivedUsd ?? (usage.confidence === 'derived' ? usage.usd : undefined), pricingConfidence: usage.confidence };
  reconcile(meta, reservations, usage);
  finishRequestTrace(h.traceId, extra.status ?? 'ok', usage, extra.note ? { note: extra.note } : {});
}

export async function annotateInferenceResponse(res:Response,patch:Pick<import('./durableBudget').EconomicRequest,'providerRequestId'|'runtimeId'|'environmentId'>):Promise<void>{
 const hit=responseTrace.get(res);if(hit)await annotateBudgetRequest(hit.reservations.admission,patch);
}

export function settleInferenceResponse(res: Response | undefined, usage: UsageReceipt, extra: { note?: string; status?: 'ok' | 'failed' | 'aborted' | 'unknown'; model?: string; requestedModel?: string } = {}): void {
  if (!res) return;
  const hit = responseTrace.get(res);
  if (!hit) return;
  usage.economicRequestId=hit.reservations.admission.request.id;
  usage.provenance=hit.reservations.admission.request;
  // A priced model subtotal cannot settle an unreported runtime/tool bill.
  // Provider-reported all-in actuals still take precedence over partial metadata.
  if (usage.billing?.pricingConfidence === 'unknown' && usage.confidence !== 'actual') {
    usage.billing.modelUsd ??= usage.usd;
    usage.estimatedUsd ??= usage.usd;
    usage.usd = undefined;
    usage.confidence = 'unknown';
  }
  const reservedUsd = Math.max(0, ...hit.reservations.values());
  const settled = usage.confidence === 'actual' || usage.confidence === 'derived' || usage.confidence === 'local-zero' ? usage.usd : undefined;
  Object.assign(usage, { ...usage, billing: { ...usage.billing, expectedUsd: usage.billing?.expectedUsd ?? hit.meta.expectedUsd, reservedUsd:hit.meta.estimatedCostUsd==null?undefined:reservedUsd, aggregateBounded:hit.meta.estimatedCostUsd!=null, knownReserveUsd:hit.meta.knownReserveUsd, releasedReservationUsd: settled == null ? Math.max(0,reservedUsd-(partialExecutionCharge(hit.meta,usage)??0)) : Math.max(0,reservedUsd-settled), settledUsd: settled, providerReportedUsd: usage.billing?.providerReportedUsd ?? (usage.confidence === 'actual' ? usage.usd : undefined), derivedUsd: usage.billing?.derivedUsd ?? (usage.confidence === 'derived' ? usage.usd : undefined), pricingConfidence: usage.confidence }, ...cacheUsageDetails(hit.meta.provider, extra.model ?? hit.meta.model, usage) });
  /* v6.8.3.2 Gate B — derived savings waterfall, computed AFTER the reservation/settlement facts above and never fed back
     into them. Fails open: an economics error leaves the receipt exactly as the standard path produced it. */
  try { usage.economics = settlementEconomics(hit.meta.provider, extra.model ?? hit.meta.model, usage, { endpoint: hit.meta.endpoint, requestedMode: hit.meta.processingMode, cacheDecision: hit.meta.cacheDecision }); } catch { /* accounting diagnostics only */ }
  reconcile(hit.meta, hit.reservations, usage);
  if ((extra.status ?? 'ok') === 'ok' && res.ok && /responses|chat\/completions|\/messages|interactions|generateContent/i.test(hit.meta.endpoint ?? '')) announceModelReply({ provider: hit.meta.provider, model: extra.model ?? hit.meta.model });   // v6.8.7.2 D12
  finishRequestTrace(hit.id, extra.status ?? 'ok', usage, { ...(extra.note ? { note: extra.note } : {}), ...(extra.model ? { model: extra.model } : {}), ...(extra.requestedModel ? { requestedModel: extra.requestedModel } : {}) });
  // Retain WeakMap identity for duplicate or late provider usage. Receipt
  // ingestion assigns by request ID and cannot double-count.
}

/* ── v6.8.8.13 s2 (C2): what a turn that never finished is known to have cost ──
   Cause of the $0.00 after Stop: a stream that is stopped (or drops) throws, and only the finished path told the surface what
   the turn cost. The request had left and is billed. The sender settles it with what the provider had counted by then, and the
   receipt travels on the error that ended the turn, with those of the turn's earlier requests; the surface books it once. */
type EndedEarly = { inferenceUsage?: UsageReceipt };
/** Puts the turn's receipts on the error that ended it (beside the one inferenceFetch may have put there) and returns it. */
export function carryInterruptedUsage<E>(error: E, receipts: UsageReceipt[]): E {
  if (!error || typeof error !== 'object') return error;
  const own = (error as EndedEarly).inferenceUsage;
  const all = own && !receipts.includes(own) ? [...receipts, own] : receipts;
  if (!all.length) return error;
  const turn = all.length === 1 ? all[0] : combineBillingReceipts(all)!;
  /* The rounds that did settle are still known money, also when the stopped one had counted nothing. */
  const known = all.length > 1 && turn.usd == null ? knownUsdOf(all) : undefined;
  if (known != null) turn.billing = { ...turn.billing, knownSubtotalUsd: known };
  (error as EndedEarly).inferenceUsage = turn;
  return error;
}
/** The hosted tools a dollar ceiling took out of this request before it was sent, by wire name. */
export const withheldTools = (res: Response): string[] => (res as Response & { locaiWithheldHostedTools?: string[] }).locaiWithheldHostedTools ?? [];
/** The receipt an ended turn carries, taken off it: a turn is booked once. */
export function takeInterruptedUsage(error: unknown): UsageReceipt | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const receipt = (error as EndedEarly).inferenceUsage;
  if (receipt) delete (error as EndedEarly).inferenceUsage;
  return receipt;
}

/** Settle a request that cannot preserve a Response object (rare utility path). */
export function settleTraceById(traceId: string, usage: UsageReceipt): void {
  patchRequestTrace(traceId, { status: 'ok', finishedAt: Date.now(), usage });
}

/** Conservative text-request estimate for ceiling reservation. */
export function estimateTextRequestUsd(input: {
  inputChars: number;
  maxOutputTokens: number;
  rate: [number, number] | null | undefined;
  inputMultiplier?: number;
  outputMultiplier?: number;
}): number | null {
  if (!input.rate) return null;
  const inputTokens = Math.max(0, Math.ceil(input.inputChars / 4));
  const outputTokens = Math.max(0, Math.ceil(input.maxOutputTokens));
  return (inputTokens / 1e6) * input.rate[0] * (input.inputMultiplier ?? 1)
    + (outputTokens / 1e6) * input.rate[1] * (input.outputMultiplier ?? 1);
}


/**
 * Deterministic, network-free request path used by the v6.2 regression harness.
 * It exercises the SAME trace + budget reservation/reconciliation primitives as
 * a provider request without monkey-patching global fetch or spending money.
 */
export async function syntheticInference(
  meta: InferenceRequestMeta,
  usage: UsageReceipt,
  opts: { delayMs?: number; fail?: boolean } = {},
): Promise<{ traceId: string; usage: UsageReceipt }> {
  const reservations = await reserve(meta);
  const refs = budgetRefs(meta.budget);
  const primaryBudget = refs[0];
  const row = beginRequestTrace({
    actionId: meta.actionId,
    parentId: meta.parentId,
    surface: meta.surface,
    provider: meta.provider,
    model: meta.model,
    endpoint: meta.endpoint ?? 'synthetic://locai',
    kind: meta.kind ?? 'initial',
    attempt: Math.max(1, meta.attempt ?? 1),
    context: meta.context,
    requestedTranscriptMode: meta.requestedTranscriptMode,
    finalMessageCount: meta.finalMessageCount,
    note: [meta.note,unknownAllowanceNote(meta.budget),...(meta.withheldHostedTools?.length?[`hosted tools withheld this turn (Unknown tool price under a strict ceiling): ${meta.withheldHostedTools.join(', ')}`]:[]),...(meta.unresolvedDimensions??[])].filter(Boolean).join('; ') || undefined,
    budgetId: primaryBudget?.id,
    budgetCeilingUsd: primaryBudget?.ceilingUsd,
    budgets: refs.map(b => ({ id: b.id, ceilingUsd: b.ceilingUsd, reservedUsd: reservations.get(b.id) ?? 0 })),
    reservedUsd: primaryBudget ? (reservations.get(primaryBudget.id) ?? 0) : 0,
  });
  if (opts.delayMs) await new Promise(resolve => setTimeout(resolve, opts.delayMs));
  if (opts.fail) {
    release(meta, reservations);
    finishRequestTrace(row.id, 'failed', { confidence: 'unknown', source: 'deterministic synthetic failure' }, { error: 'Synthetic failure' });
    throw new Error('Synthetic failure');
  }
  reconcile(meta, reservations, usage);
  finishRequestTrace(row.id, 'ok', usage);
  await flushBudgetWrites();
  return { traceId: row.id, usage };
}
