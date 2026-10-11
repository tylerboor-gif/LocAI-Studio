import {AccountSection} from './AccountSection';
import { useEffect, useState } from 'react';
import type { ProviderKey } from '../types';
import { PROVIDER_CONSOLES, consoleRequest, nextConsolePage, type ConsolePage } from '../utils/providerConsole';
import { ingestProviderApiPricing } from '../utils/pricingRegistry';
export function ApiConsole({apiKey,provider='xai',proxyPrefix,hostLabel}:{apiKey:string;provider?:ProviderKey;proxyPrefix?:string;hostLabel?:string}) {
  const config=PROVIDER_CONSOLES[provider];
  const [path,setPath]=useState(config.presets[0]?.path??'');
  const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
  const [pages,setPages]=useState<string[]>([]),[next,setNext]=useState<ConsolePage>();
  const [expanded,setExpanded]=useState(false),[append,setAppend]=useState(true),[at,setAt]=useState<number>();
  useEffect(()=>{setPath(config.presets[0]?.path??'');setPages([]);setNext(undefined);setStatus('');setAt(undefined);},[provider,proxyPrefix]);
  async function send(page?:ConsolePage) {
    let request:ReturnType<typeof consoleRequest>;
    try {request=consoleRequest(provider,path,apiKey,proxyPrefix,page);}catch(e){setStatus(e instanceof Error?e.message:'Invalid provider path');return;}
    setBusy(true);setStatus('');
    try {
      const res=await fetch(request.url,request.init);const raw=await res.text();
      setStatus(`${res.status} ${res.statusText}`);setAt(Date.now());
      setPages(prior=>page&&append?[...prior,raw]:[raw]);setNext(undefined);
      try { const parsed:unknown=JSON.parse(raw);if(res.ok){ingestProviderApiPricing(provider,path,parsed);setNext(nextConsolePage(provider,path,parsed));} }catch { /* Preserve complete non-JSON responses. */ }
    }catch(e){setStatus(`Request unavailable: ${e instanceof Error?e.message:String(e)}`);}finally{setBusy(false);}
  }
  const raw=pages.join('\n\n');
  const download=()=>{const a=document.createElement('a');const url=URL.createObjectURL(new Blob([raw],{type:'text/plain'}));a.href=url;a.download=`${provider}-raw-catalog.txt`;a.click();setTimeout(()=>URL.revokeObjectURL(url),0);};
  return <AccountSection className="api-console" title="API Console" summary={<>Read-only provider metadata · {hostLabel??config.label}. Availability does not qualify a model for LocAI.</>}>
    {config.note&&<p className="hub-fine">{config.note}</p>}
    <div className="account-actions console-request">
      <select aria-label="Read-only preset" value={config.presets.some(p=>p.path===path)?path:''} onChange={e=>{setPath(e.target.value);setNext(undefined);}}><option value="">Documented path…</option>{config.presets.map(p=><option key={p.path} value={p.path}>{p.label}</option>)}</select>
      <input aria-label="Provider GET path" value={path} onChange={e=>{setPath(e.target.value);setNext(undefined);}} onKeyDown={e=>{if(e.key==='Enter')void send();}} placeholder={config.presets[0]?.path??'Documented read-only path'} spellCheck={false}/>
      <button className="btn btn-primary" disabled={busy||!path.trim()} onClick={()=>void send()}>{busy?'Reading…':'Send'}</button>
    </div>
    {status&&<p className="hub-fine" role="status">{status}{at?` · ${new Date(at).toLocaleString()}`:''}</p>}
    {!!pages.length&&<>
      <div className="account-actions console-response-actions"><span className="hub-fine">{new TextEncoder().encode(raw).length.toLocaleString()} bytes · {pages.length} page{pages.length===1?'':'s'}</span>
        <button className="btn" onClick={()=>setExpanded(v=>!v)}>{expanded?'Compact':'Expand'}</button><button className="btn" onClick={()=>void navigator.clipboard.writeText(raw).catch(()=>setStatus('Copy unavailable; download the full raw response.'))}>Copy raw</button><button className="btn" onClick={download}>Download raw</button>
        {next&&<><select aria-label="Page display mode" value={append?'append':'replace'} onChange={e=>setAppend(e.target.value==='append')}><option value="append">Append page</option><option value="replace">Replace page</option></select><button className="btn" disabled={busy} onClick={()=>void send(next)}>Next page</button></>}
      </div>
      <pre className={`console-raw ${expanded?'expanded':''}`}>{raw}</pre>
    </>}
  </AccountSection>;
}
