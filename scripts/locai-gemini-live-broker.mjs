import { guardRequest, readBoundedJson } from './locai-local-services.mjs';
import { geminiLiveSetup } from './gemini-live-wire.mjs';
import { ZERO_EGRESS_CODE } from './zero-egress.mjs';

/** Separate profiles, no env/default-key fallback. Long keys are used once through loopback, never returned. */
export function createGeminiLiveBroker({ fetchImpl = fetch, now = () => Date.now(), egress = () => null } = {}) {
  const lastMint = new Map();
  async function handle(url, req, json) {
    if (!url.pathname.startsWith('/tai/gemini/')) return false;
    const probe = url.pathname === '/tai/gemini/broker-status';
    const guard = guardRequest(req,{mutating:!probe});
    if (!guard.ok) { json(guard.code,{kind:'broker',error:guard.error}); return true; }
    if (probe) { json(200,{kind:'broker',reachable:true,credentialSource:'selected-loopback-profile-only',providerContacted:false}); return true; }
    if (url.pathname !== '/tai/gemini/auth-token') { json(404,{kind:'broker',error:'Unknown Gemini Live route'}); return true; }
    const {body,error} = await readBoundedJson(req,32*1024);
    if (error || !body || body.purpose !== 'tai-gemini-live' || !['gemini-live-free','gemini-existing-paid'].includes(body.profileId)
      || body.tier !== (body.profileId === 'gemini-live-free' ? 'free' : 'paid') || body.audioEgressConsent !== true
      || Object.keys(body).some(k=>!['purpose','profileId','tier','apiKey','audioEgressConsent','persona','resumeHandle','capMs','voiceName','activity','model','thinkingLevel','tools'].includes(k))
      || typeof body.persona !== 'string' || !body.persona.trim()
      || typeof body.apiKey !== 'string' || !body.apiKey.trim() || body.apiKey.length > 4096 || /[\r\n]/.test(body.apiKey)
      || !Number.isFinite(body.capMs) || body.capMs <= 0 || body.capMs > 5*60000) {
      json(422,{kind:'broker',error:'An explicitly approved, bounded Live session and its exact selected profile credential are required. No fallback.'}); return true;
    }
    const why = await egress(); if (why) { json(403,{kind:'broker',code:ZERO_EGRESS_CODE,error:`${why} No Gemini voice session was started.`}); return true; }   // v6.8.8.13 s1 (Gate 0.3)
    if (now()-(lastMint.get(body.profileId)??-Infinity)<3000) { json(429,{kind:'broker',error:'One token per selected profile per 3 seconds.'}); return true; }
    let setup;
    try { setup=geminiLiveSetup({persona:body.persona,resumeHandle:body.resumeHandle??'',voiceName:body.voiceName??'',activity:body.activity??{},model:body.model??undefined,thinkingLevel:body.thinkingLevel??'',tools:body.tools??[]}); }   // v6.8.8.10 s3: the model from GEMINI_LIVE_MODELS only; thinking and tools as the wire allows them
    catch { json(422,{kind:'broker',error:'Invalid Live setup'}); return true; }
    const expiresAt=now()+body.capMs+60000,newSessionExpiresAt=now()+60000;
    lastMint.set(body.profileId,now());
    let res;
    try { res=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
      method:'POST',headers:{'x-goog-api-key':body.apiKey.trim(),'Content-Type':'application/json'},redirect:'error',
      body:JSON.stringify({uses:1,expireTime:new Date(expiresAt).toISOString(),newSessionExpireTime:new Date(newSessionExpiresAt).toISOString(),bidiGenerateContentSetup:setup}),
      signal:AbortSignal.timeout(15000),
    }); } catch { json(502,{kind:'transport',error:'Google token endpoint could not be reached. No alternative credential/provider was used.'}); return true; }
    if (!res.ok) { json(res.status,{kind:'upstream',upstreamStatus:res.status,error:`Google refused Live authentication (HTTP ${res.status}). Billing/audio readiness not proven; no fallback.`}); return true; }
    const raw=await res.json().catch(()=>null);
    // expireTime is input-only in the API reference; retain the requested expiry, not a fabricated response field.
    if (!raw || typeof raw.name !== 'string' || !raw.name || raw.name.length > 8192) { json(502,{kind:'malformed',error:'Google returned no valid ephemeral token name.'}); return true; }
    json(200,{kind:'ok',value:raw.name,expiresAt,newSessionExpiresAt,setup,profileId:body.profileId,tier:body.tier,entitlement:'unverified'});
    return true;
  }
  return {handle};
}
