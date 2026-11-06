const {chromium}=require(process.env.LOCAI_PLAYWRIGHT_PATH || 'playwright');
const fs=require('fs');
(async()=>{const b=await chromium.launch({executablePath:process.env.LOCAI_CHROMIUM_PATH || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const out=require('path').resolve('docs/build-contract/v6.8.6.3/corrective/visuals'),rows=[];
for(const theme of ['light','dark'])for(const width of [1440,800,390]){
 const p=await b.newPage({viewport:{width,height:1000},colorScheme:theme,reducedMotion:'reduce'});const errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const view of ['diagnostics','mini']){
  await p.goto(`http://127.0.0.1:4188/scripts/qualification/fixtures/v6863-preview.html?view=${view}&reply=speaking`,{waitUntil:'domcontentloaded'});await p.waitForSelector(view==='mini'?'[data-tai-dock]':'.ttune');await p.waitForTimeout(500);
  if(view==='mini'){
   await p.getByRole('button',{name:'Stop reply',exact:true}).click();await p.getByRole('button',{name:'End session',exact:true}).waitFor();
   const file=`after-mini-idle-${theme}-${width}.png`;await p.screenshot({path:`${out}/${file}`});
   await p.locator('[data-tai-summon]').click();await p.locator('[data-tai-whisper]').waitFor();await p.waitForTimeout(150);
   if(await p.locator('[data-tai-dock] [data-tai-action="end-session"]').count())throw Error('Duplicate collapsed session control');
   if(await p.locator('[data-tai-whisper] [data-composer-session="stop"]').count()!==1)throw Error('Expected one expanded End control');
  }
  const file=`after-${view}-${theme}-${width}.png`;await p.screenshot({path:`${out}/${file}`});
  const checks=await p.evaluate(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1}));rows.push({view,theme,width,...checks,pageErrors:[...errors],file});
 }
 await p.close();
}
fs.writeFileSync(`${out}/final-browser-checks.json`,JSON.stringify(rows,null,2));await b.close();console.log(JSON.stringify(rows));if(rows.some(r=>r.overflow||r.pageErrors.length))process.exitCode=1;
})();
