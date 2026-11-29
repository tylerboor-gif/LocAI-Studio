import {accountSpine,accountBoardKey} from '../components/accountSpine';
import {useState} from 'react';
import {BalancePresentation} from '../components/ProviderBalance';
import {WidgetBoard} from '../components/WidgetBoard';
import {providerOperatorWidgets} from '../components/ProviderOperatorWidgets';
import {SpendLedger} from '../components/SpendLedger';
import {ApiConsole} from '../components/ApiConsole';
import {WorkLogCard} from '../components/WorkLogPanel';
import {getKimiKey,fetchKimiBalance,type KimiBalance,type KimiCatalogResult} from '../utils/kimi';
interface Props {onCatalog?:(c:KimiCatalogResult)=>void;onKeyChange?:(k:string)=>void;spendTotal?:number;sessionSpend?:number;onResetSpend?:()=>void;onSetSpend?:(v:number)=>void;openaiKey?:string;onOpenConnections?:()=>void;}
export function KimiAccountPage({spendTotal=0,sessionSpend=0,onResetSpend,onSetSpend,onOpenConnections}:Props) {
 const key=getKimiKey();const [balance,setBalance]=useState<KimiBalance|null>(null);const [busy,setBusy]=useState(false);
 const refresh=async()=>{setBusy(true);try{const next=await fetchKimiBalance(key);setBalance(prev=>!next.ok&&prev?.available!=null?{...prev,ok:false,error:next.error}:next);}finally{setBusy(false);}};
 return <WidgetBoard storageKey={accountBoardKey('kimi')} widgets={accountSpine([
  ...providerOperatorWidgets('kimi',key,onOpenConnections),
  {id:'provider-balance',title:'Balance / Billing',defaultSpan:6,node:<BalancePresentation provider="kimi" source="Kimi Platform · api.moonshot.ai" entries={balance?.available!=null?[{currency:'USD',total:balance.available}]:[]} fetchedAt={balance?.fetchedAt} error={balance?.error} missing={!key?'Existing inference credential is missing':undefined} busy={busy} onRefresh={()=>void refresh()}/>},
  {id:'spend-ledger',title:'Provider spend',defaultSpan:6,node:<SpendLedger session={[{label:'Kimi',value:sessionSpend,tint:'#7867ba'}]} allTime={[{label:'Kimi',value:spendTotal,tint:'#7867ba',onSet:onSetSpend}]} onReset={onResetSpend} subtitle="LocAI recorded usage, separate from provider funds."/>},
  {id:'api-console',title:'API Console',defaultSpan:12,node:<ApiConsole provider="kimi" apiKey={key} proxyPrefix="/kimi" hostLabel="api.moonshot.ai"/>},
  {id:'work-log',title:'Activity / Request Trace',defaultSpan:6,node:<WorkLogCard provider="kimi"/>}
 ])}/>;
}
