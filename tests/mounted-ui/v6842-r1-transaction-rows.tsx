import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {FinancialObservatory} from '../../src/components/FinancialObservatory';
import {idbPutStrict} from '../../src/utils/idb';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
await provesAsync({claim:'v6842.r1.transaction_rows',id:'r1.transaction.whole_row_keyboard_nested_control_and_exact_detail',evidence:'production-mount',sourceRef:'Actual transaction tr/cells and nested buttons → existing selected receipt/detail'},async()=>{
 for(let n=0;n<3;n++)await idbPutStrict('ledger:r1-row-'+n,JSON.stringify({id:'r1-row-'+n,at:Date.now()-1000-n,provider:'gpt',space:'gpt-image',model:'exact-'+n,usd:.1,spendClassification:'derived'}));
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);const E=document.defaultView!.Event;
 const settle=()=>act(async()=>{await new Promise(r=>setTimeout(r,180));});
 try{
  await act(async()=>root.render(<FinancialObservatory/>));await settle();
  for(let n=0;n<3;n++){
   const row=host.querySelector('[data-ledger-record="r1-row-'+n+'"]')!;assert.ok(row);assert.equal(row.getAttribute('tabindex'),'0');
   for(const target of [row.querySelectorAll('td')[1],row.querySelectorAll('td')[2],row.querySelectorAll('td')[4],row]){
    await act(async()=>target.dispatchEvent(new E('click',{bubbles:true})));assert.equal(row.getAttribute('aria-selected'),'true');assert.match(host.querySelector('[aria-label="Selected Ledger receipt"]')!.textContent!,new RegExp('r1-row-'+n));
   }
   for(const key of ['Enter',' ']){const event=new E('keydown',{bubbles:true,cancelable:true});Object.defineProperty(event,'key',{value:key});await act(async()=>row.dispatchEvent(event));assert.equal(event.defaultPrevented,true);assert.equal(row.getAttribute('aria-selected'),'true');}
   const detail=host.querySelector('#ledger-record-detail') as HTMLElement;let focuses=0;detail.focus=()=>{focuses++;};await settle();focuses=0;
   await act(async()=>(row.querySelector('button') as HTMLButtonElement).click());await settle();assert.equal(focuses,1,'nested button bubbles without duplicate selection');
  }
 }finally{await act(async()=>root.unmount());host.remove();}
});
finishEvidenceSuite('Existing table/detail only; filters, arithmetic and historical paging unchanged');
