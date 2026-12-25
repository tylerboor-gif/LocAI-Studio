import {BillingReconciliation} from './ProviderFinance';
import {profileFor} from '../utils/modelProfile';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ProviderKey } from '../types';
import { modelRoster, subscribeRoster } from '../utils/hubRoster';
import {subscribePrices,getPriceVersion} from '../utils/pricingRegistry';
import { exactTextPrice, exactCreativePrice } from '../utils/exactPricing';
import { executionEnvironments } from '../utils/executionEnvironment';
import { executionReadiness } from '../utils/executionReadiness';
import { vaultMarkOf } from '../utils/vaultClient';
import type { WidgetDef } from './WidgetBoard';
import {AccountSection,AccountModelRow,AccountDiagnostics} from './AccountSection';
import {discoveries,subscribeDiscoveries} from '../utils/modelDiscovery';

export function ProviderConnectionReadiness({provider,apiKey,onOpenConnections}:{provider:ProviderKey;apiKey:string;onOpenConnections?:()=>void}) {
  const [,refresh]=useState(0);useEffect(()=>subscribeRoster(()=>refresh(n=>n+1)),[]);
  const models=modelRoster().filter(m=>m.provider===provider&&m.status==='selectable');
  const environments=[...new Map(models.flatMap(m=>executionEnvironments(provider,m.model,'hub').map(e=>[e.id,{env:e,model:m.model}] as const))).values()];
  return <AccountSection data-provider-readiness={provider} title="Connection & readiness" summary={<>{apiKey?`Inference credential saved in ${vaultMarkOf(apiKey)?'your Mac’s Keychain':'this browser'}`:'Connect an inference credential in Accounts → Connections'}. Live provider authority is unverified.</>} actions={<>{onOpenConnections&&<button className="ph-link" onClick={onOpenConnections}>Manage connection</button>}{provider==='openai'&&<a className="ph-link" href="https://platform.openai.com/" target="_blank" rel="noopener noreferrer">Open OpenAI console ↗</a>}</>}>{environments.map(({env,model})=>{const r=executionReadiness(provider,model,{environmentId:env.id}, {},!!apiKey);return <div key={env.id} data-execution-readiness={r.state}><AccountDiagnostics summary={`${env.label} · ${r.label}`}><p className="hub-fine">{r.detail}</p>{env.id==='openai-shell'&&<p className="hub-fine">Network destinations must also be allowed by your OpenAI organization admin. LocAI cannot inspect that organization allowlist.</p>}</AccountDiagnostics></div>;})}</AccountSection>;
}
export function ProviderModelsPricing({provider}:{provider:ProviderKey}) {
  useSyncExternalStore(subscribePrices,getPriceVersion,getPriceVersion);
  const [,refresh]=useState(0);useEffect(()=>subscribeRoster(()=>refresh(n=>n+1)),[]);
  const models=modelRoster().filter(m=>m.provider===provider);
  return <AccountSection data-provider-models={provider} title="Models · capabilities · pricing" summary="Curated LocAI support, separate from provider availability and API price discovery.">{models.map(m=>{const price=exactTextPrice(provider,m.model),creative=exactCreativePrice(provider,m.model);return <AccountModelRow key={m.model} name={m.model} detail={<>{m.status} · {m.kinds.join(' / ')} · function tools {String(profileFor(provider,m.model)?.tools.functionCalling??'unknown')}</>} metadata={price?`$${price.input} / $${price.output} per 1M input / output`:creative.status==='exact'?creative.points.map(p=>`${p.label} $${p.usd}`).join(' · '):'Unknown'}/>;})}</AccountSection>;
}
export function ProviderCatalogDiagnostics({provider}:{provider:ProviderKey}) {
 const [,refresh]=useState(0);useEffect(()=>subscribeDiscoveries(()=>refresh(n=>n+1)),[]);
 const rows=discoveries().filter(d=>d.provider===provider),last=rows.reduce((n,d)=>Math.max(n,d.lastSeenAt),0);
 return <AccountSection title="Catalog diagnostics" summary={rows.length?`${rows.length} raw catalog discoveries retained · last seen ${new Date(last).toLocaleString()}`:'No raw catalog discoveries retained. Read the provider catalog in API Console to inspect availability.'}><AccountDiagnostics summary="Discovery and support authority"><p className="hub-fine">Raw listings do not grant LocAI support, execution entitlement or pricing. Models above show the curated registry; unavailable facts remain Unknown.</p>{rows.map(d=><AccountModelRow key={d.model} name={d.model} detail={d.state} metadata={new Date(d.lastSeenAt).toLocaleString()}/>)}</AccountDiagnostics></AccountSection>;
}
export function providerOperatorWidgets(provider:ProviderKey,apiKey:string,onOpenConnections?:()=>void):WidgetDef[] {
  return [{id:'billing-reconciliation',title:'Billing & reconciliation',defaultSpan:6,node:<BillingReconciliation provider={provider}/>},{id:'connection-readiness',title:'Connection & readiness',defaultSpan:6,node:<ProviderConnectionReadiness {...{provider,apiKey,onOpenConnections}}/>},{id:'provider-models-pricing',title:'Models / capabilities / pricing',defaultSpan:6,node:<ProviderModelsPricing provider={provider}/>},...(provider==='anthropic'?[]:[{id:'provider-diagnostics',title:'Catalog diagnostics',defaultSpan:6,node:<ProviderCatalogDiagnostics provider={provider}/> }])];
}
