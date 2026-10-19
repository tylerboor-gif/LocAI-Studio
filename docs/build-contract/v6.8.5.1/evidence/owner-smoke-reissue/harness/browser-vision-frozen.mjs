import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const out='/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/browser-frozen';await mkdir(out,{recursive:true});
const jpeg=await readFile('/tmp/locai-v685-qualification/scripts/tai-native/fixture-look/camera.jpg'),preview='data:image/jpeg;base64,'+jpeg.toString('base64'),sha256=createHash('sha256').update(jpeg).digest('hex');
const identity={id:'mlx-community/Qwen3.5-4B-MLX-4bit',runtime:'mlx-vlm',runtimeVersion:'0.7.8',fixture:false,configSha256:'c'.repeat(64),contextTokens:16384};
let qwen='stopped',check=null,source='camera',seq=0;
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox','--enable-unsafe-swiftshader']});
const c=await b.newContext({viewport:{width:1440,height:900},colorScheme:'dark'}),calls=[],blocked=[],errors=[];
await c.addInitScript(()=>{sessionStorage.setItem('locai-navigation-v1',JSON.stringify({page:'hub-test-lab',space:'xai',welcome:false}));localStorage.setItem('locai-rail-pinned','1');});
await c.route('**/*',async route=>{
 const u=new URL(route.request().url()); if(u.host!=='127.0.0.1:6851'){blocked.push(u.origin+u.pathname);return route.abort();}
 if(!u.pathname.startsWith('/launcher/'))return route.continue();
 const path=u.pathname.slice('/launcher'.length),body=route.request().postDataJSON()??{};calls.push({path,body});
 const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 const stream=frames=>route.fulfill({status:200,contentType:'application/x-ndjson',body:frames.map(x=>JSON.stringify(x)+'\n').join('')});
 if(path==='/tai/local/status')return json({state:qwen,configured:{pythonExists:true,modelExists:true},health:{identity},vision:{check}});
 if(path==='/tai/local/launch'){qwen='ready';return json({ok:true},202);}
 if(path==='/tai/local/stop'){qwen='stopped';return json({ok:true});}
 if(path==='/tai/local/vision-check'){check={passed:true,cases:[],fixture:true,at:Date.now(),ms:1600,mlxPeakMemoryGb:3.8};return json(check);}
 if(path==='/tai/native/consent/grant')return json({consentRef:'test-consent',expiresAt:Date.now()+120000});
 if(path==='/tai/native/invoke')return stream([{t:'result',receipt:{callId:'fixture-call',module:body.module,op:body.op,resultClass:'ok',ms:1},result:body.op==='cameras'?{cameras:[{id:'cam-1',label:'Fixture camera'}]}:body.op==='targets'?{targets:[{id:'window-1',kind:'window',label:'Fixture LocAI window'}],permission:'granted'}:{}}]);
 if(path==='/tai/native/look'){source=body.source;return json({imageRef:'img-'+String(++seq).padStart(18,'0'),expiresAt:Date.now()+120000,sha256,preview,source,width:320,height:240,bytes:jpeg.length,captureMs:40,cameraStopped:true,target:body.target,kept:false,fixture:true,meanLuminance:100,luminanceSpread:40});}
 if(path==='/tai/local/generate'){const requestId=body.requestId;return stream([{type:'started',requestId,identity},{type:'context',requestId,modality:'image',image:{source,format:'jpeg',width:320,height:240,tokens:80}},{type:'text',requestId,text:'Fixture response: a red mug is visible. '+('Visible evidence belongs to this approved still; possible causes remain hypotheses. '.repeat(50))},{type:'metrics',requestId,imageDiscarded:true},{type:'completed',requestId,metrics:{completionMs:1200}}]);}
 if(path.startsWith('/tai/memory/'))return json({error:'not part of visual fixture'},503);
 if(path==='/tai/native/status')return json({mode:'fixture',platform:'linux',building:false,apps:{voice:{state:'stopped',hello:null,manifest:[],lastError:null},senses:{state:'stopped',hello:null,manifest:[],lastError:null}},build:{voice:{freshness:'current'},senses:{freshness:'current'}},lastBuild:null,protocol:'fixture',receipts:0});
 return json({ok:true,capabilities:[],entries:[],turns:[],decisions:[],fingerprints:[],records:[]});
});
const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|horizon/i.test(m.text()))errors.push(m.text());});
const checks=[];
try{
 await p.goto('http://127.0.0.1:6851');await p.locator('[data-tai-vision]').waitFor({timeout:90000});
 await p.locator('[data-tai-mode-selector]').selectOption('qwen-text');await p.locator('[data-tai-session="start"]').click();
 const stage=p.locator('.taui-stage'),trigger=p.locator('[data-tai-vision] button');await p.waitForTimeout(350);
 const before=await stage.boundingBox();await trigger.click();const dialog=p.getByRole('dialog',{name:'Vision Evidence / Look Results',exact:true});await dialog.waitFor();
 const after=await stage.boundingBox();if(Math.abs(before.height-after.height)>1)throw Error('vision entry changed stage height');
 await dialog.getByRole('button',{name:'Choose camera',exact:true}).click();await dialog.getByRole('button',{name:'Take one camera still',exact:true}).click();await dialog.getByRole('button',{name:'Show TAI this image',exact:true}).waitFor();
 const footerLast=dialog.getByRole('button',{name:'Discard image',exact:true});await footerLast.focus();await p.keyboard.press('Tab');if(!(await dialog.locator('button').first().evaluate(e=>e===document.activeElement)))throw Error('Tab escaped dialog');await p.keyboard.press('Shift+Tab');if(!(await footerLast.evaluate(e=>e===document.activeElement)))throw Error('reverse Tab escaped dialog');checks.push({case:'keyboard trap',pass:true});
 for(const [width,height]of[[1440,900],[1000,800],[760,850]]){
  await p.setViewportSize({width,height});const d=await dialog.boundingBox(),action=await dialog.getByRole('button',{name:'Show TAI this image',exact:true}).boundingBox();
  const overflow=await dialog.evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth}));if(overflow.scroll>overflow.client+1||action.y+action.height>height||d.y<0)throw Error('unreachable action '+JSON.stringify({width,d,action,overflow}));
  checks.push({case:'confirmation geometry',width,height,d,action,overflow});await p.screenshot({path:out+`/vision-confirm-${width}-dark.png`});
 }
 await p.setViewportSize({width:1440,height:900});await dialog.getByRole('button',{name:'Show TAI this image',exact:true}).click();await dialog.locator('.tai-vision-answer').waitFor();await p.screenshot({path:out+'/vision-long-answer-dark.png'});
 await p.keyboard.press('Escape');if(await dialog.count())throw Error('Escape did not close');if(!(await trigger.evaluate(e=>e===document.activeElement)))throw Error('focus not restored');
 const exp=p.getByRole('button',{name:'Export conversation',exact:true}).first();await exp.click();await p.getByRole('menu',{name:'Export format'}).waitFor();await p.screenshot({path:out+'/conversation-export-dark.png'});await p.keyboard.press('Escape');
 await p.evaluate(async()=>{const l=await import('/src/utils/tai/senses/look.ts');const id=l.requestLook('camera');l.setLookPhase('capturing',{source:'camera'},id);});await p.keyboard.press('Escape');
 await p.reload(); await p.locator('[data-tai-vision]').waitFor();
 await p.locator('[data-tai-liveness="ready"]').waitFor(); await p.waitForTimeout(600);
 // Pure visual fixture events through the same Look state bus, not claims of camera/MLX execution.
 for(const kind of ['camera','screen']){
  await p.evaluate(async({kind,preview,sha256})=>{
    const l=await import('/src/utils/tai/senses/look.ts');l.discardLook();const id=l.requestLook(kind);l.setLookPhase('capturing',{source:kind},id);
    if(kind==='screen'){
      l.showCapture({imageRef:'img-0123456789abcdef01',expiresAt:Date.now()+120000,preview,sha256,source:kind,width:320,height:240,bytes:4204,captureMs:1,kept:false,fixture:true,meanLuminance:100,luminanceSpread:40},{operationId:id});
      await l.confirmLook({question:'Visual fixture'},async()=>({ok:true,confirmed:true}));l.takeLook('Visual fixture');l.lookProgress('examining',id);
    }
  },{kind,preview,sha256});
  await p.waitForTimeout(1600);
  const visual=await p.evaluate(async()=>{const h=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/components/tai/horizon/horizonBus.ts'))?.name ?? '/src/components/tai/horizon/horizonBus.ts');return {kind:h.horizon.state.visionKind,stage:h.horizon.state.visionStage,clip:document.querySelector('.tai-host')?.style.clipPath,host:{w:document.querySelector('.tai-host')?.clientWidth,h:document.querySelector('.tai-host')?.clientHeight}};});
  if(kind==='camera'){const pts=[...visual.clip.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)].map(m=>Math.hypot((Number(m[1])-50)/100*visual.host.w,(Number(m[2])-50)/100*visual.host.h));if(pts.length!==7||Math.max(...pts)-Math.min(...pts)>1.5)throw Error('iris pixel radius stretched '+JSON.stringify(pts));}
  checks.push({case:'sight visual fixture',...visual}); if(visual.kind!==kind||kind==='camera'&&!visual.clip)throw Error('sight state/clip missing '+JSON.stringify(visual));
  await p.screenshot({path:out+`/horizon-${kind}-dark.png`});
 }
 if(await p.locator('[data-horizon-fallback]').count())throw Error('horizon fallback visible');
 await p.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});await p.evaluate(async()=>{const h=await import(performance.getEntriesByType('resource').find(e=>e.name.includes('/src/components/tai/horizon/horizonBus.ts'))?.name ?? '/src/components/tai/horizon/horizonBus.ts');h.horizon.publish({visionKind:'screen',visionStage:'examining',reduced:true});});await p.waitForTimeout(400);await p.screenshot({path:out+'/horizon-screen-light-reduced.png'});
 await p.evaluate(async()=>{const l=await import('/src/utils/tai/senses/look.ts');l.discardLook();});await p.waitForTimeout(1300);const released=await p.locator('.tai-host').evaluate(e=>e.style.clipPath);if(released)throw Error('iris clip survived cancellation '+released);checks.push({case:'cancelled visual release',clip:released});
 checks.push({scope:'Actual production React/DOM/CSS/horizon in isolated Chromium; scripted launcher only, no real camera/MLX/Mac claims'});
 await writeFile(out+'/vision-receipt.json',JSON.stringify({browser:await b.version(),checks,calls,blocked,errors},null,2));if(errors.length)throw Error(JSON.stringify(errors));
}finally{await b.close();}
