import {writeFileSync} from 'node:fs';
import {openLitTai,measure} from '/workspace/LocAI-v6852-corrective/docs/build-contract/v6.8.5.2/evidence/harness/browser-lit-common.mjs';
const {browser,page}=await openLitTai({waitForNeural:false});const warnings=[];page.on('console',m=>{if(m.type()==='warning')warnings.push(m.text())});
try{
 const g=(await measure(page)).claim.geom, report=[];
 for(const push of [0,0,0,18,0]){
  await page.evaluate(async({g,push})=>{const v=await import('/src/surface/voidField.ts');v.claimVoid(Symbol('readback-control'),g,{push})},{g,push});await page.waitForTimeout(200);
  report.push(await page.evaluate(({g,push})=>{const c=document.querySelector('canvas.surface-field'),a=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let hash=2166136261,changed=0,maxDelta=0,outside=0,outsideMax=0;for(let i=0;i<a.length;i++){hash=Math.imul(hash^a[i],16777619);if(window.__lastBytes){const d=Math.abs(a[i]-window.__lastBytes[i]);if(d){changed++;maxDelta=Math.max(maxDelta,d);const p=Math.floor(i/4),x=p%c.width,y=Math.floor(p/c.width);if(x<g.x-97||x>g.x+g.w+97||y<g.y-97||y>g.y+g.h+97){outside++;outsideMax=Math.max(outsideMax,d)}}}}window.__lastBytes=new Uint8ClampedArray(a);return{push,hash:(hash>>>0).toString(16),changed,maxDelta,outside,outsideMax}}, {g,push}));
 }
 const result={report,warnings};console.log(JSON.stringify(result,null,2));writeFileSync('/workspace/artifacts/LocAI-v6.8.5.2-e1-corrective/canvas-readback-control.json',JSON.stringify(result,null,2));
}finally{await browser.close()}
