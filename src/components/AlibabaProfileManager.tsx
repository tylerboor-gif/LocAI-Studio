import { useEffect, useState } from 'react';
import { ALIBABA_REGIONS, ALIBABA_PROFILE_EVENT, readAlibabaProfiles, saveAlibabaProfile, activateAlibabaProfile, type AlibabaProfile } from '../utils/providerConnections';
import { fetchAlibabaCatalog } from '../utils/alibaba';
import { vaultInUse, vaultKeyFor } from '../utils/vaultClient';
import { keepInKeychain, ONE_ALIBABA_KEY } from '../utils/vaultMigration';
import { discoveries, pendingDiscoveries, OPEN_NEW_MODELS_EVENT } from '../utils/modelDiscovery';

export function AlibabaProfileManager() {
  const [profiles, setProfiles] = useState(readAlibabaProfiles);
  const [edit, setEdit] = useState<Partial<AlibabaProfile>>({ region: 'ap-northeast-1' });
  const [key, setKey] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [summary,setSummary]=useState<{at:number;count:number;known:number;supported:number;new:number;alerts:number}|null>(null);
  const [catalog, setCatalog] = useState<{label:string;host:string;status:number;raw:string}|null>(null);
  useEffect(() => { const refresh = () => setProfiles(readAlibabaProfiles()); window.addEventListener(ALIBABA_PROFILE_EVENT, refresh); return () => window.removeEventListener(ALIBABA_PROFILE_EVENT, refresh); }, []);
  const save = () => {
    /* v6.8.8.13 s3 (Gate B2): with his keys in the Mac's Keychain, the key of the profile in use goes there. LocAI Vault keeps one Alibaba key, so
       another profile's stays in this browser until that profile is the one in use. */
    const mine = edit.active || !profiles.length || profiles.some(p => p.active && p.profileId === edit.profileId), typed = key.trim(), toKeychain = !!typed && mine && (vaultInUse() || !!vaultKeyFor('alibaba'));
    try {
      saveAlibabaProfile({profileId: edit.profileId ?? `profile-${crypto.randomUUID()}`, label: edit.label?.trim() || 'Alibaba workspace', region: edit.region ?? '', workspaceId: edit.workspaceId ?? '', active: edit.active ?? false, billingPlan: edit.billingPlan}, toKeychain ? undefined : key || undefined);
      setKey(''); setEdit({region:'ap-northeast-1'}); setStatus('Profile saved locally. Keys and workspaces are provisioned in Alibaba’s console.');
      if (toKeychain) void keepInKeychain('alibaba', typed).then(where => setStatus(where === 'browser' ? `Profile saved. ${ONE_ALIBABA_KEY}` : 'Profile saved. Its key is in your Mac’s Keychain.'), e => setStatus(`Profile saved, but its key was not saved in your Mac’s Keychain: ${String((e as Error)?.message ?? e)}`));
    } catch (e) { setStatus(String(e instanceof Error ? e.message : e)); }
  };
  /* v6.8.8.5 session 4 (Gate D): the read itself is fetchAlibabaCatalog (alibaba.ts), shared with the scheduled check, so
     Inspect catalog and the four-hourly check read and record Alibaba's list the same way. */
  const inspect = async (p: AlibabaProfile, sweep: boolean) => {
    setBusy(true); if(sweep)setSummary(null);
    try {
      const r = await fetchAlibabaCatalog(p, { sweep });
      if (r.status === 0) { setStatus(`Catalog inspection unavailable: ${r.error}. No provisioning or model qualification occurred.`); return; }
      if (sweep) setCatalog({label:p.label,host:r.host,status:r.status,raw:r.raw});
      if (r.ok && sweep) {
        const ids=new Set(r.rows.map(row=>row.id)), reconciled=discoveries({includeDismissed:true}).filter(d=>d.provider==='alibaba'&&ids.has(d.model));
        setSummary({at:r.at,count:ids.size,known:reconciled.filter(d=>d.lifecycle!=='new').length,supported:reconciled.filter(d=>d.lifecycle==='supported').length,new:reconciled.filter(d=>d.lifecycle==='new').length,alerts:pendingDiscoveries().filter(d=>d.provider==='alibaba'&&ids.has(d.model)).length});
      }
      setStatus(`${r.ok ? 'Read-only catalog received' : 'Provider rejected the catalog read'} · HTTP ${r.status}. No models qualified.`);
    } finally { setBusy(false); }
  };
  return <section className="ph-card alibaba-profiles">
    <header><h3>Alibaba regional profiles</h3><span className="hub-fine">Local configuration · provider provisioning stays in Alibaba</span></header>
    {profiles.map(p => <div className="alibaba-profile-row" key={p.profileId}>
      <div><strong>{p.label}</strong><small>{p.region} · {p.workspaceId}<br/>{p.apiHost}</small><small>{p.lastValidated ? `${p.lastValidated.ok?'Validated':'Check failed'} · ${new Date(p.lastValidated.at).toLocaleString()}` : 'Not validated'}{p.lastModelSweep ? ` · Catalog inspected ${new Date(p.lastModelSweep).toLocaleString()}` : ''}</small></div>
      <div className="account-actions"><button className="btn" disabled={p.active} onClick={()=>activateAlibabaProfile(p.profileId)}>{p.active?'Active':'Use profile'}</button><button className="btn" onClick={()=>{setEdit(p);setKey('');}}>Edit</button><button className="btn" disabled={busy} onClick={()=>void inspect(p,false)}>Validate</button><button className="btn" disabled={busy} onClick={()=>void inspect(p,true)}>Inspect catalog</button></div>
    </div>)}
    {/* v6.7.9.1 reissue §5 — the model pull is the primary Account result: a compact status surface.
        Raw provider output is a secondary, collapsed diagnostic; profile editing stays separate below. */}
    {summary&&<section className="alibaba-catalog-summary account-status-card" data-catalog-summary aria-label="Catalog inspection result">
      <header className="account-status-head"><strong>Catalog inspected</strong><span className="hub-fine">Inspected {new Date(summary.at).toLocaleString()}</span></header>
      <dl className="account-status-metrics" data-catalog-metrics>
        <div><dt>Received</dt><dd data-metric="received">{summary.count}</dd></div>
        <div><dt>Supported</dt><dd data-metric="supported">{summary.supported}</dd></div>
        <div><dt>Known</dt><dd data-metric="known">{summary.known}</dd></div>
        <div><dt>New IDs</dt><dd data-metric="new">{summary.new}</dd></div>
      </dl>
      <p className="hub-fine">Discovery does not grant production support or qualification.</p>
      {summary.new>0&&summary.alerts>0&&<button type="button" className="btn btn-primary btn-sm" data-open-new-models onClick={()=>window.dispatchEvent(new Event(OPEN_NEW_MODELS_EVENT))}>Open New Models · {summary.alerts}</button>}
      {catalog && <details className="alibaba-catalog-response" data-raw-catalog><summary>Raw provider response · {catalog.label} · HTTP {catalog.status}</summary><small>{catalog.host}</small><pre data-profile-catalog>{catalog.raw}</pre></details>}
    </section>}
    {!summary && catalog && <details className="alibaba-catalog-response" data-raw-catalog><summary>Raw provider response · {catalog.label} · HTTP {catalog.status}</summary><small>{catalog.host}</small><pre data-profile-catalog>{catalog.raw}</pre></details>}
    <h4 className="account-subhead">Add or edit profile</h4>
    <div className="alibaba-profile-form">
      <input aria-label="Profile label" placeholder="Profile label" value={edit.label ?? ''} onChange={e=>setEdit(v=>({...v,label:e.target.value}))}/>
      <select aria-label="Alibaba region" value={edit.region} onChange={e=>setEdit(v=>({...v,region:e.target.value}))}>{ALIBABA_REGIONS.map(r=><option key={r.value} value={r.value}>{r.label} · {r.value}</option>)}</select>
      <input aria-label="Workspace ID" placeholder="Workspace ID" value={edit.workspaceId ?? ''} onChange={e=>setEdit(v=>({...v,workspaceId:e.target.value}))}/>
      <input type="password" autoComplete="off" aria-label="Profile API key" placeholder={edit.profileId?'Saved key retained · optional replacement':'API key for this region'} value={key} onChange={e=>setKey(e.target.value)}/>
      <button className="btn btn-primary" onClick={save}>{edit.profileId?'Save profile':'Add profile'}</button>
    </div>
    {status && <p role="status" className="hub-fine">{status}</p>}
  </section>;
}
