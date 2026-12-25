// v6.8.8.14 session 2 — uses Generate, Interact, the Gallery and the camera of TIA's iPhone app (src/pocket/) in headless Chromium (./browser.mjs),
// served as the launcher serves it on the real TIA Link (./rig.mjs), with a pretend LocAI window behind it (./window.mjs), and prints what it saw
// as one line of JSON. Run by tests/mounted-ui/v68814-s2-pocket-composer.tsx, which gives it a file: the real composer contract, one with a label
// renamed, one with a model gone, and what to pick from them. Four passes run side by side, each against a pretend Mac of its own; flows run with
// Reduce Motion, so nothing waits for a spring. With POCKET_SHOTS=<folder> (a builder's look check only) it saves pictures there.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browser, errors, exe, home, newPage, paired, pause } from './browser.mjs';

const say = o => { console.log(JSON.stringify(o)); };
if (!exe) { say({ notRun: 'no Playwright and no Chrome, Chromium or Edge found here (set CHROME_PATH to one)' }); process.exit(0); }
const K = JSON.parse(readFileSync(process.argv[2], 'utf8')), P = K.plan;
const VIEWS = [['440x956', 440, 956], ['375x812', 375, 812]], SCHEMES = [['night', 'dark'], ['day', 'light']];
const out = {}, looks = {}, csp = [], uploads = [], shots = [];
const dir = mkdtempSync(join(tmpdir(), 'locai-pocket-worlds-'));

async function step(name, fn) { const t = Date.now(); try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e?.message ?? e).slice(0, 700) }; } if (process.env.POCKET_TIMES) console.error(name, Date.now() - t, out[name]?.error ?? ''); }

