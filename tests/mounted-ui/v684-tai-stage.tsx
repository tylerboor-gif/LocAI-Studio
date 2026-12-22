import '../support/setup';
import { prohibitedLauncherCalls, type LauncherCall } from '../support/launcherRoutes';   // v6.8.6.6 Gate 5c: route-aware, not a total count
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTranscript, taiHistoryIndex } from '../../src/utils/tai/transcriptStore';
import { newTaiSession, reduceTaiSession } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
// v6.8.6.3 Stage 3 (rewrite R-21): LocAI-local launcher reads that are not a mic or provider session are not counted:
// TAI Activity's actions and triggers (U.5), and the Remote TAI relay's inbox/stop long polls (Stage 2 Gate D; this
// assertion failed from Gate D on, TEST-S2-01). Remote access answers "off" here.
const launcherCalls:LauncherCall[]=[];globalThis.fetch=(async(input:RequestInfo|URL,init?:RequestInit)=>{launcherCalls.push({method:init?.method??'GET',path:String(input)});if(/^\/launcher\/tai\/remote\/(inbox|stop)\b/.test(String(input)))return Response.json({enabled:false,item:null,seq:0});if(/^\/launcher\/tai\/(activity|triggers)/.test(String(input)))return Response.json(/triggers/.test(String(input))?{triggers:[],runs:[],pending:[],loadError:null,now:0}:{entries:[],retention:'1-year'});assert.ok(String(input).startsWith('/launcher/'),'no provider endpoint');return Response.json({state:'stopped',configured:{pythonExists:true,modelExists:true}});}) as typeof fetch;
const settle=async()=>{await act(async()=>{await new Promise(r=>setTimeout(r,80));});};
await provesAsync({claim:['v6842.r1.rail_transcripts','v6842.tai_controls','v6842.transcript_actions','v684.e01','v684.e02','v684.e03','v684.e04','v684.e05'],id:'v684.stage.real_host_contextual_portal_history_mode_containment',evidence:['production-mount','production-callsite'],sourceRef:'TestLab actual host → same TaiCompanion → existing Studio rail portal / local history callback'},async()=>{
  await idbPutStrict('test-lab:experiments:v1',JSON.stringify([{id:'tai-companion',status:'experiment',note:'',updatedAt:0}]));
  const at=Date.now(),session=reduceTaiSession(newTaiSession({sessionId:'owner-review-history',mode:'text',at}),{type:'user.typed',epoch:0,at,turnId:'typed-owner',text:'An actual retained user turn.'});
  await saveTaiTranscript(session);
  assert.equal((await taiHistoryIndex()).entries[0].title,"An actual retained user turn.");
  const host=document.createElement('div'),rail=document.createElement('div'),usage=document.createElement('div');document.body.append(host,rail,usage);
  const root=createRoot(host);let active=true;
  try{
    const page=()=> <TestLab active={active} settingsRailEl={rail} usageRailEl={usage} onNavigate={async()=>{throw Error('No automatic navigation');}}/>;
    await act(async()=>root.render(page()));await settle();
    assert.ok(host.querySelector('[data-taui-settings="contextual"]'));
    assert.ok(rail.querySelector('[data-tai-contextual-settings]'),'existing external rail receives settings');assert.equal(host.querySelector('.taui-rail-session'),null,'no duplicate internal session rail');
    /* v6.8.8.9 s2 (rule 19, E2): the Qwen card is retired: no card to pick and no Spoken / Text only pills for it (they were v6.8.8.3 G2b's). */assert.equal(rail.querySelector('[data-tai-card-pick="qwen"]'),null);assert.equal(rail.querySelector('[data-tai-transport="qwen-text"]'),null);assert.equal(rail.querySelector('[data-tai-transport="qwen-local"]'),null);assert.ok(rail.querySelector('[data-tai-model-card="qwen-apple"]'),'the Apple + deep brain card is there');
    assert.ok(rail.querySelector('[data-tai-transport="gemini-live-free"]'));assert.ok(rail.querySelector('[data-tai-transport="gemini-live-paid"]'));
    // v6.8.6.3 Stage 3 U.5 (rewrite R-21): the conversation library moved from this rail to TAI Activity; the rail keeps one link.
    assert.equal(rail.querySelector('[data-tai-history]'),null,'the library is not in the companion rail');assert.equal(rail.querySelector('[data-tai-history-link]'),null);assert.ok(usage.querySelector('[data-tai-rail-link="tai-activity"]'),'v6.8.8.11 s5 (rule 19): one link to Activity, at the rail\'s end');assert.ok(usage.querySelector('[data-tai-usage-session]'));assert.match(usage.textContent!,/Idle \/ No current TIA usage/ /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA) */);
    assert.equal(rail.querySelector('[data-taui-visual-controls]'),null,'graphics controls leave the conversation rail');
    await act(async()=>{(host.querySelector('[data-taui-drawer-handle]') as HTMLButtonElement).click();});await settle();   // v6.8.8.10 s5 (Gate A): the graphics live in the Visuals drawer, opened from the readout's handle
    assert.equal(host.querySelector('.taui-rail-context'),null,'no left pane');assert.equal(document.querySelectorAll('[data-taui-visual-controls]').length,1,'one existing graphics control owner');
    const volatility=[...document.querySelectorAll('[data-taui-drawer] label.tai-range')].find(n=>n.textContent?.includes('Volatility'))?.querySelector('input[type="range"]');
    assert.ok(volatility,'accepted volatility control remains in its associated label in the Visuals drawer');
    assert.equal(volatility!.getAttribute('min'),'0');assert.equal(volatility!.getAttribute('max'),'100');
    const propsKey=Object.keys(volatility!).find(k=>k.startsWith('__reactProps'))!;await act(async()=>{(volatility as any)[propsKey].onChange({target:{value:'37'}});});
    assert.deepEqual(prohibitedLauncherCalls(launcherCalls),[],'render/selection does not open a mic or provider session');
    active=false;await act(async()=>root.render(page()));await settle();assert.equal(rail.querySelector('[data-tai-contextual-settings]'),null,'hidden KeepAlive Test Lab never portals controls');assert.equal(usage.querySelector('[data-tai-usage-session]'),null);
    assert.equal(host.querySelector('[data-taui]'),null,'stage remains Test Lab contained');
    active=true;await act(async()=>root.render(page()));await settle();assert.ok(rail.querySelector('[data-tai-contextual-settings]'));await act(async()=>{(host.querySelector('[data-taui-drawer-handle]') as HTMLButtonElement).click();});await settle();const restored=[...document.querySelectorAll('[data-taui-drawer] label.tai-range')].find(n=>n.textContent?.includes('Volatility'))!.querySelector('input')!;assert.equal(restored.getAttribute('value'),'37','relocation/leave-return preserves the session graphics value');assert.deepEqual(prohibitedLauncherCalls(launcherCalls),[]);
    // The same library checks, in TAI Activity (opened from the rail's link), last (this harness has no header pills to come back).
    await act(async()=>(usage.querySelector('[data-tai-rail-link="tai-activity"]') as HTMLButtonElement).click());await settle();
    // v6.8.8.3 corrective G2: Conversations (one row per conversation: titled, its brains, Open · Export · Delete) sit beside the Activity list, as a separate record; what is kept moved to Abilities.
    const lib=host.querySelector('[data-tai-history]')!;assert.ok(lib,'the library is in TIA Activity');assert.ok(host.querySelector('[data-tai-actions-workspace] .tai-activity-conversations [data-tai-history]'),'beside the actions, as a separate record');
    for(let i=0;i<8&&!lib.textContent?.includes('An actual retained user turn');i++)await settle();
    assert.match(lib.textContent!,/An actual retained user turn/);
    const row=lib.querySelector('[data-tai-history-row]')!;assert.ok(row,'one row for the retained conversation');
    assert.equal(row.querySelectorAll('[data-tai-history-export]').length,1,'the row has its own Export pill (JSON at once, v6.8.8.4 Gate H1; Markdown is in the opened conversation\'s export menu)');
    const view=row.querySelector('[data-tai-history-open]') as HTMLButtonElement;assert.ok(view,'opening it is explicit');await act(async()=>view.click());await settle();const dialog=document.querySelector('[role=dialog][aria-label="TIA transcript"]')!;assert.ok(dialog);assert.match(dialog.textContent!,/Generated|provenance/);assert.match(dialog.textContent!,/An actual retained user turn/);await act(async()=>{(dialog.querySelector('[aria-label="Close"]') as HTMLButtonElement).click();});
    assert.equal(host.querySelector('[data-tai-keep]'),null,'What TIA keeps is not on the Activity page (it is cards in Abilities › Keep; see v6883-gate-c)');assert.equal(lib.querySelector('[role=switch][aria-label^="Retain TIA"]'),null,'retention is not inside the Conversations list');
  }finally{await act(async()=>root.unmount());host.remove();rail.remove();usage.remove();}
});
finishEvidenceSuite('v6.8.4 contextual rail/local transcript history; actual mounted host/portal, no WebGL pixels, mic or provider-live claim');
