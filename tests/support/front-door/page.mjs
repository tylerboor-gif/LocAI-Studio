// v6.9 session 4 — the small page driver of the desktop drive (tests/mounted-ui/v69-s4-desktop-first-light-and-front-door.tsx), over the
// DevTools socket of ../pocket-app/browser.mjs, so it needs an installed browser and no Playwright: the CI Mac has Chrome only. The names are
// Playwright's where that keeps the drive plain. Input is real (mouse and key events), and every wait ends after 8 seconds.
import { browser, exe, pause } from '../pocket-app/browser.mjs';

export { exe };
const WAIT = 8000;
const KEYS = { Escape: ['Escape', 27], Enter: ['Enter', 13, '\r'], ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40] };
const MODS = { Control: 2, Meta: 4, Shift: 8 };
/* In the page: the matches of a selector, narrowed as Playwright's hasText does (a string: anywhere, any case). */
const FIND = `(sel, has) => [...document.querySelectorAll(sel)].filter(e => { if (!has) return true; const t = e.textContent.replace(/\\s+/g, ' ').trim(); return has.re ? new RegExp(has.re, has.flags).test(t) : t.toLowerCase().includes(has.text.toLowerCase()); })`;
const hasOf = h => h === undefined ? null : h instanceof RegExp ? { re: h.source, flags: h.flags } : { text: h };
/* In the page: where to press it, once it is in view, shown, standing still over two frames and really what is at that point. */
const SPOT = `async (find, sel, has) => { const e = find(sel, has)[0]; if (!e) return { why: 'it is not there' };
  e.scrollIntoViewIfNeeded(true); const frame = () => new Promise(r => requestAnimationFrame(r)), box = () => e.getBoundingClientRect();
  await frame(); const a = box(); await frame(); const b = box();
  if (!e.isConnected || !b.width || !b.height || getComputedStyle(e).visibility === 'hidden') return { why: 'it is not shown' };
  if (e.matches(':disabled')) return { why: 'it is disabled' };
  if (a.x !== b.x || a.y !== b.y || a.width !== b.width || a.height !== b.height) return { why: 'it is still moving' };
  const x = b.x + b.width / 2, y = b.y + b.height / 2, hit = document.elementFromPoint(x, y);
  return hit && e.contains(hit) ? { x, y } : { why: 'something else is over it: ' + (hit?.outerHTML.slice(0, 100) ?? 'nothing') }; }`;

