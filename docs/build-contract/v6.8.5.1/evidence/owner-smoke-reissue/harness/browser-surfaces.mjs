import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const out='/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/browser';await mkdir(out,{recursive:true});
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
 if(path==='/tai/telemetry/summary')return json({window:50,shareAnsweredByApple:.44,shareAssisted:.72,medianRouteMs:210,medianFirstWordMsByMode:{'qwen-apple':{medianMs:920,n:24},'qwen-local':{medianMs:2100,n:26}},reaskRateByAnswerer:{apple:{rate:.08,n:22},qwen:{rate:.04,n:28}},estimatedQwenTimeSaved:{perTurnMs:1180,totalMs:25960,controlN:26,appleN:22,basis:'Scripted layout fixture, not measured Mac performance.'}});
 if(path==='/tai/telemetry/rules')return json({thresholds:{minSamples:10,demoteRate:.3,windowTurns:50},rules:[],changes:[]});
 if(path==='/tai/telemetry/decisions')return json({decisions:[{id:'layout-1',kind:'route',at:Date.now(),choice:'qwen',tier:'local',typed:{intent:'reasoning'},timings:{routeMs:210},reason:'Scripted layout fixture: the question needs grounded reasoning beyond the short on-device fast lane. The existing controller keeps this response within the same conversation.'}]});
 if(path==='/tai/telemetry/turns')return json({turns:[]});
 if(path==='/tai/native/status')return json({mode:'fixture',platform:'linux',building:false,apps:{voice:{state:'stopped',hello:null,manifest:[],lastError:null},senses:{state:'stopped',hello:null,manifest:[],lastError:null}},build:{voice:{freshness:'fresh',bundle:'LocAI fixture.app'},senses:{freshness:'fresh',bundle:'LocAI fixture.app'}},lastBuild:null,protocol:'fixture',receipts:0});
 return json({ok:true,capabilities:[],entries:[],turns:[],decisions:[],fingerprints:[],records:[]});
});
const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|horizon/i.test(m.text()))errors.push(m.text());});
const checks=[];
try{
 await p.goto('http://127.0.0.1:6851');await p.locator('[data-tai-vision]').waitFor({timeout:90000});
 const input=p.locator('#tl-command'),composer=p.locator('[data-tai-composer]'),stage=p.locator('.taui-stage');
 for(const [width,height] of [[1440,900],[1000,800],[760,850]]){
  await p.setViewportSize({width,height});await input.fill('');await p.waitForTimeout(250);
  const baseline={composer:await composer.boundingBox(),stage:await stage.boundingBox()};
  for(const text of ['h','he','']){
   await input.fill(text);await p.waitForTimeout(150);const current={composer:await composer.boundingBox(),stage:await stage.boundingBox()};
   if(Math.abs(current.composer.height-baseline.composer.height)>1||Math.abs(current.stage.height-baseline.stage.height)>1)throw Error('single-character layout shifted '+JSON.stringify({width,text,baseline,current}));
   checks.push({case:'composer geometry',width,text,baseline,current});
  }
  await input.fill('Short ordinary question');await p.screenshot({path:out+`/composer-${width}-dark.png`});
  await input.fill(Array(18).fill('An intentionally long multiline draft.').join('\n'));await p.waitForTimeout(200);
  const bounds=await input.boundingBox();if(bounds.height>149)throw Error('multiline unbounded');checks.push({case:'bounded multiline',width,bounds});
 }
 await p.setViewportSize({width:1440,height:900});await input.fill('/gallery Draft stays unsent');
 await p.getByRole('tab',{name:'TAI Tuning',exact:true}).click();await p.locator('[data-ttune-area="diagnostics"]').click();
 const di=p.locator('.ttune-diagnostics');await di.waitFor();
 for(const name of ['Intelligence · last 50 turns','TAI activity','Native apps'])await di.locator('summary').filter({hasText:name}).first().click();
 await p.locator('[data-intelligence-panel] dd').first().waitFor();await p.locator('[data-tai-activity] [data-decision-kind]').waitFor();await p.locator('[data-native-apps]').waitFor();
 for(const [width,height] of [[1440,900],[1000,800],[760,850]]){
  await p.setViewportSize({width,height});if(width===760){checks.push({case:'inherited shell constraint',note:'At 760px both pinned global rails leave 148px for the workspace. Use the existing Unpin control for the narrow diagnostic inspection; no global shell redesign in this reissue.'});await p.getByRole('button',{name:'Unpin',exact:true}).click();}await p.waitForTimeout(250);
  const metrics=await di.evaluate(e=>({client:e.clientWidth,scroll:e.scrollWidth,cards:[...e.querySelectorAll('.tn-apps>div')].map(x=>x.getBoundingClientRect().width),reason:e.querySelector('.tn-decisions li>span')?.getBoundingClientRect().width}));
  if(metrics.scroll>metrics.client+1||metrics.cards.some(x=>x<240)||metrics.reason<240)throw Error('diagnostic readability failed '+JSON.stringify({width,metrics}));
  checks.push({case:'diagnostic widths',width,metrics});
  await p.locator('[data-intelligence-panel]').scrollIntoViewIfNeeded();await p.screenshot({path:out+`/diagnostics-intelligence-${width}-dark.png`});
  await p.locator('[data-tai-activity]').scrollIntoViewIfNeeded();await p.screenshot({path:out+`/diagnostics-activity-${width}-dark.png`});
 }
 await p.emulateMedia({colorScheme:'light'});await p.locator('[data-native-apps]').scrollIntoViewIfNeeded();await p.screenshot({path:out+'/diagnostics-native-760-light.png'});
 await p.setViewportSize({width:1440,height:900});await p.getByRole('tab',{name:'TAI Companion',exact:true}).click();
 if(await input.inputValue()!=='/gallery Draft stays unsent')throw Error('draft lost across Tuning');
 if(calls.some(x=>x.path==='/tai/local/generate'||x.path==='/tai/native/look'))throw Error('UI inspection triggered inference or capture');
 await input.fill('');await p.screenshot({path:out+'/composer-1440-light.png'});
 await writeFile(out+'/surfaces-receipt.json',JSON.stringify({browser:await b.version(),checks,calls,blocked,errors,scope:'Isolated production UI with scripted diagnostics. No Mac performance or live-provider claims.'},null,2));
 if(errors.length)throw Error(JSON.stringify(errors));
}finally{await b.close();}
