import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { VoicePill } from '../../src/components/tai/TaiConversation';
import { TaiLookConsent } from '../../src/components/TaiLookConsent';
import { confirmAmbientLook, answerLookConsent, lookConsentRequest } from '../../src/utils/tai/senses/lookDirect';
import { LabComposer } from '../../src/components/LabComposer';
import { useLabComposer } from '../../src/utils/testLab/useLabComposer';
import { newProject } from '../../src/utils/projectChat';
import { ensureProjectsLoaded, getProjects, setProjects } from '../../src/utils/projectStore';
import { clearTaiStartAction, publishTaiStartAction, taiStartAction } from '../../src/utils/tai/sessionStartAction';
import { BannerSlot } from '../../src/components/TipsSlot';
import { TestLab } from '../../src/pages/TestLab';
import { fixtureTransportsEnabled, setFixtureTransports } from '../../src/utils/tai/voicePrefs';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';

Object.assign(globalThis,{innerWidth:1440,innerHeight:1000});
const settle = async () => { await act(async()=>{ await new Promise(r=>setTimeout(r,30)); }); };
const props = (el: Element) => (el as unknown as Record<string, Record<string, (e?: unknown) => void>>)[Object.keys(el).find(k=>k.startsWith('__reactProps'))!];
const type = async (host: Element, text: string) => { await act(async()=>props(host.querySelector('#tl-command')!).onChange({target:{value:text}})); await settle(); };

for (const presentation of ['full','mini'] as const) {
await provesAsync({claim:undefined as never,id:`v6854.c.stop_during_drafts_menus_and_inference.${presentation}`,evidence:['production-mount','production-behavior'],sourceRef:'Real LabComposer/useLabComposer with published session actions; held local turn; no native/provider activity'},async()=>{
  let stops=0, sends=0, release=()=>{};
  function Harness() {
    const m=useLabComposer({active:true,onNavigate:async()=> 'committed',onSay:()=>{sends++;return new Promise<void>(r=>{release=r;});}});
    return <><LabComposer m={m} quick presentation={presentation} conversationHint="Enter sends" controls={<VoicePill label="Local" mode="qwen-local" voices={[{id:'test-voice',label:'Test voice'}]} onOpen={()=>{}} onRefresh={()=>{}} onPick={()=>{}} compact/>}/><TaiLookConsent/></>;
  }
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  const stop=()=>host.querySelector<HTMLButtonElement>('[data-composer-session=stop]')!;
  try {
    await act(async()=>root.render(<Harness/>)); await settle();
    await act(async()=>publishTaiStartAction({startable:false,voice:true,canStart:false,blocker:'',needsApproval:true,live:true,liveMode:'gemini-live-paid',busy:true,label:'Test live session'}, {start(){throw new Error('no new Start');},stop(){stops++;}})); await settle();
    for(const draft of ['', 'An unsent draft', '/', '/hub', '/not-a-route']) {
      await type(host,draft);
      assert.equal(host.querySelectorAll('[data-composer-session=stop]').length,1);
      assert.equal(stop().disabled,false); assert.equal(stop().getAttribute('aria-label'),'End session');   // v6.8.6.3 U.3 (rewrite R-20): owner wording; between replies the one control ends the session
      assert.ok(stop().closest('.taui-composer-bar'));
      await act(async()=>stop().click());
      assert.equal((host.querySelector('#tl-command') as HTMLTextAreaElement).value,draft,'Stop never clears an unsent draft');
    }
    assert.equal(stops,5); assert.equal(sends,0);
    await act(async()=>(host.querySelector('.taui-voice-pill') as HTMLButtonElement).click()); await settle();
    const voicePopup=document.querySelector('[data-tai-voice-popup]');assert.ok(voicePopup);
    assert.equal(stop().disabled,false); await act(async()=>stop().click());assert.equal(stops,6,'Stop works while the real voice picker is open');
    await act(async()=>props(voicePopup).onKeyDown({key:'Escape',preventDefault(){},stopPropagation(){}}));
    let consent:Promise<boolean>=Promise.resolve(true);
    await act(async()=>{consent=confirmAmbientLook('Look at my screen','screen',undefined,5000);});await settle();
    assert.ok(host.querySelector('[data-tai-look-consent]')); assert.equal(lookConsentRequest(),lookConsentRequest(),'public consent snapshot identity is stable'); assert.equal('resolve' in lookConsentRequest()!,false); assert.equal(stop().disabled,false);
    await act(async()=>stop().click());assert.equal(stops,7,'Stop remains reachable beside the real consent UI');
    await act(async()=>{const req=lookConsentRequest();if(req)answerLookConsent(req.id,false);});assert.equal(await consent,false);
    await type(host,'A deliberately pending turn');
    await act(async()=>(host.querySelector('[data-composer-send]') as HTMLButtonElement).click()); await settle();
    assert.equal(sends,1);assert.equal((host.querySelector('[data-composer-send]') as HTMLButtonElement).disabled,true);
    assert.equal(stop().disabled,false,'pending inference cannot disable Stop');
    await act(async()=>stop().click());assert.equal(stops,8);
    assert.equal(host.querySelectorAll('.taui-composer-bar').length,1,'no stacked Stop row');
    await act(async()=>release());
  } finally { const req=lookConsentRequest();if(req)answerLookConsent(req.id,false);release();clearTaiStartAction();await act(async()=>root.unmount());host.remove(); }
});
}