/* ── inside the page ── */
/** What this screen looks like to somebody: what is wider than it, outside it, on top of something, without a name, too small or too faint. */
function lookAt() {
  const W = innerWidth, o = { sideways: [], outside: [], overlaps: [], unnamed: [], small: [], faint: [], flatPills: [], heading: !!document.querySelector('.view h1'), sky: document.documentElement.dataset.sky, controls: 0, texts: 0 };
  const gone = e => e.closest('[aria-hidden=true],.sr,.ruler,[inert]');
  const vis = e => { for (let p = e; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .05) return false; } return e.getClientRects().length > 0; };
  const seen = e => { const r = e.getBoundingClientRect(); let l = r.left, t = r.top, x = r.right, y = r.bottom; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); t = Math.max(t, q.top); y = Math.min(y, q.bottom); if (p.scrollWidth <= p.clientWidth + 1) { l = Math.max(l, q.left); x = Math.min(x, q.right); } } return { l, t: Math.max(0, t), r: x, b: Math.min(innerHeight, y) }; };
  const what = e => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.')} "${window.__t.name(e).slice(0, 36)}"`;
  for (const e of [document.scrollingElement, ...document.querySelectorAll('.view,.mods,.chat,.wall,.showing,.panel .in')]) if (vis(e) && e.scrollWidth > (e === document.scrollingElement ? W : e.clientWidth) + 1) o.sideways.push(`${e.className || e.tagName}: ${e.scrollWidth} in ${e.clientWidth}`);
  const controls = [...document.querySelectorAll('button,a[href],input,textarea,[role=switch],[role=slider]')].filter(e => !gone(e) && vis(e)).map(e => ({ e, s: seen(e) })).filter(c => c.s.r - c.s.l > 4 && c.s.b - c.s.t > 4);
  o.controls = controls.length;
  // A wall that scrolls runs under what floats over it, on purpose; so do its pictures.
  const floating = c => c.e.matches('.tile');
  for (const c of controls) {
    const { e, s } = c, r = e.getBoundingClientRect(), after = getComputedStyle(e, '::after'), more = after.content !== 'none' && after.position === 'absolute' ? Math.max(0, -parseFloat(after.top) || 0) + Math.max(0, -parseFloat(after.bottom) || 0) : 0;
    if (!floating(c) && (s.l < -.5 || s.r > W + .5 || s.t < -.5 || r.bottom > innerHeight + .5 && !e.closest('.mods,.showing'))) o.outside.push(`${what(e)} ${Math.round(s.l)},${Math.round(s.t)}..${Math.round(s.r)},${Math.round(r.bottom)}`);
    if (!window.__t.name(e)) o.unnamed.push(e.outerHTML.slice(0, 100));
    // A bead on the composer's edge is 39 by 42 by design.
    const least = e.matches('.lobe.dotb') ? 38.5 : 39.5;
    if (!e.disabled && !/^(INPUT|TEXTAREA)$/.test(e.tagName) && (r.width < least || r.height + more < 39.5)) o.small.push(`${what(e)} ${Math.round(r.width)}x${Math.round(r.height + more)}`);
  }
  const real = controls.filter(c => !floating(c) && !c.e.matches('.spine')), meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1.5;
  for (let i = 0; i < real.length; i++) for (let j = i + 1; j < real.length; j++) {
    const a = real[i], b = real[j]; if (!meet(a.s, b.s) || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    // Rows of buds melt into one another, as the liquid is drawn (composer.ts row: 42 high, 36 apart; over the beads, 34).
    if (a.e.matches('.lobe') && b.e.matches('.lobe') && Math.min(a.s.b, b.s.b) - Math.max(a.s.t, b.s.t) <= 8.5) continue;
    // Timeline and Randomize are the two halves of one drop (gallery.ts bar).
    if (a.e.matches('[data-gal=timeline],[data-gal=random]') && b.e.matches('[data-gal=timeline],[data-gal=random]')) continue;
    // Drops are round and stand 0.93 of a drop apart, row on row and on the quick seats under them, so that they melt (composer.ts choosing).
    if (a.e.matches('.drop,.qs') && b.e.matches('.drop,.qs')) {
      const p = a.e.getBoundingClientRect(), q = b.e.getBoundingClientRect();
      if (a.e.matches('.drop') && b.e.matches('.drop')) { if (Math.hypot(p.x + p.width / 2 - q.x - q.width / 2, p.y + p.height / 2 - q.y - q.height / 2) >= (p.width + q.width) / 2 * .92) continue; }
      else if (Math.min(a.s.b, b.s.b) - Math.max(a.s.t, b.s.t) <= (a.e.matches('.drop') ? p : q).height * .08) continue;
    }
    o.overlaps.push(`${what(a.e)} over ${what(b.e)}`);
  }
  const day = o.sky === 'day', colour = s => { const n = (s.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number); return { r: n[0], g: n[1], b: n[2], a: n[3] ?? 1 }; };
  const over = (c, g) => ({ r: c.r * c.a + g.r * (1 - c.a), g: c.g * c.a + g.g * (1 - c.a), b: c.b * c.a + g.b * (1 - c.a) });
  const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  for (const e of document.querySelectorAll('.view *')) {
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()) || gone(e) || !vis(e) || e.closest(':disabled') || e.matches('.tellher,.shutters .fine,.time')) continue;
    const s = seen(e); if (s.r - s.l < 2 || s.b - s.t < 2) continue; o.texts++;
    const chain = []; for (let p = e; p && p !== document.body; p = p.parentElement) chain.unshift(p);
    // What rides on the liquid stands on black, day and night; everything else on the sky of the hour.
    let ground = e.closest('.skin') || !day ? { r: 5, g: 7, b: 15 } : { r: 248, g: 249, b: 251 };
    for (const p of chain) ground = over(colour(getComputedStyle(p).backgroundColor), ground);
    if (e.closest('.seg button[aria-pressed=true]')) ground = { r: 244, g: 246, b: 252 };
    const c = colour(getComputedStyle(e).color), [hi, lo] = [lum(over(c, ground)), lum(ground)].sort((p, q) => q - p), ratio = (hi + .05) / (lo + .05), big = parseFloat(getComputedStyle(e).fontSize) >= 24;
    if (ratio < (big ? 3 : 4.5)) o.faint.push(`${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ')[0]} "${e.textContent.slice(0, 30)}" ${ratio.toFixed(2)}`);
  }
  for (const e of document.querySelectorAll('.pill')) if (vis(e)) { const s = getComputedStyle(e); if (!(parseFloat(s.borderTopWidth) >= .5 && s.borderTopStyle !== 'none' && colour(s.borderTopColor).a > .1)) o.flatPills.push(what(e)); }
  return o;
}
/** Where to press for the first of `css` that is really there and on top. */
function spot(css, nth) {
  const list = [...document.querySelectorAll(css)].filter(e => !e.closest('[aria-hidden=true],[inert]') && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length);
  const e = list[nth < 0 ? list.length + nth : nth]; if (!e) return null; if (e.closest('.mods')) e.scrollIntoView({ block: 'nearest' });
  const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit)) && !e.disabled ? { x, y } : null;
}
const S = st => `[data-st="${st}"]`;
const frame = p => p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
/** A press where it stands once it has stopped moving: the liquid places its words a frame after the change that moved them. */
async function tap(p, css, nth = 0) {
  const where = () => p.until(`something to press ${css}`, (spotFn, c, n) => (0, eval)(`(${spotFn})`)(c, n), [String(spot), css, nth]).catch(async e => { await p.shot('stuck'); throw e; });
  await frame(p); let at = await where();
  for (let i = 0; i < 20; i++) { await frame(p); const next = await where(); if (Math.abs(next.x - at.x) < 1 && Math.abs(next.y - at.y) < 1) break; at = next; }
  await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await p.mouse('mouseReleased', at);
}
const words = (p, css) => p.eval(c => [...document.querySelectorAll(c)].filter(e => !e.closest('[aria-hidden=true]') && getComputedStyle(e).visibility !== 'hidden').map(e => e.innerText.replace(/\s+/g, ' ').trim()), css);
const attrs = (p, css, a) => p.eval((c, k) => [...document.querySelectorAll(c)].filter(e => !e.closest('[aria-hidden=true]')).map(e => e.getAttribute(k)), css, a);
const has = (p, css, ms) => p.until(`${css}`, c => [...document.querySelectorAll(c)].some(e => !e.closest('[aria-hidden=true]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'), [css], ms).catch(async e => { await p.shot('stuck-has'); if (process.env.POCKET_TIMES) console.error(await p.eval(() => document.querySelector('.panel')?.outerHTML.slice(0, 900) ?? 'no panel')); throw e; });
const lacks = (p, css, ms) => p.until(`no more ${css}`, c => ![...document.querySelectorAll(c)].some(e => !e.closest('[aria-hidden=true]')), [css], ms);
const body = p => p.eval(() => document.body.innerText.replace(/\s+/g, ' '));
async function type(p, css, text) { await tap(p, css); await p.eval(c => { const e = document.querySelector(c); e.focus(); e.select(); }, css); await p.type(text); }
const slide = (p, label, v) => p.eval((l, x) => { const r = document.querySelector(`input[type=range][aria-label="${l}"]`); r.value = String(x); r.dispatchEvent(new Event('input', { bubbles: true })); return r.value; }, label, v);
/** The controls that stand as buds: what each is called, by its id. */
const buds = p => p.eval(() => [...document.querySelectorAll('.lobe[data-st^="ctl:"]:not([aria-hidden=true])')].map(e => [e.dataset.st.slice(4), e.querySelector('span').textContent, e.querySelector('b')?.textContent ?? '']));
const asked = (win, ...kinds) => win.asked.filter(a => kinds.includes(a.kind));

/** Her body behind, or the see-through skin on the stage: no style says what colour is there. So the words are made clear for a moment and the screen's own pixels say. */
const UNDER = '.tellher,.shutters .fine,.time';
async function underneath(p, m) {
  const list = await p.eval(css => [...document.querySelectorAll(css)].filter(e => !e.closest('[aria-hidden=true]') && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .5 && e.getClientRects().length).map((e, i) => { e.dataset.under = i; const r = e.getBoundingClientRect(); return { i, what: `${e.getAttribute('class').split(' ')[0]} "${e.textContent.slice(0, 30)}"`, color: getComputedStyle(e).color, x: r.x, y: r.y, width: r.width, height: r.height }; }), UNDER);
  for (const t of list) {
    await p.eval(i => { const e = document.querySelector(`[data-under="${i}"]`); e.style.setProperty('color', 'transparent'); e.style.setProperty('text-shadow', 'none'); }, t.i); await frame(p);
    const png = (await p.cdp('Page.captureScreenshot', { format: 'png', clip: { x: t.x, y: t.y, width: t.width, height: t.height, scale: 1 } })).data;
    const ratio = await p.eval(async (png, color, i) => {
      const e = document.querySelector(`[data-under="${i}"]`); e.style.removeProperty('color'); e.style.removeProperty('text-shadow');
      const b = await createImageBitmap(new Blob([Uint8Array.from(atob(png), c => c.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(b.width, b.height).getContext('2d'); c.drawImage(b, 0, 0); const d = c.getImageData(0, 0, b.width, b.height).data;
      const lum = c => c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
      const all = []; for (let k = 0; k < d.length; k += 4) all.push([d[k], d[k + 1], d[k + 2]]); all.sort((a, b) => lum(a) - lum(b));
      const ground = all[all.length >> 1], n = color.match(/[\d.]+/g).map(Number), a = n[3] ?? 1, ink = ground.map((g, k) => n[k] * a + g * (1 - a)), [hi, lo] = [lum(ink), lum(ground)].sort((x, y) => y - x); return (hi + .05) / (lo + .05);
    }, png, t.color, t.i);
    if (ratio < 4.5) m.faint.push(`${t.what} ${ratio.toFixed(2)} on the pixels behind it`);
  }
}
async function look(p, name) {
  for (const [size, w, h] of VIEWS) for (const [sky, scheme] of SCHEMES) {
    await p.view(w, h, scheme);
    await p.until(`the ${sky} sky at ${size}`, (s, width) => document.documentElement.dataset.sky === s && innerWidth === width, [sky, w]);
    await frame(p); await pause(60); await frame(p);
    looks[`${name} ${size} ${sky}`] = await p.eval(lookAt);
    await p.shot(`w-${name}-${size}-${sky}`);
    await underneath(p, looks[`${name} ${size} ${sky}`]);
  }
  await p.view(440, 956, 'dark'); await frame(p); await pause(60);
}

/** A page that also tells what the browser refused it (its policy) and what it uploaded. */
async function watched(b, rig, o = {}) {
  const p = await paired(b, rig, { reduced: true, permissions: ['videoCapture'], ...o });
  b.watchers.set(p.sessionId, m => {
    if (m.method === 'Log.entryAdded') { const e = m.params.entry; if (/Content Security Policy|violates the following/i.test(e.text) || (e.level === 'error' && e.source === 'javascript')) csp.push(e.text.slice(0, 200)); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') csp.push(`console: ${m.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 200)}`);
    if (m.method === 'Network.webSocketFrameSent' && m.params.response.payloadData.includes('"type":"look"')) shots.push(rig.url);
    if (m.method === 'Network.requestWillBeSent' && m.params.request.method === 'POST' && m.params.request.url.includes('/link/v1/look/')) uploads.push({ rig: rig.url });
  });
  await p.cdp('Log.enable'); await p.cdp('Network.enable'); await p.cdp('DOM.enable');
  return p;
}
async function files(p, css, path) { const { root } = await p.cdp('DOM.getDocument', { depth: -1 }), { nodeId } = await p.cdp('DOM.querySelector', { nodeId: root.nodeId, selector: css }); await p.cdp('DOM.setFileInputFiles', { nodeId, files: [path] }); }
/** A JPEG with where it was taken written beside it, as a camera writes it. */
async function cameraJpeg(p, name) {
  const b64 = await p.eval(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 400; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 300, 400); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, 300, 400); return c.toDataURL('image/jpeg', .9).split(',')[1]; });
  const jpg = Buffer.from(b64, 'base64'), note = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('MM\0*\0\0\0\x08\0\0\0\0\0\0', 'latin1'), Buffer.from('GPSHERE-51.5074,-0.1278')]), head = Buffer.from([0xff, 0xe1, (note.length + 2) >> 8, (note.length + 2) & 255]);
  const path = join(dir, name); writeFileSync(path, Buffer.concat([jpg.subarray(0, 2), head, note, jpg.subarray(2)])); return path;
}
const toGenerate = async p => { await tap(p, '.side.l'); await p.screen('generate'); };
const back = async p => { await tap(p, '.wtop .bar > .pill'); };
/** Who: from a seat, by its button and "Someone else". */
const another = async (p, provider) => { await tap(p, '.seat'); await has(p, S('swap')); await tap(p, S('swap')); await tap(p, S(`p:${provider}`)); await has(p, '.cz textarea'); };
const model = async (p, id) => { await tap(p, '.seat'); await has(p, S(`model:${id}`)); await tap(p, S(`model:${id}`)); await lacks(p, '.panel'); await frame(p); };
const closePanel = async p => { await tap(p, S('close')); await lacks(p, '.panel'); };

/* ── Generate ── */
async function generatePass(b, rig, win) {
  let p;
  await step('who', async () => {
    p = await watched(b, rig); await toGenerate(p); await has(p, '.drop');
    const seen = { ask: await p.text('.ask.on'), drops: (await attrs(p, '.drop', 'data-st')).map(x => x.slice(2)), lobes: (await buds(p)).length, asked: asked(win, 'make').length };
    await look(p, 'who'); return seen;
  });
  await step('grows', async () => {
    const seen = [];
    for (const [i, x] of P.grow.entries()) {
      if (i === 0) await tap(p, S(`p:${x.provider}`)); else await another(p, x.provider);
      await has(p, '.cz textarea'); await frame(p);
      const first = await buds(p);
      if (i === 0) await look(p, 'seat');
      await model(p, x.other); const other = await buds(p);
      seen.push({ provider: x.provider, first, other, seat: await p.text('.seat b'), mode: await p.text('.wtop .mid span') });
      if (i === 0) await look(p, 'video-seat');
    }
    return { seen };
  });
  await step('holds', async () => {
    const h = P.holds; await another(p, h.provider); await model(p, h.model);
    const options = async () => { await tap(p, S(`ctl:${h.id}`)); await has(p, `[data-st^="set:${h.id}:"]`); const o = (await attrs(p, `[data-st^="set:${h.id}:"]`, 'data-st')).map(x => x.slice(5 + h.id.length)); await closePanel(p); return o; };
    const before = await options();
    await tap(p, S(`ctl:${h.id}`)); await tap(p, S(`set:${h.id}:${h.not}`)); await lacks(p, '.panel');
    const stood = (await buds(p)).find(x => x[0] === h.id)[2];
    await tap(p, S(`ctl:${h.key}`)); await tap(p, S(`set:${h.key}:${h.value}`)); await lacks(p, '.panel');
    const moved = (await buds(p)).find(x => x[0] === h.id)[2];
    return { before, after: await options(), stood, moved };
  });
  await step('make', async () => {
    const m = P.image; await another(p, m.provider); await model(p, m.model);
    await tap(p, S('ctl:count')); await has(p, S(`set:count:${m.count}`)); await look(p, 'panel');
    await tap(p, S(`set:count:${m.count}`)); await lacks(p, '.panel');
    await type(p, '.cz textarea', 'A small red boat on black water');
    const planned = await p.eval(() => document.querySelectorAll('.cell:not([aria-hidden=true])').length);
    win.holdMake = true; await tap(p, S('send')); await has(p, '.lobe[data-st=stop]'); await frame(p);
    const busy = { frames: (await attrs(p, '.cell', 'data-st')).length, stop: (await words(p, '.lobe[data-st=stop]'))[0], spin: (await attrs(p, '.spin', 'class')).length, send: await p.eval(() => document.querySelector('.rb.send').disabled), images: await p.eval(() => document.querySelectorAll('.cell.made').length) };
    await look(p, 'busy');
    win.holdMake = false; await has(p, '.cell.made'); await has(p, S('keep')); await frame(p);
    const done = { frames: await p.eval(() => document.querySelectorAll('.cell.made').length), pictures: await p.eval(() => [...document.querySelectorAll('.cell.made img')].filter(i => i.src.startsWith('data:image/') && i.complete && i.naturalWidth > 0).length), stop: (await attrs(p, '[data-st=stop]', 'data-st')).length, sent: asked(win, 'make').map(a => a.body.request).at(-1), contract: asked(win, 'make').at(-1).body.contract };
    await look(p, 'made');
    return { planned, busy, done };
  });
  await step('keep', async () => {
    await p.eval(() => { const s = window.__share = { calls: [] }; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: d => new Promise((res, rej) => s.calls.push({ files: d.files.map(f => [f.name, f.size, f.type]), res, rej })) }); });
    const state = async () => ({ button: (await words(p, '.lobe[data-st=keep]'))[0], name: (await attrs(p, '[data-st=keep]', 'aria-label'))[0], saved: /\bSaved\b/.test(await body(p)), calls: await p.eval(() => window.__share.calls.length) });
    const shared = n => p.until(`share sheet ${n}`, k => window.__share.calls.length === k, [n]);
    const reads = w => p.until(`the button to read ${w}`, x => document.querySelector('.lobe[data-st=keep]:not([aria-hidden=true])')?.innerText.trim() === x, [w]);
    const first = await state();
    await tap(p, S('keep')); await shared(1); await pause(150); const pending = await state();
    await p.eval(() => window.__share.calls[0].rej(new DOMException('cancelled', 'AbortError'))); await reads('Keep'); await pause(150); const aborted = await state();
    await tap(p, S('keep')); await shared(2); await p.eval(() => window.__share.calls[1].rej(new DOMException('too late', 'NotAllowedError'))); await reads('Save it now'); const late = await state();
    await tap(p, S('keep')); await shared(3); await pause(150); const again = await state();
    await p.eval(() => window.__share.calls[2].res()); await reads('Kept'); const kept = await state();
    return { first, pending, aborted, late, again, kept, files: await p.eval(() => window.__share.calls.map(c => c.files)), opens: asked(win, 'gallery.open').filter(a => a.body.full).length };
  });
  await step('stopped', async () => {
    await tap(p, S('again')); await has(p, '.rb.send:not(:disabled)'); win.holdMake = true; await tap(p, S('send')); await has(p, '.lobe[data-st=stop]'); await tap(p, S('stop'));
    await lacks(p, '.lobe[data-st=stop]'); win.holdMake = false; await pause(150); await frame(p);
    const seen = { stoppedByWindow: win.stopped.size, screen: await body(p), panel: await words(p, '.panel'), text: await p.eval(() => document.querySelector('.cz textarea').value) };
    await p.shot('w-stopped'); if (seen.panel.length) await closePanel(p); return seen;
  });
  await step('hardStop', async () => {
    const x = P.dear; await another(p, x.provider); await model(p, x.model); await type(p, '.cz textarea', 'A slow tide at night');
    await tap(p, '.cost'); await has(p, 'input[aria-label="Hard Stop"]'); const at = await slide(p, 'Hard Stop', 0.05); await closePanel(p);
    const before = asked(win, 'make', 'work.quote').length, over = await p.eval(() => document.querySelector('.cost').classList.contains('over'));
    await tap(p, S('send')); await has(p, '.panel .pn.big'); await pause(300);
    const why = { head: (await words(p, '.panel header b'))[0], line: (await words(p, '.panel .pn.big'))[0], buttons: await words(p, '.panel .swap') };
    await look(p, 'why'); await closePanel(p);
    return { at, over, why, asked: asked(win, 'make', 'work.quote').length - before, text: await p.eval(() => document.querySelector('.cz textarea').value) };
  });
  await step('noPrice', async () => {
    const x = P.noPrice; await another(p, x.provider); await model(p, x.model); await type(p, '.cz textarea', 'A paper crane');
    const before = asked(win, 'make', 'work.quote').length; await tap(p, S('send')); await has(p, '.panel .pn.big'); await pause(300);
    const why = { head: (await words(p, '.panel header b'))[0], line: (await words(p, '.panel .pn.big'))[0], buttons: await words(p, '.panel .swap') };
    const refused = asked(win, 'make', 'work.quote').length - before;
    await tap(p, S('unknown')); await lacks(p, '.panel'); await pause(200); const stillNothing = asked(win, 'make').length;
    const makes = asked(win, 'make').length; await tap(p, S('send')); await has(p, '.cell.made');
    return { why, refused, sentByAllowing: stillNothing - makes, thenSent: asked(win, 'make').length - makes, unknownOk: asked(win, 'make').at(-1).body.request.unknownOk === true };
  });
  await step('dayLimit', async () => {
    await tap(p, '.cost'); await has(p, S('nostop')); await tap(p, S('nostop')); await closePanel(p);
    await rig.set({ remoteDailySpendCapUsd: 0.05 }); await p.reload(); await home(p); await toGenerate(p);
    const x = P.dear; await tap(p, S(`p:${x.provider}`)); await has(p, '.cz textarea'); await model(p, x.model); await type(p, '.cz textarea', 'A slow tide at night');
    await tap(p, '.cost'); await has(p, 'input[aria-label="Hard Stop"]'); await p.until('the day’s figure', () => /Today this iPhone has used/.test(document.querySelector('.panel')?.innerText ?? '')); await closePanel(p);
    const before = asked(win, 'make', 'work.quote').length; await tap(p, S('send')); await has(p, '.panel .pn.big'); await pause(300);
    const why = { head: (await words(p, '.panel header b'))[0], line: (await words(p, '.panel .pn.big'))[0], buttons: await words(p, '.panel .swap') };
    await rig.set({ remoteDailySpendCapUsd: 0 });
    return { why, asked: asked(win, 'make', 'work.quote').length - before };
  });
  await step('image', async () => {
    const m = P.image; await p.reload(); await home(p); await toGenerate(p); await tap(p, S(`p:${m.provider}`)); await has(p, '.cz textarea'); await model(p, m.model);
    await tap(p, S('plus')); await has(p, S('library')); const plus = { buttons: (await attrs(p, '.panel .opt', 'data-st')), note: (await words(p, '.panel .pn'))[0] }; await look(p, 'plus'); await closePanel(p);
    await files(p, '.stagehost input[type=file]:not([capture])', await cameraJpeg(p, 'mine.jpg'));
    await has(p, '.att img'); await frame(p); const mode = await p.text('.wtop .mid span');
    await type(p, '.cz textarea', 'Make it winter'); const before = asked(win, 'make').length; await tap(p, S('send')); await has(p, '.cell.made'); await has(p, S('move'));
    const sent = asked(win, 'make')[before].body.request, src = sent.sources ?? [], bytes = Buffer.from(String(src[0]?.dataUri ?? '').split(',')[1] ?? '', 'base64');
    const first = { mode, sources: src.length, type: String(src[0]?.dataUri ?? '').slice(0, 23), jpeg: bytes[0] === 0xff && bytes[1] === 0xd8, exif: bytes.includes('Exif'), gps: bytes.includes('GPSHERE'), length: bytes.length };
    const made = await p.eval(() => document.querySelector('.cell.made').getAttribute('data-st')), madeId = win.wall[0].id;
    await tap(p, S('move')); await p.until('a video', () => /Video/.test(document.querySelector('.wtop .mid span').innerText)); await frame(p);
    const moved = { mode: await p.text('.wtop .mid span'), seat: await p.text('.seat b'), sentNothing: asked(win, 'make').length === before + 1, atts: (await attrs(p, '.att', 'data-st')).length };
    await type(p, '.cz textarea', 'The water moves'); await tap(p, S('send')); await has(p, '.cell.made');
    const second = asked(win, 'make').at(-1).body.request;
    return { plus, first, made, moved, clip: { provider: second.provider, model: second.model, sources: second.sources }, madeId };
  });
  await step('stale', async () => {
    const m = P.image; await p.reload(); await home(p); await toGenerate(p); await tap(p, S(`p:${m.provider}`)); await has(p, '.cz textarea'); await model(p, m.model); await type(p, '.cz textarea', 'Three paper cranes');
    const was = await buds(p), before = asked(win, 'make', 'work.quote').length; win.renew(K.renamed);
    await p.until('the new label', () => [...document.querySelectorAll('.lobe[data-st^="ctl:"] span')].some(e => e.textContent === 'Frame shape')); await pause(400);
    const seen = { was, now: await buds(p), asked: asked(win, 'make', 'work.quote').length - before, text: await p.eval(() => document.querySelector('.cz textarea').value) };
    await tap(p, S('send')); await has(p, '.cell.made'); seen.hash = asked(win, 'make').at(-1).body.contract; win.renew(K.contract); return seen;
  });
  await step('asleep', async () => {
    await tap(p, S('again')); await has(p, '.rb.send:not(:disabled)'); const before = asked(win, 'make', 'work.quote').length;
    win.shut(); await has(p, '.banner'); await look(p, 'asleep');
    const generate = await words(p, '.banner');
    await tap(p, S('send')).catch(() => {}); await pause(5000);
    const pressed = { spin: (await attrs(p, '.spin', 'class')).length, asked: asked(win, 'make', 'work.quote').length - before, text: await p.eval(() => document.querySelector('.cz textarea').value) };
    await back(p); await home(p); await tap(p, '.side.r'); await p.screen('interact'); await has(p, '.banner'); const interact = await words(p, '.banner');
    await back(p); await home(p); await toGenerate(p); await tap(p, '.barend .pill'); await p.screen('gallery'); await has(p, '.banner'); const gallery = await words(p, '.banner'); await look(p, 'gallery-asleep');
    await win.reopen(); await lacks(p, '.banner'); await has(p, '.tile');
    const after = { gallery: (await attrs(p, '.banner', 'class')).length, tiles: (await attrs(p, '.tile', 'data-gal')).length };
    await back(p); await p.screen('generate'); after.generate = (await attrs(p, '.banner', 'class')).length;
    return { generate, pressed, interact, gallery, after };
  });
}

