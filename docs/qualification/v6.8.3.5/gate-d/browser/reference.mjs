import {chromium} from '/workspace/.locai-review-tools/node_modules/playwright/index.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const page=await browser.newPage({viewport:{width:1440,height:1080},colorScheme:'dark'});const errors=[];page.on('pageerror',e=>errors.push(String(e)));
await page.route('**/*',r=>r.abort());
await page.route('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',r=>r.fulfill({contentType:'application/javascript',body:readFileSync('/tmp/locai-v635-browser/three-local.js','utf8')}));
await page.route('**/v2-reference',r=>r.fulfill({contentType:'text/html',body:readFileSync('/workspace/LocAI-v634-corrective/docs/owner-evidence/v6.8.3.5/event-horizon/v2-prototype.html','utf8')}));
await page.goto('http://127.0.0.1:8095/v2-reference');await page.waitForTimeout(4000);await page.screenshot({path:'/tmp/locai-v635-browser/v2-reference-dark.png'});
writeFileSync('/tmp/locai-v635-browser/reference.json',JSON.stringify({originalPrototypeUnmodified:true,dependencySubstitution:'Original CDN Three r128 request blocked 403; local installed Three 0.186.0 bundled as global THREE for reference rendering only. Fonts blocked; original shader/controller/parameters unchanged.',errors},null,2));console.log(JSON.stringify({errors}));await browser.close();
