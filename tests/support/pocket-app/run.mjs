// v6.8.8.14 session 1 — opens TIA's iPhone app (src/pocket/), as the real launcher code serves it at /remote/ (./rig.mjs), in headless
// Chromium, uses it, and prints what it saw as one line of JSON. Run by tests/mounted-ui/v68814-s1-pocket-ui.tsx. The browser is
// found and driven by ./browser.mjs. {"notRun": "..."} when there is no browser (that is not a pass). Four passes run
// side by side, each against a pretend Mac of its own. With POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there;
// the test never sets it.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CALM, accept, browser, enterCode, errors, exe, home, newPage, paired, pause, phoneWords } from './browser.mjs';

const say = o => { console.log(JSON.stringify(o)); };
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }

const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const DESK_UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

const BACK = { css: '.bar .pill' };
/** Now's one need is a card of hers, not the pointer to something on the Mac that stands there until the card has arrived. */
const carded = p => p.until('her card on Now', () => /Look/.test(document.querySelector('.need')?.innerText ?? ''));
/* ── the passes ── */
const out = {};
/** One case's doings; a step that cannot go on is that case's failure and no other's. */
async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 500) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t); }

async function guidePass(b, rig) {
  const look = async p => ({ view: await p.eval(() => document.querySelector('[data-view]').dataset.view), steps: await p.eval(() => [...document.querySelectorAll('.steps li')].map(e => e.innerText.trim())), hatch: await p.count({ name: 'Pair in browser anyway' }) });
  await step('guideIos', async () => { const p = await newPage(b, rig, { standalone: false, ua: IOS_UA }); await p.load(); await p.screen('install'); await pause(400); await p.shot('guide-ios'); return { ...await look(p), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)) }; });
  await step('guideDesktop', async () => { const p = await newPage(b, rig, { standalone: false, ua: DESK_UA, width: 1000, height: 800, mobile: false }); await p.load(); await p.screen('install'); const first = await look(p); await p.click({ name: 'Pair in browser anyway' }); await p.screen('pair'); return { ...first, then: 'pair' }; });
  const body = async o => {
    const p = await newPage(b, rig, { standalone: false, ua: IOS_UA, ...o }); await p.load(); await p.screen('install');
    await p.eval(() => { document.querySelector('.view').style.visibility = 'hidden'; }); await pause(700);
    const a = await p.png(); await pause(600); const z = await p.png();
    return { colours: await p.eval(png => window.__t.colours(png), a), moved: a !== z, webgl2: await p.eval(() => !!document.createElement('canvas').getContext('webgl2')), canvases: await p.eval(() => document.querySelectorAll('.sky canvas').length), reduced: await p.eval(() => matchMedia('(prefers-reduced-motion: reduce)').matches) };
  };
  await step('oldShortcut', async () => {
    const p = await newPage(b, rig, { reduced: true }); await p.cdp('Page.navigate', { url: `${rig.url}#turn=rt-0123456789ab` });
    return { at: await p.until('the older page', () => location.pathname === '/remote/legacy' && window.__start.slice(location.origin.length)) };
  });
  await step('bodyMoving', () => body({}));
  await step('bodyStill', () => body({ reduced: true }));
  await step('bodyNoGl', () => body({ noGl: true }));
}

