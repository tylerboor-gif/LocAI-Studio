// v6.8.5.3 Gate E reissue D/E — real Test Lab (Vite), headless Chromium + SwiftShader, TAI quality Low. Look stages are
// driven through the app's own look module (same Vite module instance); the ambient ring through the horizon bus
// (arming real ambient needs LocAI Voice + a microphone: owner-Mac). Not Mac GPU evidence.
const { chromium } = require('playwright');
const OUT = process.argv[2];
const js = (b, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(b) });
(async () => {
  setTimeout(() => { console.log('global timeout'); process.exit(3); }, 400000);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const scheme of ['dark', 'light']) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
    await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
    await p.route('**/launcher/**', r => { const path = new URL(r.request().url()).pathname.replace(/^\/launcher/, ''); r.fulfill(path.startsWith('/tai/memory/') ? js({}, 503) : path.startsWith('/tai/') ? js({ ok: true }) : js({}, 503)); });
    p.on('pageerror', e => console.log('pageerror', e.message));
    p.on('console', m => { if (m.type() === 'error' && /shader|GLSL|compile/i.test(m.text())) console.log('console', m.text().slice(0, 300)); });
    await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
    await p.locator('button[role=tab][title="Multi-model jobs"]').click(); await p.waitForTimeout(1200);
    await p.evaluate(() => [...document.querySelectorAll('button.nav-item')].find(e => /Test Lab/.test(e.textContent))?.click());
    await p.waitForSelector('#tl-command', { timeout: 30000 }); await p.waitForTimeout(1500);
    await p.evaluate(() => [...document.querySelectorAll('button')].find(e => e.textContent.trim() === 'Low')?.click()); await p.waitForTimeout(1500);
    const shot = async (name, clipStage = true) => {
      const fr = await p.evaluate(() => { const r = document.querySelector('.tai-stage-frame')?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; });
      await p.screenshot({ path: `${OUT}/${name}-${scheme}.png`, ...(clipStage && fr ? { clip: { x: Math.max(0, fr.x + fr.w / 2 - 330), y: Math.max(0, fr.y + fr.h / 2 - 330), width: 660, height: 600 } } : {}) });
    };
    const look = (code) => p.evaluate(async (c) => { const L = await import('/src/utils/tai/senses/look.ts'); return new Function('L', c)(L); }, code);
    await shot('d0-rest');
    await look(`globalThis.__op = L.requestLook('camera', 'What am I holding?', { direct: true });`); await p.waitForTimeout(1600); await shot('d1-requested-racked');
    await look(`L.setLookPhase('capturing', { source: 'camera' }, globalThis.__op);`); await p.waitForTimeout(700); await shot('d2-capturing-tally');
    const still = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
    await look(`L.showCapture({ imageRef: 'img-000000000000000001', expiresAt: Date.now() + 60000, sha256: 'a'.repeat(64), preview: '${still}', source: 'camera', width: 1, height: 1, bytes: 10, captureMs: 5, cameraStopped: true, meanLuminance: 100, luminanceSpread: 30, kept: false, fixture: true }, { operationId: globalThis.__op, targetLabel: 'eMeet C960' });`);
    await p.waitForTimeout(60); await shot('d3-shutter-contract');
    await p.waitForTimeout(1200); await shot('d4-holding-registered');
    await p.evaluate(async () => { const H = await import('/src/components/tai/horizon/horizonBus.ts'); H.horizon.publish({ visionKind: 'camera', visionStage: 'examining' }); }); await p.waitForTimeout(1500); await shot('d5-examining');
    await look(`L.discardLook('owner');`); await p.waitForTimeout(1500); await shot('d6-done-released');
    // E: ambient armed (mic off) vs hot (mic capturing) vs active listening.
    // Harness-only: pin the injected ambient facts so the host's own republish (runtime from a session we do not run here)
    // does not overwrite them. Production derives them from a real armed ambient capture (owner-Mac).
    const hz = (state, micOn) => p.evaluate(async ([s, m]) => { const H = await import('/src/components/tai/horizon/horizonBus.ts');
      const h = H.horizon; if (!h.__orig) { h.__orig = h.publish.bind(h); h.publish = (x) => h.__orig({ ...x, ...(h.__pin ?? {}) }); }
      h.__pin = s === 'rest' ? null : { state: s, micOn: m }; h.__orig({ state: s, micOn: m }); }, [state, micOn]);
    await hz('ambient', false); await p.waitForTimeout(1200); await shot('e1-ambient-armed-mic-off');
    await hz('ambient', true); await p.waitForTimeout(1200); await shot('e2-ambient-hot');
    await hz('listening', true); await p.waitForTimeout(1200); await shot('e3-active-listening');
    await hz('rest', false); await p.waitForTimeout(1200); await shot('e4-mic-off');
    // Mini: on Projects; camera capturing, then ambient hot.
    await p.evaluate(() => [...document.querySelectorAll('button[role=tab]')].find(e => /Projects/.test(e.textContent))?.click()); await p.waitForTimeout(2500);
    const miniShot = async (name) => { const r = await p.evaluate(() => { const d = document.querySelector('.tai-dock-orb')?.getBoundingClientRect(); return d ? { x: d.x, y: d.y, w: d.width, h: d.height } : null; }); if (!r) { console.log('no mini'); return; } await p.screenshot({ path: `${OUT}/${name}-${scheme}.png`, clip: { x: Math.max(0, r.x - 60), y: Math.max(0, r.y - 60), width: r.w + 120, height: r.h + 120 } }); };
    await look(`globalThis.__op = L.requestLook('camera', 'What am I holding?', { direct: true }); L.setLookPhase('capturing', { source: 'camera' }, globalThis.__op);`); await p.waitForTimeout(1200); await miniShot('d7-mini-capturing');
    await look(`L.discardLook('owner');`); await hz('ambient', true); await p.waitForTimeout(1200); await miniShot('e5-mini-ambient-hot');
    await hz('rest', false); await p.waitForTimeout(800); await miniShot('e6-mini-mic-off');
    console.log(scheme, 'done');
    await p.close();
  }
  await b.close(); process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
