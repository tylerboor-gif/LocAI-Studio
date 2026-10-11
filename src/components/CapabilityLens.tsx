import {useMemo,useState} from 'react';
import {queryModelCapabilities,type CapabilityQuery} from '../utils/capabilityQuery';
import type {ProviderConnection} from '../utils/providerConnections';
import type {CloudProviderId} from '../globalNavigation';
const fact=(v:unknown)=>v===true?'True':v===false?'False':'Unknown';
function Facts({values}:{values:Record<string,unknown>}) {
 return <dl className="capability-facts">{Object.entries(values).map(([key,value])=><div key={key}><dt>{key}</dt><dd data-capability-truth={fact(value).toLowerCase()}>{fact(value)}</dd></div>)}</dl>;
}
export function CapabilityLens({candidates,connections,onClose}:{candidates:Array<{provider:CloudProviderId;id:string;label?:string}>;connections:ProviderConnection[];onClose:()=>void}) {
 const [query,setQuery]=useState<CapabilityQuery>({surface:'hub'}),[picked,setPicked]=useState('');
 const rows=useMemo(()=>queryModelCapabilities(query,{candidates,connections}),[query,candidates,connections]);
 const selected=rows.find(r=>`${r.provider}:${r.id}`===picked)??rows[0];
 return <aside className="capability-lens pane-glass" aria-label="Capability lens" data-capability-lens>
  <header><div><h3>Capability Lens</h3><p className="capability-purpose">Find an exact model for the inputs, tools and execution your work needs.</p></div><button className="btn btn-ghost" onClick={onClose}>Models & Roles</button></header>
  <div className="capability-query" role="search" aria-label="Capability filters">
   <input aria-label="Search capabilities" placeholder="Exact model or provider" value={query.search??''} onChange={e=>setQuery({...query,search:e.target.value})}/>
   <label>Surface<select value={query.surface} onChange={e=>setQuery({...query,surface:e.target.value as CapabilityQuery['surface']})}><option value="hub">Hub worker</option><option value="interact">Interact</option><option value="generate">Generate</option></select></label>
   <label>Input<select value={query.modality??''} onChange={e=>setQuery({...query,modality:e.target.value as CapabilityQuery['modality']||undefined})}><option value="">Any input</option>{['text','image','audio','video','file'].map(k=><option key={k}>{k}</option>)}</select></label>
   <label>Tool<select value={query.tool??''} onChange={e=>setQuery({...query,tool:e.target.value as CapabilityQuery['tool']||undefined})}><option value="">Any tool</option>{['functionCalling','structuredOutput','streaming','contextCache','hostedWebSearch'].map(k=><option key={k}>{k}</option>)}</select></label>
   <label className="capability-toggle"><input type="checkbox" checked={!!query.execution?.node} onChange={e=>setQuery({...query,execution:e.target.checked?{node:true,packageInstall:true}:undefined})}/>Node + package install</label>
   <label className="capability-toggle"><input type="checkbox" checked={!!query.eligibleOnly} onChange={e=>setQuery({...query,eligibleOnly:e.target.checked})}/>Eligible only</label>
  </div>
  <div className="capability-results">
   <div className="capability-list"><div className="capability-list-heading">{rows.length} matching models <small>Read-only registry</small></div><nav aria-label="Capability results">{rows.map(r=><button key={`${r.provider}:${r.id}`} aria-pressed={selected===r} onClick={()=>setPicked(`${r.provider}:${r.id}`)}><strong>{r.label??r.id}</strong><small>{r.provider} · {r.lifecycle??'Unknown lifecycle'}</small><span className={`capability-eligibility ${r.eligible?'is-eligible':''}`}>{r.eligible?'Eligible for selected requirements':'Requirements unmet'}</span></button>)}{!rows.length&&<p className="hub-empty">No exact profiles satisfy these filters. Broaden the requirements to inspect limitations.</p>}</nav></div>
   {selected&&<section className="capability-sheet" aria-label="Selected model capabilities" data-capability-model={selected.id}>
    <header><small>{selected.provider} · {selected.lifecycle??'Unknown lifecycle'}</small><h4>{selected.label??selected.id}</h4><code>{selected.id}</code><p>{selected.region??'Provider-global / region unspecified'}</p></header>
    <div className="capability-detail-grid">
     <section data-capability-provider><h5>Provider capability facts</h5><h6>Inputs</h6><Facts values={Object.fromEntries(['text','image','audio','video','file'].map(k=>[k,(selected.providerFacts.input as Record<string,unknown>|undefined)?.[k]]))}/><h6>Tools</h6><Facts values={Object.fromEntries(['functionCalling','structuredOutput','streaming','contextCache','hostedWebSearch'].map(k=>[k,(selected.providerFacts.tools as Record<string,unknown>|undefined)?.[k]]))}/></section>
     <section data-capability-adapter><h5>LocAI adapter support</h5><Facts values={{Streaming:selected.adapter.transport?.streaming,Cancellable:selected.adapter.transport?.cancellable}}/><dl><div><dt>Workspace writes</dt><dd>{selected.adapter.workspaceWrite.value}</dd></div><div><dt>Structured output</dt><dd>{selected.adapter.structuredOutput.value}</dd></div></dl><p>{selected.adapter.transport?.note??'No additional transport limitations recorded.'}</p><h6>Execution / tool eligibility</h6><p>{selected.adapter.environment??'No execution environment requested'}</p><p>{selected.eligible?'Eligible for selected requirements.':selected.reasons.join(' · ')}</p></section>
     <section data-capability-pricing><h5>Pricing authority</h5><p>{selected.priceAuthority}</p><p className="capability-note">Unknown prices remain Unknown. Eligibility does not authorize execution.</p></section>
     <section data-capability-limits><h5>Exact limitations</h5><dl>{Object.entries(selected.limits??{}).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v??'Unknown'}</dd></div>)}</dl>{!Object.keys(selected.limits??{}).length&&<p>Unknown · no exact limits recorded</p>}</section>
    </div><footer>Provider facts and LocAI support stay separate. Discovery does not qualify a model.</footer>
   </section>}
  </div>
 </aside>;
}
