import {AccountSection} from './AccountSection';
import {useState,useEffect} from 'react';
import {saveFinanceSnapshot} from '../utils/providerFinance';
import {fetchDeepSeekBalance,type ProviderBalance as Balance} from '../utils/providerBalance';
export function BalancePresentation({source,provider,entries=[],fetchedAt,error,missing,busy,onRefresh,unsupported,available,description}:{source:string;provider?:string;entries?:Balance['entries'];fetchedAt?:number;error?:string;missing?:string;busy?:boolean;onRefresh?:()=>void;unsupported?:string;available?:boolean;description?:React.ReactNode}) {
  const usd=entries.find(e=>e.currency==='USD')?.total;
  useEffect(()=>{if(provider&&fetchedAt&&!error&&!unsupported&&usd!=null&&Number.isFinite(usd))saveFinanceSnapshot({id:`api-funds:${provider}:${fetchedAt}`,provider,kind:'funds',source:'provider-api',amountUsd:usd,capturedAt:fetchedAt,note:source});},[provider,fetchedAt,error,unsupported,usd,source]);
  const stale=!!fetchedAt&&(!!error||Date.now()-fetchedAt>5*60000);
  return <AccountSection className="provider-balance" data-provider-balance={source} title="Available balance" actions={onRefresh&&<button className="ph-link" disabled={busy||!!missing} onClick={onRefresh}>{busy?'Refreshing…':'Refresh balance'}</button>}>
    
    {unsupported?<div className="balance-value"><strong>Unavailable</strong><span className="balance-detail">{unsupported} · use provider console</span></div>:entries.length?entries.map((e,i)=><div className="balance-value" key={i}><strong>{error?'Unknown':`${e.currency} ${e.total.toFixed(2)}`}</strong>{error&&<span className="balance-detail">Last known {e.currency} {e.total.toFixed(2)} · stale</span>}{e.granted!=null&&<span className="balance-detail">Granted {e.granted.toFixed(2)} · Topped up {e.toppedUp?.toFixed(2)}</span>}</div>):<div className="balance-value"><strong>Unknown</strong><span className="balance-detail">{missing??'Not fetched'}</span></div>}
    {available===false&&<p>Provider reports account funds unavailable.</p>}
    <dl className="account-metadata balance-metadata"><div><dt>Source</dt><dd>{source}</dd></div><div><dt>Last refreshed</dt><dd>{fetchedAt?new Date(fetchedAt).toLocaleString():'Never'}{stale?' · Stale — refresh required':''}</dd></div></dl>
    {description&&<div className="balance-description">{description}</div>}
    {error&&<p role="status">Balance fetch error: {error}. Inference connection is unchanged.</p>}
  </AccountSection>;
}
export function DeepSeekBalance({apiKey}:{apiKey:string}) {
  const [balance,setBalance]=useState<Balance>();const[busy,setBusy]=useState(false);
  const refresh=async()=>{setBusy(true);const next=await fetchDeepSeekBalance(apiKey);setBalance(prev=>next.error&&prev?{...prev,error:next.error}:next);setBusy(false);};
  return <BalancePresentation provider="deepseek" source="DeepSeek Platform" entries={balance?.entries} available={balance?.available} fetchedAt={balance?.fetchedAt} error={balance?.error} missing={!apiKey?'Existing inference credential is missing':undefined} busy={busy} onRefresh={()=>void refresh()}/>;
}