async function flowPass(b, rig) {
  let p;
  await step('pairing', async () => {
    p = await newPage(b, rig, CALM); await p.load(); await enterCode(p, rig);
    const first = { phone: await phoneWords(p), mac: (await rig.mac()).pairs.at(-1)?.words };
    await p.click({ name: 'different' }); await p.screen('pair'); await pause(150);
    const after = await rig.mac();
    const refused = { alert: await p.eval(() => document.querySelector('[role=alert]')?.innerText ?? null), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)), pairs: after.pairs.length, devices: after.devices.length };
    // His yes at the Mac first, then "They're different" on the phone, before the phone has asked again (it asks every 1.5 s).
    await enterCode(p, rig); await pause(300);
    const active = async () => (await rig.mac()).devices.filter(d => !d.revokedAt).length;
    await rig.confirm((await rig.mac()).pairs.at(-1).id); const let_in = await active();
    await p.click({ name: 'different' }); await p.screen('pair'); await pause(150);
    const late = { letIn: let_in, active: await active(), alert: await p.eval(() => document.querySelector('[role=alert]')?.innerText ?? null), databases: await p.eval(async () => (await indexedDB.databases()).map(d => d.name)) };
    await enterCode(p, rig); const second = { phone: await phoneWords(p), mac: (await rig.mac()).pairs.at(-1)?.words };
    await accept(p, rig);
    return { first, refused, late, second, devices: await active() };
  });
  await step('now', async () => {
    rig.card('card-hold'); rig.card('card-second'); await carded(p);
    await p.shot('now');
    const seen = await p.eval(() => ({ hello: document.querySelector('.hello')?.innerText, pill: document.querySelector('.pill.line')?.innerText, needs: document.querySelectorAll('.need').length, buttons: window.__t.find({ css: 'button' }).map(e => window.__t.name(e)) }));
    rig.settleElsewhere('card-second'); return seen;
  });
  await step('hold', async () => {
    await p.click({ css: '.need' }); await p.screen('yes'); await p.sees('Hold to say yes');
    const at = await p.at({ css: '.hold' }), before = rig.state.settled.length;
    await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await pause(450); await p.mouse('mouseReleased', at); await pause(900);
    const short = { settled: rig.state.settled.length - before, asked: await p.eval(() => /Say yes to exactly this/.test(document.body.innerText)), button: await p.count({ css: '.hold' }) };
    const start = Date.now(); await p.mouse('mousePressed', at);
    await p.sees('Done\\. Thank you', 6000); const took = Date.now() - start; await p.mouse('mouseReleased', at);
    await p.shot('yes-done');
    return { short, took, settled: rig.state.settled.slice(before) };
  });
  await step('voiceover', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-tap'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes');
    const before = rig.state.settled.length;
    await p.synthetic({ css: '.hold' }); await p.sees('Say yes to exactly this'); await pause(400);
    const asked = { settled: rig.state.settled.length - before, buttons: await p.count({ name: '^Yes: ' }) };
    await p.synthetic({ name: '^Yes: ' }); await p.sees('Done\\. Thank you');
    return { asked, settled: rig.state.settled.slice(before) };
  });
  await step('slowFrames', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-slow'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes'); await p.sees('Hold to say yes');
    const at = await p.at({ css: '.hold' }), before = rig.state.settled.length;
    await p.eval(() => { const raf = window.__raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => setTimeout(() => raf(f), 200); });
    await p.mouse('mouseMoved', at); const start = Date.now(); await p.mouse('mousePressed', at);
    try { await p.sees('Done\\. Thank you', 8000); } finally { await p.mouse('mouseReleased', at); await p.eval(() => { window.requestAnimationFrame = window.__raf; }); }
    return { took: Date.now() - start, settled: rig.state.settled.slice(before) };
  });
  await step('sendCard', async () => {
    await p.click({ name: '^Good$' }); await home(p); rig.card('card-send', 'send'); await carded(p); await p.click({ css: '.need' }); await p.screen('yes'); await p.shot('yes-send');
    const seen = { words: await p.text('.sheet'), approve: await p.count({ name: 'say yes|^Yes|^Approve' }), hold: await p.count({ css: '.hold' }) };
    rig.settleElsewhere('card-send'); await p.sees('already handled');
    return { ...seen, elsewhere: await p.text('[data-view=yes]'), approvedHere: rig.state.settled.some(s => s.requestId === 'card-send') };
  });
  await step('thread', async () => {
    await p.click({ name: '^Good$' }); await home(p); await p.click({ name: '^Type to TIA$' }); await p.screen('thread'); await p.sees('From your Mac');
    await p.click({ css: 'textarea' }); await p.type('What does my afternoon look like?'); await p.enter();
    await p.until('her first words', () => /Two things/.test(document.querySelector('.msgs').innerText));
    const during = { stop: await p.count({ name: '^Stop this reply$' }), text: await p.text('.msgs') };
    await p.shot('thread-live');
    await p.sees('free in between', 15_000); await p.until('the Stop button to go', () => !document.querySelector('.send.stop'));
    return { during, after: { stop: await p.count({ name: '^Stop this reply$' }), text: await p.text('.msgs'), sources: await p.eval(() => [...document.querySelectorAll('.turn .src')].map(e => e.innerText.trim())) } };
  });
  await step('abilities', async () => {
    await p.click(BACK); await home(p); await p.click({ name: '^Brains, abilities' }); await p.screen('brains'); await p.click({ css: '.row', name: '^Abilities' }); await p.screen('abilities');
    const before = rig.state.controls.length;
    await p.click({ css: '[role=switch]', name: 'Read Mail' }); await p.sees('Turn .Read Mail. off\\?');
    const asked = { sent: rig.state.controls.length - before, yes: await p.count({ name: '^Turn it off$' }) };
    await p.click({ name: '^Turn it off$' }); await p.until('the word that it is off', () => /Read Mail is off/.test(document.querySelector('.toast')?.innerText ?? ''));
    const sent = rig.state.controls.slice(before);
    await p.click({ css: '[role=switch]', name: 'LocAI’s source' }); await p.until('where to change it', () => /Change on your Mac/.test(document.querySelector('.toast')?.innerText ?? ''));
    return { asked, sent, offSent: rig.state.controls.length - before - sent.length, toast: await p.text('.toast') };
  });
  await step('checks', async () => {
    await p.click(BACK); await p.screen('brains'); await p.click({ css: '.row', name: '^This iPhone' }); await p.screen('phone'); await p.click({ css: '.row', name: '^Phone checks' }); await p.screen('checks');
    const checks = await p.eval(() => [...document.querySelectorAll('.check')].map(c => ({ name: c.getAttribute('aria-label'), run: [...c.querySelectorAll('button')].map(b => b.innerText.trim()) })));
    await p.click({ css: '.check button', name: '^Run$', nth: 3 });
    await p.until('the sealed preview’s verdict', () => !!document.querySelectorAll('.check')[3].querySelector('.verdict'), [], 22_000);
    await p.shot('checks');
    return { checks, ...await p.eval(() => { const c = document.querySelectorAll('.check')[3]; return { verdict: c.querySelector('.verdict').innerText, line: c.querySelector('p').innerText, facts: [...c.querySelectorAll('.facts div')].map(d => [d.querySelector('dt').innerText, d.querySelector('dd').innerText]) }; }) };
  });
  await step('zero', async () => {
    await p.click(BACK); await p.screen('phone'); await p.click(BACK); await p.screen('brains'); await p.click(BACK); await home(p);
    await p.until('the service worker', () => !!navigator.serviceWorker.controller);
    await p.until('the app’s files kept', async () => !!(await caches.match('/remote/', { ignoreSearch: true })) && !!(await caches.match('/remote/app.js', { ignoreSearch: true })));
    rig.zero(true);
    const blocked = () => /Blocked: Zero-egress/.test(document.querySelector('.pill.line')?.innerText ?? '');
    await p.until('the pill', blocked); const before = await p.text('.pill.line');
    await p.reload(); await p.screen('now'); await p.until('the pill after a reload', blocked, [], 15_000); await p.shot('zero');
    return { before, after: await p.text('.pill.line'), why: await p.text('.why'), worker: await p.eval(() => !!navigator.serviceWorker.controller) };
  });
}

