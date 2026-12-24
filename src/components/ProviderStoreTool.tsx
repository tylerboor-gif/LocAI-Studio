import { useEffect, useRef, useState } from 'react';
import type { ProviderKey, ToolId } from '../types';
import { Overlay } from './Overlay';

export function providerStoreCopy(provider: ProviderKey, field: string) {
  if (field === 'attachmentFileIds') return { label:'Authorized xAI file IDs', placeholder:'file_… , file_…', detail:'Explicitly authorized files already uploaded to xAI. These are separate from LocAI workspace files.' };
  if (field === 'skillIds') return { label:'OpenAI skill IDs', placeholder:'skill_… , skill_…', detail:'Skills you keep on your OpenAI account. The model loads the ones it needs, in a container on OpenAI’s side.' };
  if (provider === 'gemini') return { label:'Google File Search Store', placeholder:'fileSearchStores/…', detail:'A File Search Store on your Google account. LocAI workspace files are managed separately.' };
  if (provider === 'xai') return { label:'xAI Collection IDs', placeholder:'collection ID, collection ID', detail:'Collections on your xAI account, sent as vector_store_ids. These are separate from LocAI workspace files.' };
  return { label:'OpenAI vector store IDs', placeholder:'vs_… , vs_…', detail:'Vector stores on your OpenAI account. LocAI workspace files are managed separately.' };
}
/** What the button for a tool that needs an id is called. */
export const storeToolLabel = (id: ToolId): string => id === 'attachmentSearch' ? 'Attachments' : id === 'skills' ? 'Skills' : 'Files';
/** Shared anchored configuration: an unconfigured tool remains reachable. */
export function ProviderStoreTool({ provider, field, value, enabled, onChange, label='Files', disabledReason }: {provider:ProviderKey;field:string;value:string;enabled:boolean;onChange:(value:string,enabled:boolean)=>void;label?:string;disabledReason?:string}) {
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(value);
  const [position,setPosition]=useState({left:12,top:64});
  const trigger=useRef<HTMLButtonElement>(null),input=useRef<HTMLInputElement>(null);
  const copy=providerStoreCopy(provider,field);
  const close=()=>{setOpen(false);trigger.current?.focus();};
  useEffect(()=>{if(!open)return;input.current?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();close();}};document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key);},[open]);
  const configured=!!value.trim();
  return <><button type="button" className={`provider-store-tool hub-chip ${enabled?'on':''}`} aria-haspopup="dialog" aria-expanded={open} title={disabledReason??`${copy.label} · ${configured?enabled?'On':'Off':'needs configuration'}`} onClick={()=>{setDraft(value);const r=trigger.current?.getBoundingClientRect?.();if(r)setPosition({left:Math.max(12,Math.min(r.left,(window.innerWidth||1024)-332)),top:Math.max(12,Math.min(r.bottom+6,(window.innerHeight||768)-260))});setOpen(!open);}} ref={trigger}>{label}{!configured?' · setup':enabled?' · on':''}</button>
    {open&&<Overlay><div className="provider-store-backdrop" onClick={close}/><section className="provider-store-popover" role="dialog" aria-label={`${label} configuration`} style={position}>
      <div className="provider-store-heading"><strong>{copy.label}</strong><button type="button" aria-label="Close Files configuration" onClick={close}>×</button></div>
      <p>{copy.detail}</p><label>{copy.label}<input ref={input} className="input" value={draft} onChange={e=>setDraft(e.target.value)} placeholder={copy.placeholder} spellCheck={false}/></label>
      <label className="provider-store-enable"><input type="checkbox" checked={enabled} disabled={!draft.trim()||!!disabledReason} onChange={e=>{onChange(draft.trim(),e.target.checked);}}/>Enable {label}</label>{disabledReason&&<p role="status">{disabledReason}</p>}
      <button type="button" className="btn" onClick={()=>{const next=draft.trim();onChange(next,!!next&&enabled);close();}}>Save</button>
    </section></Overlay>}
  </>;
}
