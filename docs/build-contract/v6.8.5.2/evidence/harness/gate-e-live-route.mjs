// Supplement: live Horizon geometry on software WebGL, real unsent route, and existing Living shader compile.
// The owner's 3440x1440 layout is measured separately. This profile is 1720x1000; no Mac/native/provider claim.
import {strict as assert} from 'node:assert';
import {mkdirSync,writeFileSync} from 'node:fs';
import {openLitTai,measure} from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const r={at:new Date().toISOString(),viewport:{width:1720,height:1000},retryUsed:false};
const{browser,page,calls,blocked,errors}=await openLitTai({width:1720,height:1000,colorScheme:'light',waitForNeural:false});
const type=async text=>{const input=page.locator('[data-void-presentation] textarea');await input.focus();await page.keyboard.press('Control+A');await page.keyboard.insertText(text);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));};
try{
 await page.evaluate(async()=>{const p=await import('/src/utils/projectStore.ts');await p.ensureProjectsLoaded();});
 await page.waitForFunction(()=>document.querySelector('[data-tai-liveness="ready"]')||document.querySelector('[data-tai-fallback]'),{},{timeout:45000});
 await page.waitForTimeout(500);r.initial=await measure(page);
 if(r.initial.neuralFallback){r.retryUsed=true;await page.getByRole('button',{name:'Retry visualization',exact:true}).click();}
 await page.waitForFunction(()=>!document.querySelector('[data-tai-fallback]')&&document.querySelector('[data-tai-liveness="ready"]'),{},{timeout:30000});
 await page.waitForTimeout(200);r.live=await measure(page);assert.ok(Object.values(r.live.horizon).every(x=>Number.parseFloat(x)>0),'live Horizon must have real published center/radii');
 await page.screenshot({path:`${out}/live-full-light.png`,animations:'disabled'});
 r.prompts=[];for(const n of [42,300,1000]){await type(('Keep this exact multiline draft.\n'.repeat(40)).slice(0,n));const m=await measure(page);assert.deepEqual(m.stage,r.live.stage);assert.deepEqual(m.neural,r.live.neural);assert.deepEqual(m.horizon,r.live.horizon);assert.equal(m.neuralFallback,null);r.prompts.push(m);}
 await page.screenshot({path:`${out}/live-long-draft-light.png`,animations:'disabled'});await type('');
 for(const mode of ['xai-realtime','qwen-local']){await page.locator(`[data-tai-mode-option="${mode}"]`).click();await page.waitForTimeout(150);const m=await measure(page);assert.deepEqual(m.horizon,r.live.horizon);assert.deepEqual(m.void,r.live.void);}
 await page.locator('[data-composer-readiness]').click();await page.waitForTimeout(150);r.readiness=await measure(page);assert.deepEqual(r.readiness.horizon,r.live.horizon);assert.deepEqual(r.readiness.void,r.live.void);
 // Compile/draw the existing Surface Field's Living program in this isolated profile, then return to preferred Lit.
 await page.evaluate(async()=>{const t=await import('/src/surface/tier.ts');t.setUserTier('living');});
 await page.waitForFunction(()=>document.querySelector('[data-void-deform="live"]')&&document.querySelector('canvas.surface-field[data-ready="1"]'),{},{timeout:20000});
 r.living=await measure(page);assert.equal(r.living.tier.tier,'living');assert.equal(r.living.deform,'live');assert.equal(r.living.surfaceCanvases,1);
 await page.evaluate(async()=>{const t=await import('/src/surface/tier.ts');t.setUserTier('lit');});await page.waitForFunction(()=>document.querySelector('[data-void-deform="geometry"]'));
 const draft='Gate E browser proof — prepare this quiet forest draft without generating.';
 await type(`/generate-xAI ${draft}`);await page.getByRole('button',{name:'Open destination',exact:true}).waitFor();
 await page.locator('[data-composer-destinations]').click();assert.match(await page.locator('[data-composer-destination-popup]').innerText(),/None\. Use Send\/Generate explicitly after arrival/);await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Open destination',exact:true}).click();
 await page.waitForFunction(text=>[...document.querySelectorAll('textarea')].some(el=>el.getBoundingClientRect().width>0&&el.value===text),draft,{timeout:30000});
 r.destination={draft,visiblePrefill:true,sent:false};await page.screenshot({path:`${out}/unsent-destination.png`,animations:'disabled'});
 assert.ok(!calls.some(c=>c.method!=='GET'),JSON.stringify(calls.filter(c=>c.method!=='GET')));assert.ok(!blocked.some(x=>/api\./.test(x)),'no provider request attempted');assert.deepEqual(errors,[]);r.result='PASS';console.log('PASS live Horizon stability, existing Living shader compile and truthful unsent destination navigation');
}finally{r.calls=calls;r.blocked=blocked;r.errors=errors;await browser.close();writeFileSync(`${out}/measurements.json`,JSON.stringify(r,null,2));}