await provesAsync({claim:undefined as never,id:'v6854.c.named_route_choices_preserve_draft',evidence:['production-mount','production-behavior'],sourceRef:'Duplicate Project names → shared slash options with explicit IDs → keyboard selection → unsent named draft'},async()=>{
 await ensureProjectsLoaded(); const original=getProjects(); const one=newProject('Same name');
 setProjects([{...one,id:'project-one'},{...one,id:'project-two'}]);
 const plans: Array<{entityId?:string;prompt:string}>=[];
 function Harness(){const m=useLabComposer({active:true,onNavigate:async p=>{plans.push(p);return 'committed';}});return <LabComposer m={m} quick presentation="full" conversationHint="Unsent route"/>;}
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 try {
  await act(async()=>root.render(<Harness/>));await settle();await settle();
  const draft='/project-[Same name] Keep  spaces and evidence.'; await type(host,draft);
  assert.equal(host.querySelectorAll('[role=option]').length,2);
  assert.match(host.querySelector('#tl-commands')!.textContent!,/project-one/);assert.match(host.querySelector('#tl-commands')!.textContent!,/project-two/);
  const input=host.querySelector('#tl-command')!;
  await act(async()=>props(input).onKeyDown({key:'ArrowDown',preventDefault(){}}));await settle();
  await act(async()=>props(input).onKeyDown({key:'Enter',preventDefault(){}}));await settle();
  assert.equal(plans.length,0,'choosing a duplicate does not navigate or send');
  assert.equal((input as HTMLTextAreaElement).value,draft);
  await act(async()=>props(input).onKeyDown({key:'Enter',preventDefault(){}}));await settle();
  assert.equal(plans[0].entityId,'project-two');assert.equal(plans[0].prompt,'Keep  spaces and evidence.');
 }finally{await act(async()=>root.unmount());host.remove();setProjects(original);}
});

await provesAsync({claim:undefined as never,id:'v6854.c.real_session_emergency_stop_and_diagnostics',evidence:['production-mount','production-behavior'],sourceRef:'Actual TestLab/TaiAppHost fixture session → owner Stop shortcut; graphics previews portaled from retained companion to Tuning Diagnostics'},async()=>{
 const original=fixtureTransportsEnabled(); setFixtureTransports(true);
 const oldFetch=globalThis.fetch; let foreign=0;
 globalThis.fetch=(async(input:RequestInfo|URL)=>{if(!String(input).startsWith('/launcher/')){foreign++;throw new Error('no external request');}return Response.json({state:'stopped',ok:true,apps:{},configured:{pythonExists:true,modelExists:true}});}) as typeof fetch;
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
 const click=async(selector:string)=>{const b=host.querySelector<HTMLButtonElement>(selector);assert.ok(b,selector);await act(async()=>b.click());await settle();};
 try {
  await act(async()=>root.render(<><BannerSlot/><TestLab onNavigate={async()=>{}}/></>));await settle();await settle();
  assert.equal(host.querySelector('.taui-rail .tai-rehearse'),null,'ordinary companion rail has no rehearsal');
  await click('[data-tai-mode-option=fixture]');await click('[data-composer-action=start]');await settle();
  assert.equal(taiStartAction().live,true);
  assert.equal(host.querySelectorAll('[data-tai-session=stop]').length,1,'only the composer owns the ordinary Full Stop');
  await type(host,'Keep this draft through emergency Stop');
  const emergency=Object.assign(new Event('keydown',{cancelable:true}),{key:'.',code:'Period',ctrlKey:true,altKey:true,metaKey:false,repeat:false});
  await act(async()=>window.dispatchEvent(emergency));await settle();
  assert.equal(emergency.defaultPrevented,true);assert.equal(taiStartAction().live,false,'keyboard emergency route ends the actual same controller session');
  assert.equal((host.querySelector('#tl-command') as HTMLTextAreaElement).value,'Keep this draft through emergency Stop');
  // v6.8.7.2 D9 (rewrite): rehearsal sessions live in TAI Voice, in their own fold.
  // v6.8.8.3 Gate B: her pages are the app's routes (no header tabs); the app hands TestLab the view.
  await act(async()=>root.render(<><BannerSlot/><TestLab view="tai-voice" onNavigate={async()=>{}}/></>));await settle();await settle();
  // v6.8.8.3 G2b: the previews are a pill's popover (mounted only while open), not a fold.
  assert.equal(document.querySelector('.ui-detail-popover'),null,'the previews are not mounted until the pill is pressed');
  await click('[data-tai-rehearsal] .ui-detail-pill');
  const diagnostics=document.querySelector('.ui-detail-popover');assert.ok(diagnostics,'unique reaction previews are retained in Rehearsal sessions');
  assert.equal(diagnostics.querySelectorAll('.ui-popover-body button').length,6,'the six previews');
  const deliberate=[...diagnostics.querySelectorAll('button')].find(b=>b.textContent==='Deliberate')!;
  await act(async()=>deliberate.click());await settle();
  // v6.8.8.10 s5 (Gate A, rule 19): the reaction log moved from the left pane into the Visuals drawer's "What TIA reacted to" pill (both mount only while open).
  await click('[data-taui-drawer-handle]');await act(async()=>(document.querySelector('[data-taui-drawer] [data-taui-reactions] .ui-detail-pill') as HTMLButtonElement).click());await settle();
  assert.match(document.querySelector('[data-reaction-source=rehearsal]')?.textContent??'',/Rehearsal: audition deliberating/,'preview remains labelled and logged');
  assert.equal(foreign,0);
 } finally {await act(async()=>root.unmount());host.remove();setFixtureTransports(original);globalThis.fetch=oldFetch;}
});
finishEvidenceSuite('v6.8.5.4 Gate C Stop safety and rehearsal ownership');