/* ── Interact, and the table ── */
async function interactPass(b, rig, win) {
  let p;
  const ask = async text => { await type(p, '.cz textarea', text); await tap(p, S('send')); };
  const pool = async () => { await tap(p, '.seat'); await has(p, S('swap')); await tap(p, S('swap')); await has(p, '.drop'); await frame(p); return words(p, '.qs'); };
  const answered = () => p.until('her answer', () => [...document.querySelectorAll('.them .meta')].length && !document.querySelector('.them.writing') && !document.querySelector('.lobe[data-st=stop]:not([aria-hidden=true])'));
  await step('interact', async () => {
    p = await watched(b, rig); await tap(p, '.side.r'); await p.screen('interact'); await has(p, '.drop');
    const drops = await p.eval(() => [...document.querySelectorAll('.drop:not([aria-hidden=true])')].map(e => { const r = e.getBoundingClientRect(); return { st: e.dataset.st, x: r.x + r.width / 2, y: r.y + r.height / 2, name: e.querySelector('b').textContent }; }));
    const seen = { ask: await p.text('.ask.on'), drops, width: 440 };
    await look(p, 'who-ask');
    await tap(p, S(`p:${P.chatA.provider}`)); await has(p, '.cz textarea'); await frame(p);
    seen.buds = await buds(p); await tap(p, S('ctl:effort')); await has(p, '[data-st^="set:effort:"]'); seen.efforts = (await attrs(p, '[data-st^="set:effort:"]', 'data-st')).map(x => x.slice(11)); await closePanel(p);
    await ask('Is a flat rate better for two weeks?'); await answered();
    seen.me = await words(p, '.chat .me'); seen.them = await words(p, '.them p'); seen.meta = await words(p, '.them .meta'); seen.sent = asked(win, 'ask').at(-1).body;
    seen.box = await p.eval(() => document.querySelector('.cz textarea').value);
    await look(p, 'answer');
    await tap(p, '.barend .pill'); await p.until('a new conversation', () => !document.querySelector('.chat .me')); seen.fresh = await words(p, '.chat');
    await ask('And for one week?'); await answered(); seen.second = asked(win, 'ask').at(-1).body.request.conversation ?? null;
    return seen;
  });
  await step('quick', async () => {
    const stored = () => p.eval(() => JSON.parse(localStorage.getItem('tia-pocket:seats:v1') ?? '{}').interact);
    const one = await pool(), kept = await stored(); await look(p, 'quick');
    await tap(p, S('q:0')); await has(p, '.cz textarea'); const fromQuick = { seat: await p.text('.seat b'), asks: asked(win, 'ask').length };
    await tap(p, '.seat'); await has(p, S('pin')); const unpinned = (await words(p, S('pin')))[0]; await tap(p, S('pin')); await p.until('Pinned', () => /Pinned/.test(document.querySelector('[data-st=pin]')?.innerText ?? '')); const pinned = (await words(p, S('pin')))[0]; await closePanel(p);
    await another(p, P.chatB.provider); await ask('A second one'); await answered();
    const two = await pool(); await look(p, 'two-quick');
    win.renew(K.retired); await pause(400); await frame(p); const retired = await words(p, '.qs');
    await tap(p, S(`p:${P.chatA.provider}`)); await has(p, '.cz textarea'); await tap(p, '.seat'); await has(p, S('swap')); const offered = (await attrs(p, '[data-st^="model:"]', 'data-st')).map(x => x.slice(6)); await closePanel(p);
    win.renew(K.contract); await pause(400); await frame(p);
    const back2 = await pool();
    await tap(p, S(`p:${P.chatA.provider}`)); await has(p, '.cz textarea'); await model(p, P.chatA.model); await tap(p, '.seat'); await has(p, S('pin')); const wasPinned = (await words(p, S('pin')))[0]; await tap(p, S('pin')); await p.until('unpinned', () => /Pin it/.test(document.querySelector('[data-st=pin]')?.innerText ?? '')); await closePanel(p);
    return { one, kept, fromQuick, unpinned, pinned, two, retired, offered, back: back2, wasPinned, after: (await stored()).pin };
  });
  await step('ring', async () => {
    await another(p, P.chatA.provider); await tap(p, '.lobe[data-st=ring]'); await has(p, S('sit')); await frame(p);
    const inRing = async () => ({ seats: (await attrs(p, '.drop', 'data-st')).filter(x => x !== 'p:table').map(x => x.slice(2)), pressed: (await p.eval(() => [...document.querySelectorAll('.drop[aria-pressed=true]:not([aria-hidden=true])')].map(e => e.dataset.st.slice(2)))) });
    const first = await inRing();
    for (const s of first.seats) if (!first.pressed.includes(s)) await tap(p, S(`p:${s}`));
    await p.until('everyone in', n => document.querySelectorAll('.drop[aria-pressed=true]').length === n, [first.seats.length]); await frame(p);
    const all = await inRing(), sit = (await words(p, '.sit'))[0]; await look(p, 'ring');
    await tap(p, S('sit')); await has(p, '.lobe.bead[data-st^="rim:"]'); await frame(p);
    return { first, all, sit };
  });
  await step('rim', async () => {
    const A = P.chatA.provider, C = P.chatB.provider;
    const beads = () => p.eval(() => [...document.querySelectorAll('.lobe.bead[data-st^="rim:"]:not([aria-hidden=true])')].map(e => ({ st: e.dataset.st.slice(4), mono: e.querySelector('.mono')?.textContent ?? null, small: e.classList.contains('dotb'), tick: !!e.querySelector('.tick'), name: e.getAttribute('aria-label') })));
    const start = await beads(); await look(p, 'beads');
    await tap(p, S(`rim:${A}`)); await has(p, S('rset:effort')); const focused = await beads(); await look(p, 'one-seat');
    await tap(p, S('rset:effort')); await has(p, '[data-st^="set:effort:"]'); const before = await beads();
    await tap(p, S(`set:effort:${P.chatA.effort}`)); await has(p, '[data-st="every:effort"]'); await frame(p);
    const offer = (await words(p, '.ev'))[0], offerName = (await attrs(p, '.ev', 'aria-label'))[0], after = await beads(); await look(p, 'copy');
    await tap(p, S(`rim:${C}`)); await p.until('the same setting on the next', () => !!document.querySelector('.panel [data-st^="set:effort:"]') && !!document.querySelector('.lobe.bead.on')); await frame(p);
    const sticky = { open: (await attrs(p, '.panel [data-st^="set:effort:"]', 'data-st')).length, who: (await words(p, '.panel header small'))[0], on: await p.eval(() => document.querySelector('.lobe.bead.on')?.dataset.st.slice(4)) };
    await tap(p, S(`rim:${A}`)); await p.until('back', a => document.querySelector('.lobe.bead.on')?.dataset.st === `rim:${a}`, [A]); await has(p, '[data-st="every:effort"]');
    await tap(p, S('every:effort')); await has(p, '.ev.ok'); const copied = { words: (await words(p, '.ev.ok'))[0], button: (await attrs(p, '[data-st="every:effort"]', 'data-st')).length, line: await words(p, '.panel .pn') };
    const ticked = await beads();
    await tap(p, S(`rim:${C}`)); await p.until('the next', a => document.querySelector('.lobe.bead.on')?.dataset.st === `rim:${a}`, [C]); await tap(p, S(`rim:${A}`)); await p.until('back', a => document.querySelector('.lobe.bead.on')?.dataset.st === `rim:${a}`, [A]); await frame(p);
    const later = { button: (await attrs(p, '[data-st="every:effort"]', 'data-st')).length, copied: (await attrs(p, '.ev.ok', 'class')).length };
    return { start, focused, before, after, offer, offerName, sticky, copied, ticked, later };
  });
  await step('receipt', async () => {
    const before = asked(win, 'ask', 'work.quote').length;
    await tap(p, '.cost'); await has(p, '.rrow'); await frame(p);
    const rows = await p.eval(() => [...document.querySelectorAll('.rrow')].map(e => ({ seat: e.dataset.st.slice(4), model: e.querySelector('b').textContent, line: e.querySelector('small').textContent, price: e.querySelector('span').textContent })));
    const head = (await words(p, '.panel header'))[0]; await look(p, 'receipt'); await closePanel(p);
    const quiet = asked(win, 'ask', 'work.quote').length - before;
    await ask('Who is right, boss or the others?'); await has(p, '.panel .pn.big'); await pause(200);
    const refused = { line: (await words(p, '.panel .pn.big'))[0], head: (await words(p, '.panel header b'))[0], text: await p.eval(() => document.querySelector('.cz textarea').value), me: await words(p, '.chat .me'), sent: asked(win, 'ask').at(-1).body };
    await look(p, 'table-later');
    return { rows, head, quiet, refused };
  });
}

