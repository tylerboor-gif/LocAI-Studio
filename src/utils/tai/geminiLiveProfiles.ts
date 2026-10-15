/** Live-only credential namespace. The paid profile references the existing Gemini key without replacing it. */
import { getGeminiKey } from '../gemini';
export type GeminiLiveTier = 'free' | 'paid';
export interface GeminiLiveProfile {
  id: 'gemini-live-free' | 'gemini-existing-paid'; label: string; tier: GeminiLiveTier; revision: number;
  credentialPresent: boolean; billingVerification: 'owner-declared / unverified'; modelEligibility: 'published / credential-unverified' | 'setup-accepted';
  ownerQuotaEvidence:string;
  lastValidationAt: number | null; validationProvenance: string; error: string | null;
}
const PROFILE_KEY = 'locai:gemini:live-profiles:v1', FREE_KEY = 'locai:gemini:live-free-key:v1';
const listeners = new Set<() => void>(); let version = 0;
export const subscribeGeminiLiveProfiles = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
export const geminiLiveProfilesVersion = () => version;
const publish = () => { version++; for (const f of listeners) f(); };
const defaults = (): GeminiLiveProfile[] => [
  { ownerQuotaEvidence:'Owner-reported Paid Tier 1 quotas: input TPM 150,000; RPM/RPD displayed Unlimited. Not a service or session guarantee.', id:'gemini-existing-paid',label:'Existing Gemini Paid Tier 1',tier:'paid',revision:0,credentialPresent:!!getGeminiKey(),billingVerification:'owner-declared / unverified',modelEligibility:'published / credential-unverified',lastValidationAt:null,validationProvenance:'Owner quota report: model listed, input TPM 150,000. Not a Live pass or entitlement API result.',error:null },
  { ownerQuotaEvidence:'Owner-reported Free project quotas: input TPM 65,000; RPM/RPD displayed Unlimited. Not a service or session guarantee.', id:'gemini-live-free',label:'TAI Live Free Tier',tier:'free',revision:0,credentialPresent:false,billingVerification:'owner-declared / unverified',modelEligibility:'published / credential-unverified',lastValidationAt:null,validationProvenance:'Owner quota report: Free project, model listed, input TPM 65,000. Not unlimited service or a Live pass.',error:null },
];
export function geminiLiveCredential(id: GeminiLiveProfile['id']): string | undefined {
  if (id === 'gemini-existing-paid') return getGeminiKey() || undefined;
  if (id !== 'gemini-live-free') return undefined;
  try { return localStorage.getItem(FREE_KEY) || undefined; } catch { return undefined; }
}
export function readGeminiLiveProfiles(): GeminiLiveProfile[] {
  let stored: GeminiLiveProfile[] = [];
  try { const r = JSON.parse(localStorage.getItem(PROFILE_KEY) ?? '[]'); if (Array.isArray(r)) stored = r; } catch { /* defaults, never another key */ }
  return defaults().map(d => {
    const s = stored.find(s => s.id === d.id && s.tier === d.tier);
    return { ...d, ...(s ? { label:String(s.label).slice(0,100),revision:Number.isSafeInteger(s.revision)?s.revision:0,
      lastValidationAt:typeof s.lastValidationAt==='number'?s.lastValidationAt:null,modelEligibility:s.modelEligibility==='setup-accepted'?'setup-accepted' as const:d.modelEligibility,
      validationProvenance:typeof s.validationProvenance==='string'?s.validationProvenance.slice(0,600):d.validationProvenance,error:typeof s.error==='string'?s.error.slice(0,300):null } : {}),
      credentialPresent:!!geminiLiveCredential(d.id) };
  });
}
export function saveGeminiLiveFreeCredential(key: string, label: string) {
  // Deliberate intake only. Storage failure blocks saving, never swaps in the paid key.
  const profiles = readGeminiLiveProfiles(); const p = profiles.find(p => p.id === 'gemini-live-free')!;
  if (key.trim()) localStorage.setItem(FREE_KEY,key.trim()); else localStorage.removeItem(FREE_KEY);
  Object.assign(p,{label:label.trim().slice(0,100)||'TAI Live Free Tier',revision:p.revision+1,lastValidationAt:null,modelEligibility:'published / credential-unverified',error:null,validationProvenance:'Owner-declared Free credential intake. Billing and Live compatibility not independently verified.'});
  localStorage.setItem(PROFILE_KEY,JSON.stringify(profiles)); publish();
}
export function recordGeminiLiveValidation(id: GeminiLiveProfile['id'], revision: number, error?: string) {
  const profiles=readGeminiLiveProfiles(),p=profiles.find(p=>p.id===id);
  if(!p||p.revision!==revision)return; // late old-key results do not validate a replacement key
  Object.assign(p,error?{error:'Live connection failed; inspect the session error. No fallback occurred.'}:{lastValidationAt:Date.now(),modelEligibility:'setup-accepted',error:null,
    validationProvenance:'Google Live setupComplete observed through this profile. Proves protocol/model connection acceptance, not billing tier, invoice or audio quality.'});
  try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profiles));publish();}catch{/* Session remains truthful even if metadata cannot persist. */}
}

// Existing Paid credential replacement invalidates metadata/approval without exposing key material.
let lastPaidCredential=getGeminiKey();
function credentialsChanged(){
  const credential=getGeminiKey();
  if(credential!==lastPaidCredential){lastPaidCredential=credential;
    const profiles=readGeminiLiveProfiles(),p=profiles.find(p=>p.tier==='paid')!;
    Object.assign(p,{revision:p.revision+1,lastValidationAt:null,modelEligibility:'published / credential-unverified',error:null,validationProvenance:'Existing Paid credential changed; new explicit approval and validation required.'});
    try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profiles));}catch{/* No connection is authorized by this notification. */}
  }
  publish();
}
globalThis.addEventListener?.('locai:gemini-credential-changed',credentialsChanged);
globalThis.addEventListener?.('storage',event=>{const key=(event as StorageEvent).key;if(key===null||[PROFILE_KEY,FREE_KEY,'grok-studio-gemini-key'].includes(key))credentialsChanged();});
