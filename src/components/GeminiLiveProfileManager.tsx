import { geminiLiveRatesLabel } from "../utils/tai/geminiLiveProtocol";
import { useState, useSyncExternalStore } from 'react';
import { readGeminiLiveProfiles, saveGeminiLiveFreeCredential, subscribeGeminiLiveProfiles, geminiLiveProfilesVersion } from '../utils/tai/geminiLiveProfiles';
import { GEMINI_LIVE_PRICING } from '../data/geminiPricing';
export function GeminiLiveProfileManager() {
  useSyncExternalStore(subscribeGeminiLiveProfiles,geminiLiveProfilesVersion);
  const [key,setKey]=useState(''),[label,setLabel]=useState('TAI Live Free Tier'),[note,setNote]=useState('');
  return <section aria-label="Gemini Live accounts" data-gemini-live-accounts>
    <p>TAI Test Lab only · Gemini 3.8 Live. Two independent credentials; selecting Free never changes other Gemini surfaces. No key values are shown here.</p>
    {readGeminiLiveProfiles().map(p=><article className="gp-card" key={p.id} data-live-profile={p.id}><h3>{p.label}</h3>
      <dl><dt>Tier</dt><dd>{p.tier} · {p.billingVerification}</dd><dt>Credential</dt><dd>{p.credentialPresent?'Configured':'Missing'}</dd><dt>Readiness / eligibility</dt><dd>{p.modelEligibility}; launcher is checked when selected in TAI.</dd><dt>Last validation</dt><dd>{p.lastValidationAt?new Date(p.lastValidationAt).toLocaleString():'No successful Live validation recorded'}</dd></dl>
      <p>{p.ownerQuotaEvidence}</p><p>{p.validationProvenance}</p><p>{p.tier==='free'?`Eligible Free model input/output: $0. ${GEMINI_LIVE_PRICING.freePrivacy} Entitlement and actual billing remain unverified.`:`${geminiLiveRatesLabel()} ${GEMINI_LIVE_PRICING.paidPrivacy}`}</p>
      <p>Microphone/content leave this Mac for Google. Explicit session approval required. No Free-to-Paid fallback. Owner quota screenshots are configuration evidence, not unlimited service.</p>{p.error&&<p role="alert">{p.error}</p>}
    </article>)}
    <div className="gp-card"><h3>Dedicated Live Free credential intake</h3><label>Profile label<input value={label} onChange={e=>setLabel(e.target.value)} maxLength={100}/></label>
      <label>Free project API key<input type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} placeholder="Enter the dedicated Free project's key"/></label>
      <button className="locai-pill" disabled={!key.trim()} onClick={()=>{try{saveGeminiLiveFreeCredential(key,label);setKey('');setNote('Dedicated Free credential saved locally. Existing Paid key preserved. No provider call was made.');}catch{setNote('Credential could not be saved. No readiness is claimed.');}}}>Save Free profile</button>
      <button className="locai-pill" onClick={()=>{try{saveGeminiLiveFreeCredential('',label);setKey('');setNote('Free credential removed; existing Paid key preserved.');}catch{setNote('Removal failed.');}}}>Remove Free credential</button><p role="status">{note}</p>
    </div><p className="hub-fine">Credentials use LocAI's existing browser-local account boundary and the trusted loopback launcher for token minting. Long-lived keys never enter Live WebSocket URLs, transcripts or receipts. No independent billing API exists in this flow. <a href={GEMINI_LIVE_PRICING.source} target="_blank" rel="noreferrer">Published rates · {GEMINI_LIVE_PRICING.asOf}</a></p>
  </section>;
}