/* ── the Gallery ── */
async function galleryPass(b, rig, win) {
  let p;
  const tiles = () => p.eval(() => [...document.querySelectorAll('.tile')].map(e => { const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(e.style.transform); return { id: e.dataset.gal.slice(5), x: +m[1], y: +m[2] }; }).sort((a, b) => a.y - b.y || a.x - b.x).map(t => t.id));
  const wall = () => has(p, '.tile.seen');
  const opened = () => p.eval(() => document.querySelector('.tile.gone')?.dataset.gal.slice(5) ?? null);
  const into = async () => { await toGenerate(p); await tap(p, '.barend .pill'); await p.screen('gallery'); };
  const again = async () => { await back(p); await p.screen('generate'); await tap(p, '.barend .pill'); await p.screen('gallery'); };
  const press = async (css, ms) => { const at = await p.until(`to hold ${css}`, (f, c) => (0, eval)(`(${f})`)(c, 0), [String(spot), css]); await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await pause(ms); await p.mouse('mouseReleased', at); return at; };
  // A finger, not a mouse: a mouse would drag the picture off as a file.
  const swipe = async (dx, dy) => { const at = await p.at({ css: '.gbig' }), touch = (type, k) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: k === undefined ? [] : [{ x: at.x + dx * k, y: at.y + dy * k }] }); await touch('touchStart', 0); await touch('touchMove', .5); await touch('touchMove', 1); await touch('touchEnd'); await pause(150); };
  const info = id => { const g = win.wall.find(x => x.id === id); return g && { id, prompt: g.prompt, label: g.label, ratio: g.ratio, clip: !!g.seconds }; };
  await step('days', async () => {
    p = await watched(b, rig); await into(); await wall(); await frame(p); await look(p, 'wall');
    const headings = new Map(); const read = async () => { for (const [t, y] of await p.eval(() => [...document.querySelectorAll('.gday')].map(e => [e.textContent, +/translateY\(([-\d.]+)px\)/.exec(e.style.transform)[1]]))) headings.set(t, y); };
    for (let i = 0; i < 40; i++) { await read(); const end = await p.eval(() => { const w = document.querySelector('.wall'); w.scrollTop += 600; return w.scrollTop + w.clientHeight >= w.scrollHeight - 1; }); await frame(p); if (end) { await read(); break; } }
    const want = await p.eval(days => days.map(d => { const [y, m, n] = d.split('-').map(Number), date = new Date(y, m - 1, n), now = new Date(), ago = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - date) / 86400000); return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }); }), [...new Set(win.wall.map(g => g.day))].sort().reverse());
    await p.eval(() => { document.querySelector('.wall').scrollTop = 0; }); await frame(p);
    return { headings: [...headings].sort((a, b) => a[1] - b[1]).map(x => x[0]), want };
  });
  await step('spine', async () => {
    const bead = () => p.eval(() => { const b = document.querySelector('.gbead:not([aria-hidden=true])'); return { w: b.getBoundingClientRect().width, words: b.textContent, top: document.querySelector('.wall').scrollTop }; });
    await has(p, '.gbead'); await frame(p); const rest = await bead();
    const s = await p.eval(() => { const r = document.querySelector('.spine').getBoundingClientRect(); return { x: r.right - 14, y: r.top, h: r.height }; });
    await p.mouse('mouseMoved', { x: s.x, y: s.y + 4 }); await p.mouse('mousePressed', { x: s.x, y: s.y + 4 });
    await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: s.x, y: s.y + s.h * .6, button: 'left', buttons: 1 }); await frame(p); await pause(80); await frame(p);
    const drag = await bead(); await p.shot('w-spine');
    await p.mouse('mouseReleased', { x: s.x, y: s.y + s.h * .6 }); await frame(p); await pause(80);
    const let_go = await bead(); await p.eval(() => { document.querySelector('.wall').scrollTop = 0; }); await frame(p);
    return { rest, drag, let_go };
  });
  await step('random', async () => {
    const orders = [await tiles()];
    for (let i = 0; i < 4; i++) { await tap(p, '[data-gal=random]'); await frame(p); orders.push(await tiles()); }
    // Something made since: it stands first.
    win.wall = [{ ...win.wall.find(g => !g.seconds), id: 'pic-new', day: win.wall[0].day, at: Date.now() }, ...win.wall];
    await again(); await p.until('the new one', () => !!document.querySelector('.tile[data-gal="open:pic-new"]')); await frame(p);
    const after = await tiles(); await look(p, 'random'); await tap(p, '[data-gal=timeline]'); await frame(p);
    return { orders, after };
  });
  await step('open', async () => {
    await p.eval(() => { document.querySelector('.wall').scrollTop = 0; }); await frame(p);
    const order = await tiles(), pick = order.filter(id => !info(id).clip), id = pick[2];
    await tap(p, `[data-gal="open:${id}"]`); await has(p, '.gbig.on'); await p.until('the larger one', () => document.querySelector('.gbig.on img')?.src.startsWith('blob:')); await frame(p);
    const one = { id: await opened(), caption: (await words(p, '.gcap'))[0], redo: (await attrs(p, '[data-gal^="redo:"]', 'data-gal')), tileButtons: (await words(p, '[data-gal^="redo:"]')) };
    await look(p, 'open');
    await swipe(-160, 0); const next = await opened(); await swipe(160, 0); const prev = await opened();
    await swipe(0, 160); await lacks(p, '.gbig.on'); const closed = { open: await opened(), buttons: (await attrs(p, '[data-gal^="redo:"]', 'data-gal')).length };
    return { id, order, one, next, prev, closed };
  });
  await step('redo', async () => {
    const id = (await tiles()).filter(x => !info(x).clip)[2], before = asked(win, 'make').length;
    const landed = async () => { await p.screen('generate'); await has(p, '.cz textarea'); await frame(p); return { text: await p.eval(() => document.querySelector('.cz textarea').value), seat: await p.text('.seat b'), shape: (await buds(p)).find(x => x[0] === 'shape')?.[2] ?? null, picture: (await attrs(p, '.cell.made', 'data-st')).length, asked: asked(win, 'make').length - before }; };
    await tap(p, `[data-gal="open:${id}"]`); await has(p, '[data-gal^="redo:"]'); await tap(p, '[data-gal^="redo:"]'); const open = await landed();
    await tap(p, '.barend .pill'); await p.screen('gallery'); await wall(); await frame(p);
    const other = (await tiles()).filter(x => !info(x).clip)[3];
    await press(`[data-gal="open:${other}"]`, 600); await has(p, `[data-gal="redo:${other}"]`);
    const held = await p.eval(() => ({ held: document.querySelector('.tile.held')?.dataset.gal.slice(5) ?? null, open: !!document.querySelector('.gbig.on') }));
    await pause(100); await tap(p, `[data-gal="redo:${other}"]`); const hold = await landed();
    await tap(p, '.barend .pill'); await p.screen('gallery'); await wall();
    return { first: info(id), open, second: info(other), held, hold };
  });
  await step('askHer', async () => {
    await tap(p, '.tellher'); await has(p, '.askher input'); await type(p, '.askher input', 'the lighthouse'); await p.enter(); await has(p, '.found'); await has(p, '[data-gal=all]'); await frame(p);
    const found = { line: (await words(p, '.found'))[0], ids: await tiles(), want: win.wall.filter(g => g.prompt.includes('lighthouse')).map(g => g.id), query: asked(win, 'gallery.find').at(-1).body.query };
    await look(p, 'found'); await tap(p, '[data-gal=all]'); await frame(p); found.all = (await tiles()).length; return found;
  });
  await step('locked', async () => {
    const pictures = () => p.eval(() => ({ tiles: document.querySelectorAll('.tile').length, images: [...document.querySelectorAll('img[src],video[src]')].length, data: document.querySelector('main').innerHTML.includes('data:image') }));
    win.locked = true; await again(); await has(p, '.wallword input'); await pause(200); await look(p, 'locked');
    const shut = { ...await pictures(), words: (await words(p, '.wallword'))[0] };
    await type(p, '.wallword input', '1111'); await p.enter(); await p.until('the answer', () => /not the PIN/.test(document.querySelector('.wallword')?.innerText ?? ''));
    const wrong = { ...await pictures(), words: (await words(p, '.wallword'))[0] }, thumbs = asked(win, 'gallery.thumbs').length;
    await type(p, '.wallword input', win.pin); await p.enter(); await wall();
    return { shut, wrong, right: await pictures(), fetchedAgain: asked(win, 'gallery.thumbs').length - thumbs, stillLocked: win.locked };
  });
  await reviewSteps(p, rig, win);
}

