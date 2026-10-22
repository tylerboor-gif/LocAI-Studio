// Owner visual recovery: actual app, same composers/renderer, isolated profile, scripted read-only launcher/voice roster.
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openLitTai,measure} from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const report={at:new Date().toISOString(),environment:'Linux Chromium, software WebGL, 100% zoom, DPR 1; not owner-Mac acceptance',runs:{}};
const save=()=>writeFileSync(`${out}/measurements.json`,JSON.stringify(report,null,2));
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const type=async(page,text)=>{const input=page.locator('[data-void-presentation] textarea');await input.fill(text);await settle(page);assert.equal(await input.inputValue(),text);};
async function boxes(page){return page.evaluate(()=>{
 const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom};};
 const el=document.querySelector('[data-void-presentation]'),bar=el.querySelector('.taui-composer-bar'),status=el.querySelector('.taui-composer-status');
 return {root:rect(el),bar:rect(bar),status:{...rect(status),text:status.textContent,inside:status.parentElement===bar},buttons:[...bar.querySelectorAll('button')].map(e=>({...rect(e),label:e.getAttribute('aria-label')||e.textContent})),
 details:status.querySelectorAll('details,summary').length,black:getComputedStyle(el).backgroundColor,overflow:bar.scrollWidth>bar.clientWidth+1,
 rail:rect(document.querySelector('.taui-rail-context')),surfaceMask:getComputedStyle(document.querySelector('.surface-field')).maskImage,horizonMask:document.querySelector('.tai-horizon-canvas')?getComputedStyle(document.querySelector('.tai-horizon-canvas')).maskImage:null};
 });}
