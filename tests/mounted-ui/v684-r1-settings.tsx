import '../support/setup';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import TestRenderer from 'react-test-renderer';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
import {TaiConversation,type TaiTransportOption} from '../../src/components/tai/TaiConversation';
import {newTaiSession} from '../../src/utils/tai/sessionProtocol';
import {saveRealtimePrefs} from '../../src/utils/tai/realtimePrefs';
import {TaiTranscriptHistory} from '../../src/components/TaiTranscriptHistory';
import {saveTaiTranscript} from '../../src/utils/tai/transcriptStore';
import {reduceTaiSession} from '../../src/utils/tai/sessionProtocol';
let network=0;globalThis.fetch=(async(input:RequestInfo|URL)=>{if(String(input).startsWith('/launcher/'))throw Error('No launcher in this test (the Conversations list asks the local memory store for titles)');network++;throw Error('No live provider calls');}) as typeof fetch;   // v6.8.8.3 Gate C: only a call that leaves the launcher counts as network
const text=(n:TestRenderer.ReactTestInstance):string=>n.children.map(c=>typeof c==='string'?c:text(c)).join(' ');
await provesAsync({claim:['v684.d04','v684.d05','v684.d08','v684.e02'],id:'v684.r1.ui_profile_resume_approval_scope_reload',evidence:'production-mount',sourceRef:'Actual shared conversation presentation → explicit Start callback, no provider session'},async()=>{
 const future=Date.now()+60000;
 let transports:TaiTransportOption[]=[{mode:'text',label:'Notes only',available:true,egress:'none',billing:'None',privacy:'None',ratePerMinuteUsd:null,rateSource:null,rateAsOf:null,bargeIn:'stop-control-only'},...(['free','paid'] as const).map(tier=>({mode:`gemini-live-${tier}` as const,label:`Google ${tier}`,available:true,egress:'google-live' as const,tier,profileId:tier==='free'?'gemini-live-free':'gemini-existing-paid',profileRevision:3,billing:tier==='free'?'Eligible Free':'Paid token session',privacy:`${tier} exact terms`,costClass:tier==='free'?'conditional-free' as const:'paid' as const,ratePerMinuteUsd:null,rateSource:'Dated canonical rates',rateAsOf:'2026-10-14',tokenRatesLabel:tier==='free'?'Eligible Free $0 entitlement unverified':'Paid rates only',bargeIn:'natural' as const,...(tier==='paid'?{resumeExpiresAt:future}:{})}))];
 const starts:any[]=[];let probes=0;const session={...newTaiSession({sessionId:'r1-ui',mode:'gemini-live-paid',at:1}),state:'stopped' as const,billing:{provider:'gemini',profileId:'gemini-existing-paid',tier:'paid' as const,costClass:'paid' as const,modality:'tokens' as const,entitlement:'unverified' as const,pricingAsOf:'2026-10-14'},recovery:{canResume:true,reason:'Old provider state'}};
 let r!:TestRenderer.ReactTestRenderer;
 const render=()=> <TaiConversation session={session} transports={transports} voices={{}} voiceIds={{}} composer={<div/>} onVoice={()=>{}} onLoadVoices={()=>{}} onProbe={()=>{probes++;}} onStart={(...args)=>starts.push(args)} onStop={()=>{}} onInterrupt={()=>{}}/>;
 // v6.8.8 Gate C: Resume is the shared Toggle (a switch button: onClick, aria-checked); the two consents stay checkboxes.
 const el=(prop:string)=>r.root.findAll(n=>typeof n.type==='string'&&n.props[prop]!==undefined)[0];
 const pick=async(mode:string)=>act(async()=>r.root.findAll(n=>typeof n.type==='string'&&n.props['data-tai-mode-option']===mode)[0].props.onClick());
 // v6.8.8.10 s3 (A3), rule 19: no per-session approval switch; his standing "Realtime cloud voices" switch (Controls) is the approval. `consent()` turns it on. Start builds the consent from what is on the card at that moment.
 const consent=async()=>act(async()=>{saveRealtimePrefs({voices:true});});
 try{
  await act(async()=>{r=TestRenderer.create(render());});assert.equal(r.root.findAll(n=>typeof n.type==='string'&&n.props['data-tai-mode-selector']).length,1);assert.equal(r.root.findAll(n=>n.type==='select'&&n.props['data-tai-mode-selector']).length,0,'v6.8.5.2: cards, not a dropdown');
  await pick('gemini-live-paid');assert.equal(el('data-tai-session').props.disabled,true,'the standing switch is off: no start');assert.equal(el('data-google-live-consent').props['data-google-live-consent'],'off');
  for(const [from,to] of [['gemini-live-paid','gemini-live-free'],['gemini-live-free','gemini-live-paid']]){
   await pick(from);if(from==='gemini-live-paid')await act(async()=>el('data-google-live-resume').props.onClick());await consent();
   await pick(to);assert.equal(el('data-google-live-consent').props['data-google-live-consent'],'standing');assert.equal(el('data-google-live-resume')?.props['aria-checked']??false,false);
   const start=r.root.findByProps({'data-tai-session':'start'});assert.equal(start.props.disabled,false);await act(async()=>start.props.onClick());assert.equal(starts.at(-1)[0],to);assert.equal(starts.at(-1)[1].resume,false,'profile switch always starts fresh');assert.equal(starts.at(-1)[1].profileId,to==='gemini-live-free'?'gemini-live-free':'gemini-existing-paid');
  }
  await pick('gemini-live-paid');await act(async()=>el('data-google-live-resume').props.onClick());await consent();await act(async()=>r.root.findByProps({'data-tai-session':'start'}).props.onClick());assert.equal(starts.at(-1)[1].resume,true,'compatible same-profile resume remains explicit');
  // what Start builds follows the card as it reads now: a changed identity, terms, pricing date, alert target or limit is in the consent the controller then checks exactly
  for(const [change,field,want] of [[{profileRevision:4},'profileRevision',4],[{privacy:'Revised exact terms'},'acknowledgedPrivacy','Revised exact terms'],[{rateAsOf:'2026-10-15'},'pricingAsOf','2026-10-15'],[{tokenRatesLabel:'New published rates'},'tier','paid']] as const){
   transports=transports.map(t=>t.mode==='gemini-live-paid'?{...t,...change}:t);await act(async()=>r.update(render()));assert.equal(el('data-google-live-consent').props['data-google-live-consent'],'standing','the standing switch needs no new approval');
   await act(async()=>r.root.findByProps({'data-tai-session':'start'}).props.onClick());assert.equal((starts.at(-1)[1] as any)[field],want,`the consent carries the changed ${field}`);
  }
  await act(async()=>r.root.findByProps({'aria-label':'Google advisory target'}).props.onChange({target:{value:'1'}}));await act(async()=>r.root.findByProps({'data-tai-session':'start'}).props.onClick());assert.equal(starts.at(-1)[1].budgetUsd,1);assert.equal(starts.at(-1)[1].budgetMode,'advisory');
  await act(async()=>r.root.findByProps({'aria-label':'Google advisory target'}).props.onChange({target:{value:'0'}}));assert.equal(el('data-tai-session').props.disabled,true,'Paid still needs a positive alert target');
  await act(async()=>r.root.findByProps({'aria-label':'Google advisory target'}).props.onChange({target:{value:'1'}}));
  await act(async()=>r.root.findByProps({'aria-label':'Google session duration'}).findAllByType('button')[0].props.onClick());await act(async()=>r.root.findByProps({'data-tai-session':'start'}).props.onClick());assert.equal(starts.at(-1)[1].capMs,60000,'the limit chosen is the one Start carries');
  transports=transports.map(t=>({...t,resumeExpiresAt:Date.now()-1}));await act(async()=>r.update(render()));assert.equal(el('data-google-live-resume'),undefined);
  await act(async()=>r.unmount());await act(async()=>{r=TestRenderer.create(render());});saveRealtimePrefs({voices:false});await act(async()=>{});await pick('gemini-live-free');assert.equal(el('data-google-live-consent').props['data-google-live-consent'],'off');assert.equal(el('data-google-live-resume'),undefined,'reload does not restore opaque handles');assert.ok(probes>0);assert.equal(network,0);
 }finally{await act(async()=>r.unmount());}
});
await provesAsync({claim:['v684.e03','v684.e04'],id:'v684.r1.history_export_selection_identity',evidence:'production-mount',sourceRef:'Actual host history selection → existing download function → local Markdown/JSON'},async()=>{
 const at=Date.now();const q=reduceTaiSession(newTaiSession({sessionId:'r1-retained-qwen',mode:'qwen-text',at}),{type:'user.typed',epoch:0,at,turnId:'u',text:'Historical Qwen specific text'});await saveTaiTranscript(q);
 const current=reduceTaiSession(newTaiSession({sessionId:'r1-current-free',mode:'gemini-live-free',at}),{type:'user.typed',epoch:0,at,turnId:'u',text:'Current Gemini specific text'});
 let blob:Blob|undefined;const oldCreate=URL.createObjectURL,oldRevoke=URL.revokeObjectURL;URL.createObjectURL=b=>{blob=b as Blob;return'blob:r1-test';};URL.revokeObjectURL=()=>{};
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);const flush=async()=>{};
 const change=async(value:string,label='Export conversation',scope:ParentNode=document.querySelector('[data-tai-export-session]')??host)=>{const trigger=scope.querySelector(`button[aria-label="${label}"]`)!;assert.ok(trigger,label);await act(async()=>trigger.click());const menu=document.querySelector('[role="menu"]')!;assert.ok(menu,'format selection inside shared export menu');const items=[...menu.querySelectorAll('button[role="menuitem"]')];assert.equal(items.length,2,'TAI retains Markdown and JSON, no unsupported plain-text option');assert.deepEqual(items.map(b=>(b.textContent??'').match(/^(JSON|Markdown)/)?.[1]),['JSON','Markdown'],'v6.8.8.4 Gate H1 (rule 19): the menu lists JSON first, then Markdown');await act(async()=>(items.find(b=>b.textContent?.startsWith(value==='md'?'Markdown':'JSON')) as HTMLElement).click());await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});};
 try{
  await act(async()=>root.render(<TaiTranscriptHistory session={current} flush={flush} saveStatus="Fixture saved"/>));
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});
  assert.equal(document.querySelectorAll('select[aria-label="Export TAI conversation"]').length,0);/* v6.8.8.3 Gate C: one row per conversation, each with its own Export (the saved row exports that saved conversation, never the current one) */const row=host.querySelector('[data-tai-history-row="r1-retained-qwen"]')!;assert.ok(row,'the retained conversation is one row');assert.equal(row.querySelectorAll('[data-tai-history-export]').length,1,'one Export on the row');
  /* v6.8.8.3 corrective G2: the row's Export pill saves at once; v6.8.8.4 Gate H1: as JSON (it was Markdown), the Markdown is in the opened conversation's export menu, below */await act(async()=>(row.querySelector('[data-tai-history-export]') as HTMLElement).click());await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});assert.equal(JSON.parse(await blob!.text()).record.session.sessionId,'r1-retained-qwen','the row\'s Export downloads JSON');assert.match(await blob!.text(),/Historical Qwen specific text/);assert.doesNotMatch(await blob!.text(),/Current Gemini specific text/,'the row exports its own conversation');
  const historical=row.querySelector('[data-tai-history-open]')!;assert.ok(historical);await act(async()=>historical.click());
  await act(async()=>{await new Promise(resolve=>setTimeout(resolve,30));});
  assert.equal(document.querySelectorAll('[data-tai-export-session="r1-retained-qwen"]').length,1);await change('json');assert.equal(JSON.parse(await blob!.text()).record.session.sessionId,'r1-retained-qwen');const reviewText=document.querySelector('[role=dialog]')!.textContent!;assert.match(reviewText,/Retained conversation/);assert.match(reviewText,/read-only · no connection or replay/);assert.match(reviewText,/Retained mid-session snapshot; delivery\/connection completion unconfirmed/);assert.match(reviewText,/No automatic resend or reconnect/);assert.equal(network,0);
 }finally{await act(async()=>root.unmount());host.remove();URL.createObjectURL=oldCreate;URL.revokeObjectURL=oldRevoke;}

});
finishEvidenceSuite('R1 compact selection, exact approvals and explicit history export; browser/Mac visual acceptance pending');
