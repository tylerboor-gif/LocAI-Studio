import '../support/setup';
import { saveRealtimePrefs, loadRealtimePrefs } from '../../src/utils/tai/realtimePrefs';
import {strict as assert} from 'node:assert';
import {act} from 'react';
import TestRenderer from 'react-test-renderer';
import {TaiConversation,type TaiTransportOption} from '../../src/components/tai/TaiConversation';
import {newTaiSession,type TaiSessionMode} from '../../src/utils/tai/sessionProtocol';
import {createTaiController} from '../../src/utils/tai/host';
import {loadTaiTransportPreference,saveTaiTransportPreference,saveVoicePrefs,loadVoicePrefs} from '../../src/utils/tai/voicePrefs';
import {GEMINI_KEY_STORAGE} from '../../src/utils/gemini';
import {saveGeminiLiveFreeCredential} from '../../src/utils/tai/geminiLiveProfiles';
import {provesAsync,finishEvidenceSuite} from '../support/evidence';
const oldFetch=globalThis.fetch;let network=0;globalThis.fetch=async()=>{network++;throw Error('No network allowed');};
localStorage.setItem(GEMINI_KEY_STORAGE,'paid-lifecycle-fixture');saveGeminiLiveFreeCredential('free-lifecycle-fixture','Free fixture');
const controller=createTaiController({});
const transports:TaiTransportOption[]=[{mode:'text',label:'Notes',available:true,egress:'none',billing:'None',privacy:'Local',ratePerMinuteUsd:null,rateSource:null,rateAsOf:null,bargeIn:'stop-control-only'},...(['qwen-local','xai-realtime','gemini-live-free','gemini-live-paid'] as const).map(mode=>{
  const a=controller.adapterFor(mode)!;const d=a.disclosure;a.dispose();return {mode,label:a.label,...d,available:true,readiness:'ready' as const,bargeIn:a.capabilities.bargeIn};
})];
const text=(n:TestRenderer.ReactTestInstance):string=>n.children.map(c=>typeof c==='string'?c:text(c)).join(' ');
await provesAsync({claim:['v684.d02','v684.d03','v684.d04','v684.d05','v684.d08','v6841.provider_workflow'],id:'tai.free_stop_free_paid_switch_reload_exact_consent',evidence:'production-mount',sourceRef:'Actual shared rail with real adapter disclosures; explicit mounted lifecycle fixtures, no provider sessions'},async()=>{
  let r!:TestRenderer.ReactTestRenderer,session={...newTaiSession({sessionId:'switch-fixture',mode:'text',at:1}),state:'stopped' as any};const starts:any[]=[];let probes=0;
  saveTaiTransportPreference('qwen-local');saveVoicePrefs({'gemini-live-free':'Kore','gemini-live-paid':'Puck'});
  const render=()=> <TaiConversation session={session} transports={transports} preferredMode={loadTaiTransportPreference()} onSelectMode={saveTaiTransportPreference} voices={{'gemini-live-free':[{id:'Kore',label:'Kore'}],'gemini-live-paid':[{id:'Puck',label:'Puck'}]}} voiceIds={loadVoicePrefs()} onVoice={()=>{}} onLoadVoices={()=>{}} onProbe={()=>{probes++;}} onStart={(...a)=>starts.push(a)} onStop={()=>{}} onInterrupt={()=>{}} composer={null} usagePanel={<p>Retained previous-session receipt</p>}/>;
  const get=(p:string,v:any=true)=>r.root.findAll(n=>typeof n.type==='string'&&n.props[p]===v)[0];
  const select=()=>r.root.findByProps({'data-tai-mode-selector':true});
  const choose=async(mode:TaiSessionMode)=>act(async()=>{r.root.findAll(n=>typeof n.type==='string'&&n.props['data-tai-mode-option']===mode)[0].props.onClick();r.update(render());});
  const start=()=>r.root.findByProps({'data-tai-session':'start'});
  /* v6.8.8.10 s3 (A3), rule 19: no per-session approval switch; his standing "Realtime cloud voices" switch (Controls) is the approval. `consent()` turns it on, `unconsent()` off; the line reads 'off' or 'standing'. */
  const consent=async()=>act(async()=>{saveRealtimePrefs({voices:true});});const unconsent=async()=>act(async()=>{saveRealtimePrefs({voices:false});});
  const lineEl=()=>r.root.findAll(n=>typeof n.type==='string'&&n.props['data-google-live-consent']!==undefined)[0];const line=()=>lineEl().props['data-google-live-consent'];
  try{
    await act(async()=>{r=TestRenderer.create(render());});assert.equal(select().props['data-tai-picked'],'qwen-local');
    for(const mode of ['gemini-live-free','gemini-live-paid','xai-realtime','gemini-live-free'] as const){
      await choose(mode);const d=r.root.findByProps({'data-tai-disclosure':mode});const copy=text(d);
      if(mode==='gemini-live-paid'){assert.doesNotMatch(copy,/including this Free profile|Google may use submitted audio and content to improve/);assert.match(copy,/not used to improve Google products/,'Paid negated protection is preserved; do not ban the words inside that protection');}
      if(mode.startsWith('gemini')){assert.doesNotMatch(copy,/xAI|Grok voice|\/min/);assert.ok(!get('data-tai-consent'));assert.equal(start().props.disabled,true);assert.equal(line(),'off');assert.equal(lineEl().props.role,undefined,'no approval switch');await consent();assert.equal(line(),'standing');assert.equal(start().props.disabled,false);
        await act(async()=>start().props.onClick());assert.equal(starts.at(-1)[0],mode);const approval=starts.at(-1)[1];assert.equal(approval.profileId,mode==='gemini-live-free'?'gemini-live-free':'gemini-existing-paid');assert.equal(approval.voiceId,mode==='gemini-live-free'?'Kore':'Puck');if(mode==='gemini-live-paid'){assert.equal(approval.budgetMode,'advisory');assert.equal(approval.allowUnknownExposure,true);assert.ok(approval.budgetUsd>0);}
        else{/* v6.8.4.1 R3 — Free is never gated on, nor carries, financial authority. */assert.equal(approval.budgetMode,undefined);assert.equal(approval.allowUnknownExposure,undefined);assert.equal(approval.budgetUsd,undefined);}assert.equal(approval.acknowledgedPrivacy,transports.find(t=>t.mode===mode)!.privacy);assert.equal(approval.capMs,120000);assert.equal(approval.audioEgressConsent,true);assert.equal(loadRealtimePrefs().voices,true,'Start leaves his standing switch as it was');await unconsent();assert.equal(start().props.disabled,true,'switched off: blocked again');
      }else{assert.match(copy,/xAI|Grok/);assert.ok(!get('data-google-live-consent'));}
    }
    session={...newTaiSession({sessionId:'free-active',mode:'gemini-live-free',at:2}),state:'listening'};await act(async()=>r.update(render()));/* v6.8.5.2 (#69): the cards stay visible during a live session, with the active one marked. */assert.match(String(get('data-tai-model-card','gemini-live-free').props.className),/active/);assert.match(text(r.root),/Active: +Gemini 3\.8 Live · free profile/);assert.match(text(r.root),/voice /);
    saveTaiTransportPreference('gemini-live-paid');await act(async()=>r.update(render()));assert.match(text(r.root),/Active: +Gemini 3\.8 Live · free profile/,'next selection cannot relabel a live Free connection');assert.match(text(r.root),/Next session: Gemini 3\.8 Live · paid profile — stop this session to switch/);saveTaiTransportPreference('gemini-live-free');
    session={...session,state:'stopped'};await act(async()=>r.update(render()));assert.equal(select().props['data-tai-picked'],'gemini-live-free');assert.equal(start().props.disabled,true);await consent();assert.equal(start().props.disabled,false,'a second same-profile Free run needs only the standing switch, no provider/settings backtracking');await act(async()=>start().props.onClick());assert.equal(starts.at(-1)[0],'gemini-live-free');await unconsent();
    await choose('gemini-live-paid');assert.equal(line(),'off');assert.equal(start().props.disabled,true,'selecting a profile never grants Advisory or session approval');assert.equal(get('data-google-choose-advisory'),undefined,'one explicit consent transaction replaces the separate ceremony');
    await choose('qwen-local');assert.equal(get('data-google-usage'),undefined,'prior Google diagnostics never masquerade as current local settings');assert.ok(get('data-tai-usage-context','previous-session'),'the usage section is marked as the previous session (v6.8.8.3 G2b: no fold, no "Previous" title)');
    await choose('gemini-live-free');await act(async()=>r.unmount());session={...newTaiSession({sessionId:'reload',mode:'text',at:3}),state:'idle'};await act(async()=>{r=TestRenderer.create(render());});assert.equal(select().props['data-tai-picked'],'gemini-live-free');assert.equal(line(),'off');assert.equal(start().props.disabled,true);assert.equal(loadVoicePrefs()['gemini-live-paid'],'Puck');assert.ok(probes>=6);assert.equal(network,0);
  }finally{await act(async()=>r.unmount());await controller.stop();}
});
globalThis.fetch=oldFetch;
finishEvidenceSuite('Mounted provider-isolated settings workflow, fresh consent and inert reload preferences; provider-live/owner second-run acceptance pending');
