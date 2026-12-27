// v6.8.8.14 session 2, shared since v6.9 S2 — how the drives of Generate, Interact and the Gallery (./worlds.mjs, ./modes.mjs) look at a screen and press on it.
import { writeFileSync } from 'node:fs';
import { paired, pause } from './browser.mjs';

export const VIEWS = [['440x956', 440, 956], ['375x812', 375, 812]], SCHEMES = [['night', 'dark'], ['day', 'light']];

/* ── inside the page ── */
/** What this screen looks like to somebody: what is wider than it, outside it, on top of something, without a name, too small or too faint. */
export function lookAt() {
  const W = innerWidth, o = { sideways: [], outside: [], overlaps: [], unnamed: [], small: [], faint: [], flatPills: [], heading: !!document.querySelector('.view h1'), sky: document.documentElement.dataset.sky, controls: 0, texts: 0 };
  // v6.9 S2: while a modal sheet is up, what is behind it (and its veil) cannot be reached, so only the sheet is looked at.
  const modal = document.querySelector('[role=dialog][aria-modal=true]');
  const gone = e => e.closest('[aria-hidden=true],.sr,.ruler,[inert]') || (modal && !modal.contains(e));
  const vis = e => { for (let p = e; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < .05) return false; } return e.getClientRects().length > 0; };
  const seen = e => { const r = e.getBoundingClientRect(); let l = r.left, t = r.top, x = r.right, y = r.bottom; for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.overflowX === 'visible' && s.overflowY === 'visible') continue; const q = p.getBoundingClientRect(); t = Math.max(t, q.top); y = Math.min(y, q.bottom); if (p.scrollWidth <= p.clientWidth + 1) { l = Math.max(l, q.left); x = Math.min(x, q.right); } } return { l, t: Math.max(0, t), r: x, b: Math.min(innerHeight, y) }; };
  const what = e => `${e.tagName.toLowerCase()}.${String(e.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.')} "${window.__t.name(e).slice(0, 36)}"`;
  for (const e of [document.scrollingElement, ...document.querySelectorAll('.view,.mods,.chat,.wall,.showing,.panel .in,.sheet')]) if (vis(e) && e.scrollWidth > (e === document.scrollingElement ? W : e.clientWidth) + 1) o.sideways.push(`${e.className || e.tagName}: ${e.scrollWidth} in ${e.clientWidth}`);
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
    if (![...e.childNodes].some(n => n.nodeType === 3 && n.nodeValue.trim()) || gone(e) || !vis(e) || e.closest(':disabled') || (e.matches('.tellher,.shutters .fine,.time') || e.closest('.take'))) continue;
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
export function spot(css, nth) {
  const list = [...document.querySelectorAll(css)].filter(e => !e.closest('[aria-hidden=true],[inert]') && getComputedStyle(e).visibility !== 'hidden' && e.getClientRects().length);
  const e = list[nth < 0 ? list.length + nth : nth]; if (!e) return null; if (e.closest('.mods')) e.scrollIntoView({ block: 'nearest' });
  const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, hit = document.elementFromPoint(x, y); return hit && (e === hit || e.contains(hit)) && !e.disabled ? { x, y } : null;
}
export const S = st => `[data-st="${st}"]`;
export const frame = p => p.eval(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true)))));
/** A press where it stands once it has stopped moving: the liquid places its words a frame after the change that moved them. */
export async function tap(p, css, nth = 0) {
  const where = () => p.until(`something to press ${css}`, (spotFn, c, n) => (0, eval)(`(${spotFn})`)(c, n), [String(spot), css, nth]).catch(async e => { await p.shot('stuck'); throw e; });
  await frame(p); let at = await where();
  for (let i = 0; i < 20; i++) { await frame(p); const next = await where(); if (Math.abs(next.x - at.x) < 1 && Math.abs(next.y - at.y) < 1) break; at = next; }
  await p.mouse('mouseMoved', at); await p.mouse('mousePressed', at); await p.mouse('mouseReleased', at);
}
export const words = (p, css) => p.eval(c => [...document.querySelectorAll(c)].filter(e => !e.closest('[aria-hidden=true]') && getComputedStyle(e).visibility !== 'hidden').map(e => e.innerText.replace(/\s+/g, ' ').trim()), css);
export const attrs = (p, css, a) => p.eval((c, k) => [...document.querySelectorAll(c)].filter(e => !e.closest('[aria-hidden=true]')).map(e => e.getAttribute(k)), css, a);
export const has = (p, css, ms) => p.until(`${css}`, c => [...document.querySelectorAll(c)].some(e => !e.closest('[aria-hidden=true]') && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'), [css], ms).catch(async e => { await p.shot('stuck-has'); if (process.env.POCKET_TIMES) console.error(await p.eval(() => document.querySelector('.panel')?.outerHTML.slice(0, 900) ?? 'no panel')); throw e; });
export const lacks = (p, css, ms) => p.until(`no more ${css}`, c => ![...document.querySelectorAll(c)].some(e => !e.closest('[aria-hidden=true]')), [css], ms);
export const body = p => p.eval(() => document.body.innerText.replace(/\s+/g, ' '));
export async function type(p, css, text) { await tap(p, css); await p.eval(c => { const e = document.querySelector(c); e.focus(); e.select(); }, css); await p.type(text); }
export const slide = (p, label, v) => p.eval((l, x) => { const r = document.querySelector(`input[type=range][aria-label="${l}"]`); r.value = String(x); r.dispatchEvent(new Event('input', { bubbles: true })); return r.value; }, label, v);
/** The controls that stand as buds: what each is called, by its id. */
export const buds = p => p.eval(() => [...document.querySelectorAll('.lobe[data-st^="ctl:"]:not([aria-hidden=true])')].map(e => [e.dataset.st.slice(4), e.querySelector('span').textContent, e.querySelector('b')?.textContent ?? '']));
export const asked = (win, ...kinds) => win.asked.filter(a => kinds.includes(a.kind));

/** Her body behind, or the see-through skin on the stage: no style says what colour is there. So the words are made clear for a moment and the screen's own pixels say. */
const UNDER = '.tellher,.shutters .fine,.time,.take';
export async function underneath(p, m) {
  const list = await p.eval(css => [...document.querySelectorAll(css)].filter(e => !e.closest('[aria-hidden=true]') && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > .5 && e.getClientRects().length && (document.querySelector('[role=dialog][aria-modal=true]')?.contains(e) ?? true)).map((e, i) => { e.dataset.under = i; const r = e.getBoundingClientRect(); return { i, what: `${e.getAttribute('class').split(' ')[0]} "${e.textContent.slice(0, 30)}"`, color: getComputedStyle(e).color, x: r.x, y: r.y, width: r.width, height: r.height }; }), UNDER);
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
export async function look(looks, p, name) {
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
export async function watched({ csp, uploads, shots }, b, rig, o = {}) {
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
export async function files(p, css, path) { const { root } = await p.cdp('DOM.getDocument', { depth: -1 }), { nodeId } = await p.cdp('DOM.querySelector', { nodeId: root.nodeId, selector: css }); await p.cdp('DOM.setFileInputFiles', { nodeId, files: [path] }); }
/** A JPEG with where it was taken written beside it, as a camera writes it. */
export async function cameraJpeg(p, path, width = 300, height = 400) {
  const b64 = await p.eval((w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#c33'); g.addColorStop(1, '#36c'); x.fillStyle = g; x.fillRect(0, 0, w, h); return c.toDataURL('image/jpeg', .9).split(',')[1]; }, width, height);
  const jpg = Buffer.from(b64, 'base64'), note = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), Buffer.from('MM\0*\0\0\0\x08\0\0\0\0\0\0', 'latin1'), Buffer.from('GPSHERE-51.5074,-0.1278')]), head = Buffer.from([0xff, 0xe1, (note.length + 2) >> 8, (note.length + 2) & 255]);
  writeFileSync(path, Buffer.concat([jpg.subarray(0, 2), head, note, jpg.subarray(2)])); return path;
}
