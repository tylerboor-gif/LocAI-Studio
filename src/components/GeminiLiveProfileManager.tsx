import {geminiLiveRatesLabel} from '../utils/tai/geminiLiveProtocol';
import {useId,useState,useSyncExternalStore} from 'react';
import {readGeminiLiveProfiles,saveGeminiLiveFreeCredential,subscribeGeminiLiveProfiles,geminiLiveProfilesVersion} from '../utils/tai/geminiLiveProfiles';
import {geminiLiveTerms} from '../utils/exactPricing';
export function GeminiLiveProfileManager({onManagePaid}:{onManagePaid?:()=>void}) {
  const published=geminiLiveTerms('paid');
  useSyncExternalStore(subscribeGeminiLiveProfiles,geminiLiveProfilesVersion);
  const [key,setKey]=useState(''),[label,setLabel]=useState('TAI Live Free Tier'),[note,setNote]=useState('');const id=useId();
  const save=(remove=false)=>{try{saveGeminiLiveFreeCredential(remove?'':key,label);setKey('');setNote(remove?'Free credential removed; existing Paid key preserved.':'Dedicated Free credential saved locally. Existing Paid key preserved. No provider call was made.');}catch{setNote('Local credential update failed. No readiness is claimed.');}};
  return <section className="ph-card gemini-live-profiles" aria-label="Gemini Live accounts" data-gemini-live-accounts>
    <p className="hub-fine">TIA’s Test Lab · independent project credentials. Saving never starts a provider request.</p>
    <div className="gemini-live-profile-grid">{readGeminiLiveProfiles().map(p=><article className="gemini-live-profile" key={p.id} data-live-profile={p.id} data-tier={p.tier}>
      <header><h3>Gemini Live {p.tier==='free'?'Free':'Paid'}</h3><span className="locai-pill" data-credential-status>{p.credentialPresent?'Configured':'Not configured'}</span></header>
      <strong>{p.label}</strong><p className="hub-fine">{p.tier==='free'?'Dedicated Free project':'Existing Gemini connection'} · revision {p.revision}</p>
      <p className="hub-fine" data-key-used-by>{p.tier==='free'?'Used only by Gemini Live Free voice sessions. Gemini chats never use this key.':'This is the key every Gemini chat uses (Interact, Projects, Roundtable, Hub, Squad), and Gemini Live Paid. Keeping a Free key saved does not change that.'}</p>
      <dl><dt>Entitlement</dt><dd>{p.billingVerification}</dd><dt>Validation</dt><dd>{p.lastValidationAt?new Date(p.lastValidationAt).toLocaleString():'Not validated'}</dd><dt>Readiness</dt><dd>{p.modelEligibility}</dd></dl>
      <p className="hub-fine">{geminiLiveRatesLabel(p.tier)}</p><p className="hub-fine">{geminiLiveTerms(p.tier).privacy}</p>
      <p className="hub-fine">Microphone audio and content leave this Mac for Google only after explicit session approval. No Free-to-Paid fallback. Setup acceptance is not a reconciled invoice.</p>
      <details><summary>Validation &amp; quota provenance</summary><p className="hub-fine">{p.ownerQuotaEvidence}</p><p className="hub-fine">{p.validationProvenance}</p></details>
      {p.error&&<p role="alert">{p.error}</p>}
      {p.tier==='paid'?<div className="account-actions"><button type="button" className="btn" disabled={!onManagePaid} onClick={onManagePaid}>Manage existing Paid connection</button><p className="hub-fine">Save or remove the Paid key through the existing Connections controls. Other Gemini surfaces keep that same credential.</p></div>:<div className="gemini-live-intake"><h4>Dedicated Live Free credential intake</h4>
        <label htmlFor={`${id}-label`}>Profile label</label><input id={`${id}-label`} className="locai-input" value={label} onChange={e=>setLabel(e.target.value)} maxLength={100}/>
        <label htmlFor={`${id}-key`}>Free project API key</label><input id={`${id}-key`} className="locai-input" type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} placeholder="Dedicated Free project key"/>
        <div className="account-actions"><button className="btn btn-primary" disabled={!key.trim()} onClick={()=>save()}>Save Free profile</button><button className="btn" disabled={!p.credentialPresent} onClick={()=>save(true)}>Remove Free credential</button></div>
      </div>}
    </article>)}</div>
    <p role="status" className="hub-fine">{note}</p><details><summary>Local credential boundary &amp; published terms</summary><p className="hub-fine">Existing browser-local account storage and trusted loopback launcher. No secret values are displayed or exported; no independent entitlement/invoice API is claimed. <a href={published.source} target="_blank" rel="noreferrer">Published rates · {published.asOf}</a></p></details>
  </section>;
}
