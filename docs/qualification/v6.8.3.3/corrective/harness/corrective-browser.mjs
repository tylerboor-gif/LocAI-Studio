import {open} from './corrective-harness.mjs';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const results=[];
for(const [w,h,pinned] of [[1440,900,'1'],[1920,1080,'0']]) {
 const {browser,pg}=await open({w,h,pinned});
 await pg.keyboard.press('Escape');
 const geometry=await pg.evaluate(()=>{const sels=['.main-content','.studio-pagehead','[data-page-mount="hub"]','.hub','.hub-main','[data-job-sticky-header]'];return Object.fromEntries(sels.map(s=>{const e=document.querySelector(s);if(!e)return [s,null];const r=e.getBoundingClientRect();return [s,{top:r.top,height:r.height,bottom:r.bottom,scroll:e.scrollHeight,client:e.clientHeight,overflow:getComputedStyle(e).overflowY}]}));});
 assert.equal(Math.round(h-geometry['.hub-main'].bottom),12);
 await pg.click('[data-context-chip="blocked"] > summary');
 const before=await pg.locator('[data-context-chip="blocked"] .mc-pop').boundingBox();
 // Simulates a layout-only rail change while the popover remains open; actual Pin clicks dismiss it.
 await pg.evaluate(()=>{const e=document.querySelector('.app-shell');e.setAttribute('data-rail',e.getAttribute('data-rail')==='on'?'off':'on');});
 await pg.waitForTimeout(250);
 const after=await pg.locator('[data-context-chip="blocked"] .mc-pop').boundingBox();
 const bound=await pg.evaluate(()=>innerWidth-parseFloat(getComputedStyle(document.querySelector('.app-shell')).getPropertyValue('--rail-w')));
 assert.ok(after.x+after.width<=bound,'popover stays inside updated workspace');
 await pg.getByRole('button',{name:'Close '+await pg.locator('[data-context-chip="blocked"] > summary').getAttribute('title'),exact:true}).click();
 assert.equal(await pg.locator('[data-context-chip="blocked"]').getAttribute('open'),null);
 assert.equal(await pg.evaluate(()=>document.activeElement?.tagName),'SUMMARY');
 await pg.evaluate(p=>document.querySelector('.app-shell').setAttribute('data-rail',p==='1'?'on':'off'),pinned);await pg.waitForTimeout(150);
 const drawerBound=await pg.evaluate(()=>innerWidth-parseFloat(getComputedStyle(document.querySelector('.app-shell')).getPropertyValue('--rail-w')));
 await pg.getByRole('button',{name:'Verification',exact:true}).first().click();
 const drawer=await pg.locator('.hub-drawer').boundingBox();
 assert.ok(drawer.x+drawer.width<=drawerBound,'artifact inspector stays clear of pinned rail');
 await pg.keyboard.press('Escape');
 assert.equal(await pg.locator('.hub-drawer').count(),0);
 assert.equal(await pg.evaluate(()=>document.activeElement?.textContent),'Verification');
 await pg.screenshot({path:`docs/qualification/v6.8.3.3/corrective/hub-${w}.png`});
 results.push({viewport:[w,h],pinned,geometry,popover:{before,after},drawer});await browser.close();
}
const {browser,pg}=await open({w:1440,h:900,page:'roundtable',seed:false});
results.push({comparison:'roundtable',geometry:await pg.evaluate(()=>{const e=document.querySelector('.main-content'),r=e.getBoundingClientRect();return {top:r.top,height:r.height,bottom:r.bottom,documentHeight:document.documentElement.scrollHeight};})});await browser.close();
writeFileSync('docs/qualification/v6.8.3.3/corrective/browser-layout.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
