const {chromium}=await import(process.env.LOCAI_PLAYWRIGHT_MODULE || '/workspace/.locai-review-tools/node_modules/playwright/index.mjs');
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const out='docs/qualification/v6.8.3.3/final-visual';const results=[];
for(const theme of ['light','dark'])for(const [name,port] of [['target',5175],['corrected',5174]]){
 const browser=await chromium.launch({executablePath:process.env.LOCAI_CHROMIUM_EXECUTABLE || '/usr/bin/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:960,height:540},colorScheme:theme});const pg=await context.newPage();
 await pg.route('**/visual-fixture',r=>r.fulfill({contentType:'text/html',body:'<html><head><link rel="stylesheet" href="/src/index.css"></head><body><div class="tai-dock"><div class="tai-dock-orb"><div class="tai-host"></div></div></div></body></html>'}));
 await pg.goto(`http://127.0.0.1:${port}/visual-fixture`);
 await pg.evaluate(async(theme)=>{
  document.body.style.background=theme==='light'?'#f1dce7':'#131b27';
  const {TaiScene}=await import('/src/components/tai/taiScene.ts');
  window.visualScene=new TaiScene(document.querySelector('.tai-host'),{quality:'balanced',compact:true,reducedMotion:false,volatility:0.55,adaptive:false});window.visualScene.setActive(true);
 },theme);
 await pg.waitForFunction(()=>window.visualScene.stats().frames>=4,{timeout:60000});
 await pg.screenshot({path:`${out}/mini-${name}-${theme}.png`,clip:{x:660,y:240,width:300,height:300}});
 const stats=await pg.evaluate(()=>({stats:window.visualScene.stats(),size:document.querySelector('.tai-dock-orb').getBoundingClientRect().toJSON(),border:getComputedStyle(document.querySelector('.tai-dock-orb')).borderWidth,background:getComputedStyle(document.querySelector('.tai-dock-orb')).backgroundColor,shadow:getComputedStyle(document.querySelector('.tai-dock-orb')).boxShadow}));
 if(name==='corrected'){
  assert.equal(stats.stats.bloom,true);assert.equal(stats.border,'0px');assert.equal(stats.shadow,'none');
  const alpha=await pg.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{const s=window.visualScene,c=document.querySelector('canvas');s.dirty=true;s.last=0;s.frame(performance.now());const gl=s.renderer.getContext(),p=new Uint8Array(4);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p);resolve([...p]);})));assert.equal(alpha[3],0,'compact corner has no opaque disk/background');stats.corner=alpha;
  if(theme==='light'){
   const video=await pg.evaluate(async()=>{const canvas=document.querySelector('canvas');const recorder=new MediaRecorder(canvas.captureStream(20),{mimeType:'video/webm;codecs=vp9'}),chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);const stopped=new Promise(r=>recorder.onstop=r);recorder.start();await new Promise(r=>setTimeout(r,2000));recorder.stop();await stopped;return [...new Uint8Array(await new Blob(chunks,{type:'video/webm'}).arrayBuffer())];});writeFileSync(`${out}/mini-animation.webm`,Buffer.from(video));
  }
 }
 results.push({name,theme,...stats});await browser.close();
}
for(const theme of ['light','dark']){
 const browser=await chromium.launch({executablePath:process.env.LOCAI_CHROMIUM_EXECUTABLE || '/usr/bin/chromium'}),pg=await browser.newPage({viewport:{width:660,height:350}});
 const imgs=['target','corrected'].map(n=>`<figure><figcaption>${n==='target'?'Old neural renderer + unwanted bezel (f5379c0)':'Corrected transparent mini — owner pending'}</figcaption><img src="data:image/png;base64,${readFileSync(`${out}/mini-${n}-${theme}.png`).toString('base64')}"/></figure>`).join('');await pg.setContent(`<html><style>body{margin:0;display:flex;background:${theme==='light'?'#f1dce7':'#131b27'};color:${theme==='light'?'#111':'#eee'};font:14px sans-serif}figure{margin:10px}img{display:block}</style>${imgs}</html>`);await pg.screenshot({path:`${out}/mini-comparison-${theme}.png`});await browser.close();
}
writeFileSync(`${out}/mini-browser.json`,JSON.stringify(results,null,2));console.log(JSON.stringify(results));