async function talkPass(b, rig) {
  let p;
  const phase = (x, ms) => p.until(`talk to be ${x}`, s => document.querySelector('[data-view=talk]')?.dataset.phase === s, [x], ms);
  /** After a talk, Home may wait up to 1.5 s for his last word: the next one begins only once LocAI Voice has her ears back. */
  const earsBack = async () => { const by = Date.now() + 8000; while (rig.earsHeld()) { if (Date.now() > by) throw new Error('her ears were never given back'); await pause(40); } };
  const end = async () => { await p.click({ name: '^End the conversation$' }); await home(p); await earsBack(); };
  const toNow = async () => { for (let i = 0; i < 4 && !await p.eval(() => !!document.querySelector('[data-view=now]')); i++) { await p.click(BACK); await pause(80); } await home(p); };
  const talkTo = async () => { await toNow(); await earsBack(); await p.click({ css: '.talkto' }); };
  const tracks = () => p.eval(() => window.__gum.tracks.map(t => t.readyState));
  await step('talk', async () => {
    p = await paired(b, rig);
    // Home is asked first: what the phone shows while the answer is on its way is noted as it goes by.
    await p.eval(() => { window.__states = []; new MutationObserver(() => { const s = document.querySelector('[data-view=talk]')?.dataset.phase; if (s && window.__states.at(-1)?.[0] !== s) window.__states.push([s, window.__gum.calls]); }).observe(document.body, { subtree: true, childList: true, attributes: true }); });
    await p.click({ css: '.talkto' }); await phase('listening');
    const listening = { words: await p.text('.mid'), calls: await p.eval(() => window.__gum.calls) };
    await p.until('the sentence', () => /What does my afternoon look like\?/.test(document.querySelector('.cap')?.innerText ?? ''));
    await phase('speaking'); await p.shot('talk-speaking');
    const speaking = { words: await p.text('.mid') };
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText));
    const muted = { words: await p.text('.mid'), tracks: await p.eval(() => window.__gum.tracks.map(t => t.readyState)) };
    await end();
    return { states: await p.eval(() => window.__states), listening, speaking, muted, after: await p.eval(() => ({ view: document.querySelector('[data-view]').dataset.view, tracks: window.__gum.tracks.map(t => t.readyState) })) };
  });
  await step('unmuteTwice', async () => {
    await talkTo(); await phase('listening');
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText));
    const had = (await tracks()).length;
    await p.eval(() => { const b = window.__t.find({ name: '^Unmute' })[0]; b.click(); b.click(); });   // the second before the microphone has opened
    await p.until('the microphone again', n => window.__gum.tracks.length > n && !!window.__t.find({ name: '^Mute' }).length, [had]); await pause(250);
    await p.click({ name: '^Mute' }); await p.until('muted', () => /Muted/.test(document.querySelector('.mid').innerText)); await end(); await pause(200);
    return { opened: (await tracks()).length - had, tracks: await tracks() };
  });
  await step('leaving', async () => {
    const left = async (how, view) => {
      await talkTo(); await phase('listening'); const live = (await tracks()).filter(t => t === 'live').length;
      await how(); await p.screen(view); await pause(200);
      const after = { live, stillLive: (await tracks()).filter(t => t === 'live').length }; await earsBack(); return after;
    };
    const notice = await left(() => p.eval(() => { navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { tia: 'open', id: 'phone-check' } })); }), 'checks');
    const typed = await left(() => p.click({ name: '^Type instead$' }), 'thread');
    await toNow();
    return { notice, typed };
  });
  await step('voiceDead', async () => {
    rig.state.voiceDead = true;
    try {
      await talkTo(); await p.until('the reason', () => !!document.querySelector('[data-view=talk] [role=alert]')); await p.shot('talk-dead');
      const seen = { words: await p.text('[data-view=talk]'), again: await p.count({ name: '^Try again$' }) };
      await end(); return seen;
    } finally { rig.state.voiceDead = false; }
  });
  await step('macListening', async () => {
    await toNow(); await earsBack();
    rig.macListening(true); const calls = await p.eval(() => window.__gum.calls);
    await p.click({ css: '.talkto' }); await phase('busy'); await p.shot('talk-busy');
    const busy = { words: await p.text('[data-view=talk]'), calls: (await p.eval(() => window.__gum.calls)) - calls };
    await p.click({ name: 'Talk here instead' }); await phase('listening');
    const then = { calls: (await p.eval(() => window.__gum.calls)) - calls };
    rig.macListening(false); await end();
    return { busy, then };
  });
  await step('denied', async () => {
    await p.eval(() => { window.__gum.deny = true; });
    await talkTo(); await phase('blocked'); await p.shot('talk-denied');
    const words = await p.text('[data-view=talk]');
    await p.click({ name: '^Dictate with the keyboard$' }); await p.screen('thread'); await pause(250);
    return { words, focused: await p.eval(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName), note: await p.text('.dictate') };
  });
}

