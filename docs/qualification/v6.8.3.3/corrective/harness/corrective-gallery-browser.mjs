import {open} from './corrective-harness.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const results=[];
for(const [w,h] of [[1440,900],[900,900]]){
 const {browser,pg}=await open({w,h,page:'hub-test-lab',seed:false});
 await pg.getByText('Radial Send To',{exact:true}).first().click();
 await pg.getByRole('tab',{name:'Gallery entry preview · not promoted'}).click();
 await pg.waitForSelector('[data-gallery-entry-preview] [role="menu"][aria-label="Send to"]');await pg.waitForTimeout(500);
 const data=await pg.evaluate(()=>{const card=document.querySelector('[data-gallery-entry-preview]'),r=card.getBoundingClientRect();const menu=card.querySelector('.radial-wheel,.radial-list'),m=menu.getBoundingClientRect();const providers=[...card.querySelectorAll('button[data-radial-provider]')].map(e=>({name:e.getAttribute('aria-label'),accent:getComputedStyle(e).getPropertyValue('--provider-accent'),color:getComputedStyle(e).color}));return {layout:document.querySelector('.radial-send-to').getAttribute('data-layout'),card:[r.x,r.y,r.width,r.height],menu:[m.x,m.y,m.width,m.height],providers,source:document.querySelector('[data-preview-source]').getAttribute('data-preview-source'),launcher:!!card.querySelector('[data-radial-send-to]')};});
 assert.equal(data.launcher,false);if(w===900)assert.equal(data.layout,'list','narrow workspace uses list fallback');assert.equal(data.source,'fixture');assert.ok(data.menu[0]>=data.card[0]);assert.ok(data.menu[0]+data.menu[2]<=data.card[0]+data.card[2]+1);
 await pg.locator('button[data-radial-provider="1"]').click();
 assert.equal(await pg.locator('[data-route="chat:openai"]').getAttribute('aria-disabled'),'true');
 await pg.locator('[data-route="chat:openai"]').evaluate(e=>e.click());
 assert.equal(await pg.locator('[data-attachment-draft]').count(),0,'unconnected route cannot create attachment draft');
 await pg.keyboard.press('Escape');
 await pg.screenshot({path:`docs/qualification/v6.8.3.3/corrective/gallery-${w}.png`});
 results.push(data);await browser.close();
}
writeFileSync('docs/qualification/v6.8.3.3/corrective/gallery-browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
