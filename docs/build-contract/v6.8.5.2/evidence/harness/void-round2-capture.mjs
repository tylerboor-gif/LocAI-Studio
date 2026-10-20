// E1 owner review round 2. Real app in an isolated Chromium profile; scripted launcher only. No native/provider session.
import { strict as assert } from 'node:assert';
import { mkdirSync, writeFileSync } from 'node:fs';
import { openLitTai, measure } from './browser-lit-common.mjs';
const out=process.argv[2];assert.ok(out);mkdirSync(out,{recursive:true});
const report={at:new Date().toISOString(),environment:'Linux Chromium, Lit Canvas2D, software neural WebGL; isolated profile; launcher fixtures; $0',runs:{}};
const selected=name=>!process.env.LOCAI_VISUAL_CASES||process.env.LOCAI_VISUAL_CASES.split(',').includes(name);
const shot=(page,name)=>page.screenshot({path:`${out}/${name}.png`,animations:'disabled'});
const input=page=>page.locator('[data-void-presentation] textarea');
async function type(page,text){await input(page).focus();await page.keyboard.press('Control+A');await page.keyboard.insertText(text);await page.waitForTimeout(220);assert.equal(await input(page).inputValue(),text);}
async function geometry(page){return page.evaluate(()=>{const r=el=>{const b=el.getBoundingClientRect();return{x:b.x,y:b.y,w:b.width,h:b.height};};const rail=document.querySelector('.taui-rail-context');return{composer:r(document.querySelector('[data-void-presentation]')),rail:r(rail),railFont:getComputedStyle(rail.querySelector('p')).fontSize,grid:getComputedStyle(document.querySelector('[data-taui]')).gridTemplateColumns};});}
async function ab(page,name){
  const before=await measure(page),pairs=[];
  for(const push of [0,22]){
    await page.evaluate(async({geom,push})=>{const vf=await import('/src/surface/voidField.ts');window.__round2Probe??=Symbol('round2');vf.claimVoid(window.__round2Probe,geom,{push});},{geom:before.claim.geom,push});
    await page.waitForTimeout(140);const m=await measure(page);assert.deepEqual(m.void,before.void);assert.equal(m.claim.band,44);
    await shot(page,`${name}-${push?'on':'off'}`);
    const box=m.void;await page.screenshot({path:`${out}/${name}-${push?'on':'off'}-detail.png`,clip:{x:Math.max(0,box.x-48),y:Math.max(0,box.y-48),width:Math.min(box.w+96,page.viewportSize().width-Math.max(0,box.x-48)),height:Math.min(box.h+96,page.viewportSize().height-Math.max(0,box.y-48))}});
    pairs.push(m);
  }
  await page.evaluate(async()=>{const vf=await import('/src/surface/voidField.ts');vf.releaseVoid(window.__round2Probe);window.dispatchEvent(new Event('locai:surface-layout'));});await page.waitForTimeout(100);
  return pairs; // Screen evidence only. The previously disclosed exact raw-pixel diagnostic remains unresolved.
}
for(const colorScheme of ['light','dark']){
  if(!selected(colorScheme))continue;
  const r=report.runs[colorScheme]={},b=await openLitTai({colorScheme});const{browser,page,calls,errors}=b;
  try{
    // The isolated profile has never entered Projects. Load the real shared name store before testing a route.
    await page.evaluate(async()=>{const projects=await import('/src/utils/projectStore.ts');await projects.ensureProjectsLoaded();});
    r.initial=await measure(page);r.layout=await geometry(page);
    assert.equal(r.layout.rail.w,250,'qualified experiment track restored at this viewport');assert.equal(r.layout.railFont,'12.5px');
    assert.equal(r.initial.black,'rgb(0, 0, 0)');assert.equal(r.initial.tier.tier,'lit');assert.equal(r.initial.deform,'geometry');
    assert.equal(r.initial.composerCount,1);assert.equal(r.initial.surfaceCanvases,1);
    await shot(page,`full-${colorScheme}`);
    const before=await measure(page);
    await page.locator('[data-composer-readiness]').click();await page.locator('[data-composer-readiness-state]').waitFor();await page.waitForTimeout(200);
    r.readiness=await measure(page);assert.deepEqual(r.readiness.void,before.void);await shot(page,`readiness-${colorScheme}`);
    await page.locator('[data-composer-readiness-popup] button').click();
    r.models=[];
    for(const mode of ['xai-realtime','gemini-live-free','qwen-local']){
      await page.locator(`[data-tai-mode-option="${mode}"]`).click();await page.waitForTimeout(180);const m=await measure(page);
      assert.deepEqual(m.void,before.void,'model selection never resizes the composer');assert.deepEqual(m.horizon,before.horizon);r.models.push({mode,...m});await shot(page,`model-${mode}-${colorScheme}`);
    }
    assert.equal(await page.locator('[data-tai-contextual-settings] [data-taui-voice]').count(),0);
    assert.equal(await page.locator('[data-tai-contextual-settings] [data-tai-probe]').count(),0);
    r.prompts=[];
    for(const n of [42,300,1000]){
      await type(page,('Please consider this recording setup and explain it carefully.\n'.repeat(30)).slice(0,n));const m=await measure(page);
      assert.deepEqual(m.stage,before.stage);assert.deepEqual(m.neural,before.neural);assert.deepEqual(m.horizon,before.horizon);assert.ok(m.input.rect.h<=148.1);r.prompts.push(m);
    }
    assert.ok(r.prompts.at(-1).input.scrollHeight>r.prompts.at(-1).input.clientHeight);await shot(page,`prompt-1000-${colorScheme}`);await type(page,'');
    // Real navigation plan, still unsent. Lengthy explanations live in the on-demand destination detail.
    await type(page,'/generate-xAI a quiet forest');r.destination=await measure(page);assert.deepEqual(r.destination.void,before.void);
    assert.equal(await page.locator('[data-composer-primary]').innerText(),'Open destination');
    await page.locator('.taui-destination-menu > summary').click();await shot(page,`destination-details-${colorScheme}`);await page.keyboard.press('Escape');await type(page,'');
    assert.equal(await page.locator('[data-composer-primary]').count(),0,'no redundant disabled destination action');
    r.fullAB=await ab(page,`lit-full-${colorScheme}`);
    // Script only the existing native speech bridge: deferred launch for loading, NDJSON roster for Lee, explicit error.
    await page.evaluate(()=>{
      const original=window.fetch.bind(window);let stream;const enc=new TextEncoder();window.__voiceCalls=[];window.__voiceFail=false;
      window.fetch=async(input,init)=>{
        const path=String(input);if(!path.startsWith('/launcher/tai/speech/'))return original(input,init);
        const cmd=init?.body?JSON.parse(init.body).cmd:null;window.__voiceCalls.push({path,cmd});
        if(path.endsWith('/launch')){if(window.__voiceFail)return Response.json({error:'Scripted roster unavailable'},{status:503});await new Promise(resolve=>{window.__finishVoiceLaunch=resolve;});return Response.json({ok:true});}
        if(path.endsWith('/events'))return new Response(new ReadableStream({start(c){stream=c;}}));
        if(path.endsWith('/command')){
          setTimeout(()=>{if(cmd==='hello')stream.enqueue(enc.encode(JSON.stringify({type:'ready',transcriberAvailable:true,runtime:'apple-speech'})+'\n'));
            if(cmd==='voices')stream.enqueue(enc.encode(JSON.stringify({type:'voices',voices:[{id:'com.apple.voice.enhanced.en-US.Lee.technical-identity',label:'Lee',locale:'en-US'}]})+'\n'));},20);
          return Response.json({ok:true});
        }
        return original(input,init);
      };
    });
    await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.getByRole('button',{name:/Voice voice: Voice · Loading/}).waitFor();
    r.voiceLoading=await measure(page);assert.deepEqual(r.voiceLoading.void,before.void);await shot(page,`voice-loading-${colorScheme}`);
    await page.evaluate(()=>window.__finishVoiceLaunch());await page.getByRole('option',{name:'Lee · en-US'}).click();
    await page.getByRole('button',{name:'Voice voice: Voice · Lee'}).waitFor();r.voiceLoaded=await measure(page);assert.deepEqual(r.voiceLoaded.void,before.void);await shot(page,`voice-loaded-${colorScheme}`);
    await page.locator('.taui-composer-bar [data-taui-voice] button').click();await page.evaluate(()=>{window.__voiceFail=true;});await page.getByRole('button',{name:'Refresh voices',exact:true}).click();
    await page.getByRole('button',{name:'Voice voice: Voice unavailable'}).waitFor();r.voiceUnavailable=await measure(page);assert.deepEqual(r.voiceUnavailable.void,before.void);await shot(page,`voice-unavailable-${colorScheme}`);await page.keyboard.press('Escape');
    r.voiceCalls=await page.evaluate(()=>window.__voiceCalls);assert.ok(r.voiceCalls.every(c=>!c.cmd||['hello','voices'].includes(c.cmd)),'roster discovery never starts capture/speech');
    await page.getByRole('button',{name:'Minimize',exact:true}).first().click();await page.locator('[data-tai-summon]').click();await page.waitForTimeout(600);
    await page.locator('[data-void-presentation="mini"]').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished.catch(()=>{})));});
    r.mini=await measure(page);assert.equal(r.mini.black,'rgb(0, 0, 0)');assert.equal(r.mini.composerCount,1);assert.equal(await page.locator('[data-tai-whisper] [data-composer-readiness]').count(),1);
    r.miniAB=await ab(page,`lit-mini-${colorScheme}`);await page.keyboard.press('Escape');assert.equal(await page.locator('[data-tai-whisper]').count(),0);
    assert.equal(await page.locator('[data-tai-session="stop"]').count(),0);assert.ok(!calls.some(c=>c.method!=='GET'),'readiness/model changes made no launcher mutations');
    r.calls=calls;r.errors=errors;assert.deepEqual(errors,[]);
  }finally{await browser.close();writeFileSync(`${out}/measurements.json`,JSON.stringify(report,null,2));}
}
for(const colorScheme of ['light','dark']){
  if(!selected(`reduced-${colorScheme}`))continue;
  const{browser,page}=await openLitTai({colorScheme,reducedMotion:'reduce',waitForNeural:false});
  try{const before=await measure(page);assert.equal(before.deform,'static');assert.equal(before.black,'rgb(0, 0, 0)');await type(page,'long prompt\n'.repeat(90));const after=await measure(page);assert.deepEqual(after.stage,before.stage);assert.deepEqual(after.neural,before.neural);assert.deepEqual(after.horizon,before.horizon);report.runs[`reduced-${colorScheme}`]={before,after};await shot(page,`reduced-${colorScheme}`);}
  finally{await browser.close();writeFileSync(`${out}/measurements.json`,JSON.stringify(report,null,2));}
}
console.log('PASS: E1 round 2 real-app geometry, controls, voice states, local Lit ON/OFF and reduced motion. Raw-pixel diagnostic remains unresolved.');
