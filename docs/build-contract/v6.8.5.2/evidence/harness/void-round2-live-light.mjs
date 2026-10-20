// Supplemental light-mode capture after preflight completed. One existing Retry control is allowed if software
// WebGL times out at startup. Record that condition; never hide it or alter renderer/watchdog behavior.
import { strict as assert } from 'node:assert';
import { mkdirSync,writeFileSync } from 'node:fs';
import { openLitTai,measure } from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const b=await openLitTai({colorScheme:'light'}),{browser,page}=b;
const r={at:new Date().toISOString(),source:'e8a28e8d176d1c3959788537c71b4aabb7525e02',initial:await measure(page),retried:false};
try{
  if(r.initial.neuralFallback){r.retried=true;await page.getByRole('button',{name:'Retry visualization',exact:true}).click();}
  await page.waitForFunction(()=>!document.querySelector('[data-tai-fallback]')&&document.querySelector('[data-tai-liveness="ready"]'),{},{timeout:20000});
  r.ready=await measure(page);assert.equal(r.ready.neuralFallback,null);
  for(const presentation of ['full','mini']){
    if(presentation==='mini'){
      await page.getByRole('button',{name:'Minimize',exact:true}).first().click();await page.locator('[data-tai-summon]').click();
      await page.locator('[data-void-presentation="mini"]').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});
    }
    const before=await measure(page);r[presentation]=[];
    for(const push of [0,22]){
      await page.evaluate(async({geom,push})=>{const v=await import('/src/surface/voidField.ts');window.__probe??=Symbol('supplemental');v.claimVoid(window.__probe,geom,{push});},{geom:before.claim.geom,push});
      await page.waitForTimeout(120);const m=await measure(page);assert.deepEqual(m.void,before.void);assert.equal(m.neuralFallback,null);r[presentation].push(m);
      await page.screenshot({path:`${out}/live-lit-${presentation}-light-${push?'on':'off'}.png`,animations:'disabled'});
    }
    await page.evaluate(async()=>{const v=await import('/src/surface/voidField.ts');v.releaseVoid(window.__probe);window.dispatchEvent(new Event('locai:surface-layout'));});
  }
  r.result='PASS live Lit light Full/Mini ON/OFF at settled geometry; no pixel-exact claim';console.log(r.result);
}finally{await browser.close();writeFileSync(`${out}/measurements.json`,JSON.stringify(r,null,2));}
