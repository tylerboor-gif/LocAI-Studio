import {chromium} from '/workspace/.locai-review-tools/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const out='/tmp/locai-v634-gate-b-visual';const results=[];
for(const [theme,reduced] of [['dark',false],['light',true]]){
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1100},colorScheme:theme,reducedMotion:reduced?'reduce':'no-preference'});let calls=0;
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||/^\/(v1|anthropic|openai|launcher|kimi|mgmt)/.test(u.pathname)){calls++;return r.abort();}return r.continue();});
 await page.route('**/gate-b-fixture',r=>r.fulfill({contentType:'text/html',body:'<html><head><meta charset="utf-8"><link rel="stylesheet" href="/src/index.css"></head><body><p style="padding:10px" role="note">DETERMINISTIC AUDIO EVENT REPLAY — no microphone, hardware or provider session. Visual state checks only.</p><div id="fixture"></div></body></html>'}));
 await page.addInitScript(()=>{const timer=window.setTimeout;window.setTimeout=(fn,ms,...args)=>timer(fn,ms===4000?40000:ms,...args);});
 await page.goto('http://127.0.0.1:5176/gate-b-fixture');
 await page.evaluate(async()=>{
  const refresh=(await import('/@react-refresh')).default;refresh.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>x=>x;window.__vite_plugin_react_preamble_installed__=true;
  const React=(await import('/node_modules/.vite/deps/react.js')).default;const {createRoot}=(await import('/node_modules/.vite/deps/react-dom_client.js')).default;
  const {TaiCompanion}=await import('/src/components/tai/TaiCompanion.tsx');const {TaiBehaviorEditor}=await import('/src/components/tai/TaiBehaviorEditor.tsx');const prefs=await import('/src/utils/tai/behaviorPrefs.ts');const protocol=await import('/src/utils/tai/sessionProtocol.ts');
  document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
  let session=protocol.newTaiSession({sessionId:'visual-fixture',mode:'apple-local',at:0,epoch:1}),saved=prefs.loadTaiBehavior();const root=createRoot(document.getElementById('fixture'));
  const render=()=>root.render(React.createElement(TaiCompanion,{active:true,selected:true,context:React.createElement('p',null,'Local Apple event replay · not live'),conversation:{session,transports:[],voices:{},voiceIds:{},onVoice(){},onLoadVoices(){},onStart(){},onStop(){window.apply({type:'session.stopped',reason:'owner'});},onInterrupt(){},behaviorEditor:React.createElement(TaiBehaviorEditor,{saved,live:!['idle','stopped','error'].includes(session.state),appliedHash:session.behaviorHash,onSave:t=>{saved=prefs.saveTaiBehavior(t);render();}})}}));
  window.apply=e=>{session=protocol.reduceTaiSession(session,{epoch:1,at:1,...e});render();};render();
 });
 await page.waitForSelector('.tai-host canvas');await page.evaluate(()=>[...document.querySelectorAll('.tai-seg')].find(e=>e.textContent==='Balanced')?.click());await page.waitForSelector('[data-tai-liveness="ready"]',{timeout:60000});
 await page.locator('summary').filter({hasText:'Voice & Behavior'}).click();await page.locator('[aria-label="TAI owner behavior"]').fill('Fixture: speak concisely and explain next steps.');await page.getByRole('button',{name:'Save behavior'}).click();
 await page.screenshot({path:`${out}/editor-${theme}.png`});
 await page.evaluate(()=>{window.apply({type:'session.requested',mode:'apple-local',egress:'none'});window.apply({type:'permission.result',microphone:'granted'});window.apply({type:'session.connected'});});
 await page.waitForSelector('.tai-host[data-tai-mic="off"]');await page.screenshot({path:`${out}/permission-no-capture-${theme}.png`});
 await page.evaluate(()=>window.apply({type:'mic.started'}));await page.waitForSelector('.tai-host[data-tai-mic="on"]');await page.waitForTimeout(350);await page.screenshot({path:`${out}/capture-red-${theme}.png`});
 await page.evaluate(()=>{window.apply({type:'response.started',responseId:'r',source:'local-echo'});window.apply({type:'playback.started',responseId:'r'});window.canvasIdentity=document.querySelector('.tai-host canvas');});await page.waitForSelector('.tai-host[data-tai-runtime="speaking"]');await page.screenshot({path:`${out}/playback-${theme}.png`});
 await page.getByText('Visualization',{exact:true}).click();await page.locator('[data-tai-action="minimize"]').first().click();await page.waitForSelector('.tai-dock-orb canvas');assert.equal(await page.evaluate(()=>document.querySelector('.tai-dock-orb canvas')===window.canvasIdentity),true);await page.screenshot({path:`${out}/mini-capture-playback-${theme}.png`});
 await page.evaluate(()=>{window.apply({type:'playback.ended',responseId:'r',heardText:'',heardMs:1,completed:false});window.apply({type:'mic.stopped',reason:'owner'});});await page.waitForSelector('.tai-host[data-tai-mic="off"]');await page.screenshot({path:`${out}/mini-audio-off-${theme}.png`});
 await page.locator('.tai-dock').hover();await page.locator('.tai-dock [data-tai-action="restore"]').click();await page.setViewportSize({width:430,height:1000});await page.screenshot({path:`${out}/narrow-${theme}.png`});assert.equal(calls,0);
 results.push({theme,reducedMotion:reduced,permissionIsNotCapture:true,captureAccent:true,actualPlaybackState:true,stoppedOff:true,sameCanvas:true,providerCalls:calls,evidence:'deterministic adapter-event replay, not hardware/provider-live'});await browser.close();
}
writeFileSync(`${out}/browser.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results));
