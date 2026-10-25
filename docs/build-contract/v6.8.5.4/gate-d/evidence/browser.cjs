const {chromium}=require('/workspace/.locai-review-tools/node_modules/playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const out='/workspace/artifacts/LocAI-v6854/gate-d-browser';fs.mkdirSync(out,{recursive:true});
const issues=[63,71].map((number,i)=>({number,id:'fixture-issue-'+number,url:'https://github.com/tylerboor-gif/LocAI-Studio/issues/'+number,title:i?'Header geometry and centerline':'Compact linked ticket context with a deliberately long title that should stay readable without taking over the transcript',body:'Fixture context only. No publishing.',state:'open',stateReason:null,updatedAt:'2026-10-25T12:00:00Z',createdAt:'2026-10-24T12:00:00Z',labels:[],milestone:null,assignees:[],isIndex:false}));
(async()=>{
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});const receipts=[];
 try{for(const scheme of ['light','dark']){
  const p=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:scheme,reducedMotion:'no-preference',timezoneId:'America/New_York'});const writes=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname.startsWith('/launcher/')){if(r.request().method()==='POST')writes.push(u.pathname);return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(u.pathname.startsWith('/launcher/github/issues')?{ok:true,value:issues}:{ok:true})});}if(!['localhost','127.0.0.1'].includes(u.hostname))return r.abort();return r.continue();});
  await p.goto('http://127.0.0.1:5179/',{waitUntil:'networkidle'});
  await p.evaluate(async()=>{const t=await import('/src/utils/tickets.ts');await t.ensureTicketsLoaded();const m=await import('/src/utils/projectChat.ts');const project=m.newProject('Ticket context review fixture');project.chats[0].ticketIds=['fixture-issue-63'];project.chats[0].messages=[{id:'earlier',role:'assistant',speaker:'kimi',model:'fixture',content:'Earlier room reply: keep whole-room synthesis separate.',createdAt:1},{id:'latest',role:'assistant',speaker:'anthropic',model:'fixture',content:'Latest reply: use a compact disclosure for the linked ticket. This is one speaker’s suggestion, not a room synthesis.',createdAt:2}];await m.saveProjects('compare',[project]);window.__reviewProject=project.id;});
  const pin=p.getByRole('button',{name:'Pin',exact:true});if(await pin.count())await pin.click();
  await p.getByRole('tab',{name:'Roundtable',exact:true}).click();
  const context=p.getByRole('region',{name:'Linked ticket context'});await context.waitFor();
  const measurements=[];
  for(const width of [1440,1100,800]){
    if(width===800){await p.setViewportSize({width:1440,height:1000});await p.getByRole('button',{name:'Unpin',exact:true}).click();}await p.setViewportSize({width,height:1000});await p.waitForTimeout(150);
    const box=await context.boundingBox();console.log(scheme,width,box);await p.screenshot({path:`${out}/${scheme}-${width}-inspect.png`});assert.ok(box&&box.height<100,'compact collapsed context');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    await p.screenshot({path:`${out}/${scheme}-${width}-collapsed.png`});measurements.push({width,settingsPinned:width!==800,context:box});
  }
  await context.locator('summary').first().focus();await p.keyboard.press('Enter');await p.screenshot({path:`${out}/${scheme}-expanded.png`});
  assert.ok(await context.getByRole('link',{name:/#63/}).count());
  await p.getByPlaceholder('Put a question to the room…  (⌘/Ctrl + Enter)').fill('Keep this unsent owner draft');
  const handoff=await p.evaluate(async()=>{const h=await import('/src/utils/workHandoff.ts');return h.requestWorkHandoff({ticketIds:['fixture-issue-63','fixture-issue-71'],destination:'roundtable',destinationId:window.__reviewProject,intent:'diagnose',localDestination:true});});assert.equal(handoff.ok,true);
  await context.getByRole('button',{name:'Replace',exact:true}).waitFor();
  assert.equal(await p.getByPlaceholder('Put a question to the room…  (⌘/Ctrl + Enter)').inputValue(),'Keep this unsent owner draft');
  await p.screenshot({path:`${out}/${scheme}-pending.png`});
  await context.locator('summary').first().click();
  await context.getByRole('button',{name:'Unlink',exact:true}).click();
  await p.getByRole('region',{name:'Unsent ticket draft'}).waitFor();
  await p.getByRole('button',{name:'Append',exact:true}).click();
  const draft=await p.getByPlaceholder('Put a question to the room…  (⌘/Ctrl + Enter)').inputValue();assert.ok(draft.startsWith('Keep this unsent owner draft\n\n'));assert.ok(draft.length>50);
  assert.equal(await p.getByRole('region',{name:'Unsent ticket draft'}).count(),0);assert.equal(writes.length,0);assert.deepEqual(errors,[]);
  receipts.push({scheme,measurements,keyboardDisclosure:true,pendingPreservedAfterUnlink:true,appendUnsent:true,launcherPosts:writes,errors});await p.close();
 }fs.writeFileSync(out+'/receipts.json',JSON.stringify(receipts,null,2));}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