async function footer(page){await page.locator('[data-void-presentation]').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});await settle(page);const b=await boxes(page);assert.ok(b.status.inside);assert.equal(b.details,0);assert.equal(b.black,'rgb(0, 0, 0)');assert.equal(b.bar.h,30);for(const x of b.buttons){assert.equal(x.h,30);assert.ok(Math.abs(x.y-b.bar.y)<0.6);}assert.ok(Math.abs(b.status.y-b.bar.y)<0.6);assert.equal(b.status.h,30);return b;}
const stable=(a,b)=>{assert.deepEqual(a.stage,b.stage);assert.deepEqual(a.neural,b.neural);assert.deepEqual(a.horizon,b.horizon);};
async function shot(page,name){await page.mouse.move(6,6);await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});const b=await page.locator('[data-void-presentation]').boundingBox(),v=page.viewportSize();const x=Math.max(0,b.x-28),y=Math.max(0,b.y-28);await page.screenshot({path:`${out}/${name}-detail.png`,clip:{x,y,width:Math.min(b.width+56,v.width-x),height:Math.min(b.height+56,v.height-y)}});}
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
 const r=report.runs[theme]={};const {browser,page,calls,blocked,errors}=await openLitTai({width:3440,height:1440,colorScheme:theme,waitForNeural:false});
 try{
  await page.waitForTimeout(1200);await page.locator('[data-void-presentation]').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});r.initial=await measure(page);r.full=await footer(page);assert.equal(r.full.root.w,840);assert.equal(r.full.rail.w,250);assert.equal(r.full.root.h,106);assert.equal(r.full.overflow,false);assert.equal(r.initial.claim.band,22);assert.equal(r.initial.surfaceCanvases,1);assert.equal(r.initial.composerCount,1);
  await shot(page,`full-${theme}-3440`);
  r.models=[];for(const mode of ['xai-realtime','gemini-live-free','qwen-text','qwen-local']){await page.locator(`[data-tai-mode-option="${mode}"]`).click();await settle(page);const m=await measure(page);stable(r.initial,m);assert.deepEqual(m.void,r.initial.void);await footer(page);r.models.push({mode,measurement:m});}
  await page.locator('[data-composer-readiness]').click();await page.waitForTimeout(150);r.readiness=await measure(page);assert.deepEqual(r.readiness.void,r.initial.void);stable(r.initial,r.readiness);await footer(page);
  await voiceFixture(page);await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.getByRole('button',{name:/Voice voice: Voice · Loading/}).waitFor();r.voiceLoading=await footer(page);assert.deepEqual(r.voiceLoading.root,r.full.root);
  await page.evaluate(()=>window.__finishVoiceLaunch());await page.getByRole('option',{name:'Lee · en-US'}).click();r.voiceLoaded=await footer(page);assert.deepEqual(r.voiceLoaded.root,r.full.root);await shot(page,`full-${theme}-lee-3440`);
  r.prompts=[];for(const n of [42,300,1000]){await type(page,('Keep this exact multiline draft.\n'.repeat(50)).slice(0,n));const m=await measure(page);stable(r.initial,m);assert.ok(m.input.rect.h<=148);await footer(page);r.prompts.push(m);}assert.ok(r.prompts.at(-1).input.scrollHeight>r.prompts.at(-1).input.clientHeight);await type(page,'');
  // Native-scale resize evidence without altering the already accepted neural appearance.
  await page.setViewportSize({width:1720,height:1000});await page.waitForTimeout(600);r.desktop=await measure(page);await footer(page);await shot(page,`full-${theme}-1720`);
  // Capture the existing scene, not a replacement. Instrument only in this isolated browser to observe its REAL response.
  await page.evaluate(async()=>{const {TaiScene}=await import('/src/components/tai/taiScene.ts');const set=TaiScene.prototype.setCompact,click=TaiScene.prototype.onClick;
   TaiScene.prototype.setCompact=function(c){if(c)window.__miniScene=this;return set.call(this,c);};window.__miniClicks=[];
   TaiScene.prototype.onClick=function(){const before={ripples:this.ripples.length,arcs:this.arcs.length,energy:this.energy};click.call(this);window.__miniClicks.push({before,after:{ripples:this.ripples.length,arcs:this.arcs.length,energy:this.energy}});};
  });
  await page.getByRole('button',{name:'Minimize',exact:true}).first().click();await page.waitForTimeout(800);await page.locator('.tai-dock-orb .tai-host').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});await settle(page);
  assert.equal(await page.locator('[data-tai-whisper]').count(),0);const summon=page.locator('[data-tai-summon]');
  assert.ok(await summon.evaluate(el=>el.contains(document.querySelector('.tai-dock-orb .tai-host'))));
  await summon.hover();assert.equal(await page.locator('[data-tai-whisper]').count(),0,'hover never summons');
  await summon.click();
  await page.locator('[data-void-presentation="mini"]').waitFor();await page.waitForTimeout(550);r.mini=await footer(page);assert.equal(r.mini.overflow,false);assert.equal(r.mini.root.w,440);assert.equal(r.mini.root.h,96);assert.equal(r.mini.buttons.length,3);await shot(page,`mini-${theme}-1720`);await page.setViewportSize({width:3440,height:1440});await page.waitForTimeout(650);await footer(page);await shot(page,`mini-${theme}-3440`);await page.setViewportSize({width:1720,height:1000});await page.waitForTimeout(650);
  r.clicks=await page.evaluate(()=>window.__miniClicks);r.livePointerProof='Separate visual-recovery-live.mjs; no live-VFX PASS inferred from this profile';
  const miniBase=await measure(page);await page.locator('[data-composer-readiness]').click();await page.waitForTimeout(150);assert.deepEqual((await footer(page)).root,r.mini.root);
  // Voice refresh/loading/error never changes the Mini footer or aperture box.
  await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.evaluate(()=>{window.__voiceFail=true;});await page.getByRole('button',{name:'Refresh voices',exact:true}).click();await page.getByRole('button',{name:'Voice voice: Voice unavailable'}).waitFor();await page.keyboard.press('Escape');assert.deepEqual((await footer(page)).root,r.mini.root);
  await type(page,'A draft kept across Full and Mini.');const b=await footer(page);assert.equal(b.buttons.length,4);assert.equal(b.overflow,false);stable(miniBase,await measure(page));await shot(page,`mini-${theme}-with-action`);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-tai-summon'));assert.equal(await page.locator('[data-tai-whisper]').count(),0);assert.equal(await page.locator('[data-void-presentation] textarea').inputValue(),'A draft kept across Full and Mini.');
  // A rotation drag (including moving back towards its origin) must not open the composer.
  const orb=await summon.boundingBox();await page.mouse.move(orb.x+orb.width/2,orb.y+orb.height/2);await page.mouse.down();await page.mouse.move(orb.x+orb.width/2+30,orb.y+orb.height/2,{steps:4});await page.mouse.move(orb.x+orb.width/2,orb.y+orb.height/2,{steps:4});await page.mouse.up();assert.equal(await page.locator('[data-tai-whisper]').count(),0);
  await summon.focus();await page.keyboard.press('Enter');await page.locator('[data-tai-whisper]').waitFor();await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-tai-summon'));await page.keyboard.press('Space');await page.locator('[data-tai-whisper]').waitFor();await page.keyboard.press('Escape');
  await page.keyboard.press('Control+Shift+Space');await page.locator('[data-tai-whisper]').waitFor();await page.keyboard.press('Control+Shift+Space');assert.equal(await page.locator('[data-tai-whisper]').count(),0);
  await page.locator('.tai-dock [data-tai-action="restore"]').click();await page.waitForTimeout(650);await type(page,'');
  r.responsive=[];if(theme==='dark')for(const width of [1440,1280,1100,900]){await page.setViewportSize({width,height:1000});await page.waitForTimeout(250);const before=await measure(page);await type(page,'A small unsent draft.');const b=await footer(page);stable(before,await measure(page));r.responsive.push({width,boxes:b});await shot(page,`responsive-${width}`);await type(page,'');}
  r.voiceCalls=await page.evaluate(()=>window.__voiceCalls);assert.ok(r.voiceCalls.every(c=>!c.cmd||['hello','voices'].includes(c.cmd)));assert.ok(!calls.some(c=>c.method!=='GET'),JSON.stringify(calls.filter(c=>c.method!=='GET')));assert.equal(await page.locator('[data-tai-session="stop"]').count(),0);assert.deepEqual(errors,[]);r.result='PASS';
 }finally{r.calls=calls;r.blocked=blocked;r.errors=errors;await browser.close();save();}
}
for(const theme of ['light','dark']){
 const {page,browser}=await openLitTai({width:1720,height:1000,colorScheme:theme,reducedMotion:'reduce',waitForNeural:false});try{const m=await measure(page);assert.equal(m.deform,'static');assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--tai-composer-surface-mask')),'');await footer(page);await shot(page,`reduced-${theme}`);report.runs[`reduced-${theme}`]={result:'PASS',measurement:m};}finally{await browser.close();save();}
}
console.log('PASS unified Full/Mini footer, stable geometry, real scene pointer/click/drag, voice states, canonical draft, keyboard and static fallback; owner visual acceptance pending.');
