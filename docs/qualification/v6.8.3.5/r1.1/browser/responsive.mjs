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
await page.locator('[data-tai-action="minimize"]:visible').first().click();await page.waitForFunction(()=>!document.documentElement.dataset.taiHorizon,{timeout:45000});await page.waitForTimeout(500);const desktop=await dimensions();
await page.setViewportSize({width:600,height:840});await page.waitForTimeout(500);const narrow=await dimensions();assert.equal(narrow.layout[0],132);assert.equal(narrow.buffer[0],132);await page.screenshot({path:`${out}/mini-responsive-600.png`});
await page.setViewportSize({width:1440,height:1080});await page.waitForTimeout(500);await page.locator('[data-tai-dock] [data-tai-action="restore"]').click();await page.waitForFunction(()=>document.documentElement.dataset.taiHorizon==='on',{timeout:45000});const restored=await dimensions();assert.equal(restored.buffer[0],restored.layout[0]);assert.equal(posts,0);assert.deepEqual(errors,[]);writeFileSync(`${out}/responsive.json`,JSON.stringify({desktop,narrow,restored,posts,errors},null,2));await browser.close();
