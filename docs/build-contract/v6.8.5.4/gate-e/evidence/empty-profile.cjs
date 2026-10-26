const {chromium}=require('/workspace/.locai-review-tools/node_modules/playwright');
const fs=require('node:fs');
const out='/workspace/artifacts/LocAI-v6854/gate-e';fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const records=[];
 try{for(let run=0;run<5;run++){
  const p=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce',timezoneId:'America/New_York'});
  const writes=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/launcher/')){if(r.request().method()==='POST')writes.push(u.pathname);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(u.pathname==='/launcher/tai/local/status'?{state:'stopped',configured:{pythonExists:true,modelExists:true}}:{ok:true})});}if(!['localhost','127.0.0.1'].includes(u.hostname))return r.abort();return r.continue();});
  await p.addInitScript(()=>{
   const probe=window.__hubProbe={longTasks:[],gaps:[],arrival:null,list:null,mount:null,requested:null};
   document.addEventListener('click',e=>{if(e.target.closest?.('button[role=tab][title="Multi-model jobs"]'))Object.assign(probe,{requested:performance.now(),arrival:null,list:null});},true);
   let last=0;const until=performance.now()+20000;
   const frame=t=>{if(last&&t-last>50)probe.gaps.push({at:t,ms:t-last});last=t;if(t<until)requestAnimationFrame(frame);};requestAnimationFrame(frame);
   try{new PerformanceObserver(list=>{for(const e of list.getEntries())probe.longTasks.push({at:e.startTime,ms:e.duration});}).observe({type:'longtask',buffered:true});}catch{}
   new MutationObserver(()=>{const hub=document.querySelector('[data-workspace-root=hub]');if(!hub)return;if(probe.mount===null)probe.mount=performance.now();if(hub.getBoundingClientRect().width>0&&!hub.classList.contains('hub-inactive')){if(probe.arrival===null)probe.arrival=performance.now();if(probe.list===null&&hub.querySelector('.hub-jobs .hub-empty,.hub-job'))probe.list=performance.now();}}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden']});
  });
  await p.goto('http://127.0.0.1:5179/',{waitUntil:'networkidle'});
  const visit=async(label)=>{
   await p.evaluate(()=>{Object.assign(window.__hubProbe,{requested:performance.now(),arrival:null,list:null});});
   await p.locator('button[role=tab][title="Multi-model jobs"]').click();await p.waitForSelector('.hub:not(.hub-inactive) .hub-jobs');
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>{window.__hubProbe.paintOpportunity=performance.now();resolve();}))));
   return p.evaluate(async label=>{const m=await import('/src/utils/hubStartupMetrics.ts');const h=await import('/src/utils/hub.ts');const q=window.__hubProbe;return {label,requested:q.requested,committedArrival:q.arrival,componentDomMount:q.mount,firstListPublication:q.list,paintOpportunity:q.paintOpportunity,jobCount:h.getJobs().length,phases:m.getHubStartupMetrics(),longTasks:q.longTasks.filter(e=>e.at+e.ms>=q.requested),frameGaps:q.gaps.filter(e=>e.at>=q.requested)};},label);
  };
  const cold=await visit('empty first entry');await p.locator('button[role=tab][title="Multi-model comparison"]').count().then(async n=>{if(n)await p.locator('button[role=tab][title="Multi-model comparison"]').click();else await p.getByRole('tab',{name:'Generate',exact:true}).click();});
  const warm=await visit('empty warm return');records.push({run,cold,warm,writes,errors});await p.close();
 }fs.writeFileSync(out+'/empty-warm.json',JSON.stringify({scope:'Disposable empty Linux browser profile; NOT representative owner-Mac history. No performance patch or improvement claim.',records},null,2));}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
