// v6.8.6 owner-Mac round 2 evidence: Test Lab and Mini (whisper) composers with a long iPhone microphone name.
//   node docs/build-contract/v6.8.6/screens/capture-composer.cjs http://127.0.0.1:5179 docs/build-contract/v6.8.6/screens
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  for (const theme of ['light', 'dark']) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: theme });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.addInitScript(() => {
      sessionStorage.setItem('locai-navigation-v1', JSON.stringify({ page: 'hub-test-lab', space: 'hub' }));
      localStorage.setItem('locai:tai:preferred-transport:v1', 'qwen-apple');
      localStorage.setItem('locai:tai:mic:v1', JSON.stringify({ inputUID: 'phone', inputName: 'Ty’s iPhone Microphone', known: [{ uid: 'phone', name: 'Ty’s iPhone Microphone', kind: 'iphone', isDefault: false, channels: 1 }] }));
    });
    await p.goto(process.argv[2] + '/', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('[data-tai-mode-selector]', { state: 'attached', timeout: 60000 }); await p.waitForTimeout(4000);
    const full = p.locator('[data-tai-composer]').first();
    await full.screenshot({ path: `${process.argv[3]}/round2-composer-full-${theme}.png` });
    await p.getByRole('button', { name: 'Minimize', exact: true }).first().evaluate(el => el.click()); await p.waitForTimeout(2000); await p.locator('[data-tai-summon]').first().click(); await p.waitForTimeout(1500);
    const mini = p.locator('[data-void-presentation="mini"]').first(); console.log('mini count', await p.locator('[data-void-presentation="mini"]').count());
    await mini.screenshot({ path: `${process.argv[3]}/round2-composer-mini-${theme}.png` });
    const info = await mini.evaluate(el => [...el.querySelectorAll('.taui-composer-bar button')].map(bt => ({ label: bt.getAttribute('aria-label'), w: Math.round(bt.getBoundingClientRect().width), clipped: bt.scrollWidth > bt.clientWidth + 1 })));
    console.log(theme, JSON.stringify(info), errs);
    await p.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
