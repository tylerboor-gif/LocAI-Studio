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
    assert.ok(rail.querySelector('[data-tai-transport="qwen-text"]'));assert.ok(rail.querySelector('[data-tai-transport="qwen-local"]'));
    assert.ok(rail.querySelector('[data-tai-transport="gemini-live-free"]'));assert.ok(rail.querySelector('[data-tai-transport="gemini-live-paid"]'));
    // v6.8.6.3 Stage 3 U.5 (rewrite R-21): the conversation library moved from this rail to TAI Activity; the rail keeps one link.
    assert.equal(rail.querySelector('[data-tai-history]'),null,'the library is not in the companion rail');assert.ok(rail.querySelector('[data-tai-history-link]'));assert.ok(usage.querySelector('[data-tai-usage-session]'));assert.match(usage.textContent!,/Idle \/ No current TIA usage/ /* v6.8.8 Gate A item 9 (Ty's ruling, 11-22: her spaces read TIA) */);
    assert.equal(rail.querySelector('[data-taui-visual-controls]'),null,'graphics controls leave the conversation rail');assert.equal(host.querySelectorAll('[data-taui-visual-controls]').length,1,'one existing graphics control owner');
    const volatility=[...host.querySelectorAll('.taui-rail-context label.tai-range')].find(n=>n.textContent?.includes('Volatility'))?.querySelector('input[type="range"]');
    assert.ok(volatility,'accepted volatility control remains in its associated label in the left Test Lab context');
    assert.equal(volatility!.getAttribute('min'),'0');assert.equal(volatility!.getAttribute('max'),'100');
    const propsKey=Object.keys(volatility!).find(k=>k.startsWith('__reactProps'))!;await act(async()=>{(volatility as any)[propsKey].onChange({target:{value:'37'}});});
    assert.deepEqual(prohibitedLauncherCalls(launcherCalls),[],'render/selection does not open a mic or provider session');
    active=false;await act(async()=>root.render(page()));await settle();assert.equal(rail.querySelector('[data-tai-contextual-settings]'),null,'hidden KeepAlive Test Lab never portals controls');assert.equal(usage.querySelector('[data-tai-usage-session]'),null);
    assert.equal(host.querySelector('[data-taui]'),null,'stage remains Test Lab contained');
    active=true;await act(async()=>root.render(page()));await settle();assert.ok(rail.querySelector('[data-tai-contextual-settings]'));const restored=[...host.querySelectorAll('.taui-rail-context label.tai-range')].find(n=>n.textContent?.includes('Volatility'))!.querySelector('input')!;assert.equal(restored.getAttribute('value'),'37','relocation/leave-return preserves the session graphics value');assert.deepEqual(prohibitedLauncherCalls(launcherCalls),[]);
    // The same library checks, in TAI Activity (opened from the rail's link), last (this harness has no header pills to come back).
    await act(async()=>(rail.querySelector('[data-tai-history-link]') as HTMLButtonElement).click());await settle();
    // v6.8.8.3 Gate C: the Conversations panel is one row per conversation (titled, with its brains and its own Export), and what is kept is "What TIA keeps" at the foot of the page.
    const lib=host.querySelector('[data-tai-panel="conversations"]')!;assert.ok(lib?.querySelector('[data-tai-history]'),'the library is in TIA Activity');assert.ok(host.querySelector('[data-tai-panel="actions"]'),'beside the actions, as a separate record');
    for(let i=0;i<8&&!lib.textContent?.includes('An actual retained user turn');i++)await settle();
    assert.match(lib.textContent!,/An actual retained user turn/);
    const row=lib.querySelector('[data-tai-history-row]')!;assert.ok(row,'one row for the retained conversation');
    const exportButton=row.querySelector('button[aria-label="Export"]') as HTMLButtonElement;assert.ok(exportButton,'the row has its own Export, through the shared menu');await act(async()=>exportButton.click());assert.equal(document.querySelectorAll('[role=menu] [role=menuitem]').length,2,'Markdown and JSON remain available');await act(async()=>exportButton.click());
    const view=row.querySelector('button.tai-history-open') as HTMLButtonElement;assert.ok(view,'opening it is explicit');await act(async()=>view.click());await settle();const dialog=document.querySelector('[role=dialog][aria-label="TIA transcript"]')!;assert.ok(dialog);assert.match(dialog.textContent!,/Generated|provenance/);assert.match(dialog.textContent!,/An actual retained user turn/);await act(async()=>{(dialog.querySelector('[aria-label="Close"]') as HTMLButtonElement).click();});
    const keep=host.querySelector('[data-tai-keep]')!;assert.ok(keep,'What TIA keeps is on the page');assert.equal(lib.querySelector('[role=switch][aria-label^="Retain TIA"]'),null,'retention is not inside the Conversations list');
    await act(async()=>(keep.querySelector('.ui-disclosure-button') as HTMLButtonElement).click());await settle();
    const retention=keep.querySelector('[role=switch][aria-label="Keep conversations"]');assert.ok(retention,'shared accessible retention switch');assert.equal(retention!.tagName,'BUTTON');
  }finally{await act(async()=>root.unmount());host.remove();rail.remove();usage.remove();}
});
finishEvidenceSuite('v6.8.4 contextual rail/local transcript history; actual mounted host/portal, no WebGL pixels, mic or provider-live claim');
