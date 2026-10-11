import '../support/setup';
import { strict as assert } from 'node:assert';
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ProviderStoreTool } from '../../src/components/ProviderStoreTool';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
await provesAsync({claim:['ui.corrective_controls','owner.06.05'],id:'v673.files.shared_popover_authority',evidence:['production-mount','production-behavior'],sourceRef:'ProviderStoreTool real DOM portal → accessible configuration → atomic value/enable callback'},async()=>{
 for(const [provider,field,copy,value]of [['openai','vectorStoreIds','OpenAI vector store IDs','vs_123'],['gemini','fileSearchStore','Google File Search Store','fileSearchStores/123'],['xai','vectorStoreIds','xAI Collection IDs','collection123'],['xai','attachmentFileIds','Authorized xAI file IDs','file_123']]as const){
  const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host);let saved:any;
  function Fixture(){const [cfg,setCfg]=useState({value:'',enabled:false});return <ProviderStoreTool provider={provider} field={field} {...cfg} onChange={(value,enabled)=>{saved={value,enabled};setCfg(saved);}}/>;}
  await act(async()=>root.render(<Fixture/>));const button=host.querySelector('button')!;assert.equal(button.getAttribute('aria-expanded'),'false');await act(async()=>button.click());
  let dialog=document.querySelector('[role="dialog"]')!;assert.ok(dialog);assert.ok(!host.contains(dialog),'portal outside constrained rail');assert.match(dialog.textContent!,new RegExp(copy));assert.match(dialog.textContent!,/separate|separately/);const input=dialog.querySelector('input:not([type="checkbox"])')! as HTMLInputElement;
  // React's DOM event path, using the same input handler an owner activates.
  const reactProps=Object.keys(input).find(k=>k.startsWith('__reactProps'))!;await act(async()=>{(input as any)[reactProps].onChange({target:{value}});});dialog=document.querySelector('[role="dialog"]')!;const enabled=dialog.querySelector('input[type="checkbox"]')! as HTMLInputElement;assert.equal(enabled.disabled,false);const checkboxProps=Object.keys(enabled).find(k=>k.startsWith('__reactProps'))!;await act(async()=>{(enabled as any)[checkboxProps].onChange({target:{checked:true}});});assert.deepEqual(saved,{value,enabled:true});
  await act(async()=>[...dialog.querySelectorAll('button')].find(b=>b.textContent==='Save')!.click());assert.equal(document.querySelector('[role="dialog"]'),null);assert.deepEqual(saved,{value,enabled:true});assert.equal(button.getAttribute('aria-expanded'),'false');await act(async()=>root.unmount());host.remove();
 }
});
finishEvidenceSuite('Shared provider store configuration · $0');
