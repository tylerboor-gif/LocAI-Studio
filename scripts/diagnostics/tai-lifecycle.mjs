/** Provider-free differential RCA, NOT qualification. Prepared for Luna; never imported by production.
 * Start a dev server at each frozen source, verify its root, then run once per source/probe variant.
 * Required: --url <loopback Vite> --repo <its checkout> --out <external dir> --label <reference>
 * Optional: --without-terminal-probe (in-memory response patch only).
 * PLAYWRIGHT_MODULE / CHROMIUM_EXECUTABLE may name existing installations; no dependency install occurs.
 */
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve,relative,isAbsolute} from 'node:path';
const args=process.argv.slice(2),value=name=>{const i=args.indexOf(name);if(i<0||!args[i+1])throw Error(`Required ${name}`);return args[i+1];};
const url=new URL(value('--url')),repo=resolve(value('--repo')),out=resolve(value('--out')),label=value('--label'),without=args.includes('--without-terminal-probe'),geometryOnly=args.includes('--rail-geometry');
if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!['http:','https:'].includes(url.protocol))throw Error('Only a loopback development server is allowed');
if(!isAbsolute(relative(repo,out))&&!relative(repo,out).startsWith('..'))throw Error('Reports must stay outside the source checkout');
const source=execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),tree=execFileSync('git',['-C',repo,'rev-parse','HEAD^{tree}'],{encoding:'utf8'}).trim();
if(execFileSync('git',['-C',repo,'status','--porcelain'],{encoding:'utf8'}).trim())throw Error('Source checkout is dirty');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE??'/opt/codex/cua_node/lib/node_modules/playwright/index.mjs');
await mkdir(out,{recursive:true});const snippet=await readFile(new URL('./tai-timing-snippet.js',import.meta.url),'utf8');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE??'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const results=[];let failure=null;
try{
 for(const scenario of (geometryOnly?['geometry']:['capture','pending-cancel','cancel-before-connect'])){
  const context=await browser.newContext({viewport:{width:1440,height:1050}}),patches=[],blocked=[],errors=[];
  await context.addInitScript(({snippet,scenario})=>{
   (0,eval)(snippet);
   // Real React commits counted without retaining fibers or their state/content.
   window.__REACT_DEVTOOLS_GLOBAL_HOOK__={supportsFiber:true,inject:()=>1,onCommitFiberRoot(){window.__locaiTaiTiming.record('react-root-commit');},onCommitFiberUnmount(){}};
   /* v6.8.8.3 Gate B: the saved Test Lab page opens the Companion page for the saved view. */localStorage.setItem('test-lab:view:v1','tai-companion');sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'tia-companion',space:'hub',welcome:false}));localStorage.setItem('locai-rail-pinned','1');
   window.__taiRcaAdapter=(original,mode)=>{
    const trace=window.__locaiTaiTiming;trace.record('adapter-create');let ctx=null,disposed=false;
    const emit=(type,fields={})=>{trace.record('adapter-'+type);ctx?.sink.emit({type,at:Date.now(),...fields});};
    return {...original,availability:async()=>{trace.record('readiness-probe');return {available:true,state:'ready'};},voices:async()=>{trace.record('voice-list');return [{id:'Kore',label:'Kore'}];},
     async connect(c){ctx=c;trace.record('fake-connect-begin');if(scenario==='cancel-before-connect'){await new Promise(resolve=>c.signal.addEventListener('abort',resolve,{once:true}));return;}window.__taiRcaValidation(original.disclosure.profileId,original.disclosure.profileRevision);trace.record('fake-profile-validation');emit('session.connected');trace.record('fake-connected');},
     async startCapture(){trace.record('fake-permission-request');emit('permission.result',{microphone:'requested'});if(scenario==='pending-cancel')await new Promise(resolve=>ctx.signal.addEventListener('abort',resolve,{once:true}));if(ctx.signal.aborted)return;emit('permission.result',{microphone:'granted'});trace.record('fake-capture-active');emit('mic.started');},
     async stopCapture(){emit('mic.stopped',{reason:'stop'});},async stop(){trace.record('fake-stop');emit('mic.stopped',{reason:'stop'});},dispose(){if(!disposed){disposed=true;trace.record('adapter-dispose');original.dispose();}},
     sendText:async()=>{throw Error('RCA does not send text');}};
   };
  },{snippet,scenario});
  await context.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!==url.origin){blocked.push('nonlocal');return route.abort();}
   if(/^\/(gemini|xai|openai|anthropic|kimi|deepseek|zai|alibaba|launcher)(\/|$)/.test(u.pathname))return route.fulfill({status:503,contentType:'application/json',body:'{"error":"RCA blocks all transport requests"}'});
   const instrument=['/src/utils/tai/host.ts','/src/components/tai/taiScene.ts','/src/components/tai/horizon/horizonCanvas.ts','/src/pages/TestLab.tsx'].includes(u.pathname);
   if(!instrument)return route.continue();
   const response=await route.fetch();let body=await response.text();
   const patch=(pattern,replacement,name,required=true)=>{const next=body.replace(pattern,replacement);if(next===body&&required)throw Error(`Missing ${name} injection at ${u.pathname}`);if(next!==body)patches.push(name);body=next;};
   if(u.pathname.endsWith('/host.ts')){body='import {recordGeminiLiveValidation as __taiRcaValidation} from "/src/utils/tai/geminiLiveProfiles.ts";window.__taiRcaValidation=__taiRcaValidation;\n'+body;}
   if(u.pathname.endsWith('/host.ts'))patch(/return new TaiSessionController\(\{\s*adapters:\s*factories,/,`for (const mode of ['gemini-live-free','gemini-live-paid']) { const factory=factories[mode]; factories[mode]=()=>window.__taiRcaAdapter(factory(),mode); } return new TaiSessionController({ adapters: factories,`,'fake-google-factory');
   if(u.pathname.endsWith('/taiScene.ts'))patch(/drawFrame\(now\)\s*\{/,`drawFrame(now) { window.__locaiTaiTiming.frame('scene-update');`,'scene-timing');
   if(u.pathname.endsWith('/horizonCanvas.ts'))patch(/const f = horizonFrame\(now\);/,`window.__locaiTaiTiming.frame('horizon-update'); const f = horizonFrame(now);`,'horizon-timing');
   if(u.pathname.endsWith('/TestLab.tsx')&&without)patch(/if \(active && taiMounted && [^\n]+void probe\(session.mode\);/,'/* RCA only: terminal probe omitted in intercepted response */','without-terminal-probe');
   return route.fulfill({response,body});
  });
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.name));
  try{
   await page.goto(url.href);await page.locator('[data-tai-mode-selector]').waitFor({timeout:60000});
   await page.evaluate(()=>{if(!window.__locaiTaiTiming.active)throw Error('Timing window expired during startup; no lifecycle result');window.__locaiTaiTiming.record('sequence-begin');});
   await page.locator('[data-tai-mode-selector]').selectOption('gemini-live-free');
   if(geometryOnly){
    const samples=[];
    for(const width of [1440,760,390]){
     await page.setViewportSize({width,height:1050});
     await page.locator('[data-tai-contextual-settings] details[data-taui-readout], [data-tai-contextual-settings] .tai-billing-safeguard').evaluateAll(nodes=>{for(const node of nodes)node.open=true;});
     await page.locator('.taui-voice-pill').click();
     const sample=await page.evaluate(()=>{const root=document.querySelector('[data-tai-contextual-settings]'),menu=document.querySelector('[data-tai-voice-popup]'),r=menu.getBoundingClientRect();return {width:innerWidth,rail:{width:root.clientWidth,scrollWidth:root.scrollWidth},menu:{left:r.left,right:r.right,top:r.top,bottom:r.bottom},overflow:[root,...root.querySelectorAll('*')].filter(e=>e.scrollWidth>e.clientWidth+1).slice(0,32).map(e=>({tag:e.tagName,classes:e.className,width:e.clientWidth,scrollWidth:e.scrollWidth}))};});
     samples.push(sample);await page.screenshot({path:resolve(out,`rail-${width}.png`)});await page.keyboard.press('Escape');
    }
    results.push({scenario,samples,timing:await page.evaluate(()=>window.__locaiTaiTiming.stop()),patches,blocked,errors});
    if(samples.some(s=>s.rail.scrollWidth>s.rail.width+1||s.menu.left<0||s.menu.right>s.width))throw Error('Bounded rail geometry found overflow; evidence retained');
    continue;
   }
   // Historical UI used a separate posture selector; R1 exposed a shortcut; R2 uses a single transaction.
   if(await page.locator('[data-google-choose-advisory]').count())await page.locator('[data-google-choose-advisory]').click();
   else if(await page.getByLabel('Google financial posture',{exact:true}).count())await page.getByLabel('Google financial posture',{exact:true}).selectOption('advisory');
   await page.locator('[data-google-live-consent]').check();await page.locator('[data-tai-session="start"]').click();
   await page.waitForTimeout(750);await page.locator('[data-tai-session="stop"]').click();await page.waitForTimeout(750);
   const timing=await page.evaluate(()=>window.__locaiTaiTiming.stop());
   const geometry=await page.locator('[data-tai-contextual-settings]').evaluate(root=>[root,...root.querySelectorAll('*')].filter(e=>e.scrollWidth>e.clientWidth+1).slice(0,32).map(e=>({tag:e.tagName,classes:e.className,width:e.clientWidth,scrollWidth:e.scrollWidth}))).catch(()=>[]);
   results.push({scenario,timing,geometry,patches,blocked,errors});
  }finally{await context.close();}
 }
}catch(error){failure={name:error.name,stage:'provider-free differential'};throw error;}finally{await browser.close();await writeFile(resolve(out,'timing.json'),JSON.stringify({label,source,tree,withoutTerminalProbe:without,failure,results,scope:'Real mounted TestLab/TAI with in-memory fake Google adapter. NO native capture/WebSocket/provider behavior simulated as acceptance. Operator must verify dev-server checkout corresponds to source identity; no trace is qualification.'},null,2));}
