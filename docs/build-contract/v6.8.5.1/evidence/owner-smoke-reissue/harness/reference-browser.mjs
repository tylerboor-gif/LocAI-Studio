import {readFile} from 'node:fs/promises';
import {chromium} from '/opt/codex/cua_node/lib/node_modules/playwright/index.mjs';
const b=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const p=await b.newPage({viewport:{width:1440,height:900},colorScheme:'dark'});
await p.setContent(await readFile('/workspace/attachments/cdfcaaac-13a3-4f2a-9a93-d4161825340b/TAI sight states_ camera and screen.html','utf8'));
await p.click('#goCam');await p.click('[data-allow]');await p.waitForTimeout(3200);await p.click('#play');
await p.screenshot({path:'/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/reference-camera.png'});
await p.click('#goScr');await p.click('[data-src="LocAI"]');await p.locator('#phases button').filter({hasText:'Examine'}).click();if(await p.locator('#play').getAttribute('aria-label')==='Pause')await p.click('#play');await p.waitForTimeout(100);
await p.screenshot({path:'/workspace/artifacts/LocAI-v6.8.5.1-owner-smoke-reissue/reference-screen.png'});await b.close();