/* ── what a review found, and was put right ── */
/** The share sheet, standing in: each call waits to be answered. */
const shareStub = p => p.eval(() => { const s = window.__share = { calls: [] }; Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true }); Object.defineProperty(navigator, 'share', { configurable: true, value: d => new Promise((res, rej) => s.calls.push({ files: d.files.map(f => [f.name, f.size, f.type]), res, rej })) }); });
const later = () => { let done; const p = new Promise(r => { done = r; }); return [p, done]; };
/** The link's wait for an answer (90 s) cut to a second and a half, in this page only: the product is as it is. */
const hurry = (p, on) => p.eval(x => { window.__real ??= window.setTimeout.bind(window); window.setTimeout = x ? (f, ms, ...a) => window.__real(f, ms === 90000 ? 1500 : ms, ...a) : window.__real; }, on);
const why = async p => { await has(p, '.panel .pn.big'); await pause(150); return { head: (await words(p, '.panel header b'))[0], line: (await words(p, '.panel .pn.big'))[0] }; };

async function reviewSteps(p, rig, win) {
  // Whatever a step before left held in the window is let go: each stands by itself.
  const fresh = async () => { win.wait = {}; win.mute.clear(); win.holdMake = win.holdAsk = false; await p.reload(); await home(p); };
  const seat = async (x) => { await toGenerate(p); await tap(p, S(`p:${x.provider}`)); await has(p, '.cz textarea'); await model(p, x.model); };
  await step('unansweredMake', async () => {
    await fresh(); await seat(P.image); await type(p, '.cz textarea', 'A boat nobody answered for'); await hurry(p, true);
    const before = asked(win, 'make').length; win.mute.add('make'); win.holdMake = true; await tap(p, S('send'));
    await p.until('the word that nobody said', () => /has not said whether it began/.test(document.body.innerText)); await frame(p);
    const during = { stop: (await words(p, '.lobe[data-st=stop]'))[0], send: await p.eval(() => document.querySelector('.rb.send').disabled), screen: await body(p), panel: await words(p, '.panel'), pictures: (await attrs(p, '.cell.made', 'data-st')).length };
    await p.shot('w-unanswered'); win.holdMake = false; await has(p, '.cell.made'); await pause(400); win.mute.delete('make'); await hurry(p, false);
    return { during, after: { pictures: (await attrs(p, '.cell.made', 'data-st')).length, screen: await body(p), stop: (await attrs(p, '.lobe[data-st=stop]', 'data-st')).length }, asked: asked(win, 'make').length - before };
  });
  await step('unansweredAsk', async () => {
    await fresh(); await tap(p, '.side.r'); await p.screen('interact'); await tap(p, S(`p:${P.chatA.provider}`)); await has(p, '.cz textarea'); await type(p, '.cz textarea', 'Are you still there?'); await hurry(p, true);
    const before = asked(win, 'ask').length; win.mute.add('ask'); win.holdAsk = true; await tap(p, S('send'));
    await p.until('the word that nobody said', () => /has not said whether it began/.test(document.body.innerText)); await frame(p);
    const during = { me: await words(p, '.chat .me'), meta: await words(p, '.them .meta'), screen: await body(p), panel: await words(p, '.panel') };
    win.holdAsk = false; await p.until('the answer', () => !!document.querySelector('.them .meta') && !document.querySelector('.them.writing')); await pause(300); win.mute.delete('ask'); await hurry(p, false);
    return { during, after: { me: await words(p, '.chat .me'), them: await words(p, '.them p'), meta: await words(p, '.them .meta'), box: await p.eval(() => document.querySelector('.cz textarea').value) }, asked: asked(win, 'ask').length - before };
  });
  await step('stopOnTheWay', async () => {
    await fresh(); await seat(P.image);
    const stopAt = async (line, release) => {
      const before = { make: asked(win, 'make').length, quote: asked(win, 'work.quote').length };
      await tap(p, S('send')); await p.until(line, x => [...document.querySelectorAll('.lobe[data-st=stop]')].some(e => e.innerText.includes(x)), [line]); await pause(250);
      await tap(p, S('stop')); await pause(300); release(); const seen = await why(p); await pause(700);
      const made = { ...seen, make: asked(win, 'make').length - before.make, quote: asked(win, 'work.quote').length - before.quote, pictures: (await attrs(p, '.cell.made', 'data-st')).length };
      await closePanel(p); return made;
    };
    // Slow to price: the Mac holds what it costs. Slow to send: this page's upload waits.
    await type(p, '.cz textarea', 'A tide he thinks better of'); const [priced, open] = later(); win.wait['work.quote'] = priced;
    const asking = await stopAt('Asking your Mac', () => { delete win.wait['work.quote']; open(); });
    await files(p, '.stagehost input[type=file]:not([capture])', await cameraJpeg(p, 'slow.jpg')); await has(p, '.att img');
    await p.eval(() => { const real = window.fetch.bind(window); window.fetch = async (u, o) => { if (String(u).includes('/link/v1/look/')) await new Promise(r => { window.__upload = r; }); return real(u, o); }; });
    const sending = await stopAt('Sending your picture', () => { void p.eval(() => window.__upload?.()); });
    return { asking, sending };
  });
  await step('keepOne', async () => {
    await fresh(); await seat(P.image); await tap(p, S('ctl:count')); await tap(p, S(`set:count:${P.image.count}`)); await lacks(p, '.panel'); await type(p, '.cz textarea', 'Four boats'); await tap(p, S('send')); await has(p, '.cell.made'); await has(p, S('keep')); await shareStub(p);
    const second = win.wall[P.image.count - 2].id, button = () => words(p, '.lobe[data-st=keep]').then(x => x[0]);
    await tap(p, S('cell:0')); await has(p, S('all')); const [opened, open] = later(); win.wait['gallery.open'] = opened;
    await tap(p, S('keep')); await p.until('Getting it', () => /Getting it/.test(document.querySelector('.lobe[data-st=keep]')?.innerText ?? '')); await pause(150);
    await tap(p, S('cell:0')); await lacks(p, S('all')); await tap(p, S('cell:1')); await has(p, S('all')); delete win.wait['gallery.open']; open(); await pause(900); await frame(p);
    const other = { calls: await p.eval(() => window.__share.calls.length), button: await button() };
    await tap(p, S('keep')); await p.until('the share sheet', () => window.__share.calls.length > 0); await pause(200);
    const names = await p.eval(() => window.__share.calls.map(c => c.files[0][0])); await p.eval(() => window.__share.calls.at(-1).res()); await pause(300);
    return { other, names, second, kept: await button() };
  });
  await step('allowOnce', async () => {
    await fresh(); await seat(P.noPrice); await type(p, '.cz textarea', 'A crane with no price');
    const allow = async () => { await tap(p, S('unknown')); await lacks(p, '.panel'); };
    const refused = async () => { const before = asked(win, 'make', 'work.quote').length; await tap(p, S('send')); const seen = await why(p); await pause(300); return { ...seen, buttons: await words(p, '.panel .swap'), asked: asked(win, 'make', 'work.quote').length - before }; };
    const first = await refused(); await allow(); await tap(p, S('send')); await has(p, '.cell.made'); await has(p, S('keep'));
    const next = await refused(); await allow(); await model(p, P.noPrice.other); const otherModel = await refused();
    return { first, next, otherModel };
  });
}

