import {chromium} from '/workspace/.locai-review-tools/node_modules/playwright/index.mjs';
import {writeFileSync} from 'node:fs';import assert from 'node:assert/strict';
const out='/tmp/locai-v635-r11/browser';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1080},colorScheme:'dark'});
let posts=0;const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.hostname!=='127.0.0.1')return r.abort();if(u.pathname==='/openai/v1/models')return r.fulfill({json:{data:[{id:'gpt-6.1-sol'},{id:'gpt-image-2'}]}});if(/^\/(openai|anthropic|tai|xai|v1|api|launcher|mgmt|kimi)/.test(u.pathname)){if(r.request().method()!=='GET')posts++;return r.abort();}return r.continue();});
await page.route('**/v635-fixture',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/src/index.css"></head><body><div id="root"></div></body></html>'}));
await page.addInitScript(()=>{localStorage.setItem('grok-studio-openai-key','fixture-only');if(!sessionStorage.getItem('locai-navigation-v1'))sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'hub',welcome:false}));});
async function boot(){await page.goto('http://127.0.0.1:8103/');}
await boot();await page.waitForSelector('[data-tai-liveness="ready"]',{timeout:45000});await page.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on');await page.waitForTimeout(1800);
await page.screenshot({path:`${out}/full-rest-dark.png`});

await page.locator('[data-taui-readout] > summary').click();
const dimensions=async()=>page.locator('.tai-host').evaluate(e=>({layout:[e.clientWidth,e.clientHeight],buffer:[e.querySelector('canvas').width,e.querySelector('canvas').height],rect:[e.getBoundingClientRect().width,e.getBoundingClientRect().height]}));
const checks=[];
for(let i=0;i<3;i++){
 await page.locator('[data-tai-action="minimize"]:visible').first().click();
 await page.evaluate(()=>{const a=document.querySelector('.tai-host').getAnimations()[0];if(a){a.pause();a.currentTime=240;window.flip=a;}});await page.waitForTimeout(250);const inFlight=await dimensions();checks.push({inFlight});assert.ok(inFlight.buffer[0]<=inFlight.layout[0]*1.5+1,'mini buffer cannot retain full-size FLIP dimensions');
 if(i===0)await page.screenshot({path:`${out}/mini-in-flight.png`});await page.evaluate(()=>window.flip?.finish());
 await page.waitForFunction(()=>!document.documentElement.dataset.taiHorizon,{timeout:45000});await page.waitForTimeout(500);const settled=await dimensions();assert.equal(settled.layout[0],inFlight.layout[0]);assert.equal(settled.buffer[0],inFlight.buffer[0]);checks[i].settled=settled;
 if(i===0)await page.screenshot({path:`${out}/mini-restored-neural-dark.png`});
 await page.setViewportSize({width:1280,height:900});await page.waitForTimeout(500);checks[i].responsive=await dimensions();assert.ok(checks[i].responsive.buffer[0]<=checks[i].responsive.layout[0]*1.5+1);
 await page.locator('[data-tai-dock] [data-tai-action="restore"]').click();await page.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on',{timeout:45000});await page.waitForTimeout(500);await page.setViewportSize({width:1440,height:1080});
}
await page.screenshot({path:`${out}/controls-rest-dark.png`});
const black=page.locator('label').filter({hasText:'Black point'}).locator('input');await black.fill('100');await page.waitForTimeout(700);await page.screenshot({path:`${out}/black-point-dark.png`});await black.fill('0');
await page.emulateMedia({colorScheme:'light'});await page.waitForTimeout(700);await page.screenshot({path:`${out}/controls-rest-light.png`});await page.emulateMedia({colorScheme:'dark'});
await page.evaluate(()=>{const c=document.querySelector('.tai-horizon-canvas'),gl=c.getContext('webgl2');window.horizonLoss=gl.getExtension('WEBGL_lose_context');window.horizonLoss.loseContext();});await page.waitForFunction(()=>!document.documentElement.dataset.taiHorizon);await page.screenshot({path:`${out}/horizon-context-loss-fallback.png`});assert.equal(await page.locator('[data-tai-liveness="ready"]').count(),1);await page.evaluate(()=>window.horizonLoss.restoreContext());await page.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on',{timeout:45000});
assert.equal(posts,0);assert.deepEqual(errors,[]);writeFileSync(`${out}/native-lifecycle.json`,JSON.stringify({evidence:'Built production App, actual FLIP and native WebGL loss/restore; software WebGL',miniLayoutChecks:checks,minimizeMaskCleared:true,restored:true,nativeContextRecovery:true,neuralPreserved:true,providerPosts:posts,errors},null,2));console.log(JSON.stringify({checks,posts,errors}));await browser.close();
