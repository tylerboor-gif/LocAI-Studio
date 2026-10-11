import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import TestRenderer from 'react-test-renderer';
import { createRoot } from 'react-dom/client';
import { HubWorkspace } from '../../src/components/HubWorkspace';
import { BannerSlot } from '../../src/components/TipsSlot';
import { HubBatchWork } from '../../src/components/HubBatchWork';
import { listBatches, loadBatch, refreshBatch } from '../../src/utils/batchLifecycle';
import { getLedger, ensureLedgerLoaded } from '../../src/utils/ledger';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
const calls: string[] = [];
let resultStatus = 503;
globalThis.fetch = (async (u: RequestInfo | URL) => {
 const url=String(u); calls.push(url);
 if(url==='/openai/v1/files')return Response.json({id:'file-hub'});
 if(url==='/openai/v1/batches')return Response.json({id:'batch-hub',status:'validating'});
 if(url==='/openai/v1/batches/batch-hub')return Response.json({id:'batch-hub',status:'completed',output_file_id:'out-hub'});
 if(url==='/openai/v1/files/out-hub/content'){
  if(resultStatus!==200)return new Response('retry',{status:resultStatus});
  const r=(await listBatches())[0];return new Response(r.children.slice().reverse().map((c,i)=>JSON.stringify({custom_id:c.customId,response:{status_code:200,body:{output:[{type:'message',content:[{type:'output_text',text:`Useful answer for ${c.lineage.actionId}`}]}],usage:{input_tokens:100+i,output_tokens:20}}}})).join('\n'));
 }
 throw new Error(`Unexpected wire ${url}`);
}) as typeof fetch;
await ensureLedgerLoaded();
localStorage.setItem('grok-studio-openai-key','fixture');
await provesAsync({claim:['BATCH-LIFECYCLE','eco.shared_batch'],id:'v6832.c.hub_useful_end_to_end',evidence:['production-mount','wire-request','production-behavior'],sourceRef:'HubBatchWork → BatchOffer → lifecycle → results + Ledger'},async()=>{
 let r!:TestRenderer.ReactTestRenderer;
 await act(async()=>{r=TestRenderer.create(<HubBatchWork models={[{provider:'openai',id:'gpt-6-sol',label:'Sol'}]}/>);});
 const input=(label:string)=>r.root.findByProps({'aria-label':label});
 const attr=(name:string)=>r.root.find(n=>typeof n.type==='string'&&n.props[name]!==undefined);
 await act(async()=>{input('Batch model').props.onChange({target:{value:'openai:gpt-6-sol'}});input('Independent requests').props.onChange({target:{value:'Summarize apples\n---\nClassify oranges'}});});
 assert.equal(attr('data-batch-submit').props.disabled,true);assert.equal(calls.length,0);
 await act(async()=>attr('data-batch-consent').props.onChange({target:{checked:true}}));
 await act(async()=>input('Independent requests').props.onChange({target:{value:'Summarize pears\n---\nClassify oranges'}}));
 assert.equal(attr('data-batch-submit').props.disabled,true,'changed content invalidates consent');
 await act(async()=>attr('data-batch-consent').props.onChange({target:{checked:true}}));
 await act(async()=>{await attr('data-batch-submit').props.onClick();});
 const b=(await listBatches())[0];assert.equal(b.state,'accepted');assert.ok(b.handle!.reservedUsd>0);assert.equal(b.handle!.reservedUsd,b.standardBoundUsd);assert.equal(b.children.length,2);
 assert.equal(attr('data-batch-submit').props.disabled,true,'one authorization cannot resend');
 await act(async()=>{await refreshBatch(b.id,{apiKey:'fixture'});});
 assert.equal((await loadBatch(b.id))!.state,'accepted','transient file failure remains retryable');
 resultStatus=200;
 await act(async()=>{await refreshBatch(b.id,{apiKey:'fixture'});});
 const done=(await loadBatch(b.id))!;assert.equal(done.state,'settled');assert.equal(done.settlement!.confidence,'derived');
 for(const c of done.children)assert.equal(c.outputText,`Useful answer for ${c.lineage.actionId}`,'out-of-order output belongs to original child');
 const rows=getLedger().filter(x=>x.operation==='batch-child');assert.equal(rows.length,2);assert.ok(rows.every(x=>x.spendClassification==='derived'));
 assert.ok(JSON.stringify(r.toJSON()).includes('Useful answer for'));
 await act(async()=>{await refreshBatch(b.id,{apiKey:'fixture'});});assert.equal(getLedger().filter(x=>x.operation==='batch-child').length,2);
 await act(async()=>r.unmount());
 await act(async()=>{r=TestRenderer.create(<HubBatchWork models={[]}/>);});
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});
 assert.ok(JSON.stringify(r.toJSON()).includes('Useful answer for'),'reload exposes persisted output');
 assert.equal(calls.filter(x=>x==='/openai/v1/batches').length,1);
 await act(async()=>r.unmount());
});
await provesAsync({claim:'eco.shared_batch',id:'v6832.c.hub_host_mount',evidence:'production-mount',sourceRef:'HubWorkspace portals independent Batch work into the existing settings rail without invoking the scheduler (v6.8.3.2 reissue)'},async()=>{
 /* v6.8.3.2 reissue — owner direction: Batch entry lives in the Mission Control settings rail, not the main workspace.
    Rendered with react-dom into a real rail element, exactly as App passes settingsRailEl. */
 const before=calls.length;let ran=0;
 const host=document.createElement('div'),rail=document.createElement('aside');document.body.append(host,rail);
 const root=createRoot(host);
 await act(async()=>{root.render(<><BannerSlot/><HubWorkspace engine={{getConnections:()=>[],onSpend:()=>{},runTurn:async()=>{ran++;}}} catalogs={{gpt:[{id:'gpt-6-sol',label:'Sol'}]} as never} connections={[]} settingsRailEl={rail}/></>);});
 await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});
 const section=rail.querySelector('[data-hub-batch-work]');
 assert.ok(section,'the Batch section is in the settings rail');
 assert.equal(host.querySelectorAll('[data-hub-batch-work]').length,0,'no large inline Batch form in the main workspace');
 assert.equal(section!.tagName,'DETAILS'); assert.equal(section!.hasAttribute('open'),false,'collapsed by default (progressive disclosure)');
 assert.ok([...rail.querySelectorAll('select[aria-label="Batch model"] option')].some(o=>(o as HTMLOptionElement).value==='openai:gpt-6-sol'));
 assert.match(rail.querySelector('[data-hub-batch-glance]')!.textContent!,/eligible model|in progress|settled/);
 assert.equal(ran,0);assert.equal(calls.length,before);
 await act(async()=>root.unmount());host.remove();rail.remove();
});
finishEvidenceSuite('Gate C useful Hub Batch path · deterministic · $0');
