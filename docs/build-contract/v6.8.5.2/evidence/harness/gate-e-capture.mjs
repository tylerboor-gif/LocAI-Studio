// Gate E: real application, measured controls at owner 3440x1440; isolated profile and loopback fixtures, $0.
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openLitTai,measure} from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const report={at:new Date().toISOString(),screenshotsCaptured:process.env.LOCAI_CAPTURE_SCREENSHOTS!=='0',ownerViewport:{width:3440,height:1440,zoom:'browser default 100%'},environment:'Linux Chromium; Lit Canvas2D; software neural WebGL; scripted launcher/voice bridge, no Mac/provider session',runs:{}};
const save=()=>writeFileSync(`${out}/measurements.json`,JSON.stringify(report,null,2));
const selected=n=>!process.env.LOCAI_VISUAL_CASES||process.env.LOCAI_VISUAL_CASES.split(',').includes(n);
async function shot(page,name,detail=false){
  if(process.env.LOCAI_CAPTURE_SCREENSHOTS==='0')return;
  await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});
  if(detail){const b=await page.locator('[data-void-presentation]').boundingBox(),v=page.viewportSize(),x=Math.max(0,b.x-48),y=Math.max(0,b.y-48);
    await page.screenshot({path:`${out}/${name}-detail.png`,clip:{x,y,width:Math.min(b.width+96,v.width-x),height:Math.min(b.height+96,v.height-y)}});}
}
async function settleLayout(page){await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));}
async function type(page,text){const el=page.locator('[data-void-presentation] textarea');await el.focus();await page.keyboard.press('Control+A');await page.keyboard.insertText(text);await settleLayout(page);assert.equal(await el.inputValue(),text);}
const prompt=n=>('Consider this recording setup carefully and explain the next steps.\n'.repeat(25)).slice(0,n);
async function boxes(page){return page.evaluate(()=>{
  const rect=el=>{const b=el.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height,right:b.right,bottom:b.bottom};};
  const root=document.querySelector('[data-void-presentation]'),bar=root.querySelector('.taui-composer-bar'),rail=document.querySelector('.taui-rail-context'),s=root.querySelector('.taui-composer-status');
  return{root:rect(root),bar:{...rect(bar),scrollWidth:bar.scrollWidth,clientWidth:bar.clientWidth,overflow:getComputedStyle(bar).overflowX},status:{...rect(s),text:s.textContent},
    buttons:[...bar.querySelectorAll('button')].map(b=>({text:b.textContent,...rect(b),padding:getComputedStyle(b).padding,font:getComputedStyle(b).font})),
    rail:rect(rail),shadow:getComputedStyle(root).boxShadow,rim:getComputedStyle(root,'::before').borderTopColor,black:getComputedStyle(root).backgroundColor,backdrop:getComputedStyle(root).backdropFilter};
});}
async function aligned(page,count){const b=await boxes(page);assert.equal(b.buttons.length,count);assert.ok(b.buttons.every(x=>Math.abs(x.y-b.buttons[0].y)<0.6),'all pills share one top edge');assert.ok(b.buttons.every(x=>Math.abs(x.h-30)<0.1),'all pills are 30 CSS px high');assert.ok(b.buttons.every(x=>x.padding===b.buttons[0].padding&&x.font===b.buttons[0].font),'padding and typography match');assert.equal(b.black,'rgb(0, 0, 0)');assert.notEqual(b.shadow,'none');assert.equal(b.backdrop,'none');assert.ok(b.status.bottom<=b.root.bottom&&b.status.y>=b.root.y,'status stays inside');return b;}
const stable=(a,b)=>{assert.deepEqual(a.stage,b.stage);assert.deepEqual(a.neural,b.neural);assert.deepEqual(a.horizon,b.horizon);};
async function ab(page,name){await settleLayout(page);const before=await measure(page),result=[];for(const push of [0,22]){
  await page.evaluate(async({geom,push})=>{const v=await import('/src/surface/voidField.ts');window.__gateEProbe??=Symbol('gate-e');v.claimVoid(window.__gateEProbe,geom,{push});},{geom:before.claim.geom,push});await page.waitForTimeout(120);
  const m=await measure(page);assert.deepEqual(m.void,before.void);assert.equal(m.tier.tier,'lit');assert.equal(m.deform,'geometry');await shot(page,`${name}-${push?'on':'off'}`,true);result.push(m);
}await page.evaluate(async()=>{const v=await import('/src/surface/voidField.ts');v.releaseVoid(window.__gateEProbe);window.dispatchEvent(new Event('locai:surface-layout'));});return result;}
async function voiceFixture(page){await page.evaluate(()=>{
  const original=window.fetch.bind(window);let stream;const enc=new TextEncoder();window.__voiceCalls=[];window.__voiceFail=false;
  window.fetch=async(input,init)=>{const path=String(input);if(!path.startsWith('/launcher/tai/speech/'))return original(input,init);const cmd=init?.body?JSON.parse(init.body).cmd:null;window.__voiceCalls.push({path,cmd});
    if(path.endsWith('/launch')){if(window.__voiceFail)return Response.json({error:'Scripted roster unavailable'},{status:503});await new Promise(resolve=>{window.__finishVoiceLaunch=resolve;});return Response.json({ok:true});}
    if(path.endsWith('/events'))return new Response(new ReadableStream({start(c){stream=c;}}));
    if(path.endsWith('/command')){setTimeout(()=>{if(cmd==='hello')stream.enqueue(enc.encode(JSON.stringify({type:'ready',transcriberAvailable:true,runtime:'apple-speech'})+'\n'));if(cmd==='voices')stream.enqueue(enc.encode(JSON.stringify({type:'voices',voices:[{id:'com.apple.voice.enhanced.en-US.Lee.technical-identity',label:'Lee',locale:'en-US'}]})+'\n'));},20);return Response.json({ok:true});}
    return original(input,init);
  };
});}
for(const theme of ['light','dark']){
 if(!selected(theme))continue;
 const r=report.runs[theme]={};const b=await openLitTai({width:3440,height:1440,colorScheme:theme,waitForNeural:false}),{browser,page,calls,blocked,errors}=b;
 try{
  r.nativeReadinessOps=[];
  await page.route('**/launcher/tai/native/invoke',async route=>{
    const req=route.request().postDataJSON();r.nativeReadinessOps.push({app:req.app,module:req.module,op:req.op,args:req.args});
    // Native availability uses the existing POST broker protocol, not an inference/session. Admit only that exact read.
    if(req.app!=='senses'||req.module!=='appleModel'||req.op!=='availability'||JSON.stringify(req.args)!=='{}')return route.abort();
    return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Scripted native readiness unavailable'})});
  });
  await page.evaluate(async()=>{const p=await import('/src/utils/projectStore.ts');await p.ensureProjectsLoaded();});
  await page.waitForFunction(()=>document.querySelector('[data-tai-liveness="ready"]')||document.querySelector('[data-tai-fallback]'),{},{timeout:45000});await page.waitForTimeout(1200);
  r.initial=await measure(page);r.initialBoxes=await aligned(page,3);assert.equal(r.initialBoxes.root.w,740);assert.equal(r.initialBoxes.rail.w,250);assert.equal(r.initial.tier.tier,'lit');
  await shot(page,`full-${theme}`,true);
  const base=await measure(page);const beforeBoxes=await boxes(page);await page.locator('[data-composer-readiness]').click();await page.waitForTimeout(200);
  r.readiness=await measure(page);r.readinessBoxes=await aligned(page,3);assert.deepEqual(r.readiness.void,base.void);stable(base,r.readiness);assert.equal(await page.locator('[data-composer-readiness-popup]').count(),0);await shot(page,`readiness-${theme}`);
  await page.locator('.taui-composer-status summary').click();assert.deepEqual((await measure(page)).void,base.void);await page.locator('.taui-composer-status summary').click();
  r.models=[];for(const mode of ['xai-realtime','gemini-live-free','qwen-text','apple-intelligence','qwen-local']){await page.locator(`[data-tai-mode-option="${mode}"]`).click();await page.waitForTimeout(180);const m=await measure(page);const rows=await aligned(page,3);assert.deepEqual(m.void,base.void);stable(base,m);r.models.push({mode,measurement:m,boxes:rows});}
  await voiceFixture(page);await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.getByRole('button',{name:/Voice voice: Voice · Loading/}).waitFor();r.voiceLoading=await aligned(page,3);assert.deepEqual(r.voiceLoading.root,beforeBoxes.root);await shot(page,`voice-loading-${theme}`);
  await page.evaluate(()=>window.__finishVoiceLaunch());await page.getByRole('option',{name:'Lee · en-US'}).click();await page.getByRole('button',{name:'Voice voice: Voice · Lee'}).waitFor();r.voiceLoaded=await aligned(page,3);assert.deepEqual(r.voiceLoaded.root,beforeBoxes.root);await shot(page,`voice-loaded-${theme}`);
  await page.locator('.taui-composer-bar [data-taui-voice] button').click();const menu=await page.locator('[data-tai-voice-popup]').boundingBox();r.voiceMenu=menu;
  const host=r.initial.neural;assert.ok(menu.x>=host.x+host.w||menu.x+menu.width<=host.x,'deliberate voice list avoids the neural host');await page.keyboard.press('Escape');
  await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.evaluate(()=>{window.__voiceFail=true;});await page.getByRole('button',{name:'Refresh voices',exact:true}).click();await page.getByRole('button',{name:'Voice voice: Voice unavailable'}).waitFor();r.voiceUnavailable=await aligned(page,3);assert.deepEqual(r.voiceUnavailable.root,beforeBoxes.root);await page.keyboard.press('Escape');
  r.prompts=[];for(const n of [42,300,1000]){await type(page,prompt(n));const m=await measure(page);stable(base,m);assert.ok(m.input.rect.h<=148.1);r.prompts.push({measurement:m,boxes:await aligned(page,4)});}assert.ok(r.prompts.at(-1).measurement.input.scrollHeight>r.prompts.at(-1).measurement.input.clientHeight);await shot(page,`long-draft-${theme}`,true);
  await type(page,'');r.fullAB=await ab(page,`lit-full-${theme}`);
  // One canonical draft follows the input into Mini. Existing entrance animation must settle before rectangle checks.
  await type(page,prompt(300));await page.getByRole('button',{name:'Minimize',exact:true}).first().click();await page.locator('[data-tai-summon]').hover();assert.equal(await page.locator('[data-tai-whisper]').count(),0);
  await page.locator('[data-tai-summon]').click();await page.locator('[data-void-presentation="mini"]').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});await page.waitForTimeout(300);
  assert.equal(await page.locator('[data-void-presentation] textarea').inputValue(),prompt(300));assert.equal(await page.locator('[data-tai-composer]').count(),1);assert.ok(await page.locator('[data-tai-whisper] textarea').evaluate(el=>el===document.activeElement));r.mini=await measure(page);r.miniBoxes=await aligned(page,4);
  await type(page,'');r.miniEmpty=await aligned(page,3);await page.locator('[data-composer-readiness]').click();await page.waitForTimeout(150);assert.deepEqual((await boxes(page)).root,r.miniEmpty.root);
  await page.locator('[data-composer-destinations]').click();r.miniDestinationMenu=await page.locator('[data-composer-destination-popup]').boundingBox();await page.keyboard.press('Escape');assert.equal(await page.locator('[data-tai-whisper]').count(),1);assert.equal(await page.locator('[data-composer-destination-popup]').count(),0);
  await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.keyboard.press('Escape');assert.equal(await page.locator('[data-tai-whisper]').count(),1);assert.equal(await page.locator('[data-tai-voice-popup]').count(),0);
  r.miniPrompts=[];const miniBase=await measure(page);for(const n of [42,300,1000]){await type(page,prompt(n));const m=await measure(page);stable(miniBase,m);assert.ok(m.input.rect.h<=148.1);r.miniPrompts.push({measurement:m,boxes:await aligned(page,4)});}
  await type(page,'');r.miniAB=await ab(page,`lit-mini-${theme}`);await type(page,prompt(300));await page.keyboard.press('Escape');assert.equal(await page.locator('[data-tai-whisper]').count(),0);await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-tai-summon'));
  assert.equal(await page.locator('[data-void-presentation] textarea').inputValue(),prompt(300),'exact draft survives dismiss/remount');
  await page.keyboard.press('Control+Shift+Space');assert.equal(await page.locator('[data-tai-whisper]').count(),1);await page.keyboard.press('Control+Shift+Space');assert.equal(await page.locator('[data-tai-whisper]').count(),0);
  await page.locator('.tai-dock [data-tai-action="restore"]').click();await page.waitForTimeout(500);await type(page,'');
  if(theme==='dark'){
    r.resizing=[];for(const width of [1920,1720,1440,1280,900]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(400);await page.locator('[data-void-presentation]').scrollIntoViewIfNeeded();const m=await measure(page),row=await aligned(page,3);assert.ok(row.root.x>=0&&row.root.right<=width);if(width>=1720)assert.equal(row.root.w,740);await type(page,prompt(1000));const long=await measure(page);stable(m,long);await type(page,'');r.resizing.push({width,measurement:m,boxes:row});await shot(page,`resize-${width}`);}
    for(const width of [640,390]){await page.setViewportSize({width,height:900});const unpin=page.getByRole('button',{name:'Unpin',exact:true});if(await unpin.count())await unpin.click();await page.waitForTimeout(400);await page.locator('[data-void-presentation]').scrollIntoViewIfNeeded();const m=await measure(page),row=await aligned(page,3);assert.ok(row.root.x>=0&&row.root.right<=width+1);assert.equal(row.bar.overflow,'auto');r.resizing.push({width,settingsRailUnpinned:true,measurement:m,boxes:row});await shot(page,`resize-${width}-unpinned`);}
  }
  if(process.env.LOCAI_INTERMEDIATE_RESIZE==='1'){
    await page.setViewportSize({width:1300,height:1000});await settleLayout(page);await type(page,'');const before=await measure(page);await type(page,prompt(1000));const after=await measure(page);stable(before,after);
    r.intermediate={measurement:after,boxes:await aligned(page,4)};assert.equal(r.intermediate.boxes.bar.overflow,'auto');assert.ok(r.intermediate.boxes.root.right<=1300);await shot(page,`resize-1300-with-action-${theme}`);
  }
  r.voiceCalls=await page.evaluate(()=>window.__voiceCalls);assert.ok(r.voiceCalls.every(c=>!c.cmd||['hello','voices'].includes(c.cmd)));assert.ok(r.nativeReadinessOps.every(x=>x.app==='senses'&&x.module==='appleModel'&&x.op==='availability'&&JSON.stringify(x.args)==='{}'));assert.ok(!calls.some(c=>c.method!=='GET'),JSON.stringify(calls.filter(c=>c.method!=='GET')));assert.equal(await page.locator('[data-tai-session="stop"]').count(),0);assert.deepEqual(errors,[]);
 }finally{r.calls=calls;r.blocked=blocked;r.errors=errors;await browser.close();save();}
}
for(const theme of ['light','dark']){
 if(!selected(`reduced-${theme}`))continue;const{browser,page}=await openLitTai({width:1720,height:1000,colorScheme:theme,reducedMotion:'reduce',waitForNeural:false});
 try{const before=await measure(page);assert.equal(before.deform,'static');const b=await aligned(page,3);await type(page,prompt(1000));const after=await measure(page);stable(before,after);assert.notEqual((await boxes(page)).shadow,'none');report.runs[`reduced-${theme}`]={before,after,boxes:b};await shot(page,`reduced-${theme}`,true);}finally{await browser.close();save();}
}
console.log('PASS Gate E measured Full/Mini rows, width, inline feedback, ownership, keyboard, stable Horizon and Lit aperture captures. No exact-pixel isolation or owner-native acceptance claimed.');