/** One browser on its own empty profile. `errors` takes what any of its pages throws. */
export async function chrome(profile, errors) {
  const b = await browser(profile);
  async function newPage(browserContextId, { reducedMotion = 'no-preference', width = 1440, height = 900, colorScheme = 'light' }, init) {
    const { targetId } = await b.send('Target.createTarget', { url: 'about:blank', browserContextId, newWindow: true });
    const { sessionId } = await b.send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (m, p) => b.send(m, p, sessionId);
    b.sessions.set(sessionId, errors);
    await cdp('Page.enable'); await cdp('Runtime.enable');
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });   // several pages hold focus at once
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: colorScheme }, { name: 'prefers-reduced-motion', value: reducedMotion }] });
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: init });
    const run = async expression => {
      const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0]);
      return r.result.value;
    };
    const evaluate = (fn, ...args) => run(typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`);
    const within = (p, ms) => { let t; return Promise.race([p, new Promise((_, rej) => { t = setTimeout(() => rej(new Error('the page did not answer')), ms); })]).finally(() => clearTimeout(t)); };
    /* Asked again until it is truthy, over a document being replaced too. */
    const wait = async (what, ask) => {
      const end = Date.now() + WAIT; let last = '', answered = false;
      for (;;) {
        try { const v = await within(ask(), Math.max(1, end - Date.now())); if (v?.why === undefined && v) return v; answered = true; last = v?.why ?? ''; }
        catch (e) { if (!answered || Date.now() < end) last = String(e.message); }   // the last ask may have had no time to answer in
        if (Date.now() >= end) throw new Error(`waited ${WAIT} ms for ${what}${last ? ` (${last})` : ''}; on screen: ${await within(run(`document.body.innerText.replace(/\\s+/g, ' ').slice(0, 300)`), 1000).catch(() => '?')}`);
        await pause(20);
      }
    };
    const call = (fn, sel, has) => run(`(${fn})(${FIND}, ${JSON.stringify(sel)}, ${JSON.stringify(has)})`);
    const there = (sel, fn) => wait(sel, () => run(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? { v: (${fn})(e) } : null; })()`)).then(r => r.v);
    const mouse = (type, { x, y }) => cdp('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const press = async at => { await mouse('mouseMoved', at); await mouse('mousePressed', at); await mouse('mouseReleased', at); };
    const spot = (sel, has) => wait(`something to press at ${sel}${has ? ` with ${has.re ?? has.text}` : ''}`, () => run(`(${SPOT})(${FIND}, ${JSON.stringify(sel)}, ${JSON.stringify(has)})`));
    const key = async (name, modifiers = 0) => {
      const [k, vk, text] = KEYS[name] ?? [name, name.toUpperCase().charCodeAt(0), modifiers ? undefined : name];
      const e = { key: k, code: KEYS[name] ? name : name === ' ' ? 'Space' : `${/\d/.test(name) ? 'Digit' : 'Key'}${name.toUpperCase()}`, windowsVirtualKeyCode: vk, modifiers };
      await cdp('Input.dispatchKeyEvent', { ...e, type: text ? 'keyDown' : 'rawKeyDown', ...(text ? { text, unmodifiedText: text } : {}) });
      await cdp('Input.dispatchKeyEvent', { ...e, type: 'keyUp' });
    };
    /* The old document is marked first, so that it is never taken for the new one. */
    const load = async (what, go) => { await run('window.__old = true'); const r = await go(); if (r?.errorText) throw new Error(`${what}: ${r.errorText}`); await wait(what, () => run(`!window.__old && document.readyState === 'complete'`)); };
    return {
      evaluate,
      goto: url => load(`the page at ${url}`, () => cdp('Page.navigate', { url })),
      reload: () => load('the page again', () => cdp('Page.reload')),
      close: () => b.send('Target.closeTarget', { targetId }),
      waitForTimeout: pause,
      waitForFunction: js => wait(js, () => run(js)),
      waitForSelector: sel => wait(`${sel} to be shown`, () => run(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; })()`)),
      getAttribute: (sel, name) => there(sel, `e => e.getAttribute(${JSON.stringify(name)})`),
      $$eval: (sel, fn) => run(`(${fn})([...document.querySelectorAll(${JSON.stringify(sel)})])`),
      click: async sel => press(await spot(sel, null)),
      hover: async sel => mouse('mouseMoved', await spot(sel, null)),
      focus: sel => there(sel, 'e => e.focus()'),
      locator(sel, { hasText } = {}) {
        const has = hasOf(hasText);
        return {
          count: () => call('(f, s, h) => f(s, h).length', sel, has),
          allInnerTexts: () => call('(f, s, h) => f(s, h).map(e => e.innerText)', sel, has),
          innerText: async () => (await wait(`one ${sel}`, () => call('(f, s, h) => { const a = f(s, h); return a.length === 1 ? { v: a[0].innerText } : { why: a.length + " of them" }; }', sel, has))).v,
          first: () => ({ click: async () => press(await spot(sel, has)) }),
        };
      },
      keyboard: {
        /** 'Enter', 'Meta+k'. */
        press: chord => { const parts = chord.split('+'), name = parts.pop(); return key(name, parts.reduce((n, m) => n | MODS[m], 0)); },
        /* Letters, digits and spaces as keys. Other signs are only put in: their character codes are other keys' codes ('&' is the up arrow's). */
        async type(text) { for (const c of text) await (/[a-z0-9 ]/i.test(c) ? key(c) : cdp('Input.insertText', { text: c })); },
      },
      mouse: { move: (x, y) => mouse('mouseMoved', { x, y }), click: (x, y) => press({ x, y }) },
    };
  }
  return {
    /** Its pages share storage, as a browser's tabs do; each runs `init` before the page's own scripts. */
    async context(options, init) {
      const { browserContextId } = await b.send('Target.createBrowserContext');
      return { newPage: () => newPage(browserContextId, options, init), close: () => b.send('Target.disposeBrowserContext', { browserContextId }) };
    },
    close: b.close,
  };
}
