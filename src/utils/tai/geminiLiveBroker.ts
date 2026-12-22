import {personaFor} from './persona';
import {BRAIN_MANIFESTS} from './brains/manifests';
import { inferenceFetch, settleInferenceResponse, flushBudgetWrites, detachInferenceResponse } from '../inferenceBroker';
import type { TaiAdapterConnectContext } from './voiceAdapter';
import type { GeminiLiveProfile } from './geminiLiveProfiles';
import { geminiLiveConsentProblem } from './geminiLiveConsent';
import { GEMINI_LIVE_MODEL } from '../../../scripts/gemini-live-wire.mjs';   // v6.8.8.10 s3 (A3)
export interface GeminiLiveToken { value:string;expiresAt:number;newSessionExpiresAt:number;setup:Record<string,unknown>; economicResponse?:Response;economicRequestId?:string }
export async function geminiLiveBrokerStatus(hasKey: boolean, fetchImpl: typeof fetch = fetch) {
  if(!hasKey)return{available:false,state:'credential-missing' as const,reason:'Configure this exact Live profile in Gemini Accounts. No other key is used.'};
  try{const r=await fetchImpl('/launcher/tai/gemini/broker-status',{headers:{'X-LocAI-Client':'locai-app'}});const b=await r.json();
    return r.ok&&b.kind==='broker'?{available:true,state:'ready' as const,reason:'Launcher and selected credential present; Google Live, billing entitlement and audio quality unverified.'}:{available:false,state:'launcher-offline' as const,reason:'Live broker unavailable'};
  }catch{return{available:false,state:'launcher-offline' as const,reason:'LocAI launcher unavailable; no provider call occurred.'};}
}
/** v6.8.8.10 s3 (Gate A3, B2): what the session is set up with beyond its persona and voice: the Live model, Live 1's
 *  thinking level, and the functions LocAI declares (only with his Tools in cloud voice sessions switch on). */
export interface GeminiLiveSessionSetup { model?: string; thinkingLevel?: string; tools?: ReadonlyArray<import('../../../scripts/tai-native/realtime-tools.d.mts').RealtimeToolDeclaration> }
export async function mintGeminiLiveToken(profile: GeminiLiveProfile, key:string, ctx:TaiAdapterConnectContext, resumeHandle:string, fetchImpl?:typeof fetch, activity:Record<string,string|number>={}, session:GeminiLiveSessionSetup={}):Promise<GeminiLiveToken> {
  const model=session.model??GEMINI_LIVE_MODEL;
  const c=ctx.consent;
  const problem=geminiLiveConsentProblem(c,{profileId:profile.id,tier:profile.tier});
  if(!ctx.sessionId||problem)throw new Error(`Gemini Live requires exact profile approval before minting${problem?`: ${problem}`:''}`);
  /* v6.8.4.1 R3 — Free carries no owner dollar authority. The broker still meters it (durable request, trace, receipt) under a
     system Free-tier record: Unknown confidence, $0 eligible rate, entitlement unverified — never an owner Unknown-spend approval. */
  const budget=profile.tier==='free'
    ?{id:`tai-live:${ctx.sessionId}`,ceilingUsd:0,mode:'advisory' as const,allowUnknownPricing:true,unknownApprovalSource:'free-tier-policy' as const}
    :{id:`tai-live:${ctx.sessionId}`,ceilingUsd:c!.budgetUsd!,mode:c!.budgetMode,allowUnknownPricing:c!.allowUnknownExposure};
  const init={method:'POST',headers:{'Content-Type':'application/json','X-LocAI-Client':'locai-app'},body:JSON.stringify({purpose:'tai-gemini-live',profileId:profile.id,tier:profile.tier,apiKey:key,
    audioEgressConsent:true,persona:personaFor(BRAIN_MANIFESTS['gemini-live'],ctx.behavior?.text).text,resumeHandle,voiceName:ctx.voiceId??'',capMs:c!.capMs,...(Object.keys(activity).length?{activity}:{}),model,...(session.thinkingLevel?{thinkingLevel:session.thinkingLevel}:{}),...(session.tools?.length?{tools:session.tools}:{})}),signal:ctx.signal};
  // Tests can inject the broker transport. Production always uses canonical admission/trace/settlement.
  const r=fetchImpl?await fetchImpl('/launcher/tai/gemini/auth-token',init):await inferenceFetch({actionId:ctx.sessionId,surface:'test-lab',provider:'gemini',model,
    endpoint:'google-live-websocket',kind:'other',stage:'voice-session',budget,
    estimatedCostUsd:null,unknownBase:profile.tier==='free',strictBoundUnproven:true,unresolvedDimensions:['Live session token bill and current Free entitlement are not independently bounded/verified'],
    note:`${profile.id} · ${model} · ${profile.tier} owner-declared · ${session.tools?.length?`${session.tools.length} LocAI tools declared`:'tools off'} · explicit audio egress; duration is not invoice ceiling`},'/launcher/tai/gemini/auth-token',init);
  const body=await r.json().catch(()=>null);
  if(!r.ok||!body||body.kind!=='ok'||typeof body.value!=='string'||!Number.isFinite(body.expiresAt)||!Number.isFinite(body.newSessionExpiresAt)||body.profileId!==profile.id||body.tier!==profile.tier||!body.setup){
    if(!fetchImpl)settleInferenceResponse(r,{confidence:'unknown',source:'Live authentication failed; no fallback. Billing outcome not established.'},{status:'failed'});
    throw new Error(`Gemini Live authentication unavailable${r.ok?'':` (HTTP ${r.status})`}. No fallback.`);
  }
  return{value:body.value,expiresAt:body.expiresAt,newSessionExpiresAt:body.newSessionExpiresAt,setup:body.setup,...(!fetchImpl?{economicResponse:r,economicRequestId:detachInferenceResponse(r)?.economicRequestId}:{})};
}
export async function markGeminiLiveActive(token:GeminiLiveToken) {
  if(!token.economicResponse)return;
  settleInferenceResponse(token.economicResponse,{confidence:'unknown',source:'Approved Live connection attempted. Session usage and billing remain unresolved until independently verified; no invoice ceiling inferred.'},{status:'unknown'});
  await flushBudgetWrites();
}
export async function settleGeminiLiveToken(token:GeminiLiveToken|null, profile:GeminiLiveProfile, observations:number, disconnectedBeforeSocket:boolean) {
  if(!token?.economicResponse)return;
  const usage=disconnectedBeforeSocket?{usd:0,confidence:'derived' as const,source:'Ephemeral credential minted but no Live socket was opened; no model input or output sent.'}:
    {confidence:'unknown' as const,pricingAsOf:'2026-10-14',source:`${profile.id}: ${observations} provider usage observations retained. Session aggregation/invoice completeness and billing entitlement are unverified; no duration-to-token estimate. Tools off.`};
  settleInferenceResponse(token.economicResponse,usage,{status:disconnectedBeforeSocket?'ok':'unknown'});await flushBudgetWrites();
}
