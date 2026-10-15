import '../support/setup';
import { strict as assert } from 'node:assert';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TestLab } from '../../src/pages/TestLab';
import { idbPutStrict } from '../../src/utils/idb';
import { saveTaiTranscript, taiHistoryIndex } from '../../src/utils/tai/transcriptStore';
import { newTaiSession, reduceTaiSession } from '../../src/utils/tai/sessionProtocol';
import { provesAsync, finishEvidenceSuite } from '../support/evidence';
let network=0;globalThis.fetch=(async(input:RequestInfo|URL)=>{network++;assert.ok(String(input).startsWith('/launcher/'),'no provider endpoint');return Response.json({state:'stopped',configured:{pythonExists:true,modelExists:true}});}) as typeof fetch;
const settle=async()=>{await act(async()=>{await new Promise(r=>setTimeout(r,80));});};
await provesAsync({claim:['v684.e01','v684.e02','v684.e03','v684.e04','v684.e05'],id:'v684.stage.real_host_contextual_portal_history_mode_containment',evidence:['production-mount','production-callsite'],sourceRef:'TestLab actual host → same TaiCompanion → existing Studio rail portal / local history callback'},async()=>{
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
    assert.ok(rail.querySelector('[data-tai-history]'));assert.ok(usage.querySelector('[data-tai-usage-session]'));assert.match(usage.textContent!,/Idle \/ No current TAI usage/);
    for(let i=0;i<8&&!rail.textContent?.includes('An actual retained user turn');i++)await settle();
    assert.match(rail.textContent!,/An actual retained user turn/);assert.ok(rail.querySelector('select[aria-label="Export TAI conversation"]'));assert.match(rail.textContent!,/Generated|provenance/);
    const volatility=[...rail.querySelectorAll('label.tai-range')].find(n=>n.textContent?.includes('Volatility'))?.querySelector('input[type="range"]');
    assert.ok(volatility,'accepted volatility control remains in its associated label in the rail');
    assert.equal(volatility!.getAttribute('min'),'0');assert.equal(volatility!.getAttribute('max'),'100');
    assert.equal(network,0,'render/selection does not open a mic or provider session');
    active=false;await act(async()=>root.render(page()));await settle();assert.equal(rail.querySelector('[data-tai-contextual-settings]'),null,'hidden KeepAlive Test Lab never portals controls');assert.equal(usage.querySelector('[data-tai-usage-session]'),null);
    assert.equal(host.querySelector('[data-taui]'),null,'stage remains Test Lab contained');
    active=true;await act(async()=>root.render(page()));await settle();assert.ok(rail.querySelector('[data-tai-contextual-settings]'));assert.equal(network,0);
  }finally{await act(async()=>root.unmount());host.remove();rail.remove();usage.remove();}
});
finishEvidenceSuite('v6.8.4 contextual rail/local transcript history; actual mounted host/portal, no WebGL pixels, mic or provider-live claim');
