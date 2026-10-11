import { useEffect, useState } from 'react';
import { ALIBABA_REGIONS, ALIBABA_PROFILE_EVENT, readAlibabaProfiles, saveAlibabaProfile, activateAlibabaProfile, recordAlibabaProfileValidation, recordAlibabaProfileSweep, alibabaDeployment, type AlibabaProfile } from '../utils/providerConnections';
import { consoleRequest, normalizeConsoleCatalog, nextConsolePage, type ConsolePage } from '../utils/providerConsole';
import { recordRawCatalog, discoveries, pendingDiscoveries, OPEN_NEW_MODELS_EVENT } from '../utils/modelDiscovery';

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
    try {
      saveAlibabaProfile({profileId: edit.profileId ?? `profile-${crypto.randomUUID()}`, label: edit.label?.trim() || 'Alibaba workspace', region: edit.region ?? '', workspaceId: edit.workspaceId ?? '', active: edit.active ?? false, billingPlan: edit.billingPlan}, key || undefined);
      setKey(''); setEdit({region:'ap-northeast-1'}); setStatus('Profile saved locally. Keys and workspaces are provisioned in Alibaba’s console.');
    } catch (e) { setStatus(String(e instanceof Error ? e.message : e)); }
  };
  const inspect = async (p: AlibabaProfile, sweep: boolean) => {
    setBusy(true); if(sweep)setSummary(null); const at = Date.now();
    try {
      const deployment = alibabaDeployment({region:p.region,workspaceId:p.workspaceId})!;
      const pages:string[]=[], rows:ReturnType<typeof normalizeConsoleCatalog>=[], cursors=new Set<string>();let page:ConsolePage|undefined;
      let res:Response;let payload:unknown;
      do {
        const req=consoleRequest('alibaba','/api/v1/models',localStorage.getItem(p.keyRef)??'',deployment.baseUrl,page);
        res=await fetch(req.url,req.init);const rawPage=await res.text();pages.push(rawPage);
        if(!res.ok)break;
        payload=JSON.parse(rawPage);if(sweep)rows.push(...normalizeConsoleCatalog(payload));
        page=sweep?nextConsolePage('alibaba','/api/v1/models',payload):undefined;
        if(page){const cursor=JSON.stringify(page);if(cursors.has(cursor)||pages.length>=100)throw new Error('Catalog continuation repeated or exceeded the safe page limit.');cursors.add(cursor);}
      } while(page);
      const raw=pages.join('\n\n');
      if (sweep) setCatalog({label:p.label,host:deployment.host,status:res.status,raw});
      recordAlibabaProfileValidation(p.profileId,{at,ok:res.ok,detail:`GET /api/v1/models · HTTP ${res.status} · ${deployment.host}`,resolved:{profileId:p.profileId,region:p.region,workspace:p.workspaceId,host:deployment.host}});
      if (res.ok && sweep) {
        recordRawCatalog('alibaba',rows,{account:`${p.profileId} · ${p.region} · ${p.workspaceId}`,endpoint:`${deployment.host}/api/v1/models`,now:at});
        recordAlibabaProfileSweep(p.profileId);
        const ids=new Set(rows.map(r=>r.id)), reconciled=discoveries({includeDismissed:true}).filter(d=>d.provider==='alibaba'&&ids.has(d.model));
        setSummary({at,count:ids.size,known:reconciled.filter(d=>d.lifecycle!=='new').length,supported:reconciled.filter(d=>d.lifecycle==='supported').length,new:reconciled.filter(d=>d.lifecycle==='new').length,alerts:pendingDiscoveries().filter(d=>d.provider==='alibaba'&&ids.has(d.model)).length});
      }
      setStatus(`${res.ok ? 'Read-only catalog received' : 'Provider rejected the catalog read'} · HTTP ${res.status}. No models qualified.`);
    } catch(e) { const detail=e instanceof Error?e.message:String(e);recordAlibabaProfileValidation(p.profileId,{at,ok:false,detail});setStatus(`Catalog inspection unavailable: ${detail}. No provisioning or model qualification occurred.`); }
    finally { setBusy(false); }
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
