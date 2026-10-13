import {chromium} from '/workspace/.locai-review-tools/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const out='/tmp/locai-v634-reissue-visual',results=[];
const browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
for(const [width,theme] of [[1200,'dark'],[480,'light']]){
 const page=await browser.newPage({viewport:{width,height:1100},colorScheme:theme});let calls=0;
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1'||/^\/(v1|anthropic|openai|launcher|kimi|mgmt)/.test(u.pathname)){calls++;return r.abort();}return r.continue();});
 await page.route('**/corrective-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/src/index.css"></head><body><p style="padding:10px" role="note">CORRECTIVE UI FIXTURE — deterministic session replay; no microphone or provider call.</p><div id="fixture" style="padding:16px"></div></body></html>'}));
 await page.goto('http://127.0.0.1:5178/corrective-fixture');
 await page.evaluate(async()=>{
  const refresh=(await import('/@react-refresh')).default;refresh.injectIntoGlobalHook(window);window.$RefreshReg$=()=>{};window.$RefreshSig$=()=>x=>x;window.__vite_plugin_react_preamble_installed__=true;
  window.React=(await import('/node_modules/.vite/deps/react.js')).default;const {createRoot}=(await import('/node_modules/.vite/deps/react-dom_client.js')).default;window.root=createRoot(document.getElementById('fixture'));document.documentElement.dataset.theme=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';
 });
 await page.evaluate(async()=>{
  const {ChatConfigPanel}=await import('/src/components/ChatConfigPanel.tsx');const {CLAUDE_MODELS}=await import('/src/utils/anthropic.ts');
  let config={model:'claude-haiku-5-5',systemPrompt:'',temperature:1,maxTokens:8192,reasoningEffort:'medium',thinkingMode:'adaptive',webSearch:false,toolRounds:8,turnCeiling:1};
  const render=()=>window.root.render(window.React.createElement('div',{style:{maxWidth:'360px',margin:'auto'}},window.React.createElement(ChatConfigPanel,{config,onChange:patch=>{config={...config,...patch};render();},onNewConversation(){},savedSystemPrompts:[],onSaveSystemPrompt(){},onDeleteSystemPrompt(){},models:CLAUDE_MODELS,provider:'anthropic'})));render();
 });
 await page.waitForTimeout(350);assert.equal(await page.getByText('Temperature',{exact:true}).count(),0);for(const label of ['Low','Medium','High','Extra','Max'])assert.ok(await page.getByRole('button',{name:label,exact:true}).count(),label);
 await page.screenshot({path:`${out}/haiku-controls-${width}-${theme}.png`,fullPage:true});
 await page.evaluate(async()=>{
  const {TaiConversation}=await import('/src/components/tai/TaiConversation.tsx');const {newTaiSession}=await import('/src/utils/tai/sessionProtocol.ts');
  const session={...newTaiSession({sessionId:'clock-fixture',mode:'xai-realtime',epoch:1,at:0}),state:'listening'};
  session.spend={...session.spend,kind:'xai-realtime-minute',elapsedMs:27000,capMs:60000,estimateUsd:.036,confidence:'derived',ratePerMinuteUsd:.08,toolsEnabled:[]};
  let voice='eve';const render=()=>window.root.render(window.React.createElement(TaiConversation,{session,transports:[{mode:'xai-realtime',label:'Grok Realtime',egress:'xai-realtime',available:true,readiness:'ready',ratePerMinuteUsd:.08,rateSource:'Canonical fixture',rateAsOf:'2026-10-13',bargeIn:'natural'}],voices:{'xai-realtime':['ara','eve','leo','rex','sal'].map(id=>({id,label:id[0].toUpperCase()+id.slice(1)+' (xAI Realtime)'}))},voiceIds:{'xai-realtime':voice},onVoice:(_mode,id)=>{voice=id;render();},onLoadVoices(){},onStart(){throw Error('No session start');},onStop(){window.stopped=true;session.state='stopped';render();},onInterrupt(){},composer:window.React.createElement('p',null,'Session facts supplied by deterministic replay.')}));render();
 });
 await page.waitForSelector('[data-tai-countdown]');assert.match(await page.locator('[data-tai-countdown]').innerText(),/0:33 remaining/);await page.locator('[data-taui-voice="xai-realtime"] > button').click();assert.equal(await page.getByRole('option').count(),6);for(const name of ['Ara','Eve','Leo','Rex','Sal'])assert.ok(await page.getByRole('option',{name:name+' (xAI Realtime)',exact:true}).count());await page.screenshot({path:`${out}/grok-countdown-voices-${width}-${theme}.png`,fullPage:true});await page.getByRole('button',{name:'Stop session',exact:true}).click();await page.waitForFunction(()=>window.stopped===true);assert.equal(await page.locator('[data-tai-countdown]').count(),0);
 await page.evaluate(async()=>{
  const {HubWorkspace}=await import('/src/components/HubWorkspace.tsx');const hub=await import('/src/utils/hub.ts');const projects=await import('/src/utils/projectStore.ts');await hub.ensureJobsLoaded();await projects.ensureProjectsLoaded();projects.setProjects([]);const draft=hub.newJob('Saved unfinished draft','','Preserve this goal on return');hub.setJobs([draft]);window.draftId=draft.id;
  window.renderHub=(active)=>window.root.render(window.React.createElement(HubWorkspace,{active,engine:{onSpend(){},getConnections:()=>[],runTurn:async()=>{throw Error('No dispatch');}},catalogs:{},connections:[]}));window.renderHub(true);
 });
 await page.getByText('Job identity & goal',{exact:true}).waitFor();await page.evaluate(()=>window.renderHub(false));await page.waitForTimeout(50);await page.evaluate(()=>window.renderHub(true));await page.getByText('Job identity & goal',{exact:true}).waitFor();assert.ok((await page.locator('textarea').evaluateAll(nodes=>nodes.map(n=>n.value))).includes('Preserve this goal on return'));
 assert.match(await page.locator('#fixture').innerText(),/Saved unfinished draft|Job identity/);const id=await page.evaluate(async()=>{const h=await import('/src/utils/hub.ts');return h.getJobs()[0].id;});assert.equal(id,await page.evaluate(()=>window.draftId));await page.screenshot({path:`${out}/hub-draft-reentry-${width}-${theme}.png`,fullPage:true});
 results.push({width,theme,haikuFiveEfforts:true,temperatureHidden:true,voiceChoices:5,countdown:'0:33 remaining',manualStopClearsCountdown:true,sameDraftId:true,providerCalls:calls});assert.equal(calls,0);await page.close();
}
await browser.close();writeFileSync(out+'/interactions.json',JSON.stringify(results,null,2));console.log(results);