const VIEWS = [['440x956', 440, 956], ['440x894', 440, 894], ['375x812', 375, 812]], SCHEMES = [['night', 'dark'], ['day', 'light']];
/** v6.8.8.14 Z.1: Ty's iPhone 16 Pro Max as its phone checks told of it: a page of 440 by 894 on a screen of 440 by 956, with its safe areas. */
async function fitPass(b, rig) {
  await step('fit', async () => {
    const p = await newPage(b, rig, { ...CALM, ua: IOS_UA });
    try { await p.cdp('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, topMax: 62, bottom: 34, bottomMax: 34, left: 0, right: 0 } }); } catch (e) { return { notRun: String(e.message) }; }
    await p.view(440, 894, 'dark', { screenHeight: 956 }); await p.load(); await enterCode(p, rig); await accept(p, rig);
    const at = async () => { await pause(120); return p.eval(() => { const box = q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null; }; return { full: getComputedStyle(document.documentElement).getPropertyValue('--full'), app: box('#tia'), ground: box('.sky canvas'), bar: box('.view .bar'), round: box('.limb .round'), side: box('.side.l') }; }); };
    const now = await at(), go = async (q, view) => { await p.click(q); await p.screen(view); const r = await at(); await p.shot(`fit-${view}`); await p.click(BACK); await home(p); return r; };
    await p.shot('fit-now');
    const seen = { now, generate: await go({ name: '^Generate$' }, 'generate'), interact: await go({ name: '^Interact$' }, 'interact'), today: await go({ css: '.bar .pill', name: '^Today' }, 'today'), brains: await go({ name: '^Brains, abilities' }, 'brains'), thread: await go({ name: '^Type to TIA$' }, 'thread') };
    await p.eval(() => window.scrollTo(0, 62)); seen.moved = await at(); seen.moved.scrolled = await p.eval(() => scrollY);
    // The same phone once iOS gives the whole height: nothing is added.
    await p.view(440, 956, 'dark'); await p.until('the whole height', () => innerHeight === 956); await pause(120); seen.whole = await at();
    return seen;
  });
}
async function layoutPass(b, rig) {
  let p; const screens = {}, big = {};
  const measureAll = async name => {
    for (const [size, w, h] of VIEWS) for (const [sky, scheme] of SCHEMES) {
      await p.view(w, h, scheme);
      await p.until(`the ${sky} sky at ${size}`, (s, width) => document.documentElement.dataset.sky === s && innerWidth === width, [sky, w]);
      await p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
      screens[`${name} ${size} ${sky}`] = await p.eval(() => window.__t.measure());
      await p.shot(`${name}-${size}-${sky}`);
    }
    await p.view(440, 956, 'dark');
  };
  const large = async name => {
    await p.view(375, 812, 'dark'); await p.eval(() => { document.documentElement.style.fontSize = '24px'; }); await pause(120);
    big[name] = { ...await p.eval(() => window.__t.measure()), root: await p.eval(() => getComputedStyle(document.documentElement).fontSize) };
    await p.shot(`big-${name}`);
    await p.eval(() => { document.documentElement.style.fontSize = ''; }); await p.view(440, 956, 'dark');
  };
  await step('layout', async () => {
    p = await paired(b, rig);
    rig.card('card-layout'); await carded(p);
    await measureAll('now'); await large('now');
    await p.click({ css: '.need' }); await p.screen('yes'); await pause(450); await measureAll('yes'); await large('yes');
    await p.click(BACK); await p.screen('now');
    await p.click({ name: '^Type to TIA$' }); await p.screen('thread'); await measureAll('thread'); await large('thread'); await p.click(BACK); await p.screen('now');
    await p.click({ css: '.bar .pill', name: '^Today' }); await p.screen('today'); await measureAll('today'); await large('today'); await p.click(BACK); await p.screen('now');
    await p.click({ css: '.talkto' }); await p.screen('talk'); await p.until('the microphone', () => !['off', 'asking'].includes(document.querySelector('[data-view=talk]').dataset.phase)); await measureAll('talk');
    await p.click({ name: '^End the conversation$' }); await p.screen('now');
    await p.click({ name: '^Brains, abilities' }); await p.screen('brains'); await measureAll('brains');
    await p.click({ css: '.row', name: '^Abilities' }); await p.screen('abilities'); await measureAll('abilities'); await p.click(BACK); await p.screen('brains');
    await p.click({ css: '.row', name: '^This iPhone' }); await p.screen('phone'); await measureAll('phone');
    await p.click({ css: '.row', name: '^Phone checks' }); await p.screen('checks'); await measureAll('checks');
    return true;
  });
  out.screens = screens; out.big = big;
}

const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-browser-'));
const rigs = []; let b = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 150 s', ...out }); process.exit(1); }, 150_000);
try {
  const { startRig } = await import('./rig.mjs');
  const { bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const pocket = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } });
  await pocket.ready();
  b = await browser(dir);
  await Promise.all([guidePass, flowPass, talkPass, layoutPass, fitPass].map(async pass => { const rig = await startRig({ pocket }); rigs.push(rig); await pass(b, rig); }));
  say({ ...out, errors });
} catch (e) {
  say({ failed: String(e?.message ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  clearTimeout(deadline);
  await b?.close().catch(() => {});
  await Promise.all(rigs.map(r => r.close().catch(() => {})));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
}
