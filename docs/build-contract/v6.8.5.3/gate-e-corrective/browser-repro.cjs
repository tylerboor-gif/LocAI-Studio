// v6.8.5.3 Gate E corrective — real-browser reproduction of the owner-Mac smoke: real LocAI shell (Vite dev), Test Lab,
// Local Qwen · text, typed turns. Launcher + native Senses are scripted at the network layer (no camera, MLX or Mac).
const { chromium } = require('playwright');
const { readFileSync, writeFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const ROOT = process.argv[2], OUT = process.argv[3];
const jpeg = readFileSync(`${ROOT}/scripts/tai-native/fixture-look/camera.jpg`), sha256 = createHash('sha256').update(jpeg).digest('hex');
const preview = `data:image/jpeg;base64,${jpeg.toString('base64')}`;
const identity = { id: 'mlx-community/Qwen3.5-4B-MLX-4bit', runtime: 'mlx-vlm', runtimeVersion: '0.7.8', contextTokens: 16384, fixture: false, configSha256: 'c'.repeat(64) };
const CAMS = [{ id: 'emeet-uid', label: 'eMeet C960', kind: 'external' }, { id: 'iphone-uid', label: 'iPhone Camera', kind: 'continuity' }];
const log = [], gens = [], looks = [];
let qwen = 'stopped', held = null, n = 0;
const nd = lines => ({ status: 200, contentType: 'application/x-ndjson', body: lines.map(l => JSON.stringify(l) + '\n').join('') });
const js = (b, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(b) });
function launcher(path, body) {
  if (path === '/tai/local/status') return js({ state: qwen, configured: { pythonExists: true, modelExists: true }, health: qwen === 'ready' ? { identity } : null, vision: { check: { passed: true, cases: [], fixture: false, at: Date.now(), ms: 1 }, limits: {}, pending: null, lastDiscard: null } });
  if (path === '/tai/local/launch') { qwen = 'ready'; return js({ ok: true, starting: true }, 202); }
  if (path === '/tai/native/consent/grant') return js({ ok: true, consentRef: `consent-${body.capability}-${String(++n).padStart(4, '0')}`, expiresAt: Date.now() + 120000 });
  if (path === '/tai/native/invoke' && body.op === 'cameras') return nd([{ t: 'result', result: { cameras: CAMS, permission: 'granted', taiCameraUse: false }, receipt: { callId: 'c', module: 'imageSource', op: 'cameras', resultClass: 'ok', ms: 2 } }]);
  if (path === '/tai/native/look') { looks.push(body); held = `img-${String(looks.length).padStart(18, '0')}`; return js({ imageRef: held, expiresAt: Date.now() + 120000, sha256, preview, source: 'camera', width: 320, height: 240, bytes: jpeg.length, captureMs: 40, cameraStopped: true, meanLuminance: 120, luminanceSpread: 40, kept: false, fixture: false }); }
  if (path === '/tai/local/vision/confirm') return js(body.sha256 === sha256 && body.imageRef === held ? { ok: true, confirmed: true, expiresAt: Date.now() + 100000 } : { error: 'hash mismatch' }, body.sha256 === sha256 ? 200 : 409);
  if (path === '/tai/local/generate') {
    gens.push({ image: body.image ?? null, last: body.messages.at(-1).content, roles: body.messages.map(m => m.role) });
    const id = body.requestId, text = body.image ? 'You are holding a red mug.' : 'Happy to help.';
    return nd([{ type: 'started', requestId: id, identity }, { type: 'context', requestId: id, promptTokens: 50, ...(body.image ? { modality: 'image', image: { format: 'jpeg', tokens: 80, width: 320, height: 240 } } : {}) }, { type: 'text', requestId: id, text }, { type: 'metrics', requestId: id, outputTokens: 6, ...(body.image ? { imageDiscarded: true } : {}) }, { type: 'completed', requestId: id, metrics: {} }]);
  }
  if (path.startsWith('/tai/memory/')) return js({ error: 'n/a' }, 503);
  if (path.startsWith('/tai/')) return js({ ok: true });
  return js({}, 503);
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }); const t0 = Date.now(); const stage = m => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${m}`); setTimeout(() => { console.log('global timeout'); process.exit(3); }, 240000);
  await p.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await p.route('**/launcher/**', r => { const u = new URL(r.request().url()); const path = u.pathname.replace(/^\/launcher/, ''); let body; try { body = JSON.parse(r.request().postData() || 'null'); } catch { body = null; } if (/^\/tai\/(local|native)\/(look|generate|invoke|consent)/.test(path)) log.push(path + (body?.op ? `:${body.op}` : '')); r.fulfill(launcher(path, body ?? {})); });
  p.on('pageerror', e => console.log('pageerror', e.message));
  await p.goto('http://localhost:5179/', { waitUntil: 'networkidle' }); stage('loaded');
  await p.waitForTimeout(1500);
  await p.locator('button[role=tab][title="Multi-model jobs"]').click();
  await p.waitForTimeout(1500);
  if (!await p.locator('button.nav-item', { hasText: 'Test Lab' }).count()) { console.log(await p.evaluate(() => document.body.innerText.slice(0, 1500))); }
  await p.evaluate(() => [...document.querySelectorAll('button.nav-item')].find(e => /Test Lab/.test(e.textContent))?.click());
  stage('test lab clicked');
  await p.waitForSelector('[data-tai-mode-option="qwen-text"]', { timeout: 20000 });
  await p.locator('[data-tai-mode-option="qwen-text"]').first().click();
  await p.waitForFunction(() => { const s = document.querySelector('[data-tai-session="start"]'); return s && !s.disabled; }, null, { timeout: 20000 });
  await p.locator('[data-tai-session="start"]').first().click();
  await p.waitForSelector('[data-tai-session="stop"]', { timeout: 20000 }); stage('session live');
  const transcript = async () => p.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('You\nWhat am I holding?') >= 0 ? t.indexOf('You\nWhat am I holding?') : t.indexOf('What am I holding?'); return t.slice(Math.max(0, i - 5), t.indexOf('Happy to help.', i) + 40); });
  const steps = [];
  const say = async (text, expect, shot) => {
    const box = p.locator('#tl-command'); await box.fill(text); await box.press('Enter');
    await p.waitForFunction(re => new RegExp(re).test(document.body.innerText), expect.source, { timeout: 20000 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${shot}.png` });
    stage(`said ${text}`); steps.push({ owner: text, expect: expect.source, captures: looks.length, generations: gens.length });
  };
  await say('What am I holding?', /Which camera should I look at\? first: eMeet C960; second: iPhone Camera/, 'r1-asks-which-camera');
  await say('60', /I heard “60\.” Did you mean the eMeet C960 or the iPhone Camera\?/, 'r2-unclear-60-host-clarifies');
  const afterUnclear = { captures: looks.length, generations: gens.length };
  await say('the eMeet', /You are holding a red mug\./, 'r3-emeet-one-look-original-question');
  await say('Thanks. What colour was it?', /Happy to help\./, 'r4-next-turn-no-image');
  const result = { steps, afterUnclear, looks, gens, nativeLog: log, transcript: (await transcript()).slice(0, 4000) };
  writeFileSync(`${OUT}/repro.json`, JSON.stringify(result, null, 2));
  const ok = afterUnclear.captures === 0 && afterUnclear.generations === 0 && looks.length === 1 && looks[0].deviceId === 'emeet-uid' && gens.length === 2 && gens[0].image?.sha256 === sha256 && gens[0].last === 'What am I holding?' && gens[1].image === null;
  console.log(JSON.stringify({ ok, afterUnclear, looks: looks.map(l => l.deviceId), gens: gens.map(g => ({ image: !!g.image, last: g.last, history: g.roles.length - 2 })) }, null, 1));
  await b.close(); process.exit(ok ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
