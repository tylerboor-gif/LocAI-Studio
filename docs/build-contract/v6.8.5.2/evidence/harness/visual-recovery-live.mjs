// Mandatory live-scene supplement. Public Low quality is selected solely in this software-Chromium test profile.
// No watchdog/budget bypass and no production instrumentation. Original methods run; observations are synchronous.
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openLitTai,measure} from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const report={at:new Date().toISOString(),viewport:{width:1720,height:1000},quality:'Low selected through existing UI, isolated profile only',runs:{}};
const save=()=>writeFileSync(`${out}/measurements.json`,JSON.stringify(report,null,2));
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
async function shot(page,name){await page.mouse.move(6,6);await page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});const b=await page.locator('[data-void-presentation]').boundingBox();await page.screenshot({path:`${out}/${name}-detail.png`,clip:{x:Math.max(0,b.x-26),y:Math.max(0,b.y-26),width:Math.min(b.width+52,1720-Math.max(0,b.x-26)),height:Math.min(b.height+52,1000-Math.max(0,b.y-26))}});}
for(const theme of ['light','dark']){
 const r=report.runs[theme]={};const {browser,page,calls,blocked,errors}=await openLitTai({width:1720,height:1000,colorScheme:theme,waitForNeural:false});
 try{
  await page.waitForTimeout(5000);r.before=await measure(page);
  await page.getByRole('radio',{name:'Low',exact:true}).click();
  r.retryUsed=!!await page.getByRole('button',{name:'Retry visualization',exact:true}).count();
  if(r.retryUsed)await page.getByRole('button',{name:'Retry visualization',exact:true}).click();
  await page.locator('[data-tai-liveness="ready"]').waitFor({timeout:30000});await page.waitForTimeout(500);r.full=await measure(page);
  assert.equal(r.full.neuralFallback,null);assert.equal(r.full.surfaceCanvases,1);assert.ok(Object.values(r.full.horizon).every(x=>parseFloat(x)>0));
  r.masks=await page.evaluate(()=>({surface:getComputedStyle(document.querySelector('.surface-field')).maskImage,horizon:getComputedStyle(document.querySelector('.tai-horizon-canvas')).maskImage}));
  assert.ok(r.masks.surface.includes('data:image/svg+xml'));assert.ok(r.masks.horizon.includes('data:image/svg+xml'));
  await shot(page,`live-full-${theme}`);
  await page.locator('[data-void-presentation] textarea').fill(('A long draft must not move TAI.\n').repeat(40));await settle(page);r.long=await measure(page);assert.deepEqual(r.long.horizon,r.full.horizon);assert.deepEqual(r.long.stage,r.full.stage);assert.deepEqual(r.long.neural,r.full.neural);assert.equal(r.long.input.clientHeight,148);assert.ok(r.long.input.scrollHeight>148);
  await page.locator('[data-void-presentation] textarea').fill('');await settle(page);
  // Instrument the existing instance only to observe genuine hover/highlights and click effects. Never forward events.
  await page.evaluate(async()=>{
   const {TaiScene}=await import('/src/components/tai/taiScene.ts');const compact=TaiScene.prototype.setCompact,click=TaiScene.prototype.onClick;
   TaiScene.prototype.setCompact=function(c){if(c)window.__liveMini=this;return compact.call(this,c);};
   window.__liveClicks=[];window.__livePointer=[];
   TaiScene.prototype.onClick=function(){const before={ripples:this.ripples.length,pulses:this.pulses.length,arcs:this.arcs.length};click.call(this);window.__liveClicks.push({before,after:{ripples:this.ripples.length,pulses:this.pulses.length,arcs:this.arcs.length}});};
   for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,e=>{if(e.target.closest('[data-tai-summon]'))window.__livePointer.push({type,target:e.target.className});},true);
  });
  await page.getByRole('button',{name:'Minimize',exact:true}).first().click();await page.waitForTimeout(1200);
  await page.locator('.tai-dock-orb .tai-host').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});await settle(page);
  r.target=await page.evaluate(()=>{const s=window.__liveMini; if(!s?.drawable||s.disposed)throw Error('Live Mini scene required');const b=s.host.getBoundingClientRect();let best=0;for(let i=1;i<s.g.n;i++)if(s.depth[i]>.4&&Math.hypot(s.sx[i]-b.width/2,s.sy[i]-b.height/2)<Math.hypot(s.sx[best]-b.width/2,s.sy[best]-b.height/2))best=i;const x=b.left+s.sx[best],y=b.top+s.sy[best];return{x,y,contained:document.querySelector('[data-tai-summon]').contains(s.host),hit:!!document.elementFromPoint(x,y)?.closest('[data-tai-summon]')};});
  assert.ok(r.target.contained&&r.target.hit,'actual scene target is inside the native summon button');
  await page.mouse.move(r.target.x,r.target.y);await page.waitForTimeout(200);
  r.hover=await page.evaluate(()=>({node:window.__liveMini.hovered,arcs:window.__liveMini.arcs.length,cursor:window.__liveMini.host.style.cursor}));assert.ok(r.hover.node>=0);assert.ok(r.hover.arcs>0);assert.equal(r.hover.cursor,'pointer');assert.equal(await page.locator('[data-tai-whisper]').count(),0);
  await page.mouse.click(r.target.x,r.target.y);await page.locator('[data-void-presentation="mini"]').waitFor();await page.waitForTimeout(550);r.clicks=await page.evaluate(()=>window.__liveClicks);assert.equal(r.clicks.length,1);assert.equal(r.clicks[0].after.ripples,r.clicks[0].before.ripples+1);assert.ok(r.clicks[0].after.pulses>r.clicks[0].before.pulses);r.mini=await measure(page);assert.equal(r.mini.composerCount,1);assert.equal(r.mini.neuralFallback,null);await shot(page,`live-mini-${theme}`);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>document.activeElement?.hasAttribute('data-tai-summon'));
  const b=await page.locator('[data-tai-summon]').boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2+30,b.y+b.height/2,{steps:5});await page.mouse.move(b.x+b.width/2,b.y+b.height/2,{steps:5});await page.mouse.up();assert.equal(await page.locator('[data-tai-whisper]').count(),0,'real rotation drag must not summon');assert.equal((await page.evaluate(()=>window.__liveClicks)).length,1,'rotation drag must not count as a scene click');
  await page.locator('.tai-dock [data-tai-action="restore"]').click();await page.waitForTimeout(700);
  if(theme==='light'){
   await page.evaluate(async()=>{const t=await import('/src/surface/tier.ts');t.setUserTier('living');});
   await page.waitForFunction(()=>document.querySelector('[data-void-deform="live"]')&&document.querySelector('canvas.surface-field[data-ready="1"]'),{},{timeout:20000});r.living=await measure(page);assert.equal(r.living.surfaceCanvases,1);assert.equal(r.living.deform,'live');
   await page.evaluate(async()=>{const t=await import('/src/surface/tier.ts');t.setUserTier('lit');});await page.waitForFunction(()=>document.querySelector('[data-void-deform="geometry"]'));
   await page.evaluate(async()=>{const p=await import('/src/utils/projectStore.ts');await p.ensureProjectsLoaded();});
   const draft='Composer visual recovery — a quiet forest, prepared only.';await page.locator('[data-void-presentation] textarea').fill(`/generate-xAI ${draft}`);await page.getByRole('button',{name:'Open destination',exact:true}).click();
   await page.waitForFunction(text=>[...document.querySelectorAll('textarea')].some(e=>e.getBoundingClientRect().width>0&&e.value===text),draft,{timeout:30000});r.unsentDraft={text:draft,visible:true,sent:false};await page.screenshot({path:`${out}/unsent-destination.png`});
  }
  assert.ok(!calls.some(c=>c.method!=='GET'),JSON.stringify(calls.filter(c=>c.method!=='GET')));assert.ok(blocked.every(url=>['https://fonts.googleapis.com/css2','https://grok.com/grok-app-builder/extensions.js'].includes(url)),JSON.stringify(blocked));assert.deepEqual(errors,[]);r.result='PASS';
 }finally{r.pointerEvents=await page.evaluate(()=>window.__livePointer??[]).catch(()=>[]);r.calls=calls;r.blocked=blocked;r.errors=errors;await browser.close();save();}
}
console.log('PASS real Mini hover highlight/arcs, single click ripple/pulses plus summon, drag refusal, stable live Horizon, Living one-field shader and unsent destination; no provider calls.');