/* ── showing her something, and a phone that cannot draw ── */
async function showPass(b, rig, win) {
  let p;
  const sees = x => win.publish('brains', { chosen: { id: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B + Apple', paid: false }, list: [{ id: 'local:qwen3.5-4b', name: 'Qwen 3.5 4B + Apple' }], ...(x ? { sees: x } : {}) });
  const open = async () => { await tap(p, '.duo .round[aria-label^="Show TIA"]'); await p.screen('show'); };
  const mine = () => uploads.filter(u => u.rig === rig.url).length;
  const tracks = () => p.eval(() => window.__gum.videos.map(t => t.readyState));
  const shutter = () => p.eval(() => { const s = document.querySelector('.shutter,.press .act'); return s ? { disabled: s.disabled, goes: document.querySelector('.goes')?.innerText.trim() ?? null } : null; });
  await step('show', async () => {
    p = await watched(b, rig); sees({ to: 'Qwen on your Mac', ready: true }); await pause(150); await open();
    await p.until('the camera', () => !document.querySelector('.eye video')?.hidden && document.querySelector('.eye video').videoWidth > 0 && !document.querySelector('.shutter').disabled);
    const before = { ...await shutter(), tracks: await tracks(), uploads: mine(), pictures: rig.state.pictures.length };
    await look(p, 'show');
    await tap(p, '.shutter'); await p.until('her answer', () => /free in between/.test(document.querySelector('.showing')?.innerText ?? ''), [], 15_000); await pause(100);
    const after = { uploads: mine(), pictures: rig.state.pictures.length, tracks: await tracks(), words: await p.text('.showing'), shown: (await attrs(p, '.eye img', 'alt'))[0] ?? null };
    await look(p, 'show-answer');
    await tap(p, '.press .act.alt'); await p.until('the camera again', () => window.__gum.videos.some(t => t.readyState === 'live'));
    const reopened = await tracks(); await back(p); await home(p); await pause(100);
    return { before, after, reopened, left: await tracks(), uploads: mine() };
  });
  await step('twoTaps', async () => {
    await open(); await p.until('the camera', () => document.querySelector('.eye video')?.videoWidth > 0 && !document.querySelector('.shutter').disabled);
    const before = { looks: shots.filter(u => u === rig.url).length, uploads: mine(), turns: rig.state.pictures.length };
    await p.eval(() => { const b = document.querySelector('.shutter'); b.click(); b.click(); });
    await p.until('her answer', () => /free in between/.test(document.querySelector('.showing')?.innerText ?? ''), [], 15_000); await pause(700);
    const seen = { looks: shots.filter(u => u === rig.url).length - before.looks, uploads: mine() - before.uploads, turns: rig.state.pictures.length - before.turns };
    await back(p); await home(p); return seen;
  });
  await step('comeBack', async () => {
    // The camera takes its time to answer, and he leaves the app and comes back meanwhile.
    await p.eval(() => { const real = window.__gumReal = navigator.mediaDevices.getUserMedia; window.__held = []; window.__vis = 'visible'; Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => window.__vis }); navigator.mediaDevices.getUserMedia = c => new Promise((res, rej) => window.__held.push(() => real(c).then(res, rej))); });
    const had = (await tracks()).length; await open(); await p.until('the first ask', () => window.__held.length === 1);
    await p.eval(() => { for (const v of ['hidden', 'visible']) { window.__vis = v; document.dispatchEvent(new Event('visibilitychange')); } });
    await p.until('the second ask', () => window.__held.length === 2);
    for (const i of [0, 1]) { await p.eval(n => window.__held[n](), i); await pause(350); }
    const live = async () => (await tracks()).slice(had).filter(t => t === 'live').length;
    const seen = { asked: await p.eval(() => window.__held.length), opened: (await tracks()).length - had, live: await live(), picture: await p.eval(() => { const v = document.querySelector('.eye video'); return !!v.srcObject && v.srcObject.getVideoTracks()[0].readyState === 'live'; }), shutter: await p.eval(() => !document.querySelector('.shutter').disabled) };
    await back(p); await home(p); await pause(200); seen.left = await live();
    await p.eval(() => { navigator.mediaDevices.getUserMedia = window.__gumReal; delete document.visibilityState; }); return seen;
  });
  await step('stays', async () => {
    const MORE = 70;
    await toGenerate(p); await tap(p, S(`p:${P.image.provider}`)); await has(p, '.cz textarea'); await model(p, P.image.model); await type(p, '.cz textarea', 'A set that stays'); await tap(p, S('send')); await has(p, '.cell.made');
    const set = () => p.eval(() => ({ made: [...document.querySelectorAll('.cell.made img')].filter(i => i.src.startsWith('data:image/')).map(i => i.src.slice(-40)), busy: !!document.querySelector('.lobe[data-st=stop]:not([aria-hidden=true])') }));
    const first = await set();
    await tap(p, '.barend .pill'); await p.screen('gallery'); await has(p, '.tile'); await back(p); await p.screen('generate'); await has(p, '.cell.made'); const fromGallery = await set();
    const interact = async () => { await back(p); await home(p); await tap(p, '.side.r'); await p.screen('interact'); if (!await p.eval(() => !!document.querySelector('.cz textarea'))) await tap(p, S(`p:${P.chatA.provider}`)); await has(p, '.cz textarea'); };
    const oldest = () => p.eval(() => ({ me: document.querySelector('.chat .me')?.textContent, them: document.querySelector('.them')?.innerText.replace(/\s+/g, ' ') }));
    await interact(); await type(p, '.cz textarea', 'Question one'); await tap(p, S('send')); await p.until('her answer', () => !!document.querySelector('.them .meta') && !document.querySelector('.them.writing'));
    // Many more are asked and answered: each is something of his the phone hears the end of, as after an ask.
    for (let k = 1; k <= MORE; k++) win.publish('ask.done', { askId: `later-ask-${String(k).padStart(8, '0')}`, ok: true, text: `Answer ${k}`, label: 'a model', spentUsd: 0 });
    await pause(600); await type(p, '.cz textarea', 'And the last one?'); await tap(p, S('send')); await p.until('the last answer', () => document.querySelectorAll('.them .meta').length === 2 && !document.querySelector('.them.writing'));
    const old = await oldest();
    await back(p); await home(p); await toGenerate(p); await frame(p); await pause(300); const afterAsks = await set();
    await interact(); await frame(p); const again = await oldest(); await back(p); await home(p);
    return { more: MORE, first, fromGallery, afterAsks, oldest: old, again };
  });
  await step('camDenied', async () => {
    await p.eval(() => { window.__gum.deny = true; }); await open(); await has(p, '.press .act'); await frame(p);
    const seen = { button: (await words(p, '.press .act'))[0], shutter: (await attrs(p, '.shutter', 'class')).length, why: await p.text('.showing'), input: await p.eval(() => { const i = document.querySelector('.show input[type=file]'); return [i.getAttribute('capture'), i.accept]; }), ...await shutter() };
    await look(p, 'denied'); const before = mine(), pictures = rig.state.pictures.length;
    await files(p, '.show input[type=file]', await cameraJpeg(p, 'ios.jpg')); await p.until('her answer', () => /free in between/.test(document.querySelector('.showing')?.innerText ?? ''), [], 15_000);
    seen.uploads = mine() - before; seen.pictures = rig.state.pictures.length - pictures; seen.exif = Buffer.from(String(rig.state.pictures.at(-1)?.dataUri ?? '').split(',')[1] ?? '', 'base64').includes('GPSHERE'); await back(p); await home(p); return seen;
  });
  await step('cannotSee', async () => {
    await p.eval(() => { window.__gum.deny = false; }); sees({ to: '', ready: false, why: 'Apple on-device cannot see pictures.' }); await pause(200); await open(); await has(p, '.shutter'); await pause(400);
    const unready = await shutter(), before = mine();
    await look(p, 'cannot-see'); await back(p); await home(p);
    sees({ to: 'Qwen on your Mac', ready: true }); await pause(150); await open(); await p.until('ready', () => !document.querySelector('.shutter').disabled);
    rig.zero(true); await p.until('no line', () => document.querySelector('.shutter,.press .act')?.disabled === true && /Zero-egress/.test(document.querySelector('.goes')?.innerText ?? ''));
    const noLine = await shutter(); rig.zero(false);
    return { unready, noLine, uploads: mine() - before };
  });
  await step('flat', async () => {
    const rig2 = await more(); const q = await watched(b, rig2.rig, { noGl: true }); await toGenerate(q); await has(q, '.drop'); await frame(q);
    const flat = () => q.eval(() => ({ flat: document.querySelector('.stagehost').hasAttribute('data-flat'), canvas: getComputedStyle(document.querySelector('.stagehost .goo')).display, drawn: [...document.querySelectorAll('.stagehost .g:not([aria-hidden=true]):not(.ruler)')].filter(e => getComputedStyle(e).visibility === 'visible').map(e => getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(e).boxShadow !== 'none') }));
    const choose = await flat(); await look(q, 'flat-who');
    await tap(q, S(`p:${P.image.provider}`)); await has(q, '.cz textarea'); await frame(q); const seat = await flat(), grown = await buds(q); await look(q, 'flat-seat');
    await type(q, '.cz textarea', 'A boat'); await tap(q, S('send')); await has(q, '.cell.made');
    return { choose, seat, grown, made: (await attrs(q, '.cell.made', 'data-st')).length };
  });
}

const rigs = [], wins = []; let b = null, more = null;
const deadline = setTimeout(() => { say({ failed: 'the drive took more than 150 s', ...out }); process.exit(1); }, 150_000);
try {
  const { startRig } = await import('./rig.mjs'), { openWindow, wallOf } = await import('./window.mjs');
  const { bundlePocket, createPocket } = await import('../../../scripts/remote/pocket-assets.mjs');
  const selfRoot = fileURLToPath(new URL('../../../', import.meta.url));
  const pocket = createPocket({ selfRoot, bundle: async () => { const made = await bundlePocket({ selfRoot }); out.sources = made.inputs.filter(f => f.startsWith('src/pocket/')).sort(); return made; } });
  await pocket.ready();
  more = async () => { const rig = await startRig({ pocket }); rigs.push(rig); const win = await openWindow(rig, { composer: K.contract, wall: wallOf(), tableLater: K.tableLater }); wins.push(win); return { rig, win }; };
  b = await browser(dir);
  await Promise.all([generatePass, interactPass, galleryPass, showPass].map(async pass => { const { rig, win } = await more(); await pass(b, rig, win); }));
  say({ ...out, looks, errors, csp });
} catch (e) {
  say({ failed: String(e?.stack ?? e).split('\n').slice(0, 3).join(' · ') });
} finally {
  clearTimeout(deadline);
  await b?.close().catch(() => {});
  for (const w of wins) { try { w.close(); } catch { /* shut already */ } }
  await Promise.all(rigs.map(r => r.close().catch(() => {})));
  try { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the system's temp folder */ }
  process.exit(0);
}
